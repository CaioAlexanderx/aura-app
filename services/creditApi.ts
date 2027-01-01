// ============================================================
// AURA. — Crediário API client
// F2/F3 (05/06/2026): CreditAccount, termos por cliente,
//   receivePayment com account_id/allocations, createAccount,
//   updateCustomerTerms.
// Fase 1 FE (07/06/2026): score_label, available_limit,
//   score_warning em CreditProfile; account_id em CreditInstallment;
//   period_unit/period_count/score_warn_min em CreditPlanConfig;
//   helper printCarne (fetch + document.write, auth obrigatória).
// Fase 2 FE (08/06/2026): late_charges_enabled/late_grace_days em
//   CreditPlanConfig; charges_total/days_overdue/days_charged/total_due
//   em CreditInstallment; charges_paid/charges_detail em ReceivePaymentResult.
// fix (08/06/2026): editInstallmentDueDate — URL corrigida para base(companyId),
//   body corrigido (não mais double-stringificado); valorAPagarParcela exportada.
// DESIGN-38 FE (11/06/2026): timeline B1 (getHistoryTimeline), recebimento de
//   valor livre B3 (previewPayment + receiveFreePayment, shape preview===aplicação),
//   Pix EMV B2 (getInstallmentPix + getFreePix), devolução B4 (refundSale) e
//   recibo B5 (printReceipt, mesmo padrão auth do printCarne).
//   overdue/next_due_date em CreditBalanceItem (vêm de /balances, Aura-backend#187).
// fix (11/06/2026): A3-FE Idempotency-Key via header nos POST de dinheiro.
// DESIGN-38 indicadores (13/06/2026): portfolio_open_amount + customers_with_balance
//   adicionados ao tipo CreditDashboard (aditivo, backend já entrega).
// feat(unify) (13/06/2026): UnifyPlan + previewUnify + applyUnify para
//   unificação de carnê existente + nova compra num cronograma único.
// ============================================================
import { request, BASE_URL } from "@/services/api";
import type { GroupOpenItem } from "@/utils/creditoOutraLoja";
import { useAuthStore } from "@/stores/auth";
import type { ModeloDeMensagem, Situacao } from "@/utils/crediarioMensagem";
import { openPrintWindow } from "@/services/printWindow";
import { tipoDoCarne } from "@/lib/impressaoDesktop";
import { comWaQr } from "@/utils/waQrPapeis";
import type { ValeDevolvido } from "@/utils/valePresente";
import {
  carnePrintPath, type OpcoesDeImpressao, type CompraDoCarne, type ParcelaPagaDoCarne,
} from "@/utils/crediarioCarne";

// ─── Fiado (legado) ────────────────────────────────────────────────────────
// ── Teto de parcelas (21/08/2026) ────────────────────────────────────────
// Espelha MAX_INSTALLMENTS_CEILING do backend (services/credit/terms.js).
// Relato Valen: crediário de R$5.400 em 54x. O app tinha três tetos próprios
// (12 do default de config, 100 hardcoded em três telas) e o backend cortava
// em silêncio — 54x virava 12x sem erro em lugar nenhum. Agora o teto é um só,
// alto, e serve de guarda-corpo; o teto de verdade é o da loja (config).
export const MAX_INSTALLMENTS_CEILING = 500;

export type CreditBalanceItem = {
  id: string; name: string; phone: string | null; cpf_cnpj: string | null;
  balance: number; total_debited: number; total_paid: number; last_activity_at: string | null;
  // DESIGN-38: atraso calculado por data (SP tz) no backend /balances.
  // Opcionais — respostas antigas podem não trazer.
  overdue?: boolean;
  next_due_date?: string | null;
  /** Vencimento mais antigo que REALMENTE conta como atraso (já com carência
   *  e sem parcelas retroativas). Base correta do aging — o next_due_date é só
   *  "o próximo a vencer". */
  oldest_overdue_date?: string | null;
  /** Parcelas vencidas cadastradas DEPOIS do próprio vencimento (carnê
   *  histórico digitalizado). Não é inadimplência: é "a conferir". */
  to_review_count?: number;
  /** 08/10/2026 (Valen): quanto há em parcelas abertas e se isso passa do
   *  saldo do razão (débito apagado com parcela viva). Com saldo zerado e
   *  parcela aberta o backend manda overdue=false e a linha diz "Conferir",
   *  nunca "Em atraso" — ninguém está em atraso de uma dívida que não existe. */
  open_installments?: number;
  ledger_mismatch?: boolean;
};
export type CreditTransaction = {
  id: string; sale_id: string | null; type: "debit" | "payment" | "refund";
  amount: number; payment_method: string | null; notes: string | null; created_at: string;
  account_id?: string | null;
  account_name?: string | null;
};

// ─── F3: Carnê / conta ────────────────────────────────────────────────────────
export type CreditAccount = {
  id: string | null;           // null = conta geral legado
  name: string;
  status: "open" | "closed";
  balance: number;
  open_count: number;
  next_due_date: string | null;
  overdue: boolean;
  /** Parcelas retroativas vencidas neste carnê (a conferir, não é atraso). */
  to_review_count?: number;
  period_unit: "day" | "week" | "month";
  period_count: number;
  // ── Carnês por compra (10/10/2026, Aura-backend#803) ─────────────────
  // Todos opcionais: backend anterior não manda nenhum, e a ficha cai no
  // que já mostrava (nome, saldo, parcelas). A leitura fica em
  // utils/crediarioCarne.derivarCarne — não espalhe `acc.remaining ?? ...`.
  /** Itens da compra (ou das compras, no grupo sem carnê). */
  purchases?: CompraDoCarne[];
  purchases_total?: number;
  total_amount?: number;
  refunded_total?: number;
  /** Parcelas do carnê, pagas e a pagar. 0 = venda 1x/fiado (sem parcelas). */
  total_count?: number;
  paid_count?: number;
  paid_installments?: ParcelaPagaDoCarne[];
  open_remaining?: number;
  unscheduled?: number;
  /** Quanto falta pagar. É ESTE o número do cartão — `balance` não desconta
   *  recebimento livre. */
  remaining?: number;
  created_at?: string | null;
  /** Carnês que foram juntados para formar este. */
  merged_from?: Array<{ id: string; name: string }>;
};

export type CreditCustomerDetail = {
  customer: { id: string; name: string; phone: string; cpf_cnpj: string; company_id?: string };
  /** Saldo da mesma cliente nas outras lojas do dono (Aura-backend#717). */
  group_open?: GroupOpenItem[];
  /** 28/11/2026 (Aura-backend, crediário de uma fonte só): a CONTA do
   *  cliente — razão + o que os carnês cobram acima dele. É o "em aberto". */
  balance: number; total_debited: number; total_paid: number;
  /** Saldo só do razão (auditoria). `balance - ledger_balance` = ajuste de cálculo. */
  ledger_balance?: number;
  calc_adjustment?: number;
  last_activity_at: string | null; transactions: CreditTransaction[];
  open_installments?: CreditInstallment[];
  accounts?: CreditAccount[];
  /** 08/10/2026: soma das parcelas abertas e se ela passa do saldo (desde
   *  28/11/2026, da conta do cliente). */
  open_installments_total?: number;
  ledger_mismatch?: boolean;
};

// ─── Parcelado ───────────────────────────────────────────────────────────────
export type ScoreLabel = "premium" | "bom" | "regular" | "restrito" | "bloqueado";

// ─── F2: Termos por cliente ───────────────────────────────────────────────
export type CustomerTermsOverrides = {
  interest_rate: number | null;
  max_installments: number | null;
  period_unit: "day" | "week" | "month" | null;
  period_count: number | null;
  due_day: number | null;
  late_fee_rate: number | null;
  late_interest_daily: number | null;
};
export type CustomerTermsEffective = {
  interest_rate: number;
  max_installments: number;
  period_unit: "day" | "week" | "month";
  period_count: number;
  due_day: number | null;
  late_fee_rate: number;
  late_interest_daily: number;
};
export type CustomerTerms = {
  overrides: CustomerTermsOverrides;
  effective: CustomerTermsEffective;
};

// ─── Fase 1: score_warning ───────────────────────────────────────────────────────
export type ScoreWarning = {
  below_min: true;
  threshold: number;
  actual: number;
};

export type CreditProfile = {
  id: string; company_id: string; customer_id: string;
  credit_limit: number; credit_used: number; credit_score: number;
  label: ScoreLabel; status: "active" | "blocked" | "suspended";
  blocked_reason: string | null; avg_days_late: number;
  total_purchases: number; total_paid_count: number;
  total_paid_on_time: number; relationship_months: number;
  score_updated_at: string; notes: string | null;
  open_installments?: CreditInstallment[];
  config?: CreditPlanConfig;
  terms?: CustomerTerms;
  // Fase 1 FE — campos novos (podem vir undefined em respostas antigas)
  score_label?: string | null;
  available_limit?: number;
  score_warning?: ScoreWarning | null;
};

export type PeriodUnit = "day" | "week" | "month";

export type CreditPlanConfig = {
  company_id: string; max_installments: number;
  min_installment_value: number; interest_rate: number;
  late_fee_rate: number; late_interest_daily: number;
  /** @deprecated nada no backend lê este campo; o aviso é score_warn_min.
   *  RA-12: a tela de configurações não lê nem envia. */
  require_score_min?: number;
  /** @deprecated nada no backend lê este campo: não existe bloqueio
   *  automático por atraso, o único bloqueio é o manual. RA-12: a tela de
   *  configurações não lê nem envia. A coluna continua no banco. */
  auto_block_days?: number;
  period_unit?: PeriodUnit;
  period_count?: number;
  /** 13/10/2026 (Aura-backend#816): até quantos dias à frente a 1ª parcela
   *  pode cair em POST /credit/installments (90 hoje). Só leitura. */
  first_due_date_max_days?: number;
  /** Fase 1: aviso quando score < score_warn_min. Nunca bloqueia — só alerta. */
  score_warn_min?: number | null;
  // ── Fase 2: encargos por atraso (opt-in, default OFF) ──────
  /** Liga/desliga cobrança de mora+multa em parcelas vencidas. Default false. */
  late_charges_enabled?: boolean;
  /**
   * Carência em dias após o vencimento antes de aplicar encargos.
   * Default 3. Só relevante quando late_charges_enabled = true.
   */
  late_grace_days?: number;
  // late_fee_rate e late_interest_daily já existiam acima.
  // late_fee_rate  = multa única (decimal, ex.: 0.02 = 2%).
  // late_interest_daily = mora ao dia (decimal, ex.: 0.000333... = 1%/mês).
};

export type CreditInstallment = {
  id: string; sale_id: string | null; customer_id: string; company_id: string;
  installment_number: number; total_installments: number;
  amount_due: number; amount_paid: number;
  covered_amount: number;
  remaining?: number;
  due_date: string; paid_at: string | null;
  status: "pending" | "paid" | "overdue" | "cancelled";
  pix_link: string | null; late_fee: number; late_interest: number;
  collection_stage: number;
  customer_name?: string; customer_phone?: string;
  // Fase 1 FE: account_id pode vir undefined em respostas antigas — tratar como null
  account_id?: string | null;
  // ── Regra única de atraso (backend services/credit/overdue.js) ──
  /** ÚNICA fonte de verdade de atraso desta parcela. NÃO use `status` para
   *  isso: ele só é sincronizado quando alguém abre o dashboard e fica
   *  congelado no meio tempo (relato Valen/livia aline, 18/08/2026 — ficha
   *  dizia "Em atraso" com o carnê "Em dia"). Undefined = backend antigo. */
  is_overdue?: boolean;
  /** Parcela retroativa vencida: cadastrada depois do próprio vencimento. */
  needs_review?: boolean;
  /** Dias de atraso reais (sem carência), só para exibição. */
  days_late?: number;
  // ── Fase 2: encargos calculados pelo backend (undefined = capability OFF) ──
  /** Total de encargos (multa + mora) sobre esta parcela. Undefined quando capability OFF. */
  charges_total?: number;
  /** Dias de atraso na data do cálculo. Undefined quando capability OFF. */
  days_overdue?: number;
  /** Dias efetivamente cobrados (após carência). Undefined quando capability OFF. */
  days_charged?: number;
  /** Principal restante + charges_total. Undefined quando capability OFF. */
  total_due?: number;
};

export type CreditDashboard = {
  kpis: {
    total_open_count: number; total_open_amount: number;
    overdue_count: number; overdue_amount: number;
    /** Parcelas retroativas vencidas (a conferir) — não entram no atraso. */
    to_review_count?: number; to_review_amount?: number;
    critical_count: number; critical_amount: number;
    defaulting_customers: number;
    paid_this_month_count: number; paid_this_month_amount: number;
    /**
     * Saldo REAL da carteira (parcelado + à vista + débito avulso).
     * Mais completo que total_open_amount que conta só parcelado.
     * Opcional — respostas de backends antigos podem não trazer.
     */
    portfolio_open_amount?: number;
    /**
     * Número de clientes com saldo em aberto (qualquer modalidade).
     * Opcional — respostas de backends antigos podem não trazer.
     */
    customers_with_balance?: number;
  };
  top_defaulters: Array<{
    customer_id: string; customer_name: string; phone: string;
    overdue_count: number; total_overdue: number;
    oldest_due_date: string; collection_stage: number;
    credit_score: number; credit_status: string;
  }>;
};

export type AgingRow = {
  faixa: "a_vencer" | "1_30_dias" | "31_60_dias" | "61_90_dias" | "acima_90";
  count: number; amount: number;
};

export type CollectionRules = {
  company_id: string; enabled: boolean; whatsapp_connected: boolean;
  pix_key?: string | null;
  rules: Array<{
    id: string; name: string; days_relative: number;
    template: string; channel: string; enabled: boolean;
  }>;
  /**
   * Fase 6a — interruptor do envio AUTOMÁTICO pelo WhatsApp oficial
   * (Cloud API, pago). Estado declarado, não deduzido: `whatsapp_connected`
   * é flag legada da tela antiga e NÃO diz se pode enviar.
   *
   * Opcional porque backend anterior à Fase 6 não devolve o campo — e
   * ausente conta como DESLIGADO, nunca como ligado.
   */
  whatsapp_auto?: boolean;
  /** Quando o automático foi ligado. Só informativo. */
  whatsapp_auto_since?: string | null;
};

/**
 * 'whatsapp' = texto pronto para o wa.me (manual, grátis).
 * 'whatsapp_auto' = enfileira na Cloud API (Fase 6e) — mensagem paga.
 * 'push'/'system' = avisos internos, sem custo.
 */
export type CollectionChannel = "whatsapp" | "whatsapp_auto" | "push" | "system" | (string & {});

export type CollectionTriggerResult = {
  success: boolean; message: string; phone: string; days_late: number;
  /**
   * Só vem com channel 'whatsapp_auto'. `false` NÃO é erro: é uma guarda
   * tendo funcionado (opt-out, teto diário, template pendente…) e o
   * motivo vem em `reason` para a tela traduzir.
   */
  queued?: boolean;
  outbox_id?: string | null;
  reason?: string | null;
};

export type CollectionAutoRunResult = {
  enqueued?: number;
  skipped?: Record<string, number>;
  rules?: number;
  /** Preenchido quando a régua inteira foi pulada por uma guarda. */
  skipped_reason?: string | null;
};

export type CreditPreview = {
  balance: number;
  open_installments_count: number;
  overdue_count: number;
  next_due_date: string | null;
  score: number;
  score_label: ScoreLabel;
  credit_limit: number;
  credit_used: number;
  over_limit: boolean;
  status: "active" | "blocked";
  blocked_reason: string | null;
};

export type FinancialReceivable = {
  customer_id: string | null;
  customer_name: string | null;
  phone: string | null;
  pending_count: number;
  total_open: number;
  oldest_due_date: string | null;
  overdue_count: number;
  overdue_amount: number;
  last_sale_at: string | null;
};
export type FinancialReceivables = {
  receivables: FinancialReceivable[];
  kpis: {
    total_open: number;
    total_overdue: number;
    customers_open: number;
    received_month: number;
  };
};

// ─── B1 (DESIGN-38): Histórico unificado (timeline paginada) ──────
export type CreditHistoryEvent = {
  id: string;
  type: "purchase" | "manual_debit" | "payment" | "exchange_credit" | "refund" | "credit_use";
  occurred_at: string;
  /** centavos/decimal; débito > 0, pagamento/crédito < 0 (convenção do ledger). */
  amount: number;
  sale_id: string | null;
  account_id: string | null;
  items?: Array<{ product_name: string; quantity: number; unit_price: number; total: number }> | null;
  /** 08/10/2026: `allocations` = parcelas que o pagamento cobriu (por carnê);
   *  `can_edit` = dá para editar/remover (tem a distribuição gravada).
   *  Ausentes em backend antigo. */
  payment?: {
    method: string | null;
    allocations?: import("@/utils/crediarioPagamento").AlocacaoDoPagamento[];
    can_edit?: boolean;
  } | null;
  meta?: Record<string, any>;
};
export type CreditHistoryPage = { events: CreditHistoryEvent[]; next_cursor: string | null };

// ─── B3 (DESIGN-38): Recebimento de valor livre (preview === aplicação) ──
export type PaymentPlanLine = {
  installment_id: string; account_id: string | null; number: number | null;
  charges_paid: number; principal_paid: number; status_after: string | null;
  /** 15/09/2026: total do cronograma e vencimento (AAAA-MM-DD). Ausentes em backend antigo. */
  total_installments?: number | null; due_date?: string | null;
};
/** Shape canônico: o GET /payments/preview e o POST /payments retornam isto. */
export type PaymentPlan = {
  applied: PaymentPlanLine[]; new_balance: number; credit_generated: number;
  /** Só no POST (15/09/2026): id do pagamento, para abrir o recibo na hora. */
  transaction_id?: string | null;
};

// ─── B2 (DESIGN-38): Pix EMV por parcela / valor livre ───────────
export type CreditPix = {
  emv: string; amount: number; key_type: string | null; merchant_name: string;
  installment?: { id: string; number: number; due_date: string; account_id: string | null };
};

// ─── B4 (DESIGN-38): Devolução de venda no crediário ─────────────
export type RefundResult = {
  devolucao_sale_id: string;
  refund_value: number;
  abated_installments: Array<{
    installment_id: string; number: number;
    action: "cancelled" | "reduced"; amount: number; new_amount_due?: number;
  }>;
  credit_generated: number;
  new_balance: number;
  stock_restored: Array<{ product_id: string; variant_id: string | null; quantity: number }>;
  /** 18/11/2026 (Aura-backend#1081): parte da venda paga fora do crediário
   *  (dinheiro, Pix, cartão). A devolução não devolve nem vira crédito; só
   *  vem quando há. Backend antigo: ausente. */
  pago_fora_do_crediario?: number;
  /** 22/12/2026: a parte paga com vale-presente voltou para o mesmo vale. */
  vale_presente?: { devolvidos: ValeDevolvido[] };
};


// ─── Unify (13/06/2026): Unificação de carnê existente + nova compra ──────
/**
 * Plano retornado tanto pelo GET /unify/preview quanto pelo POST /unify.
 * O shape é idêntico nos dois endpoints — garante preview === apply.
 * Valores em REAIS.
 */
export type UnifyPlan = {
  /** Saldo restante em aberto antes desta nova compra (parcelas abertas do carnê). */
  open_remaining: number;
  /** Valor da nova compra sendo adicionada. */
  new_amount: number;
  /** Juros adicionados pelo backend (0 quando interest_rate=0). */
  interest_added: number;
  /** Total unificado = open_remaining + new_amount + interest_added. */
  total: number;
  /** Número de parcelas do novo cronograma. */
  installments_count: number;
  /** Cronograma de parcelas resultante. */
  schedule: Array<{ number: number; amount_due: number; due_date: string }>;
  /** IDs das parcelas antigas que serão canceladas/substituídas. */
  replaced_installment_ids: string[];
  /** IDs das parcelas da nova compra que foram incorporadas (opcional — backend pode omitir). */
  applied_installment_ids?: string[];
};

// ─── Lançamento manual ──────────────────────────────────────────────────────
export type ManualEntryPayload = {
  customer_id?: string;
  new_customer?: { name: string; phone: string };
  amount: number;
  installments?: number;
  interest_rate?: number;
  first_due_date?: string;
  entry_date?: string;
  period_unit?: PeriodUnit;
  period_count?: number;
  description?: string;
  account_id?: string | null;       // F3: carnê existente
  new_account_name?: string;        // F3: criar carnê inline
  /** 10/10/2026 (Aura-backend#803): cria um carnê para este lançamento. Sem
   *  new_account_name o backend nomeia "Lançamento de DD/MM". */
  new_account?: boolean;
};

/** 30/12/2026: "Anotar um fiado". Pessoa nova nasce só com o nome; sem juros, uma parcela. */
export type FiadoPayload = { customer_id?: string; new_customer?: { name: string }; amount: number; first_due_date: string };

export type ClienteDaBusca = { id: string; name: string; phone: string | null; cpf_cnpj?: string | null };

/** GET /credit/vencem: uma linha por pessoa e por loja, com o valor do livro. */
export type FiadoDoDia = {
  customer_id: string;
  company_id: string;
  loja: string | null;
  nome: string;
  telefone: string | null;
  /** O menor entre as parcelas do dia e o que a pessoa deve. */
  valor: number;
  /** AAAA-MM-DD */
  vencimento: string;
  parcelas: number;
  /** "2/5"; null quando há mais de uma no dia. */
  parcela: string | null;
  saldo: number;
  /** As parcelas somam mais que o livro: conferir antes de cobrar. */
  confira: boolean;
};
export type FiadosDoDia = { hoje: string; dia: string; n: number; total: number; clientes: FiadoDoDia[] };

export type ManualEntryResult = {
  customer: { id: string; name: string };
  transaction: { id: string; amount: number; type: string; notes: string; created_at: string };
  installments: CreditInstallment[];
  new_balance: number;
  account_id: string | null;
  /** Aura-backend#816: a 1ª parcela e as datas (YYYY-MM-DD) como o servidor gravou. */
  first_due_date?: string;
  due_dates?: string[];
};

// ─── Recebimento (F3) ───────────────────────────────────────────────────────
export type PaymentAllocation = { account_id: string | null; amount: number };
export type ReceivePaymentBody =
  | { amount: number; payment_method?: string; notes?: string; paid_at?: string; account_id?: string | null; confirmar_repetido?: boolean }
  | { payment_method?: string; paid_at?: string; allocations: PaymentAllocation[]; confirmar_repetido?: boolean };

export type ReceivePaymentResult = {
  mode: "global" | "account" | "allocations";
  account_id?: string | null;
  transaction?: CreditTransaction;
  new_balance: number;
  settled_receivables?: any[];
  allocations?: Array<{
    account_id: string | null;
    amount: number;
    transaction: CreditTransaction | null;
    settled: any[];
  }>;
  notes?: string | null;
  legacy_amount?: number;
  // ── Fase 2: encargos quitados (undefined quando capability OFF) ──
  /** Total de encargos (multa+mora) quitados neste recebimento. */
  charges_paid?: number;
  /** Detalhe por parcela. */
  charges_detail?: Array<{
    installment_id: string;
    late_fee: number;
    late_interest: number;
  }>;
};

// ─── Novo carnê ─────────────────────────────────────────────────────────
export type CreateAccountBody = {
  name: string;
  interest_rate?: number;
  period_unit?: PeriodUnit;
  period_count?: number;
  due_day?: number;
  max_installments?: number;
  late_fee_rate?: number;
  late_interest_daily?: number;
};

// ─── Fase 1: Print carnê (autenticado) ───────────────────────
// ARMADILHA: GET /print/credit/:cid/carne exige Authorization header.
// window.open() direto dá "Token não fornecido".
// Solução: fetch com Bearer token → texto HTML → document.write em nova janela.
//
// 10/10/2026 (Aura-backend#802): `opts.format` ("a4" | "bobina", padrão bobina)
// e `opts.accountId` (um carnê só; null = grupo sem carnê). Sem opts a URL é
// a de sempre — backend antigo ignora os parâmetros e imprime tudo em bobina.
export async function printCarne(companyId: string, customerId: string, opts?: OpcoesDeImpressao): Promise<void> {
  if (typeof window === "undefined") return;
  // 18/07: via openPrintWindow (navega pra blob URL). O padrão antigo
  // (window.open("") + document.write + setTimeout window.print()) fazia o
  // auto-print morrer na criação do preview → "Falha na impressão". O
  // disparo agora é do autoPrintScript no HTML servido, não daqui.
  const token = useAuthStore.getState().token;
  // E5: `wa_qr=1` só com a tela nova liberada para a sessão (utils/waQrPapeis); sem ela a URL é a de sempre.
  const url = comWaQr(BASE_URL + carnePrintPath(companyId, customerId, opts));
  const outcome = await openPrintWindow(async () => {
    const resp = await fetch(url, { headers: token ? { Authorization: "Bearer " + token } : {} });
    if (!resp.ok) return { ok: false as const, error: "Erro ao carregar carnê (" + resp.status + ")." };
    return { ok: true as const, html: await resp.text() };
  // ap-24c: no app para PC, A4 (@page A4 14 mm) na impressora A4; bobina e
  // 58 mm (@page size:auto, feito para a térmica) na impressora de cupom.
  }, undefined, { tipoNoDesktop: tipoDoCarne(opts && opts.format) });
  if (outcome === "blocked") alert("Permita pop-ups para imprimir o carnê.");
}

// ─── B5 (DESIGN-38): Print recibo de pagamento (autenticado) ──────
// Mesmo padrão do printCarne: GET /print/credit/receipts/:txId exige Bearer.
export async function printReceipt(companyId: string, transactionId: string): Promise<void> {
  if (typeof window === "undefined") return;
  // 18/07: via openPrintWindow (blob URL) — ver printCarne.
  const token = useAuthStore.getState().token;
  const url = BASE_URL + "/companies/" + companyId + "/print/credit/receipts/" + transactionId;
  const outcome = await openPrintWindow(async () => {
    const resp = await fetch(url, { headers: token ? { Authorization: "Bearer " + token } : {} });
    if (!resp.ok) return { ok: false as const, error: "Erro ao carregar recibo (" + resp.status + ")." };
    return { ok: true as const, html: await resp.text() };
  }, undefined, { tipoNoDesktop: "cupom" }); // ap-24c: mesmo papel do carnê em bobina
  if (outcome === "blocked") alert("Permita pop-ups para imprimir o recibo.");
}

// ─── Entrega 2: fonte Única de "valor a pagar" de uma parcela ────────────────
/**
 * Valor canônico "a pagar" de uma parcela: principal em aberto + encargos (se houver).
 * total_due já = (amount_due - covered_amount) + mora/multa; cai no principal quando encargos OFF.
 * NUNCA usar amount_due cheio (ignora pagamento parcial).
 */
export function valorAPagarParcela(inst: CreditInstallment): number {
  const rem = inst.remaining ?? (Number(inst.amount_due || 0) - Number(inst.covered_amount || 0));
  return Number(inst.total_due ?? rem);
}

/** GET /credit/message-templates. source 'aura' = a loja ainda não salvou modelo. */
export type MessageTemplatesList = {
  source: "aura" | "loja";
  templates: ModeloDeMensagem[];
  limit: number;
  max_body: number;
  variables?: string[];
  schema_pending?: boolean;
  imported_from_regua?: number;
};

const base = (companyId: string) => `/companies/${companyId}/credit`;

export const creditApi = {
  // ── Fiado (legado) ────────────────────────────────────────────────────────────────
  listBalances(companyId: string, opts?: { onlyOpen?: boolean; q?: string }) {
    const qs = new URLSearchParams();
    if (opts?.onlyOpen === false) qs.set("only_open", "false");
    if (opts?.q) qs.set("q", opts.q);
    const tail = qs.toString() ? `?${qs}` : "";
    return request<{ customers: CreditBalanceItem[]; total_open: number; customers_open: number }>(
      `${base(companyId)}/balances${tail}`
    );
  },
  getCustomerHistory(companyId: string, customerId: string) {
    return request<CreditCustomerDetail>(`${base(companyId)}/customer/${customerId}`);
  },
  receivePayment(companyId: string, customerId: string, body: ReceivePaymentBody) {
    // A3-FE: Idempotency-Key via custom header to prevent double-debits on retry
    const idempKey = "rp-" + companyId + "-" + customerId + "-" + Date.now();
    return request<ReceivePaymentResult>(
      `${base(companyId)}/customer/${customerId}/payment`, { method: "POST", body, headers: { "Idempotency-Key": idempKey } }
    );
  },
  /** Remove um recebimento (DELETE /credit/payments/:id): parcelas, Financeiro
   *  e caixa voltam ao que eram. Sem prazo desde 08/10/2026. */
  undoPayment(companyId: string, transactionId: string) {
    return request<{ undone: boolean; customer_id: string; new_balance: number; installments_reopened: number }>(
      `${base(companyId)}/payments/${transactionId}`, { method: "DELETE" }
    );
  },
  /** Corrige um recebimento (PATCH /credit/payments/:id). Mande só o que mudou.
   *  O backend desfaz e relança: o id do pagamento muda (`transaction_id`). */
  editPayment(
    companyId: string,
    transactionId: string,
    body: Partial<{ amount: number; method: string; paid_at: string; customer_id: string }>,
  ) {
    return request<{
      edited: boolean; transaction_id: string | null; previous_transaction_id: string;
      customer_id: string; previous_customer_id: string; moved: boolean;
      new_balance: number; previous_customer_balance: number | null;
    }>(`${base(companyId)}/payments/${transactionId}`, { method: "PATCH", body });
  },
  undoTransaction(companyId: string, transactionId: string) {
    // cancelled_installments / reallocated_amount / credit_left: backend novo
    // (parcelas do lançamento são canceladas junto); backend antigo não manda.
    return request<{
      deleted: boolean; new_balance: number;
      cancelled_installments?: number; reallocated_amount?: number; credit_left?: number;
    }>(
      `${base(companyId)}/transaction/${transactionId}`, { method: "DELETE" }
    );
  },
  // Exclui um carnê inteiro. ?permanente=1 (28/12/2026, Aura-backend#1313): sai
  // o que falta pagar, sem recusa por recebimento ou venda. accountId
  // "sem-carne" = as compras sem carnê. Erros em utils/crediarioExcluirCarne.
  deleteCarne(companyId: string, customerId: string, accountId: string) {
    return request<{
      deleted: boolean; account_id: string | null; customer_id: string;
      removed_amount: number; cancelled_installments: number;
      removed_transactions: number; reallocated_amount: number; new_balance: number;
    }>(
      `${base(companyId)}/customers/${customerId}/accounts/${accountId}?permanente=1`, { method: "DELETE" }
    );
  },

  // ── Perfil parcelado ────────────────────────────────────────────────────────────────
  getCustomerProfile(companyId: string, customerId: string) {
    return request<CreditProfile>(`${base(companyId)}/customers/${customerId}/profile`);
  },
  setCustomerLimit(companyId: string, customerId: string, creditLimit: number) {
    return request<CreditProfile>(`${base(companyId)}/customers/${customerId}/limit`, {
      method: "PUT", body: { credit_limit: creditLimit },
    });
  },
  blockCustomer(companyId: string, customerId: string, action: "block" | "unblock", reason?: string) {
    return request<CreditProfile>(`${base(companyId)}/customers/${customerId}/block`, {
      method: "PATCH", body: { action, reason },
    });
  },

  // ── F2: Termos por cliente ─────────────────────────────────────────────────────────────
  updateCustomerTerms(companyId: string, customerId: string, body: Partial<CustomerTermsOverrides> | null) {
    return request<CreditProfile>(
      `${base(companyId)}/customers/${customerId}/terms`,
      { method: "PUT", body: body ?? null }
    );
  },

  // ── F3: Carnês ───────────────────────────────────────────────────────────────────
  createAccount(companyId: string, customerId: string, body: CreateAccountBody) {
    return request<{ account: CreditAccount }>(
      `${base(companyId)}/customer/${customerId}/accounts`,
      { method: "POST", body }
    );
  },

  // ── Preview / quick customer ─────────────────────────────────────────────────────────────
  getCustomerPreview(companyId: string, customerId: string) {
    return request<CreditPreview>(`${base(companyId)}/customers/${customerId}/preview`);
  },
  quickCustomer(companyId: string, body: { name?: string; phone?: string; cpf_cnpj?: string; credit_limit?: number }) {
    return request<{ customer: { id: string; name: string; phone: string }; preview: CreditPreview }>(
      `${base(companyId)}/quick-customer`, { method: "POST", body }
    );
  },

  // ── Plan config ───────────────────────────────────────────────────────────────────
  getPlanConfig(companyId: string) {
    return request<CreditPlanConfig>(`${base(companyId)}/plan-config`);
  },
  updatePlanConfig(companyId: string, body: Partial<CreditPlanConfig>) {
    return request<CreditPlanConfig>(`${base(companyId)}/plan-config`, { method: "PUT", body });
  },

  // ── Installments ─────────────────────────────────────────────────────────────────────
  createInstallments(companyId: string, body: {
    customer_id: string; sale_id?: string; total_amount: number;
    installments: number;
    /** Opcional desde o Aura-backend#816 (padrão: hoje + 1 mês; janela em plan-config). */
    first_due_date?: string;
    period_unit?: PeriodUnit; period_count?: number;
  }) {
    return request<{ installments: CreditInstallment[]; first_due_date?: string; due_dates?: string[] }>(
      `${base(companyId)}/installments`, { method: "POST", body }
    );
  },
  listInstallments(companyId: string, opts?: { customer_id?: string; status?: string; page?: number; limit?: number }) {
    const qs = new URLSearchParams();
    if (opts?.customer_id) qs.set("customer_id", opts.customer_id);
    if (opts?.status) qs.set("status", opts.status);
    if (opts?.page) qs.set("page", String(opts.page));
    if (opts?.limit) qs.set("limit", String(opts.limit));
    const tail = qs.toString() ? `?${qs}` : "";
    return request<{ data: CreditInstallment[]; total: number; page: number; limit: number }>(
      `${base(companyId)}/installments${tail}`
    );
  },
  payInstallment(companyId: string, installmentId: string, body?: { amount_paid?: number; payment_method?: string }) {
    return request<CreditInstallment & { new_balance: number; settled: any[] }>(
      `${base(companyId)}/installments/${installmentId}/pay`, { method: "PATCH", body: body || {} }
    );
  },
  cancelInstallment(companyId: string, installmentId: string) {
    return request<CreditInstallment>(
      `${base(companyId)}/installments/${installmentId}/cancel`, { method: "PATCH", body: {} }
    );
  },
  // fix (08/06/2026): URL corrigida para base(companyId)/installments/...
  // e body passado como objeto puro (request() já faz JSON.stringify internamente —
  // passar JSON.stringify(...) causava double-stringify e due_date chegava undefined).
  editInstallmentDueDate(companyId: string, installmentId: string, dueDate: string) {
    return request<{ success: boolean; updated_count: number }>(
      `${base(companyId)}/installments/${installmentId}/due-date`,
      { method: "PATCH", body: { due_date: dueDate } }
    );
  },

  // ── Dashboard / analytics ────────────────────────────────────────────────────────────────
  getDashboard(companyId: string) {
    return request<CreditDashboard>(`${base(companyId)}/dashboard`);
  },
  getAging(companyId: string) {
    return request<AgingRow[]>(`${base(companyId)}/dashboard/aging`);
  },
  // ── Modelos de mensagem do Cobrar (21/11/2026, migration 462) ──
  // Toda escrita devolve a lista inteira já atualizada (mesmo shape do GET).
  listMessageTemplates(companyId: string) {
    return request<MessageTemplatesList>(`${base(companyId)}/message-templates`);
  },
  createMessageTemplate(companyId: string, body: { name: string; body: string; situation?: Situacao | null; replaces_aura?: string | null }) {
    return request<MessageTemplatesList & { template: ModeloDeMensagem }>(
      `${base(companyId)}/message-templates`, { method: "POST", body }
    );
  },
  updateMessageTemplate(companyId: string, templateId: string, patch: { name?: string; body?: string; situation?: Situacao | null }) {
    return request<MessageTemplatesList & { template: ModeloDeMensagem }>(
      `${base(companyId)}/message-templates/${templateId}`, { method: "PATCH", body: patch }
    );
  },
  setDefaultMessageTemplate(companyId: string, templateId: string, situation: Situacao | null) {
    return request<MessageTemplatesList & { template: ModeloDeMensagem }>(
      `${base(companyId)}/message-templates/${templateId}/default`, { method: "POST", body: { situation } }
    );
  },
  deleteMessageTemplate(companyId: string, templateId: string) {
    return request<MessageTemplatesList & { deleted: boolean }>(
      `${base(companyId)}/message-templates/${templateId}`, { method: "DELETE" }
    );
  },
  getCollectionRules(companyId: string) {
    return request<CollectionRules>(`${base(companyId)}/collection/rules`);
  },
  updateCollectionRules(companyId: string, body: Partial<CollectionRules>) {
    return request<CollectionRules>(`${base(companyId)}/collection/rules`, { method: "PUT", body });
  },
  /**
   * Dispara UM aviso de cobrança para uma parcela.
   *
   * `channel` default ('whatsapp') continua montando o texto para o
   * lojista abrir no wa.me — grátis, manual, nada sai sem ele tocar em
   * enviar. `channel: 'whatsapp_auto'` (Fase 6e) ENFILEIRA uma mensagem
   * de verdade na Cloud API: é paga pela Meta e passa pelas mesmas
   * guardas da régua automática, então só chame depois de confirmar com
   * o lojista.
   */
  triggerCollection(
    companyId: string,
    installmentId: string,
    body?: { template?: string; channel?: CollectionChannel }
  ) {
    return request<CollectionTriggerResult>(
      `${base(companyId)}/collection/trigger/${installmentId}`, { method: "POST", body: body || {} }
    );
  },

  /**
   * Roda a régua do crediário para ESTA company agora (Fase 6e).
   * `dry_run: true` não enfileira nada — é a contagem que a prévia usa.
   * Todas as guardas valem igual: sem plano/addon, sem conexão ou sem
   * template aprovado o backend devolve `skipped_reason` e não gasta.
   */
  runCollectionAuto(companyId: string, body?: { dry_run?: boolean; date?: string }) {
    return request<CollectionAutoRunResult>(
      `${base(companyId)}/collection/auto/run`, { method: "POST", body: body || {}, timeout: 30000 }
    );
  },

  getReceivables(companyId: string) {
    return request<FinancialReceivables>(`/companies/${companyId}/financial/receivables`);
  },

  /** `grupo`: procura também nas outras lojas do mesmo dono. */
  searchCustomers(companyId: string, q: string, opts?: { grupo?: boolean }): Promise<{ customers: Array<{ id: string; name: string; phone: string | null; cpf_cnpj: string | null }> }> {
    return request(`${base(companyId)}/customers/search?q=${encodeURIComponent(q)}${opts?.grupo ? "&grupo=1" : ""}`);
  },

  // A mesma chave a cada nova tentativa do mesmo fiado: o servidor devolve o
  // que já anotou. Parcela, juros e carnê vão escritos para o servidor de antes.
  anotarFiado(companyId: string, payload: FiadoPayload, chave: string): Promise<ManualEntryResult> {
    return request(`${base(companyId)}/manual-entry`, {
      method: "POST", body: { fiado: true, installments: 1, interest_rate: 0, new_account: true, ...payload }, headers: { "Idempotency-Key": chave },
    });
  },

  /** `dia`: "amanha", "hoje" ou AAAA-MM-DD. Sem loja: todas as que a pessoa alcança. */
  vencem(companyId: string | null, dia: string): Promise<FiadosDoDia> {
    return request<FiadosDoDia>(`${companyId ? base(companyId) : "/me/credit"}/vencem?dia=${dia}`, { retry: 0 });
  },

  // 13/08/2026: aceita idempotencyKey opcional (gerada 1x por sessão de
  // submissão no CriarLancamentoModal e reenviada em retries) -- protege
  // contra o incidente Valen (timeout no cliente com a tx já commitada no
  // servidor recriando a dívida inteira a cada nova tentativa).
  createManualEntry(companyId: string, payload: ManualEntryPayload, idempotencyKey?: string): Promise<ManualEntryResult> {
    return request(`${base(companyId)}/manual-entry`, {
      method: 'POST',
      body: payload,
      headers: idempotencyKey ? { "Idempotency-Key": idempotencyKey } : undefined,
    });
  },

  // ── B1 (DESIGN-38): Histórico unificado (timeline paginada por cursor) ──
  getHistoryTimeline(companyId: string, customerId: string, opts?: { limit?: number; cursor?: string; types?: string }) {
    const qs = new URLSearchParams();
    if (opts?.limit) qs.set("limit", String(opts.limit));
    if (opts?.cursor) qs.set("cursor", opts.cursor);
    if (opts?.types) qs.set("types", opts.types);
    const tail = qs.toString() ? `?${qs}` : "";
    return request<CreditHistoryPage>(`${base(companyId)}/customers/${customerId}/history${tail}`);
  },

  // ── B3 (DESIGN-38): Recebimento de valor livre (preview + aplicação) ──
  // previewPayment é READ-ONLY (dry-run). receiveFreePayment aplica.
  // Mesmo shape (PaymentPlan) nos dois — garantia preview === aplicação.
  previewPayment(companyId: string, customerId: string, opts: { amount: number; account_id?: string | null; paid_at?: string }) {
    const qs = new URLSearchParams();
    qs.set("amount", String(opts.amount));
    if (opts.account_id) qs.set("account_id", opts.account_id);
    if (opts.paid_at) qs.set("paid_at", opts.paid_at);
    return request<PaymentPlan>(`${base(companyId)}/customers/${customerId}/payments/preview?${qs}`);
  },
  receiveFreePayment(
    companyId: string, customerId: string,
    // confirmar_repetido (23/11/2026): a lojista viu o 409 PAGAMENTO_REPETIDO e confirmou.
    body: { amount: number; account_id?: string | null; method?: string; paid_at?: string; confirmar_repetido?: boolean },
    idempotencyKey?: string,
  ) {
    // Idempotency-Key: o chamador passa uma chave ESTÁVEL entre as tentativas
    // do mesmo pedido (utils/crediarioRecebimento.novaChaveDeRecebimento) —
    // é o que faz clique duplo e retry virarem replay no backend. Sem ela,
    // vale a chave por chamada de antes (07/10/2026), que não deduplica nada.
    const idempKey = idempotencyKey || ("rfp-" + companyId + "-" + customerId + "-" + Date.now());
    return request<PaymentPlan>(`${base(companyId)}/customers/${customerId}/payments`, { method: "POST", body, headers: { "Idempotency-Key": idempKey } });
  },

  // ── B2 (DESIGN-38): Pix EMV (copia-e-cola) — QR é gerado no front ──
  getInstallmentPix(companyId: string, installmentId: string) {
    return request<CreditPix>(`${base(companyId)}/installments/${installmentId}/pix`);
  },
  getFreePix(companyId: string, customerId: string, amount: number) {
    return request<CreditPix>(`${base(companyId)}/customers/${customerId}/pix?amount=${encodeURIComponent(String(amount))}`);
  },

  // ── B4 (DESIGN-38): Devolução de venda no crediário ──
  refundSale(companyId: string, saleId: string, body: { items: Array<{ sale_item_id: string; quantity: number }>; reason?: string }) {
    return request<RefundResult>(`${base(companyId)}/sales/${saleId}/refund`, { method: "POST", body });
  },

  // ── Unify (13/06/2026): Unificação de carnê + nova compra ──────────────────
  /**
   * Pré-visualização do cronograma unificado (GET, read-only, sem efeitos).
   * accountId=null ou "general" → usa a conta geral do cliente.
   * Retorna UnifyPlan com o shape idêntico ao do POST /unify.
   */
  previewUnify(
    companyId: string,
    customerId: string,
    accountId: string | null,
    opts: {
      amount: number;
      installments: number;
      first_due_date: string;
      period_unit?: PeriodUnit;
      period_count?: number;
    },
  ): Promise<UnifyPlan> {
    const aid = accountId || "general";
    const qs = new URLSearchParams();
    qs.set("amount", String(opts.amount));
    qs.set("installments", String(opts.installments));
    qs.set("first_due_date", opts.first_due_date);
    if (opts.period_unit) qs.set("period_unit", opts.period_unit);
    if (opts.period_count) qs.set("period_count", String(opts.period_count));
    return request<UnifyPlan>(
      `${base(companyId)}/customers/${customerId}/accounts/${aid}/unify/preview?${qs}`
    );
  },

  /**
   * Aplica a unificação: cancela o cronograma antigo e grava o novo.
   * Deve ser chamado APÓS o débito da nova compra já ter sido criado
   * (seja via POST /pdv/sale com installments=1, seja via createManualEntry
   * com installments=1). sale_id é opcional — passa quando disponível.
   * Idempotency-Key gerado localmente para evitar double-apply em retry.
   */
  applyUnify(
    companyId: string,
    customerId: string,
    accountId: string | null,
    body: {
      amount: number;
      installments: number;
      first_due_date: string;
      sale_id?: string;
      period_unit?: PeriodUnit;
      period_count?: number;
    },
  ): Promise<UnifyPlan> {
    const aid = accountId || "general";
    const idempKey = "unify-" + companyId + "-" + customerId + "-" + aid + "-" + Date.now();
    return request<UnifyPlan>(
      `${base(companyId)}/customers/${customerId}/accounts/${aid}/unify`,
      { method: "POST", body, headers: { "Idempotency-Key": idempKey } }
    );
  },
};
