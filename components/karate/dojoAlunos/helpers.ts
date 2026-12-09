// ============================================================
// Helpers — Alunos do dojô (F2) + vínculo com a federação (F5a/F5b)
//
// Faixas comuns do karatê (chips do form; belt_order = posição na
// hierarquia na escala de EXIBIÇÃO do backend — Branca 10 … Marrom 80 …
// Preta 90, a mesma de beltDisplayRank em aura-backend/src/utils/
// karateBeltScale.js; #1481: antes era 1..9 e misturava com o 10..100
// que o exame de faixa grava, pondo Laranja acima de Preta). Faixa em
// texto livre entra com belt_order null (fim da pirâmide).
//
// Datas tz-safe: 'YYYY-MM-DD' é date puro — NUNCA new Date('YYYY-MM-DD')
// (em UTC-3 volta um dia). Parse/format sempre por split manual.
// ============================================================
import { KarateBelts, KarateColors, resolveBeltKey, BeltKey } from "@/constants/karateTheme";
import { formatarTelefone } from "@/utils/telefone";

export interface CommonBelt {
  label: string;
  order: number;
  /** BeltKey canônico (constants/karateTheme.ts) — usado para casar o
   *  rótulo COM ou SEM grau (ex.: "Marrom 2º kyu", "Preta 3°") de volta
   *  à faixa base (F8.2, ver parseCommonBelt/beltOrderForLabel abaixo). */
  key: BeltKey;
}

export const COMMON_BELTS: CommonBelt[] = [
  { label: "Branca", order: 10, key: "branca" },
  { label: "Amarela", order: 20, key: "amarela" },
  { label: "Laranja", order: 30, key: "laranja" },
  { label: "Verde", order: 40, key: "verde" },
  { label: "Azul Claro", order: 50, key: "azul_claro" },
  { label: "Roxa", order: 60, key: "roxo" },
  { label: "Azul Escuro", order: 70, key: "azul_escuro" },
  { label: "Marrom", order: 80, key: "marrom" },
  { label: "Preta", order: 90, key: "preta" },
];

/**
 * F8.2 (01/08/2026 — pedido do Caio: "a ficha de cadastro do aluno DEVE
 * ser igual à ficha de cadastro do praticante da federação"): a ficha do
 * aluno passa a aceitar grau nas mesmas duas faixas que o lado da
 * federação já trata assim (praticante-detalhe/helpers.ts BELT_KYUS/
 * DAN_OPTIONS — escala oficial FPKT: Branca(10º kyu)·Amarela(9º)·
 * Laranja(8º)·Verde(7º)·Azul Claro(6º)·Roxa(5º)·Azul Escuro(4º)·Marrom
 * 3º/2º/1º kyu·Preta 1º ao 10º dan): Marrom tem 3 kyus distintos e Preta
 * aceita grau Dan. Um aluno já cadastrado com "Marrom" ou "Preta" SEM
 * grau continua válido — grau é opcional, parseCommonBelt reconhece os
 * dois formatos (com e sem número) e nunca quebra dado existente.
 */
export function parseCommonBelt(label: string | null | undefined): { base: BeltKey; degree: number | null } | null {
  if (!label) return null;
  const key = resolveBeltKey(label);
  if (!key || key === "vermelha") return null; // vermelha é histórica — nunca é seleção nova aqui
  const m = String(label).match(/(\d+)/);
  return { base: key, degree: m ? parseInt(m[1], 10) : null };
}

// F8.2: mapa key → order derivado direto de COMMON_BELTS (fonte única —
// nunca duplicar a escala em dois lugares).
const KEY_ORDER: Partial<Record<BeltKey, number>> = Object.fromEntries(
  COMMON_BELTS.map((b) => [b.key, b.order])
);

/**
 * belt_order derivado da faixa BASE — independe do grau/kyu/dan no rótulo:
 * "Marrom 2º kyu" e "Marrom" ordenam juntos na pirâmide, na mesma posição
 * (8). Resolve por texto via resolveBeltKey (mesmo helper usado no lado da
 * federação, constants/karateTheme.ts), com fallback pro match exato
 * antigo — cobre rótulos em texto livre que não batem com nenhuma das 9
 * faixas comuns (o "Outra…" do form).
 *
 * F8.2: ANTES desta função só casava o rótulo por igualdade EXATA contra
 * COMMON_BELTS — um rótulo com grau ("Marrom 2º kyu") nunca batia, caía em
 * null e ia pro fim/começo da pirâmide (NULLS LAST/behaviour do backend),
 * fora da posição correta. resolveBeltKey já normaliza acento/caixa/ordinal
 * e reconhece "marrom"/"preta" mesmo com o grau no texto — é o mesmo bug
 * que a escala oficial da federação (F8) corrigiu do lado do praticante.
 */
export function beltOrderForLabel(label: string | null | undefined): number | null {
  if (!label) return null;
  const key = resolveBeltKey(label);
  if (key && KEY_ORDER[key] != null) {
    // #1481: o grau soma DENTRO da cor, igual a beltDisplayRank do backend
    // (Marrom 3º kyu 80 · 2º 81 · 1º 82; Preta 90+dan, sem dan → 91).
    // Grau desconhecido nunca promove ninguém.
    const base = KEY_ORDER[key]!;
    const m = String(label).match(/(\d+)/);
    const n = m ? parseInt(m[1], 10) : null;
    if (key === "marrom") return base + (n != null && n >= 1 && n <= 3 && /kyu/i.test(label) ? 3 - n : 0);
    if (key === "preta") return base + (n != null && n >= 1 && n <= 10 ? n : 1);
    return base;
  }
  const t = label.trim().toLowerCase();
  const hit = COMMON_BELTS.find((b) => b.label.toLowerCase() === t);
  return hit ? hit.order : null;
}

// ── Filtro de faixa fixo (#1529) ─────────────────────────────────

/**
 * #1529 (pedido da Sensei, 09/12/2026): o filtro por faixa de Meus alunos
 * é uma lista FIXA, em ordem, começando pela Branca — não sai mais do
 * texto dos alunos carregados. Em prod o mesmo grau existe com grafias
 * diferentes ("Marrom 1°kyu" do lado da federação × "Marrom 1º kyu" do
 * dojô; "Preta 1°" × "Preta 1º dan") e cada grafia virava um chip.
 * O aluno cai no chip pela POSIÇÃO da faixa (beltOrderForLabel, mesma
 * escala da pirâmide/ordenação #1481), nunca pelo texto.
 * Marrom tem os 3 kyus separados e a Preta, cada dan (1º ao 10º).
 */
export interface BeltFilterOption {
  key: string;
  label: string;
}

export const SEM_FAIXA_LABEL = "Sem faixa";
export const OUTRAS_FAIXAS_LABEL = "Outras";
const SEM_FAIXA_KEY = "sem_faixa";
const OUTRAS_KEY = "outras";

export const BELT_FILTER_OPTIONS: BeltFilterOption[] = [
  { key: "o10", label: "Branca" },
  { key: "o20", label: "Amarela" },
  { key: "o30", label: "Laranja" },
  { key: "o40", label: "Verde" },
  { key: "o50", label: "Azul Claro" },
  { key: "o60", label: "Roxa" },
  { key: "o70", label: "Azul Escuro" },
  { key: "o80", label: "Marrom 3°kyu" },
  { key: "o81", label: "Marrom 2°kyu" },
  { key: "o82", label: "Marrom 1°kyu" },
  // Preta separada por dan (Sensei, 09/12): 1º ao 10º dan, escala 91..100.
  ...Array.from({ length: 10 }, (_, i) => ({ key: `o${91 + i}`, label: `Preta ${i + 1}°` })),
];

/** Chave do filtro fixo para o rótulo de faixa de um aluno. */
export function beltFilterKey(label: string | null | undefined): string {
  if (!label || !label.trim()) return SEM_FAIXA_KEY;
  const ord = beltOrderForLabel(label);
  if (ord == null) return OUTRAS_KEY;
  // Preta sem dan no texto já vem como 91 (1º dan), igual ao backend.
  const key = `o${ord}`;
  return BELT_FILTER_OPTIONS.some((o) => o.key === key) ? key : OUTRAS_KEY;
}

/**
 * Chips do filtro: os 20 fixos sempre; "Sem faixa"/"Outras" (texto livre
 * não reconhecido) só quando há aluno nessa situação — ninguém some sem
 * aviso — ou quando o chip está selecionado.
 */
export function beltFilterOptions(
  students: { belt_label?: string | null }[],
  selected: string | null = null,
): BeltFilterOption[] {
  const keys = new Set(students.map((s) => beltFilterKey(s.belt_label)));
  const out = [...BELT_FILTER_OPTIONS];
  if (keys.has(SEM_FAIXA_KEY) || selected === SEM_FAIXA_KEY) out.push({ key: SEM_FAIXA_KEY, label: SEM_FAIXA_LABEL });
  if (keys.has(OUTRAS_KEY) || selected === OUTRAS_KEY) out.push({ key: OUTRAS_KEY, label: OUTRAS_FAIXAS_LABEL });
  return out;
}

/**
 * Rótulo único de uma faixa para agrupar/exibir (#1529): junta as grafias
 * do mesmo grau ("Marrom 1°kyu" = "Marrom 1º kyu"; "Preta 1°" = "Preta 1º
 * dan"). Formato da FEDERAÇÃO (decisão de 09/12: "deixar igual ao da
 * federação"), o mesmo que buildBeltName grava. Texto livre não
 * reconhecido volta como veio (aparado).
 */
export function canonicalBeltLabel(label: string | null | undefined): string | null {
  const t = (label ?? "").trim();
  if (!t) return null;
  const ord = beltOrderForLabel(t);
  if (ord == null) return t;
  if (ord >= 90) {
    const m = t.match(/(\d+)/);
    const n = m ? parseInt(m[1], 10) : null;
    return n != null && n >= 1 && n <= 10 ? `Preta ${n}°` : "Preta";
  }
  if (ord >= 80 && ord <= 82 && !/kyu/i.test(t)) return "Marrom"; // sem grau: não inventa kyu
  return BELT_FILTER_OPTIONS.find((o) => o.key === `o${ord}`)?.label ?? t;
}

/** Cor/label de exibição de uma faixa (texto livre não resolvido cai no neutro). */
export function beltViewFor(label: string | null | undefined): {
  label: string;
  color: string;
  textColor: string;
} {
  const key = label ? resolveBeltKey(label) : null;
  if (key) {
    return {
      label: label || KarateBelts[key].label,
      color: KarateBelts[key].color,
      textColor: KarateBelts[key].textColor,
    };
  }
  return { label: label || "Sem faixa", color: KarateColors.bg2, textColor: KarateColors.ink2 };
}

// ── Pirâmide de faixas (summary do backend) ─────────────────────

/** Uma linha de summary.by_belt (GET /dojo/students?summary=true). */
export interface BeltCountRow {
  belt_label: string | null;
  belt_order: number | null;
  count: number;
}

/** Uma barra da pirâmide, já agrupada por rótulo. */
export interface BeltPyramidGroup {
  belt_label: string | null;
  belt_order: number | null;
  count: number;
}

/**
 * Agrupa summary.by_belt POR RÓTULO — uma barra por faixa.
 *
 * QA 27/07/2026 (aba "Meus alunos"): o summary do backend agrupa por
 * (belt_label, belt_order) — GROUP BY de propósito — e o MESMO rótulo
 * pode chegar em duas linhas com belt_order divergente (importação de
 * planilha, edição manual, aluno sem ordem = NULL). Sem agrupar aqui, a
 * tela desenhava duas barras "Laranja" e a key={belt_label} duplicava
 * (React warning). 30/07/2026: o mesmo bug reproduzido no Painel do dojô
 * (app/karate/(dojo)/index.tsx), que fazia filter+sort+map direto sobre
 * by_belt sem passar por este agrupamento.
 *
 * Soma as contagens da mesma faixa; a ORDEM sai do rótulo (#1481) e o
 * rótulo exibido é o do item PREDOMINANTE (maior count).
 *
 * Fonte ÚNICA desta regra — AlunosList (aba "Meus alunos") e o Painel do
 * dojô chamam este helper; não reimplementar em nenhum dos dois lugares
 * (três cópias da mesma regra já nos morderam neste projeto).
 */
export function agruparPiramidePorFaixa(byBelt: BeltCountRow[] | null | undefined): BeltPyramidGroup[] {
  // #1481: a ORDEM vem do rótulo (beltOrderForLabel, mesma escala do
  // backend), não do belt_order gravado — dado antigo na escala 1..9 não
  // consegue mais pôr Laranja acima de Preta. A barra é agrupada pela
  // ordem: "Marrom 1°kyu" (form) e "Marrom 1º kyu" (exame) são a MESMA
  // faixa e viram uma barra só; o rótulo exibido é o predominante.
  // Rótulo livre não reconhecido cai no belt_order gravado e agrupa pelo
  // próprio texto.
  const acc = new Map<string, { belt_label: string | null; belt_order: number | null; count: number; topCount: number }>();
  for (const b of byBelt ?? []) {
    if (!b.count) continue;
    const fromLabel = beltOrderForLabel(b.belt_label);
    const order = fromLabel ?? b.belt_order ?? null;
    const key = fromLabel != null ? `ordem:${fromLabel}` : `rotulo:${b.belt_label ?? "__sem_faixa__"}`;
    const cur = acc.get(key);
    if (!cur) {
      acc.set(key, { belt_label: b.belt_label ?? null, belt_order: order, count: b.count, topCount: b.count });
      continue;
    }
    cur.count += b.count;
    if (b.count > cur.topCount) {
      cur.belt_label = b.belt_label ?? null;
      cur.topCount = b.count;
      // rótulo livre: a ordem fica com o registro predominante — nunca o
      // máximo (registro órfão com ordem alta não promove a faixa).
      if (fromLabel == null) cur.belt_order = order;
    }
  }
  return Array.from(acc.values())
    .sort((a, z) => (z.belt_order ?? -1) - (a.belt_order ?? -1))
    .map(({ belt_label, belt_order, count }) => ({ belt_label, belt_order, count }));
}

// ── Datas (tz-safe, string-only) ─────────────────

/** 'YYYY-MM-DD' → idade em anos (null se ausente/inválida). */
export function ageFromISO(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const m = String(iso).slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const y = parseInt(m[1], 10);
  const mo = parseInt(m[2], 10);
  const d = parseInt(m[3], 10);
  const now = new Date();
  const ry = now.getFullYear();
  const rm = now.getMonth() + 1;
  const rd = now.getDate();
  let age = ry - y;
  if (rm < mo || (rm === mo && rd < d)) age--;
  return age;
}

/** 'YYYY-MM-DD' → 'DD/MM/AAAA' ('' se ausente/inválida). */
export function isoToBR(iso: string | null | undefined): string {
  if (!iso) return "";
  const m = String(iso).slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return "";
  return `${m[3]}/${m[2]}/${m[1]}`;
}

/** 'DD/MM/AAAA' → 'YYYY-MM-DD' (null se incompleta ou dia inexistente no calendário). */
export function brToISO(br: string | null | undefined): string | null {
  if (!br) return null;
  const m = String(br).trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return null;
  const d = parseInt(m[1], 10);
  const mo = parseInt(m[2], 10);
  const y = parseInt(m[3], 10);
  // Date.UTC só para validar o dia (31/02 etc.) — nunca para formatar.
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return `${m[3]}-${m[2]}-${m[1]}`;
}

/** Máscara de digitação DD/MM/AAAA (só dígitos + barras automáticas). */
export function maskDateBR(raw: string): string {
  const d = raw.replace(/\D/g, "").slice(0, 8);
  if (d.length <= 2) return d;
  if (d.length <= 4) return `${d.slice(0, 2)}/${d.slice(2)}`;
  return `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`;
}

// ── CPF ──────────────────────────────────

export function onlyDigits(s: string | null | undefined): string {
  return String(s ?? "").replace(/\D/g, "");
}

/** Máscara 000.000.000-00 (aceita parcial durante a digitação). */
export function maskCpf(raw: string | null | undefined): string {
  const d = onlyDigits(raw).slice(0, 11);
  if (d.length <= 3) return d;
  if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`;
  if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`;
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
}

// ── CEP ──────────────────────────────────

/** Máscara 00000-000 (aceita parcial) — usado na ficha de solicitação de filiação (F5a). */
export function maskCep(raw: string | null | undefined): string {
  const d = onlyDigits(raw).slice(0, 8);
  if (d.length <= 5) return d;
  return `${d.slice(0, 5)}-${d.slice(5)}`;
}

// ── Telefone ─────────────────────────────

/**
 * Máscara BR de telefone a partir de dígitos crus: (DD) 90000-0000 (celular,
 * 11 dígitos) ou (DD) 0000-0000 (fixo, 10 dígitos) — mesmo formato do
 * placeholder "(91) 90000-0000" já usado no form. Aceita parcial (uso
 * incremental durante digitação) e serve também pra EXIBIÇÃO de telefone
 * já salvo (ex.: card do responsável vinculado), que hoje sai cru
 * ("91988887777") em vez de mascarado.
 */
// 10/11/2026: normalizador único (utils/telefone); antes cortava em 11 antes do +55.
export function formatPhone(raw: string | null | undefined): string {
  return formatarTelefone(raw);
}

// ── E-mail ──────────────────────────────

/**
 * Validação de formato bem simples (não resolve DNS, só pega erro de
 * digitação óbvio). String vazia é considerada válida aqui (o campo é
 * opcional na maioria dos forms) — quem chama decide se é obrigatório.
 * QA 27/07 (item 1): o e-mail do responsável é pra onde vai o lembrete
 * de mensalidade do menor — vale validar formato antes de salvar.
 */
export function isValidEmail(raw: string | null | undefined): boolean {
  const v = String(raw ?? "").trim();
  if (!v) return true;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
}

// ── Nomes ──────────────────────────────

/** minúsculas, sem acento, espaços colapsados — pronta pra comparar/exibir. */
export function normalizeName(raw: string | null | undefined): string {
  return String(raw ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");
}

// ── Erros da API → campo certo, em pt-BR ───────────

export type StudentErrorField =
  | "full_name"
  | "birth_date"
  | "cpf"
  | "phone"
  | "email"
  | "guardian"
  | "general";

/**
 * Mapeia os erros do backend (422 VALIDATION_ERROR/MENOR_SEM_RESPONSAVEL/
 * GUARDIAN_NOT_FOUND, 409 DUPLICATE_CPF, 503 SCHEMA_PENDING…) pro campo
 * certo do form, em pt-BR. ApiError do request() carrega o body em e.data.
 */
export function mapStudentSaveError(e: any): { field: StudentErrorField; message: string } {
  const code = e?.data?.code ?? e?.code ?? null;
  const apiErrors: string[] = Array.isArray(e?.data?.errors) ? e.data.errors : [];
  if (code === "DUPLICATE_CPF") {
    return { field: "cpf", message: "Já existe um aluno com este CPF neste dojô." };
  }
  if (code === "MENOR_SEM_RESPONSAVEL") {
    return { field: "guardian", message: "Aluno menor de 18 anos precisa de um responsável vinculado (LGPD)." };
  }
  if (code === "GUARDIAN_NOT_FOUND") {
    return { field: "guardian", message: "Responsável não encontrado neste dojô — escolha outro ou cadastre de novo." };
  }
  if (code === "SCHEMA_PENDING") {
    return { field: "general", message: "O cadastro de alunos ainda não está liberado neste ambiente (atualização pendente no servidor)." };
  }
  if (code === "PORTAL_READ_ONLY") {
    return { field: "general", message: "O portal do dojô é somente leitura. Entre com a conta do dojô para alterar dados." };
  }
  if (code === "NOT_FOUND") {
    return { field: "general", message: "Aluno não encontrado — talvez tenha sido excluído em outra aba." };
  }
  if (code === "VALIDATION_ERROR") {
    const joined = apiErrors.join(" ");
    if (/cpf/i.test(joined)) return { field: "cpf", message: "CPF inválido — confira os 11 dígitos." };
    if (/email/i.test(joined)) return { field: "email", message: "E-mail inválido." };
    if (/birth_date/i.test(joined)) return { field: "birth_date", message: "Data de nascimento inválida. Use DD/MM/AAAA." };
    if (/full_name/i.test(joined)) return { field: "full_name", message: "Informe o nome do aluno." };
    if (/enrolled_at/i.test(joined)) return { field: "general", message: "Data de início inválida. Use DD/MM/AAAA." };
    return { field: "general", message: apiErrors[0] || "Dados inválidos — confira o formulário." };
  }
  return { field: "general", message: e?.message || "Não foi possível salvar. Tente de novo." };
}

// ── Federação (F5b) — erros do POST/DELETE .../students/:sid/federate ──

export type FederationErrorField = "fpkt_number" | "general";

/**
 * Mapeia os erros do preview/confirmação do vínculo com a federação
 * (Aura-backend#447, migration 262) pro campo certo, em pt-BR:
 *
 * - 404 FPKT_NUMBER_NOT_FOUND — número não existe.
 * - 409 PRATICANTE_JA_VINCULADO — o praticante já é de outro aluno. O
 *   backend RENOMEOU o código (era PRACTITIONER_JA_VINCULADO); durante a
 *   transição ele também manda `legacy_code` com o nome antigo — tratamos
 *   os dois em `code` e em `legacy_code`.
 * - 409 CPF_CONFLITANTE — os dois lados têm CPF e são diferentes. NÃO HÁ
 *   OVERRIDE: o sensei precisa corrigir o cadastro ou usar outro número.
 *   Normalmente isso já chega como `blockers` no preview (200, can_link
 *   false) — este mapeamento cobre o caso de a confirmação ainda assim
 *   devolver 409 (corrida entre preview e confirm).
 * - 409 JA_FEDERADO — este aluno já está federado.
 * - 409 DOJO_NAO_CONECTADO — o dojô ainda não está conectado à federação.
 * - 503 SCHEMA_PENDING_262 — a migration 262 ainda não rodou neste
 *   ambiente; a confirmação não funciona (o preview funciona normalmente).
 */
export function mapFederationError(e: any): { field: FederationErrorField; message: string } {
  const code = e?.data?.code ?? e?.code ?? null;
  const legacyCode = e?.data?.legacy_code ?? null;
  if (code === "FPKT_NUMBER_NOT_FOUND") {
    return { field: "fpkt_number", message: "Não encontramos nenhum praticante com este número FPKT." };
  }
  if (
    code === "PRATICANTE_JA_VINCULADO" ||
    code === "PRACTITIONER_JA_VINCULADO" ||
    legacyCode === "PRACTITIONER_JA_VINCULADO" ||
    legacyCode === "PRATICANTE_JA_VINCULADO"
  ) {
    return { field: "fpkt_number", message: "Este número FPKT já está vinculado a outro aluno." };
  }
  if (code === "CPF_CONFLITANTE") {
    return {
      field: "general",
      message:
        e?.data?.error ||
        "O CPF do dojô e o CPF da federação são diferentes — não é possível sobrescrever. Corrija o cadastro ou use outro número FPKT.",
    };
  }
  if (code === "JA_FEDERADO") {
    return { field: "general", message: "Este aluno já está federado." };
  }
  if (code === "DOJO_NAO_CONECTADO") {
    return { field: "general", message: "Seu dojô ainda não está conectado à federação — conecte primeiro para federar alunos." };
  }
  if (code === "SCHEMA_PENDING_262" || code === "SCHEMA_PENDING") {
    return {
      field: "general",
      message: "Essa confirmação ainda não está disponível neste ambiente (atualização pendente no servidor). Tente novamente mais tarde.",
    };
  }
  return { field: "general", message: e?.message || "Não foi possível concluir. Tente de novo." };
}

// ── Ordenação da lista de alunos (#1482) ─────────────────

/** Critério de ordenação da lista "Meus alunos". */
export type AlunosSortKey = "name" | "belt" | "age";
export type AlunosSortDir = "asc" | "desc";
export interface AlunosSort {
  key: AlunosSortKey;
  dir: AlunosSortDir;
}
/** Default = ordem que o backend sempre usou (nome A→Z). */
export const ALUNOS_SORT_DEFAULT: AlunosSort = { key: "name", dir: "asc" };

/** Rótulo curto do chip ativo — o sentido aparece no próprio texto (touch não tem hover/tooltip). */
export function alunosSortLabel(s: AlunosSort): string {
  if (s.key === "name") return s.dir === "asc" ? "Nome A→Z" : "Nome Z→A";
  if (s.key === "belt") return s.dir === "asc" ? "Faixa: Branca → Preta" : "Faixa: Preta → Branca";
  return s.dir === "asc" ? "Idade: mais novos primeiro" : "Idade: mais velhos primeiro";
}

type OrdenavelAluno = {
  id: string;
  full_name: string;
  belt_label: string | null;
  belt_order: number | null;
  birth_date: string | null;
};

/**
 * Posição da faixa na escala ÚNICA (#1481): pelo rótulo (beltOrderForLabel,
 * a mesma escala da pirâmide e do backend); rótulo livre não reconhecido
 * cai no belt_order gravado. Sem faixa = null.
 */
function beltRankOf(s: OrdenavelAluno): number | null {
  return beltOrderForLabel(s.belt_label) ?? (s.belt_order != null ? Number(s.belt_order) : null);
}

/** 'YYYY-MM-DD' válido ou null (comparável como string). */
function isoOrNull(v: string | null | undefined): string | null {
  if (!v) return null;
  const d = String(v).slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null;
}

const collator =
  typeof Intl !== "undefined" && Intl.Collator
    ? new Intl.Collator("pt-BR", { sensitivity: "base", numeric: true })
    : null;
function cmpNome(a: string, z: string): number {
  return collator ? collator.compare(a, z) : a.localeCompare(z);
}

/**
 * Ordena a lista (cópia — não muta). Regras:
 * - Dado faltante (sem faixa / sem nascimento) vai SEMPRE pro fim, nos dois
 *   sentidos — "dado faltante é neutro", não deve abrir a lista.
 * - Idade usa a data de nascimento (mais precisa que `age` em anos):
 *   "mais novos primeiro" = nascimento mais recente primeiro.
 * - Empate desempata por nome A→Z (e id, pra ser estável).
 */
export function ordenarAlunos<T extends OrdenavelAluno>(list: T[], sort: AlunosSort): T[] {
  const sign = sort.dir === "asc" ? 1 : -1;
  const tiebreak = (a: T, z: T) => cmpNome(a.full_name ?? "", z.full_name ?? "") || (a.id < z.id ? -1 : a.id > z.id ? 1 : 0);
  return [...list].sort((a, z) => {
    if (sort.key === "name") {
      return sign * cmpNome(a.full_name ?? "", z.full_name ?? "") || (a.id < z.id ? -1 : a.id > z.id ? 1 : 0);
    }
    if (sort.key === "belt") {
      const ra = beltRankOf(a);
      const rz = beltRankOf(z);
      if (ra == null || rz == null) return ra == null && rz == null ? tiebreak(a, z) : ra == null ? 1 : -1;
      return sign * (ra - rz) || tiebreak(a, z);
    }
    // age: asc = mais novo primeiro = nascimento MAIS RECENTE primeiro.
    const ba = isoOrNull(a.birth_date);
    const bz = isoOrNull(z.birth_date);
    if (ba == null || bz == null) return ba == null && bz == null ? tiebreak(a, z) : ba == null ? 1 : -1;
    const c = ba < bz ? 1 : ba > bz ? -1 : 0;
    return sign * c || tiebreak(a, z);
  });
}

// ============================================================
// #1483 — filtro por sexo na lista de alunos
// ============================================================
// Client-side sobre a lista carregada, igual aos filtros de status/
// federação (o dojô carrega até DOJO_STUDENTS_MAX_LIMIT de uma vez).
// "Todos" mostra todo mundo, inclusive quem não tem sexo cadastrado;
// "Não informado" e "Outro" só aparecem como opção quando existem —
// assim ninguém some sem aviso e a Sensei acha quem falta preencher.
export type AlunosSexFilter = "all" | "F" | "M" | "other" | "none";

export const SEX_FILTER_LABEL: Record<AlunosSexFilter, string> = {
  all: "Todos",
  F: "Feminino",
  M: "Masculino",
  other: "Outro",
  none: "Não informado",
};

export function matchesSexFilter(sex: string | null | undefined, f: AlunosSexFilter): boolean {
  if (f === "all") return true;
  if (f === "none") return !sex;
  return sex === f;
}

/** Quantos alunos caem em cada opção (pra decidir quais chips mostrar e o aviso de "sem sexo"). */
export function contarPorSexo(list: { sex?: string | null }[]): Record<Exclude<AlunosSexFilter, "all">, number> {
  const c = { F: 0, M: 0, other: 0, none: 0 };
  for (const s of list) {
    if (s.sex === "F") c.F++;
    else if (s.sex === "M") c.M++;
    else if (s.sex) c.other++;
    else c.none++;
  }
  return c;
}

/**
 * Linhas da pirâmide montadas a partir da lista carregada (mesma regra do
 * backend: só ATIVOS). Usado quando há filtro por sexo — o summary do
 * backend conta o dojô inteiro, então a pirâmide filtrada sai daqui e
 * passa pelo MESMO agruparPiramidePorFaixa.
 */
export function beltRowsFromStudents(
  list: { status?: string | null; belt_label?: string | null; belt_order?: number | null }[],
): BeltCountRow[] {
  const acc = new Map<string, BeltCountRow>();
  for (const s of list) {
    if (s.status !== "active") continue;
    const key = `${s.belt_label ?? "__sem__"}|${s.belt_order ?? ""}`;
    const cur = acc.get(key);
    if (cur) cur.count++;
    else acc.set(key, { belt_label: s.belt_label ?? null, belt_order: s.belt_order ?? null, count: 1 });
  }
  return Array.from(acc.values());
}
