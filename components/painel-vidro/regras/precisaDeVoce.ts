// ============================================================
// AURA. — "Precisa de você": as pendências do dia numa lista só (28/12/2026)
//
// Cada linha existe só se há o que fazer e abre O item, nunca a tela geral.
// Em "Todas as lojas" as linhas saem por loja, com o nome dela no fim.
//
// Contas: só as que se pagam (o que se recebe segue no calendário, embaixo).
// ============================================================
import type { CalendarioFinanceiro, ContaDoCalendario, ParcelaDoCalendario } from "@/services/calendarioFinanceiroApi";
import { contaPaga, ddmm, nomeDaConta, plural, reais, soma } from "@/components/calendario-financeiro/regras";
import { diaSP } from "@/utils/planilhaDeVendas";
import type { ListaDoRepor } from "@/services/reporApi";

export const LINK_REPOR_ESTOQUE = "/estoque?repor=1";

export type CorDaPendencia = "vermelho" | "ambar" | "verde" | "violeta";
export type Pendencia = {
  chave: string;
  cor: CorDaPendencia;
  titulo: string;
  sub: string;
  /** Dinheiro da linha; null quando a linha não tem valor. */
  valor: number | null;
  rota: string;
};

export type NotaSemNcm = { id: string; total_nfce?: number | string | null; created_at: string };

/** "Ana", "Ana e Bia", "Ana, Bia e mais 3". */
export function juntarNomes(nomes: string[]): string {
  const unicos = nomes.filter((n, i) => !!n && nomes.indexOf(n) === i);
  if (unicos.length <= 1) return unicos[0] || "";
  if (unicos.length === 2) return unicos[0] + " e " + unicos[1];
  if (unicos.length === 3) return unicos[0] + ", " + unicos[1] + " e " + unicos[2];
  return unicos[0] + ", " + unicos[1] + " e mais " + (unicos.length - 2); // NOVO (fora do mockup)
}

type ComLoja = { company_id: string; company_name: string | null };
function porLoja<T extends ComLoja>(itens: T[], consolidado: boolean): { loja: string; id: string; itens: T[] }[] {
  if (!itens.length) return [];
  if (!consolidado) return [{ loja: "", id: "", itens }];
  const grupos: { loja: string; id: string; itens: T[] }[] = [];
  for (const i of itens) {
    const g = grupos.find((x) => x.id === i.company_id);
    if (g) g.itens.push(i); else grupos.push({ loja: i.company_name || "", id: i.company_id, itens: [i] });
  }
  return grupos;
}
const comLoja = (sub: string, loja: string): string => (loja ? (sub ? sub + " · " + loja : loja) : sub);
const rotaDaConta = (c: ContaDoCalendario): string =>
  "/financeiro?tab=calendario&dia=" + c.due_date + "&conta=" + encodeURIComponent(c.id);

function quandoFoi(iso: string, hoje: string): string {
  const dia = diaSP(iso);
  if (dia === hoje) return "de hoje";
  const d = (Date.parse(hoje + "T12:00:00Z") - Date.parse(dia + "T12:00:00Z")) / 86400000;
  return d === 1 ? "de ontem" : "de " + ddmm(dia);
}

export function pendenciasDoDia(p: {
  calendario?: CalendarioFinanceiro | null;
  notas?: NotaSemNcm[] | null;
  /** Estoque que não fecha, já com título e destino; null = nenhum, sem acesso ou sem resposta. */
  naoFecha?: { titulo: string; sub: string; rota: string } | null;
  /** A lista do Repor estoque; null = sem acesso ou sem resposta. */
  minimo?: Pick<ListaDoRepor, "totais" | "grupos"> | null;
  consolidado: boolean;
  /** Vê o Crediário: sem isso, a linha das parcelas não existe. */
  podeCrediario: boolean;
  hoje: string;
  /** Mascara dinheiro com o olho fechado. */
  m: (texto: string) => string;
}): Pendencia[] {
  const out: Pendencia[] = [];
  const cal = p.calendario;
  const hoje = cal?.hoje || p.hoje;

  if (cal) {
    const aPagar = (c: ContaDoCalendario) => c.type === "expense" && !contaPaga(c);
    for (const g of porLoja(cal.atrasadas.contas.filter(aPagar), p.consolidado)) {
      const uma = g.itens.length === 1;
      out.push({
        chave: "atrasadas" + g.id, cor: "vermelho",
        titulo: plural(g.itens.length, "conta atrasada", "contas atrasadas"),
        sub: comLoja(uma ? nomeDaConta(g.itens[0]) + ", venceu em " + ddmm(g.itens[0].due_date) : juntarNomes(g.itens.map(nomeDaConta)), g.loja),
        valor: soma(g.itens.map((c) => c.amount)),
        rota: uma ? rotaDaConta(g.itens[0]) : "/financeiro?tab=calendario&ver=atrasadas",
      });
    }
    for (const g of porLoja(cal.contas.filter((c) => aPagar(c) && c.due_date === hoje), p.consolidado)) {
      out.push({
        chave: "hoje" + g.id, cor: "ambar",
        titulo: plural(g.itens.length, "conta vence hoje", "contas vencem hoje"),
        sub: comLoja(juntarNomes(g.itens.map(nomeDaConta)), g.loja),
        valor: soma(g.itens.map((c) => c.amount)),
        rota: g.itens.length === 1 ? rotaDaConta(g.itens[0]) : "/financeiro?tab=calendario&dia=" + hoje,
      });
    }
    const dia = p.podeCrediario && cal.crediario ? cal.crediario.dias.find((d) => d.data === hoje) : null;
    const parcelas = (dia?.parcelas || []).filter((x: ParcelaDoCalendario) => x.situacao !== "paga" && x.restante > 0);
    for (const g of porLoja(parcelas, p.consolidado)) {
      out.push({
        chave: "parcelas" + g.id, cor: "verde",
        titulo: plural(g.itens.length, "parcela do crediário vence hoje", "parcelas do crediário vencem hoje"),
        sub: comLoja(juntarNomes(g.itens.map((x) => x.customer_name)), g.loja),
        valor: soma(g.itens.map((x) => x.restante)),
        rota: "/crediario?parcelas=hoje",
      });
    }
  }

  // Só o que ainda falta pedir: "Já pedido" não pede nada de ninguém. "Itens",
  // como no Repor estoque (cada cor e tamanho conta um).
  if (p.minimo && p.minimo.totais.a_pedir > 0) {
    const faltam = p.minimo.grupos.filter((g) => !g.pedido);
    const itens = faltam.flatMap((g) => g.itens.map((i) => ({ company_id: i.loja.company_id, company_name: i.loja.nome, comFornecedor: !!g.fornecedor })));
    for (const g of porLoja(itens, p.consolidado)) {
      const n = p.consolidado ? g.itens.length : p.minimo.totais.a_pedir;
      out.push({
        chave: "minimo" + g.id, cor: "ambar", titulo: plural(n, "item no mínimo", "itens no mínimo"),
        // NOVO (fora do mockup): sem fornecedor ligado ainda não há pedido pronto.
        sub: comLoja(g.itens.some((i) => i.comFornecedor) ? "O pedido para o fornecedor está pronto" : "Falta dizer de quem você compra", g.loja),
        valor: null, rota: LINK_REPOR_ESTOQUE,
      });
    }
  }

  if (p.naoFecha) out.push({ chave: "nao-fecha", cor: "ambar", valor: null, ...p.naoFecha });

  const notas = p.notas || [];
  if (notas.length === 1) {
    const total = Number(notas[0].total_nfce) || 0;
    out.push({
      chave: "ncm", cor: "violeta", titulo: "1 nota esperando o NCM",
      sub: "Venda " + quandoFoi(notas[0].created_at, hoje) + (total > 0 ? ", " + p.m(reais(total)) : ""),
      valor: null, rota: "/nfe?nota=" + encodeURIComponent(notas[0].id),
    });
  } else if (notas.length > 1) {
    const maisNova = notas.reduce((a, b) => (b.created_at > a.created_at ? b : a));
    out.push({
      chave: "ncm", cor: "violeta", titulo: notas.length + " notas esperando o NCM",
      sub: "A mais nova é " + quandoFoi(maisNova.created_at, hoje), // NOVO (fora do mockup)
      valor: null, rota: "/nfe?nota=" + encodeURIComponent(maisNova.id),
    });
  }
  return out;
}
