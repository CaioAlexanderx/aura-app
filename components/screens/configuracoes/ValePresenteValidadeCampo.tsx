// ============================================================
// AURA. — Validade do vale-presente (22/12/2026)
//
// Aparece embaixo do interruptor "Vale-presente" (Configurações › Caixa ›
// No fechamento) quando ele está ligado: 6, 12 ou 24 meses e um campo
// "Outro" de 1 a 60. Mesmo molde do ValeTrocaPrazoCampo: o atalho grava na
// hora e o campo salva sozinho, com "Salvo · Desfazer". Vale para os vales
// vendidos daqui em diante; os já vendidos guardam a data do papel.
// ============================================================
import { useMemo, useRef } from "react";
import { View, Text, Pressable, TextInput, StyleSheet } from "react-native";
import { VALE_VALIDADE_ATALHOS_MESES, VALE_VALIDADE_MAX_MESES, VALE_VALIDADE_MIN_MESES } from "@/utils/valePresente";
import { ERRO_DA_VALIDADE, textoDaValidade, validadeDigitada } from "@/utils/valePresentePapel";
import { useCampoQueSalva, type Resultado } from "@/hooks/useCampoQueSalva";
import { EstadoDoCampo } from "./casca/CampoSalva";
import { PALETA_DO_PRAZO, type PaletaDoPrazo } from "./ValeTrocaPrazoCampo";

type Props = {
  meses: number;
  paleta?: Partial<PaletaDoPrazo>;
  onEscolher: (meses: number) => void;
  salvarLivre: (meses: number) => Promise<Resultado>;
};

const ehAtalho = (m: number) => (VALE_VALIDADE_ATALHOS_MESES as readonly number[]).indexOf(m) >= 0;

export function ValePresenteValidadeCampo({ meses, paleta, onEscolher, salvarLivre }: Props) {
  const p = { ...PALETA_DO_PRAZO, ...(paleta || {}) };
  const s = useMemo(() => estilos({ ...PALETA_DO_PRAZO, ...(paleta || {}) }), [paleta]);
  // O campo mostra o número só quando ele não é um dos atalhos. Sair vazio (ou Desfazer até ele) volta à validade de quando se entrou.
  const naEntrada = useRef(meses);
  const campo = useCampoQueSalva({
    valorSalvo: ehAtalho(meses) ? "" : String(meses),
    mascara: (t) => t.replace(/\D/g, "").slice(0, 2),
    validar: (v) => (validadeDigitada(v) === null ? ERRO_DA_VALIDADE : null),
    aoEntrar: () => { naEntrada.current = meses; },
    salvar: (v) => {
      const n = v === "" ? naEntrada.current : validadeDigitada(v);
      if (n === null) return Promise.resolve({ ok: false, tipo: "servidor", mensagem: ERRO_DA_VALIDADE } as Resultado);
      return salvarLivre(n);
    },
  });
  const erro = campo.fase === "erro" || campo.fase === "recusado";
  return (
    <View testID="vale-presente-validade" style={s.box}>
      <Text style={s.label}>Validade</Text>
      <View style={s.linha}>
        {VALE_VALIDADE_ATALHOS_MESES.map((m) => {
          const on = m === meses;
          return (
            <Pressable
              key={m}
              testID={"vale-presente-validade-" + m}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              onPress={() => { if (!on) onEscolher(m); }}
              style={[s.chip, on && s.chipOn]}
            >
              <Text style={[s.chipTxt, on && s.chipTxtOn]}>{m + " meses"}</Text>
            </Pressable>
          );
        })}
        <View style={[s.livre, !ehAtalho(meses) && s.chipOn, erro && s.livreErro]}>
          <TextInput
            testID="vale-presente-validade-livre"
            value={campo.valor}
            onChangeText={campo.aoDigitar}
            onFocus={campo.aoEntrar}
            onBlur={campo.aoSair}
            onSubmitEditing={campo.aoEnviar}
            placeholder="Outro"
            placeholderTextColor={p.ink3}
            keyboardType="number-pad"
            inputMode="numeric"
            maxLength={2}
            accessibilityLabel={"Validade em meses, de " + VALE_VALIDADE_MIN_MESES + " a " + VALE_VALIDADE_MAX_MESES}
            style={s.livreInput}
            {...({ "aria-invalid": erro || undefined } as any)}
          />
          {campo.valor !== "" ? <Text style={s.livreSufixo}>{Number(campo.valor) === 1 ? "mês" : "meses"}</Text> : null}
        </View>
        <EstadoDoCampo campo={campo} idTeste="vale-presente-validade-livre" solto />
      </View>
      {campo.mensagem ? (
        <Text testID="vale-presente-validade-erro" style={s.erro}>{campo.mensagem}</Text>
      ) : (
        <Text testID="vale-presente-validade-texto" style={s.texto}>{textoDaValidade(meses)}</Text>
      )}
    </View>
  );
}

const estilos = (p: PaletaDoPrazo) => StyleSheet.create({
  box:        { marginTop: 4, marginBottom: 6 },
  label:      { fontSize: 12, color: p.ink, fontWeight: "600" },
  linha:      { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8, alignItems: "center" },
  chip:       { minHeight: 44, justifyContent: "center", paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: p.borda, backgroundColor: p.fundo },
  chipOn:     { borderColor: p.ligadoBorda, backgroundColor: p.ligadoFundo },
  chipTxt:    { fontSize: 13, color: p.ink, fontWeight: "600" },
  chipTxtOn:  { color: p.ligadoTexto },
  livre:      { flexDirection: "row", alignItems: "center", gap: 4, minHeight: 44, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: p.borda, backgroundColor: p.fundo },
  livreErro:  { borderColor: p.erro },
  livreInput: { width: 48, minHeight: 42, fontSize: 13, color: p.ink, textAlign: "center" },
  livreSufixo:{ fontSize: 13, color: p.ink3 },
  texto:      { fontSize: 12, color: p.ink3, marginTop: 8, lineHeight: 17 },
  erro:       { fontSize: 12, color: p.erro, marginTop: 8, lineHeight: 17 },
});
