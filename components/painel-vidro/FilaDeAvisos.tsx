// Os avisos da conta, um por vez: "Agora não" passa ao próximo. Chamam pela
// luz (contorno que respira e um feixe ao aparecer), não por cor de alerta.
import { useState } from "react";
import { Text, View } from "react-native";
import { C, animaRise, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { Pilula } from "@/components/screens/vendas/vendasVidro";
import { GuiaInstalarIphone } from "@/components/GuiaInstalarIphone";
import { Feixe, estiloDaLuz, marca } from "./movimento";
import { useAvisosDaConta } from "./useAvisosDaConta";

export function FilaDeAvisos({ celular }: { celular: boolean }) {
  const { fila, guiaDoIphone, fecharGuia } = useAvisosDaConta();
  // Quantos a pessoa já passou: o contador anda ("2 de 3"), o total não encolhe.
  const [passados, setPassados] = useState(0);
  const a = fila[0];
  const total = passados + fila.length;
  return (
    <>
      {a ? (
        <View key={a.chave} testID={"aviso-" + a.chave} {...marca("luz")} style={[estiloDaLuz, {
          flexDirection: "row", alignItems: "center", gap: celular ? 8 : 12, flexWrap: "wrap", paddingVertical: 10, paddingRight: 10, paddingLeft: 16,
          marginBottom: celular ? 4 : 20,
        }, animaRise(0)]}>
          <Feixe raio={16} />
          <Text testID="aviso-texto" style={tx(14, C.ink, "600", { lineHeight: 20, flexGrow: 1, flexShrink: 1, flexBasis: 240, minWidth: 0 })}>{a.texto}</Text>
          <Pilula peq={!celular} onPress={a.agir} disabled={a.ocupado} testID="aviso-agir">{a.botao}</Pilula>
          <Pilula peq={!celular} onPress={() => { setPassados((n) => n + 1); a.agoraNao(); }} testID="aviso-agora-nao">Agora não</Pilula>
          {total > 1 ? <Text testID="aviso-mais" style={tx(12.5, C.ink3, "400", { paddingRight: 6 })}>{passados + 1 + " de " + total}</Text> : null}
        </View>
      ) : null}
      <GuiaInstalarIphone visible={guiaDoIphone} onClose={fecharGuia} />
    </>
  );
}
