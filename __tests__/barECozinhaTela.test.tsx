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
//  5. Sem impressão nesta fase (revisão de 18/12): nenhuma opção, nenhuma rota.
//  6. Backend sem a fase 2 (404): aviso curto, sem quebrar. Erro ao marcar:
//     aviso e o cartão volta pelo recarregar. Falha depois de carregar:
//     quadro fica, com "Sem atualizar desde 21:05. Tentando de novo…".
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

const mockApi = { listar: jest.fn(), pronto: jest.fn(), desfazer: jest.fn(), entregue: jest.fn() };
// Qualquer outra chamada ao preparoApi (ex.: a rota de impresso) cai aqui.
const mockOutrasRotas = jest.fn();
jest.mock("@/services/preparoApi", () => {
  const real = jest.requireActual("@/services/preparoApi");
  const m: any = { chaveDoPreparo: real.chaveDoPreparo, preparoIndisponivel: real.preparoIndisponivel };
  Object.defineProperty(m, "preparoApi", {
    get: () => new Proxy(mockApi, { get: (t: any, k: string) => (k in t ? t[k] : (...a: any[]) => mockOutrasRotas(k, ...a)) }),
  });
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

  it("sem impressão nesta fase: nenhuma opção na tela e a rota de impresso nunca é chamada", async () => {
    // Aparelho que tinha ligado a impressão antes da revisão.
    window.localStorage.setItem("aura_bar_cozinha:empresa-1", JSON.stringify({ filtro: "todos", imprimir: { bar: true, cozinha: true } }));
    const tree = montar();
    await esperar();
    const tudo = texto(tree.toJSON());
    expect(tudo).not.toContain("Imprimir");
    expect(porId(tree, "preparo-imprimir-bar")).toBeUndefined();
    expect(porId(tree, "preparo-imprimir-cozinha")).toBeUndefined();
    expect(jest.requireActual("@/services/preparoApi").preparoApi.impresso).toBeUndefined();
    expect(mockOutrasRotas).not.toHaveBeenCalled();
  });

  it("falhou depois de carregar: o quadro fica, com a faixa da última carga boa; some quando volta", async () => {
    const boa = { ...resposta(), carregado_em: Date.parse("2026-12-19T00:05:00Z") }; // 21:05
    mockDados[CHAVE] = { data: boa };
    const tree = montar();
    expect(porId(tree, "preparo-sem-atualizar")).toBeUndefined();
    await act(async () => {
      mockDados[CHAVE] = { data: boa, error: { status: 0, isNetworkError: true } };
      mockOuvintes.forEach((l) => l());
    });
    expect(texto(porId(tree, "preparo-sem-atualizar"))).toBe("Sem atualizar desde 21:05. Tentando de novo…");
    // O quadro velho continua.
    expect(porId(tree, "preparo-cartao-b7")).toBeTruthy();
    expect(porId(tree, "preparo-erro")).toBeUndefined();
    await act(async () => {
      mockDados[CHAVE] = { data: { ...resposta(), carregado_em: AGORA } };
      mockOuvintes.forEach((l) => l());
    });
    expect(porId(tree, "preparo-sem-atualizar")).toBeUndefined();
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

// 18/12/2026 (pedido do Caio): item cancelado fica riscado, com "Cancelado".
describe("Bar e cozinha — item cancelado", () => {
  function comCancelados(): RespostaDoPreparo {
    const r = resposta();
    r.cartoes = [
      // Cartão com um ativo e um cancelado.
      cartao({ chave: "b7", comanda_id: "c7", rodada: 2, itens: [
        { item_id: "i1", nome: "Caipirinha", quantidade: 2, obs: "1 sem açúcar", pronto: false },
        { item_id: "i2", nome: "Chope", quantidade: 1, obs: null, pronto: false, cancelado: true },
      ] }),
      // Cartão só com cancelados.
      cartao({ chave: "x5", comanda_id: "c5", status: "cancelado", mesa: { numero: 5 }, impresso: true, itens: [
        { item_id: "i3", nome: "Gin tônica", quantidade: 1, obs: null, pronto: false, cancelado: true },
      ] }),
      // Mesmo item: 2 seguem (cobrados) e 2 foram cancelados.
      cartao({ chave: "k9", comanda_id: "c9", setor: "cozinha", mesa: { numero: 9 }, itens: [
        { item_id: "i4", nome: "Batata frita", quantidade: 2, obs: null, pronto: false },
        { item_id: "i4", nome: "Batata frita", quantidade: 2, obs: null, pronto: false, cancelado: true },
      ] }),
    ];
    return r;
  }

  it("o item cancelado aparece riscado, apagado, com a palavra Cancelado", () => {
    mockDados[CHAVE] = { data: comCancelados() };
    const tree = montar();
    const b7 = porId(tree, "preparo-cartao-b7");
    expect(texto(b7)).toContain("2× Caipirinha");
    const linha = tree.root.findAll((n) => n.props.testID === "preparo-item-cancelado-i2", { deep: false })[0];
    expect(texto(linha)).toBe("1× ChopeCancelado");
    expect(linha.props.accessibilityLabel).toBe("1× Chope, item cancelado");
    const nome = linha.findAll((n) => (n.type as any) === "Text", { deep: false })[0];
    const estilo = Object.assign({}, ...[].concat(nome.props.style).filter(Boolean));
    expect(estilo.textDecorationLine).toBe("line-through");
    expect(estilo.color).toBe("ink3");
    // O ativo segue com "Pronto" e a observação.
    expect(texto(b7)).toContain("1 sem açúcar");
    expect(texto(b7)).toContain("Pronto");
  });

  it("cartão só com cancelados: na coluna do setor, com a etiqueta, sem Pronto e fora do número", () => {
    mockDados[CHAVE] = { data: comCancelados() };
    const tree = montar();
    const x5 = porId(tree, "preparo-cancelado-x5");
    expect(x5).toBeTruthy();
    expect(x5.type).toBe("View"); // não é Pressable: não marca nada
    expect(x5.props.accessibilityLabel).toBe("Mesa 05: pedido cancelado");
    expect(texto(x5)).toContain("Cancelado");
    expect(texto(x5)).not.toContain("Pronto");
    expect(porId(tree, "preparo-cartao-x5")).toBeUndefined();
    expect(texto(porId(tree, "preparo-titulo-bar"))).toBe("Bar · 1");
    expect(mockApi.pronto).not.toHaveBeenCalled();
  });

  it("o item já entregue pela conta da mesa fica riscado, com Entregue, e o que falta não", () => {
    const r = resposta();
    r.cartoes = [cartao({ chave: "b7", comanda_id: "c7", rodada: 2, itens: [
      { item_id: "i1", nome: "Caipirinha", quantidade: 2, obs: "1 sem açúcar", pronto: true, entregue: true },
      { item_id: "i2", nome: "Chope", quantidade: 1, obs: null, pronto: false },
    ] })];
    mockDados[CHAVE] = { data: r };
    const tree = montar();
    const linha = tree.root.findAll((n) => n.props.testID === "preparo-item-entregue-i1", { deep: false })[0];
    expect(texto(linha)).toBe("2× CaipirinhaEntregue");
    expect(linha.props.accessibilityLabel).toBe("2× Caipirinha, item já entregue");
    const nome = linha.findAll((n) => (n.type as any) === "Text", { deep: false })[0];
    expect(Object.assign({}, ...[].concat(nome.props.style).filter(Boolean)).textDecorationLine).toBe("line-through");
    const b7 = texto(porId(tree, "preparo-cartao-b7"));
    expect(b7).toContain("1× Chope");
    expect(b7).not.toContain("1 sem açúcar");
    expect(porId(tree, "preparo-item-entregue-i2")).toBeUndefined();
  });

  it("o mesmo item ativo e cancelado no cartão não se confunde", () => {
    mockDados[CHAVE] = { data: comCancelados() };
    const tree = montar();
    const k9 = texto(porId(tree, "preparo-cartao-k9"));
    expect(k9).toContain("2× Batata frita2× Batata fritaCancelado");
    expect(texto(porId(tree, "preparo-titulo-cozinha"))).toBe("Cozinha · 1");
  });
});
