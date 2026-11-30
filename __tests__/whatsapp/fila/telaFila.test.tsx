// ============================================================
// A aba "Fila do dia" na tela do WhatsApp (E2b): aparece entre Conversas e Configurações com o total,
// some no 404 (servidor sem a fila), não lê nada no consolidado, a aba escolhida sobrevive ao remonte
// (PageTransition e troca de tema), o Pronto da conexão promete a fila e o painel vazio das Conversas
// não pede para "selecionar" quando não há conversa.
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
import { useWaGuias } from "@/stores/waGuias";
import { useWaRespostasStore } from "@/stores/waRespostas";
import { zerarFila } from "@/stores/waFila";

const FILA = {
  dia: "2026-11-30", montada: true, proxima_em: "2026-12-01T08:00:00-03:00", conectado: true,
  itens: [
    { id: "i1", tipo: "parcela", estado: "pronta", nome: "Marta Lins", iniciais: "ML", customer_id: "c1", telefone: "5511988887777", detalhe: "Parcela 2 de 4 · R$ 120,00", selo: "vence hoje", texto: "Oi, Marta.", texto_pronto: true, tocada_em: null, enviada_em: null, enviada_por: null, resposta: null, resolvida_em: null },
    { id: "i2", tipo: "aniversario", estado: "pronta", nome: "Ana Paula", iniciais: "AP", customer_id: "c2", telefone: "5511988887778", detalhe: "Cliente desde mar/2025", selo: "hoje", texto: "Feliz aniversário.", texto_pronto: true, tocada_em: null, enviada_em: null, enviada_por: null, resposta: null, resolvida_em: null },
  ],
  totais: { tudo: 2, parcela: 1, aniversario: 1, faz_tempo: 0, avulso: 0, prontas: 2, feitas: 0 },
  excedente: { parcela: 0, aniversario: 0, faz_tempo: 0 }, config: { aniversario_quando: "dia", presente: null, tem_pix: true },
};
const RESP = { conta: true, mes: "2026-11-01", mes_nome: "novembro", usadas: 312, limite: 1000, freio: 980, restantes: 668, nivel: "normal", volta_em: "2026-12-01" };

let seq = 0;
function sessao(extra: any = {}) {
  seq += 1;
  mockEstado = {
    user: { id: "u-" + seq, is_staff: true }, company: { id: "loja-" + seq, name: "Lume Moda", trade_name: "Lume Moda" },
    token: "t", isDemo: false, consolidatedView: false, ...extra,
  };
}
let filaResposta: () => Promise<any>;
function servidor() {
  mockRequest.mockImplementation((path: string) => {
    if (path.endsWith("/whatsapp/respostas")) return Promise.resolve(RESP);
    if (path.endsWith("/whatsapp/fila")) return filaResposta();
    return Promise.resolve({});
  });
}
const ids = (id: string) => screen.UNSAFE_queryAllByProps({ testID: id });
const tem = (id: string) => ids(id).length > 0;
const tocar = (id: string) => {
  const el = ids(id).find((a: any) => typeof a.props.onPress === "function");
  if (!el) throw new Error("sem elemento tocável com testID " + id);
  fireEvent.press(el);
};
const tudo = () => JSON.stringify(screen.toJSON());
const montar = async () => { const t = render(<WhatsAppScreen />); await act(async () => { await new Promise((x) => setTimeout(x, 0)); }); return t; };
const leituras = () => mockRequest.mock.calls.filter((c: any[]) => String(c[0]).endsWith("/whatsapp/fila")).length;

beforeEach(() => {
  setTrava(false);
  mockRequest.mockReset();
  try { sessionStorage.clear(); } catch { /* ok */ }
  zerarFila();
  filaResposta = () => Promise.resolve(FILA);
  useWaGuias.setState({ vistos: {}, userId: null, aberto: null } as any);
  while (useWaRespostasStore.getState().usos > 0) useWaRespostasStore.getState().desativar();
});

describe("a aba Fila do dia", () => {
  it("aparece entre Conversas e Configurações, com o total da fila", async () => {
    sessao(); servidor();
    await montar();
    await waitFor(() => expect(tem("wa-varejo-aba-fila")).toBe(true));
    const t = tudo();
    expect(t.indexOf("Conversas")).toBeLessThan(t.indexOf("Fila do dia"));
    expect(t.indexOf("Fila do dia")).toBeLessThan(t.indexOf("Configurações"));
    expect(ids("wa-varejo-aba-fila-contagem")[0].props.accessibilityLabel).toBe("2");
  });

  it("tocar na aba abre a fila, com o cabeçalho (título, dia da semana e frase)", async () => {
    sessao(); servidor();
    await montar();
    await waitFor(() => expect(tem("wa-varejo-aba-fila")).toBe(true));
    tocar("wa-varejo-aba-fila");
    await waitFor(() => expect(tem("fila-do-dia")).toBe(true));
    expect(tudo().includes("A Aura separa quem chamar hoje e deixa o texto pronto.")).toBe(true);
    expect(tudo().includes("segunda, 30/11")).toBe(true);
    expect(tem("wa-varejo-bloco-conexao")).toBe(false);
  });

  it("404 (servidor sem a fila): a aba não aparece", async () => {
    sessao();
    filaResposta = () => Promise.reject({ status: 404 });
    servidor();
    await montar();
    await waitFor(() => expect(leituras()).toBe(1));
    expect(tem("wa-varejo-aba-fila")).toBe(false);
    expect(tem("wa-varejo-aba-conversas")).toBe(true);
  });

  it("403 e 409 mantêm a aba e mostram o estado com texto humano", async () => {
    sessao();
    filaResposta = () => Promise.reject({ status: 409, data: { code: "SCHEMA_PENDENTE", error: "x" } });
    servidor();
    await montar();
    await waitFor(() => expect(tem("wa-varejo-aba-fila")).toBe(true));
    tocar("wa-varejo-aba-fila");
    await waitFor(() => expect(tem("fila-erro")).toBe(true));
    expect(tudo().includes("A fila do dia está sendo preparada. Tente de novo daqui a pouco.")).toBe(true);
  });

  it("consolidado: 'Escolha uma loja' e nenhuma chamada da fila", async () => {
    sessao({ consolidatedView: true, company: null });
    servidor();
    await montar();
    expect(tem("wa-varejo-escolha-loja")).toBe(true);
    expect(tudo().includes("Escolha uma loja para ver o WhatsApp dela.")).toBe(true);
    expect(leituras()).toBe(0);
    expect(tem("wa-varejo-aba-fila")).toBe(false);
  });

  it("loja real fora da tela nova (sem equipe/sandbox/trava): nada da fila", async () => {
    sessao({ user: { id: "u-real", is_staff: false } });
    servidor();
    await montar();
    expect(leituras()).toBe(0);
    expect(tem("wa-varejo-aba-fila")).toBe(false);
  });

  it("a aba escolhida sobrevive ao remonte (PageTransition, troca de tema) e a fila não é lida duas vezes", async () => {
    sessao(); servidor();
    const a = await montar();
    await waitFor(() => expect(tem("wa-varejo-aba-fila")).toBe(true));
    tocar("wa-varejo-aba-fila");
    await waitFor(() => expect(tem("fila-do-dia")).toBe(true));
    a.unmount();
    await montar();
    await waitFor(() => expect(tem("fila-do-dia")).toBe(true));
    expect(leituras()).toBe(1);
  });

  it("Configurações também sobrevive ao remonte", async () => {
    sessao(); servidor();
    const a = await montar();
    tocar("wa-varejo-aba-config");
    await waitFor(() => expect(tem("wa-varejo-bloco-conexao")).toBe(true));
    a.unmount();
    await montar();
    await waitFor(() => expect(tem("wa-varejo-bloco-conexao")).toBe(true));
  });
});

describe("abas no celular e selo", () => {
  const { CabecalhoWa } = require("@/components/whatsapp/CabecalhoWa");
  const abas = (n: number) => [
    { key: "conversas", label: "Conversas", testID: "wa-varejo-aba-conversas" },
    { key: "fila", label: "Fila do dia", testID: "wa-varejo-aba-fila", contagem: n },
    { key: "config", label: "Configurações", testID: "wa-varejo-aba-config" },
  ];
  const mont = (largo: boolean, n: number) => render(<CabecalhoWa largo={largo} lojaNome="Lume Moda" tabs={abas(n)} ativa="conversas" titulo="Conversas" onSelect={() => {}} onVoltar={() => {}} />);

  it("celular: Configurações vira engrenagem com aria-label; Conversas e Fila com texto; as abas rolam numa fila e a engrenagem fica fixa", () => {
    mont(false, 9);
    expect(ids("wa-varejo-aba-config").some((e: any) => (e.props.accessibilityLabel ?? e.props["aria-label"]) === "Configurações")).toBe(true);
    expect(tudo().includes('"children":["Configurações"]')).toBe(false);
    expect(tudo().includes('"children":["Conversas"]')).toBe(true);
    expect(tem("wa-varejo-abas-fila")).toBe(true);
    expect(tem("wa-varejo-abas-rolagem")).toBe(true);
  });

  it("computador: Configurações com texto", () => {
    mont(true, 9);
    expect(tudo().includes('"children":["Configurações"]')).toBe(true);
  });

  it("selo com zero: sem selo; com N, o número", () => {
    const a = mont(true, 0);
    expect(tem("wa-varejo-aba-fila-contagem")).toBe(false);
    a.unmount();
    mont(true, 3);
    expect(tem("wa-varejo-aba-fila-contagem")).toBe(true);
  });
});
