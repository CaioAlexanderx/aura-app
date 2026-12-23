/**
 * @jest-environment node
 */
// ap-36 (22/12/2026): Estoque sem internet no app para PC. Entrada e
// conferência vão para a fila (estoque.entrada / estoque.ajuste, contrato
// §3, Aura-backend#1275) e o saldo da tela já soma a fila. SQLite de verdade
// (node:sqlite) e servidor falso no contrato.
import { criarAdaptadorSincrono, abrirBancoLocal, AdaptadorLocal } from '@/lib/offline/adaptador';
import { carregarTudo, ServidorDaDescida } from '@/lib/offline/descida';
import { enviarFila, OperacaoNaFila, RespostaDoPush, ServidorDaFila } from '@/lib/offline/fila';
import { produtoPorId } from '@/lib/offline/buscaLocal';
import { registrarVendaLocal, deltaDoEstoqueNaFila } from '@/lib/offline/vendaLocal';
import { produtosNoFormatoDaApi, variantesNoFormatoDaApi } from '@/lib/offline/respostasLocais';
import {
  comandoDasPermissoes, conferenciaLocal, entradaLocal, EstoqueForaDaFila, estoqueGuardado, permissoesGuardadas, saldoNoPc,
} from '@/lib/offline/estoqueLocal';
import { podeMexerNoEstoque } from '@/utils/estoqueConsulta';
import { linhasDaConferencia, lerContagem, rotuloDaVariante } from '@/utils/conferirOffline';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { DatabaseSync } = require('node:sqlite');

const abertos: AdaptadorLocal[] = [];
afterEach(async () => {
  for (const a of abertos.splice(0)) await a.fechar().catch(() => undefined);
});

const AGORA = new Date('2026-12-22T15:00:00Z');
const u = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const LOJA = u(900);
const IRMA = u(901);
const MEIA = u(1), TENIS = u(2), CORTE = u(3), KIT = u(4), DA_IRMA = u(5);
const V38 = u(11), V40 = u(12);
const FORN = u(50);
const DONO = { role: 'owner', is_owner: true, permissions: null };
const MEMBRO = { role: 'vendedor', is_owner: false, permissions: { estoque: true, pdv: true, painel: false } };
const MEMBRO_COM_CUSTO = { role: 'gerente', is_owner: false, permissions: { estoque: true, financeiro: true } };
const SO_CONSULTA = { role: 'estoquista', is_owner: false, permissions: { estoque_consulta: true } };

async function lojaPronta() {
  const a = criarAdaptadorSincrono(new DatabaseSync(':memory:'));
  abertos.push(a);
  const db = await abrirBancoLocal(a);
  const srv: ServidorDaDescida = {
    async snapshot(entidade) {
      const itens = entidade === 'produtos'
        ? [
          { id: MEIA, dados: { company_id: LOJA, name: 'Meia', price: 10, unit: 'un', stock_qty: 5 } },
          { id: TENIS, dados: { company_id: LOJA, name: 'Tênis', price: 200, unit: 'un', stock_qty: 0 } },
          { id: CORTE, dados: { company_id: LOJA, name: 'Corte', price: 50, unit: 'srv', stock_qty: 0 } },
          { id: KIT, dados: { company_id: LOJA, name: 'Kit', price: 30, kit_modo: 'na_hora', kit_componentes: [{ product_id: MEIA, variant_id: null, quantidade: 2 }], stock_qty: 0 } },
          { id: DA_IRMA, dados: { company_id: IRMA, name: 'Boné da irmã', price: 40, stock_qty: 3 } },
        ]
        : entidade === 'variantes'
          ? [
            { id: V38, dados: { product_id: TENIS, sku_suffix: '38', color_name: 'Azul', stock_qty: 2 } },
            { id: V40, dados: { product_id: TENIS, sku_suffix: '40', stock_qty: 1 } },
          ]
          : [];
      return { entidade, itens, proxima_pagina: null, cursor: 'c0' };
    },
    async pull(cursor) { return { mudancas: [], cursor, tem_mais: false }; },
  };
  await carregarTudo(db, srv);
  await db.lote([{ sql: 'INSERT OR REPLACE INTO meta (chave, valor) VALUES (?, ?)', params: ['company_id', LOJA] }]);
  return db;
}

const fila = (db: AdaptadorLocal) => db.todos<OperacaoNaFila>('SELECT * FROM fila ORDER BY device_seq');
const quem = (permissoes: any = DONO) => ({ companyId: LOJA, userId: u(700), permissoes, agora: AGORA });

async function recusa(p: Promise<unknown>): Promise<string> {
  try { await p; } catch (e: any) { expect(e).toBeInstanceOf(EstoqueForaDaFila); return e.motivo; }
  throw new Error('esperava recusa');
}

describe('quem grava estoque (a regra do servidor, podeMexer)', () => {
  test('dono, admin, sem permissões e membro com estoque gravam; consulta, estoque:false, sem papel e desconhecido não', () => {
    expect(podeMexerNoEstoque(DONO)).toBe(true);
    expect(podeMexerNoEstoque({ role: 'admin', permissions: { estoque_consulta: true } })).toBe(true);
    expect(podeMexerNoEstoque({ role: 'gerente', permissions: null })).toBe(true);
    expect(podeMexerNoEstoque(MEMBRO)).toBe(true);
    expect(podeMexerNoEstoque(SO_CONSULTA)).toBe(false);
    expect(podeMexerNoEstoque({ role: 'vendedor', permissions: { estoque: false, pdv: true } })).toBe(false);
    expect(podeMexerNoEstoque({ role: null, permissions: {}, no_access: true })).toBe(false);
    expect(podeMexerNoEstoque(null)).toBe(false);
    expect(podeMexerNoEstoque(undefined)).toBe(false);
  });
});

describe('permissão guardada no PC', () => {
  test('guarda por loja e por login; outra loja ou outro login não acha', async () => {
    const db = await lojaPronta();
    await db.lote([comandoDasPermissoes(LOJA, u(700), MEMBRO)]);
    expect(await permissoesGuardadas(db, LOJA, u(700))).toEqual(MEMBRO);
    expect(await permissoesGuardadas(db, IRMA, u(700))).toBeNull();
    expect(await permissoesGuardadas(db, LOJA, u(701))).toBeNull();
    await db.lote([comandoDasPermissoes(LOJA, u(700), SO_CONSULTA)]);
    expect(await permissoesGuardadas(db, LOJA, u(700))).toEqual(SO_CONSULTA);
  });
});

describe('entrada sem internet', () => {
  test('produto simples: estoque.entrada na fila e o saldo da lista já soma', async () => {
    const db = await lojaPronta();
    const r = await entradaLocal(db, { ...quem(), linhas: [{ produtoId: MEIA, quantidade: 12 }], custoUnit: 8.5, nota: ' 123 ', supplierId: FORN, veCusto: true });
    expect(r).toHaveLength(1);
    const [op] = await fila(db);
    expect(op.tipo).toBe('estoque.entrada');
    expect(op.user_id).toBe(u(700));
    expect(JSON.parse(op.payload)).toEqual({ product_id: MEIA, variant_id: null, delta: 12, nome: 'Meia', custo_unit: 8.5, nota: '123', supplier_id: FORN });
    const lista = await produtosNoFormatoDaApi(db, AGORA);
    expect((lista.products.find((p: any) => p.id === MEIA) as any).stock_qty).toBe(17);
    expect(await saldoNoPc(db, MEIA)).toBe(17);
    expect(await estoqueGuardado(db)).toBe(1);
  });

  test('a grade inteira vai num lote só (uma operação por variante) e cada saldo soma', async () => {
    const db = await lojaPronta();
    const r = await entradaLocal(db, {
      ...quem(MEMBRO),
      linhas: [{ produtoId: TENIS, varianteId: V38, quantidade: 3, lote: 'L1', validade: '2027-06-30' }, { produtoId: TENIS, varianteId: V40, quantidade: 2 }],
      veCusto: false,
    });
    expect(r.map((o) => o.variantId)).toEqual([V38, V40]);
    const ops = await fila(db);
    expect(ops.map((o) => JSON.parse(o.payload))).toEqual([
      { product_id: TENIS, variant_id: V38, delta: 3, nome: 'Tênis (Azul 38)', lote: 'L1', validade: '2027-06-30' },
      { product_id: TENIS, variant_id: V40, delta: 2, nome: 'Tênis (40)' },
    ]);
    const vs = await variantesNoFormatoDaApi(db, TENIS, AGORA);
    expect(vs.variants.map((v: any) => v.stock_qty)).toEqual([5, 3]);
    const lista = await produtosNoFormatoDaApi(db, AGORA);
    expect((lista.products.find((p: any) => p.id === TENIS) as any).variants_stock_total).toBe(8);
  });

  // ap-36b: a mesma chave da tentativa online em todas as linhas da entrada.
  test('chave da tentativa online vai em todas as linhas como chave_online', async () => {
    const db = await lojaPronta();
    const chave = '0193f0a2-7b1c-7d2e-8f3a-4b5c6d7e8f90';
    await entradaLocal(db, {
      ...quem(MEMBRO), chaveOnline: chave,
      linhas: [{ produtoId: TENIS, varianteId: V38, quantidade: 3 }, { produtoId: TENIS, varianteId: V40, quantidade: 2 }],
      veCusto: false,
    });
    const ops = await fila(db);
    expect(ops.map((o) => JSON.parse(o.payload).chave_online)).toEqual([chave, chave]);
  });

  test('tudo ou nada: um item que não pode ir derruba a entrada inteira', async () => {
    const db = await lojaPronta();
    expect(await recusa(entradaLocal(db, {
      ...quem(), linhas: [{ produtoId: TENIS, varianteId: V38, quantidade: 1 }, { produtoId: TENIS, varianteId: u(77), quantidade: 1 }], veCusto: true,
    }))).toBe('VARIANTE_FORA_DA_COPIA');
    expect(await fila(db)).toHaveLength(0);
  });

  test('quem não vê custo nunca manda custo (nem o "não mexer no custo")', async () => {
    const db = await lojaPronta();
    await entradaLocal(db, { ...quem(MEMBRO), linhas: [{ produtoId: MEIA, quantidade: 1 }], custoUnit: 9, atualizarCusto: false, veCusto: false });
    const p = JSON.parse((await fila(db))[0].payload);
    expect(p).not.toHaveProperty('custo_unit');
    expect(p).not.toHaveProperty('atualizar_custo');
    await entradaLocal(db, { ...quem(MEMBRO_COM_CUSTO), linhas: [{ produtoId: MEIA, quantidade: 1 }], custoUnit: 9, atualizarCusto: false, veCusto: true });
    expect(JSON.parse((await fila(db))[1].payload)).toMatchObject({ custo_unit: 9, atualizar_custo: false });
  });

  test('recusas: sem acesso, outra loja, licença vencida, produto de outra loja do grupo, serviço, kit, grade sem variante', async () => {
    const db = await lojaPronta();
    const base = { linhas: [{ produtoId: MEIA, quantidade: 1 }], veCusto: true };
    expect(await recusa(entradaLocal(db, { ...quem(SO_CONSULTA), ...base }))).toBe('SEM_PERMISSAO');
    expect(await recusa(entradaLocal(db, { ...quem(null), ...base }))).toBe('SEM_PERMISSAO');
    expect(await recusa(entradaLocal(db, { ...quem(), companyId: IRMA, ...base }))).toBe('OUTRA_LOJA');
    expect(await recusa(entradaLocal(db, { ...quem(), linhas: [{ produtoId: DA_IRMA, quantidade: 1 }], veCusto: true }))).toBe('PRODUTO_DE_OUTRA_LOJA');
    expect(await recusa(entradaLocal(db, { ...quem(), linhas: [{ produtoId: CORTE, quantidade: 1 }], veCusto: true }))).toBe('SERVICO');
    expect(await recusa(entradaLocal(db, { ...quem(), linhas: [{ produtoId: KIT, quantidade: 1 }], veCusto: true }))).toBe('KIT');
    expect(await recusa(entradaLocal(db, { ...quem(), linhas: [{ produtoId: TENIS, quantidade: 1 }], veCusto: true }))).toBe('GRADE');
    expect(await recusa(entradaLocal(db, { ...quem(), linhas: [{ produtoId: MEIA, quantidade: -1 }], veCusto: true }))).toBe('QUANTIDADE');
    expect(await recusa(entradaLocal(db, { ...quem(), linhas: [], veCusto: true }))).toBe('SEM_QUANTIDADE');
    await db.lote([{ sql: 'INSERT OR REPLACE INTO meta (chave, valor) VALUES (?, ?)', params: ['licenca_expira_em', '2026-12-20T00:00:00Z'] }]);
    expect(await recusa(entradaLocal(db, { ...quem(), ...base }))).toBe('LICENCA_VENCIDA');
    expect(await fila(db)).toHaveLength(0);
  });
});

describe('conferência (ajuste) sem internet', () => {
  test('vai como contado + saldo_visto; a lista mostra o contado; linha que bate não vai', async () => {
    const db = await lojaPronta();
    const r = await conferenciaLocal(db, {
      ...quem(MEMBRO),
      linhas: [{ produtoId: TENIS, varianteId: V38, contado: 1, saldoVisto: 2 }, { produtoId: TENIS, varianteId: V40, contado: 1, saldoVisto: 1 }],
      motivo: 'quebra',
    });
    expect(r).toHaveLength(1);
    const [op] = await fila(db);
    expect(op.tipo).toBe('estoque.ajuste');
    expect(JSON.parse(op.payload)).toEqual({ product_id: TENIS, variant_id: V38, contado: 1, saldo_visto: 2, motivo: 'quebra', nome: 'Tênis (Azul 38)' });
    const vs = await variantesNoFormatoDaApi(db, TENIS, AGORA);
    expect(vs.variants.map((v: any) => v.stock_qty)).toEqual([1, 1]);
  });

  test('sem saldo_visto: usa o saldo do PC com a fila (venda guardada inclusa)', async () => {
    const db = await lojaPronta();
    const meia = (await produtoPorId(db, MEIA))!;
    await registrarVendaLocal(db, { itens: [{ produto: meia, quantidade: 2 }], pagamentos: [{ method: 'pix', value: 20 }] }, AGORA);
    expect(await saldoNoPc(db, MEIA)).toBe(3);
    await conferenciaLocal(db, { ...quem(), linhas: [{ produtoId: MEIA, contado: 7 }] });
    const ops = await fila(db);
    expect(JSON.parse(ops[1].payload)).toMatchObject({ contado: 7, saldo_visto: 3, motivo: 'conferência' });
    expect(await saldoNoPc(db, MEIA)).toBe(7);
  });

  test('contagem que bate: nada vai para a fila', async () => {
    const db = await lojaPronta();
    expect(await conferenciaLocal(db, { ...quem(), linhas: [{ produtoId: MEIA, contado: 5 }] })).toEqual([]);
    expect(await fila(db)).toHaveLength(0);
  });

  test('só consulta e estoque:false não conferem; produto de outra loja do grupo também não', async () => {
    const db = await lojaPronta();
    expect(await recusa(conferenciaLocal(db, { ...quem(SO_CONSULTA), linhas: [{ produtoId: MEIA, contado: 1 }] }))).toBe('SEM_PERMISSAO');
    expect(await recusa(conferenciaLocal(db, { ...quem({ role: 'vendedor', permissions: { estoque: false } }), linhas: [{ produtoId: MEIA, contado: 1 }] }))).toBe('SEM_PERMISSAO');
    expect(await recusa(conferenciaLocal(db, { ...quem(), linhas: [{ produtoId: DA_IRMA, contado: 1 }] }))).toBe('PRODUTO_DE_OUTRA_LOJA');
    expect(await recusa(conferenciaLocal(db, { ...quem(), linhas: [{ produtoId: MEIA, contado: -1 }] }))).toBe('QUANTIDADE');
  });
});

describe('subida e volta do saldo', () => {
  test('sobe pelo push; respondida, sai da conta do saldo (o servidor manda o saldo novo na descida)', async () => {
    const db = await lojaPronta();
    await entradaLocal(db, { ...quem(), linhas: [{ produtoId: MEIA, quantidade: 4 }], veCusto: true });
    await conferenciaLocal(db, { ...quem(), linhas: [{ produtoId: MEIA, contado: 8, saldoVisto: 9 }] });
    expect(await saldoNoPc(db, MEIA)).toBe(8);
    const lotes: any[] = [];
    const srv: ServidorDaFila = {
      async push(lote) {
        lotes.push(JSON.parse(JSON.stringify(lote)));
        return {
          resultados: lote.ops.map((o: any) => o.tipo === 'estoque.ajuste'
            ? { op_id: o.op_id, status: 'pendente', server_id: null, pendencias: [{ tipo: 'SEM_PERMISSAO_ESTOQUE', operacao: 'estoque.ajuste', delta: -1 }] }
            : { op_id: o.op_id, status: 'aplicada', server_id: 'mov-1', pendencias: [] }),
          licenca: null,
        } as RespostaDoPush;
      },
    };
    await enviarFila(db, srv, 'dev_01JEEEEEEEEEEEEEEEEEEEEEEE', { agora: () => AGORA });
    expect(lotes[0].ops.map((o: any) => o.tipo)).toEqual(['estoque.entrada', 'estoque.ajuste']);
    expect(lotes[0].ops[1].payload).toEqual({ product_id: MEIA, variant_id: null, contado: 8, saldo_visto: 9, motivo: 'conferência', nome: 'Meia' });
    expect(await estoqueGuardado(db)).toBe(0);
    // Fora da fila: o saldo volta a ser o que desceu (5) até a descida trazer o novo.
    expect(await saldoNoPc(db, MEIA)).toBe(5);
  });

  test('deltaDoEstoqueNaFila lê os três formatos do contrato', () => {
    expect(deltaDoEstoqueNaFila('estoque.entrada', JSON.stringify({ product_id: MEIA, delta: 12 }))).toEqual({ product_id: MEIA, variant_id: null, delta: 12 });
    expect(deltaDoEstoqueNaFila('estoque.ajuste', JSON.stringify({ product_id: MEIA, delta: -2 }))).toEqual({ product_id: MEIA, variant_id: null, delta: -2 });
    expect(deltaDoEstoqueNaFila('estoque.ajuste', JSON.stringify({ product_id: MEIA, variant_id: V38, contado: 8, saldo_visto: 5 }))).toEqual({ product_id: MEIA, variant_id: V38, delta: 3 });
    expect(deltaDoEstoqueNaFila('estoque.entrada', '{torto')).toBeNull();
    expect(deltaDoEstoqueNaFila('venda.criar', JSON.stringify({ product_id: MEIA, delta: 1 }))).toBeNull();
  });
});

describe('contas da tela de conferir', () => {
  test('só as contadas com diferença viram linha; vazio fica fora', () => {
    const r = linhasDaConferencia(TENIS, [{ chave: V38, saldo: 2 }, { chave: V40, saldo: 1 }, { chave: u(13), saldo: 4 }], { [V38]: '1', [V40]: '1' });
    expect(r).toEqual({
      linhas: [{ produtoId: TENIS, varianteId: V38, contado: 1, saldoVisto: 2 }],
      diferencas: { [V38]: -1, [V40]: 0 },
      contados: 2,
    });
    expect(linhasDaConferencia(MEIA, [{ chave: '', saldo: 5 }], { '': '7,5' })).toMatchObject({ linhas: [{ varianteId: null, contado: 7.5, saldoVisto: 5 }] });
    expect(lerContagem('')).toBeNull();
    expect(rotuloDaVariante({ attributes: [{ value: 'Azul' }, { value: '38' }] })).toBe('Azul 38');
    expect(rotuloDaVariante({ color_name: 'Azul', sku_suffix: '38' })).toBe('Azul 38');
  });
});
