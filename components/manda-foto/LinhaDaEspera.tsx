// "2 peças esperando o preço": a linha do Estoque enquanto houver peça do
// Manda foto para a loja conferir (30/12/2026). Some sozinha.
import { Pressable, Text, View } from "react-native";
import { Colors } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import type { SituacaoMandaFoto } from "@/services/mandaFotoApi";
import { esperaALoja, lotesAbertos, textoDaEspera } from "@/utils/mandaFoto";

export function LinhaDaEspera({ situacao, onAbrir }: { situacao: SituacaoMandaFoto | undefined; onAbrir: (loteId: string) => void }) {
  const lotes = lotesAbertos(situacao).filter(esperaALoja);
  if (!lotes.length) return null;
  return (
    <View style={{ gap: 8, marginBottom: 14 }}>
      {lotes.map((l) => (
        <Pressable key={l.id} onPress={() => onAbrir(l.id)} accessibilityRole="button" testID="estoque-espera-preco"
          style={({ hovered }: any) => ({
            flexDirection: "row", alignItems: "center", gap: 10, minHeight: 48, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 14,
            borderWidth: 1, borderColor: Colors.border2, backgroundColor: hovered ? Colors.bg4 : Colors.bg3,
          })}>
          <Icon name="tag" size={16} color={Colors.violet3} />
          <Text style={{ flex: 1, minWidth: 0, fontSize: 14, lineHeight: 20, fontWeight: "700", color: Colors.ink }}>{textoDaEspera(l)}</Text>
          <Icon name="chevron_right" size={18} color={Colors.ink3} />
        </Pressable>
      ))}
    </View>
  );
}
