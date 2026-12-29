// ============================================================
// Perfumaria, fase 0 (17/12/2026) — bipe de tester no Caixa pelo servidor.
// GET /pdv/scan/:code com source "variant_barcode" traz variant_nao_vende
// (sempre) e, no tester, code APRESENTACAO_NAO_VENDE e o aviso. O Caixa
// não abre o seletor nem põe nada no carrinho; a variante que vende segue
// o caminho de sempre. Harness igual ao de bipeAchadoNoServidor.test.tsx.
// ============================================================
import React from "react";

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { createRoot } = require("react-dom/client") as { createRoot: (el: Element) => Root };
type Root = { render: (n: React.ReactNode) => void; unmount: () => void };
const act = (React as any).act as (fn: () => void | Promise<void>) => Promise<void>;

jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: () => null, default: () => null }));
jest.mock("expo-secure-store", () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));
jest.mock("@/stores/auth", () => {
  const estado = { company: { id: "co-1", plan: "negocio" }, user: { id: "u-1" }, isDemo: false, companyLogo: null };
  const useAuthStore = Object.assign(
    (sel?: (s: any) => any) => (typeof sel === "function" ? sel(estado) : estado),
    { getState: () => estado, setState: () => {}, subscribe: () => () => {} },
  );
  return { useAuthStore };
});
const mockToastError = jest.fn();
jest.mock("@/components/Toast", () => ({ toast: { error: (...a: any[]) => mockToastError(...a), success: jest.fn(), info: jest.fn(), warning: jest.fn() } }));
jest.mock("@tanstack/react-query", () => ({
  useQuery: () => ({ data: undefined, isLoading: false }),
  useQueryClient: () => ({ invalidateQueries: jest.fn(), setQueryData: jest.fn() }),
  useMutation: () => ({ mutate: jest.fn(), mutateAsync: jest.fn() }),
}));
jest.mock("expo-router", () => ({
  useLocalSearchParams: () => ({}),
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), setParams: jest.fn() }),
  usePathname: () => "/pdv",
}));
// A lista local do Caixa não tem o produto: o bipe vai ao servidor.
jest.mock("@/hooks/useProducts", () => ({ useProducts: () => ({ products: [] }) }));
jest.mock("@/hooks/useCustomers", () => ({ useCustomers: () => ({ customers: [] }) }));
jest.mock("@/hooks/usePdvSettings", () => ({
  usePdvSettings: () => ({ settings: {}, isLoading: false, invalidate: jest.fn() }),
  validateSaleAgainstSettings: () => ({ ok: true, missing: [] }),
}));
jest.mock("@/hooks/useCategories", () => ({ useCategories: () => ({ flattened: [] }) }));
jest.mock("@/hooks/useCaixa", () => ({ useCaixa: () => ({ sessaoAtiva: null, isAberto: true, isLoading: false, invalidate: jest.fn() }) }));
jest.mock("@/hooks/useGlobalBarcodeScanner", () => ({ useGlobalBarcodeScanner: () => {} }));
jest.mock("@/hooks/useCompanyProfile", () => ({ useCompanyProfile: () => null }));
jest.mock("@/hooks/useMatconQuote", () => ({ useMatconQuote: () => ({}) }));
jest.mock("@/hooks/useMatconReferral", () => ({ useMatconReferral: () => ({}) }));
jest.mock("@/hooks/useOrcamentoNoCaixa", () => ({ useOrcamentoNoCaixa: () => {}, chaveDoOrcamento: () => null }));
jest.mock("@/hooks/useComandaNoCaixa", () => ({ useComandaNoCaixa: () => ({}) }));
jest.mock("@/components/screens/pdv/ComandasAbertasPanel", () => ({ useComandasAbertas: () => ({ comandas: [] }) }));
jest.mock("@/components/screens/pdv/flyToCart", () => ({ flyToCart: jest.fn() }));
jest.mock("@/services/nfceApi", () => ({ nfceApi: {} }));
jest.mock("@/services/creditApi", () => ({ creditApi: {} }));
jest.mock("@/services/warrantiesApi", () => ({ warrantiesApi: {} }));

const tam = (t: string) => ({ attribute: "Tamanho", value: t });
const VARIANTES = [
  { id: "vEdp", sku_suffix: "EDP100", stock_qty: "3", barcode: "7890000000011", is_active: true, price_override: 749, nao_vende: false, attributes: [tam("Eau de Parfum · 100 ml")] },
  { id: "vTes", sku_suffix: "TESTER", stock_qty: "1", barcode: "7890000000028", is_active: true, price_override: null, nao_vende: true, attributes: [tam("Tester · Eau de Parfum 100 ml")] },
];
const LINHA = { id: "p-perf", name: "Noite de Âmbar", price: 469, stock_qty: 4 };

const mockVariants = jest.fn((..._a: any[]) => Promise.resolve({ variants: VARIANTES as any[] }));
const mockScan = jest.fn((..._a: any[]) => Promise.resolve({} as any));
jest.mock("@/services/api", () => ({
  companiesApi: { variants: (...a: any[]) => mockVariants(...a) },
  pdvApi: { scan: (...a: any[]) => mockScan(...a), createSale: jest.fn() },
  couponsApi: {},
  employeesApi: { list: jest.fn() },
}));
jest.mock("@/services/pdvApi", () => ({
  pdvApi: { scan: (...a: any[]) => mockScan(...a) },
}));

import { usePdvState } from "@/hooks/usePdvState";
import { VariantPickerModal } from "@/components/VariantPickerModal";
import { esquecerVariacoes } from "@/utils/cacheDeVariacoes";

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  try { window.localStorage.clear(); window.sessionStorage.clear(); } catch {}
  esquecerVariacoes("co-1", "p-perf");
  mockVariants.mockReset(); mockScan.mockReset(); mockToastError.mockReset();
  mockVariants.mockImplementation(() => Promise.resolve({ variants: VARIANTES as any[] }));
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(() => { root.unmount(); });
  host.remove();
});

async function esperar() {
  await act(async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); });
}
const marcada = () => {
  const el = document.querySelector('[data-testid^="variante-"][aria-selected="true"]');
  return el ? el.getAttribute("data-testid")!.replace("variante-", "") : null;
};

let st: ReturnType<typeof usePdvState>;
function Caixa() {
  st = usePdvState();
  return (
    <VariantPickerModal
      visible={!!st.pendingProduct}
      product={st.pendingProduct as any}
      onSelect={st.handleVariantSelected as any}
      onClose={st.closePendingProduct}
      keyboard
      preselectVariantId={st.pendingBipe?.variantId || null}
      preselectBarcode={st.pendingBipe?.code || null}
      onTesterBipado={st.closePendingProduct}
    />
  );
}
async function abrirCaixa() {
  await act(async () => { root.render(<Caixa />); });
  await esperar();
}
async function bipar(code: string) {
  let lancou: boolean | undefined;
  await act(async () => { lancou = await st.handleScan(code); });
  await esperar();
  return lancou;
}
const carrinho = () => st.displayItems as Array<{ productId: string; qty: number; price?: number }>;

function respostaDoScan(variantId: string, extra: Record<string, any>) {
  return {
    match: "exact", source: "variant_barcode", variant_id: variantId, effective_price: 749,
    product: { ...LINHA, variant_id: variantId },
    ...extra,
  };
}

describe("Caixa · bipe do código de uma variante achado no servidor (perfumaria)", () => {
  it("tester (variant_nao_vende): mostra o aviso do servidor e não entra no carrinho", async () => {
    mockScan.mockImplementation(() => Promise.resolve(respostaDoScan("vTes", {
      variant_nao_vende: true, code: "APRESENTACAO_NAO_VENDE", aviso: "Frase do servidor para o tester.",
    })));
    await abrirCaixa();
    await bipar("7890000000028");
    expect(mockToastError).toHaveBeenCalledTimes(1);
    expect(mockToastError).toHaveBeenCalledWith("Frase do servidor para o tester.");
    // Nem abriu o seletor (ele buscaria as variantes).
    expect(mockVariants).not.toHaveBeenCalled();
    expect(st.pendingProduct).toBeNull();
    expect(st.pendingBipe).toBeNull();
    expect(carrinho()).toHaveLength(0);
    expect(document.body.textContent).not.toMatch(/Qual (opção|apresentação)\?/);
  });

  it("tester sem aviso na resposta: usa a frase padrão", async () => {
    mockScan.mockImplementation(() => Promise.resolve(respostaDoScan("vTes", { variant_nao_vende: true })));
    await abrirCaixa();
    await bipar("7890000000028");
    expect(mockToastError).toHaveBeenCalledWith("Este item é tester e não pode ser vendido.");
    expect(mockVariants).not.toHaveBeenCalled();
    expect(carrinho()).toHaveLength(0);
  });

  it("apresentação que vende (variant_nao_vende false): entra como sempre, com o preço dela", async () => {
    mockScan.mockImplementation(() => Promise.resolve(respostaDoScan("vEdp", { variant_nao_vende: false })));
    await abrirCaixa();
    expect(await bipar("7890000000011")).toBe(true);
    expect(mockToastError).not.toHaveBeenCalled();
    expect(st.pendingBipe).toEqual({ code: "7890000000011", variantId: "vEdp" });
    expect(marcada()).toBe("vEdp");
    await act(() => { (document.querySelector('[data-testid="variante-vEdp"]') as HTMLElement).click(); });
    expect(carrinho()).toEqual([expect.objectContaining({ productId: "p-perf__vEdp", qty: 1, price: 749 })]);
  });
});
