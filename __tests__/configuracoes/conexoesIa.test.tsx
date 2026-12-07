// ============================================================
// Configurações › Plano e conta › Conexões com IA (07/12/2026)
//
// Mockup aprovado: docs/mockups/chatgpt-conexao-aura.html (B1, B2). Trava:
//   1. B1 vazio: o que é e como conectar;
//   2. B2 dona: "Sua conexão" e "Da equipe", "Sem Financeiro", "você",
//      datas e "Ainda não usou"; membro: só a dela, sem "Da equipe";
//   3. desconectar pede confirmação dentro do cartão (Manter / Sim) e só o
//      "Sim" chama o DELETE; erro fica no cartão;
//   4. o bloco entra no índice e na busca de Configurações, entre
//      "Minhas lojas" e "Seu acesso".
// Dados fictícios do mockup (Lume Moda, Marina, Bia, Jonas).
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";

jest.mock("expo-font", () => ({ useFonts: () => [true], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("expo-router", () => ({ router: { push: jest.fn() }, useRouter: () => ({ push: jest.fn() }) }));
jest.mock("@/services/api", () => {
  class ApiError extends Error {
    status: number; data: any;
    constructor(message: string, status: number, data?: any) { super(message); this.status = status; this.data = data; }
  }
  return { ApiError, request: jest.fn() };
});

const mockAuth: any = { token: "t", company: { id: "c1" } };
jest.mock("@/stores/auth", () => {
  const useAuthStore: any = (sel?: any) => (typeof sel === "function" ? sel(mockAuth) : mockAuth);
  useAuthStore.getState = () => mockAuth;
  return { useAuthStore };
});

const mockListar = jest.fn();
const mockDesconectar = jest.fn();
jest.mock("@/services/conexoesIaApi", () => ({
  conexoesIaApi: { listar: (...a: any[]) => mockListar(...a), desconectar: (...a: any[]) => mockDesconectar(...a) },
}));

import { BlocoConexoesIa } from "@/components/screens/configuracoes/casca/conexoesIa";
import { CascaProvider } from "@/components/screens/configuracoes/casca/cascaContext";
import { contextoBase } from "@/components/screens/configuracoes/casca/contexto";
import { buscar, secoesVisiveis } from "@/components/screens/configuracoes/casca/busca";
import { ApiError } from "@/services/api";
// O serviço está mockado acima; a função pura vem do módulo de verdade.
const { listaDeConexoes } = jest.requireActual("@/services/conexoesIaApi");
import { textoDoUltimoUso, fraseDoFicaDeFora, etiquetaDoItemDeFora, textoDoTodas, papelAbaixoDoNome } from "@/utils/conexoesIa";

// Itens no formato do contrato fechado: GET /conexoes-ia → { conexoes: [...] }.
const MARINA = { id: "x1", cliente: "ChatGPT", quem: { nome: "Marina Alves", papel: "owner" }, eu: true, da_equipe: false, escopo: { id: null, nome: "Todas as lojas" }, criada_em: "2026-12-02T13:00:00Z", ultimo_uso_em: "2026-12-07T12:14:00Z", itens_fora: [] };
const BIA = { id: "x2", cliente: "ChatGPT", quem: { nome: "Bia Rocha", papel: "Vendedora" }, eu: false, da_equipe: true, escopo: { id: "c1", nome: "Lume Moda Centro" }, criada_em: "2026-11-28T13:00:00Z", ultimo_uso_em: "2026-12-06T20:40:00Z", itens_fora: ["financeiro"] };
const JONAS = { id: "x3", cliente: "ChatGPT", quem: { nome: "Jonas Lima", papel: "Gerente" }, eu: false, da_equipe: true, escopo: { id: "c2", nome: "Lume Moda Shopping" }, criada_em: "2026-12-05T13:00:00Z", ultimo_uso_em: null, itens_fora: [] };
/** O que o serviço entrega depois de ler a resposta do backend. */
const resposta = (...c: any[]) => listaDeConexoes({ conexoes: c });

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

async function montar(modo: "largo" | "celular" = "largo") {
  const valor = { ctx: contextoBase({ plano: "negocio" }), empresasDoDono: [], largura: modo === "largo" ? 1300 : 390, modo, nomeDaLoja: "Lume Moda", rotaAtual: "/configuracoes/conta" };
  let t!: renderer.ReactTestRenderer;
  await act(async () => { t = renderer.create(<CascaProvider valor={valor as any}><BlocoConexoesIa /></CascaProvider>); });
  for (let i = 0; i < 3; i++) await act(async () => { await Promise.resolve(); });
  return t;
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers({ now: new Date("2026-12-07T15:00:00Z"), doNotFake: ["nextTick", "setImmediate", "queueMicrotask"] });
});
afterEach(() => { jest.useRealTimers(); });

describe("B1: sem conexão", () => {
  test("o título, a etiqueta 'Vale para você' e o como conectar", async () => {
    mockListar.mockResolvedValue([]);
    const t = await montar();
    const txt = tudo(t);
    expect(txt).toContain("Conexões com IA");
    expect(txt).toContain("Converse com uma IA sobre a sua loja. Ela só lê, nunca altera nada na Aura.");
    expect(txt).toContain("Vale para você");
    expect(txt).toContain("Conecte o ChatGPT e pergunte sobre vendas, estoque, clientes e contas da loja, numa conversa. Ele responde com os seus números e não mexe em nada.");
    expect(txt).toContain("Para conectar: abra o ChatGPT, procure por \"Aura\" nos apps e toque em Conectar. A conexão aparece aqui.");
    expect(achar(t, "conexoes-vazio").length).toBeGreaterThan(0);
    expect(txt).not.toContain("Da equipe");
    expect(txt).not.toContain("Para conectar outra conversa");
    t.unmount();
  });

  test("erro ao carregar: 'Tentar de novo' busca outra vez", async () => {
    mockListar.mockRejectedValueOnce(new Error("rede")).mockResolvedValueOnce([]);
    const t = await montar();
    expect(achar(t, "conexoes-falhou").length).toBeGreaterThan(0);
    await apertar(t, "conexoes-tentar-de-novo");
    for (let i = 0; i < 3; i++) await act(async () => { await Promise.resolve(); });
    expect(mockListar).toHaveBeenCalledTimes(2);
    expect(achar(t, "conexoes-vazio").length).toBeGreaterThan(0);
    t.unmount();
  });

  test("sem sessão lida ainda, não busca (e não mostra a lista vazia por engano)", async () => {
    mockListar.mockResolvedValue([]);
    mockAuth.token = null;
    try {
      const t = await montar();
      expect(mockListar).not.toHaveBeenCalled();
      expect(achar(t, "conexoes-vazio").length).toBe(0);
      t.unmount();
    } finally { mockAuth.token = "t"; }
  });
});

describe("B2: com conexões", () => {
  test("dona: a dela e as da equipe, com 'Sem Financeiro', 'você', datas e 'Ainda não usou'", async () => {
    mockListar.mockResolvedValue(resposta(MARINA, BIA, JONAS));
    const t = await montar();
    const txt = tudo(t);
    expect(txt).toContain("Sua conexão");
    expect(txt).toContain("Da equipe");
    expect(txt).toContain("Como dona, você vê e pode desconectar as conexões de todo mundo.");
    expect(achar(t, "conexoes-minhas").length).toBeGreaterThan(0);
    expect(achar(t, "conexoes-da-equipe").length).toBeGreaterThan(0);
    expect(txt).toContain("Marina Alvesvocê");
    // O papel na loja abaixo do nome, com a primeira letra minúscula.
    expect(txt).toContain("Bia Rochavendedora");
    expect(txt).toContain("Jonas Limagerente");
    expect(txt).toContain("Todas as lojas");
    expect(txt).toContain("02/12/2026");
    expect(txt).toContain("Hoje, 09:14");
    expect(txt).toContain("Ontem, 17:40");
    expect(txt).toContain("Ainda não usou");
    expect(txt).toContain("Sem Financeiro");
    expect(txt.split("Só leitura").length - 1).toBe(3);
    expect(txt).toContain("Para conectar outra conversa: no ChatGPT, procure por \"Aura\" nos apps e toque em Conectar.");
    t.unmount();
  });

  test("sem papel na loja, nada abaixo do nome", async () => {
    mockListar.mockResolvedValue(resposta(MARINA, { ...JONAS, quem: { nome: "Jonas Lima", papel: null } }));
    const t = await montar();
    expect(tudo(t)).toContain("Jonas LimaLoja");
    t.unmount();
  });

  test("membro: só a dela, sem 'Da equipe'", async () => {
    mockListar.mockResolvedValue(resposta({ ...BIA, eu: true, da_equipe: false }));
    const t = await montar("celular");
    const txt = tudo(t);
    expect(txt).toContain("Sua conexão");
    expect(txt).toContain("Bia Rochavocê");
    expect(txt).toContain("Sem Financeiro");
    expect(txt).not.toContain("Da equipe");
    t.unmount();
  });
});

describe("Desconectar com confirmação no próprio cartão", () => {
  test("Desconectar pergunta; Manter conectado volta sem chamar o backend", async () => {
    mockListar.mockResolvedValue(resposta(MARINA));
    const t = await montar();
    expect(achar(t, "conexao-pergunta-x1")).toHaveLength(0);
    await apertar(t, "conexao-desconectar-x1");
    expect(achar(t, "conexao-pergunta-x1").length).toBeGreaterThan(0);
    expect(tudo(t)).toContain("Desconectar o ChatGPT? Ele para de ler os dados das lojas na hora. Para voltar, é só conectar de novo por lá.");
    await apertar(t, "conexao-manter-x1");
    expect(achar(t, "conexao-pergunta-x1")).toHaveLength(0);
    expect(mockDesconectar).not.toHaveBeenCalled();
    t.unmount();
  });

  test("Sim, desconectar chama o DELETE e o cartão vira a frase de feito", async () => {
    mockListar.mockResolvedValue(resposta(MARINA, BIA));
    mockDesconectar.mockResolvedValue({});
    const t = await montar();
    await apertar(t, "conexao-desconectar-x2");
    expect(tudo(t)).toContain("Desconectar o ChatGPT de Bia? Ele para de ler os dados da loja na hora. Bia pode conectar de novo quando quiser.");
    await apertar(t, "conexao-sim-x2");
    expect(mockDesconectar).toHaveBeenCalledWith("x2");
    expect(achar(t, "conexao-feita-x2").length).toBeGreaterThan(0);
    expect(tudo(t)).toContain("ChatGPT de Bia desconectado.");
    // A dela continua lá.
    expect(achar(t, "conexao-desconectar-x1").length).toBeGreaterThan(0);

    await apertar(t, "conexao-desconectar-x1");
    await apertar(t, "conexao-sim-x1");
    expect(tudo(t)).toContain("ChatGPT desconectado. Ele não lê mais os dados das lojas.");
    t.unmount();
  });

  test("erro no DELETE fica no cartão, com a pergunta aberta", async () => {
    mockListar.mockResolvedValue(resposta(MARINA));
    mockDesconectar.mockRejectedValue(new (ApiError as any)("Não deu para desconectar agora.", 500));
    const t = await montar();
    await apertar(t, "conexao-desconectar-x1");
    await apertar(t, "conexao-sim-x1");
    expect(achar(t, "conexao-erro-x1").length).toBeGreaterThan(0);
    expect(achar(t, "conexao-pergunta-x1").length).toBeGreaterThan(0);
    t.unmount();
  });
});

describe("Índice, busca e textos", () => {
  test("Conexões com IA fica entre Minhas lojas e Seu acesso, e a busca acha por 'chatgpt'", () => {
    const c = contextoBase({ plano: "negocio" });
    expect(secoesVisiveis("conta", c).map((s) => s.id)).toEqual(["plano", "indique", "lojas", "conexoes", "acesso", "aparelho"]);
    const r = buscar(c, "chatgpt");
    expect(r[0].ajuste.id).toBe("conexoes-com-ia");
    expect(r[0].href).toBe("/configuracoes/conta?foco=conexoes-com-ia");
  });

  test("datas, etiquetas e frases puras", () => {
    const agora = new Date("2026-12-07T15:00:00Z");
    expect(textoDoUltimoUso(null, agora)).toBe("Ainda não usou");
    expect(textoDoUltimoUso("2026-12-07T12:14:00Z", agora)).toBe("Hoje, 09:14");
    expect(textoDoUltimoUso("2026-12-06T20:40:00Z", agora)).toBe("Ontem, 17:40");
    expect(textoDoUltimoUso("2026-11-28T13:00:00Z", agora)).toBe("28/11/2026");
    expect(etiquetaDoItemDeFora("financeiro")).toBe("Sem Financeiro");
    expect(fraseDoFicaDeFora([{ chave: "financeiro", liberado: false }, { chave: "fiscal", liberado: false }]))
      .toBe("Seu acesso na equipe não inclui o Financeiro nem as Notas fiscais. Se precisar, peça para quem cuida da loja liberar.");
    expect(fraseDoFicaDeFora([{ chave: "vendas", liberado: true }])).toBeNull();
    expect(textoDoTodas(2)).toBe("Os números das duas somados");
    expect(textoDoTodas(3)).toBe("Os números das três somados");
    expect(listaDeConexoes({ conexoes: [MARINA] })).toHaveLength(1);
    expect(listaDeConexoes({ conexoes: [MARINA, BIA] })[1]).toMatchObject({ eu: false, da_equipe: true, quem: { nome: "Bia Rocha", papel: "Vendedora" }, escopo: { id: "c1", nome: "Lume Moda Centro" } });
    expect(listaDeConexoes({})).toEqual([]);
    expect(papelAbaixoDoNome("owner")).toBe("dona");
    expect(papelAbaixoDoNome("admin")).toBe("administradora");
    expect(papelAbaixoDoNome("Vendedora")).toBe("vendedora");
    expect(papelAbaixoDoNome("Gerente de loja")).toBe("gerente de loja");
    expect(papelAbaixoDoNome(null)).toBeNull();
    expect(papelAbaixoDoNome("")).toBeNull();
  });
});
