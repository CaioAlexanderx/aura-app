/**
 * @jest-environment node
 */
// ap-29a (14/12/2026): Caixa lendo do banco local. As respostas locais têm o
// formato das rotas do servidor (lista de produtos, variantes, bipe) e só
// entram quando o servidor não respondeu e a cópia local está pronta.
import { criarAdaptadorSincrono, abrirBancoLocal, AdaptadorLocal } from '@/lib/offline/adaptador';
import { carregarTudo, ServidorDaDescida } from '@/lib/offline/descida';
import { registrarVendaLocal } from '@/lib/offline/vendaLocal';
import { produtoPorId } from '@/lib/offline/buscaLocal';
import {
  produtosNoFormatoDaApi, variantesNoFormatoDaApi, bipeNoFormatoDaApi, comRespostaLocal, definirBancoLocal, esquecerBancoLocal, semServidor,
} from '@/lib/offline/respostasLocais';
import { precoDaVariante as precoDaVarianteDaTela, promoDoItem } from '@/utils/precoEfetivo';


// eslint-disable-next-line @typescript-eslint/no-var-requires
const { DatabaseSync } = require('node:sqlite');

const abertos: AdaptadorLocal[] = [];
async function banco() {
  const a = criarAdaptadorSincrono(new DatabaseSync(':memory:'));
  abertos.push(a);
  return abrirBancoLocal(a);
}
afterEach(async () => {
  esquecerBancoLocal();
  for (const a of abertos.splice(0)) await a.fechar().catch(() => undefined);
});

const AGORA = new Date('2026-12-14T15:00:00Z');
const u = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const TENIS = u(1), MEIA = u(2), V38 = u(11), V40 = u(12);

async function lojaPronta() {
  const db = await banco();
  const srv: ServidorDaDescida = {
    async snapshot(entidade) {
      const itens = entidade === 'produtos'
        ? [
          { id: TENIS, dados: { company_id: u(99), name: 'Tênis Corrida', sku: 'TN', barcode: '789', price: 200, promo_price: 150, promo_starts_at: '2026-12-01T00:00:00Z', promo_ends_at: '2026-12-31T00:00:00Z', category: 'Calçados', unit: 'un', stock_qty: 0, card_price: 210 } },
          { id: MEIA, dados: { company_id: u(99), name: 'Meia', sku: 'MS', barcode: '456', price: 10, stock_qty: 5 } },
        ]
        : entidade === 'variantes'
          ? [
            { id: V38, dados: { product_id: TENIS, sku_suffix: '38', color_name: 'Azul', barcode: '7891', stock_qty: 2 } },
            { id: V40, dados: { product_id: TENIS, sku_suffix: '40', barcode: '7892', price_override: 220, stock_qty: 1 } },
          ]
          : [];
      return { entidade, itens, proxima_pagina: null, cursor: 'c0' };
    },
    async pull(cursor) { return { mudancas: [], cursor, tem_mais: false }; },
  };
  await carregarTudo(db, srv);
  return db;
}

describe('formatos da API', () => {
  // Campos que o mapApiProduct (hooks/useProducts) lê: has_variants,
  // variants_stock_total, stock_qty, sku, barcode, card_price, em_promocao,
  // preco_efetivo, variant_barcodes, variant_color_names.
  test('lista de produtos: campos do GET /products, saldo do pai = soma das variantes com a fila, promoção pelo relógio', async () => {
    const db = await lojaPronta();
    const meia = (await produtoPorId(db, MEIA))!;
    await registrarVendaLocal(db, { itens: [{ produto: meia, quantidade: 2 }], pagamentos: [{ method: 'pix', value: 20 }] }, AGORA);

    const r = await produtosNoFormatoDaApi(db, AGORA);
    expect(r.offline).toBe(true);
    const tenis: any = r.products.find((p: any) => p.id === TENIS);
    const m: any = r.products.find((p: any) => p.id === MEIA);
    expect(tenis).toMatchObject({ name: 'Tênis Corrida', sku: 'TN', barcode: '789', price: 200, card_price: 210, variants_stock_total: 3, has_variants: true, em_promocao: true, preco_efetivo: 150, category: 'Calçados' });
    expect(tenis.variant_barcodes).toEqual(['7891', '7892']);
    expect(tenis.variant_color_names).toEqual(['Azul']);
    expect(m).toMatchObject({ stock_qty: 3, has_variants: false, em_promocao: false });
    expect(promoDoItem(tenis)).toEqual({ por: 150, de: 200 });
  });

  test('variantes: rótulo com cor e tamanho, preço que a tela calcula igual ao do servidor', async () => {
    const db = await lojaPronta();
    const r = await variantesNoFormatoDaApi(db, TENIS, AGORA);
    expect(r.variants.map((v: any) => [v.id, v.stock_qty, v.attributes.map((a: any) => a.value)])).toEqual([[V38, 2, ['Azul', '38']], [V40, 1, ['40']]]);
    const tenis = (await produtosNoFormatoDaApi(db, AGORA)).products.find((p: any) => p.id === TENIS);
    // Sem preço próprio segue a promoção do produto; com preço próprio, o dele.
    expect(precoDaVarianteDaTela(r.variants[0], tenis)).toEqual({ price: 150, promoDe: 200 });
    expect(precoDaVarianteDaTela(r.variants[1], tenis)).toEqual({ price: 220, promoDe: null });
    expect(await variantesNoFormatoDaApi(db, u(77), AGORA)).toEqual({ variants: [], offline: true });
  });

  test('bipe: produto, variante, SKU, sugestões e nada', async () => {
    const db = await lojaPronta();
    expect(await bipeNoFormatoDaApi(db, '456', AGORA)).toMatchObject({ match: 'exact', source: 'barcode', product: { id: MEIA, name: 'Meia', stock_qty: 5 } });
    expect(await bipeNoFormatoDaApi(db, '7892', AGORA)).toMatchObject({
      match: 'exact', source: 'variant_barcode', variant_id: V40, effective_price: 220, preco_efetivo: 220,
      product: { id: TENIS, sku_suffix: '40', em_promocao: true, preco_efetivo: 150 },
    });
    expect(await bipeNoFormatoDaApi(db, 'TN', AGORA)).toMatchObject({ match: 'exact', source: 'sku', product: { id: TENIS } });
    expect(await bipeNoFormatoDaApi(db, 'corrida', AGORA)).toMatchObject({ match: 'partial', suggestions: [{ id: TENIS }] });
    expect(await bipeNoFormatoDaApi(db, 'zzz', AGORA)).toMatchObject({ match: 'none' });
  });
});

describe('quando a resposta local entra', () => {
  const semRede = Object.assign(new Error('rede'), { status: 0, isNetworkError: true });

  test('online: a resposta do servidor, sem abrir o banco', async () => {
    const abrir = jest.fn();
    definirBancoLocal(abrir);
    expect(await comRespostaLocal(async () => 'servidor', async () => 'local')).toBe('servidor');
    expect(abrir).not.toHaveBeenCalled();
  });

  test('sem rede ou 5xx com cópia pronta: a resposta local', async () => {
    const db = await lojaPronta();
    definirBancoLocal(() => db);
    expect(await comRespostaLocal(async () => { throw semRede; }, async () => 'local')).toBe('local');
    expect(await comRespostaLocal(async () => { throw Object.assign(new Error('x'), { status: 502 }); }, async () => 'local')).toBe('local');
  });

  test('erro de verdade do servidor (403, 404) sobe como sempre', async () => {
    const db = await lojaPronta();
    definirBancoLocal(() => db);
    const proibido = Object.assign(new Error('x'), { status: 403 });
    await expect(comRespostaLocal(async () => { throw proibido; }, async () => 'local')).rejects.toBe(proibido);
  });

  test('fora do app para PC, ou com a carga incompleta: o erro de rede de sempre', async () => {
    definirBancoLocal(() => null);
    await expect(comRespostaLocal(async () => { throw semRede; }, async () => 'local')).rejects.toBe(semRede);
    esquecerBancoLocal();
    const vazio = await banco();
    definirBancoLocal(() => vazio);
    await expect(comRespostaLocal(async () => { throw semRede; }, async () => 'local')).rejects.toBe(semRede);
  });

  test('semServidor', () => {
    expect([semServidor(null), semServidor({ status: 0 }), semServidor({ status: 503 }), semServidor({ status: 404 })]).toEqual([true, true, true, false]);
  });
});
