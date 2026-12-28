// A linha do aviso de outra loja (aprovada em 28/12/2026): a frase, o botão em
// pílula que troca de loja e o fechar. Só desenho: quem decide é quem chama.
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Colors } from "@/constants/colors";
import { Fechar } from "./pecas";
import { T } from "./tema";

export function FaixaDeOutraLoja({ frase, loja, trocando, celular, onIr, onFechar }: {
  frase: string; loja: string; trocando: boolean; celular: boolean; onIr: () => void; onFechar: () => void;
}) {
  return (
    <View role="status" testID="cal-outra-loja" style={s.faixa}>
      <View style={s.corpo}>
        <Text style={s.frase}>{frase}</Text>
        <Pressable onPress={onIr} disabled={trocando} accessibilityRole="button" accessibilityState={{ disabled: trocando, busy: trocando }} testID="cal-ir-para-a-loja"
          style={[s.pilula, celular && { minHeight: 44 }, trocando && { opacity: 0.6 }]}>
          <Text style={s.pilulaTxt}>{"Ir para a " + loja}</Text>
        </Pressable>
      </View>
      <Fechar onPress={onFechar} compacto={celular} />
    </View>
  );
}

const s = StyleSheet.create({
  faixa: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 14, paddingVertical: 10, paddingLeft: 16, paddingRight: 10, borderRadius: 14, backgroundColor: T.violetaD, borderWidth: 1, borderColor: T.linha },
  corpo: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", flexWrap: "wrap", columnGap: 14, rowGap: 8 },
  frase: { flexShrink: 1, fontSize: 13, lineHeight: 18, fontWeight: "600", color: Colors.ink },
  pilula: { maxWidth: "100%", minHeight: 36, paddingVertical: 6, paddingHorizontal: 16, borderRadius: 999, borderWidth: 1, borderColor: Colors.violet3, alignItems: "center", justifyContent: "center" },
  pilulaTxt: { fontSize: 12.5, fontWeight: "700", textAlign: "center", color: Colors.violet3 },
});
