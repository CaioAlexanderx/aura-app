// ============================================================
// #1496 — Assiduidade na ficha do aluno
//
// Lê `assiduidade` do attendance-summary (mesma chamada da seção de
// Presenças — sem request extra). Janelas 30 dias / 3 / 6 / 12 meses,
// % geral + % por turma e evolução mês a mês (12 meses) com a linha do
// limite do alerta. Backend antigo (sem o campo) → não renderiza nada.
// ============================================================
import React, { useState } from "react";
import { View, Text, StyleSheet, ViewStyle, TextStyle } from "react-native";
import { KarateColors, KarateFonts } from "@/constants/karateTheme";
import type { DojoStudentAssiduidade, DojoAssiduidadeWindowKey } from "@/services/karateDojoClassesApi";
import { fmtDateBR } from "@/components/karate/dojoMensalidades/helpers";
import { PERIODOS, fmtPct, pctColor, mesCurto, motivoAlerta } from "./helpers";
import { Chip, BarRow, PctPill, assStyles } from "./ui";

const BAR_H = 72;

export function AlunoAssiduidadeCard({ data }: { data: DojoStudentAssiduidade }) {
  const [win, setWin] = useState<DojoAssiduidadeWindowKey>("30d");
  const low = data.thresholds?.low_pct ?? 60;
  const w = data.windows?.[win];
  if (!w) return null;
  const streakAlert = data.thresholds?.absence_streak ?? 3;

  return (
    <View style={styles.box}>
      <Text style={styles.title}>Assiduidade</Text>
      <View style={assStyles.chips}>
        {PERIODOS.map((p) => (
          <Chip key={p.key} label={p.label} on={win === p.key} onPress={() => setWin(p.key)} />
        ))}
      </View>

      <View style={styles.bigRow}>
        <Text style={[styles.big, { color: pctColor(w.pct, low) }]}>{fmtPct(w.pct)}</Text>
        <Text style={[assStyles.sub, { flex: 1 }]}>
          {w.marked > 0
            ? `${w.present} presença${w.present === 1 ? "" : "s"} em ${w.marked} aula${w.marked === 1 ? "" : "s"} marcada${w.marked === 1 ? "" : "s"}${w.by_class.length > 1 ? " · todas as turmas" : ""}`
            : "Nenhuma presença ou falta marcada neste período."}
        </Text>
      </View>

      {w.by_class.length > 1 && w.by_class.map((c) => (
        <BarRow
          key={c.class_id}
          title={c.class_name ?? "Turma"}
          sub={`${c.present} de ${c.marked}${c.enrolled ? "" : " · sem matrícula"}`}
          pct={c.pct}
          lowPct={low}
        />
      ))}

      {(data.alert || data.absence_streak > 0) && (
        <View style={styles.alertRow}>
          <PctPill
            pct={data.alert ? 0 : low}
            lowPct={low}
            text={data.alert ? "Em alerta" : `${data.absence_streak} falta${data.absence_streak === 1 ? "" : "s"} seguida${data.absence_streak === 1 ? "" : "s"}`}
          />
          <Text style={[assStyles.sub, { flex: 1 }]}>
            {data.alert
              ? motivoAlerta(data, low) || "Baixa frequência"
              : `Alerta a partir de ${streakAlert}.`}
            {data.last_present_date ? ` · última presença ${fmtDateBR(data.last_present_date)}` : ""}
          </Text>
        </View>
      )}

      {data.monthly?.length > 0 && (
        <View>
          <View style={styles.months}>
            {data.monthly.map((m) => (
              <View key={m.month} style={styles.mcol} accessibilityLabel={`${mesCurto(m.month)}: ${fmtPct(m.pct)}`}>
                <Text style={[styles.mpct, { color: pctColor(m.pct, low) }]} numberOfLines={1}>
                  {m.pct == null ? "–" : Math.round(m.pct)}
                </Text>
                <View style={styles.mbox}>
                  <View style={[styles.lim, { bottom: (BAR_H * low) / 100 }]} />
                  <View
                    style={[
                      styles.mbar,
                      { height: m.pct == null ? 2 : Math.max(2, (BAR_H * m.pct) / 100), backgroundColor: m.pct == null ? KarateColors.ink4 : pctColor(m.pct, low) },
                    ]}
                  />
                </View>
                <Text style={styles.mlbl}>{mesCurto(m.month)}</Text>
              </View>
            ))}
          </View>
          <Text style={assStyles.sub}>% mês a mês, últimos 12 meses. Tracejado: limite do alerta ({low}%).</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 8, paddingBottom: 10, marginBottom: 4, borderBottomWidth: 1, borderBottomColor: KarateColors.border } as ViewStyle,
  title: { fontSize: 13, fontWeight: "700", color: KarateColors.ink } as TextStyle,
  bigRow: { flexDirection: "row", alignItems: "center", gap: 12 } as ViewStyle,
  big: { fontSize: 38, fontFamily: KarateFonts.heading } as TextStyle,
  alertRow: { flexDirection: "row", alignItems: "center", gap: 8 } as ViewStyle,
  months: { flexDirection: "row", alignItems: "flex-end", marginTop: 6 } as ViewStyle,
  mcol: { flex: 1, alignItems: "center", gap: 3 } as ViewStyle,
  mpct: { fontSize: 10.5, fontWeight: "700", fontFamily: KarateFonts.mono } as TextStyle,
  mbox: { height: BAR_H, width: "100%", justifyContent: "flex-end", alignItems: "center", position: "relative" } as ViewStyle,
  mbar: { width: "62%", maxWidth: 22, borderTopLeftRadius: 4, borderTopRightRadius: 4 } as ViewStyle,
  lim: { position: "absolute", left: 0, right: 0, borderTopWidth: 1, borderStyle: "dashed", borderColor: KarateColors.ink3, zIndex: 1 } as ViewStyle,
  mlbl: { fontSize: 10.5, color: KarateColors.ink3 } as TextStyle,
});
