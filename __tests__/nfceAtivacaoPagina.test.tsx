// F1-8 — a página de Notas fiscais com o "Pronto para emitir?": ?tab=nfce
// abre na aba certa; a demonstração e o servidor sem a rota ficam como eram;
// com todas as empresas selecionadas aparece a prontidão de cada uma.
const mockEstado: any = {};
let mockParams: any = {};
const mockRequest = jest.fn();
jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("expo-secure-store", () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: () => null, default: () => null }));
jest.mock("@/components/Icon", () => ({ Icon: () => null }));
jest.mock("@/components/QrCode", () => ({ QrCode: () => null }));
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn(), warning: jest.fn() } }));
jest.mock("expo-router", () => ({ router: { push: jest.fn() }, useRouter: () => ({ push: jest.fn() }), useLocalSearchParams: () => mockParams }));
jest.mock("@/stores/auth", () => {
  return { useAuthStore: Object.assign((sel?: any) => (typeof sel === "function" ? sel(mockEstado) : mockEstado), { getState: () => mockEstado }) };
});
const mockList = jest.fn();
jest.mock("@/services/nfceApi", () => ({ nfceApi: { list: (...a: any[]) => mockList(...a), get: jest.fn(), cancel: jest.fn() } }));
jest.mock("@/components/ScreenHero", () => ({ ScreenHero: () => null, ScreenTabs: () => null }));
jest.mock("@/components/CompanyPickerModal", () => ({ CompanyPickerModal: () => null, getRememberedCompanyId: () => null })); // usa portal
jest.mock("@/components/screens/nfe/TabCertificado", () => ({ TabCertificado: () => null, useFiscalCertificate: () => ({ data: null }) }));
jest.mock("@/components/screens/nfe/AbaEmitirNfse", () => ({ AbaEmitirNfse: () => null }));
jest.mock("@/components/screens/nfe/EmitNfceForm", () => ({ EmitNfceForm: () => { const { Text } = jest.requireActual("react-native"); return <Text testID="form-avulsa">avulsa</Text>; } }));
jest.mock("@/components/screens/nfe/TabConfig", () => ({ RegimeFiscal: () => null }));
jest.mock("@/hooks/useNfseConfig", () => ({ useNfseConfig: () => ({ config: { data: null } }) }));
jest.mock("@/hooks/usePdvSettings", () => ({ usePdvSettings: () => ({ settings: {} }) }));
jest.mock("@/hooks/useCompanyProfile", () => ({ useCompanyProfile: () => ({ profile: null }) }));
jest.mock("@/components/screens/nfe/RelatorioNotasModal", () => ({ RelatorioNotasModal: () => null }));
jest.mock("@/services/api", () => ({ request: (...a: any[]) => mockRequest(...a) }));

import React from "react";
import renderer, { act } from "react-test-renderer";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import NfeScreen from "@/app/(tabs)/nfe";


let tree: renderer.ReactTestRenderer;
async function render() {
  const qc = new QueryClient({ defaultOptions: { queries: { retryDelay: 0, gcTime: 0 } } });
  await act(async () => { tree = renderer.create(<QueryClientProvider client={qc}><NfeScreen /></QueryClientProvider>); });
  for (let i = 0; i < 4; i++) await act(async () => { await new Promise((r) => setTimeout(r, 10)); });
}
const tem = (id: string) => tree.root.findAll((n) => n.props && n.props.testID === id).length > 0;
const rotasDeAtivacao = () => mockRequest.mock.calls.filter((c) => String(c[0]).includes("/nfce/ativacao"));
const CHAVES = ["cnpj", "certificado", "ie", "endereco", "csc", "numeracao", "teste"];
const emPreparo = {
  empresa: { id: "loja-1", nome: "Loja", cnpj: "11222333000181", uf: "SP", estado: "São Paulo", mei: true }, situacao: "em_preparo", caminho: "propria",
  itens: CHAVES.map((chave, i) => ({ chave, pronto: i === 0, bloqueado: chave === "teste", motivo: i === 0 ? null : "falta" })),
  prontos: 1, total: 7, dados: {}, certificado: null, csc: null, producao_liberada: false, numeracao: null, teste: null, pede_teste_novo: false,
  ambiente: null, emissao_automatica: false, ativada_em: null, pedido: null,
};
beforeEach(() => {
  mockRequest.mockReset(); mockList.mockResolvedValue({ emissions: [], stats: null });
  for (const k of Object.keys(mockEstado)) delete mockEstado[k];
  Object.assign(mockEstado, { company: { id: "loja-1", name: "Loja" }, user: { id: "u-1" }, token: "t", isDemo: false, consolidatedView: false, availableCompanies: [{ id: "loja-1", name: "Loja" }], switchCompany: jest.fn() });
  mockParams = { tab: "nfce" };
});
afterEach(() => { act(() => { tree && tree.unmount(); }); });

test("?tab=nfce abre no Pronto para emitir, com a avulsa travada", async () => {
  mockRequest.mockResolvedValue(emPreparo);
  await render();
  expect(tem("nfce-cartao-pronto")).toBe(true);
  expect(tem("form-avulsa")).toBe(false);
});

test("servidor sem a rota: a aba de sempre", async () => {
  mockRequest.mockRejectedValue(Object.assign(new Error("x"), { status: 404 }));
  await render();
  expect(tem("form-avulsa")).toBe(true);
  expect(tem("nfce-cartao-pronto")).toBe(false);
});

test("demonstração: a aba de sempre, sem perguntar nada ao servidor", async () => {
  mockEstado.isDemo = true;
  await render();
  expect(tem("form-avulsa")).toBe(true);
  expect(rotasDeAtivacao()).toHaveLength(0);
});

test("todas as empresas: a prontidão de cada uma abaixo do recado", async () => {
  mockRequest.mockResolvedValue(emPreparo);
  Object.assign(mockEstado, { consolidatedView: true, availableCompanies: [{ id: "loja-1", name: "Matriz" }, { id: "loja-2", name: "Filial" }] });
  await render();
  expect(tem("nfce-empresas")).toBe(true);
  expect(tem("nfce-empresa-loja-2")).toBe(true);
  expect(tem("form-avulsa")).toBe(false);
});
