/**
 * Nota com cores e tamanhos: o markup dos produtos novos (30/12/2026).
 * Mudar o markup refaz os preços que vieram dele; o preço digitado pela
 * lojista e o dos produtos da loja ficam. Exemplos inventados.
 */
import { agruparNota } from "@/components/screens/estoque/chegou/modelos/agrupar";
import { editar } from "@/components/screens/estoque/chegou/modelos/editar";
import { textoDaAcao } from "@/components/screens/estoque/chegou/modelos/vistaModelos";
import { TM } from "@/components/screens/estoque/chegou/modelos/textosModelos";
import type { AcaoDoModelo, ConferenciaPorModelo } from "@/components/screens/estoque/chegou/modelos/tipos";
import { congelar, nota, porNome, produto, variante } from "./fixtures/notaComGrade";

const NOTA = nota([
  "BODY CANELADO BRANCO RN", "BODY CANELADO BRANCO P", { d: "BODY CANELADO BRANCO 2", ncm: "61091000", c: 12 }, { d: "BODY CANELADO BRANCO 4", ncm: "61091000", c: 12 },
  "BODY CANELADO AZUL RN", "BODY CANELADO AZUL P",
  "CONJUNTO MOLETOM CINZA 1T", "CONJUNTO MOLETOM CINZA 2", "CONJUNTO MOLETOM CINZA 8",
  "REGATA M AB2611 ABSTRATO 2611", "REGATA G AB2611 ABSTRATO 2611", "SACOLA KRAFT",
]);
const LOJA = [produto("p1", "Conjunto moletom", { has_variants: true, price: 80, minStock: 1, grade: [
  variante("v1", "Cinza", "1T", { estoque: 5 }), variante("v2", "Cinza", "2T", { estoque: 1, preco: 85 }), variante("v3", "Verde", "1T"),
] })];
const comeco = () => congelar(agruparNota(NOTA, LOJA, null, { totalDosProdutos: 248 }));
const fazer = (c: ConferenciaPorModelo, ...as: AcaoDoModelo[]) => as.reduce((x, a) => congelar(editar(x, a)), c);
const markup = (margem: number): AcaoDoModelo => ({ tipo: "aplicarMargem", margem });
const precos = (c: ConferenciaPorModelo) => c.modelos.map((x) => x.preco);
const body = porNome(comeco(), "Body canelado").id;
const regata = porNome(comeco(), "Regata").id;
const aviso = (c: ConferenciaPorModelo, a: AcaoDoModelo) => textoDaAcao(a, c, editar(c, a), "Fornecedor");

// Ordem: Body canelado (novo, custo até 12), Conjunto moletom (da loja, R$ 80), Regata (novo, 10), Sacola (nova, 10).
test("mudar de 100% para 120% refaz os preços que vieram do markup; o da loja fica", () => {
  const c100 = fazer(comeco(), markup(100));
  expect(precos(c100)).toEqual([24, 80, 20, 20]);
  const c120 = fazer(c100, markup(120));
  expect(precos(c120)).toEqual([26.4, 80, 22, 22]);
  expect(c120.modelos.map((x) => x.markup ?? null)).toEqual([120, null, 120, 120]);
  // Cada "Aplicar" é um passo: desfazer volta aos 100%.
  expect(precos(fazer(c120, { tipo: "desfazer" }))).toEqual([24, 80, 20, 20]);
  expect(fazer(c120, { tipo: "desfazer" }, { tipo: "desfazer" })).toEqual(comeco());
});

test("o preço digitado no modelo fica, antes ou depois de aplicar", () => {
  const antes = fazer(comeco(), { tipo: "mudarPreco", modeloId: body, preco: 39.9 }, markup(100), markup(120));
  expect(precos(antes)).toEqual([39.9, 80, 22, 22]);
  const depois = fazer(comeco(), markup(100), { tipo: "mudarPreco", modeloId: regata, preco: 25 }, markup(120));
  expect(precos(depois)).toEqual([26.4, 80, 25, 22]);
});

test("preço digitado e depois apagado volta a receber o markup", () => {
  const c = fazer(comeco(), { tipo: "mudarPreco", modeloId: body, preco: 39.9 }, { tipo: "mudarPreco", modeloId: body, preco: null }, markup(100));
  expect(precos(c)[0]).toBe(24);
});

test("o preço digitado em alguns tamanhos fica", () => {
  const c = fazer(comeco(), { tipo: "mudarPrecoDosTamanhos", modeloId: body, tamanhos: ["2", "4"], preco: 45 }, markup(100), markup(150));
  const m = c.modelos.find((x) => x.id === body)!;
  expect(m.preco).toBe(30);
  expect(m.celulas.map((x) => x.preco)).toEqual([null, null, 45, 45, null, null]);
});

test("custo corrigido depois de aplicar: o preço do markup acompanha, o digitado não", () => {
  const c = fazer(comeco(), markup(100), { tipo: "mudarPreco", modeloId: regata, preco: 25 },
    { tipo: "mudarCusto", modeloId: body, custo: 15 }, { tipo: "mudarCusto", modeloId: regata, custo: 15 });
  expect(precos(c)).toEqual([30, 80, 25, 20]);
  // Desfazer o custo volta o preço junto.
  expect(precos(fazer(c, { tipo: "desfazer" }, { tipo: "desfazer" }))).toEqual([24, 80, 25, 20]);
});

test("separar depois de aplicar: as duas partes seguem o markup", () => {
  const c = fazer(comeco(), markup(100), { tipo: "separar", modeloId: body, tamanhos: ["2", "4"] }, markup(50));
  const pai = c.modelos.find((x) => x.id === body)!, filho = c.modelos.find((x) => x.id === body + "~")!;
  expect([pai.preco, pai.markup, filho.preco, filho.markup]).toEqual([15, 50, 18, 50]);
  const junto = fazer(c, { tipo: "juntarDeVolta", modeloId: body }, markup(100));
  expect(junto.modelos.find((x) => x.id === body)!.preco).toBe(24);
});

describe("o aviso depois de Aplicar diz o que mudou e o que ficou", () => {
  test("calculou e manteve o digitado", () => {
    const c = fazer(comeco(), { tipo: "mudarPreco", modeloId: body, preco: 39.9 });
    expect(aviso(c, markup(100))).toBe("Preço calculado em 2 produtos, com markup de 100%. O preço que você digitou em 1 produto ficou como estava. Você pode mudar cada um.");
  });
  test("mudou o markup", () => {
    expect(aviso(fazer(comeco(), markup(100)), markup(120))).toBe("Preço calculado em 3 produtos, com markup de 120%. Você pode mudar cada um.");
  });
  test("o mesmo markup de novo", () => {
    expect(aviso(fazer(comeco(), markup(100)), markup(100))).toBe("Os preços já estavam com markup de 100%.");
  });
  test("todos digitados", () => {
    const c = fazer(comeco(),
      { tipo: "mudarPreco", modeloId: body, preco: 39.9 }, { tipo: "mudarPreco", modeloId: regata, preco: 30 },
      { tipo: "mudarPreco", modeloId: porNome(comeco(), "SACOLA KRAFT").id, preco: 2 });
    expect(aviso(c, markup(100))).toBe("Os 3 produtos novos têm preço digitado por você, e eles ficaram como estavam.");
  });
  test("sem custo", () => {
    expect(TM.margemAplicada({ calculados: 2, jaEstavam: 0, digitados: 0, semCusto: 1, pct: "80" }))
      .toBe("Preço calculado em 2 produtos, com markup de 80%. 1 produto está sem custo na nota e continua sem preço. Você pode mudar cada um.");
  });
});
