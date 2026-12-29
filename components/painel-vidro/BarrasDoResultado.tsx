// As barras do Resultado. Com o olho fechado elas saem: a altura conta o valor.
import { Text, View } from "react-native";
import { C, MONO, WEB, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { useValoresOcultos } from "@/stores/valoresOcultos";
import { sobe } from "./movimento";
import type { Barra } from "./regras/vendas";
import { TOM, cheia } from "./tons";

/** 6 a 66 px; dia sem venda, 4. */
export function alturaDaBarra(valor: number, maior: number): number {
  return valor > 0 && maior > 0 ? Math.max(6, Math.round((valor / maior) * 66)) : 4;
}

/** O que a cor da barra quer dizer. */
function Legenda({ cor, children }: { cor: string; children: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: cor }} />
      <Text style={tx(11.5, C.ink3, "400", { lineHeight: 15 })}>{children}</Text>
    </View>
  );
}

export function BarrasDoResultado({ barras, legenda, aria, celular }: { barras: Barra[]; legenda: { atual: string; melhor: string | null }; aria: string; celular: boolean }) {
  const { ocultos } = useValoresOcultos();
  if (ocultos) return null;
  const maior = Math.max(0, ...barras.map((b) => b.valor));
  const muitas = barras.length > 14;
  return (
    <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 200, minWidth: 0, gap: 6 }}>
      <View testID="resultado-barras" accessibilityRole="image" accessibilityLabel={aria}
        style={{ height: 92, flexDirection: "row", alignItems: "flex-end", gap: muitas ? 2 : celular ? 4 : 6 }}>
        {barras.map((b, i) => (
          <View key={i} style={{ flex: 1, minWidth: 0, alignItems: "center", gap: 5 }}>
            <View testID={b.melhor ? "barra-melhor" : undefined} style={[{
              width: "100%", height: alturaDaBarra(b.valor, maior),
              borderTopLeftRadius: muitas ? 4 : 7, borderTopRightRadius: muitas ? 4 : 7, borderBottomLeftRadius: 3, borderBottomRightRadius: 3,
            }, b.atual ? cheia("acao") : b.melhor ? cheia("bom") : { backgroundColor: b.valor > 0 ? C.selb : C.line }, sobe(i * 0.03)]} />
            <Text style={tx(10.5, C.ink3, "400", { fontFamily: MONO, lineHeight: 14, minHeight: 14, ...(WEB ? { whiteSpace: "nowrap" } : {}) })}>{b.rotulo || " "}</Text>
          </View>
        ))}
      </View>
      <View {...(WEB ? ({ "aria-hidden": true } as any) : null)} style={{ flexDirection: "row", gap: 12, justifyContent: "flex-end" }}>
        <Legenda cor="#7c3aed">{legenda.atual}</Legenda>
        {legenda.melhor ? <Legenda cor={TOM.bom.cheio}>{legenda.melhor}</Legenda> : null}
      </View>
    </View>
  );
}
