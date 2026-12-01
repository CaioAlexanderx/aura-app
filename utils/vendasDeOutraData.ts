// ============================================================
// AURA. — Vendas com outra data no fechamento de caixa (01/12/2026)
//
// A venda lançada hoje com data anterior entra no caixa aberto e, na DRE e em
// Vendas, no dia da venda. Os dois critérios estão certos; sem dizer isso, o
// fechamento e a DRE do dia parecem divergir. Aqui só a frase: o valor por
// dia vem do backend (vendas_outras_datas) e nenhum total muda.
// ============================================================
import type { CaixaVendasDeOutraData } from "@/services/caixaApi";

function emReais(v: number): string {
  return "R$ " + v.toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

/** "2026-11-25" → "25/11", sem passar por Date (fuso). */
function diaMes(data: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(data || ""));
  return m ? m[3] + "/" + m[2] : "";
}

/** Uma frase por dia. Lista vazia: nada a mostrar (o caso comum). */
export function frasesDasVendasDeOutraData(itens?: CaixaVendasDeOutraData[] | null): string[] {
  if (!Array.isArray(itens)) return [];
  return itens
    .map((i) => ({ dia: diaMes(i?.data), total: Number(i?.total), n: Number(i?.quantidade) }))
    .filter((i) => i.dia && isFinite(i.total) && i.total > 0)
    .map((i) =>
      "Inclui " + emReais(i.total) + " de " + (i.n > 1 ? i.n + " vendas" : "venda") + " com data de " + i.dia +
      ". Na DRE e em Vendas, esse valor aparece em " + i.dia + ".");
}
