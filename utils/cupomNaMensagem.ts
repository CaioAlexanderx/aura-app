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
