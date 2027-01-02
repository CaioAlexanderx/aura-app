// Caixa novo: o convite da nota fiscal dentro da placa. Os textos e o que cada botão
// faz vêm de ConviteNotaFiscal; aqui só o desenho: começa numa linha de vidro.
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { C, WEB, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { segundoNivel } from "@/components/painel-vidro/tons";
import { Pilula } from "@/components/screens/vendas/vendasVidro";
import { Icon } from "@/components/Icon";
import { PASSOS_DA_NOTA, TEXTOS_DO_CONVITE as N, type PropsDoConvite } from "@/components/nfe55/ConviteNotaFiscal";
import { TEXTOS_DO_CAIXA_NOVO as T } from "@/utils/caixaNovo";
import { peca, vidro } from "./visual";

/** O vidro violeta: o mesmo do item escolhido, sobre o vidro da placa. */
export const vidroVioleta: any = { ...segundoNivel(18), borderColor: C.selb, ...(WEB ? { backgroundImage: `linear-gradient(${C.sel},${C.sel})` } : { backgroundColor: C.sel }) };

export function ConviteDaNota({ testID, ligar, agoraNao }: PropsDoConvite) {
  const [aberto, setAberto] = useState(false);
  if (!aberto) {
    return (
      <View testID={testID + "-fechado"} style={[vidroVioleta, { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 52, paddingVertical: 6, paddingLeft: 14, paddingRight: 4 }]}>
        <Text style={[tx(13, C.ink, "600", { lineHeight: 17 }), { flex: 1, minWidth: 0 }]}>{N.titulo}</Text>
        <Pilula peq onPress={() => setAberto(true)} testID={testID + "-ver"} extra={{ "aria-expanded": false, ...peca("aperta") }} estilo={[{ paddingHorizontal: 14 }, vidro]}>{T.verComo}</Pilula>
        <Pressable onPress={agoraNao} testID={testID + "-fechar"} accessibilityRole="button" accessibilityLabel={N.agoraNao} style={{ width: 44, height: 44, marginVertical: -4, alignItems: "center", justifyContent: "center" }}>
          <Icon name="x" size={14} color={C.ink3} />
        </Pressable>
      </View>
    );
  }
  return (
    <View testID={testID} style={[vidroVioleta, { padding: 14, gap: 10 }]}>
      <Text style={tx(14, C.ink, "700")}>{N.titulo}</Text>
      <Text style={tx(12.5, C.ink2, "400", { lineHeight: 18 })}>{N.texto}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {PASSOS_DA_NOTA.map(([t, s]) => (
          <View key={t} style={[segundoNivel(12), { flexGrow: 1, flexBasis: 120, padding: 9 }]}>
            <Text style={tx(12, C.ink, "700")}>{t}</Text>
            <Text style={tx(11.5, C.ink2, "400", { lineHeight: 16 })}>{s}</Text>
          </View>
        ))}
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        <Pilula onPress={ligar} testID={testID + "-ligar"} extra={peca("aperta")} estilo={[{ flexGrow: 2 }, vidro]}>{N.ligar}</Pilula>
        <Pilula onPress={agoraNao} testID={testID + "-agora-nao"} extra={peca("aperta")} estilo={{ flexGrow: 1 }}>{N.agoraNao}</Pilula>
      </View>
      <Text style={tx(11.5, C.ink2, "400", { lineHeight: 16 })}>{N.servico}</Text>
    </View>
  );
}
