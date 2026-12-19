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
import { ClienteLocalCriada, ClienteNovaOffline, criarClienteLocal } from './clienteLocal';
import { conexaoDoCaixa } from './conexaoDoCaixa';
import { pedirSincronizacao } from './motor';
import { bancoLocalPronto } from './respostasLocais';
import { vendaDoCaixaPelaFila, VendaPelaFila } from './vendaPelaFila';

/** Quanto o Caixa espera o banco local dizer se a cópia está pronta. */
export const PRAZO_DO_BANCO_MS = 5000;

function comPrazo<T>(p: Promise<T>, ms: number): Promise<T | null> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => resolve(null), ms);
    p.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
  });
}

export async function finalizarPelaFila(
  body: any,
  opts: {
    chave: string; companyId: string; totalDaTela: number; userId?: string | null; sessaoLocalId?: string | null;
    aoRecusar?: (motivo: string, mensagem: string) => void;
  },
): Promise<VendaPelaFila | null> {
  if (!ehDesktop()) return null;
  // 16/12/2026: PC sem a cópia da loja (aparelho não registrado, carga que
  // nunca terminou) ou banco local que não responde: o Caixa diz o motivo
  // em vez do erro de conexão genérico.
  const db = await comPrazo(bancoLocalPronto(), PRAZO_DO_BANCO_MS).catch(() => null);
  if (!db) {
    if (opts.aoRecusar) {
      try { opts.aoRecusar('SEM_COPIA', 'Este computador ainda não tem a cópia da loja para vender sem internet.'); } catch { /* nada */ }
    }
    return null;
  }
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

/**
 * ap-13a: o cadastro rápido de cliente do Caixa falhou por conexão. No app
 * para PC, com a cópia desta loja pronta, a cliente é criada no computador
 * (local = 1) e o cliente.criar entra na fila antes de qualquer venda dela.
 * Fora do PC, sem cópia ou recusada (outra loja, licença vencida): null, e a
 * tela mostra o erro de sempre (com o motivo em `aoRecusar`).
 */
export async function cadastrarClientePelaFila(
  cliente: ClienteNovaOffline,
  opts: {
    companyId: string; userId?: string | null;
    aoRecusar?: (motivo: string, mensagem: string) => void;
  },
): Promise<ClienteLocalCriada | null> {
  if (!ehDesktop()) return null;
  const recusar = (motivo: string, mensagem: string) => {
    if (opts.aoRecusar) { try { opts.aoRecusar(motivo, mensagem); } catch { /* nada */ } }
  };
  const db = await comPrazo(bancoLocalPronto(), PRAZO_DO_BANCO_MS).catch(() => null);
  if (!db) {
    recusar('SEM_COPIA', 'Este computador ainda não tem a cópia da loja para cadastrar sem internet.');
    return null;
  }
  try {
    const r = await criarClienteLocal(db, cliente, { companyId: opts.companyId, userId: opts.userId ?? null });
    conexaoDoCaixa.semConexao();
    pedirSincronizacao();
    return r;
  } catch (e: any) {
    console.warn('[cliente pela fila] não foi:', e && (e.motivo || e.message));
    if (e && typeof e.motivo === 'string') recusar(e.motivo, String(e.message || ''));
    return null;
  }
}
