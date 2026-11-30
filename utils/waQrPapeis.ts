// ============================================================
// QR do WhatsApp nos papéis (E5) — o pedido do app ao servidor
//
// O cupom e o carnê são HTML gerado pelo servidor. O QR entra lá, quando o pedido leva `wa_qr=1`.
// O app só pede quando a tela nova do WhatsApp está liberada para a sessão (equipe Aura, empresa
// sandbox ou a trava aberta) e fora do consolidado. Em qualquer outro caso a URL fica IDÊNTICA à de
// sempre: o que a loja imprime hoje não muda um byte.
//
// Tudo síncrono e lido do estado da sessão: nenhum await, nenhuma chamada extra, nenhuma mudança de
// ordem antes do window.open do gesto da impressão.
// ============================================================
import { useAuthStore } from "@/stores/auth";
import { empresaSandbox, whatsappOficialLiberadoPara } from "@/utils/whatsappOficialLiberado";

export const PARAMETRO_WA_QR = "wa_qr=1";

/** A regra, com os dados da sessão à mão (os testes passam os valores). */
export function waQrLiberado(user: unknown, company: unknown, consolidado: boolean): boolean {
  if (consolidado === true) return false;
  // 30/11/2026 (virada): o QR no cupom e no carnê NÃO segue a constante da virada (as respostas da Aura ficam atrás da trava
  // do servidor, WA_RESPOSTAS_AURA_LIBERADA): só equipe Aura e sandbox, como antes. A loja comum imprime o papel de sempre.
  return whatsappOficialLiberadoPara(user, false, empresaSandbox(company, consolidado));
}

/** A regra para a sessão de agora. Nunca lança: erro de leitura = sem QR (papel como sempre). */
export function waQrDaSessao(): boolean {
  try {
    const s: any = (useAuthStore as any).getState();
    return waQrLiberado(s?.user, s?.company, s?.consolidatedView === true);
  } catch {
    return false;
  }
}

/** Acrescenta `wa_qr=1` à URL (ou ao caminho) quando `ativo`; sem ele devolve a mesma string. */
export function comWaQr(url: string, ativo: boolean = waQrDaSessao()): string {
  if (!ativo || !url) return url;
  if (/[?&]wa_qr=/.test(url)) return url;
  return url + (url.indexOf("?") >= 0 ? "&" : "?") + PARAMETRO_WA_QR;
}
