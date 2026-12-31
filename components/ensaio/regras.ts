// ============================================================
// AURA. — Venda de ensaio: o que diz e o que mostra (31/12/2026)
//
// A loja nova vende de mentira, do começo ao fim, antes de ter cliente no
// balcão. Nada aqui grava: nem no servidor, nem no aparelho.
// ============================================================
export const MOD_ENSAIO = "caixa.ensaio";
export const ROTA_ENSAIO = "/pdv/ensaio";

export const PRECO_DO_EXEMPLO = 59.9;

export type FormaDoEnsaio = "dinheiro" | "pix" | "debito" | "credito";
/** Na ordem do Caixa, com os mesmos ícones. O Pix daqui não gera código. */
export const FORMAS: { chave: FormaDoEnsaio; nome: string; icone: string }[] = [
  { chave: "dinheiro", nome: "Dinheiro", icone: "wallet" },
  { chave: "pix", nome: "Pix", icone: "dollar" },
  { chave: "debito", nome: "Débito", icone: "trending_up" },
  { chave: "credito", nome: "Crédito", icone: "receipt" },
];
export const nomeDaForma = (f: FormaDoEnsaio): string => FORMAS.find((x) => x.chave === f)!.nome;

export type PassoDoEnsaio = "peca" | "pagamento" | "concluir" | "fim";

/** Loja de roupa fala em peça; as outras, em produto. */
export function textosDoEnsaio(moda: boolean) {
  return {
    faixa: "Venda de ensaio. Não entra nos seus números.",
    item: moda ? "Blusa de exemplo" : "Produto de exemplo",
    guia: {
      peca: moda ? "Toque na peça para começar." : "Toque no produto para começar.",
      pagamento: "Agora escolha a forma de pagamento.",
      concluir: "Tudo certo. Toque em Finalizar venda.",
    } as Record<Exclude<PassoDoEnsaio, "fim">, string>,
    caixa: "Caixa",
    ensaio: "ensaio",
    vazio: "Carrinho vazio",
    vazioApoio: moda ? "Toque na peça para adicionar" : "Toque no produto para adicionar",
    finalizar: "Finalizar venda",
    sair: "Sair do ensaio",
    titulo: "Venda de ensaio",
    concluido: "Ensaio concluído",
    igual: "Na venda de verdade, o caminho é o mesmo.",
    linha: (f: FormaDoEnsaio) => "venda de ensaio · " + nomeDaForma(f),
    semNota: "Não gerou nota fiscal nem comprovante.",
    cadastrar: moda ? "Cadastrar minha primeira peça" : "Cadastrar meu primeiro produto",
    deNovo: "Ensaiar de novo",
  };
}

export const TEXTOS_DA_PORTA = {
  acao: "fazer uma venda de ensaio",
  descricao: "A venda de ensaio é feita em uma loja por vez.",
};
