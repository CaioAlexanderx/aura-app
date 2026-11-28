// ============================================================
// A aba WhatsApp do varejo deixou de ser maquete (Fase 6i).
//
// O que estes testes seguram:
//
// 1. company REAL nunca vê mock. A tela antiga tinha conversas,
//    automações e campanhas inventadas em MOCK_*; um lojista lendo
//    "1.248 mensagens enviadas" que nunca existiram é pior que uma tela
//    vazia. Mock agora é privilégio do modo demonstração.
// 2. O modo demonstração continua inteiro — é o que o vendedor mostra.
// 3. A fila da aba Cobranças mostra o crediário e SÓ ele: a mesma rota
//    /outbox devolve também a mensalidade do dojô e outros source_type.
// 4. Motivo de não-envio aparece em português na linha da fila.
//
// react-test-renderer direto (não RTL), mesma razão dos testes do dojô:
// sob react-native-web tudo vira div e a identidade vem do testID.
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";

jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: () => null, default: () => null }));
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("expo-router", () => ({
  router: { push: jest.fn(), back: jest.fn() },
  Redirect: ({ href }: any) => {
    const R = require("react");
    return R.createElement("Redirect", { testID: "redirect", href });
  },
}));

// 18/11/2026 — trava do WhatsApp oficial (utils/whatsappOficialLiberado).
// A loja daqui está conectada (a exceção da trava); a maquete do modo
// demonstração só aparece com a trava ligada.
var mockLiberado = false;
jest.mock("@/utils/whatsappOficialLiberado", () => {
  const real = jest.requireActual("@/utils/whatsappOficialLiberado");
  const m: any = {
    ...real,
    whatsappOficialVisivel: (s: any, u: any, _l?: any, sb?: boolean) => real.whatsappOficialVisivel(s, u, mockLiberado, sb),
    whatsappOficialLiberadoPara: (u: any, _l?: any, sb?: boolean) => real.whatsappOficialLiberadoPara(u, mockLiberado, sb),
  };
  // defineProperty, e não `get` no literal: o spread do babel lê o getter na hora.
  Object.defineProperty(m, "WHATSAPP_OFICIAL_LIBERADO", { get: () => mockLiberado, enumerable: true });
  return m;
});

// As abas da maquete puxam componentes pesados e sem interesse aqui.
jest.mock("@/components/screens/whatsapp/TabConversas", () => ({ TabConversas: () => null }));
jest.mock("@/components/screens/whatsapp/TabAutomacoes", () => ({ TabAutomacoes: () => null }));
jest.mock("@/components/screens/whatsapp/TabCampanhas", () => ({ TabCampanhas: () => null }));
jest.mock("@/components/screens/whatsapp/TabConfig", () => ({ TabConfig: () => null }));

// 26/11/2026 — a caixa de conversas (HubView) mora na aba Conversas, que só
// existe com o módulo hub_social visível.
var mockHub = false;
jest.mock("@/hooks/useVisibleModules", () => ({
  useVisibleModules: () => new Set(mockHub ? ["hub_social"] : []),
}));
jest.mock("@/components/screens/hub/HubView", () => ({
  HubView: () => {
    const R = require("react");
    return R.createElement("HubView", { testID: "hub-view" });
  },
}));

var mockDemo = false;
var mockEmpresa: any = {};
var mockUser: any = undefined;
jest.mock("@/stores/auth", () => ({
  useAuthStore: Object.assign(
    function (selector: any) {
      var state = { company: { id: "loja-1", name: "Loja Exemplo", ...mockEmpresa }, user: mockUser, token: "t", isDemo: mockDemo };
      return typeof selector === "function" ? selector(state) : state;
    },
    { getState: () => ({ token: "t" }) }
  ),
}));

// A maquete não pode nem tentar rede quando a company é real.
jest.mock("@/hooks/useWhatsApp", () => ({
  useWhatsApp: () => ({
    conversations: [], messages: [], automations: [], campaigns: [],
    unreadCount: 0, openCount: 0, activeAutomations: 0, totalSent: 0,
    isConnected: true, isDemo: mockDemo, isLoading: false,
    toggleAutomation: jest.fn(), sendMessage: jest.fn(),
  }),
}));

// Fase 0 (I0.2): a aba Conexão passou a mostrar a entrada da reativação
// com contagem e R$ em jogo, e ela conta em cima da lista de clientes.
// Aqui a lista é fixa — três pessoas paradas há 10, 70 e 200 dias — só
// para a tela montar sem rede nem QueryClient.
function haDias(n: number): string {
  return new Date(Date.now() - n * 864e5).toLocaleDateString("pt-BR");
}
var mockClientes: any[] = [
  { id: "a", name: "Ana", lastPurchase: haDias(10), totalSpent: 100, visits: 4 },
  { id: "b", name: "Bia", lastPurchase: haDias(70), totalSpent: 500, visits: 3 },
  { id: "c", name: "Caio", lastPurchase: haDias(200), totalSpent: 900, visits: 2 },
];
jest.mock("@/hooks/useCustomers", () => ({
  useCustomers: () => ({
    customers: mockClientes, isLoading: false, plan: "negocio",
    consolidatedView: false, companyCount: 1,
  }),
}));

var mockStatus: any = {
  connected: true, phone_display: "5511912345678", waba_id: "w1", queue: {},
  schema_pending: false, addon_active: true,
  templates_ready: { parcela_lembrete: true, parcela_atraso: true },
  usage: { today_sent: 3, month_sent: 41, daily_cap: 300 },
  embedded_signup: { app_id: "app", config_id: "cfg", graph_version: "v21.0" },
};
var mockOutbox: any = { data: [] };
jest.mock("@/services/waApi", () => {
  const actual = jest.requireActual("@/services/waApi");
  return {
    ...actual,
    waApi: {
      getStatus: () => Promise.resolve(mockStatus),
      listTemplates: () => Promise.resolve({ data: [] }),
      listOutbox: () => Promise.resolve(mockOutbox),
      createTemplate: jest.fn(() => Promise.resolve({ name: "x", language: "pt_BR" })),
      syncTemplates: jest.fn(() => Promise.resolve({ synced: 0 })),
      connect: jest.fn(), disconnect: jest.fn(), getPreview: jest.fn(),
    },
  };
});

// O medidor novo lê o saldo; aqui nenhuma rota responde (a tela trava, que é o certo).
const PACOTE: any = { qty: 100, preco_centavos: 6900 };
const balde = (bucket: string, total: number, usado: number) => ({
  bucket, total, usado, restante: total - usado, renova_em: "2026-12-01", pacote: PACOTE,
  baixo: false, esgotado: false, aviso_chave: `${bucket}:2026-11`,
});
var mockSaldoRaw: any = {
  ativo: true, mes: "2026-11", renova_em: "2026-12-01", plano: { renova: true, origem: "plano" },
  numero: { em_atencao: false, motivo: null },
  saldos: { novidades: balde("novidades", 10, 0), avisos: balde("avisos", 100, 28), aurinha: balde("aurinha", 80, 23) },
};
jest.mock("@/services/waConfigApi", () => {
  const actual = jest.requireActual("@/services/waConfigApi");
  const falha = () => Promise.reject(new Error("sem rota"));
  return { ...actual, waConfigApi: { ...actual.waConfigApi, getSaldo: () => Promise.resolve(mockSaldoRaw), getAutomaticas: falha, listarPacotes: falha } };
});

import WhatsAppScreen from "@/app/(tabs)/whatsapp";

async function flush() {
  await act(async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); });
}
const temTestId = (tree: any, id: string) => tree.root.findAllByProps({ testID: id }).length > 0;
const texto = (tree: any) => JSON.stringify(tree.toJSON()).replace(/","/g, "");

describe("Configurações › Conexão: cartão de saldos sem a Aurinha", () => {
  beforeEach(() => { mockDemo = false; mockHub = false; mockEmpresa = {}; mockUser = undefined; mockLiberado = true; });

  it("trava da Aurinha desligada e loja que não é sandbox: 'Avisos e cobranças' e 'Novidades', sem 'Conversas da Aurinha'", async () => {
    let tree: any;
    await act(async () => { tree = renderer.create(<WhatsAppScreen />); });
    await flush();
    expect(temTestId(tree, "wa-saldo-medidor")).toBe(true);
    const t = texto(tree);
    expect(t).toContain("Avisos e cobranças");
    expect(t).toContain("Novidades");
    expect(t).not.toContain("Conversas da Aurinha");
    expect(temTestId(tree, "wa-saldo-aurinha")).toBe(false);
    tree.unmount();
  });

  it("controle: a equipe Aura segue vendo os três saldos", async () => {
    mockUser = { is_staff: true };
    let tree: any;
    await act(async () => { tree = renderer.create(<WhatsAppScreen />); });
    await flush();
    expect(texto(tree)).toContain("Conversas da Aurinha");
    tree.unmount();
  });
});

describe("Configurações: respiro entre o título e as pílulas Conexão/Mensagens", () => {
  it("a fila de pílulas fica de 12 a 16 px abaixo do título", async () => {
    mockLiberado = true;
    let tree: any;
    await act(async () => { tree = renderer.create(<WhatsAppScreen />); });
    await flush();
    const filaPilulas = tree.root.findAllByProps({ testID: "wa-varejo-config-secoes" })[0];
    // O contêiner das pílulas leva o respiro de cima (marginTop), entre 12 e 16.
    let no: any = filaPilulas;
    let achou = false;
    while (no && !achou) {
      const st = [].concat(no.props?.style || []).flat(3).filter(Boolean).reduce((a: any, b: any) => ({ ...a, ...b }), {});
      if (typeof st.marginTop === "number") { expect(st.marginTop).toBeGreaterThanOrEqual(12); expect(st.marginTop).toBeLessThanOrEqual(16); achou = true; }
      no = no.parent;
    }
    expect(achou).toBe(true);
    tree.unmount();
  });
});
