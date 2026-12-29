// ============================================================
// Valor do estoque — a custo e a preço de venda (28/09/2026)
//
// O card "Valor em estoque" somava só estoque × custo. Loja que cadastrou
// sem custo (Qbonita: 54 de 55 produtos com custo zero, carga de 25/09) via
// R$ 250 num estoque que vale R$ 20.785 na etiqueta — e achava que o sistema
// não estava somando. O valor a custo continua sendo o principal (é o que a
// contabilidade usa), mas a tela passa a mostrar também o valor de venda e
// quantos produtos com peças estão sem custo, que é o que explica a diferença.
// ============================================================

import { computeMargin } from "@/utils/productMargin";

/**
 * 29/12/2026 (qa-pf-03): o produto com variações vale a soma de cada uma,
 * com o custo, o preço e a quantidade dela. O servidor faz a conta no GET
 * /products; o tester (não vende) entra no custo e fica fora da venda, do
 * "sem custo" e da margem.
 */
export type ValorDasVariacoes = { custo: number; venda: number; semCusto: boolean; margem: number | null };

/** null: produto sem variações, servidor antigo, sem internet ou sem ver custo. Vale a conta do produto. */
export function lerValorDasVariacoes(p: any): ValorDasVariacoes | null {
  if (!p || !p.has_variants || p.variants_cost_value == null || p.variants_sale_value == null) return null;
  const margem = p.variants_margin_pct == null ? null : Number(p.variants_margin_pct);
  return {
    custo: Number(p.variants_cost_value) || 0,
    venda: Number(p.variants_sale_value) || 0,
    semCusto: p.variants_missing_cost === true,
    margem: margem !== null && Number.isFinite(margem) ? margem : null,
  };
}

type ItemDeEstoque = {
  stock: number; cost: number; price: number; unit?: string; valorDasVariacoes?: ValorDasVariacoes | null;
  kitModo?: "na_hora" | "pronto";
};

/**
 * 29/12/2026: no kit montado na hora, o estoque da lista é o "Dá para
 * montar"; as peças são dos itens dele, que já contam. O kit pronto tem
 * estoque próprio e conta como produto.
 */
export function pecasEmEstoque(p: { stock: number; kitModo?: "na_hora" | "pronto" }): number {
  return p.kitModo === "na_hora" ? 0 : p.stock;
}

/** A margem da lista do Estoque: a das variações, ou preço e custo do produto. */
export function margemDoItem(p: { price: number; cost: number; valorDasVariacoes?: ValorDasVariacoes | null }): number | null {
  return p.valorDasVariacoes ? p.valorDasVariacoes.margem : computeMargin(p.price, p.cost);
}

export type ResumoValorEstoque = {
  /** Σ estoque × custo — o "valor em estoque" contábil. */
  custo: number;
  /** Σ estoque × preço de venda. */
  venda: number;
  /** Produtos com peças em estoque e custo zerado (ficam fora do valor a custo). */
  semCusto: number;
};

export function resumoValorEstoque(produtos: ItemDeEstoque[]): ResumoValorEstoque {
  let custo = 0, venda = 0, semCusto = 0;
  for (const p of produtos) {
    if (p.unit === "srv") continue;
    const v = p.valorDasVariacoes;
    if (v) {
      custo += v.custo;
      venda += v.venda;
      if (v.semCusto) semCusto++;
      continue;
    }
    const qtd = Math.max(0, pecasEmEstoque(p));
    if (!qtd) continue;
    custo += qtd * (p.cost || 0);
    venda += qtd * (p.price || 0);
    if (!(p.cost > 0)) semCusto++;
  }
  return { custo, venda, semCusto };
}

/** Linha de apoio do card: valor de venda e, se houver, o aviso do custo. */
export function legendaValorEstoque(r: ResumoValorEstoque, fmt: (n: number) => string): string {
  const venda = fmt(r.venda) + " a preço de venda";
  if (!r.semCusto) return venda;
  return venda + " · " + r.semCusto + (r.semCusto === 1 ? " produto sem custo" : " produtos sem custo");
}
