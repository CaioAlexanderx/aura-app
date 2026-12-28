// "Precisa de você", no Painel, leva a /nfe?nota=<id> (28/12/2026): a lista
// abre nas pendentes, com o NCM daquela nota aberto. Dados fictícios.
jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("expo-secure-store", () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: () => null, default: () => null }));
jest.mock("@/components/Icon", () => ({ Icon: () => null }));
jest.mock("@/components/QrCode", () => ({ QrCode: () => null }));
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn(), warning: jest.fn() } }));
let mockParams: any = {};
const mockSetParams = jest.fn();
jest.mock("expo-router", () => ({ router: { push: jest.fn(), setParams: (...a: any[]) => mockSetParams(...a) }, useLocalSearchParams: () => mockParams }));
jest.mock("@/stores/auth", () => {
  const estado = { company: { id: "loja-1" }, user: { id: "u-1" }, token: "t", isDemo: false };
  return { useAuthStore: Object.assign((sel?: any) => (typeof sel === "function" ? sel(estado) : estado), { getState: () => estado }) };
});
const mockList = jest.fn();
jest.mock("@/services/nfceApi", () => ({ nfceApi: { list: (...a: any[]) => mockList(...a), get: jest.fn(), cancel: jest.fn() } }));
jest.mock("@/components/RequireCompanyScope", () => ({ RequireCompanyScope: ({ children }: any) => children }));
jest.mock("@/components/ScreenHero", () => ({ ScreenHero: () => null, ScreenTabs: () => null }));
jest.mock("@/components/screens/nfe/TabCertificado", () => ({ TabCertificado: () => null, useFiscalCertificate: () => ({ data: null }) }));
jest.mock("@/components/screens/nfe/AbaEmitirNfse", () => ({ AbaEmitirNfse: () => null }));
jest.mock("@/components/screens/nfe/EmitNfceForm", () => ({ EmitNfceForm: () => null }));
jest.mock("@/components/screens/nfe/TabConfig", () => ({ RegimeFiscal: () => null }));
jest.mock("@/hooks/useNfseConfig", () => ({ useNfseConfig: () => ({ config: { data: null } }) }));
jest.mock("@/hooks/usePdvSettings", () => ({ usePdvSettings: () => ({ settings: {} }) }));
jest.mock("@/hooks/useCompanyProfile", () => ({ useCompanyProfile: () => ({ profile: null }) }));
jest.mock("@/components/nfe55/NotaPendente", () => ({ NotaPendente: "BlocoDoNcm" }));

import React from "react";
import renderer, { act } from "react-test-renderer";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import NfeScreen from "@/app/(tabs)/nfe";

let tree: renderer.ReactTestRenderer;
async function render() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await act(async () => { tree = renderer.create(<QueryClientProvider client={qc}><NfeScreen /></QueryClientProvider>); });
  await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
}
afterEach(() => { act(() => { tree && tree.unmount(); }); });
const blocos = () => tree.root.findAll((n: any) => n.type === "BlocoDoNcm").map((n) => n.props.nfceId);
const nota = (id: string, status: string) => ({ id, numero: 1, serie: 1, tipo: "nfce", status, total_nfce: 10, created_at: "2026-12-01T12:00:00Z" });

beforeEach(() => { mockSetParams.mockReset(); mockList.mockResolvedValue({ emissions: [nota("n1", "pendente"), nota("n2", "pendente"), nota("n3", "autorizada")], stats: null }); });

test("abre o NCM daquela nota e limpa o endereço", async () => {
  mockParams = { nota: "n2" };
  await render();
  expect(blocos()).toEqual(["n2"]);
  await act(async () => { await new Promise((r) => setTimeout(r, 600)); });
  expect(mockSetParams).toHaveBeenCalledWith({ nota: undefined });
  expect(blocos()).toEqual(["n2"]);
});

test("sem o parâmetro (ou com o que sobra dele), nada abre sozinho", async () => {
  for (const p of [{}, { nota: "undefined" }, { nota: "" }]) {
    mockParams = p;
    await render();
    expect(blocos()).toEqual([]);
    act(() => tree.unmount());
  }
});
