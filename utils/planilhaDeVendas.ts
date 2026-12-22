// ============================================================
// AURA. — Vendas › "Baixar planilha" (lucro por venda, 09/12/2026)
//
// Todas as vendas do filtro, não só a página: a tela pede a mesma rota da
// lista com todas=1 (até 5.000; acima disso avisa na tela e no arquivo) e,
// para quem vê custo, lucro=1&itens=1. Duas abas, valores como número (o
// Excel soma) e linha de totais no fim:
//   "Vendas": Data · Nº · [Loja] · Cliente · Vendedor(a) · Pagamento ·
//     Faturamento · Custo · Lucro · Margem · Observação
//   "Itens":  Data · Nº · [Loja] · Produto · Variação · Qtd · Receita ·
//     Custo unitário · Custo · Lucro · Margem · Observação
// A coluna Loja só no consolidado. Quem não vê custo: Data, Nº, [Loja],
// Cliente, Vendedor(a), Pagamento, Faturamento e Observação (só "Cancelada"
// e "Troca"), sem aba Itens.
// Cancelada e troca ficam fora dos totais (e do lucro), como na placa.
// SheetJS chega por parâmetro (require("xlsx") na hora do clique).
// ============================================================
import type { ItemComLucro, LucroDaVenda } from "@/services/salesApi";
import { brl, contaNoLucro, faturamentoDaVenda, itensTexto, situacaoDaVenda } from "@/utils/lucroDaVenda";
import { FORMATO_PCT } from "@/utils/relatorioXlsx";
import type { MonthAnchor, PeriodKey } from "@/utils/vendasPeriodo";

export var LIMITE_DA_PLANILHA = 5000;
export var FORMATO_VALOR = "#,##0.00";
export var FORMATO_QTD = "#,##0.###";

export type VendaDaPlanilha = {
  id: string;
  sale_number?: number | null;
  created_at: string;
  status?: string | null;
  type?: string | null;
  total_amount: number;
  net_amount?: number | null;
  vale_presente_vendido?: number | null;
  payment_method?: string | null;
  customer?: { name?: string | null } | null;
  seller?: { name?: string | null } | null;
  company_name?: string | null;
  lucro?: LucroDaVenda | null;
  itens?: ItemComLucro[];
};

export type Celula = { t: "s" | "n"; v: string | number; z?: string };
export type OpcoesDaPlanilha = { consolidado: boolean; podeVerCusto: boolean };

var FORMAS: Record<string, string> = {
  pix: "PIX", cash: "Dinheiro", dinheiro: "Dinheiro", credit: "Crédito", credito: "Crédito",
  debit: "Débito", debito: "Débito", voucher: "Voucher", crediario: "Crediário", misto: "Misto",
  vale_presente: "Vale-presente",
};

export function rotuloDoPagamento(m: string | null | undefined): string {
  if (!m) return "";
  return FORMAS[m.toLowerCase()] || m;
}

function dois(n: number): string { return (n < 10 ? "0" : "") + n; }

/** "09/12/2026 16:42" no horário de São Paulo (UTC-3 fixo desde 2019). */
export function dataHoraSP(iso: string): string {
  var t = new Date(iso).getTime();
  if (!isFinite(t)) return "";
  var d = new Date(t - 3 * 3600 * 1000);
  return dois(d.getUTCDate()) + "/" + dois(d.getUTCMonth() + 1) + "/" + d.getUTCFullYear() + " " + dois(d.getUTCHours()) + ":" + dois(d.getUTCMinutes());
}

/** "2026-12-09" (dia de São Paulo). */
export function diaSP(iso: string): string {
  var d = new Date(new Date(iso).getTime() - 3 * 3600 * 1000);
  return d.getUTCFullYear() + "-" + dois(d.getUTCMonth() + 1) + "-" + dois(d.getUTCDate());
}

function txt(v: string): Celula { return { t: "s", v: v }; }
function valor(n: number | null | undefined): Celula {
  return n == null ? txt("") : { t: "n", v: Math.round(Number(n) * 100) / 100, z: FORMATO_VALOR };
}
/** A API manda margem em % (41,6): na planilha vai 0,416 com formato de %. */
function margem(pct: number | null | undefined): Celula {
  return pct == null ? txt("") : { t: "n", v: Math.round(Number(pct) * 10) / 1000, z: FORMATO_PCT };
}
function inteiro(n: number | null | undefined): Celula {
  return n == null ? txt("") : { t: "n", v: Number(n) };
}
function qtd(n: number): Celula {
  return { t: "n", v: n, z: Number.isInteger(n) ? "#,##0" : FORMATO_QTD };
}
function r2(n: number): number { return Math.round(n * 100) / 100; }
function margemDe(lucro: number, receitaComCusto: number): number | null {
  return receitaComCusto > 0 ? Math.round((lucro / receitaComCusto) * 1000) / 10 : null;
}

// ── Aba Vendas ──────────────────────────────────────────────────────
export function colunasDaAbaVendas(o: OpcoesDaPlanilha): string[] {
  var c = ["Data", "Nº"];
  if (o.consolidado) c.push("Loja");
  c = c.concat(["Cliente", "Vendedor(a)", "Pagamento", "Faturamento"]);
  if (o.podeVerCusto) c = c.concat(["Custo", "Lucro", "Margem"]);
  c.push("Observação");
  return c;
}

/** Observação da linha da aba Vendas. */
export function observacaoDaVenda(v: VendaDaPlanilha, podeVerCusto: boolean): string {
  var s = situacaoDaVenda(v);
  if (s === "cancelada") return "Cancelada, fora dos totais";
  if (v.type === "vale_presente") return "Vale-presente vendido: " + brl(v.vale_presente_vendido || 0);
  if (s === "troca") return podeVerCusto ? "Troca (líquido), fora do lucro" : "Troca (líquido), fora dos totais";
  if (!podeVerCusto || !v.lucro) return "";
  if (s === "sem_custo") return "Sem custo";
  if (s === "parcial") return itensTexto(v.lucro.itens_sem_custo) + " sem custo (" + brl(v.lucro.receita_sem_custo) + ")";
  return "";
}

export type TotaisDaPlanilha = {
  vendas: number;
  faturamento: number;
  custo: number;
  lucro: number;
  margem_pct: number | null;
  receita_com_custo: number;
  receita_sem_custo: number;
  itens_sem_custo: number;
};

/** Totais das vendas que contam (sem canceladas e trocas), somados das linhas do arquivo. */
export function totaisDaPlanilha(vendas: VendaDaPlanilha[]): TotaisDaPlanilha {
  var t: TotaisDaPlanilha = { vendas: 0, faturamento: 0, custo: 0, lucro: 0, margem_pct: null, receita_com_custo: 0, receita_sem_custo: 0, itens_sem_custo: 0 };
  vendas.forEach(function(v) {
    if (!contaNoLucro(v)) return;
    t.vendas += 1;
    t.faturamento += faturamentoDaVenda(v);
    var l = v.lucro;
    if (!l) return;
    if (l.custo != null) t.custo += Number(l.custo) || 0;
    if (l.lucro != null) t.lucro += Number(l.lucro) || 0;
    t.receita_com_custo += Number(l.receita_com_custo) || 0;
    t.receita_sem_custo += Number(l.receita_sem_custo) || 0;
    t.itens_sem_custo += Number(l.itens_sem_custo) || 0;
  });
  t.faturamento = r2(t.faturamento); t.custo = r2(t.custo); t.lucro = r2(t.lucro);
  t.receita_com_custo = r2(t.receita_com_custo); t.receita_sem_custo = r2(t.receita_sem_custo);
  t.margem_pct = margemDe(t.lucro, t.receita_com_custo);
  return t;
}

export function linhasDaAbaVendas(vendas: VendaDaPlanilha[], o: OpcoesDaPlanilha): Celula[][] {
  var linhas: Celula[][] = [colunasDaAbaVendas(o).map(txt)];
  vendas.forEach(function(v) {
    var s = situacaoDaVenda(v);
    var foraDoLucro = s === "cancelada" || s === "troca" || s === "vale_presente" || s === "sem_custo";
    var l: Celula[] = [txt(dataHoraSP(v.created_at)), inteiro(v.sale_number)];
    if (o.consolidado) l.push(txt(v.company_name || ""));
    l.push(txt((v.customer && v.customer.name) || "Sem cliente"));
    l.push(txt((v.seller && v.seller.name) || ""));
    l.push(txt(rotuloDoPagamento(v.payment_method)));
    l.push(valor(faturamentoDaVenda(v)));
    if (o.podeVerCusto) {
      var lu = v.lucro;
      l.push(valor(foraDoLucro || !lu ? null : lu.custo));
      l.push(valor(foraDoLucro || !lu ? null : lu.lucro));
      l.push(margem(foraDoLucro || !lu ? null : lu.margem_pct));
    }
    l.push(txt(observacaoDaVenda(v, o.podeVerCusto)));
    linhas.push(l);
  });
  var t = totaisDaPlanilha(vendas);
  var total: Celula[] = [txt("Total: " + t.vendas.toLocaleString("pt-BR") + (t.vendas === 1 ? " venda" : " vendas") +
    (o.podeVerCusto ? " (canceladas e trocas fora do lucro)" : " (canceladas e trocas fora do total)"))];
  var antesDoFaturamento = o.consolidado ? 6 : 5;
  for (var i = 1; i < antesDoFaturamento; i++) total.push(txt(""));
  total.push(valor(t.faturamento));
  if (o.podeVerCusto) {
    total.push(valor(t.custo));
    total.push(valor(t.lucro));
    total.push(margem(t.margem_pct));
    total.push(txt(t.itens_sem_custo > 0 ? brl(t.receita_sem_custo) + " sem custo" : ""));
  } else {
    total.push(txt(""));
  }
  linhas.push(total);
  return linhas;
}

// ── Aba Itens ───────────────────────────────────────────────────────
export function colunasDaAbaItens(consolidado: boolean): string[] {
  var c = ["Data", "Nº"];
  if (consolidado) c.push("Loja");
  return c.concat(["Produto", "Variação", "Qtd", "Receita", "Custo unitário", "Custo", "Lucro", "Margem", "Observação"]);
}

export function linhasDaAbaItens(vendas: VendaDaPlanilha[], consolidado: boolean): Celula[][] {
  var linhas: Celula[][] = [colunasDaAbaItens(consolidado).map(txt)];
  var n = 0, q = 0, receita = 0, custo = 0, lucro = 0, receitaComCusto = 0, receitaSemCusto = 0;
  vendas.forEach(function(v) {
    // Cancelada não entra; troca vem com itens: [].
    if (!contaNoLucro(v) || !v.itens || !v.itens.length) return;
    v.itens.forEach(function(it) {
      n += 1;
      q += Number(it.quantidade) || 0;
      receita += Number(it.receita) || 0;
      if (it.sem_custo) receitaSemCusto += Number(it.receita) || 0;
      else {
        receitaComCusto += Number(it.receita) || 0;
        custo += Number(it.custo) || 0;
        lucro += Number(it.lucro) || 0;
      }
      var l: Celula[] = [txt(dataHoraSP(v.created_at)), inteiro(v.sale_number)];
      if (consolidado) l.push(txt(v.company_name || ""));
      l.push(txt(it.nome || ""));
      l.push(txt(it.variacao || ""));
      l.push(qtd(Number(it.quantidade) || 0));
      l.push(valor(it.receita));
      l.push(valor(it.sem_custo ? null : it.custo_unitario));
      l.push(valor(it.sem_custo ? null : it.custo));
      l.push(valor(it.sem_custo ? null : it.lucro));
      l.push(margem(it.sem_custo ? null : it.margem_pct));
      l.push(txt(it.sem_custo ? "Sem custo" : ""));
      linhas.push(l);
    });
  });
  var total: Celula[] = [txt("Total: " + n.toLocaleString("pt-BR") + (n === 1 ? " item" : " itens"))];
  var antesDaQtd = consolidado ? 5 : 4;
  for (var i = 1; i < antesDaQtd; i++) total.push(txt(""));
  total.push(qtd(Math.round(q * 1000) / 1000));
  total.push(valor(r2(receita)));
  total.push(txt(""));
  total.push(valor(r2(custo)));
  total.push(valor(r2(lucro)));
  total.push(margem(margemDe(r2(lucro), r2(receitaComCusto))));
  total.push(txt(receitaSemCusto > 0 ? brl(receitaSemCusto) + " sem custo" : ""));
  linhas.push(total);
  return linhas;
}

// ── Limite e nome ───────────────────────────────────────────────────
/** null até 5.000; acima, o aviso (tela e arquivo). */
export function avisoDoLimite(totalDoFiltro: number, noArquivo: number): string | null {
  if (!(totalDoFiltro > noArquivo)) return null;
  return "A planilha traz as primeiras " + noArquivo.toLocaleString("pt-BR") + " de " + totalDoFiltro.toLocaleString("pt-BR") +
    " vendas. Para ver todas, aperte o filtro (um período menor, por exemplo).";
}

/**
 * vendas-lucro-2026-12.xlsx (mês), vendas-lucro-2026-12-09.xlsx (um dia),
 * vendas-lucro-2026-12-03-a-2026-12-09.xlsx (faixa), vendas-lucro-ate-2026-12-09.xlsx (tudo).
 * Quem não vê custo: o mesmo, com "vendas-" no lugar de "vendas-lucro-".
 */
export function nomeDaPlanilha(a: {
  period: PeriodKey; mes: MonthAnchor; faixa: { from?: string; to?: string }; hoje: string; podeVerCusto: boolean;
}): string {
  var pre = a.podeVerCusto ? "vendas-lucro-" : "vendas-";
  if (a.period === "month") return pre + a.mes.y + "-" + dois(a.mes.m + 1) + ".xlsx";
  var de = a.faixa.from ? diaSP(a.faixa.from) : null;
  var ate = a.faixa.to ? diaSP(a.faixa.to) : a.hoje;
  if (!de) return pre + "ate-" + ate + ".xlsx";
  return pre + (de === ate ? de : de + "-a-" + ate) + ".xlsx";
}

// ── Livro ───────────────────────────────────────────────────────────
function letra(n: number): string {
  var t = ""; n += 1;
  while (n > 0) { var r = (n - 1) % 26; t = String.fromCharCode(65 + r) + t; n = Math.floor((n - 1) / 26); }
  return t;
}

function folha(XLSX: any, linhas: Celula[][], larguras: number[]): any {
  var ws: any = {};
  var maxC = 0;
  linhas.forEach(function(l, r) {
    l.forEach(function(c, ci) { ws[XLSX.utils.encode_cell({ r: r, c: ci })] = c; });
    if (l.length > maxC) maxC = l.length;
  });
  ws["!ref"] = "A1:" + letra(Math.max(0, maxC - 1)) + Math.max(1, linhas.length);
  ws["!cols"] = larguras.map(function(w) { return { wch: w }; });
  return ws;
}

function larguraDe(col: string): number {
  if (col === "Data") return 17;
  if (col === "Nº" || col === "Qtd") return 7;
  if (col === "Cliente" || col === "Produto" || col === "Loja") return 28;
  if (col === "Observação") return 32;
  return 14;
}

/** Monta o livro (a tela chama XLSX.writeFile(wb, nome)). */
export function montarPlanilhaDeVendas(XLSX: any, a: {
  vendas: VendaDaPlanilha[]; consolidado: boolean; podeVerCusto: boolean; aviso?: string | null;
}): any {
  var o = { consolidado: a.consolidado, podeVerCusto: a.podeVerCusto };
  var lv = linhasDaAbaVendas(a.vendas, o);
  var fimDaTabela = lv.length - 1; // a linha de totais fica fora do filtro automático
  if (a.aviso) { lv.push([]); lv.push([txt("Atenção: " + a.aviso)]); }
  var cols = colunasDaAbaVendas(o);
  var ws = folha(XLSX, lv, cols.map(larguraDe));
  ws["!autofilter"] = { ref: "A1:" + letra(cols.length - 1) + fimDaTabela };
  var wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Vendas");
  if (a.podeVerCusto) {
    var li = linhasDaAbaItens(a.vendas, a.consolidado);
    var ci = colunasDaAbaItens(a.consolidado);
    var wi = folha(XLSX, li, ci.map(larguraDe));
    wi["!autofilter"] = { ref: "A1:" + letra(ci.length - 1) + (li.length - 1) };
    XLSX.utils.book_append_sheet(wb, wi, "Itens");
  }
  return wb;
}
