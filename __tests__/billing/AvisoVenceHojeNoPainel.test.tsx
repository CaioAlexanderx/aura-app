// ============================================================
// "Sua mensalidade vence hoje" no Painel (08/12/2026)
//
// Prova que:
//  - vence hoje (PENDING, Pix/boleto) → a faixa, com valor e o botão que abre a cobrança
//  - vence amanhã, OVERDUE ou no cartão → nada
//  - staff, demo, quem não é dono, teste ativo, consolidado e faixa de atraso → nada
//  - next_billing_date diferente de hoje → nem consulta as cobranças (Asaas)
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: () => null, default: () => null }));
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() } }));
var mockAuth: any = {};
jest.mock("@/stores/auth", () => {
  const useAuthStore: any = (sel?: any) => (typeof sel === "function" ? sel(mockAuth) : mockAuth);
  useAuthStore.getState = () => mockAuth;
  return { useAuthStore };
});
var mockBilling: any = { status: jest.fn(), invoices: jest.fn() };
jest.mock("@/services/api", () => ({ get billingApi() { return mockBilling; } }));

import {
  AvisoVenceHojeNoPainel, podeVerVenceHoje, precisaBuscarCobrancas, faturaQueVenceHoje, TITULO_VENCE_HOJE,
} from "@/components/billing/AvisoVenceHojeNoPainel";
import { estadoDaLoja } from "@/utils/muroDeAssinatura";

const HOJE = "2026-12-08";
const URL = "https://asaas.test/i/pay_9";
const cobranca = (over: any = {}) => ({ id: "pay_9", value: 169, status: "PENDING", due_date: HOJE, payment_date: null, billing_type: "PIX", invoice_url: URL, bank_slip_url: null, ...over });

function lojaEmDia(over: any = {}) {
  return {
    company: { id: "emp-1", billing_status: "active", member_role: "owner", vertical_active: null },
    user: { email_verified: true }, trialActive: false, isDemo: false, isStaff: false, consolidatedView: false, ...over,
  };
}

const espera = () => act(async () => { await new Promise((r) => setTimeout(r, 15)); });
async function montar() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  let tree!: renderer.ReactTestRenderer;
  await act(async () => {
    tree = renderer.create(<QueryClientProvider client={qc}><AvisoVenceHojeNoPainel hoje={HOJE} /></QueryClientProvider>);
  });
  await espera(); await espera(); await espera();
  return tree;
}
const byTestId = (tree: renderer.ReactTestRenderer, id: string) => tree.root.findAllByProps({ testID: id }, { deep: false });
function flattenText(node: any): string {
  if (node == null || node === false) return "";
  if (typeof node === "string") return node;
  if (Array.isArray(node)) return node.map(flattenText).join("");
  return flattenText(node.children);
}

beforeEach(() => {
  jest.clearAllMocks();
  mockAuth = lojaEmDia();
  mockBilling.status.mockResolvedValue({ billing_status: "active", next_billing_date: HOJE });
  mockBilling.invoices.mockResolvedValue({ total: 1, invoices: [cobranca()] });
});

describe("faixa no Painel", () => {
  test("vence hoje: título, valor e o botão que abre a cobrança", async () => {
    const abrir = jest.fn();
    const antes = window.open;
    (window as any).open = abrir;
    const tree = await montar();
    expect(byTestId(tree, "painel-aviso-vence-hoje")).toHaveLength(1);
    const t = flattenText(tree.toJSON());
    expect(t).toContain(TITULO_VENCE_HOJE);
    expect(t).toContain("R$ 169,00. Pague até o fim do dia para seguir tudo normal.");
    expect(t).toContain("Pagar mensalidade");
    act(() => { byTestId(tree, "painel-aviso-vence-hoje-pagar")[0].props.onPress(); });
    expect(abrir).toHaveBeenCalledWith(URL, "_blank");
    (window as any).open = antes;
    tree.unmount();
  });

  test("vence amanhã: nada", async () => {
    mockBilling.invoices.mockResolvedValue({ total: 1, invoices: [cobranca({ due_date: "2026-12-09" })] });
    const tree = await montar();
    expect(tree.toJSON()).toBeNull();
    tree.unmount();
  });

  test("OVERDUE: nada (é a faixa de atraso que fala)", async () => {
    mockBilling.invoices.mockResolvedValue({ total: 1, invoices: [cobranca({ status: "OVERDUE" })] });
    const tree = await montar();
    expect(tree.toJSON()).toBeNull();
    tree.unmount();
  });

  test("next_billing_date não é hoje: nem consulta as cobranças", async () => {
    mockBilling.status.mockResolvedValue({ billing_status: "active", next_billing_date: "2027-01-08" });
    const tree = await montar();
    expect(tree.toJSON()).toBeNull();
    expect(mockBilling.status).toHaveBeenCalledWith("emp-1");
    expect(mockBilling.invoices).not.toHaveBeenCalled();
    tree.unmount();
  });

  test.each([
    ["staff", { isStaff: true }],
    ["demo", { isDemo: true }],
    ["quem não é dono", { company: { id: "emp-1", billing_status: "active", member_role: "member" } }],
    ["teste ativo", { trialActive: true }],
    ["consolidado", { consolidatedView: true }],
    ["e-mail não verificado", { user: { email_verified: false } }],
  ])("%s: nada, e nem consulta o backend", async (_nome, over) => {
    mockAuth = lojaEmDia(over);
    const tree = await montar();
    expect(tree.toJSON()).toBeNull();
    expect(mockBilling.status).not.toHaveBeenCalled();
    expect(mockBilling.invoices).not.toHaveBeenCalled();
    tree.unmount();
  });

  test("erro no status: nada", async () => {
    mockBilling.status.mockRejectedValue(new Error("fora"));
    const tree = await montar();
    expect(tree.toJSON()).toBeNull();
    tree.unmount();
  });
});

describe("regras (puras)", () => {
  const estado = (over: any = {}) => {
    const a = lojaEmDia(over);
    return estadoDaLoja({ company: a.company, user: a.user, trialActive: a.trialActive, isDemo: a.isDemo, isStaff: a.isStaff });
  };

  test("podeVerVenceHoje: dono em dia; com a faixa de atraso, não (uma faixa só)", () => {
    expect(podeVerVenceHoje(estado(), false)).toBe(true);
    expect(podeVerVenceHoje(estado(), true)).toBe(false);
    const emAtraso = estado({ company: { id: "emp-1", billing_status: "overdue", member_role: "owner", billing_pause_screens_on: "2026-12-14" } });
    expect(podeVerVenceHoje({ ...emAtraso, hoje: HOJE }, false)).toBe(false);
    expect(podeVerVenceHoje(estado({ company: { id: "emp-1", billing_status: "inactive" } }), false)).toBe(false);
    expect(podeVerVenceHoje(estado({ company: { id: "emp-1", billing_status: "active", vertical_active: "karate_dojo" } }), false)).toBe(false);
  });

  test("precisaBuscarCobrancas: só ativa e com a próxima cobrança hoje", () => {
    expect(precisaBuscarCobrancas({ billing_status: "active", next_billing_date: HOJE }, HOJE)).toBe(true);
    expect(precisaBuscarCobrancas({ billing_status: "active", next_billing_date: HOJE + "T03:00:00.000Z" }, HOJE)).toBe(true);
    expect(precisaBuscarCobrancas({ billing_status: "active", next_billing_date: "2026-12-09" }, HOJE)).toBe(false);
    expect(precisaBuscarCobrancas({ billing_status: "overdue", next_billing_date: HOJE }, HOJE)).toBe(false);
    expect(precisaBuscarCobrancas({ billing_status: "active", next_billing_date: null }, HOJE)).toBe(false);
    expect(precisaBuscarCobrancas(null, HOJE)).toBe(false);
  });

  test("faturaQueVenceHoje: PENDING de hoje; cartão fica de fora", () => {
    expect(faturaQueVenceHoje([cobranca() as any], HOJE)?.id).toBe("pay_9");
    expect(faturaQueVenceHoje([cobranca({ billing_type: "CREDIT_CARD" }) as any], HOJE)).toBeNull();
    expect(faturaQueVenceHoje([cobranca({ due_date: "2026-12-09" }) as any], HOJE)).toBeNull();
    expect(faturaQueVenceHoje([cobranca({ status: "OVERDUE" }) as any], HOJE)).toBeNull();
    expect(faturaQueVenceHoje([], HOJE)).toBeNull();
  });
});
