// ============================================================
// AURA. — Fila de saída do aparelho (card ap-18, 14/12/2026)
//
// Plano Apps Aura, núcleo offline. Toda operação feita no aparelho (venda,
// cliente novo, abrir caixa...) entra numa fila no banco local e sobe para o
// servidor em ordem, pelo POST /sync/push. Contrato:
// Aura-backend/docs/CONTRACT_SYNC_OFFLINE.md, seções 0 e 2.
//
// REGRAS (as do contrato que valem aqui)
//   - Cada operação nasce com op_id (UUID v7) e device_seq (AUTOINCREMENT da
//     tabela fila: nunca se repete nem volta). Reenviar nunca duplica.
//   - A numeração não pode ter buraco (o servidor responde SEQ_GAP e a fila
//     para): nunca apagar linha da fila e nunca INSERT OR IGNORE/REPLACE nela.
//     Só enfileirar/comandoDeEnfileirar escrevem linha nova.
//   - Nada sai da fila por erro de rede, de login ou do lote inteiro. Só sai
//     com resposta do servidor PARA AQUELA operação: aplicada, repetida,
//     pendente (gravada com algo a conferir) ou rejeitada.
//   - Ordem: o lote é sempre o começo da fila, contíguo. Uma operação em
//     "adiar" segura as seguintes até a hora dela (o servidor também segura).
//   - Lote de até 100 operações e 1 MB.
//   - Quem enfileira pode gravar outras coisas no MESMO lote (comandoDeEnfileirar):
//     venda e baixa local, por exemplo, tudo ou nada.
// ============================================================

import type { AdaptadorDoBanco, Comando } from './adaptador';
import { comandosDaLicencaNova } from './licencaLocal';

// ------------------------------------------------------------
// Tipos
// ------------------------------------------------------------

export type TipoDeOperacao =
  | 'venda.criar'
  | 'cliente.criar'
  | 'caixa.abrir'
  | 'caixa.sangria'
  | 'caixa.suprimento'
  | 'estoque.entrada'
  | 'estoque.ajuste';

/** Status na fila local (CHECK da tabela fila, esquema v1). */
export type StatusNaFila = 'pendente' | 'adiar' | 'aplicada' | 'repetida' | 'pendencia' | 'rejeitada';

/** Saíram da fila (o servidor respondeu por elas). */
export const STATUS_FINAIS: StatusNaFila[] = ['aplicada', 'repetida', 'pendencia', 'rejeitada'];

export interface NovaOperacao {
  tipo: TipoDeOperacao;
  payload: Record<string, unknown>;
  sessaoLocalId?: string | null;
  userId?: string | null;
  /** Hora da operação no aparelho. Padrão: agora. */
  feitoEm?: Date;
  /** Fuso IANA. Padrão: o do aparelho. */
  fuso?: string;
  /** op_id já gerado (para quem precisa do id antes de enfileirar). */
  opId?: string;
}

export interface OperacaoNaFila {
  device_seq: number;
  op_id: string;
  tipo: string;
  feito_em: string;
  fuso: string;
  sessao_local_id: string | null;
  user_id: string | null;
  payload: string;
  status: StatusNaFila;
  tentativas: number;
  proxima_em: string | null;
  server_id: string | null;
  resposta: string | null;
  criado_em: string;
}

export interface ResultadoDoServidor {
  op_id: string | null;
  status: 'aplicada' | 'repetida' | 'pendente' | 'rejeitada' | 'adiar' | string;
  server_id?: string | null;
  pendencias?: unknown[];
  erro?: { code?: string; mensagem?: string; retry_after?: number } | null;
  /** ap-37: caixa.abrir que caiu numa sessão já aberta na empresa (contrato §3). */
  juntada?: boolean;
}

export interface RespostaDoPush {
  resultados: ResultadoDoServidor[];
  licenca?: string | null;
  pull_sugerido?: boolean;
}

export interface OperacaoDoLote {
  op_id: string;
  device_seq: number;
  tipo: string;
  feito_em: string;
  fuso: string;
  sessao_local_id: string | null;
  user_id: string | null;
  payload: unknown;
}

export interface LoteDoPush {
  device_id: string;
  ops: OperacaoDoLote[];
  /**
   * ap-15 (Aura-backend, migration 508): quantas operações esperam para subir,
   * contadas antes do lote, e a hora da mais velha. Opcionais: o servidor só
   * guarda para o painel de saúde (tela Aparelhos); não entram no hash.
   */
  fila?: number;
  fila_desde?: string | null;
}

/** Quem fala com o servidor. Erro do lote inteiro: lançar objeto com `status` e `data.code` (ApiError do app). */
export interface ServidorDaFila {
  push(lote: LoteDoPush): Promise<RespostaDoPush>;
}

// ------------------------------------------------------------
// op_id (UUID v7) e hora com fuso
// ------------------------------------------------------------

function aleatorios(n: number): Uint8Array {
  const b = new Uint8Array(n);
  const c: any = typeof globalThis !== 'undefined' ? (globalThis as any).crypto : undefined;
  if (c && typeof c.getRandomValues === 'function') return c.getRandomValues(b);
  // Sem crypto (não deveria acontecer no Electron nem no Node 19+).
  for (let i = 0; i < n; i++) b[i] = Math.floor(Math.random() * 256);
  return b;
}

/** UUID v7: 48 bits de milissegundos + aleatório. Ordena por hora de criação. */
export function uuidV7(agora: number = Date.now()): string {
  const b = aleatorios(16);
  let ms = Math.max(0, Math.trunc(agora));
  for (let i = 5; i >= 0; i--) {
    b[i] = ms % 256;
    ms = Math.floor(ms / 256);
  }
  b[6] = (b[6] & 0x0f) | 0x70;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** "2026-12-05T14:32:10.512-03:00": hora local do aparelho com o deslocamento. */
export function horaComFuso(d: Date): string {
  const off = -d.getTimezoneOffset();
  const sinal = off >= 0 ? '+' : '-';
  const abs = Math.abs(off);
  const p = (n: number, t = 2) => String(n).padStart(t, '0');
  return (
    `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}.${p(d.getMilliseconds(), 3)}` +
    `${sinal}${p(Math.floor(abs / 60))}:${p(abs % 60)}`
  );
}

export function fusoDoAparelho(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Sao_Paulo';
  } catch {
    return 'America/Sao_Paulo';
  }
}

// ------------------------------------------------------------
// Enfileirar
// ------------------------------------------------------------

/**
 * O INSERT da operação, para ir no mesmo lote de outras gravações. O
 * device_seq sai do AUTOINCREMENT (ultimoId do resultado do comando).
 */
export function comandoDeEnfileirar(op: NovaOperacao, agora: Date = new Date()): { comando: Comando; opId: string } {
  const opId = op.opId || uuidV7(agora.getTime());
  const feito = op.feitoEm ?? agora;
  return {
    opId,
    comando: {
      sql: `INSERT INTO fila (op_id, tipo, feito_em, fuso, sessao_local_id, user_id, payload, status, criado_em)
            VALUES (?, ?, ?, ?, ?, ?, ?, 'pendente', ?)`,
      params: [
        opId, op.tipo, horaComFuso(feito), op.fuso || fusoDoAparelho(), op.sessaoLocalId ?? null, op.userId ?? null,
        JSON.stringify(op.payload ?? {}), agora.toISOString(),
      ],
    },
  };
}

/** Enfileira uma operação sozinha. Devolve op_id e device_seq. */
export async function enfileirar(db: AdaptadorDoBanco, op: NovaOperacao, agora: Date = new Date()): Promise<{ opId: string; deviceSeq: number }> {
  const { comando, opId } = comandoDeEnfileirar(op, agora);
  const [r] = await db.lote([comando]);
  return { opId, deviceSeq: Number(r.ultimoId) };
}

// ------------------------------------------------------------
// Envio
// ------------------------------------------------------------

export const MAX_OPS_POR_LOTE = 100;
export const MAX_BYTES_POR_LOTE = 1024 * 1024;
/** Espera de um "adiar" sem retry_after, e o teto de qualquer espera. */
export const ESPERA_PADRAO_S = 30;
export const ESPERA_MAXIMA_S = 3600;

export type CodigoDeParada =
  | 'DEVICE_REVOKED'
  | 'DEVICE_NOT_FOUND'
  | 'SYNC_DISABLED'
  | 'CLIENT_TOO_OLD'
  | 'SEQ_GAP'
  | 'LOTE_GRANDE'
  | 'LOTE_INVALIDO'
  | 'SYNC_NAO_PRONTO'
  | 'SEM_CONEXAO'
  | 'ERRO_DO_SERVIDOR'
  | 'SESSAO';

/** O lote inteiro não foi (nada saiu da fila). `tentarDeNovo` diz se insistir sozinho faz sentido. */
export class EnvioParado extends Error {
  constructor(public codigo: CodigoDeParada, public tentarDeNovo: boolean, public causa?: unknown, public detalhes?: Record<string, unknown>) {
    super(`Envio da fila parado: ${codigo}`);
    this.name = 'EnvioParado';
  }
}

export interface OpcoesDoEnvio {
  agora?: () => Date;
  /** Teto de lotes numa chamada. Padrão 20 (2.000 operações). */
  maxLotes?: number;
  /** ap-32: depois de cada lote gravado, quantas saíram da fila até agora (faixa "3 de 7"). */
  aoLote?: (enviadasAteAgora: number) => void;
}

export interface ResultadoDoEnvio {
  enviadas: number;
  /** Quantas saíram da fila nesta chamada, por status final. */
  porStatus: Partial<Record<StatusNaFila, number>>;
  lotes: number;
  licencaNova: boolean;
  pullSugerido: boolean;
  /** Próxima operação esperando hora (adiar), ou null. */
  proximaEm: string | null;
}

const PRONTAS = `SELECT * FROM fila WHERE status IN ('pendente', 'adiar') ORDER BY device_seq LIMIT ?`;

function paraOpDoLote(o: OperacaoNaFila): OperacaoDoLote {
  let payload: unknown = {};
  try { payload = JSON.parse(o.payload); } catch { payload = {}; }
  return {
    op_id: o.op_id, device_seq: Number(o.device_seq), tipo: o.tipo, feito_em: o.feito_em, fuso: o.fuso,
    sessao_local_id: o.sessao_local_id, user_id: o.user_id, payload,
  };
}

/** Começo da fila que cabe num lote (contíguo, até 100 e 1 MB). */
function montarLote(linhas: OperacaoNaFila[]): OperacaoDoLote[] {
  const ops: OperacaoDoLote[] = [];
  let bytes = 64;
  for (const l of linhas) {
    const op = paraOpDoLote(l);
    const tam = new TextEncoder().encode(JSON.stringify(op)).length + 1;
    if (ops.length && bytes + tam > MAX_BYTES_POR_LOTE) break;
    if (ops.length && op.device_seq !== ops[ops.length - 1].device_seq + 1) break;
    ops.push(op);
    bytes += tam;
    if (ops.length >= MAX_OPS_POR_LOTE) break;
  }
  return ops;
}

function codigoDoErro(e: any): string | null {
  return (e && e.data && typeof e.data.code === 'string' && e.data.code) || (e && typeof e.code === 'string' && e.code) || null;
}

/** Erro do lote inteiro → EnvioParado (nada sai da fila). */
export function classificarErroDoLote(e: any): EnvioParado {
  if (e instanceof EnvioParado) return e;
  const status = Number(e && e.status) || 0;
  const codigo = codigoDoErro(e);
  const detalhes = (e && e.data && typeof e.data === 'object' ? e.data : undefined) as Record<string, unknown> | undefined;
  if (codigo === 'DEVICE_REVOKED') return new EnvioParado('DEVICE_REVOKED', false, e, detalhes);
  if (codigo === 'DEVICE_NOT_FOUND') return new EnvioParado('DEVICE_NOT_FOUND', false, e, detalhes);
  if (status === 423 || codigo === 'SYNC_DISABLED') return new EnvioParado('SYNC_DISABLED', true, e, detalhes);
  if (status === 426 || codigo === 'CLIENT_TOO_OLD') return new EnvioParado('CLIENT_TOO_OLD', false, e, detalhes);
  if (codigo === 'SEQ_GAP') return new EnvioParado('SEQ_GAP', false, e, detalhes);
  if (codigo === 'LOTE_GRANDE') return new EnvioParado('LOTE_GRANDE', false, e, detalhes);
  if (codigo === 'LOTE_INVALIDO') return new EnvioParado('LOTE_INVALIDO', false, e, detalhes);
  if (codigo === 'SYNC_NAO_PRONTO') return new EnvioParado('SYNC_NAO_PRONTO', true, e, detalhes);
  if (status === 401) return new EnvioParado('SESSAO', true, e, detalhes);
  if (status === 0 || (e && e.isNetworkError)) return new EnvioParado('SEM_CONEXAO', true, e, detalhes);
  return new EnvioParado('ERRO_DO_SERVIDOR', true, e, detalhes);
}

/** Espera exponencial depois de N falhas seguidas do lote: 5 s, 10 s, 20 s... teto de 5 minutos. */
export function esperaDepoisDeFalhas(falhas: number): number {
  const n = Math.max(1, Math.trunc(falhas));
  return Math.min(5 * 60 * 1000, 5000 * 2 ** (n - 1));
}

const STATUS_DO_SERVIDOR: Record<string, StatusNaFila> = {
  aplicada: 'aplicada',
  repetida: 'repetida',
  pendente: 'pendencia',
  rejeitada: 'rejeitada',
};

/**
 * Sobe a fila em lotes até acabar, até a próxima operação estar esperando
 * hora, ou até um erro do lote. Erro do lote inteiro vira EnvioParado e nada
 * muda na fila. A resposta de cada lote é gravada num lote só do banco.
 */
export async function enviarFila(db: AdaptadorDoBanco, servidor: ServidorDaFila, deviceId: string, opts: OpcoesDoEnvio = {}): Promise<ResultadoDoEnvio> {
  const agora = opts.agora ?? (() => new Date());
  const maxLotes = Math.max(1, Math.trunc(opts.maxLotes ?? 20));
  const out: ResultadoDoEnvio = { enviadas: 0, porStatus: {}, lotes: 0, licencaNova: false, pullSugerido: false, proximaEm: null };
  let reenviarDe: number | null = null;

  while (out.lotes < maxLotes) {
    let linhas: OperacaoNaFila[];
    if (reenviarDe !== null) {
      // SEQ_GAP: o servidor quer desde esperado_seq; as que já saíram vão de
      // novo (ele responde "repetida" pelo op_id).
      linhas = await db.todos<OperacaoNaFila>('SELECT * FROM fila WHERE device_seq >= ? ORDER BY device_seq LIMIT ?', [reenviarDe, MAX_OPS_POR_LOTE]);
    } else {
      linhas = await db.todos<OperacaoNaFila>(PRONTAS, [MAX_OPS_POR_LOTE]);
    }
    if (!linhas.length) break;
    const primeira = linhas[0];
    // Hora marcada mais longe que a espera máxima = relógio do aparelho estava
    // adiantado quando o servidor pediu para esperar: vale como vencida.
    const limite = new Date(agora().getTime() + ESPERA_MAXIMA_S * 1000).toISOString();
    if (reenviarDe === null && primeira.status === 'adiar' && primeira.proxima_em
      && primeira.proxima_em > agora().toISOString() && primeira.proxima_em <= limite) {
      out.proximaEm = primeira.proxima_em;
      break;
    }
    const ops = montarLote(linhas);
    const contagem = await contagemParaOServidor(db);

    let resposta: RespostaDoPush;
    try {
      resposta = await servidor.push({ device_id: deviceId, ops, ...contagem });
    } catch (e) {
      const parado = classificarErroDoLote(e);
      const esperado = Number(parado.detalhes && (parado.detalhes as any).esperado_seq);
      // SEQ_GAP: reenviar a partir do esperado_seq, uma vez, se a fila ainda tem esse começo.
      if (parado.codigo === 'SEQ_GAP' && reenviarDe === null && Number.isSafeInteger(esperado) && esperado > 0 && esperado < ops[0].device_seq) {
        const tem = await db.um('SELECT 1 FROM fila WHERE device_seq = ?', [esperado]);
        if (tem) {
          reenviarDe = esperado;
          continue;
        }
      }
      throw parado;
    }
    if (!resposta || typeof resposta !== 'object' || !Array.isArray(resposta.resultados)) {
      // 200 sem corpo de resultados: nada sai da fila.
      throw new EnvioParado('ERRO_DO_SERVIDOR', true, resposta);
    }
    out.lotes++;
    reenviarDe = null;

    const doLote = new Map(ops.map((o) => [o.op_id, o]));
    const jaFinal = new Set(linhas.filter((l) => STATUS_FINAIS.includes(l.status)).map((l) => l.op_id));
    const comandos: Comando[] = [];
    const agoraMs = agora().getTime();
    let adiou = false;
    for (const r of resposta.resultados) {
      if (!r || typeof r.op_id !== 'string' || !doLote.has(r.op_id)) continue;
      doLote.delete(r.op_id);
      const final = STATUS_DO_SERVIDOR[r.status];
      const guardar = JSON.stringify({
        status: r.status, pendencias: r.pendencias ?? [], erro: r.erro ?? null,
        ...(r.juntada === true ? { juntada: true } : {}),
      });
      if (final) {
        // Já final aqui (reenvio por SEQ_GAP) não muda de novo.
        comandos.push({
          sql: `UPDATE fila SET status = ?, server_id = COALESCE(?, server_id), resposta = ?, proxima_em = NULL
                WHERE op_id = ? AND status IN ('pendente', 'adiar')`,
          params: [final, r.server_id ?? null, guardar, r.op_id],
        });
        // ap-13a: cliente criada aqui ganhou o id do servidor (mesmo se a
        // linha já era final: reenvio por SEQ_GAP devolve o mesmo server_id).
        const op = ops.find((o) => o.op_id === r.op_id);
        const localId = op && op.tipo === 'cliente.criar' && op.payload && typeof op.payload === 'object'
          ? (op.payload as any).customer_local_id : null;
        if (final !== 'rejeitada' && typeof localId === 'string' && localId && typeof r.server_id === 'string' && r.server_id) {
          comandos.push(...comandosDoClienteCriado(localId, r.server_id));
        }
        // ap-37: caixa aberto aqui sem internet ganhou a sessão do servidor
        // (nova ou a que já estava aberta, "juntada").
        if (op && op.tipo === 'caixa.abrir' && op.sessao_local_id) {
          const serverId = final !== 'rejeitada' && typeof r.server_id === 'string' && r.server_id ? r.server_id : null;
          comandos.push(...comandosDoCaixaAberto(op.sessao_local_id, serverId, juntadaDoResultado(r), agora()));
        }
        if (!jaFinal.has(r.op_id)) {
          out.porStatus[final] = (out.porStatus[final] ?? 0) + 1;
          out.enviadas++;
        }
      } else if (!jaFinal.has(r.op_id)) {
        // adiar (ou status que o app não conhece: trata como adiar).
        adiou = true;
        const s = Number(r.erro && r.erro.retry_after);
        const espera = Math.min(ESPERA_MAXIMA_S, Number.isFinite(s) && s > 0 ? s : ESPERA_PADRAO_S);
        comandos.push({
          sql: `UPDATE fila SET status = 'adiar', tentativas = tentativas + 1, proxima_em = ?, resposta = ?
                WHERE op_id = ? AND status IN ('pendente', 'adiar')`,
          params: [new Date(agoraMs + espera * 1000).toISOString(), guardar, r.op_id],
        });
      }
    }
    if (typeof resposta.licenca === 'string' && resposta.licenca) {
      // ap-33: o texto e a validade nova juntos (antes só o texto).
      comandos.push(...comandosDaLicencaNova(resposta.licenca));
      out.licencaNova = true;
    }
    if (resposta.pull_sugerido) out.pullSugerido = true;
    if (comandos.length) await db.lote(comandos);
    if (opts.aoLote) { try { opts.aoLote(out.enviadas); } catch { /* a tela não derruba o envio */ } }
    // Operação do lote sem resposta fica como estava; a ordem segura as seguintes.
    for (const id of jaFinal) doLote.delete(id);
    if (adiou || doLote.size) {
      const prox = await db.um<{ proxima_em: string | null }>(`SELECT proxima_em FROM fila WHERE status IN ('pendente', 'adiar') ORDER BY device_seq LIMIT 1`);
      out.proximaEm = prox ? prox.proxima_em : null;
      break;
    }
  }
  return out;
}

// ------------------------------------------------------------
// Cliente criada no aparelho (ap-13a)
// ------------------------------------------------------------

/**
 * Resposta do push para um cliente.criar (aplicada, repetida ou pendente):
 * guarda local → server_id no mapa e na cópia local. A linha local NÃO é
 * apagada aqui: quem a troca pela do servidor é a descida (ids_locais). Se a
 * cliente foi juntada com uma de outra loja do mesmo dono, ela nunca desce, e
 * a cópia local fica, já com o server_id.
 */
export function comandosDoClienteCriado(localId: string, serverId: string): Comando[] {
  const juntado = serverId.toLowerCase() !== localId.toLowerCase() ? 1 : 0;
  return [
    {
      sql: `INSERT INTO mapa_ids (local_id, entidade, server_id, juntado) VALUES (?, 'cliente', ?, ?)
            ON CONFLICT (local_id) DO UPDATE SET server_id = excluded.server_id, juntado = excluded.juntado`,
      params: [localId, serverId, juntado],
    },
    {
      sql: `UPDATE clientes SET dados = json_set(dados, '$.server_id', ?, '$.juntado', json(?)) WHERE id = ? AND local = 1`,
      params: [serverId, juntado ? 'true' : 'false', localId],
    },
  ];
}

// ------------------------------------------------------------
// Caixa aberto no aparelho (ap-37)
// ------------------------------------------------------------

/** Meta: hora em que o servidor respondeu pelo caixa.abrir da sessão aberta aqui (caixaLocal.ts). */
export const META_CAIXA_RESPONDIDO_EM = 'caixa_sessao_respondida_em';

/** A sessão era outra (já aberta na empresa): `juntada` na resposta ou a pendência CAIXA_JUNTADO. */
export function juntadaDoResultado(r: ResultadoDoServidor): boolean {
  if (r.juntada === true) return true;
  return Array.isArray(r.pendencias) && r.pendencias.some((p: any) => p && p.tipo === 'CAIXA_JUNTADO');
}

/**
 * Resposta do push para um caixa.abrir: a sessão local ganha o id da sessão
 * do servidor (sessoes_caixa.server_id e mapa_ids, entidade sessao_caixa) e
 * a hora da resposta fica guardada (a conciliação com o status do servidor
 * não fecha o caixa daqui com um status pedido antes desta resposta).
 * Recusada (serverId null): só a hora.
 */
export function comandosDoCaixaAberto(sessaoLocalId: string, serverId: string | null, juntada: boolean, agora: Date): Comando[] {
  const comandos: Comando[] = [{
    sql: 'INSERT INTO meta (chave, valor) VALUES (?, ?) ON CONFLICT (chave) DO UPDATE SET valor = excluded.valor',
    params: [META_CAIXA_RESPONDIDO_EM, agora.toISOString()],
  }];
  if (!serverId) return comandos;
  comandos.push(
    { sql: 'UPDATE sessoes_caixa SET server_id = ? WHERE sessao_local_id = ?', params: [serverId, sessaoLocalId] },
    {
      sql: `INSERT INTO mapa_ids (local_id, entidade, server_id, juntado) VALUES (?, 'sessao_caixa', ?, ?)
            ON CONFLICT (local_id) DO UPDATE SET server_id = excluded.server_id, juntado = MAX(mapa_ids.juntado, excluded.juntado)`,
      params: [sessaoLocalId, serverId, juntada ? 1 : 0],
    },
  );
  return comandos;
}

/** Evita dois envios ao mesmo tempo (timer, botão "Enviar agora", fim da venda). */
export function envioUmPorVez() {
  let atual: Promise<ResultadoDoEnvio> | null = null;
  return (db: AdaptadorDoBanco, servidor: ServidorDaFila, deviceId: string, opts?: OpcoesDoEnvio): Promise<ResultadoDoEnvio> => {
    if (atual) return atual;
    atual = enviarFila(db, servidor, deviceId, opts).finally(() => { atual = null; });
    return atual;
  };
}

// ------------------------------------------------------------
// Para a tela (faixa de conexão, ap-32; Não enviadas)
// ------------------------------------------------------------

export interface ResumoDaFila {
  /** Esperando subir (pendente + adiar). */
  aEnviar: number;
  /** ap-32: destas, quantas são vendas (venda.criar), para a faixa dizer "7 vendas guardadas". */
  vendasAEnviar: number;
  /** Subiram com algo para conferir. */
  comPendencia: number;
  /** O servidor recusou (lista "Não enviadas"). */
  rejeitadas: number;
  /** Hora da operação mais antiga ainda a enviar. */
  maisAntiga: string | null;
}

export async function resumoDaFila(db: AdaptadorDoBanco): Promise<ResumoDaFila> {
  const r = await db.um<{ a: number; v: number; p: number; r: number; m: string | null }>(
    `SELECT
       SUM(CASE WHEN status IN ('pendente', 'adiar') THEN 1 ELSE 0 END) AS a,
       SUM(CASE WHEN status IN ('pendente', 'adiar') AND tipo = 'venda.criar' THEN 1 ELSE 0 END) AS v,
       SUM(CASE WHEN status = 'pendencia' THEN 1 ELSE 0 END) AS p,
       SUM(CASE WHEN status = 'rejeitada' THEN 1 ELSE 0 END) AS r,
       MIN(CASE WHEN status IN ('pendente', 'adiar') THEN criado_em END) AS m
     FROM fila`,
  );
  return { aEnviar: Number(r?.a ?? 0), vendasAEnviar: Number(r?.v ?? 0), comPendencia: Number(r?.p ?? 0), rejeitadas: Number(r?.r ?? 0), maisAntiga: r?.m ?? null };
}

/**
 * ap-15: a fila como o servidor guarda no painel de saúde ({ fila, fila_desde }).
 * Falhou a contagem: {} (o push e o pull seguem sem ela).
 */
export async function contagemParaOServidor(db: AdaptadorDoBanco): Promise<{ fila?: number; fila_desde?: string | null }> {
  try {
    const r = await resumoDaFila(db);
    return { fila: r.aEnviar, fila_desde: r.aEnviar > 0 ? r.maisAntiga : null };
  } catch {
    return {};
  }
}

/** Operações ainda não confirmadas (o ap-20 soma o estoque delas ao saldo que desceu). */
export async function operacoesNaoConfirmadas(db: AdaptadorDoBanco, tipo?: TipoDeOperacao): Promise<OperacaoNaFila[]> {
  return tipo
    ? db.todos<OperacaoNaFila>(`SELECT * FROM fila WHERE status IN ('pendente', 'adiar') AND tipo = ? ORDER BY device_seq`, [tipo])
    : db.todos<OperacaoNaFila>(`SELECT * FROM fila WHERE status IN ('pendente', 'adiar') ORDER BY device_seq`);
}

// ------------------------------------------------------------
// Servidor de verdade (services/api)
// ------------------------------------------------------------

type Pedir = <T>(path: string, opts?: { method?: string; body?: unknown; headers?: Record<string, string>; retry?: number; timeout?: number }) => Promise<T>;

/** POST /companies/:id/sync/push com o X-Aura-Device. `pedir` é o request() de services/api. */
export function criarServidorDaFila(pedir: Pedir, companyId: string): ServidorDaFila {
  return {
    push: (lote) =>
      pedir<RespostaDoPush>('/companies/' + encodeURIComponent(companyId) + '/sync/push', {
        method: 'POST',
        body: lote,
        headers: { 'X-Aura-Device': lote.device_id },
        // Sem repetição automática: quem chama decide (esperaDepoisDeFalhas).
        retry: 0,
        timeout: 60000,
      }),
  };
}
