// ============================================================
// AURA. — Ligação da tela de Estoque com a fila (card ap-36, 22/12/2026)
//
// A tela de Estoque chama estas funções quando o servidor não responde (ou
// quando a lista já veio da cópia do PC). Fora do app para PC, sem cópia
// pronta ou com a operação recusada aqui: devolve null e conta o motivo em
// `aoRecusar` (a tela mostra a frase). Gravou: a faixa de conexão sabe na
// hora e o motor tenta subir (mesmo caminho do caixaPelaFila.ts).
// ============================================================

import { ehDesktop } from '../desktop';
import { conexaoDoCaixa } from './conexaoDoCaixa';
import {
  comandoDasPermissoes, conferenciaLocal, ConferenciaOffline, entradaLocal, EntradaOffline, estoqueGuardado,
  OperacaoGuardada, permissoesGuardadas,
} from './estoqueLocal';
import { pedirSincronizacao } from './motor';
import { bancoLocalPronto } from './respostasLocais';

/** Quanto a tela espera o banco local dizer se a cópia está pronta. */
const PRAZO_DO_BANCO_MS = 5000;

function comPrazo<T>(p: Promise<T>, ms: number): Promise<T | null> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => resolve(null), ms);
    p.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
  });
}

type Recusa = (motivo: string, mensagem: string) => void;

async function comBanco<T>(fazer: (db: any) => Promise<T>, aoRecusar?: Recusa): Promise<T | null> {
  const recusar = (m: string, t: string) => { if (aoRecusar) { try { aoRecusar(m, t); } catch { /* nada */ } } };
  if (!ehDesktop()) return null;
  const db = await comPrazo(bancoLocalPronto(), PRAZO_DO_BANCO_MS).catch(() => null);
  if (!db) {
    recusar('SEM_COPIA', 'Este computador ainda não tem a cópia da loja para mexer no estoque sem internet.');
    return null;
  }
  try {
    const r = await fazer(db);
    return r;
  } catch (e: any) {
    console.warn('[estoque pela fila] não foi:', e && (e.motivo || e.message));
    recusar(e && typeof e.motivo === 'string' ? e.motivo : 'ERRO', String((e && e.message) || 'Não deu para guardar no computador.'));
    return null;
  }
}

function aposGravar(ops: OperacaoGuardada[]) {
  if (!ops.length) return;
  conexaoDoCaixa.semConexao();
  pedirSincronizacao();
}

/** Entrada de mercadoria pela fila. null = não foi (motivo em aoRecusar). */
export async function entradaPelaFila(e: EntradaOffline, aoRecusar?: Recusa): Promise<OperacaoGuardada[] | null> {
  const r = await comBanco((db) => entradaLocal(db, e), aoRecusar);
  if (r) aposGravar(r);
  return r;
}

/** Conferência (ajuste) pela fila. [] = a contagem bateu, nada a guardar. null = não foi. */
export async function conferenciaPelaFila(c: ConferenciaOffline, aoRecusar?: Recusa): Promise<OperacaoGuardada[] | null> {
  const r = await comBanco((db) => conferenciaLocal(db, c), aoRecusar);
  if (r) aposGravar(r);
  return r;
}

/** Quantas entradas/ajustes esperam subir neste PC (0 fora do PC ou sem cópia). */
export async function estoqueGuardadoNoPc(): Promise<number> {
  if (!ehDesktop()) return 0;
  const r = await comBanco((db) => estoqueGuardado(db));
  return r ?? 0;
}

/** Guarda a resposta de /auth/my-permissions no PC (para a tela sem internet). */
export async function guardarPermissoesNoPc(companyId: string, userId: string, permissoes: unknown): Promise<void> {
  if (!ehDesktop() || !companyId || !userId || !permissoes) return;
  await comBanco((db) => db.lote([comandoDasPermissoes(companyId, userId, permissoes)]));
}

/** A resposta de /auth/my-permissions guardada no PC, ou null. */
export async function permissoesDoPc(companyId: string, userId: string): Promise<any | null> {
  if (!ehDesktop() || !companyId || !userId) return null;
  return comBanco((db) => permissoesGuardadas(db, companyId, userId));
}
