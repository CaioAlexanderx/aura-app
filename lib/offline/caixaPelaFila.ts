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
// ap-37: abrir caixa, sangria e suprimento sem internet (caixaLocal.ts); a
// venda leva a sessão aberta aqui e, com o caixa fechado, não vai pela fila
// (CAIXA_FECHADO), o mesmo bloqueio de quando há internet.
// ============================================================

import { ehDesktop } from '../desktop';
import {
  abrirCaixaLocal, caixaDoComputador as caixaDoComputadorNoBanco, CaixaDoComputador, conciliarCaixaLocal,
  encerrarCaixaLocal, MovimentoGuardado, registrarMovimentoLocal, SessaoLocal, sessaoParaAFila, TipoDeMovimentoLocal,
} from './caixaLocal';
import { resumoDaFila } from './fila';
import { ClienteLocalCriada, ClienteNovaOffline, criarClienteLocal } from './clienteLocal';
import { conexaoDoCaixa } from './conexaoDoCaixa';
import { pedirSincronizacao, sincronizarAgora } from './motor';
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
    /** ap-37: a loja exige caixa aberto para vender (pdv_settings.caixa_enabled). */
    caixaObrigatorio?: boolean;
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
    // ap-37: a sessão aberta neste computador vale mais que a última lida
    // online. Nenhuma das duas = caixa fechado: com a trava de caixa da
    // loja ligada, a venda não sai (o servidor responderia CAIXA_REQUIRED).
    const sessaoLocalId = await sessaoParaAFila(db, opts.companyId, opts.sessaoLocalId);
    if (!sessaoLocalId && opts.caixaObrigatorio) {
      if (opts.aoRecusar) {
        try { opts.aoRecusar('CAIXA_FECHADO', 'Abra o caixa antes de finalizar a venda.'); } catch { /* nada */ }
      }
      return null;
    }
    const r = await vendaDoCaixaPelaFila(db, body, { ...opts, sessaoLocalId });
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

// ------------------------------------------------------------
// Caixa sem internet (ap-37): abrir, sangria, suprimento; fechar só online
// ------------------------------------------------------------

type AoRecusar = (motivo: string, mensagem: string) => void;

function avisar(aoRecusar: AoRecusar | undefined, motivo: string, mensagem: string) {
  if (aoRecusar) { try { aoRecusar(motivo, mensagem); } catch { /* nada */ } }
}

async function bancoDoCaixa(aoRecusar: AoRecusar | undefined, oQue: string) {
  const db = await comPrazo(bancoLocalPronto(), PRAZO_DO_BANCO_MS).catch(() => null);
  if (!db) avisar(aoRecusar, 'SEM_COPIA', 'Este computador ainda não tem a cópia da loja para ' + oQue + ' sem internet.');
  return db;
}

/**
 * Abre o caixa neste computador (caixa.abrir na fila). Fora do PC, sem cópia
 * ou recusado (outra loja, licença vencida, já aberto): null, com o motivo em
 * `aoRecusar`.
 */
export async function abrirCaixaPelaFila(
  dados: { valorInicial: number; operadorId?: string | null; operadorNome?: string | null },
  opts: { companyId: string; userId?: string | null; aoRecusar?: AoRecusar },
): Promise<SessaoLocal | null> {
  if (!ehDesktop()) return null;
  const db = await bancoDoCaixa(opts.aoRecusar, 'abrir o caixa');
  if (!db) return null;
  try {
    const r = await abrirCaixaLocal(db, dados, { companyId: opts.companyId, userId: opts.userId ?? null });
    conexaoDoCaixa.semConexao();
    pedirSincronizacao();
    return r;
  } catch (e: any) {
    console.warn('[caixa pela fila] não abriu:', e && (e.motivo || e.message));
    if (e && typeof e.motivo === 'string') avisar(opts.aoRecusar, e.motivo, String(e.message || ''));
    return null;
  }
}

/** Sangria ou suprimento pela fila, na sessão aberta aqui ou na online (`sessaoOnlineId`). */
export async function movimentoDoCaixaPelaFila(
  mov: { tipo: TipoDeMovimentoLocal; valor: number; motivo?: string | null; chaveOnline?: string | null },
  opts: { companyId: string; sessaoOnlineId?: string | null; userId?: string | null; aoRecusar?: AoRecusar },
): Promise<MovimentoGuardado | null> {
  if (!ehDesktop()) return null;
  const db = await bancoDoCaixa(opts.aoRecusar, 'mexer no caixa');
  if (!db) return null;
  try {
    const r = await registrarMovimentoLocal(db, mov, {
      companyId: opts.companyId, sessaoOnlineId: opts.sessaoOnlineId ?? null, userId: opts.userId ?? null,
    });
    conexaoDoCaixa.semConexao();
    pedirSincronizacao();
    return r;
  } catch (e: any) {
    console.warn('[caixa pela fila] movimento não foi:', e && (e.motivo || e.message));
    if (e && typeof e.motivo === 'string') avisar(opts.aoRecusar, e.motivo, String(e.message || ''));
    return null;
  }
}

/** O caixa deste computador para a tela (null fora do PC ou sem banco). Nunca lança. */
export async function lerCaixaDoComputador(companyId: string, sessaoOnlineId: string | null | undefined): Promise<CaixaDoComputador | null> {
  if (!ehDesktop()) return null;
  try {
    const db = await comPrazo(bancoLocalPronto(), PRAZO_DO_BANCO_MS).catch(() => null);
    if (!db) return null;
    return await caixaDoComputadorNoBanco(db, companyId, sessaoOnlineId);
  } catch {
    return null;
  }
}

/** O status do servidor chegou: encerra a sessão local que fechou em outro lugar. Nunca lança. */
export async function conciliarCaixaDoComputador(companyId: string, sessaoOnline: { id: string } | null | undefined, pedidoEm: Date): Promise<boolean> {
  if (!ehDesktop()) return false;
  try {
    const db = await comPrazo(bancoLocalPronto(), PRAZO_DO_BANCO_MS).catch(() => null);
    if (!db) return false;
    return await conciliarCaixaLocal(db, companyId, sessaoOnline, pedidoEm);
  } catch {
    return false;
  }
}

/** O caixa fechou online: a sessão deste computador acaba junto. Nunca lança. */
export async function encerrarCaixaDoComputador(): Promise<void> {
  if (!ehDesktop()) return;
  try {
    const db = await comPrazo(bancoLocalPronto(), PRAZO_DO_BANCO_MS).catch(() => null);
    if (db) await encerrarCaixaLocal(db);
  } catch { /* nada */ }
}

export interface FilaAntesDeFechar {
  /** Registros deste computador que ainda não subiram. */
  restantes: number;
  /** O caixa foi aberto aqui sem internet e o servidor ainda não sabe: fechar daria "caixa não está aberto". */
  aberturaNaoSubiu: boolean;
}

/**
 * Antes de fechar o caixa (só online, D7): sobe a fila inteira e conta o que
 * sobrou. Sem isso, a sangria feita sem internet chegaria depois do
 * fechamento (SESSAO_FECHADA). Fora do PC: nada a enviar.
 */
export async function enviarFilaAntesDeFechar(companyId: string): Promise<FilaAntesDeFechar> {
  const nada = { restantes: 0, aberturaNaoSubiu: false };
  if (!ehDesktop()) return nada;
  try {
    const db = await comPrazo(bancoLocalPronto(), PRAZO_DO_BANCO_MS).catch(() => null);
    if (!db) return nada;
    let fila = await resumoDaFila(db);
    if (fila.aEnviar > 0) {
      await sincronizarAgora();
      fila = await resumoDaFila(db);
    }
    const caixa = await caixaDoComputadorNoBanco(db, companyId, null);
    return { restantes: fila.aEnviar, aberturaNaoSubiu: !!caixa.sessao && !caixa.sessao.enviada };
  } catch {
    return nada;
  }
}
