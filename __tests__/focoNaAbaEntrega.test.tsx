// ============================================================
// Entrega · o campo em foco (29/12/2026)
//
// Todo campo da aba troca o contorno preto do navegador por borda violeta e
// halo leve, como no checkout da loja. Passar de campo em campo com o Tab
// continua mostrando onde a pessoa está.
// ============================================================
import React from "react";
import { StyleSheet } from "react-native";
import { render, screen, fireEvent, configure } from "@testing-library/react-native";

configure({
  hostComponentNames: {
    text: "div", textInput: "input", image: "img",
    switch: "input", scrollView: "div", modal: "div",
  },
} as any);
jest.mock("react-native-svg", () => {
  const R = require("react");
  const stub = (nome: string) => (props: any) => R.createElement(nome, props, props.children);
  return {
    __esModule: true, default: stub("Svg"), Svg: stub("Svg"), Path: stub("Path"),
    Circle: stub("Circle"), Rect: stub("Rect"), Ellipse: stub("Ellipse"), G: stub("G"),
    Defs: stub("Defs"), LinearGradient: stub("LinearGradient"), Stop: stub("Stop"),
  };
});
jest.mock("@/components/Toast", () => ({ toast: { show: jest.fn(), error: jest.fn(), success: jest.fn(), info: jest.fn() } }));

import { TextInput } from "react-native";
import { TabEntrega } from "@/components/screens/canal/TabEntrega";
import { CampoComFoco, MolduraDoCampo } from "@/components/screens/canal/focoDoCampo";
import { Field } from "@/components/screens/canal/shared";

const VIOLETA = "#7c3aed";
const HALO = "0 0 0 3px rgba(124,58,237,0.15)";
const estilo = (el: any): any => StyleSheet.flatten(el.props.style);

const montar = (config: any) => render(
  <TabEntrega saveConfig={jest.fn().mockResolvedValue({})} isSaving={false} config={{
    pickup_enabled: true, delivery_enabled: true, delivery_fee: 7, delivery_neighborhoods: [], ...config,
  }} />,
);

/** Todos os campos da aba, com a caixa que acende: a do próprio campo ou a moldura em volta. */
function campos() {
  return screen.UNSAFE_getAllByType(TextInput as any).map((campo: any) => {
    let pai = campo.parent;
    while (pai && pai.type !== CampoComFoco && pai.type !== MolduraDoCampo && pai.type !== TabEntrega) pai = pai.parent;
    return { campo, dono: pai };
  });
}

test.each([
  ["taxa única", { delivery_pricing_mode: "flat" }, 1 + 1 + 1 + 1 + 1 + 1 + 14],
  ["por distância", { delivery_pricing_mode: "distance", delivery_distance_tiers: [{ max_km: 5, fee: 10 }] }, 2 + 3 + 3 + 14],
  ["por bairro", { delivery_pricing_mode: "neighborhood", delivery_neighborhoods: [{ name: "Centro", fee: 6, eta: null }] }, 2 + 3 + 3 + 14],
])("%s: nenhum campo com o contorno do navegador; todos com quem acenda", (_n, config, quantos) => {
  montar(config);
  const todos = campos();
  expect(todos).toHaveLength(quantos);
  todos.forEach(({ campo, dono }) => {
    expect(estilo(campo).outlineStyle).toBe("none");
    expect([CampoComFoco, MolduraDoCampo]).toContain(dono.type);
  });
});

test("campo com a própria borda: acende ao entrar e apaga ao sair", () => {
  const onBlur = jest.fn();
  render(<Field comFoco label="Tempo" value="" onChange={() => {}} onBlur={onBlur} />);
  const campo = () => screen.UNSAFE_getByType(TextInput as any);
  const antes = estilo(campo());
  expect(antes.boxShadow).toBeUndefined();
  fireEvent(campo(), "focus", {});
  expect(estilo(campo())).toMatchObject({ borderColor: VIOLETA, boxShadow: HALO });
  fireEvent(campo(), "blur", {});
  expect(estilo(campo())).toEqual(antes);
  expect(onBlur).toHaveBeenCalledTimes(1);
});

test("horário inválido: a borda vermelha não some no foco", () => {
  render(<CampoComFoco style={{ borderColor: "#ccc" }} erro={{ borderColor: "red" }} value="" />);
  const campo = () => screen.UNSAFE_getByType(TextInput as any);
  fireEvent(campo(), "focus", {});
  expect(estilo(campo())).toMatchObject({ borderColor: "red", boxShadow: HALO });
});

test("nas outras abas o campo fica como era", () => {
  render(<Field label="Nome" value="" onChange={() => {}} />);
  expect(screen.UNSAFE_queryAllByType(CampoComFoco)).toHaveLength(0);
  expect(estilo(screen.UNSAFE_getByType(TextInput as any)).outlineStyle).toBeUndefined();
});
