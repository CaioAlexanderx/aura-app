// ============================================================
// Perfumaria, fase 4: card "Acordes" no cadastro do produto (ItemFormModal).
//   1. frente perfumaria: o card abre com a ficha do servidor; mexer e
//      salvar grava a ficha depois do produto (PUT /olfativo/produtos/:pid)
//   2. salvar sem mexer nos acordes: nada de PUT
//   3. outras frentes: sem card e sem leitura
// Mockup perfumaria.html, tela 1 (painel "Acordes").
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";
import { Pressable, Text } from "react-native";

jest.mock("@/components/WebPortal", () => ({ WebPortal: (p: any) => (p.active ? p.children : null) }));
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: () => null, default: () => null }));
jest.mock("@/components/Toast", () => ({
  toast: { success: jest.fn(), error: jest.fn(), info: jest.fn(), warning: jest.fn() },
}));
jest.mock("@/components/BarcodeQRSection", () => ({ BarcodeQRSection: () => null }));
jest.mock("@/components/catalog/CategoryTreePicker", () => ({ CategoryTreePicker: () => null }));
jest.mock("@/components/ProductImageUpload", () => ({ ProductImageUpload: () => null }));

const mockSegmento = { valor: "perfumaria" as string | null };
const mockLeiturasDaFicha: boolean[] = [];
const mockFichaDoServidor = {
  familia: "amadeirado", notas_saida: ["Bergamota"], notas_coracao: [], notas_fundo: ["Âmbar"],
  fixacao: "longa", projecao: "forte", ocasioes: ["noite"], classificacao: "masculino",
};
const mockRespostaDaFicha = { ficha: mockFichaDoServidor };
const mockModoDaFicha = { valor: "ok" as "ok" | "lento" | "erro" };
const mockRecarregar = jest.fn();
const mockGravarFicha = jest.fn();
jest.mock("@/services/olfativoApi", () => ({
  olfativoApi: { ficha: jest.fn(), gravarFicha: (...a: any[]) => mockGravarFicha(...a) },
}));

// Produto SEM variação no servidor.
const mockVariacoes = {
  product_id: "p-9",
  product_name: "Noite de Âmbar",
  colors: [],
  sizes: [],
  matrix: {},
  barcodes: {},
  images: {},
  mode: "matrix",
  total_variants: 0,
};
jest.mock("@tanstack/react-query", () => ({
  useQuery: (o: any) => {
    if (o.queryKey && o.queryKey[0] === "productVariations" && o.enabled) {
      return { data: mockVariacoes, isLoading: false };
    }
    if (o.queryKey && o.queryKey[0] === "olfativo-ficha") {
      mockLeiturasDaFicha.push(!!o.enabled);
      if (!o.enabled) return { data: undefined, isLoading: false, isError: false, refetch: mockRecarregar };
      // GET lento (ou pausado, sem internet: isLoading false e sem data) e GET com erro.
      if (mockModoDaFicha.valor === "lento") return { data: undefined, isLoading: false, isError: false, refetch: mockRecarregar };
      if (mockModoDaFicha.valor === "erro") return { data: undefined, isLoading: false, isError: true, refetch: mockRecarregar };
      // Mesma referência a cada render, como o react-query devolve.
      return { data: mockRespostaDaFicha, isLoading: false, isError: false, refetch: mockRecarregar };
    }
    return { data: undefined, isLoading: false };
  },
  useQueryClient: () => ({ invalidateQueries: jest.fn() }),
}));
jest.mock("@/stores/auth", () => ({ useAuthStore: () => ({ company: { id: "empresa-1", segment: mockSegmento.valor }, token: "t" }) }));
jest.mock("@/hooks/usePdvSettings", () => ({
  usePdvSettings: () => ({ settings: {}, isLoading: false, error: null, invalidate: jest.fn() }),
}));
const mockUpdateProduct = jest.fn();
jest.mock("@/hooks/useProducts", () => {
  const real = jest.requireActual("@/hooks/useProducts");
  return {
    camposNfseDoCorpo: real.camposNfseDoCorpo,
    useProducts: () => ({ products: [], addProduct: jest.fn(), updateProduct: mockUpdateProduct }),
  };
});
jest.mock("@/hooks/useCategories", () => ({
  useCategories: () => ({ byId: {}, assignProductCategories: jest.fn(), flattened: [], tree: [] }),
}));
jest.mock("@/hooks/useProductCategories", () => ({ useProductCategories: () => ({ categories: [] }) }));
jest.mock("@/hooks/useEmiteNfse", () => ({ useEmiteNfse: () => false }));
jest.mock("@/services/api", () => ({
  companiesApi: { checkDuplicate: jest.fn().mockResolvedValue({ duplicates: [] }) },
  request: jest.fn(),
}));
jest.mock("@/services/nfceApi", () => ({ nfceApi: { getConfig: jest.fn() } }));
jest.mock("@/services/productImagesApi", () => ({ productImagesApi: { upload: jest.fn(), list: jest.fn() } }));
const mockSave = jest.fn();
jest.mock("@/services/productsVariationsApi", () => ({
  matrixKey: (hex: string | null, size: string | null) => (hex || "") + "|" + (size || ""),
  productsVariationsApi: { get: jest.fn(), save: (...a: any[]) => mockSave(...a) },
}));
jest.mock("@/services/matconApi", () => ({ matconApi: { createLot: jest.fn() } }));

import { ItemFormModal } from "@/components/screens/estoque/ItemFormModal";
import { SecaoAcordes, TEXTO_ACORDES_CARREGANDO, TEXTO_ACORDES_ERRO } from "@/components/screens/estoque/item-form/SecaoAcordes";

function textoDe(node: any): string {
  return node.findAllByType(Text).map((t: any) => {
    const c = t.props.children;
    return Array.isArray(c) ? c.join("") : String(c ?? "");
  }).join(" ");
}
function botao(tree: any, rotulo: string): any {
  return tree.root.findAll((n: any) => n.type === Pressable && textoDe(n).indexOf(rotulo) >= 0)[0];
}
async function montar(el: React.ReactElement) {
  let tree: any;
  await act(async () => { tree = renderer.create(el); });
  await act(async () => { await new Promise((x) => setTimeout(x, 0)); });
  return tree;
}

const PRODUTO: any = {
  id: "p-9", name: "Noite de Âmbar", code: "NA-1", barcode: "7899", category: "Perfumes",
  price: 419, cost: 230, stock: 3, minStock: 0, unit: "un", brand: "Maison Valée", notes: "", color: "", size: "",
  has_variants: false, isGroupShared: false,
};

beforeEach(() => {
  mockSegmento.valor = "perfumaria";
  mockModoDaFicha.valor = "ok";
  mockRecarregar.mockReset();
  mockLeiturasDaFicha.length = 0;
  mockUpdateProduct.mockReset().mockResolvedValue(true);
  mockSave.mockReset().mockResolvedValue({});
  mockGravarFicha.mockReset().mockResolvedValue({ ficha: null });
});

test("perfumaria: o card Acordes abre com a ficha e mostra os textos do mockup", async () => {
  const tree = await montar(<ItemFormModal visible onClose={jest.fn()} editProduct={PRODUTO} />);
  const card = tree.root.findByType(SecaoAcordes);
  expect(card.props.ficha.familia).toBe("amadeirado");
  expect(card.props.ficha.notas_fundo).toEqual(["Âmbar"]);
  const txt = textoDe(card);
  for (const t of ["Acordes", "Família", "Saída", "Coração", "Fundo", "Fixação", "Projeção", "Ocasião", "Classificação",
    "Longa · 8 h ou mais", "Preenchido uma vez na linha. Vale para todos os tamanhos e versões."]) {
    expect(txt).toContain(t);
  }
  tree.unmount();
});

test("mexer nos acordes e salvar: o produto e depois a ficha", async () => {
  const tree = await montar(<ItemFormModal visible onClose={jest.fn()} editProduct={PRODUTO} />);
  const card = tree.root.findByType(SecaoAcordes);
  act(() => { card.props.onFicha({ ...card.props.ficha, projecao: "media", ocasioes: ["noite", "frio"] }); });
  await act(async () => { await botao(tree, "Salvar alterações").props.onPress(); await new Promise((x) => setTimeout(x, 0)); });
  expect(mockUpdateProduct).toHaveBeenCalledTimes(1);
  expect(mockGravarFicha).toHaveBeenCalledTimes(1);
  const [empresa, pid, ficha] = mockGravarFicha.mock.calls[0];
  expect(empresa).toBe("empresa-1");
  expect(pid).toBe("p-9");
  expect(ficha).toMatchObject({ familia: "amadeirado", projecao: "media", ocasioes: ["noite", "frio"], classificacao: "masculino" });
  tree.unmount();
});

test("tocar numa família no card troca a escolha (tocar de novo desmarca)", async () => {
  const tree = await montar(<ItemFormModal visible onClose={jest.fn()} editProduct={PRODUTO} />);
  const floral = () => botao({ root: tree.root.findByType(SecaoAcordes) }, "Floral");
  act(() => { floral().props.onPress(); });
  expect(tree.root.findByType(SecaoAcordes).props.ficha.familia).toBe("floral");
  act(() => { floral().props.onPress(); });
  expect(tree.root.findByType(SecaoAcordes).props.ficha.familia).toBeNull();
  tree.unmount();
});

test("salvar sem mexer nos acordes: nenhum PUT da ficha", async () => {
  const tree = await montar(<ItemFormModal visible onClose={jest.fn()} editProduct={PRODUTO} />);
  await act(async () => { await botao(tree, "Salvar alterações").props.onPress(); await new Promise((x) => setTimeout(x, 0)); });
  expect(mockUpdateProduct).toHaveBeenCalledTimes(1);
  expect(mockGravarFicha).not.toHaveBeenCalled();
  tree.unmount();
});

test("outras frentes: sem card e sem leitura da ficha", async () => {
  mockSegmento.valor = "varejo";
  const tree = await montar(<ItemFormModal visible onClose={jest.fn()} editProduct={PRODUTO} />);
  expect(tree.root.findAllByType(SecaoAcordes)).toHaveLength(0);
  expect(mockLeiturasDaFicha.some(Boolean)).toBe(false);
  await act(async () => { await botao(tree, "Salvar alterações").props.onPress(); await new Promise((x) => setTimeout(x, 0)); });
  expect(mockGravarFicha).not.toHaveBeenCalled();
  tree.unmount();
});

// Revisão do #1584: o PUT troca a ficha inteira. Sem a ficha do servidor,
// mexer em "Longa" e salvar apagaria a família e as notas gravadas.
function porId(tree: any, id: string): any[] {
  return tree.root.findAll((n: any) => n.props && n.props.testID === id, { deep: false });
}

test("GET lento (ou pausado): o card não deixa mexer e o Salvar não grava os acordes", async () => {
  mockModoDaFicha.valor = "lento";
  const tree = await montar(<ItemFormModal visible onClose={jest.fn()} editProduct={PRODUTO} />);
  const card = tree.root.findByType(SecaoAcordes);
  expect(card.props.estado).toBe("carregando");
  expect(textoDe(card)).toContain(TEXTO_ACORDES_CARREGANDO);
  expect(TEXTO_ACORDES_CARREGANDO).toBe("Carregando os acordes…");
  // os campos não aparecem: nada de "Longa" para tocar
  expect(textoDe(card)).not.toContain("Longa · 8 h ou mais");
  expect(botao({ root: card }, "Longa")).toBeUndefined();
  // mesmo que alguém chame o onFicha, o card não repassa
  act(() => { card.props.onFicha({ ...card.props.ficha, fixacao: "longa" }); });
  await act(async () => { await botao(tree, "Salvar alterações").props.onPress(); await new Promise((x) => setTimeout(x, 0)); });
  expect(mockUpdateProduct).toHaveBeenCalledTimes(1);
  expect(mockGravarFicha).not.toHaveBeenCalled();
  tree.unmount();
});

test("GET com erro: aviso, Tentar de novo relê, e nada de acordes no Salvar", async () => {
  mockModoDaFicha.valor = "erro";
  const tree = await montar(<ItemFormModal visible onClose={jest.fn()} editProduct={PRODUTO} />);
  const card = tree.root.findByType(SecaoAcordes);
  expect(card.props.estado).toBe("erro");
  expect(textoDe(porId(tree, "acordes-erro")[0])).toBe(TEXTO_ACORDES_ERRO);
  expect(TEXTO_ACORDES_ERRO).toBe("Não deu para abrir os acordes agora. O resto do produto salva normalmente.");
  expect(botao({ root: card }, "Floral")).toBeUndefined();
  act(() => { porId(tree, "acordes-tentar-de-novo")[0].props.onPress(); });
  expect(mockRecarregar).toHaveBeenCalledTimes(1);
  act(() => { card.props.onFicha({ ...card.props.ficha, fixacao: "longa" }); });
  await act(async () => { await botao(tree, "Salvar alterações").props.onPress(); await new Promise((x) => setTimeout(x, 0)); });
  expect(mockUpdateProduct).toHaveBeenCalledTimes(1);
  expect(mockGravarFicha).not.toHaveBeenCalled();
  tree.unmount();
});

test("a ficha chega: mexer em Longa e salvar leva a família e as notas junto", async () => {
  const tree = await montar(<ItemFormModal visible onClose={jest.fn()} editProduct={PRODUTO} />);
  act(() => { botao({ root: tree.root.findByType(SecaoAcordes) }, "Curta").props.onPress(); });
  await act(async () => { await botao(tree, "Salvar alterações").props.onPress(); await new Promise((x) => setTimeout(x, 0)); });
  expect(mockGravarFicha.mock.calls[0][2]).toMatchObject({ familia: "amadeirado", notas_saida: ["Bergamota"], notas_fundo: ["Âmbar"], fixacao: "curta" });
  tree.unmount();
});
