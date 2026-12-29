// ============================================================
// A virada do WhatsApp para a loja comum (30/11/2026).
//
// WHATSAPP_OFICIAL_LIBERADO = true (a constante de verdade, sem simulação). Quem vê o
// WhatsApp deixou de ser a trava: é o servidor (company.whatsapp_loja → módulos). Este
// arquivo percorre o que uma LOJA COMUM (nem equipe Aura, nem sandbox) passa a ver:
//
//   - Negócio com o WhatsApp liberado (com e sem número conectado): a tela nova, sem as
//     seções antigas (Uso do mês, Autorização, Cobranças, Templates, link da régua);
//   - Essencial no período (fase bonus): idem, com a faixa dos 15 dias;
//   - Essencial fora do período (sem o módulo): volta ao Painel, e o "Chamar quem sumiu"
//     (wa.me) segue em Clientes e na rota antiga;
//   - consolidado: "Escolha uma loja" só com as lojas liberadas; sem nenhuma, Painel;
//   - ?aba=fila abre a Fila do dia (destino da antiga /clientes/reativacao);
//   - dojô e envio automático seguem como antes (ver whatsappOficialLiberado.test.tsx).
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";

jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: () => null, default: () => null }));
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));

var mockParams: any = {};
jest.mock("expo-router", () => ({
  router: { push: jest.fn(), back: jest.fn() },
  useLocalSearchParams: () => mockParams,
  Redirect: ({ href }: any) => require("react").createElement("Redirect", { testID: "redirect", href }),
}));

jest.mock("@/components/screens/whatsapp/TabConversas", () => ({ TabConversas: () => null }));
jest.mock("@/components/screens/whatsapp/TabAutomacoes", () => ({ TabAutomacoes: () => null }));
jest.mock("@/components/screens/whatsapp/TabCampanhas", () => ({ TabCampanhas: () => null }));
jest.mock("@/components/screens/whatsapp/TabConfig", () => ({ TabConfig: () => null }));
jest.mock("@/components/screens/hub/HubView", () => ({
  HubView: () => require("react").createElement("HubView", { testID: "hub-view" }),
}));
jest.mock("@/components/screens/hub/fila/FilaDoDia", () => ({
  FilaDoDia: () => require("react").createElement("FilaDoDia", { testID: "fila-do-dia" }),
  rotuloDoDia: () => "hoje",
}));
// Servidor sem os papéis, sem a fila e sem as respostas (404): só Conversas e Configurações.
jest.mock("@/services/papeisApi", () => ({ CHAVES_PAPEL: ["cupom", "carne"], papeisApi: { ler: () => Promise.reject({ status: 404 }), salvar: jest.fn() } }));
jest.mock("@/hooks/useClientesPrevia", () => ({ useClientesPrevia: () => [] }));

// A fila do dia: o servidor tem a fila (a aba existe) ou não (404).
var mockFilaExiste = true;
jest.mock("@/stores/waFila", () => {
  const real = jest.requireActual("@/stores/waFila");
  return {
    ...real,
    useWaFila: () => ({ estado: mockFilaExiste ? "ok" : "inexistente", fila: { dia: "2026-11-30", itens: [] } }),
    abaDaFilaExiste: (e: string) => e === "ok",
  };
});

// Os módulos que o servidor liberou para a loja (o hook real, em outros testes, mora em computeVisibleModules).
var mockModulos: string[] = [];
jest.mock("@/hooks/useVisibleModules", () => {
  const real = jest.requireActual("@/hooks/useVisibleModules");
  return { ...real, useVisibleModules: () => new Set(mockModulos) };
});

var mockEmpresa: any = {};
var mockConsolidado = false;
var mockLojas: any[] = [];
var mockUser: any = { id: "u-1", email: "dona@loja.com.br", is_staff: false };
jest.mock("@/stores/auth", () => ({
  useAuthStore: Object.assign(
    function (selector: any) {
      var state = {
        user: mockUser, company: mockConsolidado ? null : { id: "loja-1", name: "Loja Exemplo", ...mockEmpresa },
        token: "t", isDemo: false, consolidatedView: mockConsolidado, availableCompanies: mockLojas,
        loadCompanies: jest.fn(), switchCompany: jest.fn(),
      };
      return typeof selector === "function" ? selector(state) : state;
    },
    { getState: () => ({ token: "t" }) }
  ),
}));
jest.mock("@/hooks/useWhatsApp", () => ({
  useWhatsApp: () => ({
    conversations: [], messages: [], automations: [], campaigns: [], unreadCount: 0, openCount: 0,
    activeAutomations: 0, totalSent: 0, isConnected: false, isDemo: false, isLoading: false,
    toggleAutomation: jest.fn(), sendMessage: jest.fn(),
  }),
}));
jest.mock("@/hooks/useCustomers", () => ({ useCustomers: () => ({ customers: [], isLoading: false, plan: "negocio", consolidatedView: false, companyCount: 1 }) }));

var mockStatus: any = {
  connected: false, phone_display: null, waba_id: null, queue: {}, schema_pending: false, addon_active: true,
  usage: { today_sent: 0, month_sent: 0, daily_cap: 300 },
  embedded_signup: { app_id: "1", config_id: "cfg-1", graph_version: "v21.0" },
};
jest.mock("@/services/waApi", () => {
  const actual = jest.requireActual("@/services/waApi");
  return {
    ...actual,
    waApi: {
      getStatus: () => Promise.resolve(mockStatus), listTemplates: () => Promise.resolve({ data: [] }), listOutbox: () => Promise.resolve({ data: [] }),
      createTemplate: jest.fn(), syncTemplates: jest.fn(), connect: jest.fn(), disconnect: jest.fn(), getPreview: jest.fn(),
    },
  };
});

import WhatsAppScreen from "@/app/(tabs)/whatsapp";
import { WHATSAPP_OFICIAL_LIBERADO } from "@/utils/whatsappOficialLiberado";
import { computeVisibleModules } from "@/hooks/useVisibleModules";
import { lojasComWhatsapp } from "@/utils/whatsappConsolidado";

async function flush() { await act(async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); }); }
const tem = (t: any, id: string) => t.root.findAllByProps({ testID: id }).length > 0;
const achar = (t: any, id: string) => t.root.findAllByProps({ testID: id })[0];
const toque = async (t: any, id: string) => { await act(async () => { achar(t, id).props.onPress(); }); await flush(); };
async function montar() { let t: any; await act(async () => { t = renderer.create(<WhatsAppScreen />); }); await flush(); return t; }

// O que a loja de antes da virada via e saiu do código.
const ANTIGAS = ["wa-varejo-uso", "wa-varejo-ir-para-regua", "wa-varejo-secao-cobrancas", "wa-varejo-secao-templates", "wa-varejo-fila", "wa-marketing-consentimento"];

beforeEach(() => {
  try { sessionStorage.clear(); } catch { /* ok */ }
  mockParams = {};
  mockModulos = [];
  mockEmpresa = {};
  mockConsolidado = false;
  mockLojas = [];
  mockUser = { id: "u-1", email: "dona@loja.com.br", is_staff: false };
  mockStatus = { ...mockStatus, connected: false };
});

describe("a virada: a constante e a loja comum", () => {
  it("a constante de verdade está ligada", () => {
    expect(WHATSAPP_OFICIAL_LIBERADO).toBe(true);
  });

  it("Negócio com o WhatsApp liberado, sem número: a tela nova, na Conexão, com o Conectar e sem as seções antigas", async () => {
    mockModulos = ["whatsapp"];
    const t = await montar();
    expect(tem(t, "redirect")).toBe(false);
    expect(tem(t, "wa-varejo-real")).toBe(true);
    expect(tem(t, "wa-varejo-cabecalho")).toBe(true);
    expect(tem(t, "wa-varejo-conectar")).toBe(true);
    ANTIGAS.forEach((id) => expect(tem(t, id)).toBe(false));
    t.unmount();
  });

  it("Negócio com o WhatsApp e as Conversas, número conectado: abre em Conversas; Configurações sem as seções antigas", async () => {
    mockModulos = ["whatsapp", "hub_social"];
    mockStatus = { ...mockStatus, connected: true, phone_display: "5511912345678" };
    const t = await montar();
    expect(tem(t, "wa-varejo-conversas")).toBe(true);
    expect(tem(t, "hub-view")).toBe(true);
    await toque(t, "wa-varejo-aba-config");
    expect(tem(t, "wa-varejo-bloco-conexao")).toBe(true);
    ANTIGAS.forEach((id) => expect(tem(t, id)).toBe(false));
    expect(JSON.stringify(t.toJSON())).not.toMatch(/Uso do mês|Autorização das clientes|Configurações do Crediário|Templates|Cobranças/);
    t.unmount();
  });

  it("Essencial fora do período (sem o módulo whatsapp): volta ao Painel, com ou sem número", async () => {
    for (const connected of [false, true]) {
      mockModulos = [];
      mockStatus = { ...mockStatus, connected };
      const t = await montar();
      expect(achar(t, "redirect").props.href).toBe("/");
      expect(tem(t, "wa-varejo-real")).toBe(false);
      t.unmount();
    }
  });

  it("Essencial no período (o servidor liberou, fase bonus): a tela abre com a faixa dos 15 dias", async () => {
    mockModulos = ["whatsapp", "hub_social"];
    mockEmpresa = { plan: "essencial", whatsapp_loja: { liberado: true, fase: "bonus", bonus_ate: "2099-12-31T23:59:59Z" } };
    const t = await montar();
    expect(tem(t, "redirect")).toBe(false);
    expect(tem(t, "wa-varejo-conversas")).toBe(true);
    expect(tem(t, "wa-faixa-14-dias")).toBe(true);
    t.unmount();
  });

  it("?aba=fila abre a Fila do dia (o destino da antiga /clientes/reativacao), mesmo com outra aba guardada", async () => {
    mockModulos = ["whatsapp", "hub_social"];
    mockParams = { aba: "fila" };
    mockFilaExiste = true;
    const t = await montar();
    expect(tem(t, "redirect")).toBe(false);
    expect(tem(t, "fila-do-dia")).toBe(true);
    expect(tem(t, "hub-view")).toBe(false);
    t.unmount();
  });

  it("?aba=fila com um servidor sem a fila: cai nas Conversas, sem quebrar", async () => {
    mockModulos = ["whatsapp", "hub_social"];
    mockParams = { aba: "fila" };
    mockFilaExiste = false;
    const t = await montar();
    expect(tem(t, "fila-do-dia")).toBe(false);
    expect(tem(t, "hub-view")).toBe(true);
    t.unmount();
    mockFilaExiste = true;
  });

  it("consolidado: 'Escolha uma loja' só com as lojas liberadas", async () => {
    mockConsolidado = true;
    mockLojas = [
      { id: "a", plan: "negocio", trade_name: "Loja A" },
      { id: "b", plan: "essencial", trade_name: "Loja B" },
      { id: "c", plan: "essencial", trade_name: "Loja C", whatsapp_loja: { liberado: true } },
    ];
    mockModulos = ["whatsapp"];
    const t = await montar();
    expect(tem(t, "wa-varejo-escolha-loja")).toBe(true);
    expect(tem(t, "wa-varejo-loja-a")).toBe(true);
    expect(tem(t, "wa-varejo-loja-b")).toBe(false);
    expect(tem(t, "wa-varejo-loja-c")).toBe(true);
    t.unmount();
  });

  it("consolidado, membro sem a permissão do WhatsApp: volta ao Painel, mesmo com loja liberada", async () => {
    mockConsolidado = true;
    mockLojas = [{ id: "a", plan: "negocio", trade_name: "Loja A" }];
    mockModulos = ["painel", "vendas"];
    const t = await montar();
    expect(achar(t, "redirect").props.href).toBe("/");
    t.unmount();
  });

  it("consolidado sem nenhuma loja liberada: volta ao Painel (nada de tela vazia)", async () => {
    mockConsolidado = true;
    mockLojas = [{ id: "b", plan: "essencial" }, { id: "d", plan: "essencial", whatsapp_loja: { liberado: false } }];
    mockModulos = [];
    const t = await montar();
    expect(achar(t, "redirect").props.href).toBe("/");
    t.unmount();
  });
});

describe("quem o servidor libera (módulos), com a trava ligada", () => {
  const plano = (p: string, wl?: any) => computeVisibleModules(p, null, null, wl);

  it("Essencial fechado/encerrado e fora do período: sem WhatsApp nem Conversas; bônus e teste: com os dois", () => {
    expect(plano("essencial").has("whatsapp")).toBe(false);
    expect(plano("essencial", { liberado: false, fase: "fechado" }).has("whatsapp")).toBe(false);
    expect(plano("essencial", { liberado: false, fase: "encerrado" }).has("whatsapp")).toBe(false);
    for (const fase of ["bonus", "teste"]) {
      const m = plano("essencial", { liberado: true, fase });
      expect(m.has("whatsapp") && m.has("hub_social")).toBe(true);
    }
  });

  it("Negócio sem o campo whatsapp_loja (servidor antigo, erro): segue pelo plano, como na main", () => {
    expect(plano("negocio").has("whatsapp")).toBe(true);
    expect(plano("negocio", null).has("whatsapp")).toBe(true);
  });

  it("o servidor fecha o que o plano abriria (liberado: false)", () => {
    expect(plano("negocio", { liberado: false, fase: "fechado" }).has("whatsapp")).toBe(false);
  });

  it("consolidado: as lojas do grupo que têm o WhatsApp", () => {
    const com = [{ id: "a", plan: "essencial" }, { id: "b", plan: "essencial", whatsapp_loja: { liberado: false } }, { id: "c", plan: "negocio" }];
    expect(lojasComWhatsapp(com).map((l) => l.id)).toEqual(["c"]);
  });
});
