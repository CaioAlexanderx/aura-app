// ============================================================
// Políticas do Caixa · "Venda condicional" (29/11/2026, pedido do Caio).
//   - o interruptor pdv_settings.condicional_enabled, desligado por padrão;
//   - ligado, abre o "Texto da loja no comprovante" (condicional_termos);
//   - só aparece para a loja que pode usar a condicional (trava + módulo);
//   - o aviso "Condicional C-XXXX guardada" do Caixa.
// ============================================================
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: () => null, default: () => null }));
jest.mock("@/components/WebPortal", () => ({ WebPortal: ({ active, children }: any) => (active ? children : null) }));
const mockToastErro = jest.fn();
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: (...a: any[]) => mockToastErro(...a), info: jest.fn() } }));
const mockPush = jest.fn();
jest.mock("expo-router", () => ({ router: { push: (...a: any[]) => mockPush(...a), back: jest.fn() } }));

let mockAcesso = true;
jest.mock("@/hooks/useAbaCondicionais", () => ({ useCondicionalAcesso: () => ({ visivel: mockAcesso }) }));
const mockImprimir = jest.fn();
jest.mock("@/services/imprimirCondicional", () => ({ imprimirComprovanteDaCondicional: (...a: any[]) => mockImprimir(...a) }));

import React from "react";
import renderer, { act } from "react-test-renderer";
import { CondicionalNasPoliticas, TEXTOS_DA_POLITICA_CONDICIONAL as T } from "@/components/screens/configuracoes/CondicionalNasPoliticas";
import { CondicionalGuardadaAviso } from "@/components/screens/pdv/CondicionalGuardadaAviso";

function flat(node: any): string {
  if (node == null || node === false) return "";
  if (typeof node === "string") return node;
  if (typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(flat).join("");
  return flat(node.children);
}
const porId = (t: renderer.ReactTestRenderer, id: string) => t.root.findAll((n) => n.props && n.props.testID === id, { deep: false });
const um = (t: renderer.ReactTestRenderer, id: string) => {
  const r = porId(t, id);
  if (!r.length) throw new Error("sem testID " + id);
  return r[0];
};
const tem = (t: renderer.ReactTestRenderer, id: string) => porId(t, id).length > 0;

function montar(display: any, salvar = jest.fn(() => Promise.resolve(true))) {
  let tree!: renderer.ReactTestRenderer;
  act(() => { tree = renderer.create(<CondicionalNasPoliticas display={display} saving={false} salvar={salvar as any} />); });
  return { tree, salvar };
}

beforeEach(() => { mockAcesso = true; mockToastErro.mockReset(); mockImprimir.mockReset(); mockPush.mockReset(); });

describe("o interruptor", () => {
  it("vem desligado por padrão e não mostra o texto da loja", () => {
    const { tree } = montar({});
    expect(um(tree, "toggle-condicional").props.value).toBe(false);
    expect(tem(tree, "politica-condicional-texto")).toBe(false);
    expect(flat(tree.toJSON())).toContain(T.titulo);
  });

  it("ligar grava condicional_enabled:true; desligar grava false", () => {
    const { tree, salvar } = montar({});
    act(() => { um(tree, "toggle-condicional").props.onValueChange(true); });
    expect(salvar).toHaveBeenCalledWith("condicional_enabled", true);
    const { tree: t2, salvar: s2 } = montar({ condicional_enabled: true });
    act(() => { um(t2, "toggle-condicional").props.onValueChange(false); });
    expect(s2).toHaveBeenCalledWith("condicional_enabled", false);
  });

  it("ligado, abre o Texto da loja no comprovante, com o aviso de que desligar não apaga nada", () => {
    const { tree } = montar({ condicional_enabled: true });
    const t = flat(um(tree, "politica-condicional-texto").children);
    expect(t).toContain(T.termosTitulo);
    expect(t).toContain(T.termosSem);
    expect(t).toContain(T.desligarNaoApaga);
    expect(flat(um(tree, "politica-condicional-editar").children)).toBe(T.escrever);
  });

  it("escrever o texto grava condicional_termos; apagar tudo grava null", async () => {
    const { tree, salvar } = montar({ condicional_enabled: true, condicional_termos: "Troca em até 3 dias." });
    expect(flat(um(tree, "politica-condicional-texto-atual").children)).toBe("Troca em até 3 dias.");
    act(() => { um(tree, "politica-condicional-editar").props.onPress(); });
    act(() => { um(tree, "politica-condicional-campo").props.onChangeText("  Devolução em 2 dias.  "); });
    await act(async () => { um(tree, "politica-condicional-salvar").props.onPress(); });
    expect(salvar).toHaveBeenCalledWith("condicional_termos", "Devolução em 2 dias.");
    act(() => { um(tree, "politica-condicional-editar").props.onPress(); });
    act(() => { um(tree, "politica-condicional-campo").props.onChangeText("   "); });
    await act(async () => { um(tree, "politica-condicional-salvar").props.onPress(); });
    expect(salvar).toHaveBeenLastCalledWith("condicional_termos", null);
  });

  it("falha ao salvar o texto: avisa e mantém o campo aberto", async () => {
    const salvar = jest.fn(() => Promise.resolve(false));
    const { tree } = montar({ condicional_enabled: true }, salvar);
    act(() => { um(tree, "politica-condicional-editar").props.onPress(); });
    act(() => { um(tree, "politica-condicional-campo").props.onChangeText("Texto"); });
    await act(async () => { um(tree, "politica-condicional-salvar").props.onPress(); });
    expect(mockToastErro).toHaveBeenCalledWith(T.erroAoSalvar);
    expect(tem(tree, "politica-condicional-campo")).toBe(true);
  });

  it("loja que não pode usar a condicional (trava ou módulo): nada aparece", () => {
    mockAcesso = false;
    const { tree } = montar({ condicional_enabled: true });
    expect(tree.toJSON()).toBeNull();
  });
});

describe("aviso 'Condicional guardada' no Caixa", () => {
  const G = { id: "cond-33", numero: "C-0033", cliente: "Marina Duarte", companyId: "loja-1", pecas: 2, due: "2026-12-02" };
  function montarAviso(onFechar = jest.fn()) {
    let tree!: renderer.ReactTestRenderer;
    act(() => { tree = renderer.create(<CondicionalGuardadaAviso guardada={G} onFechar={onFechar} fechaEmMs={0} />); });
    return { tree, onFechar };
  }

  it("diz que foi guardada para a cliente e que nada foi cobrado", () => {
    const { tree } = montarAviso();
    expect(flat(um(tree, "condicional-guardada-titulo").children)).toBe("Condicional C-0033 guardada para Marina.");
    expect(flat(tree.toJSON())).toContain("Nada foi cobrado");
  });

  it("a segunda linha traz a contagem e a data reais: 'As 2 peças estão com ela até qua., 02/12.'", () => {
    const { tree } = montarAviso();
    expect(flat(um(tree, "condicional-guardada-sub").children)).toBe("Nada foi cobrado. As 2 peças estão com ela até qua., 02/12.");
  });

  it("com uma peça só, no singular", () => {
    let tree!: renderer.ReactTestRenderer;
    act(() => { tree = renderer.create(<CondicionalGuardadaAviso guardada={{ ...G, pecas: 1 }} onFechar={jest.fn()} fechaEmMs={0} />); });
    expect(flat(um(tree, "condicional-guardada-sub").children)).toBe("Nada foi cobrado. A peça está com ela até qua., 02/12.");
  });

  it("Imprimir comprovante chama a impressão da condicional", () => {
    mockImprimir.mockResolvedValue({ ok: true });
    const { tree } = montarAviso();
    act(() => { um(tree, "condicional-guardada-imprimir").props.onPress(); });
    expect(mockImprimir).toHaveBeenCalledWith("loja-1", "cond-33", "bobina");
  });

  it("o link monta a URL COM o id da condicional guardada e deixa o recado para a aba (nunca 'undefined')", () => {
    const { __zerarCondicionalParaAbrir, espiarCondicionalParaAbrir } = require("@/utils/condicionalParaAbrir");
    __zerarCondicionalParaAbrir();
    const { tree } = montarAviso();
    act(() => { um(tree, "condicional-guardada-ver").props.onPress(); });
    const url = String(mockPush.mock.calls[0][0]);
    expect(url).toContain("condicional=cond-33");
    expect(url).not.toContain("undefined");
    expect(espiarCondicionalParaAbrir()).toEqual({ id: "cond-33", loja: "loja-1" });
    __zerarCondicionalParaAbrir();
  });

  it("Ver a condicional leva ao detalhe em Vendas e fecha o aviso", () => {
    const { tree, onFechar } = montarAviso();
    act(() => { um(tree, "condicional-guardada-ver").props.onPress(); });
    expect(onFechar).toHaveBeenCalled();
    expect(mockPush).toHaveBeenCalledWith("/vendas?tab=condicionais&condicional=cond-33&loja=loja-1");
  });
});
