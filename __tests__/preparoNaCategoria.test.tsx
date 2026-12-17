// ============================================================
// Bar e cozinha (fase 2, 17/12/2026) — "Preparo: Bar / Cozinha / Direto"
// na categoria.
//
// O que estes testes seguram:
//  1. Aparece só no Negócio (override de módulo antes do plano) E com as
//     comandas ligadas; sem QueryClient (os testes antigos de "Organizar
//     categorias") não aparece nem quebra.
//  2. Sem setor gravado = Direto. Escolher grava pela rota de categorias e
//     recarrega a lista; erro volta a escolha e avisa.
//  3. categoriesApi.setPreparoSetor: o PATCH de sempre; se o backend não
//     aceitar o campo no PATCH (400), a rota própria PUT /preparo-setor.
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";

jest.mock("react-native", () => ({
  View: "View", Text: "Text", Pressable: "Pressable",
  StyleSheet: { create: (s: any) => s }, Platform: { OS: "web" },
}));
jest.mock("@/constants/colors", () => ({ useColors: () => new Proxy({}, { get: (_t, k) => String(k) }) }));
const mockToast = { success: jest.fn(), error: jest.fn() };
jest.mock("@/components/Toast", () => ({ get toast() { return mockToast; } }));

let mockCompany: any = { id: "loja-1", plan: "negocio", module_overrides: null };
jest.mock("@/stores/auth", () => ({
  useAuthStore: (sel?: any) => {
    const st = { company: mockCompany };
    return sel ? sel(st) : st;
  },
}));
let mockSettings: any = { comanda_enabled: true };
jest.mock("@/hooks/usePdvSettings", () => ({ usePdvSettings: () => ({ settings: mockSettings }) }));
const mockRequest = jest.fn();
jest.mock("@/services/api", () => ({ request: (...a: any[]) => mockRequest(...a) }));

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { PreparoDaCategoria, setorDaCategoria } from "@/components/screens/catalogo/PreparoDaCategoria";
import { categoriesApi, type Category } from "@/services/categoriesApi";

const CAT = { id: "cat-1", name: "Drinks", preparo_setor: null } as unknown as Category;

function porId(tree: renderer.ReactTestRenderer, id: string) {
  return tree.root.findAll((n) => n.props.testID === id, { deep: false })[0];
}

let qc: QueryClient;
let arvores: renderer.ReactTestRenderer[] = [];
function montar(cat: Category = CAT, comCliente = true) {
  let tree!: renderer.ReactTestRenderer;
  act(() => {
    tree = renderer.create(comCliente
      ? <QueryClientProvider client={qc}><PreparoDaCategoria cat={cat} /></QueryClientProvider>
      : <PreparoDaCategoria cat={cat} />);
  });
  arvores.push(tree);
  return tree;
}
async function esperar() {
  await act(async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); });
}

beforeEach(() => {
  jest.clearAllMocks();
  mockCompany = { id: "loja-1", plan: "negocio", module_overrides: null };
  mockSettings = { comanda_enabled: true };
  qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});
afterEach(() => {
  arvores.forEach((t) => act(() => { t.unmount(); }));
  arvores = [];
});

describe("Preparo na categoria", () => {
  it("Negócio com comandas: três opções, sem setor = Direto", () => {
    const tree = montar();
    expect(porId(tree, "preparo-categoria-cat-1")).toBeTruthy();
    expect(porId(tree, "preparo-categoria-cat-1-bar")).toBeTruthy();
    expect(porId(tree, "preparo-categoria-cat-1-cozinha")).toBeTruthy();
    expect(porId(tree, "preparo-categoria-cat-1-direto").props.accessibilityState).toEqual({ selected: true });
    expect(porId(tree, "preparo-categoria-cat-1-bar").props.accessibilityState).toEqual({ selected: false });
  });

  it("some no Essencial, sem comandas ou sem QueryClient", () => {
    mockCompany = { id: "loja-1", plan: "essencial", module_overrides: null };
    expect(montar().toJSON()).toBeNull();
    mockCompany = { id: "loja-1", plan: "negocio", module_overrides: null };
    mockSettings = { comanda_enabled: false };
    expect(montar().toJSON()).toBeNull();
    mockSettings = { comanda_enabled: true };
    expect(montar(CAT, false).toJSON()).toBeNull();
  });

  it("override do módulo vale antes do plano", () => {
    mockCompany = { id: "loja-1", plan: "negocio", module_overrides: { bar_cozinha: false } };
    expect(montar().toJSON()).toBeNull();
  });

  it("escolher grava e recarrega as categorias", async () => {
    const espiao = jest.spyOn(categoriesApi, "setPreparoSetor").mockResolvedValue({} as any);
    const inval = jest.spyOn(qc, "invalidateQueries");
    const tree = montar({ ...CAT, preparo_setor: "bar" } as Category);
    expect(porId(tree, "preparo-categoria-cat-1-bar").props.accessibilityState).toEqual({ selected: true });
    await act(async () => { porId(tree, "preparo-categoria-cat-1-cozinha").props.onPress(); });
    await esperar();
    expect(espiao).toHaveBeenCalledWith("loja-1", "cat-1", "cozinha");
    expect(inval).toHaveBeenCalledWith({ queryKey: ["categories", "loja-1"] });
    expect(porId(tree, "preparo-categoria-cat-1-cozinha").props.accessibilityState).toEqual({ selected: true });
    espiao.mockRestore();
  });

  it("erro ao gravar: volta a escolha e avisa", async () => {
    const espiao = jest.spyOn(categoriesApi, "setPreparoSetor").mockRejectedValue({ status: 500 });
    const tree = montar();
    await act(async () => { porId(tree, "preparo-categoria-cat-1-bar").props.onPress(); });
    await esperar();
    expect(porId(tree, "preparo-categoria-cat-1-direto").props.accessibilityState).toEqual({ selected: true });
    expect(mockToast.error).toHaveBeenCalledWith("Não deu para salvar o preparo de Drinks.");
    espiao.mockRestore();
  });

  it("setorDaCategoria: só bar e cozinha; o resto é direto", () => {
    expect(setorDaCategoria({ preparo_setor: "bar" })).toBe("bar");
    expect(setorDaCategoria({ preparo_setor: "cozinha" })).toBe("cozinha");
    expect(setorDaCategoria({ preparo_setor: null })).toBe("direto");
    expect(setorDaCategoria({ preparo_setor: "x" as any })).toBe("direto");
    expect(setorDaCategoria(null)).toBe("direto");
  });
});

describe("categoriesApi.setPreparoSetor", () => {
  it("vai pelo PATCH da categoria", async () => {
    mockRequest.mockResolvedValueOnce({ id: "cat-1" });
    await categoriesApi.setPreparoSetor("loja-1", "cat-1", "bar");
    expect(mockRequest).toHaveBeenCalledTimes(1);
    expect(mockRequest.mock.calls[0][0]).toBe("/companies/loja-1/product-categories/cat-1");
    expect(mockRequest.mock.calls[0][1]).toMatchObject({ method: "PATCH", body: { preparo_setor: "bar" } });
  });

  it("PATCH sem o campo novo (400): a rota própria", async () => {
    mockRequest.mockRejectedValueOnce({ status: 400 }).mockResolvedValueOnce({ id: "cat-1" });
    await categoriesApi.setPreparoSetor("loja-1", "cat-1", "direto");
    expect(mockRequest.mock.calls[1][0]).toBe("/companies/loja-1/product-categories/cat-1/preparo-setor");
    expect(mockRequest.mock.calls[1][1]).toMatchObject({ method: "PUT", body: { preparo_setor: "direto" } });
  });

  it("outro erro não tenta a outra rota", async () => {
    mockRequest.mockRejectedValueOnce({ status: 403 });
    await expect(categoriesApi.setPreparoSetor("loja-1", "cat-1", "bar")).rejects.toEqual({ status: 403 });
    expect(mockRequest).toHaveBeenCalledTimes(1);
  });
});
