// ============================================================
// Receber pelo teclado (31/12/2026), no Caixa do computador.
//
// Enter com a busca vazia abre o passo "Receber": 1 a 5 escolhe a forma, Enter
// registra, Esc volta. Nada vem marcado: a venda só sai com uma forma que
// alguém escolheu. As regras e o estado estão em hooks/useReceber.
// ============================================================

/** false devolve o Caixa de antes: F9 registra com a forma que já vem marcada,
 *  Enter com a busca vazia não faz nada e não há barra de teclas. */
export const PAGAMENTO_PELO_TECLADO = true;

/** Enter com a busca vazia só vale depois disto do último lançamento… */
export const DEPOIS_DO_LANCAMENTO_MS = 350;
/** …e disto da última letra ou número (o Enter que o leitor manda no fim). */
export const DEPOIS_DA_TECLA_MS = 300;
/** No passo, o Enter só confirma depois disto de aberto (ou de uma janela fechar). */
export const DEPOIS_DE_ABRIR_MS = 300;

export const TEXTOS_DO_RECEBER = {
  receber: "Receber",
  pergunta: "Como vai ser o pagamento?",
  aperte: "Aperte o número da forma de pagamento.",
  escolhido: (forma: string) => forma + " escolhido. Aperte Enter para registrar.",
  escolha: (ultima: number) => "Escolha a forma de pagamento: 1 a " + ultima + ".",
  bipou: "Bipou um produto na hora de receber: ele entrou na venda.",
};

/** Quando a tecla foi apertada, no relógio do Date.now(). Com a tela ocupada o
 *  aviso da tecla chega atrasado: vale a hora do aperto, não a da chegada. */
export function horaDaTecla(e: { timeStamp?: number }): number {
  const agora = Date.now();
  if (typeof performance === "undefined" || !e.timeStamp) return agora;
  const idade = performance.now() - e.timeStamp;
  return idade > 0 && idade < 60000 ? agora - idade : agora;
}

/** Rajada curta (menos de 6 caracteres) também é código? Com o Enter do leitor
 *  colado no fim basta ter 3, ou existir na loja. A mesma regra na busca e no
 *  passo Receber. */
export function rajadaCurtaEhCodigo(code: string, comEnter: boolean, existeNaLoja: (c: string) => boolean): boolean {
  if (comEnter) return code.length >= 3 || existeNaLoja(code);
  return code.length >= 4 || (code.length === 3 && existeNaLoja(code));
}
