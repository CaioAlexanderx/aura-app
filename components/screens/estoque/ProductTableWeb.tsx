// ============================================================
// ProductTableWeb — tabela densa de produtos (Premium v2).
// Web-only. Renderiza colunas: Produto, Código/variante, Categoria,
// Estoque com barra, Preço, Margem, Ações no hover.
// Reaproveita os mesmos handlers que ProductRow (onEdit, onDelete,
// onLink, onSelect) — paridade total de funcionalidade.
// ============================================================
import { Fragment, useState } from "react";
import { Platform } from "react-native";
import { useColors, useThemeStore } from "@/constants/colors";
import { Fonts } from "@/constants/fonts";
import { Icon } from "@/components/Icon";
import type { Product } from "@/components/screens/estoque/types";
import { useValoresOcultos } from "@/stores/valoresOcultos";
// 22/09/2026 (Matcon M0): fmtInt (Math.round + toLocaleString) arredondava
// SEMPRE pra inteiro — estoque fracionado (12,5 m²) virava "13". fmtQty só
// mostra decimais quando existem, então pra quem tem estoque inteiro (a
// imensa maioria, hoje) o texto sai idêntico: neutro fora do Matcon.
// 23/09/2026 (QA final Matcon): "16 rolo" -> "16 rolos", "2 sc" -> "2 sacos".
import { fmtQty, unidadeParaQuantidade, qtdComUnidade, nomeDaUnidade } from "@/utils/matconUnits";
// 22/09/2026 (Matcon M4): com lots_summary o estoque vira "148,48 m² em 2
// lotes" e a pilha abre no clique — nunca no hover (regra 7 do CLAUDE.md).
import { resumoDeLotes } from "@/utils/matconLots";
// 23/09/2026 (QA producao, item 9): margem 100% em produto sem custo.
import { DICA_MARGEM_SEM_CUSTO } from "@/utils/productMargin";
import { margemDoItem } from "@/utils/valorEstoque";
import { VariantesConsulta } from "./VariantesConsulta";
// 10/11/2026 (NFS-e do serviço): selo "Falta código da NFS-e".
import { faltaCodigoNfse } from "@/utils/nfseServico";
import { DICA_FALTA_NFSE, SELO_FALTA_NFSE } from "./nfseNaLista";
import { ReservaNaLinha } from "./ReservaNaLinha";
import { reservadoDoProduto } from "@/utils/reservaDoPedido";
import { comClientesDoProduto, paraResolverDoProduto } from "@/utils/comClientes";
import { SeloDaLoja } from "./FiltroDeLoja";
import { estaNoMinimo } from "./repor/reporRegras";
import { LinkDoHistorico, SeloQueNaoFecha, type HistoricoDaLista } from "@/components/historico-produto/Encaixes";
import { podeAvisarChegada } from "@/components/avisar-chegada/podeAvisar";
import { FOLHA, TELA } from "@/components/avisar-chegada/frases";
import { SINO } from "@/components/avisar-chegada/pecas";

const fmtBRL = (n: number) =>
  "R$ " + n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

type Props = {
  /** 28/12/2026: os produtos no mínimo segundo o servidor (Repor estoque). */
  noMinimo?: ReadonlySet<string> | null;
  items: Product[];
  onEdit?: (p: Product) => void;
  onDelete?: (id: string) => void;
  onLink?: (p: Product) => void;
  bulkMode: boolean;
  bulkSelected: Set<string>;
  onSelect: (id: string) => void;
  canLink: boolean;
  // 30/10/2026 — Estoque só consulta: sem Preço, Margem e ações; tocar no
  // produto com variantes abre quanto tem de cada tamanho e cor.
  consulta?: boolean;
  // 03/11/2026 — custo oculto (podeVerCusto): a coluna Margem some.
  semCusto?: boolean;
  // 03/11/2026 — "↓ Entrada" sempre visível (sem hover-reveal: armadilha 7).
  onEntrada?: (product: any) => void;
  // 22/12/2026 (ap-36) — "✓ Conferir" sem internet (app para PC), também sempre visível.
  onConferir?: (product: any) => void;
  // 10/11/2026 — a loja emite NFS-e: serviço sem código ganha o selo.
  emiteNfse?: boolean;
  // 17/11/2026 (Pedido, A4): trava do Pedido. Sem ela, a coluna de sempre.
  reservaLiberada?: boolean;
  /** C13: trava da Venda condicional (selo "N com clientes"). */
  comClientesLiberado?: boolean;
  // 18/11/2026 (INC-2026-11-18-01): loja dona no grupo. Ausente = sem selo.
  nomeDaLojaDe?: (p: Product) => string | null;
  /** 18/12/2026 (Mecânica, fase 2): "Freiomax · cód. FM-1042 · serve em 6 veículos" no lugar da marca. */
  linhaDaPecaDe?: (p: Product) => string | null;
  /** 28/12/2026: "Histórico" e "Faltam N". Ausente: a pessoa não vê ou o servidor ainda não responde. */
  historico?: HistoricoDaLista;
  onAvisarChegada?: (p: Product) => void;
};

export function ProductTableWeb({ items, onEdit, onDelete, onLink, bulkMode, bulkSelected, onSelect, canLink, consulta, semCusto, onEntrada, onConferir, emiteNfse, reservaLiberada = false, comClientesLiberado = false, nomeDaLojaDe, linhaDaPecaDe, noMinimo, historico, onAvisarChegada }: Props) {
  const C = useColors();
  const { isDark } = useThemeStore();
  const { m } = useValoresOcultos();
  const [lotesAbertos, setLotesAbertos] = useState<Record<string, boolean>>({});
  const [variantesAbertas, setVariantesAbertas] = useState<Record<string, boolean>>({});
  if (Platform.OS !== "web") return null;

  const colSpan = consulta ? 4 : (bulkMode ? 8 : 7) - (semCusto ? 1 : 0);

  const accent = C.violet;
  const surface = isDark ? "rgba(20,14,38,0.55)" : "rgba(255,255,255,0.70)";
  const surfaceSolid = isDark ? "#0e0820" : "#ffffff";
  const border = isDark ? "rgba(120,100,240,0.18)" : "rgba(109,40,217,0.10)";
  const rowHover = isDark ? "rgba(120,100,240,0.06)" : "rgba(124,58,237,0.04)";

  const Th = ({ children, w, align = "left" }: { children: any; w?: number; align?: any }) => (
    <th style={{
      padding: "12px 14px", textAlign: align as any, width: w,
      fontSize: 10.5, fontWeight: 700, letterSpacing: "0.12em", textTransform: "uppercase",
      color: C.ink3, borderBottom: "1px solid " + border,
      background: isDark ? "rgba(10,6,24,0.85)" : "rgba(255,255,255,0.85)",
      backdropFilter: "blur(20px)",
    } as any}>{children}</th>
  );

  if (items.length === 0) {
    return (
      <div style={{
        background: surface, border: "1px solid " + border, borderRadius: 18,
        padding: 40, textAlign: "center", color: C.ink3, fontSize: 13,
        backdropFilter: "blur(20px)",
      } as any}>Nenhum produto encontrado</div>
    );
  }

  return (
    <div style={{
      background: surface, border: "1px solid " + border, borderRadius: 18,
      backdropFilter: "blur(20px)", WebkitBackdropFilter: "blur(20px)", overflow: "hidden",
      ["--aura-est-row-hover" as any]: rowHover,
    } as any}>
      <table style={{ width: "100%", borderCollapse: "collapse" } as any}>
        <thead>
          <tr>
            {bulkMode && <Th w={36}>{" "}</Th>}
            <Th>Produto</Th>
            <Th w={150}>Código / variante</Th>
            <Th w={160}>Categoria</Th>
            <Th w={130} align="right">Estoque</Th>
            {!consulta && <Th w={120} align="right">Preço</Th>}
            {!consulta && !semCusto && <Th w={100} align="right">Margem</Th>}
            {!consulta && <Th w={120} align="right">{" "}</Th>}
          </tr>
        </thead>
        <tbody>
          {items.map(p => {
            const price = (p as any).price || 0;
            const margin = margemDoItem(p);
            const low = estaNoMinimo(p, noMinimo);
            const sku = (p as any).sku || p.code || (p as any).barcode || "—";
            const variant = [p.color, p.size].filter(Boolean).join(" · ") || nomeDaUnidade(p.unit) || "—";
            const isSelected = bulkSelected.has(p.id);
            // Matcon M4: só chega aqui com o gate dos lotes ligado.
            const lotes = p.lotsSummary && p.lotsSummary.lots.length > 0 ? p.lotsSummary.lots : null;
            return (
              <Fragment key={p.id}>
              <tr className="aura-est-row" style={{
                borderBottom: "1px solid " + border,
                background: isSelected ? accent + "12" : "transparent",
              } as any}>
                {bulkMode && (
                  <td style={{ padding: "14px 14px" } as any}>
                    <input type="checkbox" checked={isSelected} onChange={() => onSelect(p.id)}
                      style={{ accentColor: accent, cursor: "pointer" } as any} />
                  </td>
                )}
                <td style={{ padding: "14px 14px", cursor: onEdit || (consulta && p.has_variants) ? "pointer" : "default" } as any}
                  onClick={() => {
                    if (consulta) { if (p.has_variants) setVariantesAbertas(prev => ({ ...prev, [p.id]: !prev[p.id] })); return; }
                    if (!bulkMode && onEdit) onEdit(p);
                  }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 12 } as any}>
                    <div style={{
                      width: 44, height: 44, borderRadius: 11, flexShrink: 0,
                      background: p.image_url
                        ? "url(" + p.image_url + ") center/cover"
                        : "linear-gradient(135deg, " + accent + "55 0%, " + accent + "22 100%)",
                      boxShadow: "inset 0 0 0 0.5px rgba(0,0,0,0.08), 0 2px 6px rgba(20,10,40,0.10)",
                      position: "relative",
                    } as any}>
                      {p.has_variants && (
                        <span style={{
                          position: "absolute", bottom: -3, right: -4, padding: "2px 5px", borderRadius: 5,
                          background: surfaceSolid, color: C.ink2,
                          fontSize: 8, fontWeight: 700, letterSpacing: "0.04em",
                          boxShadow: "0 1px 3px rgba(20,10,40,0.18)",
                          border: "1px solid " + border,
                        } as any}>VAR</span>
                      )}
                    </div>
                    <div style={{ minWidth: 0 } as any}>
                      <div style={{
                        display: "flex", alignItems: "center", gap: 7,
                        fontSize: 14, fontWeight: 600, color: C.ink, lineHeight: 1.2,
                      } as any}>
                        <span>{p.name}</span>
                        {low && (
                          <span style={{
                            fontSize: 9, fontWeight: 800, color: isDark ? "#fbbf24" : "#b45309",
                            padding: "2px 6px", borderRadius: 5,
                            background: isDark ? "rgba(251,191,36,0.14)" : "rgba(251,191,36,0.18)",
                            letterSpacing: "0.06em", textTransform: "uppercase",
                          } as any}>baixo</span>
                        )}
                        {faltaCodigoNfse(p, !!emiteNfse) && (
                          <span data-testid="selo-falta-nfse" title={DICA_FALTA_NFSE} style={{
                            fontSize: 10, fontWeight: 700, color: isDark ? "#fbbf24" : "#b45309",
                            padding: "2px 7px", borderRadius: 5, whiteSpace: "nowrap",
                            background: isDark ? "rgba(251,191,36,0.10)" : "rgba(251,191,36,0.12)",
                            border: "1px solid rgba(251,191,36,0.35)",
                          } as any}>{SELO_FALTA_NFSE}</span>
                        )}
                        {nomeDaLojaDe ? <SeloDaLoja nome={nomeDaLojaDe(p)} testID={"estoque-loja-do-" + p.id} /> : null}
                      </div>
                      {linhaDaPecaDe ? (
                        linhaDaPecaDe(p) ? <div data-testid={"linha-da-peca-" + p.id} style={{ fontSize: 11, color: C.ink3, marginTop: 2 } as any}>{linhaDaPecaDe(p)}</div> : null
                      ) : p.brand && (
                        <div style={{ fontSize: 11, color: C.ink3, marginTop: 2 } as any}>{p.brand}</div>
                      )}
                    </div>
                  </div>
                </td>
                <td style={{
                  padding: "14px 14px", fontFamily: Fonts.mono,
                  fontSize: 12, color: C.ink2, fontWeight: 500,
                } as any}>
                  {sku}<span style={{ color: C.ink3 } as any}> · {variant}</span>
                </td>
                <td style={{ padding: "14px 14px", fontSize: 13, color: C.ink2 } as any}>
                  {p.category && (
                    <span style={{
                      padding: "3px 9px", borderRadius: 999, fontSize: 11.5, fontWeight: 600,
                      background: isDark ? "rgba(120,100,240,0.10)" : "rgba(124,58,237,0.06)",
                      color: C.ink2, border: "1px solid " + border,
                    } as any}>{p.category}</span>
                  )}
                </td>
                <td style={{ padding: "14px 14px", textAlign: "right" } as any}>
                  <span style={{
                    fontFamily: Fonts.mono, fontSize: 14, fontWeight: 600,
                    color: low ? (isDark ? "#f87171" : "#dc2626") : C.ink,
                    fontVariantNumeric: "tabular-nums",
                  } as any}>{fmtQty(p.stock)}{" "}<span style={{ fontFamily: Fonts.body, fontSize: 11, fontWeight: 400, opacity: 0.7 } as any}>{unidadeParaQuantidade(p.stock, p.unit || "un")}</span></span>
                  <ReservaNaLinha estoque={p.stock} reservado={reservadoDoProduto(p, reservaLiberada)} comClientes={comClientesDoProduto(p, comClientesLiberado)} paraResolver={paraResolverDoProduto(p, comClientesLiberado)} testID={"estoque-reservado-" + p.id} />
                  {historico && p.unit !== "srv" && historico.diferencas[p.id] ? (
                    <div><SeloQueNaoFecha diferenca={historico.diferencas[p.id]} href={historico.rota(p.id)} nome={p.name} testID={"estoque-nao-fecha-" + p.id} /></div>
                  ) : null}
                  {lotes && (
                    <div>
                      <button
                        onClick={(e: any) => { e.stopPropagation(); setLotesAbertos(prev => ({ ...prev, [p.id]: !prev[p.id] })); }}
                        title={resumoDeLotes(p.lotsSummary, p.unit) || undefined}
                        style={{
                          marginTop: 4, padding: "2px 7px", borderRadius: 6, cursor: "pointer",
                          border: "1px solid " + border, background: isDark ? "rgba(120,100,240,0.12)" : "rgba(124,58,237,0.07)",
                          color: accent, fontSize: 10.5, fontWeight: 700,
                        } as any}
                      >
                        {"em " + lotes.length + (lotes.length === 1 ? " lote" : " lotes") + (lotesAbertos[p.id] ? " ▴" : " ▾")}
                      </button>
                    </div>
                  )}
                  {p.unit !== "srv" && (
                    <div style={{ marginTop: 5, height: 3, borderRadius: 3, background: border, overflow: "hidden" } as any}>
                      <div style={{
                        width: Math.min(100, (p.stock / Math.max(p.minStock * 4, 50)) * 100) + "%",
                        height: "100%",
                        background: low ? (isDark ? "#f87171" : "#dc2626") : accent,
                        transition: "width 0.6s ease",
                      } as any} />
                    </div>
                  )}
                </td>
                {!consulta && <td style={{
                  padding: "14px 14px", textAlign: "right",
                  fontFamily: Fonts.mono, fontSize: 13, fontWeight: 500, color: C.ink,
                  fontVariantNumeric: "tabular-nums",
                } as any}>{m(fmtBRL(price))}</td>}
                {!consulta && !semCusto && <td style={{
                  padding: "14px 14px", textAlign: "right",
                  fontFamily: Fonts.mono, fontSize: 12,
                  color: margin === null ? C.ink3 : margin >= 30 ? (isDark ? "#34d399" : "#059669") : margin >= 10 ? "#fbbf24" : (isDark ? "#f87171" : "#dc2626"),
                  fontWeight: 600, fontVariantNumeric: "tabular-nums",
                } as any}>
                  {margin === null ? (
                    // 23/09/2026 (QA producao, item 9): sem custo cadastrado
                    // a margem nao existe — "—" em vez de 100% enganoso.
                    // title = tooltip no hover; aria-label cobre leitor de
                    // tela; sublinhado pontilhado sinaliza pra quem usa
                    // touch (sem depender só de hover, regra 7 do CLAUDE.md).
                    <span
                      title={DICA_MARGEM_SEM_CUSTO}
                      aria-label={DICA_MARGEM_SEM_CUSTO}
                      style={{ cursor: "help", textDecoration: "underline", textDecorationStyle: "dotted", textDecorationColor: C.ink3 } as any}
                    >—</span>
                  ) : margin.toFixed(0) + "%"}
                </td>}
                {!consulta && <td style={{ padding: "14px 14px", textAlign: "right", whiteSpace: "nowrap" } as any}>
                  {!bulkMode && onEntrada && p.unit !== "srv" && (
                    <button onClick={(e: any) => { e.stopPropagation(); onEntrada(p); }} className="aura-est-pressable"
                      data-testid={"estoque-entrada-" + p.id}
                      style={{
                        height: 30, padding: "0 10px", borderRadius: 8, border: "1px solid " + border, marginRight: 4,
                        background: surfaceSolid, color: C.ink2, cursor: "pointer", fontSize: 12, fontWeight: 600,
                        verticalAlign: "middle",
                      } as any} title="Entrada de mercadoria">↓ Entrada</button>
                  )}
                  {!bulkMode && onConferir && p.unit !== "srv" && !p.kitModo && (
                    <button onClick={(e: any) => { e.stopPropagation(); onConferir(p); }} className="aura-est-pressable"
                      data-testid={"estoque-conferir-" + p.id}
                      style={{
                        height: 30, padding: "0 10px", borderRadius: 8, border: "1px solid " + border, marginRight: 4,
                        background: surfaceSolid, color: C.ink2, cursor: "pointer", fontSize: 12, fontWeight: 600,
                        verticalAlign: "middle",
                      } as any} title="Conferir estoque sem internet">✓ Conferir</button>
                  )}
                  {!bulkMode && historico && p.unit !== "srv" && (
                    <LinkDoHistorico href={historico.rota(p.id)} label={"Histórico de " + p.name} testID={"estoque-historico-" + p.id}
                      css={{ height: 30, padding: "0 10px", borderRadius: 8, border: "1px solid " + border, marginRight: 4, background: surfaceSolid, color: C.ink2, fontSize: 12, fontWeight: 600, verticalAlign: "middle" } as any}>Histórico</LinkDoHistorico>
                  )}
                  {!bulkMode && onAvisarChegada && podeAvisarChegada(p) && (
                    <button onClick={(e: any) => { e.stopPropagation(); onAvisarChegada(p); }} className="aura-est-pressable"
                      data-testid={"estoque-avisar-chegada-" + p.id} title={FOLHA.titulo} aria-label={FOLHA.titulo + ": " + p.name}
                      style={{
                        height: 30, padding: "0 10px", borderRadius: 8, border: "1px solid " + border, marginRight: 4,
                        background: surfaceSolid, color: C.ink2, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 5, verticalAlign: "middle",
                        fontFamily: "inherit", fontSize: 12, fontWeight: 600, whiteSpace: "nowrap",
                      } as any}>
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={SINO} /></svg>
                      {TELA.avisar}
                    </button>
                  )}
                  <div className="aura-est-row-actions" style={{
                    display: "inline-flex", justifyContent: "flex-end", gap: 4, opacity: 0, verticalAlign: "middle",
                    transition: "opacity 0.2s",
                  } as any}>
                    {!bulkMode && onEdit && (
                      <button onClick={(e: any) => { e.stopPropagation(); onEdit(p); }} className="aura-est-pressable" style={{
                        width: 30, height: 30, borderRadius: 8, border: "1px solid " + border,
                        background: surfaceSolid, color: C.ink2, display: "grid", placeItems: "center", cursor: "pointer",
                      } as any} title="Editar"><Icon name="edit" size={13} color={C.ink2} /></button>
                    )}
                    {!bulkMode && canLink && onLink && (
                      <button onClick={(e: any) => { e.stopPropagation(); onLink(p); }} className="aura-est-pressable" style={{
                        width: 30, height: 30, borderRadius: 8, border: "1px solid " + border,
                        background: surfaceSolid, color: C.ink2, display: "grid", placeItems: "center", cursor: "pointer",
                      } as any} title="Vincular CNPJ"><Icon name="globe" size={13} color={C.ink2} /></button>
                    )}
                    {!bulkMode && onDelete && (
                      <button onClick={(e: any) => { e.stopPropagation(); onDelete(p.id); }} className="aura-est-pressable" style={{
                        width: 30, height: 30, borderRadius: 8, border: "1px solid " + border,
                        background: surfaceSolid, color: isDark ? "#f87171" : "#dc2626",
                        display: "grid", placeItems: "center", cursor: "pointer",
                      } as any} title="Excluir"><Icon name="trash" size={13} color={isDark ? "#f87171" : "#dc2626"} /></button>
                    )}
                  </div>
                </td>}
              </tr>
              {consulta && p.has_variants && variantesAbertas[p.id] && (
                <tr style={{ borderBottom: "1px solid " + border } as any}>
                  <td colSpan={colSpan} style={{ padding: "0 14px 14px" } as any}>
                    <VariantesConsulta productId={p.id} unit={p.unit} />
                  </td>
                </tr>
              )}
              {lotes && lotesAbertos[p.id] && (
                <tr style={{ borderBottom: "1px solid " + border } as any}>
                  <td colSpan={colSpan} style={{ padding: "0 14px 14px" } as any}>
                    <div style={{
                      display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center",
                      fontSize: 12, color: C.ink2,
                    } as any}>
                      <span style={{ fontWeight: 700 } as any}>{resumoDeLotes(p.lotsSummary, p.unit)}</span>
                      {lotes.map(l => (
                        <span key={l.id} style={{
                          padding: "3px 9px", borderRadius: 999,
                          border: "1px solid " + border,
                          background: isDark ? "rgba(120,100,240,0.10)" : "rgba(124,58,237,0.06)",
                        } as any}>
                          <b style={{ color: accent } as any}>lote {l.lot_code}</b>
                          <span style={{ fontFamily: Fonts.mono, marginLeft: 6 } as any}>{qtdComUnidade(l.qty, p.unit)}</span>
                        </span>
                      ))}
                    </div>
                  </td>
                </tr>
              )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
