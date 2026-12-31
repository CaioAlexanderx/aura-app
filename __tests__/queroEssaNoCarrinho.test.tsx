// "Quero essa" (31/12/2026): a reserva no carrinho e o reserva_id na venda (useCart de verdade).
import React from "react";
import renderer, { act } from "react-test-renderer";

jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: () => null, default: () => null }));
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn(), warning: jest.fn() } }));
jest.mock("@/stores/auth", () => ({ useAuthStore: () => ({ company: { id: "empresa-1" }, isDemo: false }) }));
jest.mock("@/services/api", () => ({ pdvApi: { createSale: jest.fn() } }));
const mockBodies: any[] = [];
let mockResposta: (cb: any) => void;
jest.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({ invalidateQueries: jest.fn() }),
  useMutation: () => ({ mutate: (body: any, cb: any) => { mockBodies.push(body); mockResposta(cb); } }),
}));

import { useCart } from "@/hooks/useCart";
import { toast } from "@/components/Toast";
import { RESERVA_JA_VENDIDA } from "@/utils/reservasNoCarrinho";

const aoVender = jest.fn();
let cart: ReturnType<typeof useCart>;
let tree: renderer.ReactTestRenderer;
function Harness() { cart = useCart(undefined, { aoVenderReservas: aoVender }); return null; }
const VESTIDO = { id: "p1", name: "Vestido", price: 100 };
const M = { id: "vM", label: "M", price: 100 };
const lancar = (rid: string) => act(() => { cart.addToCart(VESTIDO, M); cart.registrarReservaNoCarrinho(rid, "p1__vM"); });
const vender = () => act(() => { cart.finalizeSale(); });

beforeEach(() => {
  jest.clearAllMocks(); mockBodies.length = 0; window.localStorage.clear(); window.sessionStorage.clear();
  mockResposta = (cb) => cb?.onSuccess?.({ sale: { id: "venda-1", sale_number: 1 } });
  act(() => { tree = renderer.create(<Harness />); });
});
afterEach(() => act(() => tree.unmount()));

test("a venda leva a reserva; sem reserva o campo não vai", () => {
  lancar("r1"); vender();
  expect(mockBodies[0].reserva_id).toBe("r1");
  expect(aoVender).toHaveBeenCalledWith("venda-1", ["r1"]);
  expect(toast.warning).not.toHaveBeenCalled();
  act(() => { cart.newSale(); });
  act(() => { cart.addToCart(VESTIDO, M); }); vender();
  expect(mockBodies[1].reserva_id).toBeUndefined();
  expect(aoVender).toHaveBeenCalledTimes(1);
});

test("tirou a peça: a reserva sai junto, e pôr a mesma peça à mão não a traz de volta", () => {
  lancar("r1");
  act(() => { cart.addToCart({ id: "p2", name: "Blusa", price: 50 }); });
  act(() => { cart.removeItem("p1__vM"); });
  expect(cart.reservas).toEqual({});
  act(() => { cart.addToCart(VESTIDO, M); }); vender();
  expect(mockBodies[0].reserva_id).toBeUndefined();
});

test("duas reservas da mesma peça: uma vai na venda, as duas são avisadas a quem liga o resto", () => {
  lancar("r1"); lancar("r2"); vender();
  expect(mockBodies[0].reserva_id).toBe("r1");
  expect(aoVender).toHaveBeenCalledWith("venda-1", ["r1", "r2"]);
});

test("reserva_aviso não é erro: a venda está feita, com um aviso de uma linha", () => {
  mockResposta = (cb) => cb?.onSuccess?.({ sale: { id: "venda-1", sale_number: 1, reserva_aviso: "VENDA_SEM_A_PECA" } });
  lancar("r1"); vender();
  expect(toast.error).not.toHaveBeenCalled();
  expect(toast.warning).toHaveBeenCalledTimes(1);
  expect((toast.warning as jest.Mock).mock.calls[0][0]).toMatch(/^Venda feita\./);
  expect(cart.lastSale).toBeTruthy();
});

test("409 RESERVA_RESOLVIDA recusa: o carrinho fica e a próxima tentativa vai sem a reserva", () => {
  mockResposta = (cb) => cb?.onError?.({ status: 409, code: "RESERVA_RESOLVIDA", data: { code: "RESERVA_RESOLVIDA", error: "x" }, message: "x" });
  lancar("r1"); vender();
  expect(toast.error).toHaveBeenCalledWith(RESERVA_JA_VENDIDA);
  expect(cart.lastSale).toBeFalsy();
  expect(cart.cart).toHaveLength(1);
  expect(aoVender).toHaveBeenCalledWith(null, ["r1"]);
  mockResposta = (cb) => cb?.onSuccess?.({ sale: { id: "venda-2", sale_number: 2 } });
  vender();
  expect(mockBodies[1].reserva_id).toBeUndefined();
});
