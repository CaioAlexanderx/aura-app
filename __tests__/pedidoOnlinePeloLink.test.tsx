// ============================================================
// Loja online › Pedidos: o endereço abre aquele pedido (pv-03, 29/12/2026)
//
//   1. com order_id a folha abre e avisa a tela, que limpa o endereço;
//   2. o endereço limpo não fecha a folha, e o mesmo link abre de novo;
//   3. pedido que não existe mais: aviso, e a fila fica.
// ============================================================
import React from "react";
import { configure, render } from "@testing-library/react-native";

let mockDetalhe: any = {};
const mockUsar = jest.fn();
const mockErro = jest.fn();
// A folha é um Modal; o renderer de teste não monta o portal dele.
jest.mock("react-native", () => {
  const rn = jest.requireActual("react-native");
  return new Proxy(rn, { get: (alvo: any, k: string) => (k === "Modal" ? ({ visible, children }: any) => (visible ? children : null) : alvo[k]) });
});
jest.mock("@/components/Icon", () => ({ Icon: () => null }));
jest.mock("@/components/Toast", () => ({ toast: { error: (...a: any[]) => mockErro(...a), success: jest.fn(), info: jest.fn() } }));
jest.mock("@/hooks/useDigitalOrders", () => ({
  useDigitalOrders: () => ({ orders: [], counts: {}, kpi: {}, isLoading: false, isFetching: false, refetch: jest.fn(), filaComAceite: false }),
  useDigitalOrderDetail: (id: string | null) => { mockUsar(id); return id ? mockDetalhe : {}; },
}));

import { TabPedidos } from "@/components/screens/canal/TabPedidos";

configure({ hostComponentNames: { text: "div", textInput: "input", image: "img", switch: "input", scrollView: "div", modal: "div" } } as any);
const ultimo = () => mockUsar.mock.calls[mockUsar.mock.calls.length - 1][0];
beforeEach(() => { jest.clearAllMocks(); mockDetalhe = {}; });

test("abre o pedido do endereço, avisa, e o mesmo link abre de novo", () => {
  const onAberto = jest.fn();
  const { rerender } = render(<TabPedidos companyId="c1" orderIdInicial="o1" onAberto={onAberto} />);
  expect(ultimo()).toBe("o1");
  expect(onAberto).toHaveBeenCalledTimes(1);
  rerender(<TabPedidos companyId="c1" onAberto={onAberto} />);
  expect(ultimo()).toBe("o1");
  rerender(<TabPedidos companyId="c1" orderIdInicial="o1" onAberto={onAberto} />);
  expect(onAberto).toHaveBeenCalledTimes(2);
});

test("pedido que não existe: avisa e fecha", () => {
  mockDetalhe = { isError: true };
  render(<TabPedidos companyId="c1" orderIdInicial="sumiu" />);
  expect(mockErro).toHaveBeenCalledWith("Não deu para abrir o pedido");
  expect(ultimo()).toBeNull();
});
