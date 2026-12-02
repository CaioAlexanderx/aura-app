// Folha A4 da NFC-e: ação a mais ao lado da 2ª via/cupom. Só aparece em nota
// autorizada ou em contingência pendente; o cupom de 80 mm segue como era.
jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("expo-secure-store", () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: () => null, default: () => null }));
jest.mock("@/components/Icon", () => ({ Icon: () => null }));
jest.mock("@/components/QrCode", () => ({ QrCode: () => null }));
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn(), warning: jest.fn() } }));
const mockOpenPrintWindow = jest.fn();
jest.mock("@/services/printWindow", () => ({ openPrintWindow: (...a: any[]) => mockOpenPrintWindow(...a) }));
jest.mock("@/services/api", () => ({ BASE_URL: "http://api.test", request: jest.fn() }));
jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
jest.mock("@/stores/auth", () => ({
  useAuthStore: Object.assign(
    () => ({ company: { id: "loja-1", name: "Loja Centro" }, token: "t", isDemo: false, companyCount: 1 }),
    { getState: () => ({ token: "t" }) },
  ),
}));
const mockEmitNfce = jest.fn();
jest.mock("@/services/nfceApi", () => ({ nfceApi: { emit: (...a: any[]) => mockEmitNfce(...a), get: jest.fn(), getConfig: jest.fn() } }));

import React from "react";
import renderer, { act } from "react-test-renderer";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NfceActions } from "@/components/screens/pdv/NfceActions";
import { EmissionRow, podeFolhaA4 } from "@/components/screens/nfe/shared";

let tree: renderer.ReactTestRenderer;
async function render(el: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await act(async () => { tree = renderer.create(<QueryClientProvider client={qc}>{el}</QueryClientProvider>); });
  await act(async () => { await Promise.resolve(); });
}
afterEach(() => { act(() => { tree && tree.unmount(); }); });

const nota = (over: any = {}) => ({
  id: "n1", numero: 7, serie: 1, tipo: "nfce", chave_acesso: null, protocolo: null, status: "autorizada",
  customer_cpf: null, customer_name: null, total_nfce: 10, payment_method: "pix", xml_url: null, pdf_url: null,
  qr_code: null, url_consulta: null, authorized_at: "2026-06-10T13:00:00Z", cancelled_at: null,
  created_at: "2026-06-10T13:00:00Z", error_message: null, ...over,
});

describe("podeFolhaA4", () => {
  test("autorizada e contingência pendente sim; o resto não", () => {
    expect(podeFolhaA4(nota())).toBe(true);
    expect(podeFolhaA4(nota({ status: "processando", tp_emis: 9 }))).toBe(true);
    expect(podeFolhaA4(nota({ status: "processando" }))).toBe(false);
    expect(podeFolhaA4(nota({ status: "rejeitada" }))).toBe(false);
    expect(podeFolhaA4(nota({ status: "cancelada" }))).toBe(false);
    expect(podeFolhaA4(nota({ status: "erro" }))).toBe(false);
    expect(podeFolhaA4(nota({ tipo: "nfe" }))).toBe(false);
  });
});

describe("lista de notas: botão Folha A4", () => {
  const temBotao = () => tree.root.findAllByProps({ testID: "nfce-folha-a4" }).length > 0;
  const row = (e: any, a4 = true) =>
    <EmissionRow emission={e} onCancel={jest.fn()} onView={jest.fn()} onViewA4={a4 ? jest.fn() : undefined} />;

  test("aparece em NFC-e autorizada, ao lado da 2ª via", async () => {
    await render(row(nota()));
    expect(temBotao()).toBe(true);
    expect(JSON.stringify(tree.toJSON())).toContain("2ª via");
  });
  test("aparece em contingência pendente", async () => {
    await render(row(nota({ status: "processando", tp_emis: 9 })));
    expect(temBotao()).toBe(true);
  });
  test.each(["rejeitada", "cancelada", "erro", "processando"])("não aparece em nota %s", async (status) => {
    await render(row(nota({ status })));
    expect(temBotao()).toBe(false);
  });
  test("sem onViewA4 o botão não aparece (nada muda para quem não usa)", async () => {
    await render(row(nota(), false));
    expect(temBotao()).toBe(false);
  });
});

describe("tela de venda concluída: Folha A4 ao lado de Imprimir NFCe", () => {
  const ITENS = [{ product_id: "p1", product_name: "Camiseta", quantity: 1, unit_price: 100 }];
  beforeEach(() => {
    mockOpenPrintWindow.mockReset();
    mockOpenPrintWindow.mockResolvedValue("ok");
    mockEmitNfce.mockReset();
    mockEmitNfce.mockResolvedValue({ nfce: { id: "n1", numero: 1, status: "autorizada" }, tipo: "nfce" });
    (global as any).fetch = jest.fn(async () => ({ ok: true, text: async () => "<html/>" }));
  });
  async function urlDoClique(testIDOuTexto: string) {
    await render(<NfceActions companyId="loja-1" saleId="v1" items={ITENS} total={100} paymentMethod="pix" autoEmit />);
    const alvo = tree.root.findAll((n) => n.props && n.props.testID === testIDOuTexto && typeof n.props.onPress === "function")[0];
    await act(async () => { alvo!.props.onPress(); });
    const fetchContent = mockOpenPrintWindow.mock.calls[0][0];
    await fetchContent();
    return (global as any).fetch.mock.calls[0][0] as string;
  }

  test("Folha A4 pede ?formato=a4", async () => {
    expect(await urlDoClique("nfce-folha-a4")).toBe("http://api.test/companies/loja-1/nfce/n1/danfe-termica?formato=a4");
  });
  test("Imprimir NFCe segue pedindo o cupom, sem parâmetro", async () => {
    expect(await urlDoClique("nfce-imprimir")).toBe("http://api.test/companies/loja-1/nfce/n1/danfe-termica");
  });
});
