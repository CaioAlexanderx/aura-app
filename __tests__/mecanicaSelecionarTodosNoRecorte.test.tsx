// Mecânica, fase 2 (revisão app#1591): na vista "Por veículo", "Selecionar
// todos" e o contador olham só as peças do recorte, nunca a lista inteira.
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

const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockBack = jest.fn();
jest.mock("expo-router", () => {
  const r = { push: mockPush, replace: mockReplace, back: mockBack, canGoBack: () => true, navigate: mockPush, setParams: jest.fn() };
  return {
    router: r,
    useRouter: () => r,
    useLocalSearchParams: () => ({}),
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
const mockPecas = [
  ["p1", "Pastilha de freio dianteira", "Freiomax", "FM-1042", 189, 8],
  ["p2", "Pastilha de freio dianteira", "Trava Forte", "TF-220", 129, 3],
  ["p3", "Disco de freio dianteiro", "Freiomax", "FM-3310", 198, 4],
  ["p4", "Filtro de óleo", "Filtra+", "FP-077", 34, 22],
  ["p5", "Correia dentada", "Rota", "RT-5581", 96, 0],
  ["p6", "Vela de ignição", "Centelha", "CE-14", 28, 16],
  ["p7", "Amortecedor dianteiro", "Rota", "RT-9012", 310, 2],
  ["p8", "Aditivo de radiador", "Filtra+", "FP-500", 39, 12],
  ["p9", "Lâmpada H4", "", "LH-4", 22, 30],
].map(([id, name, brand, sku, price, stock]) => ({
  id, name, brand, sku, code: sku, barcode: "", price, cost: Math.round((price as number) * 0.55), stock, minStock: 1,
  category: "Freios", unit: "un", created_at: "2026-11-01T10:00:00Z",
}));
const mockEstado = { semProdutos: false, demo: false, consulta: false };
jest.mock("@/hooks/useProducts", () => ({
  useProducts: () => ({
    products: mockPecas, categories: ["Freios"], isLoading: false, isDemo: false,
    deleteProduct: jest.fn(), bulkDeleteProducts: jest.fn(), mergeSuggestion: null,
    clearMergeSuggestion: jest.fn(), updateProduct: jest.fn(),
  }),
}));
// O índice como o servidor manda (GET /aplicacoes/indice), lido pelo lerIndice de verdade.
jest.mock("@/hooks/useIndiceDePecas", () => {
  const { lerIndice } = jest.requireActual("@/utils/aplicacoes");
  const ap = (mi: number, moi: number, de: number, ate: number, mot: string) => [mi, moi, de, ate, mot];
  const bruto = {
    versao: 1, completo: true, total_aplicacoes: 30,
    montadoras: [
      { id: "chev", nome: "Chevrolet", chave: "chevrolet", apelidos: ["gm"] },
      { id: "fiat", nome: "Fiat", chave: "fiat", apelidos: [] },
      { id: "ford", nome: "Ford", chave: "ford", apelidos: [] },
      { id: "vw", nome: "Volkswagen", chave: "volkswagen", apelidos: ["vw"] },
    ],
    modelos: [[3, "gol", "Gol"], [3, "voyage", "Voyage"], [3, "fox", "Fox"], [3, "saveiro", "Saveiro"], [3, "polo", "Polo"], [3, "up", "Up"], [1, "uno", "Uno"], [0, "onix", "Onix"], [2, "ka", "Ka"]],
    pecas: [
      ["p1", 0, [ap(3, 0, 2009, 2016, "1.0 1.6"), ap(3, 1, 2009, 2016, "1.0 1.6"), ap(3, 2, 2004, 2014, "1.0 1.6"), ap(3, 3, 2010, 2016, "1.6"), ap(3, 4, 2003, 2014, "1.6"), ap(3, 5, 2014, 2017, "1.0")], ["5U0 698 151", "N-1368"]],
      ["p2", 0, [ap(3, 0, 2013, 2016, "1.0"), ap(3, 1, 2013, 2016, "1.0"), ap(1, 6, 2010, 2021, ""), ap(3, 2, 2010, 2014, "1.0"), ap(3, 5, 2014, 2017, "1.0"), ap(2, 8, 2015, 2020, "1.0")], []],
      ["p3", 0, [ap(3, 0, 2009, 2016, ""), ap(3, 1, 2009, 2016, ""), ap(3, 2, 2004, 2014, ""), ap(3, 3, 2010, 2016, "")], []],
      ["p4", 0, [ap(3, 0, 2009, 2023, "1.0"), ap(3, 1, 2009, 2023, "1.0"), ap(3, 5, 2014, 2023, "1.0"), ap(1, 6, 2010, 2021, "1.0"), ap(0, 7, 2013, 2023, "1.0"), ap(2, 8, 2015, 2020, "1.0")], []],
      ["p5", 0, [ap(3, 0, 2013, 2016, "1.0"), ap(3, 1, 2013, 2016, "1.0"), ap(3, 5, 2014, 2017, "1.0")], []],
      ["p6", 0, [ap(3, 0, 2013, 2016, "1.0"), ap(3, 0, 2017, 2023, "1.0"), ap(0, 7, 2013, 2023, "1.0"), ap(1, 6, 2010, 2021, "")], []],
      ["p7", 0, [ap(3, 0, 2013, 2016, ""), ap(3, 1, 2013, 2016, "")], []],
      ["p8", 1, [], []],
    ],
  };
  const indice = lerIndice(bruto);
  return { useIndiceDePecas: () => ({ ligado: true, indice, carregando: false, erro: false }), CHAVE_DO_INDICE: "aplicacoes-indice" };
});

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
jest.mock("@/components/screens/estoque/AlertsList", () => ({ AlertsList: () => null }));
jest.mock("@/components/PrintLabels", () => ({ PrintLabels: () => null }));
jest.mock("@/components/MergeDuplicatesModal", () => ({ MergeDuplicatesModal: () => null }));
jest.mock("@/components/QuickBatchProductsModal", () => {
  const { View } = jest.requireActual("react-native");
  return { QuickBatchProductsModal: (props: any) => <View testID="stub-lista" {...{ dados: props }} /> };
});
jest.mock("@/components/screens/estoque/DanfeImportModal", () => ({ DanfeImportModal: () => null }));
jest.mock("@/components/LinkProductModal", () => ({ LinkProductModal: () => null }));
jest.mock("@/components/screens/estoque/ConvitePlanilha", () => ({ ConvitePlanilha: () => null }));
jest.mock("@/components/screens/estoque/EstoqueKpiStrip", () => ({ EstoqueKpiStrip: () => null }));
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

function porTestID(r: TestRenderer.ReactTestRenderer, id: string) {
  return r.root.findAll((n: any) => n.props && n.props.testID === id, { deep: false });
}
function texto(r: TestRenderer.ReactTestRenderer) {
  const partes: string[] = [];
  const andar = (x: any) => {
    if (x == null) return;
    if (typeof x === "string") { partes.push(x); return; }
    if (Array.isArray(x)) { x.forEach(andar); return; }
    andar(x.children);
  };
  andar(r.toJSON());
  return partes.join("");
}

function montar() {
  try { localStorage.setItem("aura.estoque.vistaDasPecas", "veiculo"); } catch (e) {}
  (useAuthStore as any).setState({
    token: "t", isDemo: false,
    user: { id: "u1", email: "dono@exemplo.test", email_verified: true },
    company: { id: "c1", name: "Autopeças Exemplo", plan: "essencial", module_overrides: null, segment: "mecanica" },
    availableCompanies: [{ id: "c1", name: "Autopeças Exemplo" }],
    consolidatedView: false,
    refreshMe: jest.fn().mockResolvedValue(undefined),
  });
  Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: 1280 });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, enabled: false } } });
  let r!: TestRenderer.ReactTestRenderer;
  act(() => { r = TestRenderer.create(<QueryClientProvider client={qc}><EstoqueScreen /></QueryClientProvider>); });
  return r;
}

test("com a Volkswagen escolhida, Selecionar todos marca só as 7 peças dela (não as 9 da loja)", () => {
  const r = montar();
  act(() => { porTestID(r, "veiculo-montadora-vw")[0].props.onPress(); });
  act(() => { porTestID(r, "estoque-selecionar")[0].props.onPress(); });
  expect(texto(r)).toContain("0 de 7 selecionado");
  const alvo = r.root.findAll((n: any) => n.props && typeof n.props.onPress === "function"
    && n.findAll((c: any) => c.props && c.props.children === "Selecionar todos").length > 0)[0];
  act(() => { alvo.props.onPress(); });
  expect(texto(r)).toContain("7 de 7 selecionado");
  expect(texto(r)).not.toContain("de 9 selecionado");
  // Trocar a montadora limpa a seleção.
  act(() => { porTestID(r, "veiculo-montadora-fiat")[0].props.onPress(); });
  expect(texto(r)).toContain("0 de 3 selecionado");
  act(() => r.unmount());
});
