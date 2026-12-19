// ============================================================
// NFC-e: unit e nota_fiscal só na linha avulsa (19/12/2026, revisão do app#1592)
//
// A mão de obra da OS do carro entra no carrinho sem produto do catálogo
// (chave "os-<id>-<n>") e vai no corpo com unit 'srv' e nota_fiscal 'nfse'
// para o servidor tirá-la da NFC-e. Produto do catálogo NUNCA leva esses
// campos: o servidor usa o cadastro, e um unit 'srv' do corpo iria para
// uCom/uTrib de uma nota real.
// ============================================================
jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("expo-secure-store", () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: () => null, default: () => null }));
jest.mock("@/components/Icon", () => ({ Icon: () => null }));
jest.mock("@/components/QrCode", () => ({ QrCode: () => null }));
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn(), warning: jest.fn() } }));
jest.mock("@/services/printWindow", () => ({ openPrintWindow: jest.fn() }));
jest.mock("@/services/api", () => ({ BASE_URL: "http://api.test", request: jest.fn() }));
jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
jest.mock("@/stores/auth", () => ({
  useAuthStore: () => ({ company: { id: "loja-1", name: "Loja Centro" }, token: "t", isDemo: false, companyCount: 1 }),
}));
const mockEmitNfce = jest.fn();
jest.mock("@/services/nfceApi", () => ({ nfceApi: { emit: (...a: any[]) => mockEmitNfce(...a), get: jest.fn(), getConfig: jest.fn() } }));

import React from "react";
import renderer, { act } from "react-test-renderer";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NfceActions } from "@/components/screens/pdv/NfceActions";

let tree: renderer.ReactTestRenderer;
async function render(el: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await act(async () => { tree = renderer.create(<QueryClientProvider client={qc}>{el}</QueryClientProvider>); });
  await act(async () => { await Promise.resolve(); });
}

beforeEach(() => {
  mockEmitNfce.mockReset();
  mockEmitNfce.mockResolvedValue({ nfce: { id: "n1", numero: 1, status: "autorizada", pdf_url: "x" }, tipo: "nfce", pdf_url: "x" });
});
afterEach(() => { act(() => { tree && tree.unmount(); }); });

import { camposFiscaisDaLinhaAvulsa, ehProdutoDoCatalogo } from "@/utils/linhaAvulsaNaNota";

const UUID = "3f2a9c1e-5b7d-4e2a-9c1f-0a1b2c3d4e5f";

test("regra: catálogo (uuid, com ou sem variação) não leva nada; linha da OS leva os dois", () => {
  expect(ehProdutoDoCatalogo(UUID)).toBe(true);
  expect(ehProdutoDoCatalogo(UUID + "__v1")).toBe(true);
  expect(ehProdutoDoCatalogo("os-abc-0")).toBe(false);
  expect(camposFiscaisDaLinhaAvulsa(UUID, "srv", "nfce")).toEqual({});
  expect(camposFiscaisDaLinhaAvulsa("os-abc-0", "srv", "nfse")).toEqual({ unit: "srv", nota_fiscal: "nfse" });
  expect(camposFiscaisDaLinhaAvulsa("os-abc-3", "un", null)).toEqual({});
});

test("NfceActions: o item do catálogo vai sem unit/nota_fiscal; a mão de obra da OS vai com os dois", async () => {
  const itens = [
    { product_id: UUID, product_name: "Serviço do catálogo", quantity: 1, unit_price: 80, unit: "srv", nota_fiscal: "nfce" as const },
    { product_id: "os-abc-0", product_name: "Troca das pastilhas", quantity: 1, unit_price: 260, unit: "srv", nota_fiscal: "nfse" as const },
  ];
  await render(<NfceActions companyId="loja-1" saleId="v1" items={itens} total={340} paymentMethod="pix" autoEmit />);
  const body = mockEmitNfce.mock.calls[0][1];
  expect(body.items[0]).toEqual({ product_id: UUID, product_name: "Serviço do catálogo", quantity: 1, unit_price: 80 });
  expect(body.items[1]).toEqual({ product_id: "os-abc-0", product_name: "Troca das pastilhas", quantity: 1, unit_price: 260, unit: "srv", nota_fiscal: "nfse" });
});

test("SaleComplete monta os itens da NFC-e pela mesma regra", () => {
  const fonte = require("fs").readFileSync(require("path").join(__dirname, "..", "components", "screens", "pdv", "SaleComplete.tsx"), "utf8");
  expect(fonte).toContain("...camposFiscaisDaLinhaAvulsa(i.productId, i.unit, i.notaFiscal)");
  expect(fonte).not.toMatch(/i\.unit === "srv" \? \{ unit: "srv" \}/);
});
