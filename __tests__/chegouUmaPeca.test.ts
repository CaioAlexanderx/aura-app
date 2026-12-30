/**
 * Peça de uma cor e um tamanho, e o item solto que a lojista completa (30/12/2026).
 * Notas inventadas, nos jeitos que um fornecedor de roupa escreve.
 */
import { agruparNota } from "@/components/screens/estoque/chegou/modelos/agrupar";
import { editar, podeJuntar } from "@/components/screens/estoque/chegou/modelos/editar";
import { itensDosModelos } from "@/components/screens/estoque/chegou/modelos/gravarModelos";
import type { AcaoDoModelo, ConferenciaPorModelo } from "@/components/screens/estoque/chegou/modelos/tipos";
import { nota, porNome, produto, quadro, variante } from "./fixtures/notaComGrade";

const fazer = (c: ConferenciaPorModelo, ...as: AcaoDoModelo[]) => as.reduce(editar, c);
const linhasDe = (c: ConferenciaPorModelo) => c.modelos.flatMap((m) => m.celulas.flatMap((x) => x.linhasDaNota)).sort((a, b) => a - b);
const comPreco = (c: ConferenciaPorModelo) => fazer(c, ...c.modelos.map((m): AcaoDoModelo => ({ tipo: "mudarPreco", modeloId: m.id, preco: 99 })));

describe("peça de uma cor e um tamanho", () => {
  test("numa nota de grade, entra como produto com a cor e o tamanho", () => {
    const c = agruparNota(nota(["BLUSA CANELADA AZUL P", "BLUSA CANELADA AZUL M", "VESTIDO LONGO LINHO VERDE M", "SACOLA KRAFT"]), [], null);
    expect(c.modelos.map((m) => [m.nome, m.tipo])).toEqual([["Blusa canelada", "novo"], ["Vestido longo linho", "novo"], ["SACOLA KRAFT", "unico"]]);
    expect(quadro(porNome(c, "Vestido longo linho"))).toEqual({ "Verde M": 2 });
    expect(linhasDe(c)).toEqual([1, 2, 3, 4]);
    expect(c.resumo).toMatchObject({ itens: 4, modelos: 2, itensAgrupados: 3, semCorETamanho: 1, total: 80, bate: true });

    const item = itensDosModelos(comPreco(c), false).find((i) => i.modeloId === porNome(c, "Vestido longo linho").id)!;
    expect(item.corpo).toMatchObject({ new_product: { name: "Vestido longo linho", price: 99 } });
    expect((item.corpo as any).new_variants).toEqual([expect.objectContaining({ color_name: "Verde", size: "M", quantity: 2 })]);
  });

  test("numa nota sem grade nenhuma, a linha segue como hoje", () => {
    const c = agruparNota(nota(["CAMISETA BASICA PRETA M", "SACOLA KRAFT"]), [], null);
    expect(c.modelos.map((m) => [m.nome, m.tipo])).toEqual([["CAMISETA BASICA PRETA M", "unico"], ["SACOLA KRAFT", "unico"]]);
  });

  test("só a cor, ou só o tamanho: segue como hoje", () => {
    const c = agruparNota(nota(["BLUSA CANELADA AZUL P", "BLUSA CANELADA AZUL M", "CINTO COURO PRETO"]), [], null);
    expect(porNome(c, "CINTO COURO PRETO").tipo).toBe("unico");
  });

  test("a mesma peça em duas linhas soma; a próxima nota junta no mesmo produto", () => {
    const c = agruparNota(nota(["BLUSA CANELADA AZUL P", "BLUSA CANELADA AZUL M",
      { d: "VESTIDO LONGO LINHO VERDE M", f: "V1", b: null, c: 10 }, { d: "VESTIDO LONGO LINHO VERDE M", f: "V1", b: null, c: 10.01 }]), [], null);
    const v = porNome(c, "Vestido longo linho");
    expect(v.celulas.map((x) => [x.quantidade, x.linhasDaNota])).toEqual([[4, [3, 4]]]);

    // Entrou como produto com cores e tamanhos: o tamanho novo vai para ele.
    const loja = [produto("p1", "Vestido longo linho", { has_variants: true, grade: [variante("v1", "Verde", "M")] })];
    const depois = agruparNota(nota(["VESTIDO LONGO LINHO VERDE G"]), loja, null);
    expect(depois.modelos.map((m) => [m.tipo, m.produtoId])).toEqual([["grade", "p1"]]);
  });

  test("Não agrupar: vira produto sozinho, com a descrição da nota", () => {
    let c = agruparNota(nota(["BLUSA CANELADA AZUL P", "BLUSA CANELADA AZUL M", "VESTIDO LONGO LINHO VERDE M"]), [], null);
    const v = porNome(c, "Vestido longo linho");
    c = comPreco(fazer(c, { tipo: "naoAgrupar", modeloId: v.id }));
    const item = itensDosModelos(c, false).find((i) => i.modeloId === v.id)!;
    expect(item.corpo).toMatchObject({ new_product: { name: "VESTIDO LONGO LINHO VERDE M" }, quantity: 2 });
    expect((item.corpo as any).new_variants).toBeUndefined();
  });
});

describe("a leitura", () => {
  test("TERRA COTA é uma cor só", () => {
    const c = agruparNota(nota(["BLUSA CANELADA AZUL P", "BLUSA CANELADA AZUL M", "BLUSA RUSTICA TERRA COTA P", "COLETE LINHO TERRA COTA P", "COLETE LINHO TERRA COTA M"]), [], null);
    expect(quadro(porNome(c, "Blusa rústica"))).toEqual({ "Terra cota P": 2 });
    expect(quadro(porNome(c, "Colete linho"))).toEqual({ "Terra cota P": 2, "Terra cota M": 2 });
  });

  test("ROSE no fim de uma peça de roupa é a cor, e o resto fica no nome", () => {
    const c = agruparNota(nota(["REGATA PRETO P", "REGATA PRETO M", "REGATA PONTO FINO ROSE P", "TEE ALGODAO ROSE G"]), [], null);
    expect(quadro(porNome(c, "Regata"))).toEqual({ "Preto P": 2, "Preto M": 2 });
    expect(quadro(porNome(c, "Regata ponto fino"))).toEqual({ "Rose P": 2 });
    expect(quadro(porNome(c, "Tee algodão"))).toEqual({ "Rose G": 2 });
  });

  test("ROSE fora de roupa continua no nome", () => {
    const c = agruparNota(nota(["BLUSA CANELADA AZUL P", "BLUSA CANELADA AZUL M", { d: "ESPUMANTE ROSE 750ML", ncm: "22041010" }]), [], null);
    expect(porNome(c, "ESPUMANTE ROSE 750ML").tipo).toBe("unico");
  });

  test("tudo colado com hífen: nome, cor e tamanho", () => {
    const c = agruparNota(nota(["BLUSA CANELADA-AZUL-P", "BLUSA CANELADA-AZUL-M", "BLUSA CANELADA-PRETO-P"]), [], null);
    expect(c.modelos.map((m) => m.nome)).toEqual(["Blusa canelada"]);
    expect(quadro(c.modelos[0])).toEqual({ "Azul P": 2, "Azul M": 2, "Preto P": 2 });
  });

  test("OFF-WHITE e T-SHIRT não se partem", () => {
    const c = agruparNota(nota(["T-SHIRT LISA OFF-WHITE P", "T-SHIRT LISA OFF-WHITE M"]), [], null);
    expect(c.modelos.map((m) => m.nome)).toEqual(["T-shirt lisa"]);
    expect(Object.keys(quadro(c.modelos[0]))).toEqual(["Off-white P", "Off-white M"]);
  });
});

describe("dar cor e tamanho a um item solto", () => {
  test("a cor e o tamanho escritos no fim saem do nome", () => {
    const c0 = agruparNota(nota(["BLUSA CANELADA AZUL P", "BLUSA CANELADA AZUL M", { d: "JAQUETA BRIM CINZA 44", ncm: "39262000" }]), [], null);
    const solto = porNome(c0, "JAQUETA BRIM CINZA 44");
    const c = fazer(c0, { tipo: "darCorETamanho", modeloId: solto.id, cor: "Cinza", tamanho: "44" });
    expect(c.modelos.find((x) => x.id === solto.id)!.nome).toBe("Jaqueta brim");
  });

  // A descrição não diz cor nem tamanho: a Aura não tem o que ler.
  const conf = () => agruparNota(nota(["JAQUETA SARJA PRETO P", "JAQUETA SARJA PRETO M", "JAQUETA SARJA ESTONADA"]), [], null);

  test("vira um modelo de uma peça; desfazer volta", () => {
    const c0 = conf();
    const solto = porNome(c0, "JAQUETA SARJA ESTONADA");
    expect(solto.tipo).toBe("unico");
    const c = fazer(c0, { tipo: "darCorETamanho", modeloId: solto.id, cor: "cinza", tamanho: "42" });
    const m = c.modelos.find((x) => x.id === solto.id)!;
    expect([m.tipo, m.nome, m.tamanhos]).toEqual(["novo", "Jaqueta sarja estonada", ["42"]]);
    expect(quadro(m)).toEqual({ "Cinza 42": 2 });
    expect(c.resumo).toMatchObject({ semCorETamanho: 0, total: 60, bate: true });
    expect(fazer(c, { tipo: "desfazer" }).modelos.find((x) => x.id === solto.id)!.tipo).toBe("unico");
  });

  test("depois junta ao modelo certo da nota", () => {
    let c = conf();
    const solto = porNome(c, "JAQUETA SARJA ESTONADA"), modelo = porNome(c, "Jaqueta sarja");
    expect(podeJuntar(modelo, solto)).toBe(false); // sem cor e tamanho, não dá
    c = fazer(c, { tipo: "darCorETamanho", modeloId: solto.id, cor: "Cinza", tamanho: "42" });
    const m = c.modelos.find((x) => x.id === modelo.id)!, s = c.modelos.find((x) => x.id === solto.id)!;
    expect(podeJuntar(m, s)).toBe(true);
    c = fazer(c, { tipo: "juntar", modeloId: m.id, comModeloId: s.id });
    expect(c.modelos.map((x) => x.nome)).toEqual(["Jaqueta sarja"]);
    expect(quadro(c.modelos[0])).toEqual({ "Preto P": 2, "Preto M": 2, "Cinza 42": 2 });
    expect(linhasDe(c)).toEqual([1, 2, 3]);
  });

  test("sem cor e sem tamanho, ou num produto da loja, não muda nada", () => {
    const c = conf();
    const solto = porNome(c, "JAQUETA SARJA ESTONADA");
    expect(fazer(c, { tipo: "darCorETamanho", modeloId: solto.id, cor: " ", tamanho: null })).toBe(c);
    const loja = [produto("p9", "Sacola kraft", { barcode: "7891234567895" })];
    const comLoja = agruparNota(nota(["BLUSA CANELADA AZUL P", "BLUSA CANELADA AZUL M", { d: "SACOLA KRAFT", b: "7891234567895" }]), loja, null);
    const daLoja = comLoja.modelos.find((x) => x.produtoId === "p9")!;
    expect(fazer(comLoja, { tipo: "darCorETamanho", modeloId: daLoja.id, cor: "Azul", tamanho: "P" })).toBe(comLoja);
  });
});
