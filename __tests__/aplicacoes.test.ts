// Mecânica e Autopeças fase 2: as contas de "em que carro a peça serve".
// A tabela de casos é a MESMA do Aura-backend (tests/fixtures/aplicacoesCasos.json).
import casos from "./__fixtures__/aplicacoesCasos.json";
import {
  chaveDoNome, chaveDoCodigo, normalizarMotor, serveNoCarro, faixasDeAno, textoDaFaixa,
  separarBuscaDoCarro, pecaPassaNaBusca, lerIndice, juntarIndices, filtroDaBusca, textoExtraDaPeca,
  resumoPorVeiculo, SELECAO_VAZIA, textoServeEm, copiarLinhas, textoDoCopiar, corpoDoPutDaPeca,
  fichaDaPecaDoServidor, pecasPorVeiculoLigado, type IndiceBruto, type AplicacaoDaFicha,
} from "@/utils/aplicacoes";

const c: any = casos;

describe("regras iguais às do servidor", () => {
  test.each(c.normalizarMotor as any[][])("motor %j -> %j", (e: any, s: any) => expect(normalizarMotor(e)).toBe(s));
  test.each(c.chaveDoCodigo as any[][])("código %j -> %j", (e: any, s: any) => expect(chaveDoCodigo(e)).toBe(s));
  test.each(c.chaveDoNome as any[][])("nome %j -> %j", (e: any, s: any) => expect(chaveDoNome(e)).toBe(s));
  test.each(c.serveNoCarro.map((x: any) => [x.nome, x]) as any[][])("serve: %s", (_n: any, x: any) => {
    expect(serveNoCarro(x.aplicacoes, x.carro)).toBe(x.esperado);
  });
  test.each(c.faixasDeAno.map((x: any) => [x.nome, x]) as any[][])("faixas: %s", (_n: any, x: any) => {
    expect(faixasDeAno(x.aplicacoes)).toEqual(x.esperado);
  });
  test.each(c.textoDaFaixa as any[][])("faixa %j a %j -> %j", (de: any, ate: any, t: any) => expect(textoDaFaixa(de, ate)).toBe(t));
  test.each(c.busca.consultas.map((x: any) => [x.q, x.esperado]) as any[][])("busca %j", (q: any, esperado: any) => {
    const busca = separarBuscaDoCarro(q, c.busca.catalogo);
    expect(c.busca.pecas.filter((p: any) => pecaPassaNaBusca(p, busca)).map((p: any) => p.id)).toEqual(esperado);
  });
  test("ano de 4 dígitos sem carro continua texto (Filtro 2000, SKU 2015-A)", () => {
    expect(separarBuscaDoCarro("filtro 2000", c.busca.catalogo)).toEqual({ resto: ["filtro", "2000"], termos: [], carro: null });
    expect(separarBuscaDoCarro("2015-a", c.busca.catalogo).carro).toBeNull();
  });
});

// Índice como o servidor manda: a loja matriz e a filial criaram "Gol" cada
// uma, mas o servidor já agrupa por montadora + chave (um modelo só).
const BRUTO: IndiceBruto = {
  versao: 1, completo: true, total_aplicacoes: 5,
  montadoras: [
    { id: "vw", nome: "Volkswagen", chave: "volkswagen", apelidos: ["vw"] },
    { id: "fiat", nome: "Fiat", chave: "fiat", apelidos: [] },
  ],
  modelos: [[0, "gol", "Gol"], [1, "uno", "Uno"]],
  pecas: [
    ["p1", 0, [[0, 0, 2009, 2016, "1.0 1.6"]], ["5U0 698 151", "FM-1042"]],
    ["p2", 0, [[0, 0, 2013, 2016, "1.0"], [1, 1, 2010, 0, ""]], []],
    ["p3", 1, [], []],
    ["p4", 0, [[1, -1, 0, 0, "1.4"]], []],
  ],
};

describe("índice", () => {
  const ind = lerIndice(BRUTO);
  test("lê uma vez para o Map; códigos viram texto de busca", () => {
    expect(ind.pecas.size).toBe(4);
    expect(ind.pecas.get("p1")!.aplicacoes[0]).toEqual({ montadora_id: "vw", modelo_chave: "gol", ano_de: 2009, ano_ate: 2016, motores: ["1.0", "1.6"] });
    expect(ind.pecas.get("p4")!.aplicacoes[0].modelo_chave).toBeNull();
    expect(textoExtraDaPeca(ind, "p1")).toContain("5u0698151");
    expect(textoExtraDaPeca(ind, "nada")).toBe("");
    expect(lerIndice(null).pecas.size).toBe(0);
  });
  test("filtro da busca: null sem carro; com carro, os ids", () => {
    expect(filtroDaBusca(ind, "pastilha")).toBeNull();
    expect(filtroDaBusca(ind, "filtro 2000")).toBeNull();
    const f = filtroDaBusca(ind, "pastilha gol 2015")!;
    expect(f.resto).toBe("pastilha");
    expect([...f.ids].sort()).toEqual(["p1", "p2", "p3"]);
    expect([...filtroDaBusca(ind, "uno 2020")!.ids].sort()).toEqual(["p2", "p3", "p4"]);
  });
  test("acima do teto: junta o índice de uma montadora", () => {
    const parte = lerIndice({ ...BRUTO, completo: true, pecas: [["p9", 0, [[1, 1, 2001, 2005, ""]], []]] });
    const vazio = lerIndice({ versao: 1, completo: false, total_aplicacoes: 300000, montadoras: [], modelos: [], pecas: [], por_montadora: [["vw", 200000]] });
    expect(vazio.completo).toBe(false);
    expect(vazio.porMontadora.get("vw")).toBe(200000);
    const junto = juntarIndices(vazio, parte);
    expect(junto.pecas.has("p9")).toBe(true);
    expect(junto.modelos.filter((m) => m.chave === "uno")).toHaveLength(1);
  });
});

describe("vista Por veículo", () => {
  const ind = lerIndice(BRUTO);
  const lista = ["p1", "p2", "p3", "p4", "p5"];
  test("contagens sem escolha", () => {
    const r = resumoPorVeiculo(ind, lista, SELECAO_VAZIA);
    expect(r.montadoras).toEqual([{ id: "vw", nome: "Volkswagen", n: 2 }, { id: "fiat", nome: "Fiat", n: 2 }]);
    expect(r.qualquer).toBe(1);
    expect(r.semVeiculo).toBe(1);
    expect(r.ids).toBeNull();
  });
  test("Gol: um modelo só, chips de ano e motor, título", () => {
    const r = resumoPorVeiculo(ind, lista, { montadora: "vw", modelo: "gol", faixa: null, motor: null });
    expect(r.modelos).toEqual([{ chave: "gol", nome: "Gol", n: 2 }]);
    expect(r.motores).toEqual(["1.0", "1.6"]);
    expect([...r.ids!].sort()).toEqual(["p1", "p2"]);
    const r2 = resumoPorVeiculo(ind, lista, { montadora: "vw", modelo: "gol", faixa: r.faixas[r.faixas.length - 1], motor: "1.6" });
    expect([...r2.ids!]).toEqual(["p1"]);
    expect(r2.titulo).toMatch(/^Gol 1\.6 · .+ · 1 peça$/);
  });
  test("qualquer carro e sem veículo", () => {
    expect([...resumoPorVeiculo(ind, lista, { ...SELECAO_VAZIA, montadora: "qualquer" }).ids!]).toEqual(["p3"]);
    expect([...resumoPorVeiculo(ind, lista, { ...SELECAO_VAZIA, montadora: "sem" }).ids!]).toEqual(["p5"]);
  });
  test("subtítulo da linha", () => {
    expect(textoServeEm(ind.pecas.get("p2"))).toBe("serve em 2 veículos");
    expect(textoServeEm(ind.pecas.get("p1"))).toBe("serve em 1 veículo");
    expect(textoServeEm(ind.pecas.get("p3"))).toBe("serve em qualquer carro");
    expect(textoServeEm(undefined)).toBeNull();
  });
});

describe("ficha da peça", () => {
  const gol: AplicacaoDaFicha = { id: "a1", montadora: { id: "vw", nome: "Volkswagen" }, modelo: { id: "m1", nome: "Gol" }, ano_de: 2009, ano_ate: 2016, motores: ["1.6", "1.0"], observacao: null };
  test("copiar de outra peça sem repetir", () => {
    const outra = [{ ...gol, id: "b1", motores: ["1.0", "1.6"] }, { ...gol, id: "b2", ano_de: 2017, ano_ate: null }];
    const r = copiarLinhas([gol], outra);
    expect(r.copiadas).toBe(1);
    expect(r.jaTinha).toBe(1);
    expect(r.lista[1].id).toBeUndefined();
    expect(textoDoCopiar(1, 1)).toBe("1 veículo copiado. 1 já estava na lista.");
    expect(textoDoCopiar(6, 2)).toBe("6 veículos copiados. 2 já estavam na lista.");
  });
  test("PUT: modelo novo vai por nome; qualquer carro zera a lista", () => {
    const novo: AplicacaoDaFicha = { ...gol, id: undefined, modelo: { nome: "Gol G5" } };
    const corpo = corpoDoPutDaPeca({ qualquer_carro: false, aplicacoes: [gol, novo], codigos: { original: ["X"], similares: [] } });
    expect(corpo.aplicacoes.map((a) => [a.modelo_id, a.modelo_nome])).toEqual([["m1", null], [null, "Gol G5"]]);
    expect(corpoDoPutDaPeca({ qualquer_carro: true, aplicacoes: [gol], codigos: { original: [], similares: [] } }).aplicacoes).toEqual([]);
  });
  test("resposta do servidor", () => {
    expect(fichaDaPecaDoServidor(null).aplicacoes).toEqual([]);
    const f = fichaDaPecaDoServidor({ qualquer_carro: false, aplicacoes: [{ id: "a", montadora: { id: "vw", nome: "Volkswagen" }, modelo: null, motores: ["1.0"] }], codigos: { original: ["A"], similares: ["B"] } });
    expect(f.aplicacoes[0]).toMatchObject({ montadora: { id: "vw" }, modelo: null, ano_de: null });
    expect(f.codigos.similares).toEqual(["B"]);
  });
  test("só a frente mecanica liga", () => {
    expect(pecasPorVeiculoLigado("mecanica")).toBe(true);
    expect(pecasPorVeiculoLigado("matcon")).toBe(false);
    expect(pecasPorVeiculoLigado(null)).toBe(false);
  });
});

describe("planilha de veículos", () => {
  const { linhasDaPlanilhaDeVeiculos, linhaProntaNaPrevia, textoDaPrevia, textoDoResultado } = require("@/utils/aplicacoes");
  test("colunas pelo nome, sem acento", () => {
    const rows = [
      { "Código": "FM-1042", "Montadora": "VW", "Modelo": "Gol", "Ano de": "2009", "Ano até": "2016", "Motor": "1.0 / 1.6" },
      { "Código": "", "Montadora": "", "Modelo": "", "Ano de": "", "Ano até": "", "Motor": "" },
      { "Código": "TF-220", "Montadora": "Fiat", "Modelo": "Uno", "Ano de": "2016", "Ano até": "2010", "Motor": "" },
    ];
    const r = linhasDaPlanilhaDeVeiculos(rows, [2, 3, 4]);
    expect(r.faltam).toEqual([]);
    expect(r.linhas).toHaveLength(2);
    expect(r.linhas[0]).toEqual({ linha: 2, codigo: "FM-1042", montadora: "VW", modelo: "Gol", ano_de: "2009", ano_ate: "2016", motor: "1.0 / 1.6" });
    expect(r.linhas.map(linhaProntaNaPrevia)).toEqual([true, false]);
    const { problemaNaPrevia, erroDaFichaDaPeca, FICHA_DA_PECA_VAZIA } = require("@/utils/aplicacoes");
    const ap = { montadora: { id: "m", nome: "VW" }, modelo: null, ano_de: null, ano_ate: null, motores: [] as string[], observacao: null };
    expect(erroDaFichaDaPeca(FICHA_DA_PECA_VAZIA)).toBeNull();
    expect(erroDaFichaDaPeca({ ...FICHA_DA_PECA_VAZIA, aplicacoes: Array(301).fill(ap) })).toBe("No máximo 300 veículos por peça.");
    expect(erroDaFichaDaPeca({ ...FICHA_DA_PECA_VAZIA, aplicacoes: [{ ...ap, motores: ["1.0", "1.3", "1.4", "1.5", "1.6", "1.8", "2.0", "2.4", "3.0"] }] })).toBe("No máximo 8 motores por veículo.");
    expect(erroDaFichaDaPeca({ ...FICHA_DA_PECA_VAZIA, codigos: { original: ["---"], similares: [] } })).toBe('Código "---" sem letras nem números.');
    expect(erroDaFichaDaPeca({ ...FICHA_DA_PECA_VAZIA, codigos: { original: ["5U0 698 151"], similares: ["TF-220"] } })).toBeNull();
    const base = { linha: 2, codigo: "FM-1", montadora: "VW", modelo: "", ano_de: "", ano_ate: "", motor: "" };
    expect(problemaNaPrevia(base)).toBeNull();
    expect(problemaNaPrevia({ ...base, codigo: "" })).toBe("Falta o código da peça");
    expect(problemaNaPrevia({ ...base, montadora: "" })).toBe("Falta a montadora");
    expect(problemaNaPrevia({ ...base, ano_de: "15" })).toBe("Ano inválido");
    expect(problemaNaPrevia({ ...base, ano_de: "2016", ano_ate: "2009" })).toBe("Ano inválido");
    expect(linhasDaPlanilhaDeVeiculos([{ Nome: "x" }], [2]).faltam).toEqual(["código", "montadora"]);
  });
  test("textos", () => {
    expect(textoDaPrevia(312, 298)).toBe("312 linhas: 298 prontas, 14 com problema");
    expect(textoDoResultado(298, 120, 14)).toBe("298 veículos ligados a 120 peças. 14 linhas puladas.");
    expect(textoDoResultado(1, 1, 0)).toBe("1 veículo ligado a 1 peça.");
  });
});

describe("vista Por marca e linha da peça", () => {
  const { marcasDaLista, naMarca, linhaDaPeca, SEM_MARCA, textoDaBuscaVazia } = require("@/utils/aplicacoes");
  test("marcas com contagem, sem serviço, Sem marca no fim", () => {
    const ps = [{ brand: "Freiomax" }, { brand: "freiomax " }, { brand: "Rota" }, { brand: "" }, { brand: "X", unit: "srv" }];
    expect(marcasDaLista(ps)).toEqual([
      { chave: "freiomax", nome: "Freiomax", n: 2 }, { chave: "rota", nome: "Rota", n: 1 }, { chave: SEM_MARCA, nome: "Sem marca", n: 1 },
    ]);
    expect(naMarca({ brand: "FREIOMAX" }, "freiomax")).toBe(true);
    expect(naMarca({ brand: null }, SEM_MARCA)).toBe(true);
  });
  test("linha e vazio", () => {
    const ind = lerIndice(BRUTO);
    expect(linhaDaPeca({ brand: "Freiomax", sku: "FM-1042" }, ind.pecas.get("p2"))).toBe("Freiomax · cód. FM-1042 · serve em 2 veículos");
    expect(linhaDaPeca({}, undefined)).toBeNull();
    expect(textoDaBuscaVazia(143)).toBe("Nenhuma peça marcada para este carro. Peças sem veículo ligado: 143.");
  });
});

describe("modelo repetido no grupo e loja acima do teto", () => {
  const { indiceDoCatalogo, montadorasDaBusca } = require("@/utils/aplicacoes");
  test("dois \"Gol\" (matriz e filial) viram um modelo só, por montadora + chave", () => {
    const cat = {
      montadoras: [{ id: "vw", nome: "Volkswagen", chave: "volkswagen", apelidos: ["vw"] }],
      modelos: [
        { id: "m1", montadora_id: "vw", nome: "Gol", chave: "gol" },
        { id: "m2", montadora_id: "vw", nome: "GOL", chave: "gol" },
      ],
    };
    const ind = indiceDoCatalogo(cat, new Map([["vw", 300000]]), 300000);
    expect(ind.completo).toBe(false);
    expect(ind.modelos).toEqual([{ montadora_id: "vw", chave: "gol", nome: "Gol" }]);
    expect(montadorasDaBusca(ind, "pastilha gol 2015")).toEqual(["vw"]);
    expect(montadorasDaBusca(ind, "filtro 2000")).toEqual([]);
    // Sem as peças da montadora ainda: a busca com carro cai no texto da peça.
    const f = filtroDaBusca(ind, "pastilha gol 2015")!;
    expect(f.ids.size).toBe(0);
    expect(f.termos).toBe("gol 2015");
  });
});
