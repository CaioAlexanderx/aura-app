// ============================================================
// AURA. — Nota com cores e tamanhos: o cartão de cada modelo (28/12/2026)
//
// Computador: cabeçalho com nome, preço e situação, que abre no lugar.
// Celular: cartão da lista, e o modelo em tela própria. As linhas sem cor e
// tamanho têm a linha delas. Tudo memorizado: numa nota grande, mudar um
// modelo redesenha só ele.
// ============================================================
import { memo, useState, type ReactNode } from "react";
import { View, Text, Pressable } from "react-native";
import { fmtQty } from "@/utils/matconUnits";
import { LOTE_VAZIO } from "@/utils/loteValidade";
import { CamposDoLote } from "../../CamposDoLote";
import type { ProdutoDaLoja } from "../chegouRegras";
import { TEXTOS_CHEGOU as T } from "../textosChegou";
import { TM } from "./textosModelos";
import { C, MONO, PINTA_SO_NA_TELA, t } from "./visualModelos";
import { Botao, Campo, CampoDinheiro, CampoQuantidade, Elo, Moldura, Selo, SoLeitura, Traco } from "./pecas";
import { CampoDeMinimo, CampoDePreco, CampoDoCodigoInterno, CamposDeNcm, CorpoDoModelo, type PropsDoCorpo } from "./CorpoDoModelo";
import { PerguntaQual } from "./PerguntaQual";
import { PainelDeCorETamanho, PainelDeLigar, type TipoDePainel } from "./PaineisDoModelo";
import {
  avisoDoCartao, brl, custoForaDoComum, daLoja, estoqueDaCelula, oQueGrava, pecasDe, seloDaSituacao, semAgruparEste, subtitulo, textoAchado,
} from "./vistaModelos";
import type { AcaoDoModelo, ErroNoModelo, Modelo } from "./tipos";

const temPrecoNoCartao = (m: Modelo) => m.tipo === "novo" && !m.foraDaEntrada;
const bordaDo = (m: Modelo, comErro: boolean) => (comErro ? C.red : m.situacao === "pergunta" ? C.amber : C.cel);
const doModelo = (erros: ErroNoModelo[]) => erros.filter((e) => e.corId === undefined && e.tamanho === undefined);

// ── Pergunta, resposta, aviso e erro ─────────────────────────
function Recados({ m, estreito, semAgrupar, erros, aoMudar, aoEscolher, naTela }: {
  m: Modelo; estreito: boolean; semAgrupar: boolean; erros: ErroNoModelo[]; aoMudar: (a: AcaoDoModelo) => void; aoEscolher: (modeloId: string) => void; naTela?: boolean;
}) {
  const margem = naTela ? {} : { marginHorizontal: estreito ? 12 : 14, marginBottom: 12 };
  const aviso = avisoDoCartao(m, semAgrupar);
  const comPerguntas = !m.foraDaEntrada && !semAgruparEste(m, semAgrupar);
  return (
    <>
      {doModelo(erros).map((e, i) => (
        <View key={"e" + i} accessibilityRole="alert" style={[{ paddingVertical: 10, paddingHorizontal: 12, borderRadius: 11, backgroundColor: C.redD, borderWidth: 1, borderColor: C.red }, margem]} testID={"modelo-" + m.id + "-erro"}>
          <Text style={t(12.5, C.redT, "600", { lineHeight: 18 })}>{e.texto}</Text>
        </View>
      ))}
      {comPerguntas ? m.perguntas.map((q) => q.resposta === null && q.tipo === "variante" ? (
        <View key={q.id} testID={"modelo-" + m.id + "-pergunta-" + q.id} style={[{ padding: 12, paddingHorizontal: estreito ? 12 : 14, borderRadius: 12, backgroundColor: C.amberD, borderWidth: 1, borderColor: C.amber, gap: 10 }, margem]}>
          <PerguntaQual m={m} q={q} estreito={estreito} aoMudar={aoMudar} aoEscolher={aoEscolher} />
        </View>
      ) : q.resposta === null ? (
        <View
          key={q.id} testID={"modelo-" + m.id + "-pergunta-" + q.id}
          style={[{ padding: 12, borderRadius: 12, backgroundColor: C.amberD, borderWidth: 1, borderColor: C.amber, gap: 8 }, estreito ? null : { paddingHorizontal: 14, flexDirection: "row", alignItems: "center", gap: 12, flexWrap: "wrap" }, margem] as any}
        >
          <View style={estreito ? { gap: 8 } : { flexGrow: 1, flexShrink: 1, flexBasis: 300, minWidth: 0, gap: 2 }}>
            <Text style={t(14, C.amberT, "700", { lineHeight: 19 })}>{q.texto}</Text>
            {q.apoio ? <Text style={t(12.5, C.ink2, "400", { lineHeight: 18 })}>{q.apoio}</Text> : null}
          </View>
          {q.opcoes.map((o) => (
            <Botao
              key={o.id} texto={o.rotulo} ao={() => aoMudar({ tipo: "responder", modeloId: m.id, perguntaId: q.id, resposta: o.id })}
              altura={estreito ? 44 : 40} tipo="cheio" testID={"modelo-" + m.id + "-responde-" + o.id}
              estilo={{ paddingVertical: 6, borderWidth: 1.5, borderColor: C.amber, borderRadius: estreito ? 11 : 10, flexShrink: 1 }} estiloTexto={{ fontWeight: "700", fontSize: estreito ? 13.5 : 13 }}
            />
          ))}
        </View>
      ) : (
        <View key={q.id} style={[{ flexDirection: "row", alignItems: "center", gap: 8 }, estreito ? null : { flexWrap: "wrap" }, margem, estreito && !naTela ? { marginHorizontal: 14, marginBottom: 8 } : null] as any}>
          <Traco nome={q.falta ? "alert_circle" : "check"} tam={14} cor={q.falta ? C.amberT : C.greenT} grosso={q.falta ? 2.4 : 2.6} />
          <Text style={t(12.5, C.ink2, "400", { lineHeight: 17, flexShrink: 1, ...(estreito ? { flex: 1, minWidth: 0 } : {}) })}>
            {q.dito[q.resposta] || (q.opcoes.find((o) => o.id === q.resposta) || { rotulo: "" }).rotulo}
            {q.falta ? <Text style={{ color: C.amberT, fontWeight: "700" }} testID={"modelo-" + m.id + "-falta"}>{"  " + q.falta}</Text> : null}
          </Text>
          <Elo
            texto={TM.mudar} rotulo={TM.mudarResposta(q.texto)} altura={estreito ? 44 : 32} tam={estreito ? 13 : 12.5} estilo={estreito ? { paddingHorizontal: 6 } : null}
            ao={() => aoMudar({ tipo: "responder", modeloId: m.id, perguntaId: q.id, resposta: null })} testID={"modelo-" + m.id + "-mudar-" + q.id}
          />
        </View>
      )) : null}
      {aviso ? (
        <View style={[{ paddingVertical: 10, paddingHorizontal: 12, borderRadius: 11, backgroundColor: C.bg4 }, estreito ? { gap: 8 } : { flexDirection: "row", alignItems: "center", gap: 10, flexWrap: "wrap" }, margem] as any} testID={"modelo-" + m.id + "-aviso"}>
          <Text style={t(12.5, C.ink2, "400", { lineHeight: 18, ...(estreito ? {} : { flexGrow: 1, flexShrink: 1, flexBasis: 280, minWidth: 0 }) })}>{aviso.texto}</Text>
          <Botao texto={aviso.botao} ao={() => aoMudar(aviso.acao)} altura={estreito ? 44 : 36} tipo="cheio" estilo={{ alignSelf: estreito ? "flex-start" : "auto", paddingHorizontal: estreito ? 14 : 12, borderRadius: estreito ? 10 : 9 }} estiloTexto={{ fontSize: estreito ? 13 : 12.5 }} testID={"modelo-" + m.id + "-aviso-botao"} />
        </View>
      ) : null}
    </>
  );
}

// ── Computador ───────────────────────────────────────────────
export type PropsDoCartao = PropsDoCorpo & { aberto: boolean; aoAbrir: (modeloId: string) => void };

export const CartaoDoModelo = memo(function CartaoDoModelo(p: PropsDoCartao) {
  const { m, aoMudar, erros } = p;
  const comErro = erros.length > 0;
  const selo = seloDaSituacao(m, comErro);
  const aberto = p.aberto && !m.foraDaEntrada;
  const achado = textoAchado(m);
  return (
    <View
      {...({ role: "article" } as any)} testID={"modelo-" + m.id}
      style={[{ borderRadius: 16, borderWidth: 1.5, borderColor: bordaDo(m, comErro), backgroundColor: C.card, opacity: m.foraDaEntrada ? 0.72 : 1 }, aberto ? null : PINTA_SO_NA_TELA]}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, paddingHorizontal: 14, flexWrap: "wrap" }}>
        <Pressable
          onPress={() => p.aoAbrir(m.id)} disabled={m.foraDaEntrada} accessibilityRole="button" accessibilityLabel={aberto ? TM.fechar(m.nome) : TM.abrir(m.nome)}
          {...({ "aria-expanded": aberto } as any)} testID={"modelo-" + m.id + "-abrir"}
          style={{ flexShrink: 0, width: 40, height: 40, borderRadius: 10, borderWidth: 1, borderColor: C.line, alignItems: "center", justifyContent: "center" }}
        >
          <Traco nome="chevron_right" tam={16} cor={C.ink2} grosso={2.2} estilo={{ transform: "rotate(" + (aberto ? 90 : 0) + "deg)", transition: "transform .15s" }} />
        </Pressable>
        <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 260, minWidth: 0, gap: 1 }}>
          <NomeDoModelo m={m} aoMudar={aoMudar} estilo={{ height: 28, paddingHorizontal: 6, marginLeft: -7, borderRadius: 8, fontSize: 15 }} />
          <Text style={t(12, C.ink3)}>{subtitulo(m, p.semAgrupar)}</Text>
          {achado ? <Text style={t(11.5, C.greenT, "700")}>{achado}</Text> : null}
        </View>
        <Selo texto={daLoja(m) ? TM.jaNaLoja : TM.produtoNovo} tom={daLoja(m) ? "neutro" : "violeta"} />
        {temPrecoNoCartao(m) ? <CampoDePreco m={m} aoMudar={aoMudar} jeito="cartao" estilo={{ alignSelf: "auto" }} /> : null}
        <Selo texto={selo.texto} tom={selo.tom} icone={selo.icone} tam={12} estilo={{ minWidth: 104, paddingVertical: 6 }} testID={"modelo-" + m.id + "-situacao"} />
      </View>
      <Recados m={m} estreito={false} semAgrupar={p.semAgrupar} erros={erros} aoMudar={aoMudar} aoEscolher={p.aoEscolher} />
      {aberto ? (
        <View style={{ borderTopWidth: 1, borderTopColor: C.cel, padding: 14, gap: 14 }} testID={"modelo-" + m.id + "-corpo"}>
          <CorpoDoModelo {...p} />
        </View>
      ) : null}
    </View>
  );
});

function NomeDoModelo({ m, aoMudar, estilo }: { m: Modelo; aoMudar: (a: AcaoDoModelo) => void; estilo: any }) {
  if (!oQueGrava(m, false).nome) {
    return <SoLeitura texto={m.nome} testID={"modelo-" + m.id + "-nome-lido"} estilo={[estilo, { fontWeight: "700", marginLeft: 0, paddingHorizontal: 0 }]} />;
  }
  return (
    <Campo
      noLugar obrigatorio valor={m.nome} rotulo={TM.nome} testID={"modelo-" + m.id + "-nome"}
      ao={(nome) => aoMudar({ tipo: "mudarNome", modeloId: m.id, nome })} estilo={[{ width: "100%", fontWeight: "700" }, estilo]}
    />
  );
}

// ── Celular: cartão da lista ─────────────────────────────────
export const CartaoDoCelular = memo(function CartaoDoCelular({ m, semAgrupar, erros, aoMudar, aoEscolher, aoAbrir }: {
  m: Modelo; semAgrupar: boolean; erros: ErroNoModelo[]; aoMudar: (a: AcaoDoModelo) => void; aoEscolher: (modeloId: string) => void; aoAbrir: (modeloId: string) => void;
}) {
  const comErro = erros.length > 0;
  const selo = seloDaSituacao(m, comErro);
  const achado = textoAchado(m);
  return (
    <View testID={"modelo-" + m.id} style={[{ borderRadius: 16, borderWidth: 1.5, borderColor: bordaDo(m, comErro), backgroundColor: C.card, opacity: m.foraDaEntrada ? 0.72 : 1 }, PINTA_SO_NA_TELA]}>
      <Pressable
        onPress={() => aoAbrir(m.id)} disabled={m.foraDaEntrada} accessibilityRole="button" accessibilityLabel={TM.abrir(m.nome)} testID={"modelo-" + m.id + "-abrir"}
        style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 64, paddingVertical: 10, paddingRight: 8, paddingLeft: 14 }}
      >
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text style={t(14.5, C.ink, "700", { lineHeight: 19 })}>{m.nome}</Text>
          <Text style={t(12, C.ink3)}>{subtitulo(m, semAgrupar)}</Text>
          {achado ? <Text style={t(11.5, C.greenT, "700")}>{achado}</Text> : null}
        </View>
        <Selo texto={selo.texto} tom={selo.tom} estilo={{ paddingHorizontal: 9 }} testID={"modelo-" + m.id + "-situacao"} />
        <Traco nome="chevron_right" tam={16} cor={C.ink3} />
      </Pressable>
      <Recados m={m} estreito semAgrupar={semAgrupar} erros={erros} aoMudar={aoMudar} aoEscolher={aoEscolher} />
      {temPrecoNoCartao(m) ? <CampoDePreco m={m} aoMudar={aoMudar} jeito="lista" estilo={{ marginHorizontal: 12, marginBottom: 12 }} /> : null}
    </View>
  );
});

// ── Celular: o modelo em tela própria ────────────────────────
export function TelaDoModelo(p: PropsDoCorpo & { voltarPara: string; aoVoltar: () => void }) {
  const { m, erros, aoMudar } = p;
  const selo = seloDaSituacao(m, erros.length > 0);
  const achado = textoAchado(m);
  return (
    <View style={{ gap: 12 }} testID={"modelo-" + m.id + "-tela"}>
      <Pressable onPress={p.aoVoltar} accessibilityRole="button" testID="modelos-voltar-para-nota" style={{ alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 4, height: 44, marginTop: -8, marginBottom: -6, marginLeft: -6, paddingHorizontal: 8 }}>
        <Traco nome="chevron_left" tam={16} cor={C.violet3} grosso={2.2} />
        <Text style={t(13.5, C.violet3, "600")}>{p.voltarPara}</Text>
      </Pressable>
      <View style={{ gap: 4 }}>
        <NomeDoModelo m={m} aoMudar={aoMudar} estilo={{ height: 44, paddingHorizontal: 8, marginLeft: -9, borderRadius: 10, fontSize: 18 }} />
        <Text style={t(12.5, C.ink3)}>{subtitulo(m, p.semAgrupar)}</Text>
        {achado ? <Text style={t(12, C.greenT, "700")}>{achado}</Text> : null}
        <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap", paddingTop: 4 }}>
          <Selo texto={daLoja(m) ? TM.jaNaLoja : TM.produtoNovo} tom={daLoja(m) ? "neutro" : "violeta"} />
          <Selo texto={selo.texto} tom={selo.tom} />
        </View>
      </View>
      <Recados m={m} estreito naTela semAgrupar={p.semAgrupar} erros={erros} aoMudar={aoMudar} aoEscolher={p.aoEscolher} />
      {!m.foraDaEntrada ? <CorpoDoModelo {...p} /> : null}
    </View>
  );
}

// ── Sem cor e tamanho ────────────────────────────────────────
export type PropsDoUnico = {
  m: Modelo;
  estreito: boolean;
  semCusto: boolean;
  comLote: boolean;
  semAgrupar: boolean;
  erros: ErroNoModelo[];
  painel: TipoDePainel | null;
  produtos: ProdutoDaLoja[] | null;
  produto: ProdutoDaLoja | null;
  aoMudar: (a: AcaoDoModelo) => void;
  aoPainel: (modeloId: string, p: TipoDePainel | null) => void;
  aoEscolher: (modeloId: string) => void;
};

export const LinhaUnica = memo(function LinhaUnica(p: PropsDoUnico) {
  const { m, estreito, semCusto, aoMudar, erros } = p;
  const [mais, setMais] = useState(false);
  const c = m.celulas[0];
  if (!c) return null;
  const comErro = erros.length > 0;
  const selo = seloDaSituacao(m, comErro);
  const fora = m.foraDaEntrada;
  const jaTem = !!m.produtoId;
  const q = pecasDe(m.celulas);
  const vai = estoqueDaCelula(m, c);
  const partes = vai ? vai.split(" → ") : null;
  const sub = [
    fmtQty(q) + " un",
    !semCusto && Number(c.custo) > 0 ? TM.custoCada + " " + brl(c.custo) : null,
    partes ? TM.estoqueVai(partes[0], partes[1]) : null,
  ].filter(Boolean).join(" · ");
  const achado = textoAchado(m);
  const acima = semCusto ? null : custoForaDoComum(m, p.produto);
  const alternarFora = () => aoMudar({ tipo: fora ? "trazerDeVolta" : "deixarDeFora", modeloId: m.id });
  const h = estreito ? 44 : 40;
  const caixa = (rotulo: string, filho: ReactNode) => (
    <Moldura estilo={{ height: h }}><Text style={t(11.5, C.ink3, "600")}>{rotulo}</Text>{filho}</Moldura>
  );
  const nome = (
    <Campo
      noLugar obrigatorio valor={m.nome} rotulo={TM.nome} testID={"modelo-" + m.id + "-nome"} ao={(v) => aoMudar({ tipo: "mudarNome", modeloId: m.id, nome: v })}
      estilo={{ width: "100%", height: estreito ? 44 : 28, paddingHorizontal: 6, marginLeft: -7, borderRadius: 8, fontSize: estreito ? 14.5 : 14, fontWeight: "700" }}
    />
  );
  const detalhes = (
    <>
      <Text style={t(12, C.ink3)}>{sub}</Text>
      {achado ? <Text style={t(11.5, C.greenT, "700")}>{achado}</Text> : null}
      {acima ? <Text style={t(12, C.amberT, "600", { lineHeight: 17 })}>{T.confere("R$ " + brl(acima.custo), "R$ " + brl(acima.costuma))}</Text> : null}
      {!fora && !jaTem && !m.perguntas.length ? (
        <Elo
          texto={TM.darCorETamanho} rotulo={TM.darCorETamanho + ": " + m.nome} ao={() => p.aoPainel(m.id, p.painel === "cor" ? null : "cor")}
          altura={estreito ? 44 : 24} tam={12} expandido={p.painel === "cor"} estilo={{ alignSelf: "flex-start" }} testID={"modelo-" + m.id + "-dar-cor"}
        />
      ) : null}
      {!fora ? (
        <Elo texto={mais ? TM.menosCampos : TM.maisCampos} rotulo={(mais ? TM.menosCampos : TM.maisCampos) + ": " + m.nome} ao={() => setMais(!mais)} altura={estreito ? 44 : 24} tam={12} expandido={mais} estilo={{ alignSelf: "flex-start" }} testID={"modelo-" + m.id + "-mais"} />
      ) : null}
    </>
  );
  const seloPronto = <Selo texto={selo.texto} tom={selo.tom} tam={estreito ? 11.5 : 12} estilo={estreito ? { paddingHorizontal: 9 } : { minWidth: 104, paddingVertical: 6 }} testID={"modelo-" + m.id + "-situacao"} />;
  const botaoFora = <Botao texto={fora ? TM.trazerDeVolta : TM.deixarDeFora} ao={alternarFora} altura={estreito ? 46 : 38} estilo={{ paddingHorizontal: 12, borderRadius: estreito ? 11 : 10 }} estiloTexto={{ fontSize: 12.5 }} testID={"modelo-" + m.id + "-fora"} />;

  return (
    <View testID={"modelo-" + m.id} style={[{ borderRadius: estreito ? 16 : 14, borderWidth: 1.5, borderColor: bordaDo(m, comErro), backgroundColor: C.card, opacity: fora ? 0.72 : 1 }, mais ? null : PINTA_SO_NA_TELA]}>
      {estreito ? (
        <View style={{ padding: 12, gap: 8 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>{nome}{detalhes}</View>
            {seloPronto}
          </View>
          <View style={{ flexDirection: "row", gap: 8 }}>
            {!fora && !jaTem ? <CampoDePreco m={m} aoMudar={aoMudar} jeito="curto" estilo={{ flex: 1, minWidth: 0, flexShrink: 1 }} /> : null}
            {botaoFora}
          </View>
        </View>
      ) : (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, paddingHorizontal: 14, flexWrap: "wrap" }}>
          <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 260, minWidth: 0, gap: 1 }}>{nome}{detalhes}</View>
          <Selo texto={jaTem ? TM.jaNaLoja : TM.produtoNovo} tom={jaTem ? "neutro" : "violeta"} />
          {!fora && !jaTem ? <CampoDePreco m={m} aoMudar={aoMudar} jeito="cartao" estilo={{ alignSelf: "auto" }} /> : null}
          {botaoFora}
          {seloPronto}
        </View>
      )}
      {erros.map((e, i) => (
        <Text key={i} accessibilityRole="alert" style={t(12.5, C.redT, "600", { lineHeight: 18, paddingHorizontal: 14, paddingBottom: 10 })} testID={"modelo-" + m.id + "-erro"}>{e.texto}</Text>
      ))}
      {p.painel === "cor" && !fora ? (
        <View style={{ paddingHorizontal: estreito ? 12 : 14, paddingBottom: 12 }}>
          <PainelDeCorETamanho m={m} estreito={estreito} aoMudar={aoMudar} fechar={() => p.aoPainel(m.id, null)} />
        </View>
      ) : null}
      {!fora ? m.perguntas.length ? <Recados m={m} estreito={estreito} semAgrupar={p.semAgrupar} erros={[]} aoMudar={aoMudar} aoEscolher={p.aoEscolher} /> : null : null}
      {mais && !fora ? (
        <View style={{ borderTopWidth: 1, borderTopColor: C.cel, padding: estreito ? 12 : 14, gap: 10 }} testID={"modelo-" + m.id + "-outros-dados"}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
            {caixa(TM.modoQuantidade, <CampoQuantidade valor={c.quantidade} rotulo={TM.quantidadeDe(m.nome)} estilo={{ width: 56, fontSize: 14 }} testID={"modelo-" + m.id + "-quantidade"} ao={(quantidade) => aoMudar({ tipo: "mudarQuantidade", modeloId: m.id, corId: c.corId, tamanho: c.tamanho, quantidade })} />)}
            {!semCusto ? caixa(TM.custoLinha, <CampoDinheiro valor={c.custo} rotulo={TM.custoDaPeca} estilo={{ width: 70, fontSize: 14 }} testID={"modelo-" + m.id + "-custo"} ao={(custo) => { if (custo !== null) aoMudar({ tipo: "mudarCusto", modeloId: m.id, custo }); }} />) : null}
            {jaTem ? <CampoDePreco m={m} aoMudar={aoMudar} jeito="cartao" estilo={{ alignSelf: "auto", height: h }} /> : null}
            {caixa(TM.modoBarras, jaTem ? <SoLeitura texto={c.barras || TM.semCodigo} estilo={[MONO, { fontSize: 12.5 }]} testID={"modelo-" + m.id + "-barras"} /> : <Campo valor={c.barras || ""} placeholder={TM.semCodigo} rotulo={TM.barrasDe(m.nome)} numerico estilo={[MONO, { width: 120, fontSize: 12.5 }]} testID={"modelo-" + m.id + "-barras"} ao={(v) => aoMudar({ tipo: "mudarBarras", modeloId: m.id, corId: c.corId, tamanho: c.tamanho, barras: v || null })} />)}
            <CamposDeNcm m={m} altura={h} aoMudar={aoMudar} />
            {!jaTem ? <CampoDoCodigoInterno m={m} altura={h} comErro={erros.some((e) => e.codigoInterno)} aoMudar={aoMudar} /> : null}
            {!jaTem ? caixa(TM.categoria, <Campo valor={m.categoria || ""} placeholder={TM.categoriaExemplo} rotulo={TM.categoria} estilo={{ width: 120, fontSize: 12.5 }} testID={"modelo-" + m.id + "-categoria"} ao={(v) => aoMudar({ tipo: "mudarCategoria", modeloId: m.id, categoria: v || null })} />) : null}
            <CampoDeMinimo m={m} estreito={estreito} aoMudar={aoMudar} />
          </View>
          {p.comLote ? (
            <CamposDoLote
              valor={c.lote || LOTE_VAZIO} testIDPrefixo={"modelo-" + m.id} rotulo={m.nome}
              onChange={(lote) => aoMudar({ tipo: "mudarLote", modeloId: m.id, corId: c.corId, tamanho: c.tamanho, lote: lote.lote || lote.validade ? lote : null })}
            />
          ) : null}
          <Botao texto={jaTem ? TM.trocar : TM.ligar} ao={() => p.aoPainel(m.id, p.painel === "ligar" ? null : "ligar")} altura={estreito ? 46 : 38} estilo={{ alignSelf: "flex-start" }} estiloTexto={{ fontSize: 12.5 }} testID={"modelo-" + m.id + "-acao-ligar"} />
          {p.painel === "ligar" ? <PainelDeLigar m={m} estreito={estreito} produtos={p.produtos || []} semCusto={semCusto} aoMudar={aoMudar} fechar={() => p.aoPainel(m.id, null)} /> : null}
        </View>
      ) : null}
    </View>
  );
});

