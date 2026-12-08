// ============================================================
// GuardiansListField — VÁRIOS responsáveis por aluno (#1487)
//
// Pedido da Sensei (06/12/2026): em vez de campos "cel da mãe" / "cel do
// pai", poder cadastrar mais de um RESPONSÁVEL (mãe e pai, avó...), cada
// um com nome, parentesco e celular — e UM deles marcado como
// FINANCEIRO (quem paga; é quem recebe cobrança e lembrete).
//
// O backend já guarda a lista (vínculo N:N, migration 280): o FINANCEIRO
// é o vínculo `is_primary`, que espelha students.guardian_id. Trocar o
// financeiro também troca o pagador do plano ativo e das cobranças
// pendentes (aura-backend, syncSubscriptionPayer).
//
// Cada slot reaproveita o GuardianPicker (escolher existente / cadastrar
// / editar / remover) — nada de duplicar aquele formulário aqui.
// Controlado: o pai (AlunoFormModal) guarda `slots` e `financialId`.
// ============================================================
import React from "react";
import { View, Text, TouchableOpacity, StyleSheet, ViewStyle, TextStyle } from "react-native";
import { Icon } from "@/components/Icon";
import { KarateColors, KarateRadius } from "@/constants/karateTheme";
import { DojoStudentGuardianRef } from "@/services/karateDojoStudentsApi";
import { GuardianPicker } from "./GuardianPicker";

/** Mesmo teto do backend (MAX_GUARDIANS_PER_STUDENT). */
export const MAX_GUARDIANS = 4;

export interface GuardianSlot {
  key: string;
  value: DojoStudentGuardianRef | null;
}

let slotSeq = 0;
export function newGuardianSlot(value: DojoStudentGuardianRef | null = null): GuardianSlot {
  slotSeq += 1;
  return { key: `gs${slotSeq}`, value };
}

/** Slots iniciais a partir do aluno (lista nova ou só o responsável legado). */
export function slotsFromStudent(
  guardians: DojoStudentGuardianRef[] | undefined,
  legacy: DojoStudentGuardianRef | null | undefined,
): { slots: GuardianSlot[]; financialId: string | null } {
  const list = Array.isArray(guardians) && guardians.length ? guardians : legacy ? [legacy] : [];
  if (!list.length) return { slots: [newGuardianSlot()], financialId: null };
  const fin = list.find((g) => g.is_primary) ?? (legacy && list.find((g) => g.id === legacy.id)) ?? list[0];
  return { slots: list.map((g) => newGuardianSlot(g)), financialId: fin?.id ?? null };
}

/** Responsáveis preenchidos, sem repetir a mesma pessoa. */
export function filledGuardians(slots: GuardianSlot[]): DojoStudentGuardianRef[] {
  const seen = new Set<string>();
  const out: DojoStudentGuardianRef[] = [];
  for (const s of slots) {
    if (s.value && !seen.has(s.value.id)) {
      seen.add(s.value.id);
      out.push(s.value);
    }
  }
  return out;
}

/** O financeiro efetivo: o marcado, ou o primeiro preenchido. */
export function financialOf(slots: GuardianSlot[], financialId: string | null): DojoStudentGuardianRef | null {
  const list = filledGuardians(slots);
  return list.find((g) => g.id === financialId) ?? list[0] ?? null;
}

/**
 * #1505 — tira um responsável EXCLUÍDO do dojô de todos os slots do aluno.
 * null = ele não estava em nenhum slot (nada muda). O financeiro passa ao
 * próximo preenchido, igual ao backend.
 */
export function slotsWithoutGuardian(
  slots: GuardianSlot[],
  financialId: string | null,
  guardianId: string,
): { slots: GuardianSlot[]; financialId: string | null } | null {
  if (!slots.some((s) => s.value?.id === guardianId)) return null;
  const kept = slots.filter((s) => s.value && s.value.id !== guardianId);
  const next = kept.length ? kept : [newGuardianSlot()];
  const fin = financialId === guardianId ? (filledGuardians(next)[0]?.id ?? null) : financialId;
  return { slots: next, financialId: fin };
}

interface Props {
  federationId: string;
  slots: GuardianSlot[];
  financialId: string | null;
  onChange: (slots: GuardianSlot[], financialId: string | null) => void;
  errorText?: string | null;
}

export function GuardiansListField({ federationId, slots, financialId, onChange, errorText }: Props) {
  const filled = filledGuardians(slots);
  const effectiveFinancial = financialOf(slots, financialId);
  const canAdd = slots.length < MAX_GUARDIANS;

  const setSlot = (key: string, value: DojoStudentGuardianRef | null) => {
    const prev = slots.find((s) => s.key === key)?.value ?? null;
    const next = slots.map((s) => (s.key === key ? { ...s, value } : s));
    // Se o slot financeiro trocou de pessoa, o financeiro segue o slot.
    let fin = financialId;
    if (prev && prev.id === financialId) fin = value?.id ?? null;
    if (!fin && value && !filledGuardians(slots).length) fin = value.id;
    onChange(next, fin);
  };

  // #1505 — responsável EXCLUÍDO do dojô (no seletor de qualquer slot):
  // some de todos os slots deste aluno; o financeiro passa ao próximo.
  const onGuardianDeleted = (guardianId: string) => {
    const r = slotsWithoutGuardian(slots, financialId, guardianId);
    if (r) onChange(r.slots, r.financialId);
  };

  const removeSlot = (key: string) => {
    const removed = slots.find((s) => s.key === key)?.value ?? null;
    let next = slots.filter((s) => s.key !== key);
    if (!next.length) next = [newGuardianSlot()];
    const fin = removed && removed.id === financialId ? (filledGuardians(next)[0]?.id ?? null) : financialId;
    onChange(next, fin);
  };

  return (
    <View style={{ gap: 10 }}>
      {slots.map((slot, i) => {
        const isFin = !!slot.value && effectiveFinancial?.id === slot.value.id;
        return (
          <View key={slot.key} style={[styles.slot, isFin && styles.slotFin]}>
            <View style={styles.slotHead}>
              <Text style={styles.slotTitle}>Responsável {i + 1}</Text>
              <View style={{ flex: 1 }} />
              {!!slot.value && filled.length > 1 && (
                <TouchableOpacity
                  style={[styles.finChip, isFin && styles.finChipOn]}
                  onPress={() => onChange(slots, slot.value!.id)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: isFin }}
                  accessibilityLabel={`Marcar ${slot.value.full_name ?? "responsável"} como responsável financeiro`}
                >
                  <Text style={[styles.finChipTxt, isFin && styles.finChipTxtOn]}>
                    {isFin ? "✓ Financeiro" : "Tornar financeiro"}
                  </Text>
                </TouchableOpacity>
              )}
              {!!slot.value && filled.length === 1 && isFin && (
                <View style={[styles.finChip, styles.finChipOn]}>
                  <Text style={[styles.finChipTxt, styles.finChipTxtOn]}>Financeiro</Text>
                </View>
              )}
              {slots.length > 1 && (
                <TouchableOpacity
                  onPress={() => removeSlot(slot.key)}
                  accessibilityRole="button"
                  accessibilityLabel={`Tirar o responsável ${i + 1} do aluno`}
                  style={styles.removeBtn}
                >
                  <Icon name="close" size={14} color={KarateColors.ink3} />
                </TouchableOpacity>
              )}
            </View>
            <GuardianPicker
              federationId={federationId}
              value={slot.value}
              onChange={(g) => setSlot(slot.key, g)}
              onDeleted={onGuardianDeleted}
            />
          </View>
        );
      })}

      {!!errorText && <Text style={styles.err}>{errorText}</Text>}

      {canAdd && filled.length > 0 && (
        <TouchableOpacity
          style={styles.addBtn}
          onPress={() => onChange([...slots, newGuardianSlot()], financialId)}
          accessibilityRole="button"
        >
          <Icon name="add" size={15} color={KarateColors.primary} />
          <Text style={styles.addBtnTxt}>Adicionar outro responsável</Text>
        </TouchableOpacity>
      )}

      {filled.length > 1 && (
        <Text style={styles.hint}>
          O financeiro é quem paga a mensalidade e recebe as cobranças e lembretes. Os outros ficam como contato.
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  slot: { gap: 8, borderWidth: 1, borderColor: KarateColors.border, borderRadius: KarateRadius.sm, padding: 10, backgroundColor: "#fff" } as ViewStyle,
  slotFin: { borderColor: KarateColors.primaryLine } as ViewStyle,
  slotHead: { flexDirection: "row", alignItems: "center", gap: 8 } as ViewStyle,
  slotTitle: { fontSize: 12, fontWeight: "700", color: KarateColors.ink2, textTransform: "uppercase", letterSpacing: 0.4 } as TextStyle,
  finChip: { paddingVertical: 5, paddingHorizontal: 10, borderRadius: 999, borderWidth: 1, borderColor: KarateColors.border, backgroundColor: KarateColors.surface } as ViewStyle,
  finChipOn: { backgroundColor: KarateColors.primarySoft, borderColor: KarateColors.primaryLine } as ViewStyle,
  finChipTxt: { fontSize: 11.5, fontWeight: "600", color: KarateColors.ink3 } as TextStyle,
  finChipTxtOn: { color: KarateColors.primary, fontWeight: "700" } as TextStyle,
  removeBtn: { padding: 4 } as ViewStyle,
  addBtn: { flexDirection: "row", alignItems: "center", gap: 7, paddingVertical: 6 } as ViewStyle,
  addBtnTxt: { fontSize: 13, fontWeight: "700", color: KarateColors.primary } as TextStyle,
  hint: { fontSize: 11.5, color: KarateColors.ink3 } as TextStyle,
  err: { fontSize: 11.5, color: KarateColors.danger, fontWeight: "600" } as TextStyle,
});
