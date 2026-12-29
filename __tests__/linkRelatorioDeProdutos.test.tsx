// /financeiro?tab=relatorios&categoria=…&de=…&ate=…&ordem=…: "Ver a categoria
// toda", no histórico do produto, abre o Relatório de produtos já no recorte,
// sem mudar o último modelo que a pessoa escolheu (29/12/2026).
import { abrirTela, irPara, mockMundo, mudarSessao, passar, porId, prepararOsTestes, type Tela } from "./__fixtures__/linksDosAtalhos/base";
import { ESPERA_PARA_LIMPAR_MS } from "@/components/AbrePeloLink";

jest.mock("@/hooks/useTransactions", () => ({ invalidateFinanceiroQueries: jest.fn(), useTransactionsApi: () => ({
  transactions: [], summary: {}, isLoading: false, isError: true, refetch: jest.fn(), isDemo: false, consolidatedBreakdown: [], consolidatedView: false,
}) }));
jest.mock("@/hooks/useResultadoDoPeriodo", () => ({ useResultadoDoPeriodo: () => ({ data: null }) }));
jest.mock("@/hooks/useEstoqueConsulta", () => ({ useEstoqueConsulta: () => ({ consulta: false, carregando: false, semCusto: false }) }));
jest.mock("@/hooks/useFinanceCategories", () => ({ useFinanceCategories: () => ({ lista: null }) }));
jest.mock("@/hooks/useCategories", () => ({ useCategories: () => ({ flattened: [{ category: { id: "K1", name: "Vestidos" }, breadcrumb: [{ name: "Vestidos" }] }] }) }));
jest.mock("@/hooks/useCompanyProfile", () => ({ useCompanyProfile: () => ({ profile: {} }) }));
const mockUrls: string[] = [];
jest.mock("@/services/api", () => {
  class ApiError extends Error { status = 0; data: any = null; code = null; }
  return { ApiError, BASE_URL: "", companiesApi: {}, employeesApi: { list: jest.fn(async () => ({ employees: [] })) }, pdvApi: {}, request: jest.fn(async (u: string) => {
    if (u.includes("/relatorios/produtos")) mockUrls.push(u);
    return { linhas: [], total_linhas: 0, totais: {}, cobertura_custo: null, escopo: "loja", pode_ver_custo: true, categorias_texto: [] };
  }) };
});
jest.mock("@/services/creditApi", () => ({ creditApi: {} }));
jest.mock("@/components/EmptyState", () => ({ EmptyState: () => null }));
jest.mock("@/components/AgentBanner", () => ({ AgentBanner: () => null }));
jest.mock("@/components/FinanceiroToolbar", () => ({ FinanceiroToolbar: () => null }));
jest.mock("@/components/screens/financeiro/TabVisaoGeral", () => ({ TabVisaoGeral: () => null }));
jest.mock("@/components/screens/financeiro/TabLancamentos", () => ({ TabLancamentos: () => null }));
jest.mock("@/components/screens/financeiro/quadro/ListaOuQuadro", () => ({ ListaOuQuadro: () => null }));
jest.mock("@/components/screens/financeiro/relatorios/BaixarRelatorio", () => ({ BaixarRelatorio: () => null }));
jest.mock("@/components/screens/financeiro/v2", () => ({ FinanceiroTopbar: () => null, TabReceitas: () => null, TabDespesas: () => null }));
jest.mock("@/components/screens/dashboard/ConsolidatedBreakdownCard", () => ({ ConsolidatedBreakdownCard: () => null }));
jest.mock("@/components/calendario-financeiro/AbaCalendario", () => ({ AbaCalendario: () => null, BotaoNovaConta: () => null, LARGURA_DO_CELULAR: 768 }));
import { act } from "react-test-renderer";
import FinanceiroScreen from "@/app/(tabs)/financeiro";
import { chaveDoModeloLembrado } from "@/utils/relatorioProdutos";

prepararOsTestes(["financeiro", "financeiro.relatorios"]);
beforeEach(() => { mockUrls.length = 0; window.localStorage.clear(); jest.setSystemTime(new Date("2026-12-29T15:00:00Z")); });

const LINK = { tab: "relatorios", categoria: "K1", de: "2026-11-29", ate: "2026-12-28", ordem: "faturamento" };
const chip = (t: Tela, m: string) => !!porId(t, "relatorio-modelo-" + m)[0]?.props.accessibilityState?.selected;
const pedido = (i = mockUrls.length - 1) => Object.fromEntries(new URLSearchParams(mockUrls[i].split("?")[1]));

test("abre com categoria, período e ordem, e só busca uma vez, já no recorte", async () => {
  const t = await abrirTela(FinanceiroScreen, LINK);
  await passar(50);
  expect(chip(t, "personalizado")).toBe(true);
  expect(mockUrls).toHaveLength(1);
  expect(pedido()).toMatchObject({ categoria: "K1", de: "2026-11-29", ate: "2026-12-28", ordem: "faturamento", direcao: "desc", agrupar: "produto" });
});

test("o último modelo da pessoa fica: nem abre nele, nem troca por este", async () => {
  const chave = chaveDoModeloLembrado("u1", "c1")!;
  window.localStorage.setItem(chave, "parados_30");
  const t = await abrirTela(FinanceiroScreen, LINK);
  await passar(1000);
  expect(chip(t, "personalizado")).toBe(true);
  expect(window.localStorage.getItem(chave)).toBe("parados_30");
  act(() => { t.unmount(); });
  const depois = await abrirTela(FinanceiroScreen, { tab: "relatorios" });
  expect(chip(depois, "parados_30")).toBe(true);
});

test("atendido, sai do endereço; o relatório continua no recorte e a aba também", async () => {
  const t = await abrirTela(FinanceiroScreen, LINK);
  expect(mockMundo.endereco.categoria).toBe("K1");
  await passar(ESPERA_PARA_LIMPAR_MS);
  expect(mockMundo.endereco).toMatchObject({ tab: "relatorios", categoria: "undefined", de: "undefined", ate: "undefined", ordem: "undefined" });
  await passar(1000);
  expect(chip(t, "personalizado")).toBe(true);
  expect(mockUrls).toHaveLength(1);
});

test("a tela montada duas vezes na navegação: a segunda também abre", async () => {
  const primeira = await abrirTela(FinanceiroScreen, LINK);
  act(() => { primeira.unmount(); });
  const t = await abrirTela(FinanceiroScreen, mockMundo.endereco);
  expect(chip(t, "personalizado")).toBe(true);
});

test("navegador frio: espera a loja e as permissões", async () => {
  window.localStorage.setItem(chaveDoModeloLembrado("u1", "c1")!, "parados_30");
  mockMundo.sessao = { ...mockMundo.sessao, prontos: false, company: null };
  const t = await abrirTela(FinanceiroScreen, LINK);
  await passar(2000);
  expect(mockUrls).toHaveLength(0);
  await mudarSessao({ company: { id: "c1", name: "Loja Um" } });
  await mudarSessao({ prontos: true });
  await passar(50);
  expect(chip(t, "personalizado")).toBe(true);
  expect(pedido(0).categoria).toBe("K1");
});

test("com a aba já aberta em outro modelo, o link vale", async () => {
  const t = await abrirTela(FinanceiroScreen, { tab: "relatorios" });
  expect(chip(t, "mais_vendidos")).toBe(true);
  await irPara({ ...LINK, ordem: "ultima_venda" });
  await passar(50);
  expect(chip(t, "personalizado")).toBe(true);
  expect(pedido()).toMatchObject({ categoria: "K1", ordem: "ultima_venda", direcao: "desc" });
});

test("sem a aba Relatórios: vai para a Visão geral e o endereço fica limpo", async () => {
  mockMundo.sessao = { ...mockMundo.sessao, mods: ["financeiro"] };
  const t = await abrirTela(FinanceiroScreen, LINK);
  await passar(1000);
  expect(porId(t, "relatorios-tab")).toHaveLength(0);
  expect(mockUrls).toHaveLength(0);
  expect(mockMundo.endereco.categoria).toBe("undefined");
});

test('"Todas as lojas" também abre: é leitura', async () => {
  mockMundo.sessao = { ...mockMundo.sessao, consolidado: true };
  const t = await abrirTela(FinanceiroScreen, LINK);
  await passar(50);
  expect(chip(t, "personalizado")).toBe(true);
  expect(pedido()).toMatchObject({ escopo: "grupo", categoria: "K1" });
});
