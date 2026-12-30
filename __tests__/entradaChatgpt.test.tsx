// Entrada do ChatGPT: 1.5, 1.6 e 1.6b do plano 2027 (30/12/2026). Dados inventados.
import fs from "fs";
import path from "path";
import React from "react";
import renderer, { act } from "react-test-renderer";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const mockReplace = jest.fn();
const mockPush = jest.fn();
const mockRouter = { replace: mockReplace, push: mockPush, canGoBack: () => false, back: jest.fn() };
let mockNavState: any = { key: "raiz" };
let mockParams: any = {};
jest.mock("expo-router", () => ({
  useRouter: () => mockRouter,
  useRootNavigationState: () => mockNavState,
  useLocalSearchParams: () => mockParams,
  Redirect: () => null,
}));
let mockAuth: any;
jest.mock("@/stores/auth", () => ({
  useAuthStore: Object.assign((sel: any) => (typeof sel === "function" ? sel(mockAuth) : mockAuth), { getState: () => mockAuth }),
}));
let mockModulos: Set<string> = new Set();
jest.mock("@/hooks/useVisibleModules", () => ({
  ...jest.requireActual("@/hooks/useVisibleModules"),
  useVisibleModules: () => mockModulos,
  useVisibleModulesProntos: () => true,
}));
let mockConsulta = false;
jest.mock("@/hooks/useEstoqueConsulta", () => ({ useEstoqueConsulta: () => ({ consulta: mockConsulta, carregando: false }) }));
jest.mock("@/components/RequireCompanyScope", () => ({ RequireCompanyScope: (p: any) => { const { View } = require("react-native"); return <View testID={"pede-loja-" + p.context} />; } }));
jest.mock("@/components/painel-vidro/FundoDoPainel", () => ({ FundoDoPainel: () => null }));
jest.mock("@/components/WebPortal", () => ({ WebPortal: ({ children }: any) => children }));
const mockSituacao = jest.fn();
const mockEnviarLista = jest.fn();
jest.mock("@/services/mandaFotoApi", () => ({
  ...jest.requireActual("@/services/mandaFotoApi"),
  mandaFotoApi: { situacao: (...a: any[]) => mockSituacao(...a), enviarLista: (...a: any[]) => mockEnviarLista(...a) },
}));
const mockMe = jest.fn();
jest.mock("@/services/api", () => ({ request: jest.fn(), authApi: { meSession: () => mockMe() } }));
const mockCopiar = jest.fn();
jest.mock("@/utils/clipboard", () => ({ copyToClipboard: (t: string) => mockCopiar(t) }));

import EntradaChatgptScreen from "@/app/chatgpt/index";
import ColarListaScreen from "@/app/chatgpt/lista";
import { CHATGPT_URL, LISTA_MAX, MOD_COLAR_LISTA, MOD_ENTRADA_CHATGPT, PEDIDO_AO_CHATGPT, ROTA_COLAR_LISTA, TEXTOS_ENTRADA, TEXTOS_LISTA } from "@/constants/entradaChatgpt";
import { computeVisibleModules, MODULE_PLAN_MAP, PERM_TO_MODULES } from "@/hooks/useVisibleModules";
import { falhaDaLista, frenteComEntrada, juntarColado, linkParaOMeuWhatsapp } from "@/utils/entradaChatgpt";
import { CHAVE_DA_ORIGEM, _zerarOrigemEmMemoria, veioDoChatgpt } from "@/utils/origemDoCadastro";
import { numeroDoMe } from "@/utils/whatsappDoCadastro";

const LOTE = { id: "lote-1", origem: "lista", status: "recebido", fotos: 0, miniaturas: [], prazo: null, pecas_prontas: 0, faltam_preco: 0 };
const LISTA = "Vestido midi linho, P M G, 6 un., R$ 189,90\nBlusa canelada azul, M G, 4 un., sem preço";
const espera = async () => { for (let i = 0; i < 8; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };

beforeEach(() => {
  mockParams = {};
  [mockReplace, mockPush, mockSituacao, mockEnviarLista, mockMe, mockCopiar].forEach((m) => m.mockReset());
  mockNavState = { key: "raiz" };
  mockConsulta = false;
  mockAuth = {
    token: "t", isHydrated: true, isDemo: false, consolidatedView: false, trialActive: true, refreshMe: jest.fn().mockResolvedValue(undefined),
    company: { id: "loja-1", name: "Ateliê Marê", plan: "essencial", member_role: "owner" }, user: { name: "Pessoa Teste" },
  };
  mockModulos = computeVisibleModules("essencial", null, undefined);
  mockSituacao.mockResolvedValue({ ligado: true, lote: null });
  mockMe.mockResolvedValue({});
  mockCopiar.mockResolvedValue(true);
});

async function montar(Tela: React.ComponentType) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  let t!: renderer.ReactTestRenderer;
  await act(async () => { t = renderer.create(<QueryClientProvider client={qc}><Tela /></QueryClientProvider>); });
  await espera();
  return t;
}
const achar = (t: any, id: string) => t.root.findAll((n: any) => n.props?.testID === id, { deep: false })[0];
const todos = (t: any, id: string) => t.root.findAll((n: any) => n.props?.testID === id, { deep: false });
const tocar = async (t: any, id: string) => { await act(async () => { achar(t, id).props.onPress(); }); await espera(); };
const escreve = async (t: any, id: string, v: string) => { await act(async () => { achar(t, id).props.onChangeText(v); }); await espera(); };
const tela = (t: any) => JSON.stringify(t.toJSON());

describe("quem entra", () => {
  test("chaves próprias, no Essencial e na permissão do Estoque", () => {
    for (const mod of [MOD_ENTRADA_CHATGPT, MOD_COLAR_LISTA]) {
      expect((MODULE_PLAN_MAP as any)[mod]).toBe("essencial");
      expect(PERM_TO_MODULES.estoque).toContain(mod);
      expect(Object.keys(PERM_TO_MODULES).filter((p) => PERM_TO_MODULES[p].includes(mod))).toEqual(["estoque"]);
      expect(computeVisibleModules("essencial", null, undefined).has(mod)).toBe(true);
      expect(computeVisibleModules("essencial", { estoque: false } as any, undefined).has(mod)).toBe(false);
    }
  });
  test.each([
    ["envio desligado no servidor", () => mockSituacao.mockResolvedValue({ ligado: false, lote: null })],
    ["sem Estoque", () => { mockModulos.delete("estoque"); }],
    ["só consulta", () => { mockConsulta = true; }],
    ["demonstração", () => { mockAuth.isDemo = true; }],
    ["Studio", () => { mockAuth.company.vertical_active = "studio"; }],
    ["Odonto", () => { mockAuth.company.vertical_active = "odonto"; }],
  ])("%s: vai para o Painel nas duas telas", async (_n, prepara) => {
    prepara();
    for (const Tela of [EntradaChatgptScreen, ColarListaScreen]) {
      mockReplace.mockClear();
      const t = await montar(Tela);
      expect(mockReplace).toHaveBeenCalledWith("/(tabs)");
      expect(achar(t, "tela-entrada-chatgpt") || achar(t, "tela-colar-lista")).toBeUndefined();
    }
  });
  test("sem internet: a entrada segue para o Painel; colar oferece tentar de novo", async () => {
    mockSituacao.mockRejectedValue(Object.assign(new Error("x"), { isNetworkError: true }));
    await montar(EntradaChatgptScreen);
    expect(mockReplace).toHaveBeenCalledWith("/(tabs)");
    mockReplace.mockClear();
    const t = await montar(ColarListaScreen);
    expect(mockReplace).not.toHaveBeenCalled();
    mockSituacao.mockResolvedValue({ ligado: true, lote: null });
    await tocar(t, "chatgpt-recarregar");
    expect(achar(t, "tela-colar-lista")).toBeTruthy();
  });
  test("Todas as lojas: a entrada vai ao Painel e colar pede a loja, sem consultar o servidor", async () => {
    mockAuth.consolidatedView = true; mockAuth.company = null;
    await montar(EntradaChatgptScreen);
    expect(mockReplace).toHaveBeenCalledWith("/(tabs)");
    const t = await montar(ColarListaScreen);
    expect(achar(t, "pede-loja-" + MOD_COLAR_LISTA)).toBeTruthy();
    expect(mockSituacao).not.toHaveBeenCalled();
  });
  test("recarga direto no endereço: nada navega antes da sessão e do navegador raiz", async () => {
    mockNavState = undefined; mockModulos = new Set();
    await montar(EntradaChatgptScreen);
    mockNavState = { key: "raiz" }; mockAuth.isHydrated = false;
    await montar(EntradaChatgptScreen);
    expect(mockReplace).not.toHaveBeenCalled();
  });
  test("a entrada é só de quem chegou pelo ChatGPT", () => {
    const grava = (o: any) => { _zerarOrigemEmMemoria(); localStorage.setItem(CHAVE_DA_ORIGEM, JSON.stringify({ first_seen_at: new Date().toISOString(), ...o })); };
    grava({ utm_source: "chatgpt.com" }); expect(veioDoChatgpt()).toBe(true);
    grava({ referrer: "chatgpt.com" }); expect(veioDoChatgpt()).toBe(true);
    grava({ utm_source: "instagram" }); expect(veioDoChatgpt()).toBe(false);
    grava({ utm_source: "chatgpt.com", first_seen_at: "2020-01-01T00:00:00Z" }); expect(veioDoChatgpt()).toBe(false);
    localStorage.clear(); _zerarOrigemEmMemoria(); expect(veioDoChatgpt()).toBe(false);
    const layout = fs.readFileSync(path.join(__dirname, "../app/_layout.tsx"), "utf8");
    expect(layout).toContain('destino === "/(tabs)" && veioDoChatgpt() ? ROTA_ENTRADA_CHATGPT : destino');
  });
  test("frentes", () => {
    expect(frenteComEntrada({ vertical_active: null }, false)).toBe(true);
    expect(frenteComEntrada({ vertical_active: null }, true)).toBe(false);
    expect(frenteComEntrada(null, false)).toBe(false);
    for (const v of ["food", "odonto", "studio", "karate_dojo"]) expect(frenteComEntrada({ vertical_active: v }, false)).toBe(false);
  });
});

describe("Sua conta está pronta", () => {
  test("textos do mockup; o parágrafo do teste só durante o teste", async () => {
    let t = await montar(EntradaChatgptScreen);
    for (const x of ["Ateliê Marê · conta criada", "Sua conta está pronta", "São 15 dias de teste grátis, sem cartão. Depois disso, o Caixa continua com você.", "Mandar foto", "Copiar o pedido", "Colar a lista", "Mandar o link para o meu WhatsApp", "O link abre no computador da loja também."]) expect(tela(t)).toContain(x);
    mockAuth.trialActive = false;
    t = await montar(EntradaChatgptScreen);
    expect(tela(t)).not.toContain("15 dias de teste");
  });
  test("Mandar foto abre a tela de envio e diz de onde veio", async () => {
    const t = await montar(EntradaChatgptScreen);
    await tocar(t, "entrada-botao-foto");
    expect(mockPush).toHaveBeenCalledWith({ pathname: "/estoque/mandar-foto", params: { origem: "chatgpt" } });
  });
  test("copiar: o pedido inteiro, a confirmação e o caminho de ida e volta", async () => {
    const t = await montar(EntradaChatgptScreen);
    await tocar(t, "entrada-copiar");
    expect(mockCopiar).toHaveBeenCalledWith("Vou te mandar fotos do meu caderno de produtos. Passe a limpo em uma lista com nome, tamanho, cor, quantidade e preço de cada peça, do jeito que está escrito. Onde não tiver preço, deixe em branco.");
    expect(tela(t)).toContain("Pedido copiado");
    const abrir = achar(t, "pedido-abrir");
    expect(abrir.props.href).toBe(CHATGPT_URL);
    expect(abrir.findAll((n: any) => n.props?.hrefAttrs)[0].props.hrefAttrs).toEqual({ target: "_blank", rel: "noopener noreferrer" });
    await tocar(t, "pedido-abrir");
    expect(mockPush).toHaveBeenCalledWith(ROTA_COLAR_LISTA);
    expect(achar(t, "pedido-folha")).toBeUndefined();
  });
  test("se não copiar, não diz que copiou, e o texto fica selecionável", async () => {
    mockCopiar.mockResolvedValue(false);
    const t = await montar(EntradaChatgptScreen);
    await tocar(t, "entrada-copiar");
    expect(tela(t)).not.toContain("Pedido copiado");
    expect(tela(t)).toContain("Copie o pedido");
    expect(achar(t, "pedido-texto").props.selectable).toBe(true);
    expect(tela(t)).toContain(PEDIDO_AO_CHATGPT);
    await tocar(t, "pedido-agora-nao");
    expect(achar(t, "pedido-folha")).toBeUndefined();
  });
  test("o link do WhatsApp vai para o número do cadastro", async () => {
    mockMe.mockResolvedValue({ whatsapp_handshake: { estado: "aguardando", whatsapp: "(11) 90000-0000" } });
    const t = await montar(EntradaChatgptScreen);
    expect(achar(t, "entrada-whatsapp").props.href).toBe("https://wa.me/5511900000000?text=" + encodeURIComponent(TEXTOS_ENTRADA.whatsappTexto));
    expect(linkParaOMeuWhatsapp("5511900000000")).toContain("wa.me/5511900000000?");
    for (const n of [null, "", "123"]) expect(linkParaOMeuWhatsapp(n)).toMatch(/^https:\/\/wa\.me\/\?text=/);
    for (const r of [null, {}, { whatsapp_handshake: null }, { whatsapp_handshake: { whatsapp: "12" } }]) expect(numeroDoMe(r)).toBeNull();
  });
});

describe("Cole a lista aqui", () => {
  test("lê, mostra quantas e envia o texto inteiro", async () => {
    mockSituacao.mockResolvedValue({ ligado: true, lote: null, prazo_se_mandar_agora: new Date(Date.now() + 24 * 3600_000).toISOString() });
    mockEnviarLista.mockResolvedValue(LOTE);
    const t = await montar(ColarListaScreen);
    expect(achar(t, "previa")).toBeUndefined();
    expect(achar(t, "lista-prazo")).toBeTruthy();
    await escreve(t, "lista-texto", LISTA);
    expect(tela(t)).toContain("2 peças lidas");
    expect(todos(t, "previa-peca")).toHaveLength(0);
    await tocar(t, "lista-enviar");
    expect(mockEnviarLista).toHaveBeenCalledWith("loja-1", LISTA);
    expect(tela(t)).toContain("Recebemos sua lista");
    expect(tela(t)).toContain("A gente avisa quando seus produtos ficarem prontos.");
    await tocar(t, "lista-ir-estoque");
    expect(mockReplace).toHaveBeenCalledWith("/estoque");
  });
  test("sem prazo do servidor, nenhuma hora é prometida", async () => {
    const t = await montar(ColarListaScreen);
    expect(achar(t, "lista-prazo")).toBeUndefined();
  });
  test("quem vem do Estoque vê a lista de produtos, sem o ChatGPT; o resto é igual", async () => {
    mockParams = { origem: "estoque" };
    const t = await montar(ColarListaScreen);
    for (const x of ["Lista de produtos", "Cole a lista aqui", "Uma peça por linha, com o que você tiver: nome, tamanho, cor, quantidade e preço."]) expect(tela(t)).toContain(x);
    await escreve(t, "lista-texto", "???");
    await tocar(t, "lista-enviar");
    expect(tela(t)).toContain("Não encontramos nenhuma peça nesse texto. Escreva uma peça por linha.");
    expect(tela(t)).not.toContain("ChatGPT");
    expect(mockEnviarLista).not.toHaveBeenCalled();
  });
  test("vazia, grande demais ou sem peça: explica e não envia", async () => {
    const t = await montar(ColarListaScreen);
    for (const [v, aviso] of [["  \n", TEXTOS_LISTA.vazia], ["Blusa, R$ 10,00\n".repeat(1500), TEXTOS_LISTA.grande], ["Claro! Me mande as fotos do caderno.", TEXTOS_LISTA.semPeca]]) {
      await escreve(t, "lista-texto", v);
      await tocar(t, "lista-enviar");
      expect(tela(t)).toContain(aviso);
    }
    expect("Blusa, R$ 10,00\n".repeat(1500).length).toBeGreaterThan(LISTA_MAX);
    expect(mockEnviarLista).not.toHaveBeenCalled();
  });
  test("se não for, o texto continua no campo e dá para tentar de novo", async () => {
    mockEnviarLista.mockRejectedValueOnce(Object.assign(new Error("x"), { isNetworkError: true })).mockResolvedValueOnce(LOTE);
    const t = await montar(ColarListaScreen);
    await escreve(t, "lista-texto", LISTA);
    await tocar(t, "lista-enviar");
    expect(tela(t)).toContain(TEXTOS_LISTA.semConexao);
    expect(achar(t, "lista-texto").props.value).toBe(LISTA);
    await tocar(t, "lista-enviar");
    expect(achar(t, "lista-recebida")).toBeTruthy();
    expect(falhaDaLista({ status: 403, message: "Sem permissão." })).toBe("Sem permissão.");
    expect(falhaDaLista({ status: 500, message: "Internal" })).toBe(TEXTOS_LISTA.naoFoi);
  });
  test("a linha em dúvida aparece aberta, primeiro, e não impede o envio", async () => {
    mockEnviarLista.mockResolvedValue(LOTE);
    const t = await montar(ColarListaScreen);
    await escreve(t, "lista-texto", LISTA + "\nSaia midi - P M - 119");
    expect(tela(t)).toContain("1 linha para corrigir");
    expect(tela(t)).toContain("a gente confere essa linha.");
    expect(tela(t)).toContain("119 é o preço ou a quantidade?");
    expect(tela(t).indexOf("previa-duvida")).toBeLessThan(tela(t).indexOf("previa-peca"));
    await tocar(t, "lista-enviar");
    expect(mockEnviarLista.mock.calls[0][1]).toContain("Saia midi - P M - 119");
  });
  test("corrigir reescreve só a linha; preço ruim não entra; tirar tem volta", async () => {
    const t = await montar(ColarListaScreen);
    await escreve(t, "lista-texto", LISTA + "\nSaia midi - P M - 119");
    await tocar(t, "previa-corrigir");
    // A pergunta continua à vista enquanto a pessoa responde (Nina, 30/12/2026).
    expect(achar(t, "previa-motivo").props.children).toBe("119 é o preço ou a quantidade?");
    expect(achar(t, "previa-campo-Preço").props.value).toBe("");
    await escreve(t, "previa-campo-Preço", "a combinar");
    await tocar(t, "previa-pronto");
    expect(tela(t)).toContain("Escreva só o preço, como 189,90.");
    await escreve(t, "previa-campo-Preço", "119");
    await tocar(t, "previa-pronto");
    expect(achar(t, "lista-texto").props.value).toBe(LISTA + "\nSaia midi, P M, R$ 119,00");
    expect(tela(t)).toContain("3 peças lidas");
    await act(async () => { todos(t, "previa-peca")[0].props.onPress(); }); await espera();
    await tocar(t, "previa-tirar");
    expect(achar(t, "lista-texto").props.value).not.toContain("Vestido");
    await tocar(t, "previa-desfazer");
    expect(achar(t, "lista-texto").props.value).toContain("Vestido midi linho, P M G, 6 un., R$ 189,90");
  });
  test("Colar lê a área de transferência; se o aparelho não deixar, pede para colar no campo", async () => {
    const antes = (navigator as any).clipboard;
    const readText = jest.fn().mockResolvedValue(LISTA);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { readText } });
    const t = await montar(ColarListaScreen);
    await tocar(t, "lista-colar");
    expect(achar(t, "lista-texto").props.value).toBe(LISTA);
    readText.mockRejectedValue(new Error("negado"));
    await tocar(t, "lista-colar");
    expect(tela(t)).toContain(TEXTOS_LISTA.coleNoCampo);
    expect(achar(t, "lista-texto").props.value).toBe(LISTA);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: antes });
    expect(juntarColado("Blusa", "Saia\r\nCinto")).toBe("Blusa\nSaia\nCinto");
    expect(juntarColado("Blusa\nSaia", "Saia")).toBe("Blusa\nSaia");
  });
});
