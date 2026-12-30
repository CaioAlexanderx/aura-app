// ============================================================
// Detalhe da venda — Produtos com receita, custo e lucro (09/12/2026)
//
// Quadro aprovado (Detalhe.dc.html): tabela Produto | Receita | Custo |
// Lucro, com a receita de cada item já com o desconto dividido ("1 × R$
// 179,90 · com o desconto, R$ 161,91"), a linha "Lucro da venda" e, quando
// algum item não tem custo, o selo "sem custo", o link "Cadastrar custo" e
// o aviso âmbar. Só para quem vê custo e com o lucro do item vindo do
// servidor; senão o detalhe mostra a lista de sempre.
// ============================================================
import React from "react";
import { View, Text } from "react-native";
import { router } from "expo-router";
import type { LucroDaVenda, SaleDetailsItem } from "@/services/salesApi";
import { useVisibleModules } from "@/hooks/useVisibleModules";
import { C, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { NomeDoProduto } from "@/components/historico-produto/Encaixes";
import { avisoSemCustoNoDetalhe, brl, destinoDosCustos, linhaDoItem, margemTexto } from "@/utils/lucroDaVenda";
import { AvisoAmbar, LinkAmbar, NUM, SeloSemCusto, TH, corDoLucro } from "./vendasVidro";

// Custo com folga para o selo "sem custo" numa linha só (bancada, 09/12).
const W = { receita: 110, custo: 120, lucro: 150 };

export function ProdutosComLucro({ itens, lucro, estreito, aoSair, historicoDe, guardarDe }: {
  itens: SaleDetailsItem[];
  lucro: LucroDaVenda;
  estreito?: boolean;
  /** Fecha o detalhe antes de ir para outra tela. */
  aoSair?: () => void;
  /** 28/12/2026: o endereço do histórico do produto; null = só o nome. */
  historicoDe?: (produtoId: string | null) => string | null;
  /** 30/12/2026: "Guardar no estoque" do item vendido sem cadastro. */
  guardarDe?: (item: SaleDetailsItem) => React.ReactNode;
}) {
  const visiveis = useVisibleModules();
  const hrefCustos = destinoDosCustos(visiveis);
  const aviso = avisoSemCustoNoDetalhe(lucro);
  // No celular a margem desce para a linha de baixo do lucro: lado a lado,
  // "R$ 137,50 44,4%" passava por cima da receita (bancada, 09/12).
  const w = estreito ? { receita: 96, custo: 0, lucro: 96 } : W;
  const pad = estreito ? 6 : 16;
  const th = { paddingTop: 12, paddingBottom: 10, paddingHorizontal: pad };
  const td = { paddingVertical: 12, paddingHorizontal: pad, justifyContent: "center" as const };

  function irParaCustos() {
    if (!hrefCustos) return;
    if (aoSair) aoSair();
    router.push(hrefCustos as any);
  }

  return (
    <View testID="venda-produtos-lucro" style={{ gap: 14 }}>
      <View>
        <View style={{ flexDirection: "row", borderBottomWidth: 1, borderBottomColor: C.line2 }}>
          <View style={[th, { flex: 1 }]}><Text style={TH}>Produto</Text></View>
          <View style={[th, { width: w.receita }]}><Text style={[TH, NUM]}>Receita</Text></View>
          {!estreito ? <View style={[th, { width: w.custo }]}><Text style={[TH, NUM]}>Custo</Text></View> : null}
          <View style={[th, { width: w.lucro }]}><Text style={[TH, NUM]}>Lucro</Text></View>
        </View>
        {itens.map((it, i) => {
          const l = it.lucro;
          const semCusto = !!(l && l.sem_custo);
          const total = it.total_price != null ? it.total_price : (it.unit_price * it.quantity - (it.discount || 0));
          return (
            <View key={it.id || String(i)} testID={"venda-item-lucro-" + (it.id || i)} style={{ flexDirection: "row", borderTopWidth: i === 0 ? 0 : 1, borderTopColor: C.line }}>
              <View style={[td, { flex: 1, minWidth: 0 }]}>
                <NomeDoProduto href={historicoDe ? historicoDe(it.product_id) : null} nome={it.product_name} estilo={tx(14.5, C.ink, "700")} aoAbrir={aoSair} testID={"venda-historico-" + (it.id || i)} />
                <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", marginTop: 3 }}>
                  <Text style={tx(12.5, C.ink3)}>{linhaDoItem(it.quantity, it.unit_price, total, l ? l.receita : null)}</Text>
                  {semCusto && hrefCustos && !(it.sem_cadastro && !it.product_id) ? (
                    <>
                      <Text style={tx(12.5, C.ink3)}>{" · "}</Text>
                      <LinkAmbar peq testID={"venda-cadastrar-custo-" + (it.id || i)} onPress={irParaCustos}>Cadastrar custo</LinkAmbar>
                    </>
                  ) : null}
                </View>
                {guardarDe ? guardarDe(it) : null}
                {estreito && l && !semCusto && l.custo != null ? <Text style={tx(12.5, C.ink2, "400", { marginTop: 2 })}>{"custo " + brl(l.custo)}</Text> : null}
              </View>
              <View style={[td, { width: w.receita, alignItems: "flex-end" }]}><Text style={[tx(14.5, C.ink), NUM]}>{brl(l ? l.receita : total)}</Text></View>
              {!estreito ? (
                <View style={[td, { width: w.custo, alignItems: "flex-end" }]}>
                  {semCusto ? <SeloSemCusto /> : <Text style={[tx(14.5, C.ink2), NUM]}>{l && l.custo != null ? brl(l.custo) : "—"}</Text>}
                </View>
              ) : null}
              <View style={[td, { width: w.lucro, alignItems: "flex-end" }]}>
                {semCusto ? (
                  estreito ? <SeloSemCusto /> : <Text style={[tx(13.5, C.ink3), NUM]}>fora do lucro</Text>
                ) : l && l.lucro != null ? (
                  estreito ? (
                    <>
                      <Text style={[tx(14.5, C.ink, "700"), NUM]}>{brl(l.lucro)}</Text>
                      <Text style={[tx(12.5, corDoLucro(l.lucro), "700", { marginTop: 2 }), NUM]}>{margemTexto(l.margem_pct)}</Text>
                    </>
                  ) : (
                    <Text style={[tx(14.5, C.ink, "700"), NUM]}>
                      {brl(l.lucro)}{" "}
                      <Text style={tx(13, corDoLucro(l.lucro), "700")}>{margemTexto(l.margem_pct)}</Text>
                    </Text>
                  )
                ) : <Text style={[tx(14.5, C.ink3), NUM]}>—</Text>}
              </View>
            </View>
          );
        })}
        <View testID="venda-lucro-total" style={{ flexDirection: "row", borderTopWidth: 1, borderTopColor: C.line2, backgroundColor: C.sel }}>
          <View style={[td, { flex: 1 }]}><Text style={tx(14.5, C.ink, "700")}>Lucro da venda</Text></View>
          <View style={[td, { width: w.receita, alignItems: "flex-end" }]}><Text style={[tx(14.5, C.ink, "700"), NUM]}>{brl(lucro.faturamento)}</Text></View>
          {!estreito ? <View style={[td, { width: w.custo, alignItems: "flex-end" }]}><Text style={[tx(14.5, C.ink, "700"), NUM]}>{lucro.custo != null ? brl(lucro.custo) : "—"}</Text></View> : null}
          <View style={[td, { width: w.lucro, alignItems: "flex-end" }]}>
            {lucro.lucro != null ? (
              estreito ? (
                <>
                  <Text style={[tx(14.5, corDoLucro(lucro.lucro), "700"), NUM]}>{brl(lucro.lucro)}</Text>
                  <Text style={[tx(12.5, corDoLucro(lucro.lucro), "700", { marginTop: 2 }), NUM]}>{margemTexto(lucro.margem_pct)}</Text>
                </>
              ) : (
                <Text style={[tx(14.5, corDoLucro(lucro.lucro), "700"), NUM]}>
                  {brl(lucro.lucro)}{" "}
                  <Text style={tx(13, corDoLucro(lucro.lucro), "700")}>{margemTexto(lucro.margem_pct)}</Text>
                </Text>
              )
            ) : <Text style={[tx(14.5, C.ink3), NUM]}>—</Text>}
          </View>
        </View>
      </View>
      {aviso ? <AvisoAmbar testID="venda-aviso-sem-custo">{aviso}</AvisoAmbar> : null}
    </View>
  );
}
