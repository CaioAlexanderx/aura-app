// ============================================================
// AURA. — A linha "Vendas sem cadastro" dos relatórios de produtos (30/12/2026)
//
// À parte da tabela: conta VENDAS, nunca peças, e não entra nos totais. Abre a
// lista do que foi digitado. Servidor antigo ou nenhuma venda: nada aparece.
// ============================================================
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { Colors } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import { useAuthStore } from "@/stores/auth";
import { SEM_DESCRICAO, nVendas, nomeEPreco, reais, type VendasSemCadastro } from "@/utils/vendaSemCadastro";
import { ROTA_VENDIDOS, TEXTOS_VENDIDOS as T } from "@/utils/vendidosSemCadastro";
import { usePodeGuardar } from "./useGuardarVendido";

export function LinhaVendasSemCadastro({ dados }: { dados: VendasSemCadastro | null | undefined }) {
  return dados && Number(dados.vendas) > 0 ? <Linha dados={dados} /> : null;
}

function Linha({ dados }: { dados: VendasSemCadastro }) {
  const [aberta, setAberta] = useState(false);
  const { consolidatedView } = useAuthStore();
  const pode = usePodeGuardar() && !consolidatedView;
  const itens = dados.itens || [];
  return (
    <View style={s.caixa} testID="relatorio-sem-cadastro">
      <Pressable onPress={() => setAberta((v) => !v)} accessibilityRole="button" accessibilityState={{ expanded: aberta }} style={s.linha} testID="relatorio-sem-cadastro-abrir">
        <Text style={s.nome}>{dados.nome || "Vendas sem cadastro"}</Text>
        <Text style={s.qtd}>{nVendas(Number(dados.vendas))}</Text>
        <Text style={s.valor}>{reais(Number(dados.valor) || 0)}</Text>
        <Icon name={aberta ? "chevron_up" : "chevron_down"} size={14} color={Colors.ink3} />
      </Pressable>
      {aberta ? (
        <View testID="relatorio-sem-cadastro-itens">
          {itens.map((i, k) => (
            <View key={k} style={[s.linha, s.item]}>
              <Text style={s.itemNome}>{nomeEPreco(i.nome, Number(i.preco) || 0) + (i.nome ? "" : " · " + SEM_DESCRICAO)}</Text>
              <Text style={s.qtd}>{nVendas(Number(i.vendas) || 0)}</Text>
              <Text style={s.valor}>{reais(Number(i.valor) || 0)}</Text>
            </View>
          ))}
          {pode ? (
            <Pressable onPress={() => router.push(ROTA_VENDIDOS as any)} accessibilityRole="link" style={s.link} testID="relatorio-sem-cadastro-guardar">
              <Text style={s.linkTexto}>{T.guardarNoEstoque}</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  caixa: { borderWidth: 1, borderColor: Colors.border, borderRadius: 12, backgroundColor: Colors.bg3, paddingHorizontal: 12 },
  linha: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 48 },
  item: { minHeight: 40, borderTopWidth: 1, borderTopColor: Colors.border },
  nome: { flex: 1, minWidth: 0, fontSize: 13, fontWeight: "700", color: Colors.ink },
  itemNome: { flex: 1, minWidth: 0, fontSize: 13, color: Colors.ink },
  qtd: { fontSize: 12.5, color: Colors.ink3 },
  valor: { fontSize: 13, fontWeight: "600", color: Colors.ink },
  link: { minHeight: 44, justifyContent: "center", alignSelf: "flex-start" },
  linkTexto: { fontSize: 13, fontWeight: "700", color: Colors.violet3 },
});
