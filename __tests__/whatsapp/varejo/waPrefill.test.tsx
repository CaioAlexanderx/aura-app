// ============================================================
// Pré-preenchimento do Embedded Signup com o cadastro da loja.
// Cadastro completo manda tudo que existe; parcial manda só o que há
// (sem placeholder — sem e-mail/site a Meta volta à tela padrão sozinha);
// vazio não manda nada. Os dois modos (coexistence e número novo) seguem.
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";

jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("@/stores/auth", () => ({ useAuthStore: (sel: any) => sel({ company: null }) }));

var mockPerfil: any = null;
jest.mock("@/services/companiesApi", () => ({
  companiesApi: { getProfile: () => (mockPerfil instanceof Error ? Promise.reject(mockPerfil) : Promise.resolve(mockPerfil)) },
}));
jest.mock("@/services/waApi", () => ({
  waApi: { connect: jest.fn(() => Promise.resolve({ connected: true })), disconnect: jest.fn() },
}));

import { ConexaoCard } from "@/components/whatsapp/ConexaoCard";
import { buildWaSetup, telefoneParaMeta } from "@/components/whatsapp/waPrefill";

const STATUS: any = {
  connected: false, phone_display: null, waba_id: null, queue: {},
  schema_pending: false, embedded_signup: { app_id: "1", config_id: "cfg-1", graph_version: "v21.0" },
};

let ultimoLogin: { cb: (r: any) => void; opts: any } | null = null;

async function flush() {
  await act(async () => { for (let i = 0; i < 5; i++) await Promise.resolve(); });
}

async function extrasAoConectar(modoTestId?: string) {
  let tree: any;
  await act(async () => {
    tree = renderer.create(<ConexaoCard companyId="loja-1" status={STATUS} onChanged={() => {}} />);
  });
  await flush();
  if (modoTestId) {
    await act(async () => { tree.root.findAllByProps({ testID: modoTestId })[0].props.onPress(); });
  }
  await act(async () => { tree.root.findAllByProps({ testID: "wa-varejo-conectar" })[0].props.onPress(); });
  const extras = ultimoLogin!.opts.extras;
  tree.unmount();
  return extras;
}

describe("buildWaSetup", () => {
  it("cadastro completo: nome, e-mail, site, telefone com 55 e fuso", () => {
    expect(buildWaSetup({
      trade_name: "Loja Teste", email: "a@b.com", website: "https://loja.com.br",
      phone: "(11) 91234-5678", state: "AC",
    })).toEqual({
      business: {
        name: "Loja Teste", email: "a@b.com", website: "https://loja.com.br",
        phone: { code: 55, number: "11912345678" }, timezone: "UTC-05:00",
      },
    });
  });

  it("cadastro parcial (sem e-mail e sem site): manda só o que existe, sem placeholder", () => {
    const s = buildWaSetup({ trade_name: "Loja Teste", email: "  ", website: "", phone: "1133334444" });
    expect(s.business).toEqual({ name: "Loja Teste", phone: { code: 55, number: "1133334444" }, timezone: "UTC-03:00" });
    expect(Object.keys(s.business!)).not.toContain("email");
    expect(Object.keys(s.business!)).not.toContain("website");
  });

  it("endereço estruturado: rua + cidade viram o address da Meta (país Brasil); meia morada não vai", () => {
    const s = buildWaSetup({
      trade_name: "Loja Teste", address_street: "Rua Augusta", address_number: "1200", address_district: "Consolação",
      address_city: "São Paulo", address_state: "sp", address_zip: "01304-001",
    });
    expect(s.business!.address).toEqual({
      streetAddress1: "Rua Augusta, 1200", streetAddress2: "Consolação", city: "São Paulo", state: "SP", zipPostal: "01304001", country: "BR",
    });
    expect(buildWaSetup({ trade_name: "L", address_city: "São Paulo" }).business!.address).toBeUndefined();
  });

  it("telefone: aceita 55 na frente, recusa o que não dá para confiar", () => {
    expect(telefoneParaMeta("+55 (21) 98888-7777")).toEqual({ code: 55, number: "21988887777" });
    expect(telefoneParaMeta("12345")).toBeNull();
    expect(telefoneParaMeta(null)).toBeNull();
  });

  it("site sem http(s) é descartado; nome passa de 75 caracteres cortado", () => {
    expect(buildWaSetup({ name: "x".repeat(90), website: "loja.com.br" }).business).toEqual({
      name: "x".repeat(75), timezone: "UTC-03:00",
    });
  });

  it("sem nada: setup vazio", () => {
    expect(buildWaSetup({})).toEqual({});
    expect(buildWaSetup(null)).toEqual({});
  });
});

describe("hook: extras do FB.login", () => {
  beforeEach(() => {
    ultimoLogin = null;
    (window as any).FB = { init: jest.fn(), login: (cb: any, opts: any) => { ultimoLogin = { cb, opts }; } };
  });

  it("coexistence (default) com cadastro parcial", async () => {
    mockPerfil = { trade_name: "Loja Teste", phone: "(11) 91234-5678" };
    expect(await extrasAoConectar()).toEqual({
      setup: { business: { name: "Loja Teste", phone: { code: 55, number: "11912345678" }, timezone: "UTC-03:00" } },
      featureType: "whatsapp_business_app_onboarding", sessionInfoVersion: "3",
    });
  });

  it("número novo com cadastro completo", async () => {
    mockPerfil = { trade_name: "Loja Teste", email: "a@b.com", website: "https://loja.com.br" };
    expect(await extrasAoConectar("wa-varejo-modo-padrao")).toEqual({
      setup: { business: { name: "Loja Teste", email: "a@b.com", website: "https://loja.com.br", timezone: "UTC-03:00" } },
      featureType: "", sessionInfoVersion: "3",
    });
  });

  it("cadastro não carregou (erro): janela abre como antes, setup vazio", async () => {
    mockPerfil = new Error("rede");
    expect((await extrasAoConectar()).setup).toEqual({});
  });
});
