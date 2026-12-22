/**
 * @jest-environment node
 */
// ap-30b (22/12/2026): crediário no Caixa offline. A cliente desce com o
// crédito desta loja; o Caixa confere com o dado do PC e as vendas a prazo
// ainda na fila; a venda vai pela fila no formato do contrato (ap-12c).
import { abrirBancoLocal, AdaptadorLocal, comoExecutor, criarAdaptadorSincrono } from '@/lib/offline/adaptador';
import { criarClienteLocal } from '@/lib/offline/clienteLocal';
import {
  conferirCrediarioNoPC, creditoDaClienteNoPC, debitoDaVendaNaFila, debitoDoCrediario, lerCrediarioDaLoja,
  META_CREDIARIO_LOJA, perfilDeCreditoNoFormatoDaApi,
} from '@/lib/offline/crediarioLocal';
import { carregarTudo, META_CURSOR, META_RECARREGAR_CLIENTES, puxarMudancas, ServidorDaDescida } from '@/lib/offline/descida';
import { migrar, MIGRACOES } from '@/lib/offline/esquema';
import { operacoesNaoConfirmadas } from '@/lib/offline/fila';
import { ForaDaFila, vendaDoCaixaPelaFila } from '@/lib/offline/vendaPelaFila';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { DatabaseSync } = require('node:sqlite');

const abertos: AdaptadorLocal[] = [];
afterEach(async () => {
  for (const a of abertos.splice(0)) await a.fechar().catch(() => undefined);
});

const AGORA = new Date('2026-12-22T15:00:00Z');
const u = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const P1 = u(1);
const LOJA = u(900);
const MARIA = u(10); // limite 500, deve 400
const JOANA = u(11); // bloqueada
const RITA = u(12); // sem limite
const VELHA = u(13); // desceu antes do ap-30b (sem crediario)

const cred = (limite: number, saldo: number, bloqueado = false, motivo: string | null = null) =>
  ({ limite, saldo_devedor: saldo, bloqueado, motivo_bloqueio: motivo });

function servidor(extra: Partial<ServidorDaDescida> = {}, loja: unknown = { max_parcelas: 10, juros_pct: 5 }): ServidorDaDescida {
  return {
    async snapshot(entidade) {
      const itens = entidade === 'produtos'
        ? [{ id: P1, dados: { name: 'Vestido', price: 100, stock_qty: 9 } }]
        : entidade === 'clientes'
          ? [
            { id: MARIA, dados: { name: 'Maria', crediario: cred(500, 400) } },
            { id: JOANA, dados: { name: 'Joana', crediario: cred(0, 0, true, 'Atrasou 3 parcelas') } },
            { id: RITA, dados: { name: 'Rita', crediario: cred(0, 1000) } },
            { id: VELHA, dados: { name: 'Velha' } },
          ]
          : [];
      return { entidade, itens, proxima_pagina: null, cursor: 'c0' };
    },
    async pull(cursor) { return { mudancas: [], cursor, tem_mais: false, crediario_loja: loja }; },
    ...extra,
  };
}

async function lojaPronta(srv: ServidorDaDescida = servidor()) {
  const a = criarAdaptadorSincrono(new DatabaseSync(':memory:'));
  abertos.push(a);
  const db = await abrirBancoLocal(a);
  await carregarTudo(db, srv);
  await puxarMudancas(db, srv);
  await db.lote([{ sql: 'INSERT OR REPLACE INTO meta (chave, valor) VALUES (?, ?)', params: ['company_id', LOJA] }]);
  return db;
}

const corpo = (extra: Record<string, any> = {}) => ({
  items: [{ product_id: P1, quantity: 1, unit_price: 100, product_name_snapshot: 'Vestido' }],
  payment_method: 'crediario',
  customer_id: MARIA,
  ...extra,
});
let n = 0;
const chave = () => `aaaaaaaa-bbbb-4ccc-8ddd-${String(++n).padStart(12, '0')}`;
const opts = (extra: Record<string, any> = {}) => ({ chave: chave(), companyId: LOJA, totalDaTela: 100, userId: u(60), agora: AGORA, ...extra });

describe('descida do crédito', () => {
  test('a cliente desce com o crédito; o fim do pull guarda as condições da loja', async () => {
    const db = await lojaPronta();
    const m = await db.um<{ valor: string }>('SELECT valor FROM meta WHERE chave = ?', [META_CREDIARIO_LOJA]);
    expect(JSON.parse(m!.valor)).toEqual({ max_parcelas: 10, juros_pct: 5 });
    const c = await creditoDaClienteNoPC(db, MARIA);
    expect(c).toMatchObject({ conhecido: true, limite: 500, saldoDoServidor: 400, naFila: 0, saldoDevedor: 400, bloqueado: false, maxParcelas: 10, jurosPct: 5 });
    expect(await creditoDaClienteNoPC(db, VELHA)).toMatchObject({ conhecido: false, limite: 0 });
    // Servidor antigo (sem crediario_loja): fica a última recebida.
    await puxarMudancas(db, servidor({}, undefined));
    expect(JSON.parse((await db.um<{ valor: string }>('SELECT valor FROM meta WHERE chave = ?', [META_CREDIARIO_LOJA]))!.valor).max_parcelas).toBe(10);
  });

  test('banco de antes do ap-30b: relê só os clientes depois do pull, sem apagar a cópia', async () => {
    const a = criarAdaptadorSincrono(new DatabaseSync(':memory:'));
    abertos.push(a);
    await migrar(comoExecutor(a), { migracoes: MIGRACOES.slice(0, 3) });
    await a.lote([
      { sql: 'INSERT INTO meta (chave, valor) VALUES (?, ?)', params: [META_CURSOR, 'c9'] },
      { sql: `INSERT INTO clientes (id, nome, local, dados, atualizado_em) VALUES (?, 'Maria', 0, '{"name":"Maria"}', 'x')`, params: [MARIA] },
      { sql: `INSERT INTO produtos (id, company_id, nome, ativo, dados, atualizado_em) VALUES (?, ?, 'Vestido', 1, '{}', 'x')`, params: [P1, LOJA] },
    ]);
    const db = await abrirBancoLocal(a);
    expect((await db.um<{ valor: string }>('SELECT valor FROM meta WHERE chave = ?', [META_RECARREGAR_CLIENTES]))!.valor).toBe('pendente');

    // Servidor ainda sem o ap-30b: relê, mas tenta de novo só depois.
    const pedidas: string[] = [];
    const velho = servidor({
      async snapshot(entidade) { pedidas.push(entidade); return { entidade, itens: [{ id: MARIA, dados: { name: 'Maria' } }], proxima_pagina: null }; },
    });
    await puxarMudancas(db, velho, { agora: () => AGORA });
    await puxarMudancas(db, velho, { agora: () => AGORA });
    expect(pedidas).toEqual(['clientes']);
    expect(Date.parse((await db.um<{ valor: string }>('SELECT valor FROM meta WHERE chave = ?', [META_RECARREGAR_CLIENTES]))!.valor)).toBeGreaterThan(AGORA.getTime());

    // Servidor novo, 7 horas depois: relê, grava o crédito e tira a marca.
    const depois = new Date(AGORA.getTime() + 7 * 3600 * 1000);
    await puxarMudancas(db, servidor(), { agora: () => depois });
    expect(await db.um('SELECT valor FROM meta WHERE chave = ?', [META_RECARREGAR_CLIENTES])).toBeUndefined();
    expect((await creditoDaClienteNoPC(db, MARIA)).limite).toBe(500);
    expect(await db.um('SELECT id FROM produtos WHERE id = ?', [P1])).toBeTruthy();

    // A releitura que cai no meio não derruba o pull; a marca fica.
    await db.lote([{ sql: 'INSERT INTO meta (chave, valor) VALUES (?, ?)', params: [META_RECARREGAR_CLIENTES, 'pendente'] }]);
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    const r = await puxarMudancas(db, servidor({ async snapshot() { throw Object.assign(new Error('rede'), { status: 0 }); } }));
    warn.mockRestore();
    expect(r.carga).toBe(false);
    expect((await db.um<{ valor: string }>('SELECT valor FROM meta WHERE chave = ?', [META_RECARREGAR_CLIENTES]))!.valor).toBe('pendente');
  });

  test('banco novo não ganha a marca (a carga já traz o crédito)', async () => {
    const db = await lojaPronta();
    expect(await db.um('SELECT valor FROM meta WHERE chave = ?', [META_RECARREGAR_CLIENTES])).toBeUndefined();
  });
});

describe('conta do crédito', () => {
  test('débito com juros só com mais de 1 parcela ou vencimento (createCreditSale)', () => {
    expect(debitoDoCrediario(100, 1, null, 5)).toBe(100);
    expect(debitoDoCrediario(100, 3, '2027-01-22', 5)).toBe(105);
    expect(debitoDoCrediario(100, 3, null, 0)).toBe(100);
    const loja = { max_parcelas: 10, juros_pct: 5 };
    expect(debitoDaVendaNaFila({ pagamentos: [{ method: 'pix', value: 20 }, { method: 'crediario', value: 80, crediario: { parcelas: 2 } }] }, loja)).toBe(84);
    // juros_pct na venda vale mais que o da loja.
    expect(debitoDaVendaNaFila({ pagamentos: [{ method: 'crediario', value: 100, crediario: { parcelas: 2, juros_pct: 0 } }] }, loja)).toBe(100);
    expect(lerCrediarioDaLoja({ max_parcelas: 900, juros_pct: -1 })).toEqual({ max_parcelas: 500, juros_pct: 0 });
    expect(lerCrediarioDaLoja('x')).toBeNull();
  });

  test('conferência: bloqueio e parcelas recusam; limite avisa; sem dado passa', () => {
    const base = { conhecido: true, clienteLocal: false, limite: 500, saldoDoServidor: 400, naFila: 0, saldoDevedor: 400, bloqueado: false, motivoBloqueio: null, maxParcelas: 10, jurosPct: 0 };
    expect(conferirCrediarioNoPC({ ...base, bloqueado: true, motivoBloqueio: 'Atrasou' }, { valor: 10, parcelas: 1 }).recusa)
      .toEqual({ motivo: 'CLIENTE_BLOQUEADO', mensagem: 'Cliente com crédito bloqueado. Motivo: Atrasou.' });
    expect(conferirCrediarioNoPC(base, { valor: 10, parcelas: 12 }).recusa!.motivo).toBe('PARCELAS_ACIMA_DO_MAXIMO');
    expect(conferirCrediarioNoPC(base, { valor: 100, parcelas: 1 })).toMatchObject({ recusa: null, aviso: null, excedente: 0 });
    const passou = conferirCrediarioNoPC(base, { valor: 150, parcelas: 1 });
    expect(passou.excedente).toBe(50);
    expect(passou.aviso).toContain('R$ 50,00');
    expect(conferirCrediarioNoPC({ ...base, limite: 0 }, { valor: 9999, parcelas: 1 }).aviso).toBeNull();
    expect(conferirCrediarioNoPC({ ...base, conhecido: false, limite: 0, maxParcelas: null }, { valor: 9999, parcelas: 99 }).recusa).toBeNull();
  });
});

describe('venda a prazo pela fila', () => {
  test('3x: payload do contrato (parcelas e 1º vencimento, sem juros_pct); 1x vai sem data', async () => {
    const db = await lojaPronta();
    await vendaDoCaixaPelaFila(db, corpo({ installments: 3, first_due_date: '2027-01-22' }), opts());
    await vendaDoCaixaPelaFila(db, corpo({ customer_id: RITA }), opts());
    const [a, b] = (await operacoesNaoConfirmadas(db, 'venda.criar')).map((o) => JSON.parse(o.payload));
    expect(a.pagamentos).toEqual([{ method: 'crediario', value: 100, crediario: { parcelas: 3, primeiro_vencimento: '2027-01-22' } }]);
    expect(a.customer_id).toBe(MARIA);
    expect(b.pagamentos).toEqual([{ method: 'crediario', value: 100, crediario: { parcelas: 1 } }]);
  });

  test('dividido: só a linha do crediário leva a condição', async () => {
    const db = await lojaPronta();
    await vendaDoCaixaPelaFila(db, corpo({
      payment_method: 'pix', installments: 2, first_due_date: '2027-01-22',
      payments: [{ method: 'pix', value: 40 }, { method: 'crediario', value: 60 }],
    }), opts());
    const [p] = (await operacoesNaoConfirmadas(db, 'venda.criar')).map((o) => JSON.parse(o.payload));
    expect(p.pagamentos).toEqual([
      { method: 'pix', value: 40 },
      { method: 'crediario', value: 60, crediario: { parcelas: 2, primeiro_vencimento: '2027-01-22' } },
    ]);
  });

  test('bloqueada: não vai, com a frase do servidor; nada na fila', async () => {
    const db = await lojaPronta();
    const e = await vendaDoCaixaPelaFila(db, corpo({ customer_id: JOANA }), opts()).catch((x) => x);
    expect(e).toBeInstanceOf(ForaDaFila);
    expect([e.motivo, e.message]).toEqual(['CLIENTE_BLOQUEADO', 'Cliente com crédito bloqueado. Motivo: Atrasou 3 parcelas.']);
    // Bloqueada no pix: vende normal (o bloqueio é do crediário).
    await vendaDoCaixaPelaFila(db, corpo({ customer_id: JOANA, payment_method: 'pix' }), opts());
    expect(await operacoesNaoConfirmadas(db, 'venda.criar')).toHaveLength(1);
  });

  test('mais parcelas que o máximo da loja: não vai; sem cliente: não vai', async () => {
    const db = await lojaPronta();
    const e = await vendaDoCaixaPelaFila(db, corpo({ installments: 12, first_due_date: '2027-01-22' }), opts()).catch((x) => x);
    expect([e.motivo, e.message]).toEqual(['PARCELAS_ACIMA_DO_MAXIMO', 'Máximo de 10 parcelas configurado para esta loja (pedido: 12x). Ajuste em Crediário > Configurações.']);
    const s = await vendaDoCaixaPelaFila(db, corpo({ customer_id: undefined }), opts()).catch((x) => x);
    expect(s.motivo).toBe('CREDIARIO_SEM_CLIENTE');
    const d = await vendaDoCaixaPelaFila(db, corpo({ installments: 2, first_due_date: '2027-02-31' }), opts()).catch((x) => x);
    expect(d.motivo).toBe('VENCIMENTO');
    expect(await operacoesNaoConfirmadas(db, 'venda.criar')).toHaveLength(0);
  });

  test('limite: a fila conta; a segunda venda vê a primeira; a mesma venda de novo não conta duas vezes', async () => {
    const db = await lojaPronta();
    // Deve 400 de 500: 100 cabe.
    const k = chave();
    const a = await vendaDoCaixaPelaFila(db, corpo(), opts({ chave: k }));
    expect(a.avisos).toEqual([]);
    expect((await creditoDaClienteNoPC(db, MARIA)).saldoDevedor).toBe(500);
    // Repetir a mesma venda (mesma chave): nada novo, sem aviso.
    const rep = await vendaDoCaixaPelaFila(db, corpo(), opts({ chave: k }));
    expect([rep.gravada.jaEstavaNaFila, rep.avisos]).toEqual([true, []]);
    // A segunda (3x, juros da loja 5%): 105 acima do limite, entra com aviso.
    const b = await vendaDoCaixaPelaFila(db, corpo({ installments: 3, first_due_date: '2027-01-22' }), opts());
    expect(b.avisos).toEqual(['Esta venda passa do limite da cliente em R$ 105,00. Sem internet ela entra mesmo assim e fica em Para conferir.']);
    expect(await creditoDaClienteNoPC(db, MARIA)).toMatchObject({ naFila: 205, saldoDevedor: 605 });
    // Venda confirmada pelo servidor sai da conta da fila (o saldo novo desce no pull).
    await db.lote([{ sql: `UPDATE fila SET status = 'aplicada' WHERE device_seq = ?`, params: [a.gravada.deviceSeq] }]);
    expect((await creditoDaClienteNoPC(db, MARIA)).naFila).toBe(105);
  });

  test('cliente criada sem internet: vende a prazo (na Aura nasce sem limite); a fila conta pelo id local', async () => {
    const db = await lojaPronta();
    const nova = await criarClienteLocal(db, { nome: 'Bia Nova' }, { companyId: LOJA, agora: AGORA });
    const r = await vendaDoCaixaPelaFila(db, corpo({ customer_id: nova.id }), opts());
    expect(r.avisos).toEqual([]);
    const [p] = (await operacoesNaoConfirmadas(db, 'venda.criar')).map((o) => JSON.parse(o.payload));
    expect([p.customer_id, p.customer_local_id]).toEqual([null, nova.id]);
    expect(await creditoDaClienteNoPC(db, nova.id)).toMatchObject({ conhecido: false, clienteLocal: true, naFila: 100 });
  });

  test('cliente criada aqui e juntada no servidor: vale o crédito da cliente de lá', async () => {
    const db = await lojaPronta();
    const nova = await criarClienteLocal(db, { nome: 'Joana' }, { companyId: LOJA, agora: AGORA });
    await db.lote([{ sql: `INSERT INTO mapa_ids (local_id, entidade, server_id, juntado) VALUES (?, 'cliente', ?, 1)`, params: [nova.id, JOANA] }]);
    const e = await vendaDoCaixaPelaFila(db, corpo({ customer_id: nova.id }), opts()).catch((x) => x);
    expect(e.motivo).toBe('CLIENTE_BLOQUEADO');
  });

  test('perfil no formato da API para o modal do crediário', async () => {
    const db = await lojaPronta();
    await vendaDoCaixaPelaFila(db, corpo(), opts());
    expect(await perfilDeCreditoNoFormatoDaApi(db, MARIA)).toMatchObject({
      credit_limit: 500, credit_used: 500, status: 'active', blocked_reason: null, offline: true,
      config: { max_installments: 10, interest_rate: 0.05 },
    });
    expect(await perfilDeCreditoNoFormatoDaApi(db, JOANA)).toMatchObject({ status: 'blocked', blocked_reason: 'Atrasou 3 parcelas' });
  });
});
