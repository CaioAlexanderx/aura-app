// ============================================================
// AURA. — Fechamento do mês do MEI (reforma 2027, F1-5, 22/12/2026)
//
// O servidor calcula tudo (GET /companies/:id/mei/fechamento, em centavos
// inteiros); aqui só ficam os textos do mockup aprovado (P1–P9) e a
// formatação. A mesma lista de linhas (linhasDoMes) serve ao cartão e ao
// PDF, para os dois repetirem a mesma ordem.
//
// Sem frase sobre "nota do mês" em lugar nenhum (decisão do dono, 22/12).
// "Sem nota" é só uma linha, na mesma cor neutra do resto.
// ============================================================

export type GrupoComNota = { total: number; vendas: number; mercadoria: number; servico: number };
export type GrupoSemNota = {
  total: number;
  vendas: number;
  pf: { total: number; mercadoria: number; servico: number };
  empresa: number;
};
export type MesDoFechamento = {
  mes: string; // 'AAAA-MM'
  fechado: boolean;
  ate: string; // 'AAAA-MM-DD'
  total: number;
  vendas: number;
  com_nota: GrupoComNota;
  sem_nota: GrupoSemNota;
  para_empresa: { total: number; vendas: number; com_nota: number };
  /** Trocas e devoluções do mês (lançamentos sem venda), em linha própria; pode ser negativa. */
  trocas?: number;
};
export type FechamentoDoAno = {
  e_mei: true;
  ano: number;
  hoje: string;
  meses: MesDoFechamento[];
  no_ano: { total: number; vendas: number; com_nota: number; sem_nota: number; trocas?: number };
};

// ── Textos do mockup (P1–P9) ──────────────────────────────────────────
export var TXT = {
  titulo: "Fechamento do mês", // P1
  subtitulo: "Quanto sua loja vendeu no mês, com nota fiscal e sem nota.", // P2
  // P3
  totalVendido: "Total vendido",
  totalAteHoje: "Total vendido até hoje", // P5
  comNota: "Com nota fiscal",
  semNota: "Sem nota",
  paraPf: "Para pessoa física",
  paraEmpresa: "Para empresa",
  mercadoria: "Mercadoria",
  servico: "Serviço",
  vendasParaEmpresa: "Vendas para empresa",
  jaContadas: "Já contadas nas linhas acima.", // P4
  trocas: "Trocas e devoluções", // linha própria (portão fiscal, 22/12)
  colunaTrocas: "Trocas",
  mesFechado: "Mês fechado", // P5
  mesAMes: "Mês a mês", // P7
  noAno: "No ano",
  colunas: ["Mês", "Total", "Com nota", "Sem nota"],
  rodapeDaLista: "Valores em reais. Os meses que ainda não chegaram não aparecem.",
  comoContamos: "Como contamos",
  // P9, em três parágrafos
  comoContamosTexto: [
    "Contamos as vendas concluídas no mês, pela data da venda. Venda a prazo entra no dia da venda. Venda cancelada fica de fora. Trocas e devoluções aparecem em uma linha à parte, porque não estão ligadas a uma venda.",
    "\"Com nota fiscal\" é a venda ligada a uma nota fiscal autorizada e não cancelada. Se a nota foi rejeitada ou cancelada, a venda fica em \"Sem nota\".",
    "\"Vendas para empresa\" são as que têm CNPJ na venda ou na nota.",
  ],
};

var MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

function cap(s: string): string { return s.charAt(0).toUpperCase() + s.slice(1); }

/** 'AAAA-MM' → índice 1..12 e ano. */
export function partesDoMes(mes: string): { ano: number; mes: number } {
  return { ano: parseInt(String(mes).slice(0, 4), 10), mes: parseInt(String(mes).slice(5, 7), 10) };
}

export function chaveDoMes(ano: number, mes: number): string {
  return ano + "-" + (mes < 10 ? "0" : "") + mes;
}

/** "janeiro" (minúsculo, para "Gerar PDF de janeiro" e "Sem vendas em março."). */
export function nomeDoMes(mes: number): string { return MESES[mes - 1] || ""; }

/** "Janeiro de 2027". */
export function tituloDoMes(ano: number, mes: number): string { return cap(nomeDoMes(mes)) + " de " + ano; }

/** "Janeiro" (lista do ano). */
export function rotuloDoMes(mes: number): string { return cap(nomeDoMes(mes)); }

/** 'AAAA-MM-DD' → "22/02". */
export function diaMes(iso: string): string {
  var s = String(iso || "");
  return s.slice(8, 10) + "/" + s.slice(5, 7);
}

/** P5: "Mês fechado" ou "Até 22/02". */
export function estadoDoMes(m: MesDoFechamento): string {
  return m.fechado ? TXT.mesFechado : "Até " + diaMes(m.ate);
}

/** P6: "Sem vendas em março." */
export function textoSemVendas(mes: number): string { return "Sem vendas em " + nomeDoMes(mes) + "."; }

/** P8: "Gerar PDF de janeiro". */
export function textoDoBotaoPdf(mes: number): string { return "Gerar PDF de " + nomeDoMes(mes); }

/** Mês sem nenhuma venda e sem valor: "Sem vendas em …", sem barra, grupos nem PDF. */
export function mesVazio(m: MesDoFechamento | null | undefined): boolean {
  return !m || (m.vendas === 0 && m.total === 0);
}

/** Centavos → "7.480,00". */
export function valor(cent: number): string {
  var n = Math.round(Number(cent) || 0) / 100;
  return n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** Centavos → "R$ 7.480,00". */
export function reais(cent: number): string {
  var n = Math.round(Number(cent) || 0);
  return (n < 0 ? "-R$ " : "R$ ") + valor(Math.abs(n));
}

export function textoVendas(n: number): string {
  return n + (n === 1 ? " venda" : " vendas");
}

/** "5 vendas · 4 com nota" (P4, linha de baixo). */
export function textoVendasParaEmpresa(m: MesDoFechamento): string {
  return textoVendas(m.para_empresa.vendas) + " · " + m.para_empresa.com_nota + " com nota";
}

/** "92,5%" (uma casa, sem ",0"). */
export function pct(parte: number, total: number): string {
  if (!(total > 0)) return "0%";
  var p = Math.round((parte / total) * 1000) / 10;
  return p.toLocaleString("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: 1 }) + "%";
}

/** Trocas e devoluções do mês (0 se o servidor não mandou). */
export function trocasDe(m: { trocas?: number } | null | undefined): number {
  return m && typeof m.trocas === "number" ? m.trocas : 0;
}

/** Só as vendas (com nota + sem nota), sem as trocas: base da barra e dos percentuais. */
export function totalDasVendas(m: MesDoFechamento): number {
  return m.com_nota.total + m.sem_nota.total;
}

/** Largura da parte "com nota" na barra, 0..100 (sobre as vendas). */
export function larguraComNota(m: MesDoFechamento): number {
  var base = totalDasVendas(m);
  if (!(base > 0)) return 0;
  return Math.max(0, Math.min(100, (m.com_nota.total / base) * 100));
}

export type LinhaDoMes = {
  id: string;
  rotulo: string;
  valor: number; // centavos
  nivel: 0 | 1 | 2; // recuo
  detalhe?: string;
};

/**
 * As linhas do mês, na ordem do cartão (e do PDF):
 * total; com nota (mercadoria, serviço); sem nota (pessoa física com
 * mercadoria e serviço, empresa); trocas e devoluções, só se houver;
 * vendas para empresa (recorte à parte).
 */
export function linhasDoMes(m: MesDoFechamento): LinhaDoMes[] {
  var linhas: LinhaDoMes[] = [
    { id: "total", rotulo: m.fechado ? TXT.totalVendido : TXT.totalAteHoje, valor: m.total, nivel: 0, detalhe: textoVendas(m.vendas) },
    { id: "com", rotulo: TXT.comNota, valor: m.com_nota.total, nivel: 0, detalhe: textoVendas(m.com_nota.vendas) },
    { id: "com-mercadoria", rotulo: TXT.mercadoria, valor: m.com_nota.mercadoria, nivel: 1 },
    { id: "com-servico", rotulo: TXT.servico, valor: m.com_nota.servico, nivel: 1 },
    { id: "sem", rotulo: TXT.semNota, valor: m.sem_nota.total, nivel: 0, detalhe: textoVendas(m.sem_nota.vendas) },
    { id: "sem-pf", rotulo: TXT.paraPf, valor: m.sem_nota.pf.total, nivel: 1 },
    { id: "sem-pf-mercadoria", rotulo: TXT.mercadoria, valor: m.sem_nota.pf.mercadoria, nivel: 2 },
    { id: "sem-pf-servico", rotulo: TXT.servico, valor: m.sem_nota.pf.servico, nivel: 2 },
    { id: "sem-empresa", rotulo: TXT.paraEmpresa, valor: m.sem_nota.empresa, nivel: 1 },
  ];
  if (trocasDe(m) !== 0) linhas.push({ id: "trocas", rotulo: TXT.trocas, valor: trocasDe(m), nivel: 0 });
  linhas.push(
    { id: "empresa", rotulo: TXT.vendasParaEmpresa, valor: m.para_empresa.total, nivel: 0, detalhe: textoVendasParaEmpresa(m) + ". " + TXT.jaContadas },
  );
  return linhas;
}

/** Resposta do servidor → fechamento, ou null (fora do MEI, backend antigo, erro). */
export function fechamentoDoServidor(r: any): FechamentoDoAno | null {
  if (!r || r.e_mei !== true || !Array.isArray(r.meses) || typeof r.hoje !== "string") return null;
  return r as FechamentoDoAno;
}

/** Mês anterior a 'AAAA-MM-DD' (o mês fechado mais recente). */
export function mesAnterior(hoje: string): { ano: number; mes: number } {
  var a = parseInt(hoje.slice(0, 4), 10);
  var m = parseInt(hoje.slice(5, 7), 10);
  return m === 1 ? { ano: a - 1, mes: 12 } : { ano: a, mes: m - 1 };
}
