// ============================================================
// MeusAlunosTab — aba "Meus alunos" da tela Alunos (F2)
//
// Dono do estado: carrega a lista (com summary) e filtra client-side no
// AlunosList; orquestra os 3 modais (form, ficha, importação), todos
// irmãos — nunca modal dentro de modal (RN-web).
//
// QA prod 30/07 (item 1, regressão): o backend agora pagina (default
// 100, máximo 500 — Aura-backend#429). Pedimos o teto de uma vez
// (DOJO_STUDENTS_MAX_LIMIT) e repassamos `count` (total sem paginação)
// pro AlunosList, que avisa quando `count` > alunos carregados — sem
// paginação de verdade ainda, mas sem esconder aluno em silêncio.
//
// F11 (09/08/2026 — migration 274): filtro por tag é a PRIMEIRA exceção
// ao "carrega uma vez e filtra local" acima — tags não vêm embutidas no
// DojoStudent, então `tagFilter` entra como parâmetro `?tag_id=` do
// próprio listStudents (round-trip novo a cada troca de tag, igual
// status/q/belt fariam se o backend os recebesse — aqui o backend
// recebe de fato). `tags` (catálogo do dojô pra desenhar o filtro) é
// carregado à parte, uma vez, e não precisa re-buscar a cada troca de
// aluno filtrado.
//
// #1482 (ordenação): `sort` mora aqui e vai pro backend (?sort=&order=),
// que ordena a lista INTEIRA antes de paginar. Como hoje carregamos até
// DOJO_STUDENTS_MAX_LIMIT de uma vez, o AlunosList também ordena local
// (mesma regra, instantâneo, sem spinner). Só refazemos o GET ao trocar a
// ordenação quando há mais alunos que os carregados (count > students) —
// aí os 500 que chegam precisam ser os PRIMEIROS na nova ordem.
// ============================================================
import React, { useCallback, useEffect, useRef, useState } from "react";
import { ScrollView, View, Text, TouchableOpacity, StyleSheet, ViewStyle, TextStyle, Platform, Alert } from "react-native";
import { toast } from "@/components/Toast";
import { KarateColors } from "@/constants/karateTheme";
import { Icon } from "@/components/Icon";
import { useDojoLayout } from "@/hooks/useDojoLayout";
import { KarateButton } from "@/components/karate/KarateButton";
import { useKarateFederation } from "@/contexts/KarateFederation";
import {
  karateDojoStudentsApi, DojoStudent, DojoStudentsSummary, DOJO_STUDENTS_MAX_LIMIT,
} from "@/services/karateDojoStudentsApi";
import { karateDojoTagsApi, DojoTag } from "@/services/karateDojoTagsApi";
import { AlunosList } from "./AlunosList";
import { AlunosSort, ALUNOS_SORT_DEFAULT } from "./helpers";
import { AlunoFormModal } from "./AlunoFormModal";
import { AlunoFichaModal } from "./AlunoFichaModal";
import { ImportAlunosModal } from "./ImportAlunosModal";
import { exportAlunosXlsx } from "./exportAlunos";

export function MeusAlunosTab() {
  const { isPhone } = useDojoLayout(); // #1520
  const { federationId } = useKarateFederation();
  const [students, setStudents] = useState<DojoStudent[]>([]);
  const [count, setCount] = useState(0);
  const [summary, setSummary] = useState<DojoStudentsSummary | null>(null);
  const [schemaPending, setSchemaPending] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  // F11: catálogo de tags do dojô (pro filtro) + tag selecionada.
  const [tags, setTags] = useState<DojoTag[]>([]);
  const [tagFilter, setTagFilter] = useState<string | null>(null);

  // #1482: ordenação (ver nota no topo). Ref pra `load` ler o valor atual
  // sem virar dependência — trocar a ordem não refaz o GET à toa.
  const [sort, setSort] = useState<AlunosSort>(ALUNOS_SORT_DEFAULT);
  const sortRef = useRef(sort);
  sortRef.current = sort;

  const [formOpen, setFormOpen] = useState(false);
  const [formStudent, setFormStudent] = useState<DojoStudent | null>(null);
  const [fichaStudent, setFichaStudent] = useState<DojoStudent | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [exporting, setExporting] = useState(false);

  // #1486: planilha com TODOS os alunos (ativos e inativos), todas as
  // colunas da ficha. Independe de filtro/busca da tela — é o plantel.
  const handleExport = useCallback(async () => {
    if (!federationId || exporting) return;
    if (Platform.OS !== "web") {
      Alert.alert("Use no computador", "A exportação de planilha funciona no Aura pelo navegador.");
      return;
    }
    setExporting(true);
    try {
      const n = await exportAlunosXlsx(federationId);
      toast.success(`Planilha baixada com ${n} aluno${n === 1 ? "" : "s"}`);
    } catch {
      toast.error("Não consegui gerar a planilha. Tente de novo.");
    } finally {
      setExporting(false);
    }
  }, [federationId, exporting]);

  const load = useCallback(async () => {
    if (!federationId) return;
    setLoading(true);
    setError(false);
    try {
      const res = await karateDojoStudentsApi.listStudents(federationId, {
        summary: true,
        limit: DOJO_STUDENTS_MAX_LIMIT,
        // F11: server-side — ausente/null = sem filtro (todos os alunos).
        tag_id: tagFilter ?? undefined,
        sort: sortRef.current.key,
        order: sortRef.current.dir,
      });
      const data = res.data ?? [];
      setStudents(data);
      setCount(typeof res.count === "number" ? res.count : data.length);
      setSummary(res.summary ?? null);
      setSchemaPending(res.schema_pending === true);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [federationId, tagFilter]);

  useEffect(() => {
    load();
  }, [load]);

  // #1482: lista incompleta (count > carregados) → a nova ordem precisa vir
  // do servidor. Lista completa → o AlunosList já reordena local.
  const handleSortChange = useCallback((next: AlunosSort) => {
    sortRef.current = next;
    setSort(next);
    if (count > students.length) load();
  }, [count, students.length, load]);

  // F11: catálogo de tags — carregado à parte (não depende de tagFilter,
  // só de federationId), pra não refazer o GET de tags a cada troca de
  // seleção no filtro. Falha ao listar esconde o filtro (dado faltante ≠
  // pendência) — nunca trava a lista de alunos.
  useEffect(() => {
    if (!federationId) return;
    karateDojoTagsApi.listTags(federationId)
      .then((r) => setTags(r.data ?? []))
      .catch(() => setTags([]));
  }, [federationId]);

  if (!federationId) return null;

  return (
    <View style={styles.scroll}>
    <ScrollView style={styles.scroll} contentContainerStyle={[styles.content, isPhone && styles.contentPhone]}>
      {students.length > 0 && !loading && (
        <View style={styles.actionsRow}>
          <KarateButton
            label={exporting ? "Exportando…" : isPhone ? "Exportar" : "Exportar planilha"}
            variant="secondary"
            size="sm"
            onPress={handleExport}
            disabled={exporting}
          />
          <KarateButton label={isPhone ? "Importar" : "Importar planilha"} variant="secondary" size="sm" onPress={() => setImportOpen(true)} />
          {!isPhone && (
            <KarateButton
              label="Novo aluno"
              variant="sumi"
              size="sm"
              onPress={() => {
                setFormStudent(null);
                setFormOpen(true);
              }}
            />
          )}
        </View>
      )}

      <AlunosList
        students={students}
        count={count}
        summary={summary}
        loading={loading}
        error={error}
        schemaPending={schemaPending}
        onRetry={load}
        onOpenStudent={(s) => setFichaStudent(s)}
        onNew={() => {
          setFormStudent(null);
          setFormOpen(true);
        }}
        onImport={() => setImportOpen(true)}
        tags={tags}
        tagFilter={tagFilter}
        onTagFilterChange={setTagFilter}
        sort={sort}
        onSortChange={handleSortChange}
      />

      <AlunoFormModal
        visible={formOpen}
        federationId={federationId}
        student={formStudent}
        onClose={() => setFormOpen(false)}
        onSaved={() => {
          setFormOpen(false);
          setFormStudent(null);
          setFichaStudent(null);
          load();
        }}
      />
      <AlunoFichaModal
        visible={!!fichaStudent}
        federationId={federationId}
        student={fichaStudent}
        onClose={() => setFichaStudent(null)}
        onEdit={(s) => {
          setFichaStudent(null);
          setFormStudent(s);
          setFormOpen(true);
        }}
        onChanged={load}
      />
      <ImportAlunosModal
        visible={importOpen}
        federationId={federationId}
        onClose={() => setImportOpen(false)}
        onDone={load}
      />
    </ScrollView>
    {/* #1520: no celular o "Novo aluno" flutua acima da barra de baixo,
        sempre à mão (mockup aprovado em 09/12). */}
    {isPhone && students.length > 0 && !loading && (
      <TouchableOpacity
        style={styles.fab}
        onPress={() => {
          setFormStudent(null);
          setFormOpen(true);
        }}
        accessibilityRole="button"
        accessibilityLabel="Novo aluno"
        testID="fab-novo-aluno"
      >
        <Icon name="add" size={20} color="#fdf8f2" />
        <Text style={styles.fabTxt}>Aluno</Text>
      </TouchableOpacity>
    )}
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: KarateColors.bg } as ViewStyle,
  // PREMISSA (24/08): coluna central com largura máxima — a lista de
  // alunos não estica em monitor largo (padrão da mesa pública).
  content: { padding: 16, gap: 14, paddingBottom: 40, width: "100%", maxWidth: 920, alignSelf: "center" } as ViewStyle,
  // #1520: quebra linha em vez de vazar pela esquerda no celular.
  contentPhone: { paddingBottom: 96 } as ViewStyle,
  fab: {
    position: "absolute", right: 16, bottom: 16, height: 52, paddingHorizontal: 18, borderRadius: 16,
    flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: KarateColors.ink,
    shadowColor: "#2b2620", shadowOpacity: 0.3, shadowRadius: 10, shadowOffset: { width: 0, height: 6 },
  } as ViewStyle,
  fabTxt: { color: "#fdf8f2", fontSize: 15, fontWeight: "700" } as TextStyle,
  actionsRow: { flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", gap: 10 } as ViewStyle,
});
