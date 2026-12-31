// ============================================================
// Vendas › Ranking em "Todas as lojas" (31/12/2026): lê o ranking somado e mostra
// a loja embaixo do nome. Numa loja só, continua como era.
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

let mockEstado: any;
const mockRequest = jest.fn();
jest.mock("@/services/api", () => ({ request: (...a: any[]) => mockRequest(...a) }));
jest.mock("@/stores/auth", () => ({ useAuthStore: () => mockEstado }));
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("@/components/EmptyState", () => ({ EmptyState: "EmptyState" }));
jest.mock("@/components/ListSkeleton", () => ({ ListSkeleton: "ListSkeleton" }));
jest.mock("@/components/inputs/DateInput", () => ({ DateInput: "DateInput" }));

import { SalesRanking } from "@/components/screens/vendas/SalesRanking";

const pessoa = (over: any) => ({
  position: 1, id: "e1", full_name: "Bia", job_role: "Gerente", total_sales: 3, total_revenue: 180, avg_ticket: 60,
  trend_pct: 0, share_pct: 100, is_top: true, medal: "gold", ...over,
});
const resposta = (ranking: any[]) => ({
  period: { start: "", end: "", label: "month" }, total_revenue: 180, total_sales: 3, total_employees: ranking.length,
  ranking, unassigned: null, employee_of_month: ranking[0],
});

let arvore: any;
async function montar() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await act(async () => { arvore = renderer.create(<QueryClientProvider client={qc}><SalesRanking /></QueryClientProvider>); });
  await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
  return JSON.stringify(arvore.toJSON());
}
beforeEach(() => mockRequest.mockReset());
afterEach(() => act(() => { arvore?.unmount(); }));

test("todas as lojas: uma leitura só, somada, com as lojas embaixo do nome", async () => {
  mockEstado = { company: null, consolidatedView: true };
  mockRequest.mockResolvedValue(resposta([pessoa({ lojas: ["Centro", "Norte"] })]));
  const tela = await montar();
  expect(mockRequest.mock.calls).toEqual([["/me/employees/ranking?period=month"]]);
  expect(tela).toContain("Centro · Norte");
  expect(tela).not.toContain("Gerente");
});

test("todas as lojas com uma loja lembrada: continua lendo a soma", async () => {
  mockEstado = { company: { id: "c1" }, consolidatedView: true };
  mockRequest.mockResolvedValue(resposta([pessoa({ lojas: ["Norte"] })]));
  await montar();
  expect(mockRequest).toHaveBeenCalledWith("/me/employees/ranking?period=month");
});

test("uma loja: o endereço e o cargo de sempre", async () => {
  mockEstado = { company: { id: "c1" }, consolidatedView: false };
  mockRequest.mockResolvedValue(resposta([pessoa({})]));
  const tela = await montar();
  expect(mockRequest.mock.calls).toEqual([["/companies/c1/employees/ranking?period=month"]]);
  expect(tela).toContain("Gerente");
});

test("sem loja e sem a soma: não pergunta nada", async () => {
  mockEstado = { company: null, consolidatedView: false };
  await montar();
  expect(mockRequest).not.toHaveBeenCalled();
});
