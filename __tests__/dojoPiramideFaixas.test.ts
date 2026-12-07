// #1481 — pirâmide de faixas do dojô: Preta no topo, Branca na base,
// mesmo com belt_order antigo (1..9) misturado com o do exame (10..100).
import { agruparPiramidePorFaixa, beltOrderForLabel } from "@/components/karate/dojoAlunos/helpers";

describe("#1481 beltOrderForLabel — mesma escala do backend (beltDisplayRank)", () => {
  test.each([
    ["Branca", 10],
    ["Laranja", 30],
    ["Azul Escuro", 70],
    ["Marrom", 80],
    ["Marrom 3°kyu", 80],
    ["Marrom 2º kyu", 81],
    ["Marrom 1°kyu", 82],
    ["Preta", 91],
    ["Preta 1°", 91],
    ["Preta 3º dan", 93],
  ])("%s → %i", (label, expected) => {
    expect(beltOrderForLabel(label)).toBe(expected);
  });
  test("texto livre → null", () => {
    expect(beltOrderForLabel("Rosa choque")).toBeNull();
    expect(beltOrderForLabel(null)).toBeNull();
  });
});

describe("#1481 agruparPiramidePorFaixa", () => {
  test("dado real de produção: Laranja 30 não passa Preta 9", () => {
    const out = agruparPiramidePorFaixa([
      { belt_label: "Laranja", belt_order: 30, count: 64 },
      { belt_label: "Laranja", belt_order: 3, count: 3 },
      { belt_label: "Preta 1°", belt_order: 9, count: 6 },
      { belt_label: "Preta 1º dan", belt_order: 91, count: 8 },
      { belt_label: "Branca", belt_order: 1, count: 6 },
      { belt_label: "Marrom 1°kyu", belt_order: 8, count: 8 },
      { belt_label: "Marrom 1º kyu", belt_order: 82, count: 6 },
    ]);
    expect(out.map((g) => [g.belt_label, g.count])).toEqual([
      ["Preta 1º dan", 14],
      ["Marrom 1°kyu", 14],
      ["Laranja", 67],
      ["Branca", 6],
    ]);
  });
  test("faixa em texto livre vai pro fim e não funde com as conhecidas", () => {
    const out = agruparPiramidePorFaixa([
      { belt_label: "Rosa", belt_order: null, count: 2 },
      { belt_label: "Branca", belt_order: 10, count: 1 },
      { belt_label: null, belt_order: null, count: 1 },
    ]);
    expect(out[0].belt_label).toBe("Branca");
    expect(out.map((g) => g.belt_label).sort()).toEqual(["Branca", "Rosa", null].sort());
  });
});
