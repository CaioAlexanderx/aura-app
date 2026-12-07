// ============================================================
// /conectar: autorização da conexão com o ChatGPT (07/12/2026)
//
// Mockup aprovado: docs/mockups/chatgpt-conexao-aura.html (A1–A5). Trava:
//   1. sem login, o login da Aura no palco (A1) e, depois de entrar, o pedido;
//   2. A2: a dona escolhe a loja e o escopo vai certo no aprovar (id ou "todas");
//   3. A3: item sem permissão "Fica de fora" com o porquê e a loja fixa;
//   4. A4: "Pronto!" e o redirect do backend; Cancelar chama o negar;
//   5. A5: bloqueio "teste" (Ver planos) e "pausa" (Pagar, Falar com a gente);
//   6. pedido expirado ou que não existe: mensagem gentil.
// Dados fictícios do mockup (Lume Moda, Marina, Bia).
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";

jest.mock("expo-font", () => ({ useFonts: () => [true], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/LGPDConsent", () => ({ useLgpdConsentInset: () => 0 }));

const mockPush = jest.fn();
let mockParams: Record<string, any> = {};
jest.mock("expo-router", () => ({
  router: { push: (...a: any[]) => mockPush(...a), replace: jest.fn() },
  useLocalSearchParams: () => mockParams,
}));

const mockLogin = jest.fn();
const mockLogout = jest.fn();
let mockAuth: any = {};
jest.mock("@/stores/auth", () => {
  const useAuthStore: any = () => mockAuth;
  useAuthStore.getState = () => mockAuth;
  return { useAuthStore };
});

jest.mock("@/services/api", () => {
  class ApiError extends Error {
    status: number; data: any;
    constructor(message: string, status: number, data?: any) { super(message); this.status = status; this.data = data; }
  }
  return { ApiError, request: jest.fn() };
});

const mockPedido = jest.fn();
const mockAprovar = jest.fn();
const mockNegar = jest.fn();
jest.mock("@/services/conexoesIaApi", () => ({
  conexoesIaApi: {
    pedido: (...a: any[]) => mockPedido(...a),
    aprovar: (...a: any[]) => mockAprovar(...a),
    negar: (...a: any[]) => mockNegar(...a),
  },
}));

import { ApiError } from "@/services/api";
import TelaConectar, { navegacao, ESPERA_DO_REDIRECT_MS } from "@/components/conexoesIa/TelaConectar";
import { ROTA_CHECKOUT } from "@/utils/muroDeAssinatura";

const ITENS_TODOS = ["vendas", "produtos", "estoque", "clientes", "fiscal", "financeiro", "contas_a_receber", "relatorio"];

function pedidoDaDona(extra: any = {}) {
  return {
    cliente: "ChatGPT",
    itens: ITENS_TODOS.map((chave) => ({ chave, liberado: true })),
    lojas: [{ id: "c1", nome: "Lume Moda Centro" }, { id: "c2", nome: "Lume Moda Shopping" }],
    pode_consolidado: true,
    loja_fixa: null,
    bloqueio: null,
    expirado: false,
    ...extra,
  };
}

function pedidoDaVendedora() {
  return {
    cliente: "ChatGPT",
    itens: ITENS_TODOS.map((chave) => ({
      chave,
      liberado: ["financeiro", "contas_a_receber", "relatorio"].indexOf(chave) < 0,
      motivo: ["financeiro", "contas_a_receber", "relatorio"].indexOf(chave) < 0 ? undefined : "financeiro",
    })),
    lojas: [{ id: "c1", nome: "Lume Moda Centro" }],
    pode_consolidado: false,
    loja_fixa: { id: "c1", nome: "Lume Moda Centro" },
    bloqueio: null,
    expirado: false,
  };
}

const DONA = {
  token: "t", isHydrated: true, consolidatedView: false, availableCompanies: [],
  user: { name: "Marina Alves", email: "marina@lumemoda.exemplo" },
  company: { id: "c1", trade_name: "Lume Moda Centro", member_role: "owner" },
};
const BIA = {
  token: "t", isHydrated: true, consolidatedView: false, availableCompanies: [],
  user: { name: "Bia Rocha", email: "bia@lumemoda.exemplo" },
  company: { id: "c1", trade_name: "Lume Moda Centro", member_role: "Vendedora" },
};

function textos(node: any, out: string[] = []): string[] {
  if (node == null) return out;
  if (typeof node === "string") { out.push(node); return out; }
  if (Array.isArray(node)) { node.forEach((n) => textos(n, out)); return out; }
  textos(node.children, out);
  return out;
}
const tudo = (t: renderer.ReactTestRenderer) => textos(t.toJSON()).join("");
const achar = (t: renderer.ReactTestRenderer, id: string) => t.root.findAll((n) => (n.props as any).testID === id);
const apertar = async (t: renderer.ReactTestRenderer, id: string) => {
  const alvo = achar(t, id).find((n) => typeof (n.props as any).onPress === "function");
  if (!alvo) throw new Error("sem botão " + id);
  await act(async () => { await (alvo.props as any).onPress(); });
};
async function montar() {
  let t!: renderer.ReactTestRenderer;
  await act(async () => { t = renderer.create(<TelaConectar />); });
  for (let i = 0; i < 3; i++) await act(async () => { await Promise.resolve(); });
  return t;
}

const abrir = jest.fn();
const abrirEmOutraAba = jest.fn();
const original = { ...navegacao };

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = { pedido: "pd-1" };
  mockAuth = { ...DONA, login: mockLogin, logout: mockLogout, isLoading: false };
  navegacao.abrir = abrir;
  navegacao.abrirEmOutraAba = abrirEmOutraAba;
  mockNegar.mockResolvedValue({ redirect: "https://chatgpt.com/cb?error=access_denied&state=s" });
  mockAprovar.mockResolvedValue({ redirect: "https://chatgpt.com/cb?code=abc&state=s" });
});
afterAll(() => { navegacao.abrir = original.abrir; navegacao.abrirEmOutraAba = original.abrirEmOutraAba; });

describe("A2: dona com duas lojas", () => {
  test("lê o pedido, mostra os itens, quem está logado e as lojas com 'Todas as lojas'", async () => {
    mockPedido.mockResolvedValue(pedidoDaDona());
    const t = await montar();
    expect(mockPedido).toHaveBeenCalledWith("pd-1");
    const txt = tudo(t);
    expect(txt).toContain("O ChatGPT quer ler os dados da sua loja");
    expect(txt).toContain("Com isso você pergunta sobre a loja numa conversa e ele responde com os seus números.");
    expect(txt).toContain("Marina Alves");
    expect(txt).toContain("Dona · marina@lumemoda.exemplo");
    expect(txt).toContain("Só leitura: o ChatGPT não altera nada na Aura.");
    expect(txt).toContain("Vendasresumo e histórico");
    expect(txt).toContain("Contas a receber e crediárioquem deve e quanto");
    expect(txt).toContain("CPF e telefone dos seus clientes chegam mascarados.");
    expect(txt).toContain("Todas as lojasOs números das duas somados");
    expect(txt).not.toContain("Fica de fora");
    expect(txt).toContain("Você pode desconectar quando quiser em Configurações › Plano e conta › Conexões com IA.");
    t.unmount();
  });

  test("a loja em que ela está abre marcada e o escopo vai certo no Permitir", async () => {
    mockPedido.mockResolvedValue(pedidoDaDona());
    const t = await montar();
    const marcada = (id: string) => (achar(t, "conectar-loja-" + id).find((n) => (n.props as any).accessibilityState)!.props as any).accessibilityState.checked;
    expect(marcada("c1")).toBe(true);
    expect(marcada("todas")).toBe(false);

    await apertar(t, "conectar-loja-c2");
    expect(marcada("c2")).toBe(true);
    await apertar(t, "conectar-loja-todas");
    expect(marcada("todas")).toBe(true);

    jest.useFakeTimers();
    try {
      await apertar(t, "conectar-permitir");
      expect(mockAprovar).toHaveBeenCalledWith("pd-1", "todas");
      const txt = tudo(t);
      expect(txt).toContain("Pronto! Pode voltar ao ChatGPT");
      expect(txt).toContain("Ele já consegue ler os dados de todas as suas lojas.");
      expect(txt).toContain("Reabrindo o ChatGPT para você…");
      expect(abrir).not.toHaveBeenCalled();
      act(() => { jest.advanceTimersByTime(ESPERA_DO_REDIRECT_MS + 10); });
      expect(abrir).toHaveBeenCalledWith("https://chatgpt.com/cb?code=abc&state=s");
    } finally {
      jest.useRealTimers();
    }
    t.unmount();
  });

  test("uma loja escolhida: o id dela no aprovar e o nome no 'Pronto!'; o botão reserva abre na hora", async () => {
    mockPedido.mockResolvedValue(pedidoDaDona());
    const t = await montar();
    await apertar(t, "conectar-loja-c2");
    await apertar(t, "conectar-permitir");
    expect(mockAprovar).toHaveBeenCalledWith("pd-1", "c2");
    expect(tudo(t)).toContain("Ele já consegue ler os dados da Lume Moda Shopping.");
    await apertar(t, "conectar-voltar-agora");
    expect(abrir).toHaveBeenCalledWith("https://chatgpt.com/cb?code=abc&state=s");
    t.unmount();
  });

  test("Cancelar chama o negar, mostra 'Tudo bem, nada foi conectado' e volta ao ChatGPT", async () => {
    mockPedido.mockResolvedValue(pedidoDaDona());
    const t = await montar();
    await apertar(t, "conectar-cancelar");
    expect(mockNegar).toHaveBeenCalledWith("pd-1");
    expect(mockAprovar).not.toHaveBeenCalled();
    expect(tudo(t)).toContain("Tudo bem, nada foi conectado");
    await apertar(t, "conectar-voltar");
    expect(abrir).toHaveBeenCalledWith("https://chatgpt.com/cb?error=access_denied&state=s");
    t.unmount();
  });

  test("erro no aprovar aparece no cartão, sem sair da tela", async () => {
    mockPedido.mockResolvedValue(pedidoDaDona());
    mockAprovar.mockRejectedValue(new (ApiError as any)("A conta está com a mensalidade em aberto.", 403));
    const t = await montar();
    await apertar(t, "conectar-permitir");
    expect(achar(t, "conectar-erro").length).toBeGreaterThan(0);
    expect(tudo(t)).toContain("A conta está com a mensalidade em aberto.");
    expect(achar(t, "conectar-consentir").length).toBeGreaterThan(0);
    t.unmount();
  });
});

describe("A3: vendedora sem Financeiro", () => {
  test("itens sem permissão 'Fica de fora', com o porquê, e a loja fixa vai no escopo", async () => {
    mockAuth = { ...BIA, login: mockLogin, logout: mockLogout, isLoading: false };
    mockPedido.mockResolvedValue(pedidoDaVendedora());
    const t = await montar();
    const txt = tudo(t);
    expect(txt).toContain("O ChatGPT quer ler os dados da loja");
    expect(txt).toContain("Ele vê o mesmo que você vê na Aura, nada além disso.");
    expect(txt).toContain("Vendedora · Lume Moda Centro");
    ["financeiro", "contas_a_receber", "relatorio"].forEach((k) => {
      expect(achar(t, "conectar-fica-de-fora-" + k).length).toBeGreaterThan(0);
    });
    expect(achar(t, "conectar-fica-de-fora-vendas")).toHaveLength(0);
    expect(txt.split("Fica de fora").length - 1).toBe(3);
    // O item de fora não mostra a descrição.
    expect(txt).not.toContain("resumo de entradas e saídas");
    expect(txt).toContain("Seu acesso na equipe não inclui o Financeiro. Se precisar, peça para quem cuida da loja liberar.");
    expect(txt).toContain("CPF e telefone dos clientes chegam mascarados.");
    expect(txt).toContain("A loja em que você trabalha");
    expect(achar(t, "conectar-loja-todas")).toHaveLength(0);

    await apertar(t, "conectar-permitir");
    expect(mockAprovar).toHaveBeenCalledWith("pd-1", "c1");
    expect(tudo(t)).toContain("Ele já consegue ler os dados da Lume Moda Centro.");
    t.unmount();
  });
});

describe("A5: bloqueios", () => {
  test("teste grátis: planos pagos, Ver planos e Voltar ao ChatGPT (negar)", async () => {
    mockPedido.mockResolvedValue(pedidoDaDona({ bloqueio: { tipo: "teste" } }));
    const t = await montar();
    const txt = tudo(t);
    expect(txt).toContain("A conexão com o ChatGPT faz parte dos planos pagos");
    expect(txt).toContain("Você está no teste grátis. Ela vem no Essencial e no Negócio, sem custo a mais.");
    expect(txt).toContain("Nada foi conectado.");
    expect(achar(t, "conectar-permitir")).toHaveLength(0);
    await apertar(t, "conectar-ver-planos");
    expect(mockPush).toHaveBeenCalledWith("/(tabs)/planos");
    await apertar(t, "conectar-voltar");
    expect(mockNegar).toHaveBeenCalledWith("pd-1");
    expect(abrir).toHaveBeenCalledWith("https://chatgpt.com/cb?error=access_denied&state=s");
    t.unmount();
  });

  test("pausa: Pagar a mensalidade leva ao checkout e Falar com a gente abre o WhatsApp da Aura", async () => {
    mockPedido.mockResolvedValue(pedidoDaDona({ bloqueio: { tipo: "pausa" } }));
    const t = await montar();
    const txt = tudo(t);
    expect(txt).toContain("Sua conta está em pausa por enquanto");
    expect(txt).toContain("Ficou uma mensalidade em aberto. Acontece.");
    expect(txt).toContain("Nada foi conectado. Depois de pagar, volte ao ChatGPT e toque em Conectar de novo.");
    await apertar(t, "conectar-pagar");
    expect(mockPush).toHaveBeenCalledWith(ROTA_CHECKOUT);
    await apertar(t, "conectar-falar");
    expect(abrirEmOutraAba).toHaveBeenCalledWith(expect.stringMatching(/^https:\/\/wa\.me\/\d+/));
    expect(mockNegar).not.toHaveBeenCalled();
    t.unmount();
  });
});

describe("A1 e pedido vencido", () => {
  test("sem login: o login da Aura no palco; depois de entrar, o pedido aparece", async () => {
    mockAuth = { token: null, isHydrated: true, user: null, company: null, login: mockLogin, logout: mockLogout, isLoading: false, availableCompanies: [] };
    mockPedido.mockResolvedValue(pedidoDaDona());
    const t = await montar();
    const txt = tudo(t);
    expect(txt).toContain("Bom te ver por aqui.");
    expect(txt).toContain("Para conectar o ChatGPT, entre na sua conta Aura.");
    expect(txt).toContain("Sua senha fica só com a Aura. O ChatGPT nunca vê.");
    expect(mockPedido).not.toHaveBeenCalled();

    mockLogin.mockImplementation(async () => { mockAuth = { ...mockAuth, ...DONA }; });
    act(() => { (achar(t, "conectar-email").find((n) => (n.props as any).onChangeText)!.props as any).onChangeText("marina@lumemoda.exemplo"); });
    act(() => { (achar(t, "conectar-senha").find((n) => (n.props as any).onChangeText)!.props as any).onChangeText("segredo"); });
    await apertar(t, "conectar-entrar-e-continuar");
    expect(mockLogin).toHaveBeenCalledWith("marina@lumemoda.exemplo", "segredo");
    await act(async () => { t.update(<TelaConectar />); });
    for (let i = 0; i < 3; i++) await act(async () => { await Promise.resolve(); });
    expect(mockPedido).toHaveBeenCalledWith("pd-1");
    expect(tudo(t)).toContain("O ChatGPT quer ler os dados da sua loja");
    t.unmount();
  });

  test("senha errada: a linha pêssego no cartão", async () => {
    mockAuth = { token: null, isHydrated: true, user: null, company: null, login: mockLogin, logout: mockLogout, isLoading: false, availableCompanies: [] };
    mockLogin.mockRejectedValue(new (ApiError as any)("Credenciais inválidas", 401));
    const t = await montar();
    act(() => { (achar(t, "conectar-email").find((n) => (n.props as any).onChangeText)!.props as any).onChangeText("marina@lumemoda.exemplo"); });
    act(() => { (achar(t, "conectar-senha").find((n) => (n.props as any).onChangeText)!.props as any).onChangeText("errada"); });
    await apertar(t, "conectar-entrar-e-continuar");
    expect(achar(t, "conectar-senha-errada").length).toBeGreaterThan(0);
    t.unmount();
  });

  test("Trocar de conta sai e volta ao login", async () => {
    mockPedido.mockResolvedValue(pedidoDaDona());
    const t = await montar();
    await apertar(t, "conectar-trocar-conta");
    expect(mockLogout).toHaveBeenCalled();
    expect(tudo(t)).toContain("Bom te ver por aqui.");
    t.unmount();
  });

  test("pedido expirado (410 {expirado:true}, campo ou 404) e sem pedido na URL: tentar de novo pelo ChatGPT", async () => {
    mockPedido.mockResolvedValue(pedidoDaDona({ expirado: true }));
    let t = await montar();
    expect(tudo(t)).toContain("Esse pedido de conexão expirou");
    expect(tudo(t)).toContain("Volte ao ChatGPT e toque em Conectar de novo");
    t.unmount();

    // Contrato fechado: expirado vem como 410 { expirado: true }.
    mockPedido.mockRejectedValue(new (ApiError as any)("Pedido expirado", 410, { expirado: true }));
    t = await montar();
    expect(achar(t, "conectar-expirado").length).toBeGreaterThan(0);
    t.unmount();

    mockPedido.mockRejectedValue(new (ApiError as any)("Pedido não encontrado", 404));
    t = await montar();
    expect(achar(t, "conectar-expirado").length).toBeGreaterThan(0);
    t.unmount();

    mockParams = {};
    mockPedido.mockClear();
    t = await montar();
    expect(achar(t, "conectar-expirado").length).toBeGreaterThan(0);
    expect(mockPedido).not.toHaveBeenCalled();
    t.unmount();
  });
});
