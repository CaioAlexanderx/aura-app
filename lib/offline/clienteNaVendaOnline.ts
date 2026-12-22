// ============================================================
// AURA. — Venda ONLINE de cliente criada no PC sem internet (ap-13a, 19/12/2026)
//
// A cliente cadastrada no Caixa sem internet fica no carrinho com o id local
// (customer_local_id). Pela fila isso está resolvido (clienteDaVenda). Mas a
// internet volta e a venda seguinte vai pelo POST /pdv/sale com esse id em
// customer_id:
//   - cliente.criar ainda na fila: o servidor não conhece o id → 404
//     CUSTOMER_NOT_FOUND, venda travada no balcão;
//   - cliente juntada com uma que já existia: o id local NUNCA vira
//     customers.id → 404 até a operadora tirar e escolher a cliente de novo.
//
// Aqui, antes do POST (só no app para PC, só quando há cliente):
//   1. id local já trocado (mapa_ids / ids_locais): manda o id do servidor;
//   2. cliente.criar ainda na fila: tenta o POST como está (sem internet de
//      verdade ele falha por conexão e a venda vai pela fila, como sempre);
//      se o servidor respondeu 404 CUSTOMER_NOT_FOUND, sobe a fila agora e
//      repete o POST com o id que o servidor devolveu;
//   3. qualquer outra cliente: o corpo vai intacto.
// O corpo original nunca é alterado: se a venda cair na fila depois, ela
// leva o id local (customer_local_id), como manda o contrato.
//
// ap-37 (22/12/2026, revisão): o mesmo buraco com o CAIXA aberto no PC sem
// internet. A internet volta, a venda vai pelo POST /pdv/sale e o caixa.abrir
// ainda está na fila (o motor espera até 5 min depois de falhas seguidas): o
// servidor não tem sessão aberta e responde 409 CAIXA_REQUIRED, com a tela
// mostrando o caixa aberto. Aqui: se o caixa foi aberto neste computador e a
// abertura ainda não subiu, a fila sobe agora e o POST repete uma vez.
// Caixa fechado de verdade (nada aberto aqui, ou a abertura já subiu e a
// sessão fechou em outro lugar): o 409 segue como sempre.
// ============================================================

import { ehDesktop } from '../desktop';
import { sessaoLocalAberta } from './caixaLocal';
import { clienteLocalNoServidor } from './clienteLocal';
import { sincronizarAgora } from './motor';
import { bancoLocalPronto } from './respostasLocais';

/** Quanto a venda espera o banco local dizer quem é a cliente. */
export const PRAZO_DO_CLIENTE_MS = 1500;
/** Quanto a venda espera a fila subir depois do 404 da cliente. */
export const PRAZO_DA_SUBIDA_MS = 8000;

function comPrazo<T>(p: Promise<T>, ms: number): Promise<T | null> {
  return new Promise((resolve) => {
    const t = setTimeout(() => resolve(null), ms);
    p.then((v) => { clearTimeout(t); resolve(v); }, () => { clearTimeout(t); resolve(null); });
  });
}

const codigoDe = (e: any): string | null =>
  (e && e.data && typeof e.data.code === 'string' && e.data.code) || (e && typeof e.code === 'string' && e.code) || null;

/**
 * A venda online, no app para PC, com o que foi criado aqui sem internet:
 * a cliente (ap-13a) e o caixa (ap-37). `companyId` liga a conferência do
 * caixa; sem ele (ou fora do PC) só vale a parte da cliente.
 */
export async function enviarVendaOnline<T>(body: any, enviar: (body: any) => Promise<T>, opts: { companyId?: string | null } = {}): Promise<T> {
  // O corpo que deu certo com a cliente vale também na repetição do caixa.
  let ultimo = body;
  const enviarGuardando = (b: any) => { ultimo = b; return enviar(b); };
  try {
    return await enviarComACliente(body, enviarGuardando);
  } catch (e: any) {
    if (codigoDe(e) !== 'CAIXA_REQUIRED' || !opts.companyId || !ehDesktop()) throw e;
    const db = await comPrazo(Promise.resolve().then(() => bancoLocalPronto()), PRAZO_DO_CLIENTE_MS);
    if (!db) throw e;
    const caixa = await comPrazo(sessaoLocalAberta(db, opts.companyId), PRAZO_DO_CLIENTE_MS);
    // Só quando o caixa foi aberto AQUI e o servidor ainda não sabe.
    if (!caixa || caixa.enviada) throw e;
    await comPrazo(sincronizarAgora(), PRAZO_DA_SUBIDA_MS);
    const depois = await comPrazo(sessaoLocalAberta(db, opts.companyId), PRAZO_DO_CLIENTE_MS);
    if (!depois || !depois.enviada || depois.recusada) throw e;
    return enviar(ultimo);
  }
}

async function enviarComACliente<T>(body: any, enviar: (body: any) => Promise<T>): Promise<T> {
  const id = body && typeof body === 'object' ? body.customer_id : null;
  if (!id || !ehDesktop()) return enviar(body);
  const db = await comPrazo(Promise.resolve().then(() => bancoLocalPronto()), PRAZO_DO_CLIENTE_MS);
  if (!db) return enviar(body);
  const comId = (serverId: string) => (serverId === id ? body : { ...body, customer_id: serverId });

  const antes = await comPrazo(clienteLocalNoServidor(db, id), PRAZO_DO_CLIENTE_MS);
  if (antes && antes.serverId) return enviar(comId(antes.serverId));
  if (!antes || !antes.pendente) return enviar(body);
  try {
    return await enviar(body);
  } catch (e: any) {
    if (codigoDe(e) !== 'CUSTOMER_NOT_FOUND') throw e;
    // O servidor respondeu: há internet. O cliente.criar sobe agora.
    await comPrazo(sincronizarAgora(), PRAZO_DA_SUBIDA_MS);
    const depois = await comPrazo(clienteLocalNoServidor(db, id), PRAZO_DO_CLIENTE_MS);
    if (!depois || !depois.serverId) throw e;
    return enviar(comId(depois.serverId));
  }
}
