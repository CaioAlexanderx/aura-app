// Caderno de fiado por foto (30/12/2026): o link, mandar a foto, conferir e a
// tela da equipe, com a rede simulada. Nomes inventados.
import React from "react";
import renderer, { act } from "react-test-renderer";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("@/components/ListSkeleton", () => ({ ListSkeleton: "ListSkeleton" }));
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() } }));
jest.mock("@/components/WebPortal", () => ({ WebPortal: ({ active, children }: any) => (active ? children : null) }));
jest.mock("@/components/painel-vidro/FundoDoPainel", () => ({ FundoDoPainel: () => null }));
jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
let mockAuth: any;
jest.mock("@/stores/auth", () => { const f: any = (sel?: any) => (sel ? sel(mockAuth) : mockAuth); f.getState = () => mockAuth; return { useAuthStore: f }; });
const mockNav = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true, setParams: jest.fn() };
let mockParams: any = {};
jest.mock("expo-router", () => ({ router: mockNav, useRouter: () => mockNav, useLocalSearchParams: () => mockParams, useSegments: () => ["(tabs)"], Redirect: "Redirect" }));
let mockModulos: Set<string>;
jest.mock("@/hooks/useVisibleModules", () => ({ useVisibleModules: () => mockModulos, useVisibleModulesProntos: () => true, useModulosPorLoja: () => [{ id: "c1", modulos: mockModulos }] }));
jest.mock("@/components/RequireCompanyScope", () => ({ RequireCompanyScope: ({ children, context }: any) => (mockAuth.consolidatedView ? require("react").createElement("EscolhaDeLoja", { context }) : children) }));
const mockRequest = jest.fn();
jest.mock("@/services/api", () => ({ request: (...a: any[]) => mockRequest(...a) }));
let mockArquivos: any[] = [];
jest.mock("@/components/manda-foto/fotoNoAparelho", () => ({
  escolherFotos: jest.fn(async () => mockArquivos),
  reduzirFoto: async (f: any) => ({ image_base64: f.name, mime: "image/jpeg", miniatura: null }),
}));

import MandarCadernoScreen from "@/app/(tabs)/crediario/caderno";
import ConferirCadernoScreen from "@/app/(tabs)/crediario/conferir-caderno";
import GestaoAuraFotosScreen from "@/app/(tabs)/gestao-aura-fotos";
import { esquecerFilas } from "@/components/manda-foto/filaDeFotos";
import { BotaoCheio as BotaoDaFoto } from "@/components/manda-foto/pecas";
import { AnotarFiado } from "@/components/screens/crediario/AnotarFiado";

let t: renderer.ReactTestRenderer;
let qc: QueryClient;
const texto = () => JSON.stringify(t.toJSON() ?? "").replace(/\u00a0/g, " ");
const tem = (x: string) => t.root.findAllByProps({ testID: x }, { deep: false }).length > 0;
const com = (x: string, prop: string) => t.root.findAll((n: any) => n.props?.testID === x && n.props[prop] !== undefined)[0].props[prop];
const espera = async (ms = 0) => { for (let i = 0; i < 8; i++) await act(async () => { await new Promise((r) => setTimeout(r, i ? 0 : ms)); }); };
async function montar(el: React.ReactElement) {
  qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await act(async () => { t = renderer.create(<QueryClientProvider client={qc}>{el}</QueryClientProvider>); });
  await espera();
}
const toca = async (x: string) => { await act(async () => { com(x, "onPress")(); }); await espera(); };
const digita = (x: string, v: string) => act(() => { com(x, "onChangeText")(v); });
const idas = (metodo: string, parte: string) => mockRequest.mock.calls.filter(([c, o]) => (o?.method || "GET") === metodo && String(c).includes(parte));
const falha = (status: number, code?: string, extra: any = {}) => Object.assign(new Error(extra.message || "Falhou"), { status, data: { code, ...extra } });
const semRede = () => Object.assign(new Error("x"), { isNetworkError: true });

const RAIZ = "/companies/c1/credit/caderno";
const LOTE = { id: "k1", status: "pronto", fotos: 1, prazo: null, criado_em: "2026-12-30T10:00:00Z", pronto_em: null, linhas: 3, salvos: 0 };
const L = (o: any) => ({ ordem: 1, valor: 60, vence: "2027-02-10", confira: false, customer_id: null, mesma_da_linha: null, outra_pessoa: false, cliente: null, parecidos: [], escolher: false, ...o });
const linhas = () => [L({ id: "a", nome: "Joana" }), L({ id: "b", nome: "Dona Cida", valor: 45, confira: true }), L({ id: "c", nome: "Marcos", valor: 120 })];
const ABERTO = (o: any = {}) => ({ lote: LOTE, paginas: ["https://x/1"], linhas: linhas(), hoje: "2026-12-30", ...o });
let resposta: Record<string, any>;

beforeEach(() => {
  localStorage.clear(); esquecerFilas();
  mockParams = { lote: "k1" }; mockArquivos = [];
  mockModulos = new Set(["crediario", "crediario.anotar", "crediario.caderno", "crediario.conferir_caderno"]);
  mockAuth = { token: "t", isStaff: true, isDemo: false, consolidatedView: false, company: { id: "c1", name: "Loja Exemplo" }, availableCompanies: [], refreshMe: async () => {} };
  Object.values(mockNav).forEach((f: any) => f.mockReset?.());
  resposta = { ["PUT " + RAIZ + "/k1/linhas"]: { linhas: [] } };
  mockRequest.mockReset().mockImplementation(async (c: string, o: any) => {
    const r = resposta[(o?.method || "GET") + " " + c];
    if (typeof r === "function") return r(o?.body);
    if (r === undefined) return {};
    if (r instanceof Error) throw r;
    return r;
  });
});
afterEach(async () => { await act(async () => { t?.unmount(); }); qc?.clear(); expect(JSON.stringify({ ...localStorage })).not.toMatch(/Joana|Cida|Marcos/); });

describe("o link em Anotar um fiado", () => {
  test("servidor antigo ou chave desligada: não aparece, e a tela segue igual", async () => {
    resposta["GET " + RAIZ] = falha(404);
    await montar(<AnotarFiado />);
    expect(tem("fiado-caderno")).toBe(false);
    expect(tem("fiado-anotar")).toBe(true);
    await act(async () => { t.unmount(); });
    resposta["GET " + RAIZ] = { ligado: false, lotes: [], prazo_se_mandar_agora: null };
    await montar(<AnotarFiado />);
    expect(tem("fiado-caderno")).toBe(false);
  });
  test("ligada leva a mandar a foto; com caderno lido, leva a conferir", async () => {
    resposta["GET " + RAIZ] = { ligado: true, lotes: [], prazo_se_mandar_agora: null };
    await montar(<AnotarFiado />);
    expect(texto()).toContain("Mandar foto do meu caderno de fiado");
    await toca("fiado-caderno");
    expect(mockNav.push).toHaveBeenLastCalledWith("/crediario/caderno");
    await act(async () => { t.unmount(); });
    resposta["GET " + RAIZ] = { ligado: true, lotes: [LOTE], prazo_se_mandar_agora: null };
    await montar(<AnotarFiado />);
    await toca("fiado-caderno");
    expect(mockNav.push).toHaveBeenLastCalledWith("/crediario/conferir-caderno?lote=k1");
  });
});

describe("a porta", () => {
  test("sem o módulo volta para o início, sem chamar o caderno", async () => {
    mockModulos = new Set(["estoque"]);
    for (const Tela of [MandarCadernoScreen, ConferirCadernoScreen]) {
      await montar(<Tela />);
      expect(t.root.findByType("Redirect" as any).props.href).toBe("/");
    }
    expect(idas("GET", "caderno")).toHaveLength(0);
  });
  test("em Todas as lojas pergunta qual; sem lote no endereço vai para mandar", async () => {
    mockAuth.consolidatedView = true;
    await montar(<ConferirCadernoScreen />);
    expect(t.root.findAllByType("EscolhaDeLoja" as any)).toHaveLength(1);
    expect(idas("GET", "caderno")).toHaveLength(0);
    mockParams = {};
    await montar(<ConferirCadernoScreen />);
    expect(t.root.findByType("Redirect" as any).props.href).toBe("/crediario/caderno");
  });
});

describe("mandar a foto", () => {
  const abre = async (o: any = {}) => { resposta["GET " + RAIZ] = { ligado: true, lotes: [], prazo_se_mandar_agora: null, ...o }; await montar(<MandarCadernoScreen />); };
  test("mostra o exemplo e quem vê a foto; manda pelo caminho do caderno", async () => {
    await abre();
    for (const f of ["Manda a foto do seu caderno", "No caderno", "Na Aura, para você conferir", "A foto só é vista por quem tem acesso ao Crediário e pela equipe da Aura que lê o caderno."]) expect(texto()).toContain(f);
    expect(texto()).not.toContain("QrCode");
    resposta["POST " + RAIZ + "/fotos"] = { lote: { ...LOTE, status: "recebido", fotos: 2, linhas: 0 } };
    mockArquivos = [{ name: "a", size: 1, lastModified: 1 }, { name: "b", size: 2, lastModified: 1 }];
    await toca("manda-foto-galeria");
    await espera();
    expect(idas("POST", RAIZ + "/fotos")).toHaveLength(2);
    expect(idas("POST", "/manda-foto")).toHaveLength(0);
    expect(texto()).toContain("Recebemos 2 fotos do seu caderno");
    expect(tem("caderno-exemplo")).toBe(false);
  });
  test("caderno lido abre a conferência", async () => {
    await abre({ lotes: [LOTE] });
    expect(texto()).toContain("3 linhas para conferir");
    await toca("caderno-conferir");
    expect(mockNav.push).toHaveBeenCalledWith("/crediario/conferir-caderno?lote=k1");
  });
  test("com um caderno lido, o único botão cheio é Conferir; sem, é o da foto", async () => {
    const cheios = () => t.root.findAllByType(BotaoDaFoto).map((n: any) => n.props.testID);
    await abre({ lotes: [LOTE] });
    expect(cheios()).toEqual(["caderno-conferir"]);
    expect(tem("manda-foto-galeria")).toBe(true);
    await act(async () => { t.unmount(); });
    await abre();
    expect(cheios()).toHaveLength(1);
    expect(cheios()[0]).toMatch(/^manda-foto-/);
  });
  test("desligado, servidor antigo e sem internet", async () => {
    await abre({ ligado: false });
    expect(tem("caderno-ir-anotar")).toBe(true);
    await act(async () => { t.unmount(); });
    resposta["GET " + RAIZ] = falha(404);
    await montar(<MandarCadernoScreen />);
    expect(tem("caderno-ir-anotar")).toBe(true);
    await act(async () => { t.unmount(); });
    resposta["GET " + RAIZ] = semRede();
    await montar(<MandarCadernoScreen />);
    expect(tem("caderno-recarregar")).toBe(true);
  });
});

describe("conferir", () => {
  const SALVAR = "POST " + RAIZ + "/k1/salvar";
  const abre = async (o: any = {}) => { resposta["GET " + RAIZ + "/k1"] = ABERTO(o); await montar(<ConferirCadernoScreen />); };

  test("mostra o que foi lido, com a dúvida marcada, e salva tudo o que está na tela", async () => {
    await abre();
    for (const f of ["Confira o que foi lido", "Onde a letra deixou dúvida, a linha vem marcada.", "A sua página", "O que foi lido", "Salvar os 3 fiados"]) expect(texto()).toContain(f);
    expect([com("caderno-nome-1", "value"), com("caderno-valor-1", "value"), com("caderno-vence-1", "value")]).toEqual(["Joana", "60,00", "10/02"]);
    expect([tem("caderno-confira-1"), tem("caderno-confira-2")]).toEqual([false, true]);
    digita("caderno-valor-2", "5000");
    expect(tem("caderno-confira-2")).toBe(false);
    await toca("caderno-tirar-3");
    expect(texto()).toContain("O fiado de Marcos não vai ser salvo");
    resposta[SALVAR] = { status: "guardado", salvos: 2, total: 110 };
    await toca("caderno-salvar");
    const [[, o]] = idas("POST", "/salvar");
    expect(o.body.linhas).toEqual([
      { id: "a", nome: "Joana", valor: 60, vence: "2027-02-10", customer_id: null, mesma_da_linha: null, outra_pessoa: false, tirada: false },
      { id: "b", nome: "Dona Cida", valor: 50, vence: "2027-02-10", customer_id: null, mesma_da_linha: null, outra_pessoa: false, tirada: false },
      { id: "c", tirada: true },
    ]);
    expect(texto()).toContain("2 fiados no Crediário, R$ 110,00 no total.");
  });

  test("linha sem nome tirada", async () => {
    await abre({ linhas: [L({ id: "a", nome: null, valor: null, vence: null, confira: true }), L({ id: "b", nome: "Bete" })] });
    await toca("caderno-tirar-1");
    expect(texto()).toContain("Linha sem nome não vai ser salva");
  });

  test("linha tirada volta", async () => {
    await abre();
    await toca("caderno-tirar-1");
    expect(texto()).toContain("Salvar os 2 fiados");
    await toca("caderno-voltar-a");
    expect(texto()).toContain("Salvar os 3 fiados");
    expect(idas("PUT", "/linhas").map(([, o]) => o.body.linhas[0].tirada)).toEqual([true, false]);
  });

  test("faltando alguma coisa não chama o servidor e diz qual linha", async () => {
    await abre({ linhas: [L({ id: "a", nome: "Joana", valor: null, confira: true }), L({ id: "b", nome: "Bete" })] });
    await toca("caderno-salvar");
    expect(idas("POST", "/salvar")).toHaveLength(0);
    expect(texto()).toContain("Falta conferir 1 linha. Nada foi salvo ainda.");
    expect(texto()).toContain("Diga quanto é o fiado.");
    expect(tem("caderno-falta-2")).toBe(false);
  });

  test("nome que já existe: ela escolhe; nunca junta sozinho; mudar o nome desfaz", async () => {
    const parecidos = [{ customer_id: "p1", nome: "Joana Prado", telefone: "11900001234" }];
    await abre({ linhas: [L({ id: "a", nome: "Joana", parecidos, escolher: true })] });
    expect(texto()).toContain("Já existe Joana Prado no cadastro. É a mesma pessoa?");
    await toca("caderno-salvar");
    expect(idas("POST", "/salvar")).toHaveLength(0);
    resposta["PUT " + RAIZ + "/k1/linhas"] = { linhas: [L({ id: "a", nome: "Joana", parecidos, customer_id: "p1", cliente: { id: "p1", nome: "Joana Prado", telefone: "11900001234" } })] };
    await toca("caderno-pessoa-p1");
    expect(idas("PUT", "/linhas")[0][1].body.linhas[0]).toMatchObject({ id: "a", customer_id: "p1", outra_pessoa: false });
    expect(com("caderno-decidido-1", "children")).toContain("É Joana Prado");
    resposta["PUT " + RAIZ + "/k1/linhas"] = { linhas: [L({ id: "a", nome: "Joana", parecidos, escolher: true })] };
    await toca("caderno-trocar-1");
    expect(tem("caderno-quem-1")).toBe(true);
    resposta["PUT " + RAIZ + "/k1/linhas"] = { linhas: [L({ id: "a", nome: "Joana", parecidos, outra_pessoa: true })] };
    await toca("caderno-outra-1");
    expect(com("caderno-decidido-1", "children")).toBe("Entra como cadastro novo");
    digita("caderno-nome-1", "Carla");
    expect(tem("caderno-decidido-1")).toBe(false);
    resposta["PUT " + RAIZ + "/k1/linhas"] = { linhas: [L({ id: "a", nome: "Carla" })] };
    await espera(750);
    expect(idas("PUT", "/linhas").pop()![1].body.linhas[0]).toMatchObject({ nome: "Carla", customer_id: null, outra_pessoa: false });
  });

  test("o botão É a mesma pessoa: um por parecido, e vale como tocar no nome", async () => {
    const parecidos = [{ customer_id: "p1", nome: "Joana Prado", telefone: "11900001234" }, { customer_id: "p2", nome: "Joana Lima", telefone: null }];
    await abre({ linhas: [L({ id: "a", nome: "Joana", parecidos, escolher: true })] });
    expect([com("caderno-mesma-pessoa-p1", "accessibilityLabel"), com("caderno-mesma-pessoa-p2", "accessibilityLabel")]).toEqual(["É a mesma pessoa: Joana Prado, final 1234", "É a mesma pessoa: Joana Lima, sem telefone"]);
    expect(tem("caderno-outra-1")).toBe(true);
    expect(texto()).toContain("Já existe no cadastro. Qual cadastro é o de Joana?");
    await toca("caderno-mesma-pessoa-p2");
    expect(idas("PUT", "/linhas")[0][1].body.linhas[0]).toMatchObject({ id: "a", customer_id: "p2", outra_pessoa: false });
  });

  test("a mesma pessoa duas vezes no caderno", async () => {
    await abre({ linhas: [L({ id: "a", nome: "Joana" }), L({ id: "b", nome: "Joana", parecidos: [{ linha_id: "a", linha: 1, nome: "Joana" }], escolher: true })] });
    expect(texto()).toContain("Joana aparece mais de uma vez no caderno. É a mesma pessoa?");
    await toca("caderno-pessoa-a");
    expect(com("caderno-decidido-2", "children")).toBe("A mesma pessoa da linha 1");
  });

  test("o servidor achou um nome igual na hora de salvar: a pergunta aparece", async () => {
    await abre({ linhas: [L({ id: "a", nome: "Joana" })] });
    resposta[SALVAR] = falha(409, "FALTA_CONFERIR", {
      message: "Falta conferir 1 linha. Nada foi salvo ainda.", faltas: [{ linha: "a", campo: "pessoa", code: "X", mensagem: "x" }],
      linhas: [L({ id: "a", nome: "Joana", parecidos: [{ customer_id: "p1", nome: "Joana", telefone: null }], escolher: true })],
    });
    await toca("caderno-salvar");
    expect(tem("caderno-quem-1")).toBe(true);
    expect(tem("caderno-feito")).toBe(false);
  });

  test("a internet caiu ao salvar: nada some, e pode tocar de novo", async () => {
    await abre();
    resposta[SALVAR] = semRede();
    await toca("caderno-salvar");
    expect(texto()).toContain("Pode tocar em salvar de novo: não sai repetido.");
    expect(com("caderno-nome-1", "value")).toBe("Joana");
    resposta[SALVAR] = { status: "guardado", salvos: 3, total: 225, repetido: true };
    await toca("caderno-salvar");
    expect(texto()).toContain("3 fiados no Crediário, R$ 225,00 no total.");
  });

  test("dois toques seguidos fazem uma chamada", async () => {
    await abre();
    resposta[SALVAR] = async () => { await new Promise((r) => setTimeout(r, 20)); return { status: "guardado", salvos: 3, total: 225 }; };
    await act(async () => { const f = com("caderno-salvar", "onPress"); f(); f(); });
    await espera(40);
    expect(idas("POST", "/salvar")).toHaveLength(1);
  });

  test("mudou em outro aparelho: oferece atualizar", async () => {
    await abre();
    resposta[SALVAR] = falha(409, "CADERNO_MUDOU", { message: "Este caderno mudou em outro aparelho. Confira de novo antes de salvar." });
    await toca("caderno-salvar");
    expect(texto()).toContain("mudou em outro aparelho");
    resposta["GET " + RAIZ + "/k1"] = ABERTO({ linhas: [L({ id: "z", nome: "Bete" })] });
    await toca("caderno-atualizar");
    expect(com("caderno-nome-1", "value")).toBe("Bete");
  });

  test("tirou todas: fecha sem salvar", async () => {
    await abre({ linhas: [L({ id: "a", nome: "Joana" })] });
    await toca("caderno-tirar-1");
    expect(texto()).toContain("Fechar sem salvar");
    resposta[SALVAR] = { status: "guardado", salvos: 0, total: 0 };
    await toca("caderno-salvar");
    expect(texto()).toContain("Nenhum fiado foi salvo.");
  });

  test("ainda lendo, já salvo, de outra loja e sem internet", async () => {
    const casos: Array<[any, string]> = [
      [falha(409, "LOTE_NAO_PRONTO"), "Ainda estamos lendo o seu caderno."], [falha(404), "Não encontramos este caderno nesta loja."],
      [semRede(), "Não deu para abrir o caderno agora."], [ABERTO({ lote: { ...LOTE, status: "guardado", salvos: 3 }, linhas: [], paginas: [] }), "Este caderno já foi salvo."],
    ];
    for (const [r, frase] of casos) {
      resposta["GET " + RAIZ + "/k1"] = r;
      await montar(<ConferirCadernoScreen />);
      expect(texto()).toContain(frase);
      await act(async () => { t.unmount(); });
    }
  });
});

describe("a equipe", () => {
  const FILA = { id: "k1", loja: { id: "c9", nome: "Loja Exemplo" }, origem: "caderno", status: "recebido", fotos: 1, pecas: 0, fiados: 0, prazo: null, criado_em: "2026-12-30T10:00:00Z", pronto_em: null };
  const LER = "GET /admin/manda-foto/k1";
  const GRAVAR = "PUT /admin/manda-foto/k1/fiados";
  const abre = async (o: any = {}) => {
    resposta["GET /admin/manda-foto"] = { lotes: [{ ...FILA, fiados: 2 }] };
    resposta[LER] = { lote: FILA, texto: null, fotos: [{ id: "f1", ordem: 1, url: "https://x/1" }], pecas: [], fiados: [], ...o };
    resposta[GRAVAR] ??= (b: any) => ({ lote: { ...FILA, status: "montando" }, fiados: b.fiados.map((f: any, i: number) => ({ ...f, id: "id" + i })) });
    await montar(<GestaoAuraFotosScreen />);
  };
  test("a fila diz que é caderno", async () => {
    mockParams = {};
    await abre();
    expect(texto()).toContain("Caderno de fiado");
    expect(texto()).toContain("2 linhas no rascunho");
  });
  test("digita com Enter, salva sem deixar nada no computador, e libera", async () => {
    await abre();
    expect(tem("montagem-caderno")).toBe(true);
    digita("caderno-equipe-nome-1", "Joana"); digita("caderno-equipe-valor-1", "6000"); digita("caderno-equipe-vence-1", "1002");
    act(() => { com("caderno-equipe-vence-1", "onSubmitEditing")(); });
    digita("caderno-equipe-nome-2", "Marcos");
    await act(async () => { com("caderno-equipe-confira-2", "onPress")(); });
    await toca("caderno-equipe-liberar");
    const { fiados } = idas("PUT", "/fiados")[0][1].body;
    expect(fiados).toEqual([{ nome: "Joana", valor: 60, vence: expect.stringMatching(/^\d{4}-02-10$/), confira: false }, { nome: "Marcos", valor: null, vence: null, confira: true }]);
    expect(texto()).toContain("2 linhas, 1 com dúvida.");
    await act(async () => { t.root.findAll((n: any) => n.props?.title === "Liberar para Loja Exemplo?")[0].props.onConfirm(); });
    await espera();
    expect(idas("POST", "/pronto")[0][1].body).toEqual({ fotos: 1 });
    expect(mockNav.replace).toHaveBeenLastCalledWith("/gestao-aura-fotos");
  });
  test("salvar de novo manda o id: não duplica a linha", async () => {
    await abre();
    digita("caderno-equipe-nome-1", "Joana"); await toca("caderno-equipe-salvar");
    digita("caderno-equipe-nome-1", "Joana P"); await toca("caderno-equipe-salvar");
    expect(idas("PUT", "/fiados")[1][1].body.fiados).toEqual([{ id: "id0", nome: "Joana P", valor: null, vence: null, confira: false }]);
  });
  test("dia impossível não é salvo como em branco; vazio não libera; sem internet avisa", async () => {
    await abre();
    await toca("caderno-equipe-liberar");
    expect(texto()).toContain("Digite pelo menos uma linha antes de liberar.");
    digita("caderno-equipe-nome-1", "Joana"); digita("caderno-equipe-vence-1", "3102");
    await toca("caderno-equipe-salvar");
    expect(texto()).toContain("Linha 1: confira o dia do vencimento.");
    expect(idas("PUT", "/fiados")).toHaveLength(0);
    digita("caderno-equipe-vence-1", "");
    resposta[GRAVAR] = semRede();
    await toca("caderno-equipe-salvar");
    expect(texto()).toContain("não feche esta tela");
  });
  test("liberado é só leitura", async () => {
    await abre({ lote: { ...FILA, status: "pronto" }, fiados: [{ id: "x", nome: "Joana", valor: 60, vence: "2027-02-10", confira: false }] });
    expect(texto()).toContain("Já liberado para a loja");
    expect(tem("caderno-equipe-liberar")).toBe(false);
    expect(com("caderno-equipe-nome-1", "editable")).toBe(false);
  });
});
