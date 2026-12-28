// ============================================================
// AURA. — Crediário: links que chegam do Calendário do Financeiro
// (28/12/2026)
//
//   /crediario?vencimento=2027-01-15         → carteira só com quem tem
//                                              parcela a receber naquele dia
//   /crediario?cliente=<id>&parcela=<iid>    → a ficha, naquela parcela
//
// A carteira (/credit/balances) só traz a PRÓXIMA data de cada cliente, então
// quem vence no dia sai da rota do calendário (parcelas por vencimento).
// Funções puras; datas como texto AAAA-MM-DD, sem passar por new Date().
// ============================================================
import { clienteDaRota } from "@/utils/creditoOutraLoja";

type Param = string | string[] | null | undefined;

/** O que a rota do calendário manda de cada parcela (só o que se usa aqui). */
export type ParcelaDoVencimento = {
  id: string;
  customer_id: string;
  numero: number | null;
  de: number | null;
  restante: number;
  situacao: string;
};

export type ClienteDoVencimento = { n: number; total: number; parcelaId: string; numero: number | null; de: number | null };

/** Lê o ?vencimento=; só aceita uma data que existe no calendário. */
export function vencimentoDaRota(param: Param): string | null {
  const v = String((Array.isArray(param) ? param[0] : param) || "").trim();
  const partes = v.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!partes) return null;
  const [ano, mes, dia] = [Number(partes[1]), Number(partes[2]), Number(partes[3])];
  if (ano < 1900 || mes < 1 || mes > 12 || dia < 1) return null;
  const ultimo = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
  return dia <= ultimo ? v : null;
}

/** A parcela do link vale só junto da cliente dela. */
export function parcelaDaRota(cliente: Param, parcela: Param): string | null {
  return clienteDaRota(cliente) ? clienteDaRota(parcela) : null;
}

/** Quem ainda tem parcela a receber naquele vencimento (as pagas ficam fora). */
export function clientesDoVencimento(
  parcelas: readonly ParcelaDoVencimento[] | null | undefined,
): Map<string, ClienteDoVencimento> {
  const mapa = new Map<string, ClienteDoVencimento>();
  for (const p of parcelas || []) {
    if (p.situacao === "paga") continue;
    const ja = mapa.get(p.customer_id);
    if (ja) { ja.n += 1; ja.total += Number(p.restante) || 0; continue; }
    mapa.set(p.customer_id, { n: 1, total: Number(p.restante) || 0, parcelaId: p.id, numero: p.numero, de: p.de });
  }
  return mapa;
}

/** "Parcela 1 de 3 · R$ 200,00" ou "2 parcelas · R$ 300,00" (valor já formatado). */
export function detalheDoVencimento(c: ClienteDoVencimento, valor: string): string {
  if (c.n > 1) return `${c.n} parcelas · ${valor}`;
  return `${c.numero && c.de ? `Parcela ${c.numero} de ${c.de}` : "1 parcela"} · ${valor}`;
}
