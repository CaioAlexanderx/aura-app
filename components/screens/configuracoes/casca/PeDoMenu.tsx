// Pé do menu: "Ficou com dúvida?", com o WhatsApp e o e-mail da Aura na mesma frase.
// No celular o pé vem depois da lista.
import { Linking, Platform, View, Text } from "react-native";
import { C, tx } from "./cfgVisual";
import { AURA_EMAIL, AURA_WHATSAPP } from "@/components/screens/configuracoes/shared";

export function abrirEmail() {
  const mailto = "mailto:" + AURA_EMAIL;
  if (Platform.OS === "web" && typeof window !== "undefined") window.location.href = mailto;
  else Linking.openURL(mailto);
}

/** No web é um <a> de verdade (Tab, Enter e leitor de tela); no nativo, o toque. */
function linkDoTexto(href: string, abrir: () => void, novaAba?: boolean): any {
  if (Platform.OS !== "web") return { accessibilityRole: "link", onPress: abrir };
  return { href, ...(novaAba ? { hrefAttrs: { target: "_blank", rel: "noopener noreferrer" } } : {}) };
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
      <Text style={tx(14, C.ink2, "400", { lineHeight: celular ? 44 : 30, textAlign: celular ? "center" : "left" })}>
        {"Fale com a gente pelo "}
        <Text testID="cfg-whatsapp" {...linkDoTexto(AURA_WHATSAPP, () => Linking.openURL(AURA_WHATSAPP), true)} style={tx(14, C.acc, "600")}>WhatsApp</Text>
        {" ou "}
        <Text testID="cfg-email" {...linkDoTexto("mailto:" + AURA_EMAIL, abrirEmail)} style={tx(14, C.acc, "600")}>por e-mail</Text>
      </Text>
    </View>
  );
}
