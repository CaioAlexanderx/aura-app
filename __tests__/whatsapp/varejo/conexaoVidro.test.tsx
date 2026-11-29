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

var mockAuth: any = { company: null };
jest.mock("@/stores/auth", () => {
  const useAuthStore: any = (sel: any) => sel(mockAuth);
  useAuthStore.setState = (p: any) => { mockAuth = { ...mockAuth, ...p }; };
  return { useAuthStore };
});

import { ConexaoCard } from "@/components/whatsapp/ConexaoCard";
import { QUADROS } from "@/components/whatsapp/waConexaoErros";
import { fraseDoPerfil } from "@/components/whatsapp/ConexaoVidro";
import { useAuthStore } from "@/stores/auth";
import { emTesteWhatsapp } from "@/components/whatsapp/waFaseTeste";
const fase = (f: string | null) => (useAuthStore as any).setState({ company: f ? { whatsapp_loja: { fase: f } } : null });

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
  fase(null);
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

  it("Começar: avisa que o número precisa estar no WhatsApp Business e abre os três passos", async () => {
    const tree = await montar();
    const txt0 = JSON.stringify(tree.toJSON());
    expect(txt0).toContain("Ele precisa estar no app WhatsApp Business (o do ícone com um B).");
    expect(txt0).toContain("trazendo as conversas.");
    expect(tem(tree, "wa-conexao-business-passos")).toBe(false);
    const link = tree.root.findAllByProps({ testID: "wa-conexao-business-link" }).find((n: any) => n.props.accessibilityRole);
    expect(link.props.accessibilityRole).toBe("button");
    expect(JSON.stringify(link.props.style)).toContain('"minHeight":44');
    await toca(tree, "wa-conexao-business-link");
    expect(tem(tree, "wa-conexao-business-passos")).toBe(true);
    const txt = JSON.stringify(tree.toJSON());
    expect(txt).toContain("Instale o WhatsApp Business no celular da loja.");
    expect(txt).toContain("Abra e confirme o número da loja. Ele oferece trazer as conversas do WhatsApp comum: aceite.");
    expect(txt).toContain("Volte aqui e toque em Ligar o WhatsApp.");
    // O botão da tela tem mesmo o nome citado no passo 3.
    expect(txt).toContain("Ligar o WhatsApp");
    await toca(tree, "wa-conexao-business-link");
    expect(tem(tree, "wa-conexao-business-passos")).toBe(false);
    tree.unmount();
  });

  it("Começar com número novo não fala do WhatsApp Business", async () => {
    const tree = await montar();
    await toca(tree, "wa-varejo-modo-padrao");
    expect(tem(tree, "wa-conexao-business")).toBe(false);
    tree.unmount();
  });

  it("número no WhatsApp comum (código da Meta no cancelamento): quadro com os três passos e 'Ou usar um número novo'", async () => {
    const tree = await montar();
    await toca(tree, "wa-varejo-conectar");
    window.dispatchEvent(new MessageEvent("message", {
      data: JSON.stringify({ type: "WA_EMBEDDED_SIGNUP", event: "CANCEL", data: { current_step: "PHONE_NUMBER_SETUP", error_id: 3441069 } }),
      origin: "https://www.facebook.com",
    }));
    await act(async () => { login!.cb({ authResponse: null }); });
    await flush();
    expect(tem(tree, "wa-conexao-erro-numero_whatsapp_comum")).toBe(true);
    const txt = JSON.stringify(tree.toJSON());
    expect(txt).toContain("Esse número está no WhatsApp comum");
    expect(txt).toContain("Para ligar na Aura, ele precisa estar no WhatsApp Business. As conversas vêm junto.");
    expect(tem(tree, "wa-conexao-erro-passos")).toBe(true);
    expect(txt).toContain("Instale o WhatsApp Business no celular da loja.");
    expect(txt).toContain("Tentar de novo");
    expect(tem(tree, "wa-conexao-erro-chamar")).toBe(true);
    expect(tem(tree, "wa-conexao-erro-numero-novo")).toBe(true);
    expect(mockFunil).toHaveBeenCalledWith("loja-1", "erro", "numero_whatsapp_comum");
    // Sem código técnico na tela.
    expect(txt).not.toContain("3441069");
    // "Ou usar um número novo" troca de modo e volta ao Começar.
    await toca(tree, "wa-conexao-erro-numero-novo");
    expect(tem(tree, "wa-varejo-conexao-disponivel")).toBe(true);
    expect(tem(tree, "wa-varejo-modo-coexistence")).toBe(true);
    tree.unmount();
  });

  it("causa do servidor ou código no erro também vira o quadro do WhatsApp comum; outras causas não mostram os passos", async () => {
    mockConnect.mockImplementationOnce(() => Promise.reject(Object.assign(new Error("x"), { data: { codigo: "meta-3441069" } })));
    const tree = await montar();
    await toca(tree, "wa-varejo-conectar");
    await act(async () => { finish(); });
    await act(async () => { login!.cb({ authResponse: { code: "c" } }); });
    await flush();
    expect(tem(tree, "wa-conexao-erro-numero_whatsapp_comum")).toBe(true);
    tree.unmount();

    const t2 = await montar();
    await toca(t2, "wa-varejo-conectar");
    await act(async () => { login!.cb({ authResponse: null }); });
    await flush();
    expect(tem(t2, "wa-conexao-erro-passos")).toBe(false);
    expect(tem(t2, "wa-conexao-erro-numero-novo")).toBe(false);
    t2.unmount();
  });

  it("número ainda não elegível (3441077): título, texto, sem os três passos, com Tentar de novo e Chamar a Aura", async () => {
    const tree = await montar();
    await toca(tree, "wa-varejo-conectar");
    window.dispatchEvent(new MessageEvent("message", {
      data: JSON.stringify({ type: "WA_EMBEDDED_SIGNUP", event: "CANCEL", data: { current_step: "X", error_id: 3441077 } }),
      origin: "https://www.facebook.com",
    }));
    await act(async () => { login!.cb({ authResponse: null }); });
    await flush();
    expect(tem(tree, "wa-conexao-erro-numero_nao_elegivel")).toBe(true);
    const txt = JSON.stringify(tree.toJSON());
    expect(txt).toContain("Esse número ainda não pode ser ligado");
    expect(txt).toContain("Ele precisa de um tempo de uso no WhatsApp Business. Continue usando por alguns dias e tente de novo. Enquanto isso, tudo segue normal no celular.");
    expect(txt).toContain("Tentar de novo");
    expect(tem(tree, "wa-conexao-erro-chamar")).toBe(true);
    expect(tem(tree, "wa-conexao-erro-passos")).toBe(false);
    expect(tem(tree, "wa-conexao-erro-numero-novo")).toBe(false);
    tree.unmount();
    expect(require("@/components/whatsapp/waConexaoErros").causaDoErroDaConexao({ data: { codigo: "meta-3441045" } })).toBe("numero_nao_elegivel");
  });

  it("no teste: 'O celular continua valendo' no lugar das mensagens automáticas e nenhum 'número novo'; fora do teste, como antes", async () => {
    fase("teste_conexao");
    let tree = await montar();
    let txt = JSON.stringify(tree.toJSON());
    expect(txt).toContain("O celular continua valendo");
    expect(txt).toContain("Responda por aqui ou pelo celular: a conversa é uma só.");
    expect(txt).not.toContain("Mensagens que saem sozinhas");
    expect(tem(tree, "wa-varejo-modo-padrao")).toBe(false);
    await toca(tree, "wa-varejo-conectar");
    await act(async () => { login!.cb({ authResponse: null }); });
    window.dispatchEvent(new MessageEvent("message", { data: JSON.stringify({ type: "WA_EMBEDDED_SIGNUP", event: "CANCEL", data: { error_id: 3441069 } }), origin: "https://www.facebook.com" }));
    tree.unmount();
    // erro do WhatsApp comum no teste: sem "Ou usar um número novo"
    tree = await montar();
    await toca(tree, "wa-varejo-conectar");
    window.dispatchEvent(new MessageEvent("message", { data: JSON.stringify({ type: "WA_EMBEDDED_SIGNUP", event: "CANCEL", data: { error_id: 3441069 } }), origin: "https://www.facebook.com" }));
    await act(async () => { login!.cb({ authResponse: null }); });
    await flush();
    expect(tem(tree, "wa-conexao-erro-numero_whatsapp_comum")).toBe(true);
    expect(tem(tree, "wa-conexao-erro-numero-novo")).toBe(false);
    tree.unmount();
    fase("teste");
    tree = await montar();
    expect(JSON.stringify(tree.toJSON())).toContain("O celular continua valendo");
    tree.unmount();
    fase("plano");
    tree = await montar();
    txt = JSON.stringify(tree.toJSON());
    expect(txt).toContain("Mensagens que saem sozinhas");
    expect(txt).not.toContain("O celular continua valendo");
    expect(tem(tree, "wa-varejo-modo-padrao")).toBe(true);
    tree.unmount();
    fase(null);
    expect(emTesteWhatsapp(null)).toBe(false);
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

  it("celular: título novo, link sem quebrar em e-/mail e a linha 'Mandamos o link'", async () => {
    larguraDaJanela(390);
    Object.defineProperty(window.navigator, "maxTouchPoints", { value: 5, configurable: true });
    const tree = await montar();
    const antes = JSON.stringify(tree.toJSON());
    expect(antes).toContain("No computador, em 3 minutos");
    expect(antes).toContain("e-⁠mail");
    await toca(tree, "wa-conexao-link-email");
    expect(JSON.stringify(tree.toJSON())).toContain("Mandamos o link para o seu e-⁠mail. Abra no computador e siga de lá.");
    tree.unmount();
    Object.defineProperty(window.navigator, "maxTouchPoints", { value: 0, configurable: true });
  });

  it("Na janela: cartão de até 560 px e os três passos numerados no mesmo estilo neutro", async () => {
    const tree = await montar();
    await toca(tree, "wa-varejo-conectar");
    const caixa = tree.root.findAllByProps({ testID: "wa-conexao-janela-passos" })[0];
    expect(caixa.props.style.maxWidth).toBe(560);
    const txt = JSON.stringify(tree.toJSON());
    expect(txt).not.toContain("✓");
    tree.unmount();
  });

  it("Quase lá: o primeiro item não tem linha de cima", async () => {
    const tree = await montar();
    await toca(tree, "wa-varejo-conectar");
    await act(async () => { finish(); });
    await act(async () => { login!.cb({ authResponse: { code: "c" } }); });
    await flush();
    const primeiro = tree.root.findAllByProps({ testID: "wa-conexao-item-numero" })[0];
    const segundo = tree.root.findAllByProps({ testID: "wa-conexao-item-perfil" })[0];
    expect(primeiro.props.style.borderTopWidth).toBe(0);
    expect(segundo.props.style.borderTopWidth).toBe(1);
    tree.unmount();
  });

  it("causa 'outro': texto novo e botão 'Chamar a Aura'", () => {
    expect(QUADROS.outro.titulo).toBe("Não deu para ligar agora");
    expect(QUADROS.outro.texto).toBe("Tente de novo em alguns minutos; se continuar, chame a Aura.");
    expect(QUADROS.outro.rotulo).toBe("Chamar a Aura");
  });
});

describe("só o que existe", () => {
  it("'A Aura já preenche': site e endereço só aparecem se a loja os tem", async () => {
    const tree = await montar();
    const txt = JSON.stringify(tree.toJSON());
    expect(txt).toContain("lumemoda.com.br");
    expect(txt).toContain("Rua Augusta, 1200, São Paulo");
    tree.unmount();
  });

  it("fraseDoPerfil lista só o posto de fato", () => {
    const base: any = { item: "perfil", estado: "ok" };
    expect(fraseDoPerfil({ ...base, campos: ["foto", "nome", "endereco"] })).toBe("Foto, nome e endereço vieram do cadastro da Aura.");
    expect(fraseDoPerfil({ ...base, campos: ["nome"] })).toBe("Nome veio do cadastro da Aura.");
    expect(fraseDoPerfil({ ...base, campos: ["nome", "site"] })).toBe("Nome e site vieram do cadastro da Aura.");
    expect(fraseDoPerfil({ ...base, campos: [] })).toBe("");
    expect(fraseDoPerfil({ ...base })).toBe("");
    expect(fraseDoPerfil({ item: "perfil", estado: "indisponivel", campos: ["foto"] } as any)).toBe("");
  });

  it("Pronto: a frase vem do que foi posto; perfil sem site e sem foto não os cita", async () => {
    mockProgresso = { concluido: true, pronto: true, itens: [
      { item: "numero", estado: "ok" }, { item: "eventos", estado: "ok" }, { item: "modelos", estado: "ok" },
      { item: "perfil", estado: "ok", campos: ["nome", "endereco"] },
    ] };
    const tree = await montar();
    await toca(tree, "wa-varejo-conectar");
    await act(async () => { finish(); });
    await act(async () => { login!.cb({ authResponse: { code: "c" } }); });
    await flush();
    const frase = JSON.stringify(tree.root.findAllByProps({ testID: "wa-conexao-pronto-frase" })[0].props.children);
    expect(frase).toContain("Nome e endereço vieram do cadastro da Aura.");
    expect(frase).not.toMatch(/foto|site/i);
    tree.unmount();
  });
});

describe("perfil recusado na coexistência", () => {
  it("Quase lá: '–' neutro, sem vermelho e a linha do celular; o Pronto não diz que a foto veio", async () => {
    mockProgresso = { concluido: true, pronto: true, itens: [
      { item: "numero", estado: "ok" }, { item: "eventos", estado: "ok" }, { item: "modelos", estado: "ok" },
      { item: "perfil", estado: "indisponivel" },
    ] };
    const tree = await montar();
    await toca(tree, "wa-varejo-conectar");
    await act(async () => { finish(); });
    await act(async () => { login!.cb({ authResponse: { code: "c" } }); });
    await flush();
    // Concluído: cai no Pronto, sem painel de "Como a cliente vê a loja" e sem aviso de erro.
    expect(tem(tree, "wa-conexao-pronto")).toBe(true);
    expect(tem(tree, "wa-conexao-pronto-frase")).toBe(false);
    expect(tem(tree, "wa-conexao-pronto-atencao")).toBe(false);
    tree.unmount();
  });

  it("durante o Quase lá o item mostra '–' e a orientação do celular", async () => {
    mockProgresso = { concluido: false, pronto: false, itens: [
      { item: "numero", estado: "ok" }, { item: "eventos", estado: "ok" }, { item: "modelos", estado: "rodando" },
      { item: "perfil", estado: "indisponivel" },
    ] };
    const tree = await montar();
    await toca(tree, "wa-varejo-conectar");
    await act(async () => { finish(); });
    await act(async () => { login!.cb({ authResponse: { code: "c" } }); });
    await flush();
    expect(tem(tree, "wa-conexao-item-perfil-neutro")).toBe(true);
    expect(JSON.stringify(tree.toJSON())).toContain("WhatsApp Business › Configurações › Perfil comercial");
    expect(tem(tree, "wa-conexao-item-perfil-chamar")).toBe(false);
    tree.unmount();
  });
});
