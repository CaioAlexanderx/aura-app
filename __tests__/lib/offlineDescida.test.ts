/**
 * @jest-environment node
 */
// ap-19 (descida) e ap-21 (busca e bipe locais), 14/12/2026: SQLite de
// verdade (node:sqlite, mesmo formato do better-sqlite3 do PC) e um servidor
// falso que segue o contrato (Aura-backend docs/CONTRACT_SYNC_OFFLINE.md §4).
import { criarAdaptadorSincrono, abrirBancoLocal, AdaptadorLocal } from '@/lib/offline/adaptador';
import {
  sincronizarDescida, carregarTudo, puxarMudancas, descidaPronta, descidaUmaPorVez, criarServidorDaDescida,
  lerIdDoSaldo, parametrosDaFila, ServidorDaDescida, EntidadeDaCarga, ItemDaCarga, RespostaDoPull, META_CURSOR, META_LICENCA,
} from '@/lib/offline/descida';
import { bipar, buscarPorTexto, variantesDoProduto, normalizar, variacoesDoCodigo, produtoPorId } from '@/lib/offline/buscaLocal';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { DatabaseSync } = require('node:sqlite');

const abertos: AdaptadorLocal[] = [];
async function banco() {
  const a = criarAdaptadorSincrono(new DatabaseSync(':memory:'));
  abertos.push(a);
  return abrirBancoLocal(a);
}
afterEach(async () => {
  for (const a of abertos.splice(0)) await a.fechar().catch(() => undefined);
});

const meta = async (db: AdaptadorLocal, chave: string) => (await db.um<{ valor: string }>('SELECT valor FROM meta WHERE chave = ?', [chave]))?.valor ?? null;
const contar = async (db: AdaptadorLocal, tabela: string) => (await db.um<{ n: number }>(`SELECT COUNT(*) AS n FROM ${tabela}`))!.n;
const saldo = async (db: AdaptadorLocal, p: string, v = '') =>
  (await db.um<{ stock_qty: number }>('SELECT stock_qty FROM saldos WHERE produto_id = ? AND variante_id = ?', [p, v]))?.stock_qty ?? null;

/** Servidor falso: carga paginada de verdade e uma lista de respostas de pull. */
function servidorFalso(carga: Partial<Record<EntidadeDaCarga, ItemDaCarga[]>>, pulls: (RespostaDoPull | Error)[] = []) {
  const chamadas: string[] = [];
  const s: ServidorDaDescida & { chamadas: string[]; pulls: (RespostaDoPull | Error)[] } = {
    chamadas,
    pulls,
    async snapshot(entidade, pagina, limite) {
      chamadas.push(`snapshot ${entidade} ${pagina ?? '-'}`);
      const todos = carga[entidade] ?? [];
      const de = pagina ? Number(pagina) : 0;
      const itens = todos.slice(de, de + limite);
      const prox = de + limite < todos.length ? String(de + limite) : null;
      return { entidade, itens, proxima_pagina: prox, ...(de === 0 ? { cursor: `c0-${entidade}` } : {}) };
    },
    async pull(cursor) {
      chamadas.push(`pull ${cursor}`);
      const r = s.pulls.shift();
      if (!r) return { mudancas: [], cursor, tem_mais: false, licenca: null };
      if (r instanceof Error) throw r;
      return r;
    },
  };
  return s;
}

const erroHttp = (status: number, code: string) => Object.assign(new Error(code), { status, data: { code } });

const P1 = 'p1', P2 = 'p2', V1 = 'v1', V2 = 'v2';
const CARGA = {
  categorias: [{ id: 'c1', dados: { id: 'c1', name: 'Calçados' } }],
  produtos: [
    { id: P1, dados: { id: P1, company_id: 'emp', name: 'Tênis Corrida', sku: 'TN-1', barcode: '7891234567895', price: 200, brand: 'Veloz', category: 'Calçados', stock_qty: 5, updated_at: '2026-12-14T10:00:00Z' } },
    { id: P2, dados: { id: P2, company_id: 'emp', name: 'Camiseta Básica', sku: 'CB-1', barcode: '036000291452', price: 50, stock_qty: -2 } },
  ],
  variantes: [
    { id: V1, dados: { id: V1, product_id: P1, sku_suffix: '38', barcode: '1111', stock_qty: 2 } },
    { id: V2, dados: { id: V2, product_id: P1, sku_suffix: '40', barcode: '2222', stock_qty: 3 } },
  ],
  clientes: [{ id: 'cl1', dados: { id: 'cl1', company_id: 'emp', name: 'Ana', phone: '11999990000', cpf_cnpj: '12345678900' } }],
  vendedores: [{ id: 'e1', dados: { id: 'e1', name: 'Bia' } }],
};

describe('carga (ap-19)', () => {
  test('baixa tudo paginado, grava saldo e guarda o cursor da 1ª página só no fim', async () => {
    const db = await banco();
    const srv = servidorFalso(CARGA);
    const progresso: string[] = [];
    const r = await sincronizarDescida(db, srv, { limiteDaCarga: 1, aoProgredir: (p) => progresso.push(`${p.entidade}:${p.baixados}`) });
    expect(r).toMatchObject({ carga: true, gravados: 7 });
    expect(srv.chamadas.slice(0, 3)).toEqual(['snapshot categorias -', 'snapshot produtos -', 'snapshot produtos 1']);
    expect(progresso).toContain('produtos:2');
    expect(await meta(db, META_CURSOR)).toBe('c0-categorias');
    expect(await descidaPronta(db)).toBe(true);
    expect([await contar(db, 'produtos'), await contar(db, 'variantes'), await contar(db, 'categorias'), await contar(db, 'clientes'), await contar(db, 'vendedores')]).toEqual([2, 2, 1, 1, 1]);
    expect(await saldo(db, P1)).toBe(5);
    expect(await saldo(db, P2)).toBe(-2);
    expect(await saldo(db, P1, V2)).toBe(3);
    const cli = await db.um<any>('SELECT nome, telefone, cpf, local FROM clientes');
    expect(cli).toEqual({ nome: 'Ana', telefone: '11999990000', cpf: '12345678900', local: 0 });
  });

  test('carga que cai no meio não vira pronta; a próxima rodada recomeça do zero', async () => {
    const db = await banco();
    const srv = servidorFalso(CARGA);
    const original = srv.snapshot;
    srv.snapshot = async (e, p, l) => { if (e === 'variantes') throw new Error('rede caiu'); return original(e, p, l); };
    await expect(sincronizarDescida(db, srv)).rejects.toThrow('rede caiu');
    expect(await descidaPronta(db)).toBe(false);
    expect(await meta(db, META_CURSOR)).toBeNull();
    srv.snapshot = original;
    expect(await sincronizarDescida(db, srv)).toMatchObject({ carga: true });
    expect(await descidaPronta(db)).toBe(true);
  });

  test('recarga apaga o cadastro, mas nunca a fila nem o cliente criado no aparelho', async () => {
    const db = await banco();
    await carregarTudo(db, servidorFalso(CARGA));
    await db.executar(`INSERT INTO fila (op_id, tipo, feito_em, fuso, payload, criado_em) VALUES ('op1', 'venda.criar', 'a', 'b', '{}', 'c')`);
    await db.executar(`INSERT INTO clientes (id, nome, local, dados, atualizado_em) VALUES ('loc1', 'Novo', 1, '{}', 'x')`);
    await carregarTudo(db, servidorFalso({ produtos: [CARGA.produtos[1]] }));
    expect(await contar(db, 'produtos')).toBe(1);
    expect(await contar(db, 'variantes')).toBe(0);
    expect(await saldo(db, P1)).toBeNull();
    expect(await contar(db, 'fila')).toBe(1);
    expect((await db.todos<{ id: string }>('SELECT id FROM clientes')).map((c) => c.id)).toEqual(['loc1']);
  });

  test('servidor que repete a mesma página não prende a carga num laço', async () => {
    const db = await banco();
    const srv = servidorFalso(CARGA);
    srv.snapshot = async (entidade) => ({ entidade, itens: [], proxima_pagina: 'sempre', cursor: 'c' });
    await expect(carregarTudo(db, srv)).rejects.toThrow(/repetiu a mesma página/);
  });
});

describe('pull (ap-19)', () => {
  test('aplica upsert, saldo e remover; cursor e licença no mesmo lote', async () => {
    const db = await banco();
    const srv = servidorFalso(CARGA, [
      {
        mudancas: [
          { entidade: 'produto', acao: 'upsert', id: P2, dados: { ...CARGA.produtos[1].dados, price: 45, stock_qty: 7 } },
          { entidade: 'saldo', acao: 'upsert', id: `product:${P1}|variant:${V1}`, dados: { stock_qty: 1 } },
          { entidade: 'promocao', acao: 'upsert', id: 'x', dados: {} },
        ],
        cursor: 'c1', tem_mais: true,
      },
      {
        mudancas: [
          { entidade: 'cliente', acao: 'remover', id: 'cl1' },
          { entidade: 'produto', acao: 'remover', id: P1 },
        ],
        cursor: 'c2', tem_mais: false, licenca: 'LIC',
      },
    ]);
    await sincronizarDescida(db, srv);
    const r = await sincronizarDescida(db, srv);
    expect(r).toEqual({ carga: false, gravados: 5, voltas: 2, licencaNova: true });
    expect(srv.chamadas.filter((c) => c.startsWith('pull'))).toEqual(['pull c0-categorias', 'pull c1']);
    expect(await meta(db, META_CURSOR)).toBe('c2');
    expect(await meta(db, META_LICENCA)).toBe('LIC');
    expect((await produtoPorId(db, P2))!.dados.price).toBe(45);
    expect(await saldo(db, P2)).toBe(7);
    // Produto removido leva as variantes e os saldos dele.
    expect(await contar(db, 'variantes')).toBe(0);
    expect(await db.um('SELECT 1 FROM saldos WHERE produto_id = ?', [P1])).toBeUndefined();
    expect(await contar(db, 'clientes')).toBe(0);
  });

  test('lote que falha no meio não grava nada nem anda o cursor', async () => {
    const db = await banco();
    const srv = servidorFalso(CARGA, [{
      mudancas: [{ entidade: 'produto', acao: 'upsert', id: P2, dados: { ...CARGA.produtos[1].dados, name: 'Mudou' } }],
      cursor: 'c1', tem_mais: false,
    }]);
    await carregarTudo(db, srv);
    const lote = db.lote.bind(db);
    db.lote = async () => { throw new Error('disco cheio'); };
    await expect(puxarMudancas(db, srv)).rejects.toThrow('disco cheio');
    db.lote = lote;
    expect(await meta(db, META_CURSOR)).toBe('c0-categorias');
    expect((await produtoPorId(db, P2))!.dados.name).toBe('Camiseta Básica');
  });

  test('410 CURSOR_EXPIRED e 400 CURSOR_INVALIDO viram carga nova; erro de rede sobe', async () => {
    for (const erro of [erroHttp(410, 'CURSOR_EXPIRED'), erroHttp(400, 'CURSOR_INVALIDO')]) {
      const db = await banco();
      const srv = servidorFalso(CARGA, [erro]);
      await sincronizarDescida(db, srv);
      expect(await sincronizarDescida(db, srv)).toMatchObject({ carga: true });
    }
    const db = await banco();
    const srv = servidorFalso(CARGA, [erroHttp(423, 'SYNC_DESLIGADA')]);
    await sincronizarDescida(db, srv);
    await expect(sincronizarDescida(db, srv)).rejects.toMatchObject({ status: 423 });
    expect(await descidaPronta(db)).toBe(true);
  });

  test('variante que volta antes do produto no mesmo lote fica certa (ordem do servidor)', async () => {
    const db = await banco();
    const srv = servidorFalso({}, [{
      mudancas: [
        { entidade: 'produto', acao: 'upsert', id: 'p9', dados: { id: 'p9', name: 'Bota', stock_qty: 0 } },
        { entidade: 'variante', acao: 'upsert', id: 'v9', dados: { id: 'v9', product_id: 'p9', barcode: '9999', stock_qty: 4 } },
      ],
      cursor: 'c1', tem_mais: false,
    }]);
    await sincronizarDescida(db, srv);
    await sincronizarDescida(db, srv);
    const b = await bipar(db, '9999');
    expect(b).toMatchObject({ tipo: 'exato', origem: 'codigo_variante', produto: { id: 'p9' }, variante: { id: 'v9', saldo: 4 } });
  });

  test('duas descidas ao mesmo tempo viram uma', async () => {
    const db = await banco();
    const srv = servidorFalso(CARGA);
    const descer = descidaUmaPorVez();
    const [a, b] = await Promise.all([descer(db, srv), descer(db, srv)]);
    expect(a).toBe(b);
    expect(srv.chamadas.filter((c) => c === 'snapshot categorias -')).toHaveLength(1);
  });
});

describe('servidor de verdade (rotas)', () => {
  test('monta as URLs do contrato com o X-Aura-Device', async () => {
    const pedidos: any[] = [];
    const pedir: any = async (path: string, opts: any) => { pedidos.push([path, opts.headers]); return {}; };
    const s = criarServidorDaDescida(pedir, 'emp 1', 'dev_X');
    await s.snapshot('produtos', 'tok/=', 500);
    await s.pull('cur+1', 300);
    expect(pedidos).toEqual([
      ['/companies/emp%201/sync/snapshot?entidade=produtos&limite=500&pagina=tok%2F%3D', { 'X-Aura-Device': 'dev_X' }],
      ['/companies/emp%201/sync/pull?cursor=cur%2B1&limite=300', { 'X-Aura-Device': 'dev_X' }],
    ]);
  });

  test('ap-15: a fila do aparelho vai na query (opcional)', async () => {
    const pedidos: string[] = [];
    const pedir: any = async (path: string) => { pedidos.push(path); return {}; };
    const s = criarServidorDaDescida(pedir, 'e', 'dev_X', { fila: 2, fila_desde: '2026-12-15T12:00:00.000Z' });
    await s.pull('c', 500);
    await s.snapshot('produtos', null, 500);
    expect(pedidos).toEqual([
      '/companies/e/sync/pull?cursor=c&limite=500&fila=2&fila_desde=2026-12-15T12%3A00%3A00.000Z',
      '/companies/e/sync/snapshot?entidade=produtos&limite=500&fila=2&fila_desde=2026-12-15T12%3A00%3A00.000Z',
    ]);
    expect(parametrosDaFila({ fila: 0, fila_desde: null })).toBe('&fila=0');
    expect(parametrosDaFila({})).toBe('');
    expect(parametrosDaFila(null)).toBe('');
    expect(parametrosDaFila({ fila: -1 })).toBe('');
  });

  test('id do saldo', () => {
    expect(lerIdDoSaldo('product:a|variant:null')).toEqual({ produto: 'a', variante: '' });
    expect(lerIdDoSaldo('product:a|variant:b')).toEqual({ produto: 'a', variante: 'b' });
    expect(lerIdDoSaldo('lixo')).toBeNull();
  });
});

describe('busca e bipe (ap-21)', () => {
  async function comCarga() {
    const db = await banco();
    await carregarTudo(db, servidorFalso(CARGA));
    return db;
  }

  test('bipe na ordem do servidor: código do produto, da variante, SKU, sugestões', async () => {
    const db = await comCarga();
    expect(await bipar(db, '7891234567895')).toMatchObject({ tipo: 'exato', origem: 'codigo_produto', produto: { id: P1, saldo: 5 }, variante: null });
    expect(await bipar(db, ' 2222 ')).toMatchObject({ tipo: 'exato', origem: 'codigo_variante', produto: { id: P1 }, variante: { id: V2, saldo: 3 } });
    expect(await bipar(db, 'CB-1')).toMatchObject({ tipo: 'exato', origem: 'sku', produto: { id: P2 } });
    expect(await bipar(db, 'tenis')).toMatchObject({ tipo: 'sugestoes', sugestoes: [{ id: P1 }] });
    expect(await bipar(db, '000')).toEqual({ tipo: 'nada' });
    expect(await bipar(db, '')).toEqual({ tipo: 'nada' });
  });

  test('UPC-A e EAN-13 com zero na frente são o mesmo código', async () => {
    const db = await comCarga();
    expect(variacoesDoCodigo('036000291452')).toEqual(['036000291452', '0036000291452']);
    expect(await bipar(db, '0036000291452')).toMatchObject({ tipo: 'exato', produto: { id: P2 } });
  });

  test('busca sem acento, sem maiúscula, palavras em qualquer ordem, por marca e categoria', async () => {
    const db = await comCarga();
    expect(normalizar('  Tênis  CORRIDA ')).toBe('tenis corrida');
    const ids = async (t: string) => (await buscarPorTexto(db, t)).map((p) => p.id);
    expect(await ids('corrida tênis')).toEqual([P1]);
    expect(await ids('CALCADOS')).toEqual([P1]);
    expect(await ids('veloz')).toEqual([P1]);
    expect(await ids('basica')).toEqual([P2]);
    expect(await ids('   ')).toEqual([]);
    // % e _ digitados não são curinga.
    expect(await ids('%')).toEqual([]);
    expect(await ids('_')).toEqual([]);
  });

  test('produto que começa com a palavra vem primeiro', async () => {
    const db = await banco();
    await carregarTudo(db, servidorFalso({
      produtos: [
        { id: 'a', dados: { name: 'Meia Bota' } },
        { id: 'b', dados: { name: 'Bota Couro' } },
      ],
    }));
    expect((await buscarPorTexto(db, 'bota')).map((p) => p.id)).toEqual(['b', 'a']);
  });

  test('variantes do produto com saldo', async () => {
    const db = await comCarga();
    expect((await variantesDoProduto(db, P1)).map((v) => [v.id, v.saldo])).toEqual([[V1, 2], [V2, 3]]);
  });

  test('20.000 produtos: filtro por tecla em até 30 ms', async () => {
    const db = await banco();
    const palavras = ['camiseta', 'calça', 'tênis', 'bota', 'meia', 'boné', 'jaqueta', 'vestido', 'saia', 'short'];
    const produtos: ItemDaCarga[] = Array.from({ length: 20000 }, (_, i) => ({
      id: `p${i}`,
      dados: { name: `${palavras[i % 10]} modelo ${i}`, sku: `SKU${i}`, barcode: String(7890000000000 + i), price: 10 + (i % 90), stock_qty: i % 7, brand: `marca ${i % 50}` },
    }));
    await carregarTudo(db, servidorFalso({ produtos }));
    expect(await contar(db, 'produtos')).toBe(20000);
    const termos = ['c', 'ca', 'cal', 'calc', 'calca', 'calca m', 'calca modelo 1999', 'marca 7', 'zzz'];
    // Aquece (primeira consulta compila o plano).
    await buscarPorTexto(db, 'x');
    const tempos: number[] = [];
    for (const t of termos) {
      const ini = performance.now();
      await buscarPorTexto(db, t);
      tempos.push(performance.now() - ini);
    }
    const pior = Math.max(...tempos);
    // eslint-disable-next-line no-console
    console.log('ap-21: pior tecla em 20.000 itens =', pior.toFixed(1), 'ms', tempos.map((x) => x.toFixed(1)).join(' '));
    expect(pior).toBeLessThan(30);
    const ini = performance.now();
    const b = await bipar(db, String(7890000000000 + 12345));
    expect(performance.now() - ini).toBeLessThan(30);
    expect(b).toMatchObject({ tipo: 'exato', produto: { id: 'p12345' } });
  }, 60000);
});
