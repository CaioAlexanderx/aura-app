// Caixa novo: a busca, a Troca, as Comandas e o "Mais", numa linha só.
import { forwardRef, memo, useEffect, useImperativeHandle, useRef, useState, type LegacyRef, type RefObject } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { C, WEB, estiloMeta, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { Pilula } from "@/components/screens/vendas/vendasVidro";
import { Icon } from "@/components/Icon";
import { TESTID_DO_SELETOR } from "@/hooks/useCursorNaBusca";
import { MOTIVO_SEM_INTERNET } from "@/lib/offline/conexaoDoCaixa";
import { TEXTOS_DO_CAIXA_NOVO as T } from "@/utils/caixaNovo";
import type { AcaoDoCaixa } from "@/utils/atalhosDoCaixa";
import { ACT_LABELS, CodigoManualForm, a11yDoBotao, type AlternarHandle, type MaisHandle } from "../ActionToolbar";
import { SearchBox, type SearchBoxHandle } from "../SearchBox";
import { ValePresentePainel } from "../ValePresentePainel";
import type { ValeDoCaixa } from "../ValePresenteBox";
import { Selo, Tecla } from "./pecas";
import { peca, semQuebra, v, vidro } from "./visual";

type Vista = "menu" | "codigo" | "vale";

export type PropsDoMais = {
  vale: ValeDoCaixa | null;
  semInternet: boolean;
  onScan: (code: string) => void;
  listening: boolean;
  lastCode: string | null;
  /** Loja sem produto nenhum: não há código a digitar. */
  semCodigo: boolean;
  semCadastro: { aberto: boolean; alternar: () => void } | null;
  /** null = a loja não abre nem fecha caixa. */
  caixa: { aberto: boolean; quem: string | null; alternar: () => void } | null;
  onTelaDeAntes: () => void;
  /** O Caixa de uma mão, onde ele existe (toque). */
  umaMao?: (() => void) | null;
  refs: { codigo: RefObject<AlternarHandle | null>; vale: RefObject<AlternarHandle | null>; mais: RefObject<MaisHandle | null> };
};

const LARGURA = { menu: 264, codigo: 340, vale: 340 };

function Mais(p: PropsDoMais & { estreito: boolean; /** No celular: só o ícone, e a Troca vem para cá. */ troca?: (() => void) | null }) {
  const [vista, setVista] = useState<Vista | null>(null);
  const [lado, setLado] = useState<"left" | "right">("right");
  const raiz = useRef<any>(null);
  const agora = useRef(vista);
  agora.current = vista;
  const semNet = useRef(p.semInternet);
  semNet.current = p.semInternet;

  const mudar = (nova: Vista | null) => {
    // Numa lista estreita o botão desce para a segunda linha: o menu abre para o lado que cabe.
    const el = raiz.current, pai = el?.closest?.('[data-cx="lista"]');
    if (nova && el?.getBoundingClientRect && pai) setLado(el.getBoundingClientRect().right - LARGURA[nova] < pai.getBoundingClientRect().left + 8 ? "left" : "right");
    setVista(nova);
  };
  const fechar = () => { const estava = agora.current !== null; setVista(null); return estava; };
  const alternar = (qual: Vista) => () => mudar(agora.current === qual ? null : qual);
  useImperativeHandle(p.refs.mais, () => ({ abrir: () => mudar("menu"), fechar }), []);
  useImperativeHandle(p.refs.codigo, () => ({ alternar: alternar("codigo"), fechar }), []);
  useImperativeHandle(p.refs.vale, () => ({ alternar: () => { if (!semNet.current) alternar("vale")(); }, fechar }), []);
  useEffect(() => { if (p.semInternet && agora.current === "vale") setVista(null); }, [p.semInternet]);
  useEffect(() => {
    if (!WEB || typeof document === "undefined") return;
    const fora = (e: MouseEvent) => { if (raiz.current?.contains && !raiz.current.contains(e.target)) setVista(null); };
    document.addEventListener("mousedown", fora);
    return () => document.removeEventListener("mousedown", fora);
  }, []);

  const item = (icone: string, texto: string, fazer: () => void, testID: string, extra?: { acao?: AcaoDoCaixa; sub?: string | null; desligado?: boolean; label?: string }) => (
    <Pressable
      key={testID} testID={testID} onPress={fazer} disabled={extra?.desligado}
      accessibilityRole={"menuitem" as any} accessibilityLabel={extra?.label || texto}
      style={({ hovered, pressed }: any) => [{
        flexDirection: "row", alignItems: "center", gap: 12, minHeight: 46, paddingHorizontal: 12, borderRadius: 16, opacity: extra?.desligado ? 0.5 : 1,
        backgroundColor: (hovered || pressed) && !extra?.desligado ? C.sel : "transparent",
      }]}
    >
      <Icon name={icone as any} size={18} color={C.acc} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={tx(14, C.ink, "600")}>{texto}</Text>
        {extra?.sub ? <Text style={tx(12, C.ink3)} numberOfLines={1}>{extra.sub}</Text> : null}
      </View>
      {extra?.acao ? <Tecla acao={extra.acao} /> : null}
    </Pressable>
  );
  const depois = (f: () => void) => () => { setVista(null); f(); };

  return (
    <View ref={raiz} style={{ position: "relative", zIndex: vista ? 500 : 1 }}>
      <Pilula onPress={() => mudar(vista ? null : "menu")} on={!!vista} testID="caixa-novo-mais" extra={{ "aria-expanded": !!vista, "aria-haspopup": "menu", ...peca("aperta") }}
        label={p.troca ? T.mais : undefined} estilo={[{ minHeight: 56, paddingHorizontal: p.estreito ? 16 : 20 }, p.troca ? { width: 56, paddingHorizontal: 0, flexShrink: 0 } : null, vista ? null : vidro]}>{p.troca ? <Icon name="more_horizontal" size={24} color={C.ink} /> : T.mais}</Pilula>
      {vista ? (
        <View testID={TESTID_DO_SELETOR} style={[v.menu, lado === "right" ? { right: 0 } : { left: 0 }, { width: LARGURA[vista], maxWidth: p.troca ? ("calc(100vw - 28px)" as any) : undefined, padding: vista === "menu" ? 8 : 16 }]}>
          {vista === "codigo" ? (
            <>
              <Text style={[estiloMeta(12), { marginBottom: 8 }]}>{T.digitarCodigo}</Text>
              <CodigoManualForm onScan={p.onScan} listening={p.listening} lastCode={p.lastCode} onDone={fechar} />
            </>
          ) : vista === "vale" && p.vale ? (
            <ValePresentePainel vale={p.vale} onScan={p.onScan} onDone={fechar} />
          ) : (
            <View accessibilityRole={"menu" as any} testID="caixa-novo-menu">
              {p.troca ? item("repeat", T.trocaOuDevolucao, depois(p.troca), "mais-troca", { desligado: p.semInternet, sub: p.semInternet ? MOTIVO_SEM_INTERNET : null, label: a11yDoBotao(ACT_LABELS.troca.longo, "F5") + (p.semInternet ? ". " + MOTIVO_SEM_INTERNET : "") }) : null}
              {p.vale ? item("gift", ACT_LABELS.vale.curto, () => mudar("vale"), "mais-vale-presente", {
                desligado: p.semInternet, sub: p.semInternet ? MOTIVO_SEM_INTERNET : null,
                label: ACT_LABELS.vale.curto + ". " + ACT_LABELS.vale.longo + (p.semInternet ? ". " + MOTIVO_SEM_INTERNET : ""),
              }) : null}
              {p.semCodigo ? null : item("barcode", T.digitarCodigo, () => mudar("codigo"), "mais-digitar-codigo", { acao: "codigoManual", label: a11yDoBotao(ACT_LABELS.leitor.longo, "F1") })}
              {p.semCadastro ? item("user", T.vendaSemCadastro, depois(p.semCadastro.alternar), "pdv-vender-sem-cadastro") : null}
              {p.umaMao ? item("smartphone", T.umaMao, depois(p.umaMao), "chave-uma-mao") : null}
              {p.caixa ? item(p.caixa.aberto ? "lock" : "unlock", p.caixa.aberto ? T.fecharCaixa : T.abrirCaixa, depois(p.caixa.alternar), "mais-caixa", { sub: p.caixa.quem }) : null}
              {item("refresh", T.telaDeAntes, depois(p.onTelaDeAntes), "mais-tela-de-antes")}
            </View>
          )}
        </View>
      ) : null}
    </View>
  );
}

export type BuscaDoCaixaNovo = {
  ref: LegacyRef<SearchBoxHandle>;
  campo?: any; value: string;
  onChange: (v: string) => void; onSubmit: (v: string) => void; onScan: (code: string) => void; onMoverDestaque: any;
};

export const Topo = forwardRef<any, {
  busca: BuscaDoCaixaNovo;
  item: { nome: string; quantidade: string } | null;
  comandas: { abertas: number; abrir: () => void; ocupado: boolean } | null;
  onTroca: () => void;
  mais: PropsDoMais;
  estreito: boolean;
  celular?: boolean;
  /** A dica inteira não cabe no campo. */
  buscaCurta?: boolean;
}>(function Topo({ busca, item, comandas, onTroca, mais, estreito, celular, buscaCurta }, linhaRef) {
  const { ref, ...resto } = busca;
  const vazio = item ? T.mudandoItem(item.quantidade) : busca.campo?.selo ? T.comSelo : celular || buscaCurta ? T.vazioNoCelular : T.vazio;
  const grande: any = [{ minHeight: 56, paddingHorizontal: buscaCurta ? 13 : estreito ? 16 : 20 }, vidro];
  return (
    // Lista estreita (menu lateral aberto em 1024): a busca fica com a linha dela e os botões descem.
    <View ref={linhaRef} style={{ flexDirection: "row", flexWrap: celular ? "nowrap" : "wrap", alignItems: "center", gap: celular ? 8 : 10, zIndex: 10 }}>
      <SearchBox ref={ref} {...resto} placeholder={vazio} pilula={{
        item: item ? item.nome : null, apagado: C.ink3, semLupa: !!celular && !!comandas,
        caixa: { flexGrow: 1, flexShrink: 1, flexBasis: celular ? 0 : estreito ? 300 : 240, minWidth: 0, flexDirection: "row", alignItems: "center", gap: celular ? 9 : 12, height: 56, paddingLeft: celular ? 16 : 18, paddingRight: celular ? 8 : 18, borderRadius: 999, borderWidth: 1, borderColor: C.line2, backgroundColor: C.fld },
        texto: { flex: 1, minWidth: 0, height: 54, ...tx(16, C.ink), lineHeight: undefined, ...(WEB ? { outlineStyle: "none" } : null) },
        selo: { ...tx(14, C.chipt, "700", semQuebra), lineHeight: 32, height: 32, maxWidth: "45%", paddingHorizontal: 12, borderRadius: 16, backgroundColor: C.chip, overflow: "hidden", flexShrink: 0 },
      }} />
      {comandas ? (
        <Pilula onPress={comandas.abrir} disabled={comandas.ocupado} testID="cta-comandas" label={comandas.abertas ? T.comandas + ", " + comandas.abertas + " abertas" : T.comandas} extra={peca("aperta")} estilo={celular ? [grande, { paddingHorizontal: 14, minWidth: 56, flexShrink: 0 }] : grande}>
          {celular ? <Icon name="file_text" size={19} color={C.ink} /> : <Text style={tx(14, C.ink, "600", semQuebra)}>{T.comandas}</Text>}
          {comandas.abertas > 0 ? <Selo tom="atenc" texto={comandas.abertas > 99 ? "99+" : String(comandas.abertas)} testID="cta-comandas-contagem" /> : null}
        </Pilula>
      ) : null}
      {celular ? null : <Pilula onPress={onTroca} disabled={mais.semInternet} testID="caixa-acao-troca" label={a11yDoBotao(ACT_LABELS.troca.longo, "F5") + (mais.semInternet ? ". " + MOTIVO_SEM_INTERNET : "")} extra={peca("aperta")} estilo={grande}>
        <Text style={tx(14, C.ink, "600", semQuebra)}>{T.troca}</Text>
        {estreito ? null : <Tecla acao="troca" />}
      </Pilula>}
      <Mais {...mais} estreito={estreito} troca={celular ? onTroca : null} />
    </View>
  );
});

type Cat = { id: string; label: string; count: number };
/** Categorias e famílias: só a escolhida em pílula, as outras em texto. Não redesenham quando a venda muda. */
export const Categorias = memo(function Categorias({ itens, ativa, onSelect, testID, sangra }: { itens: Cat[]; ativa: string; onSelect: (id: string) => void; testID?: string; /** No celular vai de borda a borda da tela. */ sangra?: boolean }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} testID={testID} {...peca("cats")} style={{ flexGrow: 0, flexShrink: 1, minWidth: 0, ...(sangra ? { marginHorizontal: -14 } : null) }} contentContainerStyle={{ gap: 6, flexDirection: "row", paddingLeft: sangra ? 14 : 0, paddingRight: 40 }}>
      {itens.map((c) => (
        <Pilula key={c.id} peq on={ativa === c.id} onPress={() => onSelect(c.id)} extra={{ "aria-pressed": ativa === c.id, ...peca("aperta") }}
          estilo={{ paddingHorizontal: 14, ...(ativa === c.id ? null : { borderColor: "transparent", backgroundColor: "transparent" }) }}>
          <Text style={tx(13, ativa === c.id ? C.ink : C.ink3, "600", semQuebra)}>{c.label}</Text>
        </Pilula>
      ))}
    </ScrollView>
  );
});
