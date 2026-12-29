// ============================================================
// AURA. — Resultado do Painel: Hoje, 7 dias e Mês (28/12/2026)
//
// Só contas, sem React. Os números vêm de onde o Painel sempre leu:
//   Hoje e Mês   /dashboard (salesToday, net, revenue, expenses)
//   apoio        /sales/analytics (total, ticket médio, formas, série por dia)
// O que o servidor não manda não aparece ("Clientes novos na semana", p. ex.).
// ============================================================
import { DIAS_CURTOS, DIAS_DA_SEMANA, NOMES_DOS_MESES, diaDaSemana, diaEMes, plural, reais, somarDias } from "@/components/calendario-financeiro/regras";
import { daysInMonth } from "@/components/screens/dashboard/types";
import { normalizarMetodo } from "@/components/screens/vendas/editarVendaUtils";
import { comparar, contraQuem, periodoDeAntes, type SeloDoPainel } from "./comparacao";
import { comMelhor, type Barra } from "./vendas";

export type PeriodoDoPainel = "hoje" | "semana" | "mes";
export const PERIODOS_DO_PAINEL: { chave: PeriodoDoPainel; nome: string }[] = [
  { chave: "hoje", nome: "Hoje" }, { chave: "semana", nome: "7 dias" }, { chave: "mes", nome: "Mês" },
];

/** O período de cada um em /sales/analytics e em /vendas?periodo=. */
export const PERIODO_DA_ANALISE: Record<PeriodoDoPainel, "today" | "week" | "month"> = { hoje: "today", semana: "week", mes: "month" };

export type AnaliseDeVendas = {
  summary?: { total_sales: number; total_revenue: number; avg_ticket: number } | null;
  series?: { period: string; total_sales: number; total_revenue: number }[] | null;
  by_payment?: { method: string | null; total_sales: number; total_revenue: number }[] | null;
  /** As vendas do período de antes, até esta hora. Servidor antigo não manda. */
  comparacao?: { total_revenue: number } | null;
};

/** Os números de /dashboard que o Resultado usa. */
export type NumerosDoPainel = {
  net: number; revenue: number; expenses: number; projection?: number | null;
  salesToday: number; salesCountToday?: number;
  /** Vendas do mesmo dia da semana passada, até esta hora. */
  salesTodayPrev?: number | null;
};

export type Apoio = {
  rotulo: string; valor: number | null; ajuda: string;
  selo?: SeloDoPainel | null;
  /** Contra o que o selo compara; some junto com ele. */
  contra?: string;
  /** O ponto menta do melhor dia, igual ao da legenda. */
  ponto?: boolean;
};
export type ResultadoDoPeriodo = {
  meta: string;
  rotulo: string;
  valor: number | null;
  /** Partes: número vira dinheiro na tela (e some com o olho fechado). */
  sub: (string | number)[];
  /** O selo ao lado do número, e contra o que ele compara. */
  selo: SeloDoPainel | null;
  contra: string;
  /** Mês: a barra do que já foi recebido e pago. */
  entrouSaiu: { entrou: number; saiu: number } | null;
  barras: Barra[];
  /** O que cada cor do gráfico quer dizer. `melhor` null quando não há barra em destaque. */
  legenda: { atual: string; melhor: string | null };
  aria: string;
  apoios: Apoio[];
  link: string;
  rota: string;
};

/** Toda venda do mês, paga ou não: base diferente do saldo, que só conta o que já foi recebido e pago. */
export const VENDIDO_NO_MES = "Vendido no mês";
const vendidas = (n: number): string => plural(n, "venda", "vendas") + (n === 0 ? "" : n === 1 ? ", recebida ou a receber" : ", recebidas ou a receber");

/** Dinheiro com o sinal antes do R$: "− R$ 2.729,90". */
export const reaisComSinal = (v: number): string => (v < 0 ? "− " : "") + reais(Math.abs(v));

/**
 * Projeção do fim do mês: o saldo de hoje no ritmo dos dias que passaram.
 * O servidor pode mandar pronta. null quando não há o que projetar.
 */
export function projecaoDoMes(d: NumerosDoPainel, hoje: string): number | null {
  if (d.projection) return d.projection > 0 ? d.projection : null;
  if (!d.revenue) return null;
  const [ano, mes, dia] = hoje.split("-").map(Number);
  const p = Math.round(d.net * (daysInMonth(ano, mes) / Math.max(dia, 1)));
  return p > 0 ? p : null;
}

function porDia(a: AnaliseDeVendas | undefined): Record<string, number> {
  const out: Record<string, number> = {};
  for (const s of a?.series || []) {
    const dia = String(s.period).slice(0, 10);
    out[dia] = (out[dia] || 0) + (Number(s.total_revenue) || 0);
  }
  return out;
}

export function barrasDaSemana(a: AnaliseDeVendas | undefined, hoje: string): { barras: Barra[]; melhor: { dia: string; valor: number } | null } {
  const v = porDia(a);
  const dias = [-6, -5, -4, -3, -2, -1, 0].map((n) => somarDias(hoje, n));
  const barras = dias.map((d) => ({ rotulo: DIAS_CURTOS[diaDaSemana(d)].toLowerCase(), valor: v[d] || 0, atual: d === hoje }));
  const topo = dias.reduce((m, d) => ((v[d] || 0) > (v[m] || 0) ? d : m), dias[0]);
  return { barras, melhor: v[topo] > 0 ? { dia: DIAS_DA_SEMANA[diaDaSemana(topo)], valor: v[topo] } : null };
}

/** Do dia 1 até hoje. Com o mês adiantado, o rótulo vai de 5 em 5 para caber. */
export function barrasDoMes(a: AnaliseDeVendas | undefined, hoje: string): Barra[] {
  const v = porDia(a);
  const n = Number(hoje.slice(8, 10));
  return Array.from({ length: n }, (_, i) => {
    const dia = i + 1;
    const cabe = n <= 12 || dia === n || dia === 1 || (dia % 5 === 0 && n - dia > 1);
    return { rotulo: cabe ? String(dia) : "", valor: v[hoje.slice(0, 8) + String(dia).padStart(2, "0")] || 0, atual: dia === n };
  });
}

/** Quanto entrou numa forma. `cartao` junta crédito e débito. */
export function somaDaForma(a: AnaliseDeVendas | undefined, forma: "pix" | "crediario" | "cartao"): { valor: number; n: number } {
  let valor = 0, n = 0;
  for (const p of a?.by_payment || []) {
    const m = normalizarMetodo(p.method);
    if (m === forma || (forma === "cartao" && m === "debito")) { valor += Number(p.total_revenue) || 0; n += Number(p.total_sales) || 0; }
  }
  return { valor, n };
}

export function resultadoDoPeriodo(p: {
  periodo: PeriodoDoPainel;
  d: NumerosDoPainel;
  analise?: AnaliseDeVendas;
  /** "2026-01-12", em São Paulo. */
  hoje: string;
  horas?: { barras: Barra[]; pico: string | null } | null;
  temCrediario: boolean;
  lojas?: number;
}): ResultadoDoPeriodo {
  const { d, analise, hoje } = p;
  const lojas = p.lojas ? " · " + plural(p.lojas, "loja", "lojas") : "";
  const resumo = analise?.summary;
  const vendas = (n: number) => plural(n, "venda", "vendas");
  const ticket: Apoio = { rotulo: "Ticket médio", valor: resumo ? Number(resumo.avg_ticket) || 0 : null, ajuda: "por venda" };
  const mes = NOMES_DOS_MESES[Number(hoje.slice(5, 7)) - 1];
  const antes = periodoDeAntes(p.periodo, hoje);
  const legenda = (barras: Barra[], atual: string, melhor: string) => ({ atual, melhor: barras.some((b) => b.melhor) ? melhor : null });
  const rota = "/vendas?periodo=" + (p.periodo === "semana" ? "7dias" : p.periodo);

  if (p.periodo === "hoje") {
    const n = d.salesCountToday || 0;
    const forma = (f: "pix" | "crediario" | "cartao", rotulo: string): Apoio => {
      const s = somaDaForma(analise, f);
      return { rotulo, valor: analise ? s.valor : null, ajuda: analise ? vendas(s.n) : "" };
    };
    const selo = comparar(d.salesToday, d.salesTodayPrev);
    const barras = comMelhor(p.horas?.barras || []);
    return {
      meta: "Hoje, " + diaEMes(hoje) + lojas, rotulo: "Vendas de hoje", valor: d.salesToday,
      sub: [vendas(n)], selo, contra: selo ? contraQuem(selo, antes) : "", entrouSaiu: null,
      barras, legenda: legenda(barras, "agora", "pico do dia"),
      aria: "Vendas de hoje por hora" + (p.horas?.pico ? ": o pico foi às " + p.horas.pico + "." : "."),
      apoios: [
        { ...ticket, valor: n > 0 ? Math.round((d.salesToday / n) * 100) / 100 : 0 },
        forma("pix", "No Pix"),
        p.temCrediario ? forma("crediario", "No crediário") : forma("cartao", "No cartão"),
      ],
      link: "Ver as vendas de hoje", rota,
    };
  }

  if (p.periodo === "semana") {
    const { barras: semMarca, melhor } = barrasDaSemana(analise, hoje);
    const barras = comMelhor(analise ? semMarca : []);
    const total = resumo ? Number(resumo.total_revenue) || 0 : null;
    const selo = comparar(total, analise?.comparacao?.total_revenue);
    return {
      meta: "Últimos 7 dias" + lojas, rotulo: "Vendas", valor: total,
      sub: resumo ? [vendas(resumo.total_sales) + " · média de ", Math.round(((total || 0) / 7) * 100) / 100, " por dia"] : [],
      selo, contra: selo ? contraQuem(selo, antes) : "", entrouSaiu: null,
      barras, legenda: legenda(barras, "hoje", "melhor dia"),
      aria: "Vendas dos últimos 7 dias" + (melhor ? ": o melhor dia foi " + melhor.dia + "." : "."),
      apoios: melhor ? [ticket, { rotulo: "Melhor dia", valor: melhor.valor, ajuda: melhor.dia, ...(barras.some((b) => b.melhor) ? { ponto: true } : {}) }] : [ticket],
      link: "Ver as vendas dos 7 dias", rota,
    };
  }

  const projecao = projecaoDoMes(d, hoje);
  const [ano, mesN, dia] = hoje.split("-").map(Number);
  const mexeu = d.revenue !== 0 || d.expenses !== 0;
  const barras = comMelhor(analise ? barrasDoMes(analise, hoje) : []);
  const totalDoMes = resumo ? Number(resumo.total_revenue) || 0 : null;
  const doMes = comparar(totalDoMes, analise?.comparacao?.total_revenue);
  return {
    meta: "Resultado de " + mes + lojas, rotulo: "Saldo do mês", valor: d.net, sub: [],
    selo: mexeu ? { tom: d.net < 0 ? "ruim" : "bom", seta: null, texto: d.net < 0 ? "No vermelho" : "No azul" } : null, contra: "",
    entrouSaiu: mexeu ? { entrou: d.revenue, saiu: d.expenses } : null,
    barras, legenda: legenda(barras, "hoje", "melhor dia"),
    aria: "Vendas de " + mes + " por dia, " + (dia > 1 ? "do dia 1 ao dia " + dia + "." : "no dia 1."),
    apoios: [
      { rotulo: VENDIDO_NO_MES, valor: totalDoMes, ajuda: resumo ? vendidas(Number(resumo.total_sales) || 0) : "", ...(doMes ? { selo: doMes, contra: contraQuem(doMes, antes) } : {}) },
      ticket,
      ...(projecao ? [{ rotulo: "Saldo previsto no dia " + daysInMonth(ano, mesN), valor: projecao, ajuda: "no ritmo de hoje" }] : []),
    ],
    link: "Ver as vendas de " + mes, rota,
  };
}
