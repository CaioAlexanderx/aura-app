// ============================================================
// AURA. — Calendário do Financeiro: regras puras (28/12/2026)
//
// Datas são sempre "AAAA-MM-DD" e a conta é feita em UTC sobre os pedaços da
// data, sem passar pelo fuso do aparelho. "Hoje" vem do servidor (São Paulo).
// Conta em aberto atrasa pelo vencimento; parcela atrasa pela `situacao` que o
// servidor manda (o crediário tem carência própria).
// ============================================================
import type { CalendarioFinanceiro, ContaDoCalendario, DiaDoCrediario, ParcelaDoCalendario } from "@/services/calendarioFinanceiroApi";

export const MOD_CALENDARIO = "financeiro.calendario";

export type FiltroDoCalendario = "tudo" | "pagar" | "receber" | "crediario";
export type TomDoCalendario = "pagar" | "receber" | "crediario" | "atraso" | "feito";
export type TomDoSelo = "atraso" | "breve" | "neutro" | "feito";

export const DIAS_DA_SEMANA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
export const DIAS_CURTOS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
export const NOMES_DOS_MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

// ── Datas ───────────────────────────────────────────────────
function utc(iso: string): number {
  return Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));
}
function deUtc(ms: number): string { return new Date(ms).toISOString().slice(0, 10); }

export function dataValida(v: any): v is string {
  return typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(utc(v)) && deUtc(utc(v)) === v;
}
export function somarDias(iso: string, n: number): string { return deUtc(utc(iso) + n * 86400000); }
/** Dias de `de` até `ate` (negativo quando `ate` já passou). */
export function diasEntre(de: string, ate: string): number { return Math.round((utc(ate) - utc(de)) / 86400000); }
/** 0 = domingo. */
export function diaDaSemana(iso: string): number { return new Date(utc(iso)).getUTCDay(); }
export function domingoDe(iso: string): string { return somarDias(iso, -diaDaSemana(iso)); }
/** Os 7 dias da semana de `iso`, começando no domingo. */
export function semanaDe(iso: string): string[] {
  const d = domingoDe(iso);
  return [0, 1, 2, 3, 4, 5, 6].map((i) => somarDias(d, i));
}
export function hojeEmSaoPaulo(agora?: Date): string {
  return (agora || new Date()).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
}
export function mesDe(iso: string): string { return iso.slice(0, 7); }
/** As 42 casas (6 semanas) do mês "AAAA-MM", a partir do domingo. */
export function gradeDoMes(mes: string): string[] {
  const inicio = domingoDe(mes + "-01");
  return Array.from({ length: 42 }, (_, i) => somarDias(inicio, i));
}
/** O que pedir ao servidor para desenhar o mês: as 42 casas da grade. */
export function periodoDaGrade(mes: string): { start: string; end: string } {
  const g = gradeDoMes(mes);
  return { start: g[0], end: g[41] };
}

// ── Textos ──────────────────────────────────────────────────
export function ddmm(iso: string): string { return iso.slice(8, 10) + "/" + iso.slice(5, 7); }
export function ddmmaaaa(iso: string): string { return ddmm(iso) + "/" + iso.slice(0, 4); }
export function diaEMes(iso: string): string { return Number(iso.slice(8, 10)) + " de " + NOMES_DOS_MESES[Number(iso.slice(5, 7)) - 1]; }
/** "terça, 12 de janeiro" */
export function dataLonga(iso: string): string { return DIAS_DA_SEMANA[diaDaSemana(iso)] + ", " + diaEMes(iso); }
export function plural(n: number, um: string, varios: string): string { return n + " " + (n === 1 ? um : varios); }
/** "1.234,56" (sem R$). */
export function dinheiro(n: number): string {
  const v = Math.round((n || 0) * 100) / 100;
  const [i, d] = Math.abs(v).toFixed(2).split(".");
  return (v < 0 ? "-" : "") + i.replace(/\B(?=(\d{3})+(?!\d))/g, ".") + "," + d;
}
export function reais(n: number): string { return "R$ " + dinheiro(n); }

// ── Contas ──────────────────────────────────────────────────
export function contaPaga(c: ContaDoCalendario): boolean { return c.status === "confirmed"; }
export function contaAtrasada(c: ContaDoCalendario, hoje: string): boolean { return !contaPaga(c) && c.due_date < hoje; }
export function tomDaConta(c: ContaDoCalendario, hoje: string): TomDoCalendario {
  if (contaPaga(c)) return "feito";
  if (contaAtrasada(c, hoje)) return "atraso";
  return c.type === "expense" ? "pagar" : "receber";
}
export function nomeDaConta(c: ContaDoCalendario): string {
  return c.description.trim() || (c.type === "expense" ? "Conta a pagar" : "Conta a receber");
}
/** "Venceu ontem", "Vence hoje", "Vence em 3 dias", "Vence 20/01", "Pago". */
export function seloDaConta(c: ContaDoCalendario, hoje: string): { texto: string; tom: TomDoSelo } {
  if (contaPaga(c)) return { texto: c.type === "expense" ? "Pago" : "Recebido", tom: "feito" };
  const d = diasEntre(hoje, c.due_date);
  if (d === -1) return { texto: "Venceu ontem", tom: "atraso" };
  if (d < 0) return { texto: "Venceu há " + -d + " dias", tom: "atraso" };
  if (d === 0) return { texto: "Vence hoje", tom: "breve" };
  if (d === 1) return { texto: "Vence amanhã", tom: "breve" };
  if (d <= 3) return { texto: "Vence em " + d + " dias", tom: "breve" };
  return { texto: "Vence " + ddmm(c.due_date), tom: "neutro" };
}

// ── Crediário ───────────────────────────────────────────────
export function diaDoCrediario(dados: CalendarioFinanceiro | undefined, data: string): DiaDoCrediario | null {
  const d = dados?.crediario?.dias.find((x) => x.data === data);
  return d && (d.n > 0 || d.n_pagas > 0) ? d : null;
}
export function tomDoCrediario(d: DiaDoCrediario): TomDoCalendario {
  if (d.n === 0) return "feito";
  return d.n_atrasadas > 0 ? "atraso" : "crediario";
}
/** "11 parcelas", "2 atrasadas", "4 recebidas". */
export function rotuloDoCrediario(d: DiaDoCrediario): string {
  if (d.n === 0) return plural(d.n_pagas, "recebida", "recebidas");
  if (d.n_atrasadas > 0) return plural(d.n_atrasadas, "atrasada", "atrasadas");
  return plural(d.n, "parcela", "parcelas");
}
/** O valor que acompanha o rótulo: o que falta, ou o que já entrou. */
export function valorDoCrediario(d: DiaDoCrediario): number {
  if (d.n > 0) return d.n_atrasadas > 0 ? d.total_atrasado || d.total : d.total;
  return soma(d.parcelas.map((p) => p.valor));
}
export function situacaoDaParcela(p: ParcelaDoCalendario, hoje: string): { texto: string; tom: TomDoSelo } {
  if (p.situacao === "paga") return { texto: "Recebida", tom: "feito" };
  const d = diasEntre(hoje, p.due_date);
  if (p.situacao === "atrasada") return { texto: "Atrasada há " + plural(Math.max(1, -d), "dia", "dias"), tom: "atraso" };
  if (d < 0) return { texto: "Venceu " + ddmm(p.due_date), tom: "breve" };
  if (d === 0) return { texto: "Vence hoje", tom: "breve" };
  return { texto: "Vence " + ddmm(p.due_date), tom: "neutro" };
}

// ── O dia ───────────────────────────────────────────────────
export type ItemDoDia =
  | { tipo: "conta"; chave: string; tom: TomDoCalendario; nome: string; valor: number; conta: ContaDoCalendario; loja: string | null; rotulo: string }
  | { tipo: "crediario"; chave: string; tom: TomDoCalendario; nome: string; valor: number; dia: DiaDoCrediario; loja: null; rotulo: string };

function itemDaConta(c: ContaDoCalendario, hoje: string): ItemDoDia {
  const nome = nomeDaConta(c);
  return {
    tipo: "conta", chave: "c-" + c.id, tom: tomDaConta(c, hoje), nome, valor: c.amount, conta: c, loja: c.company_name,
    rotulo: (c.type === "expense" ? "Conta a pagar: " : "Conta a receber: ") + nome,
  };
}

/** Na ordem da tela: atrasadas, em aberto, crediário e, por fim, as já pagas. */
export function itensDoDia(dados: CalendarioFinanceiro | undefined, data: string, filtro: FiltroDoCalendario = "tudo"): ItemDoDia[] {
  if (!dados) return [];
  const contas = dados.contas.filter((c) => c.due_date === data &&
    (filtro === "tudo" || (filtro === "pagar" && c.type === "expense") || (filtro === "receber" && c.type === "income")));
  const doTom = (f: (c: ContaDoCalendario) => boolean) => contas.filter(f).map((c) => itemDaConta(c, dados.hoje));
  const cred = filtro === "tudo" || filtro === "crediario" ? diaDoCrediario(dados, data) : null;
  const doCred: ItemDoDia[] = cred
    ? [{ tipo: "crediario", chave: "p-" + data, tom: tomDoCrediario(cred), nome: rotuloDoCrediario(cred), valor: valorDoCrediario(cred), dia: cred, loja: null, rotulo: "Crediário: " + rotuloDoCrediario(cred) }]
    : [];
  return [
    ...doTom((c) => contaAtrasada(c, dados.hoje)),
    ...doTom((c) => !contaPaga(c) && !contaAtrasada(c, dados.hoje)),
    ...doCred,
    ...doTom(contaPaga),
  ];
}

/** Até 3 linhas por dia; com mais, 2 e "+N mais". */
export function cortarDia<T>(itens: T[]): { visiveis: T[]; resto: number } {
  return itens.length > 3 ? { visiveis: itens.slice(0, 2), resto: itens.length - 2 } : { visiveis: itens, resto: 0 };
}

export function soma(ns: number[]): number { return Math.round(ns.reduce((a, n) => a + (n || 0), 0) * 100) / 100; }

/** O que ainda sai e o que ainda entra num dia. */
export function totaisDoDia(dados: CalendarioFinanceiro | undefined, data: string, filtro: FiltroDoCalendario = "tudo"): { sai: number; entra: number } {
  const itens = itensDoDia(dados, data, filtro);
  const abertas = itens.flatMap((i) => (i.tipo === "conta" && !contaPaga(i.conta) ? [i.conta] : []));
  const cred = itens.find((i) => i.tipo === "crediario");
  return {
    sai: soma(abertas.filter((c) => c.type === "expense").map((c) => c.amount)),
    entra: soma(abertas.filter((c) => c.type === "income").map((c) => c.amount).concat(cred && cred.tipo === "crediario" ? [cred.dia.total] : [])),
  };
}

// ── O mês ───────────────────────────────────────────────────
export type ResumoDoMes = {
  pagar: number; nPagar: number; pago: number;
  receber: number; nReceber: number; crediario: number;
  atrasado: number; nContasAtrasadas: number; nParcelasAtrasadas: number;
  /** A receber menos a pagar, só do mês. */
  previsao: number;
};

/** Os números do topo. O atrasado é de qualquer data; o resto é só do mês. */
export function resumoDoMes(dados: CalendarioFinanceiro, mes: string): ResumoDoMes {
  const doMes = dados.contas.filter((c) => mesDe(c.due_date) === mes);
  const pagar = doMes.filter((c) => c.type === "expense" && !contaPaga(c));
  const pago = doMes.filter((c) => c.type === "expense" && contaPaga(c));
  const receber = doMes.filter((c) => c.type === "income" && !contaPaga(c));
  const cred = soma((dados.crediario?.dias || []).filter((d) => mesDe(d.data) === mes).map((d) => d.total));
  const sai = soma(pagar.map((c) => c.amount));
  const entra = soma([...receber.map((c) => c.amount), cred]);
  return {
    pagar: sai, nPagar: pagar.length, pago: soma(pago.map((c) => c.amount)),
    receber: entra, nReceber: receber.length, crediario: cred,
    atrasado: dados.atrasadas.total, nContasAtrasadas: dados.atrasadas.n_contas, nParcelasAtrasadas: dados.atrasadas.n_parcelas,
    previsao: soma([entra, -sai]),
  };
}

/** "1 conta e 2 parcelas"; vazio vira "Nada atrasado". */
export function textoDoAtraso(nContas: number, nParcelas: number): string {
  const p = [];
  if (nContas) p.push(plural(nContas, "conta", "contas"));
  if (nParcelas) p.push(plural(nParcelas, "parcela", "parcelas"));
  return p.length ? p.join(" e ") : "Nada atrasado";
}

/** Acha a conta no período ou entre as atrasadas (que podem ser de outro mês). */
export function acharConta(dados: CalendarioFinanceiro | undefined, id: string | null | undefined): ContaDoCalendario | null {
  if (!dados || !id) return null;
  return dados.contas.find((c) => c.id === id) || dados.atrasadas.contas.find((c) => c.id === id) || null;
}

/** As parcelas de um dia; se ele está fora do período, as atrasadas daquele dia. */
export function parcelasDoDia(dados: CalendarioFinanceiro | undefined, data: string): ParcelaDoCalendario[] {
  if (!dados || !dados.crediario) return [];
  const d = dados.crediario.dias.find((x) => x.data === data);
  const ps = d ? d.parcelas : dados.atrasadas.parcelas.filter((p) => p.due_date === data);
  const peso = { atrasada: 0, aberta: 1, paga: 2 } as const;
  return [...ps].sort((a, b) => peso[a.situacao] - peso[b.situacao]);
}

/** A conta mudada na tela antes de o servidor responder (a releitura confirma). */
export function mudarConta(dados: CalendarioFinanceiro, id: string, muda: Partial<ContaDoCalendario>): CalendarioFinanceiro {
  if (!dados.contas.some((c) => c.id === id)) return dados;
  return {
    ...dados,
    contas: dados.contas.map((c) => {
      if (c.id !== id) return c;
      const nova = { ...c, ...muda };
      return { ...nova, atrasada: contaAtrasada(nova, dados.hoje) };
    }),
  };
}

/** Tudo que está atrasado, do mais antigo para o mais novo; parcelas juntas por dia. */
export function itensAtrasados(dados: CalendarioFinanceiro | undefined): { data: string; item: ItemDoDia }[] {
  if (!dados) return [];
  const contas = dados.atrasadas.contas.map((c) => ({ data: c.due_date, item: itemDaConta(c, dados.hoje) }));
  const dias = dados.crediario ? Array.from(new Set(dados.atrasadas.parcelas.map((p) => p.due_date))) : [];
  const parcelas = dias.map((data) => {
    const ps = dados.atrasadas.parcelas.filter((p) => p.due_date === data);
    const total = soma(ps.map((p) => p.restante));
    const dia: DiaDoCrediario = { data, n: ps.length, total, n_atrasadas: ps.length, total_atrasado: total, n_pagas: 0, parcelas: ps };
    const nome = rotuloDoCrediario(dia);
    return { data, item: { tipo: "crediario" as const, chave: "p-" + data, tom: "atraso" as const, nome, valor: total, dia, loja: null, rotulo: "Crediário: " + nome } };
  });
  return [...contas, ...parcelas].sort((a, b) => (a.data < b.data ? -1 : a.data > b.data ? 1 : 0));
}

/** "2027-01" + 1 = "2027-02". */
export function somarMeses(mes: string, n: number): string {
  const t = Number(mes.slice(0, 4)) * 12 + Number(mes.slice(5, 7)) - 1 + n;
  return Math.floor(t / 12) + "-" + String((t % 12) + 1).padStart(2, "0");
}
/** "Janeiro" */
export function nomeDoMes(mes: string): string {
  const n = NOMES_DOS_MESES[Number(mes.slice(5, 7)) - 1];
  return n.charAt(0).toUpperCase() + n.slice(1);
}
