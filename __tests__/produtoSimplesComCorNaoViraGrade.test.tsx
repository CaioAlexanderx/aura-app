// ============================================================
// Produto simples com cor/tamanho no cadastro NÃO vira grade sozinho
// (15/12/2026, caso Lulume).
//
// Antes: abrir para editar um produto sem variação mas com "M" no tamanho
// trocava o formulário para "Por cor e tamanho"; o campo de quantidade
// sumia e o Salvar ignorava o que a lojista digitava (o produto parecia
// "por variação" e a alteração manual não pegava).
// Agora:
//   1. abre em "Quantidade única", com um aviso de como virar variação;
//   2. mudar a quantidade e salvar grava a quantidade, sem tocar na grade;
//   3. escolher "Por cor e tamanho" leva cor/tamanho e a quantidade de
//      agora para a grade, e o Salvar formaliza a variação;
//   4. produto sem cor/tamanho: nenhum aviso.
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

// Produto SEM variação no servidor (o caso da Lulume).
const mockVariacoes = {
  product_id: "p-9",
  product_name: "Macacão",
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
    return { data: undefined, isLoading: false };
  },
  useQueryClient: () => ({ invalidateQueries: jest.fn() }),
}));
jest.mock("@/stores/auth", () => ({ useAuthStore: () => ({ company: { id: "empresa-1" }, token: "t" }) }));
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
function porId(tree: any, id: string): any[] {
  return tree.root.findAll((n: any) => n.props && n.props.testID === id, { deep: false });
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

const MACACAO: any = {
  id: "p-9", name: "MACACAO UNISSEX BEGE M 120304", code: "MAC-943", barcode: "2002461359688", category: "Produtos",
  price: 129.9, cost: 35, stock: 1, minStock: 0, unit: "un", brand: "", notes: "", color: "#F5DEB3", size: "M",
  has_variants: false, isGroupShared: false,
};

beforeEach(() => {
  mockUpdateProduct.mockReset().mockResolvedValue(true);
  mockSave.mockReset().mockResolvedValue({});
});

test("abre em Quantidade única, com o aviso de como virar variação", async () => {
  const tree = await montar(<ItemFormModal visible onClose={jest.fn()} editProduct={MACACAO} />);
  expect(secao(tree).props.stockMode).toBe("single");
  const aviso = porId(tree, "estoque-oferta-do-pai");
  expect(aviso).toHaveLength(1);
  const t = textoDe(aviso[0]);
  expect(t).toMatch(/^Cor .+ · tamanho M estão no cadastro deste produto, que tem quantidade única\./);
  expect(t).toContain("\u201cPor cor e tamanho\u201d");
  expect(secao(tree).props.avisoDoPai).toBeNull();
  tree.unmount();
});

test("mudar a quantidade e salvar grava a quantidade, sem mexer na grade", async () => {
  const tree = await montar(<ItemFormModal visible onClose={jest.fn()} editProduct={MACACAO} />);
  act(() => { secao(tree).props.onEstoque("3"); });
  await act(async () => { await botao(tree, "Salvar alterações").props.onPress(); await new Promise((x) => setTimeout(x, 0)); });
  expect(mockUpdateProduct).toHaveBeenCalledTimes(1);
  const corpo = mockUpdateProduct.mock.calls[0][0];
  expect(corpo.stock).toBe(3);
  // cor e tamanho continuam no produto, como estavam
  expect(corpo.color).toBe("#F5DEB3");
  expect(corpo.size).toBe("M");
  expect(mockSave).not.toHaveBeenCalled();
  tree.unmount();
});

test("escolher \"Por cor e tamanho\" leva cor, tamanho e a quantidade de agora para a grade", async () => {
  const tree = await montar(<ItemFormModal visible onClose={jest.fn()} editProduct={MACACAO} />);
  act(() => { secao(tree).props.onEstoque("2"); });
  act(() => { secao(tree).props.onStockMode("variants"); });
  const sec = secao(tree);
  expect(sec.props.stockMode).toBe("variants");
  expect(sec.props.cores.map((c: any) => c.hex)).toEqual(["#F5DEB3"]);
  expect(sec.props.tamanhos).toEqual(["M"]);
  expect(sec.props.celulas).toEqual({ "#F5DEB3|M": "2" });
  expect(sec.props.avisoDoPai).toMatch(/\(2 un\) estavam no cadastro do produto, fora da grade/);
  expect(porId(tree, "estoque-oferta-do-pai")).toHaveLength(0);

  await act(async () => { await botao(tree, "Salvar alterações").props.onPress(); await new Promise((x) => setTimeout(x, 0)); });
  expect(mockSave).toHaveBeenCalledTimes(1);
  expect(mockSave.mock.calls[0][2].matrix).toEqual({ "#F5DEB3|M": 2 });
  expect(mockUpdateProduct.mock.calls[0][0].stock).toBe(2);
  tree.unmount();
});

test("produto sem cor nem tamanho: nenhum aviso", async () => {
  const tree = await montar(<ItemFormModal visible onClose={jest.fn()} editProduct={{ ...MACACAO, color: "", size: "" }} />);
  expect(secao(tree).props.stockMode).toBe("single");
  expect(porId(tree, "estoque-oferta-do-pai")).toHaveLength(0);
  tree.unmount();
});
