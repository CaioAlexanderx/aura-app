// O ano do MEI contra o limite (F1-3), que morava no cartão principal antigo.
// O gráfico tem tinta branca: o cartão segue violeta nos dois temas.
import { View } from "react-native";
import { Glass } from "@/constants/colors";
import { WEB } from "@/components/screens/configuracoes/casca/cfgVisual";
import { GraficoDoMei } from "@/components/screens/dashboard/GraficoDoMei";
import { useValoresOcultos } from "@/stores/valoresOcultos";
import type { GraficoMei } from "@/utils/painelMei";

export function AnoDoMei({ mei, onAbrir, celular }: { mei: GraficoMei; onAbrir?: () => void; celular: boolean }) {
  const { ocultos } = useValoresOcultos();
  return (
    <View testID="painel-mei" style={[
      { borderRadius: 28, borderWidth: 1, borderColor: "rgba(255,255,255,.18)", padding: celular ? 16 : 22, backgroundColor: "#4c2a9b", alignItems: "center" },
      WEB ? ({ backgroundColor: "#2a1a55", backgroundImage: Glass.heroGrad } as any) : null,
    ]}>
      <GraficoDoMei g={mei} ocultos={ocultos} onAbrir={onAbrir} />
    </View>
  );
}
