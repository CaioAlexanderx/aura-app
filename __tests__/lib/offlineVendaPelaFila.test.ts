/**
 * @jest-environment node
 */
// ap-30 (14/12/2026): o Caixa do PC finaliza pela fila quando a internet cai.
// O corpo do POST /pdv/sale vira venda.criar com sale_id = chave do carrinho.
import { criarAdaptadorSincrono, abrirBancoLocal, AdaptadorLocal } from '@/lib/offline/adaptador';
import { carregarTudo, ServidorDaDescida } from '@/lib/offline/descida';
import { operacoesNaoConfirmadas } from '@/lib/offline/fila';
import { ForaDaFila, motivoParaNaoIrPelaFila, vendaDoCaixaPelaFila } from '@/lib/offline/vendaPelaFila';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { DatabaseSync } = require('node:sqlite');

const abertos: AdaptadorLocal[] = [];
afterEach(async () => {
  for (const a of abertos.splice(0)) await a.fechar().catch(() => undefined);
});

const AGORA = new Date('2026-12-14T15:00:00Z');
const ONTEM = '2026-12-13T03:00:00Z';
const AMANHA = '2026-12-15T03:00:00Z';
const u = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const P1 = u(1); const V1 = u(11); const P2 = u(2);
const LOJA = u(900);
const CHAVE = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';

async function lojaPronta(meta: Record<string, string> = { company_id: LOJA }) {
  const a = criarAdaptadorSincrono(new DatabaseSync(':memory:'));
  abertos.push(a);
  const db = await abrirBancoLocal(a);
  const srv: ServidorDaDescida = {
    async snapshot(entidade) {
      const itens = entidade === 'produtos'
        ? [
          { id: P1, dados: { name: 'Tênis', price: 100, promo_price: 80, promo_starts_at: ONTEM, promo_ends_at: AMANHA, stock_qty: 3 } },
          { id: P2, dados: { name: 'Meia', price: 19.9, stock_qty: 5 } },
        ]
        : entidade === 'variantes' ? [{ id: V1, dados: { product_id: P1, sku_suffix: '40', stock_qty: 1 } }] : [];
      return { entidade, itens, proxima_pagina: null, cursor: 'c0' };
    },
    async pull(cursor) { return { mudancas: [], cursor, tem_mais: false }; },
  };
  await carregarTudo(db, srv);
  for (const [k, v] of Object.entries(meta)) await db.lote([{ sql: 'INSERT OR REPLACE INTO meta (chave, valor) VALUES (?, ?)', params: [k, v] }]);
  return db;
}

const corpo = (extra: Record<string, any> = {}) => ({
  items: [
    { product_id: P1, variant_id: V1, quantity: 1, unit_price: 80, product_name_snapshot: 'Tênis 40' },
    { product_id: P2, quantity: 2, unit_price: 19.9, item_discount: undefined, lot_allocations: undefined },
  ],
  payment_method: 'pix',
  customer_id: undefined,
  employee_id: u(50),
  seller_name: 'Ana',
  quote_id: undefined,
  comanda_id: undefined,
  ...extra,
});
const opts = (extra: Record<string, any> = {}) => ({ chave: CHAVE, companyId: LOJA, totalDaTela: 119.8, userId: u(60), sessaoLocalId: u(70), agora: AGORA, ...extra });

describe('o que pode ir pela fila', () => {
  test('venda de balcão (itens do cadastro, pix, vendedora, desconto manual) pode', () => {
    expect(motivoParaNaoIrPelaFila(corpo())).toBeNull();
    expect(motivoParaNaoIrPelaFila(corpo({ discount_type: 'percent', discount_value: 10 }))).toBeNull();
    expect(motivoParaNaoIrPelaFila(corpo({ payments: [{ method: 'dinheiro', value: 50, change: 0 }, { method: 'debito', value: 69.8 }] }))).toBeNull();
  });

  test('cupom, carnê escolhido, crédito da cliente, frete, entrega, comanda, orçamento, data, NFS-e, lote: não', () => {
    expect(motivoParaNaoIrPelaFila(corpo({ coupon_code: 'X' }))).toBe('CAMPO:coupon_code');
    // ap-30b: crediário vai pela fila; parcelas só com crediário; carnê escolhido não.
    expect(motivoParaNaoIrPelaFila(corpo({ installments: 3 }))).toBe('CAMPO:installments');
    expect(motivoParaNaoIrPelaFila(corpo({ payment_method: 'crediario', credit_account_id: u(80) }))).toBe('CAMPO:credit_account_id');
    expect(motivoParaNaoIrPelaFila(corpo({ payments: [{ method: 'credito_cliente', value: 10 }, { method: 'pix', value: 109.8 }] }))).toBe('METODO');
    expect(motivoParaNaoIrPelaFila(corpo({ delivery_check: true }))).toBe('CAMPO:delivery_check');
    expect(motivoParaNaoIrPelaFila(corpo({ comanda_id: u(70) }))).toBe('CAMPO:comanda_id');
    expect(motivoParaNaoIrPelaFila(corpo({ quote_id: u(71) }))).toBe('CAMPO:quote_id');
    expect(motivoParaNaoIrPelaFila(corpo({ sale_date: '2026-12-01' }))).toBe('CAMPO:sale_date');
    expect(motivoParaNaoIrPelaFila(corpo({ nfse_tomador: { doc: '1' } }))).toBe('CAMPO:nfse_tomador');
    expect(motivoParaNaoIrPelaFila(corpo({ campo_que_vai_nascer: 1 }))).toBe('CAMPO:campo_que_vai_nascer');
    const frete = corpo();
    frete.items.push({ product_id: null as any, quantity: 1, unit_price: 15 } as any);
    expect(motivoParaNaoIrPelaFila(frete)).toBe('ITEM_SEM_PRODUTO');
    const lote = corpo();
    (lote.items[1] as any).lot_allocations = [{ lot_id: u(80), quantity: 2 }];
    expect(motivoParaNaoIrPelaFila(lote)).toBe('ITEM:lot_allocations');
  });
});

// 30/12/2026: vender sem cadastrar. A linha não tem produto e vai na mesma fila.
describe('venda sem cadastro na fila', () => {
  const linha = (extra: Record<string, any> = {}) => ({ sem_cadastro: true, name: 'vestido azul', quantity: 1, unit_price: 129, item_discount: undefined, ...extra });

  test('pode ir; com campo que a fila não conhece, não', () => {
    expect(motivoParaNaoIrPelaFila(corpo({ items: [linha(), linha({ name: null })] }))).toBeNull();
    expect(motivoParaNaoIrPelaFila(corpo({ items: [linha({ product_id: P1 })] }))).toBe('ITEM:product_id');
  });

  test('vai só com nome, quantidade e preço, junto de um produto, sem mexer em saldo; tocar de novo não duplica', async () => {
    const db = await lojaPronta();
    const b = corpo({ items: [linha(), linha({ name: null, quantity: 2, unit_price: 45 }), { product_id: P2, quantity: 1, unit_price: 19.9 }] });
    const r = await vendaDoCaixaPelaFila(db, b, opts({ totalDaTela: 238.9 }));
    expect(r.saleId).toBe(CHAVE);
    expect((await vendaDoCaixaPelaFila(db, b, opts({ totalDaTela: 238.9 }))).gravada.jaEstavaNaFila).toBe(true);
    const fila = await operacoesNaoConfirmadas(db, 'venda.criar');
    expect(fila).toHaveLength(1);
    const p = JSON.parse(fila[0].payload);
    expect(p.sale_id).toBe(CHAVE);
    expect(p.itens[0]).toEqual({ sem_cadastro: true, nome: 'vestido azul', quantidade: 1, preco_unit: 129 });
    expect(p.itens[1]).toEqual({ sem_cadastro: true, nome: null, quantidade: 2, preco_unit: 45 });
    expect(p.itens[2]).toMatchObject({ product_id: P2, preco_unit: 19.9 });
    expect(p.pagamentos).toEqual([{ method: 'pix', value: 238.9 }]);
  });

  test('sem valor não entra', async () => {
    const db = await lojaPronta();
    await expect(vendaDoCaixaPelaFila(db, corpo({ items: [linha({ unit_price: 0 })] }), opts({ totalDaTela: 0 }))).rejects.toBeTruthy();
  });
});

describe('gravar a venda do Caixa na fila', () => {
  test('vira venda.criar com sale_id = chave do carrinho, promoção marcada e vendedora', async () => {
    const db = await lojaPronta();
    const r = await vendaDoCaixaPelaFila(db, corpo(), opts());
    expect(r.saleId).toBe(CHAVE);
    expect(r.gravada.jaEstavaNaFila).toBe(false);
    const [op] = await operacoesNaoConfirmadas(db, 'venda.criar');
    expect(JSON.parse(op.payload)).toMatchObject({
      sale_id: CHAVE,
      pagamentos: [{ method: 'pix', value: 119.8 }],
      employee_id: u(50),
      seller_name: 'Ana',
      desconto_manual: null,
    });
    expect(JSON.parse(op.payload).itens).toEqual([
      expect.objectContaining({ product_id: P1, variant_id: V1, quantidade: 1, preco_unit: 80, preco_lista: 100, nome: 'Tênis 40' }),
      expect.objectContaining({ product_id: P2, variant_id: null, quantidade: 2, preco_unit: 19.9 }),
    ]);
    expect(op.user_id).toBe(u(60));
    expect(op.sessao_local_id).toBe(u(70)); // a sessão do caixa aberta online
  });

  test('clicar de novo (mesma chave) não grava outra venda', async () => {
    const db = await lojaPronta();
    await vendaDoCaixaPelaFila(db, corpo(), opts());
    const r2 = await vendaDoCaixaPelaFila(db, corpo(), opts());
    expect(r2.gravada.jaEstavaNaFila).toBe(true);
    expect(await operacoesNaoConfirmadas(db, 'venda.criar')).toHaveLength(1);
  });

  test('desconto do item (lápis) entra no preço da linha quando fecha no centavo', async () => {
    const db = await lojaPronta();
    const b = corpo({ items: [{ product_id: P2, quantity: 2, unit_price: 19.9, item_discount: 4 }] });
    await vendaDoCaixaPelaFila(db, b, opts({ totalDaTela: 35.8 }));
    const [op] = await operacoesNaoConfirmadas(db, 'venda.criar');
    expect(JSON.parse(op.payload).itens[0]).toMatchObject({ preco_unit: 17.9, quantidade: 2 });
    // 3 × 10 − 1 = 29 não divide em 3 no centavo: não vai.
    const torto = corpo({ items: [{ product_id: P2, quantity: 3, unit_price: 10, item_discount: 1 }] });
    await expect(vendaDoCaixaPelaFila(db, torto, opts({ chave: u(99), totalDaTela: 29 }))).rejects.toMatchObject({ motivo: 'PRECO_DA_LINHA' });
  });

  test('dividido com troco: troco vai como informação; 1 centavo de arredondamento ajusta o último', async () => {
    const db = await lojaPronta();
    const b = corpo({ payment_method: 'dinheiro', payments: [{ method: 'dinheiro', value: 60, change: 5 }, { method: 'cartao', value: 59.81 }] });
    await vendaDoCaixaPelaFila(db, b, opts());
    const [op] = await operacoesNaoConfirmadas(db, 'venda.criar');
    expect(JSON.parse(op.payload).pagamentos).toEqual([{ method: 'dinheiro', value: 60, troco: 5 }, { method: 'cartao', value: 59.8 }]);
  });

  test('desconto manual em %: a conta do PC precisa bater com a da tela', async () => {
    const db = await lojaPronta();
    const b = corpo({ discount_type: 'percent', discount_value: 10 });
    await vendaDoCaixaPelaFila(db, b, opts({ totalDaTela: 107.82 }));
    await expect(vendaDoCaixaPelaFila(db, b, opts({ chave: u(98), totalDaTela: 100 }))).rejects.toMatchObject({ motivo: 'CONTA_DIFERENTE' });
    // Nem 1 centavo de folga: o que foi cobrado é o que vai.
    await expect(vendaDoCaixaPelaFila(db, b, opts({ chave: u(97), totalDaTela: 107.83 }))).rejects.toMatchObject({ motivo: 'CONTA_DIFERENTE' });
  });

  test('produto que não está no PC, outra loja ou licença vencida: não vai', async () => {
    const db = await lojaPronta();
    await expect(vendaDoCaixaPelaFila(db, corpo({ items: [{ product_id: u(5), quantity: 1, unit_price: 1 }] }), opts({ totalDaTela: 1 })))
      .rejects.toMatchObject({ motivo: 'PRODUTO_FORA_DA_COPIA' });
    await expect(vendaDoCaixaPelaFila(db, corpo(), opts({ companyId: u(901) }))).rejects.toMatchObject({ motivo: 'OUTRA_LOJA' });
    const vencida = await lojaPronta({ company_id: LOJA, licenca_expira_em: '2026-12-10T00:00:00Z' });
    await expect(vendaDoCaixaPelaFila(vencida, corpo(), opts())).rejects.toBeInstanceOf(ForaDaFila);
    expect(await operacoesNaoConfirmadas(db, 'venda.criar')).toHaveLength(0);
  });
});
