// ============================================================
// Bar e cozinha (fase 2, 17/12/2026) — "Preparo: Bar / Cozinha / Direto"
// na categoria.
//
// O que estes testes seguram:
//  1. Aparece só no Negócio (override de módulo antes do plano) E com as
//     comandas ligadas; sem QueryClient (os testes antigos de "Organizar
//     categorias") não aparece nem quebra.
//  2. Herança (revisão 18/12): sem setor gravado vale o da mãe mais próxima
//     (marcado de leve, "da categoria Bebidas"); ninguém acima → Direto
//     ("padrão"). "Direto" grava de verdade e corta a herança; tocar de novo
//     na opção gravada manda null e volta a herdar. Erro volta e avisa.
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
import {
  PreparoDaCategoria, setorGravado, herancaParaFilhos, setorQueVale, proximoSetor, type SetorHerdado,
} from "@/components/screens/catalogo/PreparoDaCategoria";
import { categoriesApi, type Category } from "@/services/categoriesApi";

const CAT = { id: "cat-1", name: "Drinks", preparo_setor: null } as unknown as Category;

function porId(tree: renderer.ReactTestRenderer, id: string) {
  return tree.root.findAll((n) => n.props.testID === id, { deep: false })[0];
}

let qc: QueryClient;
let arvores: renderer.ReactTestRenderer[] = [];
function montar(cat: Category = CAT, comCliente = true, herdado: SetorHerdado | null = null) {
  let tree!: renderer.ReactTestRenderer;
  act(() => {
    tree = renderer.create(comCliente
      ? <QueryClientProvider client={qc}><PreparoDaCategoria cat={cat} herdado={herdado} /></QueryClientProvider>
      : <PreparoDaCategoria cat={cat} herdado={herdado} />);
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
  function estado(tree: renderer.ReactTestRenderer, v: string) {
    const n = porId(tree, "preparo-categoria-cat-1-" + v);
    const estilo = [].concat(...[n.props.style]).filter(Boolean);
    return {
      selected: n.props.accessibilityState.selected,
      cheia: estilo.some((x: any) => x && x.backgroundColor === "violet"),
      herdada: estilo.some((x: any) => x && x.borderStyle === "dashed"),
    };
  }
  function legenda(tree: renderer.ReactTestRenderer) {
    const n = porId(tree, "preparo-categoria-cat-1-legenda");
    return n ? n.props.children : undefined;
  }

  it("raiz sem setor: Direto marcado de leve, legenda 'padrão'", () => {
    const tree = montar();
    expect(porId(tree, "preparo-categoria-cat-1-bar")).toBeTruthy();
    expect(porId(tree, "preparo-categoria-cat-1-cozinha")).toBeTruthy();
    expect(estado(tree, "direto")).toEqual({ selected: true, cheia: false, herdada: true });
    expect(estado(tree, "bar")).toEqual({ selected: false, cheia: false, herdada: false });
    expect(legenda(tree)).toBe("padrão");
  });

  it("subcategoria sem setor mostra o herdado da mãe, de leve, com a legenda", () => {
    const tree = montar(CAT, true, { setor: "bar", de: "Bebidas" });
    expect(estado(tree, "bar")).toEqual({ selected: true, cheia: false, herdada: true });
    expect(estado(tree, "direto")).toEqual({ selected: false, cheia: false, herdada: false });
    expect(legenda(tree)).toBe("da categoria Bebidas");
  });

  it("setor gravado: opção cheia, sem legenda (vale mais que o herdado)", () => {
    const tree = montar({ ...CAT, preparo_setor: "cozinha" } as Category, true, { setor: "bar", de: "Bebidas" });
    expect(estado(tree, "cozinha")).toEqual({ selected: true, cheia: true, herdada: false });
    expect(estado(tree, "bar").selected).toBe(false);
    expect(legenda(tree)).toBeUndefined();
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

  it("'Direto' grava de verdade, mesmo sendo o que já vale (corta a herança)", async () => {
    const espiao = jest.spyOn(categoriesApi, "setPreparoSetor").mockResolvedValue({} as any);
    const inval = jest.spyOn(qc, "invalidateQueries");
    const tree = montar();
    await act(async () => { porId(tree, "preparo-categoria-cat-1-direto").props.onPress(); });
    await esperar();
    expect(espiao).toHaveBeenCalledWith("loja-1", "cat-1", "direto");
    expect(inval).toHaveBeenCalledWith({ queryKey: ["categories", "loja-1"] });
    expect(estado(tree, "direto")).toEqual({ selected: true, cheia: true, herdada: false });
    expect(legenda(tree)).toBeUndefined();
    espiao.mockRestore();
  });

  it("tocar de novo na opção gravada manda null e volta a herdar", async () => {
    const espiao = jest.spyOn(categoriesApi, "setPreparoSetor").mockResolvedValue({} as any);
    const tree = montar({ ...CAT, preparo_setor: "direto" } as Category, true, { setor: "bar", de: "Bebidas" });
    await act(async () => { porId(tree, "preparo-categoria-cat-1-direto").props.onPress(); });
    await esperar();
    expect(espiao).toHaveBeenCalledWith("loja-1", "cat-1", null);
    expect(estado(tree, "bar")).toEqual({ selected: true, cheia: false, herdada: true });
    expect(legenda(tree)).toBe("da categoria Bebidas");
    espiao.mockRestore();
  });

  it("escolher outro setor grava", async () => {
    const espiao = jest.spyOn(categoriesApi, "setPreparoSetor").mockResolvedValue({} as any);
    const tree = montar({ ...CAT, preparo_setor: "bar" } as Category);
    await act(async () => { porId(tree, "preparo-categoria-cat-1-cozinha").props.onPress(); });
    await esperar();
    expect(espiao).toHaveBeenCalledWith("loja-1", "cat-1", "cozinha");
    expect(estado(tree, "cozinha").cheia).toBe(true);
    espiao.mockRestore();
  });

  it("erro ao gravar: volta como estava e avisa", async () => {
    const espiao = jest.spyOn(categoriesApi, "setPreparoSetor").mockRejectedValue({ status: 500 });
    const tree = montar();
    await act(async () => { porId(tree, "preparo-categoria-cat-1-bar").props.onPress(); });
    await esperar();
    expect(estado(tree, "direto")).toEqual({ selected: true, cheia: false, herdada: true });
    expect(mockToast.error).toHaveBeenCalledWith("Não deu para salvar o preparo de Drinks.");
    espiao.mockRestore();
  });
});

describe("herança pela árvore (contas puras)", () => {
  it("setorGravado: bar, cozinha e direto valem; o resto é null (herda)", () => {
    expect(setorGravado({ preparo_setor: "bar" })).toBe("bar");
    expect(setorGravado({ preparo_setor: "direto" })).toBe("direto");
    expect(setorGravado({ preparo_setor: null })).toBeNull();
    expect(setorGravado({ preparo_setor: "x" as any })).toBeNull();
    expect(setorGravado(null)).toBeNull();
  });
  it("Bebidas (bar) > Destilados (sem) > Cachaças (sem): as duas herdam de Bebidas; Direto corta", () => {
    const deBebidas = herancaParaFilhos({ name: "Bebidas", preparo_setor: "bar" }, null);
    expect(deBebidas).toEqual({ setor: "bar", de: "Bebidas" });
    const deDestilados = herancaParaFilhos({ name: "Destilados", preparo_setor: null }, deBebidas);
    expect(deDestilados).toEqual({ setor: "bar", de: "Bebidas" });
    expect(setorQueVale(null, deDestilados)).toBe("bar");
    const deLongNeck = herancaParaFilhos({ name: "Long neck", preparo_setor: "direto" }, deBebidas);
    expect(deLongNeck).toEqual({ setor: "direto", de: "Long neck" });
    expect(setorQueVale(null, null)).toBe("direto");
    expect(setorQueVale("cozinha", deBebidas)).toBe("cozinha");
  });
  it("proximoSetor: a mesma volta a herdar; outra (inclusive Direto) grava", () => {
    expect(proximoSetor("bar", "bar")).toBeNull();
    expect(proximoSetor(null, "direto")).toBe("direto");
    expect(proximoSetor("bar", "direto")).toBe("direto");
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
