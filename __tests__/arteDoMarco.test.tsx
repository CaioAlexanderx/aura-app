// "Ver a arte" no cartão do marco (30/12/2026): abre a folha com a arte daquele
// marco, e o marco só fica guardado se a pessoa ficou com a arte. O desenho é
// falso aqui (jsdom não tem canvas).
import React from "react";
const { createRoot } = require("react-dom/client");
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

jest.mock("expo-router", () => ({ useRouter: () => ({ push: jest.fn() }), router: { push: jest.fn() } }));
let mockAuth: any;
jest.mock("@/stores/auth", () => {
  const useAuthStore: any = (sel?: any) => (typeof sel === "function" ? sel(mockAuth) : mockAuth);
  useAuthStore.getState = () => mockAuth;
  return { useAuthStore };
});
let mockMarco: any;
const mockGravou: any[] = [];
jest.mock("@/services/api", () => ({ request: jest.fn(async (u: string, o?: any) => {
  if (o?.method) { mockGravou.push([o.method, u, o.body]); return { visto: true }; }
  return u.endsWith("/marcos") ? mockMarco : { exists: true, is_published: true, slug: "loja-um" };
}) }));
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn(), warning: jest.fn() } }));
jest.mock("@/services/companiesApi", () => ({ companiesApi: { getProfile: jest.fn(async () => ({ trade_name: "Loja Um", plan: "negocio", logo_url: null })) } }));
const mockDesenhar = jest.fn(async (..._a: any[]): Promise<any> => ({ arquivo: new Blob(["x"], { type: "image/png" }), nomeDoArquivo: "a.png", largura: 1080, altura: 1920, fotoFalhou: false }));
jest.mock("@/utils/arte/desenhar", () => ({ desenharArte: (...a: any[]) => mockDesenhar(...a) }));
let mockResultado = "compartilhou";
jest.mock("@/utils/arte/postar", () => ({ postarArte: async () => mockResultado, baixarArte: jest.fn() }));

import { MarcoNoPainel } from "@/components/marcos/MarcoNoPainel";
import { arteDoMarco } from "@/components/marcos/arteDoMarco";
import { useArteDoMarco } from "@/stores/arteDoMarco";
import { guardarPreferencias } from "@/utils/arte/preferencias";

const act = (React as any).act || require("react-dom/test-utils").act;
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
const PRIMEIRA = { mostrar: "primeira_venda", dados: { sale_id: "v1", origem: "caixa", valor: 129, forma: "pix", em: "2027-01-04T13:42:10Z", sem_hora: false }, ligados: true, pode_mudar: true };
const TERCEIRO = { mostrar: "terceiro_dia", dados: { mais_vendida: null, hora_cheia: 10, resumo_semanal: false }, ligados: true, pode_mudar: true };

let root: any, host: HTMLElement;
const espera = async () => { for (let i = 0; i < 8; i++) await act(async () => { await new Promise((r) => setTimeout(r, 50)); }); };
const tela = (p: any = {}) => (
  <MarcoNoPainel ligado celular loja="Loja Um" hoje="2027-01-04" vendeuHoje agora={new Date("2027-01-04T13:43:00Z")} escreveValor={(x) => x}
    visiveis={new Set(["painel", "estoque"])} semMexerNoEstoque={false} onAbrir={() => {}} {...p} />
);
const qc = () => new QueryClient({ defaultOptions: { queries: { retry: false } } });
let cache: QueryClient;
const pintar = (p?: any) => act(async () => { root.render(<QueryClientProvider client={cache}>{tela(p)}</QueryClientProvider>); });
async function abrirArte(marco: any) {
  mockMarco = marco; cache = qc();
  host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
  await pintar(); await espera();
  await tocar("marco-guardar");
}
const id = (t: string) => document.querySelector(`[data-testid="${t}"]`) as HTMLElement | null;
const tocar = async (t: string) => { await act(async () => { id(t)!.click(); }); await espera(); };
const guardou = () => mockGravou.filter((g) => g[2]?.guardar);

beforeEach(() => {
  localStorage.clear(); mockGravou.length = 0; mockDesenhar.mockClear(); mockResultado = "compartilhou";
  (URL as any).createObjectURL = () => "blob:x"; (URL as any).revokeObjectURL = () => {};
  mockAuth = { user: { id: "u1" }, company: { id: "L1", trade_name: "Loja Um", plan: "negocio", billing_status: "active" }, availableCompanies: [], isDemo: false, isStaff: false, trialActive: false, consolidatedView: false };
});
afterEach(async () => { await act(async () => { root?.unmount(); }); root = null; host?.remove(); });

test.each([
  ["primeira_venda", PRIMEIRA, "Primeira venda na Aura."],
  ["terceiro_dia", TERCEIRO, "Terceiro dia de vendas na Aura."],
])("%s: a folha abre com a arte dele, assinada pela loja e sem valor", async (_m, marco, frase) => {
  await abrirArte(marco);
  expect(id("folha-da-arte")!.textContent).toContain("Marco da loja");
  expect(id("folha-da-arte")!.textContent).toContain(frase);
  const arte = mockDesenhar.mock.calls[mockDesenhar.mock.calls.length - 1][0];
  expect(arte).toMatchObject({ tipo: "frase", frase, loja: { id: "L1", nome: "Loja Um" } });
  expect(JSON.stringify(arte)).not.toMatch(/129|R\$/);
  expect(id("arte-legenda")).toBeNull();
});

test("postou e fechou: o marco fica guardado e o cartão sai", async () => {
  await abrirArte(TERCEIRO);
  await tocar("arte-postar");
  expect(guardou()).toEqual([]);
  await tocar("arte-fechar");
  expect(guardou()).toEqual([["POST", "/companies/L1/marcos/terceiro_dia/visto", { guardar: true }]]);
  expect(id("folha-da-arte")).toBeNull();
  expect(id("painel-marco")).toBeNull();
});

test("baixar também conta; desistir de compartilhar ou só fechar, não", async () => {
  await abrirArte(PRIMEIRA);
  mockResultado = "desistiu";
  await tocar("arte-postar");
  await tocar("arte-fechar");
  expect(guardou()).toEqual([]);
  expect(id("painel-marco")).toBeTruthy();
  await tocar("marco-guardar");
  await tocar("arte-baixar");
  await tocar("arte-fechar");
  expect(guardou()).toHaveLength(1);
});

test("o cartão sai da tela com a folha aberta: ela continua, e o que foi baixado vale ao sair do Painel", async () => {
  await abrirArte(TERCEIRO);
  mockMarco = { mostrar: null, dados: null, ligados: true, pode_mudar: true };
  await pintar({ hoje: "2027-01-05" }); await espera();
  expect(id("painel-marco")).toBeNull();
  expect(id("folha-da-arte")).toBeTruthy();
  await tocar("arte-baixar");
  await act(async () => { root.unmount(); }); root = null; await espera();
  expect(guardou()).toHaveLength(1);
  expect(useArteDoMarco.getState().pedido).toBeNull();
});

test("dez produtos não tem arte", async () => {
  await expect(arteDoMarco!({ mostrar: "dez_produtos", dados: { loja_online: "nenhuma" }, ligados: true }, { id: "L1", nome: "Loja Um" })).resolves.toBe(false);
  expect(useArteDoMarco.getState().pedido).toBeNull();
});

// ── 30/12/2026: cartão do marco (6.3) ────────────────────────
describe("um ano de loja, cem vendas e as outras artes", () => {
  const ANO = { mostrar: "um_ano_de_loja", dados: {}, ligados: true, pode_mudar: true, outras: ["centesima_venda", "loja_online"] };
  const frases = () => mockDesenhar.mock.calls.map((c) => c[0].frase);

  test("um ano: a arte com o apoio, as outras em miniatura e a frase do mockup", async () => {
    await abrirArte(ANO);
    expect(id("painel-marco")!.textContent).toContain("Um ano de loja");
    expect(id("marco-guardar")!.textContent).toBe("Ver a arte");
    const folha = id("folha-da-arte")!.textContent;
    for (const x of ["Marco da loja", "Um ano de loja.", "Outras artes de marco", "A arte nunca mostra valores em reais.", "Postar", "Baixar a imagem"]) expect(folha).toContain(x);
    expect(mockDesenhar.mock.calls.some((c) => c[0].frase === "Um ano de loja." && c[0].apoio === "A gente agradece cada visita." && c[0].letra === 54)).toBe(true);
    expect(frases()).toEqual(expect.arrayContaining(["Cem vendas. A gente agradece.", "Agora também pelo site."]));
  });

  test("escolher outra troca a arte que vai ser postada, e a primeira volta para a fileira", async () => {
    await abrirArte(ANO);
    mockDesenhar.mockClear();
    await tocar("arte-outra-2");
    expect(mockDesenhar.mock.calls.some((c) => c[0].frase === "Agora também pelo site." && c[1] === "stories")).toBe(true);
    expect(id("arte-outra-2")).toBeNull();
    expect(id("arte-outra-0")).toBeTruthy();
    await tocar("arte-postar");
    await tocar("arte-fechar");
    expect(guardou()).toEqual([["POST", "/companies/L1/marcos/um_ano_de_loja/visto", { guardar: true }]]);
  });

  test("com duas lojas, só a loja do marco assina, também nas outras artes, mesmo com outro nome guardado", async () => {
    mockAuth = { ...mockAuth, availableCompanies: [{ id: "L1", trade_name: "Loja Um" }, { id: "L2", trade_name: "Loja Dois" }] };
    guardarPreferencias("L1", { assina: "Loja Dois" });
    await abrirArte(ANO);
    expect(id("folha-da-arte")!.textContent).toContain("Assina como Loja Um");
    expect(id("arte-trocar")).toBeNull();
    expect(id("arte-loja-L2")).toBeNull();
    await tocar("arte-outra-1");
    expect(id("arte-trocar")).toBeNull();
    expect(mockDesenhar.mock.calls.map((c) => [c[0].loja.id, c[0].loja.nome]).filter(([l, n]) => l !== "L1" || n !== "Loja Um")).toEqual([]);
  });

  test("cem vendas, sem outras artes: sem a fileira", async () => {
    await abrirArte({ mostrar: "centesima_venda", dados: {}, ligados: true, pode_mudar: true });
    expect(id("painel-marco")!.textContent).toContain("Cem vendas na Aura");
    expect(id("folha-da-arte")!.textContent).not.toContain("Outras artes de marco");
  });

  test("os três passaram: segue perguntando enquanto pode vir mais; servidor antigo cala só por hoje", async () => {
    const vazio = { mostrar: null, dados: null, ligados: true, pode_mudar: true, completo: true };
    const guardado = () => localStorage.getItem("aura_marcos_todos_L1");
    const abrir = async (m: any) => { mockMarco = m; cache = qc(); host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host); await pintar(); await espera(); await act(async () => { root.unmount(); }); host.remove(); };
    await abrir({ ...vazio, tem_mais: true });
    expect(guardado()).toBeNull();
    await abrir(vazio);
    expect(guardado()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    localStorage.clear();
    await abrir({ ...vazio, tem_mais: false });
    expect(guardado()).toBe("1");
    root = createRoot(document.createElement("div"));
  });
});
