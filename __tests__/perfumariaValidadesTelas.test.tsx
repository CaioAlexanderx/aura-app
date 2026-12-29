// ============================================================
// Perfumaria, fase 1 (18/12/2026): as telas.
//   - Validades: cartões, lista, ações, visão "Todas as lojas", vazio;
//   - "Tirar do estoque": quantidade com o que resta, motivo, 409, recarrega;
//   - Caixa: "Confira a validade" (avisa) e "Produto vencido" (trava);
//   - Entrada de um produto: Lote e Validade só com o controle ligado.
// ============================================================
const mockDaLoja = jest.fn();
const mockDoGrupo = jest.fn();
const mockBaixa = jest.fn();
jest.mock("@/services/validadesApi", () => ({
  validadesApi: {
    daLoja: (...a: any[]) => mockDaLoja(...a),
    doGrupo: (...a: any[]) => mockDoGrupo(...a),
    baixa: (...a: any[]) => mockBaixa(...a),
    doCaixa: jest.fn(),
  },
}));
const mockPerfil = jest.fn();
jest.mock("@/services/companiesApi", () => ({ companiesApi: { getProfile: (...a: any[]) => mockPerfil(...a) } }));
let mockAuth: any = {};
jest.mock("@/stores/auth", () => {
  const useAuthStore: any = (sel?: any) => (typeof sel === "function" ? sel(mockAuth) : mockAuth);
  useAuthStore.getState = () => mockAuth;
  return { useAuthStore };
});
let mockModulos = new Set<string>(["estoque", "validades", "black_friday"]);
jest.mock("@/hooks/useVisibleModules", () => ({ useVisibleModules: () => mockModulos, useVisibleModulesProntos: () => true }));
let mockConsulta = false;
jest.mock("@/hooks/useEstoqueConsulta", () => ({ useEstoqueConsulta: () => ({ consulta: mockConsulta, carregando: false, semCusto: mockConsulta }) }));
jest.mock("@/hooks/useProducts", () => ({ useProducts: () => ({ products: [] }) }));
jest.mock("@/components/screens/blackfriday/dePor/CriarPromocaoModal", () => ({
  CriarPromocaoModal: (p: any) => require("react").createElement("View", { testID: "promo-modal", "data-pre": (p.preSelecionados || []).join(",") }),
}));
jest.mock("@/components/screens/estoque/chegou/ChegouMercadoriaModal", () => ({
  ChegouMercadoriaModal: () => require("react").createElement("View", { testID: "chegou-modal" }),
}));
jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("expo-router", () => ({ useRouter: () => ({ push: jest.fn() }), router: { push: jest.fn() }, Redirect: () => null }));
let mockLargura = 1400;
jest.mock("react-native", () => {
  const RN = jest.requireActual("react-native");
  return { ...RN, Modal: ({ visible, children }: any) => (visible ? children : null), useWindowDimensions: () => ({ width: mockLargura, height: 900, scale: 1, fontScale: 1 }) };
});
jest.mock("@/components/WebPortal", () => ({ WebPortal: ({ active, children }: any) => (active ? children : null) }));

import React from "react";
import renderer, { act } from "react-test-renderer";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TelaValidades } from "@/components/screens/validades/TelaValidades";
import { AvisoDeVencido } from "@/components/screens/pdv/AvisoDeVencido";

jest.setTimeout(40000);

const RESUMO = { vencidos: { unidades: 7, lotes: 3 }, ate_30: { unidades: 12, lotes: 2 }, ate_60: { unidades: 31, lotes: 4 }, testers: 14 };
const LOTES = [
  { id: "l2", product_id: "p2", variant_id: null, produto: "Colônia Brisa Cítrica", apresentacao: "100 ml", lote: "C3310", validade: "2026-12-28", quantidade: 4, situacao: "ate_30" },
  { id: "l1", product_id: "p1", variant_id: null, produto: "Hidratante Flor de Algodão", apresentacao: "200 ml", lote: "H2207", validade: "2026-11-30", quantidade: 4, situacao: "vencido" },
];

async function flush(n = 6) { for (let i = 0; i < n; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); }
const idDe = (n: any) => n.props && n.props.testID;
const tem = (t: renderer.ReactTestRenderer, id: string) => t.root.findAll((n: any) => idDe(n) === id).length > 0;
const porId = (t: renderer.ReactTestRenderer, id: string) => t.root.findAll((n: any) => idDe(n) === id)[0];
function textos(no: any, out: string[] = []): string[] {
  if (no == null) return out;
  if (typeof no === "string") { out.push(no); return out; }
  if (Array.isArray(no)) { no.forEach((n) => textos(n, out)); return out; }
  textos(no.children, out);
  return out;
}
const todoTexto = (t: renderer.ReactTestRenderer) => textos(t.toJSON()).join(" | ");

function auth(o: { consolidado?: boolean; lojas?: number } = {}) {
  const lojas = Array.from({ length: o.lojas || 1 }, (_, i) => ({ id: "c" + (i + 1), trade_name: "Loja " + (i + 1) }));
  mockAuth = { token: "t", isDemo: false, consolidatedView: !!o.consolidado, company: { id: "c1", trade_name: "Loja 1" }, availableCompanies: lojas };
}

async function montar(el: React.ReactElement = <TelaValidades />) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  let tree!: renderer.ReactTestRenderer;
  await act(async () => { tree = renderer.create(<QueryClientProvider client={qc}>{el}</QueryClientProvider>); });
  await flush();
  return tree;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockLargura = 1400;
  mockConsulta = false;
  mockModulos = new Set(["estoque", "validades", "black_friday"]);
  auth();
  mockDaLoja.mockResolvedValue({ controle: true, vencido_no_caixa: "avisa", resumo: RESUMO, lotes: LOTES });
  mockPerfil.mockResolvedValue({ tax_regime: "simples_nacional" });
});

describe("tela Validades", () => {
  it("cartões, lista (vencido primeiro), ações e a frase do rodapé", async () => {
    const tree = await montar();
    expect(mockDaLoja).toHaveBeenCalledWith("c1", 60);
    const t = todoTexto(tree);
    for (const s of ["Validades", "Vencidos na prateleira", "7 unidades", "Vencem em 30 dias", "12 unidades", "Vencem em 60 dias", "31 unidades", "Testers abertos", "14",
      "Produto", "Lote", "Validade", "Qtd.", "O que fazer", "Venceu 30/11", "28/12", "Tirar do estoque", "Fazer promoção", "Chegou mercadoria",
      "No Caixa, a Aura considera que sai primeiro o estoque sem lote e depois o lote que vence primeiro. Se o produto estiver vencido, a Aura avisa antes da venda; a loja escolhe se só avisa ou se trava."]) {
      expect(t).toContain(s);
    }
    expect(t).toContain("Hidratante Flor de Algodão · 200 ml");
    expect(t.indexOf("Hidratante")).toBeLessThan(t.indexOf("Colônia"));
    expect(tem(tree, "validades-tirar-l1")).toBe(true);
    expect(tem(tree, "validades-promocao-l2")).toBe(true);
    expect(tem(tree, "validades-tirar-l2")).toBe(false);
    // Uma loja só: sem a escolha de loja e sem a coluna Loja.
    expect(tem(tree, "validades-escopo")).toBe(false);
    expect(t).not.toContain(" | Loja | ");
    tree.unmount();
  });

  it("celular: a lista vira cartões (sem o cabeçalho das colunas)", async () => {
    mockLargura = 390;
    const tree = await montar();
    expect(tem(tree, "validades-cabecalho")).toBe(false);
    const t = todoTexto(tree);
    expect(t).toContain("Lote H2207 · 4 un.");
    expect(t).toContain("Tirar do estoque");
    tree.unmount();
  });

  it("Fazer promoção abre o De/Por com o produto marcado; Chegou mercadoria abre o wizard", async () => {
    const tree = await montar();
    await act(async () => { porId(tree, "validades-promocao-l2").props.onPress(); });
    expect(porId(tree, "promo-modal").props["data-pre"]).toBe("p2");
    await act(async () => { porId(tree, "validades-chegou").props.onPress(); });
    expect(tem(tree, "chegou-modal")).toBe(true);
    tree.unmount();
  });

  it("só consulta: sem Tirar do estoque, sem promoção e sem Chegou mercadoria", async () => {
    mockConsulta = true;
    const tree = await montar();
    expect(tem(tree, "validades-tirar-l1")).toBe(false);
    expect(tem(tree, "validades-promocao-l2")).toBe(false);
    expect(tem(tree, "validades-chegou")).toBe(false);
    tree.unmount();
  });

  it("vazio: a frase curta", async () => {
    mockDaLoja.mockResolvedValue({ controle: true, vencido_no_caixa: "avisa", resumo: { vencidos: { unidades: 0, lotes: 0 }, ate_30: { unidades: 0, lotes: 0 }, ate_60: { unidades: 0, lotes: 0 }, testers: 0 }, lotes: [] });
    const tree = await montar();
    expect(tem(tree, "validades-vazio")).toBe(true);
    expect(todoTexto(tree)).toContain("Nenhum lote vencido ou vencendo nos próximos 60 dias.");
    tree.unmount();
  });

  it("mais de uma loja: a escolha Loja 1 / Todas as lojas; Todas lê /me/validades, mostra a Loja e a baixa vai para a loja da linha", async () => {
    auth({ lojas: 2 });
    mockDoGrupo.mockResolvedValue({ controle: true, vencido_no_caixa: "avisa", resumo: RESUMO, lotes: [{ ...LOTES[1], loja: { id: "c2", nome: "Loja Centro" } }] });
    mockBaixa.mockResolvedValue({ lote: {} });
    const tree = await montar();
    expect(tem(tree, "validades-escopo")).toBe(true);
    expect(mockDaLoja).toHaveBeenCalledWith("c1", 60);
    expect(mockDoGrupo).not.toHaveBeenCalled();
    await act(async () => { porId(tree, "validades-todas").props.onPress(); });
    await flush();
    expect(mockDoGrupo).toHaveBeenCalled();
    const t = todoTexto(tree);
    expect(t).toContain("Loja");
    expect(t).toContain("Loja Centro");
    await act(async () => { porId(tree, "validades-tirar-l1").props.onPress(); });
    await flush();
    await act(async () => { porId(tree, "validades-baixa-confirmar").props.onPress(); });
    expect(mockBaixa).toHaveBeenCalledWith("c2", "l1", { quantidade: 4, motivo: "vencido" });
    tree.unmount();
  });
});

describe("rota /validades no consolidado (multi-CNPJ)", () => {
  it("sem loja aberta (company null) pede a loja antes e não chama a API", async () => {
    mockAuth = { token: "t", isDemo: false, consolidatedView: true, company: null, user: { id: "u1" }, availableCompanies: [{ id: "c1" }, { id: "c2" }], refreshMe: jest.fn(async () => {}), switchCompany: jest.fn(async () => {}) };
    const Rota = require("@/app/(tabs)/validades").default;
    const tree = await montar(<Rota />);
    expect(todoTexto(tree)).toContain("Esta tela é por empresa");
    expect(tem(tree, "validades")).toBe(false);
    expect(mockDaLoja).not.toHaveBeenCalled();
    expect(mockDoGrupo).not.toHaveBeenCalled();
    tree.unmount();
  });
});

describe("Tirar do estoque", () => {
  it("vem com o que resta; motivos com Tester; observação vai junto; recarrega a lista", async () => {
    mockBaixa.mockResolvedValue({ lote: {} });
    const tree = await montar();
    await act(async () => { porId(tree, "validades-tirar-l1").props.onPress(); });
    await flush();
    expect(porId(tree, "validades-baixa-quantidade").props.value).toBe("4");
    const t = todoTexto(tree);
    for (const s of ["Vencido", "Avariado", "Tester", "Outro", "Observação (opcional)", "Lote H2207 · venceu em 30/11/2026"]) expect(t).toContain(s);
    // Simples Nacional: o texto da nota de baixa aparece.
    expect(t).toContain("Baixa por vencimento ou avaria pode pedir nota fiscal de baixa. A Aura ainda não emite essa nota. A baixa fica registrada no histórico de estoque.");
    await act(async () => { porId(tree, "validades-baixa-quantidade").props.onChangeText("3"); });
    await act(async () => { porId(tree, "validades-baixa-motivo-tester").props.onPress(); });
    await act(async () => { porId(tree, "validades-baixa-observacao").props.onChangeText(" aberto para teste "); });
    const antes = mockDaLoja.mock.calls.length;
    await act(async () => { porId(tree, "validades-baixa-confirmar").props.onPress(); });
    await flush();
    expect(mockBaixa).toHaveBeenCalledWith("c1", "l1", { quantidade: 3, motivo: "tester", observacao: "aberto para teste" });
    expect(tem(tree, "validades-baixa")).toBe(false);
    expect(todoTexto(tree)).toContain("3 un. saíram do estoque.");
    expect(mockDaLoja.mock.calls.length).toBeGreaterThan(antes);
    tree.unmount();
  });

  it("MEI: sem o texto da nota de baixa", async () => {
    mockPerfil.mockResolvedValue({ tax_regime: "mei" });
    const tree = await montar();
    await act(async () => { porId(tree, "validades-tirar-l1").props.onPress(); });
    await flush();
    expect(tem(tree, "validades-baixa")).toBe(true);
    expect(tem(tree, "validades-baixa-nota")).toBe(false);
    tree.unmount();
  });

  it("passou do que resta: não chama; 409 mostra a frase do servidor", async () => {
    mockBaixa.mockRejectedValue({ status: 409, data: { message: "Neste lote restam 2." } });
    const tree = await montar();
    await act(async () => { porId(tree, "validades-tirar-l1").props.onPress(); });
    await flush();
    await act(async () => { porId(tree, "validades-baixa-quantidade").props.onChangeText("9"); });
    await act(async () => { porId(tree, "validades-baixa-confirmar").props.onPress(); });
    expect(mockBaixa).not.toHaveBeenCalled();
    expect(todoTexto(tree)).toContain("Neste lote restam 4.");
    await act(async () => { porId(tree, "validades-baixa-quantidade").props.onChangeText("2"); });
    await act(async () => { porId(tree, "validades-baixa-confirmar").props.onPress(); });
    await flush();
    expect(todoTexto(tree)).toContain("Neste lote restam 2.");
    expect(tem(tree, "validades-baixa")).toBe(true);
    tree.unmount();
  });

  it("409 LOTE_SEM_QUANTIDADE: a frase do servidor e a lista recarrega", async () => {
    mockBaixa.mockRejectedValue({ status: 409, data: { code: "LOTE_SEM_QUANTIDADE", message: "Este lote não tem mais unidades." } });
    const tree = await montar();
    await act(async () => { porId(tree, "validades-tirar-l1").props.onPress(); });
    await flush();
    const antes = mockDaLoja.mock.calls.length;
    await act(async () => { porId(tree, "validades-baixa-confirmar").props.onPress(); });
    await flush();
    expect(todoTexto(tree)).toContain("Este lote não tem mais unidades.");
    expect(mockDaLoja.mock.calls.length).toBeGreaterThan(antes);
    tree.unmount();
  });

  it("sem resposta (timeout): não diz que nada foi gravado e recarrega a lista", async () => {
    mockBaixa.mockRejectedValue({ isNetworkError: true, message: "timeout" });
    const tree = await montar();
    await act(async () => { porId(tree, "validades-tirar-l1").props.onPress(); });
    await flush();
    const antes = mockDaLoja.mock.calls.length;
    await act(async () => { porId(tree, "validades-baixa-confirmar").props.onPress(); });
    await flush();
    const t = todoTexto(tree);
    expect(t).toContain("Não deu para confirmar. Confira a lista antes de tentar de novo.");
    expect(t).not.toContain("Nada foi gravado");
    expect(mockDaLoja.mock.calls.length).toBeGreaterThan(antes);
    tree.unmount();
  });
});

describe("Caixa: aviso de vencido", () => {
  function montarAviso(modo: "avisa" | "trava") {
    const onNao = jest.fn();
    const onVender = jest.fn();
    let tree!: renderer.ReactTestRenderer;
    act(() => { tree = renderer.create(<AvisoDeVencido aviso={{ nome: "Hidratante", lote: "H2207", validade: "2026-11-30", modo }} onNaoVender={onNao} onVender={onVender} />); });
    return { tree, onNao, onVender };
  }
  it("Só avisar: Confira a validade, A embalagem está no prazo / Não vender", () => {
    const { tree, onNao, onVender } = montarAviso("avisa");
    const t = todoTexto(tree);
    expect(t).toContain("Confira a validade");
    expect(t).toContain("Pelo controle de lotes, este produto pode ser do lote H2207, que venceu em 30/11/2026. Olhe a data na embalagem. Produto vencido não pode ser vendido.");
    expect(t).not.toContain("Vender assim mesmo");
    act(() => { porId(tree, "aviso-vencido-no-prazo").props.onPress(); });
    expect(onVender).toHaveBeenCalledTimes(1);
    act(() => { porId(tree, "aviso-vencido-nao").props.onPress(); });
    expect(onNao).toHaveBeenCalledTimes(1);
  });
  it("Não deixar vender: Produto vencido, só Entendi", () => {
    const { tree, onNao, onVender } = montarAviso("trava");
    const t = todoTexto(tree);
    expect(t).toContain("Produto vencido");
    expect(t).toContain("Pelo controle de lotes, este produto está vencido (lote H2207, venceu em 30/11/2026). Tire do estoque em Validades.");
    expect(tem(tree, "aviso-vencido-no-prazo")).toBe(false);
    expect(t).not.toContain("A embalagem está no prazo");
    act(() => { porId(tree, "aviso-vencido-entendi").props.onPress(); });
    expect(onNao).toHaveBeenCalledTimes(1);
    expect(onVender).not.toHaveBeenCalled();
  });
  it("sem aviso: nada na tela", () => {
    let tree!: renderer.ReactTestRenderer;
    act(() => { tree = renderer.create(<AvisoDeVencido aviso={null} onNaoVender={jest.fn()} onVender={jest.fn()} />); });
    expect(tree.toJSON()).toBeNull();
  });
});
