// ============================================================
// AURA. — Adaptador do banco local (card ap-17, 12/12/2026)
//
// Plano Apps Aura, núcleo offline. É a ÚNICA porta que o resto do código
// offline usa para falar com o SQLite do aparelho. Fila, cadastro, saldo e
// sincronização escrevem contra AdaptadorDoBanco e não sabem onde o banco
// mora; só a peça que cria o adaptador muda entre os aparelhos:
//
//   - Desktop, processo principal do Electron: criarAdaptadorSincrono() com
//     better-sqlite3 (ou better-sqlite3-multiple-ciphers, para cifrar).
//   - Desktop, tela (renderer): criarAdaptadorIpc() em ipcBanco.ts, que manda
//     cada chamada para o processo principal.
//   - Celular (depois): um adaptador com expo-sqlite com a mesma interface.
//   - Testes: criarAdaptadorSincrono() com node:sqlite (DatabaseSync).
//
// REGRAS
//   - API assíncrona sempre, mesmo quando o motor é síncrono: assim o IPC do
//     desktop e o expo-sqlite do celular cabem sem mudar quem chama.
//   - Parâmetro posicional (?), nunca concatenar valor no SQL.
//   - Escrita que precisa ser tudo-ou-nada usa lote([...]): funciona igual em
//     todo lugar, inclusive pela ponte IPC. transacao(fn) (com leitura no
//     meio) é para código que roda ao lado do banco; pela ponte IPC ela não
//     existe (ver ipcBanco.ts).
//   - Este arquivo NÃO importa módulo nativo. O objeto do banco é injetado.
// ============================================================

import { migrar, ExecutorDoBanco, OpcoesDeMigracao } from './esquema';

/** O que pode ir num "?". boolean vira 0/1 e undefined vira NULL. */
export type ParametroSql = string | number | bigint | boolean | null | undefined | Uint8Array;

export interface ResultadoDaExecucao {
  /** Linhas inseridas, alteradas ou apagadas. */
  alteradas: number;
  /** rowid da última linha inserida (fila.device_seq, por exemplo). */
  ultimoId: number | null;
}

export interface Comando {
  sql: string;
  params?: ParametroSql[];
}

export type Linha = Record<string, unknown>;

export interface AdaptadorDoBanco {
  /** INSERT/UPDATE/DELETE de um comando só. */
  executar(sql: string, params?: ParametroSql[]): Promise<ResultadoDaExecucao>;
  /** Primeira linha, ou undefined. */
  um<T = Linha>(sql: string, params?: ParametroSql[]): Promise<T | undefined>;
  /** Todas as linhas. */
  todos<T = Linha>(sql: string, params?: ParametroSql[]): Promise<T[]>;
  /** Vários comandos de escrita, tudo ou nada. Portável (inclusive IPC). */
  lote(comandos: Comando[]): Promise<ResultadoDaExecucao[]>;
  /**
   * Transação com leitura e escrita no meio. Use SEMPRE o `tx` recebido lá
   * dentro: chamar o adaptador de fora enquanto a transação está aberta fica
   * esperando ela terminar (ver criarAdaptadorSincrono). transacao dentro de
   * transacao não abre outro BEGIN: vira SAVEPOINT, e o erro de dentro só
   * desfaz a parte de dentro (se quem está fora pegar o erro).
   */
  transacao<T>(fn: (tx: AdaptadorDoBanco) => Promise<T>): Promise<T>;
  fechar(): Promise<void>;
}

/** Adaptador que roda ao lado do banco e aceita SQL com vários comandos (migração). */
export interface AdaptadorLocal extends AdaptadorDoBanco {
  /** Vários comandos sem parâmetro e sem retorno (o SQL das migrações). */
  script(sql: string): Promise<void>;
}

// ------------------------------------------------------------
// Erro que atravessa a ponte IPC
// ------------------------------------------------------------

export interface ErroSerializado {
  nome: string;
  mensagem: string;
  /** code do driver (ERR_SQLITE_ERROR no node:sqlite, SQLITE_CONSTRAINT_UNIQUE no better-sqlite3) ou nosso. */
  codigo?: string;
  /** Código numérico estendido do SQLite, quando o driver dá (2067 = UNIQUE). */
  codigoSqlite?: number;
}

export class ErroDoBanco extends Error {
  code?: string;
  errcode?: number;
  constructor(mensagem: string, codigo?: string, codigoSqlite?: number) {
    super(mensagem);
    this.name = 'ErroDoBanco';
    if (codigo !== undefined) this.code = codigo;
    if (codigoSqlite !== undefined) this.errcode = codigoSqlite;
  }
}

export function serializarErro(e: unknown): ErroSerializado {
  if (e && typeof e === 'object') {
    const o = e as { name?: unknown; message?: unknown; code?: unknown; errcode?: unknown };
    const s: ErroSerializado = {
      nome: typeof o.name === 'string' ? o.name : 'Error',
      mensagem: typeof o.message === 'string' ? o.message : String(e),
    };
    if (typeof o.code === 'string') s.codigo = o.code;
    if (typeof o.errcode === 'number') s.codigoSqlite = o.errcode;
    return s;
  }
  return { nome: 'Error', mensagem: String(e) };
}

export function desserializarErro(s: ErroSerializado): ErroDoBanco {
  const e = new ErroDoBanco(s.mensagem, s.codigo, s.codigoSqlite);
  if (s.nome && s.nome !== 'Error') e.name = s.nome;
  return e;
}

// ------------------------------------------------------------
// Motor síncrono: node:sqlite e better-sqlite3 têm o mesmo formato
// ------------------------------------------------------------

/** O pedaço de node:sqlite (DatabaseSync) / better-sqlite3 (Database) que usamos. */
export interface DriverSincrono {
  exec(sql: string): unknown;
  prepare(sql: string): {
    run(...params: unknown[]): { changes: number | bigint; lastInsertRowid: number | bigint };
    get(...params: unknown[]): unknown;
    all(...params: unknown[]): unknown[];
  };
  close(): unknown;
}

export interface OpcoesDoAdaptadorSincrono {
  /** Quanto esperar (ms) se outra conexão estiver escrevendo. Padrão 5000. */
  esperaSeOcupadoMs?: number;
}

function normalizar(params: ParametroSql[] = []): unknown[] {
  // Os dois drivers recusam undefined e boolean; o SQLite não tem boolean.
  return params.map((p) => (p === undefined ? null : typeof p === 'boolean' ? (p ? 1 : 0) : p));
}

function paraNumero(v: number | bigint | null | undefined): number | null {
  if (v === null || v === undefined) return null;
  return typeof v === 'bigint' ? Number(v) : v;
}

// node:sqlite devolve linha com protótipo nulo; uma cópia simples deixa a
// linha igual nos dois drivers e segura para clonar pela ponte IPC.
function linha<T>(r: unknown): T {
  return { ...(r as object) } as T;
}

/**
 * Adaptador sobre um banco síncrono já aberto (o arquivo é aberto por quem
 * chama, que é quem sabe o caminho e a chave de cifra).
 *
 * Todas as chamadas passam por uma fila: enquanto uma transacao(fn) está
 * aberta (fn pode ter await no meio), o resto espera em vez de cair dentro
 * dela. Sem isso uma venda gravada por outra parte do app no meio de uma
 * transação que depois volta atrás sumiria junto. O preço: dentro de fn, use o
 * `tx`, não o adaptador de fora (que ficaria esperando a própria transação).
 */
export function criarAdaptadorSincrono(db: DriverSincrono, opts: OpcoesDoAdaptadorSincrono = {}): AdaptadorLocal {
  const espera = Math.max(0, Math.trunc(opts.esperaSeOcupadoMs ?? 5000));
  // WAL: leitura não trava escrita e vice-versa, e uma queda no meio de uma
  // gravação não corrompe o arquivo (o -wal é descartado ou reaplicado).
  db.exec('PRAGMA journal_mode = WAL');
  // O SQLite vem com chave estrangeira DESLIGADA por conexão; ligamos sempre.
  db.exec('PRAGMA foreign_keys = ON');
  // Outra conexão escrevendo (backup, segundo processo): espera em vez de
  // falhar na hora com SQLITE_BUSY.
  db.exec(`PRAGMA busy_timeout = ${espera}`);
  // NORMAL em WAL: não corrompe em queda de energia; no pior caso perde a
  // última transação antes do checkpoint. FULL faria um fsync por venda, o
  // que pesa em PC de loja com HD. A fila sobe ao servidor logo em seguida.
  db.exec('PRAGMA synchronous = NORMAL');

  let fechado = false;
  let vez: Promise<unknown> = Promise.resolve();
  let savepoints = 0;

  function naVez<T>(f: () => T | Promise<T>): Promise<T> {
    const p = vez.then(() => {
      if (fechado) throw new ErroDoBanco('O banco local já foi fechado.', 'BANCO_FECHADO');
      return f();
    });
    vez = p.catch(() => undefined);
    return p;
  }

  const executar = (sql: string, params?: ParametroSql[]): ResultadoDaExecucao => {
    const r = db.prepare(sql).run(...normalizar(params));
    return { alteradas: paraNumero(r.changes) ?? 0, ultimoId: paraNumero(r.lastInsertRowid) };
  };
  const um = <T,>(sql: string, params?: ParametroSql[]): T | undefined => {
    const r = db.prepare(sql).get(...normalizar(params));
    return r === undefined || r === null ? undefined : linha<T>(r);
  };
  const todos = <T,>(sql: string, params?: ParametroSql[]): T[] =>
    db.prepare(sql).all(...normalizar(params)).map((r) => linha<T>(r));

  const loteDentro = (comandos: Comando[]) => comandos.map((c) => executar(c.sql, c.params));

  // Lote síncrono: roda inteiro sem ceder a vez, então não precisa de fila
  // de transação. BEGIN IMMEDIATE pega a trava de escrita já no início.
  const loteNovo = (comandos: Comando[]): ResultadoDaExecucao[] => {
    db.exec('BEGIN IMMEDIATE');
    try {
      const r = loteDentro(comandos);
      db.exec('COMMIT');
      return r;
    } catch (e) {
      try { db.exec('ROLLBACK'); } catch { /* ja caiu */ }
      throw e;
    }
  };

  // Dentro de uma transação aberta: SAVEPOINT em vez de outro BEGIN.
  async function comSavepoint<T>(f: () => T | Promise<T>): Promise<T> {
    const nome = `aura_sp_${++savepoints}`;
    db.exec(`SAVEPOINT ${nome}`);
    try {
      const r = await f();
      db.exec(`RELEASE ${nome}`);
      return r;
    } catch (e) {
      try { db.exec(`ROLLBACK TO ${nome}`); db.exec(`RELEASE ${nome}`); } catch { /* ja caiu */ }
      throw e;
    }
  }

  function criarTx(): { tx: AdaptadorDoBanco; encerrar: () => void } {
    let aberta = true;
    const viva = <T,>(f: () => T | Promise<T>): Promise<T> => {
      if (!aberta) return Promise.reject(new ErroDoBanco('Esta transação já terminou; use o adaptador de fora.', 'TRANSACAO_ENCERRADA'));
      return Promise.resolve().then(f);
    };
    const tx: AdaptadorDoBanco = {
      executar: (sql, params) => viva(() => executar(sql, params)),
      um: (sql, params) => viva(() => um(sql, params)),
      todos: (sql, params) => viva(() => todos(sql, params)),
      lote: (comandos) => viva(() => comSavepoint(() => loteDentro(comandos))),
      transacao: (fn) => viva(() => comSavepoint(() => fn(tx))),
      fechar: () => Promise.reject(new ErroDoBanco('Não dá para fechar o banco dentro de uma transação.', 'TRANSACAO_ABERTA')),
    };
    return { tx, encerrar: () => { aberta = false; } };
  }

  return {
    executar: (sql, params) => naVez(() => executar(sql, params)),
    um: (sql, params) => naVez(() => um(sql, params)),
    todos: (sql, params) => naVez(() => todos(sql, params)),
    lote: (comandos) => naVez(() => loteNovo(comandos)),
    transacao: (fn) =>
      naVez(async () => {
        const { tx, encerrar } = criarTx();
        db.exec('BEGIN IMMEDIATE');
        try {
          const r = await fn(tx);
          db.exec('COMMIT');
          return r;
        } catch (e) {
          try { db.exec('ROLLBACK'); } catch { /* ja caiu */ }
          throw e;
        } finally {
          encerrar();
        }
      }),
    script: (sql) => naVez(() => { db.exec(sql); }),
    fechar: () =>
      naVez(() => {
        fechado = true;
        db.close();
      }),
  };
}

// ------------------------------------------------------------
// Abertura: migração (ap-16) por cima do adaptador
// ------------------------------------------------------------

/** Ponte para o ExecutorDoBanco que migrar() (esquema.ts) espera. */
export function comoExecutor(a: AdaptadorLocal): ExecutorDoBanco {
  return {
    exec: (sql) => a.script(sql),
    get: <T,>(sql: string, params?: unknown[]) => a.um<T>(sql, params as ParametroSql[]),
  };
}

/**
 * Leva o banco até a última versão e devolve o adaptador pronto. Chamar ANTES
 * de entregar o adaptador ao resto do app (no desktop, no processo principal,
 * antes de registrar o canal IPC): a migração abre a própria transação com
 * BEGIN/COMMIT e não pode ter outra chamada no meio.
 */
export async function abrirBancoLocal<A extends AdaptadorLocal>(adaptador: A, opts: OpcoesDeMigracao = {}): Promise<A> {
  await migrar(comoExecutor(adaptador), opts);
  return adaptador;
}
