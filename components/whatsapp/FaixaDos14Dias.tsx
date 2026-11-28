// ============================================================
// FaixaDos14Dias — a faixa informativa dos 14 dias do Essencial (28/11/2026)
//
// Artboard EssencialTeste, bloco 3: dentro da tela do WhatsApp, no topo, com a
// data, o saldo e o que acontece no fim. SEM botão de oferta e sem aparecer em
// nenhuma outra tela do Essencial. Sem "cobranças". Só aparece na fase "bonus".
// ============================================================
import React from "react";
import { View, Text } from "react-native";
import { Superficie, V, t } from "./waVidro";
import { faixaDos14Dias, type SaldoInfo } from "./waSaldo";

export function FaixaDos14Dias({ saldo, hoje }: { saldo: SaldoInfo | null | undefined; hoje?: Date }) {
  const f = faixaDos14Dias(saldo, hoje);
  if (!f) return null;
  return (
    <View style={{ gap: 10 }} testID="wa-faixa-14-dias">
      <Superficie variante="dry" raio={18} padding={{ h: 18, v: 14 }} gap={4} testID="wa-faixa-14-dias-topo">
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
          <View style={{ flex: 1, minWidth: 220, gap: 2 }}>
            <Text style={t(15, V.ink, "700")} accessibilityRole="header">{f.titulo}</Text>
            <Text style={t(13.5, V.ink2)}>{f.saldo}</Text>
          </View>
          <Text style={t(13, V.ink, "600")} testID="wa-faixa-14-dias-faltam">{f.faltam}</Text>
        </View>
      </Superficie>
      <Superficie variante="dry" raio={18} padding={{ h: 16, v: 14 }} gap={4} testID="wa-faixa-14-dias-depois">
        <Text style={t(15, V.ink, "700")}>{f.depoisTitulo}</Text>
        <Text style={t(14, V.ink2)}>{f.depoisTexto}</Text>
      </Superficie>
    </View>
  );
}

export default FaixaDos14Dias;
