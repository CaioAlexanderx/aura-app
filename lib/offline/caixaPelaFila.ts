// ============================================================
// AURA. — Ligação do Caixa com a venda pela fila (ap-30, 14/12/2026)
//
// O useCart chama `finalizarPelaFila` quando o POST /pdv/sale falhou por
// conexão. Fora do app para PC, sem cópia local pronta ou com venda que não
// pode ir pela fila: devolve null e o Caixa segue com o erro de sempre.
// Gravou: pede uma rodada do motor na hora (a venda sobe assim que der).
// ap-33: `aoRecusar` conta o motivo (ex.: LICENCA_VENCIDA) para o Caixa
// mostrar a frase certa em vez do erro de conexão.
// ap-32: gravou na fila = o servidor não respondeu; a faixa de conexão sabe na hora.
// ============================================================

import { ehDesktop } from '../desktop';
import { conexaoDoCaixa } from './conexaoDoCaixa';
import { pedirSincronizacao } from './motor';
import { bancoLocalPronto } from './respostasLocais';
import { vendaDoCaixaPelaFila, VendaPelaFila } from './vendaPelaFila';

export async function finalizarPelaFila(
  body: any,
  opts: {
    chave: string; companyId: string; totalDaTela: number; userId?: string | null; sessaoLocalId?: string | null;
    aoRecusar?: (motivo: string, mensagem: string) => void;
  },
): Promise<VendaPelaFila | null> {
  if (!ehDesktop()) return null;
  const db = await bancoLocalPronto();
  if (!db) return null;
  try {
    const r = await vendaDoCaixaPelaFila(db, body, opts);
    // ap-32: a faixa vira "Sem internet" na hora (a rodada pedida abaixo
    // traz a conta das vendas guardadas).
    conexaoDoCaixa.semConexao();
    pedirSincronizacao();
    return r;
  } catch (e: any) {
    console.warn('[venda pela fila] não foi:', e && (e.motivo || e.codigo || e.message));
    if (opts.aoRecusar && e && typeof e.motivo === 'string') {
      try { opts.aoRecusar(e.motivo, String(e.message || '')); } catch { /* nada */ }
    }
    return null;
  }
}
