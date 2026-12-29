// Estoque que não fecha, fora da tela do histórico (28/12/2026): os textos, a
// busca (que falha em silêncio) e o grupo em Estoque › Alertas.
import React from "react";
const { createRoot } = require("react-dom/client");
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

jest.mock("@/components/Icon", () => ({ Icon: () => null }));
const mockPush = jest.fn();
jest.mock("expo-router", () => ({ router: { push: (...a: any[]) => mockPush(...a) } }));
let mockAuth: any;
jest.mock("@/stores/auth", () => ({ useAuthStore: (sel: any) => (typeof sel === "function" ? sel(mockAuth) : mockAuth) }));
let mockVisiveis: Set<string>;
jest.mock("@/hooks/useVisibleModules", () => ({ useVisibleModules: () => mockVisiveis, useVisibleModulesProntos: () => true }));
let mockResponde: (url: string) => any;
const mockUrls: string[] = [];
jest.mock("@/services/api", () => ({ ApiError: class extends Error {}, BASE_URL: "http://x", companiesApi: {}, request: jest.fn(async (u: string) => { mockUrls.push(u); return mockResponde(u); }) }));

import { useNaoFecham } from "@/components/historico-produto/useHistoricoDoProduto";
import { EstoqueQueNaoFecha } from "@/components/historico-produto/NaoFecham";
import { comoFoi, pendenciaDeQuemNaoFecha } from "@/components/historico-produto/regras/naoFecham";
import { AlertsList } from "@/components/screens/estoque/AlertsList";

const act = (React as any).act || require("react-dom/test-utils").act;
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
let root: any, host: HTMLElement;
const espera = async (n = 6) => { for (let i = 0; i < n; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };
async function montar(el: any) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
  await act(async () => { root.render(<QueryClientProvider client={qc}>{el}</QueryClientProvider>); });
  await espera();
}
const id = (t: string) => document.querySelector('[data-testid="' + t + '"]') as HTMLElement | null;

const ITEM = { product_id: "P1", company_id: "L1", loja: "Loja Centro", nome: "Vestido midi floral", imagem_url: null, diferenca: -2, ultima: { tipo: "mudado_a_mao", quando: "2026-12-19T21:40:00.000Z" } };
const ITEM_2 = { ...ITEM, product_id: "P2", company_id: "L2", loja: "Loja Norte", nome: "Blusa canelada", diferenca: 3, ultima: { tipo: "contagem", quando: "2026-12-22T15:00:00.000Z" } };
const lido = (i: any) => ({ produto: i.product_id, loja: i.company_id, nomeDaLoja: i.loja, nome: i.nome, diferenca: i.diferenca, ultima: i.ultima });

beforeEach(() => {
  mockPush.mockClear(); mockUrls.length = 0;
  mockVisiveis = new Set(["estoque", "estoque.historico_produto"]);
  mockAuth = { company: { id: "L1" }, availableCompanies: [{ id: "L1" }, { id: "L2" }], token: "t", isDemo: false, consolidatedView: false };
  mockResponde = () => ({ escopo: "loja", total: 2, itens: [ITEM, ITEM_2] });
});
afterEach(async () => { if (root) await act(async () => { root.unmount(); }); root = null; if (host) host.remove(); });

describe("textos e destinos", () => {
  test("como foi a última mudança", () => {
    expect(comoFoi({ tipo: "mudado_a_mao", quando: "2026-12-19T21:40:00.000Z" })).toBe("Mudado à mão em 19/12, sem motivo");
    expect(comoFoi({ tipo: "contagem", quando: "2026-12-22T15:00:00.000Z" })).toBe("Contagem de 22/12");
    expect(comoFoi({ tipo: "saida_registrada", quando: "2026-12-20T15:00:00.000Z" })).toBe("Saída registrada em 20/12, sem motivo");
    expect(comoFoi(null)).toBe("");
  });
  test("Painel: com um, o histórico dele; com vários, os Alertas; sem nenhum, nada", () => {
    expect(pendenciaDeQuemNaoFecha({ total: 1, itens: [lido(ITEM)] }, "L1")).toEqual({ titulo: "1 produto com estoque que não fecha", sub: "Vestido midi floral, faltam 2", rota: "/estoque/historico?produto=P1" });
    expect(pendenciaDeQuemNaoFecha({ total: 1, itens: [lido(ITEM_2)] }, null)).toEqual({ titulo: "1 produto com estoque que não fecha", sub: "Blusa canelada, sobram 3 · Loja Norte", rota: "/estoque/historico?produto=P2&loja=L2" });
    expect(pendenciaDeQuemNaoFecha({ total: 3, itens: [lido(ITEM)] }, "L1")).toEqual({ titulo: "3 produtos com estoque que não fecha", sub: "", rota: "/estoque?aba=alertas" });
    expect(pendenciaDeQuemNaoFecha({ total: 0, itens: [] }, "L1")).toBeNull();
    expect(pendenciaDeQuemNaoFecha(null, "L1")).toBeNull();
  });
});

describe("a busca", () => {
  let saida: any;
  const Usa = ({ ligado = true }: any) => { saida = useNaoFecham({ limite: 50, ligado }); return null; };
  test("numa loja e em Todas as lojas", async () => {
    await montar(<Usa />);
    expect(mockUrls).toEqual(["/companies/L1/products/historico/nao-fecham?escopo=loja&periodo=30&limite=50"]);
    expect(saida.dados.total).toBe(2);
    await act(async () => { root.unmount(); }); mockUrls.length = 0;
    mockAuth = { ...mockAuth, company: null, consolidatedView: true };
    await montar(<Usa />);
    expect(mockUrls).toEqual(["/companies/L1/products/historico/nao-fecham?escopo=todas&periodo=30&limite=50"]);
  });
  test("servidor antigo, sem permissão ou desligada: null, uma tentativa só", async () => {
    mockResponde = () => { throw new Error("404"); };
    await montar(<Usa />);
    expect(saida.dados).toBeNull(); expect(mockUrls).toHaveLength(1);
    await act(async () => { root.unmount(); }); mockUrls.length = 0;
    mockVisiveis = new Set(["estoque"]);
    await montar(<Usa />);
    expect(mockUrls).toHaveLength(0);
    await act(async () => { root.unmount(); });
    mockVisiveis = new Set(["estoque.historico_produto"]);
    await montar(<Usa ligado={false} />);
    expect(mockUrls).toHaveLength(0);
  });
});

describe("Estoque › Alertas", () => {
  const dados = { total: 2, itens: [lido(ITEM), lido(ITEM_2)] };
  test("o grupo do mockup, e cada linha abre o histórico na loja dela", async () => {
    await montar(<EstoqueQueNaoFecha dados={dados} lojaAberta="L1" />);
    const t = id("alertas-nao-fecham")!.textContent!;
    expect(t).toContain("Estoque que não fecha"); expect(t).toContain("2 produtos");
    expect(t).toContain("Mudado à mão em 19/12, sem motivo"); expect(t).toContain("Faltam 2"); expect(t).toContain("Sobram 3");
    expect(t).not.toContain("Loja Centro");
    expect(id("alertas-nao-fecha-P1")!.getAttribute("href")).toBe("/estoque/historico?produto=P1");
    expect(id("alertas-nao-fecha-P2")!.getAttribute("href")).toBe("/estoque/historico?produto=P2&loja=L2");
    await act(async () => { id("alertas-nao-fecha-P1")!.click(); });
    expect(mockPush).toHaveBeenCalledWith("/estoque/historico?produto=P1");
  });
  test("em Todas as lojas, cada linha diz a loja; o total passa da lista", async () => {
    await montar(<EstoqueQueNaoFecha dados={{ ...dados, total: 80 }} lojaAberta={null} />);
    const t = id("alertas-nao-fecham")!.textContent!;
    expect(t).toContain("80 produtos"); expect(t).toContain("Contagem de 22/12 · Loja Norte"); expect(t).toContain("Aqui estão os 2 mais recentes.");
    expect(id("alertas-nao-fecha-P1")!.getAttribute("href")).toBe("/estoque/historico?produto=P1&loja=L1");
  });
  test("ao lado do que já existe: sem o grupo, a aba de sempre; com ele, sem 'Estoque em dia!'", async () => {
    await montar(<AlertsList products={[]} />);
    expect(host.textContent).toContain("Estoque em dia!");
    await act(async () => { root.unmount(); });
    await montar(<AlertsList products={[]} naoFecham={<EstoqueQueNaoFecha dados={dados} lojaAberta="L1" />} />);
    expect(host.textContent).not.toContain("Estoque em dia!"); expect(id("alertas-nao-fecham")).not.toBeNull();
    await act(async () => { root.unmount(); });
    const p: any = { id: "P9", name: "Saia", stock: 1, minStock: 4, cost: 10, price: 20, unit: "un" };
    await montar(<AlertsList products={[p]} naoFecham={<EstoqueQueNaoFecha dados={dados} lojaAberta="L1" />} />);
    expect(host.textContent).toContain("1 produto no estoque mínimo"); expect(id("alertas-nao-fecham")).not.toBeNull();
  });
});
