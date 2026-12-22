// Excluir pela lista do Financeiro: o aviso de sucesso só depois da resposta.
// Antes ele saía junto com a recusa do servidor (venda com vale-presente, 409).
import React from "react";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const mockDelete = jest.fn();
const mockToast = { success: jest.fn(), error: jest.fn() };
jest.mock("@/components/Toast", () => ({ toast: { success: (m: string) => mockToast.success(m), error: (m: string) => mockToast.error(m), info: jest.fn() } }));
jest.mock("@/services/api", () => ({
  companiesApi: {
    transactions: jest.fn(async () => ({ transactions: [], summary: {} })),
    deleteTransaction: (...a: any[]) => mockDelete(...a),
  },
}));
jest.mock("@/services/meAggregates", () => ({ meAggregatesApi: {} }));
jest.mock("@/stores/auth", () => {
  const estado = { company: { id: "loja-1" }, token: "t", isDemo: false, consolidatedView: false, companies: [] };
  return { useAuthStore: (sel?: any) => (sel ? sel(estado) : estado) };
});

import { useTransactionsApi } from "@/hooks/useTransactions";

function montar() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const casca = ({ children }: any) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
  return renderHook(() => useTransactionsApi("month" as any), { wrapper: casca });
}
beforeEach(() => { mockDelete.mockReset(); mockToast.success.mockReset(); mockToast.error.mockReset(); });

it("recusa do servidor: só a frase dele, sem aviso de excluído", async () => {
  const frase = "Esta venda tem vale-presente, então os produtos, a forma de pagamento e o cliente ficam como estão.";
  mockDelete.mockRejectedValue(new Error(frase));
  const { result } = montar();
  act(() => { result.current.deleteTransaction("tx-1"); });
  await waitFor(() => expect(mockToast.error).toHaveBeenCalledWith(frase));
  expect(mockToast.success).not.toHaveBeenCalled();
});

it("excluiu: avisa depois da resposta", async () => {
  let responder: (v: any) => void = () => {};
  mockDelete.mockReturnValue(new Promise((r) => { responder = r; }));
  const { result } = montar();
  act(() => { result.current.deleteTransaction("tx-1"); });
  await waitFor(() => expect(mockDelete).toHaveBeenCalledWith("loja-1", "tx-1"));
  expect(mockToast.success).not.toHaveBeenCalled();
  await act(async () => { responder({}); });
  await waitFor(() => expect(mockToast.success).toHaveBeenCalledWith("Lançamento excluído"));
  expect(mockToast.error).not.toHaveBeenCalled();
});
