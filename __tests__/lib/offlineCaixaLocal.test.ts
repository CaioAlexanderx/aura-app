/**
 * @jest-environment node
 */
// ap-37 (22/12/2026): abrir caixa, sangria e suprimento sem internet no app
// para PC; fechar só online (D7). SQLite de verdade (node:sqlite) e servidor
// falso no contrato (Aura-backend docs/CONTRACT_SYNC_OFFLINE.md §3 caixa.*).
import { criarAdaptadorSincrono, abrirBancoLocal, AdaptadorLocal } from '@/lib/offline/adaptador';
import { carregarTudo, ServidorDaDescida } from '@/lib/offline/descida';
import { enviarFila, OperacaoNaFila, RespostaDoPush, ServidorDaFila } from '@/lib/offline/fila';
import {
  abrirCaixaLocal, caixaDoComputador, CaixaForaDaFila, conciliarCaixaLocal, encerrarCaixaLocal, guardadosDoCaixa,
  registrarMovimentoLocal, sessaoComOComputador, sessaoLocalAberta, sessaoParaAFila,
} from '@/lib/offline/caixaLocal';
import { vendaDoCaixaPelaFila } from '@/lib/offline/vendaPelaFila';
import { definirBancoLocal, esquecerBancoLocal } from '@/lib/offline/respostasLocais';

jest.mock('@/lib/desktop', () => ({ ...jest.requireActual('@/lib/desktop'), ehDesktop: () => true }));
// eslint-disable-next-line import/first
import { finalizarPelaFila, abrirCaixaPelaFila, movimentoDoCaixaPelaFila, enviarFilaAntesDeFechar } from '@/lib/offline/caixaPelaFila';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { DatabaseSync } = require('node:sqlite');

const abertos: AdaptadorLocal[] = [];
afterEach(async () => {
  esquecerBancoLocal();
  for (const a of abertos.splice(0)) await a.fechar().catch(() => undefined);
});

const AGORA = new Date('2026-12-22T13:00:00Z');
const DEPOIS = new Date('2026-12-22T13:05:00Z');
const u = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const P1 = u(1);
const LOJA = u(900);
const OUTRA = u(901);
const FUNC = u(50);
const USER = u(60);
const SESSAO_SERVIDOR = u(700);
const SESSAO_ONLINE = u(701);
const CHAVE = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';

async function lojaPronta(meta: Record<string, string> = { company_id: LOJA }) {
  const a = criarAdaptadorSincrono(new DatabaseSync(':memory:'));
  abertos.push(a);
  const db = await abrirBancoLocal(a);
  const srv: ServidorDaDescida = {
    async snapshot(entidade) {
      const itens = entidade === 'produtos' ? [{ id: P1, dados: { name: 'Meia', price: 20, stock_qty: 5 } }] : [];
      return { entidade, itens, proxima_pagina: null, cursor: 'c0' };
    },
    async pull(cursor) { return { mudancas: [], cursor, tem_mais: false }; },
  };
  await carregarTudo(db, srv);
  for (const [k, v] of Object.entries(meta)) await db.lote([{ sql: 'INSERT OR REPLACE INTO meta (chave, valor) VALUES (?, ?)', params: [k, v] }]);
  return db;
}

const fila = (db: AdaptadorLocal) => db.todos<OperacaoNaFila>('SELECT * FROM fila ORDER BY device_seq');
const venda = (pagamento = 'dinheiro') => ({ items: [{ product_id: P1, quantity: 1, unit_price: 20 }], payment_method: pagamento });

/** Servidor do push: caixa.abrir devolve `sessao` (e juntada), o resto aplica. */
function servidor(resp: { sessao?: string; juntada?: boolean; pendencias?: any[]; rejeitar?: boolean } = {}): ServidorDaFila & { lotes: any[] } {
  const lotes: any[] = [];
  return {
    lotes,
    async push(lote) {
      lotes.push(JSON.parse(JSON.stringify(lote)));
      return {
        resultados: lote.ops.map((o: any) => {
          if (o.tipo !== 'caixa.abrir') return { op_id: o.op_id, status: 'aplicada', server_id: u(800 + o.device_seq), pendencias: [] };
          if (resp.rejeitar) return { op_id: o.op_id, status: 'rejeitada', erro: { code: 'PAYLOAD_INVALIDO' } };
          return {
            op_id: o.op_id, status: resp.pendencias && resp.pendencias.length ? 'pendente' : 'aplicada',
            server_id: resp.sessao ?? SESSAO_SERVIDOR, pendencias: resp.pendencias ?? [],
            ...(resp.juntada ? { juntada: true } : {}),
          };
        }),
        licenca: null,
      } as RespostaDoPush;
    },
  };
}

describe('abrir o caixa sem internet', () => {
  test('sessão local (UUID v7), linha em sessoes_caixa e caixa.abrir na fila, num lote só', async () => {
    const db = await lojaPronta();
    const s = await abrirCaixaLocal(db, { valorInicial: 150, operadorId: FUNC, operadorNome: 'Ana' }, { companyId: LOJA, userId: USER, agora: AGORA });
    expect(s.sessaoLocalId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    const ops = await fila(db);
    expect(ops).toHaveLength(1);
    expect(ops[0]).toMatchObject({ tipo: 'caixa.abrir', sessao_local_id: s.sessaoLocalId, user_id: USER, status: 'pendente' });
    // Contrato: valor_inicial como número.
    expect(JSON.parse(ops[0].payload)).toEqual({ sessao_local_id: s.sessaoLocalId, valor_inicial: 150, operador_id: FUNC });
    expect(s.deviceSeq).toBe(Number(ops[0].device_seq));
    const aberta = await sessaoLocalAberta(db, LOJA);
    expect(aberta).toMatchObject({ sessaoLocalId: s.sessaoLocalId, operadorNome: 'Ana', valorInicial: 150, serverId: null, enviada: false });
  });

  test('troco arredonda no centavo; negativo, já aberto, outra loja e licença vencida não abrem', async () => {
    const db = await lojaPronta();
    await expect(abrirCaixaLocal(db, { valorInicial: -1 }, { companyId: LOJA, agora: AGORA })).rejects.toMatchObject({ motivo: 'VALOR_INVALIDO' });
    await expect(abrirCaixaLocal(db, { valorInicial: 1 }, { companyId: OUTRA, agora: AGORA })).rejects.toMatchObject({ motivo: 'OUTRA_LOJA' });
    await abrirCaixaLocal(db, { valorInicial: 12.499 }, { companyId: LOJA, agora: AGORA });
    expect(JSON.parse((await fila(db))[0].payload).valor_inicial).toBe(12.5);
    await expect(abrirCaixaLocal(db, { valorInicial: 1 }, { companyId: LOJA, agora: AGORA })).rejects.toBeInstanceOf(CaixaForaDaFila);
    await expect(abrirCaixaLocal(db, { valorInicial: 1 }, { companyId: LOJA, agora: AGORA })).rejects.toMatchObject({ motivo: 'JA_ABERTO' });

    const vencida = await lojaPronta({ company_id: LOJA, licenca_expira_em: '2026-12-01T00:00:00Z' });
    await expect(abrirCaixaLocal(vencida, { valorInicial: 1 }, { companyId: LOJA, agora: AGORA })).rejects.toMatchObject({ motivo: 'LICENCA_VENCIDA' });
  });

  test('multi-CNPJ: a sessão é da loja do banco; outra loja logada não vê caixa aberto', async () => {
    const db = await lojaPronta();
    await abrirCaixaLocal(db, { valorInicial: 0 }, { companyId: LOJA, agora: AGORA });
    expect(await sessaoLocalAberta(db, OUTRA)).toBeNull();
    expect(await sessaoParaAFila(db, OUTRA, null)).toBeNull();
  });
});

describe('sangria e suprimento sem internet', () => {
  test('vão na sessão aberta aqui, com valor numérico e motivo; aparecem como guardados', async () => {
    const db = await lojaPronta();
    const s = await abrirCaixaLocal(db, { valorInicial: 100 }, { companyId: LOJA, agora: AGORA });
    const m1 = await registrarMovimentoLocal(db, { tipo: 'sangria', valor: 30, motivo: '  depósito ' }, { companyId: LOJA, agora: DEPOIS });
    await registrarMovimentoLocal(db, { tipo: 'suprimento', valor: 10 }, { companyId: LOJA, agora: DEPOIS });
    const ops = await fila(db);
    expect(ops.map((o) => o.tipo)).toEqual(['caixa.abrir', 'caixa.sangria', 'caixa.suprimento']);
    expect(ops[1].sessao_local_id).toBe(s.sessaoLocalId);
    expect(JSON.parse(ops[1].payload)).toEqual({ sessao_local_id: s.sessaoLocalId, valor: 30, motivo: 'depósito' });
    expect(m1).toMatchObject({ tipo: 'sangria', valor: 30, guardado: true });

    const c = await caixaDoComputador(db, LOJA, null);
    expect(c.guardados).toMatchObject({ sangrias: 30, suprimentos: 10 });
    expect(c.guardados.movimentos.map((m) => m.id)).toEqual(['fila:' + ops[1].op_id, 'fila:' + ops[2].op_id]);
  });

  // ap-36b: a chave da tentativa online sem resposta vai junto (o servidor
  // reconhece e não conta duas vezes); chave que não é UUID não vai.
  test('chave da tentativa online vai como chave_online; chave torta não vai', async () => {
    const db = await lojaPronta();
    const chave = '0193f0a2-7b1c-7d2e-8f3a-4b5c6d7e8f90';
    await registrarMovimentoLocal(db, { tipo: 'sangria', valor: 5, chaveOnline: chave.toUpperCase() }, { companyId: LOJA, sessaoOnlineId: SESSAO_ONLINE, agora: AGORA });
    await registrarMovimentoLocal(db, { tipo: 'sangria', valor: 6, chaveOnline: 'v123' }, { companyId: LOJA, sessaoOnlineId: SESSAO_ONLINE, agora: AGORA });
    const ops = await fila(db);
    expect(JSON.parse(ops[0].payload).chave_online).toBe(chave);
    expect(JSON.parse(ops[1].payload)).not.toHaveProperty('chave_online');
  });

  test('caixa aberto online (internet caiu depois): vai com o id da sessão online', async () => {
    const db = await lojaPronta();
    const m = await registrarMovimentoLocal(db, { tipo: 'sangria', valor: 5 }, { companyId: LOJA, sessaoOnlineId: SESSAO_ONLINE, agora: AGORA });
    expect(m.sessaoLocalId).toBe(SESSAO_ONLINE);
    expect((await guardadosDoCaixa(db, [SESSAO_ONLINE])).sangrias).toBe(5);
  });

  test('sem caixa aberto (nem aqui nem online), valor zero ou acima do teto: não vai', async () => {
    const db = await lojaPronta();
    await expect(registrarMovimentoLocal(db, { tipo: 'sangria', valor: 5 }, { companyId: LOJA, agora: AGORA })).rejects.toMatchObject({ motivo: 'SEM_CAIXA_ABERTO' });
    await expect(registrarMovimentoLocal(db, { tipo: 'sangria', valor: 0 }, { companyId: LOJA, sessaoOnlineId: SESSAO_ONLINE, agora: AGORA })).rejects.toMatchObject({ motivo: 'VALOR_INVALIDO' });
    await expect(registrarMovimentoLocal(db, { tipo: 'suprimento', valor: 1_000_001 }, { companyId: LOJA, sessaoOnlineId: SESSAO_ONLINE, agora: AGORA })).rejects.toMatchObject({ motivo: 'VALOR_INVALIDO' });
    expect(await fila(db)).toHaveLength(0);
  });
});

describe('venda e caixa', () => {
  test('a venda leva a sessão aberta aqui (vale mais que a online) e entra nos totais guardados', async () => {
    const db = await lojaPronta();
    const s = await abrirCaixaLocal(db, { valorInicial: 50 }, { companyId: LOJA, agora: AGORA });
    expect(await sessaoParaAFila(db, LOJA, SESSAO_ONLINE)).toBe(s.sessaoLocalId);
    await vendaDoCaixaPelaFila(db, venda('dinheiro'), {
      chave: CHAVE, companyId: LOJA, totalDaTela: 20, sessaoLocalId: await sessaoParaAFila(db, LOJA, null), agora: DEPOIS,
    });
    const ops = await fila(db);
    expect(ops[1]).toMatchObject({ tipo: 'venda.criar', sessao_local_id: s.sessaoLocalId });
    const c = await caixaDoComputador(db, LOJA, null);
    expect(c.guardados.quantasVendas).toBe(1);
    expect(c.guardados.vendas).toMatchObject({ dinheiro: 20, geral: 20 });
  });

  test('finalizarPelaFila: sem caixa aberto e loja que exige caixa, a venda não vai (CAIXA_FECHADO)', async () => {
    const db = await lojaPronta();
    definirBancoLocal(() => db);
    const motivos: string[] = [];
    const r = await finalizarPelaFila(venda(), {
      chave: CHAVE, companyId: LOJA, totalDaTela: 20, sessaoLocalId: null, caixaObrigatorio: true,
      aoRecusar: (m) => { motivos.push(m); },
    });
    expect(r).toBeNull();
    expect(motivos).toEqual(['CAIXA_FECHADO']);
    expect(await fila(db)).toHaveLength(0);
  });

  test('finalizarPelaFila: com o caixa aberto aqui, a venda vai na sessão local; loja sem trava de caixa vende sem sessão', async () => {
    const db = await lojaPronta();
    definirBancoLocal(() => db);
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    // Sem trava: como antes do ap-37.
    const semTrava = await finalizarPelaFila(venda(), { chave: CHAVE, companyId: LOJA, totalDaTela: 20, sessaoLocalId: null });
    expect(semTrava).not.toBeNull();
    expect((await fila(db))[0].sessao_local_id).toBeNull();

    const s = await abrirCaixaPelaFila({ valorInicial: 0 }, { companyId: LOJA });
    expect(s).not.toBeNull();
    const r = await finalizarPelaFila(venda(), {
      chave: 'bbbbbbbb-bbbb-4ccc-8ddd-eeeeeeeeeeee', companyId: LOJA, totalDaTela: 20, sessaoLocalId: SESSAO_ONLINE, caixaObrigatorio: true,
    });
    expect(r).not.toBeNull();
    const ops = await fila(db);
    expect(ops[2]).toMatchObject({ tipo: 'venda.criar', sessao_local_id: s!.sessaoLocalId });

    const m = await movimentoDoCaixaPelaFila({ tipo: 'suprimento', valor: 7 }, { companyId: LOJA, sessaoOnlineId: SESSAO_ONLINE });
    expect(m).toMatchObject({ tipo: 'suprimento', valor: 7 });
    expect((await fila(db))[3].sessao_local_id).toBe(s!.sessaoLocalId);
  });
});

describe('resposta do push e o fim da sessão local', () => {
  test('caixa.abrir aplicado: a sessão local ganha o id do servidor (mapa_ids sessao_caixa)', async () => {
    const db = await lojaPronta();
    const s = await abrirCaixaLocal(db, { valorInicial: 50 }, { companyId: LOJA, agora: AGORA });
    await enviarFila(db, servidor(), 'dev', { agora: () => DEPOIS });
    expect(await sessaoLocalAberta(db, LOJA)).toMatchObject({ serverId: SESSAO_SERVIDOR, enviada: true, juntada: false, recusada: false });
    expect(await db.um('SELECT * FROM mapa_ids WHERE local_id = ?', [s.sessaoLocalId])).toMatchObject({ entidade: 'sessao_caixa', server_id: SESSAO_SERVIDOR, juntado: 0 });
  });

  test('juntada (outro caixa já aberto): grava juntado = 1, pela flag ou pela pendência CAIXA_JUNTADO', async () => {
    const db = await lojaPronta();
    await abrirCaixaLocal(db, { valorInicial: 50 }, { companyId: LOJA, agora: AGORA });
    await enviarFila(db, servidor({ sessao: SESSAO_ONLINE, juntada: true, pendencias: [{ tipo: 'CAIXA_JUNTADO' }] }), 'dev', { agora: () => DEPOIS });
    expect(await sessaoLocalAberta(db, LOJA)).toMatchObject({ serverId: SESSAO_ONLINE, juntada: true });
    const op = (await fila(db))[0];
    expect(op.status).toBe('pendencia');
    expect(JSON.parse(op.resposta!)).toMatchObject({ juntada: true });

    const db2 = await lojaPronta();
    await abrirCaixaLocal(db2, { valorInicial: 50 }, { companyId: LOJA, agora: AGORA });
    await enviarFila(db2, servidor({ sessao: SESSAO_ONLINE, pendencias: [{ tipo: 'CAIXA_JUNTADO' }] }), 'dev', { agora: () => DEPOIS });
    expect(await sessaoLocalAberta(db2, LOJA)).toMatchObject({ juntada: true });
  });

  test('conciliação: abertura ainda na fila fica; status do servidor sem a sessão encerra; status pedido antes da resposta não conta', async () => {
    const db = await lojaPronta();
    await abrirCaixaLocal(db, { valorInicial: 50 }, { companyId: LOJA, agora: AGORA });
    // Ainda não subiu: o servidor não conhece, a sessão local fica.
    expect(await conciliarCaixaLocal(db, LOJA, null, DEPOIS)).toBe(false);
    await enviarFila(db, servidor(), 'dev', { agora: () => DEPOIS });
    // Status pedido ANTES da resposta (corrida com o push): não fecha.
    expect(await conciliarCaixaLocal(db, LOJA, null, AGORA)).toBe(false);
    // Mesma sessão aberta no servidor: fica.
    const mais = new Date(DEPOIS.getTime() + 60_000);
    expect(await conciliarCaixaLocal(db, LOJA, { id: SESSAO_SERVIDOR }, mais)).toBe(false);
    expect(await sessaoLocalAberta(db, LOJA)).not.toBeNull();
    // Outro computador fechou: o servidor diz que não há sessão. Acaba aqui.
    expect(await conciliarCaixaLocal(db, LOJA, null, mais)).toBe(true);
    expect(await sessaoLocalAberta(db, LOJA)).toBeNull();
    // Caixa fechado: a venda sem sessão é bloqueada (sessaoParaAFila null).
    expect(await sessaoParaAFila(db, LOJA, null)).toBeNull();
  });

  test('conciliação: fechada e reaberta em outro lugar (outra sessão aberta) encerra a local e vale a online', async () => {
    const db = await lojaPronta();
    await abrirCaixaLocal(db, { valorInicial: 50 }, { companyId: LOJA, agora: AGORA });
    await enviarFila(db, servidor(), 'dev', { agora: () => DEPOIS });
    const mais = new Date(DEPOIS.getTime() + 60_000);
    expect(await conciliarCaixaLocal(db, LOJA, { id: SESSAO_ONLINE }, mais)).toBe(true);
    expect(await sessaoParaAFila(db, LOJA, SESSAO_ONLINE)).toBe(SESSAO_ONLINE);
  });

  test('abertura recusada pelo servidor: a conciliação encerra a sessão local', async () => {
    const db = await lojaPronta();
    await abrirCaixaLocal(db, { valorInicial: 50 }, { companyId: LOJA, agora: AGORA });
    await enviarFila(db, servidor({ rejeitar: true }), 'dev', { agora: () => DEPOIS });
    expect(await sessaoLocalAberta(db, LOJA)).toMatchObject({ recusada: true, serverId: null });
    expect(await conciliarCaixaLocal(db, LOJA, null, new Date(DEPOIS.getTime() + 1000))).toBe(true);
  });

  test('regra do Caio: venda feita com o caixa offline aberto continua na fila com a sessão dela depois do fechamento', async () => {
    const db = await lojaPronta();
    const s = await abrirCaixaLocal(db, { valorInicial: 50 }, { companyId: LOJA, agora: AGORA });
    await vendaDoCaixaPelaFila(db, venda(), { chave: CHAVE, companyId: LOJA, totalDaTela: 20, sessaoLocalId: s.sessaoLocalId, agora: DEPOIS });
    await encerrarCaixaLocal(db);
    const ops = await fila(db);
    expect(ops[1]).toMatchObject({ tipo: 'venda.criar', sessao_local_id: s.sessaoLocalId, status: 'pendente' });
  });

  test('antes de fechar: sobe a fila e diz se a abertura feita aqui ainda não chegou', async () => {
    const db = await lojaPronta();
    definirBancoLocal(() => db);
    await abrirCaixaLocal(db, { valorInicial: 50 }, { companyId: LOJA, agora: AGORA });
    // Sem motor ligado (sem internet no teste): nada sobe.
    expect(await enviarFilaAntesDeFechar(LOJA)).toEqual({ restantes: 1, aberturaNaoSubiu: true });
    await enviarFila(db, servidor(), 'dev', { agora: () => DEPOIS });
    expect(await enviarFilaAntesDeFechar(LOJA)).toEqual({ restantes: 0, aberturaNaoSubiu: false });
  });
});

describe('a sessão que a tela mostra', () => {
  const online = {
    id: SESSAO_ONLINE, opened_at: '2026-12-22T11:00:00Z', troco_inicial: 100, opened_by: { id: USER, name: 'Caio' },
    totais_ao_vivo: { pix: 10, cartao_debito: 0, cartao_credito: 0, dinheiro: 5, fiado: 0, outros: 0, geral: 15 },
  };

  test('online com vendas guardadas: soma nos totais; sem nada guardado: a mesma do servidor', async () => {
    const db = await lojaPronta();
    await vendaDoCaixaPelaFila(db, venda('dinheiro'), { chave: CHAVE, companyId: LOJA, totalDaTela: 20, sessaoLocalId: SESSAO_ONLINE, agora: AGORA });
    const c = await caixaDoComputador(db, LOJA, SESSAO_ONLINE);
    const s = sessaoComOComputador(online, c)!;
    expect(s.id).toBe(SESSAO_ONLINE);
    expect(s.totais_ao_vivo).toMatchObject({ dinheiro: 25, pix: 10, geral: 35 });
    expect(sessaoComOComputador(online, await caixaDoComputador(await lojaPronta(), LOJA, SESSAO_ONLINE))).toBe(online);
  });

  test('aberta só aqui: montada com a sessão local; nada aberto: null (caixa fechado)', async () => {
    const db = await lojaPronta();
    expect(sessaoComOComputador(null, await caixaDoComputador(db, LOJA, null))).toBeNull();
    const local = await abrirCaixaLocal(db, { valorInicial: 80, operadorId: FUNC, operadorNome: 'Ana' }, { companyId: LOJA, agora: AGORA });
    const s = sessaoComOComputador(null, await caixaDoComputador(db, LOJA, null))!;
    expect(s).toMatchObject({
      id: local.sessaoLocalId, troco_inicial: 80, opened_by: { id: FUNC, name: 'Ana' }, guardada_no_computador: true, opened_at: AGORA.toISOString(),
    });
    expect(s.totais_ao_vivo.geral).toBe(0);
  });
});
