// ============================================================
// FaixaDos14Dias — a faixa informativa dos 15 dias do Essencial (29/11/2026)
//
// (O nome do arquivo ficou: eram 14 dias.) Dentro da tela do WhatsApp, no topo, com a
// data e o que acontece no fim. SEM botão de oferta, sem avisos nem novidades, e só na
// fase "bonus" (company.whatsapp_loja). Sem número conectado, uma pílula leva a conectar.
//
// Um card só: título com a data e "Faltam N dias", o que tem e o que acontece no fim.
// ============================================================
import React from "react";
import { View, Text } from "react-native";
import { BtnPrimario, V, ESCURO, t } from "./waVidro";
import { faixaDos15Dias } from "./waFaixa15Dias";

// Cores do cartão do prazo e da pílula (escuro = artboard; claro = versão coerente).
const CARTAO_PRAZO = ESCURO
  ? { backgroundColor: "rgba(167,139,250,0.10)", borderColor: "rgba(196,181,253,0.28)" }
  : { backgroundColor: "rgba(124,58,237,0.08)", borderColor: "rgba(109,40,217,0.28)" };

export function FaixaDos14Dias({ bonusAte, hoje, conectado, onConectar }: {
  /** Fim dos 15 dias (ISO), de company.whatsapp_loja.bonus_ate. */
  bonusAte: string | null | undefined; hoje?: Date;
  /** Dado real do status do número: só `false` pede para conectar. */
  conectado?: boolean | null;
  /** Mesma ação do "Conectar" da tela; passe só onde a tela não mostra o botão logo abaixo. */
  onConectar?: () => void;
}) {
  const f = faixaDos15Dias(bonusAte, hoje, conectado);
  if (!f) return null;
  return (
    <View testID="wa-faixa-14-dias" style={{ gap: 10 }}>
      <View
        testID="wa-faixa-14-dias-topo"
        style={[{ borderRadius: 18, borderWidth: 1, paddingHorizontal: 18, paddingVertical: 14, minWidth: 0 }, CARTAO_PRAZO]}
      >
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 14 }}>
          <View style={{ flex: 1, minWidth: conectado === false && !!onConectar ? 260 : 220, gap: 4 }}>
            <Text style={t(15, V.ink, "700")} accessibilityRole="header" testID="wa-faixa-14-dias-titulo">{f.titulo}</Text>
            <Text style={t(13.5, V.ink2)} testID="wa-faixa-14-dias-texto">{f.texto}</Text>
            <Text style={t(13.5, V.ink2)} testID="wa-faixa-14-dias-depois">{f.depois}</Text>
          </View>
          {conectado === false && !!onConectar && (
            <View style={{ flexShrink: 0 }}><BtnPrimario onPress={onConectar} testID="wa-faixa-14-dias-conectar" semSeta>Conectar o número</BtnPrimario></View>
          )}
        </View>
      </View>
    </View>
  );
}

export default FaixaDos14Dias;
