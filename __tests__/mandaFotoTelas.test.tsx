// Manda foto (30/12/2026): Conferir peças e Falta o preço, o envio, a página
// do celular, a porta de entrada e a tela da equipe.
import React from "react";
import renderer, { act } from "react-test-renderer";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("@/components/ListSkeleton", () => ({ ListSkeleton: "ListSkeleton" }));
const mockToast = { success: jest.fn(), error: jest.fn(), info: jest.fn() };
jest.mock("@/components/Toast", () => ({ toast: { success: (...a: any[]) => mockToast.success(...a), error: jest.fn(), info: jest.fn() } }));
// O portal vai para o document.body, que este renderer não mostra.
jest.mock("@/components/WebPortal", () => ({ WebPortal: ({ active, children }: any) => (active ? children : null) }));
jest.mock("@/components/QrCode", () => ({ QrCode: "QrCode" }));
let mockAuth: any;
jest.mock("@/stores/auth", () => { const f: any = (sel?: any) => (sel ? sel(mockAuth) : mockAuth); f.getState = () => mockAuth; return { useAuthStore: f }; });
const mockNav = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true, setParams: jest.fn() };
let mockParams: any = {};
jest.mock("expo-router", () => ({ router: mockNav, useRouter: () => mockNav, useLocalSearchParams: () => mockParams, useSegments: () => ["(tabs)"], Redirect: "Redirect" }));
let mockModulos = new Set(["estoque"]);
let mockConsulta = false;
jest.mock("@/hooks/useVisibleModules", () => ({ useVisibleModules: () => mockModulos, useVisibleModulesProntos: () => true }));
jest.mock("@/hooks/useEstoqueConsulta", () => ({ useEstoqueConsulta: () => ({ consulta: mockConsulta, carregando: false, semCusto: false }) }));
jest.mock("@/components/RequireCompanyScope", () => ({ RequireCompanyScope: ({ children, context }: any) => (mockAuth.consolidatedView ? require("react").createElement("EscolhaDeLoja", { context }) : children) }));
const mockRequest = jest.fn();
jest.mock("@/services/api", () => ({ request: (...a: any[]) => mockRequest(...a) }));
let mockArquivos: any[] = [];
jest.mock("@/components/manda-foto/fotoNoAparelho", () => ({
  escolherFotos: jest.fn(async () => mockArquivos),
  reduzirFoto: async (f: any) => ({ image_base64: f.name, mime: "image/jpeg", miniatura: null }),
}));

import ConferirPecasScreen from "@/app/(tabs)/estoque/conferir-pecas";
import MandarFotoScreen from "@/app/(tabs)/estoque/mandar-foto";
import MandaFotoPublica from "@/app/manda-foto/[token]";
import GestaoAuraFotosScreen from "@/app/(tabs)/gestao-aura-fotos";
import { esquecerFilas } from "@/components/manda-foto/filaDeFotos";
import { esquecerGravadores } from "@/components/manda-foto/gravador";

let t: renderer.ReactTestRenderer;
let qc: QueryClient;
const texto = () => JSON.stringify(t.toJSON());
const id = (x: string) => t.root.findAllByProps({ testID: x }, { deep: false });
/** O primeiro com aquela propriedade: o testID passa por mais de um componente. */
const com = (x: string, prop: string) => t.root.findAll((n: any) => n.props?.testID === x && n.props[prop] !== undefined)[0].props[prop];
const espera = async () => { for (let i = 0; i < 8; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };
async function montar(el: React.ReactElement) {
  qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await act(async () => { t = renderer.create(<QueryClientProvider client={qc}>{el}</QueryClientProvider>); });
  await espera();
}
const toca = async (x: string) => { await act(async () => { com(x, "onPress")(); }); await espera(); };
const digita = (x: string, v: string) => act(() => { com(x, "onChangeText")(v); });
const idas = (metodo: string, parte: string) => mockRequest.mock.calls.filter(([c, o]) => (o?.method || "GET") === metodo && String(c).includes(parte));

const LOTE = { id: "l1", origem: "foto", status: "pronto", fotos: 14, miniaturas: [], prazo: null, pecas_prontas: 3, faltam_preco: 1, guardadas: 0 };
const P = (x: any) => ({ ordem: 1, tamanhos: [], cor: null, quantidade: 1, quantidade_na_lista: null, preco: 10, confira: false, foto_url: null, descartada: false, ...x });
const TRES = [
  P({ id: "a", nome: "Vestido", tamanhos: [{ tamanho: "P", quantidade: 2 }], preco: 189.9, confira: true }),
  P({ id: "b", nome: "Blusa", tamanhos: [{ tamanho: "M", quantidade: null }, { tamanho: "G", quantidade: null }], quantidade: null, quantidade_na_lista: 4, preco: null }),
  P({ id: "c", nome: "Bolsa", quantidade: 3, preco: 0 }),
];
let resposta: Record<string, any>;
beforeEach(() => {
  localStorage.clear(); esquecerFilas(); esquecerGravadores();
  mockParams = { lote: "l1" }; mockModulos = new Set(["estoque"]); mockConsulta = false; mockArquivos = [];
  mockAuth = { token: "t", isStaff: true, isDemo: false, consolidatedView: false, company: { id: "c1", name: "Loja" }, availableCompanies: [], refreshMe: async () => {} };
  Object.values(mockNav).forEach((f: any) => f.mockReset?.()); mockToast.success.mockReset();
  resposta = {};
  mockRequest.mockReset().mockImplementation(async (c: string, o: any) => {
    const r = resposta[(o?.method || "GET") + " " + c];
    if (typeof r === "function") return r(o?.body);
    if (r === undefined) return {};
    if (r instanceof Error) throw r;
    return r;
  });
});
afterEach(() => { act(() => { t?.unmount(); }); });
const falha = (status: number, code?: string) => Object.assign(new Error("Falhou"), { status, data: { code } });
const PECAS = "GET /companies/c1/manda-foto/l1/pecas";
const GUARDAR = "POST /companies/c1/manda-foto/l1/guardar";

describe("Conferir peças (1.4)", () => {
  const abre = async (x: any = {}) => { resposta[PECAS] = { lote: LOTE, pecas: TRES, guardadas: 0, guardadas_sem_quantidade: 0, vender_sem_estoque: null, ...x }; await montar(<ConferirPecasScreen />); };

  test("mostra o que veio e o que ficou em branco; a chave vem ligada", async () => {
    await abre();
    const s = texto();
    for (const f of ["3 peças prontas para conferir", "Onde o preço ou a quantidade não estavam na foto, o campo ficou em branco.", "4 na lista", "sem preço na foto", "confira", "Dá para mudar tudo depois.", "Vender sem contar o estoque", "Peça sem quantidade aparece no Caixa do mesmo jeito.", "1 peça sem preço fica aqui até você preencher.", "Guardar 2 peças"]) expect(s).toContain(f);
    expect(com("conferir-vender-sem-contar", "accessibilityState").checked).toBe(true);
    expect(com("peca-qtd-b-0", "value")).toBe("");
    expect(id("peca-preco-c")[0].props.value.replace(/\u00a0/g, " ")).toBe("R$ 0,00");
  });

  test("a loja que já escolheu vê a chave como gravou; sem quantidade em branco ela não aparece nem vai", async () => {
    await abre({ vender_sem_estoque: false });
    expect(com("conferir-vender-sem-contar", "accessibilityState").checked).toBe(false);
    act(() => { t.unmount(); });
    resposta[GUARDAR] = { guardadas: 1, faltam_preco: 0, status: "guardado" };
    await abre({ pecas: [TRES[2]] });
    expect(id("conferir-chave")).toHaveLength(0);
    expect(texto()).toContain("Guardar a peça");
    await toca("conferir-guardar");
    expect(idas("POST", "/guardar")[0][1].body).toEqual({});
    expect(mockNav.replace).toHaveBeenCalledWith("/estoque");
    expect(mockToast.success).toHaveBeenCalledWith("1 peça guardada");
  });

  test("preencher tudo muda o botão; guardar grava as mudanças antes e manda a chave", async () => {
    await abre();
    digita("peca-preco-b", "6990");
    digita("peca-qtd-b-0", "2");
    expect(texto()).toContain("Guardar as 3 peças");
    expect(id("conferir-ficam")).toHaveLength(0);
    act(() => { com("conferir-vender-sem-contar", "onPress")(); });
    resposta[GUARDAR] = { guardadas: 3, faltam_preco: 0, status: "guardado" };
    await toca("conferir-guardar");
    const ordem = mockRequest.mock.calls.map(([c, o]) => (o?.method || "GET") + " " + c).slice(-2);
    expect(ordem).toEqual(["PATCH /companies/c1/manda-foto/l1/pecas/b", GUARDAR]);
    expect(idas("PATCH", "/pecas/b")[0][1].body).toEqual({ preco: 69.9, tamanhos: [{ tamanho: "M", quantidade: 2 }, { tamanho: "G", quantidade: null }] });
    expect(idas("POST", "/guardar")[0][1].body).toEqual({ vender_sem_estoque: false });
  });

  test("sem gravar as mudanças, não guarda, e diz o que fazer", async () => {
    await abre();
    resposta["PATCH /companies/c1/manda-foto/l1/pecas/a"] = Object.assign(new Error("x"), { isNetworkError: true, status: 0 });
    digita("peca-preco-a", "100");
    await toca("conferir-guardar");
    expect(idas("POST", "/guardar")).toHaveLength(0);
    expect(texto()).toContain("Suas mudanças ainda não foram gravadas.");
    expect(JSON.parse(localStorage.getItem("aura_manda_foto_c1_l1")!)).toEqual({ a: { preco: 1 } });
  });

  test("sair da tela grava na hora o que ainda não foi", async () => {
    await abre();
    digita("peca-nome-a", "Vestido longo");
    act(() => { t.unmount(); });
    await new Promise((r) => setTimeout(r, 0));
    expect(idas("PATCH", "/pecas/a")[0][1].body).toEqual({ nome: "Vestido longo" });
    t = renderer.create(<></>);
  });

  test("a cor que a equipe preencheu aparece e a loja pode mudar; sem cor, não há campo", async () => {
    await abre({ pecas: [P({ id: "a", nome: "Vestido", cor: "azul" }), P({ id: "b", nome: "Bolsa", ordem: 2 })] });
    expect(com("peca-cor-a", "onChangeText")).toBeTruthy();
    expect(id("peca-cor-b")).toHaveLength(0);
    digita("peca-cor-a", "");
    expect(id("peca-cor-a").length).toBeGreaterThan(0);
    digita("peca-cor-a", "azul marinho");
    await toca("conferir-guardar");
    expect(idas("PATCH", "/pecas/a")[0][1].body).toEqual({ cor: "azul marinho" });
  });

  test("nome em branco não deixa guardar; tirar da lista e desfazer", async () => {
    await abre();
    digita("peca-nome-a", " ");
    await toca("conferir-guardar");
    expect(texto()).toContain("Escreva o nome da peça.");
    expect(idas("POST", "/guardar")).toHaveLength(0);
    digita("peca-nome-a", "Vestido");
    await toca("peca-tirar-b");
    expect(texto()).toContain("Blusa saiu da lista.");
    expect(texto()).toContain("Guardar as 2 peças");
    expect(idas("PATCH", "/pecas/b")[0][1].body).toEqual({ descartada: true });
    await toca("peca-desfazer-b");
    expect(texto()).toContain("Guardar 2 peças");
  });

  test("nenhuma com preço: o botão não guarda nada", async () => {
    await abre({ pecas: [TRES[1]] });
    await toca("conferir-guardar");
    expect(idas("POST", "/guardar")).toHaveLength(0);
  });

  test("erro ao guardar: fica na tela e pode tocar de novo", async () => {
    await abre();
    resposta[GUARDAR] = Object.assign(new Error("x"), { isNetworkError: true });
    await toca("conferir-guardar");
    expect(texto()).toContain("Não deu para guardar agora. Nada se perdeu: toque de novo.");
    expect(com("conferir-guardar", "disabled")).toBe(false);
  });

  test("depois de guardar parte, vira Falta o preço", async () => {
    await abre();
    resposta[GUARDAR] = () => {
      resposta[PECAS] = { lote: { ...LOTE, guardadas: 2 }, pecas: [TRES[1]], guardadas: 2, guardadas_sem_quantidade: 1, vender_sem_estoque: true };
      return { guardadas: 2, faltam_preco: 1, status: "pronto" };
    };
    await toca("conferir-guardar");
    const s = texto();
    for (const f of ["Falta o preço de 1 peça", "As outras 2 já estão no Caixa.", "Guardar a peça", "Terminar depois"]) expect(s).toContain(f);
    expect(id("conferir-chave")).toHaveLength(0);
    expect(mockNav.replace).not.toHaveBeenCalled();
    await toca("conferir-terminar-depois");
    expect(mockNav.replace).toHaveBeenCalledWith("/estoque");
  });

  test("com a chave desligada e peça sem quantidade, as outras estão no Estoque", async () => {
    await abre({ pecas: [TRES[1]], guardadas: 7, guardadas_sem_quantidade: 1, vender_sem_estoque: false });
    expect(texto()).toContain("As outras 7 já estão no Estoque.");
  });

  test("lote que não existe mais, ainda em montagem ou já guardado: volta ao Estoque", async () => {
    resposta[PECAS] = falha(404);
    await montar(<ConferirPecasScreen />);
    expect(mockNav.replace).toHaveBeenCalledWith("/estoque");
    mockNav.replace.mockReset();
    resposta[PECAS] = falha(409, "LOTE_NAO_PRONTO");
    await montar(<ConferirPecasScreen />);
    expect(mockNav.replace).toHaveBeenCalledWith("/estoque");
  });
});

describe("quem entra", () => {
  test("sem Estoque, só consulta, demonstração e Todas as lojas", async () => {
    mockModulos = new Set();
    await montar(<MandarFotoScreen />);
    expect(t.root.findByType("Redirect" as any).props.href).toBe("/");
    mockModulos = new Set(["estoque"]); mockConsulta = true;
    await montar(<ConferirPecasScreen />);
    expect(t.root.findByType("Redirect" as any).props.href).toBe("/estoque");
    mockConsulta = false; mockAuth.isDemo = true;
    await montar(<MandarFotoScreen />);
    expect(t.root.findByType("Redirect" as any).props.href).toBe("/estoque");
    mockAuth.isDemo = false; mockAuth.consolidatedView = true;
    await montar(<MandarFotoScreen />);
    expect(t.root.findAllByType("EscolhaDeLoja" as any)).toHaveLength(1);
    expect(mockRequest).not.toHaveBeenCalled();
  });
});

const foto = (nome: string) => ({ name: nome, size: nome.length, lastModified: 1, type: "image/jpeg" });

describe("Mandar foto", () => {
  const SIT = "GET /companies/c1/manda-foto";
  const ENVIO = "POST /companies/c1/manda-foto/fotos";
  test("uma chamada por foto; a que falhou vai de novo; o total vem do servidor", async () => {
    mockParams = { origem: "estoque" };
    resposta[SIT] = { ligado: true, lote: null, lotes: [] };
    let n = 0, cai = true;
    resposta[ENVIO] = (b: any) => { if (b.image_base64 === "b" && cai) throw Object.assign(new Error("x"), { isNetworkError: true }); n++; return { lote: { ...LOTE, status: "recebido", fotos: n } }; };
    await montar(<MandarFotoScreen />);
    mockArquivos = [foto("a"), foto("b"), foto("c")];
    await toca("manda-foto-galeria");
    await espera();
    expect(idas("POST", "/fotos")).toHaveLength(3);
    expect(texto()).toContain("Recebemos 2 fotos");
    expect(texto()).toContain("1 foto não foi.");
    cai = false;
    await toca("manda-foto-de-novo");
    expect(idas("POST", "/fotos")).toHaveLength(4);
    expect(texto()).toContain("Recebemos 3 fotos");
    expect(id("manda-foto-falhas")).toHaveLength(0);
  });
  test("envio parado", async () => {
    resposta[SIT] = { ligado: false, lote: null };
    await montar(<MandarFotoScreen />);
    expect(texto()).toContain("Não dá para mandar fotos agora.");
  });
});

describe("a página do celular", () => {
  test("mostra a loja, envia sem a sessão de ninguém", async () => {
    mockParams = { token: "abc" };
    resposta["GET /public/manda-foto/abc"] = { ligado: true, loja: "Loja Exemplo", vence_em: "" };
    resposta["POST /public/manda-foto/abc"] = { recebida: true };
    await montar(<MandaFotoPublica />);
    expect(texto()).toContain("Loja Exemplo");
    mockArquivos = [foto("a")];
    await toca("manda-foto-galeria");
    await espera();
    expect(texto()).toContain("Recebemos 1 foto");
    expect(mockRequest.mock.calls.every(([c, o]) => o.token === null && String(c).startsWith("/public/"))).toBe(true);
  });
  test("código vencido ou inventado", async () => {
    mockParams = { token: "abc" };
    resposta["GET /public/manda-foto/abc"] = falha(410, "LINK_VENCIDO");
    await montar(<MandaFotoPublica />);
    expect(texto()).toContain("Este código não vale mais.");
  });
  test("câmera que não abriu: diz como fazer", async () => {
    mockParams = { token: "abc" };
    resposta["GET /public/manda-foto/abc"] = { ligado: true, loja: "Loja" };
    await montar(<MandaFotoPublica />);
    await toca("manda-foto-camera");
    expect(texto()).toContain("A câmera não abriu?");
  });
});

describe("a equipe", () => {
  const FILA = { id: "l1", loja: { id: "c1", nome: "Loja Exemplo" }, origem: "foto", status: "recebido", fotos: 2, pecas: 0, prazo: new Date(Date.now() + 2 * 3600_000).toISOString(), criado_em: "" };
  const FOTOS = [{ id: "f1", ordem: 1, url: "https://x/1" }, { id: "f2", ordem: 2, url: "https://x/2" }];
  const LER = "GET /admin/manda-foto/l1", GRAVAR = "PUT /admin/manda-foto/l1/pecas", PRONTO = "POST /admin/manda-foto/l1/pronto";
  beforeEach(() => {
    mockParams = {};
    resposta["GET /admin/manda-foto"] = { lotes: [FILA] };
    resposta[LER] = { lote: FILA, texto: null, fotos: FOTOS, pecas: [] };
    resposta[GRAVAR] = (b: any) => ({ lote: { ...FILA, status: "montando" }, pecas: b.pecas.map((p: any, i: number) => ({ ...p, id: p.id || "id" + i, cor_reconhecida: true })) });
  });

  test("só a equipe abre; a fila mostra o tempo que falta", async () => {
    mockAuth.isStaff = false;
    await montar(<GestaoAuraFotosScreen />);
    expect(t.toJSON()).toBeNull();
    expect(mockRequest).not.toHaveBeenCalled();
    mockAuth.isStaff = true;
    await montar(<GestaoAuraFotosScreen />);
    expect(texto()).toContain("Loja Exemplo");
    expect(texto()).toMatch(/faltam (1h59|2h)/);
    await toca("fotos-lote-l1");
    expect(mockNav.replace).toHaveBeenCalledWith("/gestao-aura-fotos?lote=l1");
  });

  test("monta com Enter, salva, e libera dizendo quantas fotos viu", async () => {
    mockParams = { lote: "l1" };
    await montar(<GestaoAuraFotosScreen />);
    digita("montagem-nome-1", "Vestido midi");
    digita("montagem-tamanhos-1", "P:2 M");
    digita("montagem-preco-1", "18990");
    act(() => { id("montagem-preco-1")[0].props.onSubmitEditing(); });
    expect(id("montagem-peca-2")).toHaveLength(1);
    digita("montagem-nome-2", "Bolsa");
    // Sem dizer nada do preço, não libera.
    await toca("montagem-liberar");
    expect(id("montagem-aviso")).toHaveLength(1);
    expect(idas("PUT", "/pecas")).toHaveLength(0);
    act(() => { id("montagem-sem-preco-2")[0].props.onPress(); });
    await toca("montagem-salvar");
    expect(idas("PUT", "/pecas")[0][1].body.pecas).toEqual([
      { nome: "Vestido midi", tamanhos: [{ tamanho: "P", quantidade: 2 }, { tamanho: "M", quantidade: null }], cor: null, quantidade: null, quantidade_na_lista: null, preco: 189.9, confira: false, foto_id: "f1", foto_da_peca: false },
      { nome: "Bolsa", tamanhos: [], cor: null, quantidade: null, quantidade_na_lista: null, preco: null, confira: false, foto_id: "f1", foto_da_peca: false },
    ]);
    expect(texto()).toContain("rascunho salvo");
    expect(localStorage.getItem("aura_montagem_fotos_l1")).toBeNull();
    await toca("montagem-liberar");
    expect(texto()).toContain("2 peças, 1 sem preço, 2 sem quantidade.");
    resposta[PRONTO] = { lote: FILA };
    const confirmar = t.root.findAll((n: any) => n.props?.title === "Liberar para Loja Exemplo?")[0];
    await act(async () => { confirmar.props.onConfirm(); });
    await espera();
    expect(idas("POST", "/pronto")[0][1].body).toEqual({ fotos: 2 });
    expect(mockNav.replace).toHaveBeenLastCalledWith("/gestao-aura-fotos");
  });

  test("chegou foto no meio: não libera e mostra as novas", async () => {
    mockParams = { lote: "l1" };
    resposta[LER] = { lote: { ...FILA, status: "montando" }, texto: null, fotos: FOTOS, pecas: [{ id: "p", nome: "Bolsa", tamanhos: [], cor: null, quantidade: 1, quantidade_na_lista: null, preco: 5, confira: false, foto_id: "f1", foto_da_peca: false }] };
    await montar(<GestaoAuraFotosScreen />);
    await toca("montagem-liberar");
    resposta[PRONTO] = falha(409, "CHEGOU_FOTO_NOVA");
    resposta[LER] = { ...resposta[LER], fotos: [...FOTOS, { id: "f3", ordem: 3, url: "https://x/3" }] };
    await act(async () => { t.root.findAll((n: any) => n.props?.title === "Liberar para Loja Exemplo?")[0].props.onConfirm(); });
    await espera();
    expect(texto()).toContain("A loja mandou mais fotos.");
    expect(texto()).toContain("Foto 1 de 3");
  });

  test("sem internet, o rascunho fica no computador e volta ao abrir", async () => {
    mockParams = { lote: "l1" };
    resposta[GRAVAR] = Object.assign(new Error("x"), { isNetworkError: true });
    await montar(<GestaoAuraFotosScreen />);
    digita("montagem-nome-1", "Vestido");
    await toca("montagem-salvar");
    expect(texto()).toContain("O rascunho está guardado neste computador");
    act(() => { t.unmount(); });
    await montar(<GestaoAuraFotosScreen />);
    expect(id("montagem-nome-1")[0].props.value).toBe("Vestido");
    expect(id("montagem-recuperou")).toHaveLength(1);
  });

  test("depois de liberado, só leitura; lista colada aparece inteira", async () => {
    mockParams = { lote: "l1" };
    resposta[LER] = { lote: { ...FILA, origem: "lista", status: "pronto" }, texto: "Vestido, P M G", fotos: [], pecas: [] };
    await montar(<GestaoAuraFotosScreen />);
    expect(texto()).toContain("Vestido, P M G");
    expect(texto()).toContain("Já liberado para a loja");
    expect(id("montagem-liberar")).toHaveLength(0);
  });
});
