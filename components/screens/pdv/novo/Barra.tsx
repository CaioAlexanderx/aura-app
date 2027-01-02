// Caixa novo: a barra no pé da lista. As teclas são as de hoje (pecasDaBarra); no
// fim dela, os Atalhos e o estado do leitor, do caixa e da internet.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import { C, WEB, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { FaixaDeConexaoVisual } from "@/components/desktop/FaixaDeConexao";
import { useTemTeclado } from "@/hooks/useTemTeclado";
import { textoDaFaixa, type EstadoDaConexao } from "@/lib/offline/conexaoDoCaixa";
import { TEXTOS_DO_CAIXA_NOVO as T } from "@/utils/caixaNovo";
import { pecasDaBarra, type MomentoDaBarra, type PecaDaBarra } from "../BarraDeTeclas";
import { EtiquetaDeTecla } from "../EtiquetaDeTecla";
import { CODIGO_VISIVEL_MS, leitorStatusA11y, leitorStatusText } from "../ScannerStatusChip";
import { TEXTOS_DA_BARRA, TEXTOS_DOS_ATALHOS } from "../textosDosAtalhos";
import { Selo, Tecla } from "./pecas";
import { semQuebra, v } from "./visual";

export type EstadoDoCaixa = {
  /** O envio das vendas (só no app para PC). null = nada a dizer. */
  conexao: EstadoDaConexao | null;
  /** Sem internet e sem os dados da loja no computador: a venda não sai (useVendaSemInternet). */
  naoRegistra?: boolean;
  lendo: boolean; ultimoCodigo: string | null;
  /** null = a loja não abre nem fecha caixa (ou ainda está carregando). */
  aberto: boolean | null;
  abrir: (() => void) | null;
  notaAutomatica: boolean;
};

/** Sem internet, enviando ou com venda por enviar: o selo diz isto, e o toque abre o detalhe. */
export function textoDaConexao(c: EstadoDaConexao | null): { tom: "atenc" | "neutro"; texto: string } | null {
  if (!c) return null;
  if (c.tipo === "offline") return { tom: "atenc", texto: T.semInternet(c.vendasGuardadas) };
  const t = textoDaFaixa(c);
  if (c.tipo === "enviando") return { tom: "neutro", texto: "Enviando " + t.direita[0] };
  return c.vendasGuardadas > 0 || c.operacoesGuardadas > 0 ? { tom: "neutro", texto: t.detalhe.replace("· ", "") } : null;
}

export function textoDoEstado(e: Omit<EstadoDoCaixa, "conexao" | "naoRegistra">, codigo: string | null, curto?: boolean): { tom: "bom" | "atenc"; texto: string } {
  if (e.aberto === false) return { tom: "atenc", texto: T.caixaFechado };
  const leitor = codigo || (e.lendo ? T.lendo : leitorStatusText(false));
  return { tom: e.lendo ? "bom" : "atenc", texto: e.aberto && !(curto && codigo) ? leitor + " · " + T.caixaAberto : leitor };
}

/** O selo da conexão; o toque abre a faixa de hoje, com a hora e a contagem, ou por que a venda não sai. */
function Conexao({ selo, children, noTopo }: { selo: { tom: "atenc" | "neutro"; texto: string }; children: ReactNode; noTopo?: boolean }) {
  const [aberto, setAberto] = useState(false);
  const raiz = useRef<any>(null);
  useEffect(() => {
    if (!aberto || !WEB || typeof document === "undefined") return;
    const fora = (ev: MouseEvent) => { if (!raiz.current?.contains?.(ev.target)) setAberto(false); };
    const esc = (ev: KeyboardEvent) => { if (ev.key === "Escape") { ev.stopPropagation(); setAberto(false); } };
    document.addEventListener("mousedown", fora);
    window.addEventListener("keydown", esc, true);
    return () => { document.removeEventListener("mousedown", fora); window.removeEventListener("keydown", esc, true); };
  }, [aberto]);
  return (
    <View ref={raiz} style={{ position: "relative" }}>
      <Pressable onPress={() => setAberto((x) => !x)} testID="caixa-novo-estado" accessibilityRole="button" accessibilityLabel={selo.texto} aria-expanded={aberto} style={{ minHeight: 36, justifyContent: "center" }}>
        <Selo tom={selo.tom} texto={selo.texto} />
      </Pressable>
      {aberto ? (
        <View testID="caixa-novo-conexao" style={[v.menu, noTopo ? { left: 0, width: "min(360px, calc(100vw - 28px))" as any, paddingBottom: 0 } : { top: "auto", bottom: "100%", marginTop: 0, marginBottom: 8, right: 0, width: 360, paddingBottom: 0 }]}>
          {children}
        </View>
      ) : null}
    </View>
  );
}

const NAO_REGISTRA = { tom: "atenc" as const, texto: T.naoRegistraVendas };

/** No topo do celular cabe pouco: o caixa (ou o código que acabou de ser lido). */
function textoCurto(e: EstadoDoCaixa, codigo: string | null): { tom: "bom" | "atenc"; texto: string } {
  if (e.aberto === false || codigo || e.aberto === null) return textoDoEstado(e, codigo, true);
  return { tom: "bom", texto: T.caixaAberto };
}

export function Estado({ e, curto, noTopo }: { e: EstadoDoCaixa; curto: boolean; noTopo?: boolean }) {
  if (e.naoRegistra) return <Conexao key="nao" selo={NAO_REGISTRA} noTopo={noTopo}><Text {...({ role: "status" } as any)} style={[tx(14, C.ink2, "400", { lineHeight: 20 }), { padding: 8, paddingBottom: 16 }]}>{T.porqueNaoRegistra}</Text></Conexao>;
  const conexao = textoDaConexao(e.conexao);
  return conexao ? <Conexao key="sim" selo={noTopo && e.conexao!.tipo === "offline" ? { ...conexao, texto: T.semInternetCurto } : conexao} noTopo={noTopo}><FaixaDeConexaoVisual estado={e.conexao!} /></Conexao> : <LeitorECaixa e={e} curto={curto} noTopo={noTopo} />;
}

/** `curto`: na lista estreita o código lido aparece sozinho, para a barra não mudar de altura a cada bipe. */
function LeitorECaixa({ e, curto, noTopo }: { e: EstadoDoCaixa; curto: boolean; noTopo?: boolean }) {
  const [codigo, setCodigo] = useState<string | null>(null);
  useEffect(() => {
    setCodigo(e.ultimoCodigo);
    if (!e.ultimoCodigo) return;
    const t = setTimeout(() => setCodigo(null), CODIGO_VISIVEL_MS);
    return () => clearTimeout(t);
  }, [e.ultimoCodigo]);
  const { tom, texto } = noTopo ? textoCurto(e, codigo) : textoDoEstado(e, codigo, curto);
  const selo = <Selo tom={tom} texto={texto} />;
  const label = texto + ". " + leitorStatusA11y(e.lendo, codigo);
  return e.abrir
    ? <Pressable onPress={e.abrir} testID="caixa-novo-estado" accessibilityRole="button" accessibilityLabel={label + ". " + (e.aberto ? T.fecharCaixa : T.abrirCaixa)} style={{ minHeight: 36, justifyContent: "center" }}>{selo}</Pressable>
    : <View testID="caixa-novo-estado" accessibilityLabel={label}>{selo}</View>;
}

/** As teclas de hoje, em menos palavras: com itens na venda, uma linha só. "+ e −" continuam valendo e estão em Atalhos. */
export function teclasDaBarra(m: MomentoDaBarra): PecaDaBarra[] {
  const pecas = pecasDaBarra(m);
  if (m.tipo === "receber") return pecas.map((p) => ({ ...p, texto: p.texto === TEXTOS_DA_BARRA.forma ? T.forma : p.texto === TEXTOS_DA_BARRA.voltarAVenda ? T.voltarBarra : p.texto }));
  if (m.tipo === "texto" && m.abreEscolha) return pecas.map((p) => (p.texto === TEXTOS_DA_BARRA.colocar ? { ...p, texto: T.abrirAEscolha } : p));
  if (m.tipo !== "vazio" || !m.comItens) return pecas;
  return pecas.filter((p) => p.texto !== TEXTOS_DA_BARRA.maisEMenos).map((p) => (p.texto === TEXTOS_DA_BARRA.quantidade ? { ...p, texto: T.quantidade } : p));
}

export function Barra({ momento, atalhos, estado, lados }: { momento: MomentoDaBarra | null; atalhos: { aberta: boolean; alternar: () => void } | null; /** null = o estado está no topo (celular). */ estado: EstadoDoCaixa | null; lados: number }) {
  const teclado = useTemTeclado();
  const pecas = teclado && momento ? teclasDaBarra(momento) : [];
  // Lista estreita: folgas menores e "Atalhos" sem a tecla, para caber numa linha.
  const estreita = lados < 20;
  const vao = estreita ? 8 : 18, letra = estreita ? 12.5 : 13;
  const id = momento?.tipo === "texto" ? "pdv-dica-da-busca" : momento?.tipo === "item" ? "pdv-dica-do-item" : undefined;
  return (
    <View testID="pdv-barra-de-teclas" style={{ flexShrink: 0, marginHorizontal: lados, minHeight: 54, paddingVertical: 8, borderTopWidth: 1, borderTopColor: C.line2, flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: vao, rowGap: 6, zIndex: 40 }}>
      <View testID={id} style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: vao, rowGap: 6, flexShrink: 1 }}>
        {pecas.map((p) => (
          <View key={p.texto} style={{ flexDirection: "row", alignItems: "center", gap: estreita ? 5 : 7 }}>
            {p.teclas.map((t, i) => (t.palavra
              ? <Text key={i} style={tx(letra, C.ink3)}>{t.palavra}</Text>
              : <EtiquetaDeTecla key={i} campo={t.campo} acao={t.acao} texto={t.texto} style={v.tecla as any} />))}
            <Text style={tx(letra, C.ink3, "400", semQuebra)}>{p.texto}</Text>
          </View>
        ))}
      </View>
      <View style={{ marginLeft: "auto", flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: estreita ? 8 : 14, rowGap: 6 } as any}>
        {teclado && atalhos ? (
          <Pressable onPress={atalhos.alternar} testID="pdv-botao-atalhos" accessibilityRole="button" accessibilityLabel={TEXTOS_DOS_ATALHOS.botaoA11y} aria-expanded={atalhos.aberta}
            style={{ minHeight: 36, flexDirection: "row", alignItems: "center", gap: 7 }}>
            <Text style={tx(letra, C.ink3, "600")}>{TEXTOS_DOS_ATALHOS.botao}</Text>
            {estreita ? null : <Tecla acao="legenda" />}
          </Pressable>
        ) : null}
        {estado?.notaAutomatica ? <Selo tom="neutro" texto={T.notaAutomatica} /> : null}
        {estado ? <Estado e={estado} curto={estreita} /> : null}
      </View>
    </View>
  );
}
