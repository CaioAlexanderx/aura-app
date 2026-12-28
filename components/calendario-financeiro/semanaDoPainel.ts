// ============================================================
// AURA. — Cartão "Calendário de contas" do Painel: regras puras (28/12/2026)
//
// A semana, o que cada dia mostra e as linhas do dia escolhido (ou das
// atrasadas). As contas e datas vêm de regras.ts, a mesma régua da aba
// Calendário; aqui fica só o que é do cartão. Mockup: Painel e
// Celular-Painel.
// ============================================================
import type { CalendarioFinanceiro, ContaDoCalendario, DiaDoCrediario, ParcelaDoCalendario } from "@/services/calendarioFinanceiroApi";
import { rotuloDaCategoria } from "@/utils/categoriasFinanceiro";
import {
  contaAtrasada, contaPaga, dataLonga, ddmm, diaDoCrediario, diasEntre, domingoDe, NOMES_DOS_MESES, nomeDaConta, plural,
  semanaDe, soma, somarDias, textoDoAtraso, tomDaConta, tomDoCrediario, valorDoCrediario, type TomDoCalendario,
} from "./regras";

/** Os 7 dias da semana que está `semanas` à frente (ou atrás) da de hoje. */
export function diasDaSemana(hoje: string, semanas: number): string[] {
  return semanaDe(somarDias(domingoDe(hoje), semanas * 7));
}

/** Na semana de hoje, hoje; nas outras, o domingo. */
export function diaInicial(hoje: string, semanas: number): string {
  return semanas === 0 ? hoje : diasDaSemana(hoje, semanas)[0];
}

/** "10 a 16 de janeiro" ou "31 de jan a 6 de fev". */
export function textoDaSemana(dias: string[]): string {
  const [a, b] = [dias[0], dias[6]];
  const dia = (d: string) => Number(d.slice(8, 10));
  const mes = (d: string) => NOMES_DOS_MESES[Number(d.slice(5, 7)) - 1];
  if (a.slice(0, 7) === b.slice(0, 7)) return `${dia(a)} a ${dia(b)} de ${mes(b)}`;
  return `${dia(a)} de ${mes(a).slice(0, 3)} a ${dia(b)} de ${mes(b).slice(0, 3)}`;
}

export type LinhaDoDia = { icone: "alerta" | "sai" | "entra" | "ok"; valor: number | null };
export type CasaDoDia = {
  data: string;
  hoje: boolean;
  /** Computador: até 2 valores, ou "Em dia" (valor null). */
  linhas: LinhaDoDia[];
  /** Celular: um ponto por situação. */
  pontos: TomDoCalendario[];
};

/** O que a casa de um dia mostra na semana. */
export function casaDoDia(dados: CalendarioFinanceiro, data: string): CasaDoDia {
  const contas = dados.contas.filter((c) => c.due_date === data);
  const abertas = contas.filter((c) => !contaPaga(c));
  const vencidas = abertas.filter((c) => contaAtrasada(c, dados.hoje));
  const noPrazo = abertas.filter((c) => !contaAtrasada(c, dados.hoje));
  const valor = (cs: ContaDoCalendario[], tipo: "expense" | "income") => cs.filter((c) => c.type === tipo).map((c) => c.amount);
  const cred = diaDoCrediario(dados, data);
  const credAtrasado = cred ? cred.total_atrasado : 0;
  const credNoPrazo = cred ? soma([cred.total, -credAtrasado]) : 0;

  const atraso = soma([...vencidas.map((c) => c.amount), credAtrasado]);
  const sai = soma(valor(noPrazo, "expense"));
  const entra = soma([...valor(noPrazo, "income"), credNoPrazo]);
  const linhas: LinhaDoDia[] = [];
  if (atraso) linhas.push({ icone: "alerta", valor: atraso });
  if (sai) linhas.push({ icone: "sai", valor: sai });
  if (entra) linhas.push({ icone: "entra", valor: entra });
  const temAlgo = contas.length > 0 || !!cred;
  if (!linhas.length && temAlgo) linhas.push({ icone: "ok", valor: null });

  const pontos: TomDoCalendario[] = [];
  if (vencidas.length || (cred && cred.n_atrasadas > 0)) pontos.push("atraso");
  if (noPrazo.some((c) => c.type === "expense")) pontos.push("pagar");
  if (noPrazo.some((c) => c.type === "income")) pontos.push("receber");
  if (cred && cred.n > cred.n_atrasadas) pontos.push("crediario");
  if (!pontos.length && temAlgo) pontos.push("feito");
  return { data, hoje: data === dados.hoje, linhas: linhas.slice(0, 2), pontos };
}

/** O dia dito por inteiro para quem usa leitor de tela. */
export function rotuloDaCasa(casa: CasaDoDia, valor: (n: number) => string): string {
  const nome = { alerta: "atrasado", sai: "sai", entra: "entra", ok: "em dia" } as const;
  return [
    (casa.hoje ? "Hoje, " : "") + dataLonga(casa.data),
    ...casa.linhas.map((l) => (l.valor === null ? nome[l.icone] : `${nome[l.icone]} ${valor(l.valor)}`)),
  ].join(", ");
}

export type CorDaSituacao = "atraso" | "breve" | "neutro" | "feito";
export type LinhaDoCartao = {
  chave: string;
  tom: TomDoCalendario;
  nome: string;
  /** Computador: "Fornecedores · Recorrente" (no consolidado, começa pela loja). */
  meta: string;
  situacao: string;
  /** Celular: mais curta ("A pagar", "A receber"), com a loja no consolidado. */
  situacaoCurta: string;
  cor: CorDaSituacao;
  valor: number;
  resolvida: boolean;
  rotulo: string;
  acao: "Paguei" | "Recebi" | "Ver parcelas" | null;
  alvo: { tipo: "conta"; conta: ContaDoCalendario } | { tipo: "parcelas"; data: string };
};

const junta = (...partes: (string | null | undefined | false)[]) => partes.filter(Boolean).join(" · ");

function linhaDaConta(c: ContaDoCalendario, hoje: string, consolidado: boolean): LinhaDoCartao {
  const pagar = c.type === "expense";
  const paga = contaPaga(c);
  const d = diasEntre(hoje, c.due_date);
  const nome = nomeDaConta(c);
  const loja = consolidado ? c.company_name : null;
  const situacao = paga ? (pagar ? "Pago" : "Recebido")
    : d === -1 ? "Venceu ontem"
    : d < 0 ? `Venceu ${ddmm(c.due_date)}, há ${-d} dias`
    : d === 0 ? "Vence hoje"
    : d === 1 ? "Vence amanhã"
    : `Vence ${ddmm(c.due_date)}`;
  return {
    chave: "c-" + c.id, tom: tomDaConta(c, hoje), nome,
    meta: junta(loja, c.category && rotuloDaCategoria(c.category), !!c.recurrence_type && "Recorrente"),
    situacao,
    situacaoCurta: junta(!paga && d > 0 ? (pagar ? "A pagar" : "A receber") : situacao, loja),
    cor: paga ? "feito" : d < 0 ? "atraso" : d <= 1 ? "breve" : "neutro",
    valor: c.amount, resolvida: paga, rotulo: "Abrir " + nome,
    // Lançamento que nasceu de um pedido muda só pelo pedido: abre, não baixa.
    acao: paga || consolidado || !c.editavel ? null : pagar ? "Paguei" : "Recebi",
    alvo: { tipo: "conta", conta: c },
  };
}

function lojasDasParcelas(parcelas: ParcelaDoCalendario[]): string | null {
  const nomes = Array.from(new Set(parcelas.map((p) => p.company_name).filter(Boolean))) as string[];
  return nomes.length > 1 ? nomes.length + " lojas" : nomes[0] || null;
}

function linhaDoCrediario(d: DiaDoCrediario, hoje: string, consolidado: boolean): LinhaDoCartao {
  const aberto = d.n > 0;
  const uma = d.n === 1;
  const tom = tomDoCrediario(d);
  const dias = diasEntre(hoje, d.data);
  const loja = consolidado ? lojasDasParcelas(d.parcelas) : null;
  const dia = ddmm(d.data);
  const situacao = !aberto ? "Recebido"
    : tom === "atraso" ? `${uma ? "Atrasada" : "Atrasadas"} desde ${dia}`
    : dias < 0 ? `${uma ? "Venceu" : "Venceram"} ${dia}`
    : dias === 0 ? `${uma ? "Vence" : "Vencem"} hoje`
    : `${uma ? "Vence" : "Vencem"} ${dia}`;
  return {
    chave: "p-" + d.data, tom,
    nome: "Crediário · " + (aberto ? plural(d.n, "parcela", "parcelas") : plural(d.n_pagas, "recebida", "recebidas")),
    meta: junta(loja, !aberto ? "Tudo recebido" : d.n_pagas > 0 ? plural(d.n_pagas, "já recebida", "já recebidas") : "A receber"),
    situacao,
    situacaoCurta: junta(aberto && dias > 0 ? "A receber" : situacao, loja),
    cor: !aberto ? "feito" : tom === "atraso" ? "atraso" : dias <= 0 ? "breve" : "neutro",
    valor: aberto ? d.total : valorDoCrediario(d), resolvida: !aberto,
    rotulo: "Abrir as parcelas de " + dia, acao: "Ver parcelas", alvo: { tipo: "parcelas", data: d.data },
  };
}

/** Em aberto, crediário e, por fim, as já pagas. */
export function linhasDoDia(dados: CalendarioFinanceiro, data: string, consolidado: boolean): LinhaDoCartao[] {
  const contas = dados.contas.filter((c) => c.due_date === data);
  const cred = diaDoCrediario(dados, data);
  const linha = (c: ContaDoCalendario) => linhaDaConta(c, dados.hoje, consolidado);
  return [
    ...contas.filter((c) => !contaPaga(c)).map(linha),
    ...(cred ? [linhaDoCrediario(cred, dados.hoje, consolidado)] : []),
    ...contas.filter(contaPaga).map(linha),
  ];
}

/** Tudo que está atrasado, de qualquer data; as parcelas entram juntas por dia. */
export function linhasAtrasadas(dados: CalendarioFinanceiro, consolidado: boolean): LinhaDoCartao[] {
  const parcelas = dados.crediario ? dados.atrasadas.parcelas : [];
  const porDia = new Map<string, ParcelaDoCalendario[]>();
  for (const p of parcelas) porDia.set(p.due_date, [...(porDia.get(p.due_date) || []), p]);
  const dias = Array.from(porDia.keys()).sort();
  return [
    ...dados.atrasadas.contas.map((c) => linhaDaConta(c, dados.hoje, consolidado)),
    ...dias.map((data) => {
      const ps = porDia.get(data)!;
      const total = soma(ps.map((p) => p.restante));
      return linhaDoCrediario({ data, n: ps.length, total, n_atrasadas: ps.length, total_atrasado: total, n_pagas: 0, parcelas: ps }, dados.hoje, consolidado);
    }),
  ];
}

/** "1 conta e 2 parcelas atrasadas"; null sem atraso. */
export function textoDaFaixa(dados: CalendarioFinanceiro): string | null {
  const contas = dados.atrasadas.n_contas;
  const parcelas = dados.crediario ? dados.atrasadas.n_parcelas : 0;
  if (contas + parcelas === 0) return null;
  return textoDoAtraso(contas, parcelas) + (contas + parcelas > 1 ? " atrasadas" : " atrasada");
}

/** O link do rodapé: o mesmo dia, ou as atrasadas, na aba Calendário. */
export function rotaNoCalendario(dia: string, atrasadas: boolean): string {
  return "/financeiro?tab=calendario" + (atrasadas ? "&ver=atrasadas" : "&dia=" + dia);
}
