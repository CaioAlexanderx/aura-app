/**
 * @jest-environment node
 */
// ap-20 (14/12/2026): venda calculada no aparelho. Preço com promoção pelo
// relógio do PC (regra do servidor, precoEfetivo.js), total igual ao
// handleSale, saldo com a fila e gravação na fila (SQLite de verdade).
import { criarAdaptadorSincrono, abrirBancoLocal, AdaptadorLocal } from '@/lib/offline/adaptador';
import { carregarTudo, ServidorDaDescida } from '@/lib/offline/descida';
import { bipar, produtoPorId, variantesDoProduto, ProdutoLocal } from '@/lib/offline/buscaLocal';
import { enviarFila, ServidorDaFila } from '@/lib/offline/fila';
import {
  precoDoProduto, precoDaVariante, emPromocao, calcularVenda, registrarVendaLocal, baixasNaFila, saldoComFila,
  VendaInvalida, VendaDoCaixa,
} from '@/lib/offline/vendaLocal';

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

const AGORA = new Date('2026-12-14T15:00:00Z');
const ONTEM = '2026-12-13T03:00:00Z';
const AMANHA = '2026-12-15T03:00:00Z';
const u = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

describe('preço que vale agora (regra do servidor)', () => {
  const p = { price: 100, promo_price: 80, promo_starts_at: ONTEM, promo_ends_at: AMANHA };

  test('produto: promoção dentro da janela; fora dela, preço normal', () => {
    expect(precoDoProduto(p, AGORA)).toMatchObject({ em_promocao: true, preco_efetivo: 80, preco_normal: 100 });
    expect(precoDoProduto(p, new Date(AMANHA))).toMatchObject({ em_promocao: false, preco_efetivo: 100 }); // fim é aberto
    expect(precoDoProduto(p, new Date(ONTEM))).toMatchObject({ em_promocao: true }); // começo é fechado
    expect(precoDoProduto({ ...p, promo_ends_at: null }, AGORA).em_promocao).toBe(false);
  });

  test('promoção maior ou igual ao preço normal, zero ou torta não vale', () => {
    expect(emPromocao(100, { ...p, promo_price: 100 }, AGORA)).toBe(false);
    expect(emPromocao(100, { ...p, promo_price: 120 }, AGORA)).toBe(false);
    expect(emPromocao(100, { ...p, promo_price: 0 }, AGORA)).toBe(false);
    expect(emPromocao(100, { ...p, promo_starts_at: 'lixo' }, AGORA)).toBe(false);
    expect(emPromocao('100', { ...p, promo_price: '79.90' as any }, AGORA)).toBe(true);
  });

  test('variante: sem preço próprio segue o produto; com preço próprio é item próprio', () => {
    expect(precoDaVariante({}, p, AGORA)).toMatchObject({ em_promocao: true, preco_efetivo: 80 });
    expect(precoDaVariante({ price_override: 120 }, p, AGORA)).toMatchObject({ em_promocao: false, preco_efetivo: 120 });
    const promoPropria = { price_override: 120, promo_price: 90, promo_starts_at: ONTEM, promo_ends_at: AMANHA };
    expect(precoDaVariante(promoPropria, p, AGORA)).toMatchObject({ em_promocao: true, preco_efetivo: 90, preco_normal: 120 });
    // Variante sem preço próprio, com promoção própria vencida e produto sem promoção: preço do produto.
    const vencida = { promo_price: 50, promo_starts_at: '2026-01-01T00:00:00Z', promo_ends_at: '2026-01-02T00:00:00Z' };
    expect(precoDaVariante(vencida, { price: 100 }, AGORA)).toMatchObject({ em_promocao: false, preco_efetivo: 100 });
  });
});

const prod = (id: string, dados: any): ProdutoLocal => ({ id, dados, saldo: null });

describe('conta da venda (igual ao handleSale)', () => {
  const camiseta = prod(u(1), { name: 'Camiseta', price: 19.9 });
  const tenis = prod(u(2), { name: 'Tênis', price: 100, promo_price: 80, promo_starts_at: ONTEM, promo_ends_at: AMANHA });

  test('linha ao centavo, subtotal, promoção com "De" e validade', () => {
    const c = calcularVenda({ itens: [{ produto: camiseta, quantidade: 3 }, { produto: tenis, quantidade: 1 }], pagamentos: [{ method: 'pix', value: 139.7 }] }, AGORA);
    expect(c.linhas.map((l) => [l.preco_unit, l.total, l.preco_lista])).toEqual([[19.9, 59.7, null], [80, 80, 100]]);
    expect(c.linhas[1].promocao).toEqual({ id: null, valida_ate: '2026-12-15T03:00:00.000Z' });
    expect([c.subtotal, c.desconto, c.total, c.diferenca]).toEqual([139.7, 0, 139.7, 0]);
  });

  test('desconto em % ao centavo (meio para cima) e em R$ com teto no subtotal', () => {
    const v = (desconto: any) => calcularVenda({ itens: [{ produto: camiseta, quantidade: 1 }], desconto, pagamentos: [] }, AGORA);
    expect(v({ tipo: 'percent', valor: 10 })).toMatchObject({ desconto: 1.99, total: 17.91 });
    expect(v({ tipo: 'percent', valor: 12.5 })).toMatchObject({ desconto: 2.49, total: 17.41 }); // 2,4875 → 2,49
    expect(v({ tipo: 'fixed', valor: 50 })).toMatchObject({ desconto: 19.9, total: 0 });
    expect(() => v({ tipo: 'percent', valor: 101 })).toThrow(VendaInvalida);
  });

  test('quantidade fracionada e preço decidido pelo Caixa (lápis) sem promoção marcada', () => {
    const c = calcularVenda({ itens: [{ produto: tenis, quantidade: 2.5, precoUnit: 33.333 }], pagamentos: [] }, AGORA);
    // 2,5 × 33,33 = 83,325 em ponto flutuante fica 83,3249…: o servidor (toFixed) dá 83,32, e aqui também.
    expect(c.linhas[0]).toMatchObject({ preco_unit: 33.33, total: 83.32, preco_lista: null, promocao: null });
  });

  test('preço explícito igual ao da promoção mantém a marcação; validade sai em ISO com fuso', () => {
    const esquisito = prod(u(3), { name: 'X', price: 100, promo_price: 80, promo_starts_at: '2026-12-13', promo_ends_at: '2026-12-15 03:00:00+00' });
    const c = calcularVenda({ itens: [{ produto: esquisito, quantidade: 1, precoUnit: 80 }], pagamentos: [] }, AGORA);
    expect(c.linhas[0]).toMatchObject({ preco_lista: 100, promocao: { id: null, valida_ate: '2026-12-15T03:00:00.000Z' } });
  });

  test('quantidade zero ou preço negativo não passam', () => {
    expect(() => calcularVenda({ itens: [{ produto: camiseta, quantidade: 0 }], pagamentos: [] }, AGORA)).toThrow(/Quantidade/);
    expect(() => calcularVenda({ itens: [{ produto: camiseta, quantidade: 1, precoUnit: -1 }], pagamentos: [] }, AGORA)).toThrow(/Preço/);
    expect(() => calcularVenda({ itens: [], pagamentos: [] }, AGORA)).toThrow(/ao menos um item/);
  });
});

describe('venda na fila e saldo com a fila', () => {
  const P1 = u(11), P2 = u(12), V1 = u(21), SRV = u(31);
  async function lojaPronta() {
    const db = await banco();
    const srv: ServidorDaDescida = {
      async snapshot(entidade) {
        const itens = entidade === 'produtos'
          ? [
            { id: P1, dados: { name: 'Tênis', price: 100, barcode: '111', stock_qty: 0, promo_price: 80, promo_starts_at: ONTEM, promo_ends_at: AMANHA } },
            { id: P2, dados: { name: 'Ajuste', price: 30, unit: 'srv', stock_qty: 0 } },
            { id: SRV, dados: { name: 'Meia', price: 10, stock_qty: 5 } },
          ]
          : entidade === 'variantes' ? [{ id: V1, dados: { product_id: P1, barcode: '222', sku_suffix: '40', stock_qty: 1 } }] : [];
        return { entidade, itens, proxima_pagina: null, cursor: 'c0' };
      },
      async pull(cursor) { return { mudancas: [], cursor, tem_mais: false }; },
    };
    await carregarTudo(db, srv);
    return db;
  }

  test('grava venda.criar no contrato; saldo cai pela fila (pode ficar negativo); serviço não baixa', async () => {
    const db = await lojaPronta();
    const b = await bipar(db, '222');
    if (b.tipo !== 'exato') throw new Error('bipe');
    const meia = (await produtoPorId(db, SRV))!;
    const ajuste = (await produtoPorId(db, P2))!;
    const venda: VendaDoCaixa = {
      itens: [{ produto: b.produto, variante: b.variante, quantidade: 2 }, { produto: meia, quantidade: 1 }, { produto: ajuste, quantidade: 1 }],
      desconto: { tipo: 'fixed', valor: 5 },
      pagamentos: [{ method: 'dinheiro', value: 100, troco: 0 }, { method: 'cartao', value: 95 }],
      sellerId: u(99), sessaoLocalId: 'sess-1', userId: 'usr-1',
    };
    const g = await registrarVendaLocal(db, venda, AGORA);
    expect(g.conta).toMatchObject({ subtotal: 200, desconto: 5, total: 195 });
    const linha = await db.um<any>('SELECT * FROM fila');
    expect(linha).toMatchObject({ tipo: 'venda.criar', status: 'pendente', sessao_local_id: 'sess-1', user_id: 'usr-1', op_id: g.opId });
    const payload = JSON.parse(linha.payload);
    expect(payload).toMatchObject({
      sale_id: g.saleId,
      desconto_manual: { discount_type: 'fixed', discount_value: 5 },
      pagamentos: [{ method: 'dinheiro', value: 100 }, { method: 'cartao', value: 95 }],
      seller_id: u(99), customer_id: null,
    });
    expect(payload.itens[0]).toMatchObject({ product_id: P1, variant_id: V1, quantidade: 2, preco_unit: 80, preco_lista: 100, nome: 'Tênis (40)', promocao: { valida_ate: '2026-12-15T03:00:00.000Z' } });
    expect(payload.itens[2]).toMatchObject({ sem_estoque: true });

    const baixas = await baixasNaFila(db);
    const [v] = await variantesDoProduto(db, P1);
    expect(saldoComFila(v.saldo, baixas, P1, V1)).toBe(-1); // D5: negativo, sem trava
    expect(saldoComFila(meia.saldo, baixas, SRV)).toBe(4);
    expect(saldoComFila(ajuste.saldo, baixas, P2)).toBe(0);
    expect(saldoComFila(null, baixas, P2)).toBeNull();

    // Depois que o servidor confirma, a baixa sai da conta (o saldo novo desce no pull).
    const srv: ServidorDaFila = { push: async (l) => ({ resultados: l.ops.map((o) => ({ op_id: o.op_id, status: 'aplicada', server_id: 'x' })) }) };
    await enviarFila(db, srv, 'dev_01JDDDDDDDDDDDDDDDDDDDDDDD', { agora: () => AGORA });
    expect((await baixasNaFila(db)).size).toBe(0);
  });

  test('a mesma venda gravada duas vezes vira uma operação só', async () => {
    const db = await lojaPronta();
    const meia = (await produtoPorId(db, SRV))!;
    const venda: VendaDoCaixa = { saleId: u(500), itens: [{ produto: meia, quantidade: 1 }], pagamentos: [{ method: 'pix', value: 10 }] };
    const a = await registrarVendaLocal(db, venda, AGORA);
    const b = await registrarVendaLocal(db, venda, AGORA);
    expect(b.opId).toBe(a.opId);
    expect([a.jaEstavaNaFila, b.jaEstavaNaFila]).toEqual([false, true]);
    // Duplo clique de verdade: as duas ao mesmo tempo.
    const [c, d] = await Promise.all([
      registrarVendaLocal(db, { ...venda, saleId: u(501) }, AGORA),
      registrarVendaLocal(db, { ...venda, saleId: u(501) }, AGORA),
    ]);
    expect(c.opId).toBe(d.opId);
    expect((await db.um<{ n: number }>('SELECT COUNT(*) AS n FROM fila'))!.n).toBe(2);
    const plano = await db.todos<any>(`EXPLAIN QUERY PLAN SELECT 1 FROM fila WHERE tipo = 'venda.criar' AND json_extract(payload, '$.sale_id') = ?`, ['x']);
    expect(JSON.stringify(plano)).toContain('idx_fila_sale_id');
  });

  test('recusa o que o servidor rejeitaria ou deixaria preso', async () => {
    const db = await lojaPronta();
    const meia = (await produtoPorId(db, SRV))!;
    const base: VendaDoCaixa = { itens: [{ produto: meia, quantidade: 1 }], pagamentos: [{ method: 'pix', value: 10 }] };
    const erro = (v: VendaDoCaixa) => registrarVendaLocal(db, v, AGORA).catch((e) => e.codigo);
    expect(await erro({ ...base, pagamentos: [] })).toBe('SEM_PAGAMENTO');
    expect(await erro({ ...base, pagamentos: [{ method: 'credito_cliente' as any, value: 10 }] })).toBe('METODO_OFFLINE');
    // ap-30b: crediário entra, mas só com cliente (como online).
    expect(await erro({ ...base, pagamentos: [{ method: 'crediario', value: 10 }] })).toBe('CREDIARIO_SEM_CLIENTE');
    expect(await erro({ ...base, pagamentos: [{ method: 'pix', value: 9.99 }] })).toBe('PAGAMENTO_NAO_FECHA');
    expect(await erro({ ...base, customerId: 'cliente-local' })).toBe('ID_INVALIDO');
    expect((await db.um<{ n: number }>('SELECT COUNT(*) AS n FROM fila'))!.n).toBe(0);
  });
});
