// ============================================================
// Caixa — carrinho (CartPanel): o botão "Comandas (N)" (17/10/2026, tc-02).
// No lugar do "Fechar comanda": abre o painel das abertas e mostra quantas
// estão abertas; sem nenhuma, sem contagem. Funciona com o carrinho vazio.
// 27/10/2026: loja Matcon com a chave de Comandas ligada — o "Orçamento"
// fica no rodapé (é a porta da esteira de Orçamentos) e o "Comandas (N)"
// vira o atalho ao lado de "Adicionar à comanda". Sem Matcon, o rodapé de
// sempre: "Comandas" no lugar do "Orçamento".
// Mocks do padrão do repo (expo-font, FpktLogo); testID + deep:false.
// ============================================================
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: () => null, default: () => null }));

import React from "react";
import renderer, { act } from "react-test-renderer";

let mockPdvSettings: any = {};
jest.mock("@/hooks/usePdvSettings", () => ({
  usePdvSettings: () => ({ settings: mockPdvSettings, isLoading: false, error: null, invalidate: jest.fn() }),
}));
jest.mock("@/stores/auth", () => ({
  useAuthStore: () => ({ company: { id: "empresa-1" }, token: "t", isDemo: false }),
}));
jest.mock("@/components/screens/pdv/MerchantLogo", () => ({
  MerchantLogo: () => null,
  useMerchantBrand: () => ({ logoUrl: null, name: "Adega", initial: "A" }),
}));

import { CartPanel } from "@/components/screens/pdv/CartPanel";

function flattenText(node: any): string {
  if (node == null || node === false) return "";
  if (typeof node === "string") return node;
  if (typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(flattenText).join("");
  return flattenText(node.children);
}
function porTestID(tree: renderer.ReactTestRenderer, id: string) {
  return tree.root.findAll((n) => n.props && n.props.testID === id, { deep: false });
}

const METODOS = [{ key: "pix", label: "PIX", icon: "dollar" }];

function montar(comanda: any, extra: Record<string, any> = {}) {
  let tree!: renderer.ReactTestRenderer;
  act(() => {
    tree = renderer.create(
      <CartPanel
        items={[]} subtotal={0} discountAmount={0} total={0} itemCount={0}
        payMethods={METODOS as any} activePay="pix"
        onPay={jest.fn()} onInc={jest.fn()} onDec={jest.fn()} onRemove={jest.fn()} onClear={jest.fn()} onFinalize={jest.fn()}
        comanda={comanda}
        {...extra}
      />
    );
  });
  return tree;
}

describe("botão Comandas no rodapé", () => {
  test("mostra a contagem das abertas e abre o painel, mesmo com o carrinho vazio", () => {
    const onList = jest.fn();
    const tree = montar({ onAdd: jest.fn(), onList, openCount: 6, charging: null });
    const btn = porTestID(tree, "cta-comandas")[0];
    expect(flattenText(btn.children)).toBe("Comandas6");
    expect(flattenText(porTestID(tree, "cta-comandas-contagem")[0].children)).toBe("6");
    expect(porTestID(tree, "cta-fechar-comanda")).toHaveLength(0);
    act(() => { btn.props.onPress(); });
    expect(onList).toHaveBeenCalledTimes(1);
    tree.unmount();
  });

  test("sem nenhuma aberta, sem contagem", () => {
    const tree = montar({ onAdd: jest.fn(), onList: jest.fn(), openCount: 0, charging: null });
    expect(flattenText(porTestID(tree, "cta-comandas")[0].children)).toBe("Comandas");
    expect(porTestID(tree, "cta-comandas-contagem")).toHaveLength(0);
    tree.unmount();
  });

  test("loja sem comanda: o botão não aparece", () => {
    const tree = montar(null);
    expect(porTestID(tree, "cta-comandas")).toHaveLength(0);
    expect(porTestID(tree, "cta-comandas-atalho")).toHaveLength(0);
    tree.unmount();
  });

  test("sem Matcon: Comandas toma o lugar do Orçamento (rodapé de 09/10)", () => {
    const tree = montar({ onAdd: jest.fn(), onList: jest.fn(), openCount: 2, charging: null }, { onSaveQuote: jest.fn(), showOrcamento: true, onGenerateQuote: jest.fn() });
    expect(porTestID(tree, "cta-comandas")).toHaveLength(1);
    expect(porTestID(tree, "cta-salvar-orcamento")).toHaveLength(0);
    expect(porTestID(tree, "cta-comandas-atalho")).toHaveLength(0);
    tree.unmount();
  });
});

// QA 21/12 (qa-ad-07): a taxa e o couvert não são produto.
describe("taxa de serviço e couvert no carrinho", () => {
  const linha = (productId: string, name: string, price: number, qty = 1) => ({ productId, productBaseId: productId, name, price, qty });
  test("sem quantidade nem preço editável, com valor e lixeira, fora de 'Produtos'", () => {
    const tree = montar(null, {
      subtotal: 97.1, total: 97.1, itemCount: 5, onSetQty: jest.fn(), onPriceChange: jest.fn(),
      items: [
        linha("p1", "Chopp", 20.33, 3),
        linha("comanda-taxa-c1", "Taxa de serviço (10%)", 6.1),
        linha("comanda-couvert-c1", "Couvert artístico (2 × R$ 15,00)", 30),
      ],
    });
    expect(porTestID(tree, "carrinho-qty-p1")).toHaveLength(1);
    expect(porTestID(tree, "carrinho-preco-p1")).toHaveLength(1);
    for (const k of ["comanda-taxa-c1", "comanda-couvert-c1"]) {
      for (const c of ["qty", "inc", "dec", "preco"]) expect(porTestID(tree, "carrinho-" + c + "-" + k)).toHaveLength(0);
    }
    const tela = flattenText(tree.toJSON());
    expect(tela).toContain("Taxa de serviço (10%)");
    expect(tela.replace(/\u00a0/g, " ")).toContain("R$ 30,00");
    expect(flattenText(porTestID(tree, "carrinho-produtos")[0].children)).toBe("3");
    tree.unmount();
  });

  // 29/12/2026: a lixeira do couvert espera o servidor.
  test("a linha que está saindo fica esmaecida e sem segundo toque; as outras não", () => {
    const tree = montar(null, {
      items: [linha("p1", "Chopp", 20), linha("comanda-couvert-c1", "Couvert artístico (2 × R$ 15,00)", 30)],
      linhaSaindo: "comanda-couvert-c1",
    });
    const lixeiras = tree.root.findAll((n) => n.type === ("Icon" as any) && n.props.name === "trash" && n.props.size === 13)
      .map((n) => { let p = n.parent; while (p && !p.props.onPress) p = p.parent; return !!p!.props.disabled; });
    expect(lixeiras).toEqual([false, true]);
    const meia = tree.root.findAll((n) => Array.isArray(n.props.style) && n.props.style.some((x: any) => x && x.opacity === 0.5), { deep: false });
    expect(meia).toHaveLength(1);
    expect(flattenText(meia[0])).toContain("Couvert artístico");
    tree.unmount();
  });
});

describe("loja Matcon com comanda ligada (27/10/2026)", () => {
  beforeEach(() => { mockPdvSettings = { matcon_enabled: true }; });
  afterEach(() => { mockPdvSettings = {}; });

  test("o Orçamento fica no rodapé e Comandas (N) vira o atalho que abre o painel", () => {
    const onList = jest.fn();
    const onSaveQuote = jest.fn();
    const tree = montar({ onAdd: jest.fn(), onList, openCount: 6, charging: null }, { onSaveQuote, showOrcamento: true, onGenerateQuote: jest.fn() });

    // Rodapé: Orçamento (modo salvar do M1), nunca o botão das comandas.
    expect(porTestID(tree, "cta-salvar-orcamento")).toHaveLength(1);
    expect(porTestID(tree, "cta-comandas")).toHaveLength(0);

    // Atalho ao lado de "Adicionar à comanda", com a contagem das abertas.
    expect(porTestID(tree, "cta-adicionar-comanda")).toHaveLength(1);
    const atalho = porTestID(tree, "cta-comandas-atalho")[0];
    expect(flattenText(atalho.children)).toBe("Comandas (6)");
    act(() => { atalho.props.onPress(); });
    expect(onList).toHaveBeenCalledTimes(1);
    tree.unmount();
  });

  test("sem nenhuma aberta o atalho não mostra contagem", () => {
    const tree = montar({ onAdd: jest.fn(), onList: jest.fn(), openCount: 0, charging: null }, { onSaveQuote: jest.fn() });
    expect(flattenText(porTestID(tree, "cta-comandas-atalho")[0].children)).toBe("Comandas");
    tree.unmount();
  });

  test("cobrando uma comanda: 'Adicionar' some, o atalho das abertas fica", () => {
    const tree = montar(
      { onAdd: jest.fn(), onList: jest.fn(), openCount: 1, charging: { number: 12, name: "João", feePct: 10, onCancel: jest.fn() } },
      { onSaveQuote: jest.fn() }
    );
    expect(porTestID(tree, "cta-adicionar-comanda")).toHaveLength(0);
    expect(porTestID(tree, "cta-comandas-atalho")).toHaveLength(1);
    expect(porTestID(tree, "cta-salvar-orcamento")).toHaveLength(1);
    tree.unmount();
  });

  test("a faixa diz se a comanda fecha ou continua aberta", () => {
    const faixa = (extra: any) => {
      const tree = montar({ onAdd: jest.fn(), onList: jest.fn(), openCount: 1, charging: { number: 12, name: "João", feePct: 10, onCancel: jest.fn(), ...extra } }, {});
      const t = flattenText(porTestID(tree, "comanda-cobrando")[0]);
      tree.unmount();
      return t;
    };
    expect(faixa({})).toContain("Consumo com a taxa de serviço de 10%. Ao finalizar a venda a comanda fecha. Cancelar deixa a comanda aberta.");
    const parte = faixa({ parcial: true });
    expect(parte).toContain("Só os itens marcados, com a taxa de serviço de 10%. A comanda continua aberta com o resto.");
    expect(parte).not.toContain("a comanda fecha");
    expect(faixa({ parcial: true, feePct: 0 })).toContain("Só os itens marcados. A comanda continua aberta com o resto.");
  });
});
