import { request } from "@/services/api";

// ============================================================
// AURA. -- Calendário do Financeiro (28/12/2026)
//
//   GET /companies/:id/financeiro/calendario?start&end   uma empresa
//   GET /me/financeiro/calendario?start&end              consolidado
//
// start/end em AAAA-MM-DD, inclusivos, no máximo 62 dias. Só leitura: as
// contas mudam pelo PATCH de lançamento do Financeiro e o crediário pelo
// "Receber pagamento" (que abate a parcela mais antiga do cliente).
//
// "hoje" vem do servidor, no fuso de São Paulo. `crediario: null` quer dizer
// loja sem crediário: tudo de crediário some da tela.
// ============================================================

export type ContaDoCalendario = {
  id: string;
  company_id: string;
  company_name: string | null;
  type: "expense" | "income";
  description: string;
  category: string | null;
  amount: number;
  /** AAAA-MM-DD */
  due_date: string;
  status: "pending" | "confirmed";
  paid_at: string | null;
  payment_method: string | null;
  atrasada: boolean;
  recurrence_type: string | null;
  recurrence_group_id: string | null;
  /** false: o lançamento nasceu de um pedido e muda só por ele. */
  editavel: boolean;
};

export type ParcelaDoCalendario = {
  id: string;
  company_id: string;
  company_name: string | null;
  customer_id: string;
  customer_name: string;
  numero: number;
  de: number;
  valor: number;
  /** O que falta receber desta parcela. */
  restante: number;
  /** AAAA-MM-DD */
  due_date: string;
  situacao: "aberta" | "atrasada" | "paga";
};

export type DiaDoCrediario = {
  /** AAAA-MM-DD */
  data: string;
  /** Só o que falta receber. */
  n: number;
  total: number;
  n_atrasadas: number;
  total_atrasado: number;
  n_pagas: number;
  parcelas: ParcelaDoCalendario[];
};

export type AtrasadasDoCalendario = {
  contas: ContaDoCalendario[];
  parcelas: ParcelaDoCalendario[];
  n_contas: number;
  n_parcelas: number;
  total: number;
};

export type CalendarioFinanceiro = {
  periodo: { start: string; end: string };
  /** AAAA-MM-DD, em São Paulo. */
  hoje: string;
  contas: ContaDoCalendario[];
  crediario: { dias: DiaDoCrediario[] } | null;
  /** Tudo que está atrasado hoje, de qualquer data. */
  atrasadas: AtrasadasDoCalendario;
};

function num(v: any): number {
  var n = typeof v === "number" ? v : parseFloat(v);
  return isNaN(n) ? 0 : n;
}
function int(v: any): number { return Math.max(0, Math.round(num(v))); }
function dia(v: any): string { return String(v || "").slice(0, 10); }
function texto(v: any): string | null { return v === null || v === undefined || v === "" ? null : String(v); }
function lista(v: any): any[] { return Array.isArray(v) ? v : []; }

function lerConta(c: any): ContaDoCalendario {
  return {
    id: String(c.id),
    company_id: String(c.company_id || ""),
    company_name: texto(c.company_name),
    type: c.type === "income" ? "income" : "expense",
    description: String(c.description || ""),
    category: texto(c.category),
    amount: num(c.amount),
    due_date: dia(c.due_date),
    status: c.status === "confirmed" ? "confirmed" : "pending",
    paid_at: texto(c.paid_at),
    payment_method: texto(c.payment_method),
    atrasada: !!c.atrasada,
    recurrence_type: texto(c.recurrence_type),
    recurrence_group_id: texto(c.recurrence_group_id),
    editavel: c.editavel !== false,
  };
}

function lerParcela(p: any): ParcelaDoCalendario {
  return {
    id: String(p.id),
    company_id: String(p.company_id || ""),
    company_name: texto(p.company_name),
    customer_id: String(p.customer_id || ""),
    customer_name: String(p.customer_name || "Cliente"),
    numero: int(p.numero),
    de: int(p.de),
    valor: num(p.valor),
    restante: num(p.restante),
    due_date: dia(p.due_date),
    situacao: p.situacao === "paga" || p.situacao === "atrasada" ? p.situacao : "aberta",
  };
}

/** Lê a resposta com tolerância: campo ausente vira zero, lista ausente vira []. */
export function lerCalendario(r: any, start: string, end: string): CalendarioFinanceiro {
  var x = r || {};
  var atr = x.atrasadas || {};
  return {
    periodo: { start: dia(x.periodo && x.periodo.start) || start, end: dia(x.periodo && x.periodo.end) || end },
    hoje: dia(x.hoje) || new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }),
    contas: lista(x.contas).map(lerConta),
    crediario: x.crediario ? {
      dias: lista(x.crediario.dias).map(function (d: any) {
        return {
          data: dia(d.data),
          n: int(d.n),
          total: num(d.total),
          n_atrasadas: int(d.n_atrasadas),
          total_atrasado: num(d.total_atrasado),
          n_pagas: int(d.n_pagas),
          parcelas: lista(d.parcelas).map(lerParcela),
        };
      }),
    } : null,
    atrasadas: {
      contas: lista(atr.contas).map(lerConta),
      parcelas: lista(atr.parcelas).map(lerParcela),
      n_contas: int(atr.n_contas),
      n_parcelas: int(atr.n_parcelas),
      total: num(atr.total),
    },
  };
}

function query(start: string, end: string) {
  return "/financeiro/calendario?start=" + encodeURIComponent(start) + "&end=" + encodeURIComponent(end);
}

export var calendarioFinanceiroApi = {
  /** Uma empresa. */
  daEmpresa: function (companyId: string, start: string, end: string): Promise<CalendarioFinanceiro> {
    return request<any>("/companies/" + companyId + query(start, end), { retry: 1 })
      .then(function (r) { return lerCalendario(r, start, end); });
  },
  /** Todas as empresas do usuário. */
  consolidado: function (start: string, end: string): Promise<CalendarioFinanceiro> {
    return request<any>("/me" + query(start, end), { retry: 1 })
      .then(function (r) { return lerCalendario(r, start, end); });
  },
};
