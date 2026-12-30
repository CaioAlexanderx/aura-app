// ============================================================
// Aparecer nas respostas do ChatGPT e do Gemini (6.4, 30/12/2026): a chave, os
// estados da tela, o módulo próprio e a entrada no Canal Digital.
// ============================================================
import React from "react";

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { createRoot } = require("react-dom/client");
const act = (React as any).act as (fn: () => void | Promise<void>) => Promise<void>;

jest.mock("@/components/Icon", () => ({ Icon: () => null }));
jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/painel-vidro/FundoDoPainel", () => ({ FundoDoPainel: () => null }));
const mockPush = jest.fn();
jest.mock("expo-router", () => ({
  router: { push: (...a: any[]) => mockPush(...a) },
  useRouter: () => ({ push: mockPush, replace: jest.fn(), canGoBack: () => false }),
  Redirect: ({ href }: any) => { const { Text } = require("react-native"); return <Text>{"foi para " + href}</Text>; },
}));
let mockAuth: any;
jest.mock("@/stores/auth", () => ({ useAuthStore: (sel?: any) => (sel ? sel(mockAuth) : mockAuth) }));
let mockModulos: Set<string>;
jest.mock("@/hooks/useVisibleModules", () => ({
  ...jest.requireActual("@/hooks/useVisibleModules"),
  useVisibleModules: () => mockModulos, useVisibleModulesProntos: () => true, useModulosPorLoja: () => [],
}));
let mockModa = true;
jest.mock("@/hooks/useFrenteDeModa", () => ({ useFrenteDeModa: () => mockModa }));
jest.mock("@/components/TelaDeUmaLoja", () => ({
  TelaDeUmaLoja: ({ children }: any) => { const { Text } = require("react-native"); return mockAuth.consolidatedView ? <Text>escolha a loja</Text> : children; },
}));
const mockRequest = jest.fn();
jest.mock("@/services/api", () => ({ request: (...a: any[]) => mockRequest(...a) }));

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import NasRespostasScreen from "@/app/(tabs)/canal/nas-respostas";
import { LinhaNasRespostas } from "@/components/screens/canal/LinhaNasRespostas";
import { computeVisibleModules } from "@/hooks/useVisibleModules";
import { MOD_NAS_RESPOSTAS, T, type NasRespostas } from "@/utils/nasRespostas";

const BASE: NasRespostas = { ligada: false, escolheu: false, publicada: true, pausada: null, endereco: "loja.getaura.com.br/loja-fixture", com_rua: true };
let host: HTMLDivElement; let root: any;
const um = (id: string) => host.querySelector(`[data-testid="${id}"]`) as any;
const espera = () => act(async () => { for (let i = 0; i < 10; i++) await new Promise((r) => setTimeout(r, 0)); });
async function montar(el: React.ReactElement = <NasRespostasScreen />) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await act(async () => { root.render(<QueryClientProvider client={qc}>{el}</QueryClientProvider>); });
  await espera();
}
const clicar = async (no: any) => { await act(async () => { no.click(); }); await espera(); };
const ligada = () => um("nas-respostas-chave").getAttribute("aria-checked");
/** O servidor de mentira: guarda a escolha. */
function servidor(estado: Partial<NasRespostas> = {}) {
  let agora = { ...BASE, ...estado };
  mockRequest.mockImplementation(async (_r: string, o?: any) => {
    if (o?.method === "PUT") agora = { ...agora, ligada: o.body.ligada, escolheu: true };
    return agora;
  });
}
const erro = (status: number, data?: any) => Object.assign(new Error("x"), { status, data });

beforeEach(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  jest.clearAllMocks();
  mockAuth = { token: "t", company: { id: "loja-a", plan: "negocio" }, consolidatedView: false, refreshMe: jest.fn().mockResolvedValue(undefined) };
  mockModulos = new Set(["canal", MOD_NAS_RESPOSTAS]); mockModa = true;
  servidor();
  host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
});
afterEach(async () => { await act(async () => { root.unmount(); }); host.remove(); });

describe("a tela", () => {
  test("nunca escolheu: desligada, com os textos do mockup", async () => {
    await montar();
    expect(mockRequest).toHaveBeenCalledWith("/companies/loja-a/digital-channel/nas-respostas");
    expect(ligada()).toBe("false");
    for (const t of ["Canal Digital", "Loja online", "publicada · loja.getaura.com.br/loja-fixture", "Novo",
      "Aparecer nas respostas do ChatGPT e do Gemini",
      "Quando alguém pergunta onde comprar um vestido de festa no seu bairro, a sua loja pode aparecer com as peças e o endereço.",
      "Dá para desligar quando quiser. Preço e estoque vêm da sua loja online."]) expect(host.textContent).toContain(t);
    expect(um("nas-respostas-chave").getAttribute("role")).toBe("switch");
    expect(um("nas-respostas-chave").getAttribute("aria-label")).toBe(T.chave);
    expect(um("nas-respostas-recado")).toBeNull();
  });

  test("ligar e desligar gravam na loja e dizem que leva dias", async () => {
    await montar();
    await clicar(um("nas-respostas-chave"));
    expect(mockRequest).toHaveBeenLastCalledWith("/companies/loja-a/digital-channel/nas-respostas", { method: "PUT", body: { ligada: true } });
    expect([ligada(), um("nas-respostas-recado").textContent]).toEqual(["true", T.ligou]);
    await clicar(um("nas-respostas-chave"));
    expect([ligada(), um("nas-respostas-recado").textContent]).toEqual(["false", T.desligou]);
  });

  test("não gravou: a chave volta e a tela diz", async () => {
    await montar();
    mockRequest.mockImplementation(async (_r: string, o?: any) => { if (o) throw erro(500); return BASE; });
    await clicar(um("nas-respostas-chave"));
    expect([ligada(), um("nas-respostas-recado").textContent]).toEqual(["false", T.naoSalvou]);
  });

  test("a loja saiu do ar no meio: vale o recado do servidor e a tela se acerta", async () => {
    await montar();
    mockRequest.mockImplementation(async (_r: string, o?: any) => {
      if (o) throw erro(409, { error: "Publique a loja online primeiro." });
      return { ...BASE, publicada: false };
    });
    await clicar(um("nas-respostas-chave"));
    expect(um("nas-respostas-sem-loja")).not.toBeNull();
    expect(um("nas-respostas-cartao")).toBeNull();
  });

  test("fora da moda diz produtos; sem rua não promete o endereço", async () => {
    mockModa = false;
    await montar();
    expect(host.textContent).toContain("onde comprar o que você vende no seu bairro, a sua loja pode aparecer com os produtos e o endereço.");
    expect(host.textContent).not.toMatch(/peça|vestido/);
    expect(T.explica(true, false)).toBe("Quando alguém pergunta onde comprar um vestido de festa, a sua loja pode aparecer com as peças.");
  });

  test("sem rua: o caminho para colocar", async () => {
    servidor({ com_rua: false });
    await montar();
    await clicar(um("nas-respostas-por-rua"));
    expect(mockPush).toHaveBeenCalledWith("/canal?tab=site");
  });

  test("loja não publicada: leva a Meu Site, sem chave; ligada antes, dá para desligar", async () => {
    servidor({ publicada: false, endereco: null });
    await montar();
    expect(host.textContent).toContain(T.semLoja);
    expect(um("nas-respostas-chave")).toBeNull();
    await clicar(um("nas-respostas-sem-loja-botao"));
    expect(mockPush).toHaveBeenCalledWith("/canal?tab=site");
    await act(async () => { root.unmount(); }); root = createRoot(host);
    servidor({ publicada: false, ligada: true, escolheu: true });
    await montar();
    expect(ligada()).toBe("true");
  });

  test.each([["atraso", T.pagar], ["teste", T.assinar]] as const)("loja pausada (%s): a escolha continua à mão", async (pausada, link) => {
    servidor({ pausada, ligada: true, escolheu: true });
    await montar();
    expect(um("nas-respostas-pausada").textContent).toBe(T.pausada + link);
    expect(ligada()).toBe("true");
    await clicar(um("nas-respostas-pausada-abrir"));
    expect(mockPush).toHaveBeenCalledWith("/checkout");
  });

  test("erro ao abrir: tenta de novo", async () => {
    mockRequest.mockRejectedValueOnce(erro(500));
    await montar();
    expect(um("nas-respostas-erro").textContent).toContain(T.naoAbriu);
    await clicar(um("nas-respostas-erro-botao"));
    expect(ligada()).toBe("false");
  });

  test("servidor antigo: não quebra e não promete", async () => {
    mockRequest.mockRejectedValue(erro(404));
    await montar();
    expect(um("nas-respostas-indisponivel").textContent).toBe(T.aindaNao);
    expect(um("nas-respostas-chave")).toBeNull();
    expect(host.textContent).not.toContain("ChatGPT");
  });

  test("a linha do link da bio só existe com a tela dela", async () => {
    await montar();
    expect(um("nas-respostas-bio")).toBeNull();
    mockModulos = new Set([MOD_NAS_RESPOSTAS, "canal.link_da_bio"]);
    await montar();
    await clicar(um("nas-respostas-bio"));
    expect(mockPush).toHaveBeenCalledWith("/canal/link-da-bio");
  });
});

describe("quem abre", () => {
  test("espera o /auth/me antes de decidir", async () => {
    let soltar: () => void = () => {};
    mockAuth.refreshMe = jest.fn(() => new Promise<void>((r) => { soltar = r; }));
    await montar();
    expect(host.textContent).toBe("");
    await act(async () => { soltar(); }); await espera();
    expect(um("nas-respostas-chave")).not.toBeNull();
  });

  test("sem o módulo volta ao Painel e não consulta; em Todas as lojas pede a loja", async () => {
    mockModulos = new Set(["canal"]);
    await montar();
    expect(host.textContent).toBe("foi para /");
    mockModulos = new Set([MOD_NAS_RESPOSTAS]); mockAuth = { ...mockAuth, consolidatedView: true };
    await montar();
    expect(host.textContent).toBe("escolha a loja");
    expect(mockRequest).not.toHaveBeenCalled();
  });

  test("módulo próprio: plano do Canal Digital, permissão de Clientes, e some com o Canal", () => {
    const tem = (plano: string, over: any = null, perm: any = null) => computeVisibleModules(plano, over, perm).has(MOD_NAS_RESPOSTAS);
    expect([tem("essencial"), tem("negocio"), tem("expansao")]).toEqual([false, true, true]);
    expect(tem("negocio", { canal: false })).toBe(false);
    const equipe = (permissions: any) => tem("negocio", null, { is_owner: false, permissions });
    expect([equipe({ clientes: true }), equipe({ estoque: true })]).toEqual([true, false]);
  });
});

describe("a entrada no Canal Digital", () => {
  const linha = (config: any) => montar(<LinhaNasRespostas config={config} onAbrir={mockPush} />);
  test("com a loja no ar e o servidor que guarda a escolha", async () => {
    await linha({ is_published: true, nas_respostas: null });
    expect(um("canal-nas-respostas").textContent).toBe(T.chave);
    await clicar(um("canal-nas-respostas"));
    expect(mockPush).toHaveBeenCalledTimes(1);
  });
  test.each([["servidor antigo", { is_published: true }], ["fora do ar", { is_published: false, nas_respostas: null }], ["sem dados", undefined]])("%s: sem linha", async (_n, config) => {
    await linha(config);
    expect(um("canal-nas-respostas")).toBeNull();
  });
});
