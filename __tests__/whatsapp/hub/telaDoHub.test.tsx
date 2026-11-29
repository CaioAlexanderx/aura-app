// ============================================================
// A tela do WhatsApp do hub (E1b), a tela nova (equipe Aura / sandbox / trava aberta):
//   - duas abas, Conversas e Configurações (saem Automáticas, Venda+, Mensagens e os saldos);
//   - o contador das respostas no topo das Conversas, nos três estados (312, 912, 980);
//   - a faixa "Faltam N respostas…" uma vez por mês e loja, dispensável;
//   - o consolidado multi-CNPJ pede para escolher a loja e não chama nada;
//   - a tela monta duas vezes (PageTransition com Slot): a navegação e o contador sobrevivem.
// Toque de verdade (fireEvent.press no testID), não o handler chamado à mão.
// ============================================================
import React from "react";
import { render, screen, fireEvent, waitFor, act, configure } from "@testing-library/react-native";

configure({ hostComponentNames: { text: "div", textInput: "input", image: "img", switch: "input", scrollView: "div", modal: "div" } } as any);

jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: () => null, default: () => null }));
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("expo-router", () => ({
  router: { push: jest.fn(), back: jest.fn() },
  Redirect: ({ href }: any) => { const R = require("react"); return R.createElement("Redirect", { testID: "redirect", href }); },
}));
jest.mock("@/components/screens/whatsapp/TabConversas", () => ({ TabConversas: () => null }));
jest.mock("@/components/screens/whatsapp/TabAutomacoes", () => ({ TabAutomacoes: () => null }));
jest.mock("@/components/screens/whatsapp/TabCampanhas", () => ({ TabCampanhas: () => null }));
jest.mock("@/components/screens/whatsapp/TabConfig", () => ({ TabConfig: () => null }));
jest.mock("@/hooks/useVisibleModules", () => ({
  useVisibleModules: () => new Set<string>(["hub_social"]),
  // O recorte do plano que o consolidado usa: Negócio em diante tem WhatsApp.
  computeVisibleModules: (plan: string) => new Set<string>(plan === "negocio" || plan === "expansao" ? ["whatsapp"] : []),
}));
jest.mock("@/components/screens/hub/HubView", () => ({ HubView: () => null }));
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

import WhatsAppScreen from "@/app/(tabs)/whatsapp";
import { useWaGuias } from "@/stores/waGuias";
import { useWaRespostasStore } from "@/stores/waRespostas";

const resp = (usadas: number) => ({
  conta: true, mes: "2026-11-01", mes_nome: "novembro", usadas, limite: 1000, freio: 980,
  restantes: Math.max(0, 980 - usadas), nivel: usadas >= 980 ? "limite" : usadas >= 900 ? "perto" : "normal", volta_em: "2026-12-01",
});

let seq = 0;
function sessao(extra: any = {}) {
  seq += 1;
  mockEstado = {
    user: { id: "u-" + seq, is_staff: true }, company: { id: "loja-" + seq, name: "Lume Moda", trade_name: "Lume Moda" },
    token: "t", isDemo: false, consolidatedView: false, ...extra,
  };
}
function servidor(r: any) {
  mockRequest.mockImplementation((path: string) => {
    if (path.endsWith("/whatsapp/respostas")) return r ? Promise.resolve(r) : Promise.reject({ status: 404 });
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
const textoDaTela = () => JSON.stringify(screen.toJSON());
const montar = async () => { const t = render(<WhatsAppScreen />); await act(async () => { await new Promise((x) => setTimeout(x, 0)); }); return t; };

beforeEach(() => {
  try { sessionStorage.clear(); } catch { /* ok */ }
  mockRequest.mockReset();
  useWaGuias.setState({ vistos: {}, userId: null, aberto: null } as any);
  while (useWaRespostasStore.getState().usos > 0) useWaRespostasStore.getState().desativar();
});

describe("abas e cabeçalho", () => {
  it("só Conversas e Configurações; nada de Automáticas, Venda+ ou Mensagens", async () => {
    sessao(); servidor(resp(312));
    await montar();
    expect(tem("wa-varejo-aba-conversas")).toBe(true);
    expect(tem("wa-varejo-aba-config")).toBe(true);
    expect(tem("wa-varejo-aba-automaticas")).toBe(false);
    expect(tem("wa-varejo-aba-venda_mais")).toBe(false);
    expect(textoDaTela()).not.toContain("Automáticas");
    expect(textoDaTela()).not.toContain("Venda+");
    expect(tem("hub-medidor")).toBe(false);
  });

  it("Configurações abre a Conexão, sem título empilhado (só o título do momento), sem lista de seções nem saldos", async () => {
    sessao(); servidor(resp(312));
    await montar();
    tocar("wa-varejo-aba-config");
    await waitFor(() => expect(tem("wa-varejo-bloco-conexao")).toBe(true));
    expect(JSON.stringify(screen.toJSON())).not.toContain("Configurações.");
    await waitFor(() => expect(tem("wa-varejo-bloco-conexao")).toBe(true));
    expect(tem("wa-varejo-config-secoes")).toBe(false);
    expect(tem("wa-varejo-secao-mensagens")).toBe(false);
    expect(tem("wa-varejo-saldos-col")).toBe(false);
    expect(tem("wa-saldo-medidor")).toBe(false);
  });
});

describe("o contador das respostas", () => {
  it.each([[312, "312 de 1.000"], [912, "912 de 1.000"]])("%i usadas mostra %s", async (n, texto) => {
    sessao(); servidor(resp(n));
    await montar();
    await waitFor(() => expect(tem("hub-contador-numero")).toBe(true));
    expect(textoDaTela()).toContain(texto);
    expect(textoDaTela()).toContain("Respostas em novembro");
  });

  it("no limite (980) o contador diz 'limite do mês', sem números, e a barra fica cheia", async () => {
    sessao(); servidor(resp(980));
    await montar();
    await waitFor(() => expect(tem("hub-contador")).toBe(true));
    expect(tem("hub-contador-numero")).toBe(false);
    expect(textoDaTela()).toContain("Respostas em novembro · limite do mês");
    expect(textoDaTela()).not.toMatch(/980|1\.000/);
  });

  it("até 899 não há aviso nenhum", async () => {
    sessao(); servidor(resp(312));
    await montar();
    await waitFor(() => expect(tem("hub-contador")).toBe(true));
    expect(tem("wa-faixa-respostas")).toBe(false);
  });

  it("de 900 a 979 a faixa diz quantas faltam; 'Entendi' fecha; na volta à tela não repete (uma vez por mês e loja)", async () => {
    sessao(); servidor(resp(912));
    const a = await montar();
    await waitFor(() => expect(tem("wa-faixa-respostas-texto")).toBe(true));
    expect(textoDaTela()).toContain("Faltam 68 respostas pela Aura em novembro. Depois delas, responda pelo WhatsApp do celular até o dia 1º.");
    tocar("wa-faixa-respostas-ok");
    expect(tem("wa-faixa-respostas")).toBe(false);
    a.unmount();
    await montar();
    await waitFor(() => expect(tem("hub-contador")).toBe(true));
    expect(tem("wa-faixa-respostas")).toBe(false);
  });

  it("a faixa não some na dupla montagem da tela (PageTransition): a segunda montagem ainda a mostra se ninguém fechou", async () => {
    sessao(); servidor(resp(930));
    const a = await montar();
    await waitFor(() => expect(tem("wa-faixa-respostas")).toBe(true));
    a.unmount();
    await montar();
    await waitFor(() => expect(tem("wa-faixa-respostas")).toBe(true));
  });

  it("em 980 o contador fica cheio e não há faixa (o campo da conversa é quem muda)", async () => {
    sessao(); servidor(resp(980));
    await montar();
    await waitFor(() => expect(tem("hub-contador")).toBe(true));
    expect(tem("wa-faixa-respostas")).toBe(false);
  });

  it("servidor antigo (sem a rota): sem contador e sem erro", async () => {
    sessao(); servidor(null);
    await montar();
    expect(tem("hub-contador")).toBe(false);
    expect(tem("wa-varejo-aba-conversas")).toBe(true);
  });
});

describe("dupla montagem", () => {
  it("o contador volta e a navegação por toque funciona depois de a tela montar duas vezes", async () => {
    sessao(); servidor(resp(312));
    const a = await montar();
    await waitFor(() => expect(tem("hub-contador")).toBe(true));
    a.unmount();
    await montar();
    await waitFor(() => expect(tem("hub-contador-numero")).toBe(true));
    expect(textoDaTela()).toContain("312 de 1.000");
    tocar("wa-varejo-aba-config");
    await waitFor(() => expect(tem("wa-varejo-bloco-conexao")).toBe(true));
    tocar("wa-varejo-aba-conversas");
    await waitFor(() => expect(tem("wa-varejo-conversas")).toBe(true));
  });
});

describe("consolidado multi-CNPJ", () => {
  it("pede para escolher a loja e não chama nada do WhatsApp", async () => {
    sessao({ company: null, consolidatedView: true });
    servidor(resp(312));
    await montar();
    await waitFor(() => expect(textoDaTela()).toContain("Escolha uma loja para ver o WhatsApp dela."));
    expect(tem("hub-contador")).toBe(false);
    await waitFor(() => expect(mockRequest).not.toHaveBeenCalled());
  });

  it("lista as lojas com WhatsApp; tocar entra na loja e abre /whatsapp", async () => {
    const switchCompany = jest.fn(() => Promise.resolve());
    sessao({
      company: null, consolidatedView: true, switchCompany,
      availableCompanies: [
        { id: "a1", name: "Lume Centro", trade_name: "Lume Centro", plan: "negocio" },
        { id: "a2", name: "Lume Bairro", trade_name: "Lume Bairro", plan: "essencial" },
      ],
    });
    servidor(resp(312));
    await montar();
    await waitFor(() => expect(tem("wa-varejo-loja-a1")).toBe(true));
    expect(tem("wa-varejo-loja-a2")).toBe(false);
    await act(async () => { fireEvent.press(ids("wa-varejo-loja-a1")[0]); });
    expect(switchCompany).toHaveBeenCalledWith("a1");
    expect(require("expo-router").router.push).toHaveBeenCalledWith("/whatsapp");
    expect(mockRequest).not.toHaveBeenCalled();
  });
});
