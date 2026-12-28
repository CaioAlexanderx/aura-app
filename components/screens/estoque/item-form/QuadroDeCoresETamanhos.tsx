// ============================================================
// AURA. — Cadastro de um produto · o quadro de cores e tamanhos (28/12/2026)
//
// Mockup aprovado: Cadastro.dc.html e Celular-Cadastro.dc.html. É a mesma
// grade da importação da nota (chegou/modelos/GradeDoModelo), com tudo editável
// no lugar: nome da cor e do tamanho, quantidade, código e custo.
//
// Não grava nada: cada mudança vai para o formulário (quadroRegras) e só sai no
// Salvar. O preço de venda continua na seção Preço; aqui fica só o "Outro preço
// para alguns tamanhos".
// ============================================================
import { useEffect, useRef, useState, type ReactNode } from "react";
import { View, Text, Pressable } from "react-native";
import { Colors } from "@/constants/colors";
import { PALETA } from "@/utils/paletaDeCores";
import { GradeDoModelo, type ExtrasDaGrade } from "../chegou/modelos/GradeDoModelo";
import { CamposDeNcm, MinimoDoModelo, OutroValor } from "../chegou/modelos/CorpoDoModelo";
import { Botao, Campo, Elo, Traco } from "../chegou/modelos/pecas";
import { C, MARCA, MONO, WEB, t, useEstiloDosModelos } from "../chegou/modelos/visualModelos";
import { TM } from "../chegou/modelos/textosModelos";
import { colunas, faixaDeCusto, quem, subtitulo, valoresPorTamanho } from "../chegou/modelos/vistaModelos";
import type { AcaoDoModelo, Modelo } from "../chegou/modelos/tipos";
import { novoCodigoDeBarras } from "./codigoDeBarras";
import { GRAVA_MINIMO_POR_TAMANHO, ID_DO_QUADRO, type AcaoDoQuadro } from "./quadroRegras";
import { hexValido } from "./regrasDaCor";
import { RolagemComSetas } from "./RolagemComSetas";
import { GRADES_PRONTAS, TQ } from "./textosDoQuadro";

/** O que o formulário entrega ao quadro. */
export type QuadroDoCadastro = {
  modelo: Modelo;
  semCusto: boolean;
  /** Cores que o servidor já tem: a bolinha não muda por aqui. */
  coresGravadas: string[];
  /** Devolve o aviso quando a mudança não pôde ser feita. */
  aoMudar: (a: AcaoDoQuadro) => string | undefined;
  minimoPorTamanho?: boolean;
};

/** O quadro inteiro é "Enter local" (não salva o produto) e segura o Esc do campo. */
const DO_QUADRO: any = { dataSet: { ...MARCA.dataSet, enterLocal: "1", quadroCores: "1" } };
const FIXO: any = WEB ? { position: "sticky", left: 0, zIndex: 1, alignSelf: "stretch", justifyContent: "center", backgroundColor: Colors.bg3 } : null;
/** Abaixo disto, um bloco por cor. */
const LARGURA_DA_TABELA = 460;
const pre = "modelo-" + ID_DO_QUADRO;

export function QuadroDeCoresETamanhos({ modelo: m, semCusto, coresGravadas, aoMudar, minimoPorTamanho = GRAVA_MINIMO_POR_TAMANHO, estreito, lojas }: QuadroDoCadastro & {
  estreito: boolean;
  /** "Quantidades de qual loja?", quando o cadastro é em várias. */
  lojas?: ReactNode;
}) {
  useEstiloDosModelos();
  const [aviso, setAviso] = useState<string | null>(null);
  const [bolinha, setBolinha] = useState<string | null>(null);
  const [tirando, setTirando] = useState(false);
  const [tirado, setTirado] = useState<string | null>(null);
  const caixa = useRef<any>(null);
  const mudar = (a: AcaoDoQuadro) => { setTirado(null); setAviso(aoMudar(a) || null); };
  const tirar = (a: AcaoDoQuadro, feito: string) => { const x = aoMudar(a); setAviso(x || null); setTirado(x ? null : feito); };
  const mudarRef = useRef(mudar);
  mudarRef.current = mudar;
  useTeclado(caixa, mudarRef);

  // A largura do quadro manda, não a da tela: na coluna do formulário com a
  // janela média não cabem os tamanhos lado a lado, e vale um bloco por cor.
  const [larg, setLarg] = useState(0);
  const emBlocos = estreito || (larg > 0 && larg < LARGURA_DA_TABELA);

  const alt = estreito ? 44 : 36;
  const vazio = !m.cores.length && !m.tamanhos.length;
  const gravadas = new Set(coresGravadas.map((h) => h.toUpperCase()));
  const cor = bolinha ? m.cores.find((c) => c.id === bolinha) : null;
  const semCodigo = m.celulas.filter((c) => !c.barras);

  function gerar(quais: typeof m.celulas) {
    const usados = new Set(m.celulas.map((c) => c.barras || "").filter(Boolean));
    quais.forEach((c) => mudar({ tipo: "mudarBarras", modeloId: m.id, corId: c.corId, tamanho: c.tamanho, barras: novoCodigoDeBarras((c.corId || "") + "|" + (c.tamanho || ""), usados) }));
  }

  const extras: ExtrasDaGrade = {
    antesDaCor: (id) => {
      const c = m.cores.find((x) => x.id === id);
      const bola = <View style={{ width: 16, height: 16, borderRadius: 8, borderWidth: 1, borderColor: C.line2, backgroundColor: (c && c.hex) || "transparent" }} />;
      const lugar: any = { width: estreito ? 44 : 28, height: estreito ? 44 : 34, alignItems: "center", justifyContent: "center", flexShrink: 0, marginLeft: estreito ? -12 : 0 };
      if (!c || gravadas.has(id.toUpperCase())) return <View style={lugar}>{bola}</View>;
      return (
        <Pressable onPress={() => setBolinha(bolinha === id ? null : id)} accessibilityRole="button" accessibilityLabel={TQ.bolinhaDe(c.nome)} testID={"quadro-bolinha-" + id} style={lugar}>
          {bola}
        </Pressable>
      );
    },
    naCasa: (corId, tamanho, modo) => {
      if (modo !== "barras") return null;
      const c = m.celulas.find((x) => x.corId === corId && x.tamanho === tamanho);
      return c && !c.barras ? <Elo texto={TQ.gerar} rotulo={TQ.gerarDe(quem(m, corId, tamanho))} ao={() => gerar([c])} altura={estreito ? 44 : 24} tam={12} estilo={estreito ? { minWidth: 56, alignItems: "center" } : null} /> : null;
    },
    barra: (modo) => (
      <>
        {aviso ? <Text accessibilityRole="alert" testID="quadro-aviso" style={t(12.5, C.amberT, "600", { lineHeight: 18 })}>{aviso}</Text> : null}
        {modo === "barras" && semCodigo.length ? (
          <Botao texto={TQ.gerarFaltam(semCodigo.length)} ao={() => gerar(semCodigo)} altura={alt} estilo={{ alignSelf: "flex-start" }} estiloTexto={{ fontSize: 12.5 }} testID="quadro-gerar-faltam" />
        ) : null}
      </>
    ),
    vazio: <Text testID="estoque-sem-grade" style={t(12.5, C.ink3, "400", { lineHeight: 18 })}>{TQ.vazio}</Text>,
    rolar: (tabela: ReactNode, minima: number, coluna: number) => (
      <RolagemComSetas testID="grade-rolagem" style={{ borderWidth: 1, borderColor: C.cel, borderRadius: 12 }} colunaFixa={130} coluna={coluna}>
        {/* Em pixels: com "100%" a tabela crescia pela soma dos campos. */}
        <View style={{ width: Math.max(minima, larg - 2) }}>{tabela}</View>
      </RolagemComSetas>
    ),
    nomeFixo: FIXO,
  };

  return (
    <View ref={caixa} {...DO_QUADRO} style={{ gap: 12 }} testID="quadro-cores-tamanhos" onLayout={(e) => { const w = Math.round(e.nativeEvent.layout.width); if (w > 0) setLarg(w); }}>
      <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
        <Text accessibilityRole="header" style={t(15, C.ink, "700")}>{TQ.titulo}</Text>
        {vazio ? null : <Text testID="quadro-subtitulo" style={t(12.5, C.ink3)}>{subtitulo(m, false)}</Text>}
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <Text style={[t(12.5, C.ink2, "600"), estreito ? { width: "100%" } : null] as any}>{TQ.comecar}</Text>
        {GRADES_PRONTAS.map((g) => (
          <Botao
            key={g.id} texto={g.texto} tipo="suave" altura={alt} testID={"quadro-grade-" + g.id} estilo={{ borderRadius: 99, paddingHorizontal: 12 }} estiloTexto={{ fontSize: 12.5 }}
            // Todos já estão no quadro: nada a acrescentar, nada a avisar.
            ao={() => { mudar({ tipo: "acrescentarTamanho", modeloId: m.id, tamanho: g.tamanhos.join(", ") }); setAviso(null); }}
          />
        ))}
      </View>
      {lojas}
      <GradeDoModelo m={m} estreito={emBlocos} semCusto={semCusto} comLote={false} semAgrupar={false} erros={[]} aoMudar={mudar} extras={extras} />

      {cor ? (
        <EscolherBolinha
          nome={cor.nome} hex={cor.hex} estreito={estreito} aoFechar={() => setBolinha(null)}
          ao={(para) => { setTirado(null); const a = aoMudar({ tipo: "escolherBolinha", hex: cor.id, para }); setAviso(a || null); if (!a) setBolinha(para.toUpperCase()); }}
        />
      ) : null}

      {tirado ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flexWrap: "wrap" }} testID="quadro-tirado">
          <Text accessibilityRole="alert" style={t(13, C.ink2, "600")}>{tirado}</Text>
          <Elo texto={TQ.desfazer} ao={() => mudar({ tipo: "desfazerTirar" })} altura={alt} testID="quadro-desfazer" />
        </View>
      ) : null}
      {vazio ? null : (
        <>
          <Elo texto={tirando ? TQ.tirarPronto : TQ.tirar} ao={() => setTirando(!tirando)} altura={alt} expandido={tirando} estilo={{ alignSelf: "flex-start" }} testID="quadro-tirar" />
          {tirando ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }} testID="quadro-tirar-lista">
              {m.cores.map((c) => <Tirar key={c.id} nome={c.nome} rotulo={TQ.tirarCor(c.nome)} altura={alt} ao={() => tirar({ tipo: "tirarCor", hex: c.id }, TQ.corTirada(c.nome))} />)}
              {m.tamanhos.map((x) => <Tirar key={x} nome={x} rotulo={TQ.tirarTamanho(x)} altura={alt} ao={() => tirar({ tipo: "tirarTamanho", tamanho: x }, TQ.tamanhoTirado(x))} />)}
            </View>
          ) : null}
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <CamposDeNcm m={m} altura={estreito ? 44 : 34} aoMudar={mudar} />
          </View>
          <OutroPreco m={m} estreito={estreito} semCusto={semCusto} aoMudar={mudar} />
        </>
      )}
      <MinimoDoModelo m={m} estreito={estreito} aoMudar={mudar} porTamanho={minimoPorTamanho} />
    </View>
  );
}

function Tirar({ nome, rotulo, altura, ao }: { nome: string; rotulo: string; altura: number; ao: () => void }) {
  return (
    <Botao ao={ao} altura={altura} rotulo={rotulo} estilo={{ paddingHorizontal: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Text style={t(12.5, C.ink, "600")}>{nome}</Text>
        <Traco nome="x" tam={12} cor={C.ink3} />
      </View>
    </Botao>
  );
}

function textoDaMargem(m: Modelo): string | null {
  const f = faixaDeCusto(m.celulas.filter((c) => c.preco === null));
  if (!f || !m.preco) return null;
  const mg = (c: number) => Math.round((Number(m.preco) / c - 1) * 100);
  return mg(f.max) === mg(f.min) ? TQ.margemUma(mg(f.min)) : TQ.margemFaixa(mg(f.max), mg(f.min));
}

function OutroPreco({ m, estreito, semCusto, aoMudar }: { m: Modelo; estreito: boolean; semCusto: boolean; aoMudar: (a: AcaoDoModelo) => void }) {
  const outros = valoresPorTamanho(m, "preco");
  const [aberto, setAberto] = useState(false);
  const on = aberto || outros.length > 0;
  const margem = semCusto ? null : textoDaMargem(m);
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
        {margem ? <Text testID="quadro-margem" style={t(12.5, C.ink2, "600")}>{margem}</Text> : null}
        {m.tamanhos.length > 1 || outros.length ? (
          <Elo
            texto={on ? TM.umPreco : TM.outroPreco} altura={estreito ? 44 : 36} tam={estreito ? 13.5 : 13} expandido={on} testID={pre + "-outro-preco"}
            ao={() => {
              if (outros.length) aoMudar({ tipo: "mudarPrecoDosTamanhos", modeloId: m.id, tamanhos: colunas(m), preco: null });
              setAberto(!on);
            }}
          />
        ) : null}
      </View>
      {on && m.tamanhos.length ? <OutroValor m={m} campo="preco" estreito={estreito} aoMudar={aoMudar} /> : null}
    </View>
  );
}

/** Só em cor nova: o tom que aparece na bolinha. */
function EscolherBolinha({ nome, hex, estreito, ao, aoFechar }: { nome: string; hex: string | null; estreito: boolean; ao: (hex: string) => void; aoFechar: () => void }) {
  const lado = estreito ? 44 : 32;
  return (
    <View style={{ padding: 12, borderRadius: 12, backgroundColor: C.bg4, gap: 8 }} testID="quadro-escolher-bolinha">
      <Text style={t(13, C.ink, "600")}>{TQ.escolherBolinha(nome)}</Text>
      <Text style={t(12, C.ink3)}>{TQ.escolherBolinhaApoio}</Text>
      <View {...({ role: "group" } as any)} accessibilityLabel={TQ.escolherBolinha(nome)} style={{ flexDirection: "row", flexWrap: "wrap", gap: estreito ? 2 : 4 }}>
        {PALETA.map((c) => {
          const on = c.hex.toUpperCase() === String(hex || "").toUpperCase();
          return (
            <Pressable
              key={c.hex} onPress={() => ao(c.hex)} accessibilityRole="button" accessibilityLabel={c.nome} testID={"quadro-tom-" + c.hex}
              {...({ "aria-pressed": on, title: c.nome } as any)}
              style={{ width: lado, height: lado, alignItems: "center", justifyContent: "center", borderRadius: 9, borderWidth: 2, borderColor: on ? C.violet : "transparent" }}
            >
              <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 1, borderColor: C.line2, backgroundColor: c.hex }} />
            </Pressable>
          );
        })}
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <Campo
          valor={hex || ""} rotulo={TQ.codigoDaCor} placeholder="#C3B091" limpar={(x) => x.slice(0, 7)} testID="quadro-tom-codigo"
          estilo={[MONO, { width: 110, height: estreito ? 44 : 36, paddingHorizontal: 10, borderRadius: 9, borderWidth: 1, borderColor: C.line2, backgroundColor: C.bg3, fontSize: 13 }]}
          ao={(x) => { const h = hexValido(x); if (h) ao(h); }}
        />
        <Elo texto={TQ.bolinhaPronta} ao={aoFechar} altura={estreito ? 44 : 36} testID="quadro-bolinha-pronta" />
      </View>
    </View>
  );
}

/**
 * Teclado do quadro (web). Enter numa casa vai para a próxima: o leitor manda
 * Enter depois de cada bipe, e a grade inteira se bipa sem tocar na tela. Enter
 * no nome novo já abre o próximo. Colar uma coluna de planilha em "+ Tamanho"
 * separa os tamanhos (o campo de uma linha juntaria tudo).
 */
function useTeclado(caixa: { current: any }, mudar: { current: (a: AcaoDoQuadro) => void }) {
  useEffect(() => {
    const el = caixa.current as HTMLElement | null;
    if (!WEB || !el || typeof el.addEventListener !== "function") return;
    const id = (x: any): string => (x && x.getAttribute && x.getAttribute("data-testid")) || "";
    const tecla = (e: KeyboardEvent) => {
      if (e.key !== "Enter" || e.isComposing || (e.target as any)?.tagName !== "INPUT") return;
      const campo = e.target as HTMLInputElement;
      if (id(campo).startsWith("celula-")) {
        const casas = Array.from(el.querySelectorAll('input[data-testid^="celula-"]')) as HTMLInputElement[];
        const proxima = casas[casas.indexOf(campo) + 1];
        if (proxima) setTimeout(() => { proxima.focus(); proxima.select?.(); }, 0);
        return;
      }
      const novo = id(campo) === pre + "-novo-tamanho" ? "-mais-tamanho" : id(campo) === pre + "-novo-cor" ? "-mais-cor" : null;
      if (novo && campo.value.trim()) setTimeout(() => (el.querySelector('[data-testid="' + pre + novo + '"]') as HTMLElement | null)?.click(), 0);
    };
    const colar = (e: ClipboardEvent) => {
      if (id(e.target) !== pre + "-novo-tamanho") return;
      const colado = e.clipboardData ? e.clipboardData.getData("text") : "";
      if (!/[\r\n\t]/.test(colado.trim())) return;
      e.preventDefault();
      mudar.current({ tipo: "acrescentarTamanho", modeloId: ID_DO_QUADRO, tamanho: colado.split(/[\r\n\t]+/).filter((x) => x.trim()).join("; ") });
    };
    el.addEventListener("keydown", tecla, true);
    el.addEventListener("paste", colar, true);
    return () => { el.removeEventListener("keydown", tecla, true); el.removeEventListener("paste", colar, true); };
  }, [caixa, mudar]);
}
