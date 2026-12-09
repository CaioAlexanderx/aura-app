// ============================================================
// Aura Karatê (dojô) — Alunos (F2 + F11.3)
//
// Três abas internas:
//   • "Meus alunos"       — registro PRÓPRIO do dojô (CRUD + responsáveis +
//                           importação; Aura-backend PR #403 / migration 242)
//   • "Na federação"      — praticantes FEDERADOS (read-only, F1) — o
//                           conteúdo da antiga praticantes.tsx, movido para
//                           components/karate/dojoAlunos/FederadosTab
//   • "Conferir alunos da federação" — F11.3 (migration 276): o sensei marca quem do
//                           plantel HERDADO do registro federativo treina de
//                           fato com ele. É a MESMA lista da aba "Na
//                           federação", que hoje é só leitura — por isso a
//                           revisão mora aqui ao lado, e não numa seção nova
//                           do menu: é a mesma pergunta ("quem é meu aluno?")
//                           sobre o mesmo conjunto de pessoas.
//
// ⚠️ A revisão NÃO inativa ninguém — ela gera AVISOS para a federação
// decidir (ver RevisaoPlantelTab e ConcluirRevisaoModal). O badge da aba
// conta quem ainda está SEM MARCAÇÃO, nunca "quem será removido".
//
// A rota antiga /karate/(dojo)/praticantes virou redirect fino pra cá.
// Abre em "Meus alunos": é o dado que o dojô controla.
// ============================================================
import React, { useCallback, useEffect, useState } from "react";
import { View, StyleSheet, ViewStyle } from "react-native";
import { KarateColors } from "@/constants/karateTheme";
import { DojoPageHeader } from "@/components/karate/DojoPageHeader";
import { useKarateDojo } from "@/contexts/KarateDojo";
import { useKarateFederation } from "@/contexts/KarateFederation";
import { MeusAlunosTab } from "@/components/karate/dojoAlunos/MeusAlunosTab";
import { FederadosTab } from "@/components/karate/dojoAlunos/FederadosTab";
import { RevisaoPlantelTab } from "@/components/karate/dojoAlunos/RevisaoPlantelTab";
import { karateDojoRosterReviewApi, RosterSummary } from "@/services/karateDojoRosterReviewApi";

type TabKey = "meus" | "federacao" | "revisao";

const TABS: [TabKey, string][] = [
  ["meus", "Meus alunos"],
  ["federacao", "Na federação"],
  ["revisao", "Conferir alunos da federação"],
];

export default function DojoAlunos() {
  const { dojoName } = useKarateDojo();
  const { federationId } = useKarateFederation();
  const [tab, setTab] = useState<TabKey>("meus");

  // Badge da aba: quantos praticantes herdados ainda estão SEM MARCAÇÃO.
  // Chamada leve e independente (GET de estado não cria revisão nenhuma);
  // falhar aqui só esconde o badge — nunca atrapalha as outras abas.
  const [pendentes, setPendentes] = useState<number | null>(null);

  useEffect(() => {
    if (!federationId) return;
    let cancelled = false;
    karateDojoRosterReviewApi.getState(federationId)
      .then((s) => { if (!cancelled) setPendentes(s.summary.pending); })
      .catch(() => { if (!cancelled) setPendentes(null); });
    return () => { cancelled = true; };
  }, [federationId]);

  // useCallback: a aba guarda este callback numa ref, mas manter a
  // identidade estável evita re-render em cascata a cada marcação.
  const handleSummary = useCallback((s: RosterSummary) => setPendentes(s.pending), []);

  return (
    <View style={styles.page}>
      {/* #1520: cabeçalho único (compacto no celular, igual ao de antes no computador) */}
      <DojoPageHeader<TabKey>
        eyebrow={dojoName}
        title="Alunos"
        tabs={TABS.map(([key, label]) => ({
          key,
          label,
          short: key === "meus" ? "Meus alunos" : key === "federacao" ? "Federação" : "Conferir",
          badge: key === "revisao" ? pendentes : null,
          badgeLabel: key === "revisao" && pendentes ? `${pendentes} praticantes sem marcação` : undefined,
        }))}
        activeTab={tab}
        onTabChange={setTab}
      />
      <View style={styles.body}>
        {tab === "meus" && <MeusAlunosTab />}
        {tab === "federacao" && <FederadosTab />}
        {tab === "revisao" && <RevisaoPlantelTab onSummaryChange={handleSummary} />}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: KarateColors.bg } as ViewStyle,
  body: { flex: 1 } as ViewStyle,
});
