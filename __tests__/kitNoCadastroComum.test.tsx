// ============================================================
// Kit no cadastro comum (Perfumaria, fase 2; revisão B2 do #1582)
//
// O kit "na_hora" chega no catálogo com o estoque = dá para montar. Abrir o
// kit no cadastro comum e salvar gravava esse número como stock_qty do kit.
// Agora:
//   1. o campo Estoque fica travado, com "Vem dos itens do kit. Gerencie em Kits.";
//   2. o Salvar não manda `stock` (undefined some do PATCH), nos dois modos;
//   3. produto comum continua mandando o estoque;
//   4. kit fica fora da Conferência de estoque (eContavel).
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
import { SecaoEstoque, TEXTO_ESTOQUE_DO_KIT } from "@/components/screens/estoque/item-form/SecaoEstoque";
import { eContavel } from "@/utils/conferenciaContagem";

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

const KIT: any = {
  id: "p-9", name: "Kit Dia das Mães", code: "KIT-1", barcode: "7899", category: "Kits",
  price: 169, cost: 91, stock: 6, minStock: 0, unit: "un", brand: "", notes: "", color: "", size: "",
  has_variants: false, isGroupShared: false, kitModo: "na_hora",
};

beforeEach(() => {
  mockUpdateProduct.mockReset().mockResolvedValue(true);
  mockSave.mockReset().mockResolvedValue({});
});

test("kit na hora: o Estoque fica travado com o aviso, e o Salvar não manda stock", async () => {
  const tree = await montar(<ItemFormModal visible onClose={jest.fn()} editProduct={KIT} />);
  expect(secao(tree).props.estoqueDoKit).toBe(true);
  expect(porId(tree, "estoque-do-kit")).toHaveLength(1);
  const campo = porId(tree, "estoque-do-kit-qtd")[0];
  expect(campo.props.editable).toBe(false);
  expect(textoDe(porId(tree, "estoque-do-kit")[0])).toContain(TEXTO_ESTOQUE_DO_KIT);
  expect(TEXTO_ESTOQUE_DO_KIT).toBe("Vem dos itens do kit. Gerencie em Kits.");
  await act(async () => { await botao(tree, "Salvar alterações").props.onPress(); await new Promise((x) => setTimeout(x, 0)); });
  expect(mockUpdateProduct).toHaveBeenCalledTimes(1);
  const corpo = mockUpdateProduct.mock.calls[0][0];
  expect(corpo.stock).toBeUndefined();
  expect("stock_qty" in JSON.parse(JSON.stringify({ stock_qty: corpo.stock }))).toBe(false);
  expect(corpo.price).toBe(169);
  tree.unmount();
});

test("kit pronto: também não grava estoque pelo cadastro (é o Montar kits)", async () => {
  const tree = await montar(<ItemFormModal visible onClose={jest.fn()} editProduct={{ ...KIT, kitModo: "pronto", stock: 3 }} />);
  expect(secao(tree).props.estoqueDoKit).toBe(true);
  await act(async () => { await botao(tree, "Salvar alterações").props.onPress(); await new Promise((x) => setTimeout(x, 0)); });
  expect(mockUpdateProduct.mock.calls[0][0].stock).toBeUndefined();
  tree.unmount();
});

test("produto comum: nada muda, o estoque vai no Salvar", async () => {
  const comum = { ...KIT, kitModo: undefined, name: "Colônia" };
  delete comum.kitModo;
  const tree = await montar(<ItemFormModal visible onClose={jest.fn()} editProduct={comum} />);
  expect(secao(tree).props.estoqueDoKit).toBe(false);
  expect(porId(tree, "estoque-do-kit")).toHaveLength(0);
  act(() => { secao(tree).props.onEstoque("4"); });
  await act(async () => { await botao(tree, "Salvar alterações").props.onPress(); await new Promise((x) => setTimeout(x, 0)); });
  expect(mockUpdateProduct.mock.calls[0][0].stock).toBe(4);
  tree.unmount();
});

test("Conferência de estoque: kit não é contável; produto e serviço como antes", () => {
  expect(eContavel({ id: "k", name: "Kit", kitModo: "na_hora" })).toBe(false);
  expect(eContavel({ id: "k", name: "Kit", kitModo: "pronto" })).toBe(false);
  expect(eContavel({ id: "p", name: "Colônia", unit: "un" })).toBe(true);
  expect(eContavel({ id: "s", name: "Serviço", unit: "srv" })).toBe(false);
});
