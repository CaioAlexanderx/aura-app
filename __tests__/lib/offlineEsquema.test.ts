/**
 * @jest-environment node
 */
// ap-16 (09/12/2026): esquema do banco local e migrações com cópia, num SQLite
// de verdade (node:sqlite, o mesmo motor do app instalado).
import { migrar, MIGRACOES, VERSAO_ATUAL, EsquemaMaisNovoQueOApp, MigracaoFalhou, ExecutorDoBanco, Migracao } from '@/lib/offline/esquema';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { DatabaseSync } = require('node:sqlite');

function abrir() {
  const db = new DatabaseSync(':memory:');
  const ex: ExecutorDoBanco = {
    exec: (sql) => { db.exec(sql); },
    get: (sql, params = []) => db.prepare(sql).get(...(params as any[])),
  };
  return { db, ex };
}

const versao = (db: any) => db.prepare('PRAGMA user_version').get().user_version;
const tabelas = (db: any) =>
  db.prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name`).all().map((r: any) => r.name);

describe('banco novo', () => {
  test('cria todas as tabelas, sobe a versão e não tira cópia', async () => {
    const { db, ex } = abrir();
    const copiar = jest.fn();
    expect(await migrar(ex, { copiar })).toEqual({ de: 0, para: VERSAO_ATUAL, copiou: false });
    expect(versao(db)).toBe(VERSAO_ATUAL);
    expect(tabelas(db)).toEqual(['categorias', 'clientes', 'fila', 'mapa_ids', 'meta', 'produtos', 'saldos', 'sessoes_caixa', 'variantes', 'vendedores']);
    expect(copiar).not.toHaveBeenCalled();
  });

  test('rodar de novo não muda nada', async () => {
    const { ex } = abrir();
    await migrar(ex);
    const copiar = jest.fn();
    expect(await migrar(ex, { copiar })).toEqual({ de: VERSAO_ATUAL, para: VERSAO_ATUAL, copiou: false });
    expect(copiar).not.toHaveBeenCalled();
  });
});

describe('fila', () => {
  test('device_seq em ordem, op_id único e status só dos valores do contrato', async () => {
    const { db, ex } = abrir();
    await migrar(ex);
    const ins = db.prepare(`INSERT INTO fila (op_id, tipo, feito_em, fuso, payload, criado_em, status) VALUES (?, 'venda.criar', '2026-12-09T10:00:00-03:00', 'America/Sao_Paulo', '{}', '2026-12-09T13:00:00Z', ?)`);
    ins.run('a', 'pendente');
    ins.run('b', 'pendente');
    expect(db.prepare('SELECT device_seq, op_id FROM fila ORDER BY device_seq').all().map((r: any) => [r.device_seq, r.op_id])).toEqual([[1, 'a'], [2, 'b']]);
    expect(() => ins.run('a', 'pendente')).toThrow(/UNIQUE/);
    expect(() => ins.run('c', 'perdida')).toThrow(/CHECK/);
  });
});

describe('atualização de um banco com dado', () => {
  const v2: Migracao = { versao: VERSAO_ATUAL + 1, nome: 'teste', sql: 'ALTER TABLE produtos ADD COLUMN marca TEXT;' };

  test('tira a cópia ANTES e sobe para a seguinte', async () => {
    const { db, ex } = abrir();
    await migrar(ex);
    db.exec(`INSERT INTO fila (op_id, tipo, feito_em, fuso, payload, criado_em) VALUES ('x', 'venda.criar', 'a', 'b', '{}', 'c')`);
    const ordem: string[] = [];
    const copiar = jest.fn((v: number) => { ordem.push(`copia v${v} com ${versao(db)}`); });
    expect(await migrar(ex, { copiar, migracoes: [...MIGRACOES, v2] })).toEqual({ de: VERSAO_ATUAL, para: VERSAO_ATUAL + 1, copiou: true });
    expect(ordem).toEqual([`copia v${VERSAO_ATUAL} com ${VERSAO_ATUAL}`]);
    expect(versao(db)).toBe(VERSAO_ATUAL + 1);
    expect(db.prepare('SELECT COUNT(*) AS n FROM fila').get().n).toBe(1);
  });

  test('migração que falha volta tudo: versão fica, tabela não muda, erro diz qual', async () => {
    const { db, ex } = abrir();
    await migrar(ex);
    const ruim: Migracao = { versao: VERSAO_ATUAL + 1, nome: 'quebra', sql: 'ALTER TABLE produtos ADD COLUMN marca TEXT; SELECT * FROM tabela_que_nao_existe;' };
    await expect(migrar(ex, { copiar: () => {}, migracoes: [...MIGRACOES, ruim] })).rejects.toBeInstanceOf(MigracaoFalhou);
    expect(versao(db)).toBe(VERSAO_ATUAL);
    const colunas = db.prepare(`PRAGMA table_info(produtos)`).all().map((c: any) => c.name);
    expect(colunas).not.toContain('marca');
  });

  test('banco mais novo que o app: recusa sem mexer', async () => {
    const { db, ex } = abrir();
    db.exec('PRAGMA user_version = 9');
    await expect(migrar(ex)).rejects.toBeInstanceOf(EsquemaMaisNovoQueOApp);
    expect(versao(db)).toBe(9);
  });

  test('lista fora de ordem é erro de programação', async () => {
    const { ex } = abrir();
    await expect(migrar(ex, { migracoes: [{ versao: 2, nome: 'x', sql: '' }] })).rejects.toThrow(/fora de ordem/);
  });
});
