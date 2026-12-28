// ============================================================
// Repor estoque (28/12/2026) na tela do Estoque: um número só na página
// (frase do topo, cartão e aba Alertas), a entrada que some sem o servidor, e
// o link do aviso, que abre o pedido, fica limpo ao fechar e abre de novo.
// ============================================================
import React from "react";
import TestRenderer, { act } from "react-test-renderer";

jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: () => null, default: () => null }));
jest.mock("@/components/Icon", () => ({ Icon: () => null }));
jest.mock("@/components/Toast", () => ({ toast: { error: jest.fn(), success: jest.fn(), info: jest.fn() } }));

let mockParams: any = {};
const mockSetParams = jest.fn();
const mockLista = jest.fn();
jest.mock("@/services/reporApi", () => ({ reporApi: { lista: (...a: any[]) => mockLista(...a) } }));
jest.mock("@/components/screens/estoque/repor/ReporEstoqueModal", () => {
  const { View } = jest.requireActual("react-native");
  return { ReporEstoqueModal: (props: any) => <View testID="stub-repor" {...{ dados: props }} /> };
});
const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockBack = jest.fn();
jest.mock("expo-router", () => {
  const r = { push: mockPush, replace: mockReplace, back: mockBack, canGoBack: () => true, navigate: mockPush, setParams: (...a: any[]) => mockSetParams(...a) };
  return {
    router: r,
    useRouter: () => r,
    useLocalSearchParams: () => mockParams,
    useNavigation: () => ({ getState: () => ({ index: 0, routes: [] }) }),
    useSegments: () => ["(tabs)", "estoque"],
    usePathname: () => "/estoque",
    useFocusEffect: () => {},
    Link: "Link",
  };
});

// WebPortal: passa-adiante (o portal no document.body não aparece no
// renderer). O `active` continua decidindo se monta.
jest.mock("@/components/WebPortal", () => ({
  WebPortal: ({ active, children }: any) => (active ? children : null),
}));

// ── Hooks de dados ─────────────────────────────────────────────
const mockProdutoBase = {
  id: "p1", name: "Bota Cano Curto", price: 100, cost: 50, stock: 3, minStock: 1,
  category: "Calçados", unit: "un", barcode: "", sku: "", code: "", created_at: "2026-11-01T10:00:00Z",
};
// Bota no mínimo; Sandália zerada e SEM mínimo (não conta); Conserto é serviço.
const mockProdutos = [
  { ...mockProdutoBase, stock: 1, minStock: 1 },
  { ...mockProdutoBase, id: "p2", name: "Sandália", stock: 0, minStock: 0 },
  { ...mockProdutoBase, id: "p3", name: "Conserto", stock: 0, minStock: 0, unit: "srv" },
];
const mockEstado = { semProdutos: false, demo: false, consulta: false };
jest.mock("@/hooks/useProducts", () => ({
  useProducts: () => ({
    products: mockProdutos, categories: ["Calçados"], isLoading: false, isDemo: mockEstado.demo,
    deleteProduct: jest.fn(), bulkDeleteProducts: jest.fn(), mergeSuggestion: null,
    clearMergeSuggestion: jest.fn(), updateProduct: jest.fn(),
  }),
}));

const mockFeminino = {
  id: "cat-feminino", company_id: "c1", type: "product", parent_id: null, name: "Feminino",
  slug: "feminino", path: "/feminino", depth: 0, sort_order: 0, banner_url: null,
  product_count: 0, product_count_total: 4, children: [],
};
const mockMasculino = { ...mockFeminino, id: "cat-masculino", name: "Masculino", slug: "masculino", path: "/masculino" };
const mockCreate = jest.fn().mockResolvedValue(undefined);
const mockRename = jest.fn().mockResolvedValue(undefined);
const mockMove = jest.fn().mockResolvedValue(undefined);
const mockRemove = jest.fn().mockResolvedValue(null);
jest.mock("@/hooks/useCategories", () => {
  const actual = jest.requireActual("@/hooks/useCategories");
  return {
    ...actual,
    useCategories: () => ({
      tree: [mockFeminino, mockMasculino], flattened: [mockFeminino, mockMasculino].map((category) => ({ category, breadcrumb: [] })), isLoading: false,
      create: mockCreate, isCreating: false, refetch: jest.fn(),
    }),
  };
});
jest.mock("@/hooks/useCategoryTree", () => ({
  useCategoryTree: () => ({
    rename: mockRename, isRenaming: false, remove: mockRemove, isRemoving: false,
    move: mockMove, isMoving: false, merge: jest.fn(), reorder: jest.fn(), cloneFrom: jest.fn(),
  }),
}));
jest.mock("@/hooks/useBannerDeCategoria", () => ({
  useBannerDeCategoria: () => ({ escolherEEnviar: jest.fn(), remover: { mutateAsync: jest.fn() }, enviando: false }),
}));
jest.mock("@/hooks/useProductCategories", () => ({ useProductCategories: () => ({ categoryNames: ["Calçados"], categories: [], refetch: jest.fn() }) }));
jest.mock("@/hooks/useEstoqueConsulta", () => ({ useEstoqueConsulta: () => ({ consulta: mockEstado.consulta, carregando: false, semCusto: false }) }));
jest.mock("@/hooks/usePdvSettings", () => ({ usePdvSettings: () => ({ settings: {} }) }));
jest.mock("@/hooks/useVisibleModules", () => {
  const actual = jest.requireActual("@/hooks/useVisibleModules");
  return { ...actual, useVisibleModules: () => new Set(["estoque", "configuracoes", "conferencia_estoque"]) };
});
const mockEscolherArquivo = jest.fn();
const mockImport = { aberto: false };
jest.mock("@/hooks/useImportProdutos", () => ({
  useImportProdutos: () => ({
    aberto: mockImport.aberto, ocupado: false, escolherArquivo: mockEscolherArquivo,
    fase: mockImport.aberto ? "lendo" : "fechado", fechar: jest.fn(),
  }),
}));
jest.mock("@/hooks/useReajusteDisponivel", () => ({ useReajusteDisponivel: () => false }));
jest.mock("@/hooks/useUltimosReajustes", () => ({ useUltimosReajustes: () => false, ultimosReajustesQueryKey: (id: string) => ["ultimos", id] }));
jest.mock("@/hooks/useEmiteNfse", () => ({ useEmiteNfse: () => false }));
jest.mock("@/components/screens/estoque/useEstoquePremiumStyles", () => ({ useEstoquePremiumStyles: () => {} }));

// ── Componentes pesados da tela: stubs ─────────────────────────
jest.mock("@/components/screens/estoque/ImportPlanilhaModal", () => ({ ImportPlanilhaModal: () => null }));
// Marcadores que guardam as props recebidas (os modais do E1/E2/A8).
jest.mock("@/components/screens/estoque/chegou/ChegouMercadoriaModal", () => {
  const { View } = jest.requireActual("react-native");
  return { ChegouMercadoriaModal: (props: any) => <View testID="stub-chegou" {...{ dados: props }} /> };
});
jest.mock("@/components/screens/estoque/ItemFormModal", () => {
  const { View } = jest.requireActual("react-native");
  return { ItemFormModal: (props: any) => <View testID="stub-item-form" {...{ dados: props }} /> };
});
jest.mock("@/components/screens/estoque/ProductRow", () => ({ ProductRow: () => null }));
jest.mock("@/components/PrintLabels", () => ({ PrintLabels: () => null }));
jest.mock("@/components/MergeDuplicatesModal", () => ({ MergeDuplicatesModal: () => null }));
jest.mock("@/components/QuickBatchProductsModal", () => {
  const { View } = jest.requireActual("react-native");
  return { QuickBatchProductsModal: (props: any) => <View testID="stub-lista" {...{ dados: props }} /> };
});
jest.mock("@/components/screens/estoque/DanfeImportModal", () => ({ DanfeImportModal: () => null }));
jest.mock("@/components/LinkProductModal", () => ({ LinkProductModal: () => null }));
jest.mock("@/components/screens/estoque/ConvitePlanilha", () => ({ ConvitePlanilha: () => null }));
jest.mock("@/components/screens/estoque/EstoqueKpiStrip", () => {
  const { View } = jest.requireActual("react-native");
  return { EstoqueKpiStrip: (props: any) => <View testID="stub-kpi" {...{ dados: props }} /> };
});
jest.mock("@/components/screens/estoque/CategoryDropdownWeb", () => ({ CategoryDropdownWeb: () => null }));
jest.mock("@/components/screens/estoque/ProductTableWeb", () => ({ ProductTableWeb: () => null }));
jest.mock("@/components/screens/estoque/ProductGridWeb", () => ({ ProductGridWeb: () => null }));
jest.mock("@/components/screens/estoque/EntradaMercadoriaModal", () => ({ EntradaMercadoriaModal: () => null }));
jest.mock("@/components/screens/estoque/DefinirFornecedorModal", () => ({ DefinirFornecedorModal: () => null }));
jest.mock("@/components/screens/estoque/reajuste/AjustarPrecoModal", () => ({ AjustarPrecoModal: () => null }));
jest.mock("@/components/screens/estoque/reajuste/UltimosReajustesModal", () => ({ UltimosReajustesModal: () => null }));
jest.mock("@/components/screens/estoque/transferencia/TransferirModal", () => ({ TransferirModal: () => null }));
jest.mock("@/components/screens/estoque/transferencia/TransferenciasModal", () => ({ TransferenciasModal: () => null }));
jest.mock("@/components/screens/estoque/transferencia/EstoquePorLoja", () => ({ EstoquePorLoja: () => null }));
jest.mock("@/components/screens/estoque/transferencia/BotaoTransferir", () => ({ BotaoTransferir: () => null }));
jest.mock("@/components/ImportExportBar", () => ({ ImportExportBar: () => null }));
jest.mock("@/components/OlhoValores", () => ({ OlhoValores: () => null }));

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import EstoqueScreen from "@/app/(tabs)/estoque";
import { useAuthStore } from "@/stores/auth";

const LOJA = { company_id: "c1", nome: "Loja" };
const item = (v: string) => ({
  chave: "p1|" + v, product_id: "p1", variant_id: v, nome: "Bota Cano Curto", variacao: v, estoque: 0, minimo: 1, situacao: "acabou", unidade: null,
  quantidade_sugerida: 2, compra: null, loja: LOJA,
});
const LISTA = {
  escopo: "loja", matcon: false, pode_editar: true, loja: LOJA, aviso: null,
  totais: { no_minimo: 4, a_pedir: 4, ja_pedidos: 0, zerado: 5, fornecedores: 1, sem_fornecedor: 0 },
  grupos: [{ id: "fornecedor:f1", fornecedor: { id: "f1", nome: "Ateliê", whatsapp: null, email: null }, pedido: null, itens: ["34", "35", "36", "37"].map(item) }],
  zerados: { total: 5, pagina: 1, tem_mais: false, itens: [] },
};
const porId = (r: any, id: string) => r.root.findAll((n: any) => n.props && n.props.testID === id, { deep: false });
const tela = (r: any) => JSON.stringify(r.toJSON());
const kpi = (r: any) => porId(r, "stub-kpi")[0].props.dados;
const painel = (r: any) => porId(r, "stub-repor").map((n: any) => n.props.dados);
const espera = () => act(async () => { for (let i = 0; i < 5; i++) await new Promise((x) => setTimeout(x, 0)); });
let r: any, qc: QueryClient;
const arvore = () => <QueryClientProvider client={qc}><EstoqueScreen /></QueryClientProvider>;
async function montar(consolidado = false) {
  (useAuthStore as any).setState({
    token: "t", isDemo: false, user: { id: "u1", email: "dona@loja.com", email_verified: true },
    company: consolidado ? null : { id: "c1", name: "Loja", plan: "negocio", module_overrides: null },
    availableCompanies: consolidado ? [{ id: "c1", name: "Loja" }, { id: "c2", name: "Filial" }] : [{ id: "c1", name: "Loja" }],
    consolidatedView: consolidado, refreshMe: jest.fn().mockResolvedValue(undefined),
  });
  qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  act(() => { r = TestRenderer.create(arvore()); });
  await espera();
}
const abaAlertas = () => act(() => {
  const nome = r.root.findAll((n: any) => n.props && n.props.children === "Alertas")[0];
  let alvo = nome;
  while (typeof alvo.props.onPress !== "function") alvo = alvo.parent;
  alvo.props.onPress();
});

beforeEach(() => {
  mockParams = {}; mockSetParams.mockReset(); mockLista.mockReset().mockResolvedValue(LISTA);
  mockEstado.consulta = false; mockEstado.demo = false;
  Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: 1280 });
});
afterEach(() => { act(() => { r && r.unmount(); }); r = null; });

test("com o servidor: o número dele na frase, no cartão e na aba, e o cartão abre o painel", async () => {
  await montar();
  expect(mockLista).toHaveBeenCalledWith("c1", { grupo: false, aviso: undefined });
  expect(tela(r)).toContain("4 alertas");
  expect(kpi(r).lowCount).toBe(4);
  expect(painel(r)).toHaveLength(0);
  act(() => { kpi(r).onLowClick(); });
  expect(painel(r)[0]).toMatchObject({ companyId: "c1", loja: LOJA, aviso: null, abaInicial: "minimo" });
  act(() => { painel(r)[0].onFechar(); });
  expect(painel(r)).toHaveLength(0);
  expect(mockSetParams).not.toHaveBeenCalled();
  abaAlertas();
  expect(tela(r)).toContain("4 produtos chegaram ao mínimo");
  // 5 zerados, 4 deles com mínimo: falta definir o de um.
  expect(tela(r)).toContain("1 produto zerado");
  act(() => { porId(r, "alertas-abrir-zerados")[0].props.onPress(); });
  expect(painel(r)[0].abaInicial).toBe("zerado");
});

test("servidor antigo: sem entrada, sem painel, e zerado sem mínimo não conta", async () => {
  mockLista.mockRejectedValue(Object.assign(new Error("x"), { status: 404 }));
  mockParams = { repor: "1", aviso: "81273" };
  await montar();
  expect(porId(r, "estoque-repor")).toHaveLength(0);
  expect(painel(r)).toHaveLength(0);
  expect(kpi(r).lowCount).toBe(1);
  expect(tela(r)).toContain("1 alerta");
  act(() => { kpi(r).onLowClick(); });
  expect(tela(r)).toContain("no estoque mínimo");
  expect(tela(r)).toContain("Bota Cano Curto");
  expect(tela(r)).not.toContain("Sandália");
});

test("quem só consulta não pergunta ao servidor nem vê a entrada", async () => {
  mockEstado.consulta = true;
  await montar();
  expect(mockLista).not.toHaveBeenCalled();
  expect(porId(r, "estoque-repor")).toHaveLength(0);
});

test("o link do aviso abre o pedido daquele aviso; ao fechar sai do endereço, e o mesmo link abre de novo", async () => {
  window.history.replaceState(null, "", "/estoque?repor=1&aviso=81273");
  mockParams = { repor: "1", aviso: "81273" };
  await montar();
  expect(painel(r)[0]).toMatchObject({ aviso: "81273", abaInicial: "minimo" });
  expect(mockSetParams).not.toHaveBeenCalled();
  act(() => { painel(r)[0].onFechar(); });
  expect(painel(r)).toHaveLength(0);
  expect(mockSetParams).toHaveBeenCalledWith({ repor: "", aviso: "" });
  await act(async () => { await new Promise((x) => setTimeout(x, 100)); });
  expect(window.location.search).toBe("");
  mockParams = { repor: "", aviso: "" };
  act(() => { r.update(arvore()); });
  expect(painel(r)).toHaveLength(0);
  mockParams = { repor: "1", aviso: "81273" };
  act(() => { r.update(arvore()); });
  expect(painel(r)[0].aviso).toBe("81273");
});

test("parâmetro 'undefined' não abre nada", async () => {
  mockParams = { repor: "undefined", aviso: "undefined" };
  await montar();
  expect(painel(r)).toHaveLength(0);
  expect(porId(r, "estoque-repor")).toHaveLength(1);
});

test("todas as lojas: a entrada pede o grupo e o painel recebe as lojas", async () => {
  await montar(true);
  expect(mockLista).toHaveBeenCalledWith("c1", { grupo: true, aviso: undefined });
  act(() => { porId(r, "estoque-repor")[0].props.onPress(); });
  expect(painel(r)[0]).toMatchObject({ companyId: "c1", loja: null, lojas: [LOJA, { company_id: "c2", nome: "Filial" }] });
});
