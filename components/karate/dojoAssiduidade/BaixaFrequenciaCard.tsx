// ============================================================
// #1496 — Card "Baixa frequência" do Painel do dojô
//
// Busca a assiduidade dos últimos 30 dias e lista quem está em alerta
// (abaixo do limite de % ou com faltas seguidas). Falha/indisponível →
// o card some (mesmo degrade silencioso dos outros cards do Painel).
// O `cardStyle` vem do Painel pra manter o mesmo grid/visual.
// ============================================================
import React, { useEffect, useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet, ViewStyle, TextStyle, StyleProp } from "react-native";
import { Icon } from "@/components/Icon";
import { KarateColors, KarateFonts, KarateRadius } from "@/constants/karateTheme";
import { karateDojoClassesApi, DojoAttendanceStats } from "@/services/karateDojoClassesApi";
import { periodoRange, motivoAlerta } from "./helpers";
import { PctPill } from "./ui";

const VISIVEIS = 5;

export function BaixaFrequenciaCard({ federationId, onOpen, cardStyle }: {
  federationId: string;
  onOpen: () => void;
  cardStyle?: StyleProp<ViewStyle>;
}) {
  const [data, setData] = useState<DojoAttendanceStats | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    karateDojoClassesApi.getAttendanceStats(federationId, periodoRange("30d"))
      .then((r) => { if (alive) setData(r); })
      .catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [federationId]);

  if (failed || !data || data.schema_pending || !data.overall) return null;
  const low = data.thresholds?.low_pct ?? 60;
  const alertas = data.students.filter((s) => s.alert);
  const semDados = data.overall.marked === 0;

  return (
    <View style={cardStyle}>
      <View style={styles.head}>
        <Icon name="bar-chart" size={16} color={KarateColors.primary} />
        <Text style={styles.title}>Baixa frequência · últimos 30 dias</Text>
      </View>
      <View style={styles.bigRow}>
        <Text style={styles.bigNum}>{semDados ? "—" : alertas.length}</Text>
        <Text style={styles.bigSub}>{semDados ? "sem chamadas no período" : `aluno${alertas.length === 1 ? "" : "s"} em alerta`}</Text>
      </View>
      {alertas.length > 0 ? (
        <View style={{ gap: 6, marginTop: 4 }}>
          {alertas.slice(0, VISIVEIS).map((s) => (
            <View key={s.student_id} style={styles.row}>
              <View style={{ flex: 1 }}>
                <Text style={styles.nome} numberOfLines={1}>{s.full_name}</Text>
                <Text style={styles.sub} numberOfLines={1}>{motivoAlerta(s, low)}</Text>
              </View>
              <PctPill pct={s.pct} lowPct={low} />
            </View>
          ))}
          {alertas.length > VISIVEIS && <Text style={styles.more}>+{alertas.length - VISIVEIS} mais</Text>}
        </View>
      ) : !semDados ? (
        <Text style={styles.sub}>Ninguém com baixa frequência. Oss!</Text>
      ) : null}
      <TouchableOpacity style={styles.link} onPress={onOpen} accessibilityRole="link">
        <Text style={styles.linkTxt}>Ver assiduidade completa</Text>
        <Icon name="arrow-forward" size={13} color={KarateColors.primary} />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: 8 } as ViewStyle,
  title: { fontSize: 14, fontWeight: "600", color: KarateColors.ink } as TextStyle,
  bigRow: { flexDirection: "row", alignItems: "baseline", gap: 8 } as ViewStyle,
  bigNum: { fontSize: 28, color: KarateColors.ink, fontFamily: KarateFonts.mono } as TextStyle,
  bigSub: { fontSize: 12, color: KarateColors.ink3 } as TextStyle,
  row: { flexDirection: "row", alignItems: "center", gap: 10 } as ViewStyle,
  nome: { fontSize: 12.5, fontWeight: "600", color: KarateColors.ink } as TextStyle,
  sub: { fontSize: 11.5, color: KarateColors.ink3 } as TextStyle,
  more: { fontSize: 11, fontWeight: "600", color: KarateColors.ink3, marginTop: 2 } as TextStyle,
  link: { flexDirection: "row", alignItems: "center", gap: 5, alignSelf: "flex-start", minHeight: 36, borderRadius: KarateRadius.sm } as ViewStyle,
  linkTxt: { fontSize: 12.5, fontWeight: "700", color: KarateColors.primary } as TextStyle,
});
