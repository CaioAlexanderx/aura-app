// ============================================================
// AURA. — Estado da faixa de conexão do Caixa (ap-32, 16/12/2026)
//
// Plano Apps Aura, Caixa offline. Mockup v2 aprovado ("Caixa offline",
// parte 1 · Conexão no Caixa). A faixa no topo do Caixa do app para PC diz
// em 1 segundo se o Caixa está:
//   - online     → quase some ("Online · tudo enviado");
//   - offline    → pêssego, conta as vendas guardadas e desde quando;
//   - enviando   → azul, com o progresso ("3 de 7").
// O 4º estado do mockup (vermelho, "3 dias sem internet") é a faixa da
// licença do ap-33 (components/desktop/OperadorDoCaixa.tsx).
//
// QUEM ALIMENTA
//   O motor da sincronização (motor.ts) conta o começo de cada rodada (com a
//   fila), cada lote que subiu e o resultado do fim. O navegador conta
//   "online"/"offline" (cabo solto, Wi-Fi caiu). A venda que foi para a fila
//   (ap-30) marca "sem conexão" na hora, sem esperar a rodada.
//   components/desktop/MotorOfflineDesktop.tsx liga tudo isso aqui.
//
// SEM PISCAR
//   Sem internet, o motor tenta de novo de tempos em tempos. Cada tentativa
//   é uma rodada, mas a faixa só vira "enviando" quando um lote sobe de fato:
//   até lá continua pêssego.
//
// Fora do app para PC o motor não liga, `ativo` fica false e a faixa não
// aparece (navegador e celular seguem como sempre).
// ============================================================

import type { EstadoDoMotor } from './motor';
import type { ResumoDaFila } from './fila';

export interface SinaisDaConexao {
  /** Motor ligado (app para PC, loja logada). */
  ativo: boolean;
  /** navigator.onLine (false = o computador sabe que está sem rede). */
  navegadorOnline: boolean;
  /** Estado da última rodada do motor (ou 'sem_conexao' marcado pela venda que foi para a fila). */
  ultimoEstado: EstadoDoMotor | null;
  /** A fila como a última leitura viu. */
  fila: ResumoDaFila | null;
  /** Rodada em curso: total a enviar no começo e quantas já subiram. */
  rodada: { total: number; enviadas: number; depoisDaQueda: boolean } | null;
}

export type TipoDaConexao = 'online' | 'offline' | 'enviando';

export interface EstadoDaConexao {
  tipo: TipoDaConexao;
  /** Vendas ainda no computador. */
  vendasGuardadas: number;
  /** Tudo o que ainda está no computador (vendas, clientes, sangrias...). */
  operacoesGuardadas: number;
  /** Hora (ISO) da operação mais antiga ainda guardada. */
  desde: string | null;
  /** "enviando": quantas subiram nesta rodada e o total. */
  enviadas: number;
  total: number;
  /** "enviando" logo depois de um período sem internet ("Internet voltou."). */
  voltou: boolean;
}

export const SINAIS_INICIAIS: SinaisDaConexao = {
  ativo: false, navegadorOnline: true, ultimoEstado: null, fila: null, rodada: null,
};

const semConexao = (s: SinaisDaConexao) => !s.navegadorOnline || s.ultimoEstado === 'sem_conexao';

/** O estado da faixa a partir dos sinais. null = não mostra a faixa. */
export function estadoDaConexao(s: SinaisDaConexao): EstadoDaConexao | null {
  if (!s.ativo) return null;
  // Cópia local de outra loja (PC que trocou de loja): o motor não mexe em
  // nada e a faixa não fala por esta loja.
  if (s.ultimoEstado === 'outra_loja') return null;
  const fila = s.fila;
  const base = {
    vendasGuardadas: fila ? fila.vendasAEnviar : 0,
    operacoesGuardadas: fila ? fila.aEnviar : 0,
    desde: fila ? fila.maisAntiga : null,
    enviadas: 0,
    total: 0,
    voltou: false,
  };
  // Sem rede no computador: offline, mesmo com uma rodada em curso.
  if (!s.navegadorOnline) return { ...base, tipo: 'offline' };
  const r = s.rodada;
  // Rodada com algo a subir. Vindo de "sem conexão", só vira "enviando"
  // quando o primeiro lote sobe (a tentativa que falha não pisca azul).
  if (r && r.total > 0 && (s.ultimoEstado !== 'sem_conexao' || r.enviadas > 0)) {
    return { ...base, tipo: 'enviando', enviadas: Math.min(r.enviadas, r.total), total: r.total, voltou: r.depoisDaQueda };
  }
  if (s.ultimoEstado === 'sem_conexao') return { ...base, tipo: 'offline' };
  // Antes da primeira notícia do motor não afirma nada.
  if (s.ultimoEstado === null && !fila) return null;
  return { ...base, tipo: 'online' };
}

/** Sem internet: as funções que dependem do servidor ficam desligadas. */
export function precisaDeInternet(e: EstadoDaConexao | null): boolean {
  return !!e && e.tipo === 'offline';
}

/** Motivo escrito embaixo do botão desligado (sem depender de passar o mouse). */
export const MOTIVO_SEM_INTERNET = 'Precisa de internet';

// ------------------------------------------------------------
// Textos da faixa
// ------------------------------------------------------------

const plural = (n: number, um: string, varios: string) => n + ' ' + (n === 1 ? um : varios);

/** "14:32" no relógio do computador. */
export function horaCurta(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (isNaN(d.getTime())) return null;
  return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
}

/** O que está guardado no computador, em palavras. */
export function textoDasGuardadas(e: Pick<EstadoDaConexao, 'vendasGuardadas' | 'operacoesGuardadas'>): string {
  if (e.vendasGuardadas > 0) return plural(e.vendasGuardadas, 'venda guardada', 'vendas guardadas');
  if (e.operacoesGuardadas > 0) return plural(e.operacoesGuardadas, 'registro guardado', 'registros guardados');
  return 'Nenhuma venda guardada';
}

export interface TextoDaFaixa {
  titulo: string;
  detalhe: string;
  /** Lado direito, em fonte mono. */
  direita: string[];
}

export function textoDaFaixa(e: EstadoDaConexao): TextoDaFaixa {
  if (e.tipo === 'offline') {
    const desde = e.operacoesGuardadas > 0 ? horaCurta(e.desde) : null;
    return { titulo: 'Sem internet.', detalhe: 'Pode continuar vendendo.', direita: desde ? [textoDasGuardadas(e), 'desde ' + desde] : [textoDasGuardadas(e)] };
  }
  if (e.tipo === 'enviando') {
    return {
      titulo: e.voltou ? 'Internet voltou.' : 'Enviando',
      detalhe: e.voltou ? 'Enviando vendas' : 'o que ficou guardado',
      direita: [e.enviadas + ' de ' + e.total],
    };
  }
  // Online com algo ainda no computador (servidor pediu para esperar, envio
  // desligado...): diz quanto falta, sem alarme.
  const detalhe = e.vendasGuardadas > 0 ? plural(e.vendasGuardadas, 'venda para enviar', 'vendas para enviar')
    : e.operacoesGuardadas > 0 ? plural(e.operacoesGuardadas, 'registro para enviar', 'registros para enviar')
    : 'tudo enviado';
  return { titulo: 'Online', detalhe: '· ' + detalhe, direita: [] };
}

// ------------------------------------------------------------
// Loja dos sinais (um por app; a tela lê com useSyncExternalStore)
// ------------------------------------------------------------

let sinais: SinaisDaConexao = SINAIS_INICIAIS;
let estado: EstadoDaConexao | null = null;
const ouvintes = new Set<() => void>();

function mudar(novo: Partial<SinaisDaConexao>) {
  sinais = { ...sinais, ...novo };
  const prox = estadoDaConexao(sinais);
  // Mesmo estado: devolve o mesmo objeto (a tela não redesenha à toa).
  if (JSON.stringify(prox) === JSON.stringify(estado)) return;
  estado = prox;
  for (const f of Array.from(ouvintes)) { try { f(); } catch { /* nada */ } }
}

export const conexaoDoCaixa = {
  assinar(f: () => void): () => void { ouvintes.add(f); return () => { ouvintes.delete(f); }; },
  ler(): EstadoDaConexao | null { return estado; },
  sinais(): SinaisDaConexao { return sinais; },

  /** Motor ligou (ou desligou: volta ao começo e a faixa some). */
  ligar(navegadorOnline: boolean) { mudar({ ...SINAIS_INICIAIS, ativo: true, navegadorOnline }); },
  desligar() { mudar(SINAIS_INICIAIS); },

  navegador(online: boolean) { mudar({ navegadorOnline: online }); },
  comecou(fila: ResumoDaFila) {
    mudar({ fila, rodada: { total: fila.aEnviar, enviadas: 0, depoisDaQueda: semConexao(sinais) } });
  },
  lote(enviadas: number) {
    if (!sinais.rodada) return;
    mudar({ rodada: { ...sinais.rodada, enviadas } });
  },
  terminou(r: { estado: EstadoDoMotor; fila: ResumoDaFila }) {
    mudar({ ultimoEstado: r.estado, fila: r.fila, rodada: null });
  },
  /** A venda foi para a fila porque o servidor não respondeu (ap-30). */
  semConexao() {
    if (!sinais.ativo) return;
    mudar({ ultimoEstado: 'sem_conexao' });
  },
};
