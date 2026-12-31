// ============================================================
// AURA. — "Chegou mercadoria": aviso do custo real (30/12/2026)
//
// A nota cobra, além dos produtos, IPI, ICMS-ST, frete, seguro ou outras
// despesas. Esses valores já entram no custo de cada item (custoReal.ts).
// O aviso diz quanto e o quê, para o lojista não estranhar o custo maior
// que o "valor unitário" do DANFE. Nota sem nada disso: não aparece.
// ============================================================
import { View, Text, StyleSheet } from "react-native";
import { Colors } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import { TEXTOS_CHEGOU as T } from "./textosChegou";
import { acrescimosDaNota, oQueSomouAoCusto } from "./custoReal";
import type { ItemDaNota } from "./lerNota";

const brl = (n: number) => "R$ " + Number(n).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function AvisoDoCustoReal({ itens, semCusto }: { itens: ItemDaNota[] | null | undefined; semCusto: boolean }) {
  if (semCusto || !itens || !itens.length) return null;
  const a = acrescimosDaNota(itens);
  if (!(a.total > 0)) return null;
  return (
    <View style={s.faixa} testID="chegou-custo-real">
      <Icon name="info" size={16} color={Colors.violet3} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={s.titulo}>{T.custoRealTitulo(brl(a.total))}</Text>
        <Text style={s.apoio}>{T.custoRealTexto(oQueSomouAoCusto(a, brl))}</Text>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  faixa: {
    flexDirection: "row", alignItems: "flex-start", gap: 10, padding: 12, borderRadius: 12,
    borderWidth: 1, borderColor: "rgba(124,58,237,0.35)", backgroundColor: Colors.violetD,
  },
  titulo: { fontSize: 13, fontWeight: "600", color: Colors.ink },
  apoio: { fontSize: 12.5, color: Colors.ink2, lineHeight: 18 },
});
