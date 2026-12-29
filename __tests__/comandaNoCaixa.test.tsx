// ============================================================
// Comandas do Caixa (09/10/2026) — useCart + useComandaNoCaixa juntos.
//
// O que estes testes seguram:
//  1. Lançar: o carrinho vai para a comanda (itens com produto, variação,
//     nome e preço) e o balcão fica limpo.
//  2. Cobrar: o consumo vira o carrinho, com a taxa de serviço como linha;
//     a venda leva comanda_id e o percentual; a linha da taxa vai SEM
//     product_id (a chave sintética derrubava a venda no backend); depois
//     da venda o carrinho esquece a comanda.
//  3. Desistir de cobrar e esvaziar o carrinho na mão soltam a comanda — a
//     próxima venda não pode fechar comanda nenhuma.
//  4. Carrinho que já é uma comanda não é lançado de novo.
//  6. Reenvio (16/12): lançar leva uma chave; a nova tentativa do MESMO
//     envio leva a mesma; deu certo ou o carrinho mudou, chave nova.
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";

jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: () => null, default: () => null }));
jest.mock("@/components/Toast", () => ({
  toast: { success: jest.fn(), error: jest.fn(), info: jest.fn(), warning: jest.fn() },
}));
jest.mock("@/stores/auth", () => ({
  useAuthStore: () => ({ company: { id: "empresa-1" }, isDemo: false }),
}));
jest.mock("@/services/api", () => ({ pdvApi: { createSale: jest.fn() } }));
jest.mock("@/components/screens/pdv/ComandaModals", () => ({
  chaveDasComandas: (id: string) => ["comandas-abertas", id],
}));

const mockAddItems = jest.fn();
jest.mock("@/services/comandaApi", () => ({
  comandaApi: { addItems: (...a: any[]) => mockAddItems(...a) },
}));

const mockBodies: any[] = [];
jest.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({ invalidateQueries: jest.fn() }),
  useMutation: () => ({
    mutate: (body: any, cb: any) => {
      mockBodies.push(body);
      cb?.onSuccess?.({ sale: { id: "venda-1", sale_number: 9 } });
    },
  }),
}));

import { toast } from "@/components/Toast";
import { useCart } from "@/hooks/useCart";
import { useComandaNoCaixa } from "@/hooks/useComandaNoCaixa";
import type { Comanda } from "@/utils/comanda";

const GIN = "11111111-1111-4111-8111-111111111111";
const CERVEJA = "22222222-2222-4222-8222-222222222222";
const ML600 = "33333333-3333-4333-8333-333333333333";

let cart: ReturnType<typeof useCart>;
let comandas: ReturnType<typeof useComandaNoCaixa>;
function Harness() {
  cart = useCart();
  comandas = useComandaNoCaixa({
    companyId: "empresa-1", enabled: true, isDemo: false,
    cart: cart.cart, comanda: cart.comanda, setComanda: cart.setComanda,
    limpar: cart.newSale, addToCart: cart.addToCart, setQty: cart.setQty,
    products: [{ id: GIN, price: 25 }, { id: CERVEJA, price: 12 }],
  });
  return null;
}
function montar() {
  let tree!: renderer.ReactTestRenderer;
  act(() => { tree = renderer.create(<Harness />); });
  return tree;
}
async function esperar() {
  await act(async () => { await Promise.resolve(); await Promise.resolve(); });
}

const COMANDA: Comanda = {
  id: "44444444-4444-4444-8444-444444444444", number: 12, status: "open", opened_at: "", items_count: 3, subtotal: 99,
  items: [
    { id: "i1", product_id: GIN, variant_id: null, name: "Copão Gin", unit: null, quantity: 2, unit_price: 25, total: 50 },
    { id: "i2", product_id: CERVEJA, variant_id: ML600, name: "Cerveja (600 ml)", unit: null, quantity: 2, unit_price: 12, total: 24 },
    { id: "i3", product_id: GIN, variant_id: null, name: "Copão Gin", unit: null, quantity: 1, unit_price: 25, total: 25 },
  ],
};

beforeEach(() => {
  mockBodies.length = 0;
  jest.clearAllMocks();
});

test("1. lançar manda o carrinho para a comanda e limpa o balcão", async () => {
  mockAddItems.mockResolvedValue({ comanda: { ...COMANDA, subtotal: 62 }, opened: true, added: 2 });
  const tree = montar();
  act(() => {
    cart.addToCart({ id: GIN, name: "Copão Gin", price: 25 });
    cart.addToCart({ id: GIN, name: "Copão Gin", price: 25 });
    cart.addToCart({ id: CERVEJA, name: "Cerveja", price: 12 }, { id: ML600, label: "600 ml", price: 12, stock: 9 } as any);
  });
  act(() => { comandas.abrirAdicionar(); });
  expect(comandas.showAdicionar).toBe(true);
  act(() => { comandas.lancar(12); });
  await esperar();

  expect(mockAddItems).toHaveBeenCalledWith("empresa-1", 12, [
    { product_id: GIN, variant_id: null, name: "Copão Gin", unit: null, quantity: 2, unit_price: 25 },
    { product_id: CERVEJA, variant_id: ML600, name: "Cerveja (600 ml)", unit: null, quantity: 1, unit_price: 12 },
  ], undefined, expect.any(String));
  expect(cart.cart).toEqual([]);
  expect(comandas.showAdicionar).toBe(false);
  expect(toast.success).toHaveBeenCalledWith("Comanda 12 aberta · total R$ 62,00");
  expect(mockBodies).toEqual([]); // lançar não é venda
  tree.unmount();
});

test("1b. carrinho vazio não abre o modal", () => {
  const tree = montar();
  act(() => { comandas.abrirAdicionar(); });
  expect(comandas.showAdicionar).toBe(false);
  tree.unmount();
});

describe("a taxa acompanha as linhas da comanda no carrinho", () => {
  const precoDaTaxa = () => cart.cart.find((i) => i.name.startsWith("Taxa"))?.price;
  const chave = (nome: string) => cart.cart.find((i) => i.name === nome)!.productId;
  function cobrando(pct = 10, c: Comanda = COMANDA) {
    const tree = montar();
    act(() => { comandas.cobrar(c, pct); });
    return tree;
  }

  test("quantidade, preço e linha tirada mudam a taxa; a venda leva o valor novo", () => {
    const tree = cobrando();
    expect(precoDaTaxa()).toBe(9.9);
    act(() => { cart.updateQty(chave("Copão Gin"), 1); });
    expect(precoDaTaxa()).toBe(12.4); // 124,00
    act(() => { cart.setUnitPrice(chave("Copão Gin"), 20); });
    expect(precoDaTaxa()).toBe(10.4); // 104,00
    act(() => { cart.removeItem(chave("Cerveja (600 ml)")); });
    expect(precoDaTaxa()).toBe(8);
    act(() => { cart.finalizeSale(); });
    const corpo = mockBodies[0];
    expect(corpo.items.map((i: any) => [i.product_name_snapshot, i.quantity, i.unit_price, i.item_discount])).toEqual([["Copão Gin", 4, 25, 20], ["Taxa de serviço (10%)", 1, 8, undefined]]);
    expect(corpo.comanda_service_fee_pct).toBe(10);
    tree.unmount();
  });

  test("sem mexer no carrinho, o valor é o de sempre, mesmo quando o consumo do servidor tem centavo de arredondamento", () => {
    const tree = cobrando(10, { ...COMANDA, subtotal: 99.1 });
    expect(precoDaTaxa()).toBe(9.91);
    act(() => { cart.updateQty(chave("Copão Gin"), 1); });
    act(() => { cart.updateQty(chave("Copão Gin"), -1); });
    expect(precoDaTaxa()).toBe(9.91);
    tree.unmount();
  });

  test("produto de fora da comanda e couvert não entram na conta", () => {
    const tree = cobrando(10, { ...COMANDA, couvert: { unit: 15, pessoas: 2, total: 30 } });
    act(() => { cart.addToCart({ id: "99999999-9999-4999-8999-999999999999", name: "Avulso", price: 50 }); });
    expect(precoDaTaxa()).toBe(9.9);
    tree.unmount();
  });

  test("taxa excluída não volta, e a comanda sem taxa não ganha uma", () => {
    const tree = cobrando();
    act(() => { cart.removeItem(chave("Taxa de serviço (10%)")); });
    act(() => { cart.updateQty(chave("Copão Gin"), 1); });
    expect(precoDaTaxa()).toBeUndefined();
    act(() => { cart.newSale(); });
    act(() => { comandas.cobrar(COMANDA, 0); });
    act(() => { cart.updateQty(chave("Copão Gin"), 1); });
    expect(precoDaTaxa()).toBeUndefined();
    tree.unmount();
  });

  test("sem consumo da comanda no carrinho, a taxa sai junto", () => {
    const tree = cobrando(10, { ...COMANDA, couvert: { unit: 15, pessoas: 2, total: 30 } });
    act(() => { cart.removeItem(chave("Copão Gin")); });
    act(() => { cart.removeItem(chave("Cerveja (600 ml)")); });
    expect(cart.cart.map((i) => i.name)).toEqual(["Couvert artístico (2 × R$ 15,00)"]);
    tree.unmount();
  });
});

test("2. cobrar: o consumo vira o carrinho com a taxa, e a venda fecha a comanda", () => {
  const tree = montar();
  // o que estava no balcão sai, depois da pergunta: a venda é a comanda e mais nada
  act(() => { cart.addToCart({ id: CERVEJA, name: "Cerveja avulsa", price: 12 }); });
  act(() => { comandas.cobrar(COMANDA, 10); });
  expect(comandas.pergunta).toMatchObject({
    texto: "Para cobrar a comanda 12, o Caixa precisa limpar a venda que está aberta. Os itens dela saem do carrinho.",
    limpar: "Limpar e cobrar a comanda",
  });
  expect(cart.cart.map((i) => i.name)).toEqual(["Cerveja avulsa"]);
  act(() => { comandas.confirmarCobranca(); });

  expect(cart.cart.map((i) => [i.name, i.qty, i.price])).toEqual([
    ["Copão Gin", 3, 25],
    ["Cerveja (600 ml)", 2, 12],
    ["Taxa de serviço (10%)", 1, 9.9],
  ]);
  expect(cart.total).toBe(108.9);
  expect(cart.comanda).toMatchObject({ id: COMANDA.id, number: 12, feePct: 10 });

  act(() => { cart.finalizeSale(); });
  expect(mockBodies).toHaveLength(1);
  const body = mockBodies[0];
  expect(body.comanda_id).toBe(COMANDA.id);
  expect(body.comanda_service_fee_pct).toBe(10);
  expect(body.items.map((i: any) => [i.product_id, i.variant_id, i.quantity, i.unit_price, i.product_name_snapshot])).toEqual([
    [GIN, undefined, 3, 25, "Copão Gin"],
    [CERVEJA, ML600, 2, 12, "Cerveja (600 ml)"],
    [undefined, undefined, 1, 9.9, "Taxa de serviço (10%)"],
  ]);
  // vendeu: o carrinho esquece a comanda
  expect(cart.comanda).toBeNull();

  // e a venda seguinte não leva comanda nenhuma
  act(() => { cart.newSale(); });
  act(() => { cart.addToCart({ id: GIN, name: "Copão Gin", price: 25 }); });
  act(() => { cart.finalizeSale(); });
  expect(mockBodies[1].comanda_id).toBeUndefined();
  expect(mockBodies[1].comanda_service_fee_pct).toBeUndefined();
  tree.unmount();
});

test("2b. sem taxa: nenhuma linha a mais e o percentual não viaja", () => {
  const tree = montar();
  act(() => { comandas.cobrar(COMANDA, 0); });
  expect(cart.cart).toHaveLength(2);
  expect(cart.total).toBe(99);
  act(() => { cart.finalizeSale(); });
  expect(mockBodies[0].comanda_id).toBe(COMANDA.id);
  expect(mockBodies[0].comanda_service_fee_pct).toBeUndefined();
  tree.unmount();
});

test("3. desistir de cobrar, ou esvaziar o carrinho, solta a comanda", () => {
  const tree = montar();
  act(() => { comandas.cobrar(COMANDA, 0); });
  act(() => { comandas.cancelarCobranca(); });
  expect(cart.cart).toEqual([]);
  expect(cart.comanda).toBeNull();
  expect(toast.info).toHaveBeenCalledWith("A comanda 12 continua aberta");

  act(() => { comandas.cobrar(COMANDA, 0); });
  act(() => { cart.cart.forEach((i) => cart.removeItem(i.productId)); });
  expect(cart.cart).toEqual([]);
  expect(cart.comanda).toBeNull();
  act(() => { cart.addToCart({ id: GIN, name: "Copão Gin", price: 25 }); });
  act(() => { cart.finalizeSale(); });
  expect(mockBodies[0].comanda_id).toBeUndefined();
  tree.unmount();
});

test("4. carrinho que já é uma comanda não é lançado de novo", () => {
  const tree = montar();
  act(() => { comandas.cobrar(COMANDA, 0); });
  act(() => { comandas.abrirAdicionar(); });
  expect(comandas.showAdicionar).toBe(false);
  expect(toast.info).toHaveBeenCalledWith("Este carrinho já é a comanda 12. Finalize ou cancele a cobrança.");
  tree.unmount();
});

test("5. nome (17/10, tc-01): lançar com nome manda o nome; cobrar leva o nome ao aviso", async () => {
  mockAddItems.mockResolvedValue({ comanda: { ...COMANDA, name: "João", subtotal: 25 }, opened: true, added: 1 });
  const tree = montar();
  act(() => { cart.addToCart({ id: GIN, name: "Copão Gin", price: 25 }); });
  act(() => { comandas.lancar(12, "  João  "); });
  await esperar();
  expect(mockAddItems).toHaveBeenCalledWith("empresa-1", 12, [
    { product_id: GIN, variant_id: null, name: "Copão Gin", unit: null, quantity: 1, unit_price: 25 },
  ], "João", expect.any(String));
  expect(toast.success).toHaveBeenCalledWith("Comanda 12 · João aberta · total R$ 25,00");

  // nome em branco: o POST é o de sempre (o nome que a comanda tinha fica)
  mockAddItems.mockClear();
  act(() => { cart.addToCart({ id: GIN, name: "Copão Gin", price: 25 }); });
  act(() => { comandas.lancar(12, "   "); });
  await esperar();
  expect(mockAddItems.mock.calls[0][3]).toBeUndefined();

  act(() => { comandas.cobrar({ ...COMANDA, name: "João" }, 0); });
  expect(cart.comanda).toEqual({ id: COMANDA.id, number: 12, feePct: 0, name: "João" });
  expect(toast.success).toHaveBeenLastCalledWith("Comanda 12 · João no carrinho. Escolha o pagamento e finalize.");
  act(() => { comandas.cancelarCobranca(); });
  expect(toast.info).toHaveBeenCalledWith("A comanda 12 · João continua aberta");
  // a venda continua levando só o id
  act(() => { comandas.cobrar({ ...COMANDA, name: "João" }, 0); });
  act(() => { cart.finalizeSale(); });
  expect(mockBodies[0].comanda_id).toBe(COMANDA.id);
  expect(JSON.stringify(mockBodies[0])).not.toContain("João");
  tree.unmount();
});

test("6. reenvio: a nova tentativa do mesmo envio leva a mesma chave; outro envio, outra", async () => {
  const tree = montar();
  act(() => { cart.addToCart({ id: GIN, name: "Copão Gin", price: 25 }); });

  // 1ª tentativa: demorou demais (o servidor pode ter gravado).
  mockAddItems.mockRejectedValueOnce({ isNetworkError: true, code: "timeout" });
  act(() => { comandas.lancar(12); });
  await esperar();
  const chave1 = mockAddItems.mock.calls[0][4];
  expect(typeof chave1).toBe("string");
  expect(chave1.length).toBeGreaterThanOrEqual(8);
  expect(cart.cart).toHaveLength(1); // o balcão continua, para tentar de novo

  // Tocar de novo: o mesmo envio, a mesma chave.
  mockAddItems.mockResolvedValueOnce({ comanda: { ...COMANDA, subtotal: 25 }, opened: true, added: 1, repeated: true });
  act(() => { comandas.lancar(12); });
  await esperar();
  expect(mockAddItems.mock.calls[1][4]).toBe(chave1);
  expect(cart.cart).toEqual([]);
  expect(toast.success).toHaveBeenLastCalledWith("Este lançamento já estava na comanda 12 · total R$ 25,00");

  // Deu certo: o próximo envio, mesmo igual, é outro.
  act(() => { cart.addToCart({ id: GIN, name: "Copão Gin", price: 25 }); });
  mockAddItems.mockRejectedValueOnce({ isNetworkError: true, code: "network" });
  act(() => { comandas.lancar(12); });
  await esperar();
  const chave3 = mockAddItems.mock.calls[2][4];
  expect(chave3).not.toBe(chave1);

  // O carrinho mudou depois da falha: outro envio, outra chave.
  act(() => { cart.addToCart({ id: CERVEJA, name: "Cerveja", price: 12 }); });
  mockAddItems.mockRejectedValueOnce({ data: { code: "IDEMPOTENCY_KEY_REUSED", error: "x" } });
  act(() => { comandas.lancar(12); });
  await esperar();
  const chave4 = mockAddItems.mock.calls[3][4];
  expect(chave4).not.toBe(chave3);

  // A chave já lançou outro envio: a próxima tentativa troca a chave.
  mockAddItems.mockResolvedValueOnce({ comanda: { ...COMANDA, subtotal: 37 }, opened: false, added: 2 });
  act(() => { comandas.lancar(12); });
  await esperar();
  expect(mockAddItems.mock.calls[4][4]).not.toBe(chave4);
  tree.unmount();
});

test("7. resposta perdida e carrinho esvaziado: a mesma rodada lançada depois leva chave nova", async () => {
  const tree = montar();
  act(() => { cart.addToCart({ id: CERVEJA, name: "Cerveja", price: 12 }); });

  // O servidor gravou, mas a resposta se perdeu.
  mockAddItems.mockRejectedValueOnce({ isNetworkError: true, code: "timeout" });
  act(() => { comandas.lancar(12); });
  await esperar();
  const chave1 = mockAddItems.mock.calls[0][4];

  // A lojista esvazia o balcão (confere a comanda e vê que entrou).
  act(() => { cart.newSale(); });
  expect(cart.cart).toEqual([]);

  // Mais tarde, "mais duas cervejas": os mesmos itens, na mesma comanda.
  act(() => { cart.addToCart({ id: CERVEJA, name: "Cerveja", price: 12 }); });
  mockAddItems.mockResolvedValueOnce({ comanda: { ...COMANDA, subtotal: 24 }, opened: false, added: 1 });
  act(() => { comandas.lancar(12); });
  await esperar();
  expect(mockAddItems.mock.calls[1][4]).not.toBe(chave1);
  expect(toast.success).toHaveBeenLastCalledWith("Lançado na comanda 12 · total R$ 24,00");
  tree.unmount();
});
