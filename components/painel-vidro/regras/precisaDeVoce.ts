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
import { rotaDosQueVencem } from "@/components/screens/crediario/links";
import type { FiadosDoDia } from "@/services/creditApi";
import type { ListaDoRepor } from "@/services/reporApi";
import type { NomeDoIcone } from "../tons";

export const LINK_REPOR_ESTOQUE = "/estoque?repor=1";

export type Pendencia = {
  chave: string;
  /** ruim: já passou do dia. atenc: é para hoje. bom: dinheiro para receber. acao: só falta um passo. */
  tom: "ruim" | "atenc" | "bom" | "acao";
  icone: NomeDoIcone;
  titulo: string;
  sub: string;
  /** Dinheiro da linha; null quando a linha não tem valor. */
  valor: number | null;
  rota: string;
  /** Quantas são, para o selo do atalho. */
  n?: number;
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
  /** Fiado que vence amanhã; null = sem o Crediário ou sem resposta. */
  amanha?: FiadosDoDia | null;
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
        chave: "atrasadas" + g.id, tom: "ruim", icone: "alerta",
        titulo: plural(g.itens.length, "conta atrasada", "contas atrasadas"),
        sub: comLoja(uma ? nomeDaConta(g.itens[0]) + ", venceu em " + ddmm(g.itens[0].due_date) : juntarNomes(g.itens.map(nomeDaConta)), g.loja),
        valor: soma(g.itens.map((c) => c.amount)),
        rota: uma ? rotaDaConta(g.itens[0]) : "/financeiro?tab=calendario&ver=atrasadas",
      });
    }
    for (const g of porLoja(cal.contas.filter((c) => aPagar(c) && c.due_date === hoje), p.consolidado)) {
      out.push({
        chave: "hoje" + g.id, tom: "atenc", icone: "prazo",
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
        chave: "parcelas" + g.id, tom: "bom", icone: "entra", n: g.itens.length,
        titulo: plural(g.itens.length, "parcela do crediário vence hoje", "parcelas do crediário vencem hoje"),
        sub: comLoja(juntarNomes(g.itens.map((x) => x.customer_name)), g.loja),
        valor: soma(g.itens.map((x) => x.restante)),
        rota: "/crediario?parcelas=hoje",
      });
    }
  }

  const fiados = (p.amanha?.clientes || []).map((f) => ({ ...f, company_name: f.loja }));
  for (const g of porLoja(fiados, p.consolidado)) {
    out.push({
      chave: "amanha" + g.id, tom: "atenc", icone: "prazo",
      titulo: "Amanhã " + (g.itens.length === 1 ? "vence" : "vencem") + " " + g.itens.length,
      sub: comLoja("Fiado de " + juntarNomes(g.itens.map((f) => f.nome)), g.loja),
      valor: soma(g.itens.map((f) => f.valor)),
      rota: rotaDosQueVencem(p.amanha!.dia, g.id),
    });
  }

  // Só o que ainda falta pedir: "Já pedido" não pede nada de ninguém. "Itens",
  // como no Repor estoque (cada cor e tamanho conta um).
  if (p.minimo && p.minimo.totais.a_pedir > 0) {
    const faltam = p.minimo.grupos.filter((g) => !g.pedido);
    const itens = faltam.flatMap((g) => g.itens.map((i) => ({ company_id: i.loja.company_id, company_name: i.loja.nome, comFornecedor: !!g.fornecedor })));
    for (const g of porLoja(itens, p.consolidado)) {
      const n = p.consolidado ? g.itens.length : p.minimo.totais.a_pedir;
      out.push({
        chave: "minimo" + g.id, tom: "atenc", icone: "caixa", titulo: plural(n, "item no mínimo", "itens no mínimo"),
        // NOVO (fora do mockup): sem fornecedor ligado ainda não há pedido pronto.
        sub: comLoja(g.itens.some((i) => i.comFornecedor) ? "O pedido para o fornecedor está pronto" : "Falta dizer de quem você compra", g.loja),
        valor: null, rota: LINK_REPOR_ESTOQUE,
      });
    }
  }

  if (p.naoFecha) out.push({ chave: "nao-fecha", tom: "atenc", icone: "alerta", valor: null, ...p.naoFecha });

  const notas = p.notas || [];
  if (notas.length === 1) {
    const total = Number(notas[0].total_nfce) || 0;
    out.push({
      chave: "ncm", tom: "acao", icone: "doc", titulo: "1 nota esperando o NCM",
      sub: "Venda " + quandoFoi(notas[0].created_at, hoje) + (total > 0 ? ", " + p.m(reais(total)) : ""),
      valor: null, rota: "/nfe?nota=" + encodeURIComponent(notas[0].id),
    });
  } else if (notas.length > 1) {
    const maisNova = notas.reduce((a, b) => (b.created_at > a.created_at ? b : a));
    out.push({
      chave: "ncm", tom: "acao", icone: "doc", titulo: notas.length + " notas esperando o NCM",
      sub: "A mais nova é " + quandoFoi(maisNova.created_at, hoje), // NOVO (fora do mockup)
      valor: null, rota: "/nfe?nota=" + encodeURIComponent(maisNova.id),
    });
  }
  return out;
}

/** A cor do contador: a do item mais grave. */
export function tomMaisGrave(lista: Pendencia[]): Pendencia["tom"] {
  if (!lista.length) return "bom";
  return lista.some((p) => p.tom === "ruim") ? "ruim" : lista.some((p) => p.tom === "atenc") ? "atenc" : "acao";
}

/** "3 vencem hoje", no atalho "Receber parcela". null sem parcela para hoje. */
export function parcelasDeHoje(lista: Pendencia[] | null): string | null {
  const n = (lista || []).filter((p) => p.chave.startsWith("parcelas")).reduce((a, p) => a + (p.n || 0), 0);
  return n > 0 ? plural(n, "vence hoje", "vencem hoje") : null;
}
