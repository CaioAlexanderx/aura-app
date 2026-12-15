// ============================================================
// Folha › Comissões (14/12/2026): filtro de período (Semana, Quinzena, Mês,
// Mês anterior, Personalizado) manda ?from&to, e o card mostra a base
// separada (à vista / crediário recebido / trocas) e o selo de freelancer.
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const mockRequest = jest.fn();
jest.mock("expo-font", () => ({ loadAsync: jest.fn(), isLoaded: () => true, useFonts: () => [true, null] }));
jest.mock("expo-secure-store", () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() } }));
jest.mock("@/services/api", () => ({ request: (...a: any[]) => mockRequest(...a) }));
jest.mock("@/stores/auth", () => {
  const { create } = jest.requireActual("zustand");
  return { useAuthStore: create(() => ({ company: { id: "c1" }, user: { id: "u1" }, token: "t" })) };
});

import { TabComissoes } from "@/components/screens/folha/TabComissoes";
import { hojeSP, faixaDoPreset } from "@/utils/comissaoPeriodo";

const RESPOSTA = {
  employees: [{
    employee_id: "e1", employee_name: "Bia", role: "Vendedora", employment_type: "freelancer",
    commission_period: "semanal", commission_enabled: true, commission_rate: 10,
    total_revenue: 720, commission_base: 720, total_sales: 3, commission_amount: 72,
    breakdown: { a_vista: 170, a_vista_qtd: 2, crediario_vendido: 500, crediario_vendido_qtd: 1, crediario_recebido: 600, crediario_recebido_vendas: 3, trocas_ajuste: -50, trocas_qtd: 1 },
  }],
  totals: { commission_total: 72, employees_with_commission: 1, employees_total: 1, crediario_vendido_total: 500 },
};

async function montar() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  let r: any;
  await act(async () => {
    r = renderer.create(<QueryClientProvider client={qc}><TabComissoes /></QueryClientProvider>);
  });
  await act(async () => { await new Promise(res => setTimeout(res, 0)); });
  return r;
}

function textos(r: any): string {
  const out: string[] = [];
  (function walk(n: any) {
    if (n == null) return;
    if (typeof n === "string") { out.push(n); return; }
    if (Array.isArray(n)) { n.forEach(walk); return; }
    if (n.children) n.children.forEach(walk);
  })(r.toJSON());
  return out.join("");
}

beforeEach(() => { mockRequest.mockReset(); mockRequest.mockResolvedValue(RESPOSTA); });

test("abre no mês corrente e pede from/to", async () => {
  await montar();
  const mes = faixaDoPreset("mes", hojeSP())!;
  expect(mockRequest).toHaveBeenCalledWith("/companies/c1/employees/commission/summary?from=" + mes.from + "&to=" + mes.to);
});

test("Quinzena e Semana trocam o período pedido", async () => {
  const r = await montar();
  await act(async () => { r.root.findByProps({ testID: "comissao-preset-quinzena" }).props.onPress(); });
  const q = faixaDoPreset("quinzena", hojeSP())!;
  expect(mockRequest).toHaveBeenLastCalledWith("/companies/c1/employees/commission/summary?from=" + q.from + "&to=" + q.to);
  await act(async () => { r.root.findByProps({ testID: "comissao-preset-semana" }).props.onPress(); });
  const s = faixaDoPreset("semana", hojeSP())!;
  expect(mockRequest).toHaveBeenLastCalledWith("/companies/c1/employees/commission/summary?from=" + s.from + "&to=" + s.to);
});

test("Personalizado só consulta com as duas datas", async () => {
  const r = await montar();
  const antes = mockRequest.mock.calls.length;
  await act(async () => { r.root.findByProps({ testID: "comissao-preset-personalizado" }).props.onPress(); });
  expect(mockRequest.mock.calls.length).toBe(antes);
  expect(textos(r)).toContain("Escolha a data inicial e a final");
});

test("card mostra base separada, crediário a receber e selo de freelancer", async () => {
  const r = await montar();
  const t = textos(r);
  expect(t).toContain("Freelancer");
  expect(t).toContain("Recebido do crediário no período");
  expect(t).toContain("Ajuste de trocas");
  expect(t).toMatch(/Vendeu R\$ 500,00 no crediário/);
  expect(t).toMatch(/R\$ 72,00/);
});
