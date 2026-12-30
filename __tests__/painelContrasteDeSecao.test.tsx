// Contraste de seção do Painel (29/12/2026): o cartão principal é sólido e tem
// cabeçalho de borda a borda; o de segundo nível é discreto. Nenhum desfoca o
// que está atrás (com o fundo andando, isso derrubava a rolagem).
import React from "react";
import renderer, { act } from "react-test-renderer";
import { StyleSheet, Text } from "react-native";
import { CabecaDoCartao, Cartao } from "@/components/painel-vidro/pecas";
jest.mock("@/stores/auth", () => ({ useAuthStore: () => ({}) }));

import { cabecaDoCartao, cartaoPrincipal, segundoNivel } from "@/components/painel-vidro/tons";
import { CartaoHist } from "@/components/historico-produto/pecas";
import { superficie } from "@/components/screens/configuracoes/casca/cfgVisual";

test("principal com sombra, segundo nível sem, e nenhum com desfoque", () => {
  const p = cartaoPrincipal(28), s = segundoNivel(20);
  for (const e of [p, s]) { expect(e.backdropFilter).toBeUndefined(); expect(e.WebkitBackdropFilter).toBeUndefined(); }
  expect(s.boxShadow).toBeUndefined();
  expect(p.borderColor).not.toBe(s.borderColor);
});

test.each([[false, 22, 64], [true, 16, 56]])("o cabeçalho vai de borda a borda (celular: %s)", async (celular, dentro, altura) => {
  let t: any;
  await act(async () => {
    t = renderer.create(<Cartao nivel="principal" celular={celular} testID="cartao"><CabecaDoCartao celular={celular}><Text>Título</Text></CabecaDoCartao></Cartao>);
  });
  const plano = (e: any) => StyleSheet.flatten(e.props.style) as any;
  const cartao = t.root.findAll((n: any) => n.props.testID === "cartao" && n.props.style)[0];
  const cabeca = t.root.findByType(CabecaDoCartao).findAll((n: any) => n.props.style)[0];
  expect(plano(cartao).padding).toBe(dentro);
  expect(plano(cabeca)).toMatchObject({ marginTop: -dentro, marginHorizontal: -dentro, paddingHorizontal: dentro, minHeight: altura, borderTopLeftRadius: 27 });
  expect(cabecaDoCartao(28, dentro, celular).borderBottomWidth).toBe(1);
});

test.each([[false, 28, 24, 14], [true, 24, 18, 12]])("o cartão do Histórico do produto segue de vidro, sem desfoque (celular: %s)", async (celular, raio, dentro, gap) => {
  let t: any;
  await act(async () => { t = renderer.create(<CartaoHist rotulo="Resultado" celular={celular} testID="hist"><Text>Oi</Text></CartaoHist>); });
  const e = StyleSheet.flatten(t.root.findAll((n: any) => n.props.testID === "hist" && n.props.style)[0].props.style) as any;
  const { backdropFilter, WebkitBackdropFilter, ...vidro } = superficie("glass", raio) as any;
  expect(e).toMatchObject({ ...vidro, padding: dentro, gap, minWidth: 0 });
  expect(e.backdropFilter).toBeUndefined();
  expect(e.WebkitBackdropFilter).toBeUndefined();
});
