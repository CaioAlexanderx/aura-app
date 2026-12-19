// ============================================================
// AURA. — A placa como no mockup (Mecânica, fase 1, 19/12/2026)
//
// Fundo claro, letra escura e monoespaçada (index.html, `.plate`). Só na
// tela da oficina: a placa nunca vai para URL nem para a análise de uso.
// ============================================================
import { Text, StyleSheet, Platform } from "react-native";

export function Placa({ placa, grande }: { placa: string | null | undefined; grande?: boolean }) {
  if (!placa) return null;
  return <Text style={[st.placa, grande && st.grande]} testID="placa">{placa}</Text>;
}

const MONO = Platform.select({ web: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace", default: undefined });

const st = StyleSheet.create({
  placa: {
    alignSelf: "flex-start", backgroundColor: "#f3efff", color: "#1a1335", borderRadius: 6,
    paddingHorizontal: 9, paddingVertical: 4, fontSize: 13, fontWeight: "600", letterSpacing: 1,
    fontFamily: MONO as any, overflow: "hidden",
  },
  grande: { fontSize: 15, paddingHorizontal: 11, paddingVertical: 5 },
});
