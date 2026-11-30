// ============================================================
// FaixaEmTestes (E11) — "O WhatsApp na Aura está em fase de testes", no topo da tela nova de WhatsApp.
// Discreta, em vidro, sem botão de fechar. O botão abre a conversa com a Aura pelo mesmo abridor das outras telas;
// a mensagem não leva nome, loja, conversa nem dado de cliente.
// ============================================================
import React from "react";
import { View, Text, Linking } from "react-native";
import { waAura } from "@/constants/suporteAura";
import { Pilula, V, t } from "./waVidro";

export const TEXTO_CURTO_EM_TESTES = "WhatsApp em fase de testes. Algo não saiu como esperava?";
export const TEXTO_EM_TESTES = "O WhatsApp na Aura está em fase de testes. Se algo não funcionar como você esperava, fale com a gente.";
export const MENSAGEM_EM_TESTES = "Estou usando o WhatsApp na Aura e preciso de ajuda";

/** `celular`: tela estreita (mesmo ponto de corte da tela de WhatsApp): texto curto e botão na mesma linha. */
export function FaixaEmTestes({ celular = false }: { celular?: boolean }) {
  return (
    <View
      testID="wa-faixa-em-testes"
      style={{
        flexDirection: "row", flexWrap: celular ? "nowrap" : "wrap", alignItems: "center", justifyContent: "space-between", columnGap: 12, rowGap: 6,
        borderRadius: 18, paddingVertical: 6, paddingLeft: 16, paddingRight: 8, backgroundColor: V.fill, borderWidth: 1, borderColor: V.line,
      }}
    >
      <Text style={t(13.5, V.ink2, "400", { flex: 1, minWidth: celular ? 0 : 200, lineHeight: 19 })} testID="wa-faixa-em-testes-texto">{celular ? TEXTO_CURTO_EM_TESTES : TEXTO_EM_TESTES}</Text>
      <Pilula
        peq onPress={() => { Linking.openURL(waAura(MENSAGEM_EM_TESTES)).catch(() => {}); }} testID="wa-faixa-em-testes-falar"
        label="Falar com a Aura sobre o WhatsApp na Aura" style={{ minHeight: 44, flexShrink: 0 }}
      >
        <Text style={t(13, V.ink, "600")}>Falar com a Aura</Text>
      </Pilula>
    </View>
  );
}
