// ============================================================
// AURA. — Lucro por venda: textos e contas da tela de Vendas (09/12/2026)
//
// Funções puras (sem React, sem store) para a lista, a placa "Lucro das
// vendas", o detalhe da venda e a planilha. Os números vêm prontos do
// backend (contrato "lucro por venda", aprovado pelo Caio em 09/12/2026);
// aqui só se decide o que escrever:
//   - situação da linha (ok, parcial, sem custo, troca, cancelada), com
//     queda para status/type quando a venda veio sem `lucro`;
//   - margem "41,6%", "1 item sem custo fora do lucro", o aviso âmbar dos
//     itens sem custo e o texto do desconto dividido no detalhe;
//   - o subtítulo do cabeçalho (nº de vendas, receita de vendas, ticket);
//   - o destino do "Cadastrar custos" (o mesmo do Financeiro › Relatórios);
//   - o interruptor "Mostrar lucro", lembrado no aparelho.
// ============================================================
import type { LucroDaVenda, LucroDoPeriodo, SituacaoDoLucro } from "@/services/salesApi";
import { MONTH_NAMES, type MonthAnchor, type PeriodKey } from "@/utils/vendasPeriodo";

// ── Formatação ──────────────────────────────────────────────────────
/** "R$ 1.234,56" (sem depender do Intl do aparelho). */
export function brl(n: number | null | undefined): string {
  var v = Math.round((Number(n) || 0) * 100) / 100;
  var partes = Math.abs(v).toFixed(2).split(".");
  return (v < 0 ? "-" : "") + "R$ " + partes[0].replace(/\B(?=(\d{3})+(?!\d))/g, ".") + "," + partes[1];
}

/** 41.6 -> "41,6%"; null/undefined -> "". */
export function margemTexto(pct: number | null | undefined): string {
  if (pct == null || !isFinite(Number(pct))) return "";
  var v = Math.round(Number(pct) * 10) / 10;
  return v.toFixed(1).replace(".", ",") + "%";
}

export function itensTexto(n: number): string {
  return n + (n === 1 ? " item" : " itens");
}

function vendasTexto(n: number): string {
  return n.toLocaleString("pt-BR") + (n === 1 ? " venda" : " vendas");
}

// ── Situação da linha ───────────────────────────────────────────────
export type VendaComLucro = {
  status?: string | null;
  type?: string | null;
  total_amount?: number | null;
  net_amount?: number | null;
  /** 22/12/2026: vale-presente vendido na venda (fora de total_amount). */
  vale_presente_vendido?: number | null;
  lucro?: LucroDaVenda | null;
};

/** Situação da venda: a do backend; sem ela, cancelada e troca pelo status/type. null = venda comum sem número de lucro. */
export function situacaoDaVenda(v: VendaComLucro): SituacaoDoLucro | null {
  // 22/12/2026: venda só de vale-presente. O servidor chegou a mandar "troca"
  // para ela; o tipo da venda decide antes.
  if (v.type === "vale_presente") {
    return v.status === "cancelled" || (v.lucro && v.lucro.situacao === "cancelada") ? "cancelada" : "vale_presente";
  }
  if (v.lucro && v.lucro.situacao) return v.lucro.situacao;
  if (v.status === "cancelled") return "cancelada";
  if (v.type === "troca" || v.type === "devolucao") return "troca";
  return null;
}

/** Faturamento da linha: o do backend; sem ele, o líquido na troca e o total no resto. */
export function faturamentoDaVenda(v: VendaComLucro): number {
  if (v.lucro && v.lucro.faturamento != null) return Number(v.lucro.faturamento) || 0;
  if (v.type === "troca" && v.net_amount != null) return Number(v.net_amount) || 0;
  return Number(v.total_amount) || 0;
}

/** Entra na soma do lucro/faturamento: venda comum, não cancelada, não troca.
 *  22/12/2026: a venda só de vale-presente não é faturamento. */
export function contaNoLucro(v: VendaComLucro): boolean {
  if (v.type === "vale_presente") return false;
  var s = situacaoDaVenda(v);
  return s !== "cancelada" && s !== "troca" && s !== "vale_presente";
}

/** "1 item sem custo fora do lucro" na venda parcial; null no resto. */
export function notaDaLinha(l: LucroDaVenda | null | undefined): string | null {
  if (!l || l.situacao !== "parcial" || !(l.itens_sem_custo > 0)) return null;
  return itensTexto(l.itens_sem_custo) + " sem custo fora do lucro";
}

export function lucroNegativo(valor: number | null | undefined): boolean {
  return valor != null && Number(valor) < 0;
}

// ── Avisos ──────────────────────────────────────────────────────────
/** Aviso âmbar da placa. curto = celular ("ficaram fora."). */
export function avisoSemCusto(l: Pick<LucroDoPeriodo, "receita_sem_custo" | "itens_sem_custo"> | null | undefined, curto?: boolean): string | null {
  if (!l || !(Number(l.itens_sem_custo) > 0)) return null;
  var base = brl(l.receita_sem_custo) + " em " + itensTexto(Number(l.itens_sem_custo)) + " sem custo ficaram fora";
  return curto ? base + "." : base + " do lucro. Com o custo cadastrado, eles entram na conta.";
}

/** Aviso do detalhe: "R$ 149,90 de 1 item sem custo ficaram fora do lucro. A margem de 44,4% é sobre os R$ 309,80 dos itens com custo." */
export function avisoSemCustoNoDetalhe(l: LucroDaVenda | null | undefined): string | null {
  if (!l || !(l.itens_sem_custo > 0)) return null;
  var t = brl(l.receita_sem_custo) + " de " + itensTexto(l.itens_sem_custo) + " sem custo ficaram fora do lucro.";
  if (l.margem_pct != null && l.receita_com_custo > 0) {
    t += " A margem de " + margemTexto(l.margem_pct) + " é sobre os " + brl(l.receita_com_custo) + " dos itens com custo.";
  }
  return t;
}

/** "O desconto de R$ 31,98 foi dividido entre os produtos pelo valor de cada um." */
export function textoDoDesconto(desconto: number | null | undefined): string | null {
  if (!(Number(desconto) > 0)) return null;
  return "O desconto de " + brl(desconto) + " foi dividido entre os produtos pelo valor de cada um.";
}

/** "Crédito · subtotal R$ 319,80 · desconto de R$ 31,98 (10%)" (pagamento já em texto). */
export function linhaDoValor(pagamento: string, total: number, desconto: number | null | undefined): string {
  var d = Number(desconto) || 0;
  if (!(d > 0)) return pagamento;
  var subtotal = Math.round((Number(total) + d) * 100) / 100;
  var pct = subtotal > 0 ? Math.round((d / subtotal) * 100) : 0;
  return (pagamento ? pagamento + " · " : "") + "subtotal " + brl(subtotal) + " · desconto de " + brl(d) + (pct > 0 ? " (" + pct + "%)" : "");
}

/** Linha de baixo do item no detalhe: "1 × R$ 179,90 · com o desconto, R$ 161,91". */
export function linhaDoItem(quantidade: number, unitario: number, totalDaLinha: number, receita: number | null | undefined): string {
  var base = quantidade + " × " + brl(unitario);
  if (receita == null) return base;
  var r = Math.round(Number(receita) * 100) / 100;
  var t = Math.round(Number(totalDaLinha) * 100) / 100;
  return Math.abs(r - t) >= 0.01 ? base + " · com o desconto, " + brl(r) : base;
}

// ── Cabeçalho ───────────────────────────────────────────────────────
function nomeDoMes(m: number): string {
  return MONTH_NAMES[m] || "";
}

/** "Dezembro de 2026", "Hoje", "Últimos 7 dias"... (placa e planilha). */
export function rotuloDoPeriodo(period: PeriodKey, mes: MonthAnchor): string {
  if (period === "month") return nomeDoMes(mes.m) + " de " + mes.y;
  if (period === "today") return "Hoje";
  if (period === "week") return "Últimos 7 dias";
  if (period === "all") return "Todo o histórico";
  return "Período escolhido";
}

/** "em dezembro de 2026", "hoje", "nesta semana", "no histórico", "no período". */
export function periodoNaFrase(period: PeriodKey, mes: MonthAnchor): string {
  if (period === "month") return "em " + nomeDoMes(mes.m).toLowerCase() + " de " + mes.y;
  if (period === "today") return "hoje";
  if (period === "week") return "nesta semana";
  if (period === "all") return "no histórico";
  return "no período";
}

export type StatsDoCabecalho = { total_sales: number; revenue: number; avg_ticket: number };

/** As três partes do subtítulo: "42 vendas em dezembro de 2026", "R$ 6.438,30", "ticket médio de R$ 152,82". */
export function partesDoSubtitulo(stats: StatsDoCabecalho, period: PeriodKey, mes: MonthAnchor): { vendas: string; receita: string; ticket: string } {
  // "R$" e o número com espaço inseparável: a linha não quebra entre os dois.
  const colado = (t: string) => t.replace("R$ ", "R$ ");
  return {
    vendas: vendasTexto(Number(stats.total_sales) || 0) + " " + periodoNaFrase(period, mes),
    receita: colado(brl(stats.revenue)),
    ticket: "ticket médio de " + colado(brl(stats.avg_ticket)),
  };
}

/** O texto de ajuda da receita de vendas (por que é menor que a Receita do Painel). */
export var AJUDA_RECEITA_DE_VENDAS =
  "Soma das vendas do Caixa no período, sem as canceladas. Não inclui pedidos do Canal Digital nem lançamentos manuais: esses entram na Receita total do Painel e no \"Entrou\" do Financeiro.";

// ── Cadastrar custos ────────────────────────────────────────────────
/**
 * O mesmo destino do Financeiro › Relatórios: a conferência de custo em massa,
 * se a pessoa a vê; senão o Estoque; sem nenhum dos dois, sem link. No Studio
 * (embutido) a rota de (tabs) tiraria a pessoa do shell: sem link.
 */
export function destinoDosCustos(visiveis: { has: (k: string) => boolean }, embutido?: boolean): string | null {
  if (embutido) return null;
  if (visiveis.has("conferencia_estoque")) return "/conferencia-estoque/custos";
  if (visiveis.has("estoque")) return "/(tabs)/estoque";
  return null;
}

// ── Interruptor "Mostrar lucro" (lembrado no aparelho) ─────────────
export var CHAVE_MOSTRAR_LUCRO = "aura_vendas_mostrar_lucro";

type Guardador = { getItem: (k: string) => string | null; setItem: (k: string, v: string) => void } | null | undefined;

function guardadorPadrao(): Guardador {
  try { return typeof localStorage !== "undefined" ? localStorage : null; } catch { return null; }
}

/** Ligado por padrão: só "0" guardado desliga. */
export function lerMostrarLucro(g: Guardador = guardadorPadrao()): boolean {
  try { return !g || g.getItem(CHAVE_MOSTRAR_LUCRO) !== "0"; } catch { return true; }
}

export function gravarMostrarLucro(ligado: boolean, g: Guardador = guardadorPadrao()): void {
  try { if (g) g.setItem(CHAVE_MOSTRAR_LUCRO, ligado ? "1" : "0"); } catch { /* sem storage: vale só nesta visita */ }
}
