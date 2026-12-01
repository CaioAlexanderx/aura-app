// ============================================================
// AURA. — a linha "Inclui R$ 20,00 de venda com data de 25/11" (01/12/2026)
//
// Usada no resultado do fechamento (já tem os dados), no detalhe da aba
// Fechamentos e no histórico do caixa (buscam o detalhe da sessão ao abrir).
// Sem venda de outra data, sem resposta ou com backend antigo: não mostra nada.
// ============================================================
import { View, Text, StyleSheet } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { Colors } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import { caixaApi, type CaixaVendasDeOutraData } from "@/services/caixaApi";
import { frasesDasVendasDeOutraData } from "@/utils/vendasDeOutraData";

export function VendasDeOutraData({ itens }: { itens?: CaixaVendasDeOutraData[] | null }) {
  const frases = frasesDasVendasDeOutraData(itens);
  if (!frases.length) return null;
  return (
    <View style={s.caixa} testID="fechamento-vendas-outra-data">
      {frases.map((f) => (
        <View key={f} style={s.linha}>
          <Icon name="info" size={12} color={Colors.ink3} />
          <Text style={s.texto}>{f}</Text>
        </View>
      ))}
    </View>
  );
}

/** Monta só com o detalhe aberto: a lista não busca nada. A loja é a da
 *  sessão (no consolidado pode não ser a loja ativa). */
export function VendasDeOutraDataDaSessao({ companyId, sessaoId }: { companyId?: string | null; sessaoId: string }) {
  const { data } = useQuery({
    queryKey: ["caixa-sessao-outra-data", companyId, sessaoId],
    queryFn: async () => {
      const r = await caixaApi.sessao(companyId as string, sessaoId);
      return r?.sessao?.vendas_outras_datas ?? [];
    },
    enabled: !!companyId && !!sessaoId,
    staleTime: 60_000,
  });
  return <VendasDeOutraData itens={data} />;
}

const s = StyleSheet.create({
  caixa: { gap: 4, marginTop: 6 },
  linha: { flexDirection: "row", gap: 6, alignItems: "flex-start" },
  texto: { flex: 1, minWidth: 0, fontSize: 11, lineHeight: 16, color: Colors.ink3 },
});
