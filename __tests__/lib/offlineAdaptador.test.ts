/**
 * @jest-environment node
 */
// ap-17 (12/12/2026): adaptador do banco local num SQLite de verdade, em
// ARQUIVO (node:sqlite, mesmo formato do better-sqlite3 do desktop), e a ponte
// IPC do desktop com uma ponte falsa que chama o handler do principal aqui mesmo.
import fs from 'fs';
import os from 'os';
import path from 'path';
import { criarAdaptadorSincrono, abrirBancoLocal, AdaptadorLocal } from '@/lib/offline/adaptador';
import { criarAdaptadorIpc, tratarPedidoDoBanco, PonteDoBanco, PedidoDoBanco, ERRO_TRANSACAO_IPC } from '@/lib/offline/ipcBanco';
import { VERSAO_ATUAL, Migracao, MIGRACOES } from '@/lib/offline/esquema';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { DatabaseSync } = require('node:sqlite');

let pasta: string;
const abertos: AdaptadorLocal[] = [];

beforeEach(() => {
  pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'aura-ap17-'));
});
afterEach(async () => {
  for (const a of abertos.splice(0)) await a.fechar().catch(() => undefined);
  fs.rmSync(pasta, { recursive: true, force: true });
});

function abrirArquivo(nome = 'aura.db') {
  const arquivo = path.join(pasta, nome);
  const db = new DatabaseSync(arquivo);
  const a = criarAdaptadorSincrono(db);
  abertos.push(a);
  return { arquivo, db, a };
}

const FILA = `INSERT INTO fila (op_id, tipo, feito_em, fuso, payload, criado_em) VALUES (?, 'venda.criar', '2026-12-12T10:00:00-03:00', 'America/Sao_Paulo', '{}', '2026-12-12T13:00:00Z')`;
const contarFila = async (a: { um: AdaptadorLocal['um'] }) => (await a.um<{ n: number }>('SELECT COUNT(*) AS n FROM fila'))!.n;

describe('abertura', () => {
  test('pragmas: WAL, chave estrangeira, busy_timeout e synchronous NORMAL', async () => {
    const { arquivo, a } = abrirArquivo();
    expect(await a.um('PRAGMA journal_mode')).toEqual({ journal_mode: 'wal' });
    expect(await a.um('PRAGMA foreign_keys')).toEqual({ foreign_keys: 1 });
    expect(await a.um('PRAGMA busy_timeout')).toEqual({ timeout: 5000 });
    expect(await a.um('PRAGMA synchronous')).toEqual({ synchronous: 1 });
    await abrirBancoLocal(a);
    expect(fs.existsSync(`${arquivo}-wal`)).toBe(true);
  });

  test('abrirBancoLocal migra pelo adaptador e devolve o mesmo adaptador; reabrir não muda nada', async () => {
    const { arquivo, a } = abrirArquivo();
    expect(await abrirBancoLocal(a)).toBe(a);
    expect(await a.um('PRAGMA user_version')).toEqual({ user_version: VERSAO_ATUAL });
    const tabelas = await a.todos<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name`);
    expect(tabelas.map((t) => t.name)).toEqual(['categorias', 'clientes', 'fila', 'mapa_ids', 'meta', 'produtos', 'saldos', 'sessoes_caixa', 'variantes', 'vendedores']);
    await a.executar(FILA, ['op-1']);
    await a.fechar();

    const b = criarAdaptadorSincrono(new DatabaseSync(arquivo));
    abertos.push(b);
    const copiar = jest.fn();
    await abrirBancoLocal(b, { copiar });
    expect(copiar).not.toHaveBeenCalled();
    expect(await contarFila(b)).toBe(1);
  });

  test('migração nova num banco com dado tira cópia e sobe a versão', async () => {
    const { a } = abrirArquivo();
    await abrirBancoLocal(a);
    await a.executar(FILA, ['op-1']);
    const v2: Migracao = { versao: VERSAO_ATUAL + 1, nome: 'teste', sql: 'ALTER TABLE produtos ADD COLUMN marca TEXT;' };
    const copiar = jest.fn();
    await abrirBancoLocal(a, { copiar, migracoes: [...MIGRACOES, v2] });
    expect(copiar).toHaveBeenCalledWith(VERSAO_ATUAL);
    expect(await a.um('PRAGMA user_version')).toEqual({ user_version: VERSAO_ATUAL + 1 });
  });
});

describe('executar, um e todos', () => {
  test('parâmetro posicional, ultimoId, boolean e undefined', async () => {
    const { a } = abrirArquivo();
    await abrirBancoLocal(a);
    expect(await a.executar(FILA, ['op-1'])).toEqual({ alteradas: 1, ultimoId: 1 });
    expect(await a.executar(FILA, ['op-2'])).toEqual({ alteradas: 1, ultimoId: 2 });
    await a.executar(`INSERT INTO meta (chave, valor) VALUES (?, ?)`, ['x', undefined]);
    expect(await a.um(`SELECT valor FROM meta WHERE chave = ?`, ['x'])).toEqual({ valor: null });
    expect(await a.um(`SELECT ? = 1 AS sim, ? = 0 AS nao`, [true, false])).toEqual({ sim: 1, nao: 1 });
    expect(await a.um(`SELECT * FROM meta WHERE chave = ?`, ['nao-tem'])).toBeUndefined();
    expect((await a.todos<{ op_id: string }>('SELECT op_id FROM fila ORDER BY device_seq')).map((r) => r.op_id)).toEqual(['op-1', 'op-2']);
  });

  test('erro do SQLite chega com code', async () => {
    const { a } = abrirArquivo();
    await abrirBancoLocal(a);
    await a.executar(FILA, ['op-1']);
    await expect(a.executar(FILA, ['op-1'])).rejects.toMatchObject({ message: expect.stringMatching(/UNIQUE/), code: expect.any(String) });
  });

  test('depois de fechar, recusa', async () => {
    const { a } = abrirArquivo();
    await a.fechar();
    await expect(a.um('SELECT 1')).rejects.toMatchObject({ code: 'BANCO_FECHADO' });
  });
});

describe('transacao', () => {
  test('commit: tudo gravado, com leitura no meio', async () => {
    const { a } = abrirArquivo();
    await abrirBancoLocal(a);
    const r = await a.transacao(async (tx) => {
      await tx.executar(FILA, ['op-1']);
      const n = await contarFila(tx);
      await tx.executar(FILA, [`op-${n + 1}`]);
      return n;
    });
    expect(r).toBe(1);
    expect(await contarFila(a)).toBe(2);
  });

  test('rollback: erro no meio desfaz tudo e o erro sobe', async () => {
    const { a } = abrirArquivo();
    await abrirBancoLocal(a);
    await expect(
      a.transacao(async (tx) => {
        await tx.executar(FILA, ['op-1']);
        throw new Error('quebrou');
      }),
    ).rejects.toThrow('quebrou');
    expect(await contarFila(a)).toBe(0);
    // O banco continua usável (nenhuma transação pendurada).
    await a.executar(FILA, ['op-2']);
    expect(await contarFila(a)).toBe(1);
  });

  test('aninhada: não abre outro BEGIN; erro de dentro pego por fora só desfaz a parte de dentro', async () => {
    const { a } = abrirArquivo();
    await abrirBancoLocal(a);
    await a.transacao(async (tx) => {
      await tx.executar(FILA, ['fora']);
      await tx.transacao(async (tx2) => { await tx2.executar(FILA, ['dentro-ok']); });
      await expect(
        tx.transacao(async (tx2) => {
          await tx2.executar(FILA, ['dentro-ruim']);
          throw new Error('so a de dentro');
        }),
      ).rejects.toThrow('so a de dentro');
    });
    expect((await a.todos<{ op_id: string }>('SELECT op_id FROM fila ORDER BY device_seq')).map((r) => r.op_id)).toEqual(['fora', 'dentro-ok']);
  });

  test('aninhada: erro que escapa desfaz a de fora também', async () => {
    const { a } = abrirArquivo();
    await abrirBancoLocal(a);
    await expect(
      a.transacao(async (tx) => {
        await tx.executar(FILA, ['fora']);
        await tx.transacao(async (tx2) => {
          await tx2.executar(FILA, ['dentro']);
          throw new Error('escapou');
        });
      }),
    ).rejects.toThrow('escapou');
    expect(await contarFila(a)).toBe(0);
  });

  test('chamada de fora espera a transação acabar em vez de cair dentro dela', async () => {
    const { a } = abrirArquivo();
    await abrirBancoLocal(a);
    let soltar!: () => void;
    const pausa = new Promise<void>((r) => { soltar = r; });
    const t = a.transacao(async (tx) => {
      await tx.executar(FILA, ['da-transacao']);
      await pausa;
      throw new Error('volta atrás');
    });
    const deFora = a.executar(FILA, ['de-fora']);
    await new Promise((r) => setTimeout(r, 10));
    soltar();
    await expect(t).rejects.toThrow('volta atrás');
    await deFora;
    expect((await a.todos<{ op_id: string }>('SELECT op_id FROM fila')).map((r) => r.op_id)).toEqual(['de-fora']);
  });

  test('tx usado depois do fim é recusado', async () => {
    const { a } = abrirArquivo();
    await abrirBancoLocal(a);
    let guardado: any;
    await a.transacao(async (tx) => { guardado = tx; });
    await expect(guardado.um('SELECT 1')).rejects.toMatchObject({ code: 'TRANSACAO_ENCERRADA' });
  });
});

describe('lote', () => {
  test('tudo ou nada', async () => {
    const { a } = abrirArquivo();
    await abrirBancoLocal(a);
    expect(await a.lote([{ sql: FILA, params: ['l1'] }, { sql: FILA, params: ['l2'] }])).toEqual([
      { alteradas: 1, ultimoId: 1 },
      { alteradas: 1, ultimoId: 2 },
    ]);
    await expect(a.lote([{ sql: FILA, params: ['l3'] }, { sql: FILA, params: ['l1'] }])).rejects.toThrow(/UNIQUE/);
    expect(await contarFila(a)).toBe(2);
  });
});

describe('ponte IPC do desktop', () => {
  async function montar() {
    const { a: local } = abrirArquivo();
    await abrirBancoLocal(local);
    const pedidos: PedidoDoBanco[] = [];
    // Igual ao Electron: o pedido e a resposta passam por clonagem estruturada.
    const ponte: PonteDoBanco = {
      pedir: async (p) => {
        pedidos.push(p);
        return structuredClone(await tratarPedidoDoBanco(local, structuredClone(p)));
      },
    };
    return { local, ipc: criarAdaptadorIpc(ponte), pedidos };
  }

  test('ida e volta: executar, um, todos', async () => {
    const { ipc, local } = await montar();
    expect(await ipc.executar(FILA, ['op-1'])).toEqual({ alteradas: 1, ultimoId: 1 });
    expect(await ipc.um<{ op_id: string }>('SELECT op_id FROM fila WHERE device_seq = ?', [1])).toEqual({ op_id: 'op-1' });
    expect(await ipc.um('SELECT op_id FROM fila WHERE device_seq = ?', [99])).toBeUndefined();
    expect(await ipc.todos('SELECT op_id FROM fila')).toEqual([{ op_id: 'op-1' }]);
    expect(await contarFila(local)).toBe(1);
  });

  test('erro do principal chega na tela com code e mensagem', async () => {
    const { ipc } = await montar();
    await ipc.executar(FILA, ['op-1']);
    const erro = await ipc.executar(FILA, ['op-1']).catch((e) => e);
    expect(erro).toBeInstanceOf(Error);
    expect(erro.message).toMatch(/UNIQUE/);
    expect(typeof erro.code).toBe('string');
  });

  test('lote é atômico pela ponte', async () => {
    const { ipc, local, pedidos } = await montar();
    await expect(ipc.lote([{ sql: FILA, params: ['a'] }, { sql: FILA, params: ['a'] }])).rejects.toThrow(/UNIQUE/);
    expect(await contarFila(local)).toBe(0);
    await ipc.lote([{ sql: FILA, params: ['a'] }, { sql: FILA, params: ['b'] }]);
    expect(await contarFila(local)).toBe(2);
    expect(pedidos.filter((p) => p.op === 'lote')).toHaveLength(2);
  });

  test('transacao(fn) pela ponte recusa e aponta o lote', async () => {
    const { ipc, pedidos } = await montar();
    await expect(ipc.transacao(async () => 1)).rejects.toMatchObject({ code: ERRO_TRANSACAO_IPC, message: expect.stringMatching(/lote/) });
    expect(pedidos).toHaveLength(0);
  });

  test('falha da própria ponte vira erro com mensagem', async () => {
    const ipc = criarAdaptadorIpc({ pedir: async () => { throw Object.assign(new Error('sem handler'), { code: 'SEM_CANAL' }); } });
    await expect(ipc.um('SELECT 1')).rejects.toMatchObject({ message: 'sem handler', code: 'SEM_CANAL' });
  });
});

describe('tratarPedidoDoBanco: lista do que pode', () => {
  async function local() {
    const { a } = abrirArquivo();
    await abrirBancoLocal(a);
    return a;
  }

  test.each([
    [{ op: 'fechar' }, 'OPERACAO_RECUSADA'],
    [{ op: 'script', sql: 'DROP TABLE fila' }, 'OPERACAO_RECUSADA'],
    [{ op: 'transacao' }, 'OPERACAO_RECUSADA'],
    [{ op: 'executar', sql: 'BEGIN' }, 'SQL_RECUSADO'],
    [{ op: 'executar', sql: '  -- oi\n/* x */ commit' }, 'SQL_RECUSADO'],
    [{ op: 'executar', sql: "ATTACH DATABASE '/tmp/x.db' AS x" }, 'SQL_RECUSADO'],
    [{ op: 'lote', comandos: [{ sql: 'SAVEPOINT a' }] }, 'SQL_RECUSADO'],
    [{ op: 'executar', sql: 'SELECT ?', params: [{ objeto: 1 }] }, 'PEDIDO_INVALIDO'],
    [{ op: 'um' }, 'PEDIDO_INVALIDO'],
    [{ op: 'lote', comandos: 'x' }, 'PEDIDO_INVALIDO'],
    [null, 'PEDIDO_INVALIDO'],
  ])('recusa %j', async (pedido, codigo) => {
    const a = await local();
    const r = await tratarPedidoDoBanco(a, pedido);
    expect(r).toMatchObject({ ok: false, erro: { codigo } });
    expect(await contarFila(a)).toBe(0);
    // A transação nunca ficou aberta: escrita normal segue funcionando.
    await a.executar(FILA, ['depois']);
  });

  test('nunca lança: erro do SQL volta no envelope', async () => {
    const a = await local();
    const r = await tratarPedidoDoBanco(a, { op: 'todos', sql: 'SELECT * FROM tabela_que_nao_existe' });
    expect(r).toMatchObject({ ok: false, erro: { mensagem: expect.stringMatching(/no such table/) } });
  });
});
