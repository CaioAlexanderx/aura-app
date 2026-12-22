/**
 * @jest-environment node
 */
// ap-37 (22/12/2026), revisão: o caixa aberto no PC sem internet e a venda
// ONLINE seguinte. A internet volta, o POST /pdv/sale chega ao servidor antes
// do caixa.abrir (o motor espera até 5 min depois de falhas seguidas) e a
// loja com a trava de caixa recebia 409 CAIXA_REQUIRED com a tela mostrando
// o caixa aberto: venda travada no balcão.
//   1. abertura ainda na fila + 409: a fila sobe e o POST repete uma vez;
//   2. caixa fechado de verdade (nada aberto aqui, ou a abertura já subiu):
//      o 409 segue, sem repetir;
//   3. a abertura não subiu (servidor pediu para esperar): o 409 segue;
//   4. outra loja logada (multi-CNPJ), fora do PC ou sem companyId: nada muda.
import { criarAdaptadorSincrono, abrirBancoLocal, AdaptadorLocal } from '@/lib/offline/adaptador';
import { carregarTudo, ServidorDaDescida } from '@/lib/offline/descida';
import { enviarFila, ServidorDaFila, RespostaDoPush } from '@/lib/offline/fila';
import { abrirCaixaLocal, sessaoLocalAberta } from '@/lib/offline/caixaLocal';
import { definirBancoLocal, esquecerBancoLocal } from '@/lib/offline/respostasLocais';
import { definirMotorAtivo } from '@/lib/offline/motor';

let mockNoPc = true;
jest.mock('@/lib/desktop', () => ({ ehDesktop: () => mockNoPc }));

// eslint-disable-next-line import/first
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

const AGORA = new Date('2026-12-22T13:00:00Z');
const u = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const LOJA = u(900);
const OUTRA = u(901);
const SESSAO_SERVIDOR = u(700);
const DEV = 'dev_01JDDDDDDDDDDDDDDDDDDDDDDD';

async function lojaPronta() {
  const a = criarAdaptadorSincrono(new DatabaseSync(':memory:'));
  abertos.push(a);
  const db = await abrirBancoLocal(a);
  const srv: ServidorDaDescida = {
    async snapshot(entidade) { return { entidade, itens: [], proxima_pagina: null, cursor: 'c0' }; },
    async pull(cursor) { return { mudancas: [], cursor, tem_mais: false }; },
  };
  await carregarTudo(db, srv);
  await db.lote([{ sql: 'INSERT OR REPLACE INTO meta (chave, valor) VALUES (?, ?)', params: ['company_id', LOJA] }]);
  definirBancoLocal(() => db);
  esquecerBancoLocal();
  return db;
}

function servidorDoPush(status: 'aplicada' | 'adiar' = 'aplicada'): ServidorDaFila {
  return {
    async push(lote) {
      return {
        resultados: lote.ops.map((o: any) => (status === 'adiar'
          ? { op_id: o.op_id, status: 'adiar', erro: { code: 'TEMPORARIO', retry_after: 30 } }
          : { op_id: o.op_id, status: 'aplicada', server_id: SESSAO_SERVIDOR, pendencias: [] })),
        licenca: null,
      } as RespostaDoPush;
    },
  };
}

function motor(db: AdaptadorLocal, status: 'aplicada' | 'adiar' = 'aplicada') {
  const m = { rodadas: 0 };
  definirMotorAtivo({
    agora: async () => { m.rodadas++; await enviarFila(db, servidorDoPush(status), DEV, { agora: () => AGORA }); return {} as any; },
    parar() { /* nada */ },
  });
  return m;
}

const caixaFechado = () => Object.assign(new Error('Abra o caixa antes de finalizar a venda.'), { status: 409, data: { code: 'CAIXA_REQUIRED' } });
const corpo = () => ({ items: [{ product_id: u(1), quantity: 1, unit_price: 20 }], payment_method: 'pix' });

/** O servidor de vendas: 409 enquanto o caixa.abrir não subiu. */
function vendas(db: AdaptadorLocal) {
  const enviados: any[] = [];
  const enviar = async (b: any) => {
    enviados.push(b);
    const s = await sessaoLocalAberta(db, LOJA);
    if (!s || !s.serverId) throw caixaFechado();
    return { sale: { id: 'v1' } };
  };
  return { enviados, enviar };
}

describe('venda online com o caixa aberto no PC sem internet', () => {
  test('abertura ainda na fila e o servidor responde CAIXA_REQUIRED: sobe a fila e repete o POST', async () => {
    const db = await lojaPronta();
    await abrirCaixaLocal(db, { valorInicial: 100 }, { companyId: LOJA, agora: AGORA });
    const m = motor(db);
    const { enviados, enviar } = vendas(db);
    const original = corpo();

    const r = await enviarVendaOnline(original, enviar, { companyId: LOJA });
    expect(r).toEqual({ sale: { id: 'v1' } });
    expect(m.rodadas).toBe(1);
    expect(enviados).toHaveLength(2);
    expect(enviados[1]).toBe(original); // o mesmo corpo (e a mesma chave de idempotência, no useCart)
    expect((await sessaoLocalAberta(db, LOJA))!.serverId).toBe(SESSAO_SERVIDOR);
  });

  test('nenhum caixa aberto aqui: o 409 segue, sem subir fila nem repetir', async () => {
    const db = await lojaPronta();
    const m = motor(db);
    const { enviados, enviar } = vendas(db);
    await expect(enviarVendaOnline(corpo(), enviar, { companyId: LOJA })).rejects.toMatchObject({ data: { code: 'CAIXA_REQUIRED' } });
    expect(m.rodadas).toBe(0);
    expect(enviados).toHaveLength(1);
  });

  test('a abertura já tinha subido (a sessão fechou em outro lugar): o 409 segue, sem repetir', async () => {
    const db = await lojaPronta();
    await abrirCaixaLocal(db, { valorInicial: 100 }, { companyId: LOJA, agora: AGORA });
    await enviarFila(db, servidorDoPush(), DEV, { agora: () => AGORA });
    const m = motor(db);
    let n = 0;
    await expect(enviarVendaOnline(corpo(), async () => { n++; throw caixaFechado(); }, { companyId: LOJA }))
      .rejects.toMatchObject({ data: { code: 'CAIXA_REQUIRED' } });
    expect(m.rodadas).toBe(0);
    expect(n).toBe(1);
  });

  test('o servidor pediu para esperar o caixa.abrir: o 409 segue, sem segundo POST', async () => {
    const db = await lojaPronta();
    await abrirCaixaLocal(db, { valorInicial: 100 }, { companyId: LOJA, agora: AGORA });
    const m = motor(db, 'adiar');
    const { enviados, enviar } = vendas(db);
    await expect(enviarVendaOnline(corpo(), enviar, { companyId: LOJA })).rejects.toMatchObject({ data: { code: 'CAIXA_REQUIRED' } });
    expect(m.rodadas).toBe(1);
    expect(enviados).toHaveLength(1);
  });

  test('outra loja logada (multi-CNPJ), fora do PC e sem companyId: nada muda', async () => {
    const db = await lojaPronta();
    await abrirCaixaLocal(db, { valorInicial: 100 }, { companyId: LOJA, agora: AGORA });
    const m = motor(db);
    let n = 0;
    const enviar = async () => { n++; throw caixaFechado(); };
    await expect(enviarVendaOnline(corpo(), enviar, { companyId: OUTRA })).rejects.toMatchObject({ data: { code: 'CAIXA_REQUIRED' } });
    await expect(enviarVendaOnline(corpo(), enviar)).rejects.toMatchObject({ data: { code: 'CAIXA_REQUIRED' } });
    mockNoPc = false;
    await expect(enviarVendaOnline(corpo(), enviar, { companyId: LOJA })).rejects.toMatchObject({ data: { code: 'CAIXA_REQUIRED' } });
    expect(m.rodadas).toBe(0);
    expect(n).toBe(3);
  });

  test('outro erro da venda não mexe na fila', async () => {
    const db = await lojaPronta();
    await abrirCaixaLocal(db, { valorInicial: 100 }, { companyId: LOJA, agora: AGORA });
    const m = motor(db);
    const erro = Object.assign(new Error('x'), { status: 422, data: { code: 'CREDIARIO_REQUIRES_CUSTOMER' } });
    await expect(enviarVendaOnline(corpo(), async () => { throw erro; }, { companyId: LOJA })).rejects.toBe(erro);
    expect(m.rodadas).toBe(0);
  });
});
