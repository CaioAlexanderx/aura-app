// Base dos testes dos links dos atalhos do Painel (28/12/2026): um endereço de
// mentira que se comporta como o do expo-router e uma sessão que o teste muda.
// Importe ANTES da tela. Nomes e valores inventados.
import React, { useSyncExternalStore } from "react";
import renderer, { act } from "react-test-renderer";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ESPERA_PARA_LIMPAR_MS } from "@/components/AbrePeloLink";

type Endereco = Record<string, string>;
type Sessao = { mods: string[]; prontos: boolean; consolidado: boolean; company: any };

export const mockMundo = {
  endereco: {} as Endereco,
  sessao: { mods: [], prontos: true, consolidado: false, company: null } as Sessao,
  ouvintes: new Set<() => void>(),
  avisar() { this.ouvintes.forEach((o) => o()); },
  /** Como o expo-router: undefined vira o TEXTO "undefined" em useLocalSearchParams. */
  setParams: jest.fn((p: Record<string, any>) => {
    const novo = { ...mockMundo.endereco };
    Object.keys(p).forEach((k) => { novo[k] = String(p[k]); });
    mockMundo.endereco = novo;
    mockMundo.avisar();
  }),
  push: jest.fn(),
  usar<T>(ler: () => T): T {
    return useSyncExternalStore((o) => { mockMundo.ouvintes.add(o); return () => { mockMundo.ouvintes.delete(o); }; }, ler);
  },
};

jest.mock("expo-router", () => {
  const router = { push: (...a: any[]) => mockMundo.push(...a), replace: jest.fn(), back: jest.fn(), setParams: (p: any) => mockMundo.setParams(p) };
  return {
    router, useRouter: () => router, usePathname: () => "/", useRootNavigationState: () => ({ key: "k" }), useFocusEffect: () => {}, Link: "Link",
    useLocalSearchParams: () => mockMundo.usar(() => mockMundo.endereco),
  };
});
jest.mock("@/hooks/useVisibleModules", () => ({
  useVisibleModules: () => new Set(mockMundo.usar(() => mockMundo.sessao).mods),
  useVisibleModulesProntos: () => mockMundo.usar(() => mockMundo.sessao).prontos,
  useModulosPorLoja: () => { const { mods } = mockMundo.usar(() => mockMundo.sessao); return LOJAS.map((l) => ({ id: l.id, modulos: new Set(mods) })); },
  computeVisibleModules: () => new Set(),
}));
export const LOJAS = [{ id: "c1", name: "Loja Um", trade_name: "Loja Um", plan: "negocio" }, { id: "c2", name: "Loja Dois", trade_name: "Loja Dois", plan: "negocio" }];
jest.mock("@/stores/auth", () => {
  const estado = (s: any) => ({
    token: "t", isHydrated: true, isDemo: false, user: { id: "u1" }, company: s.company, consolidatedView: s.consolidado,
    companyCount: 2, availableCompanies: LOJAS, companiesLoading: false, loadCompanies: async () => {}, switchCompany: jest.fn(), switching: false, refreshMe: async () => {},
  });
  const useAuthStore: any = (sel?: any) => { const e = estado(mockMundo.usar(() => mockMundo.sessao)); return sel ? sel(e) : e; };
  useAuthStore.getState = () => estado(mockMundo.sessao);
  return { useAuthStore };
});
jest.mock("@/components/Icon", () => ({ Icon: () => null }));
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() } }));
jest.mock("@/components/WebPortal", () => ({ WebPortal: ({ active, children }: any) => (active ? children : null) }));
jest.mock("@/components/ScreenHero", () => ({ ScreenHero: () => null, ScreenTabs: () => null }));
jest.mock("@/components/OlhoValores", () => ({ OlhoValores: () => null }));
jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));

export type Tela = renderer.ReactTestRenderer;
export const porId = (t: Tela, id: string) => t.root.findAll((n: any) => n.props?.testID === id, { deep: false } as any);
export const textos = (t: Tela) => JSON.stringify(t.toJSON());

const abertas: Tela[] = [];
export async function passar(ms = 0) { await act(async () => { await jest.advanceTimersByTimeAsync(ms); }); }

const noDeMentira = () => Object.assign(document.createElement("input"), { focus: mockFoco, scrollTo: () => {} });
/** Abre a tela já no link (navegador frio) ou sem ele. */
export async function abrirTela(Tela: React.ComponentType, endereco: Endereco = {}): Promise<Tela> {
  mockMundo.endereco = endereco;
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  let t!: Tela;
  await act(async () => { t = renderer.create(<QueryClientProvider client={qc}><Tela /></QueryClientProvider>, { createNodeMock: noDeMentira }); });
  abertas.push(t);
  await passar();
  return t;
}
export const mockFoco = jest.fn();
/** Navega com a tela já montada. */
export async function irPara(endereco: Endereco) {
  await act(async () => { mockMundo.endereco = endereco; mockMundo.avisar(); });
  await passar();
}
export async function mudarSessao(s: Partial<Sessao>) {
  await act(async () => { mockMundo.sessao = { ...mockMundo.sessao, ...s }; mockMundo.avisar(); });
  await passar();
}

type Caso = {
  tela: () => React.ComponentType;
  link: Endereco;
  mod: string;
  aberta: (t: Tela) => boolean;
  fechar: (t: Tela) => void | Promise<void>;
  /** Leitura: em "Todas as lojas" também abre. */
  noConsolidado?: boolean;
  linkNoConsolidado?: Endereco;
  /** Em "Todas as lojas" a tela pede a loja, e o link espera a escolha no endereço. */
  pedeALoja?: boolean;
};

/** O que vale para todo link; cada arquivo acrescenta o que é só dele. */
export function provarOLink(c: Caso) {
  const limpo = () => Object.keys(c.link).every((k) => mockMundo.endereco[k] === "undefined");

  test("navegador frio: espera a loja e as permissões e só então abre", async () => {
    mockMundo.sessao = { ...mockMundo.sessao, prontos: false, company: null };
    const t = await abrirTela(c.tela(), c.link);
    await passar(3000);
    expect(c.aberta(t)).toBe(false);
    expect(limpo()).toBe(false);
    await mudarSessao({ company: LOJAS[0] });
    expect(c.aberta(t)).toBe(false);
    await mudarSessao({ prontos: true });
    expect(c.aberta(t)).toBe(true);
  });

  test("atendido, o parâmetro sai do endereço e a janela fechada não volta", async () => {
    const t = await abrirTela(c.tela(), c.link);
    expect(c.aberta(t)).toBe(true);
    // Ainda no endereço: a segunda montagem da troca de rota precisa vê-lo.
    expect(limpo()).toBe(false);
    await passar(ESPERA_PARA_LIMPAR_MS);
    expect(limpo()).toBe(true);
    expect(c.aberta(t)).toBe(true);
    await act(async () => { await c.fechar(t); });
    await passar(3000);
    expect(c.aberta(t)).toBe(false);
  });

  test("a tela montada duas vezes na navegação: a segunda também abre", async () => {
    const primeira = await abrirTela(c.tela(), c.link);
    act(() => { primeira.unmount(); });
    const t = await abrirTela(c.tela(), mockMundo.endereco);
    expect(c.aberta(t)).toBe(true);
  });

  test("com a tela já aberta, abre; e o mesmo link abre de novo", async () => {
    const t = await abrirTela(c.tela());
    expect(c.aberta(t)).toBe(false);
    for (let vez = 0; vez < 2; vez++) {
      await irPara(c.link);
      expect(c.aberta(t)).toBe(true);
      await passar(ESPERA_PARA_LIMPAR_MS);
      await act(async () => { await c.fechar(t); });
      await passar();
      expect(c.aberta(t)).toBe(false);
    }
  });

  test("o expo-router ainda recusa mexer no endereço: tenta de novo, sem derrubar a tela", async () => {
    mockMundo.setParams.mockImplementationOnce(() => { throw new Error("Attempted to navigate before mounting the Root Layout component."); });
    const t = await abrirTela(c.tela(), c.link);
    await passar(ESPERA_PARA_LIMPAR_MS);
    expect(limpo()).toBe(false);
    await passar(200);
    expect(limpo()).toBe(true);
    expect(c.aberta(t)).toBe(true);
  });

  test("sem a permissão: não abre, não avisa e o endereço fica limpo", async () => {
    mockMundo.sessao = { ...mockMundo.sessao, mods: mockMundo.sessao.mods.filter((m) => m !== c.mod) };
    const t = await abrirTela(c.tela(), c.link);
    await passar(1000);
    expect(c.aberta(t)).toBe(false);
    expect(limpo()).toBe(true);
    const { toast } = jest.requireMock("@/components/Toast");
    expect(toast.error).not.toHaveBeenCalled();
    expect(toast.info).not.toHaveBeenCalled();
  });

  test(c.noConsolidado ? '"Todas as lojas": abre, só leitura' : '"Todas as lojas": não abre e não avisa', async () => {
    mockMundo.sessao = { ...mockMundo.sessao, consolidado: true, company: null };
    const t = await abrirTela(c.tela(), c.linkNoConsolidado || c.link);
    await passar(1000);
    expect(c.aberta(t)).toBe(!!c.noConsolidado);
    expect(limpo()).toBe(!c.pedeALoja);
    if (c.pedeALoja) expect(textos(t)).toContain("Escolha uma loja");
    expect(jest.requireMock("@/components/Toast").toast.error).not.toHaveBeenCalled();
  });

  test("outro valor no parâmetro não abre nada", async () => {
    const outro = Object.fromEntries(Object.keys(c.link).map((k) => [k, "undefined"]));
    const t = await abrirTela(c.tela(), outro);
    await passar(1000);
    expect(c.aberta(t)).toBe(false);
    expect(mockMundo.setParams).not.toHaveBeenCalled();
  });
}

export function prepararOsTestes(mods: string[]) {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    mockMundo.endereco = {};
    mockMundo.sessao = { mods, prontos: true, consolidado: false, company: LOJAS[0] };
  });
  afterEach(() => {
    while (abertas.length) { const t = abertas.pop()!; act(() => { try { t.unmount(); } catch {} }); }
    jest.useRealTimers();
  });
}
