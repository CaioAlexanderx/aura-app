// ============================================================
// AURA. — Caixa: o que a lojista lê quando a venda não sai por conexão
// (16/12/2026, teste do Caio com a internet desligada).
//
// Antes: o navegador dizia "Não deu para registrar a venda. Tente de novo."
// (sem dizer que era a internet) e o app para PC, quando a fila do computador
// recusava, caía na mesma frase — sem dizer por que não deu para guardar.
// A regra da chave de idempotência continua: a chave da venda só muda quando
// a venda conclui, então finalizar de novo o MESMO carrinho não duplica nem
// se a primeira tentativa tiver chegado ao servidor (ou à fila do PC).
// ============================================================

/** O pedido nem chegou à Aura (sem rede) ou desistimos de esperar (timeout). */
function semResposta(err: any): boolean {
  return !!err && (err.isNetworkError === true || Number(err.status) === 0);
}

function ehTempoEsgotado(err: any): boolean {
  return !!err && err.code === "timeout";
}

const CARRINHO_FICA = "Os itens continuam no carrinho";

/**
 * Frase da venda que falhou por conexão (navegador, celular, ou PC quando a
 * venda nem tentou a fila). null = não é caso de conexão: segue o texto de
 * sempre do Caixa.
 */
export function mensagemDaVendaSemConexao(err: any): string | null {
  if (!semResposta(err)) return null;
  if (ehTempoEsgotado(err)) {
    return "A Aura demorou para responder e a venda pode não ter sido concluída. Confira em Vendas; se não estiver lá, toque em Finalizar venda de novo: a mesma venda não é registrada duas vezes.";
  }
  return "Sem internet: a venda não foi concluída. " + CARRINHO_FICA + ": confira a conexão e toque em Finalizar venda de novo.";
}

/** Por que a fila do PC não aceitou a venda, na língua da lojista. */
function porqueNaoGuardou(motivo: string): string {
  if (motivo === "SEM_COPIA") return "este computador ainda não tem a cópia da loja para vender sem internet";
  if (motivo === "OUTRA_LOJA") return "a cópia deste computador é de outra loja";
  if (motivo === "PRODUTO_FORA_DA_COPIA" || motivo === "VARIANTE_FORA_DA_COPIA") return "a venda tem produto que ainda não está na cópia deste computador";
  if (motivo === "CONTA_DIFERENTE") return "a conta do computador não bateu com a da tela";
  if (motivo === "FILA_SEM_RESPOSTA") return "o computador não conseguiu guardar a venda a tempo";
  // CAMPO:*, ITEM:*, METODO, DESCONTO, PRECO_DA_LINHA, CHAVE…: algo que só
  // a Aura confere (cupom, carnê escolhido para juntar, entrega, forma de
  // pagamento…). ap-30b: o crediário em si vai pela fila.
  return "esta venda precisa de internet (tem algo que só a Aura confere, como cupom, juntar a um carnê aberto, entrega ou a forma de pagamento)";
}

/**
 * Frase do app para PC quando a venda falhou por conexão e a fila do
 * computador recusou. `motivo` null = recusou sem dizer: a frase de conexão.
 */
export function mensagemDaFilaRecusada(motivo: string | null, err: any): string {
  if (!motivo) return mensagemDaVendaSemConexao(err) || "A venda não foi concluída. " + CARRINHO_FICA + ": tente de novo.";
  var inicio = semResposta(err) ? "Sem internet" : "A Aura não respondeu";
  var fim = ehTempoEsgotado(err)
    ? " Confira em Vendas quando a internet voltar; finalizar de novo não registra a mesma venda duas vezes."
    : " Com a internet de volta, toque em Finalizar venda de novo.";
  return inicio + ", e " + porqueNaoGuardou(motivo) + ". A venda não foi concluída: " + CARRINHO_FICA.toLowerCase() + "." + fim;
}
