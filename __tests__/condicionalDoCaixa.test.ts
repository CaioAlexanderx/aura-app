// ============================================================
// Condicional a partir do Caixa (29/11/2026): as regras puras.
//   - quem vê Opções › Condicional (interruptor + trava/módulo + loja);
//   - o carrinho vira as peças da condicional, uma unidade por linha;
//   - o passo em que a Nova abre (Cliente, Peças ou Prazo).
// ============================================================
import {
  lerCondicionalEnabled, condicionalNoMenuDoCaixa, pecasDoCarrinho, primeiroPassoDoCaixa, frasePecasDoCaixa,
  linhaEhPecaDaCondicional, passoDepoisDaCliente,
} from "@/utils/condicionalDoCaixa";

const UUID_A = "11111111-2222-3333-4444-555555555555";
const UUID_B = "99999999-8888-7777-6666-555555555555";
const ehCatalogo = (id: string) => /^[0-9a-f-]{36}$/.test(id);

describe("lerCondicionalEnabled", () => {
  it("só true liga (undefined = backend antigo)", () => {
    expect(lerCondicionalEnabled({ condicional_enabled: true })).toBe(true);
    expect(lerCondicionalEnabled({ condicional_enabled: false })).toBe(false);
    expect(lerCondicionalEnabled({ condicional_enabled: "true" })).toBe(false);
    expect(lerCondicionalEnabled({})).toBe(false);
    expect(lerCondicionalEnabled(null)).toBe(false);
    expect(lerCondicionalEnabled(undefined)).toBe(false);
  });
});

describe("condicionalNoMenuDoCaixa", () => {
  const ok = { liberadaComModulo: true, settings: { condicional_enabled: true }, companyId: "loja-1" };
  it("tudo certo: aparece", () => { expect(condicionalNoMenuDoCaixa(ok)).toBe(true); });
  it("interruptor desligado: some, mesmo liberada", () => {
    expect(condicionalNoMenuDoCaixa({ ...ok, settings: { condicional_enabled: false } })).toBe(false);
    expect(condicionalNoMenuDoCaixa({ ...ok, settings: {} })).toBe(false);
  });
  it("trava ou módulo faltando: some, mesmo com o interruptor ligado", () => {
    expect(condicionalNoMenuDoCaixa({ ...ok, liberadaComModulo: false })).toBe(false);
  });
  it("comanda sendo cobrada no carrinho: some (a comanda ficaria aberta com as mesmas peças)", () => {
    expect(condicionalNoMenuDoCaixa({ ...ok, comandaNoCarrinho: true })).toBe(false);
    expect(condicionalNoMenuDoCaixa({ ...ok, comandaNoCarrinho: false })).toBe(true);
  });
  it("consolidado, sem loja ou demonstração: some", () => {
    expect(condicionalNoMenuDoCaixa({ ...ok, consolidado: true })).toBe(false);
    expect(condicionalNoMenuDoCaixa({ ...ok, companyId: null })).toBe(false);
    expect(condicionalNoMenuDoCaixa({ ...ok, isDemo: true })).toBe(false);
  });
});

describe("pecasDoCarrinho", () => {
  it("uma unidade por linha: a quantidade 3 vira 3 peças, com a variante e o preço do dinheiro", () => {
    const pecas = pecasDoCarrinho([
      { productId: UUID_A + "__" + UUID_B, name: "Vestido", price: 200, qty: 2, cashPrice: 189.9 },
      { productId: UUID_B, name: "Brinco", price: 69.9, qty: 1 },
    ], ehCatalogo);
    expect(pecas).toHaveLength(3);
    expect(pecas[0]).toMatchObject({ productId: UUID_A, variantId: UUID_B, nome: "Vestido", preco: 189.9 });
    expect(pecas[1]).toMatchObject({ productId: UUID_A, variantId: UUID_B, preco: 189.9 });
    expect(pecas[2]).toMatchObject({ productId: UUID_B, variantId: null, preco: 69.9 });
    expect(new Set(pecas.map((p) => p.chave)).size).toBe(3);
  });

  it("linha avulsa sem cadastro (frete, taxa) não é peça", () => {
    expect(pecasDoCarrinho([{ productId: "frete-1", name: "Frete", price: 10, qty: 1 }], ehCatalogo)).toEqual([]);
  });
});

describe("produto por peso ou medida fica fora da condicional", () => {
  it("kg, litro, metro, m², e quantidade quebrada: não são peça", () => {
    for (const unit of ["kg", "KG", "g", "l", "ml", "m", "m²", "m3", "ton", "mlh"]) {
      expect(linhaEhPecaDaCondicional({ productId: UUID_A, name: "Granel", price: 10, qty: 2, unit }, ehCatalogo)).toBe(false);
    }
    expect(linhaEhPecaDaCondicional({ productId: UUID_A, name: "Queijo", price: 10, qty: 0.35, unit: "un" }, ehCatalogo)).toBe(false);
    expect(linhaEhPecaDaCondicional({ productId: UUID_A, name: "Queijo", price: 10, qty: 1.5 }, ehCatalogo)).toBe(false);
  });
  it("peça inteira (un, pç, par, sem unidade) continua peça", () => {
    for (const unit of ["un", "pç", "par", "cx", null, undefined, ""]) {
      expect(linhaEhPecaDaCondicional({ productId: UUID_A, name: "Blusa", price: 10, qty: 3, unit: unit as any }, ehCatalogo)).toBe(true);
    }
  });
  it("pecasDoCarrinho deixa a linha por peso de fora e leva as peças", () => {
    const pecas = pecasDoCarrinho([
      { productId: UUID_A, name: "Blusa", price: 100, qty: 2, unit: "un" },
      { productId: UUID_B, name: "Tecido a granel", price: 20, qty: 1.5, unit: "m" },
      { productId: "frete-1", name: "Frete", price: 10, qty: 1 },
    ], ehCatalogo);
    expect(pecas).toHaveLength(2);
    expect(pecas.every((p) => p.productId === UUID_A)).toBe(true);
  });
});

describe("primeiroPassoDoCaixa", () => {
  const cliente = { id: "c-1", name: "Marina", phone: "11988880142" };
  it("sem cliente: Cliente", () => { expect(primeiroPassoDoCaixa(null, false)).toBe(1); });
  it("sem cliente e com peça barrada: ainda Cliente primeiro", () => { expect(primeiroPassoDoCaixa(null, true)).toBe(1); });
  it("com cliente: Prazo e conferência", () => { expect(primeiroPassoDoCaixa(cliente, false)).toBe(3); });
  it("com cliente e peça que não pode sair: Peças", () => { expect(primeiroPassoDoCaixa(cliente, true)).toBe(2); });
});

describe("passoDepoisDaCliente (achado 1 da Nina, 29/11)", () => {
  it("vinda do Caixa, com as peças já preenchidas: Prazo (3), não Peças", () => { expect(passoDepoisDaCliente(true, false)).toBe(3); });
  it("vinda do Caixa, com peça que não pode sair: Peças (2)", () => { expect(passoDepoisDaCliente(true, true)).toBe(2); });
  it("na Nova de Vendas (sem Caixa): sempre Peças (2)", () => {
    expect(passoDepoisDaCliente(false, false)).toBe(2);
    expect(passoDepoisDaCliente(false, true)).toBe(2);
  });
});

describe("frasePecasDoCaixa", () => {
  it("singular e plural", () => {
    expect(frasePecasDoCaixa(1)).toBe("1 peça");
    expect(frasePecasDoCaixa(2)).toBe("2 peças");
  });
});
