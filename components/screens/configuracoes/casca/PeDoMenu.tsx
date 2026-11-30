// Pé do menu: "Ficou com dúvida?", WhatsApp da Aura e, logo abaixo, o e-mail.
// No celular o pé vem depois da lista.
import { Linking, Platform, View, Text } from "react-native";
import { C, tx } from "./cfgVisual";
import { TextoLink } from "./cfgUi";
import { AURA_EMAIL, AURA_WHATSAPP } from "@/components/screens/configuracoes/shared";

export function abrirEmail() {
  const mailto = "mailto:" + AURA_EMAIL;
  if (Platform.OS === "web" && typeof window !== "undefined") window.location.href = mailto;
  else Linking.openURL(mailto);
}

export function PeDoMenu({ celular }: { celular?: boolean }) {
  return (
    <View
      testID="cfg-pe-do-menu"
      style={celular
        ? { alignItems: "center", marginTop: 8, gap: 0 }
        : { marginTop: 14, paddingTop: 14, paddingHorizontal: 12, paddingBottom: 4, borderTopWidth: 1, borderTopColor: C.line, gap: 2 }}
    >
      {!celular ? <Text style={tx(13, C.ink3)}>Ficou com dúvida?</Text> : null}
      <TextoLink testID="cfg-whatsapp" onPress={() => Linking.openURL(AURA_WHATSAPP)}>Fale com a gente pelo WhatsApp</TextoLink>
      <TextoLink testID="cfg-email" onPress={abrirEmail} tamanho={13}>ou por e-mail</TextoLink>
    </View>
  );
}
