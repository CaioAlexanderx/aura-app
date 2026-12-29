// Contraste de seção do Painel (29/12/2026): o cartão principal é sólido e tem
// cabeçalho de borda a borda; o de segundo nível é discreto. Nenhum desfoca o
// que está atrás (com o fundo andando, isso derrubava a rolagem).
import React from "react";
import renderer, { act } from "react-test-renderer";
import { StyleSheet, Text } from "react-native";
import { CabecaDoCartao, Cartao } from "@/components/painel-vidro/pecas";
import { cabecaDoCartao, cartaoPrincipal, segundoNivel } from "@/components/painel-vidro/tons";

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
