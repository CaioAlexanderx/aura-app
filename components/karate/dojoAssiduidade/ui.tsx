// ============================================================
// #1496 — átomos visuais da assiduidade (chip, barra de %, pílula)
// Barras são Views com largura em % (sem lib de gráfico). Tudo tocável
// sem hover (touch-first).
// ============================================================
import React from "react";
import { View, Text, TouchableOpacity, StyleSheet, ViewStyle, TextStyle } from "react-native";
import { KarateColors, KarateFonts, KarateRadius } from "@/constants/karateTheme";
import { fmtPct, pctColor, pctSoft } from "./helpers";

export function Chip({ label, on, onPress, accessibilityLabel }: {
  label: string; on: boolean; onPress: () => void; accessibilityLabel?: string;
}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      style={[s.chip, on && s.chipOn]}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      accessibilityLabel={accessibilityLabel ?? label}
    >
      <Text style={[s.chipTxt, on && s.chipTxtOn]}>{label}</Text>
    </TouchableOpacity>
  );
}

export function PctBar({ pct, lowPct = 60 }: { pct: number | null; lowPct?: number }) {
  const w = pct == null ? 0 : Math.max(0, Math.min(100, pct));
  return (
    <View style={s.track}>
      <View style={[s.fill, { width: `${w}%` as any, backgroundColor: pctColor(pct, lowPct) }]} />
      <View style={[s.lim, { left: `${lowPct}%` as any }]} />
    </View>
  );
}

export function PctPill({ pct, lowPct = 60, text }: { pct: number | null; lowPct?: number; text?: string }) {
  return (
    <View style={[s.pill, { backgroundColor: pctSoft(pct, lowPct) }]}>
      <Text style={[s.pillTxt, { color: pctColor(pct, lowPct) }]}>{text ?? fmtPct(pct)}</Text>
    </View>
  );
}

export function BarRow({ title, sub, pct, lowPct, onPress, selected, accessibilityLabel }: {
  title: string; sub?: string; pct: number | null; lowPct?: number;
  /** #1527: linha tocável (ex.: faixa filtra a lista); sem hover, touch-first. */
  onPress?: () => void; selected?: boolean; accessibilityLabel?: string;
}) {
  const body = (
    <>
      <View style={s.rowName}>
        <Text style={[s.rowTitle, selected && s.rowTitleOn]} numberOfLines={1}>{title}</Text>
        {!!sub && <Text style={s.rowSub} numberOfLines={1}>{sub}</Text>}
      </View>
      <View style={{ flex: 1 }}><PctBar pct={pct} lowPct={lowPct} /></View>
      <Text style={s.rowVal}>{fmtPct(pct)}</Text>
    </>
  );
  if (!onPress) return <View style={s.row}>{body}</View>;
  return (
    <TouchableOpacity
      onPress={onPress}
      style={[s.row, s.rowTap, selected && s.rowOn]}
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      accessibilityLabel={accessibilityLabel ?? title}
    >
      {body}
    </TouchableOpacity>
  );
}

export const assStyles = StyleSheet.create({
  card: {
    backgroundColor: KarateColors.surface,
    borderRadius: KarateRadius.md,
    borderWidth: 1,
    borderColor: KarateColors.border,
    padding: 14,
    gap: 10,
  } as ViewStyle,
  h2: { fontSize: 17, fontFamily: KarateFonts.heading, color: KarateColors.ink } as TextStyle,
  sub: { fontSize: 12.5, color: KarateColors.ink3, lineHeight: 17 } as TextStyle,
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 } as ViewStyle,
});

const s = StyleSheet.create({
  chip: {
    minHeight: 36, paddingHorizontal: 13, justifyContent: "center",
    borderRadius: KarateRadius.pill, borderWidth: 1, borderColor: KarateColors.border2,
    backgroundColor: KarateColors.surface,
  } as ViewStyle,
  chipOn: { backgroundColor: KarateColors.ink, borderColor: KarateColors.ink } as ViewStyle,
  chipTxt: { fontSize: 13, color: KarateColors.ink } as TextStyle,
  chipTxtOn: { color: KarateColors.bg, fontWeight: "700" } as TextStyle,
  track: { height: 10, borderRadius: 5, backgroundColor: KarateColors.bg2, overflow: "hidden", position: "relative" } as ViewStyle,
  fill: { height: 10, borderRadius: 5 } as ViewStyle,
  lim: { position: "absolute", top: 0, bottom: 0, width: 2, backgroundColor: KarateColors.ink4 } as ViewStyle,
  pill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: KarateRadius.pill, alignSelf: "flex-start" } as ViewStyle,
  pillTxt: { fontSize: 12, fontWeight: "700", fontFamily: KarateFonts.mono } as TextStyle,
  row: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 4 } as ViewStyle,
  rowName: { width: 112 } as ViewStyle,
  rowTap: { minHeight: 44, paddingHorizontal: 6, marginHorizontal: -6, borderRadius: KarateRadius.sm } as ViewStyle,
  rowOn: { backgroundColor: KarateColors.bg2 } as ViewStyle,
  rowTitle: { fontSize: 13.5, color: KarateColors.ink } as TextStyle,
  rowTitleOn: { fontWeight: "700" } as TextStyle,
  rowSub: { fontSize: 11.5, color: KarateColors.ink3 } as TextStyle,
  rowVal: { width: 44, textAlign: "right", fontSize: 13.5, fontWeight: "700", color: KarateColors.ink, fontFamily: KarateFonts.mono } as TextStyle,
});
