// ============================================================
// #1496 — Tela "Assiduidade" do dojô
//
// GET /dojo/attendance/stats?from&to → % por aluno e por turma.
// % = presenças ÷ aulas MARCADAS; "não marcado" não conta (regra da
// Sensei, 08/12/2026). Períodos fixos 30 dias / 3 / 6 / 12 meses +
// "Personalizado" (DD/MM/AAAA). Lista com filtro por turma e ordenação
// (% / Nome / Faixa / Faltas seguidas). Tocar num aluno abre o % por
// turma dele (inline, sem hover).
// #1527: bloco "Por faixa" abaixo de "Por turma" (cada faixa separada,
// segue o filtro de turma; tocar numa faixa filtra a lista de alunos).
// Mockup aprovado pela Sensei: https://claude.ai/artifact/VJdaJE6DZnkAzspCnDGeU1
// ============================================================
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { View, Text, TextInput, TouchableOpacity, ActivityIndicator, StyleSheet, ViewStyle, TextStyle } from "react-native";
import { KarateColors, KarateFonts, KarateRadius } from "@/constants/karateTheme";
import { Icon } from "@/components/Icon";
import { KarateButton } from "@/components/karate/KarateButton";
import {
  karateDojoClassesApi, DojoAttendanceStats, DojoAssiduidadeStudent,
} from "@/services/karateDojoClassesApi";
import { fmtDateBR } from "@/components/karate/dojoMensalidades/helpers";
import { brToISO, isoToBR, maskDateBR } from "@/components/karate/dojoAlunos/helpers";
import {
  PERIODOS, PeriodoKey, periodoRange, validarPeriodo, fmtPct, pctColor,
  ordenarAssiduidade, AssiduidadeSortKey, SORT_OPCOES, recorteTurma, motivoAlerta, todaySP,
  assiduidadePorFaixa, faixaDe,
} from "./helpers";
import { Chip, BarRow, PctPill, assStyles } from "./ui";

const ALERTAS_VISIVEIS = 8;

export function AssiduidadeView({ federationId }: { federationId: string }) {
  const [periodo, setPeriodo] = useState<PeriodoKey>("30d");
  const [range, setRange] = useState(() => periodoRange("30d"));
  const [deBR, setDeBR] = useState("");
  const [ateBR, setAteBR] = useState(() => isoToBR(todaySP()));
  const [customErr, setCustomErr] = useState<string | null>(null);

  const [data, setData] = useState<DojoAttendanceStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const [turma, setTurma] = useState<string | null>(null);
  const [faixa, setFaixa] = useState<string | null>(null);
  const [sort, setSort] = useState<AssiduidadeSortKey>("pct");
  const [aberto, setAberto] = useState<string | null>(null);
  const [todosAlertas, setTodosAlertas] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    try {
      const res = await karateDojoClassesApi.getAttendanceStats(federationId, range);
      setData(res);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [federationId, range]);

  useEffect(() => { load(); }, [load]);

  const escolherPeriodo = (k: PeriodoKey) => {
    setPeriodo(k);
    setCustomErr(null);
    if (k !== "custom") setRange(periodoRange(k));
    else if (!deBR) setDeBR(isoToBR(range.from));
  };

  const aplicarCustom = () => {
    const from = brToISO(deBR);
    const to = brToISO(ateBR);
    const err = validarPeriodo(from, to);
    setCustomErr(err);
    if (!err && from && to) setRange({ from, to });
  };

  const low = data?.thresholds?.low_pct ?? 60;
  const turmas = useMemo(
    () => (data?.classes ?? []).filter((c) => c.sessions > 0 || c.students > 0),
    [data],
  );
  const faixas = useMemo(() => assiduidadePorFaixa(data?.students ?? [], turma), [data, turma]);
  // faixa escolhida que sumiu do recorte (outro período/turma) não prende a lista vazia
  useEffect(() => {
    if (faixa && !faixas.some((f) => f.faixa === faixa)) setFaixa(null);
  }, [faixa, faixas]);
  const nomeTurma = turma ? turmas.find((c) => c.class_id === turma)?.class_name ?? "Turma" : null;
  const alertas = useMemo(() => (data?.students ?? []).filter((s) => s.alert), [data]);
  const lista = useMemo(() => {
    const base = (data?.students ?? [])
      .filter((s) => !turma || s.by_class.some((c) => c.class_id === turma))
      .filter((s) => !faixa || faixaDe(s) === faixa);
    if (sort !== "pct" || !turma) return ordenarAssiduidade(base, sort);
    // ordenar por % dentro da turma escolhida
    return base.slice().sort((a, b) => {
      const pa = recorteTurma(a, turma).pct; const pb = recorteTurma(b, turma).pct;
      return (pa == null ? 101 : pa) - (pb == null ? 101 : pb) || a.full_name.localeCompare(b.full_name, "pt-BR");
    });
  }, [data, turma, faixa, sort]);

  const aulas = turmas.reduce((n, c) => n + c.sessions, 0);
  const semDados = !!data && (data.overall?.marked ?? 0) === 0;

  return (
    <View style={{ gap: 14 }}>
      <View style={assStyles.chips}>
        {PERIODOS.map((p) => (
          <Chip key={p.key} label={p.label} on={periodo === p.key} onPress={() => escolherPeriodo(p.key)} />
        ))}
        <Chip label="Personalizado" on={periodo === "custom"} onPress={() => escolherPeriodo("custom")} />
      </View>

      {periodo === "custom" && (
        <View style={styles.customRow}>
          <View style={styles.field}>
            <Text style={styles.label}>De</Text>
            <TextInput
              value={deBR} onChangeText={(t) => setDeBR(maskDateBR(t))}
              placeholder="DD/MM/AAAA" keyboardType="number-pad" style={styles.input}
              accessibilityLabel="Data inicial"
            />
          </View>
          <View style={styles.field}>
            <Text style={styles.label}>Até</Text>
            <TextInput
              value={ateBR} onChangeText={(t) => setAteBR(maskDateBR(t))}
              placeholder="DD/MM/AAAA" keyboardType="number-pad" style={styles.input}
              accessibilityLabel="Data final"
            />
          </View>
          <KarateButton label="Aplicar" onPress={aplicarCustom} size="md" />
          {!!customErr && <Text style={styles.err}>{customErr}</Text>}
        </View>
      )}

      <Text style={assStyles.sub}>
        {fmtDateBR(range.from)} a {fmtDateBR(range.to)} · presenças ÷ aulas marcadas. Dia não marcado não conta.
      </Text>

      {loading && !data ? (
        <View style={styles.state}><ActivityIndicator color={KarateColors.primary} /></View>
      ) : failed && !data ? (
        <View style={styles.state}>
          <Text style={assStyles.sub}>Não foi possível carregar a assiduidade.</Text>
          <KarateButton label="Tentar de novo" variant="ghost" onPress={load} />
        </View>
      ) : data ? (
        <>
          {loading && <ActivityIndicator size="small" color={KarateColors.primary} />}

          <View style={styles.kpis}>
            <View style={styles.kpi}>
              <Text style={[styles.kpiNum, { color: pctColor(data.overall?.pct ?? null, low) }]}>{fmtPct(data.overall?.pct ?? null)}</Text>
              <Text style={styles.kpiLbl}>assiduidade do dojô</Text>
            </View>
            <View style={styles.kpi}>
              <Text style={styles.kpiNum}>{aulas}</Text>
              <Text style={styles.kpiLbl}>aulas com chamada</Text>
            </View>
            <View style={styles.kpi}>
              <Text style={[styles.kpiNum, alertas.length > 0 && { color: KarateColors.danger }]}>{alertas.length}</Text>
              <Text style={styles.kpiLbl}>alunos em alerta</Text>
            </View>
          </View>

          {semDados && (
            <View style={assStyles.card}>
              <Text style={assStyles.sub}>
                Nenhuma presença ou falta marcada neste período. A assiduidade aparece assim que houver chamadas.
              </Text>
            </View>
          )}

          {turmas.length > 0 && (
            <View style={assStyles.card}>
              <Text style={assStyles.h2}>Por turma</Text>
              {turmas.map((c) => (
                <BarRow
                  key={c.class_id}
                  title={c.class_name}
                  sub={`${c.students} aluno${c.students === 1 ? "" : "s"} · ${c.sessions} aula${c.sessions === 1 ? "" : "s"}`}
                  pct={c.pct}
                  lowPct={low}
                />
              ))}
              <Text style={assStyles.sub}>
                Verde: 75% ou mais · ocre: {low} a 74% · vermelho: abaixo de {low}%. A linha cinza marca o limite do alerta.
              </Text>
            </View>
          )}

          {faixas.length > 0 && (
            <View style={assStyles.card}>
              <Text style={assStyles.h2}>Por faixa</Text>
              {nomeTurma && <Text style={assStyles.sub}>Só a turma {nomeTurma}.</Text>}
              {faixas.map((f) => (
                <BarRow
                  key={f.faixa}
                  title={f.faixa}
                  sub={`${f.students} aluno${f.students === 1 ? "" : "s"}${f.alerts > 0 ? ` · ${f.alerts} em alerta` : ""}`}
                  pct={f.pct}
                  lowPct={low}
                  selected={faixa === f.faixa}
                  onPress={() => setFaixa((cur) => (cur === f.faixa ? null : f.faixa))}
                  accessibilityLabel={`Faixa ${f.faixa}, ${fmtPct(f.pct)}. ${faixa === f.faixa ? "Toque para ver todas as faixas" : "Toque para filtrar a lista"}`}
                />
              ))}
              <Text style={assStyles.sub}>
                Faixa atual de cada aluno. Toque numa faixa para ver só os alunos dela em Todos os alunos.
              </Text>
            </View>
          )}

          {!semDados && (
            <View style={assStyles.card}>
              <Text style={assStyles.h2}>Precisam de atenção</Text>
              {alertas.length === 0 ? (
                <Text style={assStyles.sub}>Ninguém em alerta neste período. Oss!</Text>
              ) : (
                <>
                  {(todosAlertas ? alertas : alertas.slice(0, ALERTAS_VISIVEIS)).map((st) => (
                    <View key={st.student_id} style={styles.alertRow}>
                      <View style={styles.av}><Text style={styles.avTxt}>{iniciais(st.full_name)}</Text></View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.nome} numberOfLines={1}>{st.full_name}</Text>
                        <Text style={assStyles.sub} numberOfLines={2}>
                          {st.present} de {st.marked} aulas · {motivoAlerta(st, low)}
                          {st.last_present_date ? ` · última presença ${fmtDateBR(st.last_present_date)}` : ""}
                        </Text>
                      </View>
                      <PctPill pct={st.pct} lowPct={low} />
                    </View>
                  ))}
                  {alertas.length > ALERTAS_VISIVEIS && (
                    <TouchableOpacity onPress={() => setTodosAlertas((v) => !v)} accessibilityRole="button" style={styles.more}>
                      <Text style={styles.moreTxt}>
                        {todosAlertas ? "Mostrar menos" : `Ver todos os ${alertas.length}`}
                      </Text>
                    </TouchableOpacity>
                  )}
                </>
              )}
              <Text style={assStyles.sub}>
                Alerta: abaixo de {low}% (com pelo menos {data.thresholds.low_pct_min_marked} aulas marcadas) ou {data.thresholds.absence_streak} faltas seguidas.
              </Text>
            </View>
          )}

          {(data.students.length > 0) && (
            <View style={assStyles.card}>
              <Text style={assStyles.h2}>Todos os alunos</Text>
              {turmas.length > 1 && (
                <View style={[assStyles.chips, { alignItems: "center" }]}>
                  <Text style={styles.label}>Turma:</Text>
                  <Chip label="Todas" on={!turma} onPress={() => setTurma(null)} accessibilityLabel="Todas as turmas" />
                  {turmas.map((c) => (
                    <Chip key={c.class_id} label={c.class_name} on={turma === c.class_id} onPress={() => setTurma(c.class_id)} />
                  ))}
                </View>
              )}
              {!!faixa && (
                <View style={[assStyles.chips, { alignItems: "center" }]}>
                  <Text style={styles.label}>Faixa:</Text>
                  <Chip label={`${faixa}  ✕`} on onPress={() => setFaixa(null)} accessibilityLabel={`Tirar filtro da faixa ${faixa}`} />
                </View>
              )}
              <View style={[assStyles.chips, { alignItems: "center" }]}>
                <Text style={styles.label}>Ordenar por:</Text>
                {SORT_OPCOES.map((o) => (
                  <Chip key={o.key} label={o.label} on={sort === o.key} onPress={() => setSort(o.key)} />
                ))}
              </View>
              {lista.length === 0 ? (
                <Text style={assStyles.sub}>
                  {faixa ? `Nenhum aluno da faixa ${faixa} com marcação ${turma ? "nesta turma " : ""}no período.` : "Nenhum aluno com marcação nesta turma no período."}
                </Text>
              ) : lista.map((st) => (
                <AlunoLinha
                  key={st.student_id}
                  st={st}
                  turma={turma}
                  low={low}
                  aberto={aberto === st.student_id}
                  onToggle={() => setAberto((cur) => (cur === st.student_id ? null : st.student_id))}
                />
              ))}
            </View>
          )}
        </>
      ) : null}
    </View>
  );
}

function AlunoLinha({ st, turma, low, aberto, onToggle }: {
  st: DojoAssiduidadeStudent; turma: string | null; low: number; aberto: boolean; onToggle: () => void;
}) {
  const r = recorteTurma(st, turma);
  return (
    <View style={styles.linhaWrap}>
      <TouchableOpacity
        style={styles.linha}
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityState={{ expanded: aberto }}
        accessibilityLabel={`${st.full_name}, ${fmtPct(r.pct)}. Toque para ver por turma`}
      >
        <View style={{ flex: 1 }}>
          <Text style={styles.nome} numberOfLines={1}>{st.full_name}</Text>
          <Text style={assStyles.sub} numberOfLines={1}>
            {st.belt_label ? `${st.belt_label} · ` : ""}
            {r.marked > 0 ? `${r.present} de ${r.marked}` : "sem marcação"}
            {st.absence_streak >= 2 ? ` · ${st.absence_streak} faltas seguidas` : ""}
          </Text>
        </View>
        <PctPill pct={r.pct} lowPct={low} />
        <Icon name={aberto ? "chevron-up" : "chevron-down"} size={16} color={KarateColors.ink3} />
      </TouchableOpacity>
      {aberto && (
        <View style={styles.detalhe}>
          {st.by_class.length === 0 ? (
            <Text style={assStyles.sub}>Sem marcação no período.</Text>
          ) : st.by_class.map((c) => (
            <BarRow
              key={c.class_id}
              title={c.class_name ?? "Turma"}
              sub={`${c.present} de ${c.marked}${c.enrolled ? "" : " · sem matrícula"}`}
              pct={c.pct}
              lowPct={low}
            />
          ))}
          {st.by_class.length > 1 && (
            <Text style={assStyles.sub}>Geral, todas as turmas: {fmtPct(st.pct)} ({st.present} de {st.marked})</Text>
          )}
        </View>
      )}
    </View>
  );
}

function iniciais(nome: string): string {
  const p = nome.trim().split(/\s+/);
  return ((p[0]?.[0] ?? "") + (p.length > 1 ? p[p.length - 1][0] : "")).toUpperCase();
}

const styles = StyleSheet.create({
  customRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "flex-end", gap: 10 } as ViewStyle,
  field: { gap: 4 } as ViewStyle,
  label: { fontSize: 12.5, color: KarateColors.ink2 } as TextStyle,
  input: {
    height: 44, minWidth: 130, paddingHorizontal: 10, fontSize: 16,
    borderWidth: 1, borderColor: KarateColors.border2, borderRadius: KarateRadius.sm,
    backgroundColor: KarateColors.surface, color: KarateColors.ink,
  } as TextStyle,
  err: { width: "100%", fontSize: 12.5, color: KarateColors.danger } as TextStyle,
  state: { alignItems: "center", gap: 10, paddingVertical: 30 } as ViewStyle,
  kpis: { flexDirection: "row", flexWrap: "wrap", gap: 10 } as ViewStyle,
  kpi: {
    flexGrow: 1, flexBasis: 140, backgroundColor: KarateColors.surface, borderRadius: KarateRadius.md,
    borderWidth: 1, borderColor: KarateColors.border, padding: 14,
  } as ViewStyle,
  kpiNum: { fontSize: 30, fontFamily: KarateFonts.heading, color: KarateColors.ink } as TextStyle,
  kpiLbl: { fontSize: 12.5, color: KarateColors.ink3 } as TextStyle,
  alertRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 6, borderTopWidth: 1, borderTopColor: KarateColors.border } as ViewStyle,
  av: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: KarateColors.dangerSoft } as ViewStyle,
  avTxt: { fontSize: 12, fontWeight: "700", color: KarateColors.danger } as TextStyle,
  nome: { fontSize: 14, fontWeight: "600", color: KarateColors.ink } as TextStyle,
  more: { minHeight: 40, justifyContent: "center" } as ViewStyle,
  moreTxt: { fontSize: 13, fontWeight: "700", color: KarateColors.primary } as TextStyle,
  linhaWrap: { borderTopWidth: 1, borderTopColor: KarateColors.border } as ViewStyle,
  linha: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 48, paddingVertical: 6 } as ViewStyle,
  detalhe: { paddingBottom: 10, paddingLeft: 4, gap: 2 } as ViewStyle,
});
