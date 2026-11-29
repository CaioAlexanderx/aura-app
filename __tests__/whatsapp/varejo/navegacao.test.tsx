// ============================================================
// Navegação da tela do WhatsApp (29/11/2026, hub E1b)
//
//   - as abas ficam na linha do topo, em todas as telas: Conversas (com o módulo) e
//     Configurações (artboard Main); saem Automáticas, Venda+ e Mensagens;
//   - Configurações = só a Conexão (sem lista de seções, sem saldos, sem "Templates");
//   - nenhuma tela da lojista fala dos bastidores.
// ============================================================
import React from "react";
import { expectSemBastidor } from "../../helpers/semBastidor";
import renderer, { act } from "react-test-renderer";

jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: () => null, default: () => null }));
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn() }, Redirect: () => null }));
jest.mock("@/components/screens/whatsapp/TabConversas", () => ({ TabConversas: () => null }));
jest.mock("@/components/screens/whatsapp/TabAutomacoes", () => ({ TabAutomacoes: () => null }));
jest.mock("@/components/screens/whatsapp/TabCampanhas", () => ({ TabCampanhas: () => null }));
jest.mock("@/components/screens/whatsapp/TabConfig", () => ({ TabConfig: () => null }));
jest.mock("@/hooks/useVisibleModules", () => ({ useVisibleModules: () => new Set<string>(["hub_social"]) }));
jest.mock("@/components/screens/hub/HubView", () => ({ HubView: () => null }));
// Servidor sem os papéis da loja (404): Configurações segue só com a Conexão.
jest.mock("@/services/papeisApi", () => ({ CHAVES_PAPEL: ["cupom", "carne"], papeisApi: { ler: () => Promise.reject({ status: 404 }), salvar: jest.fn() } }));
jest.mock("@/hooks/useClientesPrevia", () => ({ useClientesPrevia: () => [] }));

jest.mock("@/stores/auth", () => ({
  useAuthStore: Object.assign(
    function (selector: any) {
      const state = { user: { id: "u-2", email: "caio@getaura.com.br", is_staff: true }, company: { id: "aura-1", name: "Aura." }, token: "t", isDemo: false };
      return typeof selector === "function" ? selector(state) : state;
    },
    { getState: () => ({ token: "t" }) }
  ),
}));
jest.mock("@/hooks/useWhatsApp", () => ({
  useWhatsApp: () => ({
    conversations: [], messages: [], automations: [], campaigns: [], unreadCount: 0, openCount: 0, activeAutomations: 0, totalSent: 0,
    isConnected: false, isDemo: false, isLoading: false, toggleAutomation: jest.fn(), sendMessage: jest.fn(),
  }),
}));
jest.mock("@/hooks/useCustomers", () => ({ useCustomers: () => ({ customers: [], isLoading: false, plan: "negocio", consolidatedView: false, companyCount: 1 }) }));

const mockStatus: any = {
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

async function flush() { await act(async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); }); }
const achar = (t: any, id: string) => t.root.findAllByProps({ testID: id })[0];
const tem = (t: any, id: string) => t.root.findAllByProps({ testID: id }).length > 0;
const toque = async (t: any, id: string) => { await act(async () => { achar(t, id).props.onPress(); }); await flush(); };
/** O texto que a pessoa lê (sem os testIDs). */
const lido = (t: any) => JSON.stringify(t.toJSON()).replace(/"data-testid":"[^"]*"/g, "").replace(/","/g, "");
async function montar() { let t: any; await act(async () => { t = renderer.create(<WhatsAppScreen />); }); await flush(); return t; }

describe("navegação da tela do WhatsApp", () => {
  // A aba escolhida fica guardada na janela (sobrevive à troca de tema): cada teste começa nas Conversas.
  beforeEach(() => { try { sessionStorage.clear(); } catch { /* ok */ } });

  it("abas do topo: Conversas e Configurações (nesta ordem, com o Guias); sem Automáticas nem Venda+", async () => {
    const t = await montar();
    const ordem = ["conversas", "config"].map((k) => { expect(tem(t, `wa-varejo-aba-${k}`)).toBe(true); return JSON.stringify(t.toJSON()).indexOf(`wa-varejo-aba-${k}`); });
    expect([...ordem].sort((a, b) => a - b)).toEqual(ordem);
    expect(tem(t, "wa-varejo-guias")).toBe(true);
    for (const velha of ["automaticas", "venda_mais", "mensagens"]) expect(tem(t, `wa-varejo-aba-${velha}`)).toBe(false);
    expect(lido(t)).not.toMatch(/Automáticas|Venda\+/);
    t.unmount();
  });

  it("Configurações tem só a Conexão: sem lista de seções, sem Mensagens, sem Templates, sem saldos", async () => {
    const t = await montar();
    await toque(t, "wa-varejo-aba-config");
    expect(tem(t, "wa-varejo-bloco-conexao")).toBe(true);
    expect(tem(t, "wa-varejo-config-secoes")).toBe(false);
    for (const velho of ["mensagens", "aniversario", "crediario", "venda_mais", "cobrancas", "templates"]) expect(tem(t, `wa-varejo-secao-${velho}`)).toBe(false);
    for (const velho of ["wa-varejo-bloco-mensagens", "wa-varejo-templates", "wa-varejo-fila", "wa-varejo-saldos-col", "wa-saldo-medidor"]) expect(tem(t, velho)).toBe(false);
    expect(lido(t)).not.toMatch(/template|cloud api|sincronizar|parcela_lembrete|reativa|saldo/i);
    t.unmount();
  });

  it("nenhuma tela da lojista fala dos bastidores (Meta, template, janela de 24h, fila, aprovação, registro, token...)", async () => {
    // A janela de login do Facebook (ConexaoCard) é da frente da conexão e fica de fora daqui.
    const t = await montar();
    // "fila" é a aba "Fila do dia" (o nome da tela da lojista, E2b), não o bastidor da fila de envio.
    expectSemBastidor(lido(t), { permitir: ["fila"] });
    await toque(t, "wa-varejo-aba-config");
    // "Facebook" é da janela de login; "fila" é "A fila do dia pronta" (a vantagem do quadro Conexao), a fila de verdade para a lojista.
    expectSemBastidor(lido(t), { permitir: ["facebook", "fila"] });
    t.unmount();
  });

  it("a Conexão não renderiza o UsoCard, a autorização de novidades nem o link da régua do Crediário", async () => {
    const t = await montar();
    await toque(t, "wa-varejo-aba-config");
    expect(tem(t, "wa-varejo-bloco-conexao")).toBe(true);
    expect(tem(t, "wa-varejo-conexao")).toBe(true);
    expect(tem(t, "wa-varejo-uso")).toBe(false);
    expect(tem(t, "wa-varejo-ir-para-regua")).toBe(false);
    expect(lido(t)).not.toMatch(/Uso do mês|Autorização das clientes|Configurações do Crediário/);
    t.unmount();
  });

  it("a sobrancelha usa o nome cadastrado da empresa, sem acrescentar ponto", async () => {
    const t = await montar();
    await toque(t, "wa-varejo-aba-config");
    expect(lido(t)).toContain("WhatsApp da Aura.");   // o nome da empresa do mock é "Aura." (o ponto é do cadastro)
    expect(lido(t)).not.toContain("WhatsApp da Aura..");
    t.unmount();
  });

  it("Configurações: a Conexão ocupa a largura toda e não passa da tela (390 e 375 sem rolagem lateral)", async () => {
    const t = await montar();
    await toque(t, "wa-varejo-aba-config");
    const plano = (el: any) => Object.assign({}, ...[].concat(el.props.style || []).flat(3).filter(Boolean));
    const est = plano(achar(t, "wa-varejo-conexao-col"));
    expect(est.minWidth).toBe(0);
    expect(est.maxWidth).toBe("100%");
    t.unmount();
  });

  it("as abas ficam na linha do topo, antes do título, em todas as telas", async () => {
    const t = await montar();
    for (const aba of ["config", "conversas"]) {
      await toque(t, `wa-varejo-aba-${aba}`);
      const html = JSON.stringify(t.toJSON());
      expect(html.indexOf("wa-varejo-abas-topo") !== -1 || html.indexOf("wa-varejo-aba-conversas") !== -1).toBe(true);
      expect(html.indexOf("wa-varejo-aba-config")).toBeLessThan(html.indexOf("WhatsApp da"));
    }
    t.unmount();
  });
});
