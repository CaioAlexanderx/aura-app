// Histórico do produto (28/12/2026): a rota e a tela de verdade, no DOM, contra
// respostas no formato do contrato.
import React from "react";
const { createRoot } = require("react-dom/client");
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

jest.mock("@/components/WebPortal", () => ({ WebPortal: (p: any) => (p.active ? p.children : null) }));
jest.mock("@/components/Icon", () => ({ Icon: () => null }));
jest.mock("react-native-svg", () => { const S = () => null; return { __esModule: true, default: S, Svg: S, Path: S, Circle: S, Rect: S, Line: S, G: S, Defs: S, Stop: S, LinearGradient: S, RadialGradient: S }; });
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn(), warning: jest.fn() } }));
jest.mock("@/components/painel-vidro/FundoDoPainel", () => ({ FundoDoPainel: () => null }));
const mockPush = jest.fn(); const mockSetParams = jest.fn();
let mockParams: any = {};
jest.mock("expo-router", () => {
  const React = require("react");
  const router = { push: (...a: any[]) => mockPush(...a), setParams: (...a: any[]) => mockSetParams(...a), replace: jest.fn() };
  return { router, useRouter: () => router, usePathname: () => "/estoque/historico", useLocalSearchParams: () => mockParams, Redirect: ({ href }: any) => React.createElement("i", { "data-testid": "redirect" }, href) };
});
let mockLargura = 1300;
jest.mock("react-native", () => Object.assign({}, jest.requireActual("react-native"), { useWindowDimensions: () => ({ width: mockLargura, height: 900, scale: 1, fontScale: 1 }) }));
let mockAuth: any;
jest.mock("@/stores/auth", () => ({ useAuthStore: (sel: any) => (typeof sel === "function" ? sel(mockAuth) : mockAuth) }));
let mockVisiveis: Set<string>; let mockProntos = true;
jest.mock("@/hooks/useVisibleModules", () => ({ useVisibleModules: () => mockVisiveis, useVisibleModulesProntos: () => mockProntos }));
const mockAbrir = jest.fn();
jest.mock("@/hooks/useAbrirNaLoja", () => ({ useAbrirNaLoja: () => ({ abrir: mockAbrir, abrindo: null }) }));

let mockResponde: (url: string) => any;
const mockUrls: string[] = [];
jest.mock("@/services/api", () => {
  class ApiError extends Error { status = 0; data: any = null; }
  return { ApiError, request: jest.fn(async (url: string) => { mockUrls.push(url); return mockResponde(url); }) };
});

import Rota from "@/app/(tabs)/estoque/historico";
import { LINHA_A_MAO, LINHA_VENDA, LINHA_VENDA_2, OUTRAS_LINHAS, PAGINA, RESUMO } from "./fixtures/historicoProduto";

const act = (React as any).act || require("react-dom/test-utils").act;
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
let root: any, host: HTMLElement, qc: QueryClient;
const espera = async (n = 8) => { for (let i = 0; i < n; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };
const El = () => <QueryClientProvider client={qc}><Rota /></QueryClientProvider>;
async function montar() {
  qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
  await act(async () => { root.render(<El />); });
  await espera();
}
const id = (t: string) => document.querySelector('[data-testid="' + t + '"]') as HTMLElement | null;
const texto = (e: Element | null = document.body) => (e?.textContent || "").replace(/\u00a0/g, " ");
const toca = async (e: HTMLElement | null) => { if (!e) throw new Error("ausente"); await act(async () => { e.click(); }); await espera(4); };
const hrefs = () => Array.from(document.querySelectorAll("a")).map((a) => a.getAttribute("href"));

beforeEach(() => {
  mockUrls.length = 0; mockLargura = 1300; mockProntos = true; mockParams = { produto: "P1" };
  mockPush.mockClear(); mockSetParams.mockClear(); mockAbrir.mockClear();
  mockVisiveis = new Set(["estoque", "estoque.historico_produto", "vendas", "clientes"]);
  mockAuth = { company: { id: "L1" }, token: "t", isDemo: false, consolidatedView: false, refreshMe: jest.fn(async () => {}) };
  mockResponde = (url) => (url.includes("/linhas") ? PAGINA() : RESUMO());
});
afterEach(async () => { await act(async () => { root.unmount(); }); host.remove(); });

describe("quem vê", () => {
  test("sem a permissão nada aparece e nada é buscado", async () => {
    mockVisiveis = new Set(["vendas"]);
    await montar();
    expect(texto(id("redirect"))).toBe("/");
    expect(id("historico-produto")).toBeNull();
    expect(mockUrls).toEqual([]);
  });
  test("enquanto a permissão carrega, a tela é vazia", async () => {
    mockProntos = false;
    await montar();
    expect(host.innerHTML).toBe("");
    expect(mockUrls).toEqual([]);
  });
  test("sem produto no endereço volta para o Estoque", async () => {
    mockParams = {};
    await montar();
    expect(texto(id("redirect"))).toBe("/estoque");
  });
});

describe("a tela", () => {
  test("computador: conta, resultado, lista, cores, quem comprou e quem vendeu", async () => {
    await montar();
    const t = texto();
    ["Histórico do produto · Loja Centro", "Vestido midi floral", "Cód. 7891000012345", "Etiqueta R$ 189,90", "6 peças no estoque", "Faltam 2", "Era para ter", "Tem hoje",
      "2 peças saíram do estoque sem venda e sem motivo.", "foi mudado à mão de 4 para 2 por Bia", "R$ 379,80", "margem de 57,5%", "há 15 dias", "Peças vendidas por semana",
      "Sai 1 peça a cada 2 semanas.", "Tudo o que entrou e saiu", "Tudo · 3", "Por cor e tamanho", "Quem comprou", "Marina Alves", "Quem vendeu", "Sem vendedor", "Baixar a lista",
    ].forEach((x) => expect(t).toContain(x));
    // Nada do que é da entrega 3.
    ["Dizer o que houve", "Registrar saída", "Contar agora", "Comparar"].forEach((x) => expect(t).not.toContain(x));
  });
  test("toda venda é link para aquela venda, nunca para a lista", async () => {
    await montar();
    const v = hrefs().filter((h) => (h || "").startsWith("/vendas"));
    expect(v.length).toBeGreaterThanOrEqual(6);
    expect(v.every((h) => /^\/vendas\?venda=S1[34]$/.test(h!))).toBe(true);
    expect(hrefs()).toContain("/clientes?cliente=C1");
    expect(texto(id("resultado-abrir-ultima"))).toBe("Venda nº 1322 · 13/12");
    expect(texto(id("resultado-ultima"))).toMatch(/13\/12\s*vendeu Rafa$/);
    await toca(id("resultado-abrir-ultima"));
    expect(mockPush).toHaveBeenCalledWith("/vendas?venda=S14");
  });
  test("com pedido da loja online: ele abre o pedido; quem não vê a loja online lê o número sem link", async () => {
    const pedido = { id: "D1", numero: null, online: true, pedido_numero: "0012", quando: "2026-12-15T15:00:00.000Z", pecas: 1, loja_id: "L1" };
    const base = RESUMO();
    const comPedido = RESUMO({
      resultado: { ...base.resultado, ultima_venda: { dia: "2026-12-15", dias_sem_vender: 13, venda: pedido, vendedor: null } },
      quem_comprou: { ...base.quem_comprou, clientes: [{ ...base.quem_comprou.clientes[0], vendas: [pedido, ...base.quem_comprou.clientes[0].vendas] }] },
      quem_vendeu: [{ chave: "online", nome: "Loja online", pecas: 1, faturou: 189.9, total_vendas: 7, vendas: [pedido] }],
    });
    mockResponde = (url) => (url.includes("/linhas") ? PAGINA() : comPedido);
    mockVisiveis = new Set([...mockVisiveis, "canal"]);
    await montar();
    expect(texto(id("resultado-abrir-ultima"))).toBe("Pedido nº 0012 · 15/12");
    expect(id("abrir-pedido-D1")!.getAttribute("href")).toBe("/canal?tab=pedidos&order_id=D1");
    expect(hrefs()).not.toContain("/vendas?venda=D1");
    const todas = Array.from(document.querySelectorAll("[role=button]")).filter((e) => texto(e) === "Ver todas (7)") as HTMLElement[];
    await toca(todas[0]);
    expect(mockUrls[mockUrls.length - 1]).toContain("vendedor=online");
    expect(texto()).toContain("Pedidos da loja online");

    await act(async () => { root.unmount(); });
    mockVisiveis = new Set([...mockVisiveis].filter((m) => m !== "canal"));
    await montar();
    expect([id("abrir-pedido-D1"), id("resultado-abrir-ultima")]).toEqual([null, null]);
    expect(texto()).toContain("Pedido nº 0012 · 15/12");
    expect(hrefs()).not.toContain("/vendas?venda=D1");
  });
  test("celular: cartões, voltar ao Estoque e a lista cortada em 5", async () => {
    mockLargura = 375;
    const linhas = [LINHA_A_MAO, LINHA_VENDA, LINHA_VENDA_2, ...OUTRAS_LINHAS].slice(0, 7);
    mockResponde = (url) => (url.includes("/linhas") ? PAGINA({ linhas, total: 7, filtros: { tudo: 7, vendas: 3 } }) : RESUMO());
    await montar();
    expect(document.querySelectorAll("table").length).toBe(0);
    expect(id("historico-voltar")!.getAttribute("href")).toBe("/estoque");
    expect(texto()).toContain("Ver tudo (7)");
    expect(texto()).not.toContain("Foi para Loja Sol");
    await toca(id("historico-ver-tudo"));
    expect(texto()).toContain("Foi para Loja Sol");
    expect(id("historico-ver-tudo")).toBeNull();
  });
  test("filtros pedem ao servidor; Ver todas mostra só as vendas da pessoa", async () => {
    mockResponde = (url) => (url.includes("/linhas") ? PAGINA() : RESUMO());
    await montar();
    await toca(id("filtro-vendas"));
    expect(mockUrls[mockUrls.length - 1]).toContain("tipo=vendas");
    const todas = Array.from(document.querySelectorAll("[role=button]")).filter((e) => texto(e) === "Ver todas (8)") as HTMLElement[];
    expect(todas).toHaveLength(1);
    await toca(todas[0]);
    expect(mockUrls[mockUrls.length - 1]).toContain("cliente=C1");
    expect(mockUrls[mockUrls.length - 1]).not.toContain("tipo=");
    expect(texto()).toContain("Vendas para Marina Alves");
  });
  test("a loja entra no endereço ao abrir, para o voltar achar o produto depois de trocar de loja", async () => {
    await montar();
    expect(mockSetParams.mock.calls).toEqual([[{ loja: "L1" }]]);
    await act(async () => { root.unmount(); }); mockSetParams.mockClear();
    mockParams = { produto: "P1", loja: "L1" };
    await montar();
    expect(mockSetParams).not.toHaveBeenCalled();
  });
  test("período e lojas ficam no endereço", async () => {
    await montar();
    await toca(id("periodo-90"));
    expect(mockSetParams).toHaveBeenLastCalledWith({ periodo: "90" });
    await toca(id("historico-loja-L2"));
    expect(mockSetParams).toHaveBeenLastCalledWith({ produto: "P9", loja: "L2" });
    await toca(id("historico-loja-todas"));
    expect(mockSetParams).toHaveBeenLastCalledWith({ escopo: "todas" });
  });
  test("vindo do relatório: o mesmo período, e trocar limpa as datas", async () => {
    mockParams = { produto: "P1", de: "2026-11-01", ate: "2026-11-30" };
    await montar();
    expect(mockUrls.every((u) => u.includes("de=2026-11-01&ate=2026-11-30"))).toBe(true);
    expect(texto(id("periodo-faixa"))).toBe("01/11 a 30/11");
    await toca(id("periodo-30"));
    expect(mockSetParams).toHaveBeenLastCalledWith({ periodo: "30", de: "", ate: "" });
  });
  test("vindo de uma venda antiga: acha nas páginas e abre a lista até ela", async () => {
    mockParams = { produto: "P1", periodo: "tudo", venda: "S13" };
    const muitas = Array.from({ length: 12 }, (_, i) => ({ ...LINHA_VENDA, id: "x" + i, venda: { ...LINHA_VENDA.venda, id: "X" + i } }));
    mockResponde = (url) => (!url.includes("/linhas") ? RESUMO() : url.includes("cursor=c2")
      ? PAGINA({ linhas: [LINHA_VENDA_2], total: 13 }) : PAGINA({ linhas: muitas, total: 13, proximo: "c2" }));
    await montar(); await espera(6);
    expect(mockUrls.filter((u) => u.includes("cursor=c2"))).toHaveLength(1);
    expect(mockUrls.find((u) => u.includes("/linhas"))).toContain("limite=200");
    expect(texto()).toContain("Venda nº 1290");
    expect(id("linha-h8050")).not.toBeNull();
  });
  test("editar produto: na loja aberta vai direto; em todas as lojas não há botão", async () => {
    await montar();
    await toca(id("historico-editar"));
    expect(mockPush).toHaveBeenCalledWith("/estoque?editar=P1");
  });
});

describe("o que o servidor não manda, a tela não mostra", () => {
  test("sem custo, sem clientes e sem Vendas", async () => {
    mockVisiveis = new Set(["estoque", "estoque.historico_produto"]);
    const { custo, custo_medio, lucro, margem, tem_custo, ...res } = RESUMO().resultado;
    const { cliente, custo: _c, lucro: _l, ...venda } = LINHA_VENDA;
    const permissoes = { custo: false, clientes: false, vendas: false };
    mockResponde = (url) => (url.includes("/linhas") ? PAGINA({ permissoes, linhas: [venda] }) : RESUMO({ permissoes, resultado: res, quem_comprou: null }));
    await montar();
    expect(texto()).not.toMatch(/custo|lucro|margem|Quem comprou|sem cliente/i);
    expect(hrefs().filter((h) => /vendas|clientes/.test(h || ""))).toEqual([]);
    expect(texto()).toContain("Venda nº 1322");
  });
  test("kit montado na hora não tem conta", async () => {
    mockResponde = (url) => (url.includes("/linhas") ? PAGINA() : RESUMO({ conta: null, sem_conta: "kit_na_hora", sem_motivo: { total: 0, itens: [] }, por_variacao: null }));
    await montar();
    expect(texto(id("historico-conta"))).toContain("montado na hora");
    expect(texto()).not.toMatch(/Faltam|Por cor e tamanho|no estoque\b(?! sem)/);
  });
  test("período todo antes do registro: diz isso, e não que o produto é kit", async () => {
    mockResponde = (url) => (url.includes("/linhas") ? PAGINA() : RESUMO({ conta: null, sem_conta: "antes_do_registro", sem_motivo: { total: 0, itens: [] } }));
    await montar();
    expect(texto(id("historico-conta"))).toContain("ainda não guardava cada mudança");
    expect(texto(id("historico-conta"))).not.toContain("kit");
    expect(texto()).toMatch(/peças? no estoque/);
  });
  test("estoque dividido entre as lojas: explica a conta de todas, e só vendo uma loja", async () => {
    const r = RESUMO();
    const lojas = [{ company_id: "L1", nome: "Centro", product_id: "P1", atual: true }, { company_id: "L2", nome: "Norte", product_id: "P1", atual: false }];
    const com = (extra: any) => { mockResponde = (url) => (url.includes("/linhas") ? PAGINA() : RESUMO({ lojas, produto: { ...r.produto, compartilhado: true }, ...extra })); };
    com({}); await montar();
    expect(texto(id("conta-compartilhada"))).toContain("Por isso a conta soma todas as lojas. O resultado, logo abaixo, é só da Loja Centro.");
    await act(async () => { root.unmount(); }); host.remove();
    com({ escopo: "todas" }); await montar();
    expect(id("conta-compartilhada")).toBeNull();
  });
  test("nenhum movimento: a frase do Tudo é uma, a dos outros filtros é outra", async () => {
    mockResponde = (url) => (url.includes("/linhas") ? PAGINA({ linhas: [], total: 0, contagem: { tudo: 0, vendas: 0, entradas: 0 } }) : RESUMO());
    await montar();
    expect(texto(id("historico-vazio"))).toBe("Nada entrou nem saiu neste período.");
    await toca(id("filtro-vendas") || id("filtro-entradas"));
    expect(texto(id("historico-vazio"))).toBe("Nada desse tipo neste período.");
  });
  test("a conta fecha: sem linha âmbar mesmo com mudanças que se anulam", async () => {
    mockResponde = (url) => (url.includes("/linhas") ? PAGINA() : RESUMO({ conta: { ...RESUMO().conta, tem: 8, diferenca: 0 } }));
    await montar();
    expect(texto(id("historico-conta"))).toContain("A conta fecha");
    expect(texto(id("historico-conta"))).not.toContain("foi mudado à mão");
  });
  test("período só no passado diz de que dia é o estoque", async () => {
    const r = RESUMO();
    mockResponde = (url) => (url.includes("/linhas") ? PAGINA() : RESUMO({ periodo: { ...r.periodo, de: "2026-11-01", ate: "2026-11-30" }, conta: { ...r.conta, desde: "2026-11-01" } }));
    await montar();
    expect(texto(id("historico-conta"))).toContain("Tinha em 30/11");
    expect(texto(id("historico-conta"))).not.toContain("Tem hoje");
  });
});

describe("todas as lojas", () => {
  test("a venda de outra loja troca de loja antes de abrir; a daqui é link", async () => {
    mockParams = { produto: "P1", escopo: "todas" };
    const daSol = { ...LINHA_VENDA, id: "sol", loja_id: "L2", venda: { id: "S99", numero: 77, loja_id: "L2", vendedor: "Lia" } };
    mockResponde = (url) => (url.includes("/linhas") ? PAGINA({ linhas: [daSol, LINHA_VENDA_2] }) : RESUMO({ escopo: "todas", loja: null }));
    await montar();
    expect(mockUrls.every((u) => u.includes("escopo=todas"))).toBe(true);
    expect(texto()).toContain("Todas as lojas");
    expect(texto()).toContain("Loja Sol");
    expect(id("historico-editar")).toBeNull();
    expect(hrefs()).not.toContain("/vendas?venda=S99");
    await toca(id("linha-titulo-sol"));
    expect(mockAbrir).toHaveBeenCalledWith("L2", "/vendas?venda=S99", "/vendas?venda=S99");
    expect(hrefs()).toContain("/vendas?venda=S13");
  });
  test("app em Todas as lojas: a loja vem no endereço e a venda diz de que loja é", async () => {
    mockAuth = { ...mockAuth, company: null, consolidatedView: true };
    mockParams = { produto: "P1", loja: "L1", escopo: "todas" };
    mockResponde = (url) => (url.includes("/linhas") ? PAGINA() : RESUMO({ escopo: "todas", loja: null }));
    await montar();
    expect(mockUrls[0]).toContain("/companies/L1/products/P1/historico");
    expect(hrefs()).toContain("/vendas?venda=S14&loja=L1");
  });
});

describe("quando não abre", () => {
  const erro = (status: number, code?: string) => Object.assign(new Error("x"), { status, data: { code } });
  test("servidor antigo ou fora do ar: diz com calma e deixa tentar", async () => {
    mockResponde = () => { throw erro(404); };
    await montar();
    expect(texto()).toContain("O histórico não abriu agora.");
    mockResponde = (url) => (url.includes("/linhas") ? PAGINA() : RESUMO());
    await toca(id("historico-tentar"));
    await espera();
    expect(texto()).toContain("Vestido midi floral");
  });
  test("produto excluído", async () => {
    mockResponde = () => { throw erro(404, "PRODUTO_NAO_ENCONTRADO"); };
    await montar();
    expect(texto()).toContain("Não encontramos este produto.");
    expect(id("historico-tentar")).toBeNull();
  });
  test("só a lista falhou: o resto fica de pé", async () => {
    mockResponde = (url) => { if (url.includes("/linhas")) throw erro(500); return RESUMO(); };
    await montar();
    expect(texto()).toContain("Faltam 2");
    expect(texto()).toContain("A lista não abriu agora.");
    expect(texto()).not.toContain("Baixar a lista");
  });
});
