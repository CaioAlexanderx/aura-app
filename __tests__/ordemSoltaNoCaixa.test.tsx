/** @jest-environment jsdom */
// ============================================================
// 29/12/2026: cancelada a venda (ou devolvida, ou tirado o último item), a
// ordem de serviço volta a ser oferecida no Caixa sem recarregar a página.
// QueryClient de verdade: a faixa do cliente está montada e lê de novo.
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), info: jest.fn(), error: jest.fn() } }));
jest.mock("expo-router", () => ({ router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() } }));
jest.mock("@/stores/auth", () => {
  const estado = { company: { id: "loja-1" }, user: { id: "u-1" }, token: "t", isDemo: false };
  return { useAuthStore: Object.assign((sel?: any) => (sel ? sel(estado) : estado), { getState: () => estado }) };
});
jest.mock("@/components/screens/os/veiculo/AvisosDaPeca", () => ({ AvisosDaPeca: () => null }));

let mockSolta = false;
const mockSoltar = jest.fn(async () => { mockSolta = true; return { ok: true }; });
jest.mock("@/services/salesApi", () => ({ salesApi: { cancel: (...a: any[]) => (mockSoltar as any)(...a) } }));
jest.mock("@/services/api", () => ({
  salesApi: { cancel: (...a: any[]) => (mockSoltar as any)(...a) },
  transactionSaleApi: { getDetails: async () => ({ items: [] }), removeItem: (...a: any[]) => (mockSoltar as any)(...a) },
}));
const OCULOS = {
  id: "os-1", os_number: 41, status: "pronta", estimated_amount: 180, sale_id: null, lens: null, frame: null,
  open_installments: 0, total_installments: 0, deposit_sale_total: 180,
};
jest.mock("@/services/serviceOrdersApi", () => ({
  serviceOrdersApi: {
    oticaNoCaixa: async () => ({ orders: [{ ...OCULOS, open_amount: mockSolta ? 0 : 80, deposit_sale_id: mockSolta ? null : "venda-1", sem_venda: mockSolta }] }),
    list: async () => ({ orders: [{ id: "os-2", os_number: 42, status: "pronta", kind: "veiculo", estimated_amount: 180, sale_id: mockSolta ? null : "venda-1" }] }),
  },
  printOs: jest.fn(),
}));
jest.mock("@/services/creditApi", () => ({ printReceipt: jest.fn() }));

import { OculosDoClienteBox } from "@/components/screens/pdv/OculosDoClienteBox";
import { CarrosDoClienteBox } from "@/components/screens/pdv/CarrosDoClienteBox";
import { useCancelSale } from "@/hooks/useSales";
import { useTransactionSale } from "@/hooks/useTransactionSale";

const tem = (t: renderer.ReactTestRenderer, id: string) => t.root.findAll((n: any) => n.props?.testID === id).length > 0;
const esperar = () => act(async () => { for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0)); });

let cancelar: ReturnType<typeof useCancelSale>;
let financeiro: ReturnType<typeof useTransactionSale>;
function Acoes() { cancelar = useCancelSale(); financeiro = useTransactionSale("tx-1"); return null; }

test.each([
  ["cancelar em Vendas", () => cancelar.cancelSale({ saleId: "venda-1" })],
  ["tirar o item no Financeiro", () => financeiro.removeItem("item-1")],
])("%s: óculos e carro voltam a ser oferecidos", async (_n, desfazer) => {
  mockSolta = false;
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  let t!: renderer.ReactTestRenderer;
  await act(async () => {
    t = renderer.create(
      <QueryClientProvider client={qc}>
        <Acoes />
        <OculosDoClienteBox companyId="loja-1" customerId="cli-1" onLancarNoCarrinho={jest.fn()} />
        <CarrosDoClienteBox companyId="loja-1" customerId="cli-1" onLancarNoCarrinho={jest.fn()} />
      </QueryClientProvider>,
    );
  });
  await esperar();
  expect(tem(t, "oculos-receber-41")).toBe(true);
  expect(tem(t, "oculos-lancar-41")).toBe(false);
  expect(tem(t, "carro-lancar-42")).toBe(false);

  await act(async () => { await desfazer(); });
  await esperar();
  expect(tem(t, "oculos-lancar-41")).toBe(true);
  expect(tem(t, "oculos-receber-41")).toBe(false);
  expect(tem(t, "carro-lancar-42")).toBe(true);
  act(() => { t.unmount(); });
  qc.clear();
});
