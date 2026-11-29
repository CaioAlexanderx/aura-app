// ============================================================
// waTeste — as fases do teste do WhatsApp lidas do company.whatsapp_loja
// (servidor, Aura-backend#1177). Nada de regra no app: o servidor manda.
//
//   teste_conexao  teste padrão: conecta o número e conversa; envio pago NÃO (envio_pago:false)
//   teste          liberado pela equipe: 20 avisos e 5 novidades (envio_pago:true)
//   teste_fechado  só com override false: o item nem aparece
//
// `envio_pago` ausente (backend antigo) = comportamento de hoje (não bloqueia).
// ============================================================

/** Frase única do aviso "Disponível no plano Negócio" (aprovada pela Nina, 29/11). */
export const TEXTO_AVISO_PLANO_NEGOCIO =
  "As mensagens automáticas e os avisos saem pela Aura depois da assinatura do plano Negócio. Durante o teste, você conecta o número e conversa com as clientes daqui.";

/** Codes que o servidor devolve no teste do WhatsApp. */
export const CODE_PLANO_NEGOCIO = "PLANO_NEGOCIO";
export const CODE_NUMERO_NOVO_NO_TESTE = "NUMERO_NOVO_NO_TESTE";
export const CODE_LIMITE_RESPOSTAS_TESTE = "LIMITE_RESPOSTAS_TESTE";

function loja(company: unknown): any {
  return (company as any)?.whatsapp_loja || null;
}

/** Teste padrão: conecta e conversa, sem envio pago. */
export function testeSoConexao(company: unknown): boolean {
  const w = loja(company);
  if (!w || w.liberado !== true) return false;
  return w.fase === "teste_conexao" || (w.fase === "teste" && w.envio_pago === false);
}

/** Qualquer teste com o WhatsApp aberto (só conexão ou liberado pela equipe). */
export function emTesteWhatsapp(company: unknown): boolean {
  const w = loja(company);
  if (!w || w.liberado !== true) return false;
  return w.fase === "teste_conexao" || w.fase === "teste";
}

/** O envio pago/automático está bloqueado agora? Só o dado do servidor decide. */
export function envioPagoBloqueado(company: unknown): boolean {
  return testeSoConexao(company);
}
