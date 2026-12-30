// "Chamar no WhatsApp" no topo da home, só para quem vem do link da bio. Com o
// número que a loja já mostra; sem número, o botão não existe.
import { useState } from "react";
import { Linking, View } from "react-native";
import { linkWhatsApp } from "./AncoraWhatsApp";
import { vemDaBioNoNavegador } from "./linkDaBio";
import { Botao } from "./produto/kitDaPagina";

export function WhatsAppDaBio({ numero, nomeDaLoja, larguraMax, respiro }: { numero?: string | null; nomeDaLoja?: string | null; larguraMax: number; respiro: number }) {
  // Lido uma vez, ao abrir: a navegação dentro da loja troca o endereço.
  const [daBio] = useState(vemDaBioNoNavegador);
  const href = daBio ? linkWhatsApp(numero, nomeDaLoja) : null;
  if (!href) return null;
  return (
    <View testID="whatsapp-da-bio" style={{ paddingHorizontal: respiro, paddingVertical: 12 }}>
      <View style={{ width: "100%", maxWidth: larguraMax, alignSelf: "center", alignItems: "flex-start" }}>
        <Botao rotulo="Chamar no WhatsApp" icone="whatsapp" onPress={() => { void Linking.openURL(href); }} />
      </View>
    </View>
  );
}
