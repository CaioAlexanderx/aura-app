// 28/09/2026 — Qbonita: 54 de 55 produtos com custo zero. O card "Valor em
// estoque" (Σ estoque × custo) mostrava R$ 250 num estoque de R$ 20.785 a
// preço de venda. O resumo passa a trazer os dois valores e quantos produtos
// estão sem custo.
jest.mock("@/services/api", () => ({ companiesApi: {} }));
jest.mock("@/stores/auth", () => ({ useAuthStore: () => ({}) }));
jest.mock("@/components/Toast", () => ({ toast: {} }));

import { mapApiProduct } from "@/hooks/useProducts";
import { resumoValorEstoque, legendaValorEstoque, margemDoItem, pecasEmEstoque } from "@/utils/valorEstoque";

const fmt = (n: number) => "R$ " + n.toFixed(2).replace(".", ",");

describe("resumoValorEstoque", () => {
  it("soma a custo e a preço de venda e conta os produtos sem custo", () => {
    const r = resumoValorEstoque([
      { stock: 2, cost: 125, price: 199 },
      { stock: 3, cost: 0, price: 89 },
      { stock: 1, cost: 0, price: 150 },
    ]);
    expect(r.custo).toBe(250);
    expect(r.venda).toBe(2 * 199 + 3 * 89 + 150);
    expect(r.semCusto).toBe(2);
  });

  it("produto sem peças não conta como 'sem custo' nem entra nas somas", () => {
    const r = resumoValorEstoque([{ stock: 0, cost: 0, price: 50 }]);
    expect(r).toEqual({ custo: 0, venda: 0, semCusto: 0 });
  });

  it("estoque negativo não abate o valor, e serviço fica de fora", () => {
    const r = resumoValorEstoque([
      { stock: -2, cost: 10, price: 20 },
      { stock: 5, cost: 0, price: 80, unit: "srv" },
      { stock: 1, cost: 10, price: 20 },
    ]);
    expect(r).toEqual({ custo: 10, venda: 20, semCusto: 0 });
  });
});

// 29/12/2026 (qa-pf-03): custo e preço só nas apresentações, e um tester de 1 un.
describe("produto com variações", () => {
  const daApi = {
    id: "p1", name: "Perfume", price: 0, cost_price: 0, stock_qty: 0, has_variants: true, variants_stock_total: 4,
    variants_cost_value: 400, variants_sale_value: 1000, variants_missing_cost: false, variants_margin_pct: 60,
  };

  it("vale a soma das variações, sem contar como 'sem custo', e a margem é a delas", () => {
    const p = mapApiProduct(daApi);
    expect(p.stock).toBe(4);
    expect(resumoValorEstoque([p, { stock: 2, cost: 10, price: 20 }])).toEqual({ custo: 420, venda: 1040, semCusto: 0 });
    expect(margemDoItem(p)).toBe(60);
  });

  it("variação que se vende sem custo: o produto conta uma vez", () => {
    const p = mapApiProduct({ ...daApi, variants_missing_cost: true, variants_margin_pct: null });
    expect(resumoValorEstoque([p]).semCusto).toBe(1);
    expect(margemDoItem(p)).toBeNull();
  });

  it("sem os campos (sem internet, servidor antigo) ou sem variações: a conta do produto, sem chave nova", () => {
    const semCampos = mapApiProduct({ id: "p2", name: "Camiseta", price: 50, cost_price: 20, has_variants: true, variants_stock_total: 3 });
    const simples = mapApiProduct({ id: "p3", name: "Caneca", price: 50, cost_price: 20, stock_qty: 3 });
    for (const p of [semCampos, simples]) {
      expect("valorDasVariacoes" in p).toBe(false);
      expect(resumoValorEstoque([p])).toEqual({ custo: 60, venda: 150, semCusto: 0 });
      expect(margemDoItem(p)).toBe(60);
    }
  });
});

// 29/12/2026: o kit na hora somava o "Dá para montar" a preço de venda.
describe("kit", () => {
  const caneca = mapApiProduct({ id: "p1", name: "Caneca", price: 50, cost_price: 20, stock_qty: 6 });
  const naHora = mapApiProduct({ id: "k1", name: "Kit", price: 300, cost_price: 0, stock_qty: 6, kit_modo: "na_hora" });
  const pronto = mapApiProduct({ id: "k2", name: "Kit pronto", price: 300, cost_price: 80, stock_qty: 2, kit_modo: "pronto" });

  it("montado na hora: fora do valor, do 'sem custo' e das unidades; os itens dele já contam", () => {
    expect(resumoValorEstoque([caneca, naHora])).toEqual({ custo: 120, venda: 300, semCusto: 0 });
    expect([caneca, naHora].map(pecasEmEstoque)).toEqual([6, 0]);
    expect(naHora.stock).toBe(6); // a lista segue mostrando o que dá para montar
  });

  it("pronto: tem estoque próprio e conta como produto", () => {
    expect(resumoValorEstoque([caneca, pronto])).toEqual({ custo: 280, venda: 900, semCusto: 0 });
    expect(pecasEmEstoque(pronto)).toBe(2);
  });
});

describe("legendaValorEstoque", () => {
  it("todos com custo: só o valor de venda", () => {
    expect(legendaValorEstoque({ custo: 10, venda: 20, semCusto: 0 }, fmt)).toBe("R$ 20,00 a preço de venda");
  });

  it("com produtos sem custo: avisa quantos", () => {
    expect(legendaValorEstoque({ custo: 250, venda: 20785, semCusto: 54 }, fmt))
      .toBe("R$ 20785,00 a preço de venda · 54 produtos sem custo");
    expect(legendaValorEstoque({ custo: 0, venda: 10, semCusto: 1 }, fmt)).toMatch(/1 produto sem custo$/);
  });

  it("respeita a máscara de valores ocultos (o fmt vem de fora)", () => {
    expect(legendaValorEstoque({ custo: 0, venda: 10, semCusto: 0 }, () => "R$ •••")).toBe("R$ ••• a preço de venda");
  });
});
