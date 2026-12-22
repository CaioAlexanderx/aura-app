// 21/12/2026 (F1-2 parte C): a configuração da nota oferece MEI e grava
// "mei" (o valor do banco, companies.tax_regime). Dados fictícios.
jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("expo-secure-store", () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));
jest.mock("@/components/Icon", () => ({ Icon: () => null }));
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn(), warning: jest.fn() } }));
jest.mock("@/stores/auth", () => {
  const estado = { company: { id: "loja-1" }, user: { id: "u-1" }, token: "t", isDemo: false };
  return { useAuthStore: Object.assign((sel?: any) => (typeof sel === "function" ? sel(estado) : estado), { getState: () => estado }) };
});
jest.mock("@/services/api", () => ({ nfeApi: { setup: jest.fn(), uploadCertificate: jest.fn() } }));
const mockGetConfig = jest.fn();
const mockSaveConfig = jest.fn();
jest.mock("@/services/nfceApi", () => ({
  nfceApi: { getConfig: (...a: any[]) => mockGetConfig(...a), saveConfig: (...a: any[]) => mockSaveConfig(...a) },
}));

import React from "react";
import renderer, { act } from "react-test-renderer";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RegimeFiscal } from "@/components/screens/nfe/TabConfig";

let tree: renderer.ReactTestRenderer;
async function render() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await act(async () => { tree = renderer.create(<QueryClientProvider client={qc}><RegimeFiscal companyId="loja-1" /></QueryClientProvider>); });
  await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
}
afterEach(() => { act(() => { tree && tree.unmount(); }); jest.clearAllMocks(); });
const porTestID = (id: string) => tree.root.findAll((n) => n.props && n.props.testID === id && typeof n.props.onPress === "function")[0];
const textos = () => tree.root.findAll((n) => typeof n.props?.children === "string").map((n) => n.props.children as string);

test("a lista de regimes tem MEI e escolher MEI salva \"mei\"", async () => {
  mockGetConfig.mockResolvedValue({ config: null, regime: "simples", instrucoes: { nfce: "", nfe: "", dica: "" } });
  mockSaveConfig.mockResolvedValue({ regime: "mei" });
  await render();
  await act(async () => { porTestID("nfe-config-regime-abrir").props.onPress(); });
  const mei = porTestID("nfe-config-regime-mei");
  expect(mei).toBeTruthy();
  expect(textos()).toContain("MEI");
  await act(async () => { mei.props.onPress(); });
  await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
  expect(mockSaveConfig).toHaveBeenCalledWith("loja-1", { regime: "mei" });
});

test("loja MEI: a frase mostra MEI", async () => {
  mockGetConfig.mockResolvedValue({ config: null, regime: "mei", instrucoes: { nfce: "", nfe: "", dica: "" } });
  await render();
  expect(textos()).toContain("MEI");
  expect(textos()).not.toContain("Simples Nacional");
});
