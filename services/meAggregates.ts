// ============================================================
// AURA. — Multi-CNPJ Sessao 2: services /me/* consolidados
//
// Wrapper dos endpoints agregados do backend (meAggregates.js).
// Usado quando consolidatedView=true no auth store.
//
// Onda 2.1: /me/dashboard
// Onda 2.2: /me/transactions
// Onda 2.3: /me/customers — lista UNICA owner-scoped
// Onda 2.4: /me/sales — listagem agregada com breakdown
// Onda 2.6: /me/sales/analytics — analise de vendas no Painel
// 17/11/2026 (p-187): /me/studio/orders e /me/studio/quotes — Produção e
//   Orçamentos 3D de todas as lojas, só leitura (Aura-backend#1052, p-186)
// ============================================================
import { request } from "@/services/api";
import type { StudioOrder, StudioProductionStatus, StudioQuote, StudioQuoteStatus } from "@/services/studioApi";
import { paramsDoLucro, type LucroDaVenda, type LucroDoPeriodo, type ItemComLucro } from "@/services/salesApi";

// ──────────────────────────────────────────────────────────
// /me/dashboard — Onda 2.1
// ──────────────────────────────────────────────────────────
export type DashboardBreakdown = {
  company_id: string;
  company_name: string;
  is_primary: boolean;
  revenue: number;
  expenses: number;
  net: number;
  pending_income: number;
  pending_expenses: number;
  sales_count_month: number;
  sales_today: number;
};

export type ConsolidatedSale = {
  id: string;
  customer: string;
  amount: number;
  time: string;
  method: string;
  type?: string;
  company_id?: string;
  company_name?: string;
};

export type ConsolidatedObligation = {
  id: string;
  name: string;
  due: string;
  amount: number | null;
  status: string;
  category: string;
  company_id?: string;
  company_name?: string;
};

export type DashboardConsolidatedResponse = {
  revenue: number;
  salesCountMonth: number;
  avgTicket: number;
  salesToday: number;
  salesCountToday: number;
  revenueDelta: number;

  cashInflow: number;
  expenses: number;
  net: number;
  pendingIncome: number;
  pendingExpenses: number;
  expensesDelta: number;
  netDelta: number;

  newCustomers: number;
  sparkRevenue: number[];
  sparkExpenses: number[];
  sparkNet: number[];
  recentSales: ConsolidatedSale[];
  obligations: ConsolidatedObligation[];

  breakdown: DashboardBreakdown[];
  company_count: number;
};

// ──────────────────────────────────────────────────────────
// /me/transactions — Onda 2.2
// ──────────────────────────────────────────────────────────
export type TransactionFilters = {
  start?: string;
  end?: string;
  type?: "income" | "expense";
  status?: "confirmed" | "pending";
  q?: string;
  limit?: number;
  offset?: number;
  company_id?: string;
};

export type ConsolidatedTransaction = {
  id: string;
  type: "income" | "expense";
  amount: number;
  desc: string;
  description: string;
  category: string;
  status: "confirmed" | "pending";
  notes: string;
  date: string;
  due_date: string | null;
  paid_at: string | null;
  created_at: string | null;
  recurrence_type: string | null;
  recurrence_group_id: string | null;
  recurrence_index: number | null;
  payment_method: string | null;
  employee_id: string | null;
  employee_name: string | null;
  idempotency_key: string | null;
  source: "pdv" | "manual";
  company_id: string;
  company_name: string;
};

export type TransactionsBreakdown = {
  company_id: string;
  company_name: string;
  is_primary: boolean;
  income: number;
  expenses: number;
  net: number;
  pending_income: number;
  pending_expenses: number;
};

export type TransactionsConsolidatedResponse = {
  transactions: ConsolidatedTransaction[];
  total: number;
  limit: number;
  offset: number;
  summary: {
    income: number;
    expenses: number;
    pending_income: number;
    pending_expenses: number;
  };
  breakdown: TransactionsBreakdown[];
  company_count: number;
  filtered_company_id: string | null;
};

// ──────────────────────────────────────────────────────────
// /me/customers — Onda 2.3
// ──────────────────────────────────────────────────────────
export type CustomerFilters = {
  search?: string;
  limit?: number;
  offset?: number;
};

export type ConsolidatedCustomer = {
  id: string;
  name: string;
  email: string;
  phone: string;
  cpf_cnpj: string;
  birthday: string;
  birth_date: string | null;
  instagram: string;
  instagram_handle: string;
  total_spent: number;
  totalSpent: number;
  visits: number;
  visit_count: number;
  last_purchase: string | null;
  first_visit: string | null;
  notes: string;
  is_active: boolean;
  rating: number | null;
  created_at: string | null;
  // Multi-CNPJ
  company_id: string;
  company_name: string;
};

export type CustomersConsolidatedResponse = {
  customers: ConsolidatedCustomer[];
  total: number;
  limit: number;
  offset: number;
  plan_limit: number;
  company_count: number;
};

// ──────────────────────────────────────────────────────────
// /me/sales — Onda 2.4
// ──────────────────────────────────────────────────────────
export type SalesFilters = {
  date_from?: string;
  date_to?: string;
  status?: "all" | "active" | "cancelled";
  seller_id?: string;
  customer_id?: string;
  q?: string;
  limit?: number;
  offset?: number;
  company_id?: string;
  // 09/12/2026 (lucro por venda): os mesmos opt-in de /companies/:id/sales.
  lucro?: boolean;
  todas?: boolean;
  itens?: boolean;
};

export type ConsolidatedSalesListItem = {
  id: string;
  total_amount: number;
  discount_amount: number;
  payment_method: string | null;
  status: "completed" | "cancelled";
  // 29/05/2026: 'sale' | 'troca'. /me/sales expoe type pra UI consolidada
  // marcar "Troca" (mesmo do per-company). useSalesList repassa direto.
  type?: "sale" | "troca" | string;
  cancelled_at: string | null;
  created_at: string;
  customer: { id: string; name: string } | null;
  seller: { id: string | null; name: string | null };
  items_count: number;
  transaction_id: string | null;
  company_id: string;
  company_name: string;
  sale_number?: number | null;
  net_amount?: number;
  // 09/12/2026: com ?lucro=1 e permissão em todas as lojas da lista.
  lucro?: LucroDaVenda;
  itens?: ItemComLucro[];
};

export type SalesBreakdown = {
  company_id: string;
  company_name: string;
  is_primary: boolean;
  total_sales: number;
  active_sales: number;
  cancelled_sales: number;
  revenue: number;
  avg_ticket: number;
  // 09/12/2026: o lucro da loja (com ?lucro=1 e permissão).
  lucro?: LucroDoPeriodo;
};

export type SalesConsolidatedResponse = {
  sales: ConsolidatedSalesListItem[];
  total: number;
  limit: number;
  offset: number;
  stats: {
    total_sales: number;
    active_sales: number;
    cancelled_sales: number;
    revenue: number;
    avg_ticket: number;
    lucro?: LucroDoPeriodo;
  };
  breakdown: SalesBreakdown[];
  company_count: number;
  filtered_company_id: string | null;
  pode_ver_custo?: boolean;
};

// ──────────────────────────────────────────────────────────
// /me/sales/analytics — Onda 2.6
//
// Mesma shape do per-company endpoint (companiesApi.salesAnalytics).
// Quem usa: components/painel-vidro/useDadosDoPainel.ts (Painel).
// ──────────────────────────────────────────────────────────
export type SalesAnalyticsFilters = {
  period?: "today" | "yesterday" | "week" | "month" | "year" | "custom";
  group_by?: "day" | "week" | "month";
  start_date?: string;
  end_date?: string;
  company_id?: string;
  /** Junta `comparacao`, as vendas do período de antes até esta hora. */
  comparar?: boolean;
};

export type SalesAnalyticsConsolidatedResponse = {
  period: { start: string | null; end: string | null; label: string };
  summary: {
    total_sales: number;
    total_revenue: number;
    avg_ticket: number;
    total_discounts: number;
    unique_customers: number;
    active_days: number;
  };
  series: Array<{ period: string | Date; total_sales: number; total_revenue: number }>;
  top_products: Array<{
    id: string; name: string; category: string;
    total_qty: number; total_revenue: number; appearances: number;
  }>;
  top_employees: Array<{
    id: string; full_name: string;
    total_sales: number; total_revenue: number; avg_ticket: number;
  }>;
  by_payment: Array<{ method: string; total_sales: number; total_revenue: number }>;
  company_count: number;
  filtered_company_id: string | null;
};

// ──────────────────────────────────────────────────────────
// /me/studio/orders e /me/studio/quotes — p-187 (backend p-186, #1052)
//
// Só leitura. Entram as lojas do usuário com plano Negócio para cima e onde
// ele vê Personalizados. `breakdown` traz todas essas lojas, com a contagem
// sob os mesmos filtros, mesmo com `company_id` (serve para o seletor).
// No pedido, `card_customization` vem sempre null: o cartão usa
// `card_image_url` e o detalhe abre na loja.
// ──────────────────────────────────────────────────────────
export type StudioConsolidadoBreakdown = {
  company_id: string;
  company_name: string;
  is_primary: boolean;
  total: number;
};

export type StudioOrdersConsolidadoFiltros = {
  company_id?: string | null;
  status?: StudioProductionStatus | null;
  days?: number;
  limit?: number;
  offset?: number;
};

export type StudioOrderConsolidado = StudioOrder & { company_id: string; company_name: string };

export type StudioOrdersConsolidadoResponse = {
  orders: StudioOrderConsolidado[];
  total: number;
  limit: number;
  offset: number;
  filtered_company_id: string | null;
  breakdown: StudioConsolidadoBreakdown[];
  company_count: number;
  /** "slim": a lista veio sem saldo, capa e prazo (o backend caiu no plano B). */
  degraded?: string | null;
};

export type StudioQuotesConsolidadoFiltros = {
  company_id?: string | null;
  status?: StudioQuoteStatus | null;
  days?: number;
  limit?: number;
  offset?: number;
};

export type StudioQuoteConsolidado = StudioQuote & { company_name: string };

export type StudioQuotesConsolidadoResponse = {
  quotes: StudioQuoteConsolidado[];
  total: number;
  limit: number;
  offset: number;
  filtered_company_id: string | null;
  breakdown: StudioConsolidadoBreakdown[];
  company_count: number;
};

function filtrosDoStudio(f?: { company_id?: string | null; status?: string | null; days?: number; limit?: number; offset?: number }): string {
  var qs: string[] = [];
  if (f?.company_id) qs.push("company_id=" + encodeURIComponent(f.company_id));
  if (f?.status) qs.push("status=" + encodeURIComponent(f.status));
  if (f?.days) qs.push("days=" + f.days);
  if (f?.limit) qs.push("limit=" + f.limit);
  if (f?.offset) qs.push("offset=" + f.offset);
  return qs.length ? "?" + qs.join("&") : "";
}

export var meAggregatesApi = {
  // GET /me/dashboard — KPIs consolidados de todas as empresas do user.
  dashboard: function () {
    return request<DashboardConsolidatedResponse>("/me/dashboard", { retry: 1 });
  },

  // GET /me/transactions — Lista paginada agregada com filtros opcionais.
  transactions: function (filters?: TransactionFilters) {
    var qs: string[] = [];
    if (filters?.start) qs.push("start=" + encodeURIComponent(filters.start));
    if (filters?.end) qs.push("end=" + encodeURIComponent(filters.end));
    if (filters?.type) qs.push("type=" + filters.type);
    if (filters?.status) qs.push("status=" + filters.status);
    if (filters?.q) qs.push("q=" + encodeURIComponent(filters.q));
    if (filters?.limit) qs.push("limit=" + filters.limit);
    if (filters?.offset) qs.push("offset=" + filters.offset);
    if (filters?.company_id) qs.push("company_id=" + encodeURIComponent(filters.company_id));
    var suffix = qs.length ? "?" + qs.join("&") : "";
    return request<TransactionsConsolidatedResponse>("/me/transactions" + suffix, { retry: 1 });
  },

  // GET /me/customers — Lista UNICA owner-scoped (Onda 2.3).
  customers: function (filters?: CustomerFilters) {
    var qs: string[] = [];
    if (filters?.search) qs.push("search=" + encodeURIComponent(filters.search));
    if (filters?.limit) qs.push("limit=" + filters.limit);
    if (filters?.offset) qs.push("offset=" + filters.offset);
    var suffix = qs.length ? "?" + qs.join("&") : "";
    return request<CustomersConsolidatedResponse>("/me/customers" + suffix, { retry: 1 });
  },

  // GET /me/sales — Lista agregada de vendas (Onda 2.4).
  sales: function (filters?: SalesFilters) {
    var qs: string[] = [];
    if (filters?.date_from) qs.push("date_from=" + encodeURIComponent(filters.date_from));
    if (filters?.date_to) qs.push("date_to=" + encodeURIComponent(filters.date_to));
    if (filters?.status && filters.status !== "all") qs.push("status=" + filters.status);
    if (filters?.seller_id) qs.push("seller_id=" + encodeURIComponent(filters.seller_id));
    if (filters?.customer_id) qs.push("customer_id=" + encodeURIComponent(filters.customer_id));
    if (filters?.q) qs.push("q=" + encodeURIComponent(filters.q));
    if (filters?.limit) qs.push("limit=" + filters.limit);
    if (filters?.offset) qs.push("offset=" + filters.offset);
    if (filters?.company_id) qs.push("company_id=" + encodeURIComponent(filters.company_id));
    qs = qs.concat(paramsDoLucro(filters));
    var suffix = qs.length ? "?" + qs.join("&") : "";
    return request<SalesConsolidatedResponse>("/me/sales" + suffix, filters?.todas ? { retry: 1, timeout: 45000 } : { retry: 1 });
  },

  // GET /me/sales/analytics — Analytics de vendas consolidadas (Onda 2.6).
  // Mesma shape do per-company endpoint pra reaproveitar no Painel.
  salesAnalytics: function (filters?: SalesAnalyticsFilters) {
    var qs: string[] = [];
    if (filters?.period) qs.push("period=" + filters.period);
    if (filters?.group_by) qs.push("group_by=" + filters.group_by);
    if (filters?.start_date) qs.push("start_date=" + encodeURIComponent(filters.start_date));
    if (filters?.end_date) qs.push("end_date=" + encodeURIComponent(filters.end_date));
    if (filters?.company_id) qs.push("company_id=" + encodeURIComponent(filters.company_id));
    if (filters?.comparar) qs.push("comparar=1");
    var suffix = qs.length ? "?" + qs.join("&") : "";
    return request<SalesAnalyticsConsolidatedResponse>("/me/sales/analytics" + suffix, { retry: 1 });
  },

  // GET /me/studio/orders — Produção de todas as lojas, só leitura (p-187).
  studioOrders: function (filters?: StudioOrdersConsolidadoFiltros) {
    return request<StudioOrdersConsolidadoResponse>("/me/studio/orders" + filtrosDoStudio(filters), { retry: 1 });
  },

  // GET /me/studio/quotes — Orçamentos 3D de todas as lojas, só leitura (p-187).
  studioQuotes: function (filters?: StudioQuotesConsolidadoFiltros) {
    return request<StudioQuotesConsolidadoResponse>("/me/studio/quotes" + filtrosDoStudio(filters), { retry: 1 });
  },
};
