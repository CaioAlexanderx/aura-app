// ============================================================
// Configurações em grupos (PR A, 29/11/2026): a casca, o menu e o início.
//
// Menu em links com aria-current, "Fale com a gente" no pé, troca de loja
// (com 1 loja só mostra, com 2 abre a lista e volta ao grupo), breakpoints
// pela largura real da área, índice "Nesta página", busca do início ("/" e
// Esc), volta ao topo ao trocar de grupo e o redirecionamento dos links
// antigos (?foco=) preservando os outros parâmetros.
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";

jest.mock("expo-font", () => ({ useFonts: () => [true], loadAsync: jest.fn(), isLoaded: () => true }));

const mockScrollTo = jest.fn();
jest.mock("react-native", () => {
  const RN = jest.requireActual("react-native");
  const R = require("react");
  const ScrollView = R.forwardRef((props: any, ref: any) => {
    R.useImperativeHandle(ref, () => ({ scrollTo: mockScrollTo }));
    return R.createElement(RN.View, props);
  });
  return { ...RN, ScrollView };
});

let mockPath = "/configuracoes";
let mockParams: any = {};
const mockPush = jest.fn();
const mockReplace = jest.fn();
let mockNav: any = { key: "raiz" };
jest.mock("expo-router", () => ({
  Slot: () => require("react").createElement("div", { "data-testid": "slot" }),
  useRootNavigationState: () => mockNav,
  usePathname: () => mockPath,
  useGlobalSearchParams: () => mockParams,
  useLocalSearchParams: () => mockParams,
  useRouter: () => ({ push: mockPush, replace: mockReplace }),
  router: { push: (...a: any[]) => mockPush(...a), replace: (...a: any[]) => mockReplace(...a) },
}));

let mockAuth: any = {};
jest.mock("@/stores/auth", () => {
  const useAuthStore: any = (sel?: any) => (typeof sel === "function" ? sel(mockAuth) : mockAuth);
  useAuthStore.getState = () => mockAuth;
  return { useAuthStore };
});

let mockCtx: any;
let mockEmpresas: any[] = [];
jest.mock("@/components/screens/configuracoes/casca/useContextoDaCasca", () => ({
  useContextoDaCasca: () => ({ ctx: mockCtx, empresasDoDono: mockEmpresas }),
}));
jest.mock("@/components/screens/configuracoes/FocoNaSecao", () => ({
  FocoNaSecao: ({ secao }: any) => require("react").createElement("div", { "data-testid": "foco", "data-chave": secao ? secao.chave : "" }),
}));
jest.mock("@/components/screens/configuracoes/casca/ConteudoDosGrupos", () => ({
  ConteudoDoGrupo: ({ chave }: any) => require("react").createElement("div", { "data-testid": "conteudo-" + chave }),
}));
// PR B: o estado único de pdv_settings (um só provider, montado na casca fora do consolidado).
jest.mock("@/components/screens/configuracoes/casca/pdv", () => ({
  PdvSettingsProvider: ({ children }: any) => require("react").createElement("div", { "data-testid": "provedor-pdv" }, children),
}));
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("@/components/screens/configuracoes/shared", () => ({
  AURA_WHATSAPP: "https://wa.me/5500000000000",
  AURA_EMAIL: "contato@exemplo.com.br",
}));

import CascaDeConfiguracoes from "../../app/(tabs)/configuracoes/_layout";
import GrupoDeConfiguracoes from "../../app/(tabs)/configuracoes/[grupo]";
import InicioDeConfiguracoes from "../../app/(tabs)/configuracoes/index";
import { contextoBase } from "@/components/screens/configuracoes/casca/contexto";
import { moverFocoDoMenu } from "@/components/screens/configuracoes/casca/Menu";
import { useAtalhoDaBusca } from "@/components/screens/configuracoes/casca/Inicio";
import { modoPorLargura } from "@/components/screens/configuracoes/casca/cascaContext";
import { siglaDaLoja } from "@/components/screens/configuracoes/casca/TrocaDeLoja";

jest.setTimeout(20000);

const LUME = { id: "c1", name: "Lume Moda", trade_name: "Lume Moda", plan: "negocio", member_role: "owner", is_primary: true };
const OUTLET = { id: "c2", name: "Lume Outlet", trade_name: "Lume Outlet", plan: "negocio", member_role: "owner", is_primary: false };

function definirLargura(w: number) {
  Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: w });
}

function montar(el: React.ReactElement) {
  let tree!: renderer.ReactTestRenderer;
  act(() => { tree = renderer.create(el); });
  return tree;
}

const porTestId = (tree: renderer.ReactTestRenderer, id: string) => tree.root.findAll((n) => (n.props as any)["data-testid"] === id);
const textoDe = (tree: renderer.ReactTestRenderer) => JSON.stringify(tree.toJSON());
const links = (tree: renderer.ReactTestRenderer) => tree.root.findAll((n) => n.type === "a" && String((n.props as any).href).startsWith("/configuracoes"));
const hrefs = (tree: renderer.ReactTestRenderer) => links(tree).map((n) => (n.props as any).href);

function clicar(no: any) {
  const e = { button: 0, preventDefault: jest.fn(), defaultPrevented: false };
  act(() => { no.props.onClick(e); });
  return e;
}

function pressionar(tree: renderer.ReactTestRenderer, testID: string) {
  const alvo = tree.root.findAll((n) => (n.props as any).testID === testID && typeof (n.props as any).onPress === "function")[0];
  expect(alvo).toBeTruthy();
  act(() => { alvo.props.onPress(); });
}

beforeEach(() => {
  jest.clearAllMocks();
  mockPath = "/configuracoes";
  mockParams = {};
  mockEmpresas = [];
  mockAuth = { company: LUME, availableCompanies: [LUME], consolidatedView: false, isDemo: false, switchCompany: jest.fn(), user: { name: "Marina", email: "marina@lume.exemplo" } };
  mockCtx = contextoBase({ plano: "negocio", equipe: true, pdv: { crediario_enabled: true } as any });
  definirLargura(1500);
  try { window.sessionStorage.clear(); } catch { /* ok */ }
});

describe("breakpoints pela largura da área", () => {
  test("1120 ou mais: menu, conteúdo e índice; 768 a 1119: com chips; abaixo: celular", () => {
    expect(modoPorLargura(1440)).toBe("largo");
    expect(modoPorLargura(1120)).toBe("largo");
    expect(modoPorLargura(1119)).toBe("medio");
    expect(modoPorLargura(768)).toBe("medio");
    expect(modoPorLargura(767)).toBe("celular");
    expect(modoPorLargura(390)).toBe("celular");
  });
});

describe("a casca", () => {
  test("largo: menu, conteúdo (Slot) e o índice Nesta página no grupo com 2 ou mais seções", () => {
    mockPath = "/configuracoes/loja";
    // largura da janela 1500 menos a barra do app: a área passa de 1120
    const tree = montar(<CascaDeConfiguracoes />);
    expect(porTestId(tree, "cfg-menu").length).toBeGreaterThan(0);
    expect(porTestId(tree, "slot")).toHaveLength(1);
    expect(tree.root.findAll((n) => (n.props as any).testID === "cfg-nesta-pagina").length).toBeGreaterThan(0);
    tree.unmount();
  });

  test("PR B: a casca monta UM provider de pdv_settings fora do consolidado, e nenhum no consolidado", () => {
    mockPath = "/configuracoes/caixa";
    const normal = montar(<CascaDeConfiguracoes />);
    expect(porTestId(normal, "provedor-pdv")).toHaveLength(1);
    // O conteúdo (Slot) mora DENTRO do provider: todos os blocos leem do mesmo estado.
    const provedor = porTestId(normal, "provedor-pdv")[0];
    expect(provedor.findAll((n) => (n.props as any)["data-testid"] === "slot")).toHaveLength(1);
    normal.unmount();
    mockAuth = { ...mockAuth, consolidatedView: true };
    mockCtx = contextoBase({ consolidado: true, plano: "negocio" });
    const consolidado = montar(<CascaDeConfiguracoes />);
    expect(porTestId(consolidado, "provedor-pdv")).toHaveLength(0);
    expect(porTestId(consolidado, "slot")).toHaveLength(1);
    consolidado.unmount();
  });

  test("médio (área entre 768 e 1179): menu sem o índice à direita", () => {
    definirLargura(1100); // 1100 menos a barra do app = 860: área média
    mockPath = "/configuracoes/loja";
    const tree = montar(<CascaDeConfiguracoes />);
    expect(tree.root.findAll((n) => (n.props as any).testID === "cfg-menu").length).toBeGreaterThan(0);
    expect(tree.root.findAll((n) => (n.props as any).testID === "cfg-nesta-pagina")).toHaveLength(0);
    tree.unmount();
  });

  test("celular: sem menu; o início é a lista", () => {
    definirLargura(390);
    const tree = montar(<CascaDeConfiguracoes />);
    expect(tree.root.findAll((n) => (n.props as any).testID === "cfg-menu")).toHaveLength(0);
    tree.unmount();
  });

  test("trocar de grupo volta ao topo (a casca não remonta: só o pathname muda)", () => {
    mockPath = "/configuracoes/loja";
    const tree = montar(<CascaDeConfiguracoes />);
    mockScrollTo.mockClear();
    mockPath = "/configuracoes/caixa";
    act(() => { tree.update(<CascaDeConfiguracoes />); });
    expect(mockScrollTo).toHaveBeenCalledWith({ y: 0, animated: false });
    mockScrollTo.mockClear();
    act(() => { tree.update(<CascaDeConfiguracoes />); });
    expect(mockScrollTo).not.toHaveBeenCalled();
    tree.unmount();
  });

  test("o foco da URL chega ao FocoNaSecao, depois do conteúdo", () => {
    mockPath = "/configuracoes/avisos";
    mockParams = { foco: "emails" };
    const tree = montar(<CascaDeConfiguracoes />);
    const foco = porTestId(tree, "foco");
    expect(foco).toHaveLength(1);
    expect((foco[0].props as any)["data-chave"]).toBe("emails");
    tree.unmount();
  });

  test("modo demonstrativo mostra a faixa", () => {
    mockAuth = { ...mockAuth, isDemo: true };
    const tree = montar(<CascaDeConfiguracoes />);
    expect(textoDe(tree)).toContain("Modo demonstrativo - alterações não são persistidas");
    tree.unmount();
  });
});

describe("o menu", () => {
  test("links <a> para os 7 grupos, o atual com aria-current=page", () => {
    mockPath = "/configuracoes/caixa";
    const tree = montar(<CascaDeConfiguracoes />);
    const menu = porTestId(tree, "cfg-menu")[0];
    const itens = menu.findAll((n) => n.type === "a" && String((n.props as any).href).startsWith("/configuracoes"));
    expect(itens.map((n) => (n.props as any).href)).toEqual([
      "/configuracoes/loja", "/configuracoes/caixa", "/configuracoes/funcoes", "/configuracoes/impressao",
      "/configuracoes/equipe", "/configuracoes/avisos", "/configuracoes/conta",
    ]);
    const atuais = itens.filter((n) => (n.props as any)["aria-current"] === "page");
    expect(atuais).toHaveLength(1);
    expect((atuais[0].props as any).href).toBe("/configuracoes/caixa");
    tree.unmount();
  });

  test("clicar leva pela rota do app, com Ctrl deixa o navegador abrir em outra aba", () => {
    const tree = montar(<CascaDeConfiguracoes />);
    const caixa = links(tree).find((n) => (n.props as any).href === "/configuracoes/caixa")!;
    const e = clicar(caixa);
    expect(e.preventDefault).toHaveBeenCalled();
    expect(mockPush).toHaveBeenCalledWith("/configuracoes/caixa");
    mockPush.mockClear();
    const e2 = { button: 0, ctrlKey: true, preventDefault: jest.fn(), defaultPrevented: false };
    act(() => { caixa.props.onClick(e2); });
    expect(e2.preventDefault).not.toHaveBeenCalled();
    expect(mockPush).not.toHaveBeenCalled();
    tree.unmount();
  });

  test("sem acesso, o grupo some: Essencial sem lugar extra não tem Equipe", () => {
    mockCtx = contextoBase({ plano: "essencial", equipe: false });
    const tree = montar(<CascaDeConfiguracoes />);
    expect(hrefs(tree)).not.toContain("/configuracoes/equipe");
    expect(hrefs(tree)).toContain("/configuracoes/conta");
    expect(textoDe(tree)).not.toContain("Equipe");
    tree.unmount();
  });

  test("as legendas vêm do dado carregado, e o título do trilho é 'Da loja' e 'Seus'", () => {
    mockCtx = contextoBase({ plano: "negocio", equipe: true, pessoas: 3, pdv: { crediario_enabled: true, frete_enabled: true } as any });
    const tree = montar(<CascaDeConfiguracoes />);
    const t = textoDe(tree);
    expect(t).toContain("2 ligadas");
    expect(t).toContain("3 acessos");
    expect(t).toContain("Da loja");
    expect(t).toContain("Seus");
    expect(t).toContain("Negócio · seu acesso");
    tree.unmount();
  });

  test("pé do menu: WhatsApp da Aura e e-mail", () => {
    const tree = montar(<CascaDeConfiguracoes />);
    expect(porTestId(tree, "cfg-pe-do-menu").length).toBeGreaterThan(0);
    const t = textoDe(tree);
    expect(t).toContain("Fale com a gente ");
    expect(t).toContain("Fale com a gente pelo ");
    expect(t).toContain("por e-mail");
    tree.unmount();
  });

  test("setas ↑↓ movem o foco entre os grupos (Home e End vão às pontas)", () => {
    const foco = jest.fn(); const a = { focus: jest.fn() }; const b = { focus: jest.fn() }; const c = { focus: jest.fn() };
    const raiz: any = { querySelectorAll: () => [a, b, c] };
    const antes = Object.getOwnPropertyDescriptor(document, "activeElement");
    Object.defineProperty(document, "activeElement", { configurable: true, get: () => b });
    const e = (key: string) => ({ key, currentTarget: raiz, preventDefault: jest.fn() });
    moverFocoDoMenu(e("ArrowDown")); expect(c.focus).toHaveBeenCalledTimes(1);
    moverFocoDoMenu(e("ArrowUp")); expect(a.focus).toHaveBeenCalledTimes(1);
    moverFocoDoMenu(e("End")); expect(c.focus).toHaveBeenCalledTimes(2);
    moverFocoDoMenu(e("Home")); expect(a.focus).toHaveBeenCalledTimes(2);
    const outra = e("Tab"); moverFocoDoMenu(outra); expect(outra.preventDefault).not.toHaveBeenCalled();
    void foco;
    if (antes) Object.defineProperty(document, "activeElement", antes); else delete (document as any).activeElement;
  });
});

describe("troca de loja", () => {
  test("com 1 loja só mostra a loja, sem botão nem seta", () => {
    const tree = montar(<CascaDeConfiguracoes />);
    expect(porTestId(tree, "cfg-loja-atual").length).toBeGreaterThan(0);
    expect(tree.root.findAll((n) => (n.props as any).testID === "cfg-troca-de-loja")).toHaveLength(0);
    expect(textoDe(tree)).toContain("Lume Moda");
    tree.unmount();
  });

  test("com 2 lojas abre a lista, troca pelo store e volta ao grupo atual", () => {
    mockPath = "/configuracoes/impressao";
    mockAuth = { ...mockAuth, availableCompanies: [LUME, OUTLET] };
    const tree = montar(<CascaDeConfiguracoes />);
    expect(textoDe(tree)).not.toContain("Suas lojas");
    pressionar(tree, "cfg-troca-de-loja");
    expect(textoDe(tree)).toContain("Suas lojas");
    expect(textoDe(tree)).toContain("Lume Outlet");
    pressionar(tree, "cfg-loja-c2");
    expect(mockAuth.switchCompany).toHaveBeenCalledWith("c2");
    expect(window.sessionStorage.getItem("aura_post_switch_redirect")).toBe("/configuracoes/impressao");
    tree.unmount();
  });

  test("escolher a loja atual só fecha a lista", () => {
    mockAuth = { ...mockAuth, availableCompanies: [LUME, OUTLET] };
    const tree = montar(<CascaDeConfiguracoes />);
    pressionar(tree, "cfg-troca-de-loja");
    pressionar(tree, "cfg-loja-c1");
    expect(mockAuth.switchCompany).not.toHaveBeenCalled();
    expect(textoDe(tree)).not.toContain("Suas lojas");
    tree.unmount();
  });

  test("siglaDaLoja: duas iniciais", () => {
    expect(siglaDaLoja("Lume Moda")).toBe("LM");
    expect(siglaDaLoja("Lume")).toBe("LU");
    expect(siglaDaLoja("")).toBe("A");
    expect(siglaDaLoja("[TESTE] Loja 03")).toBe("TL");
    expect(siglaDaLoja("Ótica & Cia")).toBe("ÓC");
  });
});

describe("o início", () => {
  test("a rota de início renderiza a busca, os cartões e 'Ficam na própria tela'", () => {
    mockCtx = contextoBase({ plano: "negocio", equipe: true, modulos: new Set(["nfe", "canal"]) });
    const { CascaProvider } = require("@/components/screens/configuracoes/casca/cascaContext");
    const valor = { ctx: mockCtx, empresasDoDono: [], largura: 1300, modo: "largo", nomeDaLoja: "Lume Moda", rotaAtual: "/configuracoes" };
    const tree = montar(<CascaProvider valor={valor}><InicioDeConfiguracoes /></CascaProvider>);
    const t = textoDe(tree);
    expect(t).toContain("Ajustes da loja");
    expect(t).toContain("Tudo em sete lugares");
    expect(t).toContain("Configurações · Lume Moda");
    expect(porTestId(tree, "cfg-cartao-loja").length).toBeGreaterThan(0);
    expect(t).toContain("Nota fiscal");
    expect(t).toContain("Loja online");
    expect(t).not.toContain("Regras do crediário");
    expect(t).not.toContain("WhatsApp da loja");
    tree.unmount();
  });

  function inicioComBusca(modo: "largo" | "celular", ctx = mockCtx) {
    const { CascaProvider } = require("@/components/screens/configuracoes/casca/cascaContext");
    const valor = { ctx, empresasDoDono: [], largura: modo === "largo" ? 1300 : 390, modo, nomeDaLoja: "Lume Moda", rotaAtual: "/configuracoes" };
    return montar(<CascaProvider valor={valor}><InicioDeConfiguracoes /></CascaProvider>);
  }

  function digitar(tree: renderer.ReactTestRenderer, v: string) {
    const campo = tree.root.findAll((n) => (n.props as any).testID === "cfg-busca" && typeof (n.props as any).onChangeText === "function")[0];
    act(() => { campo.props.onChangeText(v); });
    return campo;
  }

  test("a busca acha sem acento e cada resultado é um link para o ajuste", () => {
    const tree = inicioComBusca("largo");
    digitar(tree, "cartao");
    expect(textoDe(tree)).toContain("ajuste");
    expect(hrefs(tree)).toContain("/configuracoes/caixa?foco=taxa-da-maquininha");
    tree.unmount();
  });

  test("sem resultado: 'Nada com esse nome'", () => {
    const tree = inicioComBusca("largo");
    digitar(tree, "zzzzz");
    expect(textoDe(tree)).toContain("Nada com esse nome");
    expect(textoDe(tree)).toContain("0 ajustes encontrados");
    tree.unmount();
  });

  test("Esc limpa a busca e volta aos cartões", () => {
    const tree = inicioComBusca("largo");
    const campo = digitar(tree, "frete");
    expect(porTestId(tree, "cfg-cartao-loja")).toHaveLength(0);
    act(() => { campo.props.onKeyPress({ nativeEvent: { key: "Escape" } }); });
    expect(porTestId(tree, "cfg-cartao-loja").length).toBeGreaterThan(0);
    tree.unmount();
  });

  test("Experimente: toque na sugestão preenche a busca; Limpar volta", () => {
    const tree = inicioComBusca("largo");
    pressionar(tree, "cfg-sugestao-estoque");
    expect(textoDe(tree)).toContain("ajuste");
    pressionar(tree, "cfg-sugestao-Limpar");
    expect(porTestId(tree, "cfg-cartao-loja").length).toBeGreaterThan(0);
    tree.unmount();
  });

  test("celular: lista com Da loja e Seus, o pé depois e a troca de loja", () => {
    const tree = inicioComBusca("celular");
    expect(porTestId(tree, "cfg-lista-loja").length).toBeGreaterThan(0);
    expect(porTestId(tree, "cfg-lista-conta").length).toBeGreaterThan(0);
    expect(porTestId(tree, "cfg-pe-do-menu").length).toBeGreaterThan(0);
    const t = textoDe(tree);
    expect(t.indexOf("Plano e conta")).toBeLessThan(t.indexOf("Fale com a gente "));
    tree.unmount();
  });

  test("celular: buscar troca a lista pelos resultados", () => {
    const tree = inicioComBusca("celular");
    digitar(tree, "logo");
    expect(porTestId(tree, "cfg-lista-loja")).toHaveLength(0);
    expect(hrefs(tree)).toContain("/configuracoes/loja?foco=logo-da-loja");
    tree.unmount();
  });

  test("consolidado (PR C): o início é 'Escolha a loja', com as lojas e o cartão Plano e conta, sem o aviso de antes", () => {
    mockAuth = { ...mockAuth, consolidatedView: true, availableCompanies: [LUME, OUTLET] };
    const tree = inicioComBusca("largo", contextoBase({ consolidado: true, lojas: 2, empresasDoDono: 2, plano: "negocio" }));
    const t = textoDe(tree);
    expect(t).toContain("Escolha a loja");
    expect(t).toContain("Você está vendo as 2 lojas juntas. Caixa, funções, etiqueta e e-mails são de cada loja: escolha qual ajustar. Plano e conta valem para todas.");
    expect(t).toContain("Ajustar Lume Moda");
    expect(t).toContain("Ajustar Lume Outlet");
    expect(t).toContain("Plano e conta");
    expect(t).not.toContain("Visão consolidada");
    expect(t).not.toContain("Configurações por empresa");
    expect(t).not.toContain("O que está diferente");
    tree.unmount();
  });

  test("consolidado: escolher a loja troca e volta no início", () => {
    mockAuth = { ...mockAuth, consolidatedView: true, availableCompanies: [LUME, OUTLET], switchCompany: jest.fn() };
    const tree = inicioComBusca("largo", contextoBase({ consolidado: true, lojas: 2, empresasDoDono: 2, plano: "negocio" }));
    const botao = tree.root.findAll((n: any) => n.props.testID === "cfg-escolher-" + OUTLET.id && typeof n.props.onPress === "function")[0];
    act(() => { botao.props.onPress(); });
    expect(mockAuth.switchCompany).toHaveBeenCalledWith(OUTLET.id);
    expect(window.sessionStorage.getItem("aura_post_switch_redirect")).toBe("/configuracoes");
    tree.unmount();
  });
});

describe("'/' põe o foco na busca", () => {
  function Sonda({ aoFocar }: { aoFocar: () => void }) { useAtalhoDaBusca(aoFocar); return null; }
  function tecla(alvo: any, key = "/") {
    const e: any = new (window as any).KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
    Object.defineProperty(e, "target", { value: alvo });
    act(() => { document.dispatchEvent(e); });
    return e;
  }
  test("fora de campo de texto foca; dentro de input não", () => {
    const focar = jest.fn();
    const tree = montar(<Sonda aoFocar={focar} />);
    const e = tecla(document.body);
    expect(focar).toHaveBeenCalledTimes(1);
    expect(e.defaultPrevented).toBe(true);
    tecla(document.createElement("input"));
    tecla(document.createElement("textarea"));
    expect(focar).toHaveBeenCalledTimes(1);
    tecla(document.body, "a");
    expect(focar).toHaveBeenCalledTimes(1);
    act(() => { tree.unmount(); });
    tecla(document.body);
    expect(focar).toHaveBeenCalledTimes(1);
  });
});

describe("rotas", () => {
  test("[grupo]: grupo desconhecido volta para /configuracoes", () => {
    mockParams = { grupo: "nao-existe" };
    const { CascaProvider } = require("@/components/screens/configuracoes/casca/cascaContext");
    const valor = { ctx: mockCtx, empresasDoDono: [], largura: 1300, modo: "largo", nomeDaLoja: "Lume Moda", rotaAtual: "/configuracoes" };
    const tree = montar(<CascaProvider valor={valor}><GrupoDeConfiguracoes /></CascaProvider>);
    expect(mockReplace).toHaveBeenCalledWith("/configuracoes");
    tree.unmount();
  });

  test("[grupo]: grupo visível mostra a página do grupo", () => {
    mockParams = { grupo: "funcoes" };
    const { CascaProvider } = require("@/components/screens/configuracoes/casca/cascaContext");
    const valor = { ctx: mockCtx, empresasDoDono: [], largura: 1300, modo: "largo", nomeDaLoja: "Lume Moda", rotaAtual: "/configuracoes/funcoes" };
    const tree = montar(<CascaProvider valor={valor}><GrupoDeConfiguracoes /></CascaProvider>);
    expect(mockReplace).not.toHaveBeenCalled();
    expect(porTestId(tree, "conteudo-funcoes")).toHaveLength(1);
    expect(textoDe(tree)).toContain("Funções da loja");
    expect(textoDe(tree)).toContain("Vale para Lume Moda");
    tree.unmount();
  });

  test("[grupo]: sem acesso espera um instante e então volta para /configuracoes", () => {
    jest.useFakeTimers();
    try {
      mockParams = { grupo: "equipe" };
      const { CascaProvider } = require("@/components/screens/configuracoes/casca/cascaContext");
      const ctx = contextoBase({ plano: "essencial", equipe: false });
      const valor = { ctx, empresasDoDono: [], largura: 1300, modo: "largo", nomeDaLoja: "Lume Moda", rotaAtual: "/configuracoes/equipe" };
      const tree = montar(<CascaProvider valor={valor}><GrupoDeConfiguracoes /></CascaProvider>);
      expect(porTestId(tree, "conteudo-equipe")).toHaveLength(0);
      expect(mockReplace).not.toHaveBeenCalled();
      act(() => { jest.advanceTimersByTime(1600); });
      expect(mockReplace).toHaveBeenCalledWith("/configuracoes");
      tree.unmount();
    } finally { jest.useRealTimers(); }
  });

  test("[grupo]: o acesso que chega depois cancela a saída (equipe liberada pela cobrança)", () => {
    jest.useFakeTimers();
    try {
      mockParams = { grupo: "equipe" };
      const { CascaProvider } = require("@/components/screens/configuracoes/casca/cascaContext");
      const mk = (equipe: boolean) => ({ ctx: contextoBase({ plano: "essencial", equipe }), empresasDoDono: [], largura: 1300, modo: "largo", nomeDaLoja: "Lume Moda", rotaAtual: "/configuracoes/equipe" });
      const tree = montar(<CascaProvider valor={mk(false)}><GrupoDeConfiguracoes /></CascaProvider>);
      act(() => { jest.advanceTimersByTime(800); });
      act(() => { tree.update(<CascaProvider valor={mk(true)}><GrupoDeConfiguracoes /></CascaProvider>); });
      act(() => { jest.advanceTimersByTime(2000); });
      expect(mockReplace).not.toHaveBeenCalled();
      expect(porTestId(tree, "conteudo-equipe")).toHaveLength(1);
      tree.unmount();
    } finally { jest.useRealTimers(); }
  });

  test("índice: ?foco=emails&empresa=e1 manda para o grupo, preservando o parâmetro", () => {
    mockParams = { foco: "emails", empresa: "e1" };
    const tree = montar(<InicioDeConfiguracoes />);
    expect(mockReplace).toHaveBeenCalledWith("/configuracoes/avisos?foco=emails&empresa=e1");
    expect(tree.toJSON()).toBeNull();
    tree.unmount();
  });

  test("índice: ?foco=indicacao → conta; ?foco=desenho-etiqueta → impressao", () => {
    mockParams = { foco: "indicacao" };
    let tree = montar(<InicioDeConfiguracoes />);
    expect(mockReplace).toHaveBeenLastCalledWith("/configuracoes/conta?foco=indicacao");
    tree.unmount();
    mockParams = { foco: "desenho-etiqueta" };
    tree = montar(<InicioDeConfiguracoes />);
    expect(mockReplace).toHaveBeenLastCalledWith("/configuracoes/impressao?foco=desenho-etiqueta");
    tree.unmount();
  });
});
