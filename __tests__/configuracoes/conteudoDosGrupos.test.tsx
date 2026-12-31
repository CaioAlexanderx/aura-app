// ============================================================
// Configurações em grupos: o conteúdo de cada grupo (PR A, depois PR C, 29/11/2026).
//
// Trava onde cada ajuste mora (contrato, seção 3), que Sua loja não tem mais botão Salvar
// (cada campo salva sozinho), a regra de Equipe e de E-mails, Plano e conta no desenho novo e o
// que o consolidado mostra: "Escolha a loja" no lugar dos ajustes da loja, voltando no grupo pedido.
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
jest.mock("@/components/screens/configuracoes/CnpjSection", () => ({ CnpjSection: marca("cnpj") }));
// PR B: o PdvSettingsCard foi dividido em blocos que leem o estado único da casca.
const bloco = (nome: string) => () => require("react").createElement("View", { testID: "marca-bloco", "data-bloco": nome });
jest.mock("@/components/screens/configuracoes/casca/pdv", () => ({
  usePdvDaCasca: () => ({ display: {}, invalidate: jest.fn(), isLoading: false, salvar: jest.fn(), salvarDetalhado: jest.fn(), saving: false }),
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
  AuraNoCelularCard: (p: any) => require("react").createElement("View", { testID: "marca-app", "data-sem-aviso": String(!!p.semAviso), "data-visual": String(p.visual || "") }),
  LinhaDoAviso: marca("linha-do-aviso"),
}));
jest.mock("@/components/screens/blackfriday/AtalhoAssento", () => ({ AtalhoAssento: marca("atalho-assento") }));
jest.mock("@/components/screens/configuracoes/EmailsSection", () => ({ SecaoEmails: marca("emails") }));
// 07/12/2026: Conexões com IA lê a lista do backend; aqui, vazia (o bloco tem teste próprio).
const mockListarConexoes = jest.fn(() => Promise.resolve([]));
jest.mock("@/services/conexoesIaApi", () => ({ conexoesIaApi: { listar: () => mockListarConexoes(), desconectar: jest.fn() } }));
// 08/12/2026: a mensalidade em aberto lê o backend (tem teste próprio); aqui só onde monta.
jest.mock("@/components/screens/configuracoes/casca/mensalidade", () => ({ BlocoMensalidadeEmAberto: marca("mensalidade") }));
// 30/12/2026: os marcos da loja leem o backend (marcosDaLoja.test.tsx); aqui só onde montam.
jest.mock("@/components/marcos/ChaveDosMarcos", () => ({ BlocoMarcos: marca("marcos") }));
// 30/12/2026 (6.2): o bloco "Indique e ganhe" pergunta ao backend se a tela de Indicação está ligada (indicacaoTela.test.tsx); aqui, desligada: o cartão de sempre.
jest.mock("@/hooks/useIndicacao", () => ({ useIndicacao: () => ({ data: null }) }));

let mockProfile: any;
jest.mock("@/components/screens/configuracoes/useConfigProfile", () => ({ useConfigProfile: () => mockProfile }));

import { ConteudoDoGrupo } from "@/components/screens/configuracoes/casca/ConteudoDosGrupos";
import { CascaProvider } from "@/components/screens/configuracoes/casca/cascaContext";
import { contextoBase, type ContextoDeAcesso } from "@/components/screens/configuracoes/casca/contexto";
import { secoesVisiveis } from "@/components/screens/configuracoes/casca/busca";
import type { ChaveGrupo } from "@/components/screens/configuracoes/casca/grupos";
import { useThemeStore } from "@/constants/colors";
import { AURA_WHATSAPP } from "@/components/screens/configuracoes/shared";

jest.setTimeout(20000);

const LUME = { id: "c1", name: "Lume Moda", trade_name: "Lume Moda", plan: "negocio", is_primary: true, role: "owner", cnpj: "12345678000190" };
const OUTLET = { id: "c2", name: "Lume Outlet", trade_name: "Lume Outlet", plan: "negocio", is_primary: false, role: "owner", cnpj: "" };
const OUTRA = { id: "c3", name: "Loja de Terceiros", trade_name: "Loja de Terceiros", plan: "negocio", is_primary: false, role: "member" };

function perfil(extra: any = {}) {
  return {
    companyName: "Lume Moda", address: "Rua das Flores, 10", email: "contato@lume.exemplo", phone: "(11) 99999-0000", cnpj: "", cpf: "", taxRegime: "", legalName: "",
    loading: false,
    salvarCampo: jest.fn(() => Promise.resolve({ ok: true })), novaSessaoDeEdicaoDoNome: jest.fn(),
    onCnpjSaved: jest.fn(), saveLogoUrl: jest.fn(), removeLogoUrl: jest.fn(),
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
const campo = (t: renderer.ReactTestRenderer, id: string) => t.root.findAll((n) => (n.props as any).testID === id && typeof (n.props as any).onChangeText === "function")[0];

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
    companyLogo: "", setCompanyLogo: jest.fn(), token: "t",
  };
  try { window.sessionStorage.clear(); } catch { /* ok */ }
});

describe("Sua loja", () => {
  test("logo e nome, endereço e contato, documento e a frente, nos blocos do índice", () => {
    const tree = montar("loja", NEGOCIO());
    const t = texto(tree);
    expect(t).toContain("Nome da loja");
    expect(t).toContain("Endereço");
    expect(t).toContain("E-mail da loja");
    expect(t).toContain("Telefone");
    expect(t).toMatch(/(Trocar|Enviar) a logo/);
    ["logo", "contato", "documento", "frente"].forEach((id) => expect(ids(tree)).toContain("cfg-bloco-" + id));
    tree.unmount();
  });

  test("a frente é só a FrenteDaLoja no desenho novo, com o estado único da casca (nenhum bloco de pdv_settings em Sua loja)", () => {
    const tree = montar("loja", NEGOCIO());
    const frente = marcas(tree, "frente");
    expect(frente).toHaveLength(1);
    expect(JSON.parse((frente[0].props as any)["data-props"]).novo).toBe(true);
    expect(blocosDoPdv(tree)).toEqual([]);
    tree.unmount();
  });

  test("sem botão Salvar, sem erro de 'Corrija os campos' e sem a barra de % completo", () => {
    mockProfile = perfil({ email: "isso-nao-e-email" });
    const tree = montar("loja", NEGOCIO());
    const t = texto(tree);
    expect(t).not.toContain("Salvar alterações");
    expect(t).not.toContain("Corrija os");
    expect(t).not.toContain("Faltam:");
    expect(ids(tree)).not.toContain("cfg-salvar");
    tree.unmount();
  });

  test("digitar o nome e esperar 1 s grava só o nome, sozinho", async () => {
    jest.useFakeTimers();
    try {
      const tree = montar("loja", NEGOCIO());
      act(() => { campo(tree, "campo-nome-da-loja").props.onChangeText("Lume Moda Centro"); });
      expect(mockProfile.salvarCampo).not.toHaveBeenCalled();
      await act(async () => { jest.advanceTimersByTime(1000); await Promise.resolve(); });
      expect(mockProfile.salvarCampo).toHaveBeenCalledTimes(1);
      expect(mockProfile.salvarCampo).toHaveBeenCalledWith("trade_name", "Lume Moda Centro");
      tree.unmount();
    } finally { jest.useRealTimers(); }
  });

  test("telefone com máscara: digitar vira (11) 98888-7777 e grava ao sair do campo", async () => {
    const tree = montar("loja", NEGOCIO());
    act(() => { campo(tree, "campo-telefone-da-loja").props.onChangeText("11988887777"); });
    await act(async () => { campo(tree, "campo-telefone-da-loja").props.onBlur(); await Promise.resolve(); });
    expect(mockProfile.salvarCampo).toHaveBeenCalledWith("phone", "(11) 98888-7777");
    tree.unmount();
  });

  test("loja sem e-mail: campo vazio e o e-mail de acesso num toque; com e-mail, sem atalho", async () => {
    mockProfile = perfil({ email: "" });
    const tree = montar("loja", NEGOCIO());
    expect(campo(tree, "campo-email-da-loja").props.value).toBe("");
    expect(texto(tree)).toContain("Usar marina@lume.exemplo (o seu e-mail de acesso)");
    await act(async () => { tree.root.findAll((n: any) => n.props && n.props.testID === "loja-usar-email-de-acesso" && typeof n.props.onPress === "function")[0].props.onPress(); await Promise.resolve(); });
    expect(mockProfile.salvarCampo).toHaveBeenCalledWith("email", "marina@lume.exemplo");
    tree.unmount();
    mockProfile = perfil();
    const outra = montar("loja", NEGOCIO());
    expect(texto(outra)).not.toContain("o seu e-mail de acesso)");
    outra.unmount();
  });

  test("e-mail inválido não grava: o erro fica no campo e o valor salvo continua o anterior", async () => {
    const tree = montar("loja", NEGOCIO());
    act(() => { campo(tree, "campo-email-da-loja").props.onChangeText("sem-arroba"); });
    await act(async () => { campo(tree, "campo-email-da-loja").props.onBlur(); await Promise.resolve(); });
    expect(mockProfile.salvarCampo).not.toHaveBeenCalled();
    expect(texto(tree)).toContain("Confira o e-mail.");
    tree.unmount();
  });

  test("Documento com CNPJ: os dados em caixas tracejadas e o 'Falar com a gente' para o WhatsApp", () => {
    mockProfile = perfil({ cnpj: "12345678000190", taxRegime: "simples_nacional", legalName: "Lume Moda Ltda" });
    const tree = montar("loja", NEGOCIO());
    const t = texto(tree);
    expect(t).toContain("12.345.678/0001-90");
    expect(t).toContain("Lume Moda Ltda");
    expect(t).toContain("Simples Nacional");
    expect(t).toContain("Para mudar o CNPJ ou o regime, fale com a gente.");
    const link = tree.root.findAll((n) => n.type === "a" && (n.props as any).href === AURA_WHATSAPP);
    expect(link.length).toBeGreaterThan(0);
    expect(marcas(tree, "cnpj")).toHaveLength(0);
    tree.unmount();
  });

  test("Documento: a razão social só aparece se veio no perfil", () => {
    mockProfile = perfil({ cnpj: "12345678000190", taxRegime: "mei", legalName: "" });
    const tree = montar("loja", NEGOCIO());
    expect(ids(tree)).not.toContain("documento-razao");
    expect(texto(tree)).not.toContain("Razão social");
    tree.unmount();
  });

  test("Documento sem CNPJ: o fluxo de hoje (busca na Receita e botão), dentro do bloco", () => {
    mockProfile = perfil({ cnpj: "", cpf: "12345678901" });
    const tree = montar("loja", NEGOCIO());
    const c = marcas(tree, "cnpj");
    expect(c).toHaveLength(1);
    const p = JSON.parse((c[0].props as any)["data-props"]);
    expect(p.novo).toBe(true);
    expect(p.cpf).toBe("12345678901");
    tree.unmount();
  });

  test("carregando o perfil: só o aviso, sem os blocos", () => {
    mockProfile = perfil({ loading: true });
    const tree = montar("loja", NEGOCIO());
    expect(texto(tree)).toContain("Carregando perfil...");
    expect(ids(tree)).not.toContain("cfg-bloco-logo");
    tree.unmount();
  });

  test("celular: 'Tudo aqui salva sozinho.' no pé", () => {
    const valor = { ctx: NEGOCIO(), empresasDoDono: [LUME], largura: 390, modo: "celular" as const, nomeDaLoja: "Lume Moda", rotaAtual: "/configuracoes/loja" };
    let tree!: renderer.ReactTestRenderer;
    act(() => { tree = renderer.create(<CascaProvider valor={valor}><ConteudoDoGrupo chave="loja" /></CascaProvider>); });
    expect(texto(tree)).toContain("Tudo aqui salva sozinho.");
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

  test("nenhum botão Salvar em nenhum grupo", () => {
    (["loja", "caixa", "funcoes", "impressao", "equipe", "avisos", "conta"] as ChaveGrupo[]).forEach((g) => {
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
    expect(ids(tree)).not.toContain("cfg-bloco-celular");
    tree.unmount();
  });

  test("app instalado com suporte: 'Avisos no celular' ganha o bloco, com a linha no desenho novo", () => {
    const tree = montar("avisos", { ...NEGOCIO(), avisoNoCelular: true });
    const linha = marcas(tree, "linha-do-aviso");
    expect(linha).toHaveLength(1);
    expect(JSON.parse((linha[0].props as any)["data-props"]).visual).toBe("novo");
    expect(texto(tree)).toContain("Avisos no celular");
    expect(texto(tree)).toContain("Vale para este aparelho");
    expect(ids(tree)).toContain("cfg-bloco-celular");
    tree.unmount();
  });

  test("funcionário (não dono) com o app instalado: só os avisos no celular", () => {
    const tree = montar("avisos", { ...NEGOCIO(), dono: false, avisoNoCelular: true });
    expect(marcas(tree, "emails")).toHaveLength(0);
    expect(marcas(tree, "linha-do-aviso")).toHaveLength(1);
    tree.unmount();
  });

  test("consolidado: 'Escolha a loja' lista só as lojas de que a pessoa é dona", () => {
    mockAuth = { ...mockAuth, consolidatedView: true, availableCompanies: [LUME, OUTLET, OUTRA] };
    const tree = montar("avisos", contextoBase({ consolidado: true, empresasDoDono: 2, lojas: 3 }), [LUME, OUTLET]);
    expect(ids(tree)).toContain("emails-consolidado");
    const t = texto(tree);
    expect(t).toContain("Escolha a loja");
    expect(t).toContain("Ajustar Lume Outlet");
    expect(t).not.toContain("Loja de Terceiros");
    expect(t).not.toContain("E-mails por empresa");
    expect(marcas(tree, "emails")).toHaveLength(0);
    tree.unmount();
  });

  test("consolidado: escolher a loja volta direto na seção E-mails", () => {
    mockAuth = { ...mockAuth, consolidatedView: true, availableCompanies: [LUME, OUTLET] };
    const tree = montar("avisos", contextoBase({ consolidado: true, empresasDoDono: 2, lojas: 2 }), [LUME, OUTLET]);
    apertar(tree, "Ajustar Lume Outlet");
    expect(mockAuth.switchCompany).toHaveBeenCalledWith("c2");
    expect(window.sessionStorage.getItem("aura_post_switch_redirect")).toBe("/configuracoes?foco=emails");
    tree.unmount();
  });

  test("consolidado sem loja de que seja dona, mas com o app instalado: só os avisos no celular", () => {
    mockAuth = { ...mockAuth, consolidatedView: true, availableCompanies: [OUTRA] };
    const tree = montar("avisos", contextoBase({ consolidado: true, empresasDoDono: 0, lojas: 1, avisoNoCelular: true }), []);
    expect(ids(tree)).not.toContain("emails-consolidado");
    expect(marcas(tree, "linha-do-aviso")).toHaveLength(1);
    tree.unmount();
  });
});

describe("Consolidado: 'Escolha a loja' em todo grupo da loja", () => {
  test.each(["loja", "caixa", "funcoes", "impressao", "equipe"] as ChaveGrupo[])("%s: o texto, os cartões e o Plano e conta; sem campos nem blocos", (chave) => {
    mockAuth = { ...mockAuth, consolidatedView: true };
    const tree = montar(chave, contextoBase({ consolidado: true, lojas: 2, plano: "negocio" }));
    const t = texto(tree);
    expect(t).toContain("Escolha a loja");
    expect(t).toContain("Você está vendo as 2 lojas juntas.");
    expect(t).toContain("Ajustar Lume Moda");
    expect(t).toContain("Ajustar Lume Outlet");
    expect(t).toContain("Plano e conta");
    expect(t).not.toContain("Configurações por empresa");
    expect(t).not.toContain("O que está diferente");
    expect(blocosDoPdv(tree)).toEqual([]);
    expect(marcas(tree, "membros")).toHaveLength(0);
    tree.unmount();
  });

  test.each([["loja", "/configuracoes/loja"], ["caixa", "/configuracoes/caixa"], ["impressao", "/configuracoes/impressao"]] as Array<[ChaveGrupo, string]>)(
    "%s: escolher a loja troca e volta no grupo pedido", (chave, rota) => {
      mockAuth = { ...mockAuth, consolidatedView: true };
      const tree = montar(chave, contextoBase({ consolidado: true, lojas: 2, plano: "negocio" }));
      apertar(tree, "Ajustar Lume Outlet");
      expect(mockAuth.switchCompany).toHaveBeenCalledWith("c2");
      expect(window.sessionStorage.getItem("aura_post_switch_redirect")).toBe(rota);
      tree.unmount();
    },
  );

  test("cada cartão diz se a loja é a principal e o CNPJ, quando veio", () => {
    mockAuth = { ...mockAuth, consolidatedView: true };
    const tree = montar("loja", contextoBase({ consolidado: true, lojas: 2, plano: "negocio" }));
    expect(texto(tree)).toContain("Principal · 12.345.678/0001-90");
    tree.unmount();
  });
});

describe("Plano e conta", () => {
  test("plano (sem preço) + Ver planos, Indique e ganhe, Minhas lojas, Seu acesso e Este aparelho", () => {
    const tree = montar("conta", NEGOCIO());
    const t = texto(tree);
    expect(t).toContain("Negócio");
    expect(t).not.toContain("R$");
    expect(t).toContain("Ver planos");
    expect(t).toContain("Vale para você");
    expect(t).toContain("Vale para este aparelho");
    const ind = marcas(tree, "indicacao");
    expect(ind).toHaveLength(1);
    expect(JSON.parse((ind[0].props as any)["data-props"]).novo).toBe(true);
    expect(t).toContain("Minhas lojas");
    expect(t).toContain("Conexões com IA");
    expect(mockListarConexoes).toHaveBeenCalled();
    expect(t).toContain("Marina Souza");
    expect(t).toContain("marina@lume.exemplo");
    const app = marcas(tree, "app");
    expect(app).toHaveLength(1);
    expect((app[0].props as any)["data-sem-aviso"]).toBe("true");
    expect((app[0].props as any)["data-visual"]).toBe("novo");
    expect(marcas(tree, "atalho-assento")).toHaveLength(1);
    tree.unmount();
  });

  test("mensalidade em aberto no topo: só o dono, fora do consolidado", () => {
    let tree = montar("conta", NEGOCIO());
    expect(marcas(tree, "mensalidade")).toHaveLength(1);
    expect(ids(tree).indexOf("marca-mensalidade")).toBeLessThan(ids(tree).indexOf("cfg-bloco-plano"));
    tree.unmount();
    tree = montar("conta", { ...NEGOCIO(), dono: false });
    expect(marcas(tree, "mensalidade")).toHaveLength(0);
    tree.unmount();
    tree = montar("conta", contextoBase({ consolidado: true, lojas: 2, plano: "negocio" }));
    expect(marcas(tree, "mensalidade")).toHaveLength(0);
    tree.unmount();
  });

  test("Ver planos leva a /(tabs)/planos; Adicionar uma loja e Gerenciar, a /empresas", () => {
    const tree = montar("conta", NEGOCIO());
    apertar(tree, "Ver planos");
    expect(mockPush).toHaveBeenLastCalledWith("/(tabs)/planos");
    apertar(tree, "Adicionar uma loja");
    expect(mockPush).toHaveBeenLastCalledWith("/empresas");
    apertar(tree, "Gerenciar");
    expect(mockPush).toHaveBeenLastCalledWith("/empresas");
    tree.unmount();
  });

  test("Minhas lojas: logo ou iniciais, nome, 'Principal · CNPJ', 'Você está nela' e 'Entrar nesta loja'", () => {
    const tree = montar("conta", NEGOCIO());
    const t = texto(tree);
    expect(t).toContain("Principal · 12.345.678/0001-90");
    expect(t).toContain("Você está nela");
    expect(t).toContain("Entrar nesta loja");
    expect(t).toContain("LM");
    expect(t).toContain("LO");
    tree.unmount();
  });

  test("Entrar nesta loja troca e volta em Plano e conta", () => {
    const tree = montar("conta", NEGOCIO());
    apertar(tree, "Entrar nesta loja");
    expect(mockAuth.switchCompany).toHaveBeenCalledWith("c2");
    expect(window.sessionStorage.getItem("aura_post_switch_redirect")).toBe("/configuracoes/conta");
    tree.unmount();
  });

  test("Seu acesso: nome e e-mail só para ler, e 'Falar com a gente' leva ao WhatsApp", () => {
    const tree = montar("conta", NEGOCIO());
    expect(texto(tree)).toContain("Para mudar o nome ou o e-mail de acesso, fale com a gente.");
    expect(tree.root.findAll((n) => n.type === "a" && (n.props as any).href === AURA_WHATSAPP).length).toBeGreaterThan(0);
    tree.unmount();
  });

  test("Tema: pílulas Escuro e Claro; só chama o toggle quando a escolha muda", () => {
    const toggle = jest.fn();
    useThemeStore.setState({ isDark: true, toggle } as any);
    const tree = montar("conta", NEGOCIO());
    apertar(tree, "Escuro");
    expect(toggle).not.toHaveBeenCalled();
    apertar(tree, "Claro");
    expect(toggle).toHaveBeenCalledTimes(1);
    tree.unmount();
    useThemeStore.setState({ isDark: false, toggle } as any);
    const claro = montar("conta", NEGOCIO());
    toggle.mockClear();
    apertar(claro, "Claro");
    expect(toggle).not.toHaveBeenCalled();
    apertar(claro, "Escuro");
    expect(toggle).toHaveBeenCalledTimes(1);
    claro.unmount();
  });

  test("as 5 seções do índice existem como blocos", () => {
    const ctx = NEGOCIO();
    const tree = montar("conta", ctx);
    // "Indique e ganhe" é o ReferralCard (aqui, uma marca): o bloco dele nasce lá dentro.
    secoesVisiveis("conta", ctx).filter((s) => s.id !== "indique").forEach((s) => expect(ids(tree)).toContain("cfg-bloco-" + s.id));
    expect(marcas(tree, "indicacao")).toHaveLength(1);
    tree.unmount();
  });

  test("consolidado: Plano e conta abre normal, sem nome de plano e sem o atalho do assento (é da empresa que paga)", () => {
    mockAuth = { ...mockAuth, consolidatedView: true };
    const tree = montar("conta", contextoBase({ consolidado: true, lojas: 2, plano: "negocio" }));
    const t = texto(tree);
    expect(t).toContain("Ver planos");
    expect(ids(tree)).not.toContain("conta-plano-nome");
    expect(marcas(tree, "atalho-assento")).toHaveLength(0);
    expect(marcas(tree, "indicacao")).toHaveLength(1);
    tree.unmount();
  });
});
