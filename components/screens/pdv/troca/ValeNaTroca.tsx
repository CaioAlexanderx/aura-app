// ============================================================
// AURA. — Troca · Finalizar: o vale-presente (22/12/2026)
//
// Mockup v3, tela 3a. Só aparece quando sobra diferença a pagar: antes de ler,
// um campo ("Tem vale-presente? Bipe ou digite o código"); depois, a mesma
// caixa do carrinho (../ValePresenteBox). E a linha do que volta para o vale
// quando a compra devolvida foi paga com ele.
// ============================================================
import { useRef, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Colors } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import { useGlobalBarcodeScanner } from "@/hooks/useGlobalBarcodeScanner";
import { useLeitorNoCampo } from "@/hooks/useLeitorNoCampo";
import { fmtReais } from "@/utils/precoNoCartao";
import { codigoDeValeNoBipe, TEXTOS_DO_VALE } from "@/utils/valePresente";
import { TEXTOS_DO_VALE_DEPOIS as T } from "@/utils/valePresentePapel";
import { ValePresenteBox, type ValeDoCaixa } from "../ValePresenteBox";

export function ValeNaTroca({ vale, disabled }: { vale: ValeDoCaixa; disabled?: boolean }) {
  const [codigo, setCodigo] = useState("");
  // Nunca duas consultas do mesmo gesto (o Enter do leitor + a rajada).
  const lendo = useRef(false);
  async function ler(texto: string) {
    const t = texto.trim();
    if (!t || lendo.current || disabled) return;
    lendo.current = true;
    const r = await vale.ler(t);
    lendo.current = false;
    if (r === "lido") setCodigo("");
  }
  const ligarLeitor = useLeitorNoCampo({ escrever: setCodigo, onLeitura: (c) => { setCodigo(c); void ler(c); } });
  // Lido, ou esperando a resposta do vencido: o campo sai.
  const comCampo = vale.lidos.length === 0 && !(vale.aviso && vale.aviso.tipo === "vencido");
  // Bipe sem o cursor no campo. Só o que parece um vale: aqui não há produto.
  useGlobalBarcodeScanner({
    enabled: comCampo && !disabled,
    onScan: (c) => { if (codigoDeValeNoBipe(c)) { setCodigo(c); void ler(c); } },
  });
  const pronto = !!codigo.trim() && !vale.consultando && !disabled;

  return (
    <View testID="troca-vale-presente" style={st.fora}>
      {comCampo ? (
        <View style={st.campo}>
          <Text style={st.lbl}>{T.temVale}</Text>
          <View style={st.linha}>
            <TextInput
              ref={ligarLeitor}
              testID="troca-vale-codigo"
              value={codigo}
              onChangeText={setCodigo}
              onSubmitEditing={() => void ler(codigo)}
              autoCapitalize="characters"
              autoCorrect={false}
              editable={!disabled}
              accessibilityLabel={T.temVale}
              style={st.input as any}
            />
            <Pressable
              testID="troca-vale-ler"
              onPress={() => void ler(codigo)}
              disabled={!pronto}
              accessibilityRole="button"
              accessibilityLabel={TEXTOS_DO_VALE.usar}
              accessibilityState={{ disabled: !pronto, busy: vale.consultando }}
              style={[st.botao, !pronto && { opacity: 0.5 }]}
            >
              {vale.consultando ? <ActivityIndicator color="#fff" size="small" /> : <Icon name="check" size={16} color="#fff" />}
            </Pressable>
          </View>
        </View>
      ) : null}
      <ValePresenteBox vale={vale} disabled={disabled} />
    </View>
  );
}

/** "De volta ao vale-presente": sem escolha de Dinheiro ou Pix. */
export function VoltaParaOVale({ total, codigos }: { total: number; codigos: string[] }) {
  if (!(total > 0)) return null;
  return (
    <View testID="troca-volta-para-o-vale" style={st.volta}>
      <Icon name="gift" size={16} color={Colors.violet3} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={st.voltaTit}>{T.deVolta}</Text>
        {codigos.length ? <Text style={st.voltaSub}>{codigos.join(" · ")}</Text> : null}
      </View>
      <Text style={st.voltaVal}>{fmtReais(total)}</Text>
    </View>
  );
}

export function ValeNaoUsado() {
  return <Text testID="troca-vale-nao-usado" style={st.naoUsado}>{T.naoUsado}</Text>;
}

const st = StyleSheet.create({
  fora: { marginBottom: 2 },
  campo: { gap: 8, padding: 12, marginBottom: 10, borderRadius: 12, borderWidth: 1, borderColor: Colors.border2, backgroundColor: Colors.bg3 },
  lbl: { fontSize: 13, fontWeight: "600", color: Colors.ink2 },
  linha: { flexDirection: "row", gap: 8 },
  input: {
    flex: 1, minWidth: 0, minHeight: 44, paddingHorizontal: 12, borderRadius: 8, borderWidth: 1, borderColor: Colors.border2,
    backgroundColor: Colors.bg2, color: Colors.ink, fontSize: 14, outlineStyle: "none",
  } as any,
  botao: { width: 48, minHeight: 44, borderRadius: 10, backgroundColor: Colors.violet, alignItems: "center", justifyContent: "center" },
  volta: {
    flexDirection: "row", alignItems: "center", gap: 10, padding: 12, marginTop: 12, minHeight: 44,
    borderRadius: 12, borderWidth: 1, borderColor: Colors.violet, backgroundColor: Colors.violetD,
  },
  voltaTit: { fontSize: 13.5, fontWeight: "700", color: Colors.ink },
  voltaSub: { fontSize: 12, color: Colors.ink2, marginTop: 1, letterSpacing: 0.4 },
  voltaVal: { fontSize: 15, fontWeight: "800", color: Colors.ink },
  naoUsado: { fontSize: 13, fontWeight: "600", color: Colors.ink2, marginTop: 12 },
});
