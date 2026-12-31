// Uma arte quadrada pequena, que abre a folha.
import { Image, Pressable, View } from "react-native";
import { C, WEB } from "@/components/screens/configuracoes/casca/cfgVisual";
import { useLojaDaArte } from "@/hooks/useArtes";
import type { SugestaoDeArte } from "@/services/artesApi";
import { lerPreferencias, quemAssina } from "@/utils/arte/preferencias";
import type { Arte } from "@/utils/arte/tipos";
import type { ArteSemLoja } from "./FolhaDaArte";
import { useArte } from "./useArte";

export function MiniDaArte({ loja: lojaId, arte, rotulo, onPress, testID, estilo }: { loja: string; arte: ArteSemLoja; rotulo?: string; onPress: () => void; testID?: string; estilo?: any }) {
  const { loja, pronta } = useLojaDaArte(lojaId);
  const { url, falhou } = useArte(loja && pronta ? ({ ...arte, loja: quemAssina(arte, loja, lerPreferencias(loja.id)) } as Arte) : null, "quadrada");
  if (falhou) return null;
  const nome = rotulo || (arte.tipo === "produto" ? arte.nome : arte.tipo === "frase" ? arte.frase : arte.titulo);
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`Abrir a arte: ${nome}`} testID={testID}
      style={[{ flexGrow: 1, flexShrink: 1, flexBasis: 150, maxWidth: 298, aspectRatio: 1, borderRadius: 14, overflow: "hidden", backgroundColor: C.line }, WEB ? ({ cursor: "pointer" } as any) : null, estilo]}>
      {url ? <Image source={{ uri: url }} accessibilityIgnoresInvertColors resizeMode="cover" style={{ width: "100%", height: "100%" }} /> : <View />}
    </Pressable>
  );
}

/** A mini da sugestão do dia. Sem preço, como no mockup. */
export function MiniArte({ item, onPress }: { item: SugestaoDeArte; onPress: () => void }) {
  return (
    <MiniDaArte loja={item.loja.company_id} onPress={onPress} rotulo={`${item.nome}, ${item.selo}`} testID={`mini-arte-${item.chave}`}
      arte={{ tipo: "produto", nome: item.nome, foto: item.imagem, tamanhos: item.tamanhos, selo: item.selo }} />
  );
}
