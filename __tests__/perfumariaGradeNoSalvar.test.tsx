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

jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: () => null, default: () => null }));
jest.mock("@/components/Toast", () => ({
  toast: { success: jest.fn(), error: jest.fn(), info: jest.fn(), warning: jest.fn() },
}));
jest.mock("@/components/BarcodeQRSection", () => ({ BarcodeQRSection: () => null }));
jest.mock("@/components/catalog/CategoryTreePicker", () => ({ CategoryTreePicker: () => null }));
jest.mock("@/components/ProductImageUpload", () => ({ ProductImageUpload: () => null }));

const mockVariacoes = {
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
import { SecaoEstoque } from "@/components/screens/estoque/item-form/SecaoEstoque";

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
