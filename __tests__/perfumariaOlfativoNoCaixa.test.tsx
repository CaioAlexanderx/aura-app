// ============================================================
// Perfumaria, fase 4: o Caixa com o mapa olfativo (usePdvState).
//   1. frente perfumaria: lê as fichas uma vez; chips só das famílias com
//      produto; escolher a família filtra a grade; a busca acha pela nota
//   2. outras frentes: nem a leitura acontece; a linha de família não existe
// ============================================================
import React from "react";

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { createRoot } = require("react-dom/client") as { createRoot: (el: Element) => Root };
type Root = { render: (n: React.ReactNode) => void; unmount: () => void };
const act = (React as any).act as (fn: () => void | Promise<void>) => Promise<void>;

const mockEstado: any = { company: { id: "co-1", plan: "essencial", segment: "perfumaria" }, user: { id: "u-1" }, isDemo: false, companyLogo: null };
const mockQueriesOlfativas: boolean[] = [];
const mockFichas = [
  { product_id: "noite", familia: "amadeirado", notas_saida: ["Bergamota"], notas_coracao: ["Lavanda"], notas_fundo: ["Âmbar", "Cedro"], fixacao: "longa", projecao: "forte", ocasioes: ["noite"], classificacao: "masculino" },
  { product_id: "flor", familia: "floral", notas_saida: [], notas_coracao: ["Rosa"], notas_fundo: [], fixacao: null, projecao: null, ocasioes: [], classificacao: "feminino" },
  { product_id: "fora-do-catalogo", familia: "verde", notas_saida: [], notas_coracao: [], notas_fundo: [], fixacao: null, projecao: null, ocasioes: [], classificacao: null },
];

jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: () => null, default: () => null }));
jest.mock("expo-secure-store", () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));
jest.mock("@/stores/auth", () => {
  // Lido na hora (o mock sobe antes das constantes do arquivo).
  const useAuthStore = Object.assign(
    (sel?: (s: any) => any) => (typeof sel === "function" ? sel(mockEstado) : mockEstado),
    { getState: () => mockEstado, setState: () => {}, subscribe: () => () => {} },
  );
  return { useAuthStore };
});
jest.mock("@/components/Toast", () => ({ toast: { error: jest.fn(), success: jest.fn(), info: jest.fn(), warning: jest.fn() } }));
jest.mock("@tanstack/react-query", () => ({
  useQuery: (o: any) => {
    if (o.queryKey && o.queryKey[0] === "olfativo-fichas") {
      mockQueriesOlfativas.push(!!o.enabled);
      return o.enabled ? { data: { produtos: mockFichas }, isLoading: false } : { data: undefined, isLoading: false };
    }
    return { data: undefined, isLoading: false };
  },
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
  { id: "noite", name: "Noite de Âmbar EDP", price: 419, stock: 3, stock_qty: 3, barcode: "7891", is_active: true },
  { id: "flor", name: "Flor do Cerrado", price: 289, stock: 2, stock_qty: 2, barcode: "7892", is_active: true },
  { id: "sabonete", name: "Sabonete", price: 18, stock: 9, stock_qty: 9, barcode: "7893", is_active: true },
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
  mockQueriesOlfativas.length = 0;
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(() => { root.unmount(); });
  host.remove();
  document.body.innerHTML = "";
  mockEstado.company = { id: "co-1", plan: "essencial", segment: "perfumaria" };
});

async function esperar() {
  await act(async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); });
}
async function abrirCaixa() {
  await act(async () => { root.render(<Caixa />); });
  await esperar();
}
const naGrade = () => (st.paginated as Array<{ id: string }>).map((p) => p.id).sort();

describe("Caixa da perfumaria", () => {
  it("chips só das famílias com produto, com Todas na frente", async () => {
    await abrirCaixa();
    expect(mockQueriesOlfativas.every(Boolean)).toBe(true);
    expect(st.olfativoNoCaixa).toBe(true);
    expect(st.familiasDoCaixa).toEqual([
      { id: "all", label: "Todas", count: 3 },
      { id: "amadeirado", label: "Amadeirado", count: 1 },
      { id: "floral", label: "Floral", count: 1 },
    ]);
  });

  it("escolher a família filtra a grade; Todas volta tudo", async () => {
    await abrirCaixa();
    expect(naGrade()).toEqual(["flor", "noite", "sabonete"]);
    await act(async () => { st.setFamilia("floral"); });
    await esperar();
    expect(naGrade()).toEqual(["flor"]);
    await act(async () => { st.setFamilia("all"); });
    await esperar();
    expect(naGrade()).toEqual(["flor", "noite", "sabonete"]);
  });

  it("a busca acha pela nota e pela família, sem acento", async () => {
    await abrirCaixa();
    await act(async () => { st.setQuery("cedro"); });
    await esperar();
    expect(naGrade()).toEqual(["noite"]);
    await act(async () => { st.setQuery("ambar"); });
    await esperar();
    expect(naGrade()).toEqual(["noite"]);
    await act(async () => { st.setQuery("floral"); });
    await esperar();
    expect(naGrade()).toEqual(["flor"]);
    // o nome continua achando como sempre
    await act(async () => { st.setQuery("sabonete"); });
    await esperar();
    expect(naGrade()).toEqual(["sabonete"]);
  });
});

describe("Caixa da perfumaria: carrinho para o recomendador (fase 5)", () => {
  it("ids do carrinho na ordem, sem repetir; perfume com ficha liga o recomendador", async () => {
    await abrirCaixa();
    expect(st.idsDoCarrinho).toEqual([]);
    expect(st.perfumeNoCarrinho).toBe(false);
    await act(async () => { st.handleAddProduct(mockProdutos[2] as any); });
    await esperar();
    expect(st.idsDoCarrinho).toEqual(["sabonete"]);
    expect(st.perfumeNoCarrinho).toBe(false);
    await act(async () => { st.handleAddProduct(mockProdutos[0] as any); });
    await esperar();
    await act(async () => { st.handleAddProduct(mockProdutos[2] as any); });
    await esperar();
    expect(st.idsDoCarrinho).toEqual(["sabonete", "noite"]);
    expect(st.perfumeNoCarrinho).toBe(true);
  });
});

describe("outras frentes", () => {
  it("o carrinho não alimenta o recomendador", async () => {
    mockEstado.company = { id: "co-1", plan: "negocio", segment: "varejo" };
    await abrirCaixa();
    await act(async () => { st.handleAddProduct(mockProdutos[0] as any); });
    await esperar();
    expect(st.idsDoCarrinho).toEqual([]);
    expect(st.perfumeNoCarrinho).toBe(false);
  });

  it("nem a leitura das fichas acontece; sem linha de família; a busca é a de sempre", async () => {
    mockEstado.company = { id: "co-1", plan: "essencial", segment: "varejo" };
    await abrirCaixa();
    expect(mockQueriesOlfativas.length).toBeGreaterThan(0);
    expect(mockQueriesOlfativas.some(Boolean)).toBe(false);
    expect(st.olfativoNoCaixa).toBe(false);
    expect(st.familiasDoCaixa).toBeNull();
    await act(async () => { st.setQuery("cedro"); });
    await esperar();
    expect(naGrade()).toEqual([]);
  });
});
