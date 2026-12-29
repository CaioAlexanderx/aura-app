import { View, Text, StyleSheet, Pressable, Platform } from "react-native";
import { Colors } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import { IS_WIDE, webOnly } from "./types";

// 19/10/2026 (tq-32): "Fazer a primeira venda" entra em cima,
// acima dos três de sempre. Quem decide se aparece e para onde leva é
// usePrimeiraVenda (DashboardEmptyState); sem `onPrimeiraVenda`, a tela é a
// de antes.
export const TEXTO_PRIMEIRA_VENDA = "Fazer a primeira venda";

export function EmptyDashboard({ name, onPress, onPrimeiraVenda, visiveis }: {
  name: string;
  onPress: (p: string) => void;
  onPrimeiraVenda?: () => void;
  /** Módulos da pessoa: ação sem acesso não aparece. Sem a lista, as três. */
  visiveis?: Set<string>;
}) {
  const pode = (mod: string) => !visiveis || visiveis.has(mod);
  const webCard = webOnly({
    background: "linear-gradient(135deg, rgba(124,58,237,0.15), rgba(79,91,213,0.05))",
    backdropFilter: "blur(18px) saturate(140%)",
    WebkitBackdropFilter: "blur(18px) saturate(140%)",
  });
  const webOrb = webOnly({
    width: 84, height: 84, borderRadius: 42,
    background: "conic-gradient(from 0deg, #7c3aed, #8b5cf6, #4f5bd5, #7c3aed)",
    padding: 3,
    animation: "auraSpin 6s linear infinite",
  });
  return (
    <View style={[s.wrap, Platform.OS === "web" ? (webCard as any) : { backgroundColor: Colors.bg3 }]}>
      <View style={[s.ring, Platform.OS === "web" ? (webOrb as any) : { backgroundColor: Colors.violet }]}>
        <View style={s.ringInner}><Icon name="star" size={28} color={Colors.violet3} /></View>
      </View>
      <Text style={s.title}>Boas-vindas{name ? ", " + name : ""}<Text style={{ color: Colors.violet }}>.</Text></Text>
      <Text style={s.sub}>Seu painel vai ganhar vida à medida que você usar a Aura. Comece por uma destas ações:</Text>
      {!!onPrimeiraVenda && (
        <Pressable
          style={s.primary}
          onPress={onPrimeiraVenda}
          accessibilityRole="button"
          testID="painel-primeira-venda"
          {...({ dataSet: { auraHover: "card" } } as any)}
        >
          <Icon name="cart" size={18} color={Colors.violet3} />
          <Text style={s.primaryText}>{TEXTO_PRIMEIRA_VENDA}</Text>
        </Pressable>
      )}
      <View style={s.actions}>
        {pode("financeiro") && <Pressable style={s.action} onPress={() => onPress("/financeiro")} accessibilityRole="button" {...({ dataSet: { auraHover: "card" } } as any)}>
          <Icon name="dollar" size={18} color={Colors.violet3} />
          <Text style={s.actionText}>Lançar receita</Text>
        </Pressable>}
        {pode("estoque") && <Pressable style={s.action} onPress={() => onPress("/estoque")} accessibilityRole="button" {...({ dataSet: { auraHover: "card" } } as any)}>
          <Icon name="package" size={18} color={Colors.violet3} />
          <Text style={s.actionText}>Cadastrar produto</Text>
        </Pressable>}
        {pode("clientes") && <Pressable style={s.action} onPress={() => onPress("/clientes")} accessibilityRole="button" {...({ dataSet: { auraHover: "card" } } as any)}>
          <Icon name="user_plus" size={18} color={Colors.violet3} />
          <Text style={s.actionText}>Cadastrar cliente</Text>
        </Pressable>}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: {
    borderRadius: 24, padding: 32,
    borderWidth: 1, borderColor: "rgba(255,255,255,0.08)",
    alignItems: "center", marginBottom: 28,
  },
  ring: { alignItems: "center", justifyContent: "center", marginBottom: 20 },
  ringInner: { width: 78, height: 78, borderRadius: 39, backgroundColor: Colors.bg2, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 22, fontWeight: "700", color: Colors.ink, marginBottom: 10, letterSpacing: -0.3 },
  sub: { fontSize: 13, color: Colors.ink3, textAlign: "center", lineHeight: 20, marginBottom: 24, maxWidth: 380 },
  // Em contorno: o único botão cheio da tela é "Nova venda", no cabeçalho.
  primary: {
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10,
    borderWidth: 1.5, borderColor: Colors.violet, borderRadius: 14, minHeight: 50,
    paddingHorizontal: 18, paddingVertical: 14, width: "100%", marginBottom: 10,
  },
  primaryText: { fontSize: 15, color: Colors.violet3, fontWeight: "700" },
  actions: { flexDirection: IS_WIDE ? "row" : "column", gap: 10, width: "100%" },
  action: {
    flexDirection: "row", alignItems: "center", gap: 10,
    backgroundColor: Colors.bg3, borderRadius: 14,
    padding: 14, borderWidth: 1, borderColor: Colors.border,
    flex: 1,
  },
  actionText: { fontSize: 13, color: Colors.ink, fontWeight: "600" },
});
