// O fundo do Histórico do produto: dois brilhos parados. (O do Painel se move.)
import { View } from "react-native";
import { WEB, estiloSpot } from "@/components/screens/configuracoes/casca/cfgVisual";

export function FundoDoHistorico() {
  if (!WEB) return null;
  return (
    <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, overflow: "hidden", zIndex: 0 }}>
      <View style={estiloSpot({ left: "4%", top: -160, width: 900, height: 520 })} />
      <View style={estiloSpot({ right: "-8%", top: 420, width: 760, height: 460, opacity: 0.5 })} />
    </View>
  );
}
