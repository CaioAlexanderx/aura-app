// A entrada fixa de Avisar clientes no Canal Digital, acima das abas e no
// desenho das linhas da aba Vitrine ("Organizar catálogo"). O módulo é o da
// tela (estoque.artes): quem não vê o Estoque não vê a linha.
import { Pressable, Text } from "react-native";
import { Colors } from "@/constants/colors";
import { useVisibleModules } from "@/hooks/useVisibleModules";
import { cs } from "./shared";

/** Fora das abas: vale a mesma pergunta das alterações não salvas de Meu Site. */
export const LINHA_AVISAR = -2;

export function LinhaAvisarClientes({ onAbrir }: { onAbrir: () => void }) {
  if (!useVisibleModules().has("estoque.artes")) return null;
  return (
    <Pressable onPress={onAbrir} style={[cs.card, { paddingVertical: 12 }]} accessibilityRole="button" testID="canal-avisar-clientes">
      <Text style={{ color: Colors.ink, fontSize: 13, fontWeight: "600" }}>Avisar clientes</Text>
      <Text style={{ color: Colors.ink3, fontSize: 12, marginTop: 2 }}>Artes para postar</Text>
    </Pressable>
  );
}
