// ============================================================
// Vendas › aba Condicionais atrás da trava e do módulo (C4, 25/11/2026)
//
// Regra do card: com a trava CONDICIONAL_LIBERADA desligada, ou sem o módulo
// vendas.condicionais (plano, override ou permissão), a aba não existe e a
// tela de Vendas fica IDÊNTICA à de hoje: as mesmas abas, na mesma ordem,
// as pílulas rolando de lado no celular, nenhuma ida a /auth/my-permissions
// nem /auth/me a mais. Ligada e com o módulo, a ordem é Vendas ·
// Condicionais · Pedidos · Ranking · Fechamentos de caixa, e as pílulas
// quebram em linhas abaixo de 700 px.
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

let mockCondicionalLiberada = false;
let mockPedidoLiberado = false;
let mockUser: any = { id: "u1", is_staff: false };
let mockCompany: any = { id: "comp-1", plan: "essencial", module_overrides: {} };
let mockParams: any = {};
const mockRefreshMe = jest.fn(() => Promise.resolve());
const mockRequest = jest.fn();

jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: () => null, default: () => null }));
jest.mock("@/utils/condicionalLiberada", () => {
  const real = jest.requireActual("@/utils/condicionalLiberada");
  return { ...real, condicionalLiberada: (user: any, _l?: any, sandbox?: boolean) => real.condicionalLiberada(user, mockCondicionalLiberada, sandbox) };
});
jest.mock("@/utils/pedidoLiberado", () => {
  const real = jest.requireActual("@/utils/pedidoLiberado");
  return { ...real, pedidoLiberado: (user: any) => real.pedidoLiberado(user, mockPedidoLiberado) };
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
// A gaveta de verdade usa Modal (portal); aqui ela vira um marcador que diz qual condicional abriu.
jest.mock("@/components/screens/vendas/condicionais/detalhe/GavetaDaCondicional", () => ({
  GavetaDaCondicional: ({ linha }: any) => require("react").createElement("GavetaMarcador", { testID: "gaveta-condicional", condicionalId: linha && linha.id, lojaId: linha && linha.company_id }),
}));
// 09/12/2026 (lucro por venda): o cabeçalho e as abas de Vendas saíram do ScreenHero/ScreenTabs.
jest.mock("@/components/screens/vendas/CabecalhoDeVendas", () => ({ CabecalhoDeVendas: "ScreenHero", AbasDeVendas: "ScreenTabs" }));
// setParams de verdade: tira o que foi para `undefined` (o expo-router limpa ?condicional= e ?loja= da URL).
jest.mock("expo-router", () => ({
  useLocalSearchParams: () => mockParams,
  router: {
    push: jest.fn(),
    setParams: (p: any) => { const n: any = { ...mockParams }; Object.keys(p || {}).forEach((k) => { if (p[k] === undefined) delete n[k]; else n[k] = p[k]; }); mockParams = n; },
  },
}));
jest.mock("@/stores/auth", () => ({
  useAuthStore: (sel?: any) => {
    const st = {
      user: mockUser, company: mockCompany, token: "t", consolidatedView: false,
      isHydrated: true, refreshMe: mockRefreshMe,
    };
    return typeof sel === "function" ? sel(st) : st;
  },
}));
jest.mock("@/hooks/useSales", () => ({
  useSalesList: () => ({
    sales: [], stats: { total_sales: 0, active_sales: 0, cancelled_sales: 0, revenue: 0, avg_ticket: 0 },
    total: 0, isLoading: false, isFetching: false, error: null, refetch: jest.fn(),
    breakdown: [], companyCount: 1,
  }),
  useHideSale: () => ({ hideSale: jest.fn(), isHiding: false }),
}));

import VendasScreen from "@/app/(tabs)/vendas";
import { pedirParaAbrirCondicional, __zerarCondicionalParaAbrir } from "@/utils/condicionalParaAbrir";
import { AbaCondicionais } from "@/components/screens/vendas/condicionais/AbaCondicionais";
import { MODULE_PLAN_MAP, PERM_TO_MODULES } from "@/hooks/useVisibleModules";
import { CONDICIONAL_LIBERADA, MODULO_CONDICIONAIS } from "@/utils/condicionalLiberada";

// A função de verdade (o mock acima só troca o padrão da trava).
const { condicionalLiberada } = jest.requireActual("@/utils/condicionalLiberada");

async function montar() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  let tree: any;
  await act(async () => {
    tree = renderer.create(<QueryClientProvider client={qc}><VendasScreen /></QueryClientProvider>);
  });
  tree.rerender = async () => { await act(async () => { tree.update(<QueryClientProvider client={qc}><VendasScreen /></QueryClientProvider>); }); };
  // Mais uma rodada: a aba espera também o pdv-settings (interruptor da loja) antes de aparecer.
  for (let i = 0; i < 4; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
  return tree;
}

function chaves(tree: any) {
  return tree.root.findByType("ScreenTabs").props.tabs.map((t: any) => t.key);
}
function temCondicional(tree: any) {
  return tree.root.findAllByProps({ testID: "aba-condicionais" }).length > 0;
}

beforeEach(() => {
  mockCondicionalLiberada = false;
  mockPedidoLiberado = false;
  mockUser = { id: "u1", is_staff: false };
  mockCompany = { id: "comp-1", plan: "essencial", module_overrides: {} };
  mockParams = {};
  __zerarCondicionalParaAbrir();
  mockRefreshMe.mockClear();
  mockRequest.mockReset();
  mockRequest.mockImplementation((path: string) => {
    if (path === "/auth/my-permissions") return Promise.resolve({ is_owner: true });
    // 29/11/2026: o interruptor "Venda condicional" da loja (Funções da loja) está ligado por padrão nestes testes.
    if (path.indexOf("/pdv-settings") >= 0) return Promise.resolve({ settings: { condicional_enabled: true } });
    return Promise.resolve({ orders: [], kpis: { abertos: 0 }, counts: {}, pagination: {} });
  });
});

describe("módulo próprio vendas.condicionais", () => {
  it("chave própria no Essencial, acompanha a permissão de Vendas, trava ligada", () => {
    expect(MODULO_CONDICIONAIS).toBe("vendas.condicionais");
    expect(MODULE_PLAN_MAP["vendas.condicionais"]).toBe("essencial");
    expect(PERM_TO_MODULES.vendas).toContain("vendas.condicionais");
    expect(PERM_TO_MODULES.pdv).not.toContain("vendas.condicionais");
    expect(CONDICIONAL_LIBERADA).toBe(true);
    expect(condicionalLiberada({ is_staff: false })).toBe(true);
    expect(condicionalLiberada({ is_staff: false }, false)).toBe(false);
    expect(condicionalLiberada({ is_staff: true })).toBe(true);
    expect(condicionalLiberada({ is_staff: false }, true)).toBe(true);
  });
});

describe("Vendas › aba Condicionais", () => {
  it("1. trava desligada (lojista): Vendas como hoje, sem aba, sem quebra, nenhuma ida a mais", async () => {
    const tree = await montar();
    expect(chaves(tree)).toEqual(["vendas", "ranking", "fechamentos"]);
    expect(tree.root.findByType("ScreenTabs").props.quebraNoCelular).toBe(false);
    expect(temCondicional(tree)).toBe(false);
    expect(mockRequest).not.toHaveBeenCalled();
    expect(mockRefreshMe).not.toHaveBeenCalled();
  });

  it("2. trava desligada com ?tab=condicionais: abre em Vendas", async () => {
    mockParams = { tab: "condicionais" };
    const tree = await montar();
    expect(tree.root.findByType("ScreenTabs").props.active).toBe("vendas");
    expect(temCondicional(tree)).toBe(false);
  });

  it("3. trava ligada mas override do módulo false: sem aba e sem quebra", async () => {
    mockCondicionalLiberada = true;
    mockCompany = { id: "comp-1", plan: "negocio", module_overrides: { "vendas.condicionais": false } };
    const tree = await montar();
    expect(chaves(tree)).toEqual(["vendas", "ranking", "fechamentos"]);
    expect(tree.root.findByType("ScreenTabs").props.quebraNoCelular).toBe(false);
  });

  it("4. trava ligada, membro sem a permissão de Vendas: sem aba", async () => {
    mockCondicionalLiberada = true;
    mockRequest.mockImplementation((path: string) => {
      if (path === "/auth/my-permissions") return Promise.resolve({ is_owner: false, permissions: { pdv: true } });
      return Promise.resolve({});
    });
    const tree = await montar();
    expect(chaves(tree)).toEqual(["vendas", "ranking", "fechamentos"]);
  });

  it("5a. 'Ver a condicional' do Caixa com Vendas JÁ montada: troca para a aba e abre o detalhe pelo id (não fica na lista)", async () => {
    mockCondicionalLiberada = true;
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const arvore = () => <QueryClientProvider client={qc}><VendasScreen /></QueryClientProvider>;
    let tree: any;
    await act(async () => { tree = renderer.create(arvore()); });
    for (let i = 0; i < 4; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    expect(tree.root.findByType("ScreenTabs").props.active).toBe("vendas");
    // O Caixa empurra /vendas?tab=condicionais&condicional=<id>&loja=<id>: só os parâmetros mudam.
    mockParams = { tab: "condicionais", condicional: "cond-33", loja: "comp-1" };
    await act(async () => { tree.update(arvore()); });
    for (let i = 0; i < 4; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    expect(tree.root.findByType("ScreenTabs").props.active).toBe("condicionais");
    expect(tree.root.findByType(AbaCondicionais).props.abrirId).toEqual({ id: "cond-33", loja: "comp-1" });
  });

  it("5d. Vendas MONTANDO já com o parâmetro (Caixa recarregado, Vendas ainda não montada): abre a gaveta da condicional guardada", async () => {
    mockCondicionalLiberada = true;
    mockParams = { tab: "condicionais", condicional: "cond-33", loja: "comp-1" };
    // Uma loja de verdade: com condicionais em aberto (a lista não é o estado vazio).
    mockRequest.mockImplementation((path: string) => {
      if (path === "/auth/my-permissions") return Promise.resolve({ is_owner: true });
      if (path.indexOf("/pdv-settings") >= 0) return Promise.resolve({ settings: { condicional_enabled: true } });
      return Promise.resolve({
        condicionais: [{ id: "cond-33", company_id: "comp-1", numero: 33, numero_exibicao: "C-0033", status: "aberta", situacao: "com_cliente", customer_name: "Marina", pecas: 2, valor_total: 100 }],
        counts: { em_aberto: 1, todas: 1 }, pagination: {},
      });
    });
    const tree = await montar();
    // O expo-router tira ?condicional= e ?loja= da URL depois de ler: a gaveta não pode fechar por isso.
    await tree.rerender();
    for (let i = 0; i < 3; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    expect(mockParams.condicional).toBeUndefined();
    expect(tree.root.findByType("ScreenTabs").props.active).toBe("condicionais");
    const gaveta = tree.root.findAllByProps({ testID: "gaveta-condicional" });
    expect(gaveta.length).toBeGreaterThan(0);
    expect(gaveta[0].props.condicionalId).toBe("cond-33");
    expect(gaveta[0].props.lojaId).toBe("comp-1");
  });

  it("5e. Vendas montando com a URL JÁ limpa (sem parâmetro), mas com o recado do aviso: abre a gaveta da condicional guardada", async () => {
    mockCondicionalLiberada = true;
    mockParams = {};
    pedirParaAbrirCondicional("cond-33", "comp-1");
    mockRequest.mockImplementation((path: string) => {
      if (path === "/auth/my-permissions") return Promise.resolve({ is_owner: true });
      if (path.indexOf("/pdv-settings") >= 0) return Promise.resolve({ settings: { condicional_enabled: true } });
      return Promise.resolve({
        condicionais: [{ id: "cond-33", company_id: "comp-1", numero: 33, numero_exibicao: "C-0033", status: "aberta", situacao: "com_cliente", customer_name: "Marina", pecas: 2, valor_total: 100 }],
        counts: { em_aberto: 1, todas: 1 }, pagination: {},
      });
    });
    const tree = await montar();
    expect(tree.root.findByType("ScreenTabs").props.active).toBe("condicionais");
    const gaveta = tree.root.findAllByProps({ testID: "gaveta-condicional" });
    expect(gaveta.length).toBeGreaterThan(0);
    expect(gaveta[0].props.condicionalId).toBe("cond-33");
    expect(gaveta[0].props.lojaId).toBe("comp-1");
  });

  it("5b. interruptor da loja desligado e nenhuma condicional aberta: a aba some", async () => {
    mockCondicionalLiberada = true;
    mockRequest.mockImplementation((path: string) => {
      if (path === "/auth/my-permissions") return Promise.resolve({ is_owner: true });
      if (path.indexOf("/pdv-settings") >= 0) return Promise.resolve({ settings: { condicional_enabled: false } });
      return Promise.resolve({ condicionais: [], counts: { em_aberto: 0, todas: 0 }, pagination: {} });
    });
    const tree = await montar();
    expect(chaves(tree)).toEqual(["vendas", "ranking", "fechamentos"]);
  });

  it("5c. interruptor desligado, mas ainda há condicional em aberto: a aba fica (nada sem saída)", async () => {
    mockCondicionalLiberada = true;
    mockRequest.mockImplementation((path: string) => {
      if (path === "/auth/my-permissions") return Promise.resolve({ is_owner: true });
      if (path.indexOf("/pdv-settings") >= 0) return Promise.resolve({ settings: { condicional_enabled: false } });
      return Promise.resolve({ condicionais: [], counts: { em_aberto: 2, todas: 2 }, pagination: {} });
    });
    const tree = await montar();
    expect(chaves(tree)).toEqual(["vendas", "condicionais", "ranking", "fechamentos"]);
  });

  it("5. trava ligada e módulo no plano: Condicionais é a segunda, com quebra no celular", async () => {
    mockCondicionalLiberada = true;
    const tree = await montar();
    expect(chaves(tree)).toEqual(["vendas", "condicionais", "ranking", "fechamentos"]);
    const abas = tree.root.findByType("ScreenTabs");
    expect(abas.props.quebraNoCelular).toBe(true);
    expect(abas.props.tabs[1]).toEqual({ key: "condicionais", label: "Condicionais", testID: "aba-vendas-condicionais" });
    expect(mockRefreshMe).toHaveBeenCalledTimes(1);

    act(() => { abas.props.onSelect("condicionais"); });
    expect(temCondicional(tree)).toBe(true);
    const hero = tree.root.findByType("ScreenHero");
    expect(hero.props.subtitle).toBe("Peças que as clientes levaram para experimentar. Nada é cobrado até ela decidir.");
    expect(hero.props.actions).toBeUndefined();
  });

  it("6. as duas travas ligadas: Vendas · Condicionais · Pedidos · Ranking · Fechamentos", async () => {
    mockCondicionalLiberada = true;
    mockPedidoLiberado = true;
    const tree = await montar();
    expect(chaves(tree)).toEqual(["vendas", "condicionais", "pedidos", "ranking", "fechamentos"]);
  });

  it("7. equipe Aura com as travas desligadas vê as duas abas (QA em produção)", async () => {
    mockUser = { id: "u1", is_staff: true };
    const tree = await montar();
    expect(chaves(tree)).toEqual(["vendas", "condicionais", "pedidos", "ranking", "fechamentos"]);
  });

  it("8. ?tab=condicionais com a aba liberada abre nela; estado vazio com o texto do mockup", async () => {
    mockCondicionalLiberada = true;
    mockParams = { tab: "condicionais" };
    const tree = await montar();
    expect(tree.root.findByType("ScreenTabs").props.active).toBe("condicionais");
    const textos = tree.root.findAll((n: any) => typeof n.props?.children === "string").map((n: any) => n.props.children);
    expect(textos).toContain("Nenhuma condicional por aqui");
    expect(textos).toContain("Quando uma cliente quiser levar peças para experimentar em casa, registre aqui. A loja sabe o que saiu, com quem está e até quando volta.");
    // Sem cadeado, sem convite e sem botão sem destino nesta fase.
    expect(tree.root.findAll((n: any) => n.type === "Icon").filter((n: any) => n.props.name === "lock").length).toBe(0);
  });
});
