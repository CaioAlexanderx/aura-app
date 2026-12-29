// ============================================================
// Kits e presentes (Perfumaria, fase 2, 18/12/2026)
//
// Trava:
//   1. as contas: custo, vendidos separados, dá para montar, margem, a baixa,
//      a leitura do preço (vazio não vira preço) e o formulário;
//   2. a chave "Vender kits": gravada vale; ausente, só a perfumaria;
//   3. módulo próprio "kits" (plano e permissão do Estoque) e o NAV;
//   4. a tela: lista, vazio, 404, editor da tela 4 (preço vazio não salva,
//      margem com o preço digitado), busca de componente, kit pronto com
//      "Montar kits" e a frase do 409 KIT_SEM_COMPONENTES;
//   5. o Caixa: o kit é produto do catálogo, com o estoque = dá para montar
//      no "na_hora"; produto comum igual.
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";
import { QueryClient, QueryClientProvider, notifyManager } from "@tanstack/react-query";

notifyManager.setScheduler((cb) => cb());

jest.mock("expo-font", () => ({ useFonts: () => [true], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
// A largura da janela decide tabela ou cartões (celular).
let mockLargura = 1440;
jest.mock("react-native", () => {
  const RN = jest.requireActual("react-native");
  return { ...RN, useWindowDimensions: () => ({ width: mockLargura, height: 900, scale: 1, fontScale: 1 }) };
});
const mockRequest = jest.fn();
const mockProdutos = jest.fn();
const mockVariantes = jest.fn();
jest.mock("@/services/api", () => {
  class ApiError extends Error {
    status: number; data: any; isNetworkError: boolean; code: string | null;
    constructor(message: string, status: number, data?: any) { super(message); this.status = status; this.data = data; this.isNetworkError = false; this.code = null; }
  }
  return {
    ApiError,
    request: (...a: any[]) => mockRequest(...a),
    companiesApi: { products: (...a: any[]) => mockProdutos(...a), variants: (...a: any[]) => mockVariantes(...a) },
  };
});
let mockAuth: any = {};
jest.mock("@/stores/auth", () => {
  const useAuthStore: any = (sel?: any) => (typeof sel === "function" ? sel(mockAuth) : mockAuth);
  useAuthStore.getState = () => mockAuth;
  return { useAuthStore };
});
const mockToast = { success: jest.fn(), error: jest.fn(), info: jest.fn(), warning: jest.fn() };
jest.mock("@/components/Toast", () => ({
  toast: {
    success: (m: string) => mockToast.success(m), error: (m: string) => mockToast.error(m),
    info: (m: string) => mockToast.info(m), warning: (m: string) => mockToast.warning(m),
  },
}));

import fs from "fs";
import path from "path";
import { TelaKits, AVISO_SEM_ROTA_KITS } from "@/components/screens/kits/TelaKits";
import { MODULE_PLAN_MAP, PERM_TO_MODULES, computeVisibleModules } from "@/hooks/useVisibleModules";
import { ApiError } from "@/services/api";
import { mapApiProduct } from "@/hooks/useProducts";
import { apareceParaVender, produtoTemEstoque } from "@/utils/vendaSemEstoque";
import { produtosComCodigo } from "@/utils/codigoNoCatalogo";
import {
  MSG_SEM_ITENS, MSG_SEM_NOME, MSG_SEM_PRECO, brl, camposVazios, custoDoKit, daParaMontar, estoqueNaLista, itemDoProduto, juntarItem,
  lerFormularioDoKit, lerKitsEnabled, lerPreco, lerQuantidade, lerQuantosKits, margemDoKit, margemNaLista, mensagemDoErro, pct,
  podeSerComponente, somaSeparados, textoDaBaixa, type ItemNoEditor,
} from "@/utils/kits";

// Os componentes do mockup (tela 4): custo 91, separados 189, dá para montar 6.
const ITENS: ItemNoEditor[] = [
  { product_id: "p1", variant_id: "v1", nome: "Colônia Jardim Branco", apresentacao: "100 ml", quantidade: 1, estoque: 9, custo: 62, preco_sozinho: 119 },
  { product_id: "p2", variant_id: null, nome: "Hidratante Jardim Branco 200 ml", apresentacao: null, quantidade: 1, estoque: 14, custo: 18.5, preco_sozinho: 42 },
  { product_id: "p3", variant_id: null, nome: "Sabonete em barra Jardim Branco", apresentacao: null, quantidade: 1, estoque: 6, custo: 6.5, preco_sozinho: 18 },
  { product_id: "p4", variant_id: null, nome: "Caixa de presente com laço", apresentacao: null, quantidade: 1, estoque: 20, custo: 4, preco_sozinho: 10 },
];

// ── 1. as contas ─────────────────────────────────────────────────────
describe("as contas", () => {
  test("custo total, vendidos separados e dá para montar (mockup: R$ 91, R$ 189, 6)", () => {
    expect(custoDoKit(ITENS)).toBe(91);
    expect(somaSeparados(ITENS)).toBe(189);
    expect(daParaMontar(ITENS)).toBe(6);
    expect(textoDaBaixa(ITENS)).toBe("1 de cada item");
  });

  test("quantidade maior multiplica e divide; arredonda para baixo; sem itens, 0", () => {
    const dois = ITENS.map((i) => (i.product_id === "p3" ? { ...i, quantidade: 2 } : i));
    expect(custoDoKit(dois)).toBe(97.5);
    expect(somaSeparados(dois)).toBe(207);
    expect(daParaMontar(dois)).toBe(3);
    expect(textoDaBaixa(dois)).toBe("1 Colônia Jardim Branco 100 ml, 1 Hidratante Jardim Branco 200 ml, 2 Sabonete em barra Jardim Branco, 1 Caixa de presente com laço");
    expect(daParaMontar([{ ...ITENS[0], estoque: 5, quantidade: 2 }])).toBe(2);
    expect(daParaMontar([{ ...ITENS[0], estoque: -3 }])).toBe(0);
    expect(daParaMontar([])).toBe(0);
    expect(textoDaBaixa([])).toBe("—");
    expect(textoDaBaixa(ITENS.map((i) => ({ ...i, quantidade: 2 })))).toBe("2 de cada item");
  });

  test("margem = (preço − custo) / preço; sem preço, nada", () => {
    expect(pct(margemDoKit(169, 91))).toBe("46,2%");
    expect(pct(margemDoKit(100, 50))).toBe("50%");
    expect(pct(margemDoKit(80, 91))).toBe("−13,8%");
    expect(margemDoKit(null, 91)).toBeNull();
    expect(margemDoKit(0, 91)).toBeNull();
    expect(pct(null)).toBe("—");
    // A lista aceita a margem do servidor em fração ou em percentual.
    expect(pct(margemNaLista({ preco: "169.00", custo: "91.00", margem: 0.461538 }))).toBe("46,2%");
    // O servidor manda sempre fração: margem muito negativa não vira percentual.
    expect(margemNaLista({ preco: "10.00", custo: "30.00", margem: -2 })).toBe(-2);
    expect(pct(margemNaLista({ preco: "169.00", custo: "91.00", margem: null }))).toBe("46,2%");
  });

  test("preço: só o que a lojista digitou; vazio nunca vira preço", () => {
    expect(lerPreco("")).toBeNull();
    expect(lerPreco("   ")).toBeNull();
    expect(lerPreco("169")).toBe(169);
    expect(lerPreco("169,90")).toBe(169.9);
    expect(lerPreco("R$ 1.169,90")).toBe(1169.9);
    expect(lerPreco("1.169")).toBe(1169);
    expect(lerPreco("abc")).toBeNull();
    expect(lerQuantidade("2")).toBe(2);
    expect(lerQuantidade("1,5")).toBe(1.5);
    expect(lerQuantidade("0")).toBeNull();
    expect(lerQuantosKits("3")).toBe(3);
    expect(lerQuantosKits("1,5")).toBeNull();
    expect(lerQuantosKits("0")).toBeNull();
    expect(brl(1169.9)).toBe("R$ 1.169,90");
  });

  test("formulário: sem nome, sem itens ou sem preço não salva; com tudo, o corpo do contrato", () => {
    const base = { ...camposVazios(), nome: "Kit Dia das Mães", itens: ITENS };
    expect(lerFormularioDoKit({ ...base, nome: "  " })).toEqual({ ok: false, erro: MSG_SEM_NOME });
    expect(lerFormularioDoKit({ ...base, itens: [] })).toEqual({ ok: false, erro: MSG_SEM_ITENS });
    expect(lerFormularioDoKit({ ...base, preco: "" })).toEqual({ ok: false, erro: MSG_SEM_PRECO });
    expect(lerFormularioDoKit({ ...base, preco: "0" })).toEqual({ ok: false, erro: MSG_SEM_PRECO });
    expect(MSG_SEM_PRECO).toBe("Digite o preço do kit.");
    const ok = lerFormularioDoKit({ ...base, preco: "169,00", barcode: " 789 " });
    expect(ok).toEqual({
      ok: true,
      corpo: {
        nome: "Kit Dia das Mães", preco: 169, kit_modo: "na_hora", barcode: "789",
        itens: [
          { product_id: "p1", variant_id: "v1", quantidade: 1 },
          { product_id: "p2", quantidade: 1 },
          { product_id: "p3", quantidade: 1 },
          { product_id: "p4", quantidade: 1 },
        ],
      },
    });
  });

  test("o mesmo componente de novo soma a quantidade", () => {
    const um = juntarItem([], ITENS[0]);
    expect(juntarItem(um, ITENS[0])).toEqual([{ ...ITENS[0], quantidade: 2 }]);
    expect(juntarItem(um, ITENS[1])).toHaveLength(2);
  });

  test("componente: custo e preço da apresentação, ou os do produto", () => {
    const produto = { id: "p1", name: "Colônia", stock: 0, cost: 50, price: 100 };
    expect(itemDoProduto(produto, { id: "v1", stock_qty: "9", cost_override: "62.00", price_override: "119.00" }, "100 ml", 1))
      .toEqual({ product_id: "p1", variant_id: "v1", nome: "Colônia", apresentacao: "100 ml", quantidade: 1, estoque: 9, custo: 62, preco_sozinho: 119 });
    expect(itemDoProduto(produto, { id: "v2", stock_qty: 3, cost_override: null, price_override: null }, "50 ml", 1))
      .toEqual(expect.objectContaining({ custo: 50, preco_sozinho: 100, estoque: 3 }));
  });

  test("fora da fase 2: kit dentro de kit, o próprio kit, produto de outra loja e serviço", () => {
    expect(podeSerComponente({ id: "a" }, "c1", null)).toBe(true);
    expect(podeSerComponente({ id: "k1", kitModo: "na_hora" }, "c1", null)).toBe(false);
    expect(podeSerComponente({ id: "k1" }, "c1", "k1")).toBe(false);
    expect(podeSerComponente({ id: "a", lojaDonaId: "c2" }, "c1", null)).toBe(false);
    expect(podeSerComponente({ id: "a", lojaDonaId: "c1" }, "c1", null)).toBe(true);
    expect(podeSerComponente({ id: "a", unit: "srv" }, "c1", null)).toBe(false);
  });

  test("a frase do servidor vem primeiro ({ error | message })", () => {
    expect(mensagemDoErro({ data: { error: "Faltou sabonete." } }, "x")).toBe("Faltou sabonete.");
    expect(mensagemDoErro({ data: { message: "Faltou caixa." }, message: "Não deu certo." }, "x")).toBe("Faltou caixa.");
    expect(mensagemDoErro({}, "padrão")).toBe("padrão");
  });

  test("lista: 'Dá para montar N' no na_hora; o estoque no pronto", () => {
    expect(estoqueNaLista({ kit_modo: "na_hora", da_para_montar: 6, estoque: 0 })).toBe("Dá para montar 6");
    expect(estoqueNaLista({ kit_modo: "pronto", da_para_montar: 6, estoque: "3" })).toBe("3 em estoque");
  });
});

// ── 2. a chave ───────────────────────────────────────────────────────
describe("Vender kits (pdv_settings.kits)", () => {
  test("ausente: ligado só na perfumaria; as outras frentes ficam sem a tela", () => {
    expect(lerKitsEnabled({}, "perfumaria")).toBe(true);
    expect(lerKitsEnabled(undefined, "perfumaria")).toBe(true);
    expect(lerKitsEnabled({}, "varejo")).toBe(false);
    expect(lerKitsEnabled({}, "adega")).toBe(false);
    expect(lerKitsEnabled({}, null)).toBe(false);
  });
  test("gravado vale o gravado, em qualquer frente", () => {
    expect(lerKitsEnabled({ kits: false }, "perfumaria")).toBe(false);
    expect(lerKitsEnabled({ kits: true }, "varejo")).toBe(true);
  });
});

// ── 3. módulo próprio ────────────────────────────────────────────────
describe("módulo próprio (regra 3)", () => {
  test("kits: mesmo plano do Estoque e junto da permissão do Estoque", () => {
    expect(MODULE_PLAN_MAP.kits).toBe(MODULE_PLAN_MAP.estoque);
    expect(PERM_TO_MODULES.estoque).toContain("kits");
    expect(PERM_TO_MODULES.estoque_consulta).not.toContain("kits");
    expect(computeVisibleModules("essencial", {}, null).has("kits")).toBe(true);
    expect(computeVisibleModules("essencial", {}, { is_owner: false, permissions: { pdv: true } }).has("kits")).toBe(false);
    expect(computeVisibleModules("essencial", {}, { is_owner: false, permissions: { estoque: true } }).has("kits")).toBe(true);
    expect(computeVisibleModules("essencial", {}, { is_owner: false, permissions: { estoque: true, estoque_consulta: true } }).has("kits")).toBe(false);
    // Sem Estoque (override), os Kits somem junto.
    expect(computeVisibleModules("essencial", { estoque: false }, null).has("kits")).toBe(false);
    expect(computeVisibleModules("essencial", { kits: false }, null).has("kits")).toBe(false);
  });

  test("item no NAV com mod própria, depois de Estoque, Fornecedores e Validades, só com Vender kits ligado (nos dois menus)", () => {
    const layout = fs.readFileSync(path.join(__dirname, "..", "app/(tabs)/_layout.tsx"), "utf8");
    expect(layout).toContain('{ r: "/fornecedores", l: "Fornecedores", ic: "truck", mod: "fornecedores" },{ r: "/validades", l: "Validades", ic: "calendar", mod: "validades", loteToggle: true },{ r: "/kits", l: "Kits", ic: "layers", mod: "kits", kitsToggle: true }');
    expect(layout).toContain("if (item.kitsToggle && kitsEnabled !== true) return false;");
    expect(layout.split("const kitsEnabledNav = lerKitsEnabled(pdvSettingsNav, (co as any)?.segment);").length - 1).toBe(2);
    // 18/12/2026 (fase 6): o painel da perfumaria entrou depois, como argumento a mais.
    expect(layout.split("paraConferirNoMenu, comandaEnabledNav, loteValidadeNav, kitsEnabledNav, painelPerfumariaNav, mecanicaNav),").length - 1).toBe(2);
  });

  test("a rota refaz o /auth/me, pede a loja no consolidado e confere a chave", () => {
    const rota = fs.readFileSync(path.join(__dirname, "..", "app/(tabs)/kits.tsx"), "utf8");
    expect(rota).toContain("useMeAtualizado()");
    expect(rota).toContain("<RequireCompanyScope context={MOD_KITS}");
    expect(rota).toContain("lerKitsEnabled(settings as any, company ? company.segment : null)");
    expect(rota).toContain('visiveis.has(MOD_KITS)');
  });
});

// ── 4. a tela ────────────────────────────────────────────────────────
function textos(node: any, out: string[] = []): string[] {
  if (node == null) return out;
  if (typeof node === "string") { out.push(node); return out; }
  if (Array.isArray(node)) { node.forEach((n) => textos(n, out)); return out; }
  textos(node.children, out);
  return out;
}
const tudo = (t: renderer.ReactTestRenderer) => textos(t.toJSON()).join("|");
const idDe = (n: any) => String(n.props["data-testid"] || n.props.testID || "");
const achar = (t: renderer.ReactTestRenderer, id: string) => t.root.findAll((n) => typeof n.type === "string" && idDe(n) === id);
const comHandler = (t: renderer.ReactTestRenderer, id: string, h: string) =>
  t.root.findAll((n) => idDe(n) === id).find((n) => typeof (n.props as any)[h] === "function");
const esperar = async () => { for (let i = 0; i < 10; i++) await act(async () => { await Promise.resolve(); }); };
const apertar = async (t: renderer.ReactTestRenderer, id: string) => {
  const alvo = comHandler(t, id, "onPress") || comHandler(t, id, "onClick");
  if (!alvo) throw new Error("sem botão " + id);
  await act(async () => { await ((alvo.props as any).onPress || (alvo.props as any).onClick)(); });
  await esperar();
};
const digitar = async (t: renderer.ReactTestRenderer, id: string, v: string) => {
  const alvo = comHandler(t, id, "onChangeText");
  if (!alvo) throw new Error("sem campo " + id);
  await act(async () => { (alvo.props as any).onChangeText(v); });
  await esperar();
};
const textoDe = (t: renderer.ReactTestRenderer, id: string) => textos(achar(t, id).map((n) => (n as any).children).flat()).join("");

const LISTA = {
  kits: [
    { id: "k1", nome: "Kit Dia das Mães", kit_modo: "na_hora", preco: "169.00", custo: "91.00", soma_separados: "189.00", margem: 0.461538, da_para_montar: 6, estoque: 0 },
    { id: "k2", nome: "Kit Noite de Âmbar · presente", kit_modo: "pronto", preco: "489.00", custo: "265.00", soma_separados: "560.00", margem: null, da_para_montar: 2, estoque: 3 },
  ],
};
const DETALHE = {
  kit: { ...LISTA.kits[0], barcode: null },
  itens: ITENS.map((i) => ({ ...i, quantidade: String(i.quantidade), custo: String(i.custo), preco_sozinho: String(i.preco_sozinho) })),
};
// Forma real do servidor (Aura-backend fase 2): os itens vêm dentro de kit.
const DETALHE_PRONTO = { kit: { ...LISTA.kits[1], barcode: "789", itens: DETALHE.itens } };

type Escrita = (p: string, o: any) => any;
// /auth/my-permissions (useEstoqueConsulta). null = dono, vê custo.
let permissoes: any = null;
let detalhe: any = null;
function backend(lista: any, escrita?: Escrita) {
  mockRequest.mockImplementation((p: string, o: any = {}) => {
    if (o.method && o.method !== "GET") return escrita ? escrita(p, o) : Promise.resolve({ kit: { id: "novo" } });
    if (p === "/auth/my-permissions") return Promise.resolve(permissoes);
    if (detalhe && p === "/companies/c1/kits/k1") return Promise.resolve(detalhe);
    if (p === "/companies/c1/kits/k1") return Promise.resolve(DETALHE);
    if (p === "/companies/c1/kits/k2") return Promise.resolve(DETALHE_PRONTO);
    return lista instanceof Error ? Promise.reject(lista) : Promise.resolve(lista);
  });
}

let qc: QueryClient;
async function montar() {
  let t!: renderer.ReactTestRenderer;
  await act(async () => { t = renderer.create(<QueryClientProvider client={qc}><TelaKits /></QueryClientProvider>); });
  await esperar();
  return t;
}

function largura(w: number) { mockLargura = w; }

beforeEach(() => {
  jest.clearAllMocks();
  largura(1440);
  permissoes = null;
  detalhe = null;
  qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  mockAuth = { token: "t", company: { id: "c1", name: "Perfumaria de Exemplo", segment: "perfumaria" }, availableCompanies: [], consolidatedView: false };
  mockProdutos.mockResolvedValue({
    products: [
      { id: "p2", name: "Hidratante Jardim Branco 200 ml", price: "42.00", cost_price: "18.50", stock_qty: "14" },
      { id: "p5", name: "Colônia Brisa", price: "99.00", cost_price: "40.00", stock_qty: "0", has_variants: true, variants_stock_total: "7" },
      { id: "k9", name: "Kit Hidratante Duplo", price: "80.00", stock_qty: "2", kit_modo: "pronto" },
    ],
  });
  mockVariantes.mockResolvedValue({
    variants: [
      { id: "v51", sku_suffix: "EDT100", stock_qty: "7", cost_override: "45.00", price_override: "129.00", is_active: true, attributes: [{ attribute: "Tamanho", value: "Eau de Toilette · 100 ml" }] },
      { id: "v52", sku_suffix: "TESTER", stock_qty: "1", is_active: true, nao_vende: true, attributes: [{ attribute: "Tamanho", value: "Tester · Eau de Toilette 100 ml" }] },
    ],
  });
});
afterEach(() => { qc.clear(); });

describe("a tela", () => {
  test("lista: nome, preço, margem e 'Dá para montar N' (ou o estoque do pronto), com Novo kit", async () => {
    backend(LISTA);
    const t = await montar();
    expect(mockRequest).toHaveBeenCalledWith("/companies/c1/kits", { retry: 1 });
    const txt = tudo(t);
    expect(txt).toContain("Kit Dia das Mães|R$ 169,00|46,2%|Dá para montar 6");
    expect(txt).toContain("Kit Noite de Âmbar · presente|R$ 489,00|45,8%|3 em estoque");
    expect(txt).toContain("Kit|Preço|Margem|Estoque");
    expect(achar(t, "kits-novo").length).toBe(1);
  });

  test("celular: a lista e a tabela do kit viram cartões", async () => {
    largura(390);
    backend(LISTA);
    const t = await montar();
    const txt = tudo(t);
    expect(txt).toContain("Kit Dia das Mães|R$ 169,00|Dá para montar 6|Margem |46,2%");
    expect(txt).not.toContain("Kit|Preço|Margem|Estoque");
    await apertar(t, "kit-k1");
    expect(tudo(t)).toContain("Colônia Jardim Branco|100 ml");
    expect(tudo(t)).toContain("Em estoque |9|Custo |R$ 62,00|Preço sozinho |R$ 119,00");
    expect(achar(t, "kit-item-tirar-0").length).toBe(1);
  });

  test("sem kit: o vazio; 404: aviso curto sem quebrar", async () => {
    backend({ kits: [] });
    const t = await montar();
    expect(achar(t, "kits-vazio").length).toBe(1);
    backend(new (ApiError as any)("Rota nao encontrada", 404, {}));
    qc.clear();
    const t2 = await montar();
    expect(tudo(t2)).toContain(AVISO_SEM_ROTA_KITS);
  });

  test("editor da tela 4: contas, 'Dá para montar 6', '1 de cada item' e a margem do preço gravado", async () => {
    backend(LISTA);
    const t = await montar();
    await apertar(t, "kit-k1");
    expect(mockRequest).toHaveBeenCalledWith("/companies/c1/kits/k1", { retry: 1 });
    const txt = tudo(t);
    expect(txt).toContain("O que vai no kit");
    expect(txt).toContain("Em estoque");
    expect(txt).toContain("Preço sozinho");
    expect(txt).toContain("Colônia Jardim Branco|100 ml");
    expect(textoDe(t, "kit-da-para-montar")).toBe("Dá para montar 6");
    expect(textoDe(t, "kit-custo")).toBe("R$ 91,00");
    expect(textoDe(t, "kit-separados")).toBe("R$ 189,00");
    expect(textoDe(t, "kit-baixa")).toBe("1 de cada item");
    expect(txt).toContain("Preço do kit (você decide)");
    expect(textoDe(t, "kit-margem")).toBe("46,2%");
    expect(txt).toContain("Montar na hora, no Caixa");
    // Muda o preço: a margem acompanha.
    await digitar(t, "kit-preco", "182");
    expect(textoDe(t, "kit-margem")).toBe("50%");
    // Salvar manda o PUT do contrato.
    await apertar(t, "kit-salvar");
    const put = mockRequest.mock.calls.find((c) => c[1] && c[1].method === "PUT");
    expect(put[0]).toBe("/companies/c1/kits/k1");
    expect(put[1].body).toEqual({
      nome: "Kit Dia das Mães", preco: 182, kit_modo: "na_hora",
      itens: [{ product_id: "p1", variant_id: "v1", quantidade: 1 }, { product_id: "p2", quantidade: 1 }, { product_id: "p3", quantidade: 1 }, { product_id: "p4", quantidade: 1 }],
    });
    expect(mockToast.success).toHaveBeenCalledWith("Kit salvo.");
  });

  test("qa-pf-05: 'Dá para montar' do editor não conta unidade vencida", async () => {
    backend(LISTA);
    const normal = mockRequest.getMockImplementation()!;
    mockRequest.mockImplementation((p: string, o: any) => p === "/companies/c1/validades/caixa"
      ? Promise.resolve({ controle: true, vencido_no_caixa: "avisa", itens: [{ product_id: "p1", variant_id: "v1", antes_do_vencido: 2, lote: "L1", validade: "2026-01-31", vencidas: 7 }] })
      : normal(p, o));
    const t = await montar();
    await apertar(t, "kit-k1");
    // Colônia: 9 no estoque, 7 vencidas. O item continua mostrando o estoque.
    expect(textoDe(t, "kit-da-para-montar")).toBe("Dá para montar 2");
    expect(textoDe(t, "kit-item-0")).toContain("9");
  });
  test("item arquivado ou que virou tester depois de entrar no kit: o editor avisa no item", async () => {
    detalhe = { ...DETALHE, itens: DETALHE.itens.map((i: any, n: number) => (n === 0 ? { ...i, fora_de_venda: "tester" } : n === 1 ? { ...i, fora_de_venda: "arquivado" } : i)) };
    try {
      backend(LISTA);
      const t = await montar();
      await apertar(t, "kit-k1");
      expect(textoDe(t, "kit-item-aviso-0")).toBe("Virou tester e não entra mais no kit. Tire este item.");
      expect(textoDe(t, "kit-item-aviso-1")).toBe("Está arquivado e não entra mais no kit. Tire este item.");
      expect(achar(t, "kit-item-aviso-2")).toHaveLength(0);
    } finally {
      detalhe = null;
    }
  });

  test("Novo kit: o preço nasce vazio; sem preço não salva; a busca põe produto e apresentação (sem kit nem tester)", async () => {
    backend(LISTA);
    const t = await montar();
    await apertar(t, "kits-novo");
    const preco = comHandler(t, "kit-preco", "onChangeText")!;
    expect((preco.props as any).value).toBe("");
    expect(textoDe(t, "kit-margem")).toBe("—");
    await digitar(t, "kit-nome", "Kit Brisa");

    // Produto sem apresentação entra direto.
    await digitar(t, "kit-busca", "hidratante");
    expect(achar(t, "kit-busca-produto-k9").length).toBe(0); // kit dentro de kit, não
    await apertar(t, "kit-busca-produto-p2");
    expect(achar(t, "kit-item-0").length).toBe(1);

    // Produto com apresentações: escolhe a apresentação; o tester fica fora.
    await digitar(t, "kit-busca", "brisa");
    await apertar(t, "kit-busca-produto-p5");
    expect(mockVariantes).toHaveBeenCalledWith("c1", "p5");
    expect(achar(t, "kit-busca-variante-v52").length).toBe(0);
    await apertar(t, "kit-busca-variante-v51");
    expect(achar(t, "kit-item-1").length).toBe(1);
    expect(textoDe(t, "kit-custo")).toBe("R$ 63,50");
    expect(textoDe(t, "kit-separados")).toBe("R$ 171,00");
    expect(textoDe(t, "kit-da-para-montar")).toBe("Dá para montar 7");

    // Quantidade 2 do hidratante.
    await digitar(t, "kit-item-qtd-0", "2");
    expect(textoDe(t, "kit-custo")).toBe("R$ 82,00");
    expect(textoDe(t, "kit-baixa")).toBe("2 Hidratante Jardim Branco 200 ml, 1 Colônia Brisa Eau de Toilette · 100 ml");

    // Sem preço: avisa e não grava.
    await apertar(t, "kit-salvar");
    expect(textoDe(t, "kit-erro")).toBe("Digite o preço do kit.");
    expect(mockRequest.mock.calls.some((c) => c[1] && c[1].method === "POST")).toBe(false);

    // Com o preço digitado: margem e POST.
    await digitar(t, "kit-preco", "164");
    expect(textoDe(t, "kit-margem")).toBe("50%");
    await apertar(t, "kit-salvar");
    const post = mockRequest.mock.calls.find((c) => c[1] && c[1].method === "POST");
    expect(post[0]).toBe("/companies/c1/kits");
    expect(post[1].body).toEqual({
      nome: "Kit Brisa", preco: 164, kit_modo: "na_hora",
      itens: [{ product_id: "p2", quantidade: 2 }, { product_id: "p5", variant_id: "v51", quantidade: 1 }],
    });
  });

  test("erro do servidor ao salvar: a frase do servidor", async () => {
    backend(LISTA, () => Promise.reject(new (ApiError as any)("Não deu certo.", 400, { message: "Kit não pode ter outro kit dentro." })));
    const t = await montar();
    await apertar(t, "kit-k1");
    await apertar(t, "kit-salvar");
    expect(textoDe(t, "kit-erro")).toBe("Kit não pode ter outro kit dentro.");
  });

  test("kit pronto: Montar kits e Desmontar com a quantidade; 409 KIT_SEM_COMPONENTES mostra a frase do servidor", async () => {
    let montarFalha = true;
    backend(LISTA, (p: string, o: any) => {
      if (p.endsWith("/montar") && montarFalha) {
        return Promise.reject(new (ApiError as any)("Faltam itens para montar 4 kits: Sabonete em barra (tem 6, precisa de 8).", 409, { error: "Faltam itens para montar 4 kits: Sabonete em barra (tem 6, precisa de 8).", code: "KIT_SEM_COMPONENTES" }));
      }
      return Promise.resolve({ ok: true, body: o.body });
    });
    const t = await montar();
    await apertar(t, "kit-k2");
    expect(achar(t, "kit-pronto").length).toBe(1);
    expect(textoDe(t, "kit-prontos-estoque")).toBe("3 em estoque");
    await digitar(t, "kit-quantos", "4");
    await apertar(t, "kit-montar");
    expect(mockRequest).toHaveBeenCalledWith("/companies/c1/kits/k2/montar", { method: "POST", body: { quantidade: 4 }, retry: 0 });
    expect(textoDe(t, "kit-erro-montagem")).toBe("Faltam itens para montar 4 kits: Sabonete em barra (tem 6, precisa de 8).");
    montarFalha = false;
    await digitar(t, "kit-quantos", "2");
    await apertar(t, "kit-montar");
    expect(mockToast.success).toHaveBeenCalledWith("2 kits montados.");
    await digitar(t, "kit-quantos", "1");
    await apertar(t, "kit-desmontar");
    expect(mockRequest).toHaveBeenCalledWith("/companies/c1/kits/k2/desmontar", { method: "POST", body: { quantidade: 1 }, retry: 0 });
    expect(mockToast.success).toHaveBeenCalledWith("1 kit desmontado.");
    await digitar(t, "kit-quantos", "");
    await apertar(t, "kit-montar");
    expect(textoDe(t, "kit-erro-montagem")).toBe("Digite quantos kits.");
  });

  test("kit na hora não mostra Montar kits; apagar pede confirmação", async () => {
    backend(LISTA, () => Promise.resolve({ ok: true }));
    const t = await montar();
    await apertar(t, "kit-k1");
    expect(achar(t, "kit-montar").length).toBe(0);
    await apertar(t, "kit-apagar");
    expect(achar(t, "kit-confirma-apagar").length).toBe(1);
    await apertar(t, "kit-apagar-sim");
    expect(mockRequest).toHaveBeenCalledWith("/companies/c1/kits/k1", { method: "DELETE", retry: 0 });
    expect(mockToast.success).toHaveBeenCalledWith("Kit apagado.");
    expect(achar(t, "kit-editor").length).toBe(0);
  });

  test("kit com vendas: o servidor arquiva e o aviso diz que o histórico fica", async () => {
    backend(LISTA, () => Promise.resolve({ deleted: true, archived: true, id: "k1" }));
    const t = await montar();
    await apertar(t, "kit-k1");
    await apertar(t, "kit-apagar");
    await apertar(t, "kit-apagar-sim");
    expect(mockToast.success).toHaveBeenCalledWith("Kit tirado da lista. As vendas dele continuam no histórico.");
  });

  test("baixa do estoque: na hora lista os itens; pronto diz que sai o kit montado", async () => {
    backend(LISTA);
    const t = await montar();
    await apertar(t, "kit-k1");
    expect(textoDe(t, "kit-baixa")).toBe("1 de cada item");
    expect(tudo(t)).toContain("Ao vender, baixa do estoque");
    expect(achar(t, "kit-baixa-pronto").length).toBe(0);
    await apertar(t, "kit-modo-pronto");
    expect(achar(t, "kit-baixa").length).toBe(0);
    expect(tudo(t)).not.toContain("Ao vender, baixa do estoque");
    expect(textoDe(t, "kit-baixa-pronto")).toBe("Ao vender, sai o kit montado do estoque.");
  });
});

// ── 4b. quem não vê custo (revisão B1 do #1582) ──────────────────────
describe("sem custo", () => {
  // O servidor tira custo e margem (semCustoEmConsulta) de quem não vê custo.
  const SEM = (k: any) => { const c = { ...k }; delete c.custo; delete c.margem; return c; };
  const LISTA_SEM = { kits: LISTA.kits.map(SEM) };
  const DETALHE_SEM = { kit: SEM(DETALHE.kit), itens: DETALHE.itens.map(SEM) };

  test("margemNaLista sem custo e sem margem é null, nunca 100%", () => {
    expect(margemNaLista({ preco: "169.00" } as any)).toBeNull();
    expect(margemNaLista({ preco: "169.00", custo: null, margem: null })).toBeNull();
    expect(margemNaLista({ preco: "169.00", custo: "", margem: "" } as any)).toBeNull();
    expect(margemNaLista({ preco: "169.00", custo: "0.00", margem: null })).toBe(1);
  });

  test("funcionário sem custo: lista sem Margem e editor sem Custo, Custo total e Margem", async () => {
    mockAuth = { ...mockAuth, company: { ...mockAuth.company, member_role: "funcionario" } };
    permissoes = { is_owner: false, role: "member", permissions: { estoque: true, painel: true, custos: false } };
    detalhe = DETALHE_SEM;
    backend(LISTA_SEM);
    const t = await montar();
    let txt = tudo(t);
    expect(txt).toContain("Kit|Preço|Estoque");
    expect(txt).not.toContain("Margem");
    expect(txt).toContain("Kit Dia das Mães|R$ 169,00|Dá para montar 6");
    expect(txt).not.toMatch(/%/);
    await apertar(t, "kit-k1");
    txt = tudo(t);
    expect(achar(t, "kit-custo").length).toBe(0);
    expect(achar(t, "kit-margem").length).toBe(0);
    expect(txt).not.toContain("Custo");
    expect(txt).not.toContain("R$ 0,00");
    expect(txt).not.toContain("100,0%");
    expect(achar(t, "kit-separados").length).toBe(1);
  });

  test("resposta sem custo esconde a margem mesmo sem a permissão carregada", async () => {
    detalhe = DETALHE_SEM;
    backend(LISTA_SEM);
    const t = await montar();
    expect(tudo(t)).not.toContain("Margem");
    await apertar(t, "kit-k1");
    expect(achar(t, "kit-custo").length).toBe(0);
    expect(achar(t, "kit-margem").length).toBe(0);
    expect(tudo(t)).not.toContain("R$ 0,00");
  });

  test("celular sem custo: o cartão não mostra Margem nem Custo", async () => {
    largura(390);
    permissoes = { is_owner: false, role: "member", permissions: { estoque: true, painel: true, custos: false } };
    mockAuth = { ...mockAuth, company: { ...mockAuth.company, member_role: "funcionario" } };
    detalhe = DETALHE_SEM;
    backend(LISTA_SEM);
    const t = await montar();
    expect(tudo(t)).not.toContain("Margem");
    await apertar(t, "kit-k1");
    expect(tudo(t)).not.toContain("Custo");
  });
});

// ── 5. o Caixa ───────────────────────────────────────────────────────
describe("Caixa com kit", () => {
  const COMUM = { id: "p1", name: "Colônia", price: "119.00", cost_price: "62.00", stock_qty: "9", barcode: "7891" };

  test("kit na hora: estoque = dá para montar; aparece para vender e é achado pelo bipe", () => {
    const kit = mapApiProduct({ id: "k1", name: "Kit Dia das Mães", price: "169.00", cost_price: "91.00", stock_qty: "6", da_para_montar: 6, kit_modo: "na_hora", barcode: "7899" });
    expect(kit.stock).toBe(6);
    expect(kit.kitModo).toBe("na_hora");
    expect(produtoTemEstoque(kit)).toBe(true);
    expect(produtosComCodigo([mapApiProduct(COMUM), kit], "7899", "c1").map((p) => p.id)).toEqual(["k1"]);
    // Catálogo que manda só o stock_qty já com o dá para montar: vale ele.
    expect(mapApiProduct({ id: "k1", name: "Kit", price: "1", stock_qty: "4", kit_modo: "na_hora" }).stock).toBe(4);
  });

  test("kit na hora sem componente: some da grade, como o produto zerado", () => {
    const kit = mapApiProduct({ id: "k1", name: "Kit", price: "169", stock_qty: "0", da_para_montar: "0", kit_modo: "na_hora" });
    expect(apareceParaVender(kit, { mostrarZerados: false, vendeSemEstoque: false })).toBe(false);
    expect(apareceParaVender(kit, { mostrarZerados: false, vendeSemEstoque: true })).toBe(true);
  });

  test("kit pronto: o estoque do próprio kit", () => {
    const kit = mapApiProduct({ id: "k2", name: "Kit", price: "489", stock_qty: "3", da_para_montar: 9, kit_modo: "pronto" });
    expect(kit.stock).toBe(3);
    expect(kit.kitModo).toBe("pronto");
  });

  test("produto comum: nada muda (nem a chave kitModo)", () => {
    const p = mapApiProduct(COMUM);
    expect("kitModo" in p).toBe(false);
    expect(p.stock).toBe(9);
    expect(mapApiProduct({ ...COMUM, kit_modo: null }).stock).toBe(9);
    expect("kitModo" in mapApiProduct({ ...COMUM, kit_modo: null })).toBe(false);
  });
});
