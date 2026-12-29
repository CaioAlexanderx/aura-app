// ============================================================
// AURA. — Estoque: campos "Lote" e "Validade" da entrada (perfumaria, fase 1)
//
// Só aparecem com o controle de lote e validade ligado (utils/loteValidade).
// Usados na Entrada de mercadoria, no "Chegou mercadoria" (conferir e
// digitar) e em cada linha da grade (GradeDaEntrada). Os dois são opcionais;
// a validade aceita MM/AAAA (último dia do mês) ou DD/MM/AAAA.
// ============================================================
import { View, Text, TextInput, StyleSheet } from "react-native";
import { Colors } from "@/constants/colors";
import {
  LOTE_MAX, TEXTOS_DO_LOTE as T, mascaraDaValidade, validadeDoTexto, validadeJaVenceu, type LoteDigitado,
} from "@/utils/loteValidade";

type Props = {
  valor: LoteDigitado;
  onChange: (v: LoteDigitado) => void;
  testIDPrefixo?: string;
  /** Na grade: sem rótulo em cima, mais baixos. */
  compacto?: boolean;
  /** Rótulo de acessibilidade da linha (ex.: a variante). */
  rotulo?: string;
};

export function CamposDoLote({ valor, onChange, testIDPrefixo = "entrada", compacto, rotulo }: Props) {
  const invalida = !validadeDoTexto(valor.validade).ok;
  const sufixo = rotulo ? " · " + rotulo : "";
  return (
    <View style={{ gap: 4 }} testID={testIDPrefixo + "-campos-lote"}>
      <View style={[s.linha, compacto && { gap: 8 }]}>
        <View style={{ flex: 1, minWidth: 0 }}>
          {!compacto ? <Text style={s.rotulo}>{T.lote} <Text style={s.opc}>(opcional)</Text></Text> : null}
          <TextInput
            value={valor.lote}
            onChangeText={(t) => onChange({ ...valor, lote: t.slice(0, LOTE_MAX) })}
            placeholder={compacto ? T.lote : T.placeholderLote}
            placeholderTextColor={Colors.ink3}
            autoCapitalize="characters"
            maxLength={LOTE_MAX}
            accessibilityLabel={T.lote + sufixo}
            style={[s.input, compacto && s.compacto] as any}
            testID={testIDPrefixo + "-lote"}
          />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          {!compacto ? <Text style={s.rotulo}>{T.validade} <Text style={s.opc}>(opcional)</Text></Text> : null}
          <TextInput
            value={valor.validade}
            onChangeText={(t) => onChange({ ...valor, validade: mascaraDaValidade(t) })}
            placeholder={compacto ? T.validade + " " + T.placeholderValidade : T.placeholderValidade}
            placeholderTextColor={Colors.ink3}
            keyboardType="numbers-and-punctuation"
            accessibilityLabel={T.validade + sufixo}
            style={[s.input, compacto && s.compacto, invalida && s.inputErro] as any}
            testID={testIDPrefixo + "-validade"}
          />
        </View>
      </View>
      {invalida ? <Text style={s.erro} testID={testIDPrefixo + "-validade-erro"}>{T.validadeInvalida}</Text> : null}
      {validadeJaVenceu(valor.validade) ? <Text style={s.aviso} testID={testIDPrefixo + "-validade-vencida"}>{T.validadeVencida}</Text> : null}
    </View>
  );
}

const s = StyleSheet.create({
  linha: { flexDirection: "row", gap: 12 },
  rotulo: { fontSize: 12, fontWeight: "600", color: Colors.ink2, marginTop: 12, marginBottom: 5 },
  opc: { fontWeight: "400", color: Colors.ink3 },
  input: { borderWidth: 1, borderColor: Colors.border2, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, color: Colors.ink, backgroundColor: Colors.bg2, minHeight: 42 },
  compacto: { minHeight: 36, paddingVertical: 6, fontSize: 13 },
  inputErro: { borderColor: Colors.red },
  erro: { fontSize: 12, color: Colors.red },
  aviso: { fontSize: 12, color: Colors.amber },
});
