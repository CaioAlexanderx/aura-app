/**
 * @jest-environment node
 */
// ap-13a (19/12/2026), revisão: a cliente criada no PC sem internet fica no
// carrinho com o id local. Quando a internet volta, a venda vai pelo POST
// /pdv/sale, e o servidor só conhece esse id se a cliente entrou como nova.
// Sem a troca, a venda travava em 404 CUSTOMER_NOT_FOUND:
//   1. cliente juntada com uma que já existia: vai o id do servidor;
//   2. cliente.criar ainda na fila + 404: a fila sobe e o POST repete;
//   3. o corpo original não muda (a fila precisa do id local);
//   4. fora do PC, sem cliente ou cliente do servidor: nada muda.
import { criarAdaptadorSincrono, abrirBancoLocal, AdaptadorLocal } from '@/lib/offline/adaptador';
import { carregarTudo, puxarMudancas, ServidorDaDescida, ItemDaCarga } from '@/lib/offline/descida';
import { enviarFila, ServidorDaFila, RespostaDoPush } from '@/lib/offline/fila';
import { clienteLocalNoServidor, criarClienteLocal } from '@/lib/offline/clienteLocal';
import { definirBancoLocal, esquecerBancoLocal } from '@/lib/offline/respostasLocais';
import { definirMotorAtivo } from '@/lib/offline/motor';

let mockNoPc = true;
jest.mock('@/lib/desktop', () => ({ ehDesktop: () => mockNoPc }));

import { enviarVendaOnline } from '@/lib/offline/clienteNaVendaOnline';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { DatabaseSync } = require('node:sqlite');

const abertos: AdaptadorLocal[] = [];
afterEach(async () => {
  definirMotorAtivo(null);
  definirBancoLocal(() => null);
  esquecerBancoLocal();
  mockNoPc = true;
  for (const a of abertos.splice(0)) await a.fechar().catch(() => undefined);
});

const AGORA = new Date('2026-12-19T15:00:00Z');
const u = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const LOJA = u(900);
const CLI_SERVIDOR = u(300);
const DEV = 'dev_01JDDDDDDDDDDDDDDDDDDDDDDD';

async function lojaPronta() {
  const a = criarAdaptadorSincrono(new DatabaseSync(':memory:'));
  abertos.push(a);
  const db = await abrirBancoLocal(a);
  let pull: any[] = [];
  const carga: ItemDaCarga[] = [{ id: CLI_SERVIDOR, dados: { name: 'Joana', phone: '11977776666', ids_locais: [] } }];
  const srv: ServidorDaDescida & { proximoPull: (m: any[]) => void } = {
    proximoPull: (m) => { pull = m; },
    async snapshot(entidade) {
      return { entidade, itens: entidade === 'clientes' ? carga : [], proxima_pagina: null, cursor: 'c0' };
    },
    async pull(cursor) { const m = pull; pull = []; return { mudancas: m, cursor: cursor + '+', tem_mais: false }; },
  };
  await carregarTudo(db, srv);
  await db.lote([{ sql: 'INSERT OR REPLACE INTO meta (chave, valor) VALUES (?, ?)', params: ['company_id', LOJA] }]);
  definirBancoLocal(() => db);
  esquecerBancoLocal();
  return { db, srv };
}

function servidorDoPush(serverIdDoCliente: (localId: string) => string): ServidorDaFila {
  return {
    async push(lote) {
      return {
        resultados: lote.ops.map((o: any) => ({ op_id: o.op_id, status: 'aplicada', server_id: serverIdDoCliente(o.payload.customer_local_id), pendencias: [] })),
        licenca: null,
      } as RespostaDoPush;
    },
  };
}

const naoAchou = () => Object.assign(new Error('Cliente não encontrado nesta empresa.'), { status: 404, data: { code: 'CUSTOMER_NOT_FOUND' } });
const corpo = (customerId?: string) => ({ items: [{ product_id: u(1), quantity: 1, unit_price: 20 }], payment_method: 'pix', customer_id: customerId });

describe('venda online de cliente criada no PC sem internet', () => {
  test('cliente juntada com uma que já existia: o POST leva o id do servidor', async () => {
    const { db } = await lojaPronta();
    const c = await criarClienteLocal(db, { nome: 'Joana', telefone: '11977776666' }, { companyId: LOJA, agora: AGORA });
    await enviarFila(db, servidorDoPush(() => CLI_SERVIDOR), DEV, { agora: () => AGORA });
    expect(await clienteLocalNoServidor(db, c.id)).toEqual({ serverId: CLI_SERVIDOR, pendente: false });

    const original = corpo(c.id);
    const enviados: any[] = [];
    const r = await enviarVendaOnline(original, async (b) => { enviados.push(b); return { sale: { id: 'v1' } }; });
    expect(r).toEqual({ sale: { id: 'v1' } });
    expect(enviados).toHaveLength(1);
    expect(enviados[0].customer_id).toBe(CLI_SERVIDOR);
    expect(enviados[0].items).toEqual(original.items);
    // O corpo do carrinho fica com o id local: se cair na fila, vai como customer_local_id.
    expect(original.customer_id).toBe(c.id);
  });

  test('juntada e a cópia local já saiu na descida (ids_locais): ainda acha a do servidor', async () => {
    const { db, srv } = await lojaPronta();
    const c = await criarClienteLocal(db, { nome: 'Joana', telefone: '11977776666' }, { companyId: LOJA, agora: AGORA });
    await enviarFila(db, servidorDoPush(() => CLI_SERVIDOR), DEV, { agora: () => AGORA });
    await db.lote([{ sql: 'DELETE FROM mapa_ids' }]); // banco restaurado sem o mapa
    srv.proximoPull([{ entidade: 'cliente', acao: 'upsert', id: CLI_SERVIDOR, dados: { name: 'Joana', phone: '11977776666', ids_locais: [c.id] } }]);
    await puxarMudancas(db, srv);
    expect(await db.um('SELECT 1 AS x FROM clientes WHERE id = ?', [c.id])).toBeUndefined();

    const enviados: any[] = [];
    await enviarVendaOnline(corpo(c.id), async (b) => { enviados.push(b); return {}; });
    expect(enviados.map((b) => b.customer_id)).toEqual([CLI_SERVIDOR]);
  });

  test('cliente.criar ainda na fila e o servidor responde 404: sobe a fila e repete com o id do servidor', async () => {
    const { db } = await lojaPronta();
    const c = await criarClienteLocal(db, { nome: 'Joana', telefone: '11977776666' }, { companyId: LOJA, agora: AGORA });
    expect(await clienteLocalNoServidor(db, c.id)).toEqual({ serverId: null, pendente: true });
    let rodadas = 0;
    definirMotorAtivo({
      agora: async () => { rodadas++; await enviarFila(db, servidorDoPush(() => CLI_SERVIDOR), DEV, { agora: () => AGORA }); return {} as any; },
      parar() { /* nada */ },
    });

    const enviados: any[] = [];
    const r = await enviarVendaOnline(corpo(c.id), async (b) => {
      enviados.push(b);
      if (b.customer_id === c.id) throw naoAchou();
      return { sale: { id: 'v2' } };
    });
    expect(r).toEqual({ sale: { id: 'v2' } });
    expect(rodadas).toBe(1);
    expect(enviados.map((b) => b.customer_id)).toEqual([c.id, CLI_SERVIDOR]);
  });

  test('cliente nova (server_id = id local) que ainda não tinha subido: repete com o mesmo id', async () => {
    const { db } = await lojaPronta();
    const c = await criarClienteLocal(db, { nome: 'Maria' }, { companyId: LOJA, agora: AGORA });
    definirMotorAtivo({
      agora: async () => { await enviarFila(db, servidorDoPush((l) => l), DEV, { agora: () => AGORA }); return {} as any; },
      parar() { /* nada */ },
    });
    let n = 0;
    const r = await enviarVendaOnline(corpo(c.id), async (b) => { n++; if (n === 1) throw naoAchou(); return b.customer_id; });
    expect(r).toBe(c.id);
    expect(n).toBe(2);
  });

  test('cliente.criar na fila e a venda falha por conexão: o erro sobe (a venda vai pela fila), sem rodada extra', async () => {
    const { db } = await lojaPronta();
    const c = await criarClienteLocal(db, { nome: 'Maria' }, { companyId: LOJA, agora: AGORA });
    const agora = jest.fn(async () => ({} as any));
    definirMotorAtivo({ agora, parar() { /* nada */ } });
    const semRede = Object.assign(new Error('Failed to fetch'), { isNetworkError: true });
    await expect(enviarVendaOnline(corpo(c.id), async () => { throw semRede; })).rejects.toBe(semRede);
    expect(agora).not.toHaveBeenCalled();
    expect(db).toBeTruthy();
  });

  test('404 e a fila não subiu a cliente: o 404 original sobe, uma repetição só', async () => {
    const { db } = await lojaPronta();
    const c = await criarClienteLocal(db, { nome: 'Maria' }, { companyId: LOJA, agora: AGORA });
    definirMotorAtivo({ agora: async () => ({} as any), parar() { /* nada */ } });
    const erro = naoAchou();
    let n = 0;
    await expect(enviarVendaOnline(corpo(c.id), async () => { n++; throw erro; })).rejects.toBe(erro);
    expect(n).toBe(1);
    expect(db).toBeTruthy();
  });

  test('cliente do servidor, venda sem cliente, fora do PC ou sem cópia local: o corpo vai intacto', async () => {
    const { db } = await lojaPronta();
    const c = await criarClienteLocal(db, { nome: 'Joana' }, { companyId: LOJA, agora: AGORA });
    await enviarFila(db, servidorDoPush(() => CLI_SERVIDOR), DEV, { agora: () => AGORA });
    const mesmo = async (b: any) => {
      let foi: any;
      await enviarVendaOnline(b, async (x) => { foi = x; return {}; });
      expect(foi).toBe(b);
    };
    await mesmo(corpo(CLI_SERVIDOR));
    await mesmo(corpo(undefined));
    await mesmo(corpo(u(777))); // cliente de loja irmã, que não desce
    mockNoPc = false;
    await mesmo(corpo(c.id));
    mockNoPc = true;
    definirBancoLocal(() => null);
    esquecerBancoLocal();
    await mesmo(corpo(c.id));
  });
});
