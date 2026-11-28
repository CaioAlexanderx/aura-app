// ============================================================
// waGuards — a lógica do WhatsApp que NÃO tem tema (Fase 6i/6j)
//
// A Fase 3 nasceu dentro do dojô e por isso os helpers ficaram em
// components/karate/dojoWhatsapp/helpers.ts, importando KarateColors.
// O varejo (crediário) usa `Colors` — e precisa das MESMAS guardas:
// duas cópias divergiriam em silêncio, e divergir aqui significa uma
// tela liberando envio pago que a outra bloqueia.
//
// Então tudo que é decisão (pode ligar? por que pulou? o que a Meta
// respondeu?) mora aqui, sem uma única cor. Quem pinta é quem importa:
// o dojô mapeia `tone` em KarateColors, o varejo em Colors.
//
// REGRA QUE NÃO MUDA: campo ausente = desconhecido, e desconhecido
// NUNCA libera. Backend anterior à fase que criou o campo bloqueia
// igual a `false` — melhor o lojista falar com a Aura do que descobrir
// o custo pela fatura da Meta.
// ============================================================
import { WaOutboxStatus, WaQualityRating, WaQueueCounts, WaStatus, WaTemplateStatus } from "@/services/waApi";

/** Código cru (snake_case/UPPER) → texto legível, fallback universal. */
export function humanize(code: string): string {
  const s = String(code || "").replace(/[_-]+/g, " ").trim().toLowerCase();
  if (!s) return "";
  return s[0].toUpperCase() + s.slice(1);
}

// ── Selos sem cor ────────────────────────────────────────
/**
 * `tone` é a INTENÇÃO do selo, não a cor. Cada tema resolve para a sua
 * paleta — é o que permite o mesmo cálculo servir o dojô (sépia) e o
 * varejo (violeta) sem duplicar o `switch`.
 */
export type WaBadgeTone = "ok" | "warn" | "danger" | "neutral" | "primary";

export interface WaBadgeSpec {
  label: string;
  icon: string;
  tone: WaBadgeTone;
}

/** Status do template (vem da Meta via webhook). */
export function waTemplateStatusSpec(status: WaTemplateStatus | null | undefined): WaBadgeSpec {
  const up = String(status || "").toUpperCase();
  if (up === "APPROVED") return { label: "Aprovado", icon: "check_circle", tone: "ok" };
  if (up === "REJECTED") return { label: "Recusado", icon: "x_circle", tone: "danger" };
  if (up === "PAUSED") return { label: "Pausado", icon: "alert", tone: "warn" };
  if (up === "DISABLED") return { label: "Desativado", icon: "alert", tone: "warn" };
  if (up === "IN_APPEAL") return { label: "Em recurso", icon: "clock", tone: "neutral" };
  if (up === "PENDING" || up === "PENDING_DELETION" || up === "") {
    return { label: "Fica pronta em algumas horas", icon: "clock", tone: "neutral" };
  }
  return { label: humanize(up), icon: "clock", tone: "neutral" };
}

/** Status da fila de envio (outbox). */
export function waOutboxStatusSpec(status: WaOutboxStatus | null | undefined): WaBadgeSpec {
  switch (String(status || "")) {
    case "read": return { label: "Lida", icon: "eye", tone: "ok" };
    case "delivered": return { label: "Entregue", icon: "check_circle", tone: "ok" };
    case "sent": return { label: "Enviada", icon: "send", tone: "primary" };
    case "failed": return { label: "Falhou", icon: "alert", tone: "danger" };
    case "skipped": return { label: "Não enviada", icon: "x_circle", tone: "warn" };
    case "pending": return { label: "Vai sair", icon: "clock", tone: "neutral" };
    default: return { label: humanize(String(status || "—")) || "—", icon: "clock", tone: "neutral" };
  }
}

/** quality_rating da Meta → selo. null/ausente = sem selo (não inventa). */
export function waQualitySpec(rating: WaQualityRating | null | undefined): WaBadgeSpec | null {
  const up = String(rating || "").toUpperCase();
  if (up === "GREEN") return { label: "Qualidade alta", icon: "check_circle", tone: "ok" };
  if (up === "YELLOW") return { label: "Qualidade média", icon: "alert", tone: "warn" };
  if (up === "RED") return { label: "Qualidade baixa", icon: "alert", tone: "danger" };
  if (!up) return null;
  return { label: humanize(up), icon: "clock", tone: "neutral" };
}

/** Categoria da Meta (UTILITY/MARKETING/AUTHENTICATION) → pt-BR. */
export function waCategoryLabel(category: string | null | undefined): string {
  const up = String(category || "").toUpperCase();
  if (up === "UTILITY") return "Utilidade";
  if (up === "MARKETING") return "Marketing";
  if (up === "AUTHENTICATION") return "Autenticação";
  if (!up) return "—";
  return humanize(up);
}

/** Rótulo curto por status, usado nos chips do card de status. */
export const WA_QUEUE_CHIP_ORDER: { key: keyof WaQueueCounts; label: string }[] = [
  { key: "pending", label: "Vai sair" },
  { key: "sent", label: "Enviadas" },
  { key: "delivered", label: "Entregues" },
  { key: "read", label: "Lidas" },
  { key: "failed", label: "Falharam" },
  { key: "skipped", label: "Não enviadas" },
];

/** Só os contadores presentes e > 0, na ordem canônica (chips inline). */
export function waQueueChips(queue: WaQueueCounts | null | undefined): { key: string; label: string; count: number }[] {
  const q = queue || {};
  const out: { key: string; label: string; count: number }[] = [];
  for (const { key, label } of WA_QUEUE_CHIP_ORDER) {
    const n = q[key];
    if (typeof n === "number" && n > 0) out.push({ key: String(key), label, count: n });
  }
  return out;
}

// ── Motivos de não envio (skip_reason) ───────────────────
const SKIP_REASON_PT: Record<string, string> = {
  opt_out: "O destinatário pediu para não receber (opt-out).",
  opted_out: "O destinatário pediu para não receber (opt-out).",
  no_opt_in: "O destinatário ainda não autorizou receber mensagens.",
  no_phone: "Sem telefone cadastrado.",
  invalid_phone: "Telefone inválido.",
  no_template: "Esta mensagem fica pronta em algumas horas.",
  template_not_approved: "Esta mensagem fica pronta em algumas horas.",
  not_connected: "WhatsApp não conectado.",
  nao_conectado: "WhatsApp não conectado.",
  disabled: "Envio automático por WhatsApp desligado.",
  duplicate: "Mensagem repetida — já havia sido enviada.",
  already_sent: "Mensagem repetida — já havia sido enviada.",
  rate_limited: "Muitas mensagens de uma vez. A Aura tenta de novo sozinha em alguns minutos.",
  window_closed: "A cliente não escreve há mais de um dia. Use um convite.",
  quiet_hours: "Fora do horário permitido para envio.",
  no_recipient: "Sem destinatário elegível.",

  // ── Guardas de custo (Fase 2) ──────────────────────────
  // Cada uma destas impediu uma mensagem PAGA de sair. Quem lê precisa
  // do motivo em português e do que fazer a respeito.
  template_nao_aprovado: "Esta mensagem fica pronta em algumas horas.",
  addon_inativo: "O WhatsApp oficial não está liberado nesta conta — ele faz parte do plano Negócio e do Aura Dojô.",
  limite_diario: "Limite diário de mensagens atingido — o restante sai amanhã.",
  // Fase 8b — uso justo das mensagens de cobrança. É teto de mês, não de
  // dia: dizer "sai amanhã" aqui seria mentira.
  limite_mensal: "Limite mensal de mensagens de cobrança atingido — fale com a Aura.",
  limite_por_contato: "Este contato já recebeu o máximo de mensagens do dia.",
  qualidade_baixa: "Envios pausados: o WhatsApp pediu cuidado com a qualidade do número.",
  telefone_invalido_meta: "Esse número não recebe WhatsApp.",
  pausado: "Envios pausados para esta conta.",
  // Motivos que só aparecem na prévia (nunca chegam a virar linha na fila).
  ja_enviado: "Já recebeu o aviso deste vencimento.",
  sem_telefone: "Sem telefone cadastrado.",
  telefone_invalido: "Telefone inválido.",

  // ── Marketing: reativação e aniversário (Fases 7/8) ────
  // Estas custam MAIS que as de cobrança (categoria MARKETING na Meta) e
  // dependem de consentimento. Quem lê precisa saber que não foi erro —
  // foi a guarda funcionando — e o que fazer para destravar.
  frequencia_marketing: "Este cliente já recebeu uma mensagem de marketing nos últimos 7 dias.",
  qualidade_marketing: "Qualidade do número em atenção: marketing pausado.",
  // Fase 8b: o mesmo skip_reason cobre o teto do dia (anti-rajada) e a
  // COTA do mês. Como daqui não dá para distinguir os dois, a frase diz
  // as duas saídas — esperar ou comprar um pacote.
  limite_marketing: "Cota de mensagens promocionais atingida — aguarde o próximo mês ou compre um pacote na aba WhatsApp.",
  sem_consentimento: "Marque o consentimento de marketing na aba WhatsApp.",
  opt_out_marketing: "Este cliente pediu para não receber mensagens de marketing.",
  sem_cupom: "Não foi possível gerar o cupom deste cliente.",
  cliente_nao_encontrado: "Cliente não encontrado nesta loja.",
  nao_enfileirado: "A mensagem não ficou pronta para sair. Tente de novo.",
  token_expirado: "A conexão do número caiu. Toque em Reconectar; leva um minuto.",

  // ── Saldo do WhatsApp (26/11/2026, contrato do agente A) ─
  saldo_esgotado: "O saldo de mensagens deste mês acabou. Compre um pacote ou espere o saldo voltar.",
  numero_em_atencao: "O WhatsApp pediu uma pausa nas novidades. Avisos e cobranças continuam.",
  saldo_indisponivel: "Não consegui conferir o saldo agora. Por segurança, a mensagem não saiu.",
  schema_pending: "O servidor ainda está sendo atualizado. Tente de novo em alguns minutos.",

  // ── Crediário (Fase 6) ─────────────────────────────────
  // Motivos que o runForCompany do backend devolve quando a régua do
  // crediário não casa. Nenhum deles é erro: são o desenho funcionando.
  regua_desligada: "A régua de cobrança do crediário está desligada.",
  whatsapp_auto_desligado: "O envio automático pelo WhatsApp oficial está desligado.",
  sem_regra_whatsapp: "Nenhuma etapa da régua está marcada para WhatsApp.",
  sem_saldo: "A parcela já está quitada.",
  sem_vencimento_hoje: "Nenhuma parcela vence nos dias da régua hoje.",
  template_nao_mapeado: "Esta etapa da régua ainda não tem mensagem pronta.",
  ja_na_fila: "Esta parcela já tem este aviso para sair.",
};

/** skip_reason → frase pt-BR. Código desconhecido vira texto humanizado. */
export function waSkipReasonLabel(reason: string | null | undefined): string | null {
  const raw = String(reason || "").trim();
  if (!raw) return null;
  return SKIP_REASON_PT[raw.toLowerCase()] || humanize(raw);
}

/**
 * Rótulo CURTO do mesmo motivo, para a linha de resumo da prévia
 * ("opt-out 3 · já enviados 2"). A frase longa não cabe numa contagem.
 */
const SKIP_REASON_SHORT_PT: Record<string, string> = {
  saldo_esgotado: "sem saldo",
  numero_em_atencao: "número em atenção",
  saldo_indisponivel: "saldo não lido",
  opt_out: "opt-out",
  opted_out: "opt-out",
  no_opt_in: "sem autorização",
  no_phone: "sem telefone",
  sem_telefone: "sem telefone",
  invalid_phone: "telefone inválido",
  telefone_invalido: "telefone inválido",
  telefone_invalido_meta: "número não recebe WhatsApp",
  ja_enviado: "já enviados",
  already_sent: "já enviados",
  duplicate: "já enviados",
  ja_na_fila: "já vai sair",
  template_nao_aprovado: "mensagem ainda não pronta",
  template_not_approved: "mensagem ainda não pronta",
  template_nao_mapeado: "etapa sem mensagem",
  addon_inativo: "fora do plano",
  limite_diario: "acima do limite do dia",
  limite_mensal: "acima do limite do mês",
  limite_por_contato: "limite por contato",
  qualidade_baixa: "qualidade baixa",
  pausado: "envios pausados",
  sem_saldo: "já quitadas",
  frequencia_marketing: "marketing nos últimos 7 dias",
  qualidade_marketing: "qualidade em atenção",
  limite_marketing: "cota promocional atingida",
  sem_consentimento: "sem consentimento",
  opt_out_marketing: "opt-out de marketing",
  sem_cupom: "sem cupom",
};

export function waSkipReasonShort(reason: string | null | undefined): string | null {
  const raw = String(reason || "").trim();
  if (!raw) return null;
  return SKIP_REASON_SHORT_PT[raw.toLowerCase()] || humanize(raw).toLowerCase();
}

/**
 * `skipped` da prévia → "opt-out 3 · já enviados 2 · sem telefone 1".
 * Zeros somem: motivo que não pulou ninguém só faz ruído.
 */
export function waPreviewSkippedSummary(
  skipped: Record<string, number> | null | undefined
): string | null {
  const s = skipped || {};
  const parts: string[] = [];
  for (const key of Object.keys(s)) {
    const n = Number(s[key]);
    if (!Number.isFinite(n) || n <= 0) continue;
    parts.push(`${waSkipReasonShort(key)} ${n}`);
  }
  return parts.length ? parts.join(" · ") : null;
}

/** Soma de todos os pulados da prévia (0 quando ausente). */
export function waPreviewSkippedTotal(
  skipped: Record<string, number> | null | undefined
): number {
  const s = skipped || {};
  let total = 0;
  for (const key of Object.keys(s)) {
    const n = Number(s[key]);
    if (Number.isFinite(n) && n > 0) total += n;
  }
  return total;
}

/**
 * last_error costuma vir como mensagem da Meta (inglês, às vezes JSON).
 * Não dá pra traduzir tudo — o que dá é apresentar sem parecer stack
 * trace: corta em 180 chars e desembrulha o campo `message` se for JSON.
 */
export function waErrorLabel(err: string | null | undefined): string | null {
  const raw = String(err || "").trim();
  if (!raw) return null;
  let txt = raw;
  if (txt.startsWith("{") || txt.startsWith("[")) {
    try {
      const parsed = JSON.parse(txt);
      const msg = parsed?.error?.message || parsed?.message;
      if (typeof msg === "string" && msg) txt = msg;
    } catch {
      // Mantém o texto cru — melhor que esconder o erro do suporte.
    }
  }
  return txt.length > 180 ? `${txt.slice(0, 177)}…` : txt;
}

// ── Erros da API → pt-BR ─────────────────────────────────
/**
 * `detail` é o texto cru da Meta (inglês). Fica AQUI só para suporte —
 * a tela principal mostra `message` e nada mais.
 */
export interface WaMappedError {
  code: string | null;
  message: string;
  detail?: string | null;
}

export function mapWaError(e: any): WaMappedError {
  const code = e?.data?.code ?? e?.code ?? null;
  // O texto cru do servidor (às vezes em inglês, às vezes com nome de bastidor) fica em `detail`, para log e suporte.
  // A tela só mostra a causa e a saída em palavras da lojista.
  const detail: string | null = e?.data?.detail ?? e?.data?.error ?? e?.message ?? null;
  const c = String(code || "").toUpperCase();
  if (c === "TOKEN_EXPIRADO" || c.startsWith("TOKEN") || c.startsWith("REGISTRO")) {
    return { code, message: "A conexão do número caiu. Toque em Reconectar; leva um minuto.", detail };
  }
  if (c === "NAO_CONECTADO") {
    return { code, message: "O WhatsApp da loja ainda não está conectado. Conecte o número na tela do WhatsApp.", detail };
  }
  if (c === "ADDON_REQUIRED") {
    return {
      code,
      // Fase 8b: o WhatsApp oficial deixou de ser adicional — vem no Negócio e no Aura Dojô.
      message: e?.data?.error || "O WhatsApp oficial faz parte do plano Negócio e do Aura Dojô. Fale com a Aura para migrar.",
      detail,
    };
  }
  if (c === "TEMPLATE_NAO_APROVADO" || c.startsWith("TEMPLATE") || c.includes("APROVA")) {
    return { code, message: "Esta mensagem fica pronta em algumas horas.", detail };
  }
  if (c === "SEM_CONSENTIMENTO") {
    return {
      code,
      message:
        e?.data?.error ||
        "Confirme que os seus clientes autorizaram receber mensagens da loja pelo WhatsApp antes de ligar o envio automático.",
      detail,
    };
  }
  if (c === "SCHEMA_PENDING") {
    return { code, message: "O WhatsApp ainda não está disponível neste ambiente (atualização pendente no servidor).", detail };
  }
  if (c === "VALIDATION_ERROR") {
    const errs: string[] = Array.isArray(e?.data?.errors) ? e.data.errors : [];
    return { code, message: errs[0] || "Dados inválidos. Confira o telefone.", detail };
  }
  if (c === "JANELA_FECHADA" || c === "WINDOW_CLOSED") return { code, message: "A cliente não escreve há mais de um dia. Use um convite.", detail };
  if (c.startsWith("LIMITE") || c === "RATE_LIMITED") return { code, message: "Muitas mensagens de uma vez. A Aura tenta de novo sozinha em alguns minutos.", detail };
  return { code, message: "Não deu para mandar agora. Tente de novo em alguns minutos.", detail };
}

/**
 * Códigos que NASCEM do WhatsApp mas chegam por rotas de outros módulos
 * (o PUT reminder-config da régua do dojô e o PUT collection/rules do
 * crediário devolvem ADDON_REQUIRED/NAO_CONECTADO). Os mapeadores de
 * erro desses módulos não os conhecem — pior, transformam qualquer 409
 * em texto errado. Quem salva checa isto primeiro.
 */
const WA_ERROR_CODES = new Set([
  "ADDON_REQUIRED", "NAO_CONECTADO", "TOKEN_EXPIRADO", "TEMPLATE_NAO_APROVADO",
  // Fases 7/8: chegam pelo PUT birthday/settings e pelo PUT
  // reactivation/settings, que são rotas de OUTROS módulos.
  "SEM_CONSENTIMENTO", "SCHEMA_PENDING",
]);

/**
 * "1 mensagem de marketing paga" / "12 mensagens de marketing pagas".
 * A palavra "paga" está aqui de propósito: é a diferença entre o wa.me
 * (grátis) e o template MARKETING, e quem clica precisa ver isso antes.
 */
export function waMarketingCostLabel(n: number): string {
  const q = Number.isFinite(n) ? Math.max(0, Math.trunc(n)) : 0;
  return q === 1 ? "1 mensagem de marketing paga" : `${q} mensagens de marketing pagas`;
}

export function isWaErrorCode(code: unknown): boolean {
  return typeof code === "string" && WA_ERROR_CODES.has(code);
}

// ── Cota mensal de mensagens promocionais (Fase 8b) ──────
/** Tamanho e preço do pacote extra quando o backend não disser outro. */
export const WA_MARKETING_PACK_QTY = 100;
export const WA_MARKETING_PACK_PRICE_CENTS = 4900;

/** A partir daqui a tela avisa que a cota está acabando. */
export const WA_MARKETING_QUOTA_WARN = 0.8;

export interface WaMarketingQuota {
  /** Promocionais já enviadas no mês. null = backend não disse. */
  monthSent: number | null;
  /** Inclusa no plano. */
  quotaBase: number | null;
  /** Comprada em pacotes ativos. */
  packsQty: number | null;
  /** quotaBase + packsQty (o que o backend manda pronto). */
  quota: number | null;
  /** O que ainda cabe no mês. 0 = esgotada. */
  remaining: number | null;
  packQty: number;
  packPriceCents: number;
  /** 0..1 do consumo. null quando não dá para calcular a fração. */
  ratio: number | null;
  /** >= 80% e ainda não esgotada. */
  near: boolean;
  /** Cota do mês acabou: nenhuma promocional sai até comprar ou virar o mês. */
  exhausted: boolean;
}

/**
 * Lê a cota do `/status`. Devolve null quando o backend não falou nada de
 * cota — e isso é de propósito: este app sobe ANTES do backend da Fase 8b,
 * e inventar "0 de 0" faria a tela dizer que a cota acabou quando ela nem
 * existe ainda. Ausência aqui não libera nada que já não estivesse
 * liberado; o que libera continua sendo plano, conexão e template.
 *
 * Quando o backend fala, a leitura é conservadora: `remaining` explícito
 * manda, e na falta dele a sobra é deduzida de `quota - month_sent`.
 */
export function waMarketingQuotaInfo(
  status: WaStatus | null | undefined
): WaMarketingQuota | null {
  const m = status?.usage?.marketing;
  if (!m || typeof m !== "object") return null;

  const num = (v: unknown): number | null =>
    typeof v === "number" && Number.isFinite(v) ? v : null;

  const monthSent = num(m.month_sent);
  const quotaBase = num(m.quota_base);
  const packsQty = num(m.packs_qty);
  let quota = num(m.quota);
  if (quota == null && quotaBase != null) quota = quotaBase + (packsQty || 0);

  let remaining = num(m.remaining);
  if (remaining == null && quota != null && monthSent != null) {
    remaining = Math.max(0, quota - monthSent);
  }

  // Nada conhecido = mesma coisa que não ter o objeto.
  if (monthSent == null && quota == null && remaining == null) return null;

  const ratio =
    quota != null && quota > 0 && monthSent != null
      ? Math.min(1, Math.max(0, monthSent / quota))
      : remaining === 0
        ? 1
        : null;

  const exhausted = remaining != null && remaining <= 0;

  return {
    monthSent,
    quotaBase,
    packsQty,
    quota,
    remaining,
    packQty: num(m.pack_qty) ?? WA_MARKETING_PACK_QTY,
    packPriceCents: num(m.pack_price_cents) ?? WA_MARKETING_PACK_PRICE_CENTS,
    ratio,
    near: !exhausted && ratio != null && ratio >= WA_MARKETING_QUOTA_WARN,
    exhausted,
  };
}

/** Centavos → "R$ 49" (ou "R$ 49,90" quando não for redondo). */
export function waPackPriceLabel(cents: number | null | undefined): string {
  const c = typeof cents === "number" && Number.isFinite(cents)
    ? Math.max(0, Math.trunc(cents))
    : WA_MARKETING_PACK_PRICE_CENTS;
  const v = c / 100;
  if (Number.isInteger(v)) return `R$ ${v.toLocaleString("pt-BR")}`;
  return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

/** Status do pacote comprado → selo sem cor. */
export function waMarketingPackStatusSpec(status: string | null | undefined): WaBadgeSpec {
  switch (String(status || "").toLowerCase()) {
    case "active": return { label: "Ativo", icon: "check_circle", tone: "ok" };
    case "pending": return { label: "Aguardando pagamento", icon: "clock", tone: "warn" };
    case "cancelled": return { label: "Cancelado", icon: "x_circle", tone: "neutral" };
    default: return { label: humanize(String(status || "—")) || "—", icon: "clock", tone: "neutral" };
  }
}

// ── Guardas de custo: por que NÃO dá para ligar o automático ──
/**
 * Cada mensagem custa dinheiro. Esta função é a única fonte da verdade
 * sobre "pode ligar o envio automático?" — a régua do dojô, a régua do
 * crediário e a aba WhatsApp leem daqui, para não divergirem.
 *
 * Regra dos campos novos: AUSENTE = DESCONHECIDO, e desconhecido NUNCA
 * libera. `addon_active: undefined` (backend anterior à Fase 1) bloqueia
 * igual a `false`. `status` nulo (falha ao carregar) idem.
 */
export interface WaAutoBlocker {
  code:
    | "SEM_STATUS" | "ADDON" | "CONEXAO" | "TOKEN" | "TEMPLATE" | "PAUSADO"
    // Só marketing (Fases 7/8): o dono não declarou o consentimento, ou a
    // Meta rebaixou o número a ponto de recusar marketing (YELLOW já
    // barra) — a cobrança, que é UTILITY, continua saindo nesse estado.
    | "CONSENTIMENTO" | "QUALIDADE_MARKETING"
    // Fase 8b: a cota mensal de promocionais acabou. Também é só
    // marketing — a cobrança é ilimitada no plano e continua saindo.
    | "COTA";
  label: string;
}

export interface WaAutoBlockersOptions {
  /**
   * Chaves de `status.templates_ready` que precisam estar APPROVED para
   * este canal. Omitido = o campo legado `template_ready` (mensalidade
   * do dojô). O crediário passa ['parcela_lembrete','parcela_atraso'] —
   * chave ausente no objeto conta como NÃO aprovada.
   */
  templateKeys?: string[];
  /** Trocas de texto por contexto ("do dojô" vs. "da loja"). */
  labels?: Partial<Record<WaAutoBlocker["code"], string>>;
  /**
   * Fases 7/8 — este canal é MARKETING. Liga duas guardas que a cobrança
   * não tem: o consentimento declarado (`marketing_consent_at`) e a
   * qualidade que a Meta exige para marketing (`marketing_ready`, que já
   * considera YELLOW e fila pausada). Ambos AUSENTES bloqueiam: backend
   * anterior à Fase 7 não sabe nada de marketing, e não saber nunca pode
   * virar permissão de gastar.
   */
  requireConsent?: boolean;
}

/** true só quando TODAS as chaves pedidas estão explicitamente prontas. */
export function waTemplatesReadyFor(
  status: WaStatus | null | undefined,
  keys: string[] | null | undefined
): boolean {
  const list = Array.isArray(keys) ? keys : [];
  if (!status || !list.length) return false;
  const ready = status.templates_ready || null;
  if (!ready) return false;
  return list.every((k) => (ready as Record<string, boolean | undefined>)[k] === true);
}

export function waAutoBlockers(
  status: WaStatus | null | undefined,
  opts?: WaAutoBlockersOptions
): WaAutoBlocker[] {
  const labels = opts?.labels || {};
  const txt = (code: WaAutoBlocker["code"], fallback: string) => labels[code] || fallback;

  if (!status) {
    return [{
      code: "SEM_STATUS",
      label: txt("SEM_STATUS", "Não foi possível verificar o WhatsApp — recarregue antes de ligar o envio automático."),
    }];
  }

  const out: WaAutoBlocker[] = [];
  if (status.addon_active !== true) {
    out.push({
      code: "ADDON",
      label: txt(
        "ADDON",
        "O WhatsApp oficial faz parte do plano Negócio e do Aura Dojô. Fale com a Aura para migrar."
      ),
    });
  }
  if (status.token_expired === true) {
    out.push({ code: "TOKEN", label: txt("TOKEN", "A conexão do número caiu. Toque em Reconectar; leva um minuto.") });
  } else if (!status.connected) {
    out.push({ code: "CONEXAO", label: txt("CONEXAO", "Conecte o número na aba WhatsApp.") });
  }

  const keys = Array.isArray(opts?.templateKeys) ? opts!.templateKeys! : null;
  if (keys && keys.length) {
    if (!waTemplatesReadyFor(status, keys)) {
      out.push({ code: "TEMPLATE", label: txt("TEMPLATE", "Esta mensagem fica pronta em algumas horas.") });
    }
  } else if (status.template_ready !== true) {
    out.push({ code: "TEMPLATE", label: txt("TEMPLATE", "Esta mensagem fica pronta em algumas horas.") });
  }

  if (status.paused_reason) {
    out.push({ code: "PAUSADO", label: `Envios pausados: ${waPausedReasonLabel(status.paused_reason)}` });
  }

  if (opts?.requireConsent) {
    if (!waMarketingConsentOk(status)) {
      out.push({
        code: "CONSENTIMENTO",
        label: txt(
          "CONSENTIMENTO",
          "Confirme na aba WhatsApp que os seus clientes autorizaram receber mensagens da loja — sem isso nenhuma mensagem de marketing sai."
        ),
      });
    } else if (!waMarketingQualityOk(status)) {
      // Consentimento dado e ainda assim não pronto: sobrou qualidade ou
      // pausa. A cobrança segue saindo — só o marketing para.
      out.push({
        code: "QUALIDADE_MARKETING",
        label: txt(
          "QUALIDADE_MARKETING",
          "O WhatsApp pediu cuidado com o número da loja: as novidades ficam pausadas até a qualidade voltar. As cobranças continuam saindo."
        ),
      });
    }

    // Fase 8b — a cota do mês. Só entra quando o backend DIZ que acabou:
    // cota ausente é backend anterior à fase, e nesse mundo não existe
    // cota para esgotar. Barrar por omissão aqui pararia o marketing de
    // todo mundo no dia em que este app subisse antes do backend.
    const cota = waMarketingQuotaInfo(status);
    if (cota?.exhausted) {
      out.push({
        code: "COTA",
        label: txt(
          "COTA",
          "Cota de mensagens promocionais do mês esgotada — compre um pacote ou aguarde o próximo mês. As cobranças continuam saindo normalmente."
        ),
      });
    }
  }
  return out;
}

/** Data em que o dono declarou o consentimento. null = nunca declarou. */
export function waMarketingConsentAt(status: WaStatus | null | undefined): string | null {
  const raw = status?.marketing_consent_at;
  return typeof raw === "string" && raw.trim() ? raw : null;
}

/** Consentimento declarado? Campo ausente = NÃO (nunca libera por omissão). */
export function waMarketingConsentOk(status: WaStatus | null | undefined): boolean {
  return waMarketingConsentAt(status) !== null;
}

/**
 * A Meta ainda aceita MARKETING deste número? `marketing_ready` é o
 * resumo do backend (consentimento + qualidade + pausa); quando ele não
 * vem, caímos na leitura local do quality_rating — YELLOW já barra
 * marketing, mesmo sem barrar cobrança.
 */
export function waMarketingQualityOk(status: WaStatus | null | undefined): boolean {
  if (!status) return false;
  if (status.marketing_ready === true) return true;
  if (status.marketing_ready === false) return false;
  const up = String(status.quality_rating || "").toUpperCase();
  if (up === "YELLOW" || up === "RED") return false;
  return !status.paused_reason;
}

/**
 * As guardas de um canal de MARKETING, em uma chamada só: tudo o que a
 * cobrança já exige (plano, conexão, template) MAIS consentimento e
 * qualidade. Existe para que aniversário e reativação não tenham cada um
 * a sua versão de "pode mandar?" — divergir aqui é mandar mensagem paga
 * numa tela que a outra bloqueia.
 */
export function waMarketingBlockers(
  status: WaStatus | null | undefined,
  opts?: Omit<WaAutoBlockersOptions, "requireConsent">
): WaAutoBlocker[] {
  return waAutoBlockers(status, { ...(opts || {}), requireConsent: true });
}

/** wa_paused_reason → frase pt-BR (minúscula, entra no meio da frase). */
export function waPausedReasonLabel(reason: string | null | undefined): string {
  const up = String(reason || "").toUpperCase();
  if (up === "QUALIDADE_BAIXA") return "o WhatsApp pediu cuidado com a qualidade do número.";
  if (up === "CONTA_RESTRITA") return "a conta do WhatsApp está restrita.";
  if (up === "MANUAL") return "a Aura pausou os envios por enquanto.";
  if (!up) return "motivo não informado.";
  return `${humanize(up).toLowerCase()}.`;
}

// ── Estado do cartão de conexão (Embedded Signup) ────────
/**
 * O Embedded Signup é um popup do Facebook: só existe no navegador. No
 * celular não há como concluir o fluxo, então em vez de um botão que
 * não funciona o cartão mostra para onde ir.
 *
 * `indisponivel` = o backend não devolveu app_id/config_id (env do
 * Railway ainda não configurado, ou backend anterior à Fase 1).
 */
export type WaConnectMode = "conectado" | "nativo" | "indisponivel" | "reconectar" | "conectar";

export function waConnectMode(isWeb: boolean, status: WaStatus | null | undefined): WaConnectMode {
  if (status?.connected && status?.token_expired !== true) return "conectado";
  if (!isWeb) return "nativo";
  const es = status?.embedded_signup;
  if (!es || !es.app_id || !es.config_id) return "indisponivel";
  if (status?.token_expired === true) return "reconectar";
  return "conectar";
}

// ── Limite diário de ENVIOS DE TESTE ─────────────────────
/** Mesmo teto fixo do backend (Fase 2f): 5 testes por dia por company. */
export const WA_TEST_DAILY_CAP = 5;

/**
 * Conta, na fila já carregada, os testes criados HOJE. Contagem no
 * cliente de propósito: serve para AVISAR antes do clique; quem barra de
 * verdade é o backend. Fuso do device — o teto é grosso o bastante para
 * a diferença de algumas horas não enganar ninguém.
 */
export function waTestsSentToday(
  items: { source_type?: string | null; created_at?: string | null }[] | null | undefined
): number {
  const list = Array.isArray(items) ? items : [];
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  const d = now.getDate();
  let n = 0;
  for (const it of list) {
    if (String(it?.source_type || "") !== "teste") continue;
    if (!it?.created_at) continue;
    const dt = new Date(it.created_at);
    if (Number.isNaN(dt.getTime())) continue;
    if (dt.getFullYear() === y && dt.getMonth() === m && dt.getDate() === d) n += 1;
  }
  return n;
}

// ── Formatação ───────────────────────────────────────────
/**
 * Telefone → '+55 (11) 91234-5678'. A máscara BR só entra quando o número
 * É brasileiro: DDI 55 + 12 ou 13 dígitos no total (10 ou 11 locais).
 *
 * Qualquer outro país sai como veio, com '+' na frente e SEM máscara — o
 * número de teste da Meta (+1 555-630-9005 → 15556309005) tem 11 dígitos e
 * virava '(15) 55630-9005' quando a máscara olhava só o tamanho.
 */
export function fmtPhoneBR(phone: string | null | undefined): string {
  const digits = String(phone || "").replace(/\D/g, "");
  if (!digits) return "—";
  const isBR = digits.startsWith("55") && (digits.length === 12 || digits.length === 13);
  if (isBR) {
    const local = digits.slice(2);
    if (local.length === 11) return `+55 (${local.slice(0, 2)}) ${local.slice(2, 7)}-${local.slice(7)}`;
    return `+55 (${local.slice(0, 2)}) ${local.slice(2, 6)}-${local.slice(6)}`;
  }
  return `+${digits}`;
}

/** Timestamp ISO → 'DD/MM HH:mm' (fuso do device). '—' se ausente. */
export function fmtWhenBR(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const mi = String(d.getMinutes()).padStart(2, "0");
  return `${dd}/${mm} ${hh}:${mi}`;
}

/** Timestamp ISO → 'DD/MM' (data seca, sem hora). null se ausente/inválido. */
export function fmtDayMonthBR(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/** Valor da cobrança na prévia → 'R$ 150,00'. null/ausente some da linha. */
export function fmtAmountBR(v: number | null | undefined): string | null {
  if (typeof v !== "number" || !Number.isFinite(v)) return null;
  return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

/** 'YYYY-MM-DD' (data seca do backend) → 'DD/MM'. Sem fuso no meio. */
export function fmtDueDateBR(date: string | null | undefined): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(date || ""));
  if (!m) return fmtDayMonthBR(date);
  return `${m[3]}/${m[2]}`;
}

/** Só dígitos, com no mínimo 10 — mesma régua do wa.me do módulo de cobrança. */
export function isValidWaPhone(phone: string): boolean {
  return String(phone || "").replace(/\D/g, "").length >= 10;
}
