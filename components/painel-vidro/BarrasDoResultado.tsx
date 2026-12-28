// As barras do Resultado. Com o olho fechado elas saem: a altura conta o valor.
import { Text, View } from "react-native";
import { C, MONO, WEB, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { useValoresOcultos } from "@/stores/valoresOcultos";
import type { Barra } from "./regras/vendas";

/** 6 a 66 px; dia sem venda, 4. */
export function alturaDaBarra(valor: number, maior: number): number {
  return valor > 0 && maior > 0 ? Math.max(6, Math.round((valor / maior) * 66)) : 4;
}

export function BarrasDoResultado({ barras, aria, celular }: { barras: Barra[]; aria: string; celular: boolean }) {
  const { ocultos } = useValoresOcultos();
  if (ocultos) return null;
  const maior = Math.max(0, ...barras.map((b) => b.valor));
  const muitas = barras.length > 14;
  return (
    <View testID="resultado-barras" accessibilityRole="image" accessibilityLabel={aria}
      style={{ flexGrow: 1, flexShrink: 1, flexBasis: 200, minWidth: 0, height: 92, flexDirection: "row", alignItems: "flex-end", gap: muitas ? 2 : celular ? 4 : 6 }}>
      {barras.map((b, i) => (
        <View key={i} style={{ flex: 1, minWidth: 0, alignItems: "center", gap: 5 }}>
          <View style={{
            width: "100%", height: alturaDaBarra(b.valor, maior), backgroundColor: b.atual ? "#7c3aed" : b.valor > 0 ? C.selb : C.line,
            borderTopLeftRadius: muitas ? 4 : 7, borderTopRightRadius: muitas ? 4 : 7, borderBottomLeftRadius: 3, borderBottomRightRadius: 3,
          }} />
          <Text style={tx(10.5, C.ink3, "400", { fontFamily: MONO, lineHeight: 14, minHeight: 14, ...(WEB ? { whiteSpace: "nowrap" } : {}) })}>{b.rotulo || " "}</Text>
        </View>
      ))}
    </View>
  );
}
