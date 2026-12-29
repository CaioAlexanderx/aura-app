// ============================================================
// AURA. — O código do cupom na mensagem de aniversário (28/12/2026, pv-02)
//
// O código só existe depois que o cupom é criado. Até lá a mensagem mostra "o
// código do cupom" no lugar dele, e a lojista pode editar o texto em volta.
//
// Os espaços do lugar reservado são os que não quebram (U+00A0): na tela são
// iguais, e distinguem o lugar do código de uma frase igual escrita no modelo
// da loja ("use o código do cupom {{cupom}}"), que não pode ser trocada.
// ============================================================

const FRASE = "o código do cupom";
export const LUGAR_DO_CODIGO = FRASE.replace(/ /g, "\u00A0");

/** A mensagem ainda tem onde pôr o código? */
export function temLugarDoCodigo(texto: string): boolean {
  return texto.includes(LUGAR_DO_CODIGO) || texto.includes(FRASE);
}

/**
 * A mensagem de verdade, com o código do cupom criado. Se o lugar reservado
 * sumiu na edição mas a frase foi escrita de novo à mão, vale a primeira.
 */
export function porCodigoNaMensagem(texto: string, codigo: string): string {
  if (texto.includes(LUGAR_DO_CODIGO)) return texto.split(LUGAR_DO_CODIGO).join(codigo);
  return texto.replace(FRASE, () => codigo);
}

/** O que a mensagem diz da oferta: o desconto e a data em que vence. */
export type OfertaNaMensagem = { desconto: string; validade: string };

/**
 * A lojista mudou o desconto ou a validade na janela: o texto acompanha, para a
 * cliente não ler 10% num cupom de 15%. Só troca o que ainda está escrito como
 * a janela escreveu; o que a lojista reescreveu com as palavras dela fica.
 */
export function porOfertaNaMensagem(texto: string, antes: OfertaNaMensagem, agora: OfertaNaMensagem): string {
  const trocar = (t: string, de: string, para: string) => (de && de !== para ? t.split(de).join(para) : t);
  return trocar(trocar(texto, antes.desconto, agora.desconto), antes.validade, agora.validade);
}
