// ============================================================
// AURA. — Caixa: os produtos da lista que têm este código (01/12/2026)
//
// Loja com numeração própria ("43", "104") no lugar do EAN. Três defeitos no
// Caixa: código de 2 caracteres não bipava, "43" + Enter na busca lançava o
// primeiro resultado parecido (143, 243…) e código gravado em dois produtos
// escolhia um em silêncio. Aqui só a regra de quem tem o código.
// ============================================================

type ComCodigo = { id: string; barcode?: string | null; variant_barcodes?: string[] | null; lojaDonaId?: string | null };

/**
 * Produtos com o código exato, no pai ou numa variante. O mesmo código num
 * produto da loja e num compartilhado de outra loja do grupo: vale o da loja,
 * como no servidor (scanner.js).
 */
export function produtosComCodigo<T extends ComCodigo>(products: T[], code: string, companyId?: string | null): T[] {
  const c = (code || "").trim();
  if (!c) return [];
  const doPai = products.filter((p) => p.barcode === c);
  const daVariante = products.filter((p) => p.barcode !== c && Array.isArray(p.variant_barcodes) && p.variant_barcodes.includes(c));
  const todos = doPai.concat(daVariante).filter((p, i, l) => l.findIndex((x) => x.id === p.id) === i);
  if (todos.length < 2 || !companyId) return todos;
  const daLoja = todos.filter((p) => !p.lojaDonaId || p.lojaDonaId === companyId);
  return daLoja.length ? daLoja : todos;
}
