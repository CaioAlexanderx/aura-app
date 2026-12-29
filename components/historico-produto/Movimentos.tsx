// "Tudo o que entrou e saiu": filtros com contagem e a lista. No computador,
// tabela; em tela estreita, cartões. Toda venda abre aquela venda.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";
import { Colors } from "@/constants/colors";
import { C, MONO, WEB, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { numero } from "@/components/painel-vidro/pecas";
import { Pilula, TH } from "@/components/screens/vendas/vendasVidro";
import { useValoresOcultos } from "@/stores/valoresOcultos";
import type { FiltroDasLinhas } from "./tipos";
import { filtrosComContagem, type Destino, type LinhaPronta } from "./regras/linhas";
import { AVISO, CORES, CartaoHist, LinkDoDestino, SUBLINHADO, Titulo, mini, sub } from "./pecas";

type Props = {
  linhas: LinhaPronta[];
  contagem: Partial<Record<FiltroDasLinhas, number>>;
  filtro: FiltroDasLinhas;
  onFiltro: (f: FiltroDasLinhas) => void;
  /** Quantas há ao todo quando a lista está cortada; null = está inteira. */
  verTudo: number | null;
  /** A lista já foi aberta e ainda há páginas: o botão traz a próxima. */
  mais: boolean;
  onVerTudo: () => void;
  carregando: boolean;
  erro: boolean;
  onTentar: () => void;
  /** "Vendas de Bia": só as vendas de uma pessoa, vindo do "Ver todas". */
  pessoa: string | null;
  onTirarPessoa: () => void;
  destaque: string | null;
  celular: boolean;
  /** Palpite pela janela, até a lista medir o próprio espaço. */
  tabela: boolean;
  onOutraLoja: (d: Destino) => void;
  /** A pessoa abriu a venda ou o pedido da linha: na volta, a linha está destacada. */
  onAbrir: (l: LinhaPronta) => void;
  onDizer: (l: LinhaPronta, botao: string) => void;
  rodape?: ReactNode;
};

const COL = { quando: 100, pecas: 60, ficou: 92, quem: 104, valor: 112, acao: 132 };
/** Menos que isso, a descrição e o cliente ficam espremidos: viram cartões. */
const LARGURA_DA_TABELA = 920;
const DIREITA = { textAlign: "right" as const };

function Nome({ l, onOutraLoja, onAbrir, altura }: { l: LinhaPronta; onOutraLoja: (d: Destino) => void; onAbrir: Props["onAbrir"]; altura: number }) {
  if (!l.destino) return <Text style={tx(14, C.ink, "700")}>{l.titulo}</Text>;
  return (
    <LinkDoDestino destino={l.destino} altura={altura} onOutraLoja={onOutraLoja} aoAbrir={() => onAbrir(l)} testID={"linha-titulo-" + l.id}
      aria={l.destino.texto + ": " + l.titulo}>
      <Text style={tx(14, Colors.violet3, "700", SUBLINHADO)}>{l.titulo}</Text>
    </LinkDoDestino>
  );
}

/** "Dizer o que houve", na coluna da ação. O painel abre no cartão da conta. */
function Dizer({ l, onDizer }: { l: LinhaPronta; onDizer: Props["onDizer"] }) {
  if (!l.dizer) return null;
  return (
    <Pressable onPress={() => onDizer(l, "linha-dizer-" + l.id)} testID={"linha-dizer-" + l.id} accessibilityRole="button" accessibilityLabel={l.dizer.aria} style={{ minHeight: 44, justifyContent: "center" }}>
      <Text style={tx(13.5, Colors.violet3, "600")}>{l.dizer.texto}</Text>
    </Pressable>
  );
}

function fundoDa(l: LinhaPronta, destaque: boolean): string {
  return destaque ? C.sel : l.aviso ? AVISO.fundo : "transparent";
}

type UmaLinha = { l: LinhaPronta; destaque: boolean; onOutraLoja: (d: Destino) => void; onAbrir: Props["onAbrir"]; onDizer: Props["onDizer"] };
function LinhaDaTabela({ l, destaque, onOutraLoja, onAbrir, onDizer }: UmaLinha) {
  const { m } = useValoresOcultos();
  return (
    <View testID={"linha-" + l.id} {...(WEB ? ({ role: "row" } as any) : null)}
      style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56, paddingVertical: 6, paddingHorizontal: 12, borderBottomWidth: 1, borderBottomColor: C.line, borderRadius: 12, backgroundColor: fundoDa(l, destaque), ...(destaque && WEB ? ({ boxShadow: "inset 0 0 0 1px " + C.selb } as any) : null) }}>
      <Text style={mini(C.ink3, "400", { width: COL.quando, fontFamily: MONO })}>{l.quando}</Text>
      <View style={{ flex: 1.6, minWidth: 0, alignItems: "flex-start" }}>
        <Nome l={l} onOutraLoja={onOutraLoja} onAbrir={onAbrir} altura={28} />
        {l.sub ? <Text style={mini()}>{l.sub}</Text> : null}
      </View>
      <Text style={[numero(17, 22), DIREITA, { width: COL.pecas, color: CORES[l.tom] }]}>{l.pecas}</Text>
      <Text style={mini(C.ink3, "400", { width: COL.ficou })}>{l.ficou}</Text>
      <View style={{ flex: 1, minWidth: 0, alignItems: "flex-start" }}>
        {l.cliente ? (l.cliente.destino
          ? <LinkDoDestino destino={l.cliente.destino} onOutraLoja={onOutraLoja} aria={"Abrir o cadastro de " + l.cliente.nome}><Text numberOfLines={1} style={tx(13.5, C.ink, "600", SUBLINHADO)}>{l.cliente.nome}</Text></LinkDoDestino>
          : <Text numberOfLines={1} style={tx(13.5, C.ink, "600")}>{l.cliente.nome}</Text>) : null}
      </View>
      <Text style={mini(C.ink3, "400", { width: COL.quem })}>{l.quem}</Text>
      <View style={{ width: COL.valor, alignItems: "flex-end" }}>
        <Text style={numero(13.5, 18)}>{m(l.valor)}</Text>
        {l.extra ? <Text style={mini(C.ink3, "400", DIREITA)}>{m(l.extra)}</Text> : null}
      </View>
      <View style={{ width: COL.acao, alignItems: "flex-end" }}>
        {l.destino ? <LinkDoDestino destino={l.destino} onOutraLoja={onOutraLoja} aoAbrir={() => onAbrir(l)} testID={"linha-abrir-" + l.id}><Text style={tx(13.5, Colors.violet3, "600")}>{l.destino.texto}</Text></LinkDoDestino> : <Dizer l={l} onDizer={onDizer} />}
      </View>
    </View>
  );
}

function CartaoDaLinha({ l, destaque, onOutraLoja, onAbrir, onDizer }: UmaLinha) {
  const { m } = useValoresOcultos();
  const temLinks = !!l.destino || !!l.cliente || !!l.dizer;
  return (
    <View testID={"linha-" + l.id} style={{ gap: 4, padding: 12, borderRadius: 16, borderWidth: 1, borderColor: destaque ? C.selb : C.line2, backgroundColor: fundoDa(l, destaque) }}>
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 10 }}>
        <View style={{ flex: 1, minWidth: 0, alignItems: "flex-start" }}>
          <Nome l={l} onOutraLoja={onOutraLoja} onAbrir={onAbrir} altura={44} />
          {l.sub ? <Text style={mini()}>{l.sub}</Text> : null}
        </View>
        <View style={{ alignItems: "flex-end" }}>
          <Text style={[numero(20, 22), { color: CORES[l.tom] }]}>{l.pecas}</Text>
          <Text style={mini(C.ink3, "400", { fontSize: 11.5 })}>{l.ficou}</Text>
        </View>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 10, rowGap: 4 }}>
        <Text style={mini(C.ink3, "400", { fontFamily: MONO })}>{l.quando}</Text>
        {l.quem ? <Text style={mini()}>{l.quem}</Text> : null}
        {l.valor ? <Text style={numero(12.5, 17)}>{m(l.valor)}</Text> : null}
        {l.extra ? <Text style={mini()}>{m(l.extra)}</Text> : null}
      </View>
      {temLinks ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 18 }}>
          {l.cliente ? (l.cliente.destino
            ? <LinkDoDestino destino={l.cliente.destino} onOutraLoja={onOutraLoja} aria={"Abrir o cadastro de " + l.cliente.nome}><Text style={tx(13.5, Colors.violet3, "600")}>{l.cliente.nome}</Text></LinkDoDestino>
            : <Text style={mini(C.ink, "600")}>{l.cliente.nome}</Text>) : null}
          {l.destino ? <LinkDoDestino destino={l.destino} onOutraLoja={onOutraLoja} aoAbrir={() => onAbrir(l)} testID={"linha-abrir-" + l.id}><Text style={tx(13.5, Colors.violet3, "600")}>{l.destino.texto}</Text></LinkDoDestino> : <Dizer l={l} onDizer={onDizer} />}
        </View>
      ) : null}
    </View>
  );
}

function Cabecalho() {
  const c = (texto: string, estilo: any) => <Text key={texto} {...(WEB ? ({ role: "columnheader" } as any) : null)} style={[TH, { fontSize: 11 }, estilo]}>{texto}</Text>;
  return (
    <View {...(WEB ? ({ role: "row" } as any) : null)} style={{ flexDirection: "row", gap: 12, paddingHorizontal: 12, paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: C.line2 }}>
      {c("Quando", { width: COL.quando })}
      {c("O que houve", { flex: 1.6, minWidth: 0 })}
      {c("Peças", { width: COL.pecas, ...DIREITA })}
      {c("Estoque", { width: COL.ficou })}
      {c("Cliente", { flex: 1, minWidth: 0 })}
      {c("Quem", { width: COL.quem })}
      {c("Valor", { width: COL.valor, ...DIREITA })}
      <View style={{ width: COL.acao }} />
    </View>
  );
}

export function Movimentos(p: Props) {
  const alvo = useRef<any>(null);
  const [espaco, setEspaco] = useState<number | null>(null);
  const tabela = espaco ? espaco >= LARGURA_DA_TABELA : p.tabela;
  const achou = !!p.destaque && p.linhas.some((l) => l.id === p.destaque);
  // Quem veio de uma venda cai direto nela.
  useEffect(() => {
    if (!achou || !WEB) return;
    const t = setTimeout(() => { try { alvo.current?.scrollIntoView?.({ block: "center" }); } catch { /* sem rolagem */ } }, 350);
    return () => clearTimeout(t);
  }, [achou, p.destaque]);

  const filtros = filtrosComContagem(p.contagem).map((f) => (
    <Pilula key={f.chave} on={!p.pessoa && p.filtro === f.chave} onPress={() => p.onFiltro(f.chave)} testID={"filtro-" + f.chave}
      extra={WEB ? { "aria-pressed": !p.pessoa && p.filtro === f.chave } : undefined}>{f.texto}</Pilula>
  ));
  const grupo = { accessibilityLabel: "Filtrar", ...(WEB ? ({ role: "group" } as any) : null) };
  const Um = tabela ? LinhaDaTabela : CartaoDaLinha;
  return (
    <CartaoHist rotulo="Tudo o que entrou e saiu" celular={p.celular} atraso={0.15} testID="historico-movimentos">
      {p.celular ? (
        <>
          <Titulo>Tudo o que entrou e saiu</Titulo>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -18, flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 18 }} {...grupo} {...(WEB ? ({ dataSet: { cfgChips: "1" } } as any) : null)}>{filtros}</ScrollView>
        </>
      ) : (
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
          <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 260, minWidth: 0 }}><Titulo>Tudo o que entrou e saiu</Titulo></View>
          <View {...grupo} style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{filtros}</View>
        </View>
      )}
      {p.pessoa ? (
        <Pilula on onPress={p.onTirarPessoa} testID="filtro-pessoa" label={p.pessoa + ". Ver tudo de novo"} estilo={{ alignSelf: "flex-start" }}>{p.pessoa + "  ×"}</Pilula>
      ) : null}
      <View accessibilityLabel="Movimentações do produto" {...(WEB && tabela ? ({ role: "table" } as any) : null)} onLayout={(e) => setEspaco(e.nativeEvent.layout.width)} style={[tabela ? null : { gap: 8 }, p.carregando && p.linhas.length ? { opacity: 0.55 } : null]}>
        {tabela && p.linhas.length ? <Cabecalho /> : null}
        {p.linhas.map((l) => {
          const destaque = l.id === p.destaque;
          return <View key={l.id} ref={destaque ? alvo : undefined}><Um l={l} destaque={destaque} onOutraLoja={p.onOutraLoja} onAbrir={p.onAbrir} onDizer={p.onDizer} /></View>;
        })}
      </View>
      {p.erro ? (
        <View testID="historico-lista-erro" style={{ gap: 8, alignItems: "flex-start" }}>
          <Text style={sub()}>A lista não abriu agora.</Text>
          <Pilula onPress={p.onTentar}>Tentar de novo</Pilula>
        </View>
      ) : null}
      {!p.linhas.length && !p.carregando && !p.erro ? <Text testID="historico-vazio" style={sub()}>{p.filtro === "tudo" && !p.pessoa ? "Nada entrou nem saiu neste período." : "Nada desse tipo neste período."}</Text> : null}
      {p.carregando ? <ActivityIndicator color={C.acc} style={{ alignSelf: "flex-start" }} /> : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 18, rowGap: 8 }}>
        {p.verTudo != null && !p.carregando ? <Pilula onPress={p.onVerTudo} testID="historico-ver-tudo">{p.mais ? "Ver mais" : "Ver tudo (" + p.verTudo + ")"}</Pilula> : null}
        {p.rodape}
      </View>
    </CartaoHist>
  );
}
