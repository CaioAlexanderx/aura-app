// ============================================================
// Fila de avisos do Painel (28/12/2026): um por vez, na ordem; "Agora não"
// passa ao próximo e fica lembrado; cada aviso com a regra que já tinha.
// ============================================================
let mockAuth: any = {};
const mockSetState = jest.fn();
jest.mock("@/stores/auth", () => {
  const useAuthStore: any = (sel?: any) => (typeof sel === "function" ? sel(mockAuth) : mockAuth);
  useAuthStore.getState = () => mockAuth;
  useAuthStore.setState = (...a: any[]) => mockSetState(...a);
  return { useAuthStore };
});
const mockPush = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
let mockLargura = 1400;
jest.mock("react-native", () => {
  const RN = jest.requireActual("react-native");
  return { ...RN, Platform: { ...RN.Platform, OS: "web" }, useWindowDimensions: () => ({ width: mockLargura, height: 900, scale: 1, fontScale: 1 }) };
});
const mockMe = jest.fn(); const mockEmail = jest.fn(); const mockPerfil = jest.fn(); const mockPerms = jest.fn();
jest.mock("@/services/api", () => ({
  authApi: { meSession: () => mockMe(), sendEmailVerification: () => mockEmail() },
  companiesApi: { getProfile: (...a: any[]) => mockPerfil(...a) },
  request: (...a: any[]) => mockPerms(...a),
}));
let mockEstadoPush = "ativo";
const mockAtivar = jest.fn();
jest.mock("@/services/webPush", () => ({ estadoDoAviso: () => Promise.resolve(mockEstadoPush), ativarAviso: (...a: any[]) => mockAtivar(...a) }));
let mockInstalar: any = {};
jest.mock("@/hooks/useInstalarApp", () => ({ useInstalarApp: () => mockInstalar }));
let mockModulos = new Set<string>();
jest.mock("@/hooks/useVisibleModules", () => ({ useVisibleModules: () => mockModulos }));
jest.mock("@/components/GuiaInstalarIphone", () => ({ GuiaInstalarIphone: "GuiaIphone" }));
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() } }));

import React from "react";
import renderer, { act } from "react-test-renderer";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { FilaDeAvisos } from "@/components/painel-vidro/FilaDeAvisos";
import { foiAdiado } from "@/components/painel-vidro/regras/lembranca";

const COMPLETO = { trade_name: "Loja", legal_name: "Loja", cnpj: "x", cpf: "x", email: "a@b.c", phone: "1", address: "x", logo_url: "y" };
async function flush(n = 6) { for (let i = 0; i < n; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); }
const porId = (t: any, id: string) => t.root.findAll((n: any) => n.props && n.props.testID === id)[0];
const texto = (t: any) => JSON.stringify(t.toJSON() || "");
const qual = (t: any) => ["mudanca", "email", "whatsapp", "instalar", "avisos", "cadastro"].find((c) => porId(t, "aviso-" + c)) || null;
const apertar = async (t: any, id: string) => { await act(async () => { porId(t, id).props.onPress(); }); await flush(3); };
async function montar() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  let t: any;
  await act(async () => { t = renderer.create(<QueryClientProvider client={qc}><FilaDeAvisos celular={mockLargura <= 768} /></QueryClientProvider>); });
  await flush();
  return t;
}

beforeEach(() => {
  jest.clearAllMocks();
  localStorage.clear();
  mockLargura = 1400; mockEstadoPush = "ativo"; mockModulos = new Set(["painel", "configuracoes"]);
  mockAuth = { user: { id: "u1", email: "a@b.c", email_verified: true }, company: { id: "A", member_role: "owner" }, companyLogo: "y", token: "t", isDemo: false, isStaff: false, consolidatedView: false };
  mockMe.mockResolvedValue({}); mockPerfil.mockResolvedValue(COMPLETO); mockPerms.mockResolvedValue({ is_owner: true });
  mockEmail.mockResolvedValue({ already_verified: false });
  mockInstalar = { podeInstalar: false, ehIphone: false, instalado: false, dispensado: false, instalar: jest.fn(), dispensar: jest.fn() };
});

test("conta em dia: nenhum aviso", async () => {
  expect(qual(await montar())).toBeNull();
});

test("um por vez, na ordem; Agora não passa ao próximo e fica lembrado", async () => {
  mockAuth.user.email_verified = false;
  mockMe.mockResolvedValue({ whatsapp_handshake: { codigo: "AURA-K7MQ", estado: "aguardando" } });
  mockPerfil.mockResolvedValue({ ...COMPLETO, phone: "" });
  let t = await montar();
  expect(qual(t)).toBe("email");
  expect(texto(t)).toContain("1 de 3");
  await apertar(t, "aviso-agora-nao");
  expect(qual(t)).toBe("whatsapp");
  expect(texto(t)).toContain("AURA-K7MQ");
  expect(texto(t)).toContain("2 de 3");
  await apertar(t, "aviso-agora-nao");
  expect(qual(t)).toBe("cadastro");
  expect(texto(t)).toContain("Telefone");
  expect(texto(t)).toContain("3 de 3");
  act(() => t.unmount());
  t = await montar();
  expect(qual(t)).toBe("cadastro");
  // Um só: sem contador.
  expect(porId(t, "aviso-mais")).toBeUndefined();
});

test("completar o cadastro: só para quem abre as Configurações", async () => {
  mockPerfil.mockResolvedValue({ ...COMPLETO, phone: "" });
  expect(qual(await montar())).toBe("cadastro");
  mockModulos = new Set(["painel", "pdv"]);
  expect(qual(await montar())).toBeNull();
});

test("a lembrança vale 14 dias", async () => {
  mockAuth.user.email_verified = false;
  const t = await montar();
  await apertar(t, "aviso-agora-nao");
  const dias = (n: number) => new Date(Date.now() + n * 86400000);
  expect(foiAdiado("email.u1", dias(13) as any)).toBe(true);
  expect(foiAdiado("email.u1", dias(15) as any)).toBe(false);
});

test("confirmar o e-mail envia o código, uma vez", async () => {
  mockAuth.user.email_verified = false;
  const t = await montar();
  await apertar(t, "aviso-agir");
  expect(mockEmail).toHaveBeenCalledTimes(1);
});

test("WhatsApp confirmado, nulo ou de conta interna: não aparece", async () => {
  mockMe.mockResolvedValue({ whatsapp_handshake: { codigo: "AURA-K7MQ", estado: "confirmado" } });
  expect(qual(await montar())).toBeNull();
  mockMe.mockRejectedValue(new Error("rede"));
  expect(qual(await montar())).toBeNull();
  mockAuth.isStaff = true; mockMe.mockClear();
  await montar();
  expect(mockMe).not.toHaveBeenCalled();
});

test("instalar: só no celular, com caminho para instalar e sem ter dispensado", async () => {
  mockInstalar.podeInstalar = true;
  expect(qual(await montar())).toBeNull();
  mockLargura = 390;
  const t = await montar();
  expect(qual(t)).toBe("instalar");
  await apertar(t, "aviso-agora-nao");
  expect(mockInstalar.dispensar).toHaveBeenCalled();
  mockInstalar = { ...mockInstalar, dispensado: true };
  expect(qual(await montar())).toBeNull();
  mockInstalar = { ...mockInstalar, dispensado: false, instalado: true };
  expect(qual(await montar())).toBeNull();
});

test("ligar avisos: só quem decide, e o Agora não vale também no Caixa", async () => {
  mockEstadoPush = "inativo";
  mockAuth.company.member_role = "vendedor";
  mockPerms.mockResolvedValue({ is_owner: false, role: "vendedor", permissions: {} });
  expect(qual(await montar())).toBeNull();
  mockAuth.company.member_role = "owner";
  const t = await montar();
  expect(qual(t)).toBe("avisos");
  await apertar(t, "aviso-agora-nao");
  expect(qual(t)).toBeNull();
  expect(qual(await montar())).toBeNull();
});

test("demonstração e Todas as lojas: nada, e nada é pedido", async () => {
  mockAuth.user.email_verified = false;
  mockAuth.isDemo = true;
  expect(qual(await montar())).toBeNull();
  mockAuth.isDemo = false; mockAuth.consolidatedView = true; mockAuth.company = null;
  expect(qual(await montar())).toBeNull();
  expect(mockMe).not.toHaveBeenCalled();
  expect(mockPerfil).not.toHaveBeenCalled();
});

test("loja nova: cada botão só para quem tem a tela", () => {
  const { EmptyDashboard } = jest.requireActual("@/components/screens/dashboard/EmptyDashboard");
  let t: any;
  act(() => { t = renderer.create(<EmptyDashboard name="Ana" onPress={jest.fn()} visiveis={new Set(["painel", "clientes"])} />); });
  expect(texto(t)).toContain("Cadastrar cliente");
  expect(texto(t)).not.toContain("Cadastrar produto");
  expect(texto(t)).not.toContain("Lançar receita");
  act(() => { t = renderer.create(<EmptyDashboard name="Ana" onPress={jest.fn()} />); });
  expect(texto(t)).toContain("Cadastrar produto");
});

// ── A importação do outro sistema (3.1, 30/12/2026) ─────────
const contagem = (faltam: number) => ({ total: faltam, faltam, pulados: 0, incompletos: 0, com_erro: 0, trazidos: 0, ja_existiam: 0 });
const PRONTA = {
  ligada: true, crediario: null,
  mudanca: { id: "lote-1", origem: null, situacao: "pronta", criado_em: "2026-12-29T12:00:00Z", pronta_em: null, concluida_em: null, produtos: contagem(412), clientes: null, carnes: null },
};
const pedidosDaMudanca = () => mockPerms.mock.calls.filter((c) => String(c[0]).includes("/mudanca")).length;
const comMudanca = (r: any) => mockPerms.mockImplementation((rota: string) => (String(rota).includes("/mudanca") ? (r instanceof Error ? Promise.reject(r) : Promise.resolve(r)) : Promise.resolve({ is_owner: true })));

test("mudança pronta: vem primeiro na fila, leva à tela, e Agora não vale um dia só", async () => {
  mockModulos = new Set(["painel", "configuracoes", "mudanca"]);
  mockAuth.user.email_verified = false;
  comMudanca(PRONTA);
  const t = await montar();
  expect(qual(t)).toBe("mudanca");
  expect(texto(t)).toContain("Importação pronta. Confira 412 produtos.");
  await apertar(t, "aviso-agir");
  expect(mockPush).toHaveBeenCalledWith("/mudanca");
  await apertar(t, "aviso-agora-nao");
  expect(qual(t)).toBe("email");
  expect(foiAdiado("mudanca.lote-1", Date.now() + 20 * 3600_000, 1)).toBe(true);
  expect(foiAdiado("mudanca.lote-1", Date.now() + 25 * 3600_000, 1)).toBe(false);
});

test("sem mudança aberta, concluída, chave desligada ou servidor antigo: nada aparece, com uma pergunta só", async () => {
  mockModulos = new Set(["painel", "configuracoes", "mudanca"]);
  for (const r of [{ ligada: true, mudanca: null }, { ...PRONTA, mudanca: { ...PRONTA.mudanca, situacao: "concluida", produtos: contagem(0) } }, { ligada: false, mudanca: null }, Object.assign(new Error("404"), { status: 404 })]) {
    mockPerms.mockClear(); comMudanca(r);
    expect(qual(await montar())).toBeNull();
    expect(pedidosDaMudanca()).toBe(1);
  }
});

test("quem não cuida de estoque, clientes nem vendas não pergunta; Todas as lojas também não", async () => {
  comMudanca(PRONTA);
  expect(qual(await montar())).toBeNull();
  mockModulos = new Set(["painel", "mudanca"]); mockAuth.consolidatedView = true;
  expect(qual(await montar())).toBeNull();
  expect(pedidosDaMudanca()).toBe(0);
});
