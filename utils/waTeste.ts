// ============================================================
// waTeste — as fases do teste do WhatsApp lidas do company.whatsapp_loja
// (servidor, Aura-backend#1177). Nada de regra no app: o servidor manda.
//
//   teste_conexao  teste padrão: conecta o número e conversa; envio pago NÃO (envio_pago:false)
//   teste          liberado pela equipe: 20 avisos e 5 novidades (envio_pago:true)
//   teste_fechado  só com override false: o item nem aparece
//
// `envio_pago` ausente (backend antigo) = comportamento de hoje (não bloqueia).
// Com a trava WA_ENVIO_PAGO_LIBERADO desligada (servidor), envio_pago=false em TODAS as fases liberadas,
// com envio_pago_motivo 'em_breve'; ligada, só o teste sem liberação (motivo 'plano_negocio').
// ============================================================

/** Frase única do aviso "Disponível no plano Negócio" (aprovada pela Nina, 29/11). */
export const TEXTO_AVISO_PLANO_NEGOCIO =
  "As mensagens automáticas e os avisos saem pela Aura depois da assinatura do plano Negócio. Durante o teste, você conecta o número e conversa com as clientes daqui.";

/** Linha das Cobranças do crediário no teste só com conexão (Nina, 29/11). */
export const TEXTO_COBRANCAS_NO_TESTE = "Avisa as parcelas que vencem. Sai pela Aura depois da assinatura do plano Negócio.";

/** Texto da linha das Cobranças quando o envio pago ainda não saiu (proposta, a PM aprova). */
export const TEXTO_COBRANCAS_EM_BREVE = "Avisa as parcelas que vencem. Chega em breve.";

/** Aviso "em breve" (títulos e frase propostos, a PM aprova). */
export const TITULO_AVISO_EM_BREVE = "Em breve";
export const TEXTO_AVISO_EM_BREVE = "As mensagens automáticas e os avisos chegam em breve. Por enquanto, converse com as clientes por aqui.";

/** Trecho dos avisos no Crediário sem envio pago (Nina, 29/11). */
export const TEXTO_CRED_AVISOS_PLANO_NEGOCIO = 'No teste, a cobrança pela Aura fica para depois da assinatura do plano Negócio. Enquanto isso, use o botão "Cobrar" na parcela: ele abre o WhatsApp do seu celular com a mensagem pronta, de graça.';
/** Idem, motivo em_breve (PROPOSTA, a Nina aprova). */
export const TEXTO_CRED_AVISOS_EM_BREVE = 'A cobrança pela Aura chega em breve. Enquanto isso, use o botão "Cobrar" na parcela: ele abre o WhatsApp do seu celular com a mensagem pronta, de graça.';
/** Venda+ sem envio pago: título do caminho grátis (PROPOSTA, a Nina aprova). */
export const TEXTO_VENDA_CHAMAR_SEM_ENVIO = "Chame pelo seu WhatsApp, de graça.";

/** Anúncio de conexão sem a frase das automáticas (envio ainda não saiu). */
export const TEXTO_ANUNCIO_CONEXAO_EM_BREVE = "Conecte o número de hoje e converse com as clientes daqui, vendo as compras de cada uma ao lado.";

export type MotivoEnvioPago = "em_breve" | "plano_negocio";

/** Codes que o servidor devolve no teste do WhatsApp. */
export const CODE_PLANO_NEGOCIO = "PLANO_NEGOCIO";
export const CODE_ENVIO_EM_BREVE = "ENVIO_EM_BREVE";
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

/** O envio pago/automático está bloqueado agora? Só o dado do servidor decide. */
export function envioPagoBloqueado(company: unknown): boolean {
  const w = loja(company);
  if (!w) return false;
  return w.envio_pago === false || testeSoConexao(company);
}

/** Por que está bloqueado: 'em_breve' (trava do servidor desligada) ou 'plano_negocio'. null = não bloqueia. */
export function motivoEnvioPago(company: unknown): MotivoEnvioPago | null {
  if (!envioPagoBloqueado(company)) return null;
  return loja(company)?.envio_pago_motivo === "em_breve" ? "em_breve" : "plano_negocio";
}

/** Bloqueado porque o envio pago ainda não saiu. */
export function envioEmBreve(company: unknown): boolean {
  return motivoEnvioPago(company) === "em_breve";
}
