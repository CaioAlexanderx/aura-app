// ============================================================
// LancarEmMassaModal — Aura Karatê (dojô) · #1484
//
// Lançamento em massa no exame de faixa: aplica as MESMAS notas e/ou o
// MESMO resultado aos alunos selecionados na ficha do exame. Wizard no
// DNA TrocaModal (CLAUDE.md regra 5): Stepper no topo, um passo por tela,
// Voltar/Continuar no rodapé, resumo antes de aplicar.
//
//   1. Notas     — Kihon / Kata / Kumite (deixar em branco = mantém a do aluno)
//   2. Resultado — mantém / aprovado / reprovado (nunca automático pelas
//                  notas: decisão da Sensei, 08/12/2026)
//   3. Resumo    — quem recebe o quê; "Aplicar" só mexe na tela. Nada é
//                  gravado até a Sensei tocar em "Concluir exame".
//
// StyleSheet: todos os top-level são objetos (WeakMap safe).
// ============================================================
import React, { useEffect, useState } from "react";
import {
  Modal, View, Text, ScrollView, Pressable, TouchableOpacity, StyleSheet, useWindowDimensions,
  ViewStyle, TextStyle,
} from "react-native";
import { Icon } from "@/components/Icon";
import { ShojiPalette as P, KarateColors as C, KarateFonts as F, KarateRadius as R } from "@/constants/karateTheme";
import { KarateButton } from "@/components/karate/KarateButton";
import { Stepper } from "@/components/karate/Stepper";
import { DojoBeltExamResultValue, QuesitoValue } from "@/services/karateDojoBeltExamApi";
import { QuesitoPicker } from "./QuesitoPicker";
import { quesitoDisplay, REGRA_FOLHA_TEXTO } from "./helpers";

export interface LancarEmMassaInput {
  kihon: QuesitoValue | null;
  kata: QuesitoValue | null;
  kumite: QuesitoValue | null;
  /** null = mantém o resultado de cada aluno. */
  result: DojoBeltExamResultValue | null;
}

interface Props {
  visible: boolean;
  names: string[];
  onClose: () => void;
  onApply: (input: LancarEmMassaInput) => void;
}

const STEPS = ["Notas", "Resultado", "Resumo"];

export function LancarEmMassaModal({ visible, names, onClose, onApply }: Props) {
  const { width } = useWindowDimensions();
  const cardW = Math.min(620, width - 24);
  const [step, setStep] = useState(0);
  const [input, setInput] = useState<LancarEmMassaInput>({ kihon: null, kata: null, kumite: null, result: null });

  useEffect(() => {
    if (visible) {
      setStep(0);
      setInput({ kihon: null, kata: null, kumite: null, result: null });
    }
  }, [visible]);

  const n = names.length;
  const plural = n === 1 ? "aluno" : "alunos";
  const nothing = !input.kihon && !input.kata && !input.kumite && !input.result;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill as any} onPress={onClose} />
        <View style={[styles.card, { width: cardW }]}>
          <View style={styles.head}>
            <View style={{ flex: 1 }}>
              <Text style={styles.eyebrow}>空  Exame de faixa · {n} {plural}</Text>
              <Text style={styles.title}>Lançar em massa<Text style={{ color: P.red }}>.</Text></Text>
            </View>
            <TouchableOpacity onPress={onClose} hitSlop={10} style={styles.close} accessibilityLabel="Fechar">
              <Icon name="x" size={20} color={P.ink2} />
            </TouchableOpacity>
          </View>

          <Stepper steps={STEPS} currentStep={step} style={{ paddingHorizontal: 20, paddingTop: 14 }} />

          <ScrollView style={{ maxHeight: 440 }} contentContainerStyle={styles.body}>
            {step === 0 && (
              <>
                <Text style={styles.lead}>
                  Notas iguais para os {n} {plural}. Deixe em branco o quesito que for individual: a nota de cada aluno
                  continua a mesma.
                </Text>
                <View style={{ gap: 14 }}>
                  <QuesitoPicker label="Kihon" value={input.kihon} onChange={(v) => setInput((p) => ({ ...p, kihon: v }))} />
                  <QuesitoPicker label="Kata" value={input.kata} onChange={(v) => setInput((p) => ({ ...p, kata: v }))} />
                  <QuesitoPicker label="Kumite" value={input.kumite} onChange={(v) => setInput((p) => ({ ...p, kumite: v }))} />
                </View>
              </>
            )}

            {step === 1 && (
              <>
                <Text style={styles.lead}>Resultado para os {n} {plural}. As notas nunca decidem sozinhas. {REGRA_FOLHA_TEXTO}</Text>
                <View style={{ gap: 8 }}>
                  <Choice label="Manter o resultado de cada aluno" active={input.result === null} onPress={() => setInput((p) => ({ ...p, result: null }))} />
                  <Choice label="Todos aprovados" tone="ok" active={input.result === "approved"} onPress={() => setInput((p) => ({ ...p, result: "approved" }))} />
                  <Choice label="Todos reprovados" tone="danger" active={input.result === "failed"} onPress={() => setInput((p) => ({ ...p, result: "failed" }))} />
                </View>
                {input.result === "approved" && (
                  <Text style={styles.hint}>
                    Quem ainda não tem faixa de destino recebe a próxima faixa da escada. Dá para trocar na linha do aluno.
                  </Text>
                )}
              </>
            )}

            {step === 2 && (
              <>
                <Text style={styles.lead}>Confira antes de aplicar.</Text>
                <View style={styles.sum}>
                  <SumRow label="Alunos" value={names.join(", ")} />
                  <SumRow label="Kihon" value={input.kihon ? quesitoDisplay(input.kihon) : "mantém"} />
                  <SumRow label="Kata" value={input.kata ? quesitoDisplay(input.kata) : "mantém"} />
                  <SumRow label="Kumite" value={input.kumite ? quesitoDisplay(input.kumite) : "mantém"} />
                  <SumRow
                    label="Resultado"
                    value={input.result === "approved" ? "Aprovado" : input.result === "failed" ? "Reprovado" : "mantém"}
                  />
                </View>
                <View style={styles.note}>
                  <Icon name="info" size={14} color={C.ink3} />
                  <Text style={styles.noteTxt}>
                    Aplicar só preenche a ficha. Nada é gravado até você tocar em Concluir exame, e dá para ajustar aluno
                    por aluno antes disso.
                  </Text>
                </View>
              </>
            )}
          </ScrollView>

          <View style={styles.footer}>
            <KarateButton
              label={step === 0 ? "Cancelar" : "Voltar"}
              variant="ghost"
              size="md"
              onPress={step === 0 ? onClose : () => setStep((s) => s - 1)}
              style={{ flex: 1 }}
            />
            <KarateButton
              label={step === 2 ? "Aplicar" : "Continuar"}
              variant="sumi"
              size="md"
              onPress={step === 2 ? () => onApply(input) : () => setStep((s) => s + 1)}
              disabled={step === 2 && nothing}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

function Choice({ label, active, onPress, tone }: { label: string; active: boolean; onPress: () => void; tone?: "ok" | "danger" }) {
  const color = tone === "ok" ? C.ok : tone === "danger" ? C.danger : P.red;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected: active }}
      style={[styles.choice, active && { borderColor: color, backgroundColor: P.glassHi }]}
    >
      <View style={[styles.radio, active && { borderColor: color }]}>{active && <View style={[styles.radioDot, { backgroundColor: color }]} />}</View>
      <Text style={[styles.choiceTxt, active && { color: P.ink, fontWeight: "800" }]}>{label}</Text>
    </Pressable>
  );
}

function SumRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.sumRow}>
      <Text style={styles.sumLbl}>{label}</Text>
      <Text style={styles.sumVal}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(43,38,32,0.45)", alignItems: "center", justifyContent: "center", padding: 12 } as ViewStyle,
  card: { backgroundColor: P.paper, borderRadius: R.xl, overflow: "hidden", maxHeight: "92%", borderWidth: 1, borderColor: P.line2 } as ViewStyle,
  head: { flexDirection: "row", alignItems: "flex-start", gap: 12, paddingHorizontal: 20, paddingTop: 18, paddingBottom: 14, borderBottomWidth: 1, borderBottomColor: P.line, backgroundColor: P.glassHi } as ViewStyle,
  eyebrow: { fontFamily: F.body, fontSize: 10.5, fontWeight: "700", letterSpacing: 1.4, color: P.ink3, textTransform: "uppercase" } as TextStyle,
  title: { fontFamily: F.heading, fontSize: 24, color: P.ink, marginTop: 2 } as TextStyle,
  close: { padding: 4, borderRadius: 999 } as ViewStyle,
  body: { padding: 20, gap: 14 } as ViewStyle,
  lead: { fontFamily: F.body, fontSize: 13, color: P.ink2, lineHeight: 19 } as TextStyle,
  hint: { fontFamily: F.body, fontSize: 12, color: P.ink3, lineHeight: 17 } as TextStyle,
  choice: { flexDirection: "row", alignItems: "center", gap: 10, borderWidth: 1, borderColor: P.line2, borderRadius: R.md, paddingVertical: 12, paddingHorizontal: 14, backgroundColor: P.glass2 } as ViewStyle,
  choiceTxt: { fontFamily: F.body, fontSize: 13.5, color: P.ink2, fontWeight: "600" } as TextStyle,
  radio: { width: 18, height: 18, borderRadius: 9, borderWidth: 1.5, borderColor: P.line2, alignItems: "center", justifyContent: "center" } as ViewStyle,
  radioDot: { width: 9, height: 9, borderRadius: 5 } as ViewStyle,
  sum: { gap: 6 } as ViewStyle,
  sumRow: { flexDirection: "row", justifyContent: "space-between", gap: 12, backgroundColor: P.glassHi, borderRadius: R.sm, paddingVertical: 9, paddingHorizontal: 12 } as ViewStyle,
  sumLbl: { fontFamily: F.body, fontSize: 13, color: P.ink2 } as TextStyle,
  sumVal: { fontFamily: F.body, fontSize: 13, color: P.ink, fontWeight: "700", flexShrink: 1, textAlign: "right" } as TextStyle,
  note: { flexDirection: "row", gap: 8, alignItems: "flex-start", backgroundColor: P.glass2, borderRadius: R.sm, padding: 10 } as ViewStyle,
  noteTxt: { fontFamily: F.body, fontSize: 12, color: P.ink2, flex: 1, lineHeight: 17 } as TextStyle,
  footer: { flexDirection: "row", gap: 10, padding: 16, borderTopWidth: 1, borderTopColor: P.line, backgroundColor: P.glassHi } as ViewStyle,
});
