// ============================================================
// AURA DOJÔ — F4: Turmas (CRUD, matrícula, chamada) + check-in QR
// F9: QR único do dojô (GET /dojo/qr) + janela de tolerância no checkin.
//
// Cliente tipado do Aura-backend PR "f4-dojo-turmas" (backend construído
// em paralelo a partir do MESMO contrato deste arquivo). Base:
// /federation/:id/dojo — Bearer = JWT normal do app via request() core
// (Canal A). Vive num service pequeno separado, mesmo racional dos
// demais services karateDojo* (karateApi.ts tem 125 KB e é intocável).
//
// weekdays: 0=domingo..6=sábado (convenção JS Date#getDay/getUTCDay).
// Horários 'HH:MM' | null. Datas de chamada 'YYYY-MM-DD' — sempre
// tz-safe (parse manual / Date.UTC, nunca new Date('YYYY-MM-DD') local).
//
// F9 — dois formatos de QR no MESMO endpoint de checkin:
//   • QR pessoal do aluno (getStudentQr) — token já identifica o aluno;
//     studentId do 4º parâmetro fica omitido.
//   • QR único do dojô (getDojoQr) — UM cartaz só, impresso pelo dojô;
//     quem bipa PRECISA passar studentId (senão 422
//     STUDENT_ID_REQUIRED). A turma é resolvida por janela de
//     tolerância em torno do horário; 409 NO_CLASS_NOW se não há aula
//     agora, 409 AMBIGUOUS_CLASS (+ candidates) se 2+ turmas cabem na
//     janela — o front pergunta qual (nunca escolhe sozinho).
//
// Erros (ApiError.data.code, mapeados em pt-BR por helpers.ts do módulo
// components/karate/dojoTurmas):
//   409 HAS_HISTORY (excluir turma com presenças — sugere inativar) ·
//   409 ALREADY_ENROLLED · 422 (aluno inativo na matrícula) ·
//   503 SCHEMA_PENDING (migration pendente) ·
//   409 QR_DESABILITADO / NOT_ENROLLED / NO_CLASS_TODAY / NO_CLASS_NOW
//   (check-in QR) · 422 STUDENT_ID_REQUIRED (QR único sem aluno) ·
//   409 AMBIGUOUS_CLASS (+ candidates no corpo).
// ============================================================
import { request } from "@/services/api";

export interface DojoClass {
  id: string;
  name: string;
  weekdays: number[];
  start_time: string | null;
  end_time: string | null;
  modality: string | null;
  active: boolean;
  students_count: number;
}

export interface DojoClassPayload {
  name?: string;
  weekdays?: number[];
  start_time?: string | null;
  end_time?: string | null;
  modality?: string | null;
  active?: boolean;
}

export interface DojoClassesListResponse {
  data: DojoClass[];
  schema_pending?: boolean;
}

export type DojoClassStudentStatus = "active" | "inactive";

export interface DojoClassStudent {
  student_id: string;
  full_name: string;
  belt_label: string | null;
  status: DojoClassStudentStatus;
  enrolled_at: string | null;
}

export interface DojoClassStudentsResponse {
  data: DojoClassStudent[];
}

// F9: 'qr_dojo' = check-in pelo QR único do dojô (distinto do 'qr'
// pessoal, útil pro dojô auditar qual cartaz gerou a presença).
export type DojoAttendanceMethod = "manual" | "qr" | "qr_dojo";

export interface DojoAttendanceRow {
  student_id: string;
  full_name: string;
  belt_label: string | null;
  /** #1491: id do registro (null = não marcado). Opcional: backend antigo não manda. */
  attendance_id?: string | null;
  present: boolean | null;
  method: DojoAttendanceMethod | null;
  /** #1491: false = tem presença nesse dia mas não está mais matriculado. */
  enrolled?: boolean;
}

export interface DojoAttendanceResponse {
  date: string;
  data: DojoAttendanceRow[];
}

// #1491: present null = "não marcado" → o backend APAGA o registro do
// aluno nessa turma/data (desfaz marcação errada, inclusive de QR).
export interface DojoAttendanceRecord {
  student_id: string;
  present: boolean | null;
}

export interface DojoSaveAttendanceResult {
  saved: number;
  cleared?: number;
}

// #1491 — edição de UMA presença (qualquer combinação dos campos).
export interface DojoAttendanceUpdatePayload {
  present?: boolean;
  date?: string;
  class_id?: string;
}

export interface DojoAttendanceUpdated {
  id: string;
  class_id: string;
  student_id: string;
  date: string;
  present: boolean;
  method: DojoAttendanceMethod | null;
}

export interface DojoAttendanceByClass {
  class_id: string;
  class_name: string;
  present_count: number;
  last_present_date: string | null;
}

export interface DojoAttendanceRecent {
  /** #1491: id/turma do registro — opcionais (backend antigo não manda). */
  id?: string | null;
  class_id?: string | null;
  date: string;
  class_name: string;
  present: boolean;
  method: DojoAttendanceMethod | null;
}

export interface DojoAttendanceSummary {
  total_present: number;
  present_30d: number;
  present_90d: number;
  by_class: DojoAttendanceByClass[];
  recent: DojoAttendanceRecent[];
  /** #1496 — assiduidade (%). null/ausente = backend antigo ou cálculo indisponível. */
  assiduidade?: DojoStudentAssiduidade | null;
}

// ── #1496 — Assiduidade (%) ──
// % = presenças ÷ aulas MARCADAS (presente ou ausente). "Não marcado" não
// conta nada (regra da Sensei, 08/12/2026): aluno matriculado em 2 turmas
// só pra receber presença não é prejudicado nos dias da outra turma.
export interface DojoAssiduidadeThresholds {
  low_pct: number;
  low_pct_min_marked: number;
  absence_streak: number;
}

export type DojoAssiduidadeAlertReason = "low_pct" | "absence_streak";

export interface DojoAssiduidadeByClass {
  class_id: string;
  class_name: string | null;
  enrolled: boolean;
  marked: number;
  present: number;
  absent: number;
  pct: number | null;
}

export interface DojoAssiduidadeStudent {
  student_id: string;
  full_name: string;
  belt_label: string | null;
  belt_order?: number | null;
  marked: number;
  present: number;
  absent: number;
  pct: number | null;
  last_present_date: string | null;
  absence_streak: number;
  alert: boolean;
  alert_reasons: DojoAssiduidadeAlertReason[];
  by_class: DojoAssiduidadeByClass[];
}

export interface DojoAssiduidadeClass {
  class_id: string;
  class_name: string;
  sessions: number;
  students: number;
  marked: number;
  present: number;
  pct: number | null;
  alerts: number;
}

export interface DojoAttendanceStats {
  period: { from: string; to: string; days: number };
  thresholds: DojoAssiduidadeThresholds;
  overall: { marked: number; present: number; pct: number | null; alerts: number; students: number } | null;
  classes: DojoAssiduidadeClass[];
  students: DojoAssiduidadeStudent[];
  class_id?: string | null;
  schema_pending?: boolean;
}

export type DojoAssiduidadeWindowKey = "30d" | "3m" | "6m" | "12m";

export interface DojoAssiduidadeWindow {
  days: number;
  marked: number;
  present: number;
  absent: number;
  pct: number | null;
  by_class: DojoAssiduidadeByClass[];
}

export interface DojoStudentAssiduidade {
  windows: Record<DojoAssiduidadeWindowKey, DojoAssiduidadeWindow>;
  pct_30d: number | null;
  absence_streak: number;
  last_present_date: string | null;
  alert: boolean;
  alert_reasons: DojoAssiduidadeAlertReason[];
  monthly: { month: string; marked: number; present: number; pct: number | null }[];
  thresholds: DojoAssiduidadeThresholds;
}

// Faixa de start_time aceita no cadastro de turma ('HH:MM').
//
// O backend DERIVA esses limites das constantes da janela de tolerância do
// check-in (CHECKIN_WINDOW_BEFORE/AFTER_MIN): uma turma que começa na
// virada do dia ficaria com a janela vazando pro dia vizinho e o check-in
// por QR falharia justamente na hora da aula, então ele recusa no cadastro.
// Por isso a faixa vem do SERVIDOR em vez de hardcodada aqui — se a janela
// mudar lá (30/60 → 90/120 min), a dica do formulário acompanha sozinha.
//
// Opcional de propósito: backend anterior a este contrato não manda o
// campo. Sem ele o front não mostra dica e não valida nada — o 422 do
// servidor continua sendo a rede de segurança (mesmo degrade silencioso
// do painel de QR quando o settings falha).
export interface DojoClassStartTimeRange {
  min: string;
  max: string;
}

export interface DojoClassesSettings {
  qr_checkin_enabled: boolean;
  class_start_time_range?: DojoClassStartTimeRange | null;
}

export interface DojoStudentQrResponse {
  token: string;
}

// F9 — QR único do dojô (payload sem aluno embutido).
export interface DojoQrResponse {
  token: string;
}

export interface DojoCheckinPersonRef {
  id: string;
  full_name: string;
  belt_label: string | null;
}

export interface DojoCheckinClassRef {
  id: string;
  name: string;
}

export interface DojoCheckinResult {
  student: DojoCheckinPersonRef;
  class: DojoCheckinClassRef;
  date: string;
  already_checked: boolean;
}

// F9 — turma candidata devolvida em 409 AMBIGUOUS_CLASS (e.data.candidates).
export interface DojoCheckinCandidate {
  id: string;
  name: string;
  start_time: string | null;
  end_time: string | null;
}

const base = (federationId: string) => `/federation/${federationId}/dojo`;

export const karateDojoClassesApi = {
  listClasses: (federationId: string): Promise<DojoClassesListResponse> =>
    request<DojoClassesListResponse>(`${base(federationId)}/classes`),

  createClass: (federationId: string, payload: DojoClassPayload): Promise<DojoClass> =>
    request<DojoClass>(`${base(federationId)}/classes`, { method: "POST", body: payload }),

  updateClass: (federationId: string, classId: string, payload: DojoClassPayload): Promise<DojoClass> =>
    request<DojoClass>(`${base(federationId)}/classes/${classId}`, { method: "PATCH", body: payload }),

  deleteClass: (federationId: string, classId: string): Promise<{ deleted: boolean; id: string }> =>
    request<{ deleted: boolean; id: string }>(`${base(federationId)}/classes/${classId}`, { method: "DELETE" }),

  listClassStudents: (federationId: string, classId: string): Promise<DojoClassStudentsResponse> =>
    request<DojoClassStudentsResponse>(`${base(federationId)}/classes/${classId}/students`),

  enrollStudent: (federationId: string, classId: string, studentId: string): Promise<void> =>
    request<void>(`${base(federationId)}/classes/${classId}/enroll`, {
      method: "POST",
      body: { student_id: studentId },
    }),

  unenrollStudent: (federationId: string, classId: string, studentId: string): Promise<void> =>
    request<void>(`${base(federationId)}/classes/${classId}/enroll/${studentId}`, { method: "DELETE" }),

  getAttendance: (federationId: string, classId: string, date: string): Promise<DojoAttendanceResponse> =>
    request<DojoAttendanceResponse>(
      `${base(federationId)}/classes/${classId}/attendance?date=${encodeURIComponent(date)}`
    ),

  saveAttendance: (
    federationId: string,
    classId: string,
    date: string,
    records: DojoAttendanceRecord[]
  ): Promise<DojoSaveAttendanceResult> =>
    request<DojoSaveAttendanceResult>(`${base(federationId)}/classes/${classId}/attendance`, {
      method: "PUT",
      body: { date, records },
    }),

  // #1491 — excluir a chamada INTEIRA de um dia de uma turma.
  deleteAttendanceDay: (
    federationId: string,
    classId: string,
    date: string
  ): Promise<{ deleted: number; class_id: string; date: string }> =>
    request<{ deleted: number; class_id: string; date: string }>(
      `${base(federationId)}/classes/${classId}/attendance?date=${encodeURIComponent(date)}`,
      { method: "DELETE" }
    ),

  // #1491 — editar / excluir UMA presença (manual ou QR). 409
  // ATTENDANCE_CONFLICT se já existe registro na turma/data de destino.
  updateAttendance: (
    federationId: string,
    attendanceId: string,
    payload: DojoAttendanceUpdatePayload
  ): Promise<DojoAttendanceUpdated> =>
    request<DojoAttendanceUpdated>(`${base(federationId)}/attendance/${attendanceId}`, {
      method: "PATCH",
      body: payload,
    }),

  deleteAttendance: (federationId: string, attendanceId: string): Promise<{ deleted: boolean; id: string }> =>
    request<{ deleted: boolean; id: string }>(`${base(federationId)}/attendance/${attendanceId}`, { method: "DELETE" }),

  getStudentAttendanceSummary: (federationId: string, studentId: string): Promise<DojoAttendanceSummary> =>
    request<DojoAttendanceSummary>(`${base(federationId)}/students/${studentId}/attendance-summary`),

  // #1496 — assiduidade do dojô no período (padrão do backend: 30 dias).
  getAttendanceStats: (
    federationId: string,
    params: { from?: string; to?: string; class_id?: string | null } = {},
  ): Promise<DojoAttendanceStats> => {
    const q = new URLSearchParams();
    if (params.from) q.set("from", params.from);
    if (params.to) q.set("to", params.to);
    if (params.class_id) q.set("class_id", params.class_id);
    const qs = q.toString();
    return request<DojoAttendanceStats>(`${base(federationId)}/attendance/stats${qs ? `?${qs}` : ""}`);
  },

  getSettings: (federationId: string): Promise<DojoClassesSettings> =>
    request<DojoClassesSettings>(`${base(federationId)}/classes/settings`),

  // Payload restrito ao campo gravável: class_start_time_range é constante
  // derivada do backend, só leitura — o tipo impede mandar de volta.
  updateSettings: (
    federationId: string,
    payload: Pick<DojoClassesSettings, "qr_checkin_enabled">
  ): Promise<DojoClassesSettings> =>
    request<DojoClassesSettings>(`${base(federationId)}/classes/settings`, { method: "PUT", body: payload }),

  getStudentQr: (federationId: string, studentId: string): Promise<DojoStudentQrResponse> =>
    request<DojoStudentQrResponse>(`${base(federationId)}/students/${studentId}/qr`),

  // F9 — QR único do dojô: um só, estável, sem aluno embutido.
  getDojoQr: (federationId: string): Promise<DojoQrResponse> =>
    request<DojoQrResponse>(`${base(federationId)}/qr`),

  // studentId (F9): obrigatório quando `token` é o QR único do dojô;
  // omitido quando `token` é o QR pessoal do aluno (já basta).
  checkin: (federationId: string, token: string, classId?: string, studentId?: string): Promise<DojoCheckinResult> =>
    request<DojoCheckinResult>(`${base(federationId)}/classes/checkin`, {
      method: "POST",
      body: {
        token,
        ...(classId ? { class_id: classId } : {}),
        ...(studentId ? { student_id: studentId } : {}),
      },
    }),
};
