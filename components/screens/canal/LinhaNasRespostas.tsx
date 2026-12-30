// A entrada de "Aparecer nas respostas" no Canal Digital, no desenho das linhas
// da aba Vitrine. Só com a loja no ar e com o servidor que já guarda a escolha
// (o GET /digital-channel traz `nas_respostas`, mesmo vazio).
import { Pressable, Text } from "react-native";
import { router } from "expo-router";
import { Colors } from "@/constants/colors";
import { SETA, Traco } from "@/components/painel-vidro/pecas";
import { useVisibleModules } from "@/hooks/useVisibleModules";
import { MOD_NAS_RESPOSTAS, ROTA_NAS_RESPOSTAS, T } from "@/utils/nasRespostas";
import { cs } from "./shared";

/** Fora das abas: vale a mesma pergunta das alterações não salvas de Meu Site. */
export const LINHA_NAS_RESPOSTAS = -3;
export const abrirNasRespostas = () => router.push(ROTA_NAS_RESPOSTAS as any);

export function LinhaNasRespostas({ config, onAbrir }: { config: any; onAbrir: () => void }) {
  const visivel = useVisibleModules().has(MOD_NAS_RESPOSTAS);
  if (!visivel || !config?.is_published || config.nas_respostas === undefined) return null;
  return (
    <Pressable onPress={onAbrir} style={[cs.card, { paddingVertical: 12, minHeight: 44, flexDirection: "row", alignItems: "center", gap: 10 }]} accessibilityRole="button" testID="canal-nas-respostas">
      <Text style={{ color: Colors.ink, fontSize: 13, fontWeight: "600", flex: 1, minWidth: 0 }}>{T.chave}</Text>
      <Traco d={SETA} tam={16} cor={Colors.ink3} />
    </Pressable>
  );
}
