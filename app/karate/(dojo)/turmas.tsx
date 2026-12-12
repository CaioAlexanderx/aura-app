// ============================================================
// Aura Karatê (dojô) — Turmas (F4: CRUD, matrícula, chamada, check-in QR)
//
// Header + (quando ligado) painel de check-in por QR no topo + lista de
// turmas (cards). O toggle de QR mora em Configurações — aqui só lemos
// o estado (GET /classes/settings) pra decidir se o painel aparece.
// Falha ao ler settings não bloqueia a tela: painel simplesmente some
// (mesmo racional do card Mensalidades no painel — degrade silencioso).
// ============================================================
import React, { useCallback, useEffect, useState } from "react";
import { View, ScrollView, StyleSheet, ViewStyle } from "react-native";
import { KarateColors } from "@/constants/karateTheme";
import { DojoPageHeader } from "@/components/karate/DojoPageHeader";
import { useKarateDojo } from "@/contexts/KarateDojo";
import { useKarateFederation } from "@/contexts/KarateFederation";
import { karateDojoClassesApi } from "@/services/karateDojoClassesApi";
import { TurmasList } from "@/components/karate/dojoTurmas/TurmasList";
import { QrCheckinPanel } from "@/components/karate/dojoTurmas/QrCheckinPanel";

export default function DojoTurmas() {
  const { dojoName } = useKarateDojo();
  const { federationId } = useKarateFederation();
  const [qrEnabled, setQrEnabled] = useState(false);

  const loadSettings = useCallback(async () => {
    if (!federationId) return;
    try {
      const cfg = await karateDojoClassesApi.getSettings(federationId);
      setQrEnabled(!!cfg.qr_checkin_enabled);
    } catch {
      setQrEnabled(false);
    }
  }, [federationId]);

  useEffect(() => { loadSettings(); }, [loadSettings]);

  if (!federationId) return null;

  return (
    <View style={styles.page}>
      {/* #1520: cabeçalho padrão, fora da rolagem como em Alunos/Mensalidades (no celular fica compacto, sem o texto longo). */}
      <DojoPageHeader
        eyebrow={dojoName}
        title="Turmas"
        lead="Organize as turmas do seu dojô, matricule alunos e registre a chamada de cada aula."
      />

      <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
        {qrEnabled && <QrCheckinPanel federationId={federationId} />}

        <TurmasList federationId={federationId} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: KarateColors.bg } as ViewStyle,
  scroll: { flex: 1 } as ViewStyle,
  content: { padding: 16, gap: 14, paddingBottom: 40 } as ViewStyle,
});
