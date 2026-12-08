// ============================================================
// Aura Karatê (dojô) — Painel (F1; F2 no card de faixas; F3a: card Mensalidades;
// F4: card Presenças hoje)
// Home do shell completo do dojô: cards-resumo com os MESMOS dados que
// as telas internas já buscam:
//   • Alunos / faixas       → alunos PRÓPRIOS (F2, summary) quando
//                             existirem; senão karateApi.listSenseiPractitioners
//   • Mensalidades do mês   → summary de GET /dojo/billing/charges (F3a)
//   • Presenças hoje        → soma client-side das turmas de HOJE (F4;
//                             sem endpoint agregado — ver efeito dedicado)
//   • Situação da anuidade  → karateApi.getSenseiAnnuity
//   • Últimas solicitações  → karateApi.listPractitionerRequests
//   • Atalho p/ Certificados
// Cada bloco falha sozinho (Promise.allSettled) — um endpoint fora do
// ar não derruba o painel inteiro. Datas: parse manual tz-safe.
//
// F3a: o card de Mensalidades é SILENCIOSO em falha (inclusive 503
// SCHEMA_PENDING antes da migration rodar) — sem card nenhum, nunca
// um aviso de erro no painel por causa de uma feature ainda não
// disponível no ambiente. F4 segue o mesmo racional.
//
// F9 (04/08/2026): a rota /karate/(dojo)/solicitacoes saiu da nav do
// DojoShell (absorvida pela tela "Federação" — conexao.tsx, envio em
// lote dos alunos do dojô). O card "Solicitações" abaixo continua
// mostrando as solicitações vindas do link público de atualização
// cadastral (karateApi.listPractitionerRequests — fluxo separado, não
// tocado nesta mudança), mas o atalho agora leva direto pra Federação
// (a antiga /solicitacoes virou redirect fino pra lá; apontar direto
// evita o hop extra).
// ============================================================
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  View, Text, ScrollView, TouchableOpacity,
  StyleSheet, ViewStyle, TextStyle,
} from "react-native";
import { useRouter } from "expo-router";
import { Icon } from "@/components/Icon";
import { KarateFonts,
  KarateColors, KarateRadius, KarateBelts, BeltKey, resolveBeltKey,
  beltRank, annuityStatusView,
} from "@/constants/karateTheme";
import { useKarateFederation } from "@/contexts/KarateFederation";
import { useKarateDojo } from "@/contexts/KarateDojo";
import { karateApi, SenseiPractitioner, SenseiAnnuityResponse } from "@/services/karateApi";
import { karateDojoStudentsApi, DojoStudentsSummary } from "@/services/karateDojoStudentsApi";
import { karateDojoBillingApi, DojoChargesSummary } from "@/services/karateDojoBillingApi";
import { karateDojoDashboardApi, DojoDashboard } from "@/services/karateDojoDashboardApi";
import { currentCompetence } from "@/components/karate/dojoMensalidades/helpers";
import { karateDojoClassesApi } from "@/services/karateDojoClassesApi";
import { todayISO, weekdayOfISO } from "@/components/karate/dojoTurmas/helpers";
import { agruparPiramidePorFaixa } from "@/components/karate/dojoAlunos/helpers";
import { Skeleton } from "@/components/karate/Skeleton";
import { DojoLogo } from "@/components/karate/DojoLogo";
import { BaixaFrequenciaCard } from "@/components/karate/dojoAssiduidade/BaixaFrequenciaCard";

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

// Formata 'YYYY-MM-DD' sem cair no bug de -1 dia (parse manual, sem Date UTC).
function fmtDataLonga(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const m = String(iso).slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return String(iso);
  const [, y, mo, d] = m;
  const mi = parseInt(mo, 10) - 1;
  if (mi < 0 || mi > 11) return String(iso);
  return `${parseInt(d, 10)} de ${MESES[mi]} de ${y}`;
}

// 'YYYY-MM-DD' → 'DD/MM/AAAA' (parse manual, tz-safe). null/inválido → null.
function fmtDataCurta(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const m = String(iso).slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const [, y, mo, d] = m;
  return `${d}/${mo}/${y}`;
}

function fmtValor(v: number | null | undefined): string {
  if (v == null) return "—";
  return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

// listPractitionerRequests: normalização defensiva do envelope (o Painel
// só precisa de nome/status/data — não acopla no shape exato da lista).
function normalizeRequests(res: any): any[] {
  if (Array.isArray(res)) return res;
  if (Array.isArray(res?.requests)) return res.requests;
  if (Array.isArray(res?.data)) return res.data;
  return [];
}

const REQ_STATUS_LABEL: Record<string, string> = {
  pending: "Pendente",
  approved: "Aprovada",
  rejected: "Recusada",
  refused: "Recusada",
};

export default function DojoPainel() {
  const router = useRouter();
  const { federationId } = useKarateFederation();
  const { dojoName, dojoCode, dojoLogoUrl, dojoMe } = useKarateDojo();

  const [loading, setLoading] = useState(true);
  // null = aquele bloco falhou (mostra aviso no card); [] = veio vazio.
  const [pracs, setPracs] = useState<SenseiPractitioner[] | null>(null);
  const [annuity, setAnnuity] = useState<SenseiAnnuityResponse | null>(null);
  const [annuityFailed, setAnnuityFailed] = useState(false);
  const [requests, setRequests] = useState<any[] | null>(null);
  // F2: summary dos alunos PRÓPRIOS do dojô (null = endpoint falhou/sem dado).
  const [ownSummary, setOwnSummary] = useState<DojoStudentsSummary | null>(null);
  // F3a: summary de mensalidades do mês atual (null = falhou/indisponível — card some).
  const [billingSummary, setBillingSummary] = useState<DojoChargesSummary | null>(null);
  // F4: presenças de hoje — calculado client-side a partir das turmas do
  // dia (sem endpoint agregado). null = falhou/indisponível — card some.
  const [presencasHoje, setPresencasHoje] = useState<{ present: number; total: number } | null>(null);
  // Onda 4: dashboard agregado (evasão / aniversariantes / candidatos a exame).
  // null = endpoint falhou/indisponível — os 3 cards somem (mesmo racional
  // silencioso do F3a/F4). schema_pending vem tratado como listas vazias
  // pela própria normalização do service.
  const [dashboard, setDashboard] = useState<DojoDashboard | null>(null);

  const load = useCallback(async () => {
    if (!federationId) return;
    setLoading(true);
    const [p, a, r, s, b, d] = await Promise.allSettled([
      karateApi.listSenseiPractitioners(federationId),
      karateApi.getSenseiAnnuity(federationId),
      karateApi.listPractitionerRequests(federationId),
      karateDojoStudentsApi.listStudents(federationId, { summary: true }),
      karateDojoBillingApi.listCharges(federationId, { competence: currentCompetence() }),
      karateDojoDashboardApi.getDojoDashboard(federationId),
    ]);
    setPracs(p.status === "fulfilled" ? ((p.value as any)?.practitioners ?? []) : null);
    setAnnuity(a.status === "fulfilled" ? (a.value as SenseiAnnuityResponse) : null);
    setAnnuityFailed(a.status !== "fulfilled");
    setRequests(r.status === "fulfilled" ? normalizeRequests(r.value) : null);
    setOwnSummary(s.status === "fulfilled" ? ((s.value as any)?.summary ?? null) : null);
    setBillingSummary(b.status === "fulfilled" ? (b.value.summary ?? null) : null);
    setDashboard(d.status === "fulfilled" ? d.value : null);
    setLoading(false);
  }, [federationId]);

  useEffect(() => { load(); }, [load]);

  // F4: Presenças hoje — soma client-side das turmas de HOJE (sem
  // endpoint agregado; bounded pelas turmas do dia, tipicamente poucas).
  // Falha em qualquer etapa faz o card sumir, nunca aparecer com erro.
  useEffect(() => {
    if (!federationId) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await karateDojoClassesApi.listClasses(federationId);
        const today = todayISO();
        const wd = weekdayOfISO(today);
        const todays = (res.data ?? []).filter((c) => c.active && (c.weekdays || []).includes(wd));
        if (todays.length === 0) {
          if (!cancelled) setPresencasHoje({ present: 0, total: 0 });
          return;
        }
        const atts = await Promise.allSettled(
          todays.map((c) => karateDojoClassesApi.getAttendance(federationId, c.id, today))
        );
        let present = 0;
        for (const att of atts) {
          if (att.status === "fulfilled") present += att.value.data.filter((row) => row.present === true).length;
        }
        if (!cancelled) setPresencasHoje({ present, total: todays.length });
      } catch {
        if (!cancelled) setPresencasHoje(null);
      }
    })();
    return () => { cancelled = true; };
  }, [federationId]);

  // F2: quando o dojô já tem alunos PRÓPRIOS (summary.total > 0), o card
  // de faixas passa a usar summary.by_belt deles — é o dado que o dojô
  // controla. Sem nenhum aluno próprio (ou com o endpoint fora do ar),
  // MANTÉM a derivação federada da F1: o painel nunca fica pior do que
  // era antes de existir o registro próprio.
  //
  // 30/07/2026: o ramo "próprio" agrupava direto sobre ownSummary.by_belt
  // (filter+sort+map) sem juntar rótulos repetidos com belt_order
  // divergente (aluno importado sem ordem, edição manual) — o mesmo bug
  // já resolvido em AlunosList (aba "Meus alunos"). Passa a usar o MESMO
  // helper (agruparPiramidePorFaixa, components/karate/dojoAlunos/
  // helpers.ts) — não reimplementar esta regra pela terceira vez.
  const useOwn = !!ownSummary && ownSummary.total > 0;
  const piramide = useMemo(() => {
    if (useOwn && ownSummary) {
      return agruparPiramidePorFaixa(ownSummary.by_belt).map((b) => {
        const key = b.belt_label ? resolveBeltKey(b.belt_label) : null;
        return {
          id: `own-${b.belt_label ?? "sem-faixa"}`,
          label: b.belt_label ?? "Sem faixa",
          color: key ? KarateBelts[key].color : KarateColors.bg2,
          n: b.count,
        };
      });
    }
    const counts = new Map<BeltKey, number>();
    for (const p of pracs ?? []) {
      if (!p.is_active) continue;
      const key = resolveBeltKey(p.belt_name || p.belt_level || "");
      if (!key) continue;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => beltRank(b[0]) - beltRank(a[0]))
      .map(([belt, n]) => ({ id: belt as string, label: KarateBelts[belt].label, color: KarateBelts[belt].color, n }));
  }, [pracs, ownSummary, useOwn]);

  const total = useOwn && ownSummary ? ownSummary.total : (pracs?.length ?? 0);
  const ativos = useOwn && ownSummary ? ownSummary.active : (pracs ?? []).filter((p) => p.is_active).length;
  const maxP = Math.max(1, ...piramide.map((p) => p.n));

  const pending = annuity?.pending ?? null;
  const annuityMeta = pending
    ? annuityStatusView(pending.status)
    : { ...annuityStatusView("paid"), label: "Em dia" };
  const annuityDue = pending ? fmtDataLonga(pending.due_date) : null;

  const reqs = requests ?? [];
  const pendReqCount = reqs.filter((r) => String(r?.status ?? "pending") === "pending").length;
  const recentes = [...reqs]
    .sort((a, b) => String(b?.created_at ?? "").localeCompare(String(a?.created_at ?? "")))
    .slice(0, 3);

  // Onda 4 — ferramentas do sensei: listas curtas (até 5) dos 3 blocos.
  const evasao = dashboard?.evasao ?? null;
  const birthdays = dashboard?.birthdays ?? null;
  const ranking = dashboard?.attendance_ranking ?? null;
  const evasaoList = (evasao?.students ?? []).slice(0, 5);
  const birthdaysList = (birthdays?.students ?? []).slice(0, 5);
  const rankingList = (ranking?.students ?? []).slice(0, 5);

  // QA véspera: "Ninguém em evasão" só é boa notícia se EXISTIR presença
  // registrada. Num dojô recém-importado (nenhuma chamada feita ainda) a
  // ausência de evasão não é dado, é falta de dado — celebrar ali engana.
  // Heurística com o que o payload dá: ranking do mês vazio + ninguém em
  // evasão = nenhum sinal de presença. schema_pending (migração de
  // presença fora do ar) cai no mesmo caso.
  const semPresencas = !!dashboard && (
    dashboard.schema_pending || ((ranking?.count ?? 0) === 0 && (evasao?.count ?? 0) === 0)
  );

  // Subtítulo do hero — só o que o /dojo/me REAL já respondeu. Cada pedaço
  // some sozinho quando falta (dojô não filiado não vê "FPKT null").
  const heroPractitioners = dojoMe?.practitioners_count ?? null;
  const heroSub = [
    dojoCode ? `FPKT ${dojoCode}` : null,
    heroPractitioners != null
      ? `${heroPractitioners} praticante${heroPractitioners === 1 ? "" : "s"}`
      : null,
    dojoMe?.founded_at ? `desde ${String(dojoMe.founded_at).slice(0, 4)}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const go = (route: string) => router.push(route as any);

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
      {/* Hero: a marca do dojô abrindo o painel (QA 27/08/2026). O nome era
          um eyebrow miúdo ao lado de "Painel do dojô"; quem entra aqui é o
          sensei, e a casa é dele. Sem logo, DojoLogo desenha o monograma —
          o hero nunca fica com um quadro vazio.
          O eyebrow segura o nome da SEÇÃO, que no mobile não tem breadcrumb. */}
      <View style={styles.hero}>
        <DojoLogo name={dojoName} logoUrl={dojoLogoUrl} size={76} radiusRatio={0.2} />
        <View style={styles.heroMeta}>
          <Text style={styles.eyebrow}>Aura Karatê · Painel do dojô</Text>
          <Text style={styles.title} numberOfLines={2}>{dojoName}</Text>
          {!!heroSub && <Text style={styles.heroSub} numberOfLines={1}>{heroSub}</Text>}
        </View>
      </View>
      <Text style={styles.lead}>O resumo do seu dojô num lugar só: alunos, mensalidades, anuidade, solicitações e certificados.</Text>

      {loading && (
        <View style={styles.grid}>
          {[0, 1, 2, 3].map((c) => (
            <View key={c} style={styles.card}>
              <View style={styles.cardHead}>
                <Skeleton width={16} height={16} radius={KarateRadius.sm} />
                <Skeleton width={100} height={14} />
              </View>
              <Skeleton width={80} height={30} />
              <View style={{ gap: 6, marginTop: 4 }}>
                <Skeleton width="100%" height={12} />
                <Skeleton width="90%" height={12} />
                <Skeleton width="75%" height={12} />
              </View>
            </View>
          ))}
        </View>
      )}

      {!loading && (
        <View style={styles.grid}>
          {/* ── Card: Alunos / faixas (F2: próprios > federados) ── */}
          <View style={styles.card}>
            <View style={styles.cardHead}>
              <Icon name="users" size={16} color={KarateColors.primary} />
              <Text style={styles.cardTitle}>Alunos</Text>
            </View>
            {pracs === null && !useOwn ? (
              <Text style={styles.cardErr}>Não foi possível carregar. <Text style={styles.cardErrLink} onPress={load}>Tentar de novo</Text></Text>
            ) : (
              <>
                {/* QA véspera: o número GRANDE é o de ATIVOS — é o que o
                    sensei gerencia. O total (que inclui inativos e, na
                    Areikan, 484 importados) vira o secundário. */}
                <View style={styles.bigRow}>
                  <Text style={styles.bigNum}>{ativos}</Text>
                  <Text style={styles.bigSub}>ativo{ativos === 1 ? "" : "s"} · de {total} no total{useOwn ? "" : " na federação"}</Text>
                </View>
                {piramide.length > 0 && (
                  <View style={{ gap: 6, marginTop: 4 }}>
                    {piramide.map((p) => (
                      <View key={p.id} style={styles.pyRow}>
                        <Text style={styles.pyLabel} numberOfLines={1}>{p.label}</Text>
                        <View style={styles.pyTrack}>
                          <View style={[styles.pyBar, { width: `${(p.n / maxP) * 100}%`, backgroundColor: p.color }]} />
                        </View>
                        <Text style={styles.pyNum}>{p.n}</Text>
                      </View>
                    ))}
                  </View>
                )}
                {total === 0 && (
                  <Text style={styles.cardEmpty}>Nenhum aluno cadastrado ainda.</Text>
                )}
              </>
            )}
            <TouchableOpacity style={styles.cardLinkBtn} onPress={() => go("/karate/(dojo)/alunos")} accessibilityRole="link">
              <Text style={styles.cardLinkTxt}>Ver alunos</Text>
              <Icon name="arrow-forward" size={13} color={KarateColors.primary} />
            </TouchableOpacity>
          </View>

          {/* ── Card: Mensalidades do mês (F3a) — some se o endpoint falhar ── */}
          {billingSummary && (
            <View style={styles.card}>
              <View style={styles.cardHead}>
                <Icon name="receipt" size={16} color={KarateColors.primary} />
                <Text style={styles.cardTitle}>Mensalidades do mês</Text>
              </View>
              <View style={styles.bigRow}>
                <Text style={styles.bigNum}>{fmtValor(billingSummary.paid_amount)}</Text>
                <Text style={styles.bigSub}>recebido de {fmtValor(billingSummary.total_amount)}</Text>
              </View>
              <Text style={styles.cardEmpty}>
                {billingSummary.pending_count} pendente{billingSummary.pending_count === 1 ? "" : "s"} · {billingSummary.overdue_count} vencida{billingSummary.overdue_count === 1 ? "" : "s"}
              </Text>
              <TouchableOpacity style={styles.cardLinkBtn} onPress={() => go("/karate/(dojo)/mensalidades")} accessibilityRole="link">
                <Text style={styles.cardLinkTxt}>Ver mensalidades</Text>
                <Icon name="arrow-forward" size={13} color={KarateColors.primary} />
              </TouchableOpacity>
            </View>
          )}

          {/* ── Card: Presenças hoje (F4) — some se falhar/indisponível ── */}
          {presencasHoje !== null && (
            <View style={styles.card}>
              <View style={styles.cardHead}>
                <Icon name="check_circle" size={16} color={KarateColors.primary} />
                <Text style={styles.cardTitle}>Presenças hoje</Text>
              </View>
              <View style={styles.bigRow}>
                <Text style={styles.bigNum}>{presencasHoje.present}</Text>
                <Text style={styles.bigSub}>
                  {presencasHoje.total === 0 ? "nenhuma turma hoje" : `em ${presencasHoje.total} turma${presencasHoje.total === 1 ? "" : "s"} hoje`}
                </Text>
              </View>
              <TouchableOpacity style={styles.cardLinkBtn} onPress={() => go("/karate/(dojo)/turmas")} accessibilityRole="link">
                <Text style={styles.cardLinkTxt}>Ver turmas</Text>
                <Icon name="arrow-forward" size={13} color={KarateColors.primary} />
              </TouchableOpacity>
            </View>
          )}

          {/* ── Card: Evasão (Onda 4) — some se o dashboard falhar/indisponível ── */}
          {evasao !== null && (
            <View style={styles.card}>
              <View style={styles.cardHead}>
                <Icon name="alert_circle" size={16} color={KarateColors.primary} />
                <Text style={styles.cardTitle}>Evasão · sem treinar há 30 dias</Text>
              </View>
              <View style={styles.bigRow}>
                <Text style={styles.bigNum}>{semPresencas ? "—" : evasao.count}</Text>
                <Text style={styles.bigSub}>{semPresencas ? "sem dados ainda" : `aluno${evasao.count === 1 ? "" : "s"} em risco`}</Text>
              </View>
              {evasaoList.length > 0 ? (
                <View style={{ gap: 6, marginTop: 4 }}>
                  {evasaoList.map((s) => {
                    const dt = fmtDataCurta(s.last_attendance);
                    return (
                      <View key={s.id} style={styles.reqRow}>
                        <Text style={styles.reqNome} numberOfLines={1}>{s.full_name}</Text>
                        <Text style={styles.reqStatus}>{dt ? `última: ${dt}` : "nunca"}</Text>
                      </View>
                    );
                  })}
                  {evasao.count > evasaoList.length && (
                    <Text style={styles.cardMore}>+{evasao.count - evasaoList.length} mais</Text>
                  )}
                </View>
              ) : semPresencas ? (
                <Text style={styles.cardEmpty}>Sem registros de presença ainda — a evasão passa a ser calculada quando as chamadas começarem.</Text>
              ) : (
                <Text style={styles.cardEmpty}>Ninguém em evasão — ótimo!</Text>
              )}
              {evasaoList.length > 0 && (
                <TouchableOpacity style={styles.cardLinkBtn} onPress={() => go("/karate/(dojo)/alunos")} accessibilityRole="link">
                  <Text style={styles.cardLinkTxt}>Ver alunos</Text>
                  <Icon name="arrow-forward" size={13} color={KarateColors.primary} />
                </TouchableOpacity>
              )}
            </View>
          )}

          {/* ── Card: Baixa frequência (#1496) — some se o cálculo falhar ── */}
          {!!federationId && (
            <BaixaFrequenciaCard
              federationId={federationId}
              cardStyle={styles.card}
              onOpen={() => go("/karate/(dojo)/assiduidade")}
            />
          )}

          {/* ── Card: Aniversariantes do mês (Onda 4) ── */}
          {birthdays !== null && (
            <View style={styles.card}>
              <View style={styles.cardHead}>
                <Icon name="calendar" size={16} color={KarateColors.primary} />
                <Text style={styles.cardTitle}>Aniversariantes do mês</Text>
              </View>
              <View style={styles.bigRow}>
                <Text style={styles.bigNum}>{birthdays.count}</Text>
                <Text style={styles.bigSub}>neste mês</Text>
              </View>
              {birthdaysList.length > 0 ? (
                <View style={{ gap: 6, marginTop: 4 }}>
                  {birthdaysList.map((s) => (
                    <View key={s.id} style={styles.reqRow}>
                      <Text style={styles.reqNome} numberOfLines={1}>{s.full_name}</Text>
                      <Text style={styles.reqStatus}>dia {s.day}</Text>
                    </View>
                  ))}
                  {birthdays.count > birthdaysList.length && (
                    <Text style={styles.cardMore}>+{birthdays.count - birthdaysList.length} mais</Text>
                  )}
                </View>
              ) : (
                <Text style={styles.cardEmpty}>Nenhum aniversariante este mês.</Text>
              )}
            </View>
          )}

          {/* ── Card: Ranking de assiduidade mensal (Onda 4) ── */}
          {ranking !== null && (
            <View style={styles.card}>
              <View style={styles.cardHead}>
                <Icon name="trophy" size={16} color={KarateColors.primary} />
                <Text style={styles.cardTitle}>Ranking de assiduidade mensal</Text>
              </View>
              <View style={styles.bigRow}>
                <Text style={styles.bigNum}>{ranking.count}</Text>
                <Text style={styles.bigSub}>treinaram este mês</Text>
              </View>
              {rankingList.length > 0 ? (
                <View style={{ gap: 6, marginTop: 4 }}>
                  {rankingList.map((s, i) => (
                    <View key={s.id} style={styles.reqRow}>
                      <Text style={styles.reqNome} numberOfLines={1}>
                        {i + 1}º  {s.full_name}{s.belt_label ? ` · ${s.belt_label}` : ""}
                      </Text>
                      <Text style={styles.reqStatus}>
                        {s.presences_month} presença{s.presences_month === 1 ? "" : "s"}
                      </Text>
                    </View>
                  ))}
                  {ranking.count > rankingList.length && (
                    <Text style={styles.cardMore}>+{ranking.count - rankingList.length} mais</Text>
                  )}
                </View>
              ) : (
                <Text style={styles.cardEmpty}>Ninguém treinou este mês ainda.</Text>
              )}
            </View>
          )}

          {/* ── Card: Anuidade ── */}
          <View style={styles.card}>
            <View style={styles.cardHead}>
              <Icon name="wallet" size={16} color={KarateColors.primary} />
              <Text style={styles.cardTitle}>Anuidade</Text>
            </View>
            {annuityFailed ? (
              <Text style={styles.cardErr}>Não foi possível carregar. <Text style={styles.cardErrLink} onPress={load}>Tentar de novo</Text></Text>
            ) : (
              <View style={[styles.annuityBox, { backgroundColor: annuityMeta.bg, borderColor: annuityMeta.color }]}>
                <Icon name={annuityMeta.icon as any} size={20} color={annuityMeta.color} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.annuityT, { color: annuityMeta.color }]}>
                    {pending ? `Anuidade ${pending.reference_period} · ${annuityMeta.label}` : `Anuidade · ${annuityMeta.label}`}
                  </Text>
                  {!!annuityDue && <Text style={styles.annuitySub}>Vence em {annuityDue}</Text>}
                  {!pending && <Text style={styles.annuitySub}>Nenhuma pendência no momento</Text>}
                </View>
                {pending && <Text style={styles.annuityValor}>{fmtValor(pending.amount)}</Text>}
              </View>
            )}
            <TouchableOpacity style={styles.cardLinkBtn} onPress={() => go("/karate/(dojo)/anuidade")} accessibilityRole="link">
              <Text style={styles.cardLinkTxt}>Ver anuidade e Pix</Text>
              <Icon name="arrow-forward" size={13} color={KarateColors.primary} />
            </TouchableOpacity>
          </View>

          {/* ── Card: Solicitações (link público de atualização cadastral) ──
              F9 (04/08): o atalho abaixo NÃO leva mais pra uma tela própria de
              Solicitações (removida da nav) — leva direto pra "Federação", que
              agora reúne conexão do dojô + envio de alunos em lote. */}
          <View style={styles.card}>
            <View style={styles.cardHead}>
              <Icon name="paper-plane-outline" size={16} color={KarateColors.primary} />
              <Text style={styles.cardTitle}>Solicitações</Text>
            </View>
            {requests === null ? (
              <Text style={styles.cardErr}>Não foi possível carregar. <Text style={styles.cardErrLink} onPress={load}>Tentar de novo</Text></Text>
            ) : (
              <>
                <View style={styles.bigRow}>
                  <Text style={styles.bigNum}>{pendReqCount}</Text>
                  <Text style={styles.bigSub}>pendente{pendReqCount === 1 ? "" : "s"} de análise</Text>
                </View>
                {recentes.length > 0 ? (
                  <View style={{ gap: 6, marginTop: 4 }}>
                    {recentes.map((r, i) => {
                      const nome = String(r?.name ?? r?.full_name ?? "Praticante");
                      const st = String(r?.status ?? "pending");
                      return (
                        <View key={String(r?.id ?? i)} style={styles.reqRow}>
                          <Text style={styles.reqNome} numberOfLines={1}>{nome}</Text>
                          <Text style={styles.reqStatus}>{REQ_STATUS_LABEL[st] ?? st}</Text>
                        </View>
                      );
                    })}
                  </View>
                ) : (
                  <Text style={styles.cardEmpty}>Nenhuma solicitação enviada ainda.</Text>
                )}
              </>
            )}
            <TouchableOpacity style={styles.cardLinkBtn} onPress={() => go("/karate/(dojo)/conexao")} accessibilityRole="link">
              <Text style={styles.cardLinkTxt}>Ir para Federação</Text>
              <Icon name="arrow-forward" size={13} color={KarateColors.primary} />
            </TouchableOpacity>
          </View>

          {/* ── Card: atalho Certificados ── */}
          <View style={styles.card}>
            <View style={styles.cardHead}>
              <Icon name="ribbon" size={16} color={KarateColors.primary} />
              <Text style={styles.cardTitle}>Certificados</Text>
            </View>
            <Text style={styles.cardBody}>
              Peça o certificado impresso dos praticantes aprovados em banca e acompanhe o estado de cada pedido — a federação imprime e envia.
            </Text>
            <TouchableOpacity style={styles.cardLinkBtn} onPress={() => go("/karate/(dojo)/certificados")} accessibilityRole="link">
              <Text style={styles.cardLinkTxt}>Ir para Certificados</Text>
              <Icon name="arrow-forward" size={13} color={KarateColors.primary} />
            </TouchableOpacity>
          </View>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: KarateColors.bg } as ViewStyle,
  content: { padding: 16, gap: 14, paddingBottom: 40 } as ViewStyle,
  // Hero da marca do dojô. maxWidth trava a linha num tamanho legível: numa
  // tela ultrawide o nome afastado da logo pelo flex viraria uma faixa vazia
  // no meio (telas esticadas são defeito, não escala).
  hero: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    maxWidth: 720,
  } as ViewStyle,
  heroMeta: { flex: 1, minWidth: 0 } as ViewStyle,
  heroSub: { fontSize: 12, color: KarateColors.ink3, marginTop: 5 } as TextStyle,

  eyebrow: { fontSize: 11, fontWeight: "700", letterSpacing: 0.5, color: KarateColors.primary, textTransform: "uppercase" } as TextStyle,
  title: { fontSize: 24, fontFamily: KarateFonts.heading, fontWeight: "400", color: KarateColors.ink, marginTop: 2 } as TextStyle,
  // Sem marginTop: o lead saiu de dentro do bloco do título e agora é filho
  // direto do content, que já tem gap 14 — somar os dois abriria um buraco.
  lead: { fontSize: 13, color: KarateColors.ink3, lineHeight: 18, maxWidth: 460 } as TextStyle,
  stateBox: { alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 40 } as ViewStyle,

  grid: { flexDirection: "row", flexWrap: "wrap", gap: 12 } as ViewStyle,
  card: {
    flexGrow: 1,
    flexBasis: 300,
    backgroundColor: KarateColors.surface,
    borderRadius: KarateRadius.md,
    borderWidth: 1,
    borderColor: KarateColors.border,
    padding: 14,
    gap: 10,
  } as ViewStyle,
  cardHead: { flexDirection: "row", alignItems: "center", gap: 8 } as ViewStyle,
  cardTitle: { fontSize: 14, fontWeight: "600", color: KarateColors.ink } as TextStyle,
  cardBody: { fontSize: 12.5, color: KarateColors.ink2, lineHeight: 18 } as TextStyle,
  cardEmpty: { fontSize: 12, color: KarateColors.ink3, marginTop: 2 } as TextStyle,
  cardNote: { fontSize: 11, color: KarateColors.ink3, lineHeight: 15, marginTop: 2, fontStyle: "italic" } as TextStyle,
  cardMore: { fontSize: 11, fontWeight: "600", color: KarateColors.ink3, marginTop: 2 } as TextStyle,
  cardErr: { fontSize: 12.5, color: KarateColors.ink3, lineHeight: 18 } as TextStyle,
  cardErrLink: { color: KarateColors.primary, fontWeight: "700" } as TextStyle,

  bigRow: { flexDirection: "row", alignItems: "baseline", gap: 8 } as ViewStyle,
  bigNum: { fontSize: 28, fontWeight: "400", color: KarateColors.ink, fontFamily: KarateFonts.mono } as TextStyle,
  bigSub: { fontSize: 12, color: KarateColors.ink3 } as TextStyle,

  pyRow: { flexDirection: "row", alignItems: "center", gap: 10 } as ViewStyle,
  pyLabel: { width: 84, fontSize: 11.5, color: KarateColors.ink2 } as TextStyle,
  pyTrack: { flex: 1, height: 12, borderRadius: 6, backgroundColor: KarateColors.bg2, overflow: "hidden" } as ViewStyle,
  pyBar: { height: 12, borderRadius: 6, borderWidth: 1, borderColor: "rgba(0,0,0,0.08)" } as ViewStyle,
  pyNum: { width: 24, textAlign: "right", fontSize: 11.5, fontWeight: "400", color: KarateColors.ink, fontFamily: KarateFonts.mono } as TextStyle,

  annuityBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: KarateRadius.sm,
    borderWidth: 1,
    padding: 12,
  } as ViewStyle,
  annuityT: { fontSize: 13, fontWeight: "600" } as TextStyle,
  annuitySub: { fontSize: 11.5, color: KarateColors.ink2, marginTop: 2 } as TextStyle,
  annuityValor: { fontSize: 15, fontWeight: "400", color: KarateColors.ink, fontFamily: KarateFonts.mono } as TextStyle,

  reqRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 } as ViewStyle,
  reqNome: { flex: 1, fontSize: 12.5, fontWeight: "600", color: KarateColors.ink } as TextStyle,
  reqStatus: { fontSize: 11, fontWeight: "700", color: KarateColors.ink3 } as TextStyle,

  cardLinkBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    alignSelf: "flex-start",
    marginTop: 2,
    backgroundColor: KarateColors.primarySoft,
    borderRadius: KarateRadius.sm,
    paddingVertical: 7,
    paddingHorizontal: 11,
  } as ViewStyle,
  cardLinkTxt: { fontSize: 12.5, fontWeight: "700", color: KarateColors.primary } as TextStyle,
});
