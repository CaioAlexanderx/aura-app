// ============================================================
// AURA. — Troca de plano pendente (E3, 29/11/2026)
//
// Gerar o Pix (ou o cartão que ficou em análise) não muda mais o plano nem o
// billing_status da loja: o backend guarda a troca como pendência e só a
// confirmação do pagamento grava o plano novo. Por isso o app não pode mais
// concluir "pago" olhando billing_status === 'active' (a loja em dia já é
// 'active' antes de pagar). A tela conclui pelo pagamento da pendência.
//
// Contra o backend ANTIGO (sem pending_change na resposta do /subscribe e no
// /status) nada muda: a regra de sempre, billing_status === 'active'.
// ============================================================

export type TrocaPendente = {
  /** plano que o Pix/cartão vai ativar */
  plano: string;
  /** cobrança da pendência (o Pix, ou a avulsa do cartão); null = não informada */
  paymentId: string | null;
};

export type PendingChange = {
  plan: string;
  cycle: string;
  billing_type?: string | null;
  payment_id: string | null;
  subscription_id?: string | null;
  expires_at: string | null;
};

/** O que o /subscribe devolveu: há troca pendente? (backend anterior: null) */
export function lerTrocaPendente(res: unknown): TrocaPendente | null {
  const r = (res && typeof res === "object" ? res : {}) as Record<string, any>;
  const p = r.pending_change;
  if (!p || typeof p !== "object" || typeof p.plan !== "string") return null;
  return {
    plano: String(p.plan).toLowerCase(),
    paymentId: typeof p.payment_id === "string" && p.payment_id ? p.payment_id : null,
  };
}

export type DecisaoDoPolling = "esperar" | "concluido" | "encerrada";

const PAGOS = ["RECEIVED", "CONFIRMED", "RECEIVED_IN_CASH"];

/**
 * O que fazer a cada volta do polling.
 * @param st     resposta do GET /billing/status
 * @param troca  a troca pendente que ESTA tela gerou (null = esperando outra
 *               coisa, ex.: mensalidade em aberto, ou backend anterior)
 * @param fatura a cobrança da pendência lida em /billing/invoices (só
 *               consultada quando a pendência sumiu); null = não achou
 */
export function decidirPolling(
  st: { billing_status?: string | null; plan?: string | null; pending_change?: PendingChange | null } | null | undefined,
  troca: TrocaPendente | null,
  fatura?: { status?: string | null } | null,
): DecisaoDoPolling {
  if (!st) return "esperar";
  const ativa = st.billing_status === "active";
  // Sem troca pendente desta tela, ou backend sem o campo: a regra de sempre.
  if (!troca || st.pending_change === undefined) return ativa ? "concluido" : "esperar";

  const pc = st.pending_change;
  if (pc && (!troca.paymentId || pc.payment_id === troca.paymentId)) return "esperar";

  // A pendência sumiu: foi paga (plano novo gravado) ou morreu (Pix vencido,
  // substituída por outro Pix). A cobrança diz qual; sem ela, o plano.
  if (fatura && fatura.status) {
    if (PAGOS.indexOf(String(fatura.status).toUpperCase()) >= 0) return ativa ? "concluido" : "esperar";
    return "encerrada";
  }
  const plano = String(st.plan || "").toLowerCase();
  if (plano === troca.plano) return ativa ? "concluido" : "esperar";
  return "encerrada";
}

export const TEXTO_PIX_ENCERRADO =
  "Esse Pix não vale mais e seu plano continua como estava. Gere outro Pix para trocar de plano.";

export const TEXTO_CARTAO_EM_ANALISE =
  "Cobrança em análise pelo emissor. Seu plano muda assim que o pagamento for confirmado.";
