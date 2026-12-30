// ============================================================
// Meu Site · "Pedir confirmação de 18 anos" (card lo-chave-18-anos, 29/12/2026)
//
// Sai ligada na frente Adega e bar e desligada nas outras; depois que a
// lojista mexe, vale a escolha dela. O que não pode acontecer: salvar outra
// coisa da aba transformar a regra da frente em escolha gravada.
// ============================================================
import React from "react";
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
const mockSessao: any = { company: { id: "c1", name: "Loja", plan: "negocio" }, consolidatedView: false };
jest.mock("@/stores/auth", () => ({
  useAuthStore: (sel?: any) => (typeof sel === "function" ? sel(mockSessao) : mockSessao),
}));
jest.mock("@/components/screens/canal/MpGatewayCard", () => ({ MpGatewayCard: () => null }));
jest.mock("@/hooks/usePaymentGateways", () => ({ usePaymentGateways: () => ({ mpGateway: null }) }));

import { TabMeuSite } from "@/components/screens/canal/TabMeuSite";

const NOME = "Pedir confirmação de 18 anos";
const MARCA = 'O cliente marca "Tenho 18 anos ou mais." antes de fazer o pedido.';
const TEXTO = {
  outraDesligada: `Para loja que vende bebida alcoólica ou tabaco. ${MARCA}`,
  ligada: MARCA,
  ligadaDaFrente: `Já vem ligada porque a sua loja é Adega e bar. ${MARCA}`,
  adegaDesligada: "Desligada. Vender bebida alcoólica para menores de 18 anos é proibido, e a conferência fica com a loja.",
};
/** O que o servidor devolve: valor que está valendo, se foi escolha, se a frente pede sozinha. */
const servidor = (vale: boolean, escolhida: boolean, daFrente: boolean) => ({
  require_age_confirmation: vale,
  require_age_confirmation_chosen: escolhida,
  require_age_confirmation_from_segment: daFrente,
});

function montar(config: any, over: any = {}) {
  const salvarRef: any = { current: null };
  const onAlteracoes = jest.fn();
  const saveConfig = over.saveConfig || jest.fn().mockResolvedValue({ config: {} });
  render(
    <TabMeuSite
      config={{ exists: true, slug: "loja", site_name: "Loja", ...config }}
      saveConfig={saveConfig} isSaving={false}
      requestDomain={jest.fn()} isRequestingDomain={false}
      uploadImage={jest.fn()} isUploadingImage={false}
      setupPix={jest.fn()} isSettingUpPix={false}
      onAlteracoes={onAlteracoes} salvarRef={salvarRef} {...over}
    />,
  );
  return { saveConfig, salvarRef, onAlteracoes };
}
const chave = () => screen.UNSAFE_getAllByProps({ accessibilityLabel: NOME })[0];
const virar = (v: boolean) => act(() => { chave().props.onValueChange(v); });

test.each([
  ["outra frente, desligada", servidor(false, false, false), false, TEXTO.outraDesligada],
  ["outra frente, desligada por escolha", servidor(false, true, false), false, TEXTO.outraDesligada],
  ["outra frente, ligada", servidor(true, true, false), true, TEXTO.ligada],
  ["Adega e bar, ligada de saída", servidor(true, false, true), true, TEXTO.ligadaDaFrente],
  ["Adega e bar, ligada por escolha", servidor(true, true, true), true, TEXTO.ligada],
  ["Adega e bar, desligada pela lojista", servidor(false, true, true), false, TEXTO.adegaDesligada],
])("%s", (_n, config, vale, texto) => {
  montar(config);
  expect(screen.getByText(NOME)).toBeTruthy();
  expect(chave().props.value).toBe(vale);
  expect(screen.getByText(texto)).toBeTruthy();
});

test("servidor que não oferece a chave: a linha não aparece e nada vai no salvar", async () => {
  const { saveConfig, salvarRef } = montar({});
  expect(screen.queryByText(NOME)).toBeNull();
  await act(async () => { await salvarRef.current(); });
  expect(saveConfig.mock.calls[0][0]).not.toHaveProperty("require_age_confirmation");
});

test("salvar outra coisa da aba não grava a escolha", async () => {
  const { saveConfig, salvarRef } = montar(servidor(true, false, true));
  fireEvent.changeText(screen.getByPlaceholderText("Ex: Ateliê da Helena · Personalizados"), "Outro nome");
  await act(async () => { await salvarRef.current(); });
  expect(saveConfig.mock.calls[0][0].site_name).toBe("Outro nome");
  expect(saveConfig.mock.calls[0][0]).not.toHaveProperty("require_age_confirmation");
});

test("mexer marca a aba como alterada, troca o texto na hora e o salvar manda a escolha", async () => {
  const saveConfig = jest.fn().mockResolvedValue({ config: servidor(false, true, true) });
  const { salvarRef, onAlteracoes } = montar(servidor(true, false, true), { saveConfig });
  expect(onAlteracoes).toHaveBeenLastCalledWith(false);
  virar(false);
  expect(onAlteracoes).toHaveBeenLastCalledWith(true);
  expect(screen.getByText(TEXTO.adegaDesligada)).toBeTruthy();
  await act(async () => { await salvarRef.current(); });
  expect(saveConfig.mock.calls[0][0].require_age_confirmation).toBe(false);
  expect(onAlteracoes).toHaveBeenLastCalledWith(false);
  // Salvou: um segundo salvar, sem mexer, já não manda de novo.
  await act(async () => { await salvarRef.current(); });
  expect(saveConfig.mock.calls[1][0]).not.toHaveProperty("require_age_confirmation");
});

test("ligar e voltar atrás antes de salvar não deixa nada pendente", () => {
  const { onAlteracoes } = montar(servidor(true, false, true));
  virar(false);
  virar(true);
  expect(onAlteracoes).toHaveBeenLastCalledWith(false);
  expect(screen.getByText(TEXTO.ligadaDaFrente)).toBeTruthy();
});
