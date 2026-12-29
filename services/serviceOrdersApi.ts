// ============================================================
// AURA. — Ordem de Serviço (cliente da API)
//
// Contrato: aura-backend docs/CONTRACT_ORDEM_DE_SERVICO.md (31/08/2026).
//
// A OS NASCE ANTES DA VENDA: é aberta na entrada do equipamento e só
// encosta numa venda ao ser entregue. sale_id nulo é o estado normal da
// OS viva, não dado faltando. Várias OS podem fechar na mesma venda
// (cliente deixou dois aparelhos e retira os dois juntos).
//
// Gate: pdv_settings.os_enabled — o backend bloqueia só a ESCRITA
// (403 OS_DISABLED). Leitura e impressão funcionam com o toggle
// desligado, de propósito: a loja que desativa o módulo ainda precisa
// enxergar (e devolver) os aparelhos que estão no balcão dela.
// ============================================================
import { request, BASE_URL } from "@/services/api";
import { useAuthStore } from "@/stores/auth";
import { openPrintWindow } from "@/services/printWindow";
import type { EtapaVeiculo, ItemDoCaixa, AvisoDoCaixa, TipoDeLinha } from "@/utils/veiculos";

export type { EtapaVeiculo } from "@/utils/veiculos";
export { ETAPA_LABEL } from "@/utils/veiculos";

export type OsStatus = "aberta" | "em_execucao" | "pronta" | "entregue" | "cancelada";

// Espelha TRANSICOES de serviceOrders.js. O backend é quem manda (409
// TRANSICAO_INVALIDA); esta cópia existe só pra UI não oferecer botão
// que vai falhar. pronta -> em_execucao é retrabalho: o cliente testou
// no balcão e o defeito continuava lá.
export const OS_TRANSICOES: Record<OsStatus, OsStatus[]> = {
  aberta:      ["em_execucao", "cancelada"],
  em_execucao: ["pronta", "cancelada"],
  pronta:      ["entregue", "em_execucao", "cancelada"],
  entregue:    [],
  cancelada:   [],
};

export const OS_STATUS_LABEL: Record<OsStatus, string> = {
  aberta:      "Aberta",
  em_execucao: "Em execução",
  pronta:      "Pronta",
  entregue:    "Entregue",
  cancelada:   "Cancelada",
};

export type ServiceOrderItem = {
  id?: string;
  // 19/12/2026 (Mecânica, fase 1): a OS de veículo tem mais dois tipos.
  kind: "servico" | "peca" | TipoDeLinha;
  /** OS de veículo: o serviço (job) desta linha. */
  job_id?: string | null;
  /** Feito fora: a oficina parceira e o que ela cobrou (opcional). */
  terceiro?: string | null;
  unit_cost?: number | string | null;
  description: string;
  product_id?: string | null;
  quantity: number;
  unit_price: number;
  total_price?: number;
  sort_order?: number;
};

export type ServiceOrder = {
  id: string;
  os_number: number | null;
  status: OsStatus;
  customer_id: string;
  customer_name?: string;
  customer_phone?: string;
  equipment_type?: string | null;
  equipment_brand?: string | null;
  equipment_model?: string | null;
  equipment_serial?: string | null;
  equipment_condition?: string | null;
  equipment_accessories?: string | null;
  reported_issue: string;
  diagnosis?: string | null;
  solution?: string | null;
  technician_id?: string | null;
  technician_name?: string | null;
  promised_at?: string | null;
  warranty_days: number;
  estimated_amount: string | number;
  approved_at?: string | null;
  sale_id?: string | null;
  delivered_at?: string | null;
  cancelled_at?: string | null;
  cancel_reason?: string | null;
  notes?: string | null;
  created_at: string;
  // 19/12/2026 (Mecânica, fase 1, migration 522).
  kind?: "reparo" | "otica" | "veiculo";
  vehicle_id?: string | null;
  km_entrada?: number | null;
  etapa_veiculo?: EtapaVeiculo | null;
  /** Migration 539. null = a ordem passou direto pelo diagnóstico. */
  diagnostico_em?: string | null;
};

/** Um serviço da OS de veículo (título + mecânico). */
export type ServicoDaOs = { id?: string; titulo: string; mechanic_id?: string | null; mechanic_name?: string | null; sort_order?: number };

/** O veículo na resposta da OS (sem RENAVAM e chassi). */
export type VeiculoDaOs = {
  id: string; customer_id: string; tipo: string; placa: string | null; montadora: string | null; modelo: string | null;
  versao: string | null; ano_fabricacao: number | null; ano_modelo: number | null; motor: string | null;
  combustivel: string | null; km_atual: number | null; arquivado?: boolean;
};

export type CaixaDaOs = { itens: ItemDoCaixa[]; avisos: AvisoDoCaixa[]; nfce_vai_recusar: boolean };

/** GET/POST/PUT da OS: a de veículo vem com jobs, veiculo, caixa e etapa_label. */
export type RespostaDaOs = {
  order: ServiceOrder;
  items: ServiceOrderItem[];
  jobs?: ServicoDaOs[];
  veiculo?: VeiculoDaOs | null;
  caixa?: CaixaDaOs;
  etapa_label?: string | null;
};

/** Linha do corpo da OS de veículo (POST e PUT /items). */
export type LinhaDoCorpo = {
  kind: TipoDeLinha; description: string; product_id?: string | null;
  quantity: number; unit_price: number; unit_cost?: number | null; terceiro?: string | null;
};
export type ServicoDoCorpo = { titulo: string; mechanic_id?: string | null; itens: LinhaDoCorpo[] };

export type CreateOsBody = {
  customer_id: string;
  // Opcional na OS de ótica: o backend gera "Óculos de grau — <uso>".
  reported_issue?: string;
  // 15/09/2026 — OS genérica com kind. 'otica' leva receita congelada,
  // armação, lente e laboratório em `optical` (ver services/oticaApi.ts).
  // 19/12/2026 — 'veiculo' (Mecânica, fase 1): vehicle_id, km_entrada e os
  // serviços em `jobs` (cada um com as linhas). 409 KM_MENOR pede
  // confirmar_km_menor.
  kind?: "reparo" | "otica" | "veiculo";
  vehicle_id?: string;
  km_entrada?: number | null;
  confirmar_km_menor?: boolean;
  jobs?: ServicoDoCorpo[];
  optical?: any;
  lab_id?: string | null;
  lab_order_ref?: string | null;
  deposit_sale_id?: string | null;
  items?: Array<ServiceOrderItem | LinhaDoCorpo>;
  equipment_type?: string;
  equipment_brand?: string;
  equipment_model?: string;
  equipment_serial?: string;
  equipment_condition?: string;
  equipment_accessories?: string;
  technician_id?: string;
  promised_at?: string;
  warranty_days?: number;
  notes?: string;
};

export type SaldoMethod = "pix" | "dinheiro" | "cartao" | "debito";

export type OticaNoCaixa = {
  id: string;
  os_number: number | null;
  status: OsStatus;
  lab_status?: string | null;
  promised_at?: string | null;
  estimated_amount: string | number;
  deposit_sale_id?: string | null;
  sale_id?: string | null;
  lens?: { brand?: string; design?: string; material?: string } | null;
  frame?: { description?: string; source?: string } | null;
  use?: string | null;
  deposit_sale_status?: string | null;
  deposit_sale_total?: string | number | null;
  open_amount: number;
  open_installments: number;
  total_installments: number;
  next_due_date?: string | null;
  /** Sem sinal: não há venda; o Caixa cobra como venda e entrega vinculando. */
  sem_venda: boolean;
};

export type ReceberSaldoResult = {
  replayed: boolean;
  order: ServiceOrder;
  paid: number;
  method: SaldoMethod;
  remaining: number;
  settled: boolean;
  delivered: boolean;
  transaction_id: string | null;
  receipt_url: string | null;
};

export type OsListFilters = {
  status?: OsStatus;
  customer_id?: string;
  q?: string;
  days?: number;
  limit?: number;
  // 15/09/2026 — a lista de /os mostra só reparo; o Laboratório da ótica só
  // kind='otica'. Sem o filtro, uma loja mista veria os óculos entre os
  // notebooks.
  kind?: "reparo" | "otica" | "veiculo";
  lab_status?: string;
  /** As ordens de um veículo (pelo id; a placa nunca vai na URL). */
  vehicle_id?: string;
};

function qs(filters: OsListFilters): string {
  const parts: string[] = [];
  if (filters.status) parts.push("status=" + filters.status);
  if (filters.kind) parts.push("kind=" + filters.kind);
  if (filters.lab_status) parts.push("lab_status=" + filters.lab_status);
  if (filters.vehicle_id) parts.push("vehicle_id=" + encodeURIComponent(filters.vehicle_id));
  if (filters.customer_id) parts.push("customer_id=" + filters.customer_id);
  if (filters.q) parts.push("q=" + encodeURIComponent(filters.q));
  if (filters.days) parts.push("days=" + filters.days);
  if (filters.limit) parts.push("limit=" + filters.limit);
  return parts.length ? "?" + parts.join("&") : "";
}

export var serviceOrdersApi = {
  list: function (companyId: string, filters: OsListFilters = {}) {
    return request<{ orders: ServiceOrder[] }>(
      "/companies/" + companyId + "/service-orders" + qs(filters), { retry: 1 });
  },

  get: function (companyId: string, osId: string) {
    return request<RespostaDaOs>(
      "/companies/" + companyId + "/service-orders/" + osId, { retry: 1 });
  },

  create: function (companyId: string, body: CreateOsBody) {
    return request<RespostaDaOs>(
      "/companies/" + companyId + "/service-orders", { method: "POST", body: body, retry: 0 });
  },

  // Whitelist do backend: equipamento, diagnóstico/solução, técnico,
  // prazo, garantia, notas. company_id/os_number são ignorados lá.
  patch: function (companyId: string, osId: string, body: Partial<ServiceOrder>) {
    return request<{ order: ServiceOrder; items: ServiceOrderItem[] }>(
      "/companies/" + companyId + "/service-orders/" + osId, { method: "PATCH", body: body, retry: 0 });
  },

  // Substitui a lista inteira; o backend recalcula estimated_amount.
  // 409 ORCAMENTO_APROVADO depois do aceite do cliente.
  putItems: function (companyId: string, osId: string, items: ServiceOrderItem[]) {
    return request<{ order: ServiceOrder; items: ServiceOrderItem[] }>(
      "/companies/" + companyId + "/service-orders/" + osId + "/items",
      { method: "PUT", body: { items: items }, retry: 0 });
  },

  approve: function (companyId: string, osId: string, note?: string) {
    return request<RespostaDaOs>(
      "/companies/" + companyId + "/service-orders/" + osId + "/approve",
      { method: "POST", body: { note: note }, retry: 0 });
  },

  // 19/12/2026 (Mecânica, fase 1): OS de veículo troca as linhas com os
  // serviços juntos. 409 ORCAMENTO_APROVADO depois do aceite.
  putServicos: function (companyId: string, osId: string, jobs: ServicoDoCorpo[], items: LinhaDoCorpo[] = []) {
    return request<RespostaDaOs>(
      "/companies/" + companyId + "/service-orders/" + osId + "/items",
      { method: "PUT", body: { jobs: jobs, items: items }, retry: 0 });
  },

  // A etapa da oficina (só OS de veículo). 409 ETAPA_INVALIDA (com
  // `permitidas`), ORCAMENTO_NAO_APROVADO, OS_FECHADA, OS_MUDOU.
  etapa: function (companyId: string, osId: string, etapa: EtapaVeiculo) {
    return request<RespostaDaOs>(
      "/companies/" + companyId + "/service-orders/" + osId + "/etapa",
      { method: "POST", body: { etapa: etapa }, retry: 0 });
  },

  // sale_id só em 'entregue' e é OPCIONAL: existe entrega sem venda
  // (garantia, retrabalho, cortesia).
  setStatus: function (companyId: string, osId: string, status: OsStatus, extra?: {
    sale_id?: string; cancel_reason?: string; solution?: string; pickup_signature_url?: string;
  }) {
    return request<{ order: ServiceOrder; items: ServiceOrderItem[] }>(
      "/companies/" + companyId + "/service-orders/" + osId + "/status",
      { method: "POST", body: { status: status, ...(extra || {}) }, retry: 0 });
  },

  // ─── Ótica no Caixa (p-208, 23/11/2026) ─────────────────────
  // A faixa "Óculos deste cliente": OS de ótica prontas ou com saldo. Sem
  // receita nem CPF na resposta (dado de saúde só na tela da OS e no papel).
  oticaNoCaixa: function (companyId: string, customerId: string) {
    return request<{ orders: OticaNoCaixa[] }>(
      "/companies/" + companyId + "/service-orders/otica-no-caixa?customer_id=" + encodeURIComponent(customerId),
      { retry: 1 });
  },

  // Receber o saldo (e entregar): QUITA as parcelas da venda do sinal, sem
  // venda nova. retry 0 + Idempotency-Key: repetir com a mesma chave devolve o
  // que já foi gravado, nunca recebe duas vezes.
  receberSaldo: function (companyId: string, osId: string, body: {
    method: SaldoMethod; entregar?: boolean; amount?: number;
  }, idempotencyKey?: string | null) {
    return request<ReceberSaldoResult>(
      "/companies/" + companyId + "/service-orders/" + osId + "/receber-saldo",
      { method: "POST", body: body, retry: 0, headers: idempotencyKey ? { "Idempotency-Key": idempotencyKey } : undefined });
  },

  remove: function (companyId: string, osId: string) {
    return request<{ deleted: boolean }>(
      "/companies/" + companyId + "/service-orders/" + osId, { method: "DELETE", retry: 0 });
  },
};

// ─── Impressão do A4 (autenticada) ───────────────────────────
// Mesmo padrão do printCarne: GET /print/os/:osId exige Bearer, então
// window.open direto daria "Token não fornecido". A janela abre SÍNCRONA
// no clique (openPrintWindow) — window.open depois do await perde a user
// activation e o Chrome bloqueia o pop-up de forma intermitente.
//
// p-206 (23/11/2026): a OS de ótica sai em 2 vias iguais por padrão. `vias`
// muda isso: { via: "cliente" } ou { via: "laboratorio" } imprime uma folha
// só (o PDF para o laboratório é a via do laboratório). A OS de reparo
// ignora os parâmetros.
export async function printOs(companyId: string, osId: string, opts?: { via?: "cliente" | "laboratorio" }): Promise<void> {
  if (typeof window === "undefined") return;
  const token = useAuthStore.getState().token;
  const url = BASE_URL + "/companies/" + companyId + "/print/os/" + osId
    + (opts?.via ? "?vias=1&via=" + opts.via : "");
  const outcome = await openPrintWindow(async () => {
    const resp = await fetch(url, { headers: token ? { Authorization: "Bearer " + token } : {} });
    if (!resp.ok) return { ok: false as const, error: "Erro ao carregar a OS (" + resp.status + ")." };
    return { ok: true as const, html: await resp.text() };
  }, undefined, { tipoNoDesktop: "a4" }); // ap-24c: A4 (@page A4) direto no app para PC
  if (outcome === "blocked") alert("Permita pop-ups para imprimir a ordem de serviço.");
}
