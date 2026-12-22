// ============================================================
// Vendas — a lista no vidro (lucro por venda, 09/12/2026)
//
// Quadro aprovado:
//   · computador (Main.dc.html): tabela de vidro Data | Venda | Faturamento
//     | Custo | Lucro (margem). Casos: ok; parcial ("1 item sem custo fora
//     do lucro" em âmbar); sem custo (selo "sem custo"); troca ("Troca fica
//     fora do lucro", líquido em laranja); cancelada (riscada, "—", e o
//     "Excluir" de sempre, visível no toque e no mouse).
//   · celular (Celular.dc.html, largura < 720): a linha com custo e lucro
//     numa segunda linha.
//   · consolidado (Casos A): cada venda com o selo da loja; "Por empresa"
//     vira placa de vidro com Faturamento, Custo e Lucro por loja.
//   · quem não vê custo (Casos B) ou com "Mostrar lucro" desligado: sem as
//     colunas Custo e Lucro; o resto igual.
// Paginação igual à de antes (30 por página).
// ============================================================
import React from "react";
import { View, Text, Pressable } from "react-native";
import type { SalesListItem } from "@/services/salesApi";
import type { SalesBreakdown } from "@/services/meAggregates";
import { C, WEB, animaRise, superficie, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { brl, faturamentoDaVenda, itensTexto, margemTexto, notaDaLinha, situacaoDaVenda } from "@/utils/lucroDaVenda";
import { rotuloDoPagamento } from "@/utils/planilhaDeVendas";
import { pluralize } from "@/utils/plural";
import { NOME_DO_VALE, TIPO_VENDA_DE_VALE } from "@/utils/valePresente";
import { ROTULO_VALE_VENDIDO } from "@/utils/valePresentePapel";
import { COR_CANC, COR_TROCA, NUM, Pilula, Selo, SeloSemCusto, TH, corDoLucro } from "./vendasVidro";

export type LinhaDaLista = SalesListItem & { company_id?: string; company_name?: string };

function dois(n: number) { return (n < 10 ? "0" : "") + n; }
/** "09/12" e "16:42" em São Paulo (UTC-3 fixo). */
function dataEHora(iso: string): { data: string; hora: string } {
  const t = new Date(iso).getTime();
  if (!isFinite(t)) return { data: "", hora: "" };
  const d = new Date(t - 3 * 3600 * 1000);
  return { data: dois(d.getUTCDate()) + "/" + dois(d.getUTCMonth() + 1), hora: dois(d.getUTCHours()) + ":" + dois(d.getUTCMinutes()) };
}

/** "Nº 142 · Ana · PIX · 3 itens · desconto de R$ 31,98" */
function metaDaVenda(v: LinhaDaLista, celular: boolean): string {
  const partes: string[] = [];
  if (v.sale_number) partes.push("Nº " + v.sale_number);
  if (v.seller && v.seller.name) partes.push(v.seller.name);
  if (v.payment_method) partes.push(rotuloDoPagamento(v.payment_method));
  if (celular && v.type === "troca") partes.push("líquido da troca");
  else if (soDeVale(v)) partes.push(ROTULO_VALE_VENDIDO);
  else partes.push(itensTexto(Number(v.items_count) || 0));
  if (!celular && Number(v.discount_amount) > 0 && v.type !== "troca") partes.push("desconto de " + brl(v.discount_amount));
  // Produtos e vale na mesma venda: o valor do vale fica à parte do faturamento.
  if (!soDeVale(v) && Number(v.vale_presente_vendido) > 0) partes.push(ROTULO_VALE_VENDIDO + " " + brl(v.vale_presente_vendido));
  return partes.join(" · ");
}

/** 22/12/2026: venda que só tem vale-presente. Não é faturamento: a linha
 *  mostra o valor do vale com o nome embaixo e fica fora de custo e lucro. */
function soDeVale(v: LinhaDaLista): boolean { return v.type === TIPO_VENDA_DE_VALE; }

function valorDaTroca(v: LinhaDaLista): string {
  const liq = faturamentoDaVenda(v);
  return (liq >= 0 ? "+ " : "- ") + brl(Math.abs(liq));
}

type ListaProps = {
  vendas: LinhaDaLista[];
  /** Colunas Custo e Lucro (vê custo e "Mostrar lucro" ligado). */
  comLucro: boolean;
  /** Selo da loja em cada venda (consolidado, 2+ lojas). */
  comLoja: boolean;
  celular: boolean;
  onAbrir: (v: LinhaDaLista) => void;
  onExcluir: (v: LinhaDaLista) => void;
  rodape?: React.ReactNode;
};

function BotaoExcluir({ venda, onExcluir }: { venda: LinhaDaLista; onExcluir: (v: LinhaDaLista) => void }) {
  return (
    <Pressable
      testID={"excluir-venda-" + venda.id}
      accessibilityRole="button"
      accessibilityLabel="Excluir venda cancelada da lista"
      hitSlop={8}
      onPress={function(e: any) {
        if (e && typeof e.stopPropagation === "function") e.stopPropagation();
        onExcluir(venda);
      }}
      style={({ hovered }: any) => ({
        minHeight: 30, paddingHorizontal: 11, borderRadius: 999, borderWidth: 1, borderColor: "rgba(248,113,113,.35)",
        backgroundColor: hovered ? "rgba(248,113,113,.1)" : "transparent", justifyContent: "center", alignSelf: "flex-end",
      })}
    >
      <Text style={tx(12.5, COR_CANC, "700", { lineHeight: 16 })}>Excluir</Text>
    </Pressable>
  );
}

/** Nome + selos (troca, cancelada, loja). */
function NomeESelos({ v, comLoja, tamanho }: { v: LinhaDaLista; comLoja: boolean; tamanho: number }) {
  const s = situacaoDaVenda(v);
  return (
    <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8, minWidth: 0 }}>
      <Text numberOfLines={1} style={[tx(tamanho, C.ink, "700"), { flexShrink: 1 }]}>{(v.customer && v.customer.name) || "Sem cliente"}</Text>
      {v.type === "troca" ? <Selo tipo="troca" texto="Troca" /> : null}
      {s === "cancelada" ? <Selo tipo="canc" texto="Cancelada" /> : null}
      {comLoja && v.company_name ? <Selo tipo="loja" texto={v.company_name} testID={"vendas-selo-loja-" + v.id} /> : null}
    </View>
  );
}

// ── Computador: tabela ──────────────────────────────────────────────
const W = { data: 84, fat: 130, custo: 120, lucro: 190 };

function LinhaLarga({ v, comLucro, comLoja, onAbrir, onExcluir }: { v: LinhaDaLista; comLucro: boolean; comLoja: boolean; onAbrir: (v: LinhaDaLista) => void; onExcluir: (v: LinhaDaLista) => void }) {
  const s = situacaoDaVenda(v);
  const cancelada = s === "cancelada";
  const troca = s === "troca";
  const l = v.lucro;
  const { data, hora } = dataEHora(v.created_at);
  const apagado = cancelada ? { opacity: 0.6 } : null;
  const nota = notaDaLinha(l);
  const celula = { paddingVertical: 14, paddingHorizontal: 16, justifyContent: "center" as const };

  let custo: React.ReactNode = null;
  let lucro: React.ReactNode = null;
  if (comLucro) {
    if (troca) {
      custo = <Text style={[tx(13.5, C.ink3), NUM]}>Troca fica fora do lucro</Text>;
    } else if (cancelada || !l || s === null || soDeVale(v)) {
      custo = <Text style={[tx(14.5, C.ink3), NUM]}>—</Text>;
      lucro = <Text style={[tx(14.5, C.ink3), NUM]}>—</Text>;
    } else if (s === "sem_custo") {
      custo = <SeloSemCusto testID={"vendas-sem-custo-" + v.id} />;
      lucro = <Text style={[tx(14.5, C.ink3), NUM]}>—</Text>;
    } else {
      custo = <Text style={[tx(14.5, C.ink2), NUM]}>{brl(l.custo)}</Text>;
      lucro = (
        <View style={{ alignItems: "flex-end" }}>
          <Text style={[tx(14.5, C.ink, "700"), NUM]}>
            {brl(l.lucro)}{" "}
            <Text style={tx(13, corDoLucro(l.lucro), "700")}>{margemTexto(l.margem_pct)}</Text>
          </Text>
          {nota ? <Text style={[tx(12.5, C.warn, "400", { marginTop: 3 }), NUM]}>{nota}</Text> : null}
        </View>
      );
    }
  }

  return (
    <Pressable
      testID={"vendas-linha-" + v.id}
      onPress={() => onAbrir(v)}
      accessibilityRole="button"
      accessibilityLabel={"Abrir a venda" + (v.sale_number ? " nº " + v.sale_number : "")}
      style={({ hovered }: any) => [{ flexDirection: "row", alignItems: "stretch", borderTopWidth: 1, borderTopColor: C.line, backgroundColor: hovered ? C.d2 : "transparent" }]}
    >
      <View style={[celula, { width: W.data }, apagado]}>
        <Text style={tx(14.5, C.ink, "700")}>{data}</Text>
        <Text style={tx(12.5, C.ink3, "400", { marginTop: 3 })}>{hora}</Text>
      </View>
      <View style={[celula, { flex: 1, minWidth: 0 }, apagado]}>
        <NomeESelos v={v} comLoja={comLoja} tamanho={14.5} />
        <Text numberOfLines={1} style={tx(12.5, C.ink3, "400", { marginTop: 3 })}>{metaDaVenda(v, false)}</Text>
      </View>
      <View style={[celula, { width: W.fat, alignItems: "flex-end", gap: 6 }]}>
        {troca ? (
          <>
            <Text style={[tx(14.5, COR_TROCA, "700"), NUM]}>{valorDaTroca(v)}</Text>
            <Text style={[tx(12.5, C.ink3), NUM]}>líquido</Text>
          </>
        ) : soDeVale(v) ? (
          <>
            <Text style={[tx(14.5, C.ink2, "700"), NUM, cancelada ? ({ textDecorationLine: "line-through", opacity: 0.6 } as any) : null]}>{brl(v.vale_presente_vendido || 0)}</Text>
            <Text style={[tx(12.5, C.ink3), NUM]}>{NOME_DO_VALE}</Text>
          </>
        ) : (
          <Text style={[tx(14.5, C.ink, "700"), NUM, cancelada ? ({ textDecorationLine: "line-through", opacity: 0.6 } as any) : null]}>{brl(v.total_amount)}</Text>
        )}
        {cancelada ? <BotaoExcluir venda={v} onExcluir={onExcluir} /> : null}
      </View>
      {comLucro ? (
        troca ? (
          <View testID={"vendas-linha-lucro-" + v.id} style={[celula, { width: W.custo + W.lucro, alignItems: "flex-end" }]}>{custo}</View>
        ) : (
          <>
            <View style={[celula, { width: W.custo, alignItems: "flex-end" }, apagado]}>{custo}</View>
            <View testID={"vendas-linha-lucro-" + v.id} style={[celula, { width: W.lucro, alignItems: "flex-end" }, apagado]}>{lucro}</View>
          </>
        )
      ) : null}
    </Pressable>
  );
}

function CabecalhoDaTabela({ comLucro }: { comLucro: boolean }) {
  const th = { paddingTop: 14, paddingBottom: 10, paddingHorizontal: 16 };
  return (
    <View testID="vendas-tabela-cabecalho" style={{ flexDirection: "row", borderBottomWidth: 1, borderBottomColor: C.line2 }} {...(WEB ? ({ role: "row" } as any) : {})}>
      <View style={[th, { width: W.data }]}><Text style={TH}>Data</Text></View>
      <View style={[th, { flex: 1 }]}><Text style={TH}>Venda</Text></View>
      <View style={[th, { width: W.fat }]}><Text style={[TH, NUM]}>Faturamento</Text></View>
      {comLucro ? <View testID="vendas-col-custo" style={[th, { width: W.custo }]}><Text style={[TH, NUM]}>Custo</Text></View> : null}
      {comLucro ? <View testID="vendas-col-lucro" style={[th, { width: W.lucro }]}><Text style={[TH, NUM]}>Lucro</Text></View> : null}
    </View>
  );
}

// ── Celular: linha ──────────────────────────────────────────────────
function LinhaEstreita({ v, comLucro, comLoja, primeira, onAbrir, onExcluir }: { v: LinhaDaLista; comLucro: boolean; comLoja: boolean; primeira: boolean; onAbrir: (v: LinhaDaLista) => void; onExcluir: (v: LinhaDaLista) => void }) {
  const s = situacaoDaVenda(v);
  const cancelada = s === "cancelada";
  const troca = s === "troca";
  const l = v.lucro;
  const { data, hora } = dataEHora(v.created_at);
  const nota = notaDaLinha(l);
  const apagado = cancelada ? { opacity: 0.6 } : null;

  let segunda: React.ReactNode = null;
  if (comLucro) {
    if (soDeVale(v)) segunda = null;
    else if (troca) segunda = <Text style={tx(13, C.ink3, "400", { marginTop: 6 })}>Troca fica fora do lucro</Text>;
    else if (s === "sem_custo") segunda = <View style={{ marginTop: 6, alignItems: "flex-start" }}><SeloSemCusto testID={"vendas-sem-custo-" + v.id} /></View>;
    else if ((s === "ok" || s === "parcial") && l) {
      segunda = (
        <>
          <Text testID={"vendas-linha-lucro-" + v.id} style={tx(13, C.ink2, "400", { marginTop: 6 })}>
            {"custo " + brl(l.custo) + " · lucro "}
            <Text style={tx(13, C.ink, "700")}>{brl(l.lucro)}</Text>{" "}
            <Text style={tx(13, corDoLucro(l.lucro), "700")}>{margemTexto(l.margem_pct)}</Text>
          </Text>
          {nota ? <Text style={tx(12, C.warn, "400", { marginTop: 3 })}>{nota}</Text> : null}
        </>
      );
    }
  }

  return (
    <Pressable
      testID={"vendas-linha-" + v.id}
      onPress={() => onAbrir(v)}
      accessibilityRole="button"
      accessibilityLabel={"Abrir a venda" + (v.sale_number ? " nº " + v.sale_number : "")}
      style={{ flexDirection: "row", gap: 12, paddingVertical: 14, paddingHorizontal: 16, borderTopWidth: primeira ? 0 : 1, borderTopColor: C.line }}
    >
      <View style={[{ width: 42 }, apagado]}>
        <Text style={tx(13, C.ink, "700")}>{data}</Text>
        <Text style={tx(12, C.ink3)}>{hora}</Text>
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
          <View style={[{ flex: 1, minWidth: 0 }, apagado]}><NomeESelos v={v} comLoja={comLoja} tamanho={15} /></View>
          {troca
            ? <Text style={[tx(15, COR_TROCA, "700"), NUM]}>{valorDaTroca(v)}</Text>
            : <Text style={[tx(15, C.ink, "700"), NUM, cancelada ? ({ textDecorationLine: "line-through", opacity: 0.6 } as any) : null]}>{brl(soDeVale(v) ? v.vale_presente_vendido || 0 : v.total_amount)}</Text>}
        </View>
        {/* 22/12/2026: produtos e vale juntos usam duas linhas, para o valor do vale não ser cortado. */}
        <Text numberOfLines={!soDeVale(v) && Number(v.vale_presente_vendido) > 0 ? 2 : 1} style={[tx(12.5, C.ink3, "400", { marginTop: 2 }), apagado]}>{metaDaVenda(v, true)}</Text>
        {segunda}
        {cancelada ? <View style={{ marginTop: 8, alignItems: "flex-start" }}><BotaoExcluir venda={v} onExcluir={onExcluir} /></View> : null}
      </View>
    </Pressable>
  );
}

export function ListaDeVendas({ vendas, comLucro, comLoja, celular, onAbrir, onExcluir, rodape }: ListaProps) {
  return (
    <View
      testID="vendas-lista"
      accessibilityLabel="Vendas do período"
      style={[superficie("glass", celular ? 24 : 26), { overflow: "hidden" }, animaRise(0.05)]}
    >
      {celular ? (
        vendas.map((v, i) => <LinhaEstreita key={v.id} v={v} comLucro={comLucro} comLoja={comLoja} primeira={i === 0} onAbrir={onAbrir} onExcluir={onExcluir} />)
      ) : (
        <View style={WEB ? ({ overflowX: "auto" } as any) : null}>
          <View style={{ minWidth: comLucro ? 760 : 0 }}>
            <CabecalhoDaTabela comLucro={comLucro} />
            {vendas.map((v) => <LinhaLarga key={v.id} v={v} comLucro={comLucro} comLoja={comLoja} onAbrir={onAbrir} onExcluir={onExcluir} />)}
          </View>
        </View>
      )}
      {rodape || null}
    </View>
  );
}

/** Rodapé da paginação (30 por página), com as pílulas do quadro. */
export function PaginacaoDeVendas({ pagina, totalDePaginas, primeira, ultima, total, podeVoltar, podeAvancar, ocupado, irPara }: {
  pagina: number; totalDePaginas: number; primeira: number; ultima: number; total: number;
  podeVoltar: boolean; podeAvancar: boolean; ocupado: boolean; irPara: (p: number) => void;
}) {
  return (
    <View testID="vendas-paginacao" style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 14, paddingHorizontal: 16, borderTopWidth: 1, borderTopColor: C.line }}>
      <Pilula peq disabled={!podeVoltar || ocupado} onPress={() => { if (podeVoltar) irPara(pagina - 1); }} testID="vendas-pagina-anterior">‹ Anterior</Pilula>
      <View style={{ flex: 1, alignItems: "center" }}>
        <Text style={tx(14, C.ink, "700")}>Página {pagina + 1} de {totalDePaginas}</Text>
        <Text style={tx(12.5, C.ink3)}>{primeira}–{ultima} de {pluralize(total, "venda", "vendas")}</Text>
      </View>
      <Pilula peq disabled={!podeAvancar || ocupado} onPress={() => { if (podeAvancar) irPara(pagina + 1); }} testID="vendas-pagina-proxima">Próxima ›</Pilula>
    </View>
  );
}

// ── Consolidado: "Por empresa" ──────────────────────────────────────
export function PorEmpresa({ lojas, comLucro, rotuloDoPeriodo, celular }: {
  lojas: SalesBreakdown[]; comLucro: boolean; rotuloDoPeriodo: string; celular: boolean;
}) {
  const wFat = celular ? 96 : 140;
  const wCusto = celular ? 0 : 130;
  const wLucro = celular ? 120 : 190;
  const th = { paddingTop: 14, paddingBottom: 10, paddingHorizontal: celular ? 10 : 16 };
  const td = { paddingVertical: 14, paddingHorizontal: celular ? 10 : 16, justifyContent: "center" as const };
  return (
    <View testID="vendas-por-empresa" style={[superficie("glass", celular ? 24 : 26), { overflow: "hidden", paddingBottom: 10 }]}>
      <View style={{ paddingTop: 20, paddingHorizontal: celular ? 16 : 24, paddingBottom: 10 }}>
        <Text accessibilityRole="header" {...({ "aria-level": 2 } as any)} style={tx(celular ? 17 : 19, C.ink, "700", { letterSpacing: -0.285 })}>Por empresa</Text>
        <Text style={tx(13.5, C.ink3, "400", { marginTop: 2 })}>{rotuloDoPeriodo}</Text>
      </View>
      <View style={{ flexDirection: "row", borderBottomWidth: 1, borderBottomColor: C.line2 }}>
        <View style={[th, { flex: 1 }]}><Text style={TH}>Loja</Text></View>
        <View style={[th, { width: wFat }]}><Text style={[TH, NUM]}>Faturamento</Text></View>
        {comLucro && !celular ? <View style={[th, { width: wCusto }]}><Text style={[TH, NUM]}>Custo</Text></View> : null}
        {comLucro ? <View style={[th, { width: wLucro }]}><Text style={[TH, NUM]}>Lucro</Text></View> : null}
      </View>
      {lojas.map((b, i) => {
        const l = b.lucro;
        const fat = comLucro && l ? l.faturamento : b.revenue;
        return (
          <View key={b.company_id} testID={"vendas-por-empresa-" + b.company_id} style={{ flexDirection: "row", borderTopWidth: i === 0 ? 0 : 1, borderTopColor: C.line }}>
            <View style={[td, { flex: 1, minWidth: 0 }]}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <Text numberOfLines={1} style={[tx(14.5, C.ink, "700"), { flexShrink: 1 }]}>{b.company_name}</Text>
                {b.is_primary ? (
                  <View style={{ height: 22, paddingHorizontal: 10, borderRadius: 999, justifyContent: "center", backgroundColor: C.chip }}>
                    <Text style={tx(11, C.chipt, "600")}>Principal</Text>
                  </View>
                ) : null}
              </View>
              <Text style={tx(12.5, C.ink3, "400", { marginTop: 3 })}>
                {pluralize(b.total_sales, "venda", "vendas")}
                {b.cancelled_sales > 0 ? " · " + pluralize(b.cancelled_sales, "cancelada", "canceladas") : ""}
                {" · ticket " + brl(b.avg_ticket)}
              </Text>
            </View>
            <View style={[td, { width: wFat, alignItems: "flex-end" }]}><Text style={[tx(14.5, C.ink, "700"), NUM]}>{brl(fat)}</Text></View>
            {comLucro && !celular ? (
              <View style={[td, { width: wCusto, alignItems: "flex-end" }]}><Text style={[tx(14.5, C.ink2), NUM]}>{l && l.custo != null ? brl(l.custo) : "—"}</Text></View>
            ) : null}
            {comLucro ? (
              <View style={[td, { width: wLucro, alignItems: "flex-end" }]}>
                {l && l.lucro != null ? (
                  <Text style={[tx(14.5, C.ink, "700"), NUM]}>
                    {brl(l.lucro)}{" "}
                    <Text style={tx(13, corDoLucro(l.lucro), "700")}>{margemTexto(l.margem_pct)}</Text>
                  </Text>
                ) : <Text style={[tx(14.5, C.ink3), NUM]}>—</Text>}
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}
