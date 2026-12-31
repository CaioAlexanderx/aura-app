// A venda de ensaio (31/12/2026) não grava NADA: nem no servidor, nem no
// aparelho. O cliente da API aqui é o de verdade; só o `fetch` é falso, e
// qualquer coisa que não seja leitura derruba o teste. As telas são as reais.
import React from "react";
import fs from "fs";
import path from "path";
const { createRoot } = require("react-dom/client");
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const mockIrPara = jest.fn();
let mockTemVolta = true;
const mockRouter = { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => mockTemVolta };
jest.mock("expo-router", () => ({
  useRouter: () => mockRouter, router: mockRouter, usePathname: () => "/pdv/ensaio",
  Redirect: ({ href }: any) => { mockIrPara(href); return null; },
}));
jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
let mockAuth: any;
jest.mock("@/stores/auth", () => {
  const useAuthStore: any = (sel?: any) => (typeof sel === "function" ? sel(mockAuth) : mockAuth);
  useAuthStore.getState = () => mockAuth;
  useAuthStore.setState = jest.fn();
  useAuthStore.subscribe = () => () => {};
  return { useAuthStore };
});
jest.mock("@/components/CompanyPickerModal", () => ({ CompanyPickerModal: () => null, getRememberedCompanyId: () => null }));
const mockEscolher = jest.fn();
jest.mock("@/components/screens/estoque/item-form/GaleriaDeFotos", () => ({ escolherFoto: (cb: any) => mockEscolher(cb) }));
const mockCliente: [string, string][] = [];
jest.mock("@/services/api", () => {
  // Os serviços do app importam uns aos outros: o de verdade só é lido no uso.
  const real = () => jest.requireActual("@/services/api");
  const request = (url: string, op?: any) => { mockCliente.push([String(op?.method || "GET").toUpperCase(), url]); return real().request(url, op); };
  return new Proxy({}, { get: (_a, k) => (k === "request" ? request : k === "__esModule" ? true : real()[k as any]) });
});

import VendaDeEnsaioScreen from "@/app/(tabs)/pdv/ensaio";
import { FORMAS, MOD_ENSAIO, textosDoEnsaio, type FormaDoEnsaio } from "@/components/ensaio/regras";
import { MODULE_PLAN_MAP, PERM_TO_MODULES, computeVisibleModules } from "@/hooks/useVisibleModules";
import { request } from "@/services/api";

const act = (React as any).act || require("react-dom/test-utils").act;
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
jest.setTimeout(60000);

const FAIXA = "Venda de ensaio. Não entra nos seus números.";
const DONO = { is_owner: true, role: "owner", permissions: {} };
const LOJA = { id: "L1", name: "Loja Um", trade_name: "Loja Um", plan: "essencial", member_role: "owner", module_overrides: {}, segment: "moda" };
let permissoes: any = DONO;
let chamadas: [string, string][] = [];
const respostas = (u: string): any =>
  u.includes("/auth/my-permissions") ? permissoes
  : u.includes("/auth/me") ? { user: mockAuth.user, company: mockAuth.company }
  : u.includes("/pdv-settings") ? { settings: {} }
  : {};
const gravou = () => [...chamadas, ...mockCliente].filter(([m]) => !["GET", "HEAD", "OPTIONS"].includes(m));

let root: any = null, host: HTMLElement;
const espera = async (n = 6, ms = 10) => { for (let i = 0; i < n; i++) await act(async () => { await new Promise((r) => setTimeout(r, ms)); }); };
async function montar() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
  await act(async () => { root.render(<QueryClientProvider client={qc}><VendaDeEnsaioScreen /></QueryClientProvider>); });
  await espera();
}
const desmontar = async () => { if (root) await act(async () => { root.unmount(); }); root = null; host?.remove(); };
const id = (t: string) => document.querySelector(`[data-testid="${t}"]`) as HTMLElement | null;
const tocar = async (t: string) => { await act(async () => { id(t)!.click(); }); await espera(2); };
const texto = () => document.body.textContent || "";
/** A faixa existe, uma só, e fora do que rola. */
const faixaNoLugar = () => {
  expect(document.querySelectorAll('[data-testid="ensaio-faixa"]')).toHaveLength(1);
  expect(id("ensaio-faixa")!.textContent).toBe(FAIXA);
  for (let e = id("ensaio-faixa")!.parentElement; e && e !== id("venda-de-ensaio"); e = e.parentElement) expect(getComputedStyle(e).overflowY).not.toMatch(/auto|scroll/);
};
const tocarNaPeca = async (nome = "Blusa de exemplo") => {
  const alvo = [...document.querySelectorAll('[role="button"],[tabindex="0"]')].find((e) => (e.textContent || "").includes(nome) && !(e as HTMLElement).dataset.testid) as HTMLElement;
  await act(async () => { alvo.click(); }); await espera(2);
};
const vender = async (f: FormaDoEnsaio, nome?: string) => { await tocarNaPeca(nome); await tocar("ensaio-" + f); await tocar("ensaio-finalizar"); };
const largura = (w: number) => act(() => { (window as any).innerWidth = w; Object.defineProperty(document.documentElement, "clientWidth", { value: w, configurable: true }); window.dispatchEvent(new Event("resize")); });
const guardado = () => JSON.stringify([localStorage, sessionStorage].map((s) => Object.keys(s).sort().map((k) => [k, s.getItem(k)])));

const beacon = jest.fn(() => true);
beforeEach(() => {
  jest.clearAllMocks();
  localStorage.clear(); sessionStorage.clear();
  chamadas = []; mockCliente.length = 0; permissoes = DONO; mockTemVolta = true;
  (globalThis as any).fetch = jest.fn(async (u: any, op: any = {}) => {
    const url = String(u?.url || u); chamadas.push([String(op.method || u?.method || "GET").toUpperCase(), url]);
    const corpo = respostas(url);
    return { ok: true, status: 200, headers: { get: () => "application/json" }, json: async () => corpo, text: async () => JSON.stringify(corpo), clone() { return this; } };
  });
  Object.defineProperty(navigator, "sendBeacon", { value: beacon, configurable: true });
  mockAuth = {
    token: "t", isHydrated: true, user: { id: "u1", name: "Pessoa Teste" }, company: LOJA, availableCompanies: [LOJA], isDemo: false, isStaff: false, consolidatedView: false, companyCount: 1,
    refreshMe: jest.fn(() => request("/auth/me", { method: "POST" } as any)), switchCompany: jest.fn(), loadCompanies: jest.fn(async () => {}),
  };
});
afterEach(async () => { await desmontar(); });

describe.each([["celular", 390], ["computador", 1440]])("o ensaio inteiro, no %s", (_n, w) => {
  beforeEach(() => largura(w as number));
  test("peça, cada forma, concluir, ensaiar de novo e sair: nada é gravado", async () => {
    const xhr = jest.spyOn(XMLHttpRequest.prototype, "open");
    await montar();
    faixaNoLugar();
    for (const f of FORMAS) {
      expect(texto()).toContain("Toque na peça para começar.");
      expect(id("ensaio-formas")).toBeNull();
      expect(id("ensaio-finalizar")!.getAttribute("aria-disabled")).toBe("true");
      await tocarNaPeca();
      faixaNoLugar();
      expect(texto()).toContain("Agora escolha a forma de pagamento.");
      expect(id("ensaio-finalizar")!.getAttribute("aria-disabled")).toBe("true");
      expect(id("ensaio-total")!.textContent).toBe("R$ 59,90");
      await tocar("ensaio-" + f.chave);
      faixaNoLugar();
      expect(id("ensaio-" + f.chave)!.getAttribute("aria-checked")).toBe("true");
      expect(texto()).toContain("Tudo certo. Toque em Finalizar venda.");
      await tocar("ensaio-finalizar");
      faixaNoLugar();
      expect(id("ensaio-titulo")!.textContent).toBe("Venda de ensaio");
      expect(id("ensaio-concluido")!.textContent).toBe("Ensaio concluído.");
      expect(id("ensaio-linha")!.textContent).toBe(`Blusa de exemplovenda de ensaio · ${f.nome}R$ 59,90`);
      for (const t of ["Na venda de verdade, o caminho é o mesmo.", "Não gerou nota fiscal nem comprovante."]) expect(texto()).toContain(t);
      expect(id("ensaio-cadastrar")!.textContent).toBe("Cadastrar minha primeira peça");
      expect(id("ensaio-de-novo")!.textContent).toBe("Ensaiar de novo");
      await tocar("ensaio-de-novo");
      expect(id("ensaio-fim")).toBeNull();
      expect(id("ensaio-item")).toBeNull();
    }
    await tocar("ensaio-sair");
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
    await desmontar();
    await espera(3, 400);
    // O vigia está mesmo olhando: as leituras da porta passaram por ele.
    expect(chamadas.length).toBeGreaterThan(0);
    expect(gravou()).toEqual([]);
    expect(beacon).not.toHaveBeenCalled();
    expect(xhr).not.toHaveBeenCalled();
    xhr.mockRestore();
  });
});

test("o vigia pega uma gravação", async () => {
  for (const method of ["POST", "PUT", "PATCH", "DELETE"]) await request("/companies/L1/x", { method } as any).catch(() => {});
  expect(gravou().map(([m]) => m).sort()).toEqual(["DELETE", "DELETE", "PATCH", "PATCH", "POST", "POST", "PUT", "PUT"]);
});

test("o que está guardado no aparelho fica idêntico, com venda em andamento", async () => {
  const em = Date.now();
  localStorage.setItem("aura:caixa:venda:L1:u1", JSON.stringify({ v: 2, empresa: "L1", usuario: "u1", em, dados: { cart: [{ productId: "p1", name: "Peça", qty: 2, price: 10 }], payment: "pix" } }));
  localStorage.setItem("aura:caixa-de-uma-mao", "1");
  localStorage.setItem("aura.estreia.completo.u1.L1", "1");
  localStorage.setItem("aura.estreia.passou.L1", "1");
  sessionStorage.setItem("aura:algo", "x");
  const antes = guardado();
  const escreve = ["setItem", "removeItem", "clear"].map((m) => jest.spyOn(Storage.prototype, m as any));
  largura(390);
  await montar();
  for (const f of FORMAS) { await vender(f.chave); await tocar("ensaio-de-novo"); }
  await tocarNaPeca();
  await espera(4, 400);
  await tocar("ensaio-sair");
  await desmontar();
  escreve.forEach((e) => { expect(e).not.toHaveBeenCalled(); e.mockRestore(); });
  expect(guardado()).toBe(antes);
});

test("sair no meio e voltar começa do zero, sem perguntar", async () => {
  const pergunta = jest.spyOn(window, "confirm");
  await montar();
  await tocarNaPeca(); await tocar("ensaio-pix");
  await desmontar();
  await montar();
  expect(id("ensaio-item")).toBeNull();
  expect(texto()).toContain("Toque na peça para começar.");
  expect(pergunta).not.toHaveBeenCalled();
});

test("aberta direto pelo endereço, sair leva ao Painel; sem o Painel, ao Caixa", async () => {
  mockTemVolta = false;
  await montar(); await tocar("ensaio-sair");
  expect(mockRouter.replace).toHaveBeenLastCalledWith("/");
  await desmontar();
  permissoes = { is_owner: false, role: "member", permissions: { pdv: true, painel: false } };
  await montar(); await tocar("ensaio-sair");
  expect(mockRouter.replace).toHaveBeenLastCalledWith("/pdv");
});

test("fora da frente de moda: produto", async () => {
  mockAuth.company = { ...LOJA, segment: "otica", vertical_active: "otica" };
  await montar();
  expect(texto()).toContain("Toque no produto para começar.");
  await vender("dinheiro", "Produto de exemplo");
  expect(id("ensaio-linha")!.textContent).toBe("Produto de exemplovenda de ensaio · DinheiroR$ 59,90");
  expect(id("ensaio-cadastrar")!.textContent).toBe("Cadastrar meu primeiro produto");
  expect(texto()).not.toMatch(/peça|Blusa/);
  expect(JSON.stringify(textosDoEnsaio(false))).not.toMatch(/peça|blusa/i);
});

describe("cadastrar", () => {
  test("abre a câmera e o cadastro, como no Painel de estreia", async () => {
    await montar(); await vender("pix"); await tocar("ensaio-cadastrar");
    expect(mockEscolher).toHaveBeenCalledTimes(1);
    expect(mockRouter.push).toHaveBeenCalledWith("/estoque?novo=produto&depois=pdv");
    expect(gravou()).toEqual([]);
  });
  test.each([
    ["sem o Estoque", { pdv: true, estoque: false }],
    ["Estoque só para consultar", { pdv: true, estoque: true, estoque_consulta: true }],
  ])("%s: não tem o botão", async (_n, permissions) => {
    permissoes = { is_owner: false, role: "member", permissions };
    mockAuth.company = { ...LOJA, member_role: "member" };
    await montar(); await vender("credito");
    expect(id("ensaio-cadastrar")).toBeNull();
    expect(id("ensaio-de-novo")).toBeTruthy();
  });
});

describe("quem abre", () => {
  test("não refaz o /auth/me: ele é um POST e regrava um dado no aparelho", async () => {
    await montar();
    expect(id("venda-de-ensaio")).toBeTruthy();
    expect(mockAuth.refreshMe).not.toHaveBeenCalled();
  });
  test("sem o Caixa, volta", async () => {
    permissoes = { is_owner: false, role: "member", permissions: { estoque: true, pdv: false } };
    await montar();
    expect(mockIrPara).toHaveBeenCalledWith("/");
    expect(id("venda-de-ensaio")).toBeNull();
  });
  test("em Todas as lojas, pede uma loja", async () => {
    const L2 = { ...LOJA, id: "L2", name: "Loja Dois", trade_name: "Loja Dois" };
    mockAuth = { ...mockAuth, consolidatedView: true, companyCount: 2, availableCompanies: [LOJA, L2] };
    await montar();
    expect(texto()).toContain("Escolha uma loja");
    expect(id("venda-de-ensaio")).toBeNull();
    expect(gravou()).toEqual([]);
  });
  test("o módulo acompanha o Caixa, com chave própria", () => {
    expect(MODULE_PLAN_MAP[MOD_ENSAIO]).toBe("essencial");
    expect(Object.keys(PERM_TO_MODULES).filter((k) => PERM_TO_MODULES[k].includes(MOD_ENSAIO))).toEqual(["pdv"]);
    const ve = (ovs: any, perm: any) => computeVisibleModules("essencial", ovs, perm).has(MOD_ENSAIO);
    expect(ve({}, null)).toBe(true);
    expect(ve({}, { is_owner: false, permissions: { pdv: true } })).toBe(true);
    expect(ve({}, { is_owner: false, permissions: { pdv: false, vendas: true, estoque: true } })).toBe(false);
    expect(ve({ pdv: false }, null)).toBe(false);
  });
  test("sem item no menu", () => {
    const menu = fs.readFileSync(path.join(__dirname, "../app/(tabs)/_layout.tsx"), "utf8");
    expect(menu).not.toContain(MOD_ENSAIO);
    expect(menu).not.toContain("/pdv/ensaio");
  });
});

// ── O que a tela não pode puxar ─────────────────────────────
describe("importações", () => {
  const RAIZ = path.join(__dirname, "..");
  const PROIBIDO = [
    /^hooks\/(usePdvState|useCart|useCaixa|useChaveDaVenda|useSales|useTransactionSale|useVendaNoLugarNoCaixa|useParaConferir)\.ts/,
    /^app\/\(tabs\)\/pdv\.tsx/,
    /^lib\/offline\//,
    /^components\/screens\/pdv\/(vendaSemInternet|CartPanel|SaleComplete|PdvModals|VenderSemCadastro)/,
    /^utils\/(vendaRecuperada|vendaNoLugar|filaComAceite)/,
    /^services\/(pdvApi|salesApi|caixaApi|creditApi|nfceApi|emissaoDaNfce|temposDaVenda|trocaApi|valePresenteApi|vendasRecentesApi|comandaApi|semCadastroApi)/,
  ];
  // A base de todas as telas: a loja aberta e o cliente da API puxam todos os serviços do app.
  const BASE = ["stores/auth.ts", "services/api.ts"];
  const arquivo = (b: string) => ["", ".ts", ".tsx", "/index.ts", "/index.tsx"].map((x) => b + x).find((f) => fs.existsSync(f) && fs.statSync(f).isFile());
  const puxa = (f: string): string[] =>
    [...fs.readFileSync(f, "utf8").matchAll(/(?:^|\n)\s*(?:import|export)\s+(?!type\b)[^;]*?from\s+["']([^"']+)["']|(?:import|require)\(["']([^"']+)["']\)/g)]
      .map((m) => m[1] || m[2]).map((i) => (i.startsWith("@/") ? path.join(RAIZ, i.slice(2)) : i.startsWith(".") ? path.join(path.dirname(f), i) : null))
      .map((b) => b && arquivo(b)).filter((x): x is string => !!x && /\.tsx?$/.test(x));
  const alcanca = (inicio: string) => {
    const vistos = new Set<string>(); const fila = [path.join(RAIZ, inicio)];
    while (fila.length) {
      const f = fila.pop()!; const rel = path.relative(RAIZ, f);
      if (vistos.has(rel)) continue;
      vistos.add(rel);
      if (!BASE.includes(rel)) fila.push(...puxa(f));
    }
    return [...vistos];
  };
  const proibidos = (l: string[]) => l.filter((f) => PROIBIDO.some((p) => p.test(f)));

  test("nem direto, nem por dentro de outra peça", () => {
    const tudo = alcanca("app/(tabs)/pdv/ensaio.tsx");
    expect(tudo).toEqual(expect.arrayContaining(["components/ensaio/TelaDoEnsaio.tsx", "components/ensaio/CarrinhoDoEnsaio.tsx", "components/ensaio/FimDoEnsaio.tsx", "components/screens/pdv/ProductGrid.tsx"]));
    expect(proibidos(tudo)).toEqual([]);
  });
  test("o vigia reconhece o Caixa de verdade", () => {
    const caixa = proibidos(alcanca("app/(tabs)/pdv.tsx"));
    expect(caixa).toEqual(expect.arrayContaining(["hooks/usePdvState.ts", "hooks/useCart.ts", "app/(tabs)/pdv.tsx", "components/screens/pdv/CartPanel.tsx"]));
    expect(caixa.some((f) => f.startsWith("lib/offline/"))).toBe(true);
  });
  test("os arquivos do ensaio não falam com serviço nem com o armazenamento", () => {
    const pasta = path.join(RAIZ, "components/ensaio");
    for (const f of [...fs.readdirSync(pasta).map((n) => path.join(pasta, n)), path.join(RAIZ, "app/(tabs)/pdv/ensaio.tsx")]) {
      expect(fs.readFileSync(f, "utf8")).not.toMatch(/@\/services\/|localStorage|sessionStorage|AsyncStorage|\bfetch\(|useMutation/);
    }
  });
});
