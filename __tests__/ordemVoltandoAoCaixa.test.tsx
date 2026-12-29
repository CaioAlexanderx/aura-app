/** @jest-environment jsdom */
// ============================================================
// 29/12/2026 (qa-me-01): sair do Caixa com uma ordem no carrinho e voltar.
// Os itens voltavam, mas a ordem se soltava da venda: a venda era gravada
// sem ela e o Caixa oferecia cobrar a mesma ordem de novo.
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";

jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: () => null, default: () => null }));
jest.mock("@/components/Toast", () => ({
  toast: { success: jest.fn(), error: jest.fn(), info: jest.fn(), warning: jest.fn() },
}));
jest.mock("@/stores/auth", () => ({
  useAuthStore: () => ({ company: { id: "empresa-1" }, user: { id: "user-1" }, isDemo: false }),
}));
jest.mock("@/services/api", () => ({ pdvApi: { createSale: jest.fn() } }));

const mockBodies: any[] = [];
jest.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({ invalidateQueries: jest.fn() }),
  useMutation: () => ({
    mutate: (body: any, cb: any) => {
      mockBodies.push(body);
      cb?.onSuccess?.({ sale: { id: "venda-" + mockBodies.length, sale_number: mockBodies.length } });
    },
  }),
}));

import { useCart } from "@/hooks/useCart";

const OS = "77777777-7777-4777-8777-777777777777";
const PECA = "11111111-1111-4111-8111-111111111111";

let cart: ReturnType<typeof useCart>;
function Harness() { cart = useCart(); return null; }
function montar() {
  let tree!: renderer.ReactTestRenderer;
  act(() => { tree = renderer.create(<Harness />); });
  return tree;
}

beforeEach(() => { mockBodies.length = 0; window.localStorage.clear(); window.sessionStorage.clear(); });

test("voltou ao Caixa: a ordem continua ligada e vai na venda", () => {
  const antes = montar();
  act(() => {
    cart.registrarOrdemNoCarrinho(OS, [PECA]);
    cart.addToCart({ id: PECA, name: "Pastilha de freio", price: 120 });
  });
  act(() => { antes.unmount(); });

  const depois = montar();
  expect(cart.cart.map((i) => i.productId)).toEqual([PECA]);
  expect(cart.ordensNaVenda).toEqual([OS]);
  act(() => { cart.finalizeSale(); });
  expect(mockBodies[0].service_order_ids).toEqual([OS]);
  depois.unmount();
});

test("esvaziou o carrinho: a ordem sai, e a mesma peça avulsa depois não a leva", () => {
  const tree = montar();
  act(() => {
    cart.registrarOrdemNoCarrinho(OS, [PECA]);
    cart.addToCart({ id: PECA, name: "Pastilha de freio", price: 120 });
  });
  act(() => { cart.removeItem(PECA); });
  act(() => { cart.addToCart({ id: PECA, name: "Pastilha de freio", price: 120 }); });
  expect(cart.ordensNaVenda).toEqual([]);
  tree.unmount();
});
