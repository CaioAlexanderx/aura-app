// ============================================================
// Conexão nova do WhatsApp (artboard "Conexao"): Começar, Na janela,
// Terminando, Pronto e Se der errado, mais o celular e o funil.
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";

jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));

const larguraDaJanela = (w: number) => { (window as any).innerWidth = w; };

jest.mock("@/services/companiesApi", () => ({
  companiesApi: {
    getProfile: () => Promise.resolve({
      trade_name: "Lume Moda", email: "contato@lumemoda.com.br", phone: "(11) 98765-0000",
      website: "https://lumemoda.com.br", address_street: "Rua Augusta", address_number: "1200", address_city: "São Paulo",
    }),
  },
}));

var mockProgresso: any = { itens: [], concluido: false, pronto: false };
var mockConnect = jest.fn((..._a: any[]) => Promise.resolve({ connected: true, subscribed: true, registered: true }));
var mockFunil = jest.fn((..._a: any[]) => Promise.resolve({ ok: true }));
var mockLink = jest.fn((..._a: any[]) => Promise.resolve({ ok: true, enviado: true }));
jest.mock("@/services/waApi", () => {
  const actual = jest.requireActual("@/services/waApi");
  return {
    ...actual,
    waApi: {
      connect: (...a: any[]) => mockConnect(...a),
      disconnect: jest.fn(),
      conexaoProgresso: () => Promise.resolve(mockProgresso),
      conexaoFunil: (...a: any[]) => mockFunil(...a),
      conexaoLinkPorEmail: (...a: any[]) => mockLink(...a),
    },
  };
});

import { ConexaoCard } from "@/components/whatsapp/ConexaoCard";
import { QUADROS } from "@/components/whatsapp/waConexaoErros";

const STATUS: any = {
  connected: false, phone_display: null, waba_id: null, queue: {}, schema_pending: false,
  embedded_signup: { app_id: "1", config_id: "cfg-1", graph_version: "v21.0" },
};

let login: { cb: (r: any) => void } | null = null;
async function flush() { await act(async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); }); }
const tem = (tree: any, id: string) => tree.root.findAllByProps({ testID: id }).length > 0;
const toca = async (tree: any, id: string) => { await act(async () => { tree.root.findAllByProps({ testID: id })[0].props.onPress(); }); await flush(); };

async function montar(extra: any = {}) {
  let tree: any;
  await act(async () => {
    tree = renderer.create(<ConexaoCard vidro companyId="loja-1" status={STATUS} onChanged={() => {}} lojaNome="Lume Moda" {...extra} />);
  });
  await flush();
  return tree;
}

function finish() {
  window.dispatchEvent(new MessageEvent("message", {
    data: JSON.stringify({ type: "WA_EMBEDDED_SIGNUP", event: "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING", data: { waba_id: "w", phone_number_id: "p" } }),
    origin: "https://www.facebook.com",
  }));
}

const ITENS_OK = ["numero", "eventos", "perfil", "modelos"].map((item) => ({ item, estado: "ok" }));

beforeEach(() => {
  larguraDaJanela(1440);
  mockConnect.mockClear(); mockFunil.mockClear(); mockLink.mockClear();
  mockProgresso = { itens: [], concluido: false, pronto: false };
  login = null;
  (window as any).FB = { init: jest.fn(), login: (cb: any) => { login = { cb }; } };
});

describe("conexão nova", () => {
  it("Começar: mostra o que a Aura preenche e o número de hoje como padrão", async () => {
    const tree = await montar();
    expect(tem(tree, "wa-varejo-conexao-disponivel")).toBe(true);
    const txt = JSON.stringify(tree.toJSON());
    expect(txt).toContain("Lume Moda · contato@lumemoda.com.br");
    expect(txt).toContain("lumemoda.com.br");
    expect(txt).toContain("Rua Augusta, 1200, São Paulo");
    // "Usar um número novo" é um link; não há mais escolha em rádio.
    expect(tem(tree, "wa-varejo-modo-padrao")).toBe(true);
    expect(tree.root.findAllByProps({ accessibilityRole: "radio" }).length).toBe(0);
    expect(mockFunil).toHaveBeenCalledWith("loja-1", "abriu");
    tree.unmount();
  });

  it("do clique ao Pronto: janela, itens virando ✓ e os três próximos passos", async () => {
    const onProximo = jest.fn();
    const tree = await montar({ onProximo });
    await toca(tree, "wa-varejo-conectar");
    expect(tem(tree, "wa-conexao-janela")).toBe(true);
    expect(mockFunil).toHaveBeenCalledWith("loja-1", "entrou_janela");

    await act(async () => { finish(); });
    expect(mockFunil).toHaveBeenCalledWith("loja-1", "terminou_janela");

    // O servidor ainda trabalha: dois itens ok, um rodando.
    mockProgresso = { concluido: false, pronto: false, itens: [
      { item: "numero", estado: "ok" }, { item: "eventos", estado: "ok" }, { item: "perfil", estado: "rodando" }, { item: "modelos", estado: "pendente" },
    ] };
    await act(async () => { login!.cb({ authResponse: { code: "c" } }); });
    await flush();
    expect(mockConnect).toHaveBeenCalledWith("loja-1", expect.objectContaining({ code: "c", mode: "coexistence" }));
    expect(tem(tree, "wa-conexao-terminando")).toBe(true);
    expect(tem(tree, "wa-conexao-item-perfil")).toBe(true);

    tree.unmount();
  });

  it("Pronto: três próximos passos de 1 toque levam à tela certa", async () => {
    mockProgresso = { itens: ITENS_OK, concluido: true, pronto: true };
    const onProximo = jest.fn();
    const tree = await montar({ onProximo });
    await toca(tree, "wa-varejo-conectar");
    await act(async () => { finish(); });
    await act(async () => { login!.cb({ authResponse: { code: "c" } }); });
    await flush();
    expect(tem(tree, "wa-conexao-pronto")).toBe(true);
    await toca(tree, "wa-conexao-proximo-aniversario");
    expect(onProximo).toHaveBeenCalledWith("aniversario");
    tree.unmount();
  });

  it("janela fechada antes do fim: quadro 'A janela fechou antes do fim' e funil com a causa", async () => {
    const tree = await montar();
    await toca(tree, "wa-varejo-conectar");
    await act(async () => { login!.cb({ authResponse: null }); });
    await flush();
    expect(tem(tree, "wa-conexao-erro-janela_fechou")).toBe(true);
    expect(JSON.stringify(tree.toJSON())).toContain(QUADROS.janela_fechou.titulo);
    expect(mockFunil).toHaveBeenCalledWith("loja-1", "erro", "janela_fechou");
    tree.unmount();
  });

  it("erro do servidor com causa vira o quadro daquela causa", async () => {
    mockConnect.mockImplementationOnce(() => Promise.reject(Object.assign(new Error("x"), { data: { causa: "numero_em_outro_sistema", codigo: "meta-133005" } })));
    const tree = await montar();
    await toca(tree, "wa-varejo-conectar");
    await act(async () => { finish(); });
    await act(async () => { login!.cb({ authResponse: { code: "c" } }); });
    await flush();
    expect(tem(tree, "wa-conexao-erro-numero_em_outro_sistema")).toBe(true);
    // Nenhum código técnico na tela.
    expect(JSON.stringify(tree.toJSON())).not.toContain("meta-133005");
    tree.unmount();
  });

  it("celular: 'Ligue pelo computador' e o link por e-mail", async () => {
    larguraDaJanela(390);
    Object.defineProperty(window.navigator, "maxTouchPoints", { value: 5, configurable: true });
    const tree = await montar();
    expect(tem(tree, "wa-conexao-celular")).toBe(true);
    expect(tem(tree, "wa-varejo-conectar")).toBe(false);
    await toca(tree, "wa-conexao-link-email");
    expect(mockLink).toHaveBeenCalledWith("loja-1");
    expect(tem(tree, "wa-conexao-link-ok")).toBe(true);
    tree.unmount();
    Object.defineProperty(window.navigator, "maxTouchPoints", { value: 0, configurable: true });
  });

  it("janela estreita de computador (sem toque) segue o caminho normal", async () => {
    larguraDaJanela(500);
    const tree = await montar();
    expect(tem(tree, "wa-conexao-celular")).toBe(false);
    expect(tem(tree, "wa-varejo-conectar")).toBe(true);
    tree.unmount();
  });
});

import { FaixaReconectar, precisaReconectar } from "@/components/whatsapp/FaixaReconectar";

describe("faixa 'A conexão do número caiu'", () => {
  it("só aparece quando precisa reconectar, com o texto aprovado e sem termo técnico", async () => {
    const caiu: any = { ...STATUS, connected: true, precisa_reconectar: true };
    expect(precisaReconectar(STATUS)).toBe(false);
    expect(precisaReconectar({ ...STATUS, token_expired: true })).toBe(true);
    let tree: any;
    await act(async () => { tree = renderer.create(<FaixaReconectar companyId="loja-1" status={caiu} onChanged={() => {}} />); });
    await flush();
    const txt = JSON.stringify(tree.toJSON());
    expect(txt).toContain("A conexão do número caiu.");
    expect(txt).toContain("Reconectar leva um minuto, com o mesmo número; nada se perde.");
    expect(txt).not.toMatch(/token|autoriza|expirou|Meta/i);
    await toca(tree, "wa-faixa-reconectar-botao");
    expect(login).not.toBeNull();
    tree.unmount();
  });
  it("conexão em dia: nada", async () => {
    let tree: any;
    await act(async () => { tree = renderer.create(<FaixaReconectar companyId="loja-1" status={{ ...STATUS, connected: true }} onChanged={() => {}} />); });
    expect(tem(tree, "wa-faixa-reconectar")).toBe(false);
    tree.unmount();
  });
});
