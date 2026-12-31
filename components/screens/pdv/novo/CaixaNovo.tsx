// ============================================================
// AURA. — Caixa novo no computador (31/12/2026)
//
// A organização aprovada: a lista à esquerda, a venda num cartão à direita. Quem
// decide se aparece é hooks/useCaixaNovo. Nenhuma regra mora aqui: tudo chega
// calculado de pdv.tsx (usePdvState, useReceber, useCursorNaBusca).
// ============================================================
import { type RefObject } from "react";
import { ScrollView, Text, View, useWindowDimensions } from "react-native";
import { C, WEB, tx, useCfgBase } from "@/components/screens/configuracoes/casca/cfgVisual";
import { FundoDoPainel } from "@/components/painel-vidro/FundoDoPainel";
import { Pilula } from "@/components/screens/vendas/vendasVidro";
import { medidasDoCaixaNovo } from "@/utils/caixaNovo";
import type { MomentoDaBarra } from "../BarraDeTeclas";
import { Barra, type EstadoDoCaixa } from "./Barra";
import { Categorias, Topo, type BuscaDoCaixaNovo, type PropsDoMais } from "./Topo";
import { Venda, type PropsDaVenda } from "./Venda";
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
  /** O passo Receber entra no lugar da busca e dos produtos. */
  receber: React.ReactNode;
  /** null = sem filtros (loja sem produto). */
  filtros: { categorias: Cat[]; categoria: string; escolher: (id: string) => void; zerados: { quantos: number; mostrando: boolean; alternar: () => void } } | null;
  familias: { itens: Cat[]; ativa: string; escolher: (id: string) => void } | null;
  avisosDaLista: React.ReactNode;
  produtos: React.ReactNode;
  demonstracao: boolean;
  momento: MomentoDaBarra | null;
  atalhos: { aberta: boolean; alternar: () => void };
  estado: EstadoDoCaixa;
  venda: Omit<PropsDaVenda, "estreito" | "baixo">;
};

export function CaixaNovo(p: Props) {
  useCfgBase();
  const { width, height } = useWindowDimensions();
  const { estreito, baixo, venda } = medidasDoCaixaNovo(width, height);
  const lados = estreito ? 16 : 24;
  const comanda = p.venda.cart.comanda;
  return (
    <View testID="caixa-novo" {...(WEB ? ({ dataSet: { cfgRoot: "" } } as any) : null)} style={{ flex: 1, position: "relative" }}>
      <FundoDoPainel celular={false} />
      {WEB ? <style dangerouslySetInnerHTML={{ __html: CSS_DO_CAIXA_NOVO }} /> : null}
      <View style={WEB ? ({ display: "grid", gridTemplateColumns: `minmax(0,1fr) ${venda}px`, gridTemplateRows: "minmax(0,1fr)", height: p.altura, minWidth: 0 } as any) : { flex: 1, flexDirection: "row" }}>
        <View {...peca("lista")} style={{ minWidth: 0, minHeight: 0, flexDirection: "column", ...(WEB ? { height: "100%" } : { flex: 1 }) } as any}>
          {p.receber ? null : (
            <View style={{ gap: 14, paddingTop: estreito ? 18 : 22, paddingHorizontal: lados, paddingBottom: estreito ? 10 : 12, zIndex: 60, flexShrink: 0 }}>
              <Topo ref={p.buscaRef} busca={p.busca} item={p.item} onTroca={p.onTroca} mais={p.mais} estreito={estreito}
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
          <ScrollView {...peca("rola")} testID="caixa-novo-lista" style={{ flex: 1, minHeight: 0 }} contentContainerStyle={{ paddingTop: p.receber ? (estreito ? 18 : 22) : 6, paddingHorizontal: lados, paddingBottom: estreito ? 16 : 22 }}>
            {p.avisosDaLista}
            {p.receber || p.produtos}
            {p.demonstracao ? (
              <View style={{ alignSelf: "center", backgroundColor: C.chip, borderRadius: 20, paddingHorizontal: 16, paddingVertical: 8, marginTop: 16 }}>
                <Text style={tx(12, C.chipt, "600")}>Modo demonstrativo</Text>
              </View>
            ) : null}
          </ScrollView>
          <Barra momento={p.momento} atalhos={p.atalhos} estado={p.estado} lados={lados} />
        </View>
        <View style={{ minWidth: 0, minHeight: 0, ...(baixo ? { marginTop: 12, marginBottom: 12 } : { marginTop: estreito ? 18 : 22, marginBottom: estreito ? 16 : 22 }), marginRight: lados, ...(WEB ? null : { width: venda }) } as any}>
          <Venda {...p.venda} estreito={estreito} baixo={baixo} />
        </View>
      </View>
    </View>
  );
}

export default CaixaNovo;
