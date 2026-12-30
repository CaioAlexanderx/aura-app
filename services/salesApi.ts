import type { ValePresenteNoDetalhe, ValePresenteNoEstorno } from "./valePresenteApi";
import { request } from "./api";

export type SaleStatus = "completed" | "cancelled";

export type SaleDetailsItem = {
  id: string;
  product_id: string | null;
  variant_id?: string | null;
  quantity: number;
  unit_price: number;
  discount: number;
  total_price: number;
  product_name: string;
  image_url?: string | null;
  // 28/08/2026: no crediario a devolucao NAO apaga o sale_item — ela ancora uma
  // venda type='devolucao' e grava troca_returned_items. Sem expor isso, a tela
  // mostraria o produto como se ainda estivesse inteiro na venda.
  // Opcionais: backend anterior ao deploy do fix nao manda.
  returned_quantity?: number;
  available_quantity?: number;
  // 09/12/2026 (lucro por venda): só com ?lucro=1 e quem vê custo. null em
  // troca, cancelada e devolução. Ausente em backend antigo.
  lucro?: LucroDoItemDoDetalhe | null;
  // 30/12/2026: vendido sem cadastro (só nele). Sem nome digitado, product_name
  // já vem "sem descrição".
  sem_cadastro?: boolean;
};

// ── Lucro por venda (contrato de 09/12/2026, opt-in por ?lucro=1) ─────
// Só vem para quem vê custo (pode_ver_custo:true). Mesmas regras do
// resultado do período: item sem custo fica fora do custo, do lucro e da
// margem; troca e cancelada vêm com custo, lucro e margem null.
export type SituacaoDoLucro = "ok" | "parcial" | "sem_custo" | "troca" | "cancelada" | "vale_presente";

export type LucroDaVenda = {
  situacao: SituacaoDoLucro;
  /** total_amount (na troca, o líquido net_amount). */
  faturamento: number;
  custo: number | null;
  lucro: number | null;
  margem_pct: number | null;
  receita_com_custo: number;
  receita_sem_custo: number;
  itens_sem_custo: number;
};

/** Totais do filtro inteiro (não a página): só vendas 'sale' não canceladas. */
export type LucroDoPeriodo = {
  n_vendas: number;
  faturamento: number;
  custo: number | null;
  lucro: number | null;
  margem_pct: number | null;
  receita_com_custo: number;
  receita_sem_custo: number;
  itens_sem_custo: number;
  /** Dos sem custo, os vendidos sem cadastro e ainda não guardados. Só vem quando há algum. */
  itens_sem_cadastro?: number;
};

/** Item da lista com ?itens=1 (planilha). Troca e cancelada vêm com itens: []. */
export type ItemComLucro = {
  nome: string;
  variacao: string | null;
  quantidade: number;
  receita: number;
  custo_unitario: number | null;
  custo: number | null;
  lucro: number | null;
  margem_pct: number | null;
  sem_custo: boolean;
};

/** Item do detalhe (GET /sales/:id?lucro=1). */
export type LucroDoItemDoDetalhe = {
  receita: number;
  custo_unitario: number | null;
  custo: number | null;
  lucro: number | null;
  margem_pct: number | null;
  sem_custo: boolean;
};

export type SaleDetails = {
  has_sale: boolean;
  // De onde veio o vinculo: "pdv" = receita recebida na hora,
  // "credit" = "A Receber" do crediario. Ausente em backend antigo.
  sale_source?: "pdv" | "credit";
  transaction: {
    id: string;
    amount: number;
    description: string;
    employee_id?: string | null;
    employee_name?: string | null;
  };
  sale?: {
    id: string;
    // 01/09/2026: ver nota em SalesListItem.sale_number (opcional — este
    // endpoint nao estava na lista verificada em producao).
    sale_number?: number | null;
    total_amount: number;
    discount_amount: number;
    payment_method: string | null;
    status: string | null;
    cancelled_at?: string | null;
    created_at: string;
    is_credit?: boolean;
    // Crediario nao aceita produto novo depois de fechada: a divida e as
    // parcelas ja foram geradas junto com a venda.
    can_add_items?: boolean;
  };
  // 22/12/2026: a venda vendeu ou usou vale-presente (o mesmo bloco do detalhe
  // da venda). Ausente quando não há: os produtos se editam como sempre.
  vale_presente?: ValePresenteNoDetalhe | null;
  customer?: { id: string; name: string; phone?: string | null } | null;
  seller?: { id?: string | null; name?: string | null };
  items?: SaleDetailsItem[];
  available_employees: Array<{ id: string; name: string }>;
};

// Resultado da remocao de um item pela edicao do lancamento.
// No crediario o backend delega ao motor oficial de devolucao (abate as
// ultimas parcelas abertas, lanca 'refund' no ledger, reduz o A Receber) —
// por isso mode='credit_refund' e o bloco credit_refund.
export type RemoveSaleItemResult = {
  ok: boolean;
  mode?: "credit_refund";
  removed_item: {
    id: string; name: string; quantity: number; refund_amount: number;
    /** 28/12/2026: peças que já estavam fora do estoque (venda lançada no lugar de uma mudança à mão) e por isso não voltaram. */
    nao_voltou?: number;
  };
  new_sale_total: number;
  new_tx_amount: number;
  // true quando o lancamento sumiu (ultimo item removido / recebivel zerado).
  tx_removed?: boolean;
  sale_cancelled: boolean;
  credit_refund?: {
    devolucao_sale_id: string;
    refund_value: number;
    abated_installments: Array<{
      installment_id: string;
      number: number;
      action: "cancelled" | "reduced";
      amount: number;
      new_amount_due?: number;
    }>;
    credit_generated: number;
    new_balance: number;
  };
};

export type SalesListItem = {
  id: string;
  // 01/09/2026: sequencial legivel POR EMPRESA (comeca em 1). SO EXIBICAO —
  // o `id` (UUID) continua sendo a chave de toda rota (buscar, cancelar).
  // Em modo consolidado duas empresas podem ter a mesma #12: desambigue pela
  // company_id/company_name da mesma linha. null em venda anterior a migration.
  sale_number?: number | null;
  total_amount: number;
  discount_amount: number;
  payment_method: string | null;
  status: SaleStatus;
  // 29/05/2026: 'sale' | 'troca'. Backend GET /sales expoe o type pra UI
  // marcar a linha como "Troca" (a troca sempre apareceu na listagem).
  type?: "sale" | "troca" | string;
  // 02/06/2026: troca segmentada. exchange_of_sale_id = venda original;
  // returned_value = valor devolvido; net_amount = liquido (novos - devolvidos)
  // pra venda normal, net_amount === total_amount.
  exchange_of_sale_id?: string | null;
  returned_value?: number;
  net_amount?: number;
  cancelled_at?: string | null;
  created_at: string;
  customer: { id: string; name: string } | null;
  seller: { id: string | null; name: string | null };
  items_count: number;
  transaction_id: string | null;
  // 22/12/2026: quanto a venda vendeu de vale-presente (fora de total_amount).
  // Ausente = nenhum. Venda só de vale: type "vale_presente" e total 0.
  vale_presente_vendido?: number;
  // 09/12/2026: com ?lucro=1 e permissão; `itens` só com ?itens=1.
  lucro?: LucroDaVenda;
  itens?: ItemComLucro[];
};

export type SalesStats = {
  total_sales: number;
  active_sales: number;
  cancelled_sales: number;
  revenue: number;
  avg_ticket: number;
  // 09/12/2026: com ?lucro=1 e permissão.
  lucro?: LucroDoPeriodo;
};

export type SalesListResponse = {
  total: number;
  limit: number;
  offset: number;
  sales: SalesListItem[];
  stats: SalesStats;
  // 09/12/2026: vem sempre com ?lucro=1 (true ou false); sem ele, não vem.
  pode_ver_custo?: boolean;
};

// 02/06/2026: item devolvido na troca (lado "saiu do carrinho do cliente").
export type SaleReturnedItem = {
  product_id: string | null;
  variant_id: string | null;
  quantity: number;
  unit_price: number;
  product_name: string;
  image_url?: string | null;
  original_sale_id: string | null;
};

// 02/06/2026: bloco `troca` no detalhe — so presente quando sale.type === 'troca'.
export type SaleTrocaBlock = {
  exchange_of_sale_id: string | null;
  returned_value: number;
  new_value: number;
  net_amount: number;
  returned_items: SaleReturnedItem[];
  payments: Array<{ method: string; amount: number }>;
};

// 02/06/2026 (b): emissao fiscal da venda (NFC-e 65 / NF-e 55 devolucao).
export type SaleFiscalEmission = {
  id: string;
  tipo: "nfce" | "nfe" | "nfe_devolucao" | string;
  status: string; // autorizada | rejeitada | processando | pendente | falha | cancelada | erro
  numero: number | null;
  serie: number | null;
  chave_acesso: string | null;
  pdf_url: string | null;
  qr_code: string | null;
  url_consulta: string | null;
  error_message: string | null;
  created_at: string;
  authorized_at: string | null;
  // 17/11/2026 (b-troca-prazo-nfce): prazo de cancelamento da nota autorizada
  // (por UF: 30 min na NFC-e de SP, AP, RJ e MG; 24 h na NF-e). null nas
  // outras; ausente em backend antigo (utils/prazoNfce.ts calcula).
  cancelamento?: { uf?: string; prazo_minutos: number; ate: string | null; dentro: boolean } | null;
};

// 17/11/2026 (b-troca-prazo-nfce): o que aconteceu com a nota da venda no
// cancelamento (POST /sales/:id/cancel). Nada é emitido sozinho.
export type CancelSaleNota = {
  id: string;
  tipo: string;
  numero: number | null;
  rotulo?: string;
  uf?: string;
  prazo_minutos?: number;
  cancelavel_ate?: string | null;
  situacao: "cancelada" | "nao_cancelada" | "mantida" | "fora_do_prazo";
  caminho?: "devolucao";
  mensagem: string;
  erro?: string | null;
};

export type SaleDetailFull = {
  sale: {
    id: string;
    // 01/09/2026: ver nota em SalesListItem.sale_number.
    sale_number?: number | null;
    total_amount: number;
    discount_amount: number;
    payment_method: string | null;
    status: SaleStatus;
    // 02/06/2026: type + exchange_of_sale_id no detalhe.
    type?: "sale" | "troca" | string;
    exchange_of_sale_id?: string | null;
    cancelled_at?: string | null;
    created_at: string;
    notes: string | null;
    cash_tendered: number | null;
    coupon_code: string | null;
    transaction_id: string | null;
    // 22/09/2026 (Matcon M1, docs/CONTRACT_MATCON.md §M1 "regras" — a venda
    // expõe has_pending_delivery pro selo "saldo a entregar" do detalhe).
    // Opcional: ausente/false = nenhuma diferença, mesmo com o toggle ligado.
    has_pending_delivery?: boolean;
  };
  customer: { id: string; name: string; phone: string | null; email: string | null } | null;
  seller: { id: string | null; name: string | null; employee_id?: string | null };
  // 09/11/2026: formas da venda (a dividida e a entrada + crediário) e a
  // última edição ("Editada em dd/mm por Fulano"). Opcionais: backend antigo.
  payments?: SalePaymentPill[];
  last_edit?: { id: string; by_name: string | null; at: string; changes?: string[]; reason?: string | null } | null;
  items: SaleDetailsItem[];
  // 02/06/2026: null em venda normal; preenchido em troca.
  troca?: SaleTrocaBlock | null;
  // 02/06/2026 (b): emissoes fiscais da venda (pode ser vazio).
  fiscal?: SaleFiscalEmission[];
  // 16/09/2026: preenchido quando sale.type='devolucao' (o que voltou).
  devolucao?: {
    original_sale_id: string | null;
    original_sale_number: number | null;
    refund_value: number;
    items: { product_id?: string | null; quantity: number; unit_price: number; product_name: string }[];
  } | null;
  // 16/09/2026: devoluções/trocas ativas desta venda.
  returns?: { id: string; sale_number: number | null; type: string }[];
  // 22/12/2026: vales-presente vendidos, usados e devolvidos (ausente sem vale).
  vale_presente?: ValePresenteNoDetalhe | null;
  // 09/12/2026 (lucro por venda): só com ?lucro=1. Quem não vê custo recebe
  // pode_ver_custo:false e nenhum campo de lucro.
  lucro?: LucroDaVenda | null;
  pode_ver_custo?: boolean;
};

// 02/06/2026: retorno do cancel — campos de troca quando type='troca'.
export type CancelSaleResult = {
  ok: boolean;
  sale_id: string;
  type?: "sale" | "troca" | string;
  refunded_amount: number;
  items_returned: number;
  payments_removed?: number;
  payments_amount?: number;
  troca_returned_decremented?: number;
  troca_tx_removed?: number;
  payouts_reversed?: number;
  fiscal_warnings?: string[];
  // 17/11/2026: a nota autorizada da venda comum (null sem nota / backend antigo).
  nota?: CancelSaleNota | null;
  // 16/09/2026: resumo do que o cancelamento da devolução desfez.
  // 22/12/2026: o que aconteceu com o vale-presente (ausente sem vale).
  vale_presente?: ValePresenteNoEstorno | null;
  devolucao_undo?: { credit_removed?: number; stock_removed?: { quantity?: number }[] } | null;
};

// 02/06/2026 (b): emitir NFC-e/NF-e por venda (POST /nfce/emit).
export type EmitNfceItem = {
  product_id?: string | null;
  product_name: string | null;
  sem_cadastro?: boolean;
  item_id?: string | null;
  quantity: number;
  unit_price: number;
  discount?: number;
  ncm?: string | null;
  barcode?: string | null;
};

export type EmitNfceBody = {
  sale_id: string;
  items: EmitNfceItem[];
  /** 13/11/2026: desconto da venda gravado (cupom + manual). O backend lê a
   *  venda pelo sale_id e rateia nos itens; isto é só conferência. */
  discount_amount?: number;
  tipo?: "nfce" | "nfe";
  payment_method?: string;
  /** 22/12/2026: só na compra paga com vale-presente (forma própria na nota). */
  payments?: { method: string; value: number }[];
  customer_cpf?: string | null;
  customer_name?: string | null;
  /** NCM dos itens digitados, só para esta nota. */
  ncm_avulsos?: { nome: string; ncm: string }[];
};

export type EmitNfceResult = {
  nfce: any;
  tipo: string;
  pdf_url?: string | null;
  xml_url?: string | null;
  qr_code?: string | null;
  url_consulta?: string | null;
  motivo?: string | null;
  cStat?: string | null;
  idempotent?: boolean;
};

// 02/06/2026 (b): reprocessar NF-e 55 de devolucao da troca.
export type ReemitTrocaResult = {
  success: boolean;
  message?: string;
  fiscal: {
    per_origin: Array<{
      origin_sale_id?: string;
      strategy?: string;
      status?: string;
      chave_acesso?: string | null;
      error?: string | null;
    }>;
  };
};

export type SalesFilters = {
  date_from?: string;
  date_to?: string;
  status?: "all" | "active" | "cancelled";
  seller_id?: string;
  customer_id?: string;
  q?: string;
  // 11/05/2026: filtro de busca por codigo de barras do produto.
  product_barcode?: string;
  limit?: number;
  offset?: number;
  // 09/12/2026 (lucro por venda, opt-in): lucro=1 liga os campos de lucro;
  // todas=1 sobe o teto do limit para 5.000 (planilha); itens=1 (só com
  // lucro=1) traz os itens de cada venda.
  lucro?: boolean;
  todas?: boolean;
  itens?: boolean;
};

/** Os três parâmetros novos da lista (mesma ordem nas duas rotas). */
export function paramsDoLucro(filters?: { lucro?: boolean; todas?: boolean; itens?: boolean }): string[] {
  var qs: string[] = [];
  if (filters?.lucro) qs.push("lucro=1");
  if (filters?.todas) qs.push("todas=1");
  if (filters?.lucro && filters?.itens) qs.push("itens=1");
  return qs;
}

// 09/11/2026 — Editar venda (Aura-backend#972). O PATCH /sales/:id muda só
// forma de pagamento, vendedor(a) e cliente. Campo ausente não mexe; campo
// desconhecido é 400 (o Studio mandava items/discount_amount, o backend
// ignorava, gravava vendedor nulo e respondia ok).
export type SalePaymentPill = { method: string; amount: number; installments?: number };

export type SaleEditBody = {
  seller_id?: string | null;
  customer_id?: string | null;
  payments?: { method: string; amount: number }[];
  installments?: number;
  first_due_date?: string | null;
  reason?: string | null;
  dry_run?: boolean;
};

export type SaleEditLock = { code: string; message: string } | null;

export type SaleEditCredit = {
  amount: number;
  installments: number;
  first_due_date: string | null;
  account_id?: string | null;
  account_name?: string | null;
  paid?: boolean;
  paid_amount?: number;
};

export type SaleEditNfce = {
  id: string;
  /** 'nfce' (modelo 65) ou 'nfe' (modelo 55): a mesma trava para as duas. */
  tipo?: "nfce" | "nfe";
  rotulo?: string;
  numero: number | null;
  authorized_at: string | null;
  cancel_until: string | null;
  can_cancel: boolean;
} | null;

export type SaleEditContext = {
  sale: {
    id: string; sale_number: number | null; total_amount: number; created_at: string; dia: string;
    type: string; status: string; payment_method: string | null; company_id: string;
  };
  editable: boolean;
  locked: SaleEditLock;
  current: {
    payments: SalePaymentPill[];
    credit: SaleEditCredit | null;
    seller: { id: string | null; name: string | null } | null;
    customer: { id: string; name: string } | null;
  };
  locks: { money: SaleEditLock; seller: SaleEditLock };
  permissions: { seller: boolean; money: boolean };
  nfce: SaleEditNfce;
  caixa: { sessao_id: string; status: "aberta" | "fechada"; dinheiro_contado: number | null } | null;
};

export type SaleEditEffect = { code: string; text: string };

export type SaleEditPlan = {
  sale_id: string;
  sale_number: number | null;
  changes: ("seller" | "customer" | "payments")[];
  before: { payments: SalePaymentPill[]; seller: { id: string | null; name: string | null } | null; customer: { id: string; name: string } | null };
  after: { payments: SalePaymentPill[]; seller: { id: string | null; name: string | null } | null; customer: { id: string; name: string } | null };
  effects: SaleEditEffect[];
  warnings: SaleEditEffect[];
  credit: null | {
    action: "enter" | "leave" | "move" | "recreate";
    to: null | {
      amount: number; installments: number; first_due_date: string | null; account_name: string | null;
      customer: { id: string; name: string } | null;
      schedule: { installment_number: number; amount_due: number; due_date: string | null }[];
    };
  };
  requires_confirmation: boolean;
  confirmation: null | { title: string; text: string; confirm_label: string };
  nfce: SaleEditNfce;
  caixa: SaleEditContext["caixa"];
};

export type SaleEditResult = {
  ok: boolean;
  sale_id: string;
  seller_id: string | null;
  seller_name: string | null;
  plan: SaleEditPlan;
  result: {
    credit: null | { account_id: string | null; account_name: string | null; amount: number; installments: { installment_number: number; amount_due: number; due_date: string }[] };
    edit: { id: string; created_at: string; edited_by_name: string | null };
  };
};

// 01/09/2026: resposta do POST /companies/:id/pdv/sale (e /pdv/sale-com-sinal).
// Tipada aqui pra que o `sale_number` do recibo tenha contrato — o pdvApi.createSale
// de services/api.ts ainda devolve `any`.
export type PdvSaleResponse = {
  sale?: {
    id: string;
    sale_number?: number | null;
    [k: string]: any;
  };
  /** 10/10/2026 (Aura-backend#803): carnê em que a venda no crediário caiu —
   *  o criado para ela (`account_created`) ou o escolhido para juntar. Ausente
   *  em backend antigo e em venda sem crediário. Ainda sem uso na tela. */
  credit?: {
    account_id?: string | null;
    account_name?: string | null;
    account_created?: boolean;
    [k: string]: any;
  };
  /** 16/12/2026 (Salão, fase 1): venda com comanda_id nunca trava por
   *  estoque; quando a baixa deixa saldo negativo, vem a lista. */
  avisos_estoque?: Array<{ product_id?: string | null; nome?: string | null; faltou?: number | null }>;
  [k: string]: any;
};

export var salesApi = {
  list: function(companyId: string, filters?: SalesFilters) {
    var qs: string[] = [];
    if (filters?.date_from) qs.push("date_from=" + encodeURIComponent(filters.date_from));
    if (filters?.date_to) qs.push("date_to=" + encodeURIComponent(filters.date_to));
    if (filters?.status && filters.status !== "all") qs.push("status=" + filters.status);
    if (filters?.seller_id) qs.push("seller_id=" + encodeURIComponent(filters.seller_id));
    if (filters?.customer_id) qs.push("customer_id=" + encodeURIComponent(filters.customer_id));
    if (filters?.q) qs.push("q=" + encodeURIComponent(filters.q));
    if (filters?.product_barcode) qs.push("product_barcode=" + encodeURIComponent(filters.product_barcode));
    if (filters?.limit) qs.push("limit=" + filters.limit);
    if (filters?.offset) qs.push("offset=" + filters.offset);
    qs = qs.concat(paramsDoLucro(filters));
    var suffix = qs.length ? "?" + qs.join("&") : "";
    // Planilha (todas=1): até 5.000 vendas numa ida, mais folga.
    return request<SalesListResponse>("/companies/" + companyId + "/sales" + suffix, filters?.todas ? { retry: 1, timeout: 45000 } : { retry: 1 });
  },
  // 09/12/2026: opts.lucro pede ?lucro=1 (só para quem vê custo).
  get: function(companyId: string, saleId: string, opts?: { lucro?: boolean }) {
    return request<SaleDetailFull>("/companies/" + companyId + "/sales/" + saleId + (opts && opts.lucro ? "?lucro=1" : ""), { retry: 1 });
  },
  // 17/11/2026 (b-troca-prazo-nfce): cancelarNota = a lojista marcou "Cancelar
  // a nota junto" (só vai quando true; o backend confere o prazo da UF).
  cancel: function(companyId: string, saleId: string, reason?: string, opts?: { cancelarNota?: boolean }) {
    var body: { reason: string; cancelar_nota?: boolean } = { reason: reason || "" };
    if (opts && opts.cancelarNota) body.cancelar_nota = true;
    return request<CancelSaleResult>(
      "/companies/" + companyId + "/sales/" + saleId + "/cancel",
      // 17/11/2026: a nota sai na SEFAZ na mesma ida — mais folga.
      { method: "POST", body: body, retry: 0, timeout: body.cancelar_nota ? 30000 : 15000 }
    );
  },
  // 10/11/2026 — Excluir da lista a venda CANCELADA (Aura-backend#985,
  // migration 439). Exclusão lógica: o backend grava hidden_at/hidden_by e
  // a venda some só da lista; o registro fica para a contabilidade e os
  // totais não mudam. Venda que vale volta 409 SALE_NOT_CANCELLED.
  hide: function(companyId: string, saleId: string) {
    return request<{ ok: boolean; sale_id: string; hidden_at: string; already_hidden?: boolean }>(
      "/companies/" + companyId + "/sales/" + saleId + "/hide",
      { method: "POST", body: {}, retry: 0, timeout: 15000 }
    );
  },
  // 09/11/2026 — Editar venda: o que a tela precisa antes de mexer (formas
  // atuais, travas, NFC-e, caixa, permissões).
  editContext: function(companyId: string, saleId: string) {
    return request<SaleEditContext>(
      "/companies/" + companyId + "/sales/" + saleId + "/edit-context",
      { retry: 1 }
    );
  },
  // dry_run: true devolve o plano sem gravar nada.
  editSale: function(companyId: string, saleId: string, body: SaleEditBody) {
    return request<SaleEditResult & { dry_run?: boolean }>(
      "/companies/" + companyId + "/sales/" + saleId,
      { method: "PATCH", body: body, retry: 0, timeout: 30000 }
    );
  },
  // Cancelamento da NFC-e que já existe (routes/nfce.js). A SEFAZ pede ao
  // menos 15 caracteres de motivo e só aceita até 30 min da autorização.
  cancelNfce: function(companyId: string, nfceId: string, reason: string) {
    return request<{ nfce: any }>(
      "/companies/" + companyId + "/nfce/" + nfceId + "/cancel",
      { method: "POST", body: { reason: reason }, retry: 0, timeout: 30000 }
    );
  },
  // 02/06/2026 (b): emite NFC-e (ou NF-e) por venda. Idempotente no backend
  // (se ja existe nota autorizada/processando da mesma tipo, devolve ela).
  emitNfce: function(companyId: string, body: EmitNfceBody) {
    return request<EmitNfceResult>(
      "/companies/" + companyId + "/nfce/emit",
      { method: "POST", body: body, retry: 0, timeout: 30000 }
    );
  },
  // 02/06/2026 (b): reprocessa a NF-e 55 de devolucao da troca (pendente/falha).
  reemitTrocaFiscal: function(companyId: string, trocaSaleId: string, ncmAvulsos?: { nome: string; ncm: string }[]) {
    return request<ReemitTrocaResult>(
      "/companies/" + companyId + "/pdv/troca/" + trocaSaleId + "/reemitir-fiscal",
      { method: "POST", body: ncmAvulsos?.length ? { ncm_avulsos: ncmAvulsos } : {}, retry: 0, timeout: 30000 }
    );
  },
};

// 28/08/2026: era `transaction: any`. Tipagem veio do services/transactionSaleApi.ts,
// arquivo orfao que duplicava este bloco e foi removido — a implementacao viva
// (consumida por hooks/useTransactionSale.ts) sempre foi esta aqui.
export type UpdateSellerResponse = {
  ok: boolean;
  transaction: {
    id: string;
    idempotency_key: string | null;
    employee_id: string | null;
    employee_name: string | null;
  };
  synced_to_sale: boolean;
};

export var transactionSaleApi = {
  getDetails: function(companyId: string, txId: string) {
    return request<SaleDetails>(
      "/companies/" + companyId + "/transactions/" + txId + "/sale-details",
      { retry: 1 }
    );
  },
  removeItem: function(companyId: string, txId: string, itemId: string) {
    return request<RemoveSaleItemResult>(
      "/companies/" + companyId + "/transactions/" + txId + "/sale-items/" + itemId,
      { method: "DELETE", retry: 0, timeout: 15000 }
    );
  },
  addItem: function(
    companyId: string,
    txId: string,
    body: { product_id: string; variant_id?: string | null; quantity: number; unit_price?: number; product_name_snapshot?: string }
  ) {
    return request<{
      ok: boolean;
      item: SaleDetailsItem;
      new_sale_total: number;
      new_tx_amount: number;
    }>(
      "/companies/" + companyId + "/transactions/" + txId + "/sale-items",
      { method: "POST", body: body, retry: 0, timeout: 15000 }
    );
  },
  updateSeller: function(companyId: string, txId: string, employee_id: string | null, employee_name?: string) {
    return request<UpdateSellerResponse>(
      "/companies/" + companyId + "/transactions/" + txId + "/seller",
      { method: "PATCH", body: { employee_id: employee_id, employee_name: employee_name }, retry: 0 }
    );
  },
};
