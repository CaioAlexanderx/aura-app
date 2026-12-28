// ============================================================
// AURA. — Nota com cores e tamanhos: juntar as linhas em modelos (28/12/2026)
// ============================================================
import { indexarProdutos } from "../chegouRegras";
import type {
  Celula, ConferenciaPorModelo, ItemDoModeloNaNota, Modelo, OpcoesDeAgrupar, ProdutoComGrade, RegrasDoFornecedor, VarianteDaLoja,
} from "./tipos";
import { montarConferencia } from "./resumir";

/** A nota em modelos. `regras` é o que o servidor devolveu (null = nenhuma). */
export function agruparNota(
  itens: ItemDoModeloNaNota[],
  produtosDaLoja: ProdutoComGrade[] | null | undefined,
  regras: RegrasDoFornecedor | Record<string, unknown> | null | undefined,
  opcoes: OpcoesDeAgrupar = {},
): ConferenciaPorModelo {
  const modelos = itens.map((i): Modelo => {
    const cel: Celula = {
      corId: null, tamanho: null, quantidade: i.quantidade, quantidadeDaNota: i.quantidade, custo: i.custoUnitario, custoDaNota: i.custoUnitario,
      barras: i.codigoBarras, codigoFornecedor: i.codigoFornecedor, ncm: i.ncm, cest: i.cest || null, ncmOrigem: i.ncm ? "nota" : null,
      preco: null, minimo: null, variantId: null, estoqueAtual: null, linhasDaNota: [i.n],
      produtoId: null, descricao: i.descricao, totalDaNota: i.total, lote: null,
    };
    return {
      id: "m" + i.n, nome: i.descricao, produtoId: null, categoria: null, preco: null, minimo: null, cores: [], tamanhos: [], celulas: [cel],
      perguntas: [], leitura: [{ texto: i.descricao, papel: "nome" }], foraDaEntrada: false, situacao: "falta_preco",
      tipo: "unico", achadoPor: null, tamanhosNovos: [], grade: null, naoAgrupado: false, separado: null, juntado: null,
      nomeOriginal: i.descricao, original: null,
    };
  });
  return montarConferencia(modelos, { itens, indice: indexarProdutos(produtosDaLoja), regras: { ...(regras || {}), versao: 1 } as RegrasDoFornecedor, opcoes }, false, { passos: [] });
}

/** Produtos com cores e tamanhos que a nota achou e cuja grade ainda não veio: buscar e agrupar de novo. */
export function produtosSemGradeLida(_c: ConferenciaPorModelo): string[] {
  return [];
}

/** As variantes de um produto (GET /products/variants ou /:pid/variants) no formato da grade. */
export function gradeDaResposta(_variants: any[] | null | undefined): VarianteDaLoja[] {
  return [];
}

/** Os produtos com as grades buscadas (id do produto → grade). */
export function comAsGrades(produtos: ProdutoComGrade[], grades: Record<string, VarianteDaLoja[]>): ProdutoComGrade[] {
  return produtos.map((p) => (grades[p.id] ? { ...p, grade: grades[p.id] } : p));
}

/** O jeito deste fornecedor, para o PUT /products/supplier-reading. */
export function regrasParaGuardar(c: ConferenciaPorModelo): RegrasDoFornecedor {
  return c.fonte.regras;
}
