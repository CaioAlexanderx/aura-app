// ============================================================
// Configurações em grupos (PR A, 29/11/2026): o conteúdo de cada grupo.
//
// Os componentes de HOJE entram nos grupos sem mudança. Aqui se trava onde cada
// um mora (contrato, seção 3), que só há um PdvSettingsCard por página, que o
// botão Salvar existe SÓ em Sua loja, a regra de Equipe e de E-mails, e o que o
// consolidado mostra.
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";

jest.mock("expo-font", () => ({ useFonts: () => [true], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
const mockPush = jest.fn();
jest.mock("expo-router", () => ({ router: { push: (...a: any[]) => mockPush(...a) }, useRouter: () => ({ push: (...a: any[]) => mockPush(...a) }) }));
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() } }));

let mockAuth: any = {};
jest.mock("@/stores/auth", () => {
  const useAuthStore: any = (sel?: any) => (typeof sel === "function" ? sel(mockAuth) : mockAuth);
  useAuthStore.getState = () => mockAuth;
  return { useAuthStore };
});

const marca = (nome: string) => (props: any) => require("react").createElement("View", { testID: "marca-" + nome, "data-props": JSON.stringify(props || {}) });
jest.mock("@/components/MembersSection", () => ({ MembersSection: marca("membros") }));
jest.mock("@/components/ReferralCard", () => ({ ReferralCard: marca("indicacao") }));
jest.mock("@/components/ThemeSwitchCard", () => ({ ThemeSwitchCard: marca("tema") }));
jest.mock("@/components/screens/configuracoes/ProfileHero", () => ({ ProfileHero: marca("hero") }));
jest.mock("@/components/screens/configuracoes/CnpjSection", () => ({ CnpjSection: marca("cnpj") }));
// PR B: o PdvSettingsCard foi dividido em blocos que leem o estado único da casca.
const bloco = (nome: string) => () => require("react").createElement("View", { testID: "marca-bloco", "data-bloco": nome });
jest.mock("@/components/screens/configuracoes/casca/pdv", () => ({
  usePdvDaCasca: () => ({ display: {}, invalidate: jest.fn(), isLoading: false, salvar: jest.fn(), saving: false }),
  PdvSettingsProvider: ({ children }: any) => children,
}));
jest.mock("@/components/screens/configuracoes/casca/caixa", () => ({
  BlocoEmTodaVenda: bloco("venda"), BlocoNoFechamento: bloco("fechamento"), BlocoRestaurante: bloco("restaurante"),
  BlocoTurno: bloco("turno"), BlocoCartao: bloco("cartao"), BlocoCupons: bloco("cupons"),
}));
jest.mock("@/components/screens/configuracoes/casca/funcoes", () => ({ FuncoesDaLoja: bloco("funcoes") }));
jest.mock("@/components/screens/configuracoes/casca/impressao", () => ({ BlocoCupom: bloco("cupom"), BlocoDesenhoEtiqueta: bloco("etiqueta") }));
jest.mock("@/components/screens/configuracoes/FrenteDaLoja", () => ({ FrenteDaLoja: marca("frente"), nomeDaFrente: () => "" }));
jest.mock("@/components/screens/configuracoes/AuraNoCelularCard", () => ({
  AuraNoCelularCard: (p: any) => require("react").createElement("View", { testID: "marca-app", "data-sem-aviso": String(!!p.semAviso) }),
  LinhaDoAviso: marca("linha-do-aviso"),
}));
jest.mock("@/components/screens/blackfriday/AtalhoAssento", () => ({ AtalhoAssento: marca("atalho-assento") }));
jest.mock("@/components/screens/configuracoes/EmailsSection", () => ({ SecaoEmails: marca("emails") }));

let mockProfile: any;
jest.mock("@/components/screens/configuracoes/useConfigProfile", () => ({ useConfigProfile: () => mockProfile }));

import { ConteudoDoGrupo } from "@/components/screens/configuracoes/casca/ConteudoDosGrupos";
import { CascaProvider } from "@/components/screens/configuracoes/casca/cascaContext";
import { contextoBase, type ContextoDeAcesso } from "@/components/screens/configuracoes/casca/contexto";
import { secoesVisiveis } from "@/components/screens/configuracoes/casca/busca";
import type { ChaveGrupo } from "@/components/screens/configuracoes/casca/grupos";

jest.setTimeout(20000);

const LUME = { id: "c1", name: "Lume Moda", trade_name: "Lume Moda", plan: "negocio", is_primary: true, role: "owner" };
const OUTLET = { id: "c2", name: "Lume Outlet", trade_name: "Lume Outlet", plan: "negocio", is_primary: false, role: "owner" };
const OUTRA = { id: "c3", name: "Loja de Terceiros", trade_name: "Loja de Terceiros", plan: "negocio", is_primary: false, role: "member" };

function perfil(extra: any = {}) {
  return {
    companyName: "Lume Moda", address: "Rua das Flores, 10", email: "contato@lume.exemplo", phone: "(11) 99999-0000", cnpj: "", cpf: "", taxRegime: "",
    loading: false, saving: false, savedOk: false, emailError: null, phoneError: null, hasErrors: false, profileFields: [],
    setCompanyName: jest.fn(), setAddress: jest.fn(), setEmail: jest.fn(), setPhone: jest.fn(),
    handleSave: jest.fn(() => Promise.resolve()), onCnpjSaved: jest.fn(), saveLogoUrl: jest.fn(), removeLogoUrl: jest.fn(),
    ...extra,
  };
}

function montar(chave: ChaveGrupo, ctx: ContextoDeAcesso, empresasDoDono: any[] = [LUME]) {
  const valor = { ctx, empresasDoDono, largura: 1300, modo: "largo" as const, nomeDaLoja: "Lume Moda", rotaAtual: "/configuracoes/" + chave };
  let tree!: renderer.ReactTestRenderer;
  act(() => { tree = renderer.create(<CascaProvider valor={valor}><ConteudoDoGrupo chave={chave} /></CascaProvider>); });
  return tree;
}
const idDe = (n: any) => (n.props.testID || n.props["data-testid"]) as string;
const ids = (t: renderer.ReactTestRenderer) => t.root.findAll((n) => typeof n.type === "string" && !!idDe(n)).map(idDe);
const texto = (t: renderer.ReactTestRenderer) => JSON.stringify(t.toJSON());
const marcas = (t: renderer.ReactTestRenderer, nome: string) => t.root.findAll((n) => typeof n.type === "string" && idDe(n) === "marca-" + nome);
const blocosDoPdv = (t: renderer.ReactTestRenderer) => marcas(t, "bloco").map((n) => (n.props as any)["data-bloco"]);

// Texto de um nó do renderer (sem serializar props, que têm referência circular).
function textoDoNo(n: any): string {
  return (n.children || []).map((c: any) => (typeof c === "string" ? c : textoDoNo(c))).join(" ");
}
// Aperta o primeiro Pressable cujo texto tem o rótulo.
function apertar(tree: renderer.ReactTestRenderer, rotulo: string) {
  const alvo = tree.root.findAll((n) => typeof (n.props as any).onPress === "function" && textoDoNo(n).indexOf(rotulo) >= 0)[0];
  expect(alvo).toBeTruthy();
  act(() => { alvo.props.onPress(); });
}

const NEGOCIO = () => contextoBase({ plano: "negocio", equipe: true, lojas: 2, dono: true });

beforeEach(() => {
  jest.clearAllMocks();
  mockProfile = perfil();
  mockAuth = {
    company: LUME, availableCompanies: [LUME, OUTLET], consolidatedView: false, isStaff: false, isDemo: false,
    switchCompany: jest.fn(), user: { name: "Marina Souza", email: "marina@lume.exemplo" },
  };
  try { window.sessionStorage.clear(); } catch { /* ok */ }
});

describe("Sua loja", () => {
  test("logo, nome, endereço, contato, CNPJ e a frente, nos blocos do índice", () => {
    const tree = montar("loja", NEGOCIO());
    const t = texto(tree);
    expect(marcas(tree, "hero")).toHaveLength(1);
    expect(marcas(tree, "cnpj")).toHaveLength(1);
    expect(t).toContain("Nome da empresa");
    expect(t).toContain("Endereço");
    expect(t).toContain("E-mail da empresa");
    expect(t).toContain("Telefone");
    ["logo", "contato", "documento", "frente"].forEach((id) => expect(ids(tree)).toContain("cfg-bloco-" + id));
    tree.unmount();
  });

  test("a frente é só a FrenteDaLoja, com o estado único da casca (nenhum bloco de pdv_settings em Sua loja)", () => {
    const tree = montar("loja", NEGOCIO());
    expect(marcas(tree, "frente")).toHaveLength(1);
    expect(blocosDoPdv(tree)).toEqual([]);
    tree.unmount();
  });

  test("o botão Salvar alterações existe aqui e chama o handleSave de hoje", () => {
    const tree = montar("loja", NEGOCIO());
    expect(texto(tree)).toContain("Salvar alterações");
    const botao = tree.root.findAll((n) => (n.props as any).testID === "cfg-salvar" && typeof (n.props as any).onPress === "function")[0];
    act(() => { botao.props.onPress(); });
    expect(mockProfile.handleSave).toHaveBeenCalledTimes(1);
    tree.unmount();
  });

  test("com erro de validação o botão avisa e fica desligado", () => {
    mockProfile = perfil({ hasErrors: true, emailError: "Formato inválido" });
    const tree = montar("loja", NEGOCIO());
    const t = texto(tree);
    expect(t).toContain("Corrija os campos marcados antes de salvar.");
    expect(t).toContain("Corrija os erros acima");
    const botao = tree.root.findAll((n) => (n.props as any).testID === "cfg-salvar" && "disabled" in (n.props as any))[0];
    expect((botao.props as any).disabled).toBe(true);
    tree.unmount();
  });

  test("carregando o perfil: só o aviso, sem os blocos", () => {
    mockProfile = perfil({ loading: true });
    const tree = montar("loja", NEGOCIO());
    expect(texto(tree)).toContain("Carregando perfil...");
    expect(ids(tree)).not.toContain("cfg-bloco-logo");
    tree.unmount();
  });

  test("consolidado: o aviso de escolher a empresa de hoje, sem campos nem Salvar", () => {
    mockAuth = { ...mockAuth, consolidatedView: true };
    const tree = montar("loja", contextoBase({ consolidado: true, lojas: 2, plano: "negocio" }));
    const t = texto(tree);
    expect(t).toContain("Configurações por empresa");
    expect(t).toContain("Lume Outlet");
    expect(t).not.toContain("Salvar alterações");
    expect(marcas(tree, "hero")).toHaveLength(0);
    tree.unmount();
  });

  test("consolidado: escolher a empresa troca e volta no grupo (sessionStorage)", () => {
    mockAuth = { ...mockAuth, consolidatedView: true };
    const tree = montar("loja", contextoBase({ consolidado: true, lojas: 2, plano: "negocio" }));
    apertar(tree, "Lume Outlet");
    expect(mockAuth.switchCompany).toHaveBeenCalledWith("c2");
    expect(window.sessionStorage.getItem("aura_post_switch_redirect")).toBe("/configuracoes/loja");
    tree.unmount();
  });
});

describe("os blocos de pdv_settings de cada grupo (PR B)", () => {
  test.each([
    ["caixa", ["venda", "fechamento", "restaurante", "turno", "cartao", "cupons"]],
    ["funcoes", ["funcoes"]],
    ["impressao", ["cupom", "etiqueta"]],
  ] as Array<[ChaveGrupo, string[]]>)("%s", (chave, esperado) => {
    const tree = montar(chave, NEGOCIO());
    expect(blocosDoPdv(tree)).toEqual(esperado);
    tree.unmount();
  });

  test("nenhum botão Salvar fora de Sua loja", () => {
    (["caixa", "funcoes", "impressao", "equipe", "avisos", "conta"] as ChaveGrupo[]).forEach((g) => {
      const tree = montar(g, NEGOCIO(), [LUME]);
      expect(texto(tree)).not.toContain("Salvar alterações");
      tree.unmount();
    });
  });
});

describe("Equipe", () => {
  test("com capacidade de equipe mostra a MembersSection", () => {
    const tree = montar("equipe", NEGOCIO());
    expect(marcas(tree, "membros")).toHaveLength(1);
    expect(ids(tree)).toContain("cfg-bloco-equipe");
    tree.unmount();
  });
  test("sem capacidade (Essencial sem lugar extra), nada", () => {
    const tree = montar("equipe", contextoBase({ plano: "essencial", equipe: false }));
    expect(marcas(tree, "membros")).toHaveLength(0);
    tree.unmount();
  });
});

describe("E-mails e avisos", () => {
  test("dono: a SecaoEmails (que decide o resto) e, sem app instalado, nada de avisos no celular", () => {
    const tree = montar("avisos", NEGOCIO());
    expect(marcas(tree, "emails")).toHaveLength(1);
    expect(marcas(tree, "linha-do-aviso")).toHaveLength(0);
    expect(ids(tree)).toContain("cfg-bloco-destinos");
    expect(ids(tree)).not.toContain("cfg-bloco-celular");
    tree.unmount();
  });

  test("app instalado com suporte: 'Avisos no celular' ganha o bloco", () => {
    const tree = montar("avisos", { ...NEGOCIO(), avisoNoCelular: true });
    expect(marcas(tree, "linha-do-aviso")).toHaveLength(1);
    expect(texto(tree)).toContain("Avisos no celular");
    expect(ids(tree)).toContain("cfg-bloco-celular");
    tree.unmount();
  });

  test("funcionário (não dono) com o app instalado: só os avisos no celular", () => {
    const tree = montar("avisos", { ...NEGOCIO(), dono: false, avisoNoCelular: true });
    expect(marcas(tree, "emails")).toHaveLength(0);
    expect(marcas(tree, "linha-do-aviso")).toHaveLength(1);
    tree.unmount();
  });

  test("consolidado: o aviso 'E-mails por empresa' lista só as lojas de que a pessoa é dona", () => {
    mockAuth = { ...mockAuth, consolidatedView: true, availableCompanies: [LUME, OUTLET, OUTRA] };
    const tree = montar("avisos", contextoBase({ consolidado: true, empresasDoDono: 2, lojas: 3 }), [LUME, OUTLET]);
    expect(ids(tree)).toContain("emails-consolidado");
    const t = texto(tree);
    expect(t).toContain("E-mails por empresa");
    expect(t).toContain("Lume Outlet");
    expect(t).not.toContain("Loja de Terceiros");
    expect(marcas(tree, "emails")).toHaveLength(0);
    tree.unmount();
  });

  test("consolidado: escolher a empresa volta direto na seção E-mails", () => {
    mockAuth = { ...mockAuth, consolidatedView: true, availableCompanies: [LUME, OUTLET] };
    const tree = montar("avisos", contextoBase({ consolidado: true, empresasDoDono: 2, lojas: 2 }), [LUME, OUTLET]);
    apertar(tree, "Lume Outlet");
    expect(mockAuth.switchCompany).toHaveBeenCalledWith("c2");
    expect(window.sessionStorage.getItem("aura_post_switch_redirect")).toBe("/configuracoes?foco=emails");
    tree.unmount();
  });
});

describe("Plano e conta", () => {
  test("plano + Ver planos, Indique e ganhe, Minhas empresas, Minha conta, Aplicativo sem os avisos e o tema", () => {
    const tree = montar("conta", NEGOCIO());
    const t = texto(tree);
    expect(t).toContain("Negócio");
    expect(t).toContain("Ver planos");
    expect(marcas(tree, "indicacao")).toHaveLength(1);
    expect(t).toContain("Minhas empresas");
    expect(t).toContain("Marina Souza");
    expect(t).toContain("marina@lume.exemplo");
    expect(marcas(tree, "tema")).toHaveLength(1);
    const app = marcas(tree, "app");
    expect(app).toHaveLength(1);
    expect((app[0].props as any)["data-sem-aviso"]).toBe("true");
    expect(marcas(tree, "atalho-assento")).toHaveLength(1);
    tree.unmount();
  });

  test("Ver planos leva a /(tabs)/planos e Minhas empresas a /empresas", () => {
    const tree = montar("conta", NEGOCIO());
    const toca = (rotulo: string) => apertar(tree, rotulo);
    toca("Ver planos");
    expect(mockPush).toHaveBeenLastCalledWith("/(tabs)/planos");
    toca("Minhas empresas");
    expect(mockPush).toHaveBeenLastCalledWith("/empresas");
    tree.unmount();
  });

  test("as 5 seções do índice existem como blocos", () => {
    const ctx = NEGOCIO();
    const tree = montar("conta", ctx);
    secoesVisiveis("conta", ctx).forEach((s) => expect(ids(tree)).toContain("cfg-bloco-" + s.id));
    tree.unmount();
  });

  test("consolidado: Plano e conta abre normal, sem o atalho do assento (é da empresa que paga)", () => {
    mockAuth = { ...mockAuth, consolidatedView: true };
    const tree = montar("conta", contextoBase({ consolidado: true, lojas: 2, plano: "negocio" }));
    expect(texto(tree)).toContain("Ver planos");
    expect(marcas(tree, "atalho-assento")).toHaveLength(0);
    expect(marcas(tree, "indicacao")).toHaveLength(1);
    tree.unmount();
  });
});
