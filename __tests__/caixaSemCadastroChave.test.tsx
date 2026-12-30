// ============================================================
// Vender sem cadastrar: quando o Caixa oferece (30/12/2026). usePdvState de
// verdade; só a rede, o react-query e a lista de produtos são de mentira.
// ============================================================
import React from "react";

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { createRoot } = require("react-dom/client");
const act = (React as any).act as (fn: () => void | Promise<void>) => Promise<void>;

jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: () => null, default: () => null }));
jest.mock("expo-secure-store", () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));
jest.mock("@/stores/auth", () => {
  const estado = { company: { id: "co-1", plan: "negocio" }, user: { id: "u-1" }, token: "t", isDemo: false, companyLogo: null };
  const useAuthStore = Object.assign((sel?: (s: any) => any) => (typeof sel === "function" ? sel(estado) : estado), { getState: () => estado, setState: () => {}, subscribe: () => () => {} });
  return { useAuthStore };
});
jest.mock("@/components/Toast", () => ({ toast: { error: jest.fn(), success: jest.fn(), info: jest.fn(), warning: jest.fn() } }));
let mockConfig: any;
const mockVendas: any[] = [];
jest.mock("@tanstack/react-query", () => ({
  useQuery: (opts: any) => (opts?.queryKey?.[0] === "pdv-settings" ? { data: mockConfig && { settings: mockConfig }, isLoading: false, error: null } : { data: undefined, isLoading: false }),
  useQueryClient: () => ({ invalidateQueries: jest.fn(), setQueryData: jest.fn(), setQueriesData: jest.fn(), getQueryData: () => undefined }),
  useMutation: (cfg: any) => ({
    mutate: (body: any, cbs: any) => { Promise.resolve().then(() => cfg.mutationFn(body)).then((r: any) => { cfg.onSuccess?.(r); cbs?.onSuccess?.(r); }, (e: any) => { cbs?.onError?.(e); }); },
    mutateAsync: jest.fn(),
  }),
}));
jest.mock("expo-router", () => ({ useLocalSearchParams: () => ({}), useRouter: () => ({ push: jest.fn(), replace: jest.fn(), setParams: jest.fn() }), usePathname: () => "/pdv" }));
let mockVazio: boolean | undefined;
jest.mock("@/hooks/useProducts", () => ({ useProducts: () => ({ products: [], semNenhum: mockVazio }) }));
jest.mock("@/hooks/useCustomers", () => ({ useCustomers: () => ({ customers: [] }) }));
jest.mock("@/hooks/useCategories", () => ({ useCategories: () => ({ flattened: [] }) }));
jest.mock("@/hooks/useCaixa", () => ({ useCaixa: () => ({ sessaoAtiva: null, isAberto: false, isLoading: false, invalidate: jest.fn() }) }));
jest.mock("@/hooks/useGlobalBarcodeScanner", () => ({ useGlobalBarcodeScanner: () => {} }));
jest.mock("@/hooks/useCompanyProfile", () => ({ useCompanyProfile: () => null }));
jest.mock("@/hooks/useMatconQuote", () => ({ useMatconQuote: () => ({}) }));
jest.mock("@/hooks/useMatconReferral", () => ({ useMatconReferral: () => ({ clear: jest.fn() }) }));
let mockAplicar: any;
jest.mock("@/hooks/useOrcamentoNoCaixa", () => ({ useOrcamentoNoCaixa: (p: any) => { mockAplicar = p.aplicar; }, chaveDoOrcamento: () => null }));
jest.mock("@/hooks/useComandaNoCaixa", () => ({ useComandaNoCaixa: () => ({}) }));
jest.mock("@/components/screens/pdv/ComandasAbertasPanel", () => ({ useComandasAbertas: () => ({ comandas: [] }) }));
jest.mock("@/components/screens/pdv/flyToCart", () => ({ flyToCart: jest.fn() }));
jest.mock("@/services/nfceApi", () => ({ nfceApi: {} }));
jest.mock("@/services/creditApi", () => ({ creditApi: {} }));
jest.mock("@/services/warrantiesApi", () => ({ warrantiesApi: {} }));
jest.mock("@/services/api", () => ({
  companiesApi: { variants: jest.fn() },
  pdvApi: { scan: jest.fn(), createSale: (_c: string, body: any) => { mockVendas.push(JSON.parse(JSON.stringify(body))); return Promise.resolve({ sale: { id: "venda-1", items: [] } }); } },
  pdvSettingsApi: { get: jest.fn(), save: jest.fn() }, couponsApi: {}, employeesApi: { list: jest.fn() },
}));
jest.mock("@/services/pdvApi", () => ({ pdvApi: { scan: jest.fn() } }));

import { usePdvState } from "@/hooks/usePdvState";
import { toast } from "@/components/Toast";
import { __zerarParaTestes } from "@/utils/vendaGuardada";

let host: HTMLDivElement; let root: any; let st: ReturnType<typeof usePdvState>;
function Caixa() { st = usePdvState(); return null; }
const espera = () => act(async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); });
async function abrir(config: any, vazio?: boolean) {
  mockConfig = config; mockVazio = vazio;
  await act(async () => { root.render(<Caixa />); });
  await espera();
}
const LIGADA = { caixa_enabled: false, require_customer: false, require_seller: false, venda_sem_cadastro: true, cash_tender_modal_enabled: false };

beforeEach(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  __zerarParaTestes(); window.localStorage.clear(); window.sessionStorage.clear();
  jest.clearAllMocks(); mockVendas.length = 0;
  host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
});
afterEach(async () => { await act(async () => { root.unmount(); }); host.remove(); });

test("só `true` do servidor liga: sem resposta, servidor antigo e chave desligada ficam sem", async () => {
  for (const c of [undefined, {}, { ...LIGADA, venda_sem_cadastro: false }, { ...LIGADA, venda_sem_cadastro: "true" }]) {
    await abrir(c, true);
    expect(st.semCadastro).toBeNull();
  }
  await abrir(LIGADA, true);
  expect(st.semCadastro).toMatchObject({ vazio: true });
});

test("lista carregando ou com erro não é loja vazia", async () => {
  await abrir(LIGADA, undefined);
  expect(st.semCadastro!.vazio).toBe(false);
  await abrir(LIGADA, false);
  expect(st.semCadastro!.vazio).toBe(false);
});

test("cobrar: um toque grava a venda, com a linha sem produto", async () => {
  await abrir(LIGADA, true);
  await act(async () => { st.semCadastro!.cobrar({ nome: "vestido", valor: 129 }); });
  await espera();
  expect(mockVendas).toHaveLength(1);
  expect(mockVendas[0].items).toEqual([{ sem_cadastro: true, name: "vestido", quantity: 1, unit_price: 129 }]);
});

test("orçamento com a linha sem nome: volta como venda sem cadastro; item digitado segue como sempre", async () => {
  await abrir(LIGADA, false);
  const quote = { id: "q-1", number: 7, discount: 0, items: [{ product_id: null, name: "sem descrição", unit_price: 45, quantity: 2 }, { product_id: null, name: "Frete", unit_price: 20, quantity: 1 }] };
  await act(async () => { mockAplicar(quote, { editando: false }); });
  await act(async () => { st.handleFinalize(); });
  await espera();
  expect(mockVendas[0].items[0]).toEqual({ sem_cadastro: true, name: null, quantity: 2, unit_price: 45 });
  expect(mockVendas[0].items[1]).toMatchObject({ quantity: 1, unit_price: 20 });
  expect(mockVendas[0].items[1].sem_cadastro).toBeUndefined();
});

test("caixa fechado: avisa, não grava e a linha fica na venda", async () => {
  await abrir({ ...LIGADA, caixa_enabled: true }, true);
  await act(async () => { st.semCadastro!.cobrar({ nome: null, valor: 45 }); });
  await espera();
  expect(mockVendas).toHaveLength(0);
  expect((toast.error as jest.Mock).mock.calls.map((c) => String(c[0]))).toContain("Abra o caixa antes de finalizar a venda");
  expect(st.nadaNaVenda).toBe(false);
});
