// ============================================================
// AURA. — Código interno (SKU) do produto novo que entra pela nota
//
// 30/12/2026: na importação do XML do fornecedor, a lojista pode dar a cada
// produto novo o código interno da loja (o "Código interno (SKU)" do
// cadastro), sem voltar ao cadastro depois. O campo é opcional.
//
// Não confundir com o código do fornecedor (cProd da nota), que já é ligado
// ao fornecedor por `supplier_code`. Um nunca preenche o outro.
//
// O servidor grava o código como vier (até 60 letras) e não recusa código
// repetido, nem no POST /products nem no POST /products/stock-receipts.
// Quem confere é a tela: código repetido na própria nota, ou já usado num
// produto da loja, trava o "Dar entrada" com o aviso no próprio campo.
// ============================================================

/** O servidor corta em 60 (stock-receipts: texto(np.sku, 60)). */
export const MAX_CODIGO_INTERNO = 60;

/** Como o campo guarda: sem espaço nas pontas e no máximo 60 letras. Vazio = null. */
export function limparCodigoInterno(v: string | null | undefined): string | null {
  const t = String(v ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_CODIGO_INTERNO).trim();
  return t || null;
}

/** Chave para comparar: "ab-12" e "AB-12" são o mesmo código na prateleira. */
export function chaveDoCodigo(v: string | null | undefined): string | null {
  const t = limparCodigoInterno(v);
  return t ? t.toUpperCase() : null;
}

/** Um produto novo da nota que leva código interno. `id` é de quem chama (linha, modelo, célula). */
export type CodigoDoNovo = { id: string; codigo: string | null | undefined; nome: string };
/** Um produto que a loja já tem. `code` "---" é o "sem código" do useProducts. */
export type ProdutoComCodigo = { name: string; code?: string | null };

/** O aviso de cada produto novo com código repetido (id → texto). Vazio = tudo certo. */
export function conflitosDeCodigo(novos: CodigoDoNovo[], daLoja: ProdutoComCodigo[]): Map<string, string> {
  const out = new Map<string, string>();
  const naLoja = new Map<string, string>();
  for (const p of daLoja || []) {
    const k = p && p.code && p.code !== "---" ? chaveDoCodigo(p.code) : null;
    if (k && !naLoja.has(k)) naLoja.set(k, p.name || "");
  }
  const naNota = new Map<string, CodigoDoNovo[]>();
  for (const n of novos) {
    const k = chaveDoCodigo(n.codigo);
    if (!k) continue;
    const dono = naLoja.get(k);
    if (dono !== undefined) { out.set(n.id, TEXTOS_CODIGO.jaNaLoja(limparCodigoInterno(n.codigo)!, dono)); continue; }
    naNota.set(k, (naNota.get(k) || []).concat(n));
  }
  naNota.forEach((iguais) => {
    if (iguais.length < 2) return;
    iguais.forEach((n, i) => {
      const outro = iguais[i === 0 ? 1 : 0];
      out.set(n.id, TEXTOS_CODIGO.naNota(limparCodigoInterno(n.codigo)!, outro.nome));
    });
  });
  return out;
}

export const TEXTOS_CODIGO = {
  rotulo: "Código interno",
  rotuloDe: (nome: string) => "Código interno de " + nome,
  vazio: "Opcional",
  apoio: "O seu código de prateleira. Não é o código do fornecedor.",
  jaNaLoja: (codigo: string, produto: string) => "O código interno " + codigo + " já está no produto \"" + produto + "\" desta loja. Troque ou apague para dar entrada.",
  naNota: (codigo: string, outro: string) => "O código interno " + codigo + " também está em \"" + outro + "\" nesta nota. Cada produto precisa de um código.",
  trava: (n: number) => n === 1 ? "Um código interno está repetido. Troque ou apague para dar entrada." : n + " códigos internos estão repetidos. Troque ou apague para dar entrada.",
};
