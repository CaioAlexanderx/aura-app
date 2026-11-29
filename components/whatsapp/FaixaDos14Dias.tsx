// ============================================================
// FaixaDos14Dias — a faixa informativa dos 15 dias do Essencial (28/11/2026)
//
// Artboard EssencialTeste, painel 3: dentro da tela do WhatsApp, no topo, com a
// data, o saldo e o que acontece no fim. SEM botão de oferta e sem aparecer em
// nenhuma outra tela do Essencial. Sem "cobranças". Só aparece na fase "bonus".
//
//   1º cartão (prazo): violeta claro rgba(167,139,250,.1), borda
//     rgba(196,181,253,.28), raio 18, com a pílula "Faltam N dias".
//   2º cartão: "E depois de DD/MM?" e o que acontece no fim.
// ============================================================
import React from "react";
import { View, Text } from "react-native";
import { Superficie, BtnPrimario, V, ESCURO, t } from "./waVidro";
import { faixaDos14Dias, type SaldoInfo } from "./waSaldo";

// Cores do cartão do prazo e da pílula (escuro = artboard; claro = versão coerente).
const CARTAO_PRAZO = ESCURO
  ? { backgroundColor: "rgba(167,139,250,0.10)", borderColor: "rgba(196,181,253,0.28)" }
  : { backgroundColor: "rgba(124,58,237,0.08)", borderColor: "rgba(109,40,217,0.28)" };
const PILULA = ESCURO
  ? { backgroundColor: "rgba(255,255,255,0.05)", borderColor: "rgba(255,255,255,0.14)" }
  : { backgroundColor: "rgba(109,40,217,0.06)", borderColor: "rgba(109,40,217,0.22)" };

export function FaixaDos14Dias({ saldo, hoje, bonusAteLoja, conectado, onConectar }: {
  saldo: SaldoInfo | null | undefined; hoje?: Date; bonusAteLoja?: string | null;
  /** Dado real do status do número: só `false` pede para conectar. */
  conectado?: boolean | null;
  /** Mesma ação do "Conectar" da tela; passe só onde a tela não mostra o botão logo abaixo. */
  onConectar?: () => void;
}) {
  const f = faixaDos14Dias(saldo, hoje, bonusAteLoja, conectado);
  if (!f) return null;
  return (
    <View style={{ gap: 10 }} testID="wa-faixa-14-dias">
      <View
        testID="wa-faixa-14-dias-topo"
        style={[{ borderRadius: 18, borderWidth: 1, paddingHorizontal: 18, paddingVertical: 14, minWidth: 0 }, CARTAO_PRAZO]}
      >
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 14 }}>
          <View style={{ flex: 1, minWidth: conectado === false && !!onConectar ? 260 : 220, gap: 2 }}>
            <Text style={t(15, V.ink, "700")} accessibilityRole="header">{f.titulo}</Text>
            <Text style={t(13.5, V.ink2)}>{f.saldo}</Text>
          </View>
          {/* Botão e pílula andam juntos: na mesma linha, centralizados, ou descem juntos. O BtnPrimario tem alignSelf:flex-start, então vai num View próprio. */}
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flexShrink: 0 }} testID="wa-faixa-14-dias-direita">
            {conectado === false && !!onConectar && (
              <View><BtnPrimario onPress={onConectar} testID="wa-faixa-14-dias-conectar" semSeta>Conectar o número</BtnPrimario></View>
            )}
            <View
              testID="wa-faixa-14-dias-faltam"
              style={[{ minHeight: 36, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, justifyContent: "center" }, PILULA]}
            >
              <Text style={t(13, V.ink, "600")}>{f.faltam}</Text>
            </View>
          </View>
        </View>
      </View>
      <Superficie variante="dry" raio={18} padding={{ h: 16, v: 14 }} gap={6} testID="wa-faixa-14-dias-depois">
        <Text style={t(15, V.ink, "700")}>{f.depoisTitulo}</Text>
        <Text style={t(14, V.ink2)}>{f.depoisTexto}</Text>
      </Superficie>
    </View>
  );
}

export default FaixaDos14Dias;
