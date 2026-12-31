// A leitura do que foi digitado no campo da busca do Caixa (31/12/2026).
// Só a função pura: a tela está em caixaQuantidadeAntesDoProduto.
import {
  lerBusca, lerNumero, escreverNumero, termoDaBusca, conferirNumero, conferirQuantidade, conferirDoItem,
  tituloDaPrevia, somarQuantidade, TEXTOS_DA_QUANTIDADE as T,
} from "@/utils/quantidadeNaBusca";

const LOJA = ["4680", "4681", "43", "9*12", "5000"];
const tem = (c: string) => LOJA.includes(c);
const ler = (t: string) => lerBusca(t, tem);

describe("lerBusca", () => {
  test.each([
    ["", { tipo: "vazio" }],
    ["   ", { tipo: "vazio" }],
    ["4680", { tipo: "produto", texto: "4680", n: null }],
    ["cabo 2,5", { tipo: "produto", texto: "cabo 2,5", n: null }],
    ["3*", { tipo: "quantidade", n: 3, pronta: true }],
    [" 3 * ", { tipo: "quantidade", n: 3, pronta: true }],
    ["*3", { tipo: "quantidade", n: 3, pronta: false }],
    ["2,5*", { tipo: "quantidade", n: 2.5, pronta: true }],
    ["3*4681", { tipo: "produto", texto: "4681", n: 3 }],
    ["3*interruptor simples", { tipo: "produto", texto: "interruptor simples", n: 3 }],
    ["4681*3", { tipo: "produto", texto: "4681", n: 3, porCodigo: true }],
    ["4681*2,5", { tipo: "produto", texto: "4681", n: 2.5, porCodigo: true }],
    ["4681*", { tipo: "faltaNumero", codigo: "4681" }],
    ["*", { tipo: "faltaNumero", codigo: null }],
  ])("%j", (texto, esperado) => { expect(ler(texto)).toEqual(esperado); });

  test("esquerda e direita são códigos: a quantidade vem antes", () => {
    expect(ler("4680*4681")).toEqual({ tipo: "produto", texto: "4681", n: 4680 });
    expect(ler("4681*43")).toEqual({ tipo: "produto", texto: "43", n: 4681 });
  });
  test("código curto na esquerda é quantidade, mesmo existindo na loja", () => {
    expect(ler("43*5")).toEqual({ tipo: "produto", texto: "5", n: 43 });
    expect(ler("43*")).toEqual({ tipo: "quantidade", n: 43, pronta: true });
  });
  test("quatro dígitos que não são código da loja: é quantidade", () => {
    expect(ler("1234*3")).toEqual({ tipo: "produto", texto: "3", n: 1234 });
    expect(ler("1234*")).toEqual({ tipo: "quantidade", n: 1234, pronta: true });
  });
  test("código da loja com asterisco no meio é o código", () => {
    expect(ler("9*12")).toEqual({ tipo: "produto", texto: "9*12", n: null });
  });
  test("asterisco que não acompanha número é texto de busca", () => {
    expect(ler("tinta*")).toEqual({ tipo: "produto", texto: "tinta*", n: null });
    expect(ler("*tinta")).toEqual({ tipo: "produto", texto: "*tinta", n: null });
  });
});

describe("números", () => {
  test("lê vírgula, ponto e milhar", () => {
    expect([lerNumero("3"), lerNumero("2,5"), lerNumero("2.5"), lerNumero("1.500")]).toEqual([3, 2.5, 2.5, 1500]);
    expect([lerNumero("-3"), lerNumero("3x"), lerNumero(""), lerNumero("1,2345")]).toEqual([null, null, null, null]);
  });
  test("escreve como a pessoa digitou", () => {
    expect([escreverNumero(3), escreverNumero(2.5), escreverNumero(1500)]).toEqual(["3", "2,5", "1500"]);
  });
  test("a soma não deixa sobra", () => { expect(somarQuantidade(0.1, 0.2)).toBe(0.3); });
});

test("a grade procura só a parte do produto", () => {
  const termo = (t: string) => termoDaBusca(t, ler(t));
  expect(["cabo ", "3*cabo", "4681*", "4681*3", "3*", "*3", "*"].map(termo)).toEqual(["cabo ", "cabo", "4681", "4681", "", "", ""]);
});

describe("a conferência", () => {
  const tomada = { name: "Tomada", unit: "un" };
  const fio = { name: "Fio", unit: "m" };
  const tijolo = { name: "Tijolo", unit: "mlh" };
  test("medida em loja que só vende inteiro: sem vírgula; por unidade continua por unidade", () => {
    for (const unit of ["kg", "m", "m²", "M2", "L", "g", "ton"]) {
      expect(conferirQuantidade(2.5, { name: "Cabo", unit }, false)).toEqual({ ok: false, erro: "Digite a quantidade sem vírgula." });
      expect(conferirDoItem("2,5", { name: "Cabo", unit }, false)).toEqual({ ok: false, erro: "Digite a quantidade sem vírgula." });
      expect(conferirQuantidade(2, { name: "Cabo", unit }, false)).toEqual({ ok: true, qty: 2 });
      expect(conferirQuantidade(2.5, { name: "Cabo", unit }, true)).toEqual({ ok: true, qty: 2.5 });
    }
    for (const unit of ["un", "pç", "par", "cx", "kit", "", null, undefined]) {
      expect(conferirQuantidade(2.5, { name: "Cabo", unit }, false)).toEqual({ ok: false, erro: "Cabo é vendido por unidade." });
    }
  });
  test("por unidade: inteiro até 999", () => {
    expect(conferirQuantidade(3, tomada, false)).toEqual({ ok: true, qty: 3 });
    expect(conferirQuantidade(999, tomada, true)).toEqual({ ok: true, qty: 999 });
    expect(conferirQuantidade(1000, tomada, true)).toEqual({ ok: false, erro: "Confira a quantidade: 1000. Ela vem antes do asterisco." });
    expect(conferirQuantidade(2.5, tomada, true)).toEqual({ ok: false, erro: "Tomada é vendido por unidade." });
    expect(conferirQuantidade(0, tomada, true)).toEqual({ ok: false, erro: T.maiorQueZero });
  });
  test("decimal só no que se vende por medida", () => {
    for (const unit of ["m", "m²", "m2", "kg", "L"]) expect(conferirQuantidade(2.5, { name: "X", unit }, true)).toEqual({ ok: true, qty: 2.5 });
    expect(conferirQuantidade(1000.5, fio, true).ok).toBe(false);
  });
  test("milheiro: peças inteiras, acima de 999, viram milheiro", () => {
    expect(conferirQuantidade(1500, tijolo, true)).toEqual({ ok: true, qty: 1.5 });
    expect(conferirQuantidade(500, tijolo, true)).toEqual({ ok: true, qty: 0.5 });
    expect(conferirQuantidade(2.5, tijolo, true).ok).toBe(false);
    expect(conferirQuantidade(1500, tijolo, false).ok).toBe(false);
  });
  test("sem saber o produto: 999, ou mais se a loja vende milheiro", () => {
    expect(conferirNumero(999, false)).toBeNull();
    expect(conferirNumero(1000, false)).toBe(T.confira("1000"));
    expect(conferirNumero(1000, true)).toBeNull();
  });
  test("item que já entrou: outra frase", () => {
    expect(conferirDoItem("5", tomada, false)).toEqual({ ok: true, qty: 5 });
    for (const t of ["abc", "0", "1000", "3*"]) expect(conferirDoItem(t, tomada, false)).toEqual({ ok: false, erro: T.numeroDoItem });
    expect(conferirDoItem("2,5", tomada, false)).toEqual({ ok: false, erro: T.porUnidade("Tomada") });
    expect(conferirDoItem("1500", tijolo, true)).toEqual({ ok: true, qty: 1.5 });
  });
  test("o título da prévia", () => {
    expect(tituloDaPrevia(3, tomada, false)).toBe("3 × Tomada");
    expect(tituloDaPrevia(2.5, fio, true)).toBe("2,5 m × Fio");
    expect(tituloDaPrevia(500, tijolo, true)).toBe("500 × Tijolo");
  });
});
