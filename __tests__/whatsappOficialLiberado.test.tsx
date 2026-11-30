// ============================================================
// Trava do WhatsApp oficial (utils/whatsappOficialLiberado.ts), 18/11/2026.
//
// 30/11/2026 (virada): a constante está em TRUE. A trava fica como mecanismo (os testes
// ligam e desligam pelo argumento ou pelo getter simulado) e a regra de quem vê é do
// servidor (company.whatsapp_loja -> módulos). O dojô e o envio automático seguem fechados.
//
// O que este teste segura:
//   1. a trava nasce ligada e a regra é liberada OU equipe OU sandbox (OU conectada, para
//      quem tem o status à mão); desligada, volta ao desenho de antes;
//   2. a vitrine de planos com a trava ligada (o hub) e, simulada desligada, sem as linhas
//      do WhatsApp oficial;
//   3. o Agendamento sem o cartão de notificações de mentira (render);
//   4. a trava do DOJÔ não muda com a constante (só número conectado ou equipe);
//   5. o aviso/lembrete AUTOMÁTICO (Ótica) segue só para a equipe, com a trava ligada;
//   6. o menu com o filtro do item WhatsApp (lido do fonte);
//   7. a equipe Aura (is_staff) vê sempre.
// ============================================================
import fs from "fs";
import path from "path";
import React from "react";
import renderer, { act } from "react-test-renderer";

jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("@/components/Toast", () => ({ toast: { info: jest.fn(), success: jest.fn(), error: jest.fn() } }));
jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn() } }));

var mockUser: any = null;
jest.mock("@/stores/auth", () => ({
  useAuthStore: Object.assign(
    function (selector: any) {
      var state = {
        user: mockUser,
        company: { id: "loja-1", name: "Loja Exemplo", plan: "negocio" },
        token: "t",
        isDemo: false,
        refreshMe: () => Promise.resolve(),
      };
      return typeof selector === "function" ? selector(state) : state;
    },
    { getState: () => ({ token: "t" }) }
  ),
}));
var mockQueryData: any = null;
var mockQueryOpts: any = null;
jest.mock("@tanstack/react-query", () => ({
  useQuery: (o: any) => { mockQueryOpts = o; return { data: mockQueryData }; },
}));
jest.mock("@/services/api", () => ({ billingApi: { status: jest.fn() } }));

// Agendamento: só a aba de configurações interessa.
jest.mock("@/hooks/useAppointments", () => ({
  useAppointments: () => ({
    appointments: [], isLoading: false,
    kpis: { total: 0, confirmed: 0, pending: 0, revenue: 0 },
    updateAppointment: jest.fn(), cancelAppointment: jest.fn(),
  }),
}));
jest.mock("@/components/ScreenHero", () => {
  const R = require("react");
  return {
    ScreenHero: () => null,
    ScreenTabs: (p: any) => R.createElement("ScreenTabs", { ...p, testID: "abas" }),
  };
});
jest.mock("@/components/SummaryCard", () => ({ SummaryCard: () => null }));

// Aniversário: o status vem do /whatsapp/status.
var mockStatus: any = null;
jest.mock("@/services/waApi", () => {
  const actual = jest.requireActual("@/services/waApi");
  return { ...actual, waApi: { getStatus: () => Promise.resolve(mockStatus) } };
});

// A trava simulada: null = a constante de verdade (ligada); true/false = o simulado dos casos de mecanismo.
var mockTrava: boolean | null = null;
jest.mock("@/utils/whatsappOficialLiberado", () => {
  const real = jest.requireActual("@/utils/whatsappOficialLiberado");
  return {
    ...real,
    whatsappOficialLiberadoPara: (u: any, l?: any, sb?: boolean) => real.whatsappOficialLiberadoPara(u, mockTrava === null ? l : mockTrava, sb),
  };
});

import {
  WHATSAPP_OFICIAL_LIBERADO, lojaJaConectada, whatsappOficialVisivel, whatsappOficialLiberadoPara,
  MODULO_WHATSAPP_OFICIAL, whatsappOficialDojoVisivel, whatsappAutomaticoVisivel,
} from "@/utils/whatsappOficialLiberado";
import PlanosScreen from "@/app/(tabs)/planos";
import AgendamentoScreen from "@/app/(tabs)/agendamento";
import { ReativacaoEntrada } from "@/components/screens/clientes/ReativacaoEntrada";
import { useWhatsappOficialVisivel } from "@/hooks/useWhatsappOficialVisivel";

async function flush() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
}

function textoDe(node: any): string {
  if (node == null || node === false) return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textoDe).join(" ");
  const filhos = node.children || (node.props && node.props.children);
  return filhos ? textoDe(filhos) : "";
}

function temTestId(tree: any, id: string): boolean {
  return tree.root.findAllByProps({ testID: id }).length > 0;
}

describe("a trava", () => {
  test("a virada: a constante está ligada", () => {
    expect(WHATSAPP_OFICIAL_LIBERADO).toBe(true);
  });

  test("com a constante de verdade: todo mundo passa (quem vê é o servidor, pelos módulos)", () => {
    expect(whatsappOficialLiberadoPara(null)).toBe(true);
    expect(whatsappOficialLiberadoPara({ is_staff: false })).toBe(true);
    expect(whatsappOficialVisivel(null, null)).toBe(true);
    expect(whatsappOficialVisivel({ connected: false }, undefined)).toBe(true);
  });

  const LOJISTA = { id: "u-1", email: "dona@loja.com.br", is_staff: false };
  const EQUIPE = { id: "u-2", email: "caio@getaura.com.br", is_staff: true };

  test("desligada (o mecanismo): lojista sem conexão não vê; só a loja conectada vê", () => {
    for (const u of [LOJISTA, null, undefined, {}]) {
      expect(whatsappOficialVisivel({ connected: true }, u, false)).toBe(true);
      expect(whatsappOficialVisivel({ connected: false }, u, false)).toBe(false);
      expect(whatsappOficialVisivel(null, u, false)).toBe(false);
      expect(whatsappOficialVisivel(undefined, u, false)).toBe(false);
      expect(whatsappOficialLiberadoPara(u, false)).toBe(false);
    }
  });

  test("token vencido é loja conectada (precisa ver o aviso de reconectar)", () => {
    expect(lojaJaConectada({ connected: false, token_expired: true })).toBe(true);
    expect(whatsappOficialVisivel({ connected: false, token_expired: true }, LOJISTA, false)).toBe(true);
  });

  test("desligada: a equipe Aura vê, conectada ou não", () => {
    expect(whatsappOficialLiberadoPara(EQUIPE, false)).toBe(true);
    expect(whatsappOficialVisivel(null, EQUIPE, false)).toBe(true);
    expect(whatsappOficialVisivel({ connected: false }, EQUIPE, false)).toBe(true);
    expect(whatsappOficialVisivel({ connected: true }, EQUIPE, false)).toBe(true);
  });

  test("equipe é só o is_staff === true do backend (e-mail não conta)", () => {
    expect(whatsappOficialLiberadoPara({ email: "x@getaura.com.br" }, false)).toBe(false);
    expect(whatsappOficialLiberadoPara({ is_staff: "true" }, false)).toBe(false);
    expect(whatsappOficialVisivel(null, { is_staff: 1 }, false)).toBe(false);
  });

  test("ligada: todo mundo vê, conectado ou não", () => {
    expect(whatsappOficialVisivel(null, LOJISTA, true)).toBe(true);
    expect(whatsappOficialVisivel({ connected: false }, null, true)).toBe(true);
    expect(whatsappOficialLiberadoPara(null, true)).toBe(true);
  });
});

describe("planos", () => {
  afterEach(() => { mockTrava = null; mockUser = null; });

  test("trava ligada (a virada): o Negócio mostra o WhatsApp da loja na Aura; nenhuma linha de WhatsApp oficial/promocional", async () => {
    let tree: any;
    await act(async () => { tree = renderer.create(<PlanosScreen />); });
    await flush();
    const negocio = textoDe(tree.root.findAllByProps({ testID: "plano-card-negocio" })[0]);
    expect(negocio).toContain("WhatsApp da loja dentro da Aura");
    expect(negocio).not.toContain("Reativação automática de clientes inativos pelo WhatsApp oficial");
    expect(negocio).not.toContain("Cobranças automáticas pelo WhatsApp oficial");
    expect(negocio).not.toContain("100 mensagens promocionais");
    const essencial = textoDe(tree.root.findAllByProps({ testID: "plano-card-essencial" })[0]);
    expect(essencial).toContain("Chamar a cliente no WhatsApp do celular, com um toque");
    expect(textoDe(tree.toJSON())).not.toContain("Mensagens promocionais extras");
    tree.unmount();
  });

  test("trava desligada (o mecanismo): o Negócio não promete WhatsApp oficial; o Essencial segue com o wa.me", async () => {
    mockTrava = false;
    let tree: any;
    await act(async () => { tree = renderer.create(<PlanosScreen />); });
    await flush();
    const negocio = textoDe(tree.root.findAllByProps({ testID: "plano-card-negocio" })[0]);
    expect(negocio).not.toContain("Reativação automática de clientes inativos pelo WhatsApp oficial");
    expect(negocio).not.toContain("Cobranças automáticas pelo WhatsApp oficial");
    expect(negocio).not.toContain("100 mensagens promocionais");
    expect(negocio).not.toContain("WhatsApp da loja dentro da Aura");
    const essencial = textoDe(tree.root.findAllByProps({ testID: "plano-card-essencial" })[0]);
    expect(essencial).toContain("Cobrança pelo WhatsApp: manual (wa.me)");
    tree.unmount();
  });

  test("a equipe Aura vê a vitrine do hub, com a trava ligada ou desligada", async () => {
    for (const trava of [null, false]) {
      mockTrava = trava;
      mockUser = { id: "u-2", is_staff: true };
      let tree: any;
      await act(async () => { tree = renderer.create(<PlanosScreen />); });
      await flush();
      const negocio = textoDe(tree.root.findAllByProps({ testID: "plano-card-negocio" })[0]);
      expect(negocio).toContain("WhatsApp da loja dentro da Aura");
      expect(textoDe(tree.toJSON())).not.toContain("Mais novidades");
      tree.unmount();
    }
  });
});

describe("Agendamento", () => {
  test("a aba de configurações não diz mais 'Ativo via WhatsApp'", async () => {
    let tree: any;
    await act(async () => { tree = renderer.create(<AgendamentoScreen />); });
    const abas = tree.root.findAllByProps({ testID: "abas" })[0];
    await act(async () => { abas.props.onSelect("2"); });
    const txt = textoDe(tree.toJSON());
    expect(txt).toContain("Horário de funcionamento");
    expect(txt).not.toContain("Ativo via WhatsApp");
    expect(txt).not.toContain("Confirmação automática");
    expect(txt).not.toContain("Ativo - 24h antes");
    tree.unmount();
  });
});

describe("o envio automático segue fechado para a loja (WA_AUTOMATICAS_ENABLED desligada no servidor)", () => {
  test("aviso/lembrete automático (Ótica): só a equipe Aura, mesmo com a trava ligada", () => {
    expect(WHATSAPP_OFICIAL_LIBERADO).toBe(true);
    expect(whatsappAutomaticoVisivel(null)).toBe(false);
    expect(whatsappAutomaticoVisivel({ id: "u-1", is_staff: false })).toBe(false);
    expect(whatsappAutomaticoVisivel({ id: "u-2", is_staff: true })).toBe(true);
  });

  test("o cartão do envio automático de aniversário saiu do Painel", () => {
    const card = fs.readFileSync(path.join(__dirname, "..", "components/screens/dashboard/BirthdaysCard.tsx"), "utf8");
    expect(card).not.toContain("AniversarioAutoCard");
    expect(fs.existsSync(path.join(__dirname, "..", "components/whatsapp/AniversarioAutoCard.tsx"))).toBe(false);
  });
});

describe("dojô: a virada da loja comum não muda a trava dele", () => {
  test("whatsappOficialDojoVisivel ignora a constante: só número conectado, token vencido ou equipe", () => {
    expect(WHATSAPP_OFICIAL_LIBERADO).toBe(true);
    expect(whatsappOficialDojoVisivel({ connected: false }, { is_staff: false })).toBe(false);
    expect(whatsappOficialDojoVisivel(null, null)).toBe(false);
    expect(whatsappOficialDojoVisivel({ connected: true }, null)).toBe(true);
    expect(whatsappOficialDojoVisivel({ connected: false, token_expired: true }, null)).toBe(true);
    expect(whatsappOficialDojoVisivel(null, { is_staff: true })).toBe(true);
  });
});

describe("useWhatsappOficialVisivel (aba WhatsApp das Mensalidades do dojô)", () => {
  function Sonda() {
    const v = useWhatsappOficialVisivel();
    return React.createElement("Sonda", { testID: "sonda", v });
  }
  afterEach(() => { mockQueryData = null; });

  test("pergunta o status no cache compartilhado e esconde sem número", async () => {
    mockQueryData = { connected: false };
    let tree: any;
    await act(async () => { tree = renderer.create(<Sonda />); });
    expect(mockQueryOpts.queryKey).toEqual(["wa-status", "loja-1"]);
    expect(mockQueryOpts.enabled).toBe(true);
    expect(tree.root.findAllByProps({ testID: "sonda" })[0].props.v).toBe(false);
    tree.unmount();
  });

  test("dojô conectado (Kondei) segue vendo", async () => {
    mockQueryData = { connected: true };
    let tree: any;
    await act(async () => { tree = renderer.create(<Sonda />); });
    expect(tree.root.findAllByProps({ testID: "sonda" })[0].props.v).toBe(true);
    tree.unmount();
  });

  test("equipe Aura vê sem perguntar o status", async () => {
    mockUser = { id: "u-2", is_staff: true };
    mockQueryData = null;
    let tree: any;
    try {
      await act(async () => { tree = renderer.create(<Sonda />); });
      expect(mockQueryOpts.enabled).toBe(false);
      expect(tree.root.findAllByProps({ testID: "sonda" })[0].props.v).toBe(true);
      tree.unmount();
    } finally {
      mockUser = null;
    }
  });
});

describe("entrada da Reativação (só onde não há o WhatsApp da loja)", () => {
  test("o caminho é o do wa.me: chamar com um toque, sem cupom pago", async () => {
    let tree: any;
    await act(async () => {
      tree = renderer.create(<ReativacaoEntrada customers={[]} idBase="porta" />);
    });
    const txt = textoDe(tree.toJSON());
    expect(txt).toContain("Chamar quem sumiu");
    expect(txt).not.toContain("Ver e mandar cupom");
    expect(txt).not.toContain("Mensagem de marketing");
    tree.unmount();
  });
});

describe("menu", () => {
  test("buildRawNav só mostra o item WhatsApp com a trava ligada (e o módulo liberado pelo servidor)", () => {
    const layout = fs.readFileSync(path.join(__dirname, "..", "app/(tabs)/_layout.tsx"), "utf8");
    const i = layout.indexOf("function buildRawNav(");
    expect(i).toBeGreaterThan(-1);
    const corpo = layout.slice(i, layout.indexOf("\n}", i));
    expect(corpo).toContain("item.mod === MODULO_WHATSAPP_OFICIAL && !whatsappOficialLiberadoPara({ is_staff: isStaff }, undefined, empresaSandbox(");
    expect(MODULO_WHATSAPP_OFICIAL).toBe("whatsapp");
  });
});
