// ============================================================
// Manda foto (30/12/2026) no Estoque: a loja sem produto (1.2 e 1.3), a linha
// "2 peças esperando o preço" e tudo o que mantém a tela de antes.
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
jest.mock("@/services/reporApi", () => ({ reporApi: { lista: () => Promise.reject(Object.assign(new Error("x"), { status: 404 })) } }));
const mockSituacao = jest.fn();
const mockLink = jest.fn();
jest.mock("@/services/mandaFotoApi", () => ({ mandaFotoApi: { situacao: (...a: any[]) => mockSituacao(...a), link: (...a: any[]) => mockLink(...a) } }));
jest.mock("@/components/screens/estoque/repor/ReporEstoqueModal", () => {
  const { View } = jest.requireActual("react-native");
  return { ReporEstoqueModal: (props: any) => <View testID="stub-repor" {...{ dados: props }} /> };
});
const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockBack = jest.fn();
jest.mock("expo-router", () => {
  const r = { push: (...a: any[]) => mockPush(...a), replace: (...a: any[]) => mockReplace(...a), back: mockBack, canGoBack: () => true, navigate: mockPush, setParams: (...a: any[]) => mockSetParams(...a) };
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
const mockEstado = { semProdutos: true, demo: false, consulta: false, offline: false };
jest.mock("@/hooks/useProducts", () => ({
  useProducts: () => ({
    products: mockEstado.semProdutos ? [] : mockProdutos, categories: ["Calçados"], isLoading: false, isDemo: mockEstado.demo, offline: mockEstado.offline,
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
jest.mock("@/hooks/usePdvSettings", () => ({ usePdvSettings: () => ({ settings: { venda_sem_cadastro: mockVendeSemCadastro } }) }));
let mockVendeSemCadastro = true;
let mockModulos = ["estoque", "configuracoes", "pdv", "estoque.colar_lista"];
jest.mock("@/hooks/useVisibleModules", () => {
  const actual = jest.requireActual("@/hooks/useVisibleModules");
  return { ...actual, useVisibleModules: () => new Set(mockModulos), useVisibleModulesProntos: () => true };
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

const lote = (x: any = {}) => ({ id: "l1", origem: "foto", status: "recebido", fotos: 14, miniaturas: ["https://x/a", "https://x/b", "https://x/c", "https://x/d"], prazo: null, pecas_prontas: 0, faltam_preco: 0, guardadas: 0, ...x });
const com = (...lotes: any[]) => ({ ligado: true, lote: lotes[0] || null, lotes, prazo_se_mandar_agora: null });
const daquiA = (h: number) => new Date(Date.now() + h * 3600_000).toISOString();
const porId = (r: any, id: string) => r.root.findAll((n: any) => n.props && n.props.testID === id, { deep: false });
const tela = (r: any) => JSON.stringify(r.toJSON());
const toca = (id: string) => act(() => { porId(r, id)[0].props.onPress(); });
const espera = () => act(async () => { for (let i = 0; i < 5; i++) await new Promise((x) => setTimeout(x, 0)); });
let r: any, qc: QueryClient;
async function montar({ consolidado = false, studio = false, largura = 375 } = {}) {
  Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: largura });
  Object.defineProperty(document.documentElement, "clientWidth", { configurable: true, value: largura });
  window.dispatchEvent(new Event("resize"));
  (useAuthStore as any).setState({
    token: "t", isDemo: mockEstado.demo, user: { id: "u1", email: "dona@loja.com", email_verified: true },
    company: consolidado ? null : { id: "c1", name: "Loja", plan: "negocio", module_overrides: null, vertical_active: studio ? "studio" : null },
    availableCompanies: consolidado ? [{ id: "c1", name: "Loja" }, { id: "c2", name: "Filial" }] : [{ id: "c1", name: "Loja" }],
    consolidatedView: consolidado, refreshMe: jest.fn().mockResolvedValue(undefined),
  });
  qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  act(() => { r = TestRenderer.create(<QueryClientProvider client={qc}><EstoqueScreen /></QueryClientProvider>); });
  await espera();
}
beforeEach(() => {
  mockParams = {}; mockPush.mockReset(); mockReplace.mockReset(); mockEscolherArquivo.mockReset();
  mockSituacao.mockReset().mockResolvedValue(com());
  mockLink.mockReset().mockResolvedValue({ token: "t", url: "https://app.getaura.com.br/manda-foto/t", vence_em: "" });
  Object.assign(mockEstado, { semProdutos: true, demo: false, consulta: false, offline: false });
  mockVendeSemCadastro = true;
  mockModulos = ["estoque", "configuracoes", "pdv", "estoque.colar_lista"];
});
afterEach(() => { act(() => { r && r.unmount(); }); r = null; });

test("1.2: chama para mandar foto, e os outros quatro caminhos abrem o que já existia", async () => {
  mockSituacao.mockResolvedValue({ ...com(), prazo_se_mandar_agora: daquiA(20) });
  await montar();
  expect(porId(r, "estoque-vazio")).toHaveLength(0);
  const t = tela(r);
  for (const frase of ["Nenhum produto ainda", "Das peças ou do seu caderno. A gente cadastra os produtos e você confere.", "Ou do seu jeito", "Tenho a nota do fornecedor", "Tenho uma planilha", "Tenho uma lista digitada", "Vou cadastrar à mão", "pronto até "]) expect(t).toContain(frase);
  toca("estoque-abrir-mandar-foto");
  expect(mockPush).toHaveBeenCalledWith({ pathname: "/estoque/mandar-foto", params: { origem: "estoque" } });
  toca("estoque-vazio-planilha");
  expect(mockEscolherArquivo).toHaveBeenCalled();
  toca("estoque-vazio-lista");
  expect(mockPush).toHaveBeenCalledWith("/chatgpt/lista?origem=estoque");
  toca("estoque-vazio-chegou");
  expect(porId(r, "stub-chegou")).toHaveLength(1);
  toca("estoque-vazio-produto");
  expect(porId(r, "stub-item-form")[0].props.dados.visible).toBe(true);
  expect(mockLink).not.toHaveBeenCalled();
});

test("sem prazo do servidor, a etiqueta não aparece", async () => {
  await montar();
  expect(porId(r, "estoque-prazo")).toHaveLength(0);
});

test("computador: o código do celular aparece ao lado", async () => {
  await montar({ largura: 1440 });
  expect(mockLink).toHaveBeenCalledWith("c1");
  expect(tela(r)).toContain("Se as fotos estão no celular, aponte a câmera e mande por lá.");
});

test("1.3: recebidas, com as miniaturas, o resto e o Caixa", async () => {
  mockSituacao.mockResolvedValue(com(lote({ prazo: daquiA(20) })));
  await montar();
  const t = tela(r);
  for (const frase of ["Recebemos 14 fotos", "Seus produtos ficam prontos até ", "+10", "Mandar mais fotos", "Com cliente no balcão, venda sem cadastrar.", "Abrir o Caixa", "Ou do seu jeito"]) expect(t).toContain(frase);
  expect(porId(r, "estoque-mandar-foto")).toHaveLength(0);
  toca("estoque-ir-ao-caixa");
  expect(mockPush).toHaveBeenCalledWith("/pdv");
});

test("com a venda sem cadastro desligada no servidor, o convite não aparece", async () => {
  mockVendeSemCadastro = false;
  mockSituacao.mockResolvedValue(com(lote()));
  await montar();
  expect(porId(r, "estoque-fotos-recebidas")).toHaveLength(1);
  expect(porId(r, "estoque-abrir-caixa")).toHaveLength(0);
});

test("quem não tem o Caixa não vê o convite para ele", async () => {
  mockModulos = ["estoque"];
  mockSituacao.mockResolvedValue(com(lote()));
  await montar();
  expect(porId(r, "estoque-abrir-caixa")).toHaveLength(0);
});

test("prontas na loja ainda sem produto: leva a conferir", async () => {
  mockSituacao.mockResolvedValue(com(lote({ status: "pronto", pecas_prontas: 9, faltam_preco: 2 })));
  await montar();
  expect(tela(r)).toContain("9 peças prontas para conferir");
  toca("estoque-conferir");
  expect(mockPush).toHaveBeenCalledWith({ pathname: "/estoque/conferir-pecas", params: { lote: "l1" } });
});

test("desligado no meio: lote que já chegou continua à vista", async () => {
  mockSituacao.mockResolvedValue({ ...com(lote({ status: "pronto", pecas_prontas: 1, faltam_preco: 1 })), ligado: false });
  await montar();
  expect(tela(r)).toContain("1 peça esperando o preço");
});

test.each([
  ["servidor sem a rota", () => mockSituacao.mockRejectedValue(Object.assign(new Error("x"), { status: 404 }))],
  ["envio desligado", () => mockSituacao.mockResolvedValue({ ligado: false, lote: null, lotes: [] })],
])("%s: a tela fica como era", async (_n, prepara) => {
  prepara();
  await montar();
  expect(porId(r, "estoque-vazio")).toHaveLength(1);
  expect(porId(r, "estoque-sem-produtos")).toHaveLength(0);
});

test.each([
  ["só consulta", { consulta: true }, {}],
  ["demonstração", { demo: true }, {}],
  ["cópia sem internet do app de PC", { offline: true }, {}],
  ["Studio", {}, { studio: true }],
  ["Todas as lojas", {}, { consolidado: true }],
])("%s: nem pergunta ao servidor", async (_n, estado, opcoes) => {
  Object.assign(mockEstado, estado);
  await montar(opcoes as any);
  expect(mockSituacao).not.toHaveBeenCalled();
  expect(porId(r, "estoque-sem-produtos")).toHaveLength(0);
});

test("com produto: só a linha, enquanto houver peça esperando", async () => {
  mockEstado.semProdutos = false;
  mockSituacao.mockResolvedValue(com(lote({ id: "l2", status: "recebido" }), lote({ status: "pronto", pecas_prontas: 2, faltam_preco: 2, guardadas: 7 })));
  await montar();
  expect(porId(r, "estoque-sem-produtos")).toHaveLength(0);
  expect(porId(r, "estoque-espera-preco")).toHaveLength(1);
  expect(tela(r)).toContain("2 peças esperando o preço");
  toca("estoque-espera-preco");
  expect(mockPush).toHaveBeenCalledWith({ pathname: "/estoque/conferir-pecas", params: { lote: "l1" } });
});

test("com produto e nada esperando: nenhuma linha", async () => {
  mockEstado.semProdutos = false;
  await montar();
  expect(porId(r, "estoque-espera-preco")).toHaveLength(0);
});

test("o aviso /estoque?conferir=<lote> abre a conferência no lugar do Estoque", async () => {
  mockParams = { conferir: "l1" };
  await montar();
  expect(mockReplace).toHaveBeenCalledWith({ pathname: "/estoque/conferir-pecas", params: { lote: "l1" } });
});
