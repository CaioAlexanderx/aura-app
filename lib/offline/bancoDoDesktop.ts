// ============================================================
// AURA. — Banco local no app para PC, lado da tela (card ap-28, 12/12/2026)
//
// No app para PC o banco local (cifrado, SQLCipher) mora no processo
// principal do Electron; a tela fala com ele pela ponte do preload,
// window.auraDesktop.banco (desktop/src/preload.js). Este arquivo entrega o
// AdaptadorDoBanco dessa ponte, ou null fora do app para PC (navegador,
// celular), onde o código offline usa outro adaptador ou fica sem banco.
//
// A chave do banco nunca chega aqui: só o principal a conhece.
// ============================================================

import { ehDesktop } from '../desktop';
import { AdaptadorDoBanco } from './adaptador';
import { criarAdaptadorIpc, PonteDoBanco } from './ipcBanco';

/** O que o principal conta sobre o banco (desktop/src/bancoCifrado.js, estadoPublico). */
export interface EstadoDoBancoDoDesktop {
  pronto: boolean;
  /** Por que não abriu: COFRE_INDISPONIVEL, CHAVE_SEM_COFRE_RECUSADA, BANCO_MAIS_NOVO_QUE_O_APP, MIGRACAO_FALHOU, ERRO_AO_ABRIR. */
  codigo?: string;
  /** O banco antigo não abria (chave perdida/ilegível) e nasceu um novo. */
  recriado: boolean;
  motivo?: string;
  /** Vendas ainda não enviadas podem ter ficado no banco antigo (o suporte tem o arquivo). */
  filaPodeTerSidoPerdida: boolean;
  quando?: string;
}

interface PonteDoDesktop extends PonteDoBanco {
  estado?: () => Promise<EstadoDoBancoDoDesktop | null>;
}

function lerPonte(w?: any): PonteDoDesktop | null {
  if (!ehDesktop(w)) return null;
  const janela = w !== undefined ? w : typeof window !== 'undefined' ? window : undefined;
  const ponte = janela && janela.auraDesktop && janela.auraDesktop.banco;
  return ponte && typeof ponte.pedir === 'function' ? (ponte as PonteDoDesktop) : null;
}

/** Adaptador do banco local do app para PC, ou null fora dele (ou numa versão do app sem banco). */
export function abrirBancoDoDesktop(w?: any): AdaptadorDoBanco | null {
  const ponte = lerPonte(w);
  return ponte ? criarAdaptadorIpc(ponte) : null;
}

/** Estado do banco local do app para PC (para avisar na tela), ou null fora dele. */
export async function estadoDoBancoDoDesktop(w?: any): Promise<EstadoDoBancoDoDesktop | null> {
  const ponte = lerPonte(w);
  if (!ponte || typeof ponte.estado !== 'function') return null;
  try {
    return (await ponte.estado()) ?? null;
  } catch {
    return null;
  }
}
