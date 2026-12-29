// "Comparar" na tela de verdade, no DOM, contra respostas no formato do
// contrato (29/12/2026).
import React from "react";
const { createRoot } = require("react-dom/client");
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

jest.mock("@/components/WebPortal", () => ({ WebPortal: (p: any) => (p.active ? p.children : null) }));
jest.mock("@/components/Icon", () => ({ Icon: () => null }));
jest.mock("react-native-svg", () => { const S = () => null; return { __esModule: true, default: S, Svg: S, Path: S, Circle: S, Rect: S, Line: S, G: S, Defs: S, Stop: S, LinearGradient: S, RadialGradient: S }; });
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn(), warning: jest.fn() } }));
jest.mock("@/components/painel-vidro/FundoDoPainel", () => ({ FundoDoPainel: () => null }));
const mockPush = jest.fn();
let mockParams: any = {};
jest.mock("expo-router", () => {
  const router = { push: (...a: any[]) => mockPush(...a), setParams: jest.fn(), replace: jest.fn() };
  return { router, useRouter: () => router, usePathname: () => "/estoque/historico", useLocalSearchParams: () => mockParams, Redirect: () => null };
});
let mockLargura = 1300;
jest.mock("react-native", () => Object.assign({}, jest.requireActual("react-native"), { useWindowDimensions: () => ({ width: mockLargura, height: 900, scale: 1, fontScale: 1 }) }));
let mockAuth: any;
jest.mock("@/stores/auth", () => ({ useAuthStore: (sel: any) => (typeof sel === "function" ? sel(mockAuth) : mockAuth) }));
let mockVisiveis: Set<string>;
jest.mock("@/hooks/useVisibleModules", () => ({ useVisibleModules: () => mockVisiveis, useVisibleModulesProntos: () => true }));
const mockAbrir = jest.fn();
jest.mock("@/hooks/useAbrirNaLoja", () => ({ useAbrirNaLoja: () => ({ abrir: mockAbrir, abrindo: null }) }));
let mockOculto = false;
jest.mock("@/stores/valoresOcultos", () => ({ useValoresOcultos: () => ({ oculto: mockOculto, m: (t: string) => (mockOculto ? "R$ ••••" : t) }) }));

let mockComparar: (url: string) => any; let mockResumo: any;
let mockUrls: string[] = [];
jest.mock("@/services/api", () => {
  class ApiError extends Error { status = 0; data: any = null; }
  return { ApiError, request: jest.fn(async (url: string) => {
    mockUrls.push(url);
    if (url.includes("/comparar") || url.includes("/historico/buscar")) return mockComparar(url);
    return url.includes("/linhas") ? require("./fixtures/historicoProduto").PAGINA() : mockResumo;
  }) };
});

import Rota from "@/app/(tabs)/estoque/historico";
import { RESUMO } from "./fixtures/historicoProduto";
import { ACHADOS, COMPARAR, LADO, PAR } from "./fixtures/historicoComparar";

const act = (React as any).act || require("react-dom/test-utils").act;
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
let root: any, host: HTMLElement, qc: QueryClient;
const espera = async (n = 10) => { for (let i = 0; i < n; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };
const El = () => <QueryClientProvider client={qc}><Rota /></QueryClientProvider>;
async function montar(novo = true) {
  if (novo) qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
  await act(async () => { root.render(<El />); });
  await espera();
}
const desmontar = async () => { await act(async () => { root.unmount(); }); host.remove(); };
const id = (t: string) => document.querySelector('[data-testid="' + t + '"]') as HTMLElement | null;
const texto = (e: Element | null = document.body) => (e?.textContent || "").replace(/\u00a0/g, " ");
const toca = async (e: HTMLElement | null) => { if (!e) throw new Error("ausente"); await act(async () => { e.click(); }); await espera(4); };
const falha = (status: number, code?: string) => { throw Object.assign(new Error("x"), { status, data: code ? { code } : null }); };
const comparacoes = () => mockUrls.filter((u) => /\/comparar\?/.test(u));
const responde = (o: any = {}, par: any = PAR()) => (url: string) => {
  if (url.includes("/buscar")) return ACHADOS;
  if (/\/comparar\/P2\b/.test(url)) return par;
  const outro = url.match(/\/comparar\/(\w+)/);
  if (outro) return PAR({ outro: LADO(outro[1], "Outro " + outro[1]) });
  const q = new URLSearchParams(url.split("?")[1]);
  return COMPARAR({ ambito: q.get("ambito"), medida: q.get("medida"), ...o });
};

beforeEach(() => {
  mockUrls = []; mockLargura = 1300; mockOculto = false; mockParams = { produto: "P1" }; mockResumo = RESUMO();
  mockPush.mockClear(); mockAbrir.mockClear();
  mockVisiveis = new Set(["estoque", "estoque.historico_produto", "vendas", "clientes", "financeiro.relatorios"]);
  mockAuth = { company: { id: "L1" }, token: "t", isDemo: false, consolidatedView: false, availableCompanies: [], refreshMe: jest.fn(async () => {}) };
  mockComparar = responde();
});
afterEach(desmontar);

describe("servidor", () => {
  test.each([["antigo", 404, undefined], ["sem a migração", 503, undefined]])("%s: nem seção nem pílula, e não pergunta de novo", async (_n, status, code) => {
    mockComparar = () => falha(status as number, code);
    await montar();
    expect(id("historico-comparar")).toBeNull();
    expect(id("historico-ir-comparar")).toBeNull();
    expect(texto()).toContain("Tudo o que entrou e saiu");
    expect(comparacoes()).toHaveLength(1);
  });
  test("falhou: aviso só na seção, e tentar de novo resolve", async () => {
    mockComparar = () => falha(500);
    await montar();
    expect(texto(id("comparar-erro"))).toContain("A comparação não abriu agora.");
    expect(texto()).toContain("Tudo o que entrou e saiu");
    mockComparar = responde();
    await toca(id("comparar-erro-tentar"));
    expect(id("comparar-medidas")).not.toBeNull();
  });
  test("busca por último, depois do resumo e da lista", async () => {
    await montar();
    expect(comparacoes()[0]).toContain("/companies/L1/products/P1/historico/comparar?periodo=30");
    expect(mockUrls.findIndex((u) => u.includes("/comparar"))).toBeGreaterThan(mockUrls.findIndex((u) => u.includes("/linhas")));
  });
  test("na volta à tela, com a rota conhecida, espera chegar perto; a pílula busca na hora", async () => {
    const observados: any[] = [];
    (globalThis as any).IntersectionObserver = class { constructor(public cb: any) { observados.push(this); } observe() {} disconnect() {} };
    try {
      qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      qc.setQueryData(["historico-produto", "comparar-no-ar"], true);
      await montar(false);
      expect(id("historico-comparar")).not.toBeNull();
      expect(id("comparar-carregando")).not.toBeNull();
      expect(comparacoes()).toHaveLength(0);
      await toca(id("historico-ir-comparar"));
      expect(comparacoes()).toHaveLength(1);
      expect(id("comparar-medidas")).not.toBeNull();
      expect((document.activeElement as HTMLElement).contains(id("historico-comparar"))).toBe(true);
    } finally { delete (globalThis as any).IntersectionObserver; }
  });
});

test("chegando perto pela rolagem, busca sozinha uma vez", async () => {
  const observados: any[] = []; const alvos: any[] = [];
  (globalThis as any).IntersectionObserver = class { constructor(public cb: any) { observados.push(this); } observe(e: any) { alvos.push(e); } disconnect() {} };
  try {
    qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    qc.setQueryData(["historico-produto", "comparar-no-ar"], true);
    await montar(false);
    expect(alvos.some((e) => e.contains(id("historico-comparar")))).toBe(true);
    await act(async () => { observados.forEach((o) => o.cb([{ isIntersecting: false }])); });
    await espera(4);
    expect(comparacoes()).toHaveLength(0);
    await act(async () => { observados.forEach((o) => o.cb([{ isIntersecting: true }])); });
    await espera(4);
    expect(comparacoes()).toHaveLength(1);
  } finally { delete (globalThis as any).IntersectionObserver; }
});

describe("a seção", () => {
  test("computador: medidas, fatia, fila, lado a lado", async () => {
    await montar();
    const t = texto(id("historico-comparar"));
    ["Comparar.", "Como este produto se sai perto dos outros, de 29/11 a 28/12.", "Na categoria Vestidos", "Na loja inteira", "Este produto e a média de Vestidos", "6 produtos em Vestidos. Toque numa medida para ver a fila dela.",
      "Peças vendidas2º de 6", "Este produto fez 18% do faturamento de Vestidos neste período.", "Quem mais vendeu em Vestidos", "Ver a categoria toda", "Lado a lado com outro produto",
      "Vestido longo liso vendeu 5 peças a mais que este produto neste período. Saíram sem venda: 2 peças deste e nenhuma do outro.", "O ponto marca quem foi melhor em cada linha.", "Abrir o histórico de Vestido longo liso",
    ].forEach((x) => expect(t).toContain(x));
    expect(id("comparar-tabela")!.querySelectorAll("[data-testid=comparar-ponto]")).toHaveLength(7);
    expect(id("comparar-tabela")!.querySelectorAll("[role=row]")).toHaveLength(10);
  });
  test("o botão cheio segue um só e Comparar é pílula na ordem do mockup", async () => {
    mockResumo = RESUMO({ acoes: { registrar_saida: true } });
    await montar();
    const ordem = () => Array.from(id("historico-cabecalho")!.querySelectorAll("[data-testid]")).map((e) => e.getAttribute("data-testid")).filter((x) => /comparar|editar|registrar/.test(x!));
    const doComputador = ordem();
    expect(doComputador.indexOf("historico-ir-comparar")).toBe(0);
    await desmontar();
    mockLargura = 375;
    await montar();
    expect(ordem().slice(-1)).toEqual(["historico-ir-comparar"]);
  });
  test("tocar numa medida pede a fila dela", async () => {
    await montar();
    expect(id("comparar-medida-pecas")!.getAttribute("aria-pressed")).toBe("true");
    await toca(id("comparar-medida-sem_venda"));
    expect(comparacoes().pop()).toContain("medida=sem_venda");
    expect(id("comparar-medida-sem_venda")!.getAttribute("aria-pressed")).toBe("true");
    expect(texto(id("comparar-fila"))).toContain("Conta tudo o que saiu do estoque sem uma venda: perda, defeito, brinde, uso da loja, furto e o que ficou sem motivo.");
  });
  test("na loja inteira: textos da loja e a categoria embaixo do nome", async () => {
    await montar();
    await toca(id("comparar-ambito-loja"));
    expect(comparacoes().pop()).toContain("ambito=loja");
    const t = texto(id("historico-comparar"));
    ["Este produto e a média da loja", "Quem mais vendeu na loja", "Ver a loja toda"].forEach((x) => expect(t).toContain(x));
    expect(texto(id("comparar-abrir-P2"))).toBe("Vestido longo lisoVestidos");
    expect(id("comparar-ver-tudo")!.getAttribute("href")).toBe("/financeiro?tab=relatorios&de=2026-11-29&ate=2026-12-28&ordem=vendidos");
  });
  test("links: o histórico do outro no mesmo período, em <a> de verdade", async () => {
    mockParams = { produto: "P1", periodo: "90" };
    await montar();
    expect(id("comparar-abrir-P3")!.tagName).toBe("A");
    expect(id("comparar-abrir-P3")!.getAttribute("href")).toBe("/estoque/historico?produto=P3&periodo=90");
    expect(id("comparar-abrir-outro")!.getAttribute("href")).toBe("/estoque/historico?produto=P2&periodo=90");
    expect(id("comparar-ver-tudo")!.getAttribute("href")).toContain("categoria=K1");
    expect(id("comparar-abrir-P1")).toBeNull();
  });
  test("Comparar na fila e Buscar outro trocam o outro produto", async () => {
    await montar();
    expect(id("comparar-por-P2")!.getAttribute("aria-pressed")).toBe("true");
    await toca(id("comparar-por-P3"));
    expect(texto(id("comparar-por-P3"))).toBe("Comparando");
    expect(texto(id("comparar-frase"))).toContain("Os dois venderam 4 peças neste período.");
    await toca(id("comparar-buscar"));
    await espera(4);
    expect(texto(id("comparar-busca"))).toContain("Calças · 22 vendidas");
    expect(mockUrls.find((u) => u.includes("/historico/buscar"))).toMatch(/\/companies\/L1\/products\/historico\/buscar\?.*fora=P1/);
    await toca(id("comparar-achado-P20"));
    expect(id("comparar-busca")).toBeNull();
    expect(id("comparar-com-P20")!.getAttribute("aria-pressed")).toBe("true");
    expect(id("comparar-com-P5")).toBeNull();
    await toca(id("comparar-buscar"));
    await toca(id("comparar-busca-cancelar"));
    expect(id("comparar-busca")).toBeNull();
  });
  test("o lado a lado falhou: o aviso fica nele", async () => {
    mockComparar = (u) => (/\/comparar\/P2/.test(u) ? falha(500) : responde()(u));
    await montar();
    expect(id("comparar-lado-erro")).not.toBeNull();
    expect(id("comparar-fila")).not.toBeNull();
  });
  test("valores escondidos: o dinheiro some, as peças ficam", async () => {
    mockOculto = true;
    await montar();
    expect(texto(id("comparar-medida-faturamento"))).not.toContain("759,60");
    expect(texto(id("comparar-medida-pecas"))).toContain("4,3");
    expect(texto(id("comparar-tabela"))).not.toMatch(/R\$ \d/);
  });
  test("sem custo: nem lucro nem margem", async () => {
    mockComparar = responde({ permissoes: { custo: false }, medidas: COMPARAR().medidas.filter((m: any) => m.chave !== "lucro" && m.chave !== "margem") }, PAR({ permissoes: { custo: false } }));
    await montar();
    expect(texto(id("historico-comparar"))).not.toMatch(/Lucro|Margem/);
  });
  test("sem a aba Relatórios, a pílula do relatório não existe", async () => {
    mockVisiveis.delete("financeiro.relatorios");
    await montar();
    expect(id("comparar-ver-tudo")).toBeNull();
  });
});

describe("quando falta alguma coisa", () => {
  test("peça contra metro: a tabela fica, as barras não", async () => {
    mockComparar = responde({}, PAR({ outro: LADO("P2", "Porcelanato cinza", { unidade: "m²", pecas: 12.5 }) }));
    await montar();
    expect(texto(id("comparar-tabela"))).toContain("Quantidade vendida");
    expect(id("comparar-barras")).toBeNull();
    expect(id("comparar-abrir-outro")).not.toBeNull();
  });
  test("só ele na categoria: o lado a lado segue", async () => {
    mockComparar = responde({ produtos: 1, categoria: { id: "K2", nome: "Aventais", filtro: "K2" } });
    await montar();
    expect(texto(id("comparar-so-ele"))).toBe("Só este produto está em Aventais.Compare com a loja inteira ou com outro produto.");
    expect(id("comparar-medidas")).toBeNull();
    expect(id("comparar-tabela")).not.toBeNull();
  });
  test("sem categoria: link para o campo no cadastro e as medidas da loja", async () => {
    mockComparar = responde({ ambito: "loja", categoria: null });
    await montar();
    expect(texto(id("comparar-sem-categoria"))).toContain("Este produto está sem categoria.");
    expect(id("comparar-escolher-categoria")!.getAttribute("href")).toBe("/estoque?editar=P1&campo=categoria");
    expect(id("comparar-ambito-categoria")).toBeNull();
    expect(id("comparar-ambito-loja")!.getAttribute("aria-pressed")).toBe("true");
    expect(id("comparar-medidas")).not.toBeNull();
  });
  test("ninguém vendeu e não há com quem comparar", async () => {
    mockComparar = responde({ fatia: null, faturamento_total: 0, fila: [], vizinhos: [] });
    await montar();
    expect(texto(id("comparar-fila"))).toContain("Vestidos não teve venda neste período.");
    expect(id("comparar-tabela")).toBeNull();
    expect(id("comparar-buscar")).not.toBeNull();
  });
  test("todas as lojas: soma por loja e os links levam o escopo e a loja", async () => {
    mockParams = { produto: "P1", escopo: "todas" };
    const f = COMPARAR().fila;
    mockComparar = responde({ escopo: "todas", fila: [{ ...f[0], loja_id: "L2", por_loja: [{ loja_id: "L1", nome: "Loja Centro", valor: 3 }, { loja_id: "L2", nome: "Loja Sol", valor: 6 }] }, { ...f[1], posicao: 2 }] });
    await montar();
    expect(texto(id("comparar-fila-P2"))).toContain("Loja Centro 3 · Loja Sol 6");
    expect(texto(id("comparar-ambito-loja"))).toBe("Em todas as lojas");
    const h = new URLSearchParams(id("comparar-abrir-P2")!.getAttribute("href")!.split("?")[1]);
    expect([h.get("produto"), h.get("escopo"), h.get("loja")]).toEqual(["P2", "todas", "L2"]);
    // O Relatório só soma as lojas com o app em "Todas as lojas": troca antes.
    await toca(id("comparar-ver-tudo"));
    expect(mockAbrir.mock.calls[0][0]).toBe("all");
    expect(mockAbrir.mock.calls[0][1]).toContain("/financeiro?tab=relatorios&categoria=K1");
  });
});
