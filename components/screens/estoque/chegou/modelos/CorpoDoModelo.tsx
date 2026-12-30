// ============================================================
// AURA. — Nota com cores e tamanhos: o modelo aberto (28/12/2026)
//
// O miolo do modelo: como a Aura leu, a grade, o NCM, o preço, o mínimo e as
// ações. O mesmo no cartão do computador e na tela do modelo no celular.
// ============================================================
import { useState, type ReactNode } from "react";
import { View, Text } from "react-native";
import { fmtQty } from "@/utils/matconUnits";
import type { ProdutoDaLoja } from "../chegouRegras";
import { TEXTOS_CHEGOU as T } from "../textosChegou";
import { TM } from "./textosModelos";
import { C, MONO, t } from "./visualModelos";
import { Botao, Campo, CampoDinheiro, CampoQuantidade, Elo, Moldura, Olho, Opcao } from "./pecas";
import { GradeDoModelo } from "./GradeDoModelo";
import { PainelDeJuntar, PainelDeLer, PainelDeLigar, PainelDeSeparar, PedacosDaLeitura, type TipoDePainel } from "./PaineisDoModelo";
import {
  brl, colunas, custoForaDoComum, daLoja, gruposDeNcm, ncmComPontos, notaDoNcm, semAgruparEste, textoDaMargem, textoDoCusto,
  valoresPorTamanho, perguntaQual, variantesDaPergunta, vistaDaGrade,
} from "./vistaModelos";
import { GradeDeEscolha, OutraCorOuTamanho, PILULAS_A_VISTA, lugarDaEscolha } from "./PerguntaQual";
import type { AcaoDoModelo, ErroNoModelo, Modelo } from "./tipos";
import { MAX_CODIGO_INTERNO, TEXTOS_CODIGO } from "@/utils/codigoInterno";

export type PropsDoCorpo = {
  m: Modelo;
  estreito: boolean;
  semCusto: boolean;
  comLote: boolean;
  semAgrupar: boolean;
  /** Nasceu de "Separar": junta de volta pelo pai, não separa de novo. */
  ehFilho: boolean;
  fornecedor: string;
  erros: ErroNoModelo[];
  painel: TipoDePainel | null;
  /** Só com o painel "juntar" aberto. */
  outros: Modelo[] | null;
  /** Só com o painel "ligar" aberto. */
  produtos: ProdutoDaLoja[] | null;
  produto: ProdutoDaLoja | null;
  aoMudar: (a: AcaoDoModelo) => void;
  aoPainel: (modeloId: string, p: TipoDePainel | null) => void;
  /** Abre o modelo na grade, para responder "qual chegou?" por ela. */
  aoEscolher: (modeloId: string) => void;
};

const CARTAO = { borderRadius: 14, borderWidth: 1, borderColor: C.cel, backgroundColor: C.card, padding: 12, gap: 8 };

export function CorpoDoModelo(p: PropsDoCorpo) {
  const { m, estreito, semCusto, aoMudar } = p;
  const abrir = (q: TipoDePainel) => p.aoPainel(m.id, p.painel === q ? null : q);
  const fechar = () => p.aoPainel(m.id, null);
  const jaTem = daLoja(m);
  const solto = semAgruparEste(m, p.semAgrupar);
  const custo = semCusto ? null : textoDoCusto(m);
  const fora = semCusto ? null : custoForaDoComum(m, p.produto);
  const painelDe = (q: TipoDePainel): ReactNode => {
    if (p.painel !== q) return null;
    const comum = { m, estreito, aoMudar, fechar };
    if (q === "ler") return <PainelDeLer {...comum} fornecedor={p.fornecedor} />;
    if (q === "separar") return <PainelDeSeparar {...comum} />;
    if (q === "juntar") return <PainelDeJuntar {...comum} outros={p.outros || []} />;
    return <PainelDeLigar {...comum} produtos={p.produtos || []} semCusto={semCusto} />;
  };
  const alturaDaLinha = estreito ? 44 : 34;
  const vista = vistaDaGrade(m);
  const pergunta = perguntaQual(m);

  return (
    <>
      {m.leitura.length ? (
        estreito ? (
          <View style={CARTAO}>
            <Olho>{TM.comoLeu}</Olho>
            <PedacosDaLeitura leitura={m.leitura} />
            <Botao texto={TM.ajustar} ao={() => abrir("ler")} altura={44} tipo="suave" estilo={{ borderRadius: 11 }} testID={"modelo-" + m.id + "-ajustar"} />
          </View>
        ) : (
          <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 10, flexWrap: "wrap" }}>
            <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 420, minWidth: 0, gap: 6 }}>
              <Olho>{TM.comoLeu}</Olho>
              <PedacosDaLeitura leitura={m.leitura} />
            </View>
            <Botao texto={TM.ajustar} ao={() => abrir("ler")} altura={38} tipo="suave" testID={"modelo-" + m.id + "-ajustar"} />
          </View>
        )
      ) : null}
      {painelDe("ler")}

      {m.tipo === "soltos" ? (
        <View style={{ paddingVertical: 10, paddingHorizontal: 12, borderRadius: 11, backgroundColor: C.bg4 }}>
          <Text style={t(12.5, C.ink2, "400", { lineHeight: 18 })}>{TM.soltos(m.celulas.length, m.cores.length > 1)}</Text>
        </View>
      ) : null}
      {jaTem && m.tipo !== "soltos" ? <Text style={t(12, C.ink3, "400", { lineHeight: 17 })}>{TM.jaLoja}</Text> : null}

      {vista === "grade" ? (
        <View style={{ gap: estreito ? 12 : 14 }} testID={lugarDaEscolha(m.id)}>
          {m.distribuicao ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <Text style={t(13, C.ink, "600")}>{TM.digaQuantas}</Text>
              {m.distribuicao.texto ? <Text {...({ role: "status" } as any)} style={t(13, C.amberT, "700")} testID={"modelo-" + m.id + "-faltam"}>{m.distribuicao.texto}</Text> : null}
            </View>
          ) : null}
          <GradeDoModelo m={m} estreito={estreito} semCusto={semCusto} comLote={p.comLote} semAgrupar={p.semAgrupar} erros={p.erros} aoMudar={aoMudar} />
        </View>
      ) : pergunta && (vista === "outra" || variantesDaPergunta(pergunta).length > PILULAS_A_VISTA) ? (
        <View testID={lugarDaEscolha(m.id)}>
          {vista === "outra" ? <OutraCorOuTamanho m={m} q={pergunta} estreito={estreito} aoMudar={aoMudar} /> : <GradeDeEscolha m={m} q={pergunta} estreito={estreito} aoMudar={aoMudar} />}
        </View>
      ) : null}

      <View style={{ gap: estreito ? 4 : 6 }}>
        {custo && !estreito ? <Text style={t(12.5, C.ink2)}>{custo}</Text> : null}
        {fora ? <Text style={t(12.5, C.amberT, "600", { lineHeight: 18 })}>{T.confere("R$ " + brl(fora.custo), "R$ " + brl(fora.costuma))}</Text> : null}
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <CamposDeNcm m={m} altura={alturaDaLinha} aoMudar={aoMudar} />
          {!jaTem ? (
            <Moldura estilo={{ height: alturaDaLinha, borderRadius: 9, borderColor: C.line }}>
              <Text style={t(11.5, C.ink3, "600")}>{TM.categoria}</Text>
              <Campo
                valor={m.categoria || ""} rotulo={TM.categoria} placeholder={TM.categoriaExemplo} estilo={{ width: 120, fontSize: 12.5 }}
                ao={(v) => aoMudar({ tipo: "mudarCategoria", modeloId: m.id, categoria: v || null })} testID={"modelo-" + m.id + "-categoria"}
              />
            </Moldura>
          ) : null}
          {!jaTem && !solto ? <CampoDoCodigoInterno m={m} altura={alturaDaLinha} comErro={p.erros.some((e) => e.codigoInterno && e.corId === undefined)} aoMudar={aoMudar} /> : null}
        </View>
      </View>

      <PrecoDoModelo m={m} estreito={estreito} semCusto={semCusto} aoMudar={aoMudar} />
      <MinimoDoModelo m={m} estreito={estreito} aoMudar={aoMudar} />

      <View style={{ flexDirection: estreito ? "column" : "row", flexWrap: estreito ? "nowrap" : "wrap", gap: 8, borderTopWidth: 1, borderTopColor: C.cel, paddingTop: 12 }}>
        {(
          [
            m.tipo === "novo" && !solto && !p.ehFilho && (m.tamanhos.length > 1 || m.cores.length > 1) ? ["separar", TM.separarAcao, () => abrir("separar")] : null,
            m.tipo === "novo" && !solto && !p.ehFilho ? ["juntar", TM.juntarAcao, () => abrir("juntar")] : null,
            m.tipo === "novo" && !solto && !p.ehFilho ? ["nao-agrupar", TM.naoAgrupar, () => aoMudar({ tipo: "naoAgrupar", modeloId: m.id })] : null,
            ["ligar", jaTem ? TM.trocar : TM.ligar, () => abrir("ligar")],
            ["fora", TM.deixarDeFora, () => aoMudar({ tipo: "deixarDeFora", modeloId: m.id })],
          ].filter(Boolean) as Array<[string, string, () => void]>
        ).map(([k, texto, go]) => (
          <Botao
            key={k} texto={texto} ao={go} altura={estreito ? 46 : 38} testID={"modelo-" + m.id + "-acao-" + k}
            estilo={estreito ? { borderRadius: 11, alignItems: "flex-start" } : { paddingHorizontal: 13 }} estiloTexto={{ fontSize: estreito ? 13.5 : 12.5 }}
          />
        ))}
      </View>
      {painelDe("separar")}
      {painelDe("juntar")}
      {painelDe("ligar")}
    </>
  );
}

// ── Código interno (30/12/2026) ──────────────────────────────
/** O código interno da loja para o produto novo. Opcional; não é o código do fornecedor. */
export function CampoDoCodigoInterno({ m, altura, comErro, aoMudar }: { m: Modelo; altura: number; comErro: boolean; aoMudar: (a: AcaoDoModelo) => void }) {
  return (
    <Moldura estilo={{ height: altura, borderRadius: 9, borderColor: comErro ? C.red : C.line }}>
      <Text style={t(11.5, comErro ? C.redT : C.ink3, "600")}>{TEXTOS_CODIGO.rotulo}</Text>
      <Campo
        valor={m.codigoInterno || ""} rotulo={TEXTOS_CODIGO.rotuloDe(m.nome)} placeholder={TEXTOS_CODIGO.vazio} comErro={comErro}
        limpar={(x) => x.slice(0, MAX_CODIGO_INTERNO)} estilo={[MONO, { width: 120, fontSize: 12.5 }]} testID={"modelo-" + m.id + "-codigo-interno"}
        ao={(v) => aoMudar({ tipo: "mudarCodigoInterno", modeloId: m.id, codigo: v || null })}
      />
    </Moldura>
  );
}

// ── NCM ──────────────────────────────────────────────────────
export function CamposDeNcm({ m, altura, aoMudar }: { m: Modelo; altura: number; aoMudar: (a: AcaoDoModelo) => void }) {
  const [curto, setCurto] = useState(false);
  const grupos = gruposDeNcm(m);
  const nota = notaDoNcm(m);
  return (
    <>
      {grupos.map((g, i) => (
        <Moldura key={i} estilo={{ height: altura, borderRadius: 9, borderColor: C.line }}>
          <Text style={t(11.5, C.ink3, "600")}>{g.rotulo}</Text>
          <Campo
            valor={ncmComPontos(g.ncm)} rotulo={g.rotulo} numerico placeholder="0000.00.00" estilo={[MONO, { width: 88, fontSize: 12.5 }]}
            limpar={(x) => x.replace(/[^\d.]/g, "").slice(0, 10)} testID={"modelo-" + m.id + "-ncm-" + i}
            ao={(x) => {
              const d = x.replace(/\D/g, "");
              const ok = !d || d.length === 8;
              setCurto(!ok);
              if (ok) aoMudar({ tipo: "mudarNcm", modeloId: m.id, tamanhos: grupos.length > 1 ? g.tamanhos : undefined, ncm: d || null });
            }}
          />
        </Moldura>
      ))}
      {curto ? <Text accessibilityRole="alert" style={t(12, C.redT, "600")}>{TM.ncmCurto}</Text> : nota ? <Text style={t(12, C.ink3)}>{nota}</Text> : null}
    </>
  );
}

// ── Preço e mínimo ───────────────────────────────────────────
function PrecoDoModelo({ m, estreito, semCusto, aoMudar }: { m: Modelo; estreito: boolean; semCusto: boolean; aoMudar: (a: AcaoDoModelo) => void }) {
  const outros = valoresPorTamanho(m, "preco");
  const [aberto, setAberto] = useState(false);
  const on = aberto || outros.length > 0;
  const margem = semCusto ? null : textoDaMargem(m.preco, m.celulas.filter((c) => c.preco === null));
  // No computador o preço do produto novo fica no alto do cartão.
  const campoAqui = estreito || daLoja(m);
  const alternar = () => {
    if (on && outros.length) aoMudar({ tipo: "mudarPrecoDosTamanhos", modeloId: m.id, tamanhos: colunas(m), preco: null });
    setAberto(!on);
  };
  const elo = m.tamanhos.length > 1 ? <Elo texto={on ? TM.umPreco : TM.outroPreco} ao={alternar} altura={estreito ? 44 : 36} tam={estreito ? 13.5 : 13} expandido={on} estilo={{ alignSelf: "flex-start" }} testID={"modelo-" + m.id + "-outro-preco"} /> : null;
  return (
    <View style={{ gap: estreito ? 6 : 10 }}>
      {campoAqui ? <CampoDePreco m={m} aoMudar={aoMudar} jeito={estreito ? "tela" : "cartao"} /> : null}
      {estreito ? (
        <>
          {margem ? <Text style={t(12.5, C.ink2, "600")}>{margem}</Text> : null}
          {elo}
        </>
      ) : margem || elo ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
          {margem ? <Text style={t(12.5, C.ink2, "600")}>{margem}</Text> : null}
          {elo}
        </View>
      ) : null}
      {on ? <OutroValor m={m} campo="preco" estreito={estreito} aoMudar={aoMudar} /> : null}
    </View>
  );
}

/** Preço de venda: no alto do cartão, no cartão do celular ou na tela do modelo. */
export function CampoDePreco({ m, aoMudar, jeito, estilo }: {
  m: Modelo; aoMudar: (a: AcaoDoModelo) => void; jeito: "cartao" | "lista" | "curto" | "tela"; estilo?: any;
}) {
  const falta = m.situacao === "falta_preco";
  const v = {
    cartao: { h: 40, px: 10, r: 10, rot: t(11.5, C.ink3, "600"), campo: { width: 70, fontSize: 14 } },
    lista: { h: 46, px: 12, r: 11, rot: t(12.5, C.ink3, "600", { flex: 1 }), campo: { width: 90, fontSize: 16, textAlign: "right" } },
    curto: { h: 46, px: 12, r: 11, rot: t(12.5, C.ink3, "600", { flex: 1 }), campo: { width: 76, fontSize: 16, textAlign: "right" } },
    tela: { h: 50, px: 14, r: 12, rot: t(13, C.ink2, "600", { flex: 1 }), campo: { width: 100, fontSize: 18, textAlign: "right" } },
  }[jeito];
  return (
    <Moldura estilo={[{ height: v.h, paddingHorizontal: v.px, borderRadius: v.r, borderWidth: 1.5, borderColor: falta ? C.amber : C.line2, alignSelf: jeito === "cartao" ? "flex-start" : "auto", flexShrink: 0 }, estilo]}>
      <Text style={v.rot}>{jeito === "curto" ? TM.precoCurto : TM.precoVenda}</Text>
      <CampoDinheiro
        valor={m.preco} placeholder={m.tipo === "soltos" ? TM.precoDeHoje : undefined} rotulo={TM.precoDe(m.nome)} estilo={v.campo} testID={"modelo-" + m.id + "-preco"}
        // Produto da loja: apagar não tira o preço que ele já tem.
        ao={(preco) => { if (preco !== null || !m.produtoId) aoMudar({ tipo: "mudarPreco", modeloId: m.id, preco }); }}
      />
    </Moldura>
  );
}

export function CampoDeMinimo({ m, estreito, aoMudar }: { m: Modelo; estreito: boolean; aoMudar: (a: AcaoDoModelo) => void }) {
  const texto = m.tamanhos.length ? TM.avisarQuando : m.cores.length ? TM.avisarQuandoCor : TM.avisarQuandoProduto;
  return (
    <Moldura estilo={{ height: estreito ? 44 : 40, maxWidth: "100%", minWidth: 0, flexShrink: 1 }}>
      <Text style={t(12.5, C.ink2, "600", { flexShrink: 1, minWidth: 0 })}>{texto}</Text>
      <CampoQuantidade
        valor={m.minimo} rotulo={TM.minimoDe(m.nome)} estilo={{ width: 34, fontSize: 14, textAlign: "right" }} testID={"modelo-" + m.id + "-minimo"}
        ao={(q) => aoMudar({ tipo: "mudarMinimo", modeloId: m.id, minimo: q || null })}
      />
      <Text style={t(12.5, C.ink3)}>{TM.pecas}</Text>
    </Moldura>
  );
}

/** `porTamanho` false: só um mínimo para o modelo inteiro. */
export function MinimoDoModelo({ m, estreito, aoMudar, porTamanho = true }: { m: Modelo; estreito: boolean; aoMudar: (a: AcaoDoModelo) => void; porTamanho?: boolean }) {
  const outros = valoresPorTamanho(m, "minimo");
  const [aberto, setAberto] = useState(false);
  const on = aberto || outros.length > 0;
  return (
    <View style={{ gap: 8, borderTopWidth: 1, borderTopColor: C.cel, paddingTop: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <CampoDeMinimo m={m} estreito={estreito} aoMudar={aoMudar} />
        {m.tamanhos.length > 1 && porTamanho ? (
          <Elo
            texto={on ? TM.umMinimo : TM.outroMinimo} altura={estreito ? 44 : 40} expandido={on} testID={"modelo-" + m.id + "-outro-minimo"}
            ao={() => {
              if (on && outros.length) aoMudar({ tipo: "mudarMinimoDosTamanhos", modeloId: m.id, tamanhos: colunas(m), minimo: null });
              setAberto(!on);
            }}
          />
        ) : null}
      </View>
      {on && porTamanho ? <OutroValor m={m} campo="minimo" estreito={estreito} aoMudar={aoMudar} /> : null}
      <Text style={t(12, C.ink3, "400", { lineHeight: 17 })}>{TM.minimoOpcional}</Text>
    </View>
  );
}

/**
 * Outro preço (ou mínimo) para alguns tamanhos: marca os tamanhos e diz o
 * valor. Com valor, marcar ou desmarcar já vale para aquele tamanho.
 */
export function OutroValor({ m, campo, estreito, aoMudar }: { m: Modelo; campo: "preco" | "minimo"; estreito: boolean; aoMudar: (a: AcaoDoModelo) => void }) {
  const grupos = valoresPorTamanho(m, campo);
  const [valor, setValor] = useState<number | null>(grupos.length ? grupos[0].valor : null);
  const [marcados, setMarcados] = useState<Array<string | null>>([]);
  const atual = valor === null ? null : grupos.find((g) => g.valor === valor) || null;
  const ligados = atual ? atual.tamanhos : marcados;
  const ehPreco = campo === "preco";
  const mandar = (tamanhos: Array<string | null>, v: number | null) => {
    if (!tamanhos.length) return;
    aoMudar(ehPreco ? { tipo: "mudarPrecoDosTamanhos", modeloId: m.id, tamanhos, preco: v } : { tipo: "mudarMinimoDosTamanhos", modeloId: m.id, tamanhos, minimo: v });
  };
  const tocar = (tam: string) => {
    const on = ligados.includes(tam);
    setMarcados(on ? ligados.filter((x) => x !== tam) : ligados.concat(tam));
    if (valor !== null) mandar([tam], on ? null : valor);
  };
  const mudarValor = (v: number | null) => {
    setMarcados(ligados);
    setValor(v);
    mandar(ligados, v);
  };
  const outros = grupos.filter((g) => g !== atual);
  const rotuloDoValor = (g: { valor: number; tamanhos: Array<string | null> }) =>
    TM.grupoDeValor(g.tamanhos.map((x) => x || TM.tamanhoUnico), ehPreco ? "R$ " + brl(g.valor) : TM.nPecas(g.valor, fmtQty(g.valor)));
  const emLinha = ehPreco && !estreito;
  return (
    <View
      testID={"modelo-" + m.id + "-outros-" + campo}
      style={[{ padding: 12, borderRadius: 12, backgroundColor: C.bg4, gap: 8 }, emLinha ? { paddingHorizontal: 14, flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 10 } : null] as any}
    >
      <Text style={t(13, C.ink, "600")}>{ehPreco ? TM.quaisPreco : TM.quaisMinimo}</Text>
      <View {...({ role: "group" } as any)} accessibilityLabel={ehPreco ? TM.tamanhosOutroPreco : TM.tamanhosOutroMinimo} style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        {m.tamanhos.map((x) => (
          <Opcao key={x} texto={x} ligada={ligados.includes(x)} ao={() => tocar(x)} tam={estreito && ehPreco ? 13.5 : 13} estilo={{ height: estreito ? 44 : ehPreco ? 36 : 40, minWidth: estreito || !ehPreco ? 44 : 40 }} testID={"modelo-" + m.id + "-" + campo + "-de-" + x} />
        ))}
      </View>
      <Moldura estilo={estreito && ehPreco ? { height: 46, paddingHorizontal: 12, borderRadius: 11 } : { height: estreito ? 44 : 40, alignSelf: emLinha ? "auto" : "flex-start" }}>
        <Text style={t(estreito && ehPreco ? 12.5 : ehPreco ? 11.5 : 12, C.ink3, "600", estreito && ehPreco ? { flex: 1 } : null)}>{ehPreco ? TM.precoDestes : TM.minimoDestes}</Text>
        {ehPreco ? (
          <CampoDinheiro valor={valor} rotulo={TM.precoDestesCampo} ao={mudarValor} estilo={estreito ? { width: 90, fontSize: 16, textAlign: "right" } : { width: 70, fontSize: 14 }} testID={"modelo-" + m.id + "-preco-destes"} />
        ) : (
          // 0 é "estes tamanhos não têm mínimo"; vazio volta ao do modelo.
          <CampoQuantidade comZero valor={valor} rotulo={TM.minimoDestes} ao={(q, vazio) => mudarValor(vazio ? null : q)} estilo={{ width: 40, fontSize: 14, textAlign: "right" }} testID={"modelo-" + m.id + "-minimo-destes"} />
        )}
      </Moldura>
      {valor !== null && !ligados.length ? (
        <Text accessibilityRole="alert" testID={"modelo-" + m.id + "-" + campo + "-sem-tamanho"} style={t(12.5, C.amberT, "600", { lineHeight: 18 })}>
          {ehPreco ? TM.precoSemTamanho : TM.minimoSemTamanho}
        </Text>
      ) : null}
      {outros.map((g) => (
        <Botao key={g.valor} texto={rotuloDoValor(g)} ao={() => { setValor(g.valor); setMarcados([]); }} altura={estreito ? 44 : 36} tipo="cheio" estilo={{ alignSelf: emLinha ? "auto" : "flex-start" }} estiloTexto={{ fontSize: 12.5 }} />
      ))}
      {atual && atual.tamanhos.length < m.tamanhos.length ? (
        <Elo texto={ehPreco ? TM.maisUmPreco : TM.maisUmMinimo} ao={() => { setValor(null); setMarcados([]); }} altura={estreito ? 44 : 36} estilo={{ alignSelf: emLinha ? "auto" : "flex-start" }} />
      ) : null}
    </View>
  );
}

