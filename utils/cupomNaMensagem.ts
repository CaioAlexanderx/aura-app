// ============================================================
// AURA. — O código do cupom na mensagem (28/12/2026, pv-02)
//
// O código só existe depois que o cupom é criado. Até lá a mensagem mostra
// [código] no lugar dele, e a lojista pode editar o texto em volta. Vale para
// o cupom de aniversário e o de retorno (Crediário).
// ============================================================

export const LUGAR_DO_CODIGO = "[código]";
/** A linha embaixo da mensagem, enquanto o lugar do código está nela. */
export const DICA_DO_CODIGO = `O código entra no lugar de ${LUGAR_DO_CODIGO} quando você criar.`;

/** A mensagem ainda tem onde pôr o código? */
export const temLugarDoCodigo = (texto: string): boolean => texto.includes(LUGAR_DO_CODIGO);

/** A mensagem de verdade, com o código do cupom criado. */
export const porCodigoNaMensagem = (texto: string, codigo: string): string => texto.split(LUGAR_DO_CODIGO).join(codigo);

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
