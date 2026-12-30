// ============================================================
// AURA. — Volta combinada: o convite depois da primeira venda (30/12/2026)
//
// Um cartão calmo na tela final da venda número 1. Não abre sozinho: pode
// haver cliente no balcão.
// ============================================================
import { useState } from "react";
import { Text, View } from "react-native";
import { C, animaRise, superficie, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { IconeNoTom } from "@/components/painel-vidro/pecas";
import { Pilula } from "@/components/screens/vendas/vendasVidro";
import { D, VoltaCombinada } from "./VoltaCombinada";
import { TEXTOS_VOLTA as T } from "./regras";
import { useOfertaDaVolta } from "./useVolta";

/** Nas outras vendas nada é montado: a tela final não pergunta nada ao servidor. */
export function ConviteDaVolta({ venda }: { venda: { saleNumber?: number | null; offline?: boolean } }) {
  return venda.saleNumber === 1 && !venda.offline ? <Convite /> : null;
}

function Convite() {
  const oferecer = useOfertaDaVolta(true);
  const [aberta, setAberta] = useState(false);
  if (!oferecer && !aberta) return null;
  return (
    <View testID="convite-da-volta" style={[superficie("dry", 20), { width: "100%", marginTop: 14, padding: 14, flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 12 }, animaRise(0)]}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, flexGrow: 1, flexShrink: 1, flexBasis: 220, minWidth: 0 }}>
        <IconeNoTom d={D.sino} tom="acao" lado={36} raio={12} tam={17} />
        <Text style={tx(14, C.ink, "400", { lineHeight: 20, flex: 1, minWidth: 0 })}>{T.convite}</Text>
      </View>
      <Pilula onPress={() => setAberta(true)} testID="convite-da-volta-abrir">{T.escolher}</Pilula>
      {aberta ? <VoltaCombinada momento="venda" onFechar={() => setAberta(false)} /> : null}
    </View>
  );
}
