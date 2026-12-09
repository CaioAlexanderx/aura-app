// ============================================================
// #1496 — Assiduidade: períodos, cores e ordenação (puro, testável)
//
// Períodos (definidos pela Sensei em 08/12/2026): 30 dias, 3, 6 e 12
// meses — os intervalos usuais entre um exame e outro — + datas livres.
// Datas 'YYYY-MM-DD' sempre tz-safe (Date.UTC sobre a string), "hoje" em
// America/Sao_Paulo.
// ============================================================
import { KarateColors } from "@/constants/karateTheme";
import type { DojoAssiduidadeStudent } from "@/services/karateDojoClassesApi";
import { beltOrderForLabel, parseCommonBelt, COMMON_BELTS } from "@/components/karate/dojoAlunos/helpers";

export type PeriodoKey = "30d" | "3m" | "6m" | "12m" | "custom";

export const PERIODOS: { key: Exclude<PeriodoKey, "custom">; label: string; days: number }[] = [
  { key: "30d", label: "30 dias", days: 30 },
  { key: "3m", label: "3 meses", days: 90 },
  { key: "6m", label: "6 meses", days: 180 },
  { key: "12m", label: "1 ano", days: 365 },
];

export function todaySP(d: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(d);
  const p: Record<string, string> = {};
  for (const x of parts) p[x.type] = x.value;
  return `${p.year}-${p.month}-${p.day}`;
}

export function addDaysISO(iso: string, n: number): string {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** Intervalo [from, to] de um período fixo terminando hoje. */
export function periodoRange(key: Exclude<PeriodoKey, "custom">, today: string = todaySP()): { from: string; to: string } {
  const p = PERIODOS.find((x) => x.key === key) ?? PERIODOS[0];
  return { from: addDaysISO(today, -(p.days - 1)), to: today };
}

export const MAX_PERIOD_DAYS = 400;

export function validarPeriodo(from: string | null, to: string | null): string | null {
  if (!from || !to) return "Informe as duas datas (DD/MM/AAAA).";
  if (from > to) return "A data inicial precisa ser antes da final.";
  const [y1, m1, d1] = from.split("-").map(Number);
  const [y2, m2, d2] = to.split("-").map(Number);
  const days = Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000) + 1;
  if (days > MAX_PERIOD_DAYS) return `Escolha no máximo ${MAX_PERIOD_DAYS} dias.`;
  return null;
}

/** Faixas de cor: verde ≥ 75%, ocre a partir do limite do alerta, vermelho abaixo. */
export function pctColor(pct: number | null | undefined, lowPct = 60): string {
  if (pct == null) return KarateColors.ink3;
  if (pct >= 75) return KarateColors.ok;
  if (pct >= lowPct) return KarateColors.warn;
  return KarateColors.danger;
}

export function fmtPct(pct: number | null | undefined): string {
  if (pct == null) return "—";
  return `${Math.round(pct)}%`;
}

export type AssiduidadeSortKey = "pct" | "name" | "belt" | "streak";

export const SORT_OPCOES: { key: AssiduidadeSortKey; label: string }[] = [
  { key: "pct", label: "% assiduidade" },
  { key: "name", label: "Nome" },
  { key: "belt", label: "Faixa" },
  { key: "streak", label: "Faltas seguidas" },
];

// Mesmo critério do #1482 (ordenarAlunos): o RÓTULO manda; belt_order do
// servidor só cobre rótulo não reconhecido.
const beltOf = (s: DojoAssiduidadeStudent): number | null =>
  beltOrderForLabel(s.belt_label) ?? (s.belt_order != null ? s.belt_order : null);

/**
 * Ordena a lista. "pct" mantém o padrão do backend (alertas primeiro, menor %
 * em cima, sem marcação no fim). "belt": da faixa mais alta para a mais
 * baixa (mesmo sentido da pirâmide), sem faixa no fim. Desempate por nome.
 */
export function ordenarAssiduidade(list: DojoAssiduidadeStudent[], key: AssiduidadeSortKey): DojoAssiduidadeStudent[] {
  const byName = (a: DojoAssiduidadeStudent, b: DojoAssiduidadeStudent) =>
    a.full_name.localeCompare(b.full_name, "pt-BR");
  const out = list.slice();
  if (key === "name") return out.sort(byName);
  if (key === "belt") {
    return out.sort((a, b) => {
      const ba = beltOf(a); const bb = beltOf(b);
      if (ba == null && bb == null) return byName(a, b);
      if (ba == null) return 1;
      if (bb == null) return -1;
      return bb - ba || byName(a, b);
    });
  }
  if (key === "streak") return out.sort((a, b) => b.absence_streak - a.absence_streak || byName(a, b));
  return out.sort((a, b) => {
    if (a.alert !== b.alert) return a.alert ? -1 : 1;
    const pa = a.pct == null ? 101 : a.pct;
    const pb = b.pct == null ? 101 : b.pct;
    return pa - pb || byName(a, b);
  });
}

/** % do aluno numa turma específica (filtro de turma da lista). */
export function recorteTurma(s: DojoAssiduidadeStudent, classId: string | null) {
  if (!classId) return { marked: s.marked, present: s.present, pct: s.pct };
  const c = s.by_class.find((x) => x.class_id === classId);
  return c ? { marked: c.marked, present: c.present, pct: c.pct } : { marked: 0, present: 0, pct: null };
}

export const SEM_FAIXA = "Sem faixa";

export interface AssiduidadeFaixa {
  /** rótulo da faixa (chave do filtro); "Sem faixa" quando o aluno não tem */
  faixa: string;
  students: number;
  marked: number;
  present: number;
  pct: number | null;
  alerts: number;
}

/**
 * Faixa canônica de um rótulo livre (#1527, QA 09/12): o mesmo grau vem
 * digitado de vários jeitos ("Marrom 3°kyu", "Marrom 3º kyu", "Preta 1°",
 * "Preta 1º Dan"). Junta tudo num rótulo só e na ordem da escala:
 * Branca … Azul Escuro · Marrom 3º/2º/1º kyu · Preta 1º…10º Dan.
 * Rótulo que não é faixa conhecida fica como veio (sem espaços extras).
 */
export function faixaCanonica(label: string | null | undefined): { label: string; order: number | null } {
  const raw = (label ?? "").trim().replace(/\s+/g, " ");
  if (!raw) return { label: SEM_FAIXA, order: null };
  const p = parseCommonBelt(raw);
  const base = p ? COMMON_BELTS.find((b) => b.key === p.base) : undefined;
  if (!p || !base) return { label: raw, order: beltOrderForLabel(raw) };
  const n = p.degree;
  if (p.base === "marrom") {
    if (n != null && n >= 1 && n <= 3) return { label: `Marrom ${n}º kyu`, order: base.order + (3 - n) };
    return { label: "Marrom", order: base.order };
  }
  if (p.base === "preta") {
    if (n != null && n >= 1 && n <= 10) return { label: `Preta ${n}º Dan`, order: base.order + n };
    return { label: "Preta", order: base.order + 1 };
  }
  return { label: base.label, order: base.order };
}

/** Rótulo de faixa usado no agrupamento e no filtro da lista (#1527). */
export function faixaDe(s: Pick<DojoAssiduidadeStudent, "belt_label">): string {
  return faixaCanonica(s.belt_label).label;
}

/**
 * #1527 — assiduidade por faixa (regra da Sensei, 09/12/2026): cada faixa
 * separada; mesma conta do #1496 (presenças ÷ aulas marcadas, somando os
 * alunos da faixa); com turma filtrada, só as marcações daquela turma.
 * Ordem: Branca → Preta (escala única do #1481); "Sem faixa" no fim.
 * Só entram faixas com aluno marcado no recorte.
 */
export function assiduidadePorFaixa(list: DojoAssiduidadeStudent[], classId: string | null = null): AssiduidadeFaixa[] {
  const m = new Map<string, AssiduidadeFaixa & { ord: number | null }>();
  for (const st of list) {
    const r = recorteTurma(st, classId);
    if (r.marked <= 0) continue;
    const fc = faixaCanonica(st.belt_label);
    const k = fc.label;
    const ord = k === SEM_FAIXA ? null : fc.order ?? beltOf(st);
    const g = m.get(k) ?? { faixa: k, students: 0, marked: 0, present: 0, pct: null, alerts: 0, ord };
    g.students += 1;
    g.marked += r.marked;
    g.present += r.present;
    if (st.alert) g.alerts += 1;
    if (ord != null && (g.ord == null || ord < g.ord)) g.ord = ord;
    m.set(k, g);
  }
  return [...m.values()]
    .map((g) => ({ ...g, pct: g.marked > 0 ? Math.round((g.present / g.marked) * 1000) / 10 : null }))
    .sort((a, b) => {
      if (a.ord == null && b.ord == null) return a.faixa.localeCompare(b.faixa, "pt-BR");
      if (a.ord == null) return 1;
      if (b.ord == null) return -1;
      return a.ord - b.ord || a.faixa.localeCompare(b.faixa, "pt-BR");
    })
    .map(({ ord: _ord, ...g }) => g);
}

export function motivoAlerta(s: Pick<DojoAssiduidadeStudent, "alert_reasons" | "absence_streak">, lowPct: number): string {
  const parts: string[] = [];
  if (s.alert_reasons.includes("absence_streak")) parts.push(`${s.absence_streak} faltas seguidas`);
  if (s.alert_reasons.includes("low_pct")) parts.push(`abaixo de ${lowPct}%`);
  return parts.join(" · ");
}

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
export function mesCurto(yyyyMm: string): string {
  const m = Number(yyyyMm.slice(5, 7));
  return MESES[m - 1] ?? yyyyMm;
}

export function pctSoft(pct: number | null | undefined, lowPct = 60): string {
  if (pct == null) return KarateColors.bg2;
  if (pct >= 75) return KarateColors.okSoft;
  if (pct >= lowPct) return KarateColors.warnSoft;
  return KarateColors.dangerSoft;
}
