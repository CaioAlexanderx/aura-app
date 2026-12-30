// Painel de estreia (30/12/2026): a tela inteira do Painel, com a rede simulada.
// Um Painel por vez, sem piscar; cada botão no lugar certo; as chamadas novas
// só para a loja que pode estar estreando.
let mockAuth: any = {};
const mockSetState = jest.fn();
jest.mock("@/stores/auth", () => {
  const useAuthStore: any = (sel?: any) => (typeof sel === "function" ? sel(mockAuth) : mockAuth);
  useAuthStore.getState = () => mockAuth;
  useAuthStore.setState = (...a: any[]) => mockSetState(...a);
  return { useAuthStore };
});
let mockModulos = new Set<string>();
let mockProntos = true;
jest.mock("@/hooks/useVisibleModules", () => ({
  ...jest.requireActual("@/hooks/useVisibleModules"), useVisibleModules: () => mockModulos, useVisibleModulesProntos: () => mockProntos, useModulosPorLoja: () => [],
}));
const mockPush = jest.fn();
const mockRouter = { push: (...a: any[]) => mockPush(...a), replace: jest.fn() };
jest.mock("expo-router", () => ({ useRouter: () => mockRouter, router: mockRouter }));
jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
let mockLargura = 1400;
jest.mock("react-native", () => {
  const RN = jest.requireActual("react-native");
  return { ...RN, useWindowDimensions: () => ({ width: mockLargura, height: 900, scale: 1, fontScale: 1 }) };
});
let mockCaixa: () => Promise<any> = () => Promise.resolve({ settings: { venda_sem_cadastro: true } });
const mockDashboard = jest.fn(); const mockVendas = jest.fn(); const mockRequest = jest.fn(); const mockEmail = jest.fn();
jest.mock("@/services/api", () => ({
  dashboardApi: { aggregate: (...a: any[]) => mockDashboard(...a) },
  companiesApi: { salesAnalytics: () => Promise.resolve({ summary: {}, series: [], by_payment: [] }) },
  authApi: { sendEmailVerification: () => mockEmail() },
  request: (...a: any[]) => mockRequest(...a),
  pdvSettingsApi: { get: () => mockCaixa() },
}));
jest.mock("@/services/meAggregates", () => ({ meAggregatesApi: { dashboard: () => Promise.resolve({}), salesAnalytics: () => Promise.resolve({}), sales: () => Promise.resolve({ sales: [], total: 0 }) } }));
jest.mock("@/services/salesApi", () => ({ salesApi: { list: (...a: any[]) => mockVendas(...a) } }));
let mockEstoque = { consulta: false, carregando: false };
jest.mock("@/hooks/useEstoqueConsulta", () => ({ useEstoqueConsulta: () => mockEstoque }));
jest.mock("@/hooks/useCompanyProfile", () => ({ useCompanyProfile: () => ({ tradeName: "Loja Centro" }) }));
let mockOnline = true;
jest.mock("@/hooks/useNetworkStatus", () => ({ useNetworkStatus: () => ({ isOnline: mockOnline }) }));
jest.mock("@/hooks/useCheckin", () => ({ useCheckinGate: jest.fn() }));
jest.mock("@/hooks/usePainelMei", () => ({ usePainelMei: () => ({ ehMei: false, companyId: null, grafico: null }) }));
jest.mock("@/hooks/useLimiteDeNotas", () => ({ useAvisoDoLimiteNoPainel: () => ({ dados: {}, aviso: {} }) }));
const mockErro = jest.fn(); const mockOk = jest.fn();
jest.mock("@/components/Toast", () => ({ toast: { error: (...a: any[]) => mockErro(...a), success: (...a: any[]) => mockOk(...a), info: jest.fn() } }));
jest.mock("@/components/personalizados/consolidado/PartesDoConsolidado", () => ({ useAbrirNaLoja: () => ({ abrir: jest.fn(), abrindo: null }) }));
jest.mock("@/components/painel-vidro/usePendencias", () => ({ usePendencias: () => [] }));
jest.mock("@/components/painel-vidro/PainelVidro", () => ({ PainelVidro: "PainelCompleto" }));
jest.mock("@/components/screens/dashboard/DashboardEmptyState", () => ({ DashboardEmptyState: "MesZerado" }));
jest.mock("@/components/TrialBanner", () => ({ TrialBanner: "TrialBanner" }));
jest.mock("@/components/AvisoDeAtrasoNoPainel", () => ({ AvisoDeAtrasoNoPainel: "AvisoDeAtraso" }));
jest.mock("@/components/billing/AvisoVenceHojeNoPainel", () => ({ AvisoVenceHojeNoPainel: "AvisoVenceHoje" }));
jest.mock("@/components/screens/nfe/LimiteDeNotas", () => ({ AvisoDoLimite: "AvisoDoLimite" }));
jest.mock("@/components/screens/dashboard/FaixaNotaFiscalMei", () => ({ FaixaNotaFiscalMei: "FaixaMei" }));
jest.mock("@/components/calendario-financeiro/CartaoCalendarioPainel", () => ({ CartaoCalendarioPainel: "Calendario" }));
jest.mock("@/components/onboarding/PrimeirosPassosCard", () => ({ PrimeirosPassosCard: "PrimeirosPassos" }));
jest.mock("@/components/onboarding/ConfigurarJuntosCard", () => ({ ConfigurarJuntosCard: "ConfigurarJuntos" }));
jest.mock("@/components/manda-foto/CodigoDoCelular", () => ({ CodigoDoCelular: "Codigo" }));
jest.mock("@/components/painel-vidro/FilaDeAvisos", () => ({ FilaDeAvisos: "Fila" }));
const mockEscolher = jest.fn();
jest.mock("@/components/screens/estoque/item-form/GaleriaDeFotos", () => ({ escolherFoto: (cb: any) => mockEscolher(cb) }));

import React from "react";
import renderer, { act } from "react-test-renderer";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import DashboardScreen from "@/app/(tabs)/index";
import { TETO_DA_ESPERA_MS } from "@/components/estreia/useEstreia";
import { useFotoDaPrimeiraPeca } from "@/stores/fotoDaPrimeiraPeca";
import { usePainelDeEstreia } from "@/stores/painelDeEstreia";

jest.setTimeout(60000);

const ZERO = { net: 0, revenue: 0, expenses: 0, salesToday: 0, salesCountToday: 0, salesCountMonth: 0, recentSales: [] };
const LOJA = { id: "A", trade_name: "Loja Centro", plan: "essencial", billing_status: "trial", trial: { mode: "fixo", dias_restantes: 15, ends_at: "2050-01-14T15:00:00Z", started_by_sale_at: null } };
let produtos: () => Promise<any>;
let foto: () => Promise<any>;
const NUNCA = () => new Promise<any>(() => {});

const espera = (ms = 0) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
async function flush(n = 8) { for (let i = 0; i < n; i++) await espera(); }
const porId = (t: any, id: string) => t.root.findAll((x: any) => x.props && x.props.testID === id)[0];
const tem = (t: any, id: string) => !!porId(t, id);
const peca = (t: any, nome: string) => t.root.findAll((x: any) => x.type === nome).length > 0;
const texto = (t: any): string => {
  const out: string[] = [];
  const anda = (x: any) => { if (x == null) return; if (typeof x === "string") out.push(x); else if (Array.isArray(x)) x.forEach(anda); else anda(x.children); };
  anda(t.toJSON());
  return out.join("|");
};
const apertar = (t: any, id: string) => act(async () => { porId(t, id).props.onPress(); });
const chamadas = (trecho: string) => mockRequest.mock.calls.filter((c) => String(c[0]).includes(trecho)).length;

const montadas: { tree: any; qc: QueryClient }[] = [];
async function montar(qc = new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0 } } }), esperar = true) {
  let tree: any;
  await act(async () => { tree = renderer.create(<QueryClientProvider client={qc}><DashboardScreen /></QueryClientProvider>); });
  if (esperar) await flush();
  montadas.push({ tree, qc });
  return { tree, qc };
}
const estreou = (t: any) => tem(t, "painel-de-estreia") && !peca(t, "MesZerado") && !peca(t, "PainelCompleto");
const painelDeSempre = (t: any) => !tem(t, "painel-de-estreia") && !tem(t, "painel-espera") && (peca(t, "MesZerado") || peca(t, "PainelCompleto"));

beforeEach(() => {
  jest.clearAllMocks();
  localStorage.clear();
  mockCaixa = () => Promise.resolve({ settings: { venda_sem_cadastro: true } });
  mockAuth = {
    user: { id: "u1", name: "Marina Teste", email_verified: true }, company: LOJA, token: "t", isDemo: false, isStaff: false, trialActive: true,
    consolidatedView: false, companyCount: 1, availableCompanies: [LOJA], loadCompanies: jest.fn(), switchCompany: jest.fn(),
  };
  mockModulos = new Set(["painel", "pdv", "estoque", "vendas", "suporte"]);
  mockProntos = true; mockOnline = true; mockLargura = 1400;
  mockEstoque = { consulta: false, carregando: false };
  mockDashboard.mockResolvedValue(ZERO);
  mockVendas.mockResolvedValue({ sales: [], total: 0 });
  produtos = () => Promise.resolve({ products: [], total: 0 });
  foto = () => Promise.resolve({ ligado: true, lote: null, prazo_se_mandar_agora: new Date(Date.now() + 24 * 3600_000).toISOString() });
  mockRequest.mockImplementation((rota: string) => (rota.includes("/manda-foto") ? foto() : rota.includes("/products") ? produtos() : Promise.reject(new Error("404"))));
  useFotoDaPrimeiraPeca.getState().limpar();
});
afterEach(async () => { for (const m of montadas.splice(0)) { await act(async () => { m.tree.unmount(); }); m.qc.clear(); } });

describe("aparece", () => {
  it("sem produto e sem venda, com um chamado só", async () => {
    const { tree } = await montar();
    expect(estreou(tree)).toBe(true);
    for (const outro of ["TrialBanner", "Fila", "AvisoDoLimite", "PrimeirosPassos", "ConfigurarJuntos"]) expect(peca(tree, outro)).toBe(false);
    // A novidade do WhatsApp também espera (GuiaAnuncio lê daqui).
    expect(usePainelDeEstreia.getState().naTela).toBe(true);
    // Mensalidade continua avisando.
    expect(peca(tree, "AvisoDeAtraso")).toBe(true);
    const t = texto(tree);
    for (const frase of [
      "O Caixa é seu, sem prazo.", "O restante da Aura você testa grátis até 14 de janeiro.", ", Marina|.", "Sua loja ainda não tem produtos.", "Comece por aqui",
      "Mande foto das peças ou do seu caderno. A gente cadastra os produtos e você confere.", "pronto até amanhã, ", "Mandar foto",
      "Com cliente no balcão, venda sem cadastrar.", "Abrir o Caixa", "Ver o Painel completo",
    ]) expect(t).toContain(frase);
    // No computador a Ajuda fica no topo, e o código abre o envio no celular.
    expect(tem(tree, "estreia-ajuda")).toBe(false);
    expect(peca(tree, "Codigo")).toBe(true);
  });
  it("quem já assina vê a estreia, sem a faixa", async () => {
    mockAuth = { ...mockAuth, trialActive: false, company: { ...LOJA, billing_status: "active", trial: null } };
    const { tree } = await montar();
    expect(estreou(tree)).toBe(true);
    expect(tem(tree, "estreia-faixa-caixa") || tem(tree, "estreia-faixa-teste")).toBe(false);
  });
  it("funcionária com Painel e Estoque, sem Vendas nem Caixa", async () => {
    mockModulos = new Set(["painel", "estoque"]);
    const { tree } = await montar();
    expect(estreou(tree)).toBe(true);
    expect(mockVendas).not.toHaveBeenCalled();
    expect(tem(tree, "estreia-caixa")).toBe(false);
  });
});

describe("não aparece", () => {
  it.each([
    ["com produto", () => { produtos = () => Promise.resolve({ products: [{}], total: 1 }); }],
    ["com venda", () => { mockVendas.mockResolvedValue({ sales: [], total: 2 }); }],
    ["com receita lançada no mês", () => { mockDashboard.mockResolvedValue({ ...ZERO, revenue: 50 }); }],
    ["erro ao ler o produto", () => { produtos = () => Promise.reject(new Error("fora")); }],
    ["erro ao ler as vendas", () => { mockVendas.mockRejectedValue(new Error("fora")); }],
    ["erro ao ler o Painel", () => { mockDashboard.mockRejectedValue(new Error("fora")); }],
    ["sem internet", () => { mockOnline = false; }],
    ["demonstração", () => { mockAuth = { ...mockAuth, isDemo: true }; }],
    ["Todas as lojas", () => { mockAuth = { ...mockAuth, consolidatedView: true }; }],
    ["Studio", () => { mockAuth = { ...mockAuth, company: { ...LOJA, vertical_active: "studio" } }; }],
    ["dojô", () => { mockAuth = { ...mockAuth, company: { ...LOJA, vertical_active: "karate_dojo" } }; }],
    ["Food", () => { mockAuth = { ...mockAuth, company: { ...LOJA, vertical_active: "food" } }; }],
    ["Odonto", () => { mockAuth = { ...mockAuth, company: { ...LOJA, vertical_active: "odonto" } }; }],
    ["acesso pausado", () => { mockAuth = { ...mockAuth, trialActive: false }; }],
    ["Estoque só para consultar", () => { mockEstoque = { consulta: true, carregando: false }; }],
  ])("%s", async (_n, prepara: any) => {
    prepara();
    const { tree } = await montar();
    await flush(30);
    expect(tem(tree, "painel-de-estreia")).toBe(false);
    expect(tem(tree, "painel-espera")).toBe(false);
  });
  it("sem acesso ao Painel: a tela continua fechada", async () => {
    mockModulos = new Set(["pdv", "estoque"]);
    const { tree } = await montar();
    expect(tem(tree, "painel-fechado")).toBe(true);
    expect(tem(tree, "painel-de-estreia")).toBe(false);
  });
});

describe("não pisca", () => {
  it("enquanto não sabe do produto, nem um nem outro", async () => {
    let responde: any;
    produtos = () => new Promise((r) => { responde = r; });
    const { tree } = await montar();
    expect(tem(tree, "painel-espera")).toBe(true);
    expect(tem(tree, "painel-de-estreia") || peca(tree, "MesZerado")).toBe(false);
    await act(async () => { responde({ products: [], total: 0 }); });
    await flush();
    expect(estreou(tree)).toBe(true);
  });
  it("demora demais: o Painel de sempre, e a resposta tardia não troca a tela", async () => {
    let responde: any;
    produtos = () => new Promise((r) => { responde = r; });
    const { tree } = await montar();
    await espera(TETO_DA_ESPERA_MS + 100);
    expect(painelDeSempre(tree)).toBe(true);
    await act(async () => { responde({ products: [], total: 0 }); });
    await flush();
    expect(painelDeSempre(tree)).toBe(true);
  });
  it("envio de fotos sem resposta: espera, não mostra um cartão e depois o outro", async () => {
    foto = NUNCA;
    const { tree } = await montar();
    expect(tem(tree, "painel-espera")).toBe(true);
  });
  it("loja que já vendeu não ganha chamada nova", async () => {
    mockAuth = { ...mockAuth, trialActive: false, company: { ...LOJA, billing_status: "active", trial: null } };
    mockVendas.mockResolvedValue({ sales: [], total: 9 });
    const { tree } = await montar();
    expect(painelDeSempre(tree)).toBe(true);
    expect(chamadas("/products") + chamadas("/manda-foto")).toBe(0);
  });
  it("na segunda abertura, a loja com produto não espera nada", async () => {
    produtos = () => Promise.resolve({ products: [{}], total: 1 });
    await montar();
    mockDashboard.mockImplementation(NUNCA); mockVendas.mockImplementation(NUNCA);
    const { tree } = await montar(undefined, false);
    expect(tem(tree, "painel-espera")).toBe(false);
  });
});

describe("sai da estreia", () => {
  it("Ver o Painel completo troca na hora e fica lembrado para a pessoa, naquela loja", async () => {
    const { tree } = await montar();
    await apertar(tree, "estreia-completo");
    expect(painelDeSempre(tree)).toBe(true);
    expect(usePainelDeEstreia.getState().naTela).toBe(false);
    expect(painelDeSempre((await montar()).tree)).toBe(true);
    mockAuth = { ...mockAuth, user: { ...mockAuth.user, id: "u2" } };
    expect(estreou((await montar()).tree)).toBe(true);
    mockAuth = { ...mockAuth, user: { ...mockAuth.user, id: "u1" }, company: { ...LOJA, id: "B" } };
    expect(estreou((await montar()).tree)).toBe(true);
  });
  it("voltar depois do primeiro produto: a estreia não reaparece nem por um instante", async () => {
    const { tree, qc } = await montar();
    await act(async () => { tree.unmount(); }); montadas.pop();
    let responde: any;
    produtos = () => new Promise((r) => { responde = r; });
    const volta = await montar(qc);
    expect(tem(volta.tree, "painel-espera")).toBe(true);
    await act(async () => { responde({ products: [{}], total: 1 }); });
    await flush();
    expect(painelDeSempre(volta.tree)).toBe(true);
  });
  it("voltar depois da primeira venda: idem", async () => {
    const { tree, qc } = await montar();
    await act(async () => { tree.unmount(); }); montadas.pop();
    qc.invalidateQueries({ queryKey: ["dashboard", "A"] });
    let responde: any;
    mockDashboard.mockImplementation(() => new Promise((r) => { responde = r; }));
    mockVendas.mockImplementation(NUNCA);
    const volta = await montar(qc);
    expect(tem(volta.tree, "painel-espera")).toBe(true);
    await act(async () => { responde({ ...ZERO, revenue: 40, salesToday: 40, salesCountMonth: 1 }); });
    await flush();
    expect(peca(volta.tree, "PainelCompleto")).toBe(true);
  });
  it("com a tela aberta, uma releitura que falha não tira a pessoa daqui; o produto que chega tira", async () => {
    const { tree, qc } = await montar();
    produtos = () => Promise.reject(new Error("fora"));
    await act(async () => { await qc.refetchQueries({ queryKey: ["tem-produto", "A"] }); });
    expect(estreou(tree)).toBe(true);
    produtos = () => Promise.resolve({ products: [{}], total: 1 });
    await act(async () => { await qc.refetchQueries({ queryKey: ["tem-produto", "A"] }); });
    await flush();
    expect(painelDeSempre(tree)).toBe(true);
  });
});

describe("botões", () => {
  it.each([
    ["desligada", () => Promise.resolve({ settings: { venda_sem_cadastro: false } })],
    ["de servidor antigo", () => Promise.resolve({ settings: {} })],
    ["sem resposta", () => Promise.reject(new Error("fora"))],
  ])("venda sem cadastro %s: não promete o que o Caixa não faz", async (_n, resposta: any) => {
    mockCaixa = resposta;
    const { tree } = await montar();
    expect(estreou(tree)).toBe(true);
    expect(tem(tree, "estreia-caixa")).toBe(false);
    expect(texto(tree)).not.toContain("venda sem cadastrar");
  });
  it("Mandar foto e Abrir o Caixa", async () => {
    const { tree } = await montar();
    await apertar(tree, "estreia-mandar-foto");
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: "/estoque/mandar-foto", params: { origem: "painel" } });
    await apertar(tree, "estreia-caixa");
    expect(mockPush).toHaveBeenLastCalledWith("/pdv");
  });
  it.each([
    ["chave desligada", () => Promise.resolve({ ligado: false, lote: null })],
    ["servidor sem a rota", () => Promise.reject(new Error("404"))],
  ])("%s: fotografar a primeira peça vira o principal", async (_n, resposta: any) => {
    foto = resposta;
    const { tree } = await montar();
    expect(estreou(tree)).toBe(true);
    expect(tem(tree, "estreia-mandar-foto") || tem(tree, "estreia-prazo") || peca(tree, "Codigo")).toBe(false);
    expect(texto(tree)).toContain("Fotografe a primeira peça, ponha nome e preço, e ela já aparece no Caixa.");
    await apertar(tree, "estreia-fotografar");
    expect(mockEscolher).toHaveBeenCalledTimes(1);
    expect(mockPush).toHaveBeenLastCalledWith("/estoque?novo=produto&depois=pdv");
    mockEscolher.mock.calls[0][0]("abc", "image/jpeg");
    expect(useFotoDaPrimeiraPeca.getState().pegar()).toMatchObject({ base64: "abc", contentType: "image/jpeg" });
    expect(useFotoDaPrimeiraPeca.getState().pegar()).toBeNull();
  });
  it("depois do envio, o que chegou entra no lugar da chamada", async () => {
    const lote = { id: "l1", status: "recebido", origem: "foto", fotos: 13, miniaturas: [], pecas_prontas: 0, faltam_preco: 0, prazo: new Date(Date.now() + 24 * 3600_000).toISOString() };
    foto = () => Promise.resolve({ ligado: true, lote });
    const { tree } = await montar();
    expect(estreou(tree)).toBe(true);
    expect(tem(tree, "estreia-principal")).toBe(false);
    for (const frase of ["Recebemos 13 fotos", "Seus produtos ficam prontos até amanhã, ", "Mandar mais fotos"]) expect(texto(tree)).toContain(frase);
    await apertar(tree, "estoque-mandar-mais");
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: "/estoque/mandar-foto", params: { origem: "painel" } });
  });
  it("peças prontas: leva a conferir", async () => {
    const lote = { id: "l1", status: "pronto", origem: "foto", fotos: 1, miniaturas: [], pecas_prontas: 1, faltam_preco: 0, prazo: null };
    foto = () => Promise.resolve({ ligado: true, lote });
    mockLargura = 390;
    const { tree } = await montar();
    expect(tem(tree, "estreia-principal")).toBe(false);
    expect(texto(tree)).toContain("1 peça pronta para conferir|Conferir a peça");
    await apertar(tree, "estoque-conferir");
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: "/estoque/conferir-pecas", params: { lote: "l1" } });
  });
  it("sem prazo do servidor, sem etiqueta", async () => {
    foto = () => Promise.resolve({ ligado: true, lote: null });
    const { tree } = await montar();
    expect(tem(tree, "estreia-mandar-foto")).toBe(true);
    expect(tem(tree, "estreia-prazo")).toBe(false);
  });
  it("nos últimos dias, a contagem com Assinar agora leva aos Planos", async () => {
    mockAuth = { ...mockAuth, company: { ...LOJA, trial: { mode: "fixo", dias_restantes: 1, started_by_sale_at: null } } };
    const { tree } = await montar();
    expect(texto(tree)).toContain("Teste grátis · 1 dia restante");
    await apertar(tree, "estreia-assinar");
    expect(mockPush).toHaveBeenLastCalledWith("/planos");
  });
  it("Reenviar só para quem não confirmou o e-mail", async () => {
    expect(tem((await montar()).tree, "estreia-reenviar")).toBe(false);
    mockAuth = { ...mockAuth, user: { ...mockAuth.user, email_verified: false } };
    const { tree } = await montar();
    expect(texto(tree)).toContain("Falta confirmar seu e-mail.");
    mockEmail.mockResolvedValueOnce({ sent: true });
    await apertar(tree, "estreia-reenviar"); await flush(2);
    expect(mockOk).toHaveBeenLastCalledWith("Código enviado! Verifique seu e-mail.");
    mockEmail.mockResolvedValueOnce({ sent: false });
    await apertar(tree, "estreia-reenviar"); await flush(2);
    expect(mockErro).toHaveBeenLastCalledWith("Erro ao enviar código");
  });
  it("celular: sem o código, a segunda frase da faixa nem outra Ajuda além da do topo", async () => {
    mockLargura = 390;
    const { tree } = await montar();
    expect(texto(tree)).not.toContain("O restante da Aura");
    expect(peca(tree, "Codigo")).toBe(false);
    expect(tem(tree, "estreia-ajuda")).toBe(false);
  });
});

describe("a importação do outro sistema (3.1, 30/12/2026)", () => {
  const conta = { total: 412, faltam: 412, pulados: 0, incompletos: 0, com_erro: 0, trazidos: 0, ja_existiam: 0 };
  const PRONTA = { ligada: true, crediario: null, mudanca: { id: "m1", situacao: "pronta", criado_em: "2026-12-29T12:00:00Z", produtos: conta, clientes: null, carnes: null } };
  let mudanca: () => Promise<any>;
  beforeEach(() => {
    mockModulos.add("mudanca");
    const antes = mockRequest.getMockImplementation()!;
    mockRequest.mockImplementation((rota: string) => (rota.includes("/mudanca") ? mudanca() : antes(rota)));
  });
  it("é o chamado da tela, e o envio de foto continua sem ser o principal", async () => {
    mudanca = () => Promise.resolve(PRONTA);
    const { tree } = await montar();
    expect(estreou(tree)).toBe(true);
    expect(texto(tree)).toContain("Importação pronta");
    expect(texto(tree)).toContain("Confira 412 produtos.");
    await apertar(tree, "estreia-ver-mudanca");
    expect(mockPush).toHaveBeenCalledWith("/mudanca");
  });
  it("espera a resposta em vez de trocar o chamado na frente da pessoa", async () => {
    let responde: any; mudanca = () => new Promise((r) => { responde = r; });
    const { tree } = await montar();
    expect(tem(tree, "painel-espera")).toBe(true);
    await act(async () => { responde(PRONTA); }); await flush();
    expect(tem(tree, "estreia-mudanca")).toBe(true);
  });
  it("sem mudança, desligada ou servidor antigo: a estreia de sempre", async () => {
    for (const r of [() => Promise.resolve({ ligada: true, mudanca: null }), () => Promise.resolve({ ligada: false, mudanca: null }), () => Promise.reject(new Error("404"))]) {
      mudanca = r;
      const { tree } = await montar();
      expect(estreou(tree)).toBe(true);
      expect(tem(tree, "estreia-mudanca")).toBe(false);
    }
  });
  it("loja que já vendeu não ganha a chamada da estreia", async () => {
    mudanca = () => Promise.resolve(PRONTA);
    mockAuth.company = { ...LOJA, trial: { ...LOJA.trial, started_by_sale_at: "2026-12-01T00:00:00Z" } };
    await montar();
    expect(chamadas("/mudanca")).toBe(0);
  });
});
