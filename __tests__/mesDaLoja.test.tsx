// O mês da loja (30/12/2026): contas, artes sem valor em reais, a tela, a rota
// e o módulo. O desenho da arte é falso aqui (jsdom não tem canvas). O aviso do
// Painel fica em painelVidroFila.test.tsx.
import React from "react";
const { createRoot } = require("react-dom/client");
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const mockIrPara = jest.fn();
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true }),
  Redirect: ({ href }: any) => { mockIrPara(href); return null; },
}));
let mockAuth: any;
jest.mock("@/stores/auth", () => {
  const useAuthStore: any = (sel?: any) => (typeof sel === "function" ? sel(mockAuth) : mockAuth);
  useAuthStore.getState = () => mockAuth;
  return { useAuthStore };
});
let mockMes: any;
const mockUrls: string[] = [];
jest.mock("@/services/api", () => ({ request: jest.fn(async (u: string) => {
  mockUrls.push(u);
  if (u.includes("/mes-da-loja")) { if (mockMes instanceof Error) throw mockMes; return mockMes; }
  return { exists: true, is_published: true, slug: "loja-um" };
}) }));
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn(), warning: jest.fn() } }));
jest.mock("@/services/companiesApi", () => ({ companiesApi: { getProfile: jest.fn(async () => ({ trade_name: "Loja Um", plan: "negocio", logo_url: null })) } }));
const mockDesenhar = jest.fn(async (..._a: any[]): Promise<any> => ({ arquivo: new Blob(["x"], { type: "image/png" }), nomeDoArquivo: "a.png", largura: 1080, altura: 1920, fotoFalhou: false }));
jest.mock("@/utils/arte/desenhar", () => ({ desenharArte: (...a: any[]) => mockDesenhar(...a) }));
const mockPostar = jest.fn(async (..._a: any[]) => "baixou");
jest.mock("@/utils/arte/postar", () => ({ postarArte: (...a: any[]) => mockPostar(...a), baixarArte: jest.fn() }));
let mockVisiveis = new Set<string>();
jest.mock("@/hooks/useVisibleModules", () => ({ ...jest.requireActual("@/hooks/useVisibleModules"), useVisibleModules: () => mockVisiveis, useVisibleModulesProntos: () => true }));
jest.mock("@/components/CompanyPickerModal", () => ({ CompanyPickerModal: () => null, getRememberedCompanyId: () => null }));

import MesDaLojaScreen from "@/app/(tabs)/mes-da-loja";
import { TelaMesDaLoja } from "@/components/mes-da-loja/TelaMesDaLoja";
import { MOD_MES_DA_LOJA, arteDaHora, artesDoMes, barrasDaHora, fraseDaHoraCheia, mesAnterior, metaDoMes, naJanelaDoPainel, semReais } from "@/components/mes-da-loja/regras";
import { ARTES_DE_MARCO } from "@/components/marcos/arteDoMarco";
import { MODULE_PLAN_MAP, PERM_TO_MODULES, computeVisibleModules } from "@/hooks/useVisibleModules";
import { comporArte, type Medir } from "@/utils/arte/compor";
import { guardarPreferencias, lerPreferencias } from "@/utils/arte/preferencias";
import { coresDaArte } from "@/utils/arte/cores";
import type { MesDaLoja } from "@/services/mesDaLojaApi";

const act = (React as any).act || require("react-dom/test-utils").act;
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
const NOMES = ["Vestido midi linho", "Blusa R$ 59,90 canelada", "Saia plissada", "Calça 189,90", "Bolsa pequena"];
const MES: MesDaLoja = {
  mes: "2027-01", mostrar: true, vendas: 212,
  hora_cheia: { hora: 10, por_hora: [{ hora: 9, vendas: 10 }, { hora: 10, vendas: 40 }, { hora: 12, vendas: 20 }] },
  novidade: { product_id: "p1", nome: "Vestido midi linho", imagem: null },
  mais_vendidas: NOMES.map((nome, i) => ({ product_id: "p" + i, nome })),
};
const erro = (status: number) => Object.assign(new Error("x"), { status });

let root: any, host: HTMLElement;
const espera = async () => { for (let i = 0; i < 6; i++) await act(async () => { await new Promise((r) => setTimeout(r, 50)); }); };
async function montar(el: any = <TelaMesDaLoja />) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
  await act(async () => { root.render(<QueryClientProvider client={qc}>{el}</QueryClientProvider>); });
  await espera();
}
const id = (t: string) => document.querySelector(`[data-testid="${t}"]`) as HTMLElement | null;
const tocar = async (t: string) => { await act(async () => { id(t)!.click(); }); await espera(); };
const texto = () => document.body.textContent || "";
const largura = (w: number) => act(() => { (window as any).innerWidth = w; Object.defineProperty(document.documentElement, "clientWidth", { value: w, configurable: true }); window.dispatchEvent(new Event("resize")); });

beforeEach(() => {
  jest.useFakeTimers({ now: new Date("2027-02-01T12:00:00Z"), doNotFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "setImmediate", "clearImmediate", "nextTick", "queueMicrotask", "performance", "requestAnimationFrame", "cancelAnimationFrame"] as any });
  localStorage.clear(); mockUrls.length = 0; mockDesenhar.mockClear(); mockPostar.mockClear(); mockIrPara.mockClear();
  mockMes = MES; mockVisiveis = new Set(["painel", MOD_MES_DA_LOJA]);
  (URL as any).createObjectURL = () => "blob:x"; (URL as any).revokeObjectURL = () => {};
  mockAuth = { token: "t", refreshMe: jest.fn(async () => {}), user: { id: "u1" }, company: { id: "L1", trade_name: "Loja Um", plan: "essencial" }, availableCompanies: [], isDemo: false, consolidatedView: false, switchCompany: jest.fn() };
});
afterEach(async () => { if (root) await act(async () => { root.unmount(); }); root = null; host?.remove(); jest.useRealTimers(); });

describe("contas", () => {
  test("o mês anterior e a janela dos sete dias", () => {
    expect([mesAnterior("2027-01-03"), mesAnterior("2027-02-01"), mesAnterior("2027-12-07")]).toEqual(["2026-12", "2027-01", "2027-11"]);
    expect(["2027-02-01", "2027-02-07", "2027-02-08", "2027-02-28"].map(naJanelaDoPainel)).toEqual([true, true, false, false]);
    expect(metaDoMes("2027-02-01", "Ateliê Marê")).toBe("Seg, 1º de fev · Ateliê Marê");
    expect(metaDoMes("2027-02-05", "")).toBe("Sex, 5 de fev");
  });

  test("dinheiro no nome do produto sai; medida e número do modelo ficam", () => {
    expect(NOMES.map(semReais)).toEqual(["Vestido midi linho", "Blusa canelada", "Saia plissada", "Calça", "Bolsa pequena"]);
    expect(["Camisa - R$59", "Kit 1.299,00", "Caneca 20 reais", "R$ 10"].map(semReais)).toEqual(["Camisa", "Kit", "Caneca", ""]);
    // Preço com ponto, entre parênteses, com "reais" depois ou com o cifrão solto.
    for (const n of ["Blusa 59.90", "Blusa 1.259.90", "Blusa (59.90)", "Blusa 59,90 reais", "Blusa R $ 59.90", "Blusa $59", "59.90 Blusa", "Blusa 59 reais"]) expect(semReais(n)).toBe("Blusa");
    for (const n of ["Toalha 1.40 m", "Lençol 1,38 x 1,88", "Lençol 1.38x1.88 m", "Tinta 3.60L", "Fita 12.50 metros", "Algodão 99.90%", "Cabo 2.50mm", "Caderno 1.299", "Toalha 1,40 m", "Tênis 39", "Suco 1,50L", "Calça 501"]) expect(semReais(n)).toBe(n);
  });

  test("as barras vão da primeira à última hora, com a vazia no lugar dela", () => {
    expect(barrasDaHora(MES).map((b) => [b.hora, b.altura, b.cheia, b.rotulo])).toEqual([[9, 0.25, false, "9h"], [10, 1, true, "10h"], [11, 0, false, "11h"], [12, 0.5, false, "12h"]]);
    const dia = Array.from({ length: 24 }, (_, hora) => ({ hora, vendas: hora === 21 ? 9 : 1 }));
    const b = barrasDaHora({ ...MES, hora_cheia: { hora: 21, por_hora: dia } });
    expect(b).toHaveLength(24);
    expect(b[21].rotulo).toBe("21h");
    expect(b.filter((x) => x.rotulo).length).toBeLessThanOrEqual(7);
    expect(fraseDaHoraCheia({ ...MES, hora_cheia: { hora: 23, por_hora: dia } })).toBe("das 23h à 0h");
  });
});

describe("a arte nunca mostra reais", () => {
  const medir: Medir = (txt, f, esp = 0) => [...txt].length * (f.px * 0.5 + esp);
  const loja = { id: "L1", nome: "Loja Um", contato: "loja.getaura.com.br/loja-um" };
  const DINHEIRO = /R\$|reais|\d,\d{2}/i;
  const escrito = (arte: any, formato: any) => comporArte({ ...arte, loja }, formato, coresDaArte(null), { foto: false, logo: 0 }, medir)
    .pecas.flatMap((p) => (p.t === "texto" ? [p.txt] : [])).join(" ");

  test("nas artes do mês e em todas as de marco, nos dois formatos", () => {
    const todas = [...artesDoMes(MES), arteDaHora(MES), ...Object.values(ARTES_DE_MARCO)];
    expect(todas).toHaveLength(3 + 1 + 5);
    for (const a of todas) for (const f of ["stories", "quadrada"]) {
      expect(escrito(a, f)).toContain("feito na Aura");
      expect(escrito(a, f)).not.toMatch(DINHEIRO);
    }
  });
  test("o teste enxerga: com o nome sem limpar, a arte teria o valor", () => {
    expect(escrito({ tipo: "lista", titulo: "x", itens: NOMES }, "quadrada")).toMatch(DINHEIRO);
  });
  test("a frase \"A arte nunca mostra valores em reais.\" não vai para a arte", () => {
    expect(JSON.stringify([...artesDoMes(MES), ...Object.values(ARTES_DE_MARCO)])).not.toContain("nunca mostra");
  });
});

describe("a tela", () => {
  test("os textos do mockup, e a pergunta é pelo mês que fechou", async () => {
    await montar();
    expect(mockUrls.filter((u) => u.includes("mes-da-loja"))).toEqual(["/companies/L1/mes-da-loja?mes=2027-01"]);
    for (const x of ["Seg, 1º de fev · Loja Um", "Seu janeiro.", "Hora mais cheia", "das 10h às 11h", "Ver a arte", "Novidade mais vendida", "Vestido midi linho", "Os 5 mais vendidos", "Para postar", "Postar"]) expect(texto()).toContain(x);
    expect(texto()).not.toMatch(/R\$|59,90|189,90/);
    const artes = mockDesenhar.mock.calls.map((c) => c[0]);
    expect(artes.map((a: any) => a.titulo || a.frase).sort()).toEqual(["212 vendas em janeiro", "A gente agradece", "Os 5 mais vendidos de janeiro"]);
    expect(artes.every((a: any) => a.loja.nome === "Loja Um")).toBe(true);
  });

  test("serve a qualquer loja: sem cabide, sem \"peça\" e sem \"as mais vendidas\"", async () => {
    await montar();
    expect(id("mes-cabide")).toBeNull();
    expect(id("mes-caixa")).toBeTruthy();
    expect(texto()).toContain("Os 5 mais vendidos");
    await tocar("mes-postar");
    expect(texto()).not.toMatch(/peça|mais vendidas de/i);
    expect(mockDesenhar.mock.calls.some((c: any) => c[0].titulo === "Os 5 mais vendidos de janeiro")).toBe(true);
  });

  test("Postar abre a folha com a lista; as outras entram no lugar dela; Ver a arte abre a da hora", async () => {
    await montar();
    await tocar("mes-postar");
    expect(id("folha-da-arte")!.textContent).toContain("A arte nunca mostra valores em reais.");
    expect(id("folha-da-arte")!.textContent).toContain("Outras artes do mês");
    await tocar("arte-outra-1");
    await tocar("arte-postar");
    expect(mockPostar).toHaveBeenCalledTimes(1);
    expect(mockDesenhar.mock.calls.some((c: any) => c[1] === "stories" && c[0].frase === "212 vendas em janeiro")).toBe(true);
    expect(id("arte-legenda")).toBeNull();
    await tocar("arte-fechar");
    await tocar("mes-guardar");
    expect(mockDesenhar.mock.calls.some((c: any) => c[0].frase === "Das 10h às 11h" && c[0].apoio === "A hora mais cheia de janeiro.")).toBe(true);
  });

  test("preço escrito no nome da novidade não aparece na tela; só preço, sem o cartão", async () => {
    mockMes = { ...MES, novidade: { product_id: "p1", nome: "Caneca 59.90", imagem: null } };
    await montar();
    expect(id("mes-novidade")!.textContent).toBe("Novidade mais vendidaCaneca");
    await act(async () => { root.unmount(); }); host.remove();
    mockMes = { ...MES, novidade: { product_id: "p1", nome: "R$ 59,90", imagem: null } };
    await montar();
    expect(id("mes-novidade")).toBeNull();
  });

  test("no demo não há mês: volta para o Painel, sem perguntar", async () => {
    mockAuth = { ...mockAuth, isDemo: true };
    await montar();
    expect(mockIrPara).toHaveBeenCalledWith("/");
    expect(mockUrls.filter((u) => u.includes("mes-da-loja"))).toEqual([]);
  });

  test("com duas lojas, a arte do mês assina sempre a loja do mês, na folha, nas outras artes e nas miniaturas", async () => {
    mockAuth = { ...mockAuth, availableCompanies: [{ id: "L1", trade_name: "Loja Um" }, { id: "L2", trade_name: "Loja Dois" }] };
    // Numa arte de produto da mesma loja, a pessoa tinha escrito outro nome.
    guardarPreferencias("L1", { assina: "Loja Dois", contato: "outro endereço" });
    await montar();
    await tocar("mes-postar");
    expect(id("folha-da-arte")!.textContent).toContain("Assina como Loja Um");
    expect(id("folha-da-arte")!.textContent).not.toContain("Loja Dois");
    for (const x of ["arte-trocar", "arte-loja-L1", "arte-loja-L2", "arte-assina", "arte-contato"]) expect(id(x)).toBeNull();
    await tocar("arte-outra-1");
    await tocar("arte-formato-quadrada");
    await tocar("arte-postar");
    expect(id("arte-trocar")).toBeNull();
    await tocar("arte-fechar");
    await tocar("mes-guardar");
    expect(id("arte-trocar")).toBeNull();
    const lojas = mockDesenhar.mock.calls.map((c) => c[0].loja);
    expect(lojas.length).toBeGreaterThan(8);
    expect(lojas.every((l: any) => l.id === "L1" && l.nome === "Loja Um")).toBe(true);
    // O que a pessoa escolheu para as artes de produto continua lá.
    expect(lerPreferencias("L1").assina).toBe("Loja Dois");
  });

  test("no celular, o carrossel com um ponto por cartão", async () => {
    const antes = (window as any).innerWidth;
    await largura(390);
    await montar();
    expect(id("mes-cartoes")).toBeTruthy();
    expect(id("mes-cartoes")!.querySelectorAll('[data-testid="mes-hora"],[data-testid="mes-novidade"],[data-testid="mes-lista"]')).toHaveLength(3);
    await largura(antes);
  });

  test("sem hora, sem novidade e com poucos nomes: sobram as artes que têm o que dizer", async () => {
    mockMes = { ...MES, vendas: 10, hora_cheia: null, novidade: null, mais_vendidas: MES.mais_vendidas.slice(0, 2) };
    await montar();
    for (const t of ["mes-hora", "mes-novidade", "mes-lista", "mes-arte-1"]) expect(id(t)).toBeNull();
    expect(id("mes-arte-0")).toBeTruthy();
    expect(mockDesenhar.mock.calls.map((c: any) => c[0].frase).sort()).toEqual(["A gente agradece"]);
    await tocar("mes-postar");
    expect(id("folha-da-arte")!.textContent).toContain("A gente agradece");
    expect(id("folha-da-arte")!.textContent).not.toContain("Outras artes do mês");
  });

  test("o número de vendas só vira arte a partir de 50", async () => {
    const titulos = (vendas: number, m = MES) => artesDoMes({ ...m, vendas }).map((a: any) => a.titulo || a.frase);
    expect(titulos(49)).toEqual(["Os 5 mais vendidos de janeiro", "A gente agradece"]);
    expect(titulos(50)).toEqual(["Os 5 mais vendidos de janeiro", "50 vendas em janeiro", "A gente agradece"]);
    expect(titulos(49, { ...MES, mais_vendidas: [] })).toEqual(["A gente agradece"]);
    expect(titulos(50, { ...MES, mais_vendidas: [] })).toEqual(["50 vendas em janeiro", "A gente agradece"]);
    mockMes = { ...MES, vendas: 49 };
    await montar();
    expect(id("mes-arte-1")).toBeTruthy();
    expect(id("mes-arte-2")).toBeNull();
    await tocar("mes-postar");
    expect(id("folha-da-arte")!.textContent).toContain("Os 5 mais vendidos de janeiro");
    expect(mockDesenhar.mock.calls.some((c: any) => /\d vendas/.test(c[0].frase || ""))).toBe(false);
  });

  test.each([["menos de dez vendas", { mes: "2027-01", mostrar: false }], ["servidor antigo", erro(404)], ["sem permissão", erro(403)]])("%s: volta para o Painel", async (_n, resposta) => {
    mockMes = resposta;
    await montar();
    expect(mockIrPara).toHaveBeenCalledWith("/");
    expect(texto()).toBe("");
  });

  test("falhou: diz e deixa tentar de novo", async () => {
    mockMes = erro(500);
    await montar();
    expect(texto()).toContain("Não deu para abrir o mês. Tente de novo.");
    mockMes = MES;
    await tocar("mes-de-novo");
    expect(texto()).toContain("Seu janeiro.");
  });
});

describe("a rota e o módulo", () => {
  test("relê o plano ao abrir; sem o módulo, volta para o Painel e não pergunta", async () => {
    mockVisiveis = new Set(["pdv"]);
    await montar(<MesDaLojaScreen />);
    expect(mockAuth.refreshMe).toHaveBeenCalled();
    expect(mockIrPara).toHaveBeenCalledWith("/");
    expect(mockUrls).toEqual([]);
  });
  test("em \"Todas as lojas\" pede para escolher uma e não pergunta", async () => {
    mockAuth = { ...mockAuth, consolidatedView: true };
    await montar(<MesDaLojaScreen />);
    expect(texto()).toContain("O mês é de uma loja por vez.");
    expect(mockUrls).toEqual([]);
  });
  test("com uma loja, abre", async () => {
    await montar(<MesDaLojaScreen />);
    expect(texto()).toContain("Seu janeiro.");
  });
  test("chave própria, em todos os planos, e segue a permissão do Painel", () => {
    expect(MODULE_PLAN_MAP[MOD_MES_DA_LOJA]).toBe("essencial");
    expect(PERM_TO_MODULES.painel).toContain(MOD_MES_DA_LOJA);
    expect(computeVisibleModules("essencial", {}, null).has(MOD_MES_DA_LOJA)).toBe(true);
    expect(computeVisibleModules("essencial", {}, { is_owner: false, permissions: { painel: false, pdv: true } }).has(MOD_MES_DA_LOJA)).toBe(false);
    expect(computeVisibleModules("essencial", {}, { is_owner: false, permissions: { painel: true } }).has(MOD_MES_DA_LOJA)).toBe(true);
    expect(computeVisibleModules("essencial", { painel: false }, null).has(MOD_MES_DA_LOJA)).toBe(false);
  });
});
