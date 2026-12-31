// Caderno de fiado no celular (31/12/2026): valor e dia inteiros na linha de
// conferir, e nada para tocar menor que 44 px na montagem da equipe.
import React from "react";
import renderer, { act } from "react-test-renderer";

let mockLargura = 390;
jest.mock("react-native", () => ({ ...jest.requireActual("react-native-web"), useWindowDimensions: () => ({ width: mockLargura, height: 844 }) }));

jest.mock("@/stores/auth", () => ({ useAuthStore: () => ({}) }));

import { useToque } from "@/components/admin/fotos/toque";
import { coluna, medirColunas, nomeNaoCabe } from "@/components/screens/crediario/caderno/LinhaDoCaderno";

const l = (valor: string, vence: string) => ({ valor, vence });

describe("as colunas de conferir no celular", () => {
  test("valor curto e dia sem o ano deixam o espaço para o nome", () => {
    expect(medirColunas(null, [l("60,00", "10/02")])).toEqual({ valor: 76, vence: 64 });
  });
  test("valor grande, dia com o ano e dia em branco cabem inteiros", () => {
    // Medido no navegador com a DM Sans de 16: "20/02" tem 47 px, "30/08/26" tem 74 e "888.888,88", 88;
    // mais 14 de borda e respiro. Com a fonte reserva os números são menores e a data saía cortada.
    expect(medirColunas(null, [l("60,00", "20/02")])!.vence).toBeGreaterThanOrEqual(61);
    expect(medirColunas(null, [l("888.888,88", "10/02")])!.valor).toBeGreaterThanOrEqual(102);
    expect(medirColunas(null, [l("12.345,67", "10/02")])!.valor).toBeGreaterThanOrEqual(90);
    expect(medirColunas(null, [l("60,00", "30/08/26")])!.vence).toBeGreaterThanOrEqual(88);
    expect(medirColunas(null, [l("60,00", "")])!.vence).toBeGreaterThanOrEqual(77);
  });
  test("a coluna não encolhe enquanto a pessoa digita", () => {
    const larga = medirColunas(null, [l("12.345,67", "15/11/26")]);
    expect(medirColunas(larga, [l("6,00", "10/02")])).toEqual(larga);
  });
  test("nome que não cabe vai inteiro embaixo; no computador, nunca", () => {
    const larga = medirColunas(null, [l("12.345,67", "15/11/26")]);
    expect([nomeNaoCabe("Marcos", larga, 360), nomeNaoCabe("Marcos", larga, 390)]).toEqual([true, false]);
    expect(nomeNaoCabe("Dona Cida do bairro de cima", larga, 390)).toBe(true);
    expect(nomeNaoCabe("Dona Cida do bairro de cima", null, 1440)).toBe(false);
  });
  test("sem medida (computador), valem as proporções do mockup", () => {
    expect([coluna("nome"), coluna("valor"), coluna("vence")].map((c) => c.flexGrow)).toEqual([1.5, 1, 0.8]);
  });
});

describe("o tamanho do toque na equipe", () => {
  const ler = (largura: number) => {
    mockLargura = largura;
    let r: any;
    const Le = () => { const { celular, toque } = useToque(); r = [celular, toque(36), toque(54)]; return null; };
    act(() => { renderer.create(<Le />); });
    return r;
  };
  test("44 no celular; a medida de sempre no computador", () => {
    expect(ler(390)).toEqual([true, 44, 54]);
    expect(ler(1440)).toEqual([false, 36, 54]);
  });
});
