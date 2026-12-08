// ============================================================
// Grade cor × tamanho com setas (incidente 08/12/2026)
//
// Com 34 a 44 a grade passava da largura do modal e, no computador, não
// havia como chegar às últimas colunas (barra de rolagem escondida,
// arrastar não rola). O que estes testes seguram:
//  1. as setas só aparecem quando sobra coluna para o lado;
//  2. no começo só a seta da direita anda; depois de andar, a da esquerda
//     também; no fim, só a da esquerda;
//  3. a barra de rolagem não está mais escondida;
//  4. o passo nunca é menor que uma coluna.
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";

jest.mock("expo-font", () => ({ useFonts: () => [true], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("react-native", () => {
  const rn = jest.requireActual("react-native");
  return new Proxy(rn, {
    get(alvo: any, k: string) {
      if (k === "useWindowDimensions") return () => ({ width: 1200, height: 800, scale: 1, fontScale: 1 });
      return alvo[k];
    },
  });
});

import { SecaoEstoque } from "@/components/screens/estoque/item-form/SecaoEstoque";
import { estadoDasSetas, passoDaRolagem } from "@/components/screens/estoque/item-form/RolagemComSetas";

const CORES = [{ hex: "#1E90FF", name: "Azul" }, { hex: "#111111", name: "Preto" }];
const TAMANHOS = ["34", "35", "36", "37", "38", "39", "40", "41", "42", "43", "44"];

function montar() {
  const noop = jest.fn();
  let tree!: renderer.ReactTestRenderer;
  act(() => {
    tree = renderer.create(
      <SecaoEstoque
        narrow={false}
        modoEdicao
        unidade="par" onUnidade={noop}
        stockMode="variants" onStockMode={noop}
        estoque="" onEstoque={noop}
        minimo="" onMinimo={noop}
        cores={CORES} onCores={noop}
        tamanhos={TAMANHOS} onTamanhos={noop}
        celulas={{}} onCelula={noop}
        barras={{}} onBarra={noop}
        onSubmit={noop}
      />
    );
  });
  return tree;
}
const um = (tree: renderer.ReactTestRenderer, id: string) => {
  const r = tree.root.findAll((n) => n.props.testID === id && typeof n.type !== "string");
  return r.find((n) => n.props.horizontal || n.props.accessibilityRole === "button") || r[0];
};
const algum = (tree: renderer.ReactTestRenderer, id: string) =>
  tree.root.findAll((n) => n.props.testID === id).length > 0;

describe("grade com setas", () => {
  test("sem sobra lateral, nada de setas", () => {
    const tree = montar();
    const rol = um(tree, "grade-rolagem");
    act(() => {
      rol.props.onLayout({ nativeEvent: { layout: { width: 900 } } });
      rol.props.onContentSizeChange(880, 200);
    });
    expect(algum(tree, "grade-rolagem-setas")).toBe(false);
  });

  test("com sobra: direita anda, esquerda acende depois, fim apaga a direita", () => {
    const tree = montar();
    const rol = um(tree, "grade-rolagem");
    expect(rol.props.showsHorizontalScrollIndicator).not.toBe(false);
    act(() => {
      rol.props.onLayout({ nativeEvent: { layout: { width: 500 } } });
      rol.props.onContentSizeChange(860, 200);
    });
    expect(algum(tree, "grade-rolagem-setas")).toBe(true);
    const esq = () => um(tree, "grade-rolagem-esquerda");
    const dir = () => um(tree, "grade-rolagem-direita");
    expect(esq().props.disabled).toBe(true);
    expect(dir().props.disabled).toBe(false);

    act(() => { dir().props.onPress(); });
    expect(esq().props.disabled).toBe(false);

    act(() => { rol.props.onScroll({ nativeEvent: { contentOffset: { x: 360 } } }); });
    expect(dir().props.disabled).toBe(true);
    expect(esq().props.disabled).toBe(false);
  });
});

describe("regras das setas", () => {
  test("estadoDasSetas", () => {
    expect(estadoDasSetas(0, 0, 900).mostrar).toBe(false);
    expect(estadoDasSetas(0, 900, 901).mostrar).toBe(false);
    expect(estadoDasSetas(0, 500, 860)).toEqual({ mostrar: true, esquerda: false, direita: true });
    expect(estadoDasSetas(180, 500, 860)).toEqual({ mostrar: true, esquerda: true, direita: true });
    expect(estadoDasSetas(360, 500, 860)).toEqual({ mostrar: true, esquerda: true, direita: false });
  });
  test("passoDaRolagem nunca é menor que uma coluna", () => {
    expect(passoDaRolagem(500, 134, 64)).toBe(302);
    expect(passoDaRolagem(150, 134, 64)).toBe(64);
  });
});
