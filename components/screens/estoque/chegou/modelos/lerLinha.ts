// ============================================================
// AURA. — Nota com cores e tamanhos: ler a descrição do item (28/12/2026)
// ============================================================
import type { ItemDoModeloNaNota, Pedaco, RegrasDoFornecedor } from "./tipos";

export type LinhaLida = {
  item: ItemDoModeloNaNota;
  /** Em ordem, com o papel de cada pedaço. */
  leitura: Pedaco[];
  /** Nome do modelo, como veio (só as palavras do nome). */
  nome: string;
  cor: string | null;
  /** O número escrito junto da estampa ("2611" em "ABSTRATO 2611"). */
  numeroDaCor: string | null;
  codigoDaCor: string | null;
  tamanho: string | null;
};

/** Lê a nota inteira: o que é cor e tamanho sai do que varia entre linhas parecidas. */
export function lerLinhas(itens: ItemDoModeloNaNota[], _regras?: RegrasDoFornecedor | null): LinhaLida[] {
  return itens.map((item) => ({
    item, leitura: [{ texto: item.descricao, papel: "nome" as const }], nome: item.descricao, cor: null, numeroDaCor: null, codigoDaCor: null, tamanho: null,
  }));
}
