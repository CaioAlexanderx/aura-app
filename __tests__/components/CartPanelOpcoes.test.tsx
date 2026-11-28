// ============================================================
// Condicional no Caixa (29/11/2026, pedido do Caio; item 18 da Nina): o
// rodapé "Limpar · Orçamento · Finalizar venda".
//   - interruptor DESLIGADO: exatamente como hoje, sem renomear nada
//     (a prova byte a byte está em CartPanelRodapeIgual.test.tsx);
//   - interruptor LIGADO (condicionalMenu): o "Orçamento" vira "Opções", com
//     o menu Orçamento e Condicional; o Orçamento chama a mesma ação de antes
//     e o Finalizar não muda;
//   - teclado: setas andam, Enter escolhe, Esc fecha.
// ============================================================
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: () => null, default: () => null }));
jest.mock("@/components/WebPortal", () => ({ WebPortal: ({ active, children }: any) => (active ? children : null) }));

import React from "react";
import renderer, { act } from "react-test-renderer";

let mockPdvSettings: any = {};
jest.mock("@/hooks/usePdvSettings", () => ({
  usePdvSettings: () => ({ settings: mockPdvSettings, isLoading: false, error: null, invalidate: jest.fn() }),
}));
jest.mock("@/stores/auth", () => ({ useAuthStore: () => ({ company: { id: "empresa-1" }, token: "t", isDemo: false }) }));
jest.mock("@/components/screens/pdv/MerchantLogo", () => ({
  MerchantLogo: () => null,
  useMerchantBrand: () => ({ logoUrl: null, name: "Loja", initial: "L" }),
}));

import { CartPanel } from "@/components/screens/pdv/CartPanel";
import { TEXTOS_DAS_OPCOES, TEXTOS_DO_GUARDAR } from "@/components/screens/pdv/GuardarMenu";

function texto(node: any): string {
  if (node == null || node === false) return "";
  if (typeof node === "string") return node;
  if (typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(texto).join("");
  return texto(node.children);
}
const porId = (t: renderer.ReactTestRenderer, id: string) => t.root.findAll((n) => n.props && n.props.testID === id, { deep: false });
const textos = (t: renderer.ReactTestRenderer) => texto(t.toJSON() as any);

const METODOS = [{ key: "pix", label: "PIX", icon: "dollar" }];
const ITEM = { productId: "p-1", productBaseId: "p-1", name: "Vestido Midi Linho", price: 189.9, qty: 1, listPrice: 189.9, unit: "un", purchaseUnit: null, purchaseFactor: null };

function montar(extra: Record<string, any> = {}, items: any[] = [ITEM]) {
  const onFinalize = jest.fn();
  let tree!: renderer.ReactTestRenderer;
  act(() => {
    tree = renderer.create(
      <CartPanel
        items={items} subtotal={189.9} discountAmount={0} total={189.9} itemCount={items.length}
        payMethods={METODOS as any} activePay="pix"
        onPay={jest.fn()} onInc={jest.fn()} onDec={jest.fn()} onRemove={jest.fn()} onClear={jest.fn()} onFinalize={onFinalize}
        {...extra}
      />
    );
  });
  return { tree, onFinalize };
}
function tecla(key: string) {
  act(() => { window.dispatchEvent(new KeyboardEvent("keydown", { key })); });
}

afterEach(() => { mockPdvSettings = {}; });

describe("interruptor desligado: o rodapé de hoje", () => {
  it("Limpar · Orçamento · Finalizar venda, sem Opções nem Guardar", () => {
    const onGenerateQuote = jest.fn();
    const { tree } = montar({ showOrcamento: true, onGenerateQuote });
    const t = textos(tree);
    expect(t).toContain("Limpar");
    expect(t).toContain("Orçamento");
    expect(t).toContain("Finalizar venda");
    expect(t).not.toContain(TEXTOS_DAS_OPCOES.botao);
    expect(t).not.toContain(TEXTOS_DO_GUARDAR.botao);
    expect(porId(tree, "cta-guardar")).toHaveLength(0);
    tree.unmount();
  });

  it("o Orçamento direto chama a mesma ação e o Finalizar segue igual", () => {
    const onGenerateQuote = jest.fn();
    const { tree, onFinalize } = montar({ showOrcamento: true, onGenerateQuote });
    const orc = tree.root.findAll((n) => typeof n.props?.onPress === "function" && texto(n.children) === "Orçamento", { deep: false })[0];
    act(() => { orc.props.onPress(); });
    expect(onGenerateQuote).toHaveBeenCalledTimes(1);
    const fin = tree.root.findAll((n) => typeof n.props?.onPress === "function" && texto(n.children).includes("Finalizar venda"), { deep: false })[0];
    act(() => { fin.props.onPress(); });
    expect(onFinalize).toHaveBeenCalledTimes(1);
    tree.unmount();
  });
});

describe("interruptor ligado: Orçamento vira Opções", () => {
  const abrir = (tree: renderer.ReactTestRenderer) => act(() => { porId(tree, "cta-guardar")[0].props.onPress(); });

  it("o botão diz Opções (e Opções de venda para leitor de tela); o menu traz Orçamento e Condicional", () => {
    const { tree } = montar({ showOrcamento: true, onGenerateQuote: jest.fn(), condicionalMenu: { onAbrir: jest.fn() } });
    const botao = porId(tree, "cta-guardar")[0];
    expect(texto(botao.children)).toBe(TEXTOS_DAS_OPCOES.botao);
    expect(botao.props.accessibilityLabel).toBe(TEXTOS_DAS_OPCOES.titulo);
    abrir(tree);
    const menu = texto(porId(tree, "guardar-menu")[0].children);
    expect(menu).toContain(TEXTOS_DAS_OPCOES.titulo);
    expect(menu).toContain("Orçamento");
    expect(menu).toContain("Condicional" + "A cliente leva para experimentar e decide depois. Nada é cobrado agora.");
    expect(porId(tree, "guardar-opcao-pedido")).toHaveLength(0);
    // Ordem: Orçamento antes de Condicional.
    expect(menu.indexOf("Orçamento")).toBeLessThan(menu.indexOf("Condicional"));
    tree.unmount();
  });

  it("Orçamento chama a mesma ação de antes; Condicional abre a Nova", () => {
    const onGenerateQuote = jest.fn();
    const onAbrir = jest.fn();
    const { tree } = montar({ showOrcamento: true, onGenerateQuote, condicionalMenu: { onAbrir } });
    abrir(tree);
    act(() => { porId(tree, "guardar-opcao-orcamento")[0].props.onPress(); });
    expect(onGenerateQuote).toHaveBeenCalledTimes(1);
    expect(onAbrir).not.toHaveBeenCalled();
    abrir(tree);
    act(() => { porId(tree, "guardar-opcao-condicional")[0].props.onPress(); });
    expect(onAbrir).toHaveBeenCalledTimes(1);
    expect(porId(tree, "guardar-menu")).toHaveLength(0);
    tree.unmount();
  });

  it("o Finalizar venda não muda", () => {
    const { tree, onFinalize } = montar({ showOrcamento: true, onGenerateQuote: jest.fn(), condicionalMenu: { onAbrir: jest.fn() } });
    const fin = tree.root.findAll((n) => typeof n.props?.onPress === "function" && texto(n.children).includes("Finalizar venda"), { deep: false })[0];
    act(() => { fin.props.onPress(); });
    expect(onFinalize).toHaveBeenCalledTimes(1);
    tree.unmount();
  });

  it("com o Pedido também ligado, o menu traz os três: Orçamento, Condicional, Pedido", () => {
    const { tree } = montar({ showOrcamento: true, onGenerateQuote: jest.fn(), condicionalMenu: { onAbrir: jest.fn() }, pedido: { onNovoPedido: jest.fn() } });
    abrir(tree);
    const menu = texto(porId(tree, "guardar-menu")[0].children);
    expect(menu.indexOf("Orçamento")).toBeLessThan(menu.indexOf("Condicional"));
    expect(menu.indexOf("Condicional")).toBeLessThan(menu.indexOf("Pedido"));
    tree.unmount();
  });

  it("carrinho vazio: Opções desabilitado", () => {
    const { tree } = montar({ showOrcamento: true, onGenerateQuote: jest.fn(), condicionalMenu: { onAbrir: jest.fn() } }, []);
    expect(porId(tree, "cta-guardar")[0].props.disabled).toBe(true);
    tree.unmount();
  });

  it("teclado: seta para baixo anda, Enter escolhe a Condicional; Esc fecha", () => {
    const onAbrir = jest.fn();
    const onGenerateQuote = jest.fn();
    const { tree } = montar({ showOrcamento: true, onGenerateQuote, condicionalMenu: { onAbrir } });
    abrir(tree);
    tecla("ArrowDown");
    tecla("Enter");
    expect(onAbrir).toHaveBeenCalledTimes(1);
    expect(onGenerateQuote).not.toHaveBeenCalled();
    expect(porId(tree, "guardar-menu")).toHaveLength(0);
    abrir(tree);
    tecla("Enter");
    expect(onGenerateQuote).toHaveBeenCalledTimes(1);
    abrir(tree);
    tecla("Escape");
    expect(porId(tree, "guardar-menu")).toHaveLength(0);
    tree.unmount();
  });

  it("Comandas ligada: com Opções ela sobe para o atalho, como com o Guardar", () => {
    const COMANDA = { onAdd: jest.fn(), onList: jest.fn(), openCount: 2, charging: null };
    const { tree } = montar({ showOrcamento: true, onGenerateQuote: jest.fn(), condicionalMenu: { onAbrir: jest.fn() }, comanda: COMANDA });
    expect(porId(tree, "cta-comandas")).toHaveLength(0);
    expect(porId(tree, "cta-comandas-atalho")).toHaveLength(1);
    tree.unmount();
  });
});
