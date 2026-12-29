// As portas do histórico nas telas que já existem (28/12/2026): linha do
// Estoque, venda aberta, compras do cliente e Relatório de produtos. DOM de
// verdade: cada porta é um <a> com o endereço daquele produto.
import React from "react";
const { createRoot } = require("react-dom/client");
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

jest.mock("@/components/Icon", () => ({ Icon: () => null }));
jest.mock("react-native-svg", () => { const S = () => null; return { __esModule: true, default: S, Svg: S, Path: S, Circle: S, Rect: S, Line: S, G: S }; });
jest.mock("@/components/ProductImageUpload", () => ({ ProductImageUpload: () => null }));
jest.mock("@/components/ResponsiveSheet", () => ({ ResponsiveSheet: ({ visible, children }: any) => (visible ? children : null), SHEET_NARROW_BP: 500 }));
const mockPush = jest.fn();
jest.mock("expo-router", () => ({ router: { push: (...a: any[]) => mockPush(...a) } }));
let mockAuth: any;
jest.mock("@/stores/auth", () => ({ useAuthStore: (sel: any) => (typeof sel === "function" ? sel(mockAuth) : mockAuth) }));
let mockVisiveis: Set<string>; let mockProntos = true;
jest.mock("@/hooks/useVisibleModules", () => ({ useVisibleModules: () => mockVisiveis, useVisibleModulesProntos: () => mockProntos }));
let mockResponde: (url: string) => any;
const mockUrls: string[] = [];
jest.mock("@/services/api", () => ({ ApiError: class extends Error {}, BASE_URL: "http://x", companiesApi: {}, request: jest.fn(async (u: string) => { mockUrls.push(u); return mockResponde(u); }) }));

import { useHistoricoDaLista, useLinkDoHistorico } from "@/components/historico-produto/useHistoricoDoProduto";
import { ProductTableWeb } from "@/components/screens/estoque/ProductTableWeb";
import { ProductGridWeb } from "@/components/screens/estoque/ProductGridWeb";
import { ProductRow } from "@/components/screens/estoque/ProductRow";
import { ProdutosComLucro } from "@/components/screens/vendas/ProdutosComLucro";
import { HistoricoComprasModal } from "@/components/screens/clientes/HistoricoComprasModal";
import { ResultadoDoRelatorio } from "@/components/screens/financeiro/relatorios/ResultadoDoRelatorio";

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
const href = (t: string) => id(t)?.getAttribute("href") ?? null;
const toca = async (e: HTMLElement | null) => { if (!e) throw new Error("ausente"); await act(async () => { e.click(); }); await espera(3); };

const P: any = { id: "P1", name: "Vestido midi floral", code: "V1", barcode: "", category: "Vestidos", price: 100, cost: 40, stock: 6, minStock: 0, unit: "un", brand: "", notes: "", color: "", size: "", has_variants: false };
const SRV = { ...P, id: "S1", name: "Conserto", unit: "srv" };
const historico = { rota: (p: string) => "/estoque/historico?produto=" + p, diferencas: { P1: -2 } };

beforeEach(() => {
  mockPush.mockClear(); mockUrls.length = 0; mockProntos = true;
  mockVisiveis = new Set(["estoque", "estoque.historico_produto", "vendas"]);
  mockAuth = { company: { id: "L1" }, token: "t", isDemo: false, consolidatedView: false };
  mockResponde = () => ({ itens: [{ product_id: "P1", diferenca: -2 }] });
});
afterEach(async () => { await act(async () => { root.unmount(); }); host.remove(); });

describe("quando a porta existe", () => {
  let saida: any;
  const Lista = ({ ligado = true }: any) => { saida = useHistoricoDaLista("L1", ["P1", "P2"], ligado); return null; };
  const Um = ({ loja = "L1" }: any) => { const l = useLinkDoHistorico(loja, "P1"); saida = l && l({ produto: "P1", venda: "S14", periodo: { tipo: "90" } }); return null; };

  test("a lista: uma chamada só, com os produtos à vista", async () => {
    await montar(<Lista />);
    expect(mockUrls).toEqual(["/companies/L1/products/historico/diferencas?ids=P1%2CP2"]);
    expect(saida.diferencas).toEqual({ P1: -2 });
    expect(saida.rota("P1")).toBe("/estoque/historico?produto=P1");
  });
  test("servidor antigo: nada aparece", async () => {
    mockResponde = () => { throw Object.assign(new Error("404"), { status: 404 }); };
    await montar(<><Lista /></>);
    expect(saida).toBeUndefined();
    await act(async () => { root.unmount(); }); host.remove();
    await montar(<Um />);
    expect(saida).toBeNull();
  });
  test.each([
    ["sem a permissão", () => { mockVisiveis = new Set(["vendas"]); }],
    ["permissão ainda carregando", () => { mockProntos = false; }],
    ["demonstração", () => { mockAuth = { ...mockAuth, isDemo: true }; }],
  ])("%s: nada aparece e nada é buscado", async (_n, prepara) => {
    prepara();
    await montar(<><Lista /><Um /></>);
    expect(saida).toBeNull();
    expect(mockUrls).toEqual([]);
  });
  test("o endereço diz a loja só quando ela não é a aberta", async () => {
    await montar(<Um />);
    expect(saida).toBe("/estoque/historico?produto=P1&periodo=90&venda=S14");
    await act(async () => { root.unmount(); }); host.remove();
    await montar(<Um loja="L2" />);
    expect(saida).toBe("/estoque/historico?produto=P1&periodo=90&loja=L2&venda=S14");
    await act(async () => { root.unmount(); }); host.remove();
    mockAuth = { ...mockAuth, company: null, consolidatedView: true };
    await montar(<Um />);
    expect(saida).toContain("loja=L1");
  });
});

describe("Estoque", () => {
  const comum: any = { bulkMode: false, bulkSelected: new Set(), onSelect: jest.fn(), canLink: false };
  test.each([["tabela", ProductTableWeb], ["grade", ProductGridWeb]])("%s: Histórico e Faltam 2, sem abrir o cadastro", async (_n, Lista: any) => {
    const onEdit = jest.fn();
    await montar(<Lista items={[P, SRV]} {...comum} onEdit={onEdit} historico={historico} />);
    expect(href("estoque-historico-P1")).toBe("/estoque/historico?produto=P1");
    expect(id("estoque-nao-fecha-P1")!.textContent).toBe("Faltam 2");
    expect(id("estoque-historico-S1")).toBeNull();
    // Fora das ações que só aparecem com o mouse.
    expect(id("estoque-historico-P1")!.closest(".aura-est-row-actions, .aura-est-card-actions")).toBeNull();
    await toca(id("estoque-historico-P1"));
    expect(mockPush).toHaveBeenCalledWith("/estoque/historico?produto=P1");
    expect(onEdit).not.toHaveBeenCalled();
  });
  test.each([["tabela", ProductTableWeb], ["grade", ProductGridWeb]])("%s: sem a porta, a lista de sempre", async (_n, Lista: any) => {
    await montar(<Lista items={[P]} {...comum} />);
    expect(document.body.textContent).not.toMatch(/Histórico|Faltam/);
  });
  test("celular: Faltam 2 na linha e Histórico na linha aberta, com 44 px", async () => {
    await montar(<ProductRow product={P} historico={historico} />);
    expect(id("estoque-nao-fecha-P1")!.textContent).toBe("Faltam 2");
    expect(id("estoque-historico-P1")).toBeNull();
    await toca(id("estoque-nao-fecha-P1"));
    expect(mockPush).toHaveBeenCalledWith("/estoque/historico?produto=P1");
    expect(id("estoque-historico-P1")).toBeNull();
    // A seta avisa que a linha abre; sem o histórico no servidor, a linha é a de sempre.
    expect(id("estoque-abrir-linha-P1")!.textContent).toBe("▾");
    const linha = Array.from(document.querySelectorAll("div")).find((d) => d.tabIndex === 0)!;
    await toca(linha as any);
    expect(id("estoque-abrir-linha-P1")!.textContent).toBe("▴");
    expect(href("estoque-historico-P1")).toBe("/estoque/historico?produto=P1");
    expect((id("estoque-historico-P1")!.firstChild as HTMLElement).style.minHeight || getComputedStyle(id("estoque-historico-P1")!.firstChild as any).minHeight).toBe("44px");
  });
});

describe("Vendas e Relatório", () => {
  const item: any = { id: "i1", product_id: "P1", product_name: "Vestido midi floral", quantity: 1, unit_price: 189.9, discount: 0, total_price: 189.9, lucro: null };
  test("o nome abre o histórico e fecha a venda; produto avulso é só texto", async () => {
    const aoSair = jest.fn();
    await montar(<ProdutosComLucro itens={[item, { ...item, id: "i2", product_id: null, product_name: "Avulso" }]} lucro={{ faturamento: 1, custo: null, lucro: null, margem_pct: null } as any} aoSair={aoSair}
      historicoDe={(p) => (p ? "/estoque/historico?produto=" + p + "&venda=S14" : null)} />);
    expect(href("venda-historico-i1")).toBe("/estoque/historico?produto=P1&venda=S14");
    expect(id("venda-historico-i2")).toBeNull();
    expect(document.body.textContent).toContain("Avulso");
    await toca(id("venda-historico-i1"));
    expect(aoSair).toHaveBeenCalled();
    expect(mockPush).toHaveBeenCalledWith("/estoque/historico?produto=P1&venda=S14");
  });
  test.each([[true], [false]])("relatório (celular: %s): a linha abre no mesmo período", async (compacto) => {
    const l: any = { chave: "k1", product_id: "P1", variant_id: null, nome: "Vestido midi floral", nome_exibicao: "", ativo: true, loja: null, estoque: 6, vendidos: 2, faturamento: 379.8 };
    await montar(<ResultadoDoRelatorio linhas={[l, { ...l, chave: "k2", product_id: "P2" }]} colunas={["vendidos"] as any} ordem={"vendidos" as any} direcao="desc" agrupar={"produto" as any} hoje="2026-12-28" total={2} compacto={compacto}
      onOrdenar={() => {}} temMais={false} carregandoMais={false} onMostrarMais={() => {}} historicoDe={(x) => (x.product_id === "P1" ? "/estoque/historico?produto=P1&de=2026-11-01&ate=2026-11-30" : null)} />);
    expect(href("relatorio-historico-k1")).toBe("/estoque/historico?produto=P1&de=2026-11-01&ate=2026-11-30");
    expect(id("relatorio-historico-k2")).toBeNull();
  });
});

describe("compras do cliente", () => {
  const onClose = jest.fn();
  const El = () => <HistoricoComprasModal visible onClose={onClose} companyId="L1" customerId="C1" customerName="Marina Alves" />;
  beforeEach(() => {
    onClose.mockClear();
    mockResponde = (u) => (u.includes("/diferencas") ? { itens: [] }
      : u.includes("/sales/S13") ? { sale: { id: "S13" }, items: [{ id: "i1", product_id: "P1", product_name: "Vestido midi floral", quantity: 1 }] }
        : { sales: [{ id: "S13", created_at: new Date().toISOString(), items_count: 1, total_amount: 189.9, payment_method: "pix", status: "completed" }], total: 1 });
  });
  test("abre os produtos; o nome vai ao histórico com a venda, e a venda abre", async () => {
    await montar(<El />);
    expect(mockUrls.some((u) => u.includes("/sales/S13"))).toBe(false);
    await toca(id("historico-compras-item-S13")); await espera();
    expect(href("historico-compras-produto-i1")).toBe("/estoque/historico?produto=P1&venda=S13");
    expect(href("historico-compras-abrir-S13")).toBe("/vendas?venda=S13");
    await toca(id("historico-compras-produto-i1"));
    expect(onClose).toHaveBeenCalled();
  });
  test("sem Estoque e sem Vendas: os nomes, sem link", async () => {
    mockVisiveis = new Set(["clientes"]);
    await montar(<El />);
    await toca(id("historico-compras-item-S13")); await espera();
    expect(id("historico-compras-produtos-S13")!.textContent).toContain("Vestido midi floral");
    expect(document.querySelectorAll("a")).toHaveLength(0);
    expect(mockUrls.some((u) => u.includes("/diferencas"))).toBe(false);
  });
});
