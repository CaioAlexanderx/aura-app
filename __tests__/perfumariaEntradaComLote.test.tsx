// ============================================================
// Perfumaria, fase 1 (18/12/2026): Entrada de mercadoria com lote.
// Lote e Validade aparecem SÓ com o controle ligado; desligado, a tela e o
// POST são os de sempre (o teste entradaMercadoriaTela continua valendo).
// ============================================================
const mockDarEntrada = jest.fn(async (..._a: any[]) => ({ quantity: 3, supplier: null, before: { stock_qty: 4 }, after: { stock_qty: 7 } }));
let mockSettings: any = {};
let mockSegmento: string | null = null;
jest.mock("@/services/api", () => ({ request: jest.fn(), companiesApi: { variants: jest.fn() }, pdvSettingsApi: { get: jest.fn() } }));
jest.mock("@/services/suppliersApi", () => ({
  suppliersApi: { list: jest.fn(), create: jest.fn() },
  fornecedoresDoProdutoApi: { list: jest.fn(), darEntrada: (...a: any[]) => mockDarEntrada(...a) },
}));
jest.mock("@/stores/auth", () => ({ useAuthStore: () => ({ token: "t", company: { id: "c1", segment: mockSegmento } }) }));
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: jest.fn() } }));
jest.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({ invalidateQueries: jest.fn() }),
  useQuery: jest.fn(({ queryKey }: any) => {
    if (queryKey[0] === "pdv-settings") return { data: { settings: mockSettings }, isLoading: false };
    if (queryKey[0] === "suppliers") return { data: { suppliers: [] } };
    if (queryKey[0] === "product-suppliers") return { data: { suppliers: [], product: { avg_cost: 0 } } };
    return { data: undefined, isLoading: false };
  }),
}));
jest.mock("react-native", () => {
  const RN = jest.requireActual("react-native");
  return { ...RN, Modal: ({ visible, children }: any) => (visible ? children : null) };
});
jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("@/components/ProductImageUpload", () => ({ ProductImageUpload: "ProductImageUpload" }));

import React from "react";
import renderer, { act } from "react-test-renderer";
import { EntradaMercadoriaModal } from "@/components/screens/estoque/EntradaMercadoriaModal";

const PRODUTO = { id: "p1", name: "Colônia Brisa 100 ml", stock: 4, cost: null, price: 89, unit: "un", has_variants: false };
const achar = (t: renderer.ReactTestRenderer, id: string) => t.root.findAll((n: any) => n.props && n.props.testID === id);
function montar() {
  let tree!: renderer.ReactTestRenderer;
  act(() => { tree = renderer.create(<EntradaMercadoriaModal visible produto={PRODUTO as any} semCusto onClose={() => {}} />); });
  return tree;
}

beforeEach(() => { mockDarEntrada.mockClear(); mockSettings = {}; mockSegmento = null; });

test("controle desligado (outra frente): sem Lote e Validade, POST de sempre", async () => {
  const tree = montar();
  expect(achar(tree, "entrada-lote")).toHaveLength(0);
  expect(achar(tree, "entrada-validade")).toHaveLength(0);
  act(() => { achar(tree, "entrada-quantidade")[0].props.onChangeText("3"); });
  await act(async () => { achar(tree, "entrada-confirmar")[0].props.onPress(); });
  expect(mockDarEntrada).toHaveBeenCalledWith("c1", "p1", { quantity: 3 }, expect.any(String));
});

test("perfumaria: Lote e Validade; MM/AAAA vai como o último dia do mês, ao lado da quantidade", async () => {
  mockSegmento = "perfumaria";
  const tree = montar();
  expect(achar(tree, "entrada-lote").length).toBeGreaterThan(0);
  act(() => { achar(tree, "entrada-quantidade")[0].props.onChangeText("3"); });
  act(() => { achar(tree, "entrada-lote")[0].props.onChangeText("L2311"); });
  act(() => { achar(tree, "entrada-validade")[0].props.onChangeText("02/2027"); });
  await act(async () => { achar(tree, "entrada-confirmar")[0].props.onPress(); });
  expect(mockDarEntrada).toHaveBeenCalledWith("c1", "p1", { quantity: 3, lote: "L2311", validade: "2027-02-28" }, expect.any(String));
});

test("qa-pf-05: validade que já venceu avisa e deixa gravar", async () => {
  mockSegmento = "perfumaria";
  const tree = montar();
  act(() => { achar(tree, "entrada-quantidade")[0].props.onChangeText("3"); });
  act(() => { achar(tree, "entrada-validade")[0].props.onChangeText("12/2099"); });
  expect(achar(tree, "entrada-validade-vencida")).toHaveLength(0);
  act(() => { achar(tree, "entrada-validade")[0].props.onChangeText("01/2020"); });
  expect(achar(tree, "entrada-validade-vencida").length).toBeGreaterThan(0);
  expect(achar(tree, "entrada-validade-erro")).toHaveLength(0);
  await act(async () => { achar(tree, "entrada-confirmar")[0].props.onPress(); });
  expect(mockDarEntrada).toHaveBeenCalledWith("c1", "p1", { quantity: 3, validade: "2020-01-31" }, expect.any(String));
});

test("validade inválida não deixa gravar", async () => {
  mockSettings = { lote_validade: true };
  const tree = montar();
  act(() => { achar(tree, "entrada-quantidade")[0].props.onChangeText("3"); });
  act(() => { achar(tree, "entrada-validade")[0].props.onChangeText("31/02/2027"); });
  expect(achar(tree, "entrada-validade-erro").length).toBeGreaterThan(0);
  await act(async () => { achar(tree, "entrada-confirmar")[0].props.onPress(); });
  expect(mockDarEntrada).not.toHaveBeenCalled();
});

test("perfumaria com o controle desligado na configuração: sem os campos", () => {
  mockSegmento = "perfumaria";
  mockSettings = { lote_validade: false };
  const tree = montar();
  expect(achar(tree, "entrada-lote")).toHaveLength(0);
});
