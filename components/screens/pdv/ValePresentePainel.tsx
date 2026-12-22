// ============================================================
// AURA. — Caixa: "Vale-presente · Vender ou usar um vale" (22/12/2026)
//
// O conteúdo do popover da barra do Caixa e da linha do "Mais…" (celular).
// Vender põe um vale no carrinho; usar lê o código. Quando a loja não vende
// (desligado nas Configurações, ou a venda é de orçamento, comanda, OS ou
// condicional), só o "Usar um vale" aparece. Mockup v3, telas 1a e 1b.
// ============================================================
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Colors, Glass } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import { useLeitorNoCampo } from "@/hooks/useLeitorNoCampo";
import {
  lerValorDoVale, limparParaQuem, TEXTOS_DO_VALE as T, VALE_ATALHOS_REAIS, VALE_PARA_QUEM_MAX,
} from "@/utils/valePresente";
import { AvisoDoValePresente, type ValeDoCaixa } from "./ValePresenteBox";

export function ValePresentePainel({ vale, onScan, onDone }: {
  vale: ValeDoCaixa;
  /** Bipe com o cursor num campo de vender: segue o caminho do Caixa. */
  onScan?: (code: string) => void;
  onDone: () => void;
}) {
  const [aba, setAba] = useState<"vender" | "usar">(vale.podeVender ? "vender" : "usar");
  const naAba = vale.podeVender ? aba : "usar";
  // Fechou com um aviso na tela: ele não fica pendurado.
  const fecharAviso = useRef(vale.fecharAviso);
  fecharAviso.current = vale.fecharAviso;
  useEffect(() => () => fecharAviso.current(), []);

  return (
    <View testID="vale-presente-painel" style={{ gap: 10 }}>
      {vale.podeVender ? (
        <View style={st.seg} accessibilityRole="tablist">
          {(["vender", "usar"] as const).map((a) => (
            <Pressable
              key={a} testID={"vale-presente-aba-" + a} onPress={() => setAba(a)}
              accessibilityRole="tab" accessibilityState={{ selected: naAba === a }}
              style={[st.segItem, naAba === a && st.segItemOn]}
            >
              <Text style={[st.segTxt, naAba === a && st.segTxtOn]}>{a === "vender" ? T.vender : T.usar}</Text>
            </Pressable>
          ))}
        </View>
      ) : (
        <Text style={st.lbl}>{T.usar}</Text>
      )}
      {naAba === "vender" ? <Vender vale={vale} onScan={onScan} onDone={onDone} /> : <Usar vale={vale} onDone={onDone} />}
    </View>
  );
}

function Vender({ vale, onScan, onDone }: { vale: ValeDoCaixa; onScan?: (code: string) => void; onDone: () => void }) {
  const [escolha, setEscolha] = useState<number | "outro" | null>(null);
  const [outro, setOutro] = useState("");
  const [paraQuem, setParaQuem] = useState("");
  const ligarNoValor = useLeitorNoCampo({ escrever: setOutro, onLeitura: onScan });
  const ligarNoNome = useLeitorNoCampo({ escrever: setParaQuem, onLeitura: onScan });
  const valor = escolha === "outro" ? lerValorDoVale(outro) : escolha;

  function colocar() {
    if (!valor) return;
    if (vale.vender({ valor, paraQuem: limparParaQuem(paraQuem) })) onDone();
  }

  return (
    <>
      <Text style={st.lbl}>{T.valor}</Text>
      <View style={st.chips}>
        {VALE_ATALHOS_REAIS.map((v) => (
          <Chip key={v} testID={"vale-presente-valor-" + v} texto={"R$ " + v} on={escolha === v} onPress={() => setEscolha(v)} />
        ))}
        <Chip testID="vale-presente-valor-outro" texto={T.outro} on={escolha === "outro"} onPress={() => setEscolha("outro")} />
      </View>
      {escolha === "outro" ? (
        <TextInput
          ref={ligarNoValor}
          testID="vale-presente-outro-valor"
          value={outro} onChangeText={setOutro} onSubmitEditing={colocar}
          keyboardType="decimal-pad" autoFocus placeholder="R$ 0,00" placeholderTextColor={Colors.ink3}
          style={st.input as any} accessibilityLabel={T.valor}
        />
      ) : null}
      <Text style={st.lbl}>{T.paraQuem}<Text style={st.opt}>{" · " + T.opcional}</Text></Text>
      <TextInput
        ref={ligarNoNome}
        testID="vale-presente-para-quem"
        value={paraQuem} onChangeText={setParaQuem} onSubmitEditing={colocar}
        maxLength={VALE_PARA_QUEM_MAX} placeholder={T.nomeDeQuem} placeholderTextColor={Colors.ink3}
        style={st.input as any} accessibilityLabel={T.paraQuem}
      />
      <Text style={st.hint}>{T.regraDoSaldo(vale.validoAte)}</Text>
      <Pressable
        testID="vale-presente-colocar" onPress={colocar} disabled={!valor}
        accessibilityRole="button" accessibilityState={{ disabled: !valor }}
        style={[st.btn, !valor && { opacity: 0.5 }]}
      >
        <Text style={st.btnTxt}>{T.colocar}</Text>
      </Pressable>
    </>
  );
}

function Usar({ vale, onDone }: { vale: ValeDoCaixa; onDone: () => void }) {
  const [codigo, setCodigo] = useState("");
  // Nunca duas consultas do mesmo gesto (o Enter do leitor + a rajada).
  const lendo = useRef(false);
  async function usar(texto: string) {
    const t = texto.trim();
    if (!t || lendo.current) return;
    lendo.current = true;
    const r = await vale.ler(t, { noPainel: true });
    lendo.current = false;
    if (r === "lido") onDone();
  }
  const ligarLeitor = useLeitorNoCampo({
    escrever: setCodigo,
    onLeitura: (code) => { setCodigo(code); void usar(code); },
  });
  const aviso = vale.aviso && vale.aviso.noPainel ? vale.aviso : null;
  const pronto = !!codigo.trim() && !vale.consultando;

  return (
    <>
      <View style={st.linha}>
        <TextInput
          ref={ligarLeitor}
          testID="vale-presente-codigo"
          value={codigo} onChangeText={setCodigo} onSubmitEditing={() => void usar(codigo)}
          autoFocus autoCapitalize="characters" autoCorrect={false} returnKeyType="search"
          placeholder={T.bipeOuDigite} placeholderTextColor={Colors.ink3}
          style={[st.input, { flex: 1, minWidth: 0 }] as any} accessibilityLabel={T.bipeOuDigite}
        />
        <Pressable
          testID="vale-presente-ler" onPress={() => void usar(codigo)} disabled={!pronto}
          accessibilityRole="button" accessibilityLabel={T.usar} accessibilityState={{ disabled: !pronto, busy: vale.consultando }}
          style={[st.btnIcone, !pronto && { opacity: 0.5 }]}
        >
          {vale.consultando ? <ActivityIndicator color="#fff" size="small" /> : <Icon name="check" size={16} color="#fff" />}
        </Pressable>
      </View>
      {aviso ? (
        <AvisoDoValePresente aviso={aviso} onAceitar={() => { vale.aceitar(); onDone(); }} onFechar={vale.fecharAviso} />
      ) : null}
    </>
  );
}

function Chip({ texto, on, onPress, testID }: { texto: string; on: boolean; onPress: () => void; testID: string }) {
  return (
    <Pressable testID={testID} onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }} style={[st.chip, on && st.chipOn]}>
      <Text style={[st.chipTxt, on && st.chipTxtOn]}>{texto}</Text>
    </Pressable>
  );
}

const st = StyleSheet.create({
  seg: { flexDirection: "row", borderRadius: 10, borderWidth: 1, borderColor: Colors.border2, padding: 3, gap: 3 },
  segItem: { flex: 1, minHeight: 44, borderRadius: 8, alignItems: "center", justifyContent: "center", paddingHorizontal: 6 },
  segItemOn: { backgroundColor: Colors.violet },
  segTxt: { fontSize: 13, fontWeight: "600", color: Colors.ink2, textAlign: "center" },
  segTxtOn: { color: "#fff", fontWeight: "700" },
  lbl: { fontSize: 12, fontWeight: "700", color: Colors.ink2 },
  opt: { fontWeight: "400", color: Colors.ink3 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { minHeight: 44, minWidth: 64, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: Colors.border2, alignItems: "center", justifyContent: "center" },
  chipOn: { borderColor: Colors.violet, backgroundColor: Colors.violetD },
  chipTxt: { fontSize: 13, fontWeight: "600", color: Colors.ink2 },
  chipTxtOn: { color: Colors.ink, fontWeight: "700" },
  linha: { flexDirection: "row", gap: 8 },
  input: {
    minHeight: 44, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 8,
    backgroundColor: Glass.bgInput, borderWidth: 1, borderColor: Glass.bgInputBorder,
    color: Colors.ink, fontSize: 14, outlineStyle: "none",
  } as any,
  hint: { fontSize: 12, color: Colors.ink3, lineHeight: 17 },
  btn: { minHeight: 44, borderRadius: 10, backgroundColor: Colors.violet, alignItems: "center", justifyContent: "center", paddingHorizontal: 14 },
  btnTxt: { color: "#fff", fontSize: 14, fontWeight: "700" },
  btnIcone: { width: 48, minHeight: 44, borderRadius: 10, backgroundColor: Colors.violet, alignItems: "center", justifyContent: "center" },
});
