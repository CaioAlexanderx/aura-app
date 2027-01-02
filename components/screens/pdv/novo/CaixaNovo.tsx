// ============================================================
// AURA. — Caixa novo (31/12/2026)
//
// A organização aprovada: a lista à esquerda, a venda num cartão à direita. No
// celular, uma coluna com o resumo embaixo e a venda numa folha que sobe. Quem
// decide se aparece é hooks/useCaixaNovo. Nenhuma regra mora aqui: tudo chega
// calculado de pdv.tsx (usePdvState, useReceber, useCursorNaBusca).
// ============================================================
import { memo, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { ANIMA, C, WEB, tx, useCfgBase } from "@/components/screens/configuracoes/casca/cfgVisual";
import { FundoDoPainel } from "@/components/painel-vidro/FundoDoPainel";
import { Pilula } from "@/components/screens/vendas/vendasVidro";
import { useAlturaSemTeclado, useAreaVisivel } from "@/hooks/useAreaVisivel";
import { useCaixaOcupaATela } from "@/hooks/useMenuDoCaixa";
import { useTemTeclado } from "@/hooks/useTemTeclado";
import { medidasDoCaixaNovo } from "@/utils/caixaNovo";
import type { MomentoDaBarra } from "../BarraDeTeclas";
import { Barra, Estado, type EstadoDoCaixa } from "./Barra";
import { Folha } from "./Folha";
import { Resumo } from "./Resumo";
import { Categorias, Topo, type BuscaDoCaixaNovo, type PropsDoMais } from "./Topo";
import { Venda, type PropsDaVenda } from "./Venda";
import { passarFeixe, saiuDaBusca, useViagem } from "./movimento";
import { CSS_DO_CAIXA_NOVO, peca } from "./visual";

type Cat = { id: string; label: string; count: number };

type Props = {
  altura: any;
  busca: BuscaDoCaixaNovo;
  /** O item com a quantidade sendo mudada na busca (↑). */
  item: { nome: string; quantidade: string } | null;
  buscaRef: RefObject<any>;
  onTroca: () => void;
  mais: PropsDoMais;
  /** Prévia da busca e a linha da venda sem cadastro. */
  embaixoDaBusca: React.ReactNode;
  /** null = sem filtros (loja sem produto). */
  filtros: { categorias: Cat[]; categoria: string; escolher: (id: string) => void; zerados: { quantos: number; mostrando: boolean; alternar: () => void } } | null;
  familias: { itens: Cat[]; ativa: string; escolher: (id: string) => void } | null;
  avisosDaLista: React.ReactNode;
  produtos: React.ReactNode;
  demonstracao: boolean;
  momento: MomentoDaBarra | null;
  atalhos: { aberta: boolean; alternar: () => void };
  estado: EstadoDoCaixa;
  /** Com `receber`, a lista fica apagada e o clique nela volta à venda. */
  venda: Omit<PropsDaVenda, "estreito" | "baixo" | "folha" | "toque" | "teclado" | "tudoRola" | "onChamou">;
  /** Uma coluna, com a venda na folha. */
  celular: boolean;
  /** Com teclado de verdade o Receber abre o passo; null = a folha basta. */
  onReceber: (() => void) | null;
  /** A venda registrada, no lugar da lista e da venda. null = vendendo. */
  registrada: React.ReactNode | null;
};

export function CaixaNovo(p: Props) {
  useCfgBase();
  const janela = useWindowDimensions();
  const { celular } = p;
  const toque = !useTemTeclado();
  const area = useAreaVisivel(toque);
  const width = janela.width, height = useAlturaSemTeclado(toque, width, janela.height);
  const { estreito: estreita, baixo, venda } = medidasDoCaixaNovo(width, height);
  const estreito = estreita || celular;
  const lados = celular ? 14 : estreito ? 16 : 24;
  const deitado = toque && height < ALTURA_DEITADO;
  const comanda = p.venda.cart.comanda;
  const receber = p.venda.receber || null;
  const registrada = p.registrada != null;
  const raiz = useRef<any>(null);
  useCaixaOcupaATela(celular && WEB);
  // ── A folha do celular ──
  const [subiu, setSubiu] = useState(false);
  const temVenda = p.venda.cart.items.length > 0 || !!p.venda.cart.vales;
  const abrir = useCallback(() => setSubiu(true), []);
  const fechar = useCallback(() => setSubiu(false), []);
  const aberta = celular && !registrada && (subiu || !!receber);
  // No passo Receber (teclado de verdade), baixar a folha é voltar à venda.
  const baixar = () => { if (receber) { if (receber.ocupado) return; receber.onVoltar(); } setSubiu(false); };
  // Venda limpa ou registrada: a folha volta para baixo.
  useEffect(() => { if (!temVenda || registrada) fechar(); }, [temVenda, registrada, fechar]);
  // A comanda ou a ordem que chega para cobrar leva a tela até a venda: aqui, a folha sobe.
  const cabeca = useRef<any>(null);
  useImperativeHandle(p.venda.cabecaRef, () => ({
    scrollIntoView: (como: any) => (celular ? abrir() : cabeca.current?.scrollIntoView?.(como)),
    getBoundingClientRect: () => cabeca.current?.getBoundingClientRect?.(),
  }), [celular, abrir]);
  const folha = useRef<any>(null);
  // A folha mora fora da página: quem procura as peças da venda olha nos dois lugares.
  const partes = useRef({ get current() {
    const onde = [raiz.current, folha.current].filter((x) => x?.querySelectorAll);
    return onde.length ? { querySelectorAll: (q: string) => onde.flatMap((x) => Array.from(x.querySelectorAll(q))) } : null;
  } }).current;
  // O teclado da tela cobre o pé: sobe o que ficou embaixo dele.
  const [coberto, setCoberto] = useState(0);
  useLayoutEffect(() => {
    const el = raiz.current;
    if (!area.teclado || aberta || !el?.getBoundingClientRect) { setCoberto(0); return; }
    setCoberto(Math.max(0, Math.round(el.getBoundingClientRect().bottom - (area.topo + area.altura))));
  }, [area, aberta]);
  useViagem(partes, registrada ? "registrada" : receber ? "receber" : "venda");
  // Receber ou venda registrada: a lista sai do caminho do teclado, do leitor de tela e do clique.
  const topo = useRef<any>(null), produtos = useRef<any>(null);
  const parada = !!receber || registrada || (aberta && toque);
  useLayoutEffect(() => {
    for (const el of [topo.current, produtos.current]) { if (!WEB || !el?.setAttribute) continue; if (parada) el.setAttribute("inert", ""); else el.removeAttribute("inert"); }
  }, [parada]);
  // O código lido: o feixe passa na busca, e é de lá que o item sai.
  const codigo = p.mais.lastCode;
  useLayoutEffect(() => { if (codigo) saiuDaBusca(); }, [codigo]);
  useEffect(() => { if (codigo) passarFeixe(); }, [codigo]);
  const busca = { ...p.busca, onSubmit: (texto: string) => { saiuDaBusca(); p.busca.onSubmit(texto); } };
  // No celular o estado fica no topo, e a barra só aparece com teclado de verdade.
  const barra = celular && toque ? null : <Barra momento={p.momento} atalhos={registrada ? null : p.atalhos} estado={celular ? null : p.estado} lados={lados} />;
  return (
    <View ref={raiz} testID="caixa-novo" {...(WEB ? ({ dataSet: { cfgRoot: "", ...(toque ? { toque: "1" } : null) } } as any) : null)} style={{ flex: 1, position: "relative", minHeight: 0 }}>
      <FundoDoPainel celular={celular} />
      {celular ? <NoTopoDoApp><Estado e={p.estado} curto noTopo /></NoTopoDoApp> : null}
      {WEB ? <style dangerouslySetInnerHTML={{ __html: CSS_DO_CAIXA_NOVO }} /> : null}
      <View testID="caixa-novo-colunas" style={WEB ? ({ display: "grid", gridTemplateColumns: celular ? "minmax(0,1fr)" : `minmax(0,1fr) ${venda}px`, gridTemplateRows: "minmax(0,1fr)", minWidth: 0, ...(celular ? { flex: 1, minHeight: 0, marginBottom: coberto } : { height: coberto ? `calc(${p.altura} - ${coberto}px)` : p.altura }) } as any) : { flex: 1, flexDirection: "row" }}>
        <View {...peca("lista")} style={{ minWidth: 0, minHeight: 0, position: "relative", flexDirection: "column", ...(WEB ? { height: "100%" } : { flex: 1 }), ...(registrada ? { display: "none" } : null) } as any}>
          {registrada ? null : (
            <View ref={topo} {...peca(receber ? "recuavel recuada" : "recuavel")} style={{ gap: celular ? 10 : 14, paddingTop: celular ? 8 : estreito ? 18 : 22, paddingHorizontal: lados, paddingBottom: celular ? 8 : estreito ? 10 : 12, zIndex: 60, flexShrink: 0 }}>
              <Topo ref={p.buscaRef} busca={busca} item={p.item} onTroca={p.onTroca} mais={p.mais} estreito={estreito} celular={celular || deitado} buscaCurta={width <= 860}
                comandas={comanda ? { abertas: comanda.openCount || 0, abrir: comanda.onList, ocupado: !!p.venda.cart.isProcessing } : null} />
              <View {...peca("embaixo")} style={{ marginTop: celular ? -10 : -14 }}>{p.embaixoDaBusca}</View>
              {p.filtros ? (
                <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                  <View style={{ flex: 1, minWidth: 0 }}><Categorias itens={p.filtros.categorias} ativa={p.filtros.categoria} onSelect={p.filtros.escolher} testID="caixa-novo-categorias" sangra={celular} /></View>
                  {p.filtros.zerados.quantos > 0 ? (
                    <Pilula peq on={p.filtros.zerados.mostrando} onPress={p.filtros.zerados.alternar} testID="caixa-novo-zerados" extra={{ "aria-pressed": p.filtros.zerados.mostrando, ...peca("aperta") }} estilo={{ flexShrink: 0 }}>
                      {(p.filtros.zerados.mostrando ? "Ocultar zerados (" : "Mostrar zerados (") + p.filtros.zerados.quantos + ")"}
                    </Pilula>
                  ) : null}
                </View>
              ) : null}
              {p.familias ? <Categorias testID="caixa-familias" itens={p.familias.itens} ativa={p.familias.ativa} onSelect={p.familias.escolher} sangra={celular} /> : null}
            </View>
          )}
          <ScrollView ref={produtos} {...peca(receber ? "rola recuavel recuada" : "rola recuavel")} testID="caixa-novo-lista" style={{ flex: 1, minHeight: 0 }} contentContainerStyle={{ paddingTop: 6, paddingHorizontal: lados, paddingBottom: estreito ? 16 : 22 }}>
            {registrada ? null : p.avisosDaLista}
            <Parada parada={registrada}>{p.produtos}</Parada>
            {p.demonstracao ? (
              <View style={{ alignSelf: "center", backgroundColor: C.chip, borderRadius: 20, paddingHorizontal: 16, paddingVertical: 8, marginTop: 16 }}>
                <Text style={tx(12, C.chipt, "600")}>Modo demonstrativo</Text>
              </View>
            ) : null}
          </ScrollView>
          {receber ? <Pressable testID="caixa-novo-voltar-a-venda" onPress={receber.onVoltar} disabled={receber.ocupado} focusable={false} aria-hidden style={VOLTA} /> : null}
          {registrada || !barra ? null : <View style={{ flexShrink: 0, zIndex: 62 }}>{barra}</View>}
          {celular && !registrada ? <Resumo cart={p.venda.cart} tem={temVenda} onVer={abrir} onReceber={p.onReceber || abrir} /> : null}
        </View>
        {registrada ? null : celular ? (
          <Folha folhaRef={folha} aberta={aberta} onFechar={baixar} area={area} alturaDaTela={height} toque={toque}>
            <Venda {...p.venda} cabecaRef={cabeca} estreito baixo={baixo} toque={toque} tudoRola={deitado} teclado={area.teclado && aberta} folha={{ largura: width, aberta }} onChamou={abrir} />
          </Folha>
        ) : <View style={{ minWidth: 0, minHeight: 0, ...(baixo ? { marginTop: 12, marginBottom: 12 } : { marginTop: estreito ? 18 : 22, marginBottom: estreito ? 16 : 22 }), marginRight: lados, ...(WEB ? null : { width: venda }) } as any}>
          <Venda {...p.venda} cabecaRef={cabeca} estreito={estreito} baixo={baixo} toque={toque} tudoRola={deitado} teclado={area.teclado} />
        </View>}
        {registrada ? (
          <View testID="caixa-novo-registrada" style={{ minWidth: 0, minHeight: 0, ...(WEB ? { gridColumn: "1 / -1", gridRow: 1, height: "100%" } : { flex: 1 }) } as any}>
            <View style={{ flex: 1, minHeight: 0, position: "relative", alignItems: "center", justifyContent: "center", overflow: "hidden", paddingVertical: baixo ? 12 : 22, paddingHorizontal: 16 }}>
              {[560, 800, 1060].map((l, i) => <View key={l} {...peca("aro")} pointerEvents="none" style={aro(l, i)} />)}
              {p.registrada}
            </View>
            {barra}
          </View>
        ) : null}
      </View>
    </View>
  );
}

/** Celular deitado: nem a venda vazia cabe em pé. */
const ALTURA_DEITADO = 520;

/** O selo do caixa na linha de cima do app, ao lado da Ajuda e do sino. Sem essa linha, ele fica no alto do Caixa. */
function NoTopoDoApp({ children }: { children: ReactNode }) {
  const [onde, setOnde] = useState<Element | null>(null);
  useLayoutEffect(() => { if (WEB && typeof document !== "undefined") setOnde(document.querySelector(".casca-topo-celular")); }, []);
  const selo = <View testID="caixa-novo-no-topo" {...(WEB ? ({ dataSet: { cfgRoot: "", toque: "1" } } as any) : null)} style={{ marginRight: "auto", order: -1, marginVertical: onde ? -4 : 0, zIndex: 80, paddingHorizontal: onde ? 0 : 14, alignSelf: onde ? undefined : "flex-start" } as any}>{children}</View>;
  return onde ? <>{createPortal(selo, onde)}</> : selo;
}

/** Escondida pela venda registrada, a lista não se redesenha: o bipe seguinte não espera por ela. Volta em dia na venda nova. */
const Parada = memo(function Parada({ children }: { parada: boolean; children: ReactNode }) { return <>{children}</>; }, (_antes, agora) => agora.parada);

/** O clique na lista apagada volta à venda (o mesmo que "Voltar"). A barra de teclas fica por cima. */
const VOLTA: any = { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, zIndex: 61, ...(WEB ? { cursor: "pointer", outlineStyle: "none" } : null) };
/** Os três aros atrás da placa. */
const aro = (lado: number, i: number): any => ({
  position: "absolute", left: "50%", top: "50%", width: lado, height: lado, marginLeft: -lado / 2, marginTop: -lado / 2, borderRadius: lado / 2, borderWidth: 1, borderColor: C.selb, opacity: 0.4,
  ...(ANIMA ? { animation: `cx-aro 1.1s cubic-bezier(.2,.8,.2,1) ${i * 0.09}s backwards` } : null),
});

export default CaixaNovo;
