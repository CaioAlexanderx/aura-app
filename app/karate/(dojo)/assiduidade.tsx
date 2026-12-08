// ============================================================
// Aura Karatê (dojô) — Assiduidade (#1496)
//
// % de presença por aluno e por turma no período, com alerta de baixa
// frequência. Só leitura (nenhum gate de plano — GET nunca bloqueia).
// Conteúdo em components/karate/dojoAssiduidade/AssiduidadeView.tsx.
// ============================================================
import React from "react";
import { View, Text, ScrollView, StyleSheet, ViewStyle, TextStyle } from "react-native";
import { KarateFonts, KarateColors } from "@/constants/karateTheme";
import { useKarateDojo } from "@/contexts/KarateDojo";
import { useKarateFederation } from "@/contexts/KarateFederation";
import { AssiduidadeView } from "@/components/karate/dojoAssiduidade/AssiduidadeView";

export default function DojoAssiduidade() {
  const { dojoName } = useKarateDojo();
  const { federationId } = useKarateFederation();
  if (!federationId) return null;

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
      <View>
        <Text style={styles.eyebrow}>{dojoName}</Text>
        <Text style={styles.title}>Assiduidade</Text>
        <Text style={styles.lead}>Quem está treinando e quem está sumindo, por aluno e por turma. Quem precisa de atenção aparece primeiro.</Text>
      </View>
      <AssiduidadeView federationId={federationId} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: KarateColors.bg } as ViewStyle,
  content: { padding: 16, gap: 14, paddingBottom: 40 } as ViewStyle,
  eyebrow: { fontSize: 11, fontWeight: "700", letterSpacing: 0.5, color: KarateColors.ink3, fontFamily: KarateFonts.mono } as TextStyle,
  title: { fontSize: 24, fontFamily: KarateFonts.heading, fontWeight: "400", color: KarateColors.ink, marginTop: 2 } as TextStyle,
  lead: { fontSize: 13, color: KarateColors.ink3, marginTop: 4, lineHeight: 18, maxWidth: 460 } as TextStyle,
});
