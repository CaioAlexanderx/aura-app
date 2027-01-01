// ============================================================
// AURA. — Caixa novo no computador (31/12/2026)
//
// A organização aprovada: a lista à esquerda, a venda num cartão à direita. Quem
// decide se aparece é hooks/useCaixaNovo. Nenhuma regra mora aqui: tudo chega
// calculado de pdv.tsx (usePdvState, useReceber, useCursorNaBusca).
// ============================================================
import { memo, useEffect, useLayoutEffect, useRef, type ReactNode, type RefObject } from "react";
import { Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { ANIMA, C, WEB, tx, useCfgBase } from "@/components/screens/configuracoes/casca/cfgVisual";
import { FundoDoPainel } from "@/components/painel-vidro/FundoDoPainel";
import { Pilula } from "@/components/screens/vendas/vendasVidro";
import { medidasDoCaixaNovo } from "@/utils/caixaNovo";
import type { MomentoDaBarra } from "../BarraDeTeclas";
import { Barra, type EstadoDoCaixa } from "./Barra";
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
  venda: Omit<PropsDaVenda, "estreito" | "baixo">;
  /** A venda registrada, no lugar da lista e da venda. null = vendendo. */
  registrada: React.ReactNode | null;
};

export function CaixaNovo(p: Props) {
  useCfgBase();
  const { width, height } = useWindowDimensions();
  const { estreito, baixo, venda } = medidasDoCaixaNovo(width, height);
  const lados = estreito ? 16 : 24;
  const comanda = p.venda.cart.comanda;
  const receber = p.venda.receber || null;
  const registrada = p.registrada != null;
  const raiz = useRef<any>(null);
  useViagem(raiz, registrada ? "registrada" : receber ? "receber" : "venda");
  // Receber ou venda registrada: a lista sai do caminho do teclado, do leitor de tela e do clique.
  const topo = useRef<any>(null), produtos = useRef<any>(null);
  const parada = !!receber || registrada;
  useLayoutEffect(() => {
    for (const el of [topo.current, produtos.current]) { if (!WEB || !el?.setAttribute) continue; if (parada) el.setAttribute("inert", ""); else el.removeAttribute("inert"); }
  }, [parada]);
  // O código lido: o feixe passa na busca, e é de lá que o item sai.
  const codigo = p.mais.lastCode;
  useLayoutEffect(() => { if (codigo) saiuDaBusca(); }, [codigo]);
  useEffect(() => { if (codigo) passarFeixe(); }, [codigo]);
  const busca = { ...p.busca, onSubmit: (texto: string) => { saiuDaBusca(); p.busca.onSubmit(texto); } };
  const barra = <Barra momento={p.momento} atalhos={registrada ? null : p.atalhos} estado={p.estado} lados={lados} />;
  return (
    <View ref={raiz} testID="caixa-novo" {...(WEB ? ({ dataSet: { cfgRoot: "" } } as any) : null)} style={{ flex: 1, position: "relative" }}>
      <FundoDoPainel celular={false} />
      {WEB ? <style dangerouslySetInnerHTML={{ __html: CSS_DO_CAIXA_NOVO }} /> : null}
      <View style={WEB ? ({ display: "grid", gridTemplateColumns: `minmax(0,1fr) ${venda}px`, gridTemplateRows: "minmax(0,1fr)", height: p.altura, minWidth: 0 } as any) : { flex: 1, flexDirection: "row" }}>
        <View {...peca("lista")} style={{ minWidth: 0, minHeight: 0, position: "relative", flexDirection: "column", ...(WEB ? { height: "100%" } : { flex: 1 }), ...(registrada ? { display: "none" } : null) } as any}>
          {registrada ? null : (
            <View ref={topo} {...peca(receber ? "recuavel recuada" : "recuavel")} style={{ gap: 14, paddingTop: estreito ? 18 : 22, paddingHorizontal: lados, paddingBottom: estreito ? 10 : 12, zIndex: 60, flexShrink: 0 }}>
              <Topo ref={p.buscaRef} busca={busca} item={p.item} onTroca={p.onTroca} mais={p.mais} estreito={estreito}
                comandas={comanda ? { abertas: comanda.openCount || 0, abrir: comanda.onList, ocupado: !!p.venda.cart.isProcessing } : null} />
              <View {...peca("embaixo")} style={{ marginTop: -14 }}>{p.embaixoDaBusca}</View>
              {p.filtros ? (
                <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                  <View style={{ flex: 1, minWidth: 0 }}><Categorias itens={p.filtros.categorias} ativa={p.filtros.categoria} onSelect={p.filtros.escolher} testID="caixa-novo-categorias" /></View>
                  {p.filtros.zerados.quantos > 0 ? (
                    <Pilula peq on={p.filtros.zerados.mostrando} onPress={p.filtros.zerados.alternar} testID="caixa-novo-zerados" extra={{ "aria-pressed": p.filtros.zerados.mostrando, ...peca("aperta") }} estilo={{ flexShrink: 0 }}>
                      {(p.filtros.zerados.mostrando ? "Ocultar zerados (" : "Mostrar zerados (") + p.filtros.zerados.quantos + ")"}
                    </Pilula>
                  ) : null}
                </View>
              ) : null}
              {p.familias ? <Categorias testID="caixa-familias" itens={p.familias.itens} ativa={p.familias.ativa} onSelect={p.familias.escolher} /> : null}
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
          {registrada ? null : <View style={{ flexShrink: 0, zIndex: 62 }}>{barra}</View>}
        </View>
        {registrada ? null : <View style={{ minWidth: 0, minHeight: 0, ...(baixo ? { marginTop: 12, marginBottom: 12 } : { marginTop: estreito ? 18 : 22, marginBottom: estreito ? 16 : 22 }), marginRight: lados, ...(WEB ? null : { width: venda }) } as any}>
          <Venda {...p.venda} estreito={estreito} baixo={baixo} />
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
