// Os avisos da conta, um por vez: "Agora não" passa ao próximo.
import { Text, View } from "react-native";
import { AVISO_CFG, C, animaRise, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { Pilula } from "@/components/screens/vendas/vendasVidro";
import { GuiaInstalarIphone } from "@/components/GuiaInstalarIphone";
import { useAvisosDaConta } from "./useAvisosDaConta";

export function FilaDeAvisos({ celular }: { celular: boolean }) {
  const { fila, guiaDoIphone, fecharGuia } = useAvisosDaConta();
  const a = fila[0];
  const depois = fila.length - 1;
  return (
    <>
      {a ? (
        <View key={a.chave} testID={"aviso-" + a.chave} style={[{
          flexDirection: "row", alignItems: "center", gap: celular ? 10 : 12, flexWrap: "wrap", paddingVertical: 10, paddingRight: 10, paddingLeft: 16,
          marginBottom: celular ? 4 : 20, borderRadius: 16, borderWidth: 1, backgroundColor: AVISO_CFG.fundo, borderColor: AVISO_CFG.borda,
        }, animaRise(0)]}>
          <Text testID="aviso-texto" style={tx(14, AVISO_CFG.tinta, "600", { lineHeight: 20, flexGrow: 1, flexShrink: 1, flexBasis: 240, minWidth: 0 })}>{a.texto}</Text>
          <Pilula peq={!celular} onPress={a.agir} disabled={a.ocupado} testID="aviso-agir">{a.botao}</Pilula>
          <Pilula peq={!celular} onPress={a.agoraNao} testID="aviso-agora-nao">Agora não</Pilula>
          {depois > 0 ? <Text testID="aviso-mais" style={tx(12.5, C.ink3, "400", { paddingRight: 6 })}>{"mais " + depois + " depois deste"}</Text> : null}
        </View>
      ) : null}
      <GuiaInstalarIphone visible={guiaDoIphone} onClose={fecharGuia} />
    </>
  );
}
