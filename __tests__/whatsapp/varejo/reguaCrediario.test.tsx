// ============================================================
// A régua do crediário depois da virada do WhatsApp (30/11/2026).
//
// O interruptor "Enviar pelo WhatsApp oficial (automático)", a prévia do envio e o
// bloco inteiro saíram da tela: a loja não tem envio automático (o WhatsApp é o hub, a
// lojista envia). Estes testes seguram:
//
// 1. nenhum bloco/interruptor/prévia, com ou sem número conectado e com a trava
//    desligada (o mecanismo) ou ligada (a constante real);
// 2. a régua segue com etapas, dias, Pix e o chip "manual (wa.me)";
// 3. `whatsapp_auto` já gravado NÃO se perde: o PUT da régua o ecoa, igual ao que veio;
// 4. nada na tela fala de "oficial", Meta ou template.
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn() } }));
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: jest.fn() } }));

// O <Modal> do react-native-web monta por portal do ReactDOM, e o
// react-test-renderer não tem onde pendurar um portal. Aqui o
// ResponsiveSheet vira passa-adiante: invisível não renderiza, visível
// renderiza na própria árvore — que é tudo o que estes testes olham.
jest.mock("@/components/ResponsiveSheet", () => ({
  ResponsiveSheet: ({ visible, children }: any) => (visible ? children : null),
}));

jest.mock("@/stores/auth", () => ({
  useAuthStore: Object.assign(
    function (selector: any) {
      var state = { company: { id: "loja-1", name: "Loja Exemplo" }, token: "t" };
      return typeof selector === "function" ? selector(state) : state;
    },
    { getState: () => ({ token: "t" }) }
  ),
}));

var mockRules: any = {
  company_id: "loja-1", enabled: true, whatsapp_connected: false, pix_key: "loja@exemplo.com",
  whatsapp_auto: false,
  rules: [
    { id: "lembrete", name: "Lembrete", days_relative: -3, template: "oi", channel: "whatsapp", enabled: true },
    { id: "bloqueio", name: "Aviso de bloqueio", days_relative: 15, template: "x", channel: "system", enabled: false },
  ],
};
var mockUpdateRules = jest.fn((_id: string, body: any) => Promise.resolve({ ...mockRules, ...body }));
jest.mock("@/services/creditApi", () => ({
  creditApi: {
    getPlanConfig: () => Promise.resolve({ max_installments: 12, min_installment_value: 20 }),
    getCollectionRules: () => Promise.resolve(mockRules),
    updatePlanConfig: jest.fn(() => Promise.resolve({})),
    updateCollectionRules: (id: string, body: any) => mockUpdateRules(id, body),
  },
}));

var mockStatus: any = null;
var mockPreview: any = { date: "2026-09-14", would_send: 4, skipped: { OPT_OUT: 1 }, items: [] };
var mockGetPreview = jest.fn((_id: string, _o: any) => Promise.resolve(mockPreview));
jest.mock("@/services/waApi", () => {
  const actual = jest.requireActual("@/services/waApi");
  return {
    ...actual,
    waApi: {
      getStatus: () => Promise.resolve(mockStatus),
      getPreview: (id: string, o: any) => mockGetPreview(id, o),
    },
  };
});

// 18/11/2026 — trava do WhatsApp oficial (utils/whatsappOficialLiberado).
// Os casos acima são de loja conectada (a exceção da trava) ou ligam a
// trava explicitamente; o caso da trava desligada fica no fim.
var mockLiberado = false;
jest.mock("@/utils/whatsappOficialLiberado", () => {
  const real = jest.requireActual("@/utils/whatsappOficialLiberado");
  const m: any = {
    ...real,
    whatsappOficialVisivel: (s: any, u: any) => real.whatsappOficialVisivel(s, u, mockLiberado),
    whatsappOficialLiberadoPara: (u: any) => real.whatsappOficialLiberadoPara(u, mockLiberado),
  };
  // defineProperty, e não `get` no literal: o spread do babel lê o getter na hora.
  Object.defineProperty(m, "WHATSAPP_OFICIAL_LIBERADO", { get: () => mockLiberado, enumerable: true });
  return m;
});

import CrediarioSettingsScreen from "@/app/(tabs)/crediario/settings";

const STATUS_LIBERADO = {
  connected: true,
  phone_display: "5511912345678",
  waba_id: "w1",
  queue: {},
  schema_pending: false,
  addon_active: true,
  template_ready: true,
  templates_ready: { parcela_lembrete: true, parcela_atraso: true },
  paused_reason: null,
  usage: { today_sent: 1, month_sent: 12, daily_cap: 300 },
};

async function flush() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
}

/** Espera a régua carregar (as consultas resolvem em ticks e, com a máquina carregada, às vezes em mais de uns poucos). */
async function esperaRegua(tree: any) {
  for (let i = 0; i < 80 && !temTestId(tree, "crediario-canal-lembrete"); i++) {
    await act(async () => { await new Promise((r) => setTimeout(r, 25)); });
  }
}

function montar() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderer.create(
    <QueryClientProvider client={qc}>
      <CrediarioSettingsScreen />
    </QueryClientProvider>
  );
}

function temTestId(tree: any, id: string): boolean {
  return tree.root.findAllByProps({ testID: id }).length > 0;
}

function acharPorTestId(tree: any, id: string): any {
  return tree.root.findAllByProps({ testID: id })[0];
}

describe("régua do crediário sem o envio automático", () => {
  beforeEach(() => {
    mockRules = { ...mockRules, whatsapp_auto: false };
    mockUpdateRules.mockClear();
    mockGetPreview.mockClear();
    mockLiberado = false;
  });

  const SEM_BLOCO = ["crediario-wa-bloco", "crediario-wa-switch", "crediario-wa-switch-travado", "crediario-wa-motivos", "crediario-wa-configurar", "crediario-wa-verificando"];

  for (const [nome, status, liberado] of [
    ["trava ligada, número conectado", STATUS_LIBERADO, true],
    ["trava ligada, sem número", { ...STATUS_LIBERADO, connected: false }, true],
    ["trava desligada, número conectado", STATUS_LIBERADO, false],
    ["status fora do ar", null, true],
  ] as const) {
    it(`${nome}: sem bloco, sem interruptor e sem prévia; a régua fala do wa.me`, async () => {
      mockStatus = status;
      mockLiberado = liberado;
      mockRules = { ...mockRules, whatsapp_auto: true };
      let tree: any;
      await act(async () => { tree = montar(); });
      await esperaRegua(tree);
      SEM_BLOCO.forEach((id) => expect(temTestId(tree, id)).toBe(false));
      const txt = JSON.stringify(tree.toJSON());
      expect(txt).not.toMatch(/WhatsApp oficial|automático|Meta|template aprovado|saem sozinhas/i);
      expect(txt).toContain("manual (wa.me)");
      expect(txt).toContain("Hoje o envio é manual pelo WhatsApp");
      // A etapa de canal 'system' (aviso de bloqueio) não ganha chip.
      expect(temTestId(tree, "crediario-canal-bloqueio")).toBe(false);
      expect(temTestId(tree, "crediario-canal-lembrete")).toBe(true);
      // Nenhuma chamada de status nem de prévia: a tela não pergunta mais pelo envio automático.
      expect(mockGetPreview).not.toHaveBeenCalled();
      tree.unmount();
    });
  }

  it("salvar a régua ecoa o whatsapp_auto que já estava gravado (nada é religado nem desligado)", async () => {
    for (const gravado of [true, false]) {
      mockStatus = STATUS_LIBERADO;
      mockLiberado = true;
      mockRules = { ...mockRules, whatsapp_auto: gravado };
      mockUpdateRules.mockClear();
      let tree: any;
      await act(async () => { tree = montar(); });
      await esperaRegua(tree);
      // Edita os dias da primeira etapa para habilitar o Salvar.
      const dias = tree.root.findAll((n: any) => typeof n.props?.onChangeText === "function" && n.props?.keyboardType === "numbers-and-punctuation")[0];
      await act(async () => { dias.props.onChangeText("-2"); });
      await act(async () => { acharPorTestId(tree, "crediario-config-salvar").props.onPress(); });
      await flush();
      const chamadas = mockUpdateRules.mock.calls;
      expect(chamadas.length).toBeGreaterThan(0);
      expect(chamadas[chamadas.length - 1][1].whatsapp_auto).toBe(gravado);
      tree.unmount();
    }
    mockRules = { ...mockRules, whatsapp_auto: false };
  });
});
