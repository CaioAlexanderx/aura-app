// ============================================================
// AURA. — Nota com cores e tamanhos: a grade do modelo (28/12/2026)
//
// Computador: tabela de cores por tamanhos. Celular: um bloco por cor, com
// uma pílula por tamanho. Nome da cor, do tamanho, quantidade, código, custo
// e lote se mudam no lugar. "+ Tamanho" e "+ Cor" abrem o espaço vazio; ele
// só entra na conferência quando ganha nome.
//
// O cadastro de um produto usa a mesma grade (item-form/QuadroDeCoresETamanhos).
// O que é só dele chega por `extras`; sem `extras`, a grade é a da nota.
// ============================================================
import { useState, type ReactNode } from "react";
import { View, Text, ScrollView } from "react-native";
import { fmtQty } from "@/utils/matconUnits";
import { LOTE_VAZIO } from "@/utils/loteValidade";
import { CamposDoLote } from "../../CamposDoLote";
import { TM } from "./textosModelos";
import { C, MONO, t } from "./visualModelos";
import { Botao, Campo, CampoDinheiro, CampoQuantidade, Olho, Opcao, SoLeitura } from "./pecas";
import { colunas, custoDoTamanho, daLoja, erroDaCelula, estoqueDaCelula, linhasDeCor, oQueGrava, pecasDe, quem, semAgruparEste } from "./vistaModelos";
import { MAX_CODIGO_INTERNO, TEXTOS_CODIGO } from "@/utils/codigoInterno";
import { celulaDe, type AcaoDoModelo, type ErroNoModelo, type Modelo } from "./tipos";

export type ModoDaGrade = "quantidade" | "barras" | "lote" | "codigo";

/** O que só o cadastro de um produto põe na grade. */
export type ExtrasDaGrade = {
  /** Ao lado do nome da cor: a bolinha. */
  antesDaCor?: (corId: string) => ReactNode;
  /** Embaixo do campo da casa ("Gerar" o código). */
  naCasa?: (corId: string | null, tamanho: string | null, modo: ModoDaGrade) => ReactNode;
  /** Entre os botões e a grade. */
  barra?: (modo: ModoDaGrade) => ReactNode;
  /** No lugar da grade enquanto não há cor nem tamanho. */
  vazio?: ReactNode;
  /** A rolagem de lado do computador (setas e barra à vista, nome da cor parado). */
  rolar?: (tabela: ReactNode, larguraMinima: number, coluna: number) => ReactNode;
  /** Estilo do nome da cor que fica parado enquanto a grade rola. */
  nomeFixo?: any;
};

type Props = {
  m: Modelo;
  estreito: boolean;
  semCusto: boolean;
  comLote: boolean;
  semAgrupar: boolean;
  erros: ErroNoModelo[];
  aoMudar: (a: AcaoDoModelo) => void;
  extras?: ExtrasDaGrade;
};

const largura: Record<ModoDaGrade, number> = { quantidade: 52, barras: 128, lote: 190, codigo: 128 };
const grade = (colunasCss: string): any => ({ display: "grid", gridTemplateColumns: colunasCss });
const so13 = (v: string) => v.replace(/\s/g, "").slice(0, 32);
const limparCampoDoCodigo = (v: string) => v.slice(0, MAX_CODIGO_INTERNO);

export function GradeDoModelo({ m, estreito, semCusto, comLote, semAgrupar, erros, aoMudar, extras }: Props) {
  const [modo, setModo] = useState<ModoDaGrade>("quantidade");
  // O espaço vazio que "+ Tamanho" ou "+ Cor" abriu.
  const [abrindo, setAbrindo] = useState<"tamanho" | "cor" | null>(null);
  const alt = estreito ? 44 : 34;
  const grava = oQueGrava(m, semAgrupar);
  const modos: Array<[ModoDaGrade, string]> = [
    ["quantidade", daLoja(m) ? TM.modoQuantidadeLoja : TM.modoQuantidade],
    ["barras", TM.modoBarras],
  ];
  if (comLote) modos.push(["lote", TM.modoLote]);
  // 30/12/2026: sem agrupar, cada peça vira um produto novo, com o seu código interno.
  const porPeca = semAgruparEste(m, semAgrupar);
  if (porPeca) modos.push(["codigo", TM.modoCodigo]);
  const modoValido = (modo === "lote" && !comLote) || (modo === "codigo" && !porPeca) ? ("quantidade" as const) : modo;
  const p = { m, modo: modoValido, erros, aoMudar, semCusto, grava, abrindo: grava.corETamanho ? abrindo : null, fecharNovo: () => setAbrindo(null), extras };
  const daGrade = erros.filter((e) => e.corId !== undefined || e.tamanho !== undefined);

  return (
    <>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <View {...({ role: "group" } as any)} accessibilityLabel={TM.oQueMostra} style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
          {modos.map(([k, rotulo]) => (
            <Opcao key={k} texto={rotulo} tam={12.5} ligada={p.modo === k} ao={() => setModo(k)} estilo={{ height: alt, paddingHorizontal: 12 }} testID={"modelo-" + m.id + "-modo-" + k} />
          ))}
        </View>
        <Text style={t(12, C.ink3, "400", { lineHeight: 16, flexGrow: 1, flexShrink: 1, flexBasis: estreito ? "100%" : 200, minWidth: 0 })}>
          {m.tipo === "soltos" ? TM.mudaNosSoltos : !grava.corETamanho ? TM.mudaSemAgrupar : semCusto ? TM.tudoMudaSemCusto : TM.tudoMuda}
        </Text>
        {grava.corETamanho ? (
          <>
            <Botao texto={TM.maisTamanho} ao={() => setAbrindo("tamanho")} altura={alt} estilo={{ paddingHorizontal: 12, borderRadius: 9 }} estiloTexto={{ fontSize: 12.5 }} testID={"modelo-" + m.id + "-mais-tamanho"} />
            <Botao texto={TM.maisCor} ao={() => setAbrindo("cor")} altura={alt} estilo={{ paddingHorizontal: 12, borderRadius: 9 }} estiloTexto={{ fontSize: 12.5 }} testID={"modelo-" + m.id + "-mais-cor"} />
          </>
        ) : null}
      </View>
      {extras?.barra ? extras.barra(p.modo) : null}
      {extras && semNada(m) && !p.abrindo ? extras.vazio || null : estreito ? <Blocos {...p} /> : <Tabela {...p} />}
      {daGrade.length ? (
        <View accessibilityRole="alert" style={{ gap: 3 }} testID={"modelo-" + m.id + "-erros-da-grade"}>
          {daGrade.map((e, i) => (
            <Text key={i} style={t(12.5, C.redT, "600", { lineHeight: 18 })}>{TM.oErroEm(quem(m, e.corId, e.tamanho), e.texto)}</Text>
          ))}
        </View>
      ) : null}
    </>
  );
}

/** Só no cadastro: o produto ainda sem cor nem tamanho. */
const semNada = (m: Modelo) => !m.cores.length && !m.tamanhos.length;

type PropsDaVista = Omit<Props, "estreito" | "comLote" | "semAgrupar"> & { grava: ReturnType<typeof oQueGrava>; modo: ModoDaGrade; abrindo: "tamanho" | "cor" | null; fecharNovo: () => void };

/** O conteúdo de uma célula, no modo escolhido. */
function Casa({ m, corId, tamanho, modo, grava, erros, aoMudar, altura, tam }: Pick<PropsDaVista, "m" | "modo" | "grava" | "erros" | "aoMudar"> & {
  corId: string | null; tamanho: string | null; altura: number; tam: number;
}) {
  const c = celulaDe(m, corId, tamanho);
  const nome = quem(m, corId, tamanho);
  const comErro = !!erroDaCelula(erros, corId, tamanho);
  const id = "celula-" + m.id + "-" + (corId || "") + "-" + (tamanho || "");
  const estilo = { width: "100%", height: altura, paddingHorizontal: 2, borderRadius: altura > 40 ? 9 : 7, textAlign: "center", fontSize: tam, fontWeight: "500" };
  const ponto = <Text style={[t(tam, C.ink3, "400", { textAlign: "center", lineHeight: altura }), MONO]}>·</Text>;
  // Produto solto da loja ou sem agrupar: não nasce peça de cor e tamanho novos.
  if (!c && !grava.corETamanho) return ponto;
  if (modo === "quantidade") {
    return (
      <CampoQuantidade
        noLugar comErro={comErro} valor={c ? c.quantidade : null} placeholder="·" rotulo={TM.quantidadeDe(nome)} estilo={estilo} testID={id}
        ao={(quantidade) => aoMudar({ tipo: "mudarQuantidade", modeloId: m.id, corId, tamanho, quantidade })}
      />
    );
  }
  // Código e lote são de uma peça que existe: antes, a quantidade.
  if (!c) return ponto;
  if (modo === "barras") {
    if (!grava.barras) return <SoLeitura texto={c.barras || TM.semCodigo} estilo={[MONO, estilo]} testID={id + "-barras"} />;
    return (
      <Campo
        noLugar comErro={comErro} valor={c.barras || ""} placeholder={TM.semCodigo} rotulo={TM.barrasDe(nome)} limpar={so13} numerico
        estilo={[MONO, estilo]} testID={id + "-barras"}
        ao={(v) => aoMudar({ tipo: "mudarBarras", modeloId: m.id, corId, tamanho, barras: v || null })}
      />
    );
  }
  // O lote é das peças que chegaram: sem peça, não vai na entrada.
  if (!(c.quantidade > 0)) return ponto;
  if (modo === "codigo") {
    // Só sem agrupar: a peça vira um produto novo, com o código interno da loja.
    return (
      <Campo
        noLugar comErro={comErro} valor={c.codigoInterno || ""} placeholder={TEXTOS_CODIGO.vazio} rotulo={TEXTOS_CODIGO.rotuloDe(nome)} limpar={limparCampoDoCodigo}
        estilo={[MONO, estilo]} testID={id + "-codigo"}
        ao={(v) => aoMudar({ tipo: "mudarCodigoInterno", modeloId: m.id, corId, tamanho, codigo: v || null })}
      />
    );
  }
  return (
    <View style={{ width: "100%", paddingHorizontal: 4 }}>
      <CamposDoLote
        compacto valor={c.lote || LOTE_VAZIO} rotulo={nome} testIDPrefixo={id}
        onChange={(lote) => aoMudar({ tipo: "mudarLote", modeloId: m.id, corId, tamanho, lote: lote.lote || lote.validade ? lote : null })}
      />
    </View>
  );
}

function NomeNovo({ m, qual, aoMudar, fecharNovo, estilo }: Pick<PropsDaVista, "m" | "aoMudar" | "fecharNovo"> & { qual: "tamanho" | "cor"; estilo: any }) {
  return (
    <Campo
      noLugar autoFocus valor="" placeholder={TM.novo} rotulo={qual === "cor" ? TM.nomeDaCor : TM.nomeDoTamanho} aoSair={fecharNovo}
      ao={(v) => aoMudar(qual === "cor" ? { tipo: "acrescentarCor", modeloId: m.id, nome: v } : { tipo: "acrescentarTamanho", modeloId: m.id, tamanho: v })}
      estilo={[estilo, { borderColor: C.violet }]} testID={"modelo-" + m.id + "-novo-" + qual}
    />
  );
}

// ── Computador ───────────────────────────────────────────────
function Tabela(p: PropsDaVista) {
  const { m, modo, aoMudar, abrindo, extras } = p;
  const vazio = !!extras && semNada(m);
  const semCusto = p.semCusto || vazio;
  const cols = vazio ? [] : colunas(m);
  const n = cols.length + (abrindo === "tamanho" ? 1 : 0);
  const cw = largura[modo];
  const css = "minmax(130px,1.5fr) " + (n ? "repeat(" + n + ",minmax(" + cw + "px,1fr)) " : "") + "64px";
  const fixo = extras?.nomeFixo;
  const lado = { borderLeftWidth: 1, borderLeftColor: C.cel };
  const role = (r: string): any => ({ role: r });
  const tabela = (
      <View
        {...role("table")} accessibilityLabel={TM.gradeDe(m.nome)} testID={"modelo-" + m.id + "-grade"}
        style={extras?.rolar ? { width: "100%" } : { width: "100%", borderWidth: 1, borderColor: C.cel, borderRadius: 12, overflow: "hidden" }}
      >
        <View {...role("row")} style={[grade(css), { backgroundColor: C.bg4 }]}>
          <View {...role("columnheader")} style={[{ paddingVertical: 8, paddingHorizontal: 12, justifyContent: "center" }, fixo && { ...fixo, backgroundColor: C.bg4 }]}><Olho>{TM.colCor}</Olho></View>
          {cols.map((tam) => {
            const novo = !!tam && daLoja(m) && m.tamanhosNovos.includes(tam);
            return (
              <View key={tam || "-"} {...role("columnheader")} style={[{ paddingVertical: 6, paddingHorizontal: 2, alignItems: "center", justifyContent: "center" }, lado]}>
                {tam && !p.grava.corETamanho ? <Text style={t(13, C.ink, "800", { lineHeight: 30 })}>{tam}</Text> : tam ? (
                  <Campo
                    noLugar obrigatorio valor={tam} placeholder={TM.novo} rotulo={TM.nomeDoTamanho} testID={"modelo-" + m.id + "-tamanho-" + tam}
                    ao={(para) => aoMudar({ tipo: "mudarTamanho", modeloId: m.id, tamanho: tam, para })}
                    estilo={{ width: "100%", maxWidth: 72, height: 30, paddingHorizontal: 2, borderRadius: 7, textAlign: "center", fontSize: 13, fontWeight: "800", color: novo ? C.violet3 : C.ink }}
                  />
                ) : <Text style={t(13, C.ink, "800")}>{TM.tamanhoUnico}</Text>}
                {novo ? <Text style={t(10.5, C.violet3, "700")}>{TM.novo}</Text> : null}
              </View>
            );
          })}
          {abrindo === "tamanho" ? (
            <View {...role("columnheader")} style={[{ paddingVertical: 6, paddingHorizontal: 2, alignItems: "center", justifyContent: "center" }, lado]}>
              <NomeNovo {...p} qual="tamanho" estilo={{ width: "100%", maxWidth: 72, height: 30, paddingHorizontal: 2, borderRadius: 7, textAlign: "center", fontSize: 13, fontWeight: "800" }} />
            </View>
          ) : null}
          <View {...role("columnheader")} style={[{ paddingVertical: 8, paddingHorizontal: 6, alignItems: "flex-end", justifyContent: "center" }, lado]}><Olho>{TM.colPecas}</Olho></View>
        </View>

        {(vazio ? [] : linhasDeCor(m)).map((cor) => (
          <View key={cor.id || "-"} {...role("row")} style={[grade(css), { borderTopWidth: 1, borderTopColor: C.cel, alignItems: "center" }]}>
            <View {...role("rowheader")} style={[{ paddingVertical: 4, paddingHorizontal: 6, minWidth: 0 }, fixo, extras?.antesDaCor && cor.id ? { flexDirection: "row", alignItems: "center" } : null]}>
              {cor.id && extras?.antesDaCor ? extras.antesDaCor(cor.id) : null}
              {cor.id && !p.grava.corETamanho ? <Text style={t(13, C.ink, "600", { lineHeight: 34, paddingHorizontal: 7 })}>{cor.nome}</Text> : cor.id ? (
                <Campo
                  noLugar obrigatorio valor={cor.nome} rotulo={TM.nomeDaCor} testID={"modelo-" + m.id + "-cor-" + cor.id}
                  ao={(nome) => aoMudar({ tipo: "mudarCor", modeloId: m.id, corId: cor.id!, nome })}
                  estilo={{ width: "100%", height: 34, paddingHorizontal: 6, borderRadius: 8, fontSize: 13, fontWeight: "600", ...(extras?.antesDaCor ? { flex: 1 } : null) }}
                />
              ) : <Text style={t(13, C.ink2, "600", { lineHeight: 34, paddingHorizontal: 7 })}>{TM.corUnica}</Text>}
            </View>
            {cols.map((tam) => {
              const sub = modo === "quantidade" ? estoqueDaCelula(m, celulaDe(m, cor.id, tam)) : null;
              return (
                <View key={tam || "-"} {...role("cell")} style={[{ paddingVertical: 6, paddingHorizontal: 2, alignItems: "center", justifyContent: "center", alignSelf: "stretch" }, lado]}>
                  <Casa m={m} corId={cor.id} tamanho={tam} modo={modo} grava={p.grava} erros={p.erros} aoMudar={aoMudar} altura={30} tam={modo === "barras" || modo === "codigo" ? 12 : 13.5} />
                  {extras?.naCasa ? extras.naCasa(cor.id, tam, modo) : null}
                  {sub ? <Text style={[t(10.5, C.ink3), MONO]}>{sub}</Text> : null}
                </View>
              );
            })}
            {abrindo === "tamanho" ? <View {...role("cell")} style={[{ alignSelf: "stretch" }, lado] as any} /> : null}
            <View {...role("cell")} style={[{ paddingVertical: 6, paddingHorizontal: 8, alignSelf: "stretch", alignItems: "flex-end", justifyContent: "center" }, lado]}>
              <Text style={[t(13.5, C.ink, "500"), MONO]}>{fmtQty(pecasDe(m.celulas.filter((c) => c.corId === cor.id)))}</Text>
            </View>
          </View>
        ))}
        {abrindo === "cor" ? (
          <View {...role("row")} style={[grade(css), { borderTopWidth: 1, borderTopColor: C.cel, alignItems: "center" }]}>
            <View {...role("rowheader")} style={{ paddingVertical: 4, paddingHorizontal: 6, minWidth: 0 }}>
              <NomeNovo {...p} qual="cor" estilo={{ width: "100%", height: 34, paddingHorizontal: 6, borderRadius: 8, fontSize: 13, fontWeight: "600" }} />
            </View>
          </View>
        ) : null}

        {!semCusto ? (
          <View {...role("row")} style={[grade(css), { borderTopWidth: 1, borderTopColor: C.cel, backgroundColor: C.faixa, alignItems: "center" }]} testID={"modelo-" + m.id + "-custos"}>
            <View {...role("rowheader")} style={[{ paddingVertical: 8, paddingHorizontal: 12 }, fixo]}><Text style={t(12, C.ink2, "600")}>{TM.custoLinha}</Text></View>
            {cols.map((tam) => (
              <View key={tam || "-"} {...role("cell")} style={[{ paddingVertical: 4, paddingHorizontal: 2, alignSelf: "stretch", justifyContent: "center" }, lado]}>
                <CustoDoTamanho m={m} tam={tam} aoMudar={aoMudar} estilo={{ width: "100%", height: 30, paddingHorizontal: 2, borderRadius: 7, textAlign: "center", fontSize: 12, color: C.ink2 }} />
              </View>
            ))}
            <View {...role("cell")} style={[{ alignSelf: "stretch" }, lado] as any} />
          </View>
        ) : null}
      </View>
  );
  const minima = 130 + n * cw + 64;
  if (extras?.rolar) return <>{extras.rolar(tabela, minima, cw)}</>;
  return (
    <ScrollView horizontal contentContainerStyle={{ width: "100%", minWidth: minima }} keyboardShouldPersistTaps="handled">
      {tabela}
    </ScrollView>
  );
}

function CustoDoTamanho({ m, tam, aoMudar, estilo }: Pick<Props, "m" | "aoMudar"> & { tam: string | null; estilo: any }) {
  const { custo, varia } = custoDoTamanho(m, tam);
  // Tamanho da loja que não chegou nesta nota: o custo dele não muda aqui.
  if (daLoja(m) && !m.celulas.some((c) => c.tamanho === tam && c.quantidade > 0)) return <SoLeitura texto="·" estilo={[estilo, { color: C.ink3 }]} />;
  return (
    <CampoDinheiro
      noLugar valor={custo} placeholder={varia ? TM.custoVaria : "0,00"} rotulo={tam ? TM.custoDoTamanho(tam) : TM.custoDaPeca} estilo={estilo}
      testID={"modelo-" + m.id + "-custo-" + (tam || "")}
      // Vazio não apaga o custo da nota.
      ao={(v) => { if (v !== null) aoMudar({ tipo: "mudarCusto", modeloId: m.id, tamanho: tam, custo: v }); }}
    />
  );
}

// ── Celular ──────────────────────────────────────────────────
function Blocos(p: PropsDaVista) {
  const { m, modo, aoMudar, abrindo, extras } = p;
  const vazio = !!extras && semNada(m);
  const semCusto = p.semCusto || vazio;
  const cols = colunas(m);
  const emLinha = modo !== "quantidade";
  const bloco = { borderRadius: 14, borderWidth: 1, borderColor: C.cel, backgroundColor: C.card, paddingTop: 8, paddingHorizontal: 12, paddingBottom: 12, gap: 6 };
  const pilula = { minWidth: 0, borderRadius: 10, backgroundColor: C.bg4, borderWidth: 1, borderColor: C.cel, flexDirection: emLinha ? "row" : "column", alignItems: "center" } as any;
  const estiloTam = { flexShrink: 0, width: emLinha ? 64 : "100%", height: 44, paddingHorizontal: 2, borderRadius: 9, textAlign: "center", fontSize: 13, fontWeight: "800", color: C.ink2 };
  const estiloCor = { flex: 1, minWidth: 0, height: 44, paddingHorizontal: 8, marginLeft: -9, borderRadius: 9, fontSize: 14.5, fontWeight: "700" };
  return (
    <>
      {vazio && abrindo === "tamanho" ? <View style={bloco}><View style={pilula}><NomeNovo {...p} qual="tamanho" estilo={estiloTam} /></View></View> : null}
      {(vazio ? [] : linhasDeCor(m)).map((cor, i) => {
        const q = pecasDe(m.celulas.filter((c) => c.corId === cor.id));
        return (
          <View key={cor.id || "-"} style={bloco} testID={"modelo-" + m.id + "-bloco-" + (cor.id || "")}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              {cor.id && extras?.antesDaCor ? extras.antesDaCor(cor.id) : null}
              {cor.id && !p.grava.corETamanho ? <Text style={t(14.5, C.ink, "700", { flex: 1, minWidth: 0, lineHeight: 40 })}>{cor.nome}</Text> : cor.id ? (
                <Campo
                  noLugar obrigatorio valor={cor.nome} rotulo={TM.nomeDaCor} estilo={estiloCor} testID={"modelo-" + m.id + "-cor-" + cor.id}
                  ao={(nome) => aoMudar({ tipo: "mudarCor", modeloId: m.id, corId: cor.id!, nome })}
                />
              ) : <Text style={t(14.5, C.ink2, "700", { flex: 1, lineHeight: 40 })}>{TM.corUnica}</Text>}
              <Text style={[t(12.5, C.ink2), MONO]}>{TM.nPecas(q, fmtQty(q))}</Text>
            </View>
            <View style={[grade(emLinha ? "minmax(0,1fr)" : "repeat(4, minmax(0, 1fr))"), { gap: 6 }]}>
              {cols.map((tam) => {
                const novo = !!tam && daLoja(m) && m.tamanhosNovos.includes(tam);
                const sub = modo === "quantidade" ? estoqueDaCelula(m, celulaDe(m, cor.id, tam)) : null;
                return (
                  <View key={tam || "-"} style={[pilula, novo && { borderColor: C.violet3 }]}>
                    {tam && !p.grava.corETamanho ? <SoLeitura texto={tam} estilo={estiloTam} /> : tam ? (
                      <Campo
                        noLugar obrigatorio valor={tam} placeholder={TM.novo} rotulo={TM.nomeDoTamanho} estilo={estiloTam}
                        ao={(para) => aoMudar({ tipo: "mudarTamanho", modeloId: m.id, tamanho: tam, para })}
                      />
                    ) : <Text style={[t(13, C.ink2, "800", { textAlign: "center", lineHeight: 44 }), { width: emLinha ? 64 : "100%" } as any]}>{TM.tamanhoUnico}</Text>}
                    <View style={emLinha ? { flex: 1, minWidth: 0 } : { width: "100%" }}>
                      <Casa m={m} corId={cor.id} tamanho={tam} modo={modo} grava={p.grava} erros={p.erros} aoMudar={aoMudar} altura={44} tam={14} />
                    </View>
                    {extras?.naCasa ? extras.naCasa(cor.id, tam, modo) : null}
                    {sub ? <Text style={[t(10.5, C.ink3, "400", { paddingBottom: 5 }), MONO]}>{sub}</Text> : null}
                  </View>
                );
              })}
              {abrindo === "tamanho" && i === 0 ? <View style={pilula}><NomeNovo {...p} qual="tamanho" estilo={estiloTam} /></View> : null}
            </View>
          </View>
        );
      })}
      {abrindo === "cor" ? <View style={bloco}><NomeNovo {...p} qual="cor" estilo={{ ...estiloCor, flex: undefined, width: "100%" }} /></View> : null}
      {!semCusto ? (
        <View style={{ ...bloco, paddingTop: 10, gap: 8 }} testID={"modelo-" + m.id + "-custos"}>
          <Text style={t(13, C.ink, "700")}>{TM.custoLinha}</Text>
          <View style={[grade("repeat(3, minmax(0, 1fr))"), { gap: 6 }]}>
            {cols.map((tam) => (
              <View key={tam || "-"} style={{ minWidth: 0, flexDirection: "row", alignItems: "center", gap: 4, height: 44, paddingHorizontal: 8, borderRadius: 10, backgroundColor: C.bg4 }}>
                {tam ? <Text style={t(12, C.ink2, "800")}>{tam}</Text> : null}
                <CustoDoTamanho m={m} tam={tam} aoMudar={aoMudar} estilo={{ flex: 1, width: "100%", height: 42, paddingHorizontal: 2, borderRadius: 8, textAlign: "right", fontSize: 13 }} />
              </View>
            ))}
          </View>
        </View>
      ) : null}
    </>
  );
}
