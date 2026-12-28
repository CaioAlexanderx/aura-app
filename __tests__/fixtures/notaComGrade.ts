// Notas e lojas inventadas para os testes de cores e tamanhos.
import type { Celula, ConferenciaPorModelo, ItemDoModeloNaNota, Modelo, ProdutoComGrade, VarianteDaLoja } from "@/components/screens/estoque/chegou/modelos/tipos";

type Linha = string | { d: string; q?: number; c?: number; b?: string | null; f?: string | null; ncm?: string | null; lote?: string };

/** Cada linha com quantidade 2, custo 10 e um código de barras só dela, salvo o que for dito. */
export function nota(linhas: Linha[], ncm: string | null = "61112000"): ItemDoModeloNaNota[] {
  return linhas.map((x, i) => {
    const l = typeof x === "string" ? { d: x } : x;
    const quantidade = l.q ?? 2, custoUnitario = l.c ?? 10;
    return {
      n: i + 1, descricao: l.d, quantidade, custoUnitario, total: Math.round(quantidade * custoUnitario * 100) / 100,
      codigoFornecedor: l.f === undefined ? "F" + (i + 1) : l.f, codigoBarras: l.b === undefined ? String(7890000000000 + i + 1) : l.b,
      ncm: l.ncm === undefined ? ncm : l.ncm, ...(l.lote ? { lote: l.lote } : {}),
    } as ItemDoModeloNaNota;
  });
}

export const variante = (id: string, cor: string | null, tamanho: string | null, mais: Partial<VarianteDaLoja> = {}): VarianteDaLoja => ({
  id, cor, hex: cor ? "#ABCDEF" : null, tamanho, estoque: 3, barras: null, preco: null, minimo: null, ncm: null, cest: null, ncmOrigem: null, ...mais,
});

export const produto = (id: string, name: string, mais: Partial<ProdutoComGrade> = {}): ProdutoComGrade => ({
  id, name, barcode: "", code: "", stock: 4, cost: 5, price: 50, unit: "un", has_variants: false, category: "Roupas", minStock: 0, ...mais,
} as ProdutoComGrade);

export const porNome = (c: ConferenciaPorModelo, nome: string): Modelo => {
  const m = c.modelos.find((x) => x.nome === nome);
  if (!m) throw new Error("sem o modelo " + nome + ": " + c.modelos.map((x) => x.nome).join(" / "));
  return m;
};
/** { "Azul P": 2 } */
export const quadro = (m: Modelo): Record<string, number> =>
  Object.fromEntries(m.celulas.map((x: Celula) => [[m.cores.find((k) => k.id === x.corId)?.nome, x.tamanho].filter(Boolean).join(" "), x.quantidade]));

/** Congela por dentro: qualquer função que mexa no lugar estoura. */
export function congelar<T>(x: T, vistos = new Set<unknown>()): T {
  if (x && typeof x === "object" && !vistos.has(x) && !(x instanceof Map)) {
    vistos.add(x);
    Object.values(x as object).forEach((v) => congelar(v, vistos));
    Object.freeze(x);
  }
  return x;
}
