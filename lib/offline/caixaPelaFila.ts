// ============================================================
// AURA. — Ligação do Caixa com a venda pela fila (ap-30, 14/12/2026)
//
// O useCart chama `finalizarPelaFila` quando o POST /pdv/sale falhou por
// conexão. Fora do app para PC, sem cópia local pronta ou com venda que não
// pode ir pela fila: devolve null e o Caixa segue com o erro de sempre.
// Gravou: pede uma rodada do motor na hora (a venda sobe assim que der).
// ============================================================

import { ehDesktop } from '../desktop';
import { pedirSincronizacao } from './motor';
import { bancoLocalPronto } from './respostasLocais';
import { vendaDoCaixaPelaFila, VendaPelaFila } from './vendaPelaFila';

export async function finalizarPelaFila(
  body: any,
  opts: { chave: string; companyId: string; totalDaTela: number; userId?: string | null; sessaoLocalId?: string | null },
): Promise<VendaPelaFila | null> {
  if (!ehDesktop()) return null;
  const db = await bancoLocalPronto();
  if (!db) return null;
  try {
    const r = await vendaDoCaixaPelaFila(db, body, opts);
    pedirSincronizacao();
    return r;
  } catch (e: any) {
    console.warn('[venda pela fila] não foi:', e && (e.motivo || e.codigo || e.message));
    return null;
  }
}
