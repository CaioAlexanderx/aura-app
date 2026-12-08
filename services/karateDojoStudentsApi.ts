// ============================================================
// AURA DOJÔ — F2: Alunos do dojô (registro PRÓPRIO) + responsáveis
//
// Cliente tipado do Aura-backend PR #403 (src/routes/karateDojoStudents.js,
// migration 242). Base: /federation/:id/dojo — Bearer = JWT normal do app
// via request() core (Canal A; o portal Canal B é somente leitura e NÃO
// usa este service).
//
// DECISÃO CENTRAL (F2): o aluno do dojô NÃO é o praticante federado
// (karate_practitioners/customers). É registro próprio em
// karate_dojo_students; practitioner_id fica NULL até o modelo de sync
// com a FPKT ser definido.
//
// F5a (Aura-backend#425 + migration 253): o sensei DECLARA se o aluno é
// federado; a federação CONFIRMA. Não federado = privado do dojô
// (mensalidade/turma/presença). Federado = existe também no cadastro da
// federação. practitioner_id deixa de ser sempre NULL: passa a apontar
// pro praticante assim que o vínculo é efetivado (número FPKT existente
// OU aprovação de uma solicitação — a aprovação em si é tratada pelo
// fluxo de filiação, não por este service).
//
// F5b (30/07 — Aura-backend#447 + migration 262): DECISÃO DE PRODUTO —
// o fluxo de informação SOBE (dojô → federação). O dojô é fonte da
// identidade da pessoa; vincular um aluno a um praticante passa a dar ao
// dojô o direito de sobrescrever a ficha daquela pessoa na federação. Até
// aqui, POST .../federate com { fpkt_number } vinculava IMEDIATO — o
// backend gravava antes de qualquer conferência (achado em prod: aluna de
// 12 anos vinculada a praticante nascido em 2020, CPF diferente, sem
// aviso algum). Agora a MESMA rota primeiro faz PREVIEW (não grava) e só
// grava com { fpkt_number, confirm: true, resolution }. Ver
// previewFederateByNumber/confirmFederateByNumber abaixo.
//
// F7.0 (30/07 — Aura-backend#446/#447/#448 + migration 262): o aluno do
// dojô ganhou os campos que faltavam para o dojô SER a fonte da
// identidade: rg + endereço completo (zip_code/street/number/complement/
// neighborhood/city/state) — mesmo vocabulário que o lado da federação já
// usa (customers), para a sincronização dojô→federação (F7.2) ser cópia
// coluna-a-coluna. Foto NÃO entra aqui: karate_dojo_students não tem
// endpoint de upload próprio (photo_url é campo morto desde a 242) — sem
// endpoint, não há UI a construir.
//
// F8.2 (01/08 — pedido do Caio: ficha do aluno igual à ficha do
// praticante da federação; endpoint de foto criado em PR paralelo do
// backend, mesmo padrão do upload de foto do praticante): o aluno ganha
// um campo PERMANENTE de foto (karate_photo_url, gravado pelo backend
// após o upload — mesmo racional de karate_photo_url no praticante) e o
// endpoint dedicado POST .../students/:sid/photo (uploadStudentPhoto,
// abaixo). O antigo `photo_url` (campo morto da 242, nunca teve endpoint)
// segue aqui só por compatibilidade — não usar para leitura/escrita novas.
//
// F11 (09/08/2026 — migration 274): parâmetro `tag_id` em listStudents —
// filtro SERVER-SIDE (diferente de status/belt/federated em
// AlunosList.tsx, que são client-side sobre a lista já carregada): tags
// não vêm embutidas no shape de DojoStudent abaixo, então filtrar por tag
// exige um round-trip novo ao backend a cada troca de tag (MeusAlunosTab
// refaz o listStudents com tag_id, não filtra localmente). O CRUD de
// tags em si (criar/renomear/desativar/atribuir) vive em
// services/karateDojoTagsApi.ts — não duplicado aqui.
//
// Vive num service pequeno separado: karateApi.ts tem 125 KB e a regra
// da casa é edição cirúrgica (mesmo racional do karateDojoInfoApi).
//
// Regra da casa "dado faltante ≠ pendência": todo campo além de
// full_name é opcional — o backend só recusa dado INVÁLIDO (422) e
// menor de 18 sem responsável (422 MENOR_SEM_RESPONSAVEL, LGPD).
//
// QA prod 30/07 (item 1, regressão): Aura-backend#429 introduziu
// paginação em GET .../students (default limit=100, máximo 500 — antes
// era LIMIT 1000 fixo, sem paginação real). Dojô com >100 alunos via só
// os 100 primeiros, e busca/filtros da tela (client-side) não alcançam
// quem ficou de fora. `limit`/`offset` abaixo deixam o caller pedir o
// teto (DOJO_STUDENTS_MAX_LIMIT); paginação real fica pra depois; por
// ora, ninguém pode sumir em silêncio.
// ============================================================
import { request } from "@/services/api";

export type DojoStudentStatus = "active" | "inactive";
export type DojoStudentSex = "M" | "F" | "other";
/** 'none' (nunca pediu) · 'pending' (solicitação enviada à federação) · 'linked' (federado). */
export type DojoStudentFederationLinkStatus = "none" | "pending" | "linked";

export interface DojoGuardian {
  id: string;
  full_name: string;
  cpf: string | null;
  phone: string | null;
  email: string | null;
  relationship: string | null;
  /** Presente no GET /guardians (contagem de alunos vinculados). */
  students_count?: number;
  created_at?: string;
  updated_at?: string;
}

/** Responsável embutido no aluno (lista traz um subconjunto; ficha traz cpf/email também). */
export interface DojoStudentGuardianRef {
  id: string;
  full_name: string | null;
  phone: string | null;
  relationship: string | null;
  cpf?: string | null;
  email?: string | null;
  /** #1487 — na lista `guardians`: true = responsável FINANCEIRO (quem paga; espelha guardian_id). */
  is_primary?: boolean;
}

/** #1487 — item da lista `guardians` no POST/PATCH do aluno. */
export interface DojoStudentGuardianLinkPayload {
  guardian_id: string;
  relationship?: string | null;
  /** true = responsável FINANCEIRO (exatamente um; sem marcação, o 1º da lista). */
  is_primary: boolean;
}

export interface DojoStudent {
  id: string;
  full_name: string;
  /** 'YYYY-MM-DD' (date puro — NUNCA new Date() direto; parse manual). */
  birth_date: string | null;
  /** Idade computada pelo backend (tz-safe). */
  age: number | null;
  cpf: string | null;
  /** F7.0 (migration 262) — o dojô é fonte da identidade da pessoa. */
  rg: string | null;
  sex: DojoStudentSex | null;
  phone: string | null;
  email: string | null;
  /** F7.0 (migration 262) — mesmo vocabulário de customers, para a sincronização F7.2 ser cópia coluna-a-coluna. */
  zip_code: string | null;
  street: string | null;
  number: string | null;
  complement: string | null;
  neighborhood: string | null;
  city: string | null;
  state: string | null;
  /** Campo morto desde a migration 242 (nunca teve endpoint de upload) — mantido só por compatibilidade. Não usar para leitura/escrita novas; ver karate_photo_url abaixo. */
  photo_url: string | null;
  /**
   * F8.2 (01/08/2026) — foto do aluno, mesmo padrão do karate_photo_url do
   * praticante: gravado pelo backend após POST .../students/:id/photo
   * (uploadStudentPhoto, abaixo). Este é o campo PERMANENTE a usar na UI
   * (preview da ficha, avatar) — `photo_url` acima é legado/morto.
   */
  karate_photo_url: string | null;
  /**
   * F10 (migration 272) — filiação (identidade), NÃO o responsável
   * financeiro/legal (guardian_*, abaixo). Mãe e pai podem ser pessoas
   * diferentes do responsável que paga/recebe cobrança; saem na ficha de
   * graduação (carteira de graduação impressa).
   */
  mother_name: string | null;
  father_name: string | null;
  /**
   * #1486 (migration 492) — profissão, texto livre opcional (até 80
   * caracteres). Antes da migration o backend devolve null.
   */
  occupation: string | null;
  belt_label: string | null;
  belt_order: number | null;
  status: DojoStudentStatus;
  guardian_id: string | null;
  /** Responsável FINANCEIRO (o principal da lista) — shape legado. */
  guardian: DojoStudentGuardianRef | null;
  /**
   * #1487 / F13 (migration 280) — TODOS os responsáveis (mãe, pai...), o
   * financeiro marcado com is_primary. Vem na ficha (GET /students/:id) e
   * na resposta do POST/PATCH; a LISTA de alunos não traz.
   */
  guardians?: DojoStudentGuardianRef[];
  consent_lgpd: boolean;
  notes: string | null;
  /**
   * Vínculo com a FPKT (F5a) — só deixa de ser null quando o vínculo é
   * EFETIVADO (número FPKT existente ou solicitação aprovada). O sensei
   * DECLARA (`federated`); a federação CONFIRMA.
   */
  practitioner_id: string | null;
  /** true quando o aluno existe também no cadastro da federação. */
  federated: boolean;
  /** Número FPKT do praticante vinculado (null se não federado). */
  fpkt_number: string | null;
  /** Nome do praticante na federação (pode divergir do nome cadastrado no dojô). */
  practitioner_name: string | null;
  federation_link_status: DojoStudentFederationLinkStatus;
  /** 'YYYY-MM-DD'. */
  enrolled_at: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface DojoStudentsSummaryBelt {
  belt_label: string | null;
  belt_order: number | null;
  count: number;
}

export interface DojoStudentsSummary {
  total: number;
  active: number;
  inactive: number;
  /** Só alunos ATIVOS contam na pirâmide (regra do backend). */
  by_belt: DojoStudentsSummaryBelt[];
}

export interface DojoStudentsListResponse {
  data: DojoStudent[];
  count: number;
  summary?: DojoStudentsSummary;
  /** true quando a migration 242 ainda não rodou (lista vem vazia). */
  schema_pending?: boolean;
}

export interface DojoGuardiansListResponse {
  data: DojoGuardian[];
  count: number;
  schema_pending?: boolean;
}

/**
 * Payload de criação/edição. Campo ausente (undefined) = não mexe;
 * null/"" = limpa. Espelha validateStudentPayload do backend.
 */
export interface DojoStudentPayload {
  full_name?: string;
  birth_date?: string | null;
  cpf?: string | null;
  /** F7.0 (migration 262). */
  rg?: string | null;
  /** F10 (migration 272) — filiação (identidade); distinto de guardian_id (responsável financeiro/legal). */
  mother_name?: string | null;
  father_name?: string | null;
  /** #1486 (migration 492) — profissão; null/"" apaga. Máx. 80 caracteres. */
  occupation?: string | null;
  sex?: DojoStudentSex | null;
  phone?: string | null;
  email?: string | null;
  /** F7.0 (migration 262) — endereço completo, mesmo vocabulário de customers. */
  zip_code?: string | null;
  street?: string | null;
  number?: string | null;
  complement?: string | null;
  neighborhood?: string | null;
  city?: string | null;
  state?: string | null;
  photo_url?: string | null;
  belt_label?: string | null;
  belt_order?: number | null;
  status?: DojoStudentStatus;
  guardian_id?: string | null;
  /**
   * #1487 — substitui o CONJUNTO de responsáveis do aluno. Quando vem,
   * manda sobre guardian_id (o backend aponta guardian_id pro financeiro).
   * Só envie com a lista COMPLETA em mãos (senão apaga quem ficou de fora).
   */
  guardians?: DojoStudentGuardianLinkPayload[];
  consent_lgpd?: boolean;
  notes?: string | null;
  enrolled_at?: string | null;
}

export interface DojoGuardianPayload {
  full_name?: string;
  cpf?: string | null;
  phone?: string | null;
  email?: string | null;
  relationship?: string | null;
}

/**
 * Linha do import em lote (já parseada pelo front — o backend não lê arquivo).
 *
 * ATENÇÃO: as chaves NÃO seguem o português da planilha do dojô — elas
 * seguem o que o import do backend (Aura-backend#480 / F12, mergeado em
 * 10/08/2026) espera. O de-para "cabeçalho da planilha → chave daqui"
 * mora em HEADER_MAP, em components/karate/dojoAlunos/ImportAlunosModal.tsx:
 *
 *   Nome           → full_name      Graduação KYU → belt_label
 *   Academia       → academia       Ativo         → status
 *   Data Nascimento→ birth_date     RG            → rg
 *   CPF            → cpf            Pai           → father_name
 *   Mãe            → mother_name    Telefone      → phone
 *   Endereço       → address        CEP           → zip_code
 *   Bairro         → neighborhood   Cidade        → city
 *   Email          → email
 *
 * Esta interface é o GARGALO TIPADO do importador: rowsToImport indexa o
 * objeto da linha por `keyof DojoImportRow`, então campo que não estiver
 * aqui simplesmente não é carregado, por mais que HEADER_MAP conheça o
 * cabeçalho. Foi exatamente o que aconteceu com a planilha do Areikan
 * (484 alunos, 15 colunas) até 12/08/2026.
 *
 * Todos os valores vão CRUS (texto como está na planilha) — o backend é
 * quem normaliza telefone com máscara quebrada, CPF com DV inválido
 * (warning, não bloqueio), número grudado no endereço e grafia de faixa.
 * A única exceção é birth_date, convertida para ISO por ser FORMATO de
 * data, não normalização de dado.
 */
export interface DojoImportRow {
  full_name: string;
  /** 'YYYY-MM-DD' (o front converte DD/MM/AAAA; formato desconhecido vai cru + warning). */
  birth_date?: string | null;
  cpf?: string | null;
  /** F12 — coluna "RG" da planilha. */
  rg?: string | null;
  phone?: string | null;
  email?: string | null;
  /** Coluna "Graduação KYU"/"Faixa" — texto livre; o backend resolve a grafia. */
  belt_label?: string | null;
  /** F12 — coluna "Academia": vira TAG do aluno (karate_dojo_tags, migration 274). */
  academia?: string | null;
  /** F12 — coluna "Ativo" (Sim/Não, Ativo/Inativo…); o backend interpreta e grava active/inactive. */
  status?: string | null;
  /** F12 — coluna "Pai" (filiação/identidade, não o responsável financeiro). */
  father_name?: string | null;
  /** F12 — coluna "Mãe". O backend DERIVA o responsável do menor daqui quando não há guardian_name (cai no pai se a mãe estiver vazia). */
  mother_name?: string | null;
  /** F12 — coluna "Endereço" inteira, inclusive número grudado; o backend separa em street/number. */
  address?: string | null;
  /** F12 — coluna "CEP". */
  zip_code?: string | null;
  /** F12 — coluna "Bairro". */
  neighborhood?: string | null;
  /** F12 — coluna "Cidade". */
  city?: string | null;
  /** Legado (planilhas que já traziam a coluna "Responsável") — vence a derivação por mãe/pai. */
  guardian_name?: string | null;
  guardian_phone?: string | null;
}

export interface DojoImportWarning {
  row: number;
  code: string;
  message: string;
}

export interface DojoImportResult {
  created: number;
  skipped: number;
  warnings: DojoImportWarning[];
}

/**
 * Teto de linhas que o ENDPOINT aceita numa chamada (validação do
 * Aura-backend#480). Nada a ver com o que o front manda de verdade — ver
 * DOJO_IMPORT_MAX_ROWS abaixo, que é bem menor por causa do TEMPO, não do
 * limite do backend. Mantido exportado para documentar o contrato.
 */
export const DOJO_IMPORT_BACKEND_MAX_ROWS = 500;

/**
 * Linhas por requisição de import — o front fatia a planilha em partes
 * deste tamanho.
 *
 * 13/08/2026 — MEDIÇÃO DE PRODUÇÃO (import real dos 484 alunos do dojô
 * Areikan, o primeiro dojô de verdade): MAIS DE 60 SEGUNDOS para 100
 * linhas. Cada aluno custa ~10 idas ao banco (aluno + responsável + tag
 * de academia + deduplicação por CPF + …), então o custo é linear no
 * NÚMERO DE LINHAS, não no tamanho do payload — dobrar a parte dobra o
 * tempo, e não existe ganho de escala que salve um lote grande.
 *
 * Com esse custo, o valor antigo (500 = o teto do backend) NUNCA cabia no
 * timeout de 60 s do request abaixo: precisaria de ~5 minutos. Na prática
 * o dono do dojô quebrou a planilha em 5 arquivos de ~100 linhas na mão e
 * os 5 mostraram erro de tempo esgotado — 4 gravaram assim mesmo, 1 não
 * gravou nada, e só dava para saber qual foi qual consultando o banco.
 *
 * 40 linhas × ~0,6 s/linha ≈ 25 s, ou seja ~2,4× de folga dentro dos
 * mesmos 60 s — sobra espaço para dojô em horário de pico e para a
 * planilha "pesada" (todas as 15 colunas preenchidas, que é justamente o
 * caso do Areikan). Subir para 50 ainda caberia (~30 s), mas encosta
 * demais no teto para o ganho de uma requisição a menos a cada 8.
 *
 * Efeito colateral bom: 484 linhas viram 13 partes em vez de 1 — o
 * "Parte X de Y" passa a andar e o operador vê ALUNOS CONFIRMADOS
 * subindo, em vez de encarar uma tela parada por um minuto inteiro.
 */
export const DOJO_IMPORT_MAX_ROWS = 40;

/**
 * Teto de itens por página aceito por GET .../students (Aura-backend#429:
 * default 100, máximo 500). Paginação real ainda não existe no front —
 * telas que precisam da lista inteira do dojô pedem este teto de uma vez
 * (500 cobre folgadamente o dojô típico; acima disso, item de paginação
 * de verdade fica pra outra tarefa — ver DojoStudentsListResponse.count).
 */
export const DOJO_STUDENTS_MAX_LIMIT = 500;

// ── F5a: solicitação de filiação (Aura-backend#425 + migration 253) ─────

/** POST .../federate com { request: true, ...ficha } — cria pedido; a federação decide depois. */
export interface FederateByRequestResult {
  linked: false;
  request_id: string;
  status: "pending";
}

/**
 * Ficha H1 exigida pela federação na solicitação de filiação — TODOS os
 * campos abaixo são obrigatórios (o backend valida com 422). guardian_*
 * só entra quando o aluno é menor de 18 (LGPD — mesma regra do cadastro
 * próprio do dojô).
 */
export interface FederationRequestPayload {
  full_name: string;
  /** 'YYYY-MM-DD'. */
  birth_date: string;
  sex: DojoStudentSex;
  cpf: string;
  rg: string;
  phone: string;
  email: string;
  claimed_belt: string;
  zip_code: string;
  street: string;
  number: string;
  neighborhood: string;
  city: string;
  state: string;
  guardian_name?: string;
  guardian_phone?: string;
  guardian_relationship?: string;
}

// ── F5b: vínculo por número FPKT — PREVIEW (não grava) + CONFIRM (grava) ──
// (Aura-backend#447 + migration 262 — ver nota de decisão no topo do
// arquivo). Mesma rota POST .../students/:sid/federate: sem `confirm`,
// devolve o praticante encontrado e a comparação campo a campo, SEM
// gravar nada; com `confirm: true`, grava.

export type FederationCompareSide = "dojo" | "federation";

/** Praticante encontrado ao pré-visualizar/confirmar o vínculo por número FPKT. */
export interface FederationPractitionerInfo {
  id: string;
  name: string;
  fpkt_number: string;
  dojo_id: string | null;
  dojo_name: string | null;
  is_active: boolean;
  identity_managed_by: string | null;
}

/** Um dos campos comparados dojô × federação (sempre 15, nome/nascimento/CPF/RG/sexo/telefone/e-mail/endereço por campo/foto). */
export interface FederationComparisonField {
  field: string;
  label: string;
  dojo_value: string | null;
  federation_value: string | null;
  /** Dado ausente de um lado NUNCA é divergência (regra da casa: ausente ≠ inválido). */
  diverges: boolean;
  /** "dojo" | "federation" | null (null quando os dois lados estão vazios ou iguais). */
  suggested: FederationCompareSide | null;
}

/** Motivo pelo qual a confirmação está bloqueada (ex.: CPF_CONFLITANTE — sem override possível). */
export interface FederationBlocker {
  code: string;
  message: string;
}

/** Resposta do preview (não grava nada). */
export interface FederatePreviewResult {
  preview: true;
  practitioner: FederationPractitionerInfo;
  /** true quando o praticante já está federado em OUTRO dojô — vincular aqui transfere. */
  is_transfer: boolean;
  /** false → a confirmação fica indisponível; ver `blockers`. */
  can_link: boolean;
  blockers: FederationBlocker[];
  comparison: FederationComparisonField[];
}

/** field → qual lado vale ("dojo" | "federation"); campo omitido usa o `suggested` do preview. */
export type FederationResolution = Record<string, FederationCompareSide>;

/** Um campo que foi de fato sobrescrito na confirmação. */
export interface FederationAppliedField {
  field: string;
  from: string | null;
  value: string | null;
}

/** Resposta da confirmação (grava — efetiva o vínculo e aplica a resolução campo a campo). */
export interface FederateConfirmResult {
  linked: true;
  practitioner: FederationPractitionerInfo;
  applied: FederationAppliedField[];
  is_transfer: boolean;
}

// ── F8.2: upload de foto do aluno (mesmo padrão do praticante, ver
// karateApi.ts#uploadPractitionerPhoto) — endpoint criado em PR paralelo
// do backend. ────────────────────────────────────────────────────

export interface UploadStudentPhotoInput {
  /** Base64 puro, sem prefixo "data:<type>;base64,". */
  content: string;
  content_type?: "image/jpeg" | "image/png" | "image/webp";
}

export interface UploadStudentPhotoResult {
  photo_url: string;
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

/** #1207 — contagem do que vai junto ao excluir um aluno. */
export interface DojoStudentDeleteImpact {
  charges: number;
  charges_paid: number;
  charges_paid_total: number;
  attendance: number;
  belt_exam_results: number;
  issued_certificates: number;
  event_enrollments: number;
  has_history: boolean;
}

/** #1505 — um aluno afetado ao excluir um responsável. */
export interface DojoGuardianDeleteStudent {
  id: string;
  full_name: string;
  status: string | null;
  is_minor: boolean;
  /** Ele era o responsável FINANCEIRO deste aluno. */
  was_financial: boolean;
  /** Quem fica como financeiro depois (null = ninguém; o aluno paga). */
  financial_after: { id: string; full_name: string } | null;
  remaining_guardians: number;
  left_without_guardian: boolean;
}

/** #1505 — o que excluir um responsável muda (para a confirmação). */
export interface DojoGuardianDeleteImpact {
  guardian: { id: string; full_name: string };
  students: DojoGuardianDeleteStudent[];
  students_count: number;
  financial_changes: number;
  left_without_guardian: number;
  minors_left_without_guardian: number;
  subscriptions_active: number;
  charges_pending: number;
  charges_pending_total: number;
  charges_paid: number;
  has_impact: boolean;
}

export const karateDojoStudentsApi = {
  listStudents: (
    federationId: string,
    opts: {
      status?: DojoStudentStatus;
      q?: string;
      belt?: string;
      summary?: boolean;
      /** Ausente = todos; convive com status/q/belt. */
      federated?: boolean;
      /** F11 (migration 274) — filtra pela tag; ausente/"" = sem filtro (todos, com e sem tag). */
      tag_id?: string;
      /** #1482: ordenação no servidor (vale pra lista inteira). Ausente = nome A→Z. */
      sort?: "name" | "belt" | "age";
      order?: "asc" | "desc";
      /** Aura-backend#429: default 100, máximo 500 (ver DOJO_STUDENTS_MAX_LIMIT). */
      limit?: number;
      offset?: number;
    } = {}
  ): Promise<DojoStudentsListResponse> =>
    request<DojoStudentsListResponse>(
      `${base(federationId)}/students${qs({
        status: opts.status,
        q: opts.q,
        belt: opts.belt,
        summary: opts.summary ? "1" : undefined,
        federated: opts.federated == null ? undefined : String(opts.federated),
        tag_id: opts.tag_id,
        sort: opts.sort,
        order: opts.order,
        limit: opts.limit == null ? undefined : String(opts.limit),
        offset: opts.offset == null ? undefined : String(opts.offset),
      })}`
    ),

  getStudent: (federationId: string, studentId: string): Promise<DojoStudent> =>
    request<DojoStudent>(`${base(federationId)}/students/${studentId}`),

  createStudent: (federationId: string, payload: DojoStudentPayload): Promise<DojoStudent> =>
    request<DojoStudent>(`${base(federationId)}/students`, { method: "POST", body: payload }),

  updateStudent: (
    federationId: string,
    studentId: string,
    payload: DojoStudentPayload
  ): Promise<DojoStudent> =>
    request<DojoStudent>(`${base(federationId)}/students/${studentId}`, {
      method: "PATCH",
      body: payload,
    }),

  // #1207 — o que a exclusão leva junto (para a confirmação).
  getDeleteImpact: (
    federationId: string,
    studentId: string
  ): Promise<DojoStudentDeleteImpact> =>
    request<DojoStudentDeleteImpact>(`${base(federationId)}/students/${studentId}/delete-impact`),

  // #1207 — com histórico o backend responde 409 HAS_HISTORY (+ impact) a
  // menos que `confirm` venha true; aí apaga aluno + histórico em cascata.
  deleteStudent: (
    federationId: string,
    studentId: string,
    opts: { confirm?: boolean } = {}
  ): Promise<{ deleted: boolean; id: string }> =>
    request<{ deleted: boolean; id: string }>(
      `${base(federationId)}/students/${studentId}${opts.confirm ? "?confirm=true" : ""}`,
      { method: "DELETE" }
    ),

  /**
   * Uma PARTE do import (≤ DOJO_IMPORT_MAX_ROWS = 40 linhas; o endpoint
   * aceitaria até DOJO_IMPORT_BACKEND_MAX_ROWS, mas 500 linhas levariam
   * ~5 min — ver a nota de medição na constante). O import do backend é
   * TOLERANTE: linha com dado inválido entra sem o campo + warning, CPF
   * duplicado é pulado, menor sem responsável entra com aviso — 422 só em
   * caso de payload malformado.
   *
   * Cada parte é uma transação do backend: ou entra inteira, ou não entra.
   * O que o front NÃO consegue saber é o destino da parte cujo tempo
   * esgotou (o servidor pode ter concluído depois que desistimos de
   * esperar) — daí a UI de retomada em ImportAlunosModal, que reenvia a
   * partir da primeira linha NÃO CONFIRMADA e avisa que linha sem CPF
   * pode duplicar.
   *
   * O `retry` do request() fica no default (2) DE PROPÓSITO: o caminho de
   * 401 → refresh de token consome uma tentativa (ele faz `continue`), e
   * com retry: 0 um token que expira no meio de um import longo cairia
   * fora do laço e viraria um "Erro de conexão" mentiroso. Timeout
   * (AbortError) já não é repetido pelo request() — ele lança de imediato,
   * que é o comportamento correto aqui.
   */
  importStudents: (federationId: string, rows: DojoImportRow[]): Promise<DojoImportResult> =>
    request<DojoImportResult>(`${base(federationId)}/students/import`, {
      method: "POST",
      body: { rows },
      // 40 linhas × ~0,6 s/linha ≈ 25 s medidos em produção — ~2,4× de
      // folga dentro deste orçamento. Mexer no tamanho da parte sem
      // revisar este número é como o import dos 484 quebrou.
      timeout: 60000,
    }),

  // #1505 — o que excluir o responsável muda (alunos, financeiro, cobranças).
  getGuardianDeleteImpact: (federationId: string, guardianId: string): Promise<DojoGuardianDeleteImpact> =>
    request<DojoGuardianDeleteImpact>(`${base(federationId)}/guardians/${guardianId}/delete-impact`),

  // #1505 — com vínculo/cobrança o backend responde 409 HAS_LINKS (+ impact)
  // a menos que `confirm` venha true.
  deleteGuardian: (
    federationId: string,
    guardianId: string,
    opts: { confirm?: boolean } = {}
  ): Promise<{ deleted: boolean; id: string }> =>
    request<{ deleted: boolean; id: string }>(
      `${base(federationId)}/guardians/${guardianId}${opts.confirm ? "?confirm=true" : ""}`,
      { method: "DELETE" }
    ),

  listGuardians: (federationId: string): Promise<DojoGuardiansListResponse> =>
    request<DojoGuardiansListResponse>(`${base(federationId)}/guardians`),

  createGuardian: (federationId: string, payload: DojoGuardianPayload): Promise<DojoGuardian> =>
    request<DojoGuardian>(`${base(federationId)}/guardians`, { method: "POST", body: payload }),

  updateGuardian: (
    federationId: string,
    guardianId: string,
    payload: DojoGuardianPayload
  ): Promise<DojoGuardian> =>
    request<DojoGuardian>(`${base(federationId)}/guardians/${guardianId}`, {
      method: "PATCH",
      body: payload,
    }),

  /**
   * F5b: pré-visualiza o vínculo por número FPKT — NÃO grava nada. Devolve
   * o praticante encontrado, se é transferência (`is_transfer`), se o
   * vínculo pode acontecer (`can_link`; se false, ver `blockers`) e a
   * comparação campo a campo dojô × federação (`comparison` — 15 campos
   * sempre presentes; dado ausente de um lado nunca é divergência).
   * Erros: 404 FPKT_NUMBER_NOT_FOUND, 409 DOJO_NAO_CONECTADO (mapeados em
   * helpers.ts, mapFederationError). Bloqueios como CPF_CONFLITANTE vêm
   * no corpo 200 (`blockers`), não como exceção.
   */
  previewFederateByNumber: (
    federationId: string,
    studentId: string,
    fpktNumber: string
  ): Promise<FederatePreviewResult> =>
    request<FederatePreviewResult>(`${base(federationId)}/students/${studentId}/federate`, {
      method: "POST",
      body: { fpkt_number: fpktNumber },
    }),

  /**
   * F5b: confirma o vínculo depois da conferência — grava. `resolution`
   * decide, campo a campo, qual lado vale ("dojo" | "federation"); campo
   * omitido usa o `suggested` do preview. A partir daqui o CADASTRO
   * daquela pessoa na federação passa a ser mantido pelo dojô (fluxo de
   * informação sobe — decisão de produto 30/07). Erros: os do preview +
   * 409 CPF_CONFLITANTE (sem override — corrigir o cadastro ou usar outro
   * número), 409 PRATICANTE_JA_VINCULADO (nome novo do código; o backend
   * também manda `legacy_code: "PRACTITIONER_JA_VINCULADO"` durante a
   * transição — tratar os dois, ver mapFederationError), 503
   * SCHEMA_PENDING_262 (migration 262 ainda não aplicada neste ambiente —
   * o preview funciona normalmente, só a confirmação falha).
   */
  confirmFederateByNumber: (
    federationId: string,
    studentId: string,
    fpktNumber: string,
    resolution?: FederationResolution
  ): Promise<FederateConfirmResult> =>
    request<FederateConfirmResult>(`${base(federationId)}/students/${studentId}/federate`, {
      method: "POST",
      body: { fpkt_number: fpktNumber, confirm: true, resolution: resolution ?? {} },
    }),

  /**
   * Solicita filiação (ficha H1 completa) — cria pedido 'pending'; NÃO
   * federa na hora (a federação decide). Idempotente: repetir o mesmo
   * pedido com o aluno ainda 'pending' devolve o pedido existente em vez
   * de duplicar.
   */
  requestFederation: (
    federationId: string,
    studentId: string,
    payload: FederationRequestPayload
  ): Promise<FederateByRequestResult> =>
    request<FederateByRequestResult>(`${base(federationId)}/students/${studentId}/federate`, {
      method: "POST",
      body: { request: true, ...payload },
    }),

  /**
   * Desvincula — devolve a gestão da ficha à federação: o dojô deixa de
   * poder sobrescrever os dados dessa pessoa por aqui. O praticante
   * CONTINUA existindo no cadastro da federação, só o vínculo com este
   * aluno some.
   */
  unfederate: (federationId: string, studentId: string): Promise<{ unlinked: boolean }> =>
    request<{ unlinked: boolean }>(`${base(federationId)}/students/${studentId}/federate`, {
      method: "DELETE",
    }),

  /**
   * F8.2 (01/08/2026): faz upload da foto do aluno — mesmo mecanismo de
   * karateApi.ts#uploadPractitionerPhoto (JSON + base64 → R2, endpoint
   * criado em PR paralelo do backend).
   *
   * POST /federation/:federationId/dojo/students/:studentId/photo
   * Body: { content: "<base64 puro>", content_type?: "image/jpeg"|"image/png"|"image/webp" }
   * Resposta: { photo_url: "https://r2..." }
   *
   * O backend grava karate_photo_url no banco — não é necessário enviar
   * karate_photo_url no PATCH do aluno após esta chamada.
   */
  uploadStudentPhoto: (
    federationId: string,
    studentId: string,
    body: UploadStudentPhotoInput
  ): Promise<UploadStudentPhotoResult> =>
    request<UploadStudentPhotoResult>(`${base(federationId)}/students/${studentId}/photo`, {
      method: "POST",
      body,
    }),
};
