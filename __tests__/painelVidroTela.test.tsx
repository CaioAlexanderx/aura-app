// ============================================================
// Painel no Vidro (28/12/2026): a tela inteira, com a rede simulada.
//   1. travas: sem "painel" nenhum número aparece e a pessoa sai da tela;
//      permissão carregando = tela vazia; o servidor nega = relê a permissão;
//   2. cada perfil vê só o que pode (estoque, vendas, crediário, calendário);
//   3. Todas as lojas: o que cria algo pergunta a loja antes;
//   4. números ao vivo, parados com a aba escondida; olho fechado esconde;
//   5. mês zerado, demonstração, servidor fora do ar.
// ============================================================
let mockAuth: any = {};
jest.mock("@/stores/auth", () => {
  const useAuthStore: any = (sel?: any) => (typeof sel === "function" ? sel(mockAuth) : mockAuth);
  useAuthStore.getState = () => mockAuth;
  useAuthStore.setState = jest.fn();
  return { useAuthStore };
});
let mockModulos = new Set<string>();
let mockProntos = true;
jest.mock("@/hooks/useVisibleModules", () => {
  const real = jest.requireActual("@/hooks/useVisibleModules");
  return {
    ...real, useVisibleModules: () => mockModulos, useVisibleModulesProntos: () => mockProntos,
    useModulosPorLoja: () => (mockAuth.availableCompanies || []).map((l: any) => ({ id: l.id, modulos: real.computeVisibleModules(l.plan, null, null) })),
  };
});
const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockRouter = { push: (...a: any[]) => mockPush(...a), replace: (...a: any[]) => mockReplace(...a) };
jest.mock("expo-router", () => ({ useRouter: () => mockRouter, router: mockRouter }));
jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
let mockLargura = 1400;
jest.mock("react-native", () => {
  const RN = jest.requireActual("react-native");
  return { ...RN, useWindowDimensions: () => ({ width: mockLargura, height: 900, scale: 1, fontScale: 1 }) };
});

const mockDashboard = jest.fn(); const mockAnalise = jest.fn(); const mockVendas = jest.fn();
const mockMeDash = jest.fn(); const mockMeAnalise = jest.fn(); const mockMeVendas = jest.fn(); const mockNotas = jest.fn();
jest.mock("@/services/api", () => ({
  dashboardApi: { aggregate: (...a: any[]) => mockDashboard(...a) },
  companiesApi: { salesAnalytics: (...a: any[]) => mockAnalise(...a) },
}));
jest.mock("@/services/meAggregates", () => ({
  meAggregatesApi: { dashboard: () => mockMeDash(), salesAnalytics: (...a: any[]) => mockMeAnalise(...a), sales: (...a: any[]) => mockMeVendas(...a) },
}));
jest.mock("@/services/salesApi", () => ({ salesApi: { list: (...a: any[]) => mockVendas(...a) } }));
jest.mock("@/services/nfceApi", () => ({ nfceApi: { list: (...a: any[]) => mockNotas(...a) } }));
let mockCal: any = {};
const mockUsarCal = jest.fn();
jest.mock("@/hooks/useCalendarioFinanceiro", () => ({ useCalendarioFinanceiro: (p: any) => { mockUsarCal(p); return p.enabled ? mockCal : {}; } }));
const mockRepor = jest.fn();
jest.mock("@/services/reporApi", () => ({ reporApi: { lista: (...a: any[]) => mockRepor(...a) } }));
let mockEstoque = { consulta: false, carregando: false };
const mockNaoFecham = jest.fn();
jest.mock("@/services/historicoProdutoApi", () => ({ historicoProdutoApi: { naoFecham: (...a: any[]) => mockNaoFecham(...a) } }));
jest.mock("@/hooks/useEstoqueConsulta", () => ({ useEstoqueConsulta: () => mockEstoque }));
let mockOlhoFechado = false;
jest.mock("@/stores/valoresOcultos", () => ({
  useValoresOcultos: () => ({ ocultos: mockOlhoFechado, oculto: mockOlhoFechado, alternar: jest.fn(), m: (t: string) => (mockOlhoFechado ? "R$ ••••" : t) }),
}));
const mockAbrirNaLoja = jest.fn();
jest.mock("@/components/personalizados/consolidado/PartesDoConsolidado", () => ({ useAbrirNaLoja: () => ({ abrir: (...a: any[]) => mockAbrirNaLoja(...a), abrindo: null }) }));
jest.mock("@/hooks/useCompanyProfile", () => ({ useCompanyProfile: () => ({ tradeName: "Loja Centro" }) }));
jest.mock("@/hooks/useNetworkStatus", () => ({ useNetworkStatus: () => ({ isOnline: true }) }));
jest.mock("@/hooks/useCheckin", () => ({ useCheckinGate: jest.fn() }));
let mockMei: any = { ehMei: false, companyId: null, grafico: null };
jest.mock("@/hooks/usePainelMei", () => ({ usePainelMei: () => mockMei }));
jest.mock("@/hooks/useLimiteDeNotas", () => ({ useAvisoDoLimiteNoPainel: () => ({ dados: null, aviso: null }) }));
const mockErro = jest.fn();
jest.mock("@/components/Toast", () => ({ toast: { error: (...a: any[]) => mockErro(...a), success: jest.fn(), info: jest.fn() } }));
jest.mock("@/components/TrialBanner", () => ({ TrialBanner: "TrialBanner" }));
jest.mock("@/components/AvisoDeAtrasoNoPainel", () => ({ AvisoDeAtrasoNoPainel: "AvisoDeAtraso" }));
jest.mock("@/components/billing/AvisoVenceHojeNoPainel", () => ({ AvisoVenceHojeNoPainel: "AvisoVenceHoje" }));
jest.mock("@/components/screens/nfe/LimiteDeNotas", () => ({ AvisoDoLimite: "AvisoDoLimite" }));
jest.mock("@/components/screens/dashboard/DashboardEmptyState", () => ({ DashboardEmptyState: "MesZerado" }));
jest.mock("@/components/screens/dashboard/FaixaNotaFiscalMei", () => ({ FaixaNotaFiscalMei: "FaixaMei" }));
jest.mock("@/components/screens/dashboard/ConsolidatedBreakdownCard", () => ({ ConsolidatedBreakdownCard: "PorLoja" }));
jest.mock("@/components/calendario-financeiro/CartaoCalendarioPainel", () => ({ CartaoCalendarioPainel: "Calendario" }));
jest.mock("@/components/onboarding/PrimeirosPassosCard", () => ({ PrimeirosPassosCard: "PrimeirosPassos" }));
jest.mock("@/components/onboarding/ConfigurarJuntosCard", () => ({ ConfigurarJuntosCard: "ConfigurarJuntos" }));
// A contagem dos números tem teste próprio (painelVidroMovimento); aqui eles já chegam no valor.
jest.mock("@/components/painel-vidro/movimento", () => {
  const { createElement } = jest.requireActual("react");
  return {
    ...jest.requireActual("@/components/painel-vidro/movimento"),
    NumeroQueConta: ({ valor, formata, style, testID }: any) => createElement(jest.requireActual("react-native").Text, { style, testID }, formata(valor)),
  };
});
jest.mock("@/components/painel-vidro/FilaDeAvisos", () => ({ FilaDeAvisos: "Fila" }));
jest.mock("@/components/painel-vidro/Aniversarios", () => ({ Aniversarios: "Aniversarios" }));
jest.mock("@/components/painel-vidro/QuemMaisVendeu", () => ({ QuemMaisVendeu: "Ranking" }));
jest.mock("@/components/painel-vidro/DataDoComercio", () => ({ DataDoComercio: "DataDoComercio" }));

import React from "react";
import renderer, { act } from "react-test-renderer";
import { QueryClient, QueryClientProvider, focusManager } from "@tanstack/react-query";
import DashboardScreen from "@/app/(tabs)/index";
import { computeVisibleModules } from "@/hooks/useVisibleModules";
import { TOM } from "@/components/painel-vidro/tons";
import { hojeEmSaoPaulo } from "@/components/calendario-financeiro/regras";

jest.setTimeout(60000);

const HOJE = hojeEmSaoPaulo();
const NUMEROS = { net: 2652.2, revenue: 5171.8, expenses: 2519.6, salesToday: 742.6, salesCountToday: 6, recentSales: [{ id: "x", customer: "Ana", amount: 10, time: "10:00" }] };
const ANALISE = { summary: { total_sales: 41, total_revenue: 5171.8, avg_ticket: 126.14 }, series: [], by_payment: [] };
const VENDA = { id: "v1", created_at: HOJE + "T00:00:01-03:00", total_amount: 156.8, type: "sale", status: "completed", payment_method: "pix", customer: null };
const LOJAS = [{ id: "A", trade_name: "Loja Centro", is_primary: true }, { id: "B", trade_name: "Loja Norte" }];

async function flush(n = 6) { for (let i = 0; i < n; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); }
const porId = (t: any, id: string) => t.root.findAll((n: any) => n.props && n.props.testID === id)[0];
const tem = (t: any, id: string) => !!porId(t, id);
const temPeca = (t: any, nome: string) => t.root.findAll((n: any) => n.type === nome).length > 0;
const textoDe = (t: any): string => {
  const out: string[] = [];
  const anda = (n: any) => { if (n == null) return; if (typeof n === "string") out.push(n); else if (Array.isArray(n)) n.forEach(anda); else anda(n.children); };
  anda(t.toJSON());
  return out.join("");
};
const atalhos = (t: any): string[] => [...new Set<string>(t.root.findAll((n: any) => typeof n.props?.testID === "string" && n.props.testID.startsWith("atalho-")).map((n: any) => n.props.testID.slice(7)))];
const apertar = (t: any, id: string) => act(async () => { porId(t, id).props.onPress(); });

const montadas: { tree: any; qc: QueryClient }[] = [];
async function montar() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0 } } });
  let tree: any;
  await act(async () => { tree = renderer.create(<QueryClientProvider client={qc}><DashboardScreen /></QueryClientProvider>); });
  await flush();
  montadas.push({ tree, qc });
  return { tree, qc };
}
const consolidado = () => { mockAuth = { ...mockAuth, company: null, consolidatedView: true, availableCompanies: LOJAS, companyCount: 2 }; };
const membro = (permissions: any) => computeVisibleModules("negocio", null, { is_owner: false, permissions });

beforeEach(() => {
  jest.clearAllMocks();
  mockAuth = { user: { name: "Marina Teste" }, company: { id: "A", trade_name: "Loja Centro", plan: "negocio" }, token: "t", isDemo: false, consolidatedView: false, companyCount: 1, availableCompanies: [LOJAS[0]], loadCompanies: jest.fn(), switchCompany: jest.fn(() => Promise.resolve()) };
  mockModulos = computeVisibleModules("negocio", null, null);
  mockRepor.mockResolvedValue({ totais: { a_pedir: 0 }, grupos: [] });
  mockNaoFecham.mockResolvedValue({ total: 0, itens: [] });
  mockProntos = true; mockLargura = 1400; mockOlhoFechado = false;
  mockEstoque = { consulta: false, carregando: false };
  mockMei = { ehMei: false, companyId: null, grafico: null };
  mockCal = { data: { periodo: {}, hoje: HOJE, contas: [], crediario: null, atrasadas: { contas: [], parcelas: [], n_contas: 0, n_parcelas: 0, total: 0 } } };
  mockDashboard.mockResolvedValue(NUMEROS); mockAnalise.mockResolvedValue(ANALISE); mockVendas.mockResolvedValue({ sales: [VENDA], total: 1 });
  mockMeDash.mockResolvedValue({ ...NUMEROS, breakdown: [{ company_id: "A" }] }); mockMeAnalise.mockResolvedValue(ANALISE);
  mockMeVendas.mockResolvedValue({ sales: [{ ...VENDA, company_id: "B", company_name: "Loja Norte" }], total: 1 });
  mockNotas.mockResolvedValue({ emissions: [] });
});
afterEach(() => { montadas.splice(0).forEach(({ tree, qc }) => { act(() => tree.unmount()); qc.clear(); }); focusManager.setFocused(undefined as any); });

describe("travas", () => {
  const semNada = (tree: any) => {
    expect(tem(tree, "painel-fechado")).toBe(true);
    expect(textoDe(tree)).toBe("");
    expect(tem(tree, "painel-corpo")).toBe(false);
    expect(mockVendas).not.toHaveBeenCalled();
    expect(mockAnalise).not.toHaveBeenCalled();
    expect(mockNotas).not.toHaveBeenCalled();
    expect(mockUsarCal.mock.calls.every(([p]) => p.enabled === false)).toBe(true);
  };
  test("funcionária sem o Painel: nada na tela, vai ao Caixa", async () => {
    mockModulos = membro({ painel: false, pdv: true, estoque: true, vendas: true });
    expect(mockModulos.has("painel")).toBe(false);
    const { tree } = await montar();
    semNada(tree);
    expect(mockReplace).toHaveBeenCalledWith("/pdv");
  });
  test("permissão ainda carregando: tela vazia, mesmo com o plano liberando", async () => {
    mockProntos = false;
    const { tree } = await montar();
    semNada(tree);
    expect(mockReplace).not.toHaveBeenCalled();
  });
  test("o dono tirou o Painel com a tela aberta: relê a permissão, sem aviso de erro", async () => {
    mockDashboard.mockRejectedValue(Object.assign(new Error("negado"), { data: { code: "SEM_ACESSO_AO_PAINEL" } }));
    const espia = jest.spyOn(QueryClient.prototype, "invalidateQueries");
    const { tree } = await montar();
    await flush(10);
    expect(espia).toHaveBeenCalledWith({ queryKey: ["my-permissions"] });
    expect(mockErro).not.toHaveBeenCalled();
    // Mesmo que a releitura demore, nada do Painel fica à vista.
    expect(tem(tree, "painel-fechado")).toBe(true);
    expect(textoDe(tree)).toBe("");
    espia.mockRestore();
  });
  test("a permissão muda com a tela aberta: some tudo e a pessoa sai", async () => {
    const { tree, qc } = await montar();
    expect(tem(tree, "painel-corpo")).toBe(true);
    mockModulos = membro({ painel: false, pdv: true });
    await act(async () => { tree.update(<QueryClientProvider client={qc}><DashboardScreen /></QueryClientProvider>); });
    expect(textoDe(tree)).toBe("");
    expect(mockReplace).toHaveBeenCalledWith("/pdv");
  });
});

describe("a dona, no Negócio", () => {
  test("mostra os números do /dashboard, os 8 atalhos e a projeção", async () => {
    const { tree } = await montar();
    const t = textoDe(tree);
    expect(t).toContain("2.652,20");
    expect(t).toContain("742,60");
    expect(t).toContain("Saldo previsto no dia ");
    expect(t).not.toContain("Editar atalhos");
    expect(atalhos(tree)).toEqual(["produto", "chegou", "etiquetas", "importar", "receber", "troca", "cliente", "despesa"]);
    ["Calendario", "Aniversarios", "Ranking", "DataDoComercio", "Fila", "PrimeirosPassos", "ConfigurarJuntos", "AvisoDeAtraso"].forEach((p) => expect(temPeca(tree, p)).toBe(true));
    expect(temPeca(tree, "PorLoja")).toBe(false);
  });
  test("os toques levam direto à ação", async () => {
    const { tree } = await montar();
    await apertar(tree, "atalho-produto");
    expect(mockPush).toHaveBeenLastCalledWith("/estoque?novo=produto");
    await apertar(tree, "painel-nova-venda");
    expect(mockPush).toHaveBeenLastCalledWith("/pdv");
    expect(mockAbrirNaLoja).not.toHaveBeenCalled();
  });
  test("uma loja só não mostra pílula de loja; com duas, troca", async () => {
    let { tree } = await montar();
    expect(tem(tree, "painel-loja-all")).toBe(false);
    mockAuth = { ...mockAuth, availableCompanies: LOJAS, companyCount: 2 };
    ({ tree } = await montar());
    await apertar(tree, "painel-loja-all");
    expect(mockAuth.switchCompany).toHaveBeenCalledWith("all");
  });
  test("olho fechado: nenhum valor em reais na tela", async () => {
    mockOlhoFechado = true;
    const { tree } = await montar();
    ["2.652,20", "5.171,80", "742,60", "156,80", "126,14"].forEach((v) => expect(textoDe(tree)).not.toContain(v));
  });
});

describe("cada perfil vê só o que pode", () => {
  test("com o Painel, sem Vendas, Financeiro e Estoque: sem lista de vendas do servidor, sem calendário", async () => {
    mockModulos = membro({ painel: true, pdv: true, estoque: false, vendas: false, financeiro: false, clientes: false, nfe: false });
    const { tree } = await montar();
    expect(mockVendas).not.toHaveBeenCalled();
    expect(mockNotas).not.toHaveBeenCalled();
    expect(temPeca(tree, "Calendario")).toBe(false);
    expect(atalhos(tree)).toEqual(["troca"]);
    expect(textoDe(tree)).not.toContain("Tudo em dia");
  });
  test("sem o Caixa, sem o botão Nova venda", async () => {
    mockModulos = new Set([...mockModulos].filter((m) => m !== "pdv"));
    const { tree } = await montar();
    expect(tem(tree, "painel-nova-venda")).toBe(false);
  });
  test("estoque só consulta: nenhum atalho muda o estoque, nem a promoção", async () => {
    mockEstoque = { consulta: true, carregando: false };
    const { tree } = await montar();
    ["produto", "chegou", "etiquetas", "importar"].forEach((c) => expect(atalhos(tree)).not.toContain(c));
    expect(tree.root.findAll((n: any) => n.type === "DataDoComercio")[0].props.podePromocao).toBe(false);
  });
});

describe("Todas as lojas", () => {
  test("atalho e Nova venda perguntam a loja antes de abrir", async () => {
    consolidado();
    const { tree } = await montar();
    expect(mockDashboard).not.toHaveBeenCalled();
    expect(textoDe(tree)).toContain("somando as 2 lojas");
    for (const [id, link] of [["atalho-produto", "/estoque?novo=produto"], ["painel-nova-venda", "/pdv"]]) {
      await apertar(tree, id);
      expect(textoDe(tree)).toContain("Em qual loja?");
      const loja = tree.root.findAll((n: any) => typeof n.props?.onEscolher === "function")[0];
      expect(loja.props.lojas).toEqual([{ id: "A", nome: "Loja Centro" }, { id: "B", nome: "Loja Norte" }]);
      await act(async () => { loja.props.onEscolher("B"); });
      expect(mockAbrirNaLoja).toHaveBeenLastCalledWith("B", link, "B");
    }
    expect(mockPush).not.toHaveBeenCalled();
  });
  test("mostra cada loja; some o que é de uma loja só", async () => {
    consolidado();
    const { tree } = await montar();
    expect(temPeca(tree, "PorLoja")).toBe(true);
    // As cores do Painel, não o verde e o vermelho de fábrica do Financeiro.
    const { TOM } = require("@/components/painel-vidro/tons");
    expect(tree.root.findAll((n: any) => n.type === "PorLoja")[0].props.cores).toEqual({ bom: TOM.bom.texto, ruim: TOM.ruim.texto });
    expect(textoDe(tree)).toContain("Loja Norte");
    ["Fila", "PrimeirosPassos", "ConfigurarJuntos", "Ranking", "DataDoComercio"].forEach((p) => expect(temPeca(tree, p)).toBe(false));
    expect(mockNotas).not.toHaveBeenCalled();
  });
});

describe("cor e comparação", () => {
  const ler = (t: any, id: string) => { const n = porId(t, id); if (!n) return null; const o: string[] = []; const anda = (x: any) => { if (typeof x === "string") o.push(x); else (x.children || []).forEach(anda); }; anda(n); return [...new Set(o)].join(" "); };
  test("com o número de antes, o selo aparece no topo e em Hoje; em 7 dias e Mês ele pede a comparação", async () => {
    mockDashboard.mockResolvedValue({ ...NUMEROS, salesTodayPrev: 629.4 });
    mockAnalise.mockResolvedValue({ ...ANALISE, comparacao: { total_revenue: 5622 } });
    const { tree } = await montar();
    expect(ler(tree, "painel-selo")).toMatch(/^18% contra [ao] /);
    expect(mockAnalise).toHaveBeenLastCalledWith("A", "month", "day", true);
    expect(ler(tree, "resultado-selo")).toBe("No azul");
    expect(ler(tree, "apoio-selo-Vendido no mês")).toBe("8%");
    // O que explica o selo vem logo abaixo dele, antes de quantas vendas foram.
    expect(ler(tree, "apoio-Vendido no mês")).toMatch(/8%.*contra .*vendas, recebidas/);
    await apertar(tree, "resultado-hoje"); await flush();
    expect(ler(tree, "resultado-selo")).toBe("18%");
    expect(mockAnalise).toHaveBeenLastCalledWith("A", "today", "day", false);
  });
  test("servidor antigo, sem o número: nenhum selo de comparação", async () => {
    const { tree } = await montar();
    expect(tem(tree, "painel-selo")).toBe(false);
    expect(tem(tree, "apoio-selo-Vendido no mês")).toBe(false);
    expect(textoDe(tree)).not.toContain("contra ");
  });
  test("olho fechado: nem selo, nem a barra do que entrou e saiu", async () => {
    mockOlhoFechado = true;
    mockDashboard.mockResolvedValue({ ...NUMEROS, salesTodayPrev: 629.4 });
    mockAnalise.mockResolvedValue({ ...ANALISE, comparacao: { total_revenue: 5622 } });
    const { tree } = await montar();
    ["painel-selo", "resultado-selo", "resultado-entrou-saiu", "apoio-selo-Vendido no mês"].forEach((id) => expect(tem(tree, id)).toBe(false));
    expect(textoDe(tree)).not.toContain("contra ");
  });
  test("as muletas de texto saíram", async () => {
    const { tree } = await montar();
    ["Entrou menos saiu", "A última saiu", "a última há"].forEach((t) => expect(textoDe(tree)).not.toContain(t));
    expect(textoDe(tree)).toContain("Saldo do mês");
    expect(textoDe(tree)).toMatch(/5\.171,80 recebidos[\s\S]*2\.519,60 pagos/);
    expect(textoDe(tree)).not.toMatch(/entraram|saíram/);
    expect(textoDe(tree)).toMatch(/vendas, recebidas\u00A0ou\u00A0a\u00A0receber/);
  });
});

describe("ao vivo", () => {
  test("pede números novos de minuto em minuto, e para com a aba escondida", async () => {
    const { qc } = await montar();
    const chaves = ["dashboard", "salesAnalytics", "painel-vendas"];
    chaves.forEach((c) => {
      const o: any = qc.getQueryCache().findAll({ queryKey: [c] })[0].observers[0].options;
      expect(o.refetchInterval).toBe(60_000);
      expect(o.refetchIntervalInBackground).toBe(false);
    });
  });
  test("uma atualização que falha não apaga os números nem avisa", async () => {
    const { tree, qc } = await montar();
    mockDashboard.mockRejectedValue(new Error("fora do ar"));
    await act(async () => { await qc.refetchQueries({ queryKey: ["dashboard"] }); });
    await flush(4);
    expect(textoDe(tree)).toContain("2.652,20");
    expect(mockErro).not.toHaveBeenCalled();
  });
  test("servidor fora do ar na abertura: avisa e não mostra zero como se fosse número", async () => {
    mockDashboard.mockRejectedValue(new Error("fora do ar"));
    const { tree } = await montar();
    await flush(10);
    expect(mockErro).toHaveBeenCalledTimes(1);
    expect(textoDe(tree)).not.toContain("0,00 recebidos");
    expect(textoDe(tree)).not.toContain("Ainda sem vendas hoje");
    expect(temPeca(tree, "MesZerado")).toBe(false);
  });
});

describe("outros momentos", () => {
  test("mês zerado: a tela de começo, com o calendário; sem Resultado", async () => {
    mockDashboard.mockResolvedValue({ net: 0, revenue: 0, expenses: 0, salesToday: 0, salesCountToday: 0, recentSales: [] });
    const { tree } = await montar();
    expect(temPeca(tree, "MesZerado")).toBe(true);
    expect(temPeca(tree, "Calendario")).toBe(true);
    expect(tem(tree, "painel-corpo")).toBe(false);
    expect(atalhos(tree).length).toBe(8);
  });
  test("demonstração: dados ilustrativos, sem pedir nada ao servidor", async () => {
    mockAuth = { ...mockAuth, isDemo: true };
    const { tree } = await montar();
    expect(textoDe(tree)).toContain("Modo demonstrativo · dados ilustrativos");
    [mockDashboard, mockAnalise, mockVendas, mockNotas].forEach((f) => expect(f).not.toHaveBeenCalled());
    ["Calendario", "Fila", "DataDoComercio", "Aniversarios"].forEach((p) => expect(temPeca(tree, p)).toBe(false));
  });
  test("no celular, a mesma tela", async () => {
    mockLargura = 390;
    const { tree } = await montar();
    expect(tem(tree, "painel-corpo")).toBe(true);
    expect(atalhos(tree).length).toBe(8);
  });
});

describe("itens no mínimo", () => {
  const LISTA = { totais: { a_pedir: 2 }, grupos: [{ id: "g", fornecedor: { id: "f" }, pedido: null, itens: [{ loja: { company_id: "A", nome: "Loja Centro" } }, { loja: { company_id: "A", nome: "Loja Centro" } }] }] };
  test("quem vê o Estoque vê a linha", async () => {
    mockRepor.mockResolvedValue(LISTA);
    const { tree } = await montar();
    expect(textoDe(tree)).toContain("2 itens no mínimo");
    expect(mockRepor).toHaveBeenCalledWith("A", expect.objectContaining({ grupo: false }));
  });
  test("sem Estoque, o pedido nem é feito", async () => {
    mockRepor.mockResolvedValue(LISTA);
    mockModulos = membro({ painel: true, vendas: true });
    const { tree } = await montar();
    expect(textoDe(tree)).not.toContain("no mínimo");
    expect(mockRepor).not.toHaveBeenCalled();
  });
  test("o servidor nega ou falha: sem linha e sem aviso de erro", async () => {
    mockRepor.mockRejectedValue(Object.assign(new Error("x"), { status: 403 }));
    const { tree } = await montar();
    expect(textoDe(tree)).not.toContain("no mínimo");
    expect(mockErro).not.toHaveBeenCalled();
  });
});

describe("Todas as lojas: os atalhos seguem o plano de cada loja", () => {
  const comPlanos = (a: string, b: string) => {
    consolidado();
    mockModulos = computeVisibleModules(undefined, null, null); // sem empresa atual, como no app
    mockAuth.availableCompanies = [{ ...LOJAS[0], plan: a }, { ...LOJAS[1], plan: b }];
  };
  test("Negócio continua com Receber parcela, e só pergunta entre as lojas que têm crediário", async () => {
    comPlanos("negocio", "essencial");
    const { tree } = await montar();
    expect(atalhos(tree)).toContain("receber");
    expect(atalhos(tree)).not.toContain("nota");
    await apertar(tree, "atalho-receber");
    expect(tem(tree, "painel-abrir-em-A")).toBe(true);
    expect(tem(tree, "painel-abrir-em-B")).toBe(false);
    expect(textoDe(tree)).toContain("Agora não");
    await apertar(tree, "atalho-cliente");
    expect(tem(tree, "painel-abrir-em-B")).toBe(true);
  });
  test("nenhuma loja com crediário: sem o atalho", async () => {
    comPlanos("essencial", "essencial");
    const { tree } = await montar();
    expect(atalhos(tree)).not.toContain("receber");
  });
});

describe("resultado negativo", () => {
  test("sinal antes do R$, em framboesa; de olho fechado, nem o sinal nem a cor", async () => {
    mockDashboard.mockResolvedValue({ ...NUMEROS, net: -2729.9 });
    const cor = (t: any) => JSON.stringify(porId(t, "resultado-valor").props.style).includes(TOM.ruim.texto);
    let { tree } = await montar();
    expect(textoDe(tree)).toContain("− R$ 2.729,90");
    expect(cor(tree)).toBe(true);
    mockOlhoFechado = true;
    ({ tree } = await montar());
    expect(textoDe(tree)).not.toContain("−");
    expect(cor(tree)).toBe(false);
  });
});

describe("estoque que não fecha", () => {
  const ITEM = { produto: "P1", loja: "A", nomeDaLoja: "Loja Centro", nome: "Vestido midi floral", diferenca: -2, ultima: null };
  test("um só abre o histórico dele; vários, os Alertas; só pede o total", async () => {
    mockNaoFecham.mockResolvedValue({ total: 1, itens: [ITEM] });
    const { tree } = await montar();
    expect(mockNaoFecham).toHaveBeenCalledWith("A", { todas: false, limite: 1 });
    expect(textoDe(tree)).toContain("1 produto com estoque que não fecha");
    await apertar(tree, "precisa-nao-fecha");
    expect(mockPush).toHaveBeenCalledWith("/estoque/historico?produto=P1");
    mockNaoFecham.mockResolvedValue({ total: 3, itens: [ITEM] });
    const outra = await montar();
    expect(textoDe(outra.tree)).toContain("3 produtos com estoque que não fecha");
    await apertar(outra.tree, "precisa-nao-fecha");
    expect(mockPush).toHaveBeenLastCalledWith("/estoque?aba=alertas");
  });
  test("Todas as lojas: uma linha com o total do grupo", async () => {
    consolidado(); mockNaoFecham.mockResolvedValue({ total: 2, itens: [ITEM] });
    const { tree } = await montar();
    expect(mockNaoFecham).toHaveBeenCalledWith("A", { todas: true, limite: 1 });
    expect(tem(tree, "precisa-nao-fecha")).toBe(true);
  });
  test("falhou ou não respondeu: o Painel fica igual, sem esperar e sem aviso", async () => {
    mockNaoFecham.mockRejectedValue(new Error("fora do ar"));
    const { tree } = await montar();
    expect(textoDe(tree)).toContain("Tudo em dia por aqui."); expect(mockErro).not.toHaveBeenCalled();
    mockNaoFecham.mockReturnValue(new Promise(() => {}));
    const outra = await montar();
    expect(textoDe(outra.tree)).toContain("Tudo em dia por aqui.");
  });
  test("estoque só consulta: nem pergunta", async () => {
    mockEstoque = { consulta: true, carregando: false };
    await montar();
    expect(mockNaoFecham).not.toHaveBeenCalled();
  });
});
