// ============================================================
// Entrega · pedido mínimo e taxa por bairro (tq-45 e tq-46, 29/12/2026)
//
// As regras puras (nome repetido, valor digitado) e a aba de verdade: o que
// vai no corpo do salvar e quando os campos aparecem.
// ============================================================
import React from "react";
import { StyleSheet } from "react-native";
import { render, screen, fireEvent, configure, act } from "@testing-library/react-native";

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

import { TabEntrega } from "@/components/screens/canal/TabEntrega";
import { avisosDosBairros, bairrosParaSalvar, escreverValor, lerValor, linhasDosBairros } from "@/components/screens/canal/entrega";

const linha = (nome: string, taxa: string, tempo = "") => ({ nome, taxa, tempo });

describe("regras", () => {
  test("lê o valor como a lojista digita", () => {
    expect(["12", "12,5", "12.50", "1.200,50", "1.200", "R$ 6", "0,00"].map(lerValor)).toEqual([12, 12.5, 12.5, 1200.5, 1200, 6, 0]);
    expect(["", "  ", "abc", "-3"].map(lerValor)).toEqual([null, null, null, null]);
  });
  test("escreve o valor com ponto no milhar, e lê de volta igual", () => {
    expect([7, 1200.5, 1234567, 0, null].map(escreverValor)).toEqual(["7,00", "1.200,50", "1.234.567,00", "0,00", ""]);
    expect(linhasDosBairros([{ name: "Centro", fee: 1200.5, eta: null }])[0].taxa).toBe("1.200,50");
    expect(lerValor(escreverValor(1200.5))).toBe(1200.5);
  });
  test("repetido não olha acento, maiúscula nem espaço: avisa e fica fora do salvar", () => {
    const linhas = [linha("São José", "8,50", " 35 a  50 min "), linha(" sao  JOSE", "1"), linha("Centro", "6")];
    expect(avisosDosBairros(linhas)).toEqual(["", "Este bairro já está na lista. Esta linha não foi salva.", ""]);
    expect(bairrosParaSalvar(linhas)).toEqual([
      { name: "São José", fee: 8.5, eta: "35 a 50 min" }, { name: "Centro", fee: 6, eta: null },
    ]);
  });
  test("linha sem nome ou sem taxa avisa; linha vazia não reclama; nenhuma é salva", () => {
    const linhas = [linha("Centro", ""), linha("", "5"), linha("", "")];
    expect(avisosDosBairros(linhas)).toEqual(["Preencha a taxa. Para entrega grátis, use 0,00.", "Escreva o nome do bairro.", ""]);
    expect(bairrosParaSalvar(linhas)).toEqual([]);
  });
  test("vai e volta sem mudar", () => {
    const lista = [{ name: "Centro", fee: 6, eta: null }, { name: "Vila", fee: 0, eta: "1 h" }];
    expect(bairrosParaSalvar(linhasDosBairros(lista))).toEqual(lista);
  });
});

describe("a aba", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  const BASE = {
    pickup_enabled: true, delivery_enabled: true, delivery_fee: 7, delivery_pricing_mode: "flat",
    delivery_neighborhoods: [] as any[], delivery_min_order_amount: null as number | null,
  };
  function montar(config: any = {}, extra: any = {}) {
    const saveConfig = jest.fn().mockResolvedValue({});
    const arvore = (c: any) => <TabEntrega config={{ ...BASE, ...c }} saveConfig={saveConfig} isSaving={false} {...extra} />;
    const { rerender } = render(arvore(config));
    return { saveConfig, trocar: (c: any) => rerender(arvore(c)) };
  }
  const passar = () => act(() => { jest.advanceTimersByTime(900); });
  const digitar = (rotulo: string, v: string) => fireEvent.changeText(screen.getByLabelText(rotulo), v);
  const CENTRO = { name: "Centro", fee: 6, eta: "25 a 40 min" };

  test("faixa por distância: dá para digitar 12,50 e 2,5 km, tecla por tecla", () => {
    const base = { delivery_pricing_mode: "distance", delivery_distance_tiers: [{ max_km: 5, fee: 0 }] };
    const { saveConfig, trocar } = montar(base);
    for (const v of ["1", "12", "12,", "12,5", "12,50"]) {
      digitar("Taxa da faixa 1", v);
      expect(screen.getByLabelText("Taxa da faixa 1").props.value).toBe(v);
    }
    for (const v of ["", "2", "2,", "2,5"]) digitar("Distância da faixa 1", v);
    passar();
    expect(saveConfig).toHaveBeenLastCalledWith({ delivery_distance_tiers: [{ max_km: 2.5, fee: 12.5 }] });
    expect(screen.getByText(/Exemplo: Até 2,5 km = R\$12,50/)).toBeTruthy();
    // A resposta do salvamento não mexe no texto; valor vindo de fora, sim.
    digitar("Taxa da faixa 1", "12,5");
    trocar({ ...base, delivery_distance_tiers: [{ fee: 12.5, max_km: 2.5 }] });
    expect(screen.getByLabelText("Taxa da faixa 1").props.value).toBe("12,5");
    trocar({ ...base, delivery_distance_tiers: [{ fee: 1300, max_km: 8 }] });
    expect(screen.getByLabelText("Taxa da faixa 1").props.value).toBe("1.300,00");
    expect(screen.getByLabelText("Distância da faixa 1").props.value).toBe("8");
  });
  test("taxa única: 7.50 é sete e cinquenta, e valor pela metade não é salvo", () => {
    const { saveConfig, trocar } = montar();
    const campo = () => screen.getByDisplayValue(/^(7|abc)/);
    fireEvent.changeText(campo(), "7.50"); passar();
    expect(saveConfig).toHaveBeenLastCalledWith({ delivery_fee: 7.5 });
    trocar({ delivery_fee: 7.5 });
    expect(campo().props.value).toBe("7.50");
    fireEvent.changeText(campo(), "abc"); passar();
    expect(saveConfig).toHaveBeenCalledTimes(1);
  });

  test("servidor que ainda não conhece os campos, e a vitrine Studio: tela de sempre", () => {
    montar({ delivery_neighborhoods: undefined });
    expect(screen.queryByText("Por bairro")).toBeNull();
    expect(screen.queryByText("Pedido mínimo")).toBeNull();
    screen.unmount();
    montar({ delivery_pricing_mode: "neighborhood", delivery_neighborhoods: [CENTRO] }, { vitrine: "studio" });
    expect(screen.queryByText("Por bairro")).toBeNull();
    expect(screen.queryByText("Pedido mínimo")).toBeNull();
    expect(screen.getByText("Taxa de entrega")).toBeTruthy();
  });

  test("pedido mínimo: salva o valor, e vazio tira", () => {
    const { saveConfig } = montar();
    digitar("Pedido mínimo", "40"); passar();
    expect(saveConfig).toHaveBeenLastCalledWith({ delivery_min_order_amount: 40 });
    digitar("Pedido mínimo", ""); passar();
    expect(saveConfig).toHaveBeenLastCalledWith({ delivery_min_order_amount: null });
  });

  test("escolher Por bairro só vale com o primeiro bairro pronto", () => {
    const { saveConfig } = montar();
    fireEvent.press(screen.getByText("Por bairro"));
    expect(screen.getByText("Adicione o primeiro bairro. Até lá, a loja continua cobrando como antes.")).toBeTruthy();
    fireEvent.press(screen.getByText("Adicionar bairro"));
    digitar("Nome do bairro 1", "Centro"); passar();
    expect(saveConfig.mock.calls.every(([c]) => c.delivery_pricing_mode !== "neighborhood" && !c.delivery_neighborhoods)).toBe(true);
    digitar("Taxa de Centro", "6"); digitar("Tempo de Centro", "25 a 40 min"); passar();
    expect(saveConfig).toHaveBeenLastCalledWith({ delivery_neighborhoods: [CENTRO], delivery_pricing_mode: "neighborhood" });
  });

  test("a resposta do salvamento não apaga a linha que ainda está sendo digitada", () => {
    const { saveConfig, trocar } = montar({ delivery_pricing_mode: "neighborhood", delivery_neighborhoods: [CENTRO] });
    digitar("Taxa de Centro", "7"); passar();
    fireEvent.press(screen.getByText("Adicionar bairro"));
    digitar("Nome do bairro 2", "Vi");
    trocar({ delivery_pricing_mode: "neighborhood", delivery_neighborhoods: [{ ...CENTRO, fee: 7 }] });
    expect(screen.getByLabelText("Nome do bairro 2").props.value).toBe("Vi");
    expect(saveConfig).toHaveBeenCalledTimes(1);
  });

  test("repetido avisa na linha e não é salvo", () => {
    const { saveConfig } = montar({ delivery_pricing_mode: "neighborhood", delivery_neighborhoods: [CENTRO] });
    fireEvent.press(screen.getByText("Adicionar bairro"));
    digitar("Nome do bairro 2", "CENTRO"); digitar("Taxa de CENTRO", "9"); passar();
    expect(screen.getByText("Este bairro já está na lista. Esta linha não foi salva.")).toBeTruthy();
    expect(saveConfig.mock.calls.at(-1)![0].delivery_neighborhoods).toEqual([CENTRO]);
  });

  test("tirar o último bairro avisa que a loja fica sem entrega", () => {
    const { saveConfig } = montar({ delivery_pricing_mode: "neighborhood", delivery_neighborhoods: [CENTRO] });
    fireEvent.press(screen.getByLabelText("Tirar o bairro Centro")); passar();
    expect(saveConfig).toHaveBeenLastCalledWith({ delivery_neighborhoods: [] });
    expect(screen.getByText("Sem nenhum bairro, a loja fica sem entrega. Adicione um bairro ou escolha outro modo de cobrança.")).toBeTruthy();
  });

  test("tirar o único bairro pronto com outro pela metade também salva", () => {
    const { saveConfig } = montar({ delivery_pricing_mode: "neighborhood", delivery_neighborhoods: [CENTRO] });
    fireEvent.press(screen.getByText("Adicionar bairro"));
    digitar("Nome do bairro 2", "Vila"); passar();
    fireEvent.press(screen.getByLabelText("Tirar o bairro Centro")); passar();
    expect(saveConfig).toHaveBeenLastCalledWith({ delivery_neighborhoods: [] });
  });

  test("refazendo a taxa do único bairro: a lista salva ainda vale, não diz que a loja ficou sem entrega", () => {
    montar({ delivery_pricing_mode: "neighborhood", delivery_neighborhoods: [CENTRO] });
    digitar("Taxa de Centro", ""); passar();
    expect(screen.getByText("Preencha a taxa. Para entrega grátis, use 0,00.")).toBeTruthy();
    expect(screen.queryByText(/fica sem entrega/)).toBeNull();
  });

  test("Adicionar bairro leva o cursor ao nome da linha nova", () => {
    montar({ delivery_pricing_mode: "neighborhood", delivery_neighborhoods: [CENTRO] });
    expect(screen.getByLabelText("Nome do bairro 1").props.autoFocus).toBe(false);
    fireEvent.press(screen.getByText("Adicionar bairro"));
    expect(screen.getByLabelText("Nome do bairro 2").props.autoFocus).toBe(true);
    expect(screen.getByLabelText("Tirar este bairro")).toBeTruthy();
  });

  test("no celular, um cartão por bairro; no computador, uma linha", () => {
    montar({ delivery_pricing_mode: "neighborhood", delivery_neighborhoods: [CENTRO] });
    const achar = (id: string) => screen.UNSAFE_getAllByProps({ testID: id })[0];
    const medir = (width: number) => act(() => achar("bairros").props.onLayout({ nativeEvent: { layout: { width } } }));
    const estilo = () => StyleSheet.flatten(achar("bairro-0").props.style);
    medir(300);
    expect(estilo()).toMatchObject({ marginTop: 12, borderWidth: 1 });
    medir(700);
    expect(estilo()).toEqual({ marginTop: 8 });
  });

  test("trocar de modo manda só o modo: a lista e as faixas ficam", () => {
    const { saveConfig } = montar({ delivery_pricing_mode: "neighborhood", delivery_neighborhoods: [CENTRO] });
    fireEvent.press(screen.getByText("Taxa única")); passar();
    expect(saveConfig).toHaveBeenLastCalledWith({ delivery_pricing_mode: "flat" });
    fireEvent.press(screen.getByText("Por bairro")); passar();
    expect(saveConfig).toHaveBeenLastCalledWith({ delivery_pricing_mode: "neighborhood" });
  });
});
