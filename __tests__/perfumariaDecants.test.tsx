// ============================================================
// Decants (Perfumaria, fase 3, 18/12/2026)
//
// Trava:
//   1. a chave: só `true` liga; ausente = desligado em qualquer frente;
//   2. as leituras: preço digitado (vazio não vira preço), ml, validade,
//      a frase de cada freio do servidor (data 01/01/2027 primeiro);
//   3. o Caixa: o decant ganha o "dá para fazer" como saldo; o resto igual;
//   4. a etiqueta: Fracionado em, razão social e CNPJ, uma por decant;
//   5. módulo próprio "decants" (Negócio + Estoque), NAV e a rota;
//   6. a tela: lista com "Dá para fazer N", frasco aberto, aceite antes de
//      tudo (só a dona marca), rodapé com "Ver o que a regra pede";
//   7. o cartão em Configurações: só na perfumaria; antes de 2027 avisa a
//      data e não tem interruptor.
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";
import { QueryClient, QueryClientProvider, notifyManager } from "@tanstack/react-query";

notifyManager.setScheduler((cb) => cb());

jest.mock("expo-font", () => ({ useFonts: () => [true], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("expo-router", () => ({ Link: "Link", useRouter: () => ({ push: jest.fn() }), router: { push: jest.fn() } }));
const mockRequest = jest.fn();
jest.mock("@/services/api", () => {
  class ApiError extends Error {
    status: number; data: any; isNetworkError: boolean; code: string | null;
    constructor(message: string, status: number, data?: any) { super(message); this.status = status; this.data = data; this.isNetworkError = false; this.code = null; }
  }
  return {
    ApiError,
    request: (...a: any[]) => mockRequest(...a),
    companiesApi: { products: () => Promise.resolve({ products: [] }), variants: () => Promise.resolve({ variants: [] }) },
  };
});
let mockAuth: any = {};
jest.mock("@/stores/auth", () => {
  const useAuthStore: any = (sel?: any) => (typeof sel === "function" ? sel(mockAuth) : mockAuth);
  useAuthStore.getState = () => mockAuth;
  return { useAuthStore };
});

import fs from "fs";
import path from "path";
import { TelaDecants } from "@/components/screens/decants/TelaDecants";
import { CartaoDosDecants } from "@/components/screens/decants/CartaoDosDecants";
import { MODULE_PLAN_MAP, PERM_TO_MODULES, computeVisibleModules } from "@/hooks/useVisibleModules";
import {
  comEstoqueDosDecants, dataBr, fraseDoMotivo, htmlDasEtiquetas, lerDecantsLigados, lerMl, lerPreco, lerValidade, linhasDaEtiqueta, ml, textoDaParaFazer,
  type EstadoDecants,
} from "@/utils/decants";

const TEXTO = {
  versao: "2026-12", titulo: "Antes de fracionar",
  blocos: ["Fracionar perfume é uma atividade regulada."],
  caixa: "Entendi. A responsabilidade por fracionar é da minha loja.", botao: "Começar",
};
const RODAPE = { texto: "Fracionar pede licença sanitária e contrato com o fabricante ou importador.", link: "Ver o que a regra pede" };
const ESTADO: EstadoDecants = {
  liberado: true, liberado_em: "2027-01-01", plano: true, frente: true, ligado: true, aceite_vigente: true,
  aceite: { versao: "2026-12", aceito_em: "2027-01-02T10:00:00Z", aceito_por_nome: "Dona" },
  pode_fracionar: true, motivo: null, texto_aceite: TEXTO, rodape: RODAPE, sou_dono: true,
};
const ETIQUETA = {
  nome: "Noite de Âmbar · EDP 100 ml · decant 10 ml", volume: "10 ml", lote: "L2409", validade: "30/09/2028",
  fracionado_em: "Fracionado em 05/01/2027", razao_social: "Loja de Exemplo LTDA", cnpj: "12.345.678/0001-90",
};

// ── 1 e 2 ────────────────────────────────────────────────────────────
describe("a chave e as leituras", () => {
  test("só true liga; ausente, false ou texto = desligado (em qualquer frente)", () => {
    expect(lerDecantsLigados({ decants: true })).toBe(true);
    expect(lerDecantsLigados({})).toBe(false);
    expect(lerDecantsLigados(null)).toBe(false);
    expect(lerDecantsLigados({ decants: false })).toBe(false);
    expect(lerDecantsLigados({ decants: "true" } as any)).toBe(false);
  });

  test("preço só o digitado; ml e validade", () => {
    expect(lerPreco("")).toBeNull();
    expect(lerPreco("0")).toBeNull();
    expect(lerPreco("89,90")).toBe(89.9);
    expect(lerPreco("R$ 1.089,00")).toBe(1089);
    expect(lerMl("10")).toBe(10);
    expect(lerMl("2,5")).toBe(2.5);
    expect(lerMl("0")).toBeNull();
    expect(lerMl("1001")).toBeNull();
    expect(lerValidade("30/09/2028")).toBe("2028-09-30");
    expect(lerValidade("30/02/2028")).toBeNull();
    expect(lerValidade("2028-09-30")).toBeNull();
    expect(dataBr("2027-01-01")).toBe("01/01/2027");
    expect(ml(10)).toBe("10 ml");
    expect(ml(2.5)).toBe("2,5 ml");
    expect(textoDaParaFazer(9)).toBe("Dá para fazer 9");
    expect(textoDaParaFazer(0)).toBe("Sem frasco aberto");
  });

  test("a frase de cada freio", () => {
    expect(fraseDoMotivo({ motivo: "DECANTS_ANTES_DE_2027", liberado_em: "2027-01-01" })).toBe("Decants ficam disponíveis a partir de 01/01/2027.");
    expect(fraseDoMotivo({ motivo: "DECANTS_PLANO", liberado_em: "2027-01-01" })).toBe("Decants fazem parte do plano Negócio.");
    expect(fraseDoMotivo({ motivo: "DECANTS_SO_PERFUMARIA", liberado_em: "2027-01-01" })).toBe("Decants são da frente Perfumaria.");
    expect(fraseDoMotivo({ motivo: null, liberado_em: "2027-01-01" })).toBeNull();
  });
});

// ── 3 e 4 ────────────────────────────────────────────────────────────
describe("o Caixa e a etiqueta", () => {
  test("o decant ganha o 'dá para fazer' como saldo; o resto fica igual; sem lista, nada muda", () => {
    const cat = [{ id: "d1", name: "Decant", stock: 0 }, { id: "p1", name: "Sabonete", stock: 5 }];
    const r = comEstoqueDosDecants(cat, [{ product_id: "d1", ml: 10, da_para_fazer: 4 }]);
    expect(r[0]).toMatchObject({ id: "d1", stock: 4, stock_qty: 4, decant: true });
    expect(r[1]).toBe(cat[1]);
    expect(comEstoqueDosDecants(cat, null)).toBe(cat);
    expect(comEstoqueDosDecants(cat, [])).toBe(cat);
  });

  test("a etiqueta leva Fracionado em, razão social e CNPJ; uma por decant", () => {
    expect(linhasDaEtiqueta(ETIQUETA)).toEqual([
      "Noite de Âmbar · EDP 100 ml · decant 10 ml", "10 ml", "Lote L2409", "Validade 30/09/2028",
      "Fracionado em 05/01/2027", "Loja de Exemplo LTDA", "CNPJ 12.345.678/0001-90",
    ]);
    const html = htmlDasEtiquetas([{ etiqueta: { ...ETIQUETA, nome: "<b>x</b>" }, quantidade: 3 }]);
    expect(html.split('class="e"').length - 1).toBe(3);
    expect(html).toContain("&lt;b&gt;x&lt;/b&gt;");
    expect(html).toContain("Fracionado em 05/01/2027");
  });
});

// ── 5 ────────────────────────────────────────────────────────────────
describe("módulo próprio (regra 3), NAV e rota", () => {
  test("decants: plano Negócio, permissão do Estoque, some sem Estoque", () => {
    expect(MODULE_PLAN_MAP.decants).toBe("negocio");
    expect(PERM_TO_MODULES.estoque).toContain("decants");
    expect(computeVisibleModules("essencial", {}, null).has("decants")).toBe(false);
    expect(computeVisibleModules("negocio", {}, null).has("decants")).toBe(true);
    expect(computeVisibleModules("negocio", {}, { is_owner: false, permissions: { pdv: true } }).has("decants")).toBe(false);
    expect(computeVisibleModules("negocio", {}, { is_owner: false, permissions: { estoque: true } }).has("decants")).toBe(true);
    expect(computeVisibleModules("negocio", { estoque: false }, null).has("decants")).toBe(false);
  });

  test("NAV com mod própria, só com decants === true (nos dois menus)", () => {
    const layout = fs.readFileSync(path.join(__dirname, "..", "app/(tabs)/_layout.tsx"), "utf8");
    expect(layout).toContain('{ r: "/decants", l: "Decants", ic: "droplet", mod: "decants", decantsToggle: true }');
    expect(layout).toContain("if (item.decantsToggle && decantsOn !== true) return false;");
    expect(layout.split("const decantsNav = lerDecantsLigados(pdvSettingsNav as any);").length - 1).toBe(2);
  });

  test("a rota refaz o /auth/me, pede a loja no consolidado e confere a chave", () => {
    const rota = fs.readFileSync(path.join(__dirname, "..", "app/(tabs)/decants.tsx"), "utf8");
    expect(rota).toContain("useMeAtualizado()");
    expect(rota).toContain("<RequireCompanyScope context={MOD_DECANTS}");
    expect(rota).toContain("lerDecantsLigados(settings as any)");
    expect(rota).toContain("visiveis.has(MOD_DECANTS)");
  });

  test("Caixa: a consulta dos decants só existe com a chave, fora do demo e do consolidado", () => {
    const hook = fs.readFileSync(path.join(__dirname, "..", "hooks/usePdvState.ts"), "utf8");
    expect(hook).toContain("const decantsNoCaixa = lerDecantsLigados(pdvSettings as any) && !!company?.id && !isDemo && !consolidatedView;");
    expect(hook).toContain("enabled: decantsNoCaixa,");
  });
});

// ── 6 e 7 ────────────────────────────────────────────────────────────
function textos(node: any, out: string[] = []): string[] {
  if (node == null) return out;
  if (typeof node === "string") { out.push(node); return out; }
  if (Array.isArray(node)) { node.forEach((n) => textos(n, out)); return out; }
  if (node.children) node.children.forEach((c: any) => textos(c, out));
  return out;
}
const tudo = (t: renderer.ReactTestRenderer) => textos(t.toJSON()).join(" ");
const porId = (t: renderer.ReactTestRenderer, id: string) => t.root.findAll((n: any) => n.props && n.props.testID === id);
async function esperar() { for (let i = 0; i < 5; i += 1) { await act(async () => { await Promise.resolve(); }); } }

const LISTA = {
  decants: [{
    product_id: "d1", nome: "Noite de Âmbar · EDP 100 ml · decant 10 ml", preco: 89, ml: 10,
    origem: { product_id: "p1", variant_id: "v1", nome: "Noite de Âmbar · EDP 100 ml" },
    embalagem: { product_id: "e1", nome: "Frasco vazio 10 ml", custo: 2.8 }, custo: 47.01, margem: 0.4718, da_para_fazer: 9, loja_online: false,
  }],
  frascos: [{
    id: "f1", product_id: "p1", variant_id: "v1", origem: "Noite de Âmbar · EDP 100 ml", lote: "L2409", validade: "2028-09-30",
    ml_total: 100, perda_ml: 5, ml_restante: 95, custo: 420, custo_por_ml: 4.4211, vencido: false, aberto_em: "2027-01-05T10:00:00Z",
  }],
};

let estado: EstadoDecants = ESTADO;
let qc: QueryClient;
beforeEach(() => {
  jest.clearAllMocks();
  estado = ESTADO;
  qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  mockAuth = { token: "t", company: { id: "c1", name: "Loja de Exemplo", segment: "perfumaria", member_role: "owner" }, availableCompanies: [], consolidatedView: false };
  mockRequest.mockImplementation((p: string, o?: any) => {
    if (p === "/auth/my-permissions") return Promise.resolve(null);
    if (p === "/companies/c1/decants" && (!o || !o.method)) return Promise.resolve(estado);
    if (p === "/companies/c1/decants/lista") return Promise.resolve(LISTA);
    if (p === "/companies/c1/decants/aceite") return Promise.resolve({ ...estado, aceite_vigente: true });
    if (p === "/companies/c1/decants/ligado") return Promise.resolve({ ...estado, ligado: true });
    return Promise.resolve({});
  });
});
afterEach(() => { qc.clear(); });

async function montar(el: React.ReactElement) {
  let t!: renderer.ReactTestRenderer;
  await act(async () => { t = renderer.create(<QueryClientProvider client={qc}>{el}</QueryClientProvider>); });
  await esperar();
  return t;
}

describe("a tela", () => {
  test("lista: preço, custo, margem, 'Dá para fazer 9'; frasco com lote e validade; rodapé", async () => {
    const t = await montar(<TelaDecants />);
    const s = tudo(t);
    expect(s).toContain("Noite de Âmbar · EDP 100 ml · decant 10 ml");
    expect(s).toContain("R$ 89,00");
    expect(s).toContain("47,2%");
    expect(s).toContain("Dá para fazer 9");
    expect(s).toContain("L2409");
    expect(s).toContain("30/09/2028");
    expect(s).toContain(RODAPE.texto);
    expect(porId(t, "decants-aceite")).toHaveLength(0);
    // "Ver o que a regra pede" mostra o texto da regra.
    await act(async () => { porId(t, "decants-rodape-link")[0].props.onPress(); });
    expect(tudo(t)).toContain("Antes de fracionar");
  });

  test("sem aceite vigente: o aceite vem antes; o botão só grava com a caixa marcada", async () => {
    estado = { ...ESTADO, aceite_vigente: false, aceite: null, pode_fracionar: false, motivo: "DECANTS_SEM_ACEITE" };
    const t = await montar(<TelaDecants />);
    expect(porId(t, "decants-aceite")).toHaveLength(1);
    expect(porId(t, "decants-aceite-comecar")[0].props.desligado).toBe(true);
    await act(async () => { porId(t, "decants-aceite-caixa")[0].props.onPress(); });
    expect(porId(t, "decants-aceite-comecar")[0].props.desligado).toBe(false);
    await act(async () => { porId(t, "decants-aceite-comecar")[0].props.onPress(); });
    await esperar();
    expect(mockRequest).toHaveBeenCalledWith("/companies/c1/decants/aceite", { method: "PUT", body: { versao: "2026-12", entendi: true }, retry: 0 });
  });

  test("quem não é a dona lê o texto, sem a caixa", async () => {
    estado = { ...ESTADO, aceite_vigente: false, sou_dono: false, motivo: "DECANTS_SEM_ACEITE", pode_fracionar: false };
    const t = await montar(<TelaDecants />);
    expect(porId(t, "decants-aceite-caixa")).toHaveLength(0);
    expect(tudo(t)).toContain("Só a dona da loja pode aceitar.");
  });
});

describe("o cartão em Configurações", () => {
  test("fora da perfumaria: nada (e nenhuma consulta)", async () => {
    mockAuth.company.segment = "varejo";
    const t = await montar(<CartaoDosDecants companyId="c1" segmento="varejo" modulos={new Set(["decants"])} />);
    expect(t.toJSON()).toBeNull();
    expect(mockRequest).not.toHaveBeenCalledWith("/companies/c1/decants", expect.anything());
  });

  test("antes de 01/01/2027: avisa a data e não tem interruptor", async () => {
    estado = { ...ESTADO, liberado: false, ligado: false, pode_fracionar: false, motivo: "DECANTS_ANTES_DE_2027" };
    const t = await montar(<CartaoDosDecants companyId="c1" segmento="perfumaria" modulos={new Set(["decants"])} />);
    expect(tudo(t)).toContain("Decants ficam disponíveis a partir de 01/01/2027.");
    expect(porId(t, "toggle-decants")).toHaveLength(0);
  });

  test("liberado, desligado e sem aceite: ligar abre o aceite; aceitar grava e liga", async () => {
    estado = { ...ESTADO, ligado: false, aceite_vigente: false, aceite: null, pode_fracionar: false, motivo: "DECANTS_SEM_ACEITE" };
    const t = await montar(<CartaoDosDecants companyId="c1" segmento="perfumaria" modulos={new Set(["decants"])} />);
    const chave = porId(t, "toggle-decants").find((n: any) => typeof n.props.onValueChange === "function");
    expect(chave).toBeTruthy();
    await act(async () => { chave!.props.onValueChange(true); });
    expect(mockRequest).not.toHaveBeenCalledWith("/companies/c1/decants/ligado", expect.anything());
    await act(async () => { porId(t, "decants-aceite-caixa")[0].props.onPress(); });
    await act(async () => { porId(t, "decants-aceite-comecar")[0].props.onPress(); });
    await esperar();
    expect(mockRequest).toHaveBeenCalledWith("/companies/c1/decants/aceite", expect.objectContaining({ method: "PUT" }));
    expect(mockRequest).toHaveBeenCalledWith("/companies/c1/decants/ligado", { method: "PUT", body: { ligado: true }, retry: 0 });
  });
});
