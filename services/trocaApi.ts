// ============================================================
// AURA. – services/trocaApi.ts
// Troca (exchange) API — POST /companies/:id/pdv/troca
// Separado de api.ts como parte da decomposição do monolito.
//
// 17/05/2026 (TROCA v2): createV2 + types V2.
//   - original_sale_ids[] (array) → backend roteia pra trocaV2.handle
//   - payment_splits[] / refund_splits[] (multi-método)
//   - original_sale_item_id em returned_items (dupla-devolução check)
//   - searchSalesForTroca aceita order_number + nfce_chave
//
//   create (v1) mantido inalterado pra compat retroativa.
//
// 25/05/2026 (Polish v3 — barcode-first): novo método
// searchSalesByProductBarcode pra Step1Search bipar item devolvido
// e puxar vendas recentes do grupo com aquele produto/variant.
//
// 25/05/2026 (fix sem-NFC-e): SaleForTroca ganha has_nfce?: boolean
// pra inferFiscalStrategy não tentar cancel_reissue/devolucao_55 em
// venda sem NFC-e original (causaria 409 no backend).
//
// 27/10/2026 (troca de pedido da loja online): as duas buscas também
// devolvem pedidos elegíveis da loja online (origin_kind="digital_order",
// order_number, digital_status, payment_status). createV2 aceita
// original_digital_order_ids[] e itens devolvidos com
// original_digital_order_id + original_digital_order_item_id.
// Lógica do wizard em components/screens/pdv/troca/pedidoOnline.ts.
//
// 29/10/2026 (desconto na troca): item novo aceita item_discount (lápis) e o
// corpo aceita discount_type/discount_value, mesmo contrato do POST
// /pdv/sale. A resposta traz new_subtotal e discount_amount.
//
// Doc: Aura/AUDITORIA_TROCA_PDV_2026-05-17.docx
// ============================================================
import { request } from "./api";
import type { LinhaDoValeNaTroca, ValePresenteDevolve, ValePresenteNaTroca } from "./valePresenteApi";

// ─── v1 types (mantidos pra compat) ─────────────────────
export type TrocaItem = {
  product_id: string | null;
  variant_id?: string | null;
  quantity: number;
  unit_price: number;
  /** 29/10/2026: desconto do item no total da linha (lápis), como no Caixa. */
  item_discount?: number;
  product_name_snapshot?: string;
};

/** 29/10/2026: desconto R$/% da troca — contrato do POST /pdv/sale. */
export type TrocaDesconto = {
  discount_type?: "percent" | "fixed";
  discount_value?: number;
};

export type TrocaBody = TrocaDesconto & {
  original_sale_id: string;
  returned_items: TrocaItem[];
  new_items: TrocaItem[];
  payment_method?: string;
  customer_id?: string;
  employee_id?: string;
  seller_name?: string;
  nfce_strategy?: "none" | "cancel_reissue" | "devolucao_55";
};

export type TrocaResult = {
  sale: any;
  returned_items: any[];
  new_items: any[];
  net_amount: number;
  returned_value: number;
  new_value: number;
  new_subtotal?: number;
  discount_amount?: number;
  cross_filial?: boolean;
  origin_company_id?: string;
  physical_company_id?: string;
  nfce?: {
    strategy: string;
    original_chave_cancelada?: string;
    original_numero?: string;
    original_age_hours?: number;
  };
  receipt_url: string;
};

// ─── v2 types (multi-venda + splits) ────────────────────
export type TrocaReturnedItemV2 = TrocaItem & (
  | { original_sale_id: string; original_sale_item_id: string }
  // 27/10/2026: item de pedido da loja online (backend: migration 415).
  | { original_digital_order_id: string; original_digital_order_item_id: string }
);

export type TrocaPaymentSplit = {
  method: "dinheiro" | "pix" | "cartao_credito" | "cartao_debito";
  amount: number;
  installments?: number;
};

/** 22/12/2026: além das formas, a linha do vale-presente (com o código). */
export type TrocaPagamento = TrocaPaymentSplit | LinhaDoValeNaTroca;

export type TrocaRefundSplit = {
  method: "dinheiro" | "pix" | "cartao_estorno" | "crediario_credito" | "vale";
  amount: number;
  notes?: string;
};

export type TrocaCustomerAddress = {
  street: string;
  number: string;
  neighborhood: string;
  city: string;
  state: string;
  zip: string;
  ibge: string;
};

export type TrocaBodyV2 = TrocaDesconto & {
  original_sale_ids: string[];
  // 27/10/2026: pedidos da loja online de origem (pode vir sem venda do Caixa).
  original_digital_order_ids?: string[];
  returned_items: TrocaReturnedItemV2[];
  new_items: TrocaItem[];
  payment_splits?: TrocaPagamento[];
  refund_splits?: TrocaRefundSplit[];
  customer_id?: string;
  employee_id?: string;
  seller_name?: string;
  nfce_strategy?: "none" | "cancel_reissue" | "devolucao_55" | "per_origin";
  customer_address?: TrocaCustomerAddress;
  notes?: string;
};

export type TrocaResultV2 = {
  version: "v2";
  sale: any;
  returned_items: any[];
  new_items: any[];
  net_amount: number;
  returned_value: number;
  new_value: number;
  new_subtotal?: number;
  discount_amount?: number;
  cross_filial: boolean;
  origin_company_ids: string[];
  physical_company_id: string;
  payouts: Array<{
    id: string;
    method: string;
    amount: number;
    credit_transaction_id: string | null;
  }>;
  fiscal: {
    strategy: string;
    per_origin: Array<{
      original_sale_id: string;
      strategy: string;
      [key: string]: any;
    }>;
  };
  original_sale_ids: string[];
  receipt_url: string;
  // 22/12/2026: só quando a troca envolveu vale-presente.
  vale_presente?: ValePresenteNaTroca;
};

// ─── search-for-troca (group-aware, agora com order_number + nfce_chave) ──
export type SaleForTrocaItem = {
  product_id: string | null;
  variant_id: string | null;
  product_name_snapshot: string;
  quantity: number;
  unit_price: number;
  // 17/05/2026 (v2): backend agora devolve sale_items.id pra dupla-devolução check
  original_sale_item_id?: string;
  // 27/10/2026: item de pedido da loja online (digital_order_items.id, texto).
  original_digital_order_item_id?: string;
  total_price?: number;
  // 19/11/2026 (INC-2026-11-19-01): o que a cliente pagou (desconto do item +
  // rateio do desconto da venda), por unidade e pela linha. undefined em
  // backend antigo.
  valor_pago_unit?: number;
  valor_pago_total?: number;
};

export type SaleForTroca = {
  id: string;
  // 21/12/2026: o número que o cupom imprime ("Venda: #545"). Ausente em
  // pedido da loja online e em backend antigo.
  sale_number?: number | null;
  total_amount: number;
  payment_method: string;
  status: string;
  created_at: string;
  company_id: string;
  company_name: string;
  customer_id: string | null;
  customer_name: string | null;
  cpf_cnpj: string | null;
  seller_id: string | null;
  seller_name: string | null;
  is_cross_filial: boolean;
  // 25/05/2026 (fix sem-NFC-e): undefined em backend antigo — tratar como false.
  // Quando true, frontend pode inferir cancel_reissue/devolucao_55. Quando
  // false/undefined, troca segue sem fiscal (nfce_strategy='none').
  has_nfce?: boolean;
  item_count: number;
  items: SaleForTrocaItem[];
  // 12/11/2026: prazo do vale-troca da loja DA VENDA, em dias (1-365; 30 se a
  // loja nunca escolheu). undefined em backend antigo e em pedido online.
  vale_troca_prazo_dias?: number;
  // 17/11/2026 (b-troca-prazo-nfce): prévia fiscal da troca calculada pelo
  // backend com o prazo de cancelamento da UF (30 min em SP, AP, RJ e MG).
  // undefined em backend antigo e em pedido online (utils/prazoNfce.ts).
  nfce_troca_estrategia?: "cancel_reissue" | "devolucao_55" | "none";
  nfce_cancelavel_ate?: string | null;
  nfce_prazo_minutos?: number | null;
  nfce_uf?: string | null;
  nfce_authorized_at?: string | null;
  // 22/12/2026: a parte da compra paga com vale-presente, que volta para o
  // mesmo vale (ausente sem vale).
  vale_presente_devolve?: ValePresenteDevolve;
  // 27/10/2026: undefined/"sale" = venda do Caixa; "digital_order" = pedido
  // da loja online (id = digital_orders.id). Os campos abaixo só vêm no pedido.
  origin_kind?: "sale" | "digital_order";
  order_number?: string;
  digital_status?: string;
  payment_status?: string;
  customer_phone?: string | null;
};

export type SearchForTrocaParams = {
  q?: string;
  customer_id?: string;
  // 17/05/2026 (v2): novos filtros
  order_number?: string;
  nfce_chave?: string;
  days?: number;
  limit?: number;
};

export type SearchByBarcodeParams = {
  barcode: string;
  days?: number;
  limit?: number;
};

// ─── api ────────────────────────────────────────
export var trocaApi = {
  // v1 — original_sale_id escalar + payment_method único.
  // Mantido pra compat retroativa enquanto migração v2 não termina.
  create: function (companyId: string, body: TrocaBody) {
    return request<TrocaResult>(
      "/companies/" + companyId + "/pdv/troca",
      { method: "POST", body: body, retry: 0, timeout: 15000 }
    );
  },

  // v2 — multi-venda + splits + per_origin fiscal.
  // Backend detecta pela presença de original_sale_ids[].
  createV2: function (companyId: string, body: TrocaBodyV2) {
    return request<TrocaResultV2>(
      "/companies/" + companyId + "/pdv/troca",
      { method: "POST", body: body, retry: 0, timeout: 20000 }
    );
  },

  // GET /sales-for-troca — group-aware (cross-filial).
  // 17/05/2026: aceita order_number (substring match em sale.id) e
  // nfce_chave (chave SEFAZ 44 dígitos da NFC-e autorizada).
  searchSalesForTroca: function (
    companyId: string,
    params: SearchForTrocaParams = {}
  ) {
    var qs = new URLSearchParams();
    if (params.q) qs.set("q", params.q);
    if (params.customer_id) qs.set("customer_id", params.customer_id);
    if (params.order_number) qs.set("order_number", params.order_number);
    if (params.nfce_chave) qs.set("nfce_chave", params.nfce_chave);
    if (params.days != null) qs.set("days", String(params.days));
    if (params.limit != null) qs.set("limit", String(params.limit));
    var path =
      "/companies/" +
      companyId +
      "/pdv/sales-for-troca" +
      (qs.toString() ? "?" + qs.toString() : "");
    return request<SaleForTroca[]>(path, {
      method: "GET",
      retry: 1,
      timeout: 10000,
    });
  },

  // 25/05/2026 (Troca barcode-first):
  // GET /pdv/sales-by-product-barcode — puxa vendas recentes do grupo
  // que contêm um produto/variant identificado pelo barcode bipado.
  // Mesmo shape de SaleForTroca[] pra reaproveitar componente.
  searchSalesByProductBarcode: function (
    companyId: string,
    params: SearchByBarcodeParams
  ) {
    var qs = new URLSearchParams();
    qs.set("barcode", params.barcode);
    if (params.days != null) qs.set("days", String(params.days));
    if (params.limit != null) qs.set("limit", String(params.limit));
    var path =
      "/companies/" +
      companyId +
      "/pdv/sales-by-product-barcode?" +
      qs.toString();
    return request<SaleForTroca[]>(path, {
      method: "GET",
      retry: 1,
      timeout: 10000,
    });
  },
};
