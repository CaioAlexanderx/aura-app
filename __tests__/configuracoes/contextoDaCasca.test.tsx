// ============================================================
// Configurações em grupos (PR A, 29/11/2026): o contexto de acesso da casca.
//
// A casca refaz o que a tela de hoje fazia no mount: refetch de /auth/me com
// TODOS os campos (armadilha 1 do CLAUDE.md, plano stale no JWT) e a regra de
// capacidade de equipe (seats_included, plano, extra_seats_granted). Roda uma
// vez só. O resto vem do que já está em cache: sem dado, sem estado.
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const mockUpdateCompany = jest.fn();
let mockAuth: any = {};
jest.mock("@/stores/auth", () => {
  const useAuthStore: any = (sel?: any) => (typeof sel === "function" ? sel(mockAuth) : mockAuth);
  useAuthStore.getState = () => mockAuth;
  return { useAuthStore };
});

const mockMe = jest.fn();
const mockRequest = jest.fn();
const mockPdvGet = jest.fn();
jest.mock("@/services/api", () => ({
  authApi: { me: (...a: any[]) => mockMe(...a) },
  request: (...a: any[]) => mockRequest(...a),
  pdvSettingsApi: { get: (...a: any[]) => mockPdvGet(...a) },
}));
jest.mock("@/services/emailsApi", () => ({ emailsApi: { get: jest.fn() } }));
let mockModulos = new Set<string>(["configuracoes"]);
jest.mock("@/hooks/useVisibleModules", () => ({ useVisibleModules: () => mockModulos }));
let mockCondicional = false;
jest.mock("@/hooks/useAbaCondicionais", () => ({ useCondicionalAcesso: () => ({ visivel: mockCondicional }) }));
let mockInstalado = false;
jest.mock("@/hooks/useInstalarApp", () => ({ useInstalarApp: () => ({ instalado: mockInstalado }) }));
let mockEstadoAviso = "inativo";
jest.mock("@/services/webPush", () => ({ estadoDoAviso: () => Promise.resolve(mockEstadoAviso) }));
jest.mock("@/components/screens/configuracoes/EmailsSection", () => ({
  podeVerEmails: (papel: any, staff: boolean) => staff || (papel || "owner") === "owner",
}));

import { useContextoDaCasca } from "@/components/screens/configuracoes/casca/useContextoDaCasca";

jest.setTimeout(20000);

const CID = "00000000-0000-0000-0000-0000000000a1";
let ultimo: ReturnType<typeof useContextoDaCasca>;
function Sonda() { ultimo = useContextoDaCasca(); return null; }

async function montar(qc?: QueryClient) {
  const client = qc || new QueryClient({ defaultOptions: { queries: { retry: false } } });
  let tree!: renderer.ReactTestRenderer;
  await act(async () => { tree = renderer.create(<QueryClientProvider client={client}><Sonda /></QueryClientProvider>); });
  for (let i = 0; i < 5; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
  return { tree, client };
}

beforeEach(() => {
  jest.clearAllMocks();
  mockModulos = new Set(["configuracoes"]);
  mockCondicional = false;
  mockInstalado = false;
  mockEstadoAviso = "inativo";
  mockAuth = {
    token: "tok", isStaff: false, consolidatedView: false, availableCompanies: [{ id: CID, role: "owner" }],
    company: { id: CID, plan: "essencial", member_role: "owner", extra_seats_granted: 0 },
    updateCompany: mockUpdateCompany,
  };
  mockMe.mockResolvedValue({ company: { plan: "essencial" } });
  mockRequest.mockResolvedValue({ seats_included: 1 });
  mockPdvGet.mockResolvedValue({ settings: { require_customer: true } });
});

describe("refetch de /auth/me no mount, uma vez, com todos os campos", () => {
  test("sincroniza plano, módulos extras, frente e lugar extra", async () => {
    mockMe.mockResolvedValue({ company: { plan: "negocio", module_overrides: { whatsapp: true }, vertical_active: "food", extra_seats_granted: 2 } });
    const { tree } = await montar();
    expect(mockMe).toHaveBeenCalledTimes(1);
    expect(mockMe).toHaveBeenCalledWith("tok");
    expect(mockUpdateCompany).toHaveBeenCalledWith({ plan: "negocio" });
    expect(mockUpdateCompany).toHaveBeenCalledWith({ module_overrides: { whatsapp: true } });
    expect(mockUpdateCompany).toHaveBeenCalledWith({ vertical_active: "food" });
    expect(mockUpdateCompany).toHaveBeenCalledWith({ extra_seats_granted: 2 });
    tree.unmount();
  });

  test("plano igual não regrava; campo ausente não é tocado; falha do /me segue com o cache", async () => {
    mockMe.mockResolvedValue({ company: { plan: "essencial" } });
    let r = await montar();
    expect(mockUpdateCompany).not.toHaveBeenCalled();
    r.tree.unmount();
    mockMe.mockRejectedValue(new Error("offline"));
    r = await montar();
    expect(ultimo.ctx.plano).toBe("essencial");
    r.tree.unmount();
  });

  test("sem token ou sem loja, não busca", async () => {
    mockAuth = { ...mockAuth, token: null };
    const { tree } = await montar();
    expect(mockMe).not.toHaveBeenCalled();
    tree.unmount();
  });

  test("re-render não refaz o refetch", async () => {
    const { tree, client } = await montar();
    await act(async () => { tree.update(<QueryClientProvider client={client}><Sonda /></QueryClientProvider>); });
    expect(mockMe).toHaveBeenCalledTimes(1);
    tree.unmount();
  });
});

describe("capacidade de equipe (a regra de hoje, TODAS as condições)", () => {
  test("Essencial com 1 acesso incluso e sem lugar extra: sem equipe", async () => {
    const { tree } = await montar();
    expect(ultimo.ctx.equipe).toBe(false);
    tree.unmount();
  });
  test("seats_included > 1 libera (Essencial com acessos extras pagos pela Gestão Aura)", async () => {
    mockRequest.mockResolvedValue({ seats_included: 3, seats_used: 2 });
    const { tree } = await montar();
    expect(ultimo.ctx.equipe).toBe(true);
    expect(ultimo.ctx.pessoas).toBe(2);
    tree.unmount();
  });
  test("plano acima do Essencial sempre libera (mesmo antes do billing carregar)", async () => {
    mockAuth = { ...mockAuth, company: { ...mockAuth.company, plan: "negocio" } };
    mockRequest.mockReturnValue(new Promise(() => {}));
    const { tree } = await montar();
    expect(ultimo.ctx.equipe).toBe(true);
    expect(ultimo.ctx.pessoas).toBeNull();
    tree.unmount();
  });
  test("acesso extra pago (extra_seats_granted > 0) libera mesmo com seats_included baixo (caso Encanto)", async () => {
    mockAuth = { ...mockAuth, company: { ...mockAuth.company, extra_seats_granted: 1 } };
    const { tree } = await montar();
    expect(ultimo.ctx.equipe).toBe(true);
    tree.unmount();
  });
  test("no consolidado não pergunta a billing", async () => {
    mockAuth = { ...mockAuth, consolidatedView: true };
    const { tree } = await montar();
    expect(mockRequest).not.toHaveBeenCalled();
    expect(ultimo.ctx.consolidado).toBe(true);
    tree.unmount();
  });
});

describe("o resto do contexto", () => {
  test("o pdv-settings só entra quando já chegou", async () => {
    mockPdvGet.mockReturnValue(new Promise(() => {}));
    let r = await montar();
    expect(ultimo.ctx.pdv).toBeNull();
    r.tree.unmount();
    mockPdvGet.mockResolvedValue({ settings: { require_customer: true, os_enabled: true } });
    r = await montar();
    expect(ultimo.ctx.pdv).toMatchObject({ require_customer: true, os_enabled: true });
    r.tree.unmount();
  });

  test("os e-mails só entram se já estavam no cache (a casca não busca)", async () => {
    let r = await montar();
    expect(ultimo.ctx.relatorio).toBeNull();
    r.tree.unmount();
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    qc.setQueryData(["emails", CID], { preferencias: { relatorio: { ligado: true, dia: 1, hora: 8 } } });
    r = await montar(qc);
    expect(ultimo.ctx.relatorio).toEqual({ ligado: true, dia: 1, hora: 8 });
    r.tree.unmount();
  });

  test("dono: papel owner ou equipe Aura; funcionário não", async () => {
    let r = await montar();
    expect(ultimo.ctx.dono).toBe(true);
    r.tree.unmount();
    mockAuth = { ...mockAuth, company: { ...mockAuth.company, member_role: "member" } };
    r = await montar();
    expect(ultimo.ctx.dono).toBe(false);
    r.tree.unmount();
    mockAuth = { ...mockAuth, isStaff: true };
    r = await montar();
    expect(ultimo.ctx.dono).toBe(true);
    expect(ultimo.ctx.staff).toBe(true);
    r.tree.unmount();
  });

  test("lojas de que a pessoa é dona (E-mails no consolidado)", async () => {
    mockAuth = { ...mockAuth, availableCompanies: [{ id: "a", role: "owner" }, { id: "b", role: "member" }, { id: "c", role: "owner" }] };
    const { tree } = await montar();
    expect(ultimo.ctx.lojas).toBe(3);
    expect(ultimo.ctx.empresasDoDono).toBe(2);
    expect(ultimo.empresasDoDono.map((c: any) => c.id)).toEqual(["a", "c"]);
    tree.unmount();
  });

  test("condicional e módulos vêm dos hooks de hoje", async () => {
    mockCondicional = true;
    mockModulos = new Set(["configuracoes", "nfe"]);
    const { tree } = await montar();
    expect(ultimo.ctx.condicional).toBe(true);
    expect(ultimo.ctx.modulos.has("nfe")).toBe(true);
    tree.unmount();
  });

  test("Avisos no celular: só com o app instalado E o navegador com suporte", async () => {
    mockInstalado = true; mockEstadoAviso = "inativo";
    let r = await montar();
    expect(ultimo.ctx.avisoNoCelular).toBe(true);
    r.tree.unmount();
    mockEstadoAviso = "indisponivel";
    r = await montar();
    expect(ultimo.ctx.avisoNoCelular).toBe(false);
    r.tree.unmount();
    mockInstalado = false; mockEstadoAviso = "ativo";
    r = await montar();
    expect(ultimo.ctx.avisoNoCelular).toBe(false);
    r.tree.unmount();
  });

  test("frente Food", async () => {
    mockAuth = { ...mockAuth, company: { ...mockAuth.company, vertical_active: "food" } };
    const { tree } = await montar();
    expect(ultimo.ctx.food).toBe(true);
    tree.unmount();
  });
});
