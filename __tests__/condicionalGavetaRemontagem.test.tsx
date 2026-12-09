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
let mockDetalheDemora = false;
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
jest.mock("@/components/screens/vendas/condicionais/detalhe/GavetaDaCondicional", () => ({
  GavetaDaCondicional: ({ linha, onClose, onCarregou }: any) => {
    const R = require("react");
    R.useEffect(() => { if (!mockDetalheDemora && onCarregou) onCarregou(); }, []);
    return R.createElement("GavetaMarcador", { testID: "gaveta-condicional", condicionalId: linha && linha.id, lojaId: linha && linha.company_id, onClose });
  },
}));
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
import { Slot, router } from "expo-router";
import { pedirParaAbrirCondicional, espiarCondicionalParaAbrir, __zerarCondicionalParaAbrir } from "@/utils/condicionalParaAbrir";

const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
function Raiz() { return <QueryClientProvider client={qc}><PageTransition><Slot /></PageTransition></QueryClientProvider>; }
function Caixa() { return <Text testID="caixa">caixa</Text>; }

beforeEach(() => {
  eventos.length = 0; __zerarCondicionalParaAbrir(); mockRequest.mockReset(); qc.clear();
  mockRequest.mockImplementation((path: string) => {
    if (path === "/auth/my-permissions") return Promise.resolve({ is_owner: true });
    if (path.indexOf("/pdv-settings") >= 0) return Promise.resolve({ settings: { condicional_enabled: true } });
    if (mockListaDemora && path.indexOf("/condicionais") === 0) return new Promise(() => {});
    return Promise.resolve({ condicionais: [], orders: [], kpis: { abertos: 0 }, counts: {}, pagination: {} });
  });
});

async function montarNoCaixa(url = "/pdv") {
  process.env.EXPO_ROUTER_IMPORT_MODE = "sync";
  let tree: any;
  await act(async () => { tree = renderer.create(<ExpoRoot context={getMockContext({ _layout: Raiz, pdv: Caixa, vendas: VendasScreen } as any)} location={url} />); });
  await esperar();
  return tree;
}
async function esperar(n = 6) { for (let i = 0; i < n; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); }
const gavetas = (tree: any) => tree.root.findAllByProps({ testID: "gaveta-condicional" }).filter((n: any) => typeof n.type === "string");
const LINK = "/vendas?tab=condicionais&condicional=cond-33&loja=comp-1";

async function tocarVer(tree: any) {
  pedirParaAbrirCondicional("cond-33", "comp-1"); // o que o aviso do Caixa faz antes do push
  await act(async () => { router.push(LINK as any); });
  await esperar();
}

beforeEach(() => { mockDetalheDemora = false; mockListaDemora = false; });

describe("Caixa -> Ver a condicional, com o router e o PageTransition de verdade", () => {
  it("a navegação monta a Vendas DUAS vezes (a causa), e mesmo assim a gaveta abre na condicional certa, com a loja", async () => {
    const tree = await montarNoCaixa();
    await tocarVer(tree);
    // a causa: monta sob a chave velha, desmonta, monta de novo
    expect(eventos).toEqual(["vendas:monta", "vendas:desmonta", "vendas:monta"]);
    const g = gavetas(tree);
    expect(g.length).toBe(1);
    expect(g[0].props.condicionalId).toBe("cond-33");
    expect(g[0].props.lojaId).toBe("comp-1");
    // a URL final é a de produção: só a aba, sem condicional e sem loja
    const { store } = require("expo-router/build/global-state/router-store");
    expect(store.routeInfoSnapshot().pathname).toBe("/vendas");
    expect(store.routeInfoSnapshot().params.tab).toBe("condicionais");
  });

  it("o pedido é gasto quando a gaveta abriu de fato (detalhe carregado)", async () => {
    const tree = await montarNoCaixa();
    await tocarVer(tree);
    expect(gavetas(tree).length).toBe(1);
    expect(espiarCondicionalParaAbrir()).toBeNull();
  });

  it("lista ainda carregando: a gaveta abre mesmo assim (ela busca o detalhe pelo id)", async () => {
    mockListaDemora = true;
    const tree = await montarNoCaixa();
    await tocarVer(tree);
    expect(gavetas(tree).length).toBe(1);
    expect(gavetas(tree)[0].props.condicionalId).toBe("cond-33");
  });

  it("detalhe ainda não chegou: o pedido segue valendo (sobrevive a remontagem), e expira em 30 s", async () => {
    mockDetalheDemora = true;
    const tree = await montarNoCaixa();
    await tocarVer(tree);
    expect(gavetas(tree).length).toBe(1);
    expect(espiarCondicionalParaAbrir()).toEqual({ id: "cond-33", loja: "comp-1" });
    expect(espiarCondicionalParaAbrir(Date.now() + 31_000)).toBeNull();
  });

  it("fechada pela pessoa, não reabre ao voltar para a aba", async () => {
    mockDetalheDemora = true;
    const tree = await montarNoCaixa();
    await tocarVer(tree);
    await act(async () => { gavetas(tree)[0].props.onClose(); });
    expect(gavetas(tree).length).toBe(0);
    expect(espiarCondicionalParaAbrir()).toBeNull();
    // sai e volta para Vendas sem link: nada de gaveta
    await act(async () => { router.push("/pdv" as any); });
    await esperar();
    await act(async () => { router.push("/vendas?tab=condicionais" as any); });
    await esperar();
    expect(gavetas(tree).length).toBe(0);
  });

  it("Vendas já montada recebendo o link (parâmetro novo): troca para a aba e abre a gaveta, uma montagem só", async () => {
    const tree = await montarNoCaixa("/vendas");
    eventos.length = 0;
    await act(async () => { router.setParams({ tab: "condicionais", condicional: "cond-44", loja: "comp-1" } as any); });
    await esperar();
    expect(eventos).toEqual([]);
    expect(gavetas(tree).length).toBe(1);
    expect(gavetas(tree)[0].props.condicionalId).toBe("cond-44");
  });
});
