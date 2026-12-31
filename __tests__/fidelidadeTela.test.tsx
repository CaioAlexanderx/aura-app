// O cartão fidelidade (31/12/2026): textos, módulo, a tela dentro de Clientes e
// a ficha. O Caixa está em fidelidadeNoCaixa.test.tsx. Nomes inventados.
import React from "react";
const { createRoot } = require("react-dom/client");
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const mockIrPara = jest.fn();
const mockAbrir = jest.fn();
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockAbrir, back: jest.fn(), replace: jest.fn(), canGoBack: () => true }),
  Redirect: ({ href }: any) => { mockIrPara(href); return null; },
}));
let mockAuth: any;
jest.mock("@/stores/auth", () => {
  const useAuthStore: any = (sel?: any) => (typeof sel === "function" ? sel(mockAuth) : mockAuth);
  useAuthStore.getState = () => mockAuth;
  return { useAuthStore };
});
const mockChamadas: { rota: string; metodo: string; corpo: any }[] = [];
let mockServidor: any;
let mockSettings: any;
jest.mock("@/services/api", () => {
  const request = jest.fn(async (rota: string, o: any = {}) => {
    mockChamadas.push({ rota, metodo: o.method || "GET", corpo: o.body });
    if (!rota.includes("/fidelidade/")) return {};
    const r = await mockServidor(rota.split("/fidelidade")[1], o.method || "GET", o.body);
    if (r instanceof Error) throw r;
    return r;
  });
  return { request, pdvSettingsApi: { get: jest.fn(async () => ({ settings: mockSettings })) } };
});
const mockToast = { success: jest.fn(), error: jest.fn(), info: jest.fn(), warning: jest.fn() };
jest.mock("@/components/Toast", () => ({ toast: { success: (...a: any[]) => mockToast.success(...a), error: (...a: any[]) => mockToast.error(...a), info: (...a: any[]) => mockToast.info(...a), warning: jest.fn() } }));
let mockVisiveis = new Set<string>();
jest.mock("@/hooks/useVisibleModules", () => ({
  ...jest.requireActual("@/hooks/useVisibleModules"),
  useVisibleModules: () => mockVisiveis, useVisibleModulesProntos: () => true,
  useModulosPorLoja: () => [{ id: "L1", modulos: new Set(["clientes.fidelidade"]) }],
}));
jest.mock("@/components/CompanyPickerModal", () => ({ CompanyPickerModal: () => null, getRememberedCompanyId: () => null }));

import CartaoFidelidadeScreen from "@/app/(tabs)/clientes/cartao-fidelidade";
import { CartaoNaFicha } from "@/components/fidelidade/CartaoNaFicha";
import { MODULE_PLAN_MAP, PERM_TO_MODULES, computeVisibleModules } from "@/hooks/useVisibleModules";
import { MOD_FIDELIDADE, TEXTOS_DA_FIDELIDADE as T, comprasQueValem, exemploDoCartao, fidelidadeLigada, fraseDoCartao } from "@/utils/fidelidade";

const act = (React as any).act || require("react-dom/test-utils").act;
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
const NUNCA = { ligada: false, compras: null, premio: null, desde: null };
const REGRA = { ligada: true, compras: 6, premio: "Uma ecobag da loja", desde: "2026-12-30" };
const num = (compras: number, de = 6) => ({ compras, de, faltam: Math.max(de - compras, 0), completou: compras >= de, texto: `${Math.min(compras, de)} de ${de}` });
const LISTA = {
  ligada: true, de: 6, premio: REGRA.premio, completaram: 1, perto: 2,
  clientes: [
    { customer_id: "c1", nome: "Lívia Exemplo", ...num(7), ultima_compra_em: null },
    { customer_id: "c2", nome: "Davi Exemplo", ...num(5), ultima_compra_em: null },
    { customer_id: "c3", nome: "Rosa Exemplo", ...num(4), ultima_compra_em: null },
  ],
};
const erro = (status: number, texto = "x") => Object.assign(new Error(texto), { status, data: { error: texto } });

let root: any, host: HTMLElement;
const espera = async (n = 4) => { for (let i = 0; i < n; i++) await act(async () => { await new Promise((r) => setTimeout(r, 25)); }); };
async function montar(el: any = <CartaoFidelidadeScreen />) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
  await act(async () => { root.render(<QueryClientProvider client={qc}>{el}</QueryClientProvider>); });
  await espera();
}
const id = (t: string) => document.querySelector(`[data-testid="${t}"]`) as any;
const ids = (t: string) => document.querySelectorAll(`[data-testid="${t}"]`).length;
const tocar = async (t: string) => { await act(async () => { id(t).click(); }); await espera(); };
const escrever = async (t: string, v: string) => act(async () => {
  const el = id(t); Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value")!.set!.call(el, v);
  el.dispatchEvent(new Event("input", { bubbles: true }));
});
const texto = () => document.body.textContent || "";
const doCartao = () => mockChamadas.filter((c) => c.rota.includes("/fidelidade"));
const gravou = () => doCartao().filter((c) => c.metodo === "PUT").map((c) => c.corpo);

beforeEach(() => {
  mockChamadas.length = 0; mockIrPara.mockClear(); mockAbrir.mockClear(); Object.values(mockToast).forEach((m) => m.mockClear());
  mockSettings = { fidelidade: true };
  mockVisiveis = new Set(["clientes", "vendas", "pdv", "configuracoes", MOD_FIDELIDADE]);
  let regra: any = REGRA;
  mockServidor = (rota: string, metodo: string, corpo: any) => {
    if (rota === "/regra") { if (metodo === "PUT") regra = { ...regra, ...corpo, desde: "2026-12-31" }; return { regra }; }
    if (rota === "/clientes") return LISTA;
    return { ligada: true, customer_id: "c1", cartao: num(4), premio: REGRA.premio, ultima_entrega: null };
  };
  mockAuth = { token: "t", refreshMe: jest.fn(async () => {}), user: { id: "u1" }, company: { id: "L1", trade_name: "Loja Um", plan: "essencial" }, availableCompanies: [{ id: "L1", name: "Loja Um" }], isDemo: false, consolidatedView: false, switchCompany: jest.fn(), loadCompanies: jest.fn() };
});
afterEach(async () => { if (root) await act(async () => { root.unmount(); }); root = null; host?.remove(); });
const comecaDesligada = () => { let r: any = NUNCA; mockServidor = (rota: string, m: string, c: any) => { if (rota === "/regra") { if (m === "PUT") r = { ...r, ...c, desde: "2026-12-31" }; return { regra: r }; } return { ...LISTA, completaram: 0, perto: 0, clientes: [] }; }; };

describe("textos e contas", () => {
  test("a frase, no singular, no plural e completa", () => {
    expect(fraseDoCartao("Lívia", num(4))).toBe("Lívia · 4 de 6. Faltam 2 para o mimo.");
    expect(fraseDoCartao("Lívia", num(5))).toBe("Lívia · 5 de 6. Falta 1 para o mimo.");
    expect(fraseDoCartao("Lívia", num(8))).toBe("Lívia completou o cartão.");
  });
  test("o exemplo acompanha o número, do menor ao maior", () => {
    expect(fraseDoCartao("Lívia", exemploDoCartao(6))).toBe("Lívia · 4 de 6. Faltam 2 para o mimo.");
    expect(fraseDoCartao("Lívia", exemploDoCartao(2))).toBe("Lívia · 1 de 2. Falta 1 para o mimo.");
    expect(fraseDoCartao("Lívia", exemploDoCartao(100))).toBe("Lívia · 98 de 100. Faltam 2 para o mimo.");
    expect([0, 1, 2, 100, 101, NaN].map(comprasQueValem)).toEqual([2, 2, 2, 100, 100, 2]);
  });
  test("só `true` liga", () => {
    expect([{ fidelidade: true }, { fidelidade: "true" }, {}, null].map((s) => fidelidadeLigada(s as any))).toEqual([true, false, false, false]);
  });
});

test("a última entrega: a data primeiro, um ponto só, e sem data quando não veio", () => {
  expect(T.ultima("Uma ecobag da loja", "11/12/2026")).toBe("Última entrega em 11/12/2026: Uma ecobag da loja.");
  expect(T.ultima("Uma ecobag da loja.", "11/12/2026")).toBe("Última entrega em 11/12/2026: Uma ecobag da loja.");
  expect(T.ultima("Uma ecobag da loja", "")).toBe("Última entrega: Uma ecobag da loja.");
});

describe("módulo próprio", () => {
  const membro = (permissions: any) => computeVisibleModules("essencial", {}, { is_owner: false, permissions });
  test("todos os planos, com Vendas ou Configurações; some junto com Clientes", () => {
    expect(MODULE_PLAN_MAP[MOD_FIDELIDADE]).toBe("essencial");
    expect(Object.keys(PERM_TO_MODULES).filter((k) => PERM_TO_MODULES[k].includes(MOD_FIDELIDADE)).sort()).toEqual(["configuracoes", "vendas"]);
    expect(membro({ vendas: true }).has(MOD_FIDELIDADE)).toBe(true);
    expect(membro({ configuracoes: true }).has(MOD_FIDELIDADE)).toBe(true);
    expect(membro({ clientes: true, pdv: true }).has(MOD_FIDELIDADE)).toBe(false);
    expect(computeVisibleModules("essencial", { clientes: false }, { is_owner: true }).has(MOD_FIDELIDADE)).toBe(false);
  });
});

describe("a tela", () => {
  test("chave desligada: volta para Clientes sem perguntar nada", async () => {
    mockSettings = {};
    await montar();
    expect(mockIrPara).toHaveBeenCalledWith("/clientes");
    expect(doCartao()).toEqual([]);
  });

  test("sem o módulo, vai embora; servidor sem a função, também", async () => {
    mockVisiveis = new Set(["clientes"]);
    await montar();
    expect(mockIrPara).toHaveBeenCalledWith("/");
    expect(doCartao()).toEqual([]);
    await act(async () => { root.unmount(); }); mockIrPara.mockClear();
    mockVisiveis = new Set([MOD_FIDELIDADE, "configuracoes"]); mockServidor = () => erro(404);
    await montar();
    expect(mockIrPara).toHaveBeenCalledWith("/");
  });

  test("todas as lojas: pede para escolher uma e não consulta", async () => {
    mockAuth = { ...mockAuth, company: null, consolidatedView: true };
    await montar();
    expect(texto()).toContain("O cartão é de cada loja. Escolha qual você quer ver.");
    expect(doCartao()).toEqual([]);
  });

  test("nunca ligou: abre em 6, sem prêmio; o exemplo acompanha; Guardar liga", async () => {
    comecaDesligada();
    await montar();
    for (const t of ["Clientes", "Cartão fidelidade", "O Caixa conta as compras de cada cliente para você.", "Sua regra", "Número de compras", "Prêmio", "Dá para mudar quando quiser.", "Como aparece no Caixa", "Guardar"]) expect(texto()).toContain(t);
    expect([id("compras-numero").value, id("fidelidade-premio").value]).toEqual(["6", ""]);
    expect([ids("marca-cheia"), ids("marca-vazia")]).toEqual([4, 2]);
    expect(id("fidelidade-desligar")).toBeNull();
    // Sem prêmio não liga: a Aura não inventa um.
    await tocar("fidelidade-guardar");
    expect(texto()).toContain("Escreva o prêmio para ligar o cartão.");
    expect(gravou()).toEqual([]);
    await tocar("compras-mais"); await tocar("compras-mais");
    expect(id("fidelidade-frase").textContent).toBe("Lívia · 6 de 8. Faltam 2 para o mimo.");
    expect([ids("marca-cheia"), ids("marca-vazia")]).toEqual([6, 2]);
    await escrever("fidelidade-premio", "  Uma ecobag   da loja ");
    await tocar("fidelidade-guardar");
    expect(gravou()).toEqual([{ ligada: true, compras: 8, premio: "Uma ecobag da loja" }]);
    expect(mockToast.success).toHaveBeenCalledWith("Cartão fidelidade ligado");
    expect(id("fidelidade-ligado").textContent).toBe("Ligado desde 31/12/2026");
    expect(texto()).toContain("Ninguém está perto do mimo ainda.");
  });

  test("o número fica entre 2 e 100, no toque e digitado", async () => {
    comecaDesligada();
    await montar();
    for (let i = 0; i < 6; i++) await act(async () => { id("compras-menos").click(); });
    expect(id("compras-numero").value).toBe("2");
    await escrever("compras-numero", "100"); expect(id("fidelidade-frase").textContent).toBe("Lívia · 98 de 100. Faltam 2 para o mimo.");
    await act(async () => { id("compras-mais").click(); }); expect(id("compras-numero").value).toBe("100");
    await escrever("compras-numero", "0");
    await act(async () => { id("compras-numero").focus(); id("compras-numero").blur(); });
    expect(id("compras-numero").value).toBe("2");
    expect(id("fidelidade-premio").getAttribute("maxlength")).toBe("120");
  });

  test("até 20 compras, uma bolinha por compra; de 21 em diante, só a frase", async () => {
    comecaDesligada();
    await montar();
    await escrever("compras-numero", "20"); expect(ids("marca-cheia") + ids("marca-vazia")).toBe(20);
    for (const n of ["21", "100"]) {
      await escrever("compras-numero", n);
      expect([ids("cartao-marcas"), ids("marca-cheia"), ids("marca-vazia")]).toEqual([0, 0, 0]);
      expect(id("fidelidade-frase").textContent).toContain(`de ${n}. Faltam 2 para o mimo.`);
    }
    await escrever("compras-numero", "6"); expect(ids("marca-cheia") + ids("marca-vazia")).toBe(6);
  });

  test("ligado: Guardar só com mudança; desligar pergunta antes e avisa da contagem", async () => {
    await montar();
    expect(id("fidelidade-guardar").getAttribute("aria-disabled")).toBe("true");
    await tocar("fidelidade-desligar");
    expect(texto()).toContain("O Caixa para de contar. Se você ligar outro dia, a contagem recomeça do zero.");
    expect(gravou()).toEqual([]);
    await tocar("fidelidade-desligar-nao"); expect(id("fidelidade-desligar-sim")).toBeNull();
    await tocar("fidelidade-desligar"); await tocar("fidelidade-desligar-sim");
    expect(gravou()).toEqual([{ ligada: false }]);
    expect(id("fidelidade-ligado")).toBeNull(); expect(id("fidelidade-lista")).toBeNull();
    // A regra antiga continua escrita, pronta para ligar de novo.
    expect(id("fidelidade-premio").value).toBe(REGRA.premio);
  });

  test("recusa do servidor aparece e o que foi escrito fica", async () => {
    await montar();
    mockServidor = () => erro(400, "Escreva o prêmio em até 120 letras.");
    await escrever("fidelidade-premio", "Outro prêmio"); await tocar("fidelidade-guardar");
    expect(id("fidelidade-erro").textContent).toBe("Escreva o prêmio em até 120 letras.");
    expect(id("fidelidade-premio").value).toBe("Outro prêmio");
  });

  test("a lista: primeiro quem completou, depois quem está perto", async () => {
    await montar();
    const t = id("fidelidade-lista").textContent;
    expect(t).toBe("Quem completouLívia Exemplo6 de 6CompletouQuem está pertoDavi Exemplo5 de 6Falta 1Rosa Exemplo4 de 6Faltam 2");
  });

  test("tocar no nome abre a ficha daquela pessoa, pelo link de Clientes", async () => {
    await montar();
    await tocar("na-lista-nome-c2");
    expect(mockAbrir.mock.calls).toEqual([["/clientes?cliente=c2"]]);
    expect(id("na-lista-nome-c2").getAttribute("aria-label")).toBe("Abrir a ficha de Davi Exemplo");
  });

  test("só Vendas: vê a regra e a lista, sem nada para editar", async () => {
    mockVisiveis = new Set(["vendas", MOD_FIDELIDADE]);
    await montar();
    // Sem Clientes não há ficha para abrir: o nome é só texto.
    expect(id("na-lista-nome-c1")).toBeNull(); expect(id("na-lista-c1").textContent).toContain("Lívia Exemplo");
    expect(texto()).toContain("A cada 6 compras"); expect(texto()).toContain(REGRA.premio); expect(id("fidelidade-lista")).not.toBeNull();
    for (const t of ["compras-numero", "fidelidade-premio", "fidelidade-guardar", "fidelidade-desligar"]) expect(id(t)).toBeNull();
  });

  test("só Configurações: edita, e a lista (que é de Vendas) nem é pedida", async () => {
    mockVisiveis = new Set(["configuracoes", MOD_FIDELIDADE]);
    await montar();
    expect(id("fidelidade-guardar")).not.toBeNull();
    expect(doCartao().map((c) => c.rota)).toEqual(["/companies/L1/fidelidade/regra"]);
  });

  test("não abriu: diz e deixa tentar de novo", async () => {
    mockServidor = () => erro(500);
    await montar();
    expect(texto()).toContain("Não deu para abrir o cartão agora.");
    mockServidor = (r: string) => (r === "/regra" ? { regra: REGRA } : LISTA);
    await tocar("fidelidade-de-novo");
    expect(id("fidelidade-guardar")).not.toBeNull();
  });
});

describe("a ficha", () => {
  const ficha = <CartaoNaFicha cliente="c1" nome="Lívia Exemplo" />;
  test("a mesma linha, com a última entrega quando houver", async () => {
    mockServidor = () => ({ ligada: true, customer_id: "c1", cartao: num(4), premio: REGRA.premio, ultima_entrega: { id: "e1", premio: "Uma caneca", entregue_em: "2026-12-30T02:30:00Z", entregue_por: { id: "u1", nome: null } } });
    await montar(ficha);
    expect(texto()).toBe("Lívia · 4 de 6. Faltam 2 para o mimo.Última entrega em 29/12/2026: Uma caneca.");
  });
  test("chave desligada, todas as lojas, ou sem Vendas e sem Caixa: nada e nenhuma chamada", async () => {
    const casos: (() => void)[] = [() => { mockSettings = {}; }, () => { mockSettings = { fidelidade: true }; mockAuth = { ...mockAuth, consolidatedView: true }; }, () => { mockAuth = { ...mockAuth, consolidatedView: false }; mockVisiveis = new Set(["clientes"]); }];
    for (const caso of casos) {
      caso(); await montar(ficha);
      expect(texto()).toBe(""); expect(doCartao()).toEqual([]);
      await act(async () => { root.unmount(); }); host.remove();
    }
    root = null;
  });
  test("cartão desligado na loja ou erro: nada aparece", async () => {
    mockServidor = () => ({ ligada: false, customer_id: "c1", cartao: null, premio: null, ultima_entrega: null });
    await montar(ficha); expect(texto()).toBe("");
    await act(async () => { root.unmount(); });
    mockServidor = () => erro(500);
    await montar(ficha); expect(texto()).toBe(""); expect(mockToast.error).not.toHaveBeenCalled();
  });
});
