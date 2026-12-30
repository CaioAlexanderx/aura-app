// Botao "Suporte" ao lado do sino, no topo do shell Negocio (decisao do Caio,
// 26/11/2026): a secao "Contabil" (Contabilidade + Seu Analista) saiu da
// sidebar e o Suporte virou este atalho. Mesmo destino do antigo "Seu
// Analista" (/suporte) e mesma chave de modulo ("suporte"): sem o modulo, o
// botao nao aparece. Desktop e celular usam o mesmo componente.
// 30/12/2026 (F1-Ajuda): o rotulo passa a ser "Ajuda", escrito tambem no
// celular. O endereco e a chave continuam.
import { Platform, Pressable, Text } from "react-native";
import { useRouter } from "expo-router";
import { Icon } from "@/components/Icon";
import { useColors } from "@/constants/colors";
import { useVisibleModules } from "@/hooks/useVisibleModules";

export function SuporteButton({ compact = false }: { compact?: boolean }) {
  const C = useColors();
  const ro = useRouter();
  const visibleMods = useVisibleModules();
  if (!visibleMods.has("suporte")) return null;
  if (!compact && Platform.OS === "web") {
    return (
      <button type="button" data-testid="suporte-button" className="casca-botao casca-suporte" onClick={() => ro.push("/suporte" as any)}>
        <Icon name={"headset" as any} size={16} color="currentColor" />Ajuda
      </button>
    );
  }
  return (
    <Pressable
      testID="suporte-button"
      accessibilityRole="button"
      accessibilityLabel="Ajuda"
      onPress={() => ro.push("/suporte" as any)}
      style={{ flexDirection: "row", alignItems: "center", gap: 6, height: 36, paddingHorizontal: 12, borderRadius: 18, backgroundColor: C.bg3, borderWidth: 1, borderColor: C.border, marginRight: 8 } as any}
    >
      <Icon name={"headset" as any} size={16} color={C.ink3} />
      <Text style={{ fontSize: 13, fontWeight: "600", color: C.ink }}>Ajuda</Text>
    </Pressable>
  );
}
