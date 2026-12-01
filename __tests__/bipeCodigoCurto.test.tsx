// ============================================================
// 01/12/2026: loja com numeração própria ("43") no lugar do EAN.
//   1. o leitor aceita código curto só quando a loja tem esse código
//   2. busca: o código exato ganha do parecido (143, 243); seta escolhida vale
//   3. código em dois produtos: pergunta, nada entra sozinho
//   4. o mesmo código na loja e num compartilhado do grupo: vale o da loja
// Leitor, seletor e regra da busca têm testes próprios nas suítes deles.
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
jest.mock("@/components/Toast", () => ({ toast: { error: jest.fn(), success: jest.fn(), info: jest.fn(), warning: jest.fn() } }));
jest.mock("@tanstack/react-query", () => ({
  useQuery: () => ({ data: undefined, isLoading: false }),
  useQueryClient: () => ({ invalidateQueries: jest.fn(), setQueryData: jest.fn(), getQueryData: jest.fn() }),
  // A venda volta na hora com o número 1048.
  useMutation: (cfg: any) => ({
    mutate: (body: any, cbs: any) => {
      Promise.resolve()
        .then(() => cfg.mutationFn(body))
        .then((r: any) => { cfg.onSuccess?.(r); cbs?.onSuccess?.(r); }, (e: any) => { cbs?.onError?.(e); });
    },
    mutateAsync: jest.fn(),
  }),
}));
jest.mock("expo-router", () => ({
  useLocalSearchParams: () => ({}),
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), setParams: jest.fn() }),
  usePathname: () => "/pdv",
}));
const mockProdutos = [
  { id: "blusa143", name: "Blusa Bojo", price: 50, stock: 5, stock_qty: 5, barcode: "143", is_active: true },
  { id: "cordao243", name: "Cordão", price: 60, stock: 5, stock_qty: 5, barcode: "243", is_active: true },
  { id: "vestido43", name: "Vestido Laço", price: 79.9, stock: 6, stock_qty: 6, barcode: "", has_variants: true, variant_barcodes: ["43"], is_active: true },
  { id: "perfume06", name: "Perfume", price: 329.9, stock: 1, stock_qty: 1, barcode: "06", is_active: true },
  { id: "conjunto65", name: "Conjunto Coração", price: 69.9, stock: 1, stock_qty: 1, barcode: "", has_variants: true, variant_barcodes: ["65"], is_active: true },
  { id: "macaquinho65", name: "Macaquinho Bordado", price: 129.9, stock: 4, stock_qty: 4, barcode: "65", is_active: true },
  { id: "tenisDaLoja", name: "Tênis da Loja", price: 200, stock: 4, stock_qty: 4, barcode: "7890000000011", lojaDonaId: "co-1", is_active: true },
  { id: "tenisDoGrupo", name: "Tênis do Grupo", price: 210, stock: 4, stock_qty: 4, barcode: "7890000000011", lojaDonaId: "co-2", isGroupShared: true, is_active: true },
];
jest.mock("@/hooks/useProducts", () => ({ useProducts: () => ({ products: mockProdutos }) }));
jest.mock("@/hooks/useCustomers", () => ({ useCustomers: () => ({ customers: [] }) }));
jest.mock("@/hooks/usePdvSettings", () => ({
  usePdvSettings: () => ({ settings: {}, isLoading: false, invalidate: jest.fn() }),
  validateSaleAgainstSettings: () => ({ ok: true, missing: [] }),
}));
jest.mock("@/hooks/useCategories", () => ({ useCategories: () => ({ flattened: [] }) }));
jest.mock("@/hooks/useCaixa", () => ({ useCaixa: () => ({ sessaoAtiva: null, isAberto: true, isLoading: false, invalidate: jest.fn() }) }));
// O leitor global: guarda o que o Caixa passou, para "bipar" daqui.
const mockLeitor: { onScan: ((c: string) => void) | null; enabled: boolean | undefined; aceitaCurto?: (c: string) => boolean } = { onScan: null, enabled: undefined };
jest.mock("@/hooks/useGlobalBarcodeScanner", () => ({
  useGlobalBarcodeScanner: (o: any) => { mockLeitor.onScan = o.onScan; mockLeitor.enabled = o.enabled; mockLeitor.aceitaCurto = o.aceitaCurto; },
}));
jest.mock("@/hooks/useCompanyProfile", () => ({ useCompanyProfile: () => null }));
jest.mock("@/hooks/useMatconQuote", () => ({ useMatconQuote: () => ({}) }));
jest.mock("@/hooks/useMatconReferral", () => ({ useMatconReferral: () => ({ clear: jest.fn() }) }));
jest.mock("@/hooks/useOrcamentoNoCaixa", () => ({ useOrcamentoNoCaixa: () => {}, chaveDoOrcamento: () => null }));
jest.mock("@/hooks/useComandaNoCaixa", () => ({ useComandaNoCaixa: () => ({}) }));
jest.mock("@/components/screens/pdv/ComandasAbertasPanel", () => ({ useComandasAbertas: () => ({ comandas: [] }) }));
jest.mock("@/components/screens/pdv/flyToCart", () => ({ flyToCart: jest.fn() }));
jest.mock("@/services/nfceApi", () => ({ nfceApi: {} }));
jest.mock("@/services/creditApi", () => ({ creditApi: {} }));
jest.mock("@/services/warrantiesApi", () => ({ warrantiesApi: {} }));
const mockScan = jest.fn((..._a: any[]) => Promise.resolve({ match: "none" } as any));
const mockCreateSale = jest.fn((..._a: any[]) => Promise.resolve({ sale: { id: "venda-1048", sale_number: 1048 } }));
jest.mock("@/services/api", () => ({
  companiesApi: { variants: jest.fn(() => Promise.resolve({ variants: [] })) },
  pdvApi: { scan: (...a: any[]) => mockScan(...a), createSale: (...a: any[]) => mockCreateSale(...a) },
  couponsApi: {},
  employeesApi: { list: jest.fn() },
}));
jest.mock("@/services/pdvApi", () => ({ pdvApi: { scan: (...a: any[]) => mockScan(...a) } }));

import { usePdvState } from "@/hooks/usePdvState";
import { __zerarParaTestes } from "@/utils/vendaGuardada";


let host: HTMLDivElement;
let root: Root;
let st: ReturnType<typeof usePdvState>;
function Caixa() { st = usePdvState(); return null; }

beforeEach(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  try { window.localStorage.clear(); window.sessionStorage.clear(); } catch {}
  __zerarParaTestes();
  jest.clearAllMocks();
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(() => { root.unmount(); });
  host.remove();
  document.body.innerHTML = "";
});

async function esperar() {
  await act(async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); });
}
const carrinho = () => (st.displayItems as Array<{ productId: string; qty: number }>).map(i => i.productId + "×" + i.qty);

async function abrirCaixa() {
  await act(async () => { root.render(<Caixa />); });
  await esperar();
}
async function buscar(texto: string) {
  await act(async () => { st.setQuery(texto); });
  await esperar();
}
async function enterNaBusca(texto: string) {
  await act(async () => { await st.handleSearchSubmit(texto); });
  await esperar();
}

describe("código curto no Caixa", () => {
  it("o leitor recebe quem a loja tem: 43 e 06 valem, 99 não", async () => {
    await abrirCaixa();
    expect(mockLeitor.aceitaCurto!("43")).toBe(true);
    expect(mockLeitor.aceitaCurto!("06")).toBe(true);
    expect(mockLeitor.aceitaCurto!("99")).toBe(false);
    expect(mockLeitor.aceitaCurto!("4")).toBe(false);
  });

  it("bipe de 06 lança; bipe de 43 abre o seletor do vestido", async () => {
    await abrirCaixa();
    await act(async () => { mockLeitor.onScan!("06"); });
    await esperar();
    expect(carrinho()).toEqual(["perfume06×1"]);
    await act(async () => { mockLeitor.onScan!("43"); });
    await esperar();
    expect(st.pendingProduct?.id).toBe("vestido43");
    expect(st.pendingBipe).toEqual({ code: "43" });
    expect(mockScan).not.toHaveBeenCalled();
  });

  it("busca com 43 + Enter: o vestido, não a blusa 143", async () => {
    await abrirCaixa();
    await buscar("43");
    expect(st.paginated.map((p: any) => p.id)).toEqual(expect.arrayContaining(["blusa143", "cordao243", "vestido43"]));
    await enterNaBusca("43");
    expect(carrinho()).toEqual([]);
    expect(st.pendingProduct?.id).toBe("vestido43");
  });

  it("andou com a seta: o destacado vale", async () => {
    await abrirCaixa();
    await buscar("43");
    await act(async () => { st.moverDestaqueDaBusca(1); });
    const destacado = st.paginated[1] as any;
    await enterNaBusca("43");
    const escolhido = st.pendingProduct?.id || carrinho()[0]?.split("×")[0];
    expect(escolhido).toBe(destacado.id);
  });

  it("nome continua lançando o destacado", async () => {
    await abrirCaixa();
    await buscar("perfume");
    await enterNaBusca("perfume");
    expect(carrinho()).toEqual(["perfume06×1"]);
  });

  it("código em dois produtos: pergunta, com o leitor parado; escolher lança, fechar não", async () => {
    await abrirCaixa();
    await act(async () => { mockLeitor.onScan!("65"); });
    await esperar();
    expect(carrinho()).toEqual([]);
    expect(st.escolhaDoCodigo?.produtos.map((p: any) => p.id)).toEqual(["macaquinho65", "conjunto65"]);
    expect(mockLeitor.enabled).toBe(false);

    await act(async () => { st.fecharEscolhaDoCodigo(); });
    expect(st.escolhaDoCodigo).toBeNull();
    expect(carrinho()).toEqual([]);

    await act(async () => { mockLeitor.onScan!("65"); });
    await esperar();
    const macaquinho = st.escolhaDoCodigo!.produtos[0];
    await act(async () => { st.escolherDoCodigo(macaquinho); });
    expect(carrinho()).toEqual(["macaquinho65×1"]);
    expect(st.escolhaDoCodigo).toBeNull();

    await act(async () => { mockLeitor.onScan!("65"); });
    await esperar();
    const conjunto = st.escolhaDoCodigo!.produtos[1];
    await act(async () => { st.escolherDoCodigo(conjunto); });
    expect(st.pendingProduct?.id).toBe("conjunto65");
  });

  it("mesmo código na loja e num compartilhado do grupo: o da loja, sem perguntar", async () => {
    await abrirCaixa();
    await act(async () => { mockLeitor.onScan!("7890000000011"); });
    await esperar();
    expect(st.escolhaDoCodigo).toBeNull();
    expect(carrinho()).toEqual(["tenisDaLoja×1"]);
  });
});
