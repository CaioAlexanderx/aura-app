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
  /** ciclo (monthly/annual) da troca; null = não informado */
  ciclo: string | null;
  /** cobrança da pendência (o Pix, ou a avulsa do cartão); null = não informada */
  paymentId: string | null;
  /** plano e ciclo que a loja tinha ao gerar a troca (para saber se "igual" prova alguma coisa) */
  antes: { plano: string; ciclo: string | null } | null;
};

export type PendingChange = {
  plan: string;
  cycle: string;
  billing_type?: string | null;
  payment_id: string | null;
  subscription_id?: string | null;
  expires_at: string | null;
};

/**
 * O /subscribe conferiu que a troca pendente JÁ estava paga (o aviso da Asaas
 * atrasou) e o plano dela está ativo: nada foi cobrado agora. Backend anterior
 * não manda o campo.
 */
export function jaEstavaPaga(res: unknown): boolean {
  const r = (res && typeof res === "object" ? res : {}) as Record<string, any>;
  return r.already_paid === true && r.confirmed === true;
}

/** O que o /subscribe devolveu: há troca pendente? (backend anterior: null) */
export function lerTrocaPendente(res: unknown, antes?: { plano?: string | null; ciclo?: string | null } | null): TrocaPendente | null {
  const r = (res && typeof res === "object" ? res : {}) as Record<string, any>;
  const p = r.pending_change;
  if (!p || typeof p !== "object" || typeof p.plan !== "string") return null;
  return {
    plano: String(p.plan).toLowerCase(),
    ciclo: typeof p.cycle === "string" && p.cycle ? String(p.cycle).toLowerCase() : null,
    paymentId: typeof p.payment_id === "string" && p.payment_id ? p.payment_id : null,
    antes: antes && antes.plano ? { plano: String(antes.plano).toLowerCase(), ciclo: antes.ciclo ? String(antes.ciclo).toLowerCase() : null } : null,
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
 *               consultada quando a pendência sumiu); null = não achou ou a
 *               leitura falhou
 * @param listaLida a lista de cobranças FOI lida: com fatura null, a cobrança
 *               não existe mais (Pix apagado). false = não dá para saber.
 *
 * Só conclui com a pendência fora do status E o plano E o ciclo da troca já
 * gravados na loja. Se a troca é igual ao que a loja já tinha, só a cobrança
 * paga prova. O que está gravado na loja decide antes de "encerrada". Fatura
 * que sumiu da lista encerra (o Pix não vale mais) sem concluir; /invoices com
 * erro não conclui nem encerra.
 */
export function decidirPolling(
  st: { billing_status?: string | null; plan?: string | null; billing_cycle?: string | null; pending_change?: PendingChange | null } | null | undefined,
  troca: TrocaPendente | null,
  fatura?: { status?: string | null } | null,
  listaLida: boolean = false,
): DecisaoDoPolling {
  if (!st) return "esperar";
  const ativa = st.billing_status === "active";
  // Sem troca pendente desta tela, ou backend sem o campo: a regra de sempre.
  if (!troca || st.pending_change === undefined) return ativa ? "concluido" : "esperar";

  const pc = st.pending_change;
  if (pc && (!troca.paymentId || pc.payment_id === troca.paymentId)) return "esperar";

  // A pendência sumiu: foi paga (plano novo gravado) ou morreu (Pix vencido,
  // substituída por outro Pix). A cobrança diz qual.
  const status = fatura && fatura.status ? String(fatura.status).toUpperCase() : null;
  const paga = !!status && PAGOS.indexOf(status) >= 0;
  const plano = String(st.plan || "").toLowerCase();
  const ciclo = String(st.billing_cycle || "").toLowerCase();
  const gravado = plano === troca.plano && (!troca.ciclo || ciclo === troca.ciclo);
  const mudouAlgo = !troca.antes || troca.antes.plano !== troca.plano || (!!troca.ciclo && troca.antes.ciclo !== troca.ciclo);
  // A loja já tem o plano e o ciclo da troca e antes não tinha: foi aplicada.
  if (gravado && (paga || mudouAlgo)) return ativa ? "concluido" : "esperar";
  if (paga) return "esperar";
  if (status || listaLida) return "encerrada";
  return "esperar";
}

export const TEXTO_PIX_ENCERRADO =
  "Esse Pix não vale mais e seu plano continua como estava. Gere outro Pix para trocar de plano.";

export const TEXTO_CARTAO_EM_ANALISE =
  "Cobrança em análise pelo emissor. Seu plano muda assim que o pagamento for confirmado.";
