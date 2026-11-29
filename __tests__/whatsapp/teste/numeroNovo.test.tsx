// No teste (conexão ou liberado pela equipe) só vale o número de hoje: sem "Usar um número novo", e o code
// NUMERO_NOVO_NO_TESTE do servidor mostra a frase dele na tela de conexão (29/11/2026).
import React from "react";
import renderer, { act } from "react-test-renderer";

jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
let mockCompany: any = null;
jest.mock("@/stores/auth", () => ({ useAuthStore: (sel?: any) => (sel ? sel({ company: mockCompany }) : { company: mockCompany }) }));
jest.mock("@/services/companiesApi", () => ({ companiesApi: { getProfile: () => Promise.resolve({ trade_name: "Lume Moda" }) } }));

var mockConnect = jest.fn((..._a: any[]) => Promise.resolve({ connected: true }));
jest.mock("@/services/waApi", () => {
  const actual = jest.requireActual("@/services/waApi");
  return { ...actual, waApi: { connect: (...a: any[]) => mockConnect(...a), disconnect: jest.fn(), conexaoProgresso: () => Promise.resolve({ itens: [], concluido: false, pronto: false }), conexaoFunil: () => Promise.resolve({ ok: true }), conexaoLinkPorEmail: jest.fn() } };
});

import { ConexaoCard } from "@/components/whatsapp/ConexaoCard";

const STATUS: any = { connected: false, phone_display: null, waba_id: null, queue: {}, schema_pending: false, embedded_signup: { app_id: "1", config_id: "cfg-1", graph_version: "v21.0" } };
let login: { cb: (r: any) => void } | null = null;
async function flush() { await act(async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); }); }
const tem = (tree: any, id: string) => tree.root.findAllByProps({ testID: id }).length > 0;
async function montar(vidro: boolean) {
  let tree: any;
  await act(async () => { tree = renderer.create(<ConexaoCard vidro={vidro} companyId="loja-1" status={STATUS} onChanged={() => {}} lojaNome="Lume Moda" />); });
  await flush();
  return tree;
}
const co = (w: any) => ({ id: "c1", whatsapp_loja: w });

beforeEach(() => {
  (window as any).innerWidth = 1440;
  mockConnect.mockClear();
  login = null;
  (window as any).FB = { init: jest.fn(), login: (cb: any) => { login = { cb }; } };
});

describe("link 'Usar um número novo'", () => {
  it("some nas duas fases de teste (tela vidro)", async () => {
    for (const w of [{ liberado: true, fase: "teste_conexao", envio_pago: false }, { liberado: true, fase: "teste", envio_pago: true }]) {
      mockCompany = co(w);
      const tree = await montar(true);
      expect(tem(tree, "wa-varejo-modo-padrao")).toBe(false);
      tree.unmount();
    }
  });
  it("na tela antiga, a opção de número novo também some no teste", async () => {
    mockCompany = co({ liberado: true, fase: "teste_conexao", envio_pago: false });
    const tree = await montar(false);
    expect(tem(tree, "wa-varejo-modo-padrao")).toBe(false);
    expect(tem(tree, "wa-varejo-modo-coexistence")).toBe(true);
    tree.unmount();
  });
  it("fora do teste (plano, assinante) o link continua", async () => {
    for (const w of [null, { liberado: true, fase: "plano" }, { liberado: true, fase: "bonus" }]) {
      mockCompany = co(w);
      const tree = await montar(true);
      expect(tem(tree, "wa-varejo-modo-padrao")).toBe(true);
      tree.unmount();
    }
  });
});

describe("NUMERO_NOVO_NO_TESTE do servidor", () => {
  it("mostra a frase do servidor na tela de conexão, sem o quadro de erro", async () => {
    mockCompany = co({ liberado: true, fase: "teste_conexao", envio_pago: false });
    const FRASE = "No teste, conecte o número que a loja já usa. O número novo entra no plano Negócio.";
    mockConnect.mockImplementationOnce(() => Promise.reject(Object.assign(new Error(FRASE), { status: 403, data: { code: "NUMERO_NOVO_NO_TESTE", error: FRASE } })));
    const tree = await montar(true);
    await act(async () => { tree.root.findAllByProps({ testID: "wa-varejo-conectar" })[0].props.onPress(); });
    await flush();
    window.dispatchEvent(new MessageEvent("message", { data: JSON.stringify({ type: "WA_EMBEDDED_SIGNUP", event: "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING", data: { waba_id: "w", phone_number_id: "p" } }), origin: "https://www.facebook.com" }));
    await act(async () => { login!.cb({ authResponse: { code: "c" } }); });
    await flush();
    expect(tem(tree, "wa-conexao-numero-novo-erro")).toBe(true);
    expect(JSON.stringify(tree.toJSON())).toContain(FRASE);
    expect(JSON.stringify(tree.toJSON())).not.toMatch(/wa-conexao-erro-/);
    tree.unmount();
  });
});
