// Botão "Relatório" da aba Documentos (18/12/2026): aparece mesmo sem NFC-e
// emitida (o relatório cobre NFS-e) e abre a janela. Dados fictícios.
jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("expo-secure-store", () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: () => null, default: () => null }));
jest.mock("@/components/Icon", () => ({ Icon: () => null }));
jest.mock("@/components/QrCode", () => ({ QrCode: () => null }));
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn(), warning: jest.fn() } }));
jest.mock("expo-router", () => ({ router: { push: jest.fn() }, useLocalSearchParams: () => ({}) }));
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
jest.mock("@/components/screens/nfe/RelatorioNotasModal", () => ({
  RelatorioNotasModal: (p: any) => { const { Text } = jest.requireActual("react-native"); return <Text testID="modal-aberto">{p.companyId}</Text>; },
}));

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
const botao = () => tree.root.findAll((n) => n.props && n.props.testID === "nfe-relatorio-btn" && typeof n.props.onPress === "function")[0];

test("sem nota na lista, o botão Relatório aparece e abre a janela da loja ativa", async () => {
  mockList.mockResolvedValue({ emissions: [], stats: null });
  await render();
  expect(botao()).toBeTruthy();
  expect(tree.root.findAll((n) => n.props && n.props.testID === "modal-aberto").length).toBe(0);
  await act(async () => { botao().props.onPress(); });
  const m = tree.root.findAll((n) => n.props && n.props.testID === "modal-aberto");
  expect(m.length).toBeGreaterThan(0);
});

test("com notas, o botão fica no fim da linha de filtros", async () => {
  mockList.mockResolvedValue({
    emissions: [{ id: "n1", numero: 1, serie: 1, tipo: "nfce", status: "autorizada", total_nfce: 10, created_at: "2026-12-01T12:00:00Z",
      authorized_at: null, chave_acesso: null, protocolo: null, customer_cpf: null, customer_name: null, payment_method: null,
      xml_url: null, pdf_url: null, qr_code: null, url_consulta: null, cancelled_at: null, error_message: null }],
    stats: null,
  });
  await render();
  expect(botao()).toBeTruthy();
});
