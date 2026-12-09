// ============================================================
// AURA DOJÔ — F10: exame de faixa do dojô (kyu) — cliente
//
// Base /federation/:id/dojo/graduation-exams (Aura-backend,
// src/routes/karateDojoBeltExams.js — migrations 264/265/272, EM
// PRODUÇÃO há dias sem nenhuma tela consumindo). NÃO confundir com
// /dojo/belt-exams/:examId/candidates (karateDojoFederativoApi.ts): aquele
// é o dojô SUBMETENDO candidatos à banca DA FEDERAÇÃO (faixa preta,
// dan). Este é o SENSEI graduando os próprios alunos até Marrom 1º kyu —
// ato interno do dojô, sem gate de conexão (dojô sem filiação também
// gradua os próprios alunos).
//
// Os três quesitos (Kihon/Kata/Kumite) seguem a escala OFICIAL da folha
// de exame (#1492, migration 493): ◎ circulo_duplo > 〇 circulo >
// △° triangulo_plus > △ triangulo > △— triangulo_traco > ⊗ xis (fonte:
// karateDojoBeltExamService.js, QUESITO_RANK). O valor trafega como texto
// nomeado — o símbolo é decisão de apresentação da UI, nunca do dado.
// Nada aprova/reprova sozinho pelas notas: o resultado é sempre escolha
// de quem examina (decisão da Sensei, 08/12/2026).
//
// O lançamento em lote (submitResults) é tudo-ou-nada: um item inválido
// devolve 422 com `errors: [{student_id, code, message}]` e NADA é
// gravado — diferente do idioma "skipped" de karateDojoEventsApi/
// karateDojoFederativoApi. `submitResults` propaga o ApiError como está
// (e.data.errors) para a tela decidir como mostrar por aluno.
//
// Normalização DEFENSIVA (mesmo racional dos irmãos): campo ausente vira
// null em vez de quebrar a UI ("dado faltante ≠ pendência").
//
// GAP CONHECIDO (confirmado no backend, F10 #663 — ficha de graduação do
// aluno): não existe rota "todos os resultados de UM aluno" — GET
// .../graduation-exams/:examId só devolve results[] de TODOS os alunos
// DAQUELE exame. `listStudentResults()` abaixo agrega no cliente (lista
// os exames do dojô paginados + busca cada detalhe, filtrando pelo
// student_id) — aceitável porque só roda sob demanda (ex.: ao emitir a
// ficha de graduação em PDF), nunca no mount de uma tela de listagem.
// ============================================================
import { request, BASE_URL } from "@/services/api";

export type QuesitoValue =
  | "circulo_duplo"
  | "circulo"
  | "triangulo_plus"
  | "triangulo"
  | "triangulo_traco"
  | "xis";
export type DojoBeltExamStatus = "draft" | "completed" | "cancelled";
export type DojoBeltExamResultValue = "approved" | "failed";

// ── Escada do sensei (GET /dojo/belt-ladder) ────────────────────────────

export interface BeltLadderStep {
  level: string;
  color_label: string;
  kyu: number | null;
  dan: number | null;
  label: string;
  rank: number;
  order: number | null;
  /** false só para a faixa preta — o dojô não concede. */
  grantable_by_dojo: boolean;
  /** 495: faixa preta no exame do dojô — só controle (sem federação/certificado). */
  control_only?: boolean;
}

export interface BeltLadderCeiling {
  level: string;
  kyu: number;
  label: string;
}

export interface BeltLadderResponse {
  data: BeltLadderStep[];
  count: number;
  schema: string;
  ceiling: BeltLadderCeiling | null;
  ceiling_reason: string | null;
}

// ── Exame ────────────────────────────────────────────────────────────────

export interface DojoBeltExam {
  id: string;
  dojo_id: string | null;
  federation_id: string | null;
  /** 'YYYY-MM-DD'. */
  exam_date: string | null;
  title: string | null;
  examiner_name: string | null;
  /** Local do exame (migration 493; null em backend antigo). */
  location: string | null;
  notes: string | null;
  status: DojoBeltExamStatus;
  created_by_name: string | null;
  created_at: string | null;
  updated_at: string | null;
  results_count: number;
  approved_count: number;
  failed_count: number;
  /** 494: convocados ainda sem resultado (rascunho). */
  roster_count: number;
}

/** 494: rascunho de uma linha do exame (antes do resultado). */
export interface RosterDraft {
  kihon?: QuesitoValue;
  kata?: QuesitoValue;
  kumite?: QuesitoValue;
  result?: DojoBeltExamResultValue;
  to_belt_level?: string;
  to_belt_kyu?: number;
  to_belt_dan?: number;
  request_certificate?: boolean;
  notes?: string;
}
/** Ficha marcada como sensei do dojô (migration 497). */
export interface DojoSensei {
  student_id: string;
  name: string | null;
  belt_label: string | null;
  technical_supervisor: string | null;
}

export interface RosterItem {
  student_id: string;
  name: string | null;
  belt_label: string | null;
  draft: RosterDraft;
}

export interface CreateDojoBeltExamPayload {
  /** 'YYYY-MM-DD'. */
  exam_date: string;
  title?: string;
  examiner_name?: string;
  location?: string;
  notes?: string;
}

export interface UpdateDojoBeltExamPayload {
  exam_date?: string;
  title?: string | null;
  examiner_name?: string | null;
  location?: string | null;
  notes?: string | null;
}

/** 409 HAS_HISTORY ao excluir exame com resultados: quem volta para qual faixa. */
export interface DeleteExamImpact {
  results: number;
  approved: number;
  students: { student_id: string; name: string | null; result: DojoBeltExamResultValue; to_belt: string | null; reverts_to: string | null }[];
}

export interface DeleteExamResponse {
  deleted: boolean;
  exam_id: string;
  results_deleted: number;
  belts_reverted: number;
}

// ── Histórico de exames do aluno (#1485) ────────────────────────────────

export interface TimelineBelt {
  level: string;
  kyu: number | null;
  dan: number | null;
  label: string | null;
}

export interface StudentBeltExamItem {
  /** 'exam' = exame lançado no Aura; 'past' = exame antigo lançado à mão. */
  kind: "exam" | "past";
  id: string;
  exam_id: string | null;
  result_id: string | null;
  /** 'YYYY-MM-DD'. */
  date: string | null;
  title: string | null;
  result: DojoBeltExamResultValue;
  from_belt: TimelineBelt | null;
  to_belt: TimelineBelt | null;
  quesitos: ExamResultQuesitos;
  examiner_name: string | null;
  location: string | null;
  registry_number: string | null;
  notes: string | null;
}

export interface StudentBeltExamsResponse {
  data: StudentBeltExamItem[];
  count: number;
  schema_pending: boolean;
}

export interface PastExamPayload {
  exam_date?: string;
  result?: DojoBeltExamResultValue;
  to_belt_level?: string;
  to_belt_kyu?: number | null;
  to_belt_dan?: number | null;
  from_belt_level?: string | null;
  notes?: string | null;
  /** true: a faixa atual do aluno passa a ser esta (só se aprovado). */
  update_current_belt?: boolean;
}

export interface DojoBeltExamListResponse {
  data: DojoBeltExam[];
  count: number;
  page: number;
  pageSize: number;
  schema_pending?: boolean;
}

// ── Faixa (view composta — vem pronta do backend) ──────────────────────

export interface BeltView {
  level: string;
  kyu: number | null;
  dan: number | null;
  label: string | null;
  order: number | null;
  rank: number | null;
}

export interface ExamResultQuesitos {
  kihon: QuesitoValue | null;
  kata: QuesitoValue | null;
  kumite: QuesitoValue | null;
}

export interface ExamResultCertificate {
  requested: boolean;
  order_id: string | null;
}

export interface DojoBeltExamResultRow {
  id: string;
  student_id: string;
  name: string | null;
  practitioner_id: string | null;
  federated: boolean;
  result: DojoBeltExamResultValue;
  from_belt: BeltView | null;
  /** Para reprovado: a faixa PRETENDIDA, não uma graduação. */
  to_belt: BeltView | null;
  to_belt_name: string | null;
  notes: string | null;
  belt_history_id: string | null;
  quesitos: ExamResultQuesitos;
  certificate: ExamResultCertificate;
  created_at: string | null;
}

export interface GetDojoBeltExamResponse {
  exam: DojoBeltExam | null;
  results: DojoBeltExamResultRow[];
  count: number;
  attachments: DojoBeltExamAttachment[];
}

/**
 * Um resultado do aluno já achatado com a data/título/examinador do
 * exame que o produziu — formato de saída de `listStudentResults`
 * (agregação por aluno, ver GAP CONHECIDO no topo do arquivo). Usado
 * pela Ficha de Graduação do aluno (carteira 10º ao 1º kyu, F10 #663)
 * para montar o histórico completo de UM aluno a partir de vários
 * exames do dojô.
 */
export interface StudentExamResult extends DojoBeltExamResultRow {
  exam_date: string | null;
  exam_title: string | null;
  /** karate_dojo_belt_exams.examiner_name — texto livre, mora no EXAME (não por resultado). */
  examiner_name: string | null;
}

// ── Lançamento em lote ───────────────────────────────────────────────────

export interface SubmitResultItem {
  student_id: string;
  result: DojoBeltExamResultValue;
  /** Obrigatório se result==='approved'. */
  to_belt_level?: string;
  /** Obrigatório quando to_belt_level==='marrom' (3 kyus na mesma cor). */
  to_belt_kyu?: number;
  /** 495: dan da preta de controle. */
  to_belt_dan?: number;
  request_certificate?: boolean;
  notes?: string;
  kihon?: QuesitoValue;
  kata?: QuesitoValue;
  kumite?: QuesitoValue;
}

export interface SubmitResultsDelivery {
  delivery_type?: "pickup" | "mail";
  addr_cep?: string;
  addr_logradouro?: string;
  addr_numero?: string;
  addr_complemento?: string;
  addr_cidade?: string;
  observacao?: string;
}

export interface SubmitResultsPayload {
  results: SubmitResultItem[];
  delivery?: SubmitResultsDelivery;
}

/** Item de erro do lote — 422 derruba TUDO, nada é gravado. */
export interface SubmitResultsErrorItem {
  student_id: string | null;
  code: string;
  message: string;
}

export interface AppliedResultCertificate {
  requested: boolean;
  created: boolean;
  order_id: string | null;
  reason: string | null;
  message: string | null;
}

export interface AppliedResult {
  result_id: string;
  student_id: string;
  name: string | null;
  practitioner_id: string | null;
  federated: boolean;
  result: DojoBeltExamResultValue;
  from_belt: BeltView | null;
  to_belt: BeltView | null;
  belt_history_id: string | null;
  belt_history: "created" | "reused" | null;
  /** 'ALUNO_NAO_FEDERADO' | 'SEM_FEDERACAO' | null — por que o espelho na federação não aconteceu. */
  belt_history_skipped_reason: string | null;
  student_belt_updated: boolean;
  quesitos: ExamResultQuesitos;
  certificate: AppliedResultCertificate;
}

export interface SubmitResultsSummary {
  total: number;
  approved: number;
  failed: number;
  not_federated: number;
  belt_history_created: number;
  belt_history_reused: number;
  certificates_requested: number;
  certificates_created: number;
}

export interface SubmitResultsResponse {
  exam: DojoBeltExam;
  completed: true;
  results: AppliedResult[];
  summary: SubmitResultsSummary;
  /** true quando alguma migration (colunas opcionais, quesitos inclusos) ainda não rodou neste ambiente. */
  schema_degraded?: boolean;
}

// ── Anexos (ficha/comprovante do exame — R2, karate_documents) ─────────

export interface DojoBeltExamAttachment {
  id: string;
  filename: string;
  content_type: string | null;
  size_bytes: number | null;
  note: string | null;
  uploaded_by: string | null;
  created_at: string | null;
  download_url: string;
}

export interface UploadAttachmentInput {
  /** Base64 puro, sem prefixo "data:<type>;base64,". */
  content: string;
  filename: string;
  content_type: string;
  note?: string;
}

// ── Normalização defensiva ───────────────────────────────────────────────

function str(v: any): string | null {
  return typeof v === "string" && v.length > 0 ? v : null;
}
function num(v: any): number | null {
  const n = typeof v === "string" ? parseFloat(v) : v;
  return typeof n === "number" && isFinite(n) ? n : null;
}
function bool(v: any): boolean {
  return v === true;
}

const VALID_EXAM_STATUSES: DojoBeltExamStatus[] = ["draft", "completed", "cancelled"];
const VALID_RESULTS: DojoBeltExamResultValue[] = ["approved", "failed"];
const VALID_QUESITOS: QuesitoValue[] = ["circulo_duplo", "circulo", "triangulo_plus", "triangulo", "triangulo_traco", "xis"];

function normQuesito(v: any): QuesitoValue | null {
  return VALID_QUESITOS.includes(v) ? v : null;
}

function normalizeExam(raw: any): DojoBeltExam | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw;
  return {
    id: String(r.id ?? ""),
    dojo_id: str(r.dojo_id),
    federation_id: str(r.federation_id),
    exam_date: str(r.exam_date),
    title: str(r.title),
    examiner_name: str(r.examiner_name),
    location: str(r.location),
    notes: str(r.notes),
    status: VALID_EXAM_STATUSES.includes(r.status) ? r.status : "draft",
    created_by_name: str(r.created_by_name),
    created_at: str(r.created_at),
    updated_at: str(r.updated_at),
    results_count: typeof r.results_count === "number" ? r.results_count : 0,
    approved_count: typeof r.approved_count === "number" ? r.approved_count : 0,
    failed_count: typeof r.failed_count === "number" ? r.failed_count : 0,
    roster_count: typeof r.roster_count === "number" ? r.roster_count : 0,
  };
}

function normalizeBeltView(raw: any): BeltView | null {
  if (!raw || typeof raw !== "object") return null;
  return {
    level: str(raw.level) || "",
    kyu: typeof raw.kyu === "number" ? raw.kyu : null,
    dan: typeof raw.dan === "number" ? raw.dan : null,
    label: str(raw.label),
    order: typeof raw.order === "number" ? raw.order : null,
    rank: typeof raw.rank === "number" ? raw.rank : null,
  };
}

function normalizeResultRow(raw: any): DojoBeltExamResultRow {
  const r = raw && typeof raw === "object" ? raw : {};
  const q = r.quesitos && typeof r.quesitos === "object" ? r.quesitos : {};
  const c = r.certificate && typeof r.certificate === "object" ? r.certificate : {};
  return {
    id: String(r.id ?? ""),
    student_id: String(r.student_id ?? ""),
    name: str(r.name),
    practitioner_id: str(r.practitioner_id),
    federated: bool(r.federated),
    result: VALID_RESULTS.includes(r.result) ? r.result : "failed",
    from_belt: normalizeBeltView(r.from_belt),
    to_belt: normalizeBeltView(r.to_belt),
    to_belt_name: str(r.to_belt_name),
    notes: str(r.notes),
    belt_history_id: str(r.belt_history_id),
    quesitos: { kihon: normQuesito(q.kihon), kata: normQuesito(q.kata), kumite: normQuesito(q.kumite) },
    certificate: { requested: bool(c.requested), order_id: str(c.order_id) },
    created_at: str(r.created_at),
  };
}

function normalizeAppliedResult(raw: any): AppliedResult {
  const r = raw && typeof raw === "object" ? raw : {};
  const q = r.quesitos && typeof r.quesitos === "object" ? r.quesitos : {};
  const c = r.certificate && typeof r.certificate === "object" ? r.certificate : {};
  return {
    result_id: String(r.result_id ?? ""),
    student_id: String(r.student_id ?? ""),
    name: str(r.name),
    practitioner_id: str(r.practitioner_id),
    federated: bool(r.federated),
    result: VALID_RESULTS.includes(r.result) ? r.result : "failed",
    from_belt: normalizeBeltView(r.from_belt),
    to_belt: normalizeBeltView(r.to_belt),
    belt_history_id: str(r.belt_history_id),
    belt_history: r.belt_history === "created" || r.belt_history === "reused" ? r.belt_history : null,
    belt_history_skipped_reason: str(r.belt_history_skipped_reason),
    student_belt_updated: bool(r.student_belt_updated),
    quesitos: { kihon: normQuesito(q.kihon), kata: normQuesito(q.kata), kumite: normQuesito(q.kumite) },
    certificate: {
      requested: bool(c.requested),
      created: bool(c.created),
      order_id: str(c.order_id),
      reason: str(c.reason),
      message: str(c.message),
    },
  };
}

function normalizeLadderStep(raw: any): BeltLadderStep {
  const r = raw && typeof raw === "object" ? raw : {};
  return {
    level: str(r.level) || "",
    color_label: str(r.color_label) || "",
    kyu: typeof r.kyu === "number" ? r.kyu : null,
    dan: typeof r.dan === "number" ? r.dan : null,
    label: str(r.label) || "",
    rank: typeof r.rank === "number" ? r.rank : 0,
    order: typeof r.order === "number" ? r.order : null,
    grantable_by_dojo: r.grantable_by_dojo === true,
    control_only: r.control_only === true,
  };
}

function normalizeAttachment(raw: any): DojoBeltExamAttachment {
  const r = raw && typeof raw === "object" ? raw : {};
  return {
    id: String(r.id ?? ""),
    filename: str(r.filename) || "arquivo",
    content_type: str(r.content_type),
    size_bytes: num(r.size_bytes),
    note: str(r.note),
    uploaded_by: str(r.uploaded_by),
    created_at: str(r.created_at),
    download_url: str(r.download_url) || "",
  };
}

function normalizeTimelineBelt(raw: any): TimelineBelt | null {
  if (!raw || typeof raw !== "object" || !str(raw.level)) return null;
  return {
    level: String(raw.level),
    kyu: typeof raw.kyu === "number" ? raw.kyu : null,
    dan: typeof raw.dan === "number" ? raw.dan : null,
    label: str(raw.label),
  };
}

function normalizeTimelineItem(raw: any): StudentBeltExamItem {
  const r = raw && typeof raw === "object" ? raw : {};
  const q = r.quesitos && typeof r.quesitos === "object" ? r.quesitos : {};
  return {
    kind: r.kind === "exam" ? "exam" : "past",
    id: String(r.id ?? ""),
    exam_id: str(r.exam_id),
    result_id: str(r.result_id),
    date: str(r.date),
    title: str(r.title),
    result: VALID_RESULTS.includes(r.result) ? r.result : "approved",
    from_belt: normalizeTimelineBelt(r.from_belt),
    to_belt: normalizeTimelineBelt(r.to_belt),
    quesitos: { kihon: normQuesito(q.kihon), kata: normQuesito(q.kata), kumite: normQuesito(q.kumite) },
    examiner_name: str(r.examiner_name),
    location: str(r.location),
    registry_number: str(r.registry_number),
    notes: str(r.notes),
  };
}

function qs(params: Record<string, string | undefined>): string {
  const parts: string[] = [];
  for (const k of Object.keys(params)) {
    const v = params[k];
    if (v != null && v !== "") parts.push(`${encodeURIComponent(k)}=${encodeURIComponent(v)}`);
  }
  return parts.length ? `?${parts.join("&")}` : "";
}

const base = (federationId: string) => `/federation/${federationId}/dojo`;

/** Teto de páginas ao agregar exames de um aluno em listStudentResults — trava de segurança. */
const LIST_STUDENT_RESULTS_MAX_PAGES = 20;
const LIST_STUDENT_RESULTS_PAGE_SIZE = 50;

export const karateDojoBeltExamApi = {
  /** GET /dojo/belt-ladder — o que o sensei pode conceder (preta já vem marcada grantable_by_dojo:false). */
  getBeltLadder: async (federationId: string): Promise<BeltLadderResponse> => {
    const res = await request<any>(`${base(federationId)}/belt-ladder`);
    const data = Array.isArray(res?.data) ? res.data.map(normalizeLadderStep) : [];
    return {
      data,
      count: typeof res?.count === "number" ? res.count : data.length,
      schema: str(res?.schema) || "fpkt_shotokan",
      ceiling: res?.ceiling && typeof res.ceiling === "object"
        ? { level: str(res.ceiling.level) || "marrom", kyu: num(res.ceiling.kyu) || 1, label: str(res.ceiling.label) || "Marrom 1º kyu" }
        : null,
      ceiling_reason: str(res?.ceiling_reason),
    };
  },

  listExams: async (
    federationId: string,
    opts: { status?: DojoBeltExamStatus; page?: number; pageSize?: number } = {}
  ): Promise<DojoBeltExamListResponse> => {
    const res = await request<any>(
      `${base(federationId)}/graduation-exams${qs({
        status: opts.status,
        page: opts.page != null ? String(opts.page) : undefined,
        pageSize: opts.pageSize != null ? String(opts.pageSize) : undefined,
      })}`
    );
    const data = Array.isArray(res?.data) ? res.data.map(normalizeExam).filter(Boolean) as DojoBeltExam[] : [];
    return {
      data,
      count: typeof res?.count === "number" ? res.count : data.length,
      page: typeof res?.page === "number" ? res.page : 1,
      pageSize: typeof res?.pageSize === "number" ? res.pageSize : data.length,
      schema_pending: res?.schema_pending === true,
    };
  },

  getExam: async (federationId: string, examId: string): Promise<GetDojoBeltExamResponse> => {
    const res = await request<any>(`${base(federationId)}/graduation-exams/${examId}`);
    return {
      exam: normalizeExam(res?.exam),
      results: Array.isArray(res?.results) ? res.results.map(normalizeResultRow) : [],
      count: typeof res?.count === "number" ? res.count : 0,
      attachments: Array.isArray(res?.attachments) ? res.attachments.map(normalizeAttachment) : [],
    };
  },

  /**
   * Agrega TODOS os resultados de um aluno em todos os exames do dojô
   * (ver GAP CONHECIDO no topo do arquivo e StudentExamResult, acima):
   * não existe rota "todos os resultados de UM aluno" no backend. Lista
   * os exames paginados (listExams), busca o detalhe de cada um
   * (getExam) e filtra pelo student_id. Ordena por exam_date asc.
   *
   * Roda só sob demanda (ex.: ao emitir a Ficha de Graduação em PDF —
   * components/karate/dojoAlunos/FichaGraduacaoSection.tsx), nunca no
   * mount de uma tela de listagem — evitaria N+1 requests toda vez que
   * o sensei abre a ficha de um aluno.
   *
   * Falha ao listar uma página encerra a agregação com o que já foi
   * coletado; falha ao buscar o detalhe de um exame individual só deixa
   * aquele exame de fora (não derruba os demais).
   */
  listStudentResults: async (federationId: string, studentId: string): Promise<StudentExamResult[]> => {
    const out: StudentExamResult[] = [];
    let page = 1;
    for (let i = 0; i < LIST_STUDENT_RESULTS_MAX_PAGES; i++) {
      let list: DojoBeltExamListResponse;
      try {
        list = await karateDojoBeltExamApi.listExams(federationId, { page, pageSize: LIST_STUDENT_RESULTS_PAGE_SIZE });
      } catch {
        break;
      }
      const exams = list?.data || [];
      if (!exams.length) break;
      const details = await Promise.all(
        exams.map((e) => karateDojoBeltExamApi.getExam(federationId, e.id).catch(() => null))
      );
      for (const d of details) {
        if (!d || !d.exam) continue;
        const hit = (d.results || []).find((r) => r.student_id === studentId);
        if (hit) out.push({ ...hit, exam_date: d.exam.exam_date, exam_title: d.exam.title, examiner_name: d.exam.examiner_name });
      }
      if (exams.length < LIST_STUDENT_RESULTS_PAGE_SIZE) break;
      page += 1;
    }
    out.sort((a, b) => (a.exam_date || "").localeCompare(b.exam_date || ""));
    return out;
  },

  createExam: async (federationId: string, payload: CreateDojoBeltExamPayload): Promise<DojoBeltExam> => {
    const res = await request<any>(`${base(federationId)}/graduation-exams`, { method: "POST", body: payload });
    const exam = normalizeExam(res?.exam);
    if (!exam) throw new Error("Resposta inesperada do servidor ao criar o exame.");
    return exam;
  },

  updateExam: async (
    federationId: string,
    examId: string,
    payload: UpdateDojoBeltExamPayload
  ): Promise<GetDojoBeltExamResponse> => {
    const res = await request<any>(`${base(federationId)}/graduation-exams/${examId}`, {
      method: "PATCH",
      body: payload,
    });
    return {
      exam: normalizeExam(res?.exam),
      results: Array.isArray(res?.results) ? res.results.map(normalizeResultRow) : [],
      count: typeof res?.count === "number" ? res.count : 0,
      attachments: [],
    };
  },

  cancelExam: async (federationId: string, examId: string): Promise<GetDojoBeltExamResponse> => {
    const res = await request<any>(`${base(federationId)}/graduation-exams/${examId}/cancel`, { method: "POST" });
    return {
      exam: normalizeExam(res?.exam),
      results: Array.isArray(res?.results) ? res.results.map(normalizeResultRow) : [],
      count: typeof res?.count === "number" ? res.count : 0,
      attachments: [],
    };
  },

  /**
   * O LANÇAMENTO EM LOTE. Tudo-ou-nada: 422 derruba o lote inteiro e NADA
   * é gravado — a exceção propaga como ApiError com `e.data.errors:
   * [{student_id, code, message}]` (ver services/api.ts#ApiError). A tela
   * decide como mostrar cada erro por aluno; este client não engole nada.
   */
  submitResults: async (
    federationId: string,
    examId: string,
    payload: SubmitResultsPayload
  ): Promise<SubmitResultsResponse> => {
    const res = await request<any>(`${base(federationId)}/graduation-exams/${examId}/results`, {
      method: "POST",
      body: payload,
      // Lote pode disparar N pedidos de certificado sequenciais depois do
      // commit (requestCertificates) — teto maior que o default de 10s.
      timeout: 30000,
    });
    const exam = normalizeExam(res?.exam);
    if (!exam) throw new Error("Resposta inesperada do servidor ao lançar o resultado.");
    const results = Array.isArray(res?.results) ? res.results.map(normalizeAppliedResult) : [];
    const s = res?.summary && typeof res.summary === "object" ? res.summary : {};
    return {
      exam,
      completed: true,
      results,
      summary: {
        total: num(s.total) ?? results.length,
        approved: num(s.approved) ?? 0,
        failed: num(s.failed) ?? 0,
        not_federated: num(s.not_federated) ?? 0,
        belt_history_created: num(s.belt_history_created) ?? 0,
        belt_history_reused: num(s.belt_history_reused) ?? 0,
        certificates_requested: num(s.certificates_requested) ?? 0,
        certificates_created: num(s.certificates_created) ?? 0,
      },
      schema_degraded: res?.schema_degraded === true,
    };
  },

  listAttachments: async (federationId: string, examId: string): Promise<DojoBeltExamAttachment[]> => {
    const res = await request<any>(`${base(federationId)}/graduation-exams/${examId}/attachments`);
    return Array.isArray(res?.data) ? res.data.map(normalizeAttachment) : [];
  },

  uploadAttachments: async (
    federationId: string,
    examId: string,
    files: UploadAttachmentInput[]
  ): Promise<DojoBeltExamAttachment[]> => {
    const res = await request<any>(`${base(federationId)}/graduation-exams/${examId}/attachments`, {
      method: "POST",
      body: files.length === 1 ? files[0] : { files },
      timeout: 20000,
    });
    return Array.isArray(res?.data) ? res.data.map(normalizeAttachment) : [];
  },

  /**
   * DELETE do exame (#1484). Sem `confirm` e com resultados → ApiError 409
   * `HAS_HISTORY` com `e.data.impact` (DeleteExamImpact). Com confirm=true
   * desfaz as graduações (faixa volta) e apaga exame, resultados e anexos.
   */
  deleteExam: async (federationId: string, examId: string, confirm = false): Promise<DeleteExamResponse> => {
    const res = await request<any>(
      `${base(federationId)}/graduation-exams/${examId}${confirm ? "?confirm=true" : ""}`,
      { method: "DELETE" }
    );
    return {
      deleted: res?.deleted === true,
      exam_id: String(res?.exam_id ?? examId),
      results_deleted: num(res?.results_deleted) ?? 0,
      belts_reverted: num(res?.belts_reverted) ?? 0,
    };
  },

  /** Tira UM aluno do exame (a faixa volta se a graduação tinha sido dele). */
  deleteResult: async (federationId: string, examId: string, resultId: string): Promise<{ deleted: boolean }> => {
    const res = await request<any>(`${base(federationId)}/graduation-exams/${examId}/results/${resultId}`, {
      method: "DELETE",
    });
    return { deleted: res?.deleted === true };
  },

  /** 494: convocados do exame (lista salva antes do resultado). */
  /**
   * "Solicitação de Diplomas (Kyu)" da JKA-SP preenchida (Word). Download
   * autenticado (fetch manual com o Bearer, como os CSVs da saúde da rede).
   * aprovados = quantos entraram no documento (header X-Aura-Aprovados).
   */
  downloadKyuRequestDocx: async (
    federationId: string,
    examId: string
  ): Promise<{ blob: Blob; aprovados: number; filename: string }> => {
    // Import tardio: o store de auth importa a camada de API (evita ciclo).
    const { useAuthStore } = await import("@/stores/auth");
    const token = useAuthStore.getState().token;
    const res = await fetch(`${BASE_URL}${base(federationId)}/graduation-exams/${examId}/export/kyu-request.docx`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) throw new Error(`Erro ${res.status}`);
    const aprovados = Number(res.headers.get("X-Aura-Aprovados") || "0") || 0;
    const m = /filename="([^"]+)"/.exec(res.headers.get("Content-Disposition") || "");
    return { blob: await res.blob(), aprovados, filename: m ? m[1] : "solicitacao_kyu.docx" };
  },

  /** Fichas marcadas como sensei (Professor(es) + Supervisor Técnico do Word). */
  listSenseis: async (federationId: string): Promise<{ data: DojoSensei[]; schema_pending: boolean }> => {
    const res = await request<any>(`${base(federationId)}/senseis`);
    const data: DojoSensei[] = Array.isArray(res?.data)
      ? res.data
          .filter((r: any) => r && typeof r.student_id === "string")
          .map((r: any) => ({
            student_id: r.student_id,
            name: typeof r.name === "string" ? r.name : null,
            belt_label: typeof r.belt_label === "string" ? r.belt_label : null,
            technical_supervisor: typeof r.technical_supervisor === "string" ? r.technical_supervisor : null,
          }))
      : [];
    return { data, schema_pending: res?.schema_pending === true };
  },

  /** Marca a ficha como sensei (ou atualiza o supervisor técnico). */
  setSensei: async (federationId: string, studentId: string, technicalSupervisor: string | null): Promise<void> => {
    await request<any>(`${base(federationId)}/students/${studentId}/sensei`, {
      method: "PUT",
      body: { technical_supervisor: technicalSupervisor },
    });
  },

  /** Desmarca (a ficha do aluno continua intacta). */
  unsetSensei: async (federationId: string, studentId: string): Promise<void> => {
    await request<any>(`${base(federationId)}/students/${studentId}/sensei`, { method: "DELETE" });
  },

  getRoster: async (federationId: string, examId: string): Promise<{ data: RosterItem[]; schema_pending: boolean }> => {
    const res = await request<any>(`${base(federationId)}/graduation-exams/${examId}/roster`);
    const data: RosterItem[] = Array.isArray(res?.data)
      ? res.data
          .filter((r: any) => r && typeof r.student_id === "string")
          .map((r: any) => ({
            student_id: r.student_id,
            name: typeof r.name === "string" ? r.name : null,
            belt_label: typeof r.belt_label === "string" ? r.belt_label : null,
            draft: r.draft && typeof r.draft === "object" ? r.draft : {},
          }))
      : [];
    return { data, schema_pending: res?.schema_pending === true };
  },

  /** 494: salva a lista inteira de convocados (substitui). */
  saveRoster: async (
    federationId: string,
    examId: string,
    items: { student_id: string; draft: RosterDraft }[]
  ): Promise<{ saved: number }> => {
    const res = await request<any>(`${base(federationId)}/graduation-exams/${examId}/roster`, {
      method: "PUT",
      body: { items },
    });
    return { saved: typeof res?.saved === "number" ? res.saved : 0 };
  },

  /** Linha do tempo de exames do aluno: exames do Aura + exames antigos. */
  getStudentBeltExams: async (federationId: string, studentId: string): Promise<StudentBeltExamsResponse> => {
    const res = await request<any>(`${base(federationId)}/students/${studentId}/belt-exams`);
    const data = Array.isArray(res?.data) ? res.data.map(normalizeTimelineItem) : [];
    return { data, count: data.length, schema_pending: res?.schema_pending === true };
  },

  createPastExam: async (federationId: string, studentId: string, payload: PastExamPayload): Promise<StudentBeltExamItem> => {
    const res = await request<any>(`${base(federationId)}/students/${studentId}/past-exams`, {
      method: "POST",
      body: payload,
    });
    return normalizeTimelineItem(res?.item);
  },

  updatePastExam: async (
    federationId: string,
    studentId: string,
    pastId: string,
    payload: PastExamPayload
  ): Promise<StudentBeltExamItem> => {
    const res = await request<any>(`${base(federationId)}/students/${studentId}/past-exams/${pastId}`, {
      method: "PATCH",
      body: payload,
    });
    return normalizeTimelineItem(res?.item);
  },

  deletePastExam: async (federationId: string, studentId: string, pastId: string): Promise<{ deleted: boolean }> => {
    const res = await request<any>(`${base(federationId)}/students/${studentId}/past-exams/${pastId}`, {
      method: "DELETE",
    });
    return { deleted: res?.deleted === true };
  },

  deleteAttachment: async (
    federationId: string,
    examId: string,
    docId: string
  ): Promise<{ deleted: boolean; id: string }> =>
    request<{ deleted: boolean; id: string }>(
      `${base(federationId)}/graduation-exams/${examId}/attachments/${docId}`,
      { method: "DELETE" }
    ),
};
