// ============================================================
// Hub — a bolha de um documento mandado pela gaveta (E6): comprovante, carnê, vale-troca.
// A imagem que a cliente recebeu, com a legenda embaixo ("Comprovante da sua compra de 30/11 na Lume Moda.").
// Quem decide é `metadata.tipo`; sem a imagem guardada, fica a legenda com o nome do documento.
// ============================================================
import { View, Image, Pressable, Linking } from "react-native";
import type { HubMessage } from "@/services/hubApi";
import { K, Tx, web } from "../conversasUi";

export type TipoDeDocumento = "comprovante" | "carne" | "vale_troca";

export const NOME_DO_DOCUMENTO: Record<TipoDeDocumento, string> = { comprovante: "Comprovante", carne: "Carnê", vale_troca: "Vale-troca" };

const TIPOS: TipoDeDocumento[] = ["comprovante", "carne", "vale_troca"];

/** O tipo do documento da mensagem, ou null se a mensagem é outra coisa. */
export function tipoDeDocumento(m: Pick<HubMessage, "tipo" | "metadata">): TipoDeDocumento | null {
  const t = (m.metadata as any)?.tipo ?? m.tipo;
  return TIPOS.includes(t) ? (t as TipoDeDocumento) : null;
}

const PLACEHOLDER = /^\[(audio|image|foto|sticker)\]$/;

export function BolhaDeDocumento({ tipo, mensagem, imagem, testID }: {
  tipo: TipoDeDocumento; mensagem: Pick<HubMessage, "content">; imagem: string | null; testID?: string;
}) {
  const legenda = (mensagem.content || "").trim();
  const texto = legenda && !PLACEHOLDER.test(legenda) ? legenda : "";
  return (
    <View testID={testID} style={{ gap: 8, minWidth: 0 }}>
      {imagem ? (
        <Pressable testID={testID ? `${testID}-imagem` : undefined} onPress={() => { void Linking.openURL(imagem); }} accessibilityRole="imagebutton" accessibilityLabel={`Abrir ${NOME_DO_DOCUMENTO[tipo].toLowerCase()}`}
          style={[{ width: "100%", maxWidth: 260, aspectRatio: 0.72, borderRadius: 12, overflow: "hidden", backgroundColor: "#fbfaf6" }, web({ cursor: "pointer" })]}>
          <Image source={{ uri: imagem }} style={{ width: "100%", height: "100%" }} resizeMode="contain" />
        </Pressable>
      ) : null}
      <Tx testID={testID ? `${testID}-legenda` : undefined} style={{ fontSize: 15, lineHeight: 22, color: K.ink }}>{texto || NOME_DO_DOCUMENTO[tipo]}</Tx>
    </View>
  );
}
