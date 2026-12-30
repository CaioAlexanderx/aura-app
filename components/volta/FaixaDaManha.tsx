// ============================================================
// AURA. — A manhã seguinte, em cima do Caixa (30/12/2026)
//
// Mockup aprovado: F2-Manha-seguinte. Só para quem chegou pelo aviso
// (`?manha=1`) e só quando ele falou das peças: quem abre o Caixa pelo menu não
// gera pergunta nenhuma. Sai quando a pessoa sai do Caixa.
// ============================================================
import { useCallback, useState } from "react";
import { Text, View } from "react-native";
import { useFocusEffect, useLocalSearchParams } from "expo-router";
import { C, WEB, animaRise, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { CSS_DO_MOVIMENTO, Feixe, estiloDaLuz, marca } from "@/components/painel-vidro/movimento";
import { IconeNoTom } from "@/components/painel-vidro/pecas";
import { D } from "./VoltaCombinada";
import { textoDaFaixa } from "./regras";
import { useVolta } from "./useVolta";

export function FaixaDaManha() {
  const { manha } = useLocalSearchParams<{ manha?: string }>();
  const [saiu, setSaiu] = useState(false);
  useFocusEffect(useCallback(() => () => setSaiu(true), []));
  const mostra = manha === "1" && !saiu;
  const { volta } = useVolta(mostra);
  const texto = mostra ? textoDaFaixa(volta) : null;
  if (!texto) return null;
  return (
    <View testID="faixa-da-manha" {...marca("luz")} {...({ role: "status" } as any)}
      style={[estiloDaLuz, { position: "relative", borderRadius: 20, padding: 12, marginBottom: 12, flexDirection: "row", alignItems: "center", gap: 12 }, animaRise(0)]}>
      {WEB ? <style dangerouslySetInnerHTML={{ __html: CSS_DO_MOVIMENTO }} /> : null}
      <Feixe raio={20} />
      <IconeNoTom d={D.certo} tom="acao" lado={36} raio={12} tam={17} />
      <Text style={tx(14.5, C.ink, "700", { lineHeight: 20, flex: 1, minWidth: 0 })}>{texto}</Text>
    </View>
  );
}
