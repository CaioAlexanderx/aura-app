// Faixa "A conexão do número caiu" no topo do WhatsApp (tela nova).
import React from "react";
import renderer, { act } from "react-test-renderer";

jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("@/services/companiesApi", () => ({ companiesApi: { getProfile: () => Promise.resolve({ trade_name: "Lume" }) } }));
jest.mock("@/services/waApi", () => ({ waApi: { connect: jest.fn(() => Promise.resolve({ connected: true })), disconnect: jest.fn() } }));

import { FaixaReconectar, precisaReconectar } from "@/components/whatsapp/FaixaReconectar";

const STATUS: any = {
  connected: true, phone_display: null, waba_id: null, queue: {}, schema_pending: false,
  embedded_signup: { app_id: "1", config_id: "cfg-1", graph_version: "v21.0" },
};
let login: { cb: (r: any) => void; opts: any } | null = null;
async function flush() { await act(async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); }); }
const tem = (tree: any, id: string) => tree.root.findAllByProps({ testID: id }).length > 0;

beforeEach(() => {
  login = null;
  (window as any).FB = { init: jest.fn(), login: (cb: any, opts: any) => { login = { cb, opts }; } };
});

describe("faixa 'A conexão do número caiu'", () => {
  it("lê precisa_reconectar (e o token_expired antigo)", () => {
    expect(precisaReconectar(STATUS)).toBe(false);
    expect(precisaReconectar({ ...STATUS, precisa_reconectar: true })).toBe(true);
    expect(precisaReconectar({ ...STATUS, token_expired: true })).toBe(true);
    expect(precisaReconectar(null)).toBe(false);
  });

  it("texto aprovado, sem termo técnico; Reconectar abre a janela pré-preenchida no mesmo modo", async () => {
    let tree: any;
    await act(async () => { tree = renderer.create(<FaixaReconectar companyId="loja-1" status={{ ...STATUS, precisa_reconectar: true, coexistence: true }} onChanged={() => {}} />); });
    await flush();
    const txt = JSON.stringify(tree.toJSON());
    expect(txt).toContain("A conexão do número caiu.");
    expect(txt).toContain("Reconectar leva um minuto, com o mesmo número; nada se perde.");
    expect(txt).not.toMatch(/token|autoriza|expirou|Meta/i);
    await act(async () => { tree.root.findAllByProps({ testID: "wa-faixa-reconectar-botao" })[0].props.onPress(); });
    expect(login!.opts.extras.featureType).toBe("whatsapp_business_app_onboarding");
    expect(login!.opts.extras.setup.business.name).toBe("Lume");
    tree.unmount();
  });

  it("conexão em dia: nada na tela", async () => {
    let tree: any;
    await act(async () => { tree = renderer.create(<FaixaReconectar companyId="loja-1" status={STATUS} onChanged={() => {}} />); });
    expect(tem(tree, "wa-faixa-reconectar")).toBe(false);
    tree.unmount();
  });
});
