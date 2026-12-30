// A loja online como link da bio (30/12/2026): o endereço, a rota e a tela.
import React from "react";
const { createRoot } = require("react-dom/client");
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

jest.mock("@/components/WebPortal", () => ({ WebPortal: (p: any) => (p.active ? p.children : null) }));
jest.mock("@/components/Icon", () => ({ Icon: () => null }));
jest.mock("@/components/ListSkeleton", () => ({ ListSkeleton: () => null }));
jest.mock("react-native-svg", () => { const S = () => null; return { __esModule: true, default: S, Svg: S, Path: S, Circle: S, Rect: S, Line: S, G: S, Defs: S, Stop: S, LinearGradient: S, RadialGradient: S }; });
jest.mock("@/components/painel-vidro/FundoDoPainel", () => ({ FundoDoPainel: () => null }));
const mockPush = jest.fn();
jest.mock("expo-router", () => {
  const React = require("react");
  const router = { push: (...a: any[]) => mockPush(...a), replace: jest.fn(), back: jest.fn(), canGoBack: () => false };
  return { router, useRouter: () => router, Redirect: ({ href }: any) => React.createElement("i", { "data-testid": "redirect" }, href) };
});
let mockAuth: any;
jest.mock("@/stores/auth", () => ({ useAuthStore: (sel: any) => (typeof sel === "function" ? sel(mockAuth) : mockAuth) }));
let mockVisiveis: Set<string>;
jest.mock("@/hooks/useVisibleModules", () => ({
  ...jest.requireActual("@/hooks/useVisibleModules"),
  useVisibleModules: () => mockVisiveis, useVisibleModulesProntos: () => true,
  useModulosPorLoja: () => [{ id: "L1", modulos: new Set(["canal.link_da_bio"]) }],
}));
jest.mock("@/components/RequireCompanyScope", () => ({
  RequireCompanyScope: ({ titulo, descricao }: any) => { const { Text } = require("react-native"); return <Text testID="pede-loja">{titulo + " " + descricao}</Text>; },
}));
const mockCopiar = jest.fn();
jest.mock("@/utils/clipboard", () => ({ copyToClipboard: (t: string) => mockCopiar(t) }));
let mockCanal: any; const mockUrls: string[] = [];
jest.mock("@/services/api", () => ({ request: jest.fn(async (url: string) => { mockUrls.push(url); if (mockCanal instanceof Error) throw mockCanal; return mockCanal; }) }));

let mockPdv: any; let mockModa: boolean;
jest.mock("@/hooks/usePdvSettings", () => ({ usePdvSettings: () => ({ settings: mockPdv }) }));
jest.mock("@/hooks/useFrenteDeModa", () => ({ useFrenteDeModa: () => mockModa }));

import { Linking } from "react-native";
import Rota from "@/app/(tabs)/canal/link-da-bio";
import { enderecoDaBio, fraseDaOrdem, situacaoDaBio } from "@/utils/linkDaBio";
import { vemDaBio } from "@/components/studio/storefront/linkDaBio";

const act = (React as any).act || require("react-dom/test-utils").act;
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
let root: any, host: HTMLElement;
const espera = async (n = 8) => { for (let i = 0; i < n; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };
async function montar() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
  await act(async () => { root.render(<QueryClientProvider client={qc}><Rota /></QueryClientProvider>); });
  await espera();
}
const id = (t: string) => document.querySelector('[data-testid="' + t + '"]') as HTMLElement | null;
const texto = (e: Element | null = document.body) => e?.textContent || "";
const toca = async (t: string) => { const e = id(t); if (!e) throw new Error("ausente " + t); await act(async () => { e.click(); }); await espera(3); };

const LOJA = { exists: true, slug: "loja-teste", is_published: true, whatsapp: "(12) 90000-0000", acesso_pausado: null };
const ENDERECO = "https://loja.getaura.com.br/loja-teste/bio";

beforeEach(() => {
  mockUrls.length = 0; mockPush.mockClear(); mockCopiar.mockReset().mockResolvedValue(true);
  mockCanal = { ...LOJA }; mockPdv = {}; mockModa = true;
  mockVisiveis = new Set(["canal", "canal.link_da_bio"]);
  mockAuth = { company: { id: "L1" }, token: "t", consolidatedView: false, availableCompanies: [{ id: "L1" }], refreshMe: jest.fn(async () => {}) };
  jest.spyOn(Linking, "openURL").mockImplementation(() => Promise.resolve(true));
});
afterEach(async () => { await act(async () => { root?.unmount(); }); root = null; host?.remove(); jest.restoreAllMocks(); });

describe("o endereço", () => {
  test("a página da loja, com a marca", () => expect(enderecoDaBio(LOJA)).toBe(ENDERECO));
  test("domínio próprio só quando já responde pela loja", () => {
    expect(enderecoDaBio({ ...LOJA, custom_domain: "minhaloja.com.br", custom_domain_status: "active" })).toBe("https://minhaloja.com.br/bio");
    for (const custom_domain_status of ["pending", "requested", null, undefined]) {
      expect(enderecoDaBio({ ...LOJA, custom_domain: "minhaloja.com.br", custom_domain_status })).toBe(ENDERECO);
    }
  });
  test("sem loja publicada não há endereço", () => {
    for (const c of [null, {}, { exists: false }, { ...LOJA, is_published: false }, { ...LOJA, slug: "" }]) expect(situacaoDaBio(c).endereco).toBeNull();
  });
  test("servidor sem o campo da pausa: loja normal", () => {
    const { acesso_pausado, ...antiga } = LOJA;
    expect(situacaoDaBio(antiga)).toEqual({ endereco: ENDERECO, comWhatsapp: true, pausa: null });
  });
});

describe("quem vê", () => {
  test("refaz o /auth/me antes e, sem o módulo, volta ao Painel sem buscar nada", async () => {
    mockVisiveis = new Set(["canal"]);
    await montar();
    expect(mockAuth.refreshMe).toHaveBeenCalledTimes(1);
    expect(texto(id("redirect"))).toBe("/");
    expect(mockUrls).toEqual([]);
  });
  test("em Todas as lojas pede a loja", async () => {
    mockAuth.consolidatedView = true;
    await montar();
    expect(texto(id("pede-loja"))).toBe("Escolha uma loja Cada loja tem o seu endereço.");
    expect(id("link-da-bio")).toBeNull();
  });
  test("módulo próprio, com o plano e a permissão do Canal Digital", () => {
    const { MODULE_PLAN_MAP, PERM_TO_MODULES } = jest.requireActual("@/hooks/useVisibleModules");
    expect(MODULE_PLAN_MAP["canal.link_da_bio"]).toBe(MODULE_PLAN_MAP.canal);
    for (const mods of Object.values(PERM_TO_MODULES) as string[][]) expect(mods.includes("canal.link_da_bio")).toBe(mods.includes("canal"));
  });
});

describe("a tela", () => {
  test("mostra o endereço, copia com confirmação e abre a loja", async () => {
    await montar();
    expect(texto(id("bio-endereco"))).toBe("loja.getaura.com.br/loja-teste/bio");
    await toca("bio-copiar");
    expect(mockCopiar).toHaveBeenCalledWith(ENDERECO);
    expect(texto(id("bio-copiar"))).toBe("Copiado");
    await toca("bio-abrir");
    expect(Linking.openURL).toHaveBeenCalledWith(ENDERECO);
    expect(id("bio-amostra-whatsapp")).not.toBeNull();
    expect(id("bio-sem-whatsapp")).toBeNull();
    expect(id("bio-pausada")).toBeNull();
  });
  test("navegador que não deixa copiar: diz e deixa o endereço marcado", async () => {
    mockCopiar.mockResolvedValue(false);
    await montar();
    await toca("bio-copiar");
    expect(texto(id("bio-copiar"))).toBe("Copiar");
    expect(id("bio-nao-copiou")).not.toBeNull();
    expect(String(window.getSelection())).toBe("loja.getaura.com.br/loja-teste/bio");
  });
  test("sem publicar: nada para copiar e o caminho é Meu Site", async () => {
    mockCanal = { ...LOJA, is_published: false };
    await montar();
    expect(id("bio-endereco")).toBeNull();
    expect(id("bio-copiar")).toBeNull();
    expect(texto()).toContain("Sua loja online ainda não está publicada.");
    await toca("bio-sem-loja-botao");
    expect(mockPush).toHaveBeenCalledWith("/canal?tab=site");
  });
  test("sem WhatsApp: o endereço vale, a amostra não promete o botão", async () => {
    mockCanal = { ...LOJA, whatsapp: null };
    await montar();
    expect(id("bio-copiar")).not.toBeNull();
    expect(id("bio-amostra-whatsapp")).toBeNull();
    await toca("bio-por-whatsapp");
    expect(mockPush).toHaveBeenCalledWith("/canal?tab=site");
  });
  test.each([["atraso", "até a mensalidade ficar em dia", "Pagar a mensalidade"], ["teste", "até você assinar", "Assinar agora"]])("pausada (%s): diz que não recebe pedidos", async (p, frase, botao) => {
    mockCanal = { ...LOJA, acesso_pausado: p };
    await montar();
    expect(texto(id("bio-pausada"))).toContain("sem receber pedidos novos " + frase);
    expect(texto(id("bio-pausada-abrir"))).toBe(botao);
    await toca("bio-pausada-abrir");
    expect(mockPush).toHaveBeenCalledWith("/checkout");
    expect(id("bio-copiar")).not.toBeNull();
  });
  test("falhou: não diz que a loja não existe", async () => {
    mockCanal = new Error("rede");
    await montar();
    expect(id("bio-erro")).not.toBeNull();
    expect(id("bio-sem-loja")).toBeNull();
    mockCanal = { ...LOJA };
    await toca("bio-erro-botao");
    expect(id("bio-copiar")).not.toBeNull();
  });
});

describe("a frase da amostra", () => {
  test("moda, fora da moda e personalizados", () => {
    expect(fraseDaOrdem({}, true)).toBe("As peças mais novas aparecem primeiro.");
    expect(fraseDaOrdem(null, false)).toBe("Os produtos mais novos aparecem primeiro.");
    expect(fraseDaOrdem({ studio_enabled: true }, true)).toBeNull();
    // Personalizados que já está na loja comum: a ordem muda, a frase volta.
    expect(fraseDaOrdem({ studio_enabled: true, loja_unica: true }, false)).toBe("Os produtos mais novos aparecem primeiro.");
  });
  test("na tela", async () => {
    mockPdv = { studio_enabled: true };
    await montar();
    expect(id("bio-copiar")).not.toBeNull();
    expect(id("bio-ordem")).toBeNull();
  });
  test("o aviso do WhatsApp chama pela luz, com o nome do botão entre aspas", async () => {
    mockCanal = { ...LOJA, whatsapp: null };
    await montar();
    expect(id("bio-sem-whatsapp")!.getAttribute("data-pv")).toBe("luz");
    expect(texto(id("bio-sem-whatsapp"))).toContain("Com ele, quem abre vê o botão “Chamar no WhatsApp” no topo.");
  });
});

test("a vitrine só reconhece de=bio", () => {
  expect(vemDaBio("?de=bio")).toBe(true);
  expect(vemDaBio("?fbclid=x&de=bio")).toBe(true);
  for (const s of ["", null, "?de=", "?de=Bio", "?de=bio2", "?de=bio&de=x", "?x=de=bio", "?de=%3Cscript%3E"]) expect(vemDaBio(s)).toBe(false);
});
