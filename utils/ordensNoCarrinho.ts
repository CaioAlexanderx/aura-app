// ============================================================
// AURA. — utils/ordensNoCarrinho.ts
//
// 21/12/2026 (QA qa-me-01): ordens de serviço que foram ao carrinho do
// Caixa ("Pôr no carrinho" do carro pronto, "Lançar no carrinho" dos óculos
// sem sinal). Cada ordem guarda as chaves das linhas que lançou; a venda
// manda `service_order_ids` com as ordens que ainda têm alguma linha no
// carrinho, e o servidor grava o vínculo na mesma transação da venda. Assim
// a ordem paga deixa de aparecer para cobrar de novo, e entregar (e
// imprimir) continua opcional na tela final.
//
// Tirou todas as linhas de uma ordem do carrinho: ela não vai na venda.
// ============================================================

/** osId -> chaves (productId do carrinho) das linhas que a ordem lançou. */
export type OrdensNoCarrinho = Record<string, string[]>;

export function registrarOrdem(prev: OrdensNoCarrinho, osId: string, chaves: string[]): OrdensNoCarrinho {
  if (!osId) return prev;
  const juntas = Array.from(new Set([...(prev[osId] || []), ...chaves.filter(Boolean)]));
  return { ...prev, [osId]: juntas };
}

/** Ids das ordens com pelo menos uma linha no carrinho; undefined = nenhuma
 *  (o POST da venda fica exatamente o de antes). */
export function idsDasOrdensNaVenda(
  ordens: OrdensNoCarrinho | null | undefined,
  cart: { productId: string }[],
): string[] | undefined {
  if (!ordens) return undefined;
  const noCarrinho = new Set(cart.map((i) => i.productId));
  const ids = Object.keys(ordens).filter((osId) => (ordens[osId] || []).some((k) => noCarrinho.has(k)));
  return ids.length ? ids : undefined;
}

/** O que voltou do armazenamento do navegador, limpo (venda recuperada). */
export function ordensValidas(v: unknown): OrdensNoCarrinho {
  if (!v || typeof v !== "object" || Array.isArray(v)) return {};
  const out: OrdensNoCarrinho = {};
  for (const [osId, chaves] of Object.entries(v as Record<string, unknown>)) {
    if (!osId || !Array.isArray(chaves)) continue;
    const limpas = chaves.filter((k): k is string => typeof k === "string" && k !== "");
    if (limpas.length) out[osId] = limpas;
  }
  return out;
}
