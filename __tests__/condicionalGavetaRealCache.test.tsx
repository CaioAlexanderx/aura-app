// ============================================================
// "Ver a condicional" do Caixa -> Vendas › Condicionais com a gaveta aberta (QA 29/11, 3ª tentativa).
//
// Causa provada aqui, com o expo-router de verdade (ExpoRoot + Slot) e o PageTransition web de verdade:
// o <Slot> já renderiza /vendas enquanto o usePathname() ainda diz /pdv; a Vendas monta sob a chave "/pdv",
// o pathname chega e a chave vira "/vendas": a Vendas MONTA, DESMONTA e MONTA de novo. A 1ª montagem gasta o
// parâmetro (router.setParams limpa a URL) e o recado em memória; a 2ª nasce sem nada e fica na lista.
// Os testes anteriores (#1446, #1448) mockavam o expo-router e nunca viam a 2ª montagem.
// ============================================================
import React from "react";
import { Pressable, Text } from "react-native";
import renderer, { act } from "react-test-renderer";
import { ExpoRoot } from "expo-router/build/ExpoRoot";
import { getMockContext } from "expo-router/build/testing-library/mock-config";
import { store } from "expo-router/build/global-state/router-store";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

let mockUser: any = { id: "u1", is_staff: true };
let mockCompany: any = { id: "comp-1", plan: "essencial", module_overrides: {} };
const mockRefreshMe = jest.fn(() => Promise.resolve());
const mockRequest = jest.fn();
const eventos: string[] = [];
let mockListaDemora = false;

jest.mock("react-native-safe-area-context", () => {
  const R = require("react");
  const ins = { top: 0, right: 0, bottom: 0, left: 0 };
  const ctx = R.createContext(ins);
  return { SafeAreaProvider: ({ children }: any) => children, SafeAreaConsumer: ({ children }: any) => children(ins), SafeAreaInsetsContext: ctx, SafeAreaFrameContext: R.createContext({ x: 0, y: 0, width: 1000, height: 800 }), useSafeAreaInsets: () => ins, useSafeAreaFrame: () => ({ x: 0, y: 0, width: 1000, height: 800 }), initialWindowMetrics: { insets: ins, frame: { x: 0, y: 0, width: 1000, height: 800 } }, SafeAreaView: ({ children }: any) => children };
});
jest.mock("expo-constants", () => ({ __esModule: true, default: { expoConfig: {}, manifest: null, manifest2: null, executionEnvironment: "storeClient" }, ExecutionEnvironment: { StoreClient: "storeClient" } }));
jest.mock("expo-linking", () => ({ createURL: (p: string) => "aura://" + p, resolveScheme: () => "aura", addEventListener: () => ({ remove() {} }), getInitialURL: () => Promise.resolve(null), parse: (u: string) => ({ path: u }) }));
jest.mock("expo-modules-core", () => ({ Platform: { OS: "web" }, EventEmitter: class { addListener() { return { remove() {} }; } removeAllListeners() {} emit() {} }, NativeModulesProxy: {}, requireNativeModule: () => ({}), requireOptionalNativeModule: () => null, UnavailabilityError: class extends Error {}, CodedError: class extends Error {} }));
jest.mock("expo", () => ({ registerRootComponent: () => {}, requireOptionalNativeModule: () => null, requireNativeModule: () => ({}) }));
jest.mock("expo-asset", () => ({ Asset: {} }));
jest.mock("expo-splash-screen", () => ({ preventAutoHideAsync: () => {}, hideAsync: () => {} }));
jest.unmock("expo-router");
jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: () => null, default: () => null }));
jest.mock("@/utils/condicionalLiberada", () => {
  const real = jest.requireActual("@/utils/condicionalLiberada");
  return { ...real, condicionalLiberada: (user: any) => real.condicionalLiberada(user, true) };
});
jest.mock("@/services/api", () => ({
  request: (...a: any[]) => mockRequest(...a),
  pdvSettingsApi: { get: (id: string) => mockRequest("/companies/" + id + "/pdv-settings") },
}));
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("@/components/WebPortal", () => ({ WebPortal: ({ active, children }: any) => (active ? children : null) }));
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: jest.fn() } }));
jest.mock("@/components/EmptyState", () => ({ EmptyState: "EmptyState" }));
jest.mock("@/components/screens/vendas/SaleDetailModal", () => ({ SaleDetailModal: () => null }));
jest.mock("@/components/screens/vendas/FechamentosTab", () => ({ FechamentosTab: "FechamentosTab" }));
jest.mock("@/components/screens/vendas/SalesRanking", () => ({ SalesRanking: "SalesRanking" }));
jest.mock("@/components/screens/vendas/VendasFiltros", () => ({ VendasFiltros: "VendasFiltros" }));
jest.mock("@/components/screens/vendas/pedidos/AbaPedidos", () => ({ AbaPedidos: "AbaPedidos" }));
jest.mock("@/components/ResponsiveSheet", () => ({ ResponsiveSheet: ({ visible, children }: any) => (visible ? children : null) }));
jest.mock("@/components/JanelaEmpilhada", () => ({ JanelaEmpilhada: ({ children }: any) => children }));
jest.mock("@/components/ListSkeleton", () => ({ ListSkeleton: "ListSkeleton" }));
jest.mock("@/components/ScannerInput", () => ({ ScannerInput: () => null }));
jest.mock("@/components/screens/vendas/condicionais/nova/usePecasDaLoja", () => ({ usePecasDaLoja: () => ({ produtos: [], carregando: false, variantesDe: async () => [], acharNoServidor: async () => null }) }));
jest.mock("@/services/pdvApi", () => ({ pdvApi: { scan: jest.fn() } }));
jest.mock("@/services/imprimirCondicional", () => ({ imprimirComprovanteDaCondicional: jest.fn(() => Promise.resolve({ ok: true })) }));
// 09/12/2026 (lucro por venda): o cabeçalho e as abas de Vendas saíram do ScreenHero/ScreenTabs.
jest.mock("@/components/screens/vendas/CabecalhoDeVendas", () => ({ CabecalhoDeVendas: "ScreenHero", AbasDeVendas: "ScreenTabs" }));
jest.mock("@/stores/auth", () => ({
  useAuthStore: (sel?: any) => {
    const st = { user: mockUser, company: mockCompany, token: "t", consolidatedView: false, isHydrated: true, refreshMe: mockRefreshMe };
    return typeof sel === "function" ? sel(st) : st;
  },
}));
jest.mock("@/hooks/useSales", () => {
  const R = require("react");
  return {
    useSalesList: () => {
      R.useEffect(() => { eventos.push("vendas:monta"); return () => { eventos.push("vendas:desmonta"); }; }, []);
      return { sales: [], stats: { total_sales: 0, active_sales: 0, cancelled_sales: 0, revenue: 0, avg_ticket: 0 }, total: 0, isLoading: false, isFetching: false, error: null, refetch: jest.fn(), breakdown: [], companyCount: 1 };
    },
    useHideSale: () => ({ hideSale: jest.fn(), isHiding: false }),
  };
});

import VendasScreen from "@/app/(tabs)/vendas";
import { PageTransition } from "@/components/PageTransition";
import { PRAZO_DO_CARREGOU_MS } from "@/components/screens/vendas/condicionais/detalhe/GavetaDaCondicional";
import { Slot, router } from "expo-router";
import { pedirParaAbrirCondicional, espiarCondicionalParaAbrir, __zerarCondicionalParaAbrir } from "@/utils/condicionalParaAbrir";

// Aqui a GavetaDaCondicional e o useCondicionalDetalhe são os de verdade; só a API é falsa.
const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
function Raiz() { return <QueryClientProvider client={qc}><PageTransition><Slot /></PageTransition></QueryClientProvider>; }
function Caixa() { return <Text testID="caixa">caixa</Text>; }
const DETALHE = { id: "cond-33", company_id: "comp-1", numero: 33, numero_exibicao: "C-0033", status: "aberta", situacao: "com_cliente", parcial: false, dias_de_atraso: 0, customer_id: null, customer_name: "Marina", customer_phone: null, seller_name: null, due_date: null, notes: null, terms: null, created_at: "2026-11-29T10:00:00Z", closed_at: null, cancelled_at: null, cancel_reason: null, resumo: { pecas: 0, com_cliente: 0, ficou: 0, a_cobrar: 0, voltou: 0, voltou_defeito: 0, valor_total: 0, valor_com_cliente: 0, valor_a_cobrar: 0 }, items: [], events: [] };
const LINK = "/vendas?tab=condicionais&condicional=cond-33&loja=comp-1";
const sleep = (ms: number) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
async function esperar(n = 6) { for (let i = 0; i < n; i++) await sleep(0); }
const aberta = (tree: any) => tree.root.findAllByProps({ testID: "cond-titulo" }).slice(0, 1);
let tree: any;

beforeEach(async () => {
  eventos.length = 0; __zerarCondicionalParaAbrir(); mockRequest.mockReset(); qc.clear();
  mockRequest.mockImplementation((path: string) => {
    if (path === "/auth/my-permissions") return Promise.resolve({ is_owner: true });
    if (path.indexOf("/pdv-settings") >= 0) return Promise.resolve({ settings: { condicional_enabled: true } });
    if (/\/condicionais\/cond-33$/.test(path)) return Promise.resolve({ condicional: DETALHE });
    return Promise.resolve({ condicionais: [], orders: [], kpis: { abertos: 0 }, counts: {}, pagination: {} });
  });
  process.env.EXPO_ROUTER_IMPORT_MODE = "sync";
  await act(async () => { tree = renderer.create(<ExpoRoot context={getMockContext({ _layout: Raiz, pdv: Caixa, vendas: VendasScreen } as any)} location="/vendas?tab=condicionais" />); });
  await esperar();
});
afterEach(() => { jest.restoreAllMocks(); });

async function irAoCaixaEVoltar() {
  await act(async () => { router.push("/pdv" as any); });
  await esperar();
  pedirParaAbrirCondicional("cond-33", "comp-1");
  await act(async () => { router.push(LINK as any); });
  await esperar();
}

describe("gaveta e detalhe de verdade, router e PageTransition de verdade", () => {
  it("(a) Voltar à condicional com o detalhe JÁ em cache: a 1ª montagem não gasta o pedido, a gaveta abre e fica aberta", async () => {
    // a pessoa abriu o detalhe antes de ir ao Caixa: ele fica no cache do react-query
    await act(async () => { router.setParams({ condicional: "cond-33", loja: "comp-1" } as any); });
    await esperar();
    expect(aberta(tree).length).toBe(1);
    await sleep(PRAZO_DO_CARREGOU_MS + 200); // o detalhe carregou e o pedido foi gasto
    await act(async () => { aberta(tree)[0] && tree.root.findAllByProps({ testID: "cond-fechar" })[0].props.onPress(); });
    await esperar();
    expect(aberta(tree).length).toBe(0);
    // vai ao Caixa e volta pelo mesmo link (o detalhe segue no cache)
    eventos.length = 0;
    await irAoCaixaEVoltar();
    expect(eventos.filter((e) => e === "vendas:monta").length).toBe(2); // a dupla montagem da navegação
    expect(aberta(tree).length).toBe(1);
    expect(String(aberta(tree)[0].props.children)).toContain("C-0033");
    await sleep(PRAZO_DO_CARREGOU_MS + 200);
    expect(aberta(tree).length).toBe(1); // continua aberta depois do prazo
    expect(espiarCondicionalParaAbrir()).toBeNull(); // e só agora o pedido foi gasto
  });

  it("(b1) fechada pela pessoa: gasta na hora; ir a outra tela e voltar não reabre nada", async () => {
    await irAoCaixaEVoltar();
    expect(aberta(tree).length).toBe(1);
    await act(async () => { tree.root.findAllByProps({ testID: "cond-fechar" })[0].props.onPress(); });
    expect(espiarCondicionalParaAbrir()).toBeNull();
    await act(async () => { router.push("/pdv" as any); });
    await esperar();
    await act(async () => { router.push("/vendas?tab=condicionais" as any); });
    await esperar();
    await sleep(PRAZO_DO_CARREGOU_MS + 200);
    expect(aberta(tree).length).toBe(0);
  });

  it("(b2) sai da tela antes do prazo: o carregou é cancelado; passados os 30 s, voltar não abre gaveta de surpresa", async () => {
    await irAoCaixaEVoltar();
    expect(aberta(tree).length).toBe(1);
    await act(async () => { router.push("/pdv" as any); }); // sai antes de 1,5 s
    await esperar();
    await sleep(PRAZO_DO_CARREGOU_MS + 200);
    expect(espiarCondicionalParaAbrir()).not.toBeNull(); // ninguém gastou: a gaveta já tinha desmontado
    const agora = Date.now();
    jest.spyOn(Date, "now").mockReturnValue(agora + 31_000);
    await act(async () => { router.push("/vendas?tab=condicionais" as any); });
    await esperar();
    expect(aberta(tree).length).toBe(0);
  });
});
