// ============================================================
// AURA. — Validades (perfumaria, fase 1, 18/12/2026)
//
// Mockup perfumaria.html, tela 3, na linguagem Vidro das telas recentes
// (Para conferir, Configurações). Quatro cartões (vencidos na prateleira,
// vencem em 30 e em 60 dias, testers abertos), a lista dos lotes e o que
// fazer com cada um:
//   - vencido: "Tirar do estoque" (modal BaixaDoLote);
//   - vence em até 60 dias: "Fazer promoção" — o assistente De/Por que já
//     existe (CriarPromocaoModal), aberto com o produto marcado.
// "Chegou mercadoria" abre o mesmo wizard do Estoque. A tela é sempre de
// uma loja escolhida (no consolidado a rota pede a loja antes, com
// RequireCompanyScope). Quem tem mais de uma loja ganha a escolha
// "[loja] / Todas as lojas": "Todas as lojas" lê GET /me/validades e mostra
// a coluna Loja; a baixa vai para a loja da linha.
//
// Sem hover-reveal: as ações ficam sempre à vista (regra 7). Abaixo de
// 700 px a lista vira cartões.
// ============================================================
import React, { useMemo, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuthStore } from "@/stores/auth";
import { useVisibleModules } from "@/hooks/useVisibleModules";
import { useEstoqueConsulta } from "@/hooks/useEstoqueConsulta";
import { useProducts } from "@/hooks/useProducts";
import { nomeDaLojaDe } from "@/utils/nomeDaLoja";
import { fmtQty } from "@/utils/matconUnits";
import { validadesApi, type LoteDaLista, type RespostaValidades } from "@/services/validadesApi";
import {
  TEXTOS_VALIDADES as T, acaoDoLote, cartoesDoResumo, nomeDoLote, num, ordenarLotes, textoDaColunaValidade,
} from "@/utils/validades";
import { AVISO_CFG as AVISO, C, ESCURO, MONO, WEB, alvo, estiloSpot, superficie, tx, useCfgBase } from "@/components/screens/configuracoes/casca/cfgVisual";
import { Meta, TituloCfg } from "@/components/screens/configuracoes/casca/cfgUi";
import { PilulaEscolha } from "@/components/screens/configuracoes/casca/pecas";
import { WebPortal } from "@/components/WebPortal";
import { CriarPromocaoModal } from "@/components/screens/blackfriday/dePor/CriarPromocaoModal";
import { ChegouMercadoriaModal } from "@/components/screens/estoque/chegou/ChegouMercadoriaModal";
import { BaixaDoLote } from "./BaixaDoLote";

const BOTAO_GRADIENTE = "linear-gradient(135deg,#8b5cf6,#7c3aed 45%,#6d28d9)";
const ERRO = ESCURO ? { fundo: "rgba(255,120,120,.12)", tinta: "#ff9b9b", linha: "rgba(255,120,120,.4)" } : { fundo: "rgba(180,35,24,.08)", tinta: "#b42318", linha: "rgba(180,35,24,.3)" };

export const validadesQueryKey = (escopo: string) => ["validades", escopo];

function Botao({ children, onPress, primario, testID }: { children: string; onPress: () => void; primario?: boolean; testID?: string }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      testID={testID}
      style={({ hovered }: any) => ({
        minHeight: alvo(40), paddingHorizontal: 16, borderRadius: 999, alignItems: "center", justifyContent: "center",
        ...(primario
          ? { backgroundColor: "#7c3aed", ...(WEB ? { backgroundImage: BOTAO_GRADIENTE, boxShadow: "inset 0 1px 0 rgba(255,255,255,.4), 0 8px 20px rgba(124,58,237,.3)" } : null) }
          : { borderWidth: 1, borderColor: C.line2, backgroundColor: hovered ? C.sel : C.d2 }),
      })}
    >
      <Text style={tx(13.5, primario ? "#fff" : C.ink, "600", { whiteSpace: "nowrap" })}>{children}</Text>
    </Pressable>
  );
}

function Acao({ children, onPress, testID }: { children: string; onPress: () => void; testID: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" testID={testID} hitSlop={6}
      style={({ hovered }: any) => ({ minHeight: alvo(32), justifyContent: "center", paddingHorizontal: 4, opacity: hovered ? 0.8 : 1 })}>
      <Text style={tx(13.5, C.acc, "700", { whiteSpace: "nowrap" })}>{children}</Text>
    </Pressable>
  );
}

function EtiquetaValidade({ lote }: { lote: LoteDaLista }) {
  const vencido = lote.situacao === "vencido";
  const cor = vencido ? ERRO : lote.situacao === "ate_30" ? { fundo: AVISO.fundo, tinta: AVISO.tinta, linha: AVISO.linha } : null;
  const texto = textoDaColunaValidade(lote);
  if (!cor) return <Text style={tx(13.5, C.ink2, "500", { fontFamily: MONO })}>{texto}</Text>;
  return (
    <View style={{ alignSelf: "flex-start", paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, borderWidth: 1, borderColor: cor.linha, backgroundColor: cor.fundo }}>
      <Text style={tx(12.5, cor.tinta, "600", { whiteSpace: "nowrap" })}>{texto}</Text>
    </View>
  );
}

function Cartoes({ resumo, compacto }: { resumo: RespostaValidades["resumo"] | undefined; compacto: boolean }) {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 22 }}>
      {cartoesDoResumo(resumo).map((c) => (
        <View key={c.id} testID={"validades-cartao-" + c.id}
          style={[superficie("dry", 18), { flexBasis: compacto ? "46%" : 0, flexGrow: 1, minWidth: 140, padding: 14, gap: 6 },
            c.tom === "erro" ? { borderColor: ERRO.linha } : c.tom === "aviso" ? { borderColor: AVISO.linha } : null]}>
          <Text style={tx(12.5, c.tom === "erro" ? ERRO.tinta : c.tom === "aviso" ? AVISO.tinta : C.ink3, "600")}>{c.rotulo}</Text>
          <Text style={tx(compacto ? 20 : 24, C.ink, "800", { letterSpacing: -0.5 })}>{c.valor}</Text>
        </View>
      ))}
    </View>
  );
}

type Linha = { lote: LoteDaLista; lojaId: string; lojaNome: string | null };

const COLUNAS = { lote: 110, validade: 110, qtd: 80, acao: 200, loja: 150 };

function LinhaDaLista({ l, compacto, comLoja, podeTirar, podePromo, aoTirar, aoPromo }: {
  l: Linha; compacto: boolean; comLoja: boolean; podeTirar: boolean; podePromo: boolean; aoTirar: () => void; aoPromo: () => void;
}) {
  const { lote } = l;
  const acao = acaoDoLote(lote);
  const botao = acao === "tirar"
    ? (podeTirar ? <Acao onPress={aoTirar} testID={"validades-tirar-" + lote.id}>{T.tirar}</Acao> : null)
    : (podePromo ? <Acao onPress={aoPromo} testID={"validades-promocao-" + lote.id}>{T.promocao}</Acao> : null);
  if (compacto) {
    return (
      <View testID={"validades-linha-" + lote.id} style={{ paddingVertical: 12, borderTopWidth: 1, borderTopColor: C.line, gap: 6 }}>
        <Text style={tx(15, C.ink, "700", { lineHeight: 20 })}>{nomeDoLote(lote)}</Text>
        {comLoja && l.lojaNome ? <Text style={tx(12.5, C.ink3)}>{l.lojaNome}</Text> : null}
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <EtiquetaValidade lote={lote} />
          <Text style={tx(13, C.ink3, "500", { fontFamily: MONO })}>{(lote.lote ? T.colLote + " " + lote.lote : T.semLote) + " · " + fmtQty(num(lote.quantidade)) + " un."}</Text>
        </View>
        {botao ? <View style={{ alignItems: "flex-start" }}>{botao}</View> : null}
      </View>
    );
  }
  return (
    <View testID={"validades-linha-" + lote.id} style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48, paddingVertical: 8, borderTopWidth: 1, borderTopColor: C.line }}>
      <Text style={tx(14.5, C.ink, "700", { flex: 1, minWidth: 0 })} numberOfLines={2}>{nomeDoLote(lote)}</Text>
      {comLoja ? <Text style={tx(13.5, C.ink2, "400", { width: COLUNAS.loja })} numberOfLines={1}>{l.lojaNome || ""}</Text> : null}
      <Text style={tx(13.5, C.ink2, "500", { width: COLUNAS.lote, fontFamily: MONO })} numberOfLines={1}>{lote.lote || "—"}</Text>
      <View style={{ width: COLUNAS.validade }}><EtiquetaValidade lote={lote} /></View>
      <Text style={tx(14, C.ink, "600", { width: COLUNAS.qtd, textAlign: "right", fontFamily: MONO })}>{fmtQty(num(lote.quantidade))}</Text>
      <View style={{ width: COLUNAS.acao, alignItems: "flex-end" }}>{botao}</View>
    </View>
  );
}

function Cabecalho({ comLoja }: { comLoja: boolean }) {
  const h = (t: string, extra?: any) => <Text style={[{ fontFamily: MONO, fontSize: 11.5, letterSpacing: 1.1, textTransform: "uppercase", color: C.ink3 }, extra]}>{t}</Text>;
  return (
    <View testID="validades-cabecalho" style={{ flexDirection: "row", gap: 12, paddingBottom: 8 }}>
      <View style={{ flex: 1 }}>{h(T.colProduto)}</View>
      {comLoja ? <View style={{ width: COLUNAS.loja }}>{h(T.colLoja)}</View> : null}
      <View style={{ width: COLUNAS.lote }}>{h(T.colLote)}</View>
      <View style={{ width: COLUNAS.validade }}>{h(T.colValidade)}</View>
      <View style={{ width: COLUNAS.qtd }}>{h(T.colQtd, { textAlign: "right" })}</View>
      <View style={{ width: COLUNAS.acao }}>{h(T.colAcao, { textAlign: "right" })}</View>
    </View>
  );
}

/** O wizard do Estoque precisa da lista de produtos: só busca quando abre. */
function ChegouAqui({ companyId, lojaNome, semCusto, onClose, onFeito }: { companyId: string; lojaNome: string | null; semCusto: boolean; onClose: () => void; onFeito: () => void }) {
  const { products } = useProducts() as any;
  return <ChegouMercadoriaModal visible companyId={companyId} lojaNome={lojaNome} products={products || []} semCusto={semCusto} onClose={onClose} onFeito={onFeito} />;
}

export function TelaValidades() {
  useCfgBase();
  const { width } = useWindowDimensions();
  const [largura, setLargura] = useState<number | null>(null);
  const compacto = (largura ?? (width <= 768 ? width : width - 240)) < 700;
  const qc = useQueryClient();
  const token = useAuthStore((s: any) => s.token);
  const company = useAuthStore((s: any) => s.company);
  const disponiveis = useAuthStore((s: any) => s.availableCompanies) || [];
  const isDemo = !!useAuthStore((s: any) => s.isDemo);
  const modulos = useVisibleModules();
  const { consulta, semCusto } = useEstoqueConsulta();

  const variasLojas = Array.isArray(disponiveis) && disponiveis.length > 1;
  const [todas, setTodas] = useState<boolean>(false);
  const doGrupo = variasLojas && todas;
  const cid: string | undefined = company?.id ? String(company.id) : undefined;
  const escopo = doGrupo ? "grupo" : "loja:" + (cid || "");

  const q = useQuery({
    queryKey: validadesQueryKey(escopo),
    queryFn: () => (doGrupo ? validadesApi.doGrupo() : validadesApi.daLoja(cid as string, 60)),
    enabled: !!token && (doGrupo || !!cid),
    staleTime: 30000,
  });

  const [baixa, setBaixa] = useState<Linha | null>(null);
  const [promo, setPromo] = useState<Linha | null>(null);
  const [chegou, setChegou] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  const linhas: Linha[] = useMemo(() => ordenarLotes(q.data?.lotes).map((lote) => ({
    lote,
    lojaId: lote.loja?.id ? String(lote.loja.id) : (cid || ""),
    lojaNome: lote.loja?.nome || null,
  })), [q.data, cid]);

  const podeTirar = !consulta && !isDemo;
  // De/Por: o assistente usa os produtos da loja aberta; no "Todas as lojas"
  // só a linha da loja aberta oferece a promoção.
  const podePromoNa = (l: Linha) => !consulta && !isDemo && modulos.has("black_friday") && (!doGrupo || l.lojaId === cid);
  const podeChegou = !isDemo && !consulta && !!cid;
  const comLoja = doGrupo;

  function recarregar() {
    qc.invalidateQueries({ queryKey: ["validades"] });
  }

  return (
    <ScrollView testID="validades" style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ flexGrow: 1 }} {...(WEB ? ({ dataSet: { cfgRoot: "1" } } as any) : {})}>
      <View onLayout={(e: any) => { const w = Math.round(e?.nativeEvent?.layout?.width || 0); if (w > 0 && w !== largura) setLargura(w); }}
        style={{ flexGrow: 1, width: "100%", maxWidth: 1180, alignSelf: "center", paddingHorizontal: compacto ? 16 : 32, paddingTop: compacto ? 22 : 32, paddingBottom: 48 }}>
        {WEB ? (
          <View style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, overflow: "hidden", pointerEvents: "none" } as any}>
            <View style={estiloSpot({ left: "-10%", top: -120, width: 900, height: 620 })} />
            <View style={estiloSpot({ left: "60%", top: 420, width: 640, height: 520, opacity: 0.55 })} />
          </View>
        ) : null}

        <Meta style={{ marginBottom: 10 }}>{T.meta}</Meta>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <View style={{ flex: 1, minWidth: 200 }}><TituloCfg tamanho={compacto ? 34 : 46} testID="validades-titulo">{T.titulo}</TituloCfg></View>
          {podeChegou ? <Botao primario onPress={() => setChegou(true)} testID="validades-chegou">{T.chegou}</Botao> : null}
        </View>

        {variasLojas ? (
          <View accessibilityRole="radiogroup" accessibilityLabel={T.colLoja} style={{ flexDirection: "row", gap: 6, flexWrap: "wrap", marginTop: 16 }} testID="validades-escopo">
            <PilulaEscolha ligada={!todas} onPress={() => setTodas(false)} testID="validades-esta-loja">{nomeDaLojaDe(company) || "Sua loja"}</PilulaEscolha>
            <PilulaEscolha ligada={todas} onPress={() => setTodas(true)} testID="validades-todas">{T.todasAsLojas}</PilulaEscolha>
          </View>
        ) : null}

        {q.isLoading ? (
          <View style={{ paddingVertical: 40, alignItems: "center" }}><ActivityIndicator color={C.acc} /></View>
        ) : q.isError ? (
          <View testID="validades-erro" style={[superficie("glass", 22), { marginTop: 22, padding: 18, flexDirection: "row", alignItems: "center", gap: 14, flexWrap: "wrap" }]}>
            <Text style={tx(14, C.ink2, "400", { flex: 1, minWidth: 200 })}>{T.erroAoCarregar}</Text>
            <Botao onPress={() => { void q.refetch(); }} testID="validades-tentar">{T.tentarDeNovo}</Botao>
          </View>
        ) : (
          <>
            <Cartoes resumo={q.data?.resumo} compacto={compacto} />
            <View style={[superficie("glass", 22), { marginTop: 16, padding: compacto ? 12 : 18 }]}>
              {linhas.length === 0 ? (
                <View testID="validades-vazio" style={{ paddingVertical: 24, paddingHorizontal: 4, gap: 6 }}>
                  <Text style={tx(15, C.ink, "700")}>{T.vazioTitulo}</Text>
                  <Text style={tx(14, C.ink2, "400", { lineHeight: 21, maxWidth: 620 })}>{T.vazioTexto}</Text>
                </View>
              ) : (
                <>
                  {!compacto ? <Cabecalho comLoja={comLoja} /> : null}
                  {linhas.map((l) => (
                    <LinhaDaLista key={l.lojaId + ":" + l.lote.id} l={l} compacto={compacto} comLoja={comLoja}
                      podeTirar={podeTirar} podePromo={podePromoNa(l)}
                      aoTirar={() => { setAviso(null); setBaixa(l); }} aoPromo={() => setPromo(l)} />
                  ))}
                </>
              )}
            </View>
          </>
        )}

        {aviso ? <Text role="status" testID="validades-aviso" style={tx(13.5, C.ok, "600", { marginTop: 12 })}>{aviso}</Text> : null}
        <Text testID="validades-rodape" style={tx(12.5, C.ink3, "400", { marginTop: 12, lineHeight: 18, maxWidth: 760 })}>{T.rodape}</Text>
      </View>

      {baixa ? (
        <BaixaDoLote
          lote={baixa.lote}
          companyId={baixa.lojaId}
          onFechar={() => setBaixa(null)}
          onFeito={(n) => { setBaixa(null); setAviso(T.baixaFeita(fmtQty(n))); recarregar(); }}
          onRecarregar={recarregar}
        />
      ) : null}

      <WebPortal active={!!promo && !!cid}>
        {promo && cid ? (
          <CriarPromocaoModal companyId={cid} preSelecionados={[String(promo.lote.product_id)]} onFechar={() => setPromo(null)} onAplicada={recarregar} />
        ) : null}
      </WebPortal>

      {chegou && podeChegou && cid ? (
        <ChegouAqui companyId={cid} lojaNome={nomeDaLojaDe(company) || null} semCusto={semCusto} onClose={() => setChegou(false)} onFeito={recarregar} />
      ) : null}
    </ScrollView>
  );
}
