// ============================================================
// Perfumaria, fase 0 (17/12/2026) — o Salvar do cadastro de item.
//   · frente perfumaria: o PUT /variations leva prices, costs e nao_vende
//     (mapas com a chave do matrix), lidos do GET e editados na tabela;
//   · outras frentes: o PUT continua sem os mapas (o servidor mantém o
//     que está gravado) e a seção Estoque não recebe `apresentacao`.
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

const VARIACOES_PERFUME = {
  product_id: "p-1",
  product_name: "Noite de Âmbar",
  colors: [],
  sizes: ["Eau de Parfum · 100 ml", "Tester · Eau de Parfum 100 ml"],
  matrix: { "|Eau de Parfum · 100 ml": 1, "|Tester · Eau de Parfum 100 ml": 1 },
  barcodes: {},
  images: {},
  prices: { "|Eau de Parfum · 100 ml": 749, "|Tester · Eau de Parfum 100 ml": null },
  costs: { "|Eau de Parfum · 100 ml": 420, "|Tester · Eau de Parfum 100 ml": null },
  nao_vende: { "|Eau de Parfum · 100 ml": false, "|Tester · Eau de Parfum 100 ml": true },
  mode: "size",
  total_variants: 2,
};
let mockVariacoes: any = VARIACOES_PERFUME;
jest.mock("@tanstack/react-query", () => ({
  useQuery: (o: any) => {
    if (o.queryKey && o.queryKey[0] === "productVariations" && o.enabled) {
      return { data: mockVariacoes, isLoading: false };
    }
    return { data: undefined, isLoading: false };
  },
  useQueryClient: () => ({ invalidateQueries: jest.fn() }),
}));
let mockSegment: string | null = "perfumaria";
jest.mock("@/stores/auth", () => ({
  useAuthStore: () => ({ company: { id: "empresa-1", segment: mockSegment }, token: "t" }),
}));
jest.mock("@/hooks/usePdvSettings", () => ({
  usePdvSettings: () => ({ settings: {}, isLoading: false, error: null, invalidate: jest.fn() }),
}));
const mockUpdateProduct = jest.fn();
const mockAddProduct = jest.fn();
jest.mock("@/hooks/useProducts", () => {
  const real = jest.requireActual("@/hooks/useProducts");
  return {
    camposNfseDoCorpo: real.camposNfseDoCorpo,
    useProducts: () => ({ products: [], addProduct: mockAddProduct, updateProduct: mockUpdateProduct }),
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
import { SecaoEstoque } from "@/components/screens/estoque/item-form/SecaoEstoque";
import { SecaoCodigos } from "@/components/screens/estoque/item-form/SecaoCodigos";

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
function secao(tree: any): any {
  return tree.root.findByType(SecaoEstoque);
}

const PERFUME: any = {
  id: "p-1", name: "Noite de Âmbar", code: "NOI-1", barcode: "", category: "Perfumes", price: 469,
  cost: 260, stock: 2, minStock: 0, unit: "un", brand: "", notes: "", color: "", size: "",
  has_variants: true, isGroupShared: false,
};

beforeEach(() => {
  mockVariacoes = VARIACOES_PERFUME;
  mockAddProduct.mockReset().mockResolvedValue({ id: "p-novo" });
  mockUpdateProduct.mockReset().mockResolvedValue(true);
  mockSave.mockReset().mockResolvedValue({});
});

test("perfumaria: lê os mapas do GET e o PUT leva prices, costs e nao_vende", async () => {
  mockSegment = "perfumaria";
  const tree = await montar(<ItemFormModal visible onClose={jest.fn()} editProduct={PERFUME} />);
  const ap = secao(tree).props.apresentacao;
  expect(ap).toBeTruthy();
  expect(ap.precos).toEqual({ "|Eau de Parfum · 100 ml": "749,00" });
  expect(ap.custos).toEqual({ "|Eau de Parfum · 100 ml": "420,00" });
  expect(ap.naoVende).toEqual({ "|Tester · Eau de Parfum 100 ml": true });
  expect(ap.precoDoProduto).toBe(469);

  // Apaga o preço da apresentação: volta a usar o do produto (null no PUT).
  act(() => { secao(tree).props.apresentacao.onPreco("|Eau de Parfum · 100 ml", ""); });
  await act(async () => { await botao(tree, "Salvar alterações").props.onPress(); });

  expect(mockSave).toHaveBeenCalledTimes(1);
  const corpo = mockSave.mock.calls[0][2];
  expect(corpo.sizes).toEqual(["Eau de Parfum · 100 ml", "Tester · Eau de Parfum 100 ml"]);
  expect(corpo.prices).toEqual({ "|Eau de Parfum · 100 ml": null, "|Tester · Eau de Parfum 100 ml": null });
  expect(corpo.costs).toEqual({ "|Eau de Parfum · 100 ml": 420, "|Tester · Eau de Parfum 100 ml": null });
  expect(corpo.nao_vende).toEqual({ "|Eau de Parfum · 100 ml": false, "|Tester · Eau de Parfum 100 ml": true });
  tree.unmount();
});

test("outra frente: a seção não recebe apresentação e o PUT vai sem os mapas", async () => {
  mockSegment = "varejo";
  const tree = await montar(<ItemFormModal visible onClose={jest.fn()} editProduct={PERFUME} />);
  expect(secao(tree).props.apresentacao).toBeNull();
  act(() => { secao(tree).props.onCelula("|Eau de Parfum · 100 ml", "4"); });
  await act(async () => { await botao(tree, "Salvar alterações").props.onPress(); });

  expect(mockSave).toHaveBeenCalledTimes(1);
  const corpo = mockSave.mock.calls[0][2];
  expect(corpo.matrix["|Eau de Parfum · 100 ml"]).toBe(4);
  expect("prices" in corpo).toBe(false);
  expect("costs" in corpo).toBe(false);
  expect("nao_vende" in corpo).toBe(false);
  tree.unmount();
});

test("empresa sem frente gravada: igual a hoje, sem os mapas", async () => {
  mockSegment = null;
  const tree = await montar(<ItemFormModal visible onClose={jest.fn()} editProduct={PERFUME} />);
  expect(secao(tree).props.apresentacao).toBeNull();
  act(() => { secao(tree).props.onCelula("|Eau de Parfum · 100 ml", "2"); });
  await act(async () => { await botao(tree, "Salvar alterações").props.onPress(); });
  const corpo = mockSave.mock.calls[0][2];
  expect("prices" in corpo).toBe(false);
  tree.unmount();
});

// ── Revisão da Nina: Apresentação ou Cor e tamanho ───────────
const BATOM = {
  product_id: "p-1",
  product_name: "Batom",
  colors: [{ hex: "#C0392B", name: "Vermelho" }],
  sizes: ["P", "M"],
  matrix: { "#C0392B|P": 2, "#C0392B|M": 1 },
  barcodes: {},
  images: {},
  // GET esparso: só a chave marcada.
  nao_vende: { "#C0392B|P": true },
  mode: "matrix",
  total_variants: 2,
};
function inputPorPlaceholder(tree: any, ph: string): any {
  return tree.root.findAll((n: any) => n.props && n.props.placeholder === ph && typeof n.props.onChangeText === "function")[0];
}

test("perfumaria: produto novo abre em Apresentação", async () => {
  mockSegment = "perfumaria";
  const tree = await montar(<ItemFormModal visible onClose={jest.fn()} />);
  expect(secao(tree).props.stockMode).toBe("variants");
  expect(secao(tree).props.apresentacao.ativa).toBe(true);
  expect(tree.root.findAll((n: any) => n.props && n.props.testID === "grade-apresentacao", { deep: false })).toHaveLength(1);
  tree.unmount();
});

test("perfumaria: escolhe Cor e tamanho e cadastra P/M/G, sem os mapas da Apresentação", async () => {
  mockSegment = "perfumaria";
  const tree = await montar(<ItemFormModal visible onClose={jest.fn()} />);
  act(() => { inputPorPlaceholder(tree, "Ex.: Noite de Âmbar").props.onChangeText("Esmalte cremoso"); });
  act(() => { inputPorPlaceholder(tree, "0,00").props.onChangeText("1990"); });
  act(() => { secao(tree).props.apresentacao.onModo(false); });
  expect(secao(tree).props.apresentacao.ativa).toBe(false);
  expect(tree.root.findAll((n: any) => n.props && n.props.testID === "grade-apresentacao", { deep: false })).toHaveLength(0);
  act(() => { secao(tree).props.onTamanhos(["P", "M", "G"]); });
  act(() => { secao(tree).props.onCelula("|P", "3"); });
  await act(async () => { await botao(tree, "Salvar produto").props.onPress(); await new Promise((x) => setTimeout(x, 0)); });

  expect(mockAddProduct).toHaveBeenCalledTimes(1);
  expect(mockSave).toHaveBeenCalledTimes(1);
  const corpo = mockSave.mock.calls[0][2];
  expect(corpo.sizes).toEqual(["P", "M", "G"]);
  expect(corpo.matrix).toEqual({ "|P": 3, "|M": 0, "|G": 0 });
  expect("prices" in corpo).toBe(false);
  expect("costs" in corpo).toBe(false);
  expect("nao_vende" in corpo).toBe(false);
  tree.unmount();
});

test("perfumaria: produto com cor abre em Cor e tamanho; Apresentação pede tirar as cores", async () => {
  mockSegment = "perfumaria";
  mockVariacoes = BATOM;
  const tree = await montar(<ItemFormModal visible onClose={jest.fn()} editProduct={PERFUME} />);
  expect(secao(tree).props.apresentacao.ativa).toBe(false);
  act(() => { secao(tree).props.apresentacao.onModo(true); });
  expect(secao(tree).props.apresentacao.ativa).toBe(false);
  tree.unmount();
});

test("tester desmarcado na grade de cor e tamanho (outra frente): o PUT leva só o nao_vende", async () => {
  mockSegment = "varejo";
  mockVariacoes = BATOM;
  const tree = await montar(<ItemFormModal visible onClose={jest.fn()} editProduct={PERFUME} />);
  const testers = secao(tree).props.testers;
  expect(testers.marcadas).toEqual(["#C0392B|P"]);
  act(() => { secao(tree).props.testers.onNaoVende("#C0392B|P", false); });
  await act(async () => { await botao(tree, "Salvar alterações").props.onPress(); });
  expect(mockSave).toHaveBeenCalledTimes(1);
  const corpo = mockSave.mock.calls[0][2];
  expect(corpo.nao_vende).toEqual({ "#C0392B|P": false, "#C0392B|M": false });
  expect("prices" in corpo).toBe(false);
  expect("costs" in corpo).toBe(false);
  tree.unmount();
});

test("outra frente: produto novo abre como hoje, sem Apresentação nem controle de tester", async () => {
  mockSegment = "varejo";
  const tree = await montar(<ItemFormModal visible onClose={jest.fn()} />);
  expect(secao(tree).props.stockMode).toBe("single");
  expect(secao(tree).props.apresentacao).toBeNull();
  expect(secao(tree).props.testers).toBeNull();
  tree.unmount();
});

test("card Códigos segue o modo escolhido: Cor e tamanho só com tamanhos não fala em apresentação", async () => {
  mockSegment = "perfumaria";
  const tree = await montar(<ItemFormModal visible onClose={jest.fn()} />);
  act(() => { secao(tree).props.onTamanhos(["P", "M", "G"]); });
  const codigos = () => tree.root.findByType(SecaoCodigos);
  expect(codigos().props.gradeDeApresentacao).toBe(true);
  expect(textoDe(codigos())).toContain("Cada apresentação tem o seu.");
  act(() => { secao(tree).props.apresentacao.onModo(false); });
  expect(codigos().props.gradeDeApresentacao).toBe(false);
  expect(textoDe(codigos())).not.toContain("Cada apresentação tem o seu.");
  expect(textoDe(codigos())).toContain("Com cores e tamanhos, cada combinação tem o seu.");
  tree.unmount();
});
