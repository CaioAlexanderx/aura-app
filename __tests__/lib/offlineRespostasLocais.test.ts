/**
 * @jest-environment node
 */
// ap-29a (14/12/2026): Caixa lendo do banco local. As respostas locais têm o
// formato das rotas do servidor (lista de produtos, variantes, bipe) e só
// entram quando o servidor não respondeu e a cópia local está pronta.
import { criarAdaptadorSincrono, abrirBancoLocal, AdaptadorLocal } from '@/lib/offline/adaptador';
import { carregarTudo, ServidorDaDescida } from '@/lib/offline/descida';
import { registrarVendaLocal, baixasNaFila, componentesDoKitNaHora, daParaMontarLocal } from '@/lib/offline/vendaLocal';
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

// Perfumaria fase 2 (517): kit montado na hora no PC offline. Desce com
// kit_modo e kit_componentes (Aura-backend services/sync/descida.js); o
// estoque que a tela mostra é o "dá para montar" pelos componentes, e a
// venda na fila baixa os componentes, nunca o kit.
describe('kit montado na hora offline', () => {
  const PERFUME = u(21), LOCAO = u(22), COLONIA = u(23), V50 = u(31), KIT = u(41), KIT_V = u(42), PRONTO = u(43);

  async function lojaComKit() {
    const db = await banco();
    const srv: ServidorDaDescida = {
      async snapshot(entidade) {
        const itens = entidade === 'produtos'
          ? [
            { id: PERFUME, dados: { company_id: u(99), name: 'Perfume Cedro', barcode: '111', price: 120, stock_qty: 5 } },
            { id: LOCAO, dados: { company_id: u(99), name: 'Loção Cedro', barcode: '112', price: 40, stock_qty: 3 } },
            { id: COLONIA, dados: { company_id: u(99), name: 'Colônia Brisa', price: 90, stock_qty: 0 } },
            { id: KIT, dados: { company_id: u(99), name: 'Kit Cedro', barcode: '999', price: 150, stock_qty: 0, kit_modo: 'na_hora',
              kit_componentes: [{ product_id: PERFUME, variant_id: null, quantidade: 1 }, { product_id: LOCAO, variant_id: null, quantidade: 1 }] } },
            { id: KIT_V, dados: { company_id: u(99), name: 'Kit Brisa', price: 100, stock_qty: 0, kit_modo: 'na_hora',
              kit_componentes: [{ product_id: COLONIA, variant_id: V50, quantidade: 2 }] } },
            { id: PRONTO, dados: { company_id: u(99), name: 'Kit Pronto', barcode: '998', price: 50, stock_qty: 2, kit_modo: 'pronto', kit_componentes: [] } },
          ]
          : entidade === 'variantes'
            ? [{ id: V50, dados: { product_id: COLONIA, sku_suffix: '50 ml', stock_qty: 5 } }]
            : [];
        return { entidade, itens, proxima_pagina: null, cursor: 'c0' };
      },
      async pull(cursor) { return { mudancas: [], cursor, tem_mais: false }; },
    };
    await carregarTudo(db, srv);
    return db;
  }
  const estoque = async (db: any, id: string) =>
    ((await produtosNoFormatoDaApi(db, AGORA)).products.find((p: any) => p.id === id) as any).stock_qty;

  test('contas: só o kit na hora tem componentes; dá para montar = menor saldo ÷ quantidade', () => {
    expect(componentesDoKitNaHora({ kit_modo: 'pronto', kit_componentes: [] })).toBeNull();
    expect(componentesDoKitNaHora({ name: 'Meia' })).toBeNull();
    expect(componentesDoKitNaHora({ kit_modo: 'na_hora', kit_componentes: [] })).toBeNull();
    const comps = [{ product_id: 'a', variant_id: null, quantidade: 1 }, { product_id: 'b', variant_id: null, quantidade: 0.1 }];
    const saldos: Record<string, number | null> = { a: 7, b: 0.3 };
    expect(daParaMontarLocal(comps, (p) => saldos[p] ?? null)).toBe(3);
    expect(daParaMontarLocal(comps, (p) => (p === 'a' ? -2 : 1))).toBe(0);
    expect(daParaMontarLocal(comps, () => null)).toBe(0);
  });

  test('lista e bipe: o kit na hora aparece com o dá para montar, não com 0; o pronto com o próprio saldo', async () => {
    const db = await lojaComKit();
    expect(await estoque(db, KIT)).toBe(3);
    expect(await estoque(db, KIT_V)).toBe(2);
    expect(await estoque(db, PRONTO)).toBe(2);
    expect(await estoque(db, PERFUME)).toBe(5);
    expect(await bipeNoFormatoDaApi(db, '999', AGORA)).toMatchObject({ match: 'exact', product: { id: KIT, stock_qty: 3, kit_modo: 'na_hora' } });
    expect(await bipeNoFormatoDaApi(db, '998', AGORA)).toMatchObject({ match: 'exact', product: { id: PRONTO, stock_qty: 2 } });
  });

  test('venda na fila: baixa os componentes (não o kit) e o dá para montar acompanha', async () => {
    const db = await lojaComKit();
    const kit = (await produtoPorId(db, KIT))!;
    const g = await registrarVendaLocal(db, { itens: [{ produto: kit, quantidade: 2 }], pagamentos: [{ method: 'pix', value: 300 }] }, AGORA);
    expect(g.conta.linhas[0]).toMatchObject({ product_id: KIT, quantidade: 2, sem_estoque: false });
    const baixas = await baixasNaFila(db);
    expect(baixas.get(`${PERFUME}|`)).toBe(2);
    expect(baixas.get(`${LOCAO}|`)).toBe(2);
    expect(baixas.has(`${KIT}|`)).toBe(false);
    expect(await estoque(db, PERFUME)).toBe(3);
    expect(await estoque(db, LOCAO)).toBe(1);
    expect(await estoque(db, KIT)).toBe(1);
    expect(await bipeNoFormatoDaApi(db, '999', AGORA)).toMatchObject({ product: { id: KIT, stock_qty: 1 } });

    const kitV = (await produtoPorId(db, KIT_V))!;
    await registrarVendaLocal(db, { itens: [{ produto: kitV, quantidade: 1 }], pagamentos: [{ method: 'pix', value: 100 }] }, AGORA);
    expect((await baixasNaFila(db)).get(`${COLONIA}|${V50}`)).toBe(2);
    expect(await estoque(db, KIT_V)).toBe(1);

    // Kit pronto: produto comum, baixa o próprio saldo.
    const pronto = (await produtoPorId(db, PRONTO))!;
    await registrarVendaLocal(db, { itens: [{ produto: pronto, quantidade: 1 }], pagamentos: [{ method: 'pix', value: 50 }] }, AGORA);
    expect(await estoque(db, PRONTO)).toBe(1);
  });
});
