// ============================================================
// Salão (Adegas e Bares, fase 1, 16/12/2026) — a cobrança no Caixa.
//
// O que estes testes seguram:
//  1. "Cobrar no Caixa" (?comanda=N&taxa=10): o Caixa busca a comanda e o
//     consumo vira o carrinho com a taxa (10% do consumo) e o couvert como
//     linhas sem produto; a venda leva comanda_id e o percentual.
//  2. Depois da venda, `avisos_estoque` vira um aviso curto.
//  3. "Dividir" abre o modal de cobrar já na comanda, no modo dividir e com
//     o 10% como estava na mesa.
//  4. Cobrando só alguns itens, o couvert não vai.
//  5. Couvert pago (`couvert.pago`) não entra no carrinho; 409
//     COUVERT_JA_COBRADO na venda mostra a frase do servidor.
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

const mockGet = jest.fn();
jest.mock("@/services/comandaApi", () => ({
  comandaApi: { get: (...a: any[]) => mockGet(...a), addItems: jest.fn() },
}));

const mockBodies: any[] = [];
let mockResposta: any = { sale: { id: "venda-1", sale_number: 9 } };
let mockErroDaVenda: any = null;
jest.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({ invalidateQueries: jest.fn() }),
  useMutation: () => ({
    mutate: (body: any, cb: any) => {
      mockBodies.push(body);
      if (mockErroDaVenda) cb?.onError?.(mockErroDaVenda);
      else cb?.onSuccess?.(mockResposta);
    },
  }),
}));

import { toast } from "@/components/Toast";
import { useCart } from "@/hooks/useCart";
import { useComandaNoCaixa } from "@/hooks/useComandaNoCaixa";
import type { Comanda } from "@/utils/comanda";

const LONG = "11111111-1111-4111-8111-111111111111";

let cart: ReturnType<typeof useCart>;
let comandas: ReturnType<typeof useComandaNoCaixa>;
function Harness() {
  cart = useCart();
  comandas = useComandaNoCaixa({
    companyId: "empresa-1", enabled: true, isDemo: false,
    cart: cart.cart, comanda: cart.comanda, setComanda: cart.setComanda,
    limpar: cart.newSale, addToCart: cart.addToCart, setQty: cart.setQty,
    products: [{ id: LONG, price: 12 }],
  });
  return null;
}
function montar() {
  let tree!: renderer.ReactTestRenderer;
  act(() => { tree = renderer.create(<Harness />); });
  return tree;
}
async function esperar() {
  await act(async () => { for (let i = 0; i < 4; i++) await Promise.resolve(); });
}

const MESA: Comanda = {
  id: "55555555-5555-4555-8555-555555555555", number: 14, status: "open", opened_at: "", items_count: 2, subtotal: 100,
  pessoas: 4, mesa: { id: "m7", numero: 7 }, couvert: { unit: 15, pessoas: 4, total: 60 },
  items: [
    { id: "i1", product_id: LONG, variant_id: null, name: "Long neck", unit: null, quantity: 5, unit_price: 12, total: 60, rodada: 1 },
    { id: "i2", product_id: null, variant_id: null, name: "Porção", unit: null, quantity: 1, unit_price: 40, total: 40, rodada: 2 },
  ],
};

beforeEach(() => {
  mockBodies.length = 0;
  mockResposta = { sale: { id: "venda-1", sale_number: 9 } };
  mockErroDaVenda = null;
  jest.clearAllMocks();
});

test("1. Cobrar no Caixa: consumo + 10% do consumo + couvert, sem produto nas duas linhas", async () => {
  mockGet.mockResolvedValue({ comanda: MESA });
  const tree = montar();
  act(() => { comandas.cobrarDaMesa(14, 10, "tudo"); });
  await esperar();
  expect(mockGet).toHaveBeenCalledWith("empresa-1", 14);
  expect(cart.cart.map((i) => [i.name, i.qty, i.price])).toEqual([
    ["Long neck", 5, 12],
    ["Porção", 1, 40],
    ["Taxa de serviço (10%)", 1, 10],
    ["Couvert artístico (4 × R$ 15,00)", 1, 60],
  ]);
  expect(cart.total).toBe(170);

  mockResposta = { sale: { id: "venda-2", sale_number: 10 }, avisos_estoque: [{ product_id: LONG, nome: "Long neck", faltou: 3 }] };
  act(() => { cart.finalizeSale(); });
  const body = mockBodies[0];
  expect(body.comanda_id).toBe(MESA.id);
  expect(body.comanda_service_fee_pct).toBe(10);
  expect(body.items.slice(-2).map((i: any) => [i.product_id, i.unit_price, i.product_name_snapshot])).toEqual([
    [undefined, 10, "Taxa de serviço (10%)"],
    [undefined, 60, "Couvert artístico (4 × R$ 15,00)"],
  ]);
  // 2. o aviso de estoque depois da venda
  expect(toast.warning).toHaveBeenCalledWith("Venda feita. O estoque ficou negativo em Long neck (faltou 3).");
  tree.unmount();
});

test("2b. venda sem avisos: nenhum aviso de estoque", async () => {
  mockGet.mockResolvedValue({ comanda: { ...MESA, couvert: null } });
  const tree = montar();
  act(() => { comandas.cobrarDaMesa(14, 0, "tudo"); });
  await esperar();
  expect(cart.cart.map((i) => i.name)).toEqual(["Long neck", "Porção"]);
  act(() => { cart.finalizeSale(); });
  expect(mockBodies[0].comanda_service_fee_pct).toBeUndefined();
  expect(toast.warning).not.toHaveBeenCalled();
  tree.unmount();
});

test("1b. comanda que já fechou: avisa e não mexe no carrinho", async () => {
  mockGet.mockRejectedValue({ status: 404, data: { code: "COMANDA_NOT_FOUND" } });
  const tree = montar();
  act(() => { comandas.cobrarDaMesa(14, 10, "tudo"); });
  await esperar();
  expect(toast.error).toHaveBeenCalledWith("Não há comanda 14 aberta.");
  expect(cart.cart).toEqual([]);
  tree.unmount();
});

test("3. Dividir abre o modal de cobrar na comanda, no modo dividir e com o 10%", () => {
  const tree = montar();
  act(() => { comandas.cobrarDaMesa(14, 10, "dividir"); });
  expect(comandas.showFechar).toBe(true);
  expect(comandas.numeroParaCobrar).toBe(14);
  expect(comandas.inicioDaCobranca).toEqual({ taxa: true, modo: "dividir" });
  expect(mockGet).not.toHaveBeenCalled();
  // abrir pelo caminho de sempre volta ao padrão
  act(() => { comandas.abrirFechar(); });
  expect(comandas.inicioDaCobranca).toBeNull();
  tree.unmount();
});

test("4. alguns itens: o couvert fica para a cobrança do resto; tudo marcado leva o couvert", () => {
  const tree = montar();
  act(() => { comandas.cobrar({ ...MESA, parcial: false }, 10, { itens: { i2: 1 } }); });
  expect(cart.cart.map((i) => i.name)).toEqual(["Porção", "Taxa de serviço (10%)"]);
  act(() => { comandas.cobrar({ ...MESA, parcial: false }, 0, { itens: { i1: 5, i2: 1 } }); });
  expect(cart.cart.map((i) => i.name)).toEqual(["Long neck", "Porção", "Couvert artístico (4 × R$ 15,00)"]);
  tree.unmount();
});

test("5. couvert pago não vai para o carrinho (nem com a comanda inteira)", async () => {
  mockGet.mockResolvedValue({ comanda: { ...MESA, couvert: { unit: 15, pessoas: 4, total: 60, pago: true } } });
  const tree = montar();
  act(() => { comandas.cobrarDaMesa(14, 10, "tudo"); });
  await esperar();
  expect(cart.cart.map((i) => i.name)).toEqual(["Long neck", "Porção", "Taxa de serviço (10%)"]);
  expect(cart.total).toBe(110);
  tree.unmount();
});

test("5b. 409 COUVERT_JA_COBRADO na venda: a frase do servidor, a venda não sai", async () => {
  mockGet.mockResolvedValue({ comanda: MESA });
  const tree = montar();
  act(() => { comandas.cobrarDaMesa(14, 0, "tudo"); });
  await esperar();
  mockErroDaVenda = { status: 409, data: { code: "COUVERT_JA_COBRADO", error: "O couvert da comanda 14 já foi cobrado." } };
  act(() => { cart.finalizeSale(); });
  expect(toast.error).toHaveBeenCalledWith("O couvert da comanda 14 já foi cobrado.");
  expect(toast.success).not.toHaveBeenCalledWith("Venda registrada!");
  expect(cart.cart.length).toBe(3);
  tree.unmount();
});
