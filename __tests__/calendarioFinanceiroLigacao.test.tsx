// Calendário do Financeiro (28/12/2026): a ligação em app/(tabs)/financeiro.tsx.
// Quem vê a aba, o que some nela e como o link chega e é limpo.
import React from "react";
import renderer, { act } from "react-test-renderer";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

let mockLargura = 1300;
jest.mock("react-native", () => Object.assign({}, jest.requireActual("react-native"), { useWindowDimensions: () => ({ width: mockLargura, height: 900, scale: 1, fontScale: 1 }) }));
let mockParams: any = {};
jest.mock("expo-router", () => ({ router: { setParams: jest.fn(), push: jest.fn(), replace: jest.fn() }, useLocalSearchParams: () => mockParams, useRootNavigationState: jest.fn(() => ({ key: "k" })) }));
let mockMods = new Set<string>();
let mockProntos = true;
jest.mock("@/hooks/useVisibleModules", () => ({ useVisibleModules: () => mockMods, useVisibleModulesProntos: () => mockProntos }));
let mockConsolidado = false;
jest.mock("@/stores/auth", () => ({ useAuthStore: (sel: any) => {
  const s = { company: mockConsolidado ? null : { id: "e1", name: "Loja" }, token: "t", isDemo: false, consolidatedView: mockConsolidado, companyCount: 2, availableCompanies: [], refreshMe: async () => {} };
  return typeof sel === "function" ? sel(s) : s;
} }));
jest.mock("@/hooks/useTransactions", () => ({ invalidateFinanceiroQueries: jest.fn(), useTransactionsApi: () => ({
  transactions: [], summary: {}, dre: null, isLoading: false, isError: true, refetch: jest.fn(), period: "month", setPeriod: jest.fn(), isDemo: false, consolidatedBreakdown: [],
}) }));
jest.mock("@/hooks/useResultadoDoPeriodo", () => ({ useResultadoDoPeriodo: () => ({ data: null }) }));
jest.mock("@/hooks/useEstoqueConsulta", () => ({ useEstoqueConsulta: () => ({ consulta: false }) }));
jest.mock("@/services/api", () => ({ BASE_URL: "", request: jest.fn(async () => ({})) }));
jest.mock("@/services/creditApi", () => ({ creditApi: {} }));
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("@/components/Toast", () => ({ toast: {} }));
jest.mock("@/components/ScreenHero", () => ({ ScreenHero: "ScreenHero", ScreenTabs: "ScreenTabs" }));
jest.mock("@/components/ListSkeleton", () => ({ ListSkeleton: "ListSkeleton" }));
jest.mock("@/components/EmptyState", () => ({ EmptyState: "EmptyState" }));
jest.mock("@/components/ConfirmDialog", () => ({ ConfirmDialog: "ConfirmDialog" }));
jest.mock("@/components/WebPortal", () => ({ WebPortal: () => null }));
jest.mock("@/components/AgentBanner", () => ({ AgentBanner: "AgentBanner" }));
jest.mock("@/components/FinanceiroToolbar", () => ({ FinanceiroToolbar: "FinanceiroToolbar" }));
jest.mock("@/components/screens/financeiro/TransactionModal", () => ({ TransactionModal: "TransactionModal" }));
jest.mock("@/components/screens/financeiro/TabVisaoGeral", () => ({ TabVisaoGeral: "TabVisaoGeral" }));
jest.mock("@/components/screens/financeiro/TabLancamentos", () => ({ TabLancamentos: "TabLancamentos" }));
jest.mock("@/components/screens/financeiro/quadro/ListaOuQuadro", () => ({ ListaOuQuadro: "ListaOuQuadro" }));
jest.mock("@/components/screens/financeiro/MonthExpensesBanner", () => ({ MonthExpensesBanner: "MonthExpensesBanner" }));
jest.mock("@/components/screens/financeiro/ExportDreModal", () => ({ ExportDreModal: "ExportDreModal" }));
jest.mock("@/components/screens/financeiro/ResultadoImportacaoModal", () => ({ ResultadoImportacaoModal: "ResultadoImportacaoModal" }));
jest.mock("@/components/screens/financeiro/relatorios/TabRelatorios", () => ({ TabRelatorios: "TabRelatorios" }));
jest.mock("@/components/screens/financeiro/v2", () => ({ FinanceiroTopbar: "FinanceiroTopbar", TabReceitas: "TabReceitas", TabDespesas: "TabDespesas" }));
jest.mock("@/components/screens/dashboard/ConsolidatedBreakdownCard", () => ({ ConsolidatedBreakdownCard: "ConsolidatedBreakdownCard" }));
jest.mock("@/components/calendario-financeiro/AbaCalendario", () => ({ AbaCalendario: "AbaCalendario", BotaoNovaConta: "BotaoNovaConta", LARGURA_DO_CELULAR: 768 }));

import { router, useRootNavigationState } from "expo-router";
import FinanceiroScreen from "@/app/(tabs)/financeiro";
import { MOD_CALENDARIO } from "@/components/calendario-financeiro/regras";
import { TAB_INDEX } from "@/components/screens/financeiro/types";

function montar(props: any = {}) {
  let t!: renderer.ReactTestRenderer;
  act(() => { t = renderer.create(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { enabled: false } } })}><FinanceiroScreen {...props} /></QueryClientProvider>); });
  return t;
}
const tem = (t: renderer.ReactTestRenderer, nome: string) => t.root.findAll((n) => (n.type as any) === nome).length > 0;
const um = (t: renderer.ReactTestRenderer, nome: string) => t.root.find((n) => (n.type as any) === nome);

beforeEach(() => { mockLargura = 1300; mockParams = { tab: "calendario" }; mockMods = new Set(["financeiro", MOD_CALENDARIO]); mockProntos = true; mockConsolidado = false; jest.clearAllMocks(); });

test("a aba abre sozinha: sem a barra, os banners e o erro dos lançamentos", () => {
  const t = montar();
  expect(tem(t, "AbaCalendario")).toBe(true);
  for (const n of ["FinanceiroTopbar", "EmptyState", "AgentBanner", "MonthExpensesBanner"]) expect(tem(t, n)).toBe(false);
  expect(tem(t, "BotaoNovaConta")).toBe(false);
  expect(um(t, "AbaCalendario").props.link).toBeNull();
});

test("o link chega inteiro e é limpo do endereço depois de atendido", () => {
  mockParams = { tab: "calendario", dia: "2027-01-15", parcelas: "1", loja: "e2" };
  const t = montar();
  expect(um(t, "AbaCalendario").props.link).toEqual({ dia: "2027-01-15", conta: undefined, parcelas: true, atrasadas: false, loja: "e2" });
  act(() => { um(t, "AbaCalendario").props.onLinkAtendido(); });
  const limpo = (router.setParams as jest.Mock).mock.calls[0][0];
  expect(Object.keys(limpo).sort()).toEqual(["conta", "dia", "loja", "parcelas", "ver"]);
  expect(Object.values(limpo).every((v) => v === undefined)).toBe(true);
});

test("sem a permissão, volta para a Visão Geral; enquanto carrega, espera", () => {
  mockMods = new Set(["financeiro"]);
  expect(tem(montar(), "TabVisaoGeral") || tem(montar(), "FinanceiroTopbar")).toBe(true);
  expect(tem(montar(), "AbaCalendario")).toBe(false);
  mockProntos = false;
  const t = montar();
  expect(tem(t, "FinanceiroTopbar")).toBe(false);
});

test("celular: botão Nova conta fora da rolagem; some nos avisos e no consolidado", () => {
  mockLargura = 390;
  const t = montar();
  expect(tem(t, "ScreenHero")).toBe(false);
  act(() => { um(t, "BotaoNovaConta").props.onPress(); });
  expect(um(t, "AbaCalendario").props.pedirNova).toBe(1);
  act(() => { um(t, "AbaCalendario").props.onAvisos(true); });
  expect(tem(t, "BotaoNovaConta")).toBe(false);
  mockConsolidado = true;
  expect(tem(montar(), "BotaoNovaConta")).toBe(false);
});

test("a lista de abas mostra o Calendário só para quem tem a chave", () => {
  const abas = (t: renderer.ReactTestRenderer) => JSON.stringify(um(t, "ScreenTabs").props);
  expect(abas(montar())).toContain("Calendário");
  mockMods = new Set(["financeiro"]);
  expect(abas(montar())).not.toContain("Calendário");
  expect(TAB_INDEX.calendario).toBe(1);
});

// 28/12/2026: ler o estado da navegação na tela derrubava a abertura direta por
// link (React #185, visto no navegador). Só o redirect de link antigo lê.
test("abrir direto pelo link não lê o estado da navegação", () => {
  const t = montar();
  expect(tem(t, "AbaCalendario")).toBe(true);
  expect(useRootNavigationState).not.toHaveBeenCalled();
});

test("link antigo de Retirada e Cupons continua redirecionando quando a navegação está pronta", () => {
  jest.useFakeTimers();
  try {
    for (const [tab, destino] of [["retirada", "/financeiro/retirada"], ["cupons", "/cupons"]]) {
      mockParams = { tab };
      (useRootNavigationState as jest.Mock).mockReturnValueOnce({});
      const t = montar();
      act(() => { jest.advanceTimersByTime(200); });
      expect(router.replace).not.toHaveBeenCalled();
      act(() => { t.update(<QueryClientProvider client={new QueryClient()}><FinanceiroScreen /></QueryClientProvider>); });
      act(() => { jest.advanceTimersByTime(200); });
      expect(router.replace).toHaveBeenCalledWith(destino);
      act(() => { t.unmount(); });
      (router.replace as jest.Mock).mockClear();
    }
  } finally { jest.useRealTimers(); }
});

test("limpar o endereço com a página ainda abrindo não derruba a tela: tenta de novo", () => {
  jest.useFakeTimers();
  try {
    mockParams = { tab: "calendario", ver: "atrasadas" };
    (router.setParams as jest.Mock).mockImplementationOnce(() => { throw new Error("Attempted to navigate before mounting the Root Layout component."); });
    const t = montar();
    act(() => { um(t, "AbaCalendario").props.onLinkAtendido(); });
    expect(router.setParams).toHaveBeenCalledTimes(1);
    act(() => { jest.advanceTimersByTime(1000); });
    expect(router.setParams).toHaveBeenCalledTimes(2);
    act(() => { t.unmount(); });
  } finally { jest.useRealTimers(); }
});

test('endereço limpo chega como o texto "undefined" e não vale como link', () => {
  mockParams = { tab: "calendario", dia: "undefined", conta: "undefined", parcelas: "undefined", ver: "undefined", loja: "undefined" };
  expect(um(montar(), "AbaCalendario").props.link).toBeNull();
});
