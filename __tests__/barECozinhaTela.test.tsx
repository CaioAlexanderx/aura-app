// ============================================================
// Bar e cozinha (Adegas e Bares, fase 2, 17/12/2026) — a tela com a API
// mockada (mockup, tela 3).
//
// O que estes testes seguram:
//  1. Colunas Bar · N, Cozinha · N e "Para o garçom levar"; relógio; cartão
//     com mesa ou balcão, minutos, itens, observação e "Atrasado".
//  2. Tocar no cartão novo marca pronto (rota com comanda, rodada e setor) e
//     ele passa para "Para o garçom levar"; "Desfazer" volta para novo.
//  3. Tocar no cartão pronto marca entregue (sai da tela); "Desfazer" volta
//     para pronto (desfazer + pronto).
//  4. Filtro por setor: a TV só da cozinha, lembrado no aparelho.
//  5. Impressão: ligada no bar, pede só os novos não impressos do bar e
//     imprime SÓ o que o servidor devolveu como marcado por este pedido.
//  6. Backend sem a fase 2 (404): aviso curto, sem quebrar. Erro ao marcar:
//     aviso e o cartão volta pelo recarregar.
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";

let mockLargura = 1280;
jest.mock("react-native", () => ({
  View: "View",
  Text: "Text",
  Pressable: "Pressable",
  ScrollView: "ScrollView",
  ActivityIndicator: "ActivityIndicator",
  StyleSheet: { create: (s: any) => s },
  Platform: { OS: "web", select: (o: any) => o.web ?? o.default },
  useWindowDimensions: () => ({ width: mockLargura, height: 800 }),
}));
jest.mock("@/constants/colors", () => ({ Colors: new Proxy({}, { get: (_t, k) => String(k) }) }));

const mockToast = { success: jest.fn(), error: jest.fn(), info: jest.fn(), warning: jest.fn() };
jest.mock("@/components/Toast", () => ({ get toast() { return mockToast; } }));

jest.mock("@/stores/auth", () => ({
  useAuthStore: () => ({ company: { id: "empresa-1", trade_name: "Adega de Teste" }, isDemo: false }),
}));

const mockImprimir = jest.fn((_html: string) => Promise.resolve());
jest.mock("@/components/screens/bar-cozinha/imprimirPedido", () => ({
  imprimirPedido: (html: string) => mockImprimir(html),
  impressaoDoPedidoSuportada: () => true,
}));

const mockApi = { listar: jest.fn(), pronto: jest.fn(), desfazer: jest.fn(), entregue: jest.fn(), impresso: jest.fn() };
jest.mock("@/services/preparoApi", () => {
  const real = jest.requireActual("@/services/preparoApi");
  const m: any = { chaveDoPreparo: real.chaveDoPreparo, preparoIndisponivel: real.preparoIndisponivel };
  Object.defineProperty(m, "preparoApi", { get: () => mockApi });
  return m;
});

// react-query: cada chave devolve o que o teste preparou; setQueryData
// muda o dado e redesenha (a marca otimista).
let mockDados: Record<string, { data?: any; error?: any }> = {};
const mockOuvintes = new Set<() => void>();
const mockInvalidate = jest.fn();
jest.mock("@tanstack/react-query", () => {
  const R = require("react");
  return {
    useQuery: (o: any) => {
      const [, redesenhar] = R.useReducer((x: number) => x + 1, 0);
      R.useEffect(() => { mockOuvintes.add(redesenhar); return () => { mockOuvintes.delete(redesenhar); }; }, []);
      const r = mockDados[JSON.stringify(o.queryKey)] || {};
      return { data: r.data, error: r.error || null, isError: !!r.error, isLoading: false, refetch: jest.fn(), dataUpdatedAt: 0 };
    },
    useQueryClient: () => ({
      invalidateQueries: mockInvalidate,
      setQueryData: (k: any, f: any) => {
        const chave = JSON.stringify(k);
        const atual = mockDados[chave] || {};
        mockDados[chave] = { ...atual, data: typeof f === "function" ? f(atual.data) : f };
        mockOuvintes.forEach((l) => l());
      },
    }),
  };
});

import { TelaBarECozinha } from "@/components/screens/bar-cozinha/TelaBarECozinha";
import type { Cartao, RespostaDoPreparo } from "@/utils/preparo";

const AGORA = Date.parse("2026-12-19T00:12:00Z"); // 21:12 em São Paulo
const CHAVE = JSON.stringify(["preparo", "empresa-1", "todos"]);

function cartao(p: Partial<Cartao>): Cartao {
  return {
    chave: "k", comanda_id: "c1", comanda_number: 14, comanda_name: null, mesa: { numero: 7 }, rodada: 1,
    setor: "bar", status: "novo", desde: "2026-12-19T00:05:00Z", minutos: 7, atrasado: false, impresso: false,
    itens: [{ item_id: "i1", nome: "Caipirinha", quantidade: 2, obs: "1 sem açúcar", pronto: false }],
    ...p,
  };
}

function resposta(): RespostaDoPreparo {
  return {
    agora: "2026-12-19T00:12:00Z",
    atraso_min: { bar: 10, cozinha: 20 },
    cartoes: [
      cartao({ chave: "b7", comanda_id: "c7", rodada: 2 }),
      cartao({ chave: "b14", comanda_id: "c14", mesa: null, comanda_number: 14, desde: "2026-12-19T00:11:00Z", impresso: true,
        itens: [{ item_id: "i9", nome: "Cachaça da casa", quantidade: 1 }] }),
      cartao({ chave: "k10", comanda_id: "c10", setor: "cozinha", mesa: { numero: 10 }, desde: "2026-12-18T23:50:00Z", atrasado: true,
        itens: [{ item_id: "i5", nome: "Batata com queijo", quantidade: 1 }] }),
      cartao({ chave: "k8", comanda_id: "c8", setor: "cozinha", status: "pronto", mesa: { numero: 8 }, desde: "2026-12-19T00:10:00Z",
        itens: [{ item_id: "i6", nome: "Porção de pastel", quantidade: 2, pronto: true }] }),
      cartao({ chave: "velho", comanda_id: "c3", status: "entregue", mesa: { numero: 3 } }),
    ],
  };
}

function porId(tree: renderer.ReactTestRenderer, id: string) {
  return tree.root.findAll((n) => n.props.testID === id, { deep: false })[0];
}
function texto(node: any): string {
  if (node == null) return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(texto).join("");
  return (node.children || []).map(texto).join("");
}
async function esperar() {
  await act(async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); });
}

let arvores: renderer.ReactTestRenderer[] = [];
beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Date, "now").mockReturnValue(AGORA);
  mockLargura = 1280;
  window.localStorage.clear();
  mockDados = { [CHAVE]: { data: resposta() } };
  mockApi.pronto.mockResolvedValue({ ok: true });
  mockApi.desfazer.mockResolvedValue({ ok: true });
  mockApi.entregue.mockResolvedValue({ ok: true });
  mockApi.impresso.mockResolvedValue({ chaves: [] });
});
afterEach(() => {
  arvores.forEach((t) => act(() => { t.unmount(); }));
  arvores = [];
  (Date.now as any).mockRestore?.();
});

function montar() {
  let tree!: renderer.ReactTestRenderer;
  act(() => { tree = renderer.create(<TelaBarECozinha />); });
  arvores.push(tree);
  return tree;
}

describe("Tela 3 — Bar e cozinha", () => {
  it("colunas, contagem, relógio, cartões com observação e atraso", () => {
    const tree = montar();
    const tudo = texto(tree.toJSON());
    expect(tudo).toContain("Toque no cartão para marcar pronto");
    expect(texto(porId(tree, "preparo-relogio"))).toBe("21:12");
    expect(texto(porId(tree, "preparo-titulo-bar"))).toBe("Bar · 2");
    expect(texto(porId(tree, "preparo-titulo-cozinha"))).toBe("Cozinha · 1");
    expect(texto(porId(tree, "preparo-titulo-levar"))).toBe("Para o garçom levar");

    const b7 = texto(porId(tree, "preparo-cartao-b7"));
    expect(b7).toContain("Mesa 07");
    expect(b7).toContain("7 min");
    expect(b7).toContain("2× Caipirinha");
    expect(b7).toContain("1 sem açúcar");
    expect(b7).toContain("Pronto");
    expect(texto(porId(tree, "preparo-cartao-b14"))).toContain("Balcão 14");

    expect(texto(porId(tree, "preparo-atrasado-k10"))).toBe("Atrasado");
    expect(texto(porId(tree, "preparo-tempo-k10"))).toBe("22 min");
    expect(porId(tree, "preparo-atrasado-b7")).toBeUndefined();

    const k8 = texto(porId(tree, "preparo-levar-k8"));
    expect(k8).toContain("Mesa 08");
    expect(k8).toContain("2× Porção de pastel");
    expect(k8).toContain("Cozinha · há 2 min");
    // Entregue não aparece.
    expect(tudo).not.toContain("Mesa 03");
  });

  it("tocar no cartão marca pronto; ele vai para o garçom levar; Desfazer volta", async () => {
    const tree = montar();
    await act(async () => { porId(tree, "preparo-cartao-b7").props.onPress(); });
    await esperar();
    expect(mockApi.pronto).toHaveBeenCalledWith("empresa-1", { comanda_id: "c7", rodada: 2, setor: "bar" });
    expect(porId(tree, "preparo-cartao-b7")).toBeUndefined();
    expect(porId(tree, "preparo-levar-b7")).toBeTruthy();
    expect(texto(porId(tree, "preparo-titulo-bar"))).toBe("Bar · 1");
    expect(texto(porId(tree, "preparo-desfazer-texto"))).toBe("Mesa 07 · pronto");
    expect(mockInvalidate).toHaveBeenCalled();

    await act(async () => { porId(tree, "preparo-desfazer").props.onPress(); });
    await esperar();
    expect(mockApi.desfazer).toHaveBeenCalledWith("empresa-1", { comanda_id: "c7", rodada: 2, setor: "bar" });
    expect(mockApi.pronto).toHaveBeenCalledTimes(1);
    expect(porId(tree, "preparo-cartao-b7")).toBeTruthy();
    expect(porId(tree, "preparo-desfazer-faixa")).toBeUndefined();
  });

  it("no garçom levar, tocar marca entregue; Desfazer volta para pronto", async () => {
    const tree = montar();
    await act(async () => { porId(tree, "preparo-levar-k8").props.onPress(); });
    await esperar();
    expect(mockApi.entregue).toHaveBeenCalledWith("empresa-1", { comanda_id: "c8", rodada: 1, setor: "cozinha" });
    expect(porId(tree, "preparo-levar-k8")).toBeUndefined();
    expect(texto(porId(tree, "preparo-desfazer-texto"))).toBe("Mesa 08 · entregue");

    await act(async () => { porId(tree, "preparo-desfazer").props.onPress(); });
    await esperar();
    expect(mockApi.desfazer).toHaveBeenCalledWith("empresa-1", { comanda_id: "c8", rodada: 1, setor: "cozinha" });
    expect(mockApi.pronto).toHaveBeenCalledWith("empresa-1", { comanda_id: "c8", rodada: 1, setor: "cozinha" });
    expect(mockApi.desfazer.mock.invocationCallOrder[0]).toBeLessThan(mockApi.pronto.mock.invocationCallOrder[0]);
    expect(porId(tree, "preparo-levar-k8")).toBeTruthy();
  });

  it("o Desfazer some sozinho depois de alguns segundos", async () => {
    jest.useFakeTimers();
    try {
      const tree = montar();
      await act(async () => { porId(tree, "preparo-levar-k8").props.onPress(); });
      await act(async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); });
      expect(porId(tree, "preparo-desfazer-faixa")).toBeTruthy();
      act(() => { jest.advanceTimersByTime(8100); });
      expect(porId(tree, "preparo-desfazer-faixa")).toBeUndefined();
    } finally {
      jest.useRealTimers();
    }
  });

  it("filtro por setor: a TV só da cozinha, lembrado no aparelho", () => {
    const tree = montar();
    act(() => { porId(tree, "preparo-filtro-cozinha").props.onPress(); });
    expect(porId(tree, "preparo-coluna-bar")).toBeUndefined();
    expect(texto(porId(tree, "preparo-titulo-cozinha"))).toBe("Cozinha · 1");
    expect(porId(tree, "preparo-levar-k8")).toBeTruthy();
    expect(JSON.parse(window.localStorage.getItem("aura_bar_cozinha:empresa-1") || "{}").filtro).toBe("cozinha");

    // Recarregou: volta só com a cozinha.
    const outra = montar();
    expect(porId(outra, "preparo-coluna-bar")).toBeUndefined();
    act(() => { porId(outra, "preparo-filtro-bar").props.onPress(); });
    expect(porId(outra, "preparo-coluna-cozinha")).toBeUndefined();
    expect(porId(outra, "preparo-levar-k8")).toBeUndefined();
  });

  it("imprimir os pedidos do bar: pede só os novos não impressos e imprime só os devolvidos", async () => {
    mockDados[CHAVE].data.cartoes.push(cartao({ chave: "b5", comanda_id: "c5", mesa: { numero: 5 }, itens: [{ item_id: "i7", nome: "Gin tônica", quantidade: 1 }] }));
    // b5 já saiu em outro aparelho: o servidor devolve só b7.
    mockApi.impresso.mockResolvedValue({ chaves: ["b7"] });
    const tree = montar();
    expect(mockApi.impresso).not.toHaveBeenCalled();
    await act(async () => { porId(tree, "preparo-imprimir-bar").props.onPress(); });
    await esperar();
    expect(mockApi.impresso).toHaveBeenCalledTimes(1);
    expect(mockApi.impresso.mock.calls[0][0]).toBe("empresa-1");
    expect(mockApi.impresso.mock.calls[0][1].sort()).toEqual(["b5", "b7"]);
    expect(mockImprimir).toHaveBeenCalledTimes(1);
    const html = mockImprimir.mock.calls[0][0];
    expect(html).toContain("<h1>BAR</h1>");
    expect(html).toContain("MESA 07");
    expect(html).toContain("2x Caipirinha");
    expect(html).toContain("&gt; 1 sem açúcar");
    expect(JSON.parse(window.localStorage.getItem("aura_bar_cozinha:empresa-1") || "{}").imprimir).toEqual({ bar: true, cozinha: false });

    // Nova atualização com os mesmos cartões: não pede de novo.
    await act(async () => {
      mockDados[CHAVE] = { data: { ...mockDados[CHAVE].data, cartoes: mockDados[CHAVE].data.cartoes.slice() } };
      mockOuvintes.forEach((l) => l());
    });
    await esperar();
    expect(mockApi.impresso).toHaveBeenCalledTimes(1);
  });

  it("impressão que falhou na rede: tenta de novo na próxima atualização", async () => {
    window.localStorage.setItem("aura_bar_cozinha:empresa-1", JSON.stringify({ filtro: "todos", imprimir: { bar: false, cozinha: true } }));
    mockApi.impresso.mockRejectedValueOnce({ status: 0 }).mockResolvedValueOnce({ chaves: ["k10"] });
    const tree = montar();
    await esperar();
    expect(mockApi.impresso).toHaveBeenCalledWith("empresa-1", ["k10"]);
    expect(mockImprimir).not.toHaveBeenCalled();
    await act(async () => {
      mockDados[CHAVE] = { data: { ...mockDados[CHAVE].data } };
      mockOuvintes.forEach((l) => l());
    });
    await esperar();
    expect(mockApi.impresso).toHaveBeenCalledTimes(2);
    expect(mockImprimir).toHaveBeenCalledTimes(1);
    expect(mockImprimir.mock.calls[0][0]).toContain("<h1>COZINHA</h1>");
    expect(porId(tree, "preparo-imprimir-cozinha").props.accessibilityState).toEqual({ checked: true });
  });

  it("backend sem a fase 2 (404): aviso curto, sem quebrar", () => {
    mockDados[CHAVE] = { error: { status: 404, data: { error: "Not found" } } };
    const tree = montar();
    expect(texto(porId(tree, "preparo-indisponivel"))).toContain("ainda não está disponível nesta loja");
    expect(porId(tree, "preparo-coluna-bar")).toBeUndefined();
  });

  it("outro erro: tentar de novo", () => {
    mockDados[CHAVE] = { error: { status: 500 } };
    const tree = montar();
    expect(porId(tree, "preparo-erro")).toBeTruthy();
    expect(porId(tree, "preparo-indisponivel")).toBeUndefined();
  });

  it("erro ao marcar pronto: aviso, sem Desfazer, e recarrega", async () => {
    mockApi.pronto.mockRejectedValueOnce({ status: 500 });
    const tree = montar();
    await act(async () => { porId(tree, "preparo-cartao-b7").props.onPress(); });
    await esperar();
    expect(mockToast.error).toHaveBeenCalledWith("Não deu para marcar Mesa 07 como pronto. Tente de novo.");
    expect(porId(tree, "preparo-desfazer-faixa")).toBeUndefined();
    expect(mockInvalidate).toHaveBeenCalledWith({ queryKey: ["preparo", "empresa-1", "todos"] });
  });

  it("sem nenhum pedido: colunas vazias e a dica da categoria", () => {
    mockDados[CHAVE] = { data: { cartoes: [], agora: null } };
    const tree = montar();
    expect(texto(porId(tree, "preparo-titulo-bar"))).toBe("Bar · 0");
    expect(texto(porId(tree, "preparo-dica"))).toContain("Organizar categorias");
  });
});
