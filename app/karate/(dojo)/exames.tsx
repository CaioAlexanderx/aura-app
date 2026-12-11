// ============================================================
// Aura Karatê (dojô) — Exames (#1484)
//
// Aba própria para os exames de faixa do dojô. Antes eles só eram
// alcançados de dentro de Eventos → Meus eventos; a Sensei pediu um lugar
// fácil de achar para ver as fichas (atuais e anteriores) e lançar
// resultados em massa. A ficha de cada exame continua em
// app/karate/(dojo)/graduacao/[examId].tsx (que agora volta para cá).
//
// Lista: data, título, examinador/local, situação e contagem de alunos
// (aprovados/reprovados). Filtro por situação. "Novo exame" abre o mesmo
// CriarExameKyuModal de antes. GET nunca é bloqueado por plano.
// ============================================================
import React, { useCallback, useEffect, useState } from "react";
import { View, Text, ScrollView, Pressable, StyleSheet, ViewStyle, TextStyle, Platform } from "react-native";
import { toast } from "@/components/Toast";
import { exportExamesXlsx } from "@/components/karate/dojoGraduacao/exportExames";
import { useFocusEffect, useRouter } from "expo-router";
import { ShojiPalette as P, KarateFonts as F, KarateRadius as R, KarateColors as C } from "@/constants/karateTheme";
import { ShojiBadge, ShojiButton, Card } from "@/components/karate/shoji";
import { KarateEmptyState } from "@/components/karate/EmptyState";
import { KarateErrorState } from "@/components/karate/ErrorState";
import { Skeleton } from "@/components/karate/Skeleton";
import { useKarateDojo } from "@/contexts/KarateDojo";
import { useKarateFederation } from "@/contexts/KarateFederation";
import { karateDojoBeltExamApi, DojoBeltExam, DojoBeltExamStatus } from "@/services/karateDojoBeltExamApi";
import { CriarExameKyuModal } from "@/components/karate/dojoGraduacao/CriarExameKyuModal";

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

const FILTROS: { key: DojoBeltExamStatus | "all"; label: string }[] = [
  { key: "all", label: "Todos" },
  { key: "draft", label: "Rascunho" },
  { key: "completed", label: "Concluídos" },
  { key: "cancelled", label: "Cancelados" },
];

const STATUS_VIEW: Record<DojoBeltExamStatus, { label: string; badge: "neutral" | "ok" | "danger" }> = {
  draft: { label: "Rascunho", badge: "neutral" },
  completed: { label: "Concluído", badge: "ok" },
  cancelled: { label: "Cancelado", badge: "danger" },
};

/** 'YYYY-MM-DD' → { dia: '13', mes: 'dez 2026' } sem new Date() (tz-safe). */
export function dataDoExame(iso: string | null): { dia: string; mes: string } {
  const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return { dia: "—", mes: "" };
  return { dia: m[3], mes: `${MESES[Number(m[2]) - 1] || ""} ${m[1]}` };
}

export function contagemDoExame(e: DojoBeltExam): string {
  const n = e.results_count;
  // 494: rascunho mostra os convocados (ainda sem resultado).
  if (e.status === "draft" && e.roster_count > 0 && n === 0) {
    return `${e.roster_count} convocado${e.roster_count === 1 ? "" : "s"}`;
  }
  const base = `${n} aluno${n === 1 ? "" : "s"}`;
  if (e.status !== "completed" || n === 0) return base;
  const parts = [`${e.approved_count} aprovado${e.approved_count === 1 ? "" : "s"}`];
  if (e.failed_count > 0) parts.push(`${e.failed_count} reprovado${e.failed_count === 1 ? "" : "s"}`);
  return `${base} · ${parts.join(" · ")}`;
}

export default function DojoExames() {
  const router = useRouter();
  const { dojoName } = useKarateDojo();
  const { federationId } = useKarateFederation();
  const [filtro, setFiltro] = useState<DojoBeltExamStatus | "all">("all");
  const [exams, setExams] = useState<DojoBeltExam[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [exporting, setExporting] = useState(false);

  // Pedido da Sensei (08/12): todos os exames da lista (filtro atual,
  // menos cancelados) numa planilha só, uma linha por aluno.
  const exportar = async () => {
    if (!federationId || exporting) return;
    if (Platform.OS !== "web") {
      toast.error("A exportação de planilha funciona na Aura pelo navegador.");
      return;
    }
    setExporting(true);
    try {
      const n = await exportExamesXlsx(federationId, exams);
      toast.success(`Planilha baixada com ${n} aluno${n === 1 ? "" : "s"}.`);
    } catch {
      toast.error("Não consegui gerar a planilha. Tente de novo.");
    } finally {
      setExporting(false);
    }
  };

  const load = useCallback(async () => {
    if (!federationId) return;
    setLoading(true);
    setError(false);
    try {
      const res = await karateDojoBeltExamApi.listExams(federationId, {
        status: filtro === "all" ? undefined : filtro,
        pageSize: 200,
      });
      setExams(res.data);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [federationId, filtro]);

  useEffect(() => { load(); }, [load]);
  // Voltando da ficha (exame editado/excluído), a lista se atualiza.
  useFocusEffect(useCallback(() => { load(); }, [load]));

  if (!federationId) return null;

  const abrir = (id: string) => router.push(`/karate/(dojo)/graduacao/${id}` as any);

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
      <View style={styles.head}>
        <View style={{ flex: 1, minWidth: 220 }}>
          <Text style={styles.eyebrow}>{dojoName}</Text>
          <Text style={styles.title}>Exames</Text>
          <Text style={styles.lead}>
            Todos os exames de faixa do dojô. Abra um exame para ver as fichas, dar as notas e lançar o resultado de vários
            alunos de uma vez.
          </Text>
        </View>
        <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
          {exams.length > 0 && (
            <ShojiButton label={exporting ? "Exportando…" : "Exportar"} icon="download" variant="ghost" onPress={exporting ? undefined : exportar} />
          )}
          <ShojiButton label="Novo exame" icon="plus" variant="sumi" onPress={() => setShowNew(true)} />
        </View>
      </View>

      <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel="Filtrar exames">
        {FILTROS.map((f) => {
          const on = filtro === f.key;
          return (
            <Pressable
              key={f.key}
              onPress={() => setFiltro(f.key)}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              style={[styles.chip, on && styles.chipOn]}
            >
              <Text style={[styles.chipTxt, on && styles.chipTxtOn]}>{f.label}</Text>
            </Pressable>
          );
        })}
      </View>

      {loading && exams.length === 0 ? (
        <View style={{ gap: 10 }}>
          {[1, 2, 3].map((k) => <Skeleton key={k} width="100%" height={76} radius={R.lg} />)}
        </View>
      ) : error ? (
        <KarateErrorState onRetry={load} />
      ) : exams.length === 0 ? (
        <Card>
          <KarateEmptyState
            icon="ribbon"
            title={filtro === "all" ? "Nenhum exame ainda" : "Nenhum exame nesta situação"}
            subtitle={filtro === "all" ? "Crie o primeiro exame de faixa do dojô." : undefined}
            action={filtro === "all" ? <ShojiButton label="Novo exame" icon="plus" variant="sumi" onPress={() => setShowNew(true)} style={{ marginTop: 12 }} /> : undefined}
            style={{ paddingVertical: 28 }}
          />
        </Card>
      ) : (
        <View style={{ gap: 10 }}>
          {exams.map((e) => {
            const d = dataDoExame(e.exam_date);
            const st = STATUS_VIEW[e.status] ?? STATUS_VIEW.draft;
            const meta = [e.examiner_name, e.location].filter(Boolean).join(" · ");
            return (
              <Pressable
                key={e.id}
                onPress={() => abrir(e.id)}
                accessibilityRole="button"
                accessibilityLabel={`Abrir ${e.title || "exame"} de ${d.dia} ${d.mes}`}
                style={({ pressed }) => [styles.row, pressed && { opacity: 0.85 }]}
              >
                <View style={styles.date}>
                  <Text style={styles.dateDay}>{d.dia}</Text>
                  <Text style={styles.dateMonth}>{d.mes}</Text>
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.rowTitle} numberOfLines={2}>{e.title || "Exame de faixa"}</Text>
                  {!!meta && <Text style={styles.rowMeta} numberOfLines={1}>{meta}</Text>}
                  <Text style={styles.rowCount}>{contagemDoExame(e)}</Text>
                </View>
                <ShojiBadge status={st.badge} label={st.label} />
              </Pressable>
            );
          })}
        </View>
      )}

      <CriarExameKyuModal
        visible={showNew}
        onClose={() => setShowNew(false)}
        federationId={federationId}
        onCreated={(exam) => abrir(exam.id)}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: C.bg } as ViewStyle,
  content: { padding: 16, gap: 14, paddingBottom: 40, width: "100%", maxWidth: 920, alignSelf: "center" } as ViewStyle,
  head: { flexDirection: "row", flexWrap: "wrap", alignItems: "flex-end", justifyContent: "space-between", gap: 12 } as ViewStyle,
  eyebrow: { fontSize: 11, fontWeight: "700", letterSpacing: 0.5, color: C.ink3, fontFamily: F.mono } as TextStyle,
  title: { fontSize: 24, fontFamily: F.heading, fontWeight: "400", color: C.ink, marginTop: 2 } as TextStyle,
  lead: { fontSize: 13, color: C.ink3, marginTop: 4, lineHeight: 18, maxWidth: 520 } as TextStyle,
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 } as ViewStyle,
  chip: { borderWidth: 1, borderColor: P.line2, borderRadius: 999, paddingVertical: 8, paddingHorizontal: 14, backgroundColor: P.glass2 } as ViewStyle,
  chipOn: { backgroundColor: P.ink, borderColor: P.ink } as ViewStyle,
  chipTxt: { fontFamily: F.body, fontSize: 13, color: P.ink2, fontWeight: "600" } as TextStyle,
  chipTxtOn: { color: P.paper } as TextStyle,
  row: { flexDirection: "row", alignItems: "center", gap: 14, backgroundColor: P.glassHi, borderWidth: 1, borderColor: P.line2, borderRadius: R.lg, paddingVertical: 12, paddingHorizontal: 14 } as ViewStyle,
  date: { width: 64, alignItems: "center", borderRightWidth: 1, borderRightColor: P.line2, paddingRight: 12 } as ViewStyle,
  dateDay: { fontFamily: F.heading, fontSize: 26, color: P.ink, lineHeight: 28 } as TextStyle,
  dateMonth: { fontFamily: F.body, fontSize: 11.5, color: P.ink3 } as TextStyle,
  rowTitle: { fontFamily: F.body, fontSize: 15, fontWeight: "800", color: P.ink } as TextStyle,
  rowMeta: { fontFamily: F.body, fontSize: 12.5, color: P.ink2, marginTop: 1 } as TextStyle,
  rowCount: { fontFamily: F.body, fontSize: 12, color: P.ink3, marginTop: 2 } as TextStyle,
});
