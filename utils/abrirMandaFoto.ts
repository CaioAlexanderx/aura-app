// "Mandar foto" (Fase 1, 30/12/2026): todo botão do app abre a tela de envio
// por aqui (Painel, Estoque, Ajuda, ChatGPT), para o caminho mudar num lugar só.

export const ROTA_MANDAR_FOTO = "/estoque/mandar-foto";
export const ROTA_CONFERIR_PECAS = "/estoque/conferir-pecas";

/** De onde a pessoa veio; o "Voltar" da tela de envio leva de volta para lá. */
export type OrigemMandaFoto = "painel" | "estoque" | "ajuda" | "chatgpt";

type RouterComPush = { push: (href: any) => void };

export function abrirMandaFoto(router: RouterComPush, opcoes: { origem: OrigemMandaFoto }): void {
  router.push({ pathname: ROTA_MANDAR_FOTO, params: { origem: opcoes.origem } });
}

/** As peças prontas do lote (1.4) ou as que esperam o preço (1.4b). */
export function abrirConferirPecas(router: RouterComPush, loteId: string): void {
  router.push({ pathname: ROTA_CONFERIR_PECAS, params: { lote: loteId } });
}
