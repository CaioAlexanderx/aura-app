// ============================================================
// AURA. — "Aro 18" no Caixa, no carrinho e na etiqueta (Joias, 29/12/2026)
//
// O tamanho gravado é "18"; sozinho, na frente do nome, não diz o que é. Só
// na frente Joias, um número de anel aparece como "Aro 18". O comprimento é
// gravado com a unidade ("45 cm"), então número sozinho é aro.
//
// SÓ TELA E ETIQUETA. O que vai na venda (product_name_snapshot, e dele o
// nome do item na nota) continua como sempre: nada aqui muda o que se grava.
// ============================================================

/** O maior aro da tabela brasileira. Acima disso ("45", "60") não é aro. */
const MAIOR_ARO = 35;

/** A frente da loja dona do produto. Loja dona que a pessoa não acessa: null. */
export function segmentoDaLoja(
  company: any, availableCompanies: any[] | null | undefined, lojaDonaId?: string | null,
): string | null {
  if (!lojaDonaId || (company && String(company.id) === String(lojaDonaId))) return (company && company.segment) || null;
  const dona = (availableCompanies || []).find((c) => c && String(c.id) === String(lojaDonaId));
  return (dona && dona.segment) || null;
}

export function ehAro(segment: string | null | undefined, tamanho: unknown): boolean {
  if (segment !== "joias") return false;
  const t = String(tamanho == null ? "" : tamanho).trim();
  if (!/^\d{1,2}([.,]5)?$/.test(t)) return false;
  const n = Number(t.replace(",", "."));
  return n > 0 && n <= MAIOR_ARO;
}

/** "18" → "Aro 18" em joias; em qualquer outro caso, o próprio valor. */
export function comAro(segment: string | null | undefined, tamanho: string): string {
  return ehAro(segment, tamanho) ? "Aro " + tamanho.trim() : tamanho;
}

/** "Dourado · 18" → "Dourado · Aro 18". */
export function rotuloComAro(segment: string | null | undefined, rotulo: string): string {
  return segment === "joias" ? rotulo.split(" · ").map((p) => comAro(segment, p)).join(" · ") : rotulo;
}

/** As linhas do carrinho como a tela mostra: "Anel (18)" → "Anel (Aro 18)".
 *  Só a linha de variação (chave "produto__variação"). Fora de joias, a mesma
 *  lista, sem cópia. */
export function itensComAro<T extends { productId: string; name: string }>(segment: string | null | undefined, itens: T[]): T[] {
  if (segment !== "joias") return itens;
  return itens.map((i) => {
    const m = i.productId.includes("__") ? /^([\s\S]*) \(([^()]*)\)$/.exec(i.name) : null;
    const rotulo = m ? rotuloComAro(segment, m[2]) : "";
    return m && rotulo !== m[2] ? { ...i, name: m[1] + " (" + rotulo + ")" } : i;
  });
}
