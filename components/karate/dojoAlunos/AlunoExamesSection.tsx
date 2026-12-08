// ============================================================
// AlunoExamesSection — histórico de faixas do aluno (#1485)
//
// Pedido da Sensei (08/12/2026): "igual à imagem" (a tela de histórico do
// praticante na federação) — por exame, só a COR da faixa e a DATA, com
// editar e excluir. Sem detalhe demais.
//
// Duas origens, mesma lista (GET /dojo/students/:sid/belt-exams):
//   • exame do Aura  → editar abre a ficha do exame; excluir tira o aluno
//                       do exame (a faixa volta, se ainda for a daquele exame);
//   • exame antigo   → lançado aqui mesmo (anterior ao Aura); editar/excluir
//                       inline, nunca modal aninhado (mesmo padrão do
//                       editor de presença, AlunoPresencasSection).
// Do mais recente (em cima) para o mais antigo (pedido da Sensei). "Usar como faixa
// atual" é opcional ao lançar um exame antigo.
//
// Silenciosa em erro de leitura (some da ficha, como as outras seções).
// ============================================================
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  View, Text, TextInput, TouchableOpacity, Pressable, ActivityIndicator, StyleSheet, ViewStyle, TextStyle,
} from "react-native";
import { Icon } from "@/components/Icon";
import { KarateColors, KarateRadius, KarateBelts, resolveBeltKey } from "@/constants/karateTheme";
import { KarateButton } from "@/components/karate/KarateButton";
import { toast } from "@/components/Toast";
import { confirmAsync } from "@/components/karate/ConfirmDialog";
import {
  karateDojoBeltExamApi, BeltLadderStep, StudentBeltExamItem, PastExamPayload,
} from "@/services/karateDojoBeltExamApi";
import { mapGraduacaoError, fmtDataCurta } from "@/components/karate/dojoGraduacao/helpers";
import { brToISO, isoToBR, maskDateBR } from "./helpers";

interface Props {
  federationId: string;
  studentId: string;
  /** Abrir a ficha de um exame do Aura (o pai fecha a ficha do aluno e navega). */
  onOpenExam?: (examId: string) => void;
  /** A faixa atual do aluno mudou (exame antigo "usar como faixa atual" ou exclusão). */
  onChanged?: () => void;
}

function beltColors(label: string | null | undefined) {
  const key = label ? resolveBeltKey(label) : null;
  return key ? KarateBelts[key] : { color: KarateColors.ink4, textColor: "#fdf8f2", label: label || "—" };
}

export function BeltChip({ label }: { label: string | null }) {
  const b = beltColors(label);
  return (
    <View style={[styles.belt, { backgroundColor: b.color }]}>
      <Text style={[styles.beltTxt, { color: b.textColor }]}>{label || "Faixa"}</Text>
    </View>
  );
}

/** Pedido da Sensei (08/12): o mais recente em cima, o mais antigo embaixo. */
export function ordenarHistorico(items: StudentBeltExamItem[]): StudentBeltExamItem[] {
  return [...items].sort((a, b) => (b.date || "").localeCompare(a.date || ""));
}

export function AlunoExamesSection({ federationId, studentId, onOpenExam, onChanged }: Props) {
  const [items, setItems] = useState<StudentBeltExamItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [schemaPending, setSchemaPending] = useState(false);
  const [ladder, setLadder] = useState<BeltLadderStep[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null); // "new" = lançando
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      const res = await karateDojoBeltExamApi.getStudentBeltExams(federationId, studentId);
      setItems(ordenarHistorico(res.data));
      setSchemaPending(res.schema_pending);
    } catch {
      setFailed(true);
    }
  }, [federationId, studentId]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    karateDojoBeltExamApi.getBeltLadder(federationId)
      .then((r) => setLadder(r.data))
      .catch(() => setLadder([]));
  }, [federationId]);

  const remove = async (it: StudentBeltExamItem) => {
    const label = it.to_belt?.label || "faixa";
    const ok = await confirmAsync({
      title: "Excluir do histórico?",
      message: it.kind === "exam"
        ? `${label} em ${fmtDataCurta(it.date)} veio de um exame do Aura. O aluno sai desse exame e, se ainda estiver nessa faixa, volta para ${it.from_belt?.label || "a anterior"}.`
        : `${label} em ${fmtDataCurta(it.date)} sai do histórico. A faixa atual do aluno não muda.`,
      confirmLabel: "Excluir",
      destructive: true,
    });
    if (!ok) return;
    setBusyId(it.id);
    try {
      if (it.kind === "exam" && it.exam_id && it.result_id) {
        await karateDojoBeltExamApi.deleteResult(federationId, it.exam_id, it.result_id);
        onChanged?.();
      } else {
        await karateDojoBeltExamApi.deletePastExam(federationId, studentId, it.id);
      }
      toast.success("Excluído do histórico.");
      await load();
    } catch (e: any) {
      toast.error(mapGraduacaoError(e));
    } finally {
      setBusyId(null);
    }
  };

  if (failed) return null;
  if (!items) {
    return (
      <View style={styles.box}>
        <ActivityIndicator size="small" color={KarateColors.primary} />
      </View>
    );
  }

  return (
    <View style={styles.box}>
      <View style={styles.head}>
        <Icon name="ribbon" size={14} color={KarateColors.primary} />
        <Text style={styles.title}>Histórico de faixas</Text>
        <View style={{ flex: 1 }} />
        {editingId !== "new" && !schemaPending && (
          <TouchableOpacity onPress={() => setEditingId("new")} style={styles.addBtn} accessibilityRole="button">
            <Icon name="plus" size={13} color={KarateColors.primary} />
            <Text style={styles.addTxt}>Registrar exame antigo</Text>
          </TouchableOpacity>
        )}
      </View>

      {editingId === "new" && (
        <PastExamEditor
          federationId={federationId}
          studentId={studentId}
          ladder={ladder}
          onCancel={() => setEditingId(null)}
          onDone={(beltChanged) => { setEditingId(null); load(); if (beltChanged) onChanged?.(); }}
        />
      )}

      {items.length === 0 && editingId !== "new" && (
        <Text style={styles.empty}>
          Nenhum exame registrado. Lance aqui os exames feitos antes do Aura; os exames novos entram sozinhos.
        </Text>
      )}

      {items.map((it) => (
        <View key={`${it.kind}-${it.id}`}>
          <View style={styles.row}>
            <View style={{ flex: 1, gap: 4 }}>
              <View style={styles.chips}>
                <BeltChip label={it.to_belt?.label ?? null} />
                <View style={styles.tag}>
                  <Text style={styles.tagTxt}>{it.kind === "exam" ? "Exame no Aura" : "Histórico"}</Text>
                </View>
                {it.result === "failed" && (
                  <View style={[styles.tag, styles.tagBad]}>
                    <Text style={[styles.tagTxt, { color: KarateColors.danger }]}>Reprovado</Text>
                  </View>
                )}
              </View>
              <Text style={styles.meta}>
                {fmtDataCurta(it.date)}{it.kind === "exam" && it.title ? ` · ${it.title}` : it.kind === "past" ? " · Registro histórico" : ""}
              </Text>
            </View>
            {busyId === it.id ? (
              <ActivityIndicator size="small" color={KarateColors.ink3} />
            ) : (
              <View style={styles.acts}>
                <TouchableOpacity
                  style={styles.iconBtn}
                  onPress={() => (it.kind === "exam" ? it.exam_id && onOpenExam?.(it.exam_id) : setEditingId(it.id))}
                  accessibilityRole="button"
                  accessibilityLabel={`Editar ${it.to_belt?.label || "exame"} de ${fmtDataCurta(it.date)}`}
                >
                  <Icon name="edit" size={15} color={KarateColors.ink2} />
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.iconBtn, styles.iconBtnDanger]}
                  onPress={() => remove(it)}
                  accessibilityRole="button"
                  accessibilityLabel={`Excluir ${it.to_belt?.label || "exame"} de ${fmtDataCurta(it.date)}`}
                >
                  <Icon name="trash" size={15} color={KarateColors.danger} />
                </TouchableOpacity>
              </View>
            )}
          </View>
          {editingId === it.id && it.kind === "past" && (
            <PastExamEditor
              federationId={federationId}
              studentId={studentId}
              ladder={ladder}
              item={it}
              onCancel={() => setEditingId(null)}
              onDone={(beltChanged) => { setEditingId(null); load(); if (beltChanged) onChanged?.(); }}
            />
          )}
        </View>
      ))}
    </View>
  );
}

function PastExamEditor({
  federationId, studentId, ladder, item, onCancel, onDone,
}: {
  federationId: string;
  studentId: string;
  ladder: BeltLadderStep[];
  item?: StudentBeltExamItem;
  onCancel: () => void;
  onDone: (beltChanged: boolean) => void;
}) {
  const [dateBR, setDateBR] = useState(item?.date ? isoToBR(item.date) : "");
  const [step, setStep] = useState<{ level: string; kyu: number | null; dan: number | null } | null>(
    item?.to_belt ? { level: item.to_belt.level, kyu: item.to_belt.kyu, dan: item.to_belt.dan } : null
  );
  const [asCurrent, setAsCurrent] = useState(false);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const steps = useMemo(() => ladder.filter((s) => s.level !== "preta" || (s.dan != null && s.dan <= 10)), [ladder]);

  const save = async () => {
    const iso = brToISO(dateBR);
    if (!iso) { setErr("Data inválida — use DD/MM/AAAA."); return; }
    if (!step) { setErr("Escolha a faixa."); return; }
    const payload: PastExamPayload = {
      exam_date: iso,
      to_belt_level: step.level,
      to_belt_kyu: step.kyu,
      to_belt_dan: step.dan,
    };
    if (!item) payload.result = "approved";
    if (asCurrent) payload.update_current_belt = true;
    setSaving(true);
    setErr(null);
    try {
      if (item) await karateDojoBeltExamApi.updatePastExam(federationId, studentId, item.id, payload);
      else await karateDojoBeltExamApi.createPastExam(federationId, studentId, payload);
      toast.success(item ? "Exame atualizado." : "Exame registrado no histórico.");
      onDone(asCurrent);
    } catch (e: any) {
      setErr(mapGraduacaoError(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.editor}>
      <Text style={styles.editorTitle}>{item ? "Editar exame" : "Registrar exame antigo"}</Text>
      <Text style={styles.fieldLbl}>Data do exame</Text>
      <TextInput
        style={styles.input}
        value={dateBR}
        onChangeText={(v) => setDateBR(maskDateBR(v))}
        placeholder="DD/MM/AAAA"
        keyboardType="number-pad"
        maxLength={10}
        placeholderTextColor={KarateColors.ink4}
      />
      <Text style={styles.fieldLbl}>Faixa</Text>
      <View style={styles.ladder}>
        {steps.map((s) => {
          const on = !!step && step.level === s.level && step.kyu === s.kyu && step.dan === s.dan;
          const b = beltColors(s.label);
          return (
            <Pressable
              key={`${s.level}-${s.kyu ?? ""}-${s.dan ?? ""}`}
              onPress={() => setStep({ level: s.level, kyu: s.kyu, dan: s.dan })}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              style={[styles.step, on && styles.stepOn]}
            >
              <View style={[styles.stepDot, { backgroundColor: b.color }]} />
              <Text style={[styles.stepTxt, on && styles.stepTxtOn]}>{s.label}</Text>
            </Pressable>
          );
        })}
      </View>
      <Pressable
        onPress={() => setAsCurrent((v) => !v)}
        style={styles.checkRow}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: asCurrent }}
      >
        <View style={[styles.checkbox, asCurrent && styles.checkboxOn]}>
          {asCurrent && <Icon name="check" size={11} color="#fff" />}
        </View>
        <Text style={styles.checkTxt}>Usar como faixa atual do aluno</Text>
      </Pressable>
      {!!err && <Text style={styles.err}>{err}</Text>}
      <View style={styles.btnRow}>
        <KarateButton label="Cancelar" variant="ghost" size="sm" onPress={onCancel} />
        <KarateButton label="Salvar" variant="sumi" size="sm" loading={saving} onPress={save} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 8, borderWidth: 1, borderColor: KarateColors.border, borderRadius: KarateRadius.md, padding: 12, backgroundColor: KarateColors.surface, marginTop: 4 } as ViewStyle,
  head: { flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" } as ViewStyle,
  title: { fontSize: 12, fontWeight: "800", color: KarateColors.ink2 } as TextStyle,
  addBtn: { flexDirection: "row", alignItems: "center", gap: 4, paddingVertical: 6, paddingHorizontal: 4, minHeight: 36 } as ViewStyle,
  addTxt: { fontSize: 12.5, fontWeight: "700", color: KarateColors.primary } as TextStyle,
  empty: { fontSize: 12, color: KarateColors.ink3, lineHeight: 17 } as TextStyle,
  row: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8, paddingLeft: 10, borderLeftWidth: 2, borderLeftColor: KarateColors.border2 } as ViewStyle,
  chips: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 6 } as ViewStyle,
  belt: { borderRadius: 6, paddingVertical: 3, paddingHorizontal: 10 } as ViewStyle,
  beltTxt: { fontSize: 12.5, fontWeight: "800" } as TextStyle,
  tag: { borderRadius: 999, borderWidth: 1, borderColor: KarateColors.border, paddingVertical: 1, paddingHorizontal: 7, backgroundColor: KarateColors.bg2 } as ViewStyle,
  tagBad: { borderColor: KarateColors.danger, backgroundColor: KarateColors.dangerSoft } as ViewStyle,
  tagTxt: { fontSize: 10.5, fontWeight: "700", color: KarateColors.ink3 } as TextStyle,
  meta: { fontSize: 11.5, color: KarateColors.ink3 } as TextStyle,
  acts: { flexDirection: "row", gap: 6 } as ViewStyle,
  iconBtn: { width: 38, height: 38, borderRadius: KarateRadius.sm, borderWidth: 1, borderColor: KarateColors.border, alignItems: "center", justifyContent: "center", backgroundColor: KarateColors.surface } as ViewStyle,
  iconBtnDanger: { borderColor: KarateColors.danger, backgroundColor: KarateColors.dangerSoft } as ViewStyle,
  editor: { gap: 8, borderWidth: 1, borderColor: KarateColors.border2, borderRadius: KarateRadius.sm, padding: 10, backgroundColor: KarateColors.bg2, marginTop: 4 } as ViewStyle,
  editorTitle: { fontSize: 12.5, fontWeight: "800", color: KarateColors.ink2 } as TextStyle,
  fieldLbl: { fontSize: 11, fontWeight: "700", color: KarateColors.ink3 } as TextStyle,
  input: { borderWidth: 1, borderColor: KarateColors.border, borderRadius: KarateRadius.sm, paddingHorizontal: 10, paddingVertical: 8, fontSize: 14, color: KarateColors.ink, backgroundColor: KarateColors.surface, maxWidth: 180 } as TextStyle,
  ladder: { flexDirection: "row", flexWrap: "wrap", gap: 6 } as ViewStyle,
  step: { flexDirection: "row", alignItems: "center", gap: 5, borderWidth: 1, borderColor: KarateColors.border, borderRadius: 999, paddingVertical: 6, paddingHorizontal: 10, backgroundColor: KarateColors.surface } as ViewStyle,
  stepOn: { borderColor: KarateColors.primary, backgroundColor: KarateColors.primarySoft } as ViewStyle,
  stepDot: { width: 10, height: 10, borderRadius: 5, borderWidth: 1, borderColor: "rgba(43,38,32,0.2)" } as ViewStyle,
  stepTxt: { fontSize: 12, fontWeight: "600", color: KarateColors.ink2 } as TextStyle,
  stepTxtOn: { color: KarateColors.primary, fontWeight: "800" } as TextStyle,
  checkRow: { flexDirection: "row", alignItems: "center", gap: 8, alignSelf: "flex-start", paddingVertical: 4 } as ViewStyle,
  checkbox: { width: 18, height: 18, borderRadius: 5, borderWidth: 1.5, borderColor: KarateColors.border2, alignItems: "center", justifyContent: "center" } as ViewStyle,
  checkboxOn: { backgroundColor: KarateColors.primary, borderColor: KarateColors.primary } as ViewStyle,
  checkTxt: { fontSize: 12.5, color: KarateColors.ink, fontWeight: "600" } as TextStyle,
  err: { fontSize: 11.5, color: KarateColors.danger, fontWeight: "600" } as TextStyle,
  btnRow: { flexDirection: "row", alignItems: "center", gap: 8, justifyContent: "flex-end" } as ViewStyle,
});
