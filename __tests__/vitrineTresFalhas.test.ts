// Três falhas da loja de personalizados (13/12):
//   1. endereço com `#...` aberto de fora caía no login;
//   2. prometia desconto por quantidade em loja sem faixa;
//   3. "Canecas, camisetas e copos e garrafas".
import { ehVitrinePublica } from "@/components/studio/storefront/rotasDaVitrine";
import { listaDeCategorias } from "@/components/studio/storefront/home/regrasDaHome";
import {
  temDescontoPorQuantidade, fraseDoLote, fraseParaEmpresas,
} from "@/components/studio/storefront/loteDaVitrine";

describe("o guarda de login e a âncora na URL", () => {
  // Os segmentos como o expo-router entrega: ele monta `/[slug]#...` e só
  // separa a consulta `?`, então a âncora vem grudada no último segmento.
  it("a home com âncora continua sendo a loja pública", () => {
    expect(ehVitrinePublica(["[slug]#vista=todos"])).toBe(true);
    expect(ehVitrinePublica(["[slug]#cat=", "canecas"])).toBe(true);
    expect(ehVitrinePublica(["[slug]#qualquer"])).toBe(true);
  });

  it("as telas de dentro, com ou sem âncora, também", () => {
    expect(ehVitrinePublica(["[slug]"])).toBe(true);
    expect(ehVitrinePublica(["[slug]", "p", "[id]#topo"])).toBe(true);
  });

  it("rota do painel continua protegida", () => {
    expect(ehVitrinePublica(["studio#vista=todos"])).toBe(false);
    expect(ehVitrinePublica(["(tabs)"])).toBe(false);
    expect(ehVitrinePublica([])).toBe(false);
    expect(ehVitrinePublica(null)).toBe(false);
  });
});

describe("desconto por quantidade só é prometido com faixa", () => {
  const comFaixa = { qty_tiers: [{ discount_pct: 0 }, { discount_pct: 10 }] };
  const semDesconto = { qty_tiers: [{ discount_pct: 0 }] };

  it("vê se alguma peça tem faixa com desconto", () => {
    expect(temDescontoPorQuantidade([{}, comFaixa])).toBe(true);
    expect(temDescontoPorQuantidade([semDesconto, { qty_tiers: null }, {}])).toBe(false);
    expect(temDescontoPorQuantidade(null)).toBe(false);
  });

  it("sem faixa, nenhuma das duas frases fala em desconto", () => {
    expect(fraseDoLote(false)).not.toMatch(/desconto/i);
    expect(fraseParaEmpresas(false)).not.toMatch(/desconto/i);
  });

  it("com faixa, as duas seguem como eram", () => {
    expect(fraseDoLote(true)).toBe(
      "Cole a lista de convidados ou de colaboradores. Cada linha vira uma peça personalizada e o desconto por quantidade cai sozinho.",
    );
    expect(fraseParaEmpresas(true)).toBe(
      "Cole a lista de nomes. Cada linha vira uma peça personalizada, o desconto por quantidade cai sozinho e você recebe um mockup por pessoa para aprovar.",
    );
  });
});

describe("lista de categorias com nome composto", () => {
  it("não empilha dois 'e'", () => {
    expect(listaDeCategorias(["Canecas", "Camisetas", "Copos e garrafas"]))
      .toBe("Canecas, camisetas, copos e garrafas");
    expect(listaDeCategorias(["Canecas", "Copos e garrafas", "Azulejos"]))
      .toBe("Canecas, copos e garrafas, azulejos");
    expect(listaDeCategorias(["Canecas", "Copos e garrafas"]))
      .toBe("Canecas, copos e garrafas");
  });

  it("composta no começo mantém o 'e' do fim", () => {
    expect(listaDeCategorias(["Copos e garrafas", "Canecas", "Camisetas"]))
      .toBe("Copos e garrafas, canecas e camisetas");
  });

  it("sem composta, nada muda", () => {
    expect(listaDeCategorias(["Canecas", "Camisetas", "Copos"])).toBe("Canecas, camisetas e copos");
    expect(listaDeCategorias(["Canecas"])).toBe("Canecas");
  });
});
