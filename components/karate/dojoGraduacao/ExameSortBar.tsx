// ============================================================
// ExameSortBar — "Ordenar por" dos alunos de um exame (pedido do Caio,
// 08/12/2026): Nome (A→Z) ou Faixa crescente (Branca, Amarela… Preta).
// Tocar no chip ativo inverte o sentido. Mesma escala e mesmo visual da
// lista de alunos (#1482: ordenarAlunos / alunosSortLabel).
// ============================================================
import React from "react";
import { View, Text, TouchableOpacity, StyleSheet, ViewStyle, TextStyle } from "react-native";
import { KarateColors } from "@/constants/karateTheme";
import { AlunosSort, alunosSortLabel, ordenarAlunos } from "@/components/karate/dojoAlunos/helpers";

export type ExameSort = AlunosSort & { key: "name" | "belt" };
/** Exame começa pela faixa mais baixa (ordem em que a banca chama). */
export const EXAME_SORT_DEFAULT: ExameSort = { key: "belt", dir: "asc" };

const CHIPS: { key: ExameSort["key"]; label: string }[] = [
  { key: "name", label: "Nome" },
  { key: "belt", label: "Faixa" },
];

/** Ordena ids pelo nome/faixa (faixa sem dado vai pro fim). */
export function ordenarIdsDoExame(
  items: { id: string; full_name: string; belt_label: string | null }[],
  sort: ExameSort
): string[] {
  return ordenarAlunos(items.map((i) => ({ ...i, belt_order: null, birth_date: null })), sort).map((i) => i.id);
}

export function ExameSortBar({ sort, onChange }: { sort: ExameSort; onChange: (s: ExameSort) => void }) {
  return (
    <View style={styles.bar}>
      <Text style={styles.lbl}>Ordenar por</Text>
      {CHIPS.map((c) => {
        const on = sort.key === c.key;
        const label = on ? alunosSortLabel(sort) : c.label;
        return (
          <TouchableOpacity
            key={c.key}
            style={[styles.chip, on && styles.chipOn]}
            onPress={() => onChange(on ? { key: c.key, dir: sort.dir === "asc" ? "desc" : "asc" } : { key: c.key, dir: "asc" })}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            accessibilityLabel={on ? `Ordenado por ${label}. Toque para inverter.` : `Ordenar por ${c.label}`}
          >
            <Text style={[styles.chipTxt, on && styles.chipTxtOn]}>{on ? `⇅ ${label}` : label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 10 } as ViewStyle,
  lbl: { fontSize: 11, fontWeight: "700", color: KarateColors.ink4, textTransform: "uppercase", letterSpacing: 0.4 } as TextStyle,
  chip: { paddingVertical: 6, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: KarateColors.border, backgroundColor: KarateColors.surface, minHeight: 32, justifyContent: "center" } as ViewStyle,
  chipOn: { backgroundColor: KarateColors.primarySoft, borderColor: KarateColors.primaryLine } as ViewStyle,
  chipTxt: { fontSize: 12, fontWeight: "600", color: KarateColors.ink3 } as TextStyle,
  chipTxtOn: { color: KarateColors.primary, fontWeight: "700" } as TextStyle,
});
