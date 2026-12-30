// Avisar quando chegar (30/12/2026): as frases do mockup, sem chutar gênero.
import {
  comNome, diaCurto, entradaDe, entraram, fraseDeAnotar, generoDaPeca, mensagemPronta, noTamanho, nomesCurtos, quantosEsperavam, rotuloDaPeca, semNome,
} from "@/components/avisar-chegada/frases";
import { lerPedidoDaTela } from "@/components/avisar-chegada/links";
import { podeAvisarChegada } from "@/components/avisar-chegada/podeAvisar";

const CALCA = { nome: "Calça pantalona", tamanho: "42" };

describe("as frases do mockup", () => {
  test("saem iguais", () => {
    expect(fraseDeAnotar(CALCA, "Ana")).toBe("Quando a calça 42 entrar no estoque, a Aura te lembra de chamar Ana.");
    expect(quantosEsperavam(CALCA, 3)).toBe("3 clientes esperavam esta calça no 42");
    expect(comNome(mensagemPronta(CALCA), "Ana Exemplo")).toBe("Oi, Ana! A calça pantalona no 42 chegou. Separo uma para você?");
    expect(entraram({ pecas: 4, tamanhos: [{ nome: "40", qtd: 1 }, { nome: "42", qtd: 2 }, { nome: "44", qtd: 1 }] })).toBe("entraram 4 · 40, 42, 42, 44");
    const agora = new Date("2027-01-14T15:00:00Z");
    expect(entradaDe("2027-01-14T13:00:00Z", 8, true, agora)).toBe("Entrada de hoje · 8 peças");
    expect(entradaDe("2027-01-14T13:00:00Z", 8, false, agora)).toBe("Entrada de hoje · 8 produtos");
    expect(diaCurto("2027-01-12T15:00:00Z")).toBe("12/01");
  });

  test("masculino, um cliente só, uma peça só", () => {
    const v = { nome: "VESTIDO LONGO", tamanho: "M", cor: "Preto" };
    expect(comNome(mensagemPronta(v), "Lívia")).toBe("Oi, Lívia! O vestido longo no M na cor Preto chegou. Separo um para você?");
    expect(fraseDeAnotar(v, "Lívia")).toBe("Quando o vestido no M na cor Preto entrar no estoque, a Aura te lembra de chamar Lívia.");
    expect(quantosEsperavam(v, 1)).toBe("1 cliente esperava este vestido no M na cor Preto");
    expect(entraram({ pecas: 1, tamanhos: [] })).toBe("entrou 1");
    expect(entraram(null)).toBeNull();
  });

  test("marca ou nome desconhecido: frase sem artigo, nunca um chute", () => {
    const x = { nome: "Zarbo 300 ml" };
    expect(generoDaPeca(x.nome)).toBeNull();
    expect(comNome(mensagemPronta(x), "Ana")).toBe("Oi, Ana! Chegou o que você esperava: Zarbo 300 ml. Quer que eu separe para você?");
    expect(quantosEsperavam(x, 2)).toBe("2 clientes esperavam Zarbo 300 ml");
    expect(fraseDeAnotar(x, "Ana")).toBe("Quando Zarbo 300 ml entrar no estoque, a Aura te lembra de chamar Ana.");
  });

  test("variação: tamanho único, só cor e outros atributos", () => {
    expect(noTamanho({ nome: "Bolsa", tamanho: "Único" })).toBe(" no tamanho único");
    expect(noTamanho({ nome: "Bolsa", cor: "Verde" })).toBe(" na cor Verde");
    expect(noTamanho({ nome: "Bolsa", rotulo: "P · bojo" })).toBe(" (P · bojo)");
    expect(noTamanho({ nome: "Bolsa" })).toBe("");
    expect(rotuloDaPeca({})).toBe("Tamanho único");
  });

  test("entrada de ontem, de outro dia (fuso de Brasília) e muitos tamanhos", () => {
    const agora = new Date("2027-01-14T15:00:00Z");
    expect(entradaDe("2027-01-14T01:00:00Z", 1, true, agora)).toBe("Entrada de ontem · 1 peça");
    expect(entradaDe("2027-01-14T01:00:00Z", 1, false, agora)).toBe("Entrada de ontem · 1 produto");
    expect(entradaDe("2027-01-02T15:00:00Z", 0, true, agora)).toBe("Entrada de 02/01");
    expect(entraram({ pecas: 30, tamanhos: [{ nome: "40", qtd: 12 }, { nome: "42", qtd: 17 }, { nome: "44", qtd: 1 }] })).toBe("entraram 30 · 40 (12), 42 (17), 44");
    expect(entraram({ pecas: 2.5, tamanhos: [{ nome: "Linho", qtd: 2.5 }] })).toBe("entraram 2,5 · Linho (2,5)");
  });
});

describe("a mensagem editada serve para todas", () => {
  test("troca só o nome, e só o nome inteiro", () => {
    const editada = semNome("Oi, Ana! Chegou a sua calça. A Anágua também.", "Ana Exemplo");
    expect(comNome(editada, "Joana")).toBe("Oi, Joana! Chegou a sua calça. A Anágua também.");
    expect(semNome("Anágua nova", "Ana")).toBe("Anágua nova");
    expect(semNome("Oi! Chegou.", "Ana")).toBe("Oi! Chegou.");
    expect(semNome("Oi, D. (Zu!", "(Zu")).toBe("Oi, D. {nome}!");
  });
  test("dois nomes iguais aparecem inteiros", () => {
    const m = nomesCurtos([{ id: "1", name: "Ana Exemplo" }, { id: "2", name: "Ana Modelo" }, { id: "3", name: "Lívia Exemplo" }]);
    expect([...m.values()]).toEqual(["Ana Exemplo", "Ana Modelo", "Lívia"]);
  });
});

test("o endereço do aviso", () => {
  expect(lerPedidoDaTela({ aviso: "a1", loja: "L2" })).toEqual({ aviso: "a1", loja: "L2" });
  expect(lerPedidoDaTela({})).toEqual({ aviso: null, loja: null });
});
test("em que linha do Estoque a entrada aparece", () => {
  expect([{ stock: 0 }, { stock: 3 }, { stock: 3, has_variants: true }, { stock: 0, unit: "srv" }, { stock: 0, kitModo: "na_hora" }, { stock: 0, kitModo: "pronto" }].map(podeAvisarChegada))
    .toEqual([true, false, true, false, false, true]);
});
