// ============================================================
// Configurações › Papéis da loja na tela do WhatsApp (E5): nasce uma segunda seção ao lado da Conexão (que segue
// a primeira e a padrão); 404 ou corpo sem os papéis = só a Conexão, sem lista; consolidado e loja real (trava
// fechada) não leem nada.
// ============================================================
import React from "react";
import { render, screen, fireEvent, waitFor, act, configure } from "@testing-library/react-native";

configure({ hostComponentNames: { text: "div", textInput: "input", image: "img", switch: "input", scrollView: "div", modal: "div" } } as any);

jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: () => null, default: () => null }));
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("@/components/QrCode", () => ({ QrCode: () => null }));
jest.mock("expo-router", () => ({
  router: { push: jest.fn(), back: jest.fn() },
  Redirect: ({ href }: any) => { const R = require("react"); return R.createElement("Redirect", { testID: "redirect", href }); },
}));
jest.mock("@/components/screens/whatsapp/TabConversas", () => ({ TabConversas: () => null }));
jest.mock("@/components/screens/whatsapp/TabAutomacoes", () => ({ TabAutomacoes: () => null }));
jest.mock("@/components/screens/whatsapp/TabCampanhas", () => ({ TabCampanhas: () => null }));
jest.mock("@/components/screens/whatsapp/TabConfig", () => ({ TabConfig: () => null }));
jest.mock("@/hooks/useVisibleModules", () => ({ useVisibleModules: () => new Set<string>(["hub_social"]) }));
jest.mock("@/components/screens/hub/HubView", () => ({ HubView: () => { const R = require("react"); return R.createElement("div", { "data-testid": "hubview" }); } }));
jest.mock("@/hooks/useWhatsApp", () => ({
  useWhatsApp: () => ({
    conversations: [], messages: [], automations: [], campaigns: [], unreadCount: 0, openCount: 0, activeAutomations: 0, totalSent: 0,
    isConnected: false, isDemo: false, isLoading: false, toggleAutomation: jest.fn(), sendMessage: jest.fn(),
  }),
}));
jest.mock("@/services/companiesApi", () => ({ companiesApi: { getProfile: () => Promise.resolve({ trade_name: "Lume Moda" }) } }));

const mockStatus: any = { connected: true, phone_display: "5511987650000", queue: {}, schema_pending: false, usage: { month_sent: 0 }, coexistence: true };
jest.mock("@/hooks/useWaVarejo", () => ({
  useWaVarejo: () => ({
    status: mockStatus, statusLoading: false, templates: [], templatesLoading: false, templatesNotConnected: false, templatesError: null,
    outbox: [], outboxLoading: false, outboxNotConnected: false, outboxError: null,
    reloadStatus: jest.fn(), reloadTemplates: jest.fn(), reloadOutbox: jest.fn(), reloadAll: jest.fn(),
  }),
}));

let mockEstado: any;
jest.mock("@/stores/auth", () => ({
  useAuthStore: Object.assign(
    (selector?: any) => (typeof selector === "function" ? selector(mockEstado) : mockEstado),
    { getState: () => ({ token: "t", refreshMe: () => Promise.resolve() }) },
  ),
}));

const mockRequest = jest.fn();
jest.mock("@/services/api", () => ({ request: (...a: any[]) => mockRequest(...a), ApiError: class extends Error {} }));

// A trava do WhatsApp oficial, simulada FECHADA (desde a virada a constante é true): estes testes cobrem o mecanismo
// (equipe Aura e sandbox à frente da loja comum). A loja comum com a trava aberta está em varejo/viradaLojaComum.test.tsx.
jest.mock("@/utils/whatsappOficialLiberado", () => require("../../helpers/travaSimulada").moduloComTrava(jest.requireActual("@/utils/whatsappOficialLiberado")));
import { setTrava } from "../../helpers/travaSimulada";
import WhatsAppScreen from "@/app/(tabs)/whatsapp";
import { CabecalhoWa } from "@/components/whatsapp/CabecalhoWa";
import { useWaGuias } from "@/stores/waGuias";
import { useWaRespostasStore } from "@/stores/waRespostas";
import { zerarFila } from "@/stores/waFila";
import { zerarRespostasAura } from "@/stores/waRespostasAura";
import { zerarPapeis } from "@/stores/waPapeis";

const PAPEIS = {
  cupom: { ligado: true, sai: true, motivo: null }, carne: { ligado: true, sai: false, motivo: "Sai quando a resposta de Pix da parcela estiver ligada." },
  cartaz: { disponivel: true, url: "https://wa.me/5511987650000", telefone: "5511987650000", loja: "Lume Moda" },
};

let seq = 0;
function sessao(extra: any = {}) {
  seq += 1;
  mockEstado = {
    user: { id: "u-" + seq, is_staff: true }, company: { id: "loja-" + seq, name: "Lume Moda", trade_name: "Lume Moda" },
    token: "t", isDemo: false, consolidatedView: false, ...extra,
  };
}
let papeis: () => Promise<any>;
function servidor() {
  mockRequest.mockImplementation((path: string) => {
    if (path.endsWith("/whatsapp/papeis")) return papeis();
    if (path.endsWith("/whatsapp/respostas")) return Promise.resolve({ conta: true, mes: "2026-11-01", mes_nome: "novembro", usadas: 3, limite: 1000, freio: 980, restantes: 997, nivel: "normal", volta_em: "2026-12-01" });
    return Promise.reject({ status: 404 });
  });
}
const ids = (id: string) => screen.UNSAFE_queryAllByProps({ testID: id });
const tem = (id: string) => ids(id).length > 0;
const tocar = (id: string) => {
  const el = ids(id).find((a: any) => typeof a.props.onPress === "function");
  if (!el) throw new Error("sem elemento tocável com testID " + id);
  fireEvent.press(el);
};
const montar = async () => { const t = render(<WhatsAppScreen />); await act(async () => { await new Promise((x) => setTimeout(x, 0)); }); return t; };
const leituras = () => mockRequest.mock.calls.filter((c: any[]) => String(c[0]).endsWith("/whatsapp/papeis")).length;

beforeEach(() => {
  setTrava(false);
  mockRequest.mockReset();
  try { sessionStorage.clear(); } catch { /* ok */ }
  zerarFila(); zerarRespostasAura(); zerarPapeis();
  papeis = () => Promise.resolve(PAPEIS);
  useWaGuias.setState({ vistos: {}, userId: null, aberto: null } as any);
  while (useWaRespostasStore.getState().usos > 0) useWaRespostasStore.getState().desativar();
});

describe("Configurações › Papéis da loja", () => {
  it("nasce a segunda seção ao lado da Conexão; a Conexão segue como a primeira e a padrão", async () => {
    sessao(); servidor();
    await montar();
    await waitFor(() => expect(tem("wa-varejo-aba-config")).toBe(true));
    tocar("wa-varejo-aba-config");
    await waitFor(() => expect(tem("wa-varejo-secao-papeis")).toBe(true));
    expect(tem("wa-varejo-secao-conexao")).toBe(true);
    expect(tem("wa-varejo-bloco-conexao")).toBe(true);
    expect(tem("papeis-da-loja")).toBe(false);
    tocar("wa-varejo-secao-papeis");
    await waitFor(() => expect(tem("papeis-da-loja")).toBe(true));
    expect(tem("wa-varejo-bloco-conexao")).toBe(false);
    expect(JSON.stringify(screen.toJSON())).toContain("QR no cupom da venda");
    expect(JSON.stringify(screen.toJSON())).toContain("Sai quando a resposta de Pix da parcela estiver ligada.");
    // volta à Conexão sem perder nada
    tocar("wa-varejo-secao-conexao");
    await waitFor(() => expect(tem("wa-varejo-bloco-conexao")).toBe(true));
  });

  it("404: só a Conexão, sem lista de seções", async () => {
    sessao(); servidor();
    papeis = () => Promise.reject({ status: 404 });
    await montar();
    await waitFor(() => expect(tem("wa-varejo-aba-config")).toBe(true));
    tocar("wa-varejo-aba-config");
    await waitFor(() => expect(tem("wa-varejo-bloco-conexao")).toBe(true));
    await act(async () => { await new Promise((x) => setTimeout(x, 0)); });
    expect(tem("wa-varejo-secao-papeis")).toBe(false);
    expect(tem("wa-varejo-config-secoes")).toBe(false);
  });

  it("corpo sem os papéis: também some", async () => {
    sessao(); servidor();
    papeis = () => Promise.resolve({ ok: true });
    await montar();
    tocar("wa-varejo-aba-config");
    await waitFor(() => expect(tem("wa-varejo-bloco-conexao")).toBe(true));
    await act(async () => { await new Promise((x) => setTimeout(x, 0)); });
    expect(tem("wa-varejo-secao-papeis")).toBe(false);
  });

  it.each([[409, { code: "SCHEMA_PENDENTE" }], [500, {}], [null, null]])("primeira leitura que falha (%s): a seção fica, com 'Tentar de novo'", async (status, data) => {
    sessao(); servidor();
    papeis = () => Promise.reject(status === null ? new Error("Network request failed") : { status, data });
    await montar();
    tocar("wa-varejo-aba-config");
    await waitFor(() => expect(tem("wa-varejo-secao-papeis")).toBe(true));
    tocar("wa-varejo-secao-papeis");
    await waitFor(() => expect(tem("papeis-erro")).toBe(true));
    expect(JSON.stringify(screen.toJSON())).toContain("Não deu para carregar os papéis da loja.");
    await act(async () => { await new Promise((x) => setTimeout(x, 50)); });
    expect(leituras()).toBeLessThanOrEqual(3); // sem laço de leituras
    expect(tem("papeis-erro")).toBe(true);
    papeis = () => Promise.resolve(PAPEIS);
    tocar("papeis-tentar-de-novo");
    await waitFor(() => expect(tem("papeis-da-loja")).toBe(true));
  });

  it("403: sem a seção", async () => {
    sessao(); servidor();
    papeis = () => Promise.reject({ status: 403, data: { error: "x" } });
    await montar();
    tocar("wa-varejo-aba-config");
    await waitFor(() => expect(tem("wa-varejo-bloco-conexao")).toBe(true));
    await act(async () => { await new Promise((x) => setTimeout(x, 0)); });
    expect(tem("wa-varejo-secao-papeis")).toBe(false);
  });

  it("consolidado: nenhuma leitura e a tela pede para escolher uma loja", async () => {
    sessao({ consolidatedView: true, company: null }); servidor();
    await montar();
    expect(tem("wa-varejo-escolha-loja")).toBe(true);
    expect(leituras()).toBe(0);
  });

  it("loja real com a trava fechada (simulada) e já conectada: nenhuma leitura dos papéis e sem a seção deles", async () => {
    sessao({ user: { id: "u-real", is_staff: false } }); servidor();
    mockStatus.connected = true;
    await montar();
    await waitFor(() => expect(tem("wa-varejo-aba-config")).toBe(true));
    tocar("wa-varejo-aba-config");
    await waitFor(() => expect(tem("wa-varejo-bloco-conexao")).toBe(true));
    expect(tem("wa-varejo-secao-papeis")).toBe(false);
    // As seções antigas (Cobranças, Templates) saíram do código na virada.
    expect(tem("wa-varejo-secao-cobrancas")).toBe(false);
    expect(tem("wa-varejo-secao-templates")).toBe(false);
    expect(leituras()).toBe(0);
  });

  it("remonte (PageTransition): uma leitura só", async () => {
    sessao(); servidor();
    await montar();
    await montar();
    expect(leituras()).toBe(1);
  });
});
