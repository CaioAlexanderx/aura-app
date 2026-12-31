// ============================================================
// O que fica em volta da busca do Caixa no computador (31/12/2026): o rótulo
// em cima ("Próximo produto") e, embaixo, a prévia do que o Enter vai fazer,
// a pergunta ou o erro. No toque nada disto aparece.
// ============================================================
import { View, Text, StyleSheet, Platform } from "react-native";
import { Colors, Glass } from "@/constants/colors";
import { TEXTOS_DA_QUANTIDADE as T } from "@/utils/quantidadeNaBusca";
import type { PreviaDaBusca } from "@/hooks/usePdvState";
import { fmtCurrency } from "./types";

export function RotuloDoCampo({ item }: { item?: string | null }) {
  return <Text style={s.rotulo} testID="pdv-rotulo-da-busca" numberOfLines={1}>{item ? T.rotuloDoItem(item) : T.rotulo}</Text>;
}

export function PreviaDoCampo({ previa }: { previa: PreviaDaBusca | null }) {
  const vivo = Platform.OS === "web" ? ({ "aria-live": "polite" } as any) : null;
  // A região fica montada mesmo vazia: o leitor de tela só anuncia o que muda dentro dela.
  return (
    <View {...vivo} testID="pdv-previa-regiao">
      {!previa ? null : previa.tipo === "produto" ? (
        <View style={s.caixa} testID="pdv-previa">
          <Text style={s.titulo}>
            {previa.titulo}
            {previa.valor != null ? <Text style={s.valor}>{" · " + fmtCurrency(previa.valor)}</Text> : null}
          </Text>
          <Text style={s.acao}>{previa.acao}</Text>
        </View>
      ) : (
        <View style={[s.caixa, previa.tipo === "erro" && s.erro]} testID={previa.tipo === "erro" ? "pdv-previa-erro" : "pdv-previa-pergunta"}>
          <Text style={s.texto}>{previa.texto}</Text>
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  rotulo: { fontSize: 13, color: Colors.ink2, fontWeight: "600", marginBottom: 6 },
  caixa: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", columnGap: 14, rowGap: 2,
    backgroundColor: Platform.OS === "web" ? Glass.card : Colors.bg3, borderWidth: 1, borderColor: Colors.border2, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, marginBottom: 12, maxWidth: 560,
  } as any,
  erro: { borderLeftWidth: 3, borderLeftColor: Colors.amber },
  titulo: { fontSize: 15, color: Colors.ink, fontWeight: "700", flexShrink: 1 },
  valor: { fontWeight: "500", color: Colors.ink2 },
  acao: { fontSize: 12, color: Colors.violet3, fontWeight: "600" },
  texto: { fontSize: 14, color: Colors.ink, fontWeight: "600", flexShrink: 1 },
});
