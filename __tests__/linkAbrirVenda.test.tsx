// /vendas?venda=<id>: aquela venda aberta, esteja ou não na lista (28/12/2026).
import { abrirTela, mockMundo, passar, porId, prepararOsTestes, provarOLink, type Tela } from "./__fixtures__/linksDosAtalhos/base";

const V = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1";
// loja -> vendas que o servidor conhece
const mockServidor: { vendas: Record<string, string[]>; atraso: number } = { vendas: {}, atraso: 0 };
const mockGet = jest.fn();
const mockLista: { sales: any[]; isLoading: boolean; filtros?: any } = { sales: [], isLoading: false };
jest.mock("@/services/api", () => ({ request: jest.fn(async () => ({})), salesApi: { list: jest.fn(), get: async (loja: string, id: string) => {
  mockGet(loja, id);
  if (mockServidor.atraso) await new Promise((r) => setTimeout(r, mockServidor.atraso));
  if (!(mockServidor.vendas[loja] || []).includes(id)) throw Object.assign(new Error("Venda nao encontrada"), { status: 404 });
  return { sale: { id }, items: [] };
} } }));
jest.mock("@/hooks/useSales", () => ({ ...jest.requireActual("@/hooks/useSales"),
  useSalesList: (f: any) => ((mockLista.filtros = f), { sales: mockLista.sales, stats: null, total: mockLista.sales.length, isLoading: mockLista.isLoading, isFetching: false, error: null, refetch: jest.fn(), breakdown: [], companyCount: 2 }),
  useHideSale: () => ({ hideSale: jest.fn(), isHiding: false }),
}));
jest.mock("@/hooks/useEstoqueConsulta", () => ({ useEstoqueConsulta: () => ({ semCusto: true }) }));
jest.mock("@/components/EmptyState", () => ({ EmptyState: () => null }));
jest.mock("@/components/ConfirmDialog", () => ({ ConfirmDialog: () => null }));
jest.mock("@/components/screens/vendas/SaleDetailModal", () => ({ SaleDetailModal: (p: any) => { const { View } = jest.requireActual("react-native"); return <View testID="stub-venda" {...{ dados: p }} />; } }));
jest.mock("@/components/screens/vendas/FechamentosTab", () => ({ FechamentosTab: () => null }));
jest.mock("@/components/screens/vendas/SalesRanking", () => ({ SalesRanking: () => null }));
jest.mock("@/components/screens/vendas/VendasFiltros", () => ({ VendasFiltros: () => null }));
jest.mock("@/components/screens/vendas/ListaDeVendas", () => ({ ListaDeVendas: () => null, PaginacaoDeVendas: () => null, PorEmpresa: () => null }));
jest.mock("@/components/screens/vendas/BaixarPlanilhaDeVendas", () => ({ BaixarPlanilhaDeVendas: () => null }));
jest.mock("@/components/screens/vendas/CabecalhoDeVendas", () => ({ CabecalhoDeVendas: () => null, AbasDeVendas: () => null }));
jest.mock("@/hooks/usePedidos", () => ({ useAbaPedidos: () => ({ visivel: false }), usePedidos: () => ({ numeros: null, isFetching: false, refetch: jest.fn() }) }));
jest.mock("@/components/screens/vendas/pedidos/AbaPedidos", () => ({ AbaPedidos: () => null }));
jest.mock("@/hooks/useAbaCondicionais", () => ({ useAbaCondicionais: () => ({ visivel: false }) }));
jest.mock("@/hooks/useCondicionais", () => ({ useCondicionais: () => ({ contagem: null }) }));
jest.mock("@/components/screens/vendas/condicionais/AbaCondicionais", () => ({ AbaCondicionais: () => null, TEXTOS_DAS_CONDICIONAIS: { aba: "", subtitulo: "" } }));
import VendasScreen from "@/app/(tabs)/vendas";
import { periodToRange } from "@/utils/vendasPeriodo";
const { toast } = jest.requireMock("@/components/Toast");

prepararOsTestes(["vendas"]);
beforeEach(() => { mockServidor.vendas = { c1: [V], c2: [] }; mockServidor.atraso = 0; mockLista.sales = []; mockLista.isLoading = false; });
const venda = (t: Tela) => porId(t, "stub-venda")[0].props.dados;

describe("uma loja", () => {
  provarOLink({
    tela: () => VendasScreen, link: { venda: V }, mod: "vendas",
    aberta: (t) => venda(t).visible && venda(t).saleId === V, fechar: (t) => venda(t).onClose(),
    noConsolidado: true, linkNoConsolidado: { venda: V, loja: "c1" },
  });
});

test("abre a venda que não está na lista, e só com ela na mão", async () => {
  mockServidor.atraso = 1000;
  const t = await abrirTela(VendasScreen, { venda: V });
  await passar(500);
  expect(venda(t).visible).toBe(false);
  await passar(600);
  expect(venda(t)).toMatchObject({ visible: true, saleId: V });
  expect(venda(t).companyId).toBeUndefined();
});

test("venda que não existe ou é de outra loja: avisa uma vez, limpa e a tela segue de pé", async () => {
  mockServidor.vendas = { c1: [], c2: [V] };
  const t = await abrirTela(VendasScreen, { venda: V });
  await passar(1500); // o app tenta uma segunda vez antes de desistir
  await passar(1000);
  expect(venda(t).visible).toBe(false);
  expect(toast.error).toHaveBeenCalledTimes(1);
  expect(toast.error).toHaveBeenCalledWith("Não deu para abrir a venda");
  expect(mockGet.mock.calls.every(([loja]) => loja === "c1")).toBe(true);
  expect(mockMundo.endereco.venda).toBe("undefined");
});

describe('"Todas as lojas"', () => {
  beforeEach(() => { mockServidor.vendas = { c1: [], c2: [V] }; mockMundo.sessao = { ...mockMundo.sessao, consolidado: true, company: null }; });

  test("com &loja=, abre na loja da venda", async () => {
    const t = await abrirTela(VendasScreen, { venda: V, loja: "c2" });
    expect(venda(t)).toMatchObject({ visible: true, saleId: V, companyId: "c2", companyName: "Loja Dois" });
  });
  test("sem &loja=, vale a loja da linha da lista", async () => {
    mockLista.sales = [{ id: V, company_id: "c2" }];
    expect(venda(await abrirTela(VendasScreen, { venda: V }))).toMatchObject({ visible: true, companyId: "c2" });
  });
  test("sem saber a loja, avisa em vez de adivinhar", async () => {
    const t = await abrirTela(VendasScreen, { venda: V });
    expect(venda(t).visible).toBe(false);
    expect(mockGet).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledTimes(1);
  });
});

test("sem a permissão, nem pergunta ao servidor", async () => {
  mockMundo.sessao = { ...mockMundo.sessao, mods: [] };
  await abrirTela(VendasScreen, { venda: V });
  expect(mockGet).not.toHaveBeenCalled();
});

describe("/vendas?periodo=: o \"Ver as vendas\" do Painel", () => {
  const inicio = (p: any) => periodToRange(p).from;

  test.each([["hoje", "today"], ["7dias", "week"], ["mes", "month"]])("%s abre a lista daquele período e limpa o endereço", async (link, periodo) => {
    await abrirTela(VendasScreen, { periodo: link });
    await passar(1000);
    expect(mockLista.filtros.date_from).toBe(inicio(periodo));
    expect(mockLista.filtros.status).toBe("all");
    expect(mockMundo.endereco.periodo).toBe("undefined");
  });

  test("vale em \"Todas as lojas\"", async () => {
    mockMundo.sessao = { ...mockMundo.sessao, consolidado: true, company: null };
    await abrirTela(VendasScreen, { periodo: "hoje" });
    await passar(1000);
    expect(mockLista.filtros.date_from).toBe(inicio("today"));
  });

  test("valor desconhecido: segue no mês", async () => {
    await abrirTela(VendasScreen, { periodo: "ano" });
    await passar(1000);
    expect(mockLista.filtros.date_from).toBe(inicio("month"));
  });
});
