// "Compro por rolo, vendo por metro": a conta, a leitura do nome e a sugestão.
import {
  contaDaCompra, textoDoCustoUnitario, numeroDoNome, compraDaNota, compraDaLinha, siglaDaCompra, palavraDaSigla,
  unidadeFechada, sugerir, conversaoInicial, proximaMedida, qtdNaMedida, qtdPorExtenso, comDe, dinheiro2,
} from "@/components/screens/estoque/conversao/conversao";
import { camposDaCompra } from "@/utils/matconUnits";

describe("a conta: entra na medida de venda e o total é o da nota", () => {
  test("rolo de 50 m por R$ 70 → 50 m a R$ 1,40", () => {
    expect(contaDaCompra({ quantidade: 1, custo: 70, fator: 50, total: 70 })).toEqual({ entram: 50, custo: 1.4, total: 70 });
  });
  test("caixa de 500 por R$ 42 → três casas: R$ 0,084", () => {
    const c = contaDaCompra({ quantidade: 3, custo: 42, fator: 500, total: 126 });
    expect(c).toEqual({ entram: 1500, custo: 0.084, total: 126 });
    expect(textoDoCustoUnitario(c.custo!)).toBe("0,084");
  });
  test("fardo de 12 e saco de 50 kg", () => {
    expect(contaDaCompra({ quantidade: 5, custo: 30, fator: 12, total: 150 })).toEqual({ entram: 60, custo: 2.5, total: 150 });
    expect(contaDaCompra({ quantidade: 20, custo: 36, fator: 50, total: 720 })).toEqual({ entram: 1000, custo: 0.72, total: 720 });
  });
  test("quantidade fracionada: 2,5 rolos de 33,3 m", () => {
    const c = contaDaCompra({ quantidade: 2.5, custo: 10, fator: 33.3, total: 25 });
    expect(c.entram).toBe(83.25);
    expect(c.total).toBe(25);
  });
  test("a soma das linhas é a da nota, mesmo com custo que não fecha", () => {
    // 7 caixas a 33,333 = 233,33 na nota; vezes 100 cada.
    const linhas = [
      { quantidade: 7, custo: 33.333, fator: 100, total: 233.33 },
      { quantidade: 3, custo: 9.99, fator: 7, total: 29.97 },
      { quantidade: 1.5, custo: 12.345, fator: 2.32, total: 18.52 },
    ];
    const soma = linhas.reduce((t, l) => t + contaDaCompra(l).total!, 0);
    expect(dinheiro2(soma)).toBe(281.82);
    linhas.forEach((l) => {
      const c = contaDaCompra(l);
      // O custo por medida vezes o que entrou volta ao total, a menos de 1 centavo.
      expect(Math.abs(c.custo! * c.entram! - l.total)).toBeLessThan(0.05);
    });
  });
  test("sem total da nota, vale quantidade × valor; sem número não há conta", () => {
    expect(contaDaCompra({ quantidade: 2, custo: 189, fator: 100 })).toEqual({ entram: 200, custo: 1.89, total: 378 });
    expect(contaDaCompra({ quantidade: 2, custo: 189, fator: null })).toEqual({ entram: null, custo: null, total: 378 });
    expect(contaDaCompra({ quantidade: 2, custo: null, fator: 100 })).toEqual({ entram: 200, custo: null, total: null });
  });
  test("três casas só abaixo de R$ 1", () => {
    expect([1.4, 1, 0.9996, 0.72, 0.084, 0.0004].map(textoDoCustoUnitario)).toEqual(["1,40", "1,00", "1,00", "0,720", "0,084", "0,0004"]);
  });
});

describe("o número no nome", () => {
  const casos: [string, string, number | null, string?][] = [
    ["CABO FLEX 2,5MM AZUL RL C/100M", "rolo", 100, "m"],
    ["FIO 4MM 750V ROLO 50 MTS", "rolo", 50, "m"],
    ["MANGUEIRA CRISTAL 1/2 X 2,0MM 50M", "rolo", 50, "m"],
    ["TELA MOSQUITEIRO 1,50X50M", "rolo", 50, "m"],
    ["TELA MOSQUITEIRO 50MX1,50M", "rolo", 50, "m"],
    ["PARAFUSO CHIP 4,0X40 CX C/500", "caixa", 500, "un"],
    ["PARAFUSO CX C/1.000 UN", "caixa", 1000, "un"],
    ["BUCHA 8MM PCT 100 UN", "pacote", 100, "un"],
    ["AGUA SANITARIA FD 12X1L", "fardo", 12, "un"],
    ["PISO ACETINADO 60X60 CX 2,32M2", "caixa", 2.32, "m²"],
    ["PISO 60X60 2.320 M2", "caixa", 2.32, "m²"],
    ["CIMENTO CP II 50KG", "saco", 50, "kg"],
    ["REJUNTE CINZA 1KG", "saco", null],
    ["PARAFUSO 4,0X40", "caixa", null],
    ["FIO 2,5MM 750V", "rolo", null],
    ["TUBO PVC 3/4", "rolo", null],
    ["CABO FLEX C/100M", "metro", null],
  ];
  casos.forEach(([nome, compra, numero, medida]) => test(nome + " (" + compra + ") → " + numero, () => {
    const n = numeroDoNome(nome, compra);
    if (numero === null) { expect(n).toBeNull(); return; }
    expect(n).toMatchObject({ numero, medida });
    expect(nome).toContain(n!.trecho);
  }));
});

describe("unidades da nota", () => {
  test("a sigla vira palavra e volta para o cadastro", () => {
    expect(["RL", "CX", "SC", "FD", "UN", "MT", "xyz"].map(compraDaNota)).toEqual(["rolo", "caixa", "saco", "fardo", "unidade", "metro", "xyz"]);
    expect(["rolo", "caixa", "saco", "fardo", "tambor"].map(siglaDaCompra)).toEqual(["rolo", "cx", "sc", "fardo", "tambor"]);
    expect(["cx", "rolo", "tambor"].map(palavraDaSigla)).toEqual(["caixa", "rolo", "tambor"]);
    // Embalagem fechada: cabe na nota fiscal (até 6 letras) ou vira unidade.
    expect(["saco", "rolo", "contêiner"].map(unidadeFechada)).toEqual(["sc", "rolo", "un"]);
  });
  test("fornecedor que escreve UN para o rolo", () => {
    expect(compraDaLinha("UN", "MANGUEIRA 1/2 RL 50M")).toBe("rolo");
    expect(compraDaLinha("UN", "TORNEIRA JARDIM 1/2")).toBe("unidade");
  });
  test("textos de quantidade", () => {
    expect(qtdNaMedida(200, "m")).toBe("200 m");
    expect(qtdNaMedida(1, "sc")).toBe("1 saco");
    expect(qtdNaMedida(20, "sc")).toBe("20 sacos");
    expect(qtdPorExtenso(50, "unidade")).toBe("50 unidades");
    expect([comDe("m"), comDe("un"), comDe("m²"), comDe("sc")]).toEqual(["do metro", "da unidade", "do m²", "do saco"]);
  });
  test("a medida troca no toque e dá a volta", () => {
    expect(["m", "un", "kg", "m²"].map((x) => proximaMedida("rolo", x))).toEqual(["un", "kg", "m²", "m"]);
  });
});

describe("a sugestão nunca converte sozinha", () => {
  const linha = (o: any) => ({ descricao: "CABO RL C/100M", compra: "rolo", quantidade: 2, unidadeDaNota: "RL", ...o });
  test("produto novo: pergunta, sem número aplicado", () => {
    const r = conversaoInicial(linha({}), null);
    expect(r.conv).toEqual({ modo: "pergunta", fator: null, medida: "m" });
    expect(r.sugestao).toMatchObject({ de: "nome", fator: 100, medida: "m", fechado: false });
  });
  test("a segunda medida da nota vem antes do nome", () => {
    expect(sugerir(linha({ unidadeTributavel: "MT", quantidadeTributavel: 160 }))).toMatchObject({ de: "nota", fator: 80, medida: "m" });
    // Igual à comercial: não diz nada.
    expect(sugerir(linha({ descricao: "CABO", unidadeTributavel: "RL", quantidadeTributavel: 2 }))).toBeNull();
  });
  test("cimento 50 kg pergunta se vende o saco fechado", () => {
    expect(sugerir({ descricao: "CIMENTO CP II 50KG", compra: "saco", quantidade: 20, unidadeTributavel: "KG", quantidadeTributavel: 1000 }))
      .toMatchObject({ fator: 50, medida: "kg", fechado: true });
  });
  test("conversão guardada no produto entra direto; em outra embalagem, pergunta", () => {
    const p = { unidade: "m", compraGuardada: "rolo", fatorGuardado: 50 };
    expect(conversaoInicial(linha({ descricao: "CABO" }), p).conv).toEqual({ modo: "convertida", fator: 50, medida: "m", guardada: true });
    const outra = conversaoInicial(linha({ descricao: "CABO", compra: "caixa", unidadeDaNota: "CX" }), p);
    expect(outra.conv.modo).toBe("pergunta");
    expect(outra.sugestao).toMatchObject({ de: "cadastro", fator: 50, compraGuardada: "rolo" });
  });
  test("vende por metro e a nota só diz rolo: falta o número", () => {
    expect(conversaoInicial(linha({ descricao: "CABO" }), { unidade: "m", compraGuardada: null, fatorGuardado: null }).conv)
      .toEqual({ modo: "convertida", fator: null, medida: "m" });
  });
  test("unidades que não se somam: quilo na nota, barra na loja; caixa na nota, lata na loja; milheiro", () => {
    const p = (unidade: string) => ({ unidade, compraGuardada: null, fatorGuardado: null });
    expect(conversaoInicial(linha({ descricao: "VERGALHAO 3/8", compra: "quilo", unidadeDaNota: "KG" }), p("br")).conv).toEqual({ modo: "convertida", fator: null, medida: "br" });
    expect(conversaoInicial(linha({ descricao: "ESMALTE CX C/12", compra: "caixa", unidadeDaNota: "CX" }), p("lata")).sugestao).toMatchObject({ fator: 12, medida: "lata" });
    expect(conversaoInicial(linha({ descricao: "TIJOLO 6 FUROS", compra: "milheiro", unidadeDaNota: "MIL" }), p("un")).sugestao).toMatchObject({ fator: 1000, medida: "un" });
    // Produto que a loja cadastrou por unidade continua somando um a um.
    expect(conversaoInicial(linha({ descricao: "TORNEIRA", compra: "caixa", unidadeDaNota: "CX" }), p("un")).conv.modo).toBe("fechada");
  });
  test("nota que já chega em metro soma sem converter", () => {
    expect(conversaoInicial(linha({ compra: "metro", unidadeDaNota: "MT" }), { unidade: "m", compraGuardada: "rolo", fatorGuardado: 50 }).conv.modo).toBe("fechada");
  });
  test("sem pista nenhuma entra como está", () => {
    expect(conversaoInicial(linha({ descricao: "TORNEIRA", compra: "unidade", unidadeDaNota: "UN" }), null)).toEqual({ conv: { modo: "fechada", fator: null, medida: "un" }, sugestao: null });
  });
});

describe("a conversão no corpo do produto", () => {
  test("null não mexe (loja sem Matcon); limparConversao manda null de verdade", () => {
    expect(JSON.stringify(camposDaCompra({ purchaseUnit: null, purchaseFactor: null }))).toBe("{}");
    expect(camposDaCompra({ purchaseUnit: "rolo", purchaseFactor: 50 })).toEqual({ purchase_unit: "rolo", purchase_factor: 50 });
    expect(JSON.stringify(camposDaCompra({ purchaseUnit: null, purchaseFactor: null, limparConversao: true }))).toBe('{"purchase_unit":null,"purchase_factor":null}');
  });
});
