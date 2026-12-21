// ============================================================
// 21/12/2026 (QA qa-me-01): a venda que leva a ordem de serviço no
// carrinho (carro pronto, óculos sem sinal) manda service_order_ids e o
// servidor grava o vínculo junto com a venda. Antes, sem tocar em
// "Entregar e imprimir", a ordem continuava pronta e o Caixa oferecia
// cobrar de novo.
//   1. ordem lançada vai na venda; venda sem ordem não manda o campo
//   2. tirou todas as linhas da ordem: ela não vai
//   3. depois da venda (ou de "Nova venda"), a próxima não herda a ordem
//   4. utils: chaves juntas, ids só com linha no carrinho, armazenamento limpo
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
import { idsDasOrdensNaVenda, ordensValidas, registrarOrdem } from "@/utils/ordensNoCarrinho";

const OS = "77777777-7777-4777-8777-777777777777";
const PECA = "11111111-1111-4111-8111-111111111111";

let cart: ReturnType<typeof useCart>;
function Harness() { cart = useCart(); return null; }
function montar() {
  let tree!: renderer.ReactTestRenderer;
  act(() => { tree = renderer.create(<Harness />); });
  return tree;
}
/** O mesmo que usePdvState.lancarOsNoCarrinho faz: registra e lança. */
function lancarOrdem() {
  act(() => {
    cart.registrarOrdemNoCarrinho(OS, [PECA, "os-" + OS + "-1"]);
    cart.addToCart({ id: PECA, name: "Pastilha de freio", price: 120 });
    cart.addToCart({ id: "os-" + OS + "-1", name: "Mão de obra", price: 200, unit: "srv" });
  });
}

beforeEach(() => { mockBodies.length = 0; });

test("1. a ordem lançada vai na venda; venda sem ordem não manda o campo", () => {
  const tree = montar();
  act(() => { cart.addToCart({ id: "avulso", name: "Aditivo", price: 30 }); });
  act(() => { cart.finalizeSale(); });
  expect(mockBodies[0].service_order_ids).toBeUndefined();
  act(() => { cart.newSale(); });

  lancarOrdem();
  act(() => { cart.finalizeSale(); });
  expect(mockBodies[1].service_order_ids).toEqual([OS]);
  tree.unmount();
});

test("2. tirou todas as linhas da ordem do carrinho: ela não vai", () => {
  const tree = montar();
  lancarOrdem();
  act(() => { cart.addToCart({ id: "avulso", name: "Aditivo", price: 30 }); });
  act(() => { cart.removeItem(PECA); });
  act(() => { cart.removeItem("os-" + OS + "-1"); });
  act(() => { cart.finalizeSale(); });
  expect(mockBodies[0].service_order_ids).toBeUndefined();
  tree.unmount();
});

test("3. depois da venda, a próxima não herda a ordem", () => {
  const tree = montar();
  lancarOrdem();
  act(() => { cart.finalizeSale(); });
  act(() => { cart.newSale(); });
  act(() => { cart.addToCart({ id: PECA, name: "Pastilha de freio", price: 120 }); });
  act(() => { cart.finalizeSale(); });
  expect(mockBodies[1].service_order_ids).toBeUndefined();
  tree.unmount();
});

test("4. utils", () => {
  const a = registrarOrdem({}, OS, ["x", "y", ""]);
  expect(registrarOrdem(a, OS, ["y", "z"])).toEqual({ [OS]: ["x", "y", "z"] });
  expect(registrarOrdem(a, "", ["k"])).toBe(a);
  expect(idsDasOrdensNaVenda({ [OS]: ["x"], outra: ["k"] }, [{ productId: "x" }])).toEqual([OS]);
  expect(idsDasOrdensNaVenda({ [OS]: ["x"] }, [{ productId: "z" }])).toBeUndefined();
  expect(idsDasOrdensNaVenda(null, [{ productId: "x" }])).toBeUndefined();
  expect(ordensValidas({ [OS]: ["x", 3, ""], vazia: [], ruim: "x" })).toEqual({ [OS]: ["x"] });
  expect(ordensValidas(null)).toEqual({});
  expect(ordensValidas(["x"])).toEqual({});
});
