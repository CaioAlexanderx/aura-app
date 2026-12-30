// Uma arte quadrada pequena, que abre a folha. Sem preço, como no mockup.
import { Image, Pressable, View } from "react-native";
import { C, WEB } from "@/components/screens/configuracoes/casca/cfgVisual";
import { useLojaDaArte } from "@/hooks/useArtes";
import type { SugestaoDeArte } from "@/services/artesApi";
import { comoAssina, lerPreferencias } from "@/utils/arte/preferencias";
import type { Arte } from "@/utils/arte/tipos";
import { useArte } from "./useArte";

export function MiniArte({ item, onPress }: { item: SugestaoDeArte; onPress: () => void }) {
  const { loja, pronta } = useLojaDaArte(item.loja.company_id);
  const arte: Arte | null = loja && pronta
    ? { tipo: "produto", loja: comoAssina(loja, lerPreferencias(loja.id)), nome: item.nome, foto: item.imagem, tamanhos: item.tamanhos, selo: item.selo }
    : null;
  const { url, falhou } = useArte(arte, "quadrada");
  if (falhou) return null;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`Abrir a arte: ${item.nome}, ${item.selo}`} testID={`mini-arte-${item.chave}`}
      style={[{ flexGrow: 1, flexShrink: 1, flexBasis: 150, maxWidth: 298, aspectRatio: 1, borderRadius: 14, overflow: "hidden", backgroundColor: C.line }, WEB ? ({ cursor: "pointer" } as any) : null]}>
      {url ? <Image source={{ uri: url }} accessibilityIgnoresInvertColors resizeMode="cover" style={{ width: "100%", height: "100%" }} /> : <View />}
    </Pressable>
  );
}
