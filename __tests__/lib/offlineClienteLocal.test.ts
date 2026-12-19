/**
 * @jest-environment node
 */
// ap-13a (19/12/2026): cliente nova cadastrada no Caixa do PC sem internet.
// SQLite de verdade (node:sqlite) e servidor falso no contrato
// (Aura-backend docs/CONTRACT_SYNC_OFFLINE.md §3 cliente.criar e §4 ids_locais).
import { criarAdaptadorSincrono, abrirBancoLocal, AdaptadorLocal } from '@/lib/offline/adaptador';
import { carregarTudo, puxarMudancas, ServidorDaDescida, ItemDaCarga } from '@/lib/offline/descida';
import { enviarFila, OperacaoNaFila, ServidorDaFila, RespostaDoPush } from '@/lib/offline/fila';
import { ClienteForaDaFila, clienteDaVenda, criarClienteLocal, payloadDoClienteCriar } from '@/lib/offline/clienteLocal';
import { vendaDoCaixaPelaFila } from '@/lib/offline/vendaPelaFila';
import { clientesNoFormatoDaApi } from '@/lib/offline/respostasLocais';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { DatabaseSync } = require('node:sqlite');

const abertos: AdaptadorLocal[] = [];
afterEach(async () => {
  for (const a of abertos.splice(0)) await a.fechar().catch(() => undefined);
});

const AGORA = new Date('2026-12-19T15:00:00Z');
const u = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const P1 = u(1);
const LOJA = u(900);
const OUTRA = u(901);
const CLI_SERVIDOR = u(300);
const DEV = 'dev_01JDDDDDDDDDDDDDDDDDDDDDDD';

/** Loja com um produto e uma cliente que desceu; `clientes` muda a carga de clientes. */
async function lojaPronta(clientes: ItemDaCarga[] = [{ id: CLI_SERVIDOR, dados: { name: 'Joana', phone: '11977776666', ids_locais: [] } }]) {
  const a = criarAdaptadorSincrono(new DatabaseSync(':memory:'));
  abertos.push(a);
  const db = await abrirBancoLocal(a);
  let pull: any[] = [];
  const srv: ServidorDaDescida & { carga: ItemDaCarga[]; proximoPull: (m: any[]) => void } = {
    carga: clientes,
    proximoPull: (m) => { pull = m; },
    async snapshot(entidade) {
      const itens = entidade === 'produtos' ? [{ id: P1, dados: { name: 'Meia', price: 20, stock_qty: 5 } }]
        : entidade === 'clientes' ? srv.carga : [];
      return { entidade, itens, proxima_pagina: null, cursor: 'c0' };
    },
    async pull(cursor) { const m = pull; pull = []; return { mudancas: m, cursor: cursor + '+', tem_mais: false }; },
  };
  await carregarTudo(db, srv);
  await db.lote([{ sql: 'INSERT OR REPLACE INTO meta (chave, valor) VALUES (?, ?)', params: ['company_id', LOJA] }]);
  return { db, srv };
}

const fila = (db: AdaptadorLocal) => db.todos<OperacaoNaFila>('SELECT * FROM fila ORDER BY device_seq');
const clientesLocais = (db: AdaptadorLocal) => db.todos<{ id: string; local: number; dados: string }>('SELECT id, local, dados FROM clientes ORDER BY nome');

const corpoDaVenda = (customerId: string | undefined) => ({
  items: [{ product_id: P1, quantity: 1, unit_price: 20 }],
  payment_method: 'dinheiro',
  customer_id: customerId,
});
const optsDaVenda = (chave: string) => ({ chave, companyId: LOJA, totalDaTela: 20, agora: AGORA });

/** Servidor do push: cliente.criar devolve `serverIdDoCliente(localId)`; venda, o sale_id. */
function servidorDoPush(serverIdDoCliente: (localId: string) => string = (l) => l): ServidorDaFila & { lotes: any[] } {
  const lotes: any[] = [];
  return {
    lotes,
    async push(lote) {
      lotes.push(JSON.parse(JSON.stringify(lote)));
      return {
        resultados: lote.ops.map((o: any) => o.tipo === 'cliente.criar'
          ? { op_id: o.op_id, status: 'aplicada', server_id: serverIdDoCliente(o.payload.customer_local_id), pendencias: [] }
          : { op_id: o.op_id, status: 'aplicada', server_id: o.payload.sale_id, pendencias: [] }),
        licenca: null,
      } as RespostaDoPush;
    },
  };
}

describe('cadastro da cliente sem internet', () => {
  test('grava a cliente (local = 1) e o cliente.criar na fila, num lote só', async () => {
    const { db } = await lojaPronta();
    const r = await criarClienteLocal(db, { nome: '  Maria Souza ', telefone: '11999990000', nascimento: '1990-02-01' }, { companyId: LOJA, userId: u(60), agora: AGORA });
    expect(r.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    const [linha] = (await clientesLocais(db)).filter((c) => c.id === r.id);
    expect(linha.local).toBe(1);
    expect(JSON.parse(linha.dados)).toMatchObject({ name: 'Maria Souza', phone: '11999990000', birth_date: '1990-02-01', criado_offline: true });
    const ops = await fila(db);
    expect(ops).toHaveLength(1);
    expect(ops[0].tipo).toBe('cliente.criar');
    expect(ops[0].user_id).toBe(u(60));
    expect(JSON.parse(ops[0].payload)).toEqual({ customer_local_id: r.id, nome: 'Maria Souza', telefone: '11999990000', nascimento: '1990-02-01' });
    expect(r.deviceSeq).toBe(ops[0].device_seq);
  });

  test('payload: só os campos preenchidos, com cpf e e-mail', () => {
    expect(payloadDoClienteCriar(u(1), { nome: 'Ana', cpf: '52998224725', email: 'a@ex.com', telefone: ' ' }))
      .toEqual({ customer_local_id: u(1), nome: 'Ana', cpf: '52998224725', email: 'a@ex.com' });
  });

  test('cópia de outra loja (multi-CNPJ), licença vencida ou sem nome: não grava nada', async () => {
    const { db } = await lojaPronta();
    await expect(criarClienteLocal(db, { nome: 'Maria' }, { companyId: OUTRA, agora: AGORA })).rejects.toMatchObject({ motivo: 'OUTRA_LOJA' });
    await expect(criarClienteLocal(db, { nome: ' ' }, { companyId: LOJA, agora: AGORA })).rejects.toBeInstanceOf(ClienteForaDaFila);
    await db.lote([{ sql: 'INSERT OR REPLACE INTO meta (chave, valor) VALUES (?, ?)', params: ['licenca_expira_em', '2026-12-18T00:00:00Z'] }]);
    await expect(criarClienteLocal(db, { nome: 'Maria' }, { companyId: LOJA, agora: AGORA })).rejects.toMatchObject({ motivo: 'LICENCA_VENCIDA' });
    expect(await fila(db)).toHaveLength(0);
    expect((await clientesLocais(db)).filter((c) => c.local === 1)).toHaveLength(0);
  });

  test('a cliente nova aparece na lista de clientes do Caixa offline, marcada', async () => {
    const { db } = await lojaPronta();
    const r = await criarClienteLocal(db, { nome: 'Maria', telefone: '11999990000' }, { companyId: LOJA, agora: AGORA });
    const lista = await clientesNoFormatoDaApi(db);
    const achada = lista.customers.find((c: any) => c.id === r.id);
    expect(achada).toMatchObject({ name: 'Maria', phone: '11999990000', criado_offline: true });
    expect(lista.customers.map((c: any) => c.name)).toEqual(['Joana', 'Maria']);
  });
});

describe('venda da cliente criada sem internet', () => {
  test('vai depois do cliente.criar e leva customer_local_id (sem customer_id)', async () => {
    const { db } = await lojaPronta();
    const c = await criarClienteLocal(db, { nome: 'Maria' }, { companyId: LOJA, agora: AGORA });
    await vendaDoCaixaPelaFila(db, corpoDaVenda(c.id), optsDaVenda(u(500)));
    await vendaDoCaixaPelaFila(db, corpoDaVenda(CLI_SERVIDOR), optsDaVenda(u(501)));
    await vendaDoCaixaPelaFila(db, corpoDaVenda(undefined), optsDaVenda(u(502)));
    const ops = await fila(db);
    expect(ops.map((o) => o.tipo)).toEqual(['cliente.criar', 'venda.criar', 'venda.criar', 'venda.criar']);
    const [, v1, v2, v3] = ops.map((o) => JSON.parse(o.payload));
    expect(v1.customer_id).toBeNull();
    expect(v1.customer_local_id).toBe(c.id);
    expect(v2.customer_id).toBe(CLI_SERVIDOR);
    expect(v2).not.toHaveProperty('customer_local_id');
    // Venda sem cliente: o payload é o mesmo de antes do ap-13a.
    expect(v3).not.toHaveProperty('customer_local_id');
    expect(v3.customer_id).toBeNull();
  });

  test('id que a descida já trocou pela cliente do servidor vira customer_id', async () => {
    const { db } = await lojaPronta();
    const local = u(777);
    await db.lote([{
      sql: `INSERT INTO clientes (id, company_id, nome, local, dados, atualizado_em) VALUES (?, ?, 'Maria', 0, ?, '2026-12-19')`,
      params: [u(301), LOJA, JSON.stringify({ name: 'Maria', ids_locais: [local] })],
    }]);
    expect(await clienteDaVenda(db, local)).toEqual({ customerId: u(301), customerLocalId: null });
    expect(await clienteDaVenda(db, null)).toEqual({ customerId: null, customerLocalId: null });
  });
});

describe('resposta do push', () => {
  test('cliente juntada: mapa local → server_id; a venda na fila não é reescrita', async () => {
    const { db } = await lojaPronta();
    const c = await criarClienteLocal(db, { nome: 'Maria' }, { companyId: LOJA, agora: AGORA });
    await vendaDoCaixaPelaFila(db, corpoDaVenda(c.id), optsDaVenda(u(500)));
    const antes = (await fila(db))[1].payload;
    const srv = servidorDoPush(() => CLI_SERVIDOR);
    const r = await enviarFila(db, srv, DEV, { agora: () => AGORA });
    expect(r.enviadas).toBe(2);
    expect(srv.lotes[0].ops.map((o: any) => o.tipo)).toEqual(['cliente.criar', 'venda.criar']);
    expect(srv.lotes[0].ops[1].payload.customer_local_id).toBe(c.id);
    expect(await db.todos('SELECT * FROM mapa_ids')).toEqual([{ local_id: c.id, entidade: 'cliente', server_id: CLI_SERVIDOR, juntado: 1 }]);
    const [linha] = (await clientesLocais(db)).filter((x) => x.id === c.id);
    expect(linha.local).toBe(1);
    expect(JSON.parse(linha.dados)).toMatchObject({ server_id: CLI_SERVIDOR, juntado: true });
    expect((await fila(db))[1].payload).toBe(antes);
    // Juntada com uma que já desceu: a lista do Caixa mostra só a do servidor.
    const lista = await clientesNoFormatoDaApi(db);
    expect(lista.customers.map((x: any) => x.id)).toEqual([CLI_SERVIDOR]);
  });

  test('cliente nova: server_id = id local, juntado 0', async () => {
    const { db } = await lojaPronta();
    const c = await criarClienteLocal(db, { nome: 'Maria' }, { companyId: LOJA, agora: AGORA });
    await enviarFila(db, servidorDoPush(), DEV, { agora: () => AGORA });
    expect(await db.todos('SELECT local_id, server_id, juntado FROM mapa_ids')).toEqual([{ local_id: c.id, server_id: c.id, juntado: 0 }]);
  });
});

describe('descida (ids_locais)', () => {
  test('pull da cliente juntada apaga a cópia local; cliente nova troca local = 1 por 0', async () => {
    const { db, srv } = await lojaPronta();
    const a = await criarClienteLocal(db, { nome: 'Maria' }, { companyId: LOJA, agora: AGORA });
    const b = await criarClienteLocal(db, { nome: 'Rita' }, { companyId: LOJA, agora: new Date(AGORA.getTime() + 1000) });
    srv.proximoPull([
      { entidade: 'cliente', acao: 'upsert', id: CLI_SERVIDOR, dados: { name: 'Joana', ids_locais: [a.id.toUpperCase()] } },
      { entidade: 'cliente', acao: 'upsert', id: b.id, dados: { name: 'Rita', ids_locais: [b.id] } },
    ]);
    await puxarMudancas(db, srv);
    const linhas = await clientesLocais(db);
    expect(linhas.map((l) => [l.id, l.local])).toEqual([[CLI_SERVIDOR, 0], [b.id, 0]]);
    // O Caixa que ainda segurava o id local acha a cliente do servidor.
    expect(await clienteDaVenda(db, a.id)).toEqual({ customerId: CLI_SERVIDOR, customerLocalId: null });
    expect(await clienteDaVenda(db, b.id)).toEqual({ customerId: b.id, customerLocalId: null });
  });

  test('recarga: apaga a local que virou cliente do servidor e mantém as não resolvidas e a juntada com loja irmã', async () => {
    const { db, srv } = await lojaPronta();
    const resolvida = await criarClienteLocal(db, { nome: 'Maria' }, { companyId: LOJA, agora: AGORA });
    const pendente = await criarClienteLocal(db, { nome: 'Rita' }, { companyId: LOJA, agora: new Date(AGORA.getTime() + 1000) });
    const irma = await criarClienteLocal(db, { nome: 'Bia' }, { companyId: LOJA, agora: new Date(AGORA.getTime() + 2000) });
    // Bia foi juntada com cliente de outra loja do mesmo dono: nunca desce.
    await enviarFila(db, servidorDoPush((l) => (l === irma.id ? u(999) : l)), DEV, { agora: () => AGORA });
    srv.carga = [
      { id: CLI_SERVIDOR, dados: { name: 'Joana', ids_locais: [] } },
      { id: u(302), dados: { name: 'Maria S.', ids_locais: [resolvida.id] } },
    ];
    await carregarTudo(db, srv);
    const linhas = await clientesLocais(db);
    expect(linhas.map((l) => [l.id, l.local])).toEqual([
      [irma.id, 1], [CLI_SERVIDOR, 0], [u(302), 0], [pendente.id, 1],
    ]);
    expect(JSON.parse(linhas[0].dados).server_id).toBe(u(999));
    // A juntada com loja irmã continua no Caixa, e a venda dela segue pelo id local.
    const lista = await clientesNoFormatoDaApi(db);
    expect(lista.customers.map((c: any) => c.name)).toEqual(['Bia', 'Joana', 'Maria S.', 'Rita']);
    expect(await clienteDaVenda(db, irma.id)).toEqual({ customerId: null, customerLocalId: irma.id });
  });
});
