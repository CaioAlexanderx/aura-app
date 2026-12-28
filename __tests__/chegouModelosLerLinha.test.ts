/** Nota com cores e tamanhos: ler a descrição. Descrições inventadas, no padrão que se vê nas notas. */
import { lerLinhas, regrasDoAjuste } from "@/components/screens/estoque/chegou/modelos/lerLinha";
import type { ItemDoModeloNaNota, RegrasDoFornecedor } from "@/components/screens/estoque/chegou/modelos/tipos";

type D = string | [string, string];
const nota = (ds: D[], ncm: string | null = "61112000"): ItemDoModeloNaNota[] => ds.map((d, i) => ({
  n: i + 1, descricao: Array.isArray(d) ? d[0] : d, codigoFornecedor: Array.isArray(d) ? d[1] : null, codigoBarras: null, ncm,
  quantidade: 1, custoUnitario: 10, total: 10,
} as ItemDoModeloNaNota));
const ler = (ds: D[], ncm?: string | null, regras?: RegrasDoFornecedor) =>
  lerLinhas(nota(ds, ncm), regras).map((l) => [l.nome, l.cor && l.numeroDaCor ? l.cor + " #" + l.numeroDaCor : l.cor, l.tamanho]);

describe("lerLinhas: cada jeito de escrever", () => {
  test("tamanho, código da cor, cor", () => {
    expect(ler([
      "MACAQUINHO MANGA CURTA SUEDINE RN 112511 ROSA BEBE", "MACAQUINHO MANGA CURTA SUEDINE P 112511 ROSA BEBE",
      "CONJ CAMISETA E SHORT 04 144513 AZUL CABANA", "CONJ CAMISETA E SHORT 06 144777 SELVA",
      "MACAQUINHO REGATA G AB2611 ABSTRATO 2611", "MACAQUINHO REGATA M FL3307 FLORAL 3307",
    ])).toEqual([
      ["MACAQUINHO MANGA CURTA SUEDINE", "Rosa bebê", "RN"], ["MACAQUINHO MANGA CURTA SUEDINE", "Rosa bebê", "P"],
      ["CONJ CAMISETA E SHORT", "Azul cabana", "4"], ["CONJ CAMISETA E SHORT", "Selva", "6"],
      ["MACAQUINHO REGATA", "Abstrato #2611", "G"], ["MACAQUINHO REGATA", "Floral #3307", "M"],
    ]);
  });

  test("referência, sigla, cor abreviada ou composta, tamanho no fim", () => {
    expect(ler([
      "CONJUNTO MASCULINO 31476 BC BRANCO 1T", "CONJUNTO MASCULINO 31476 BC BRANCO 8", "CONJUNTO MASCULINO 31476 AZ PLANETA 8",
      "CONJUNTO MASCULINO 31476 220107 MARINHO 4", "GORRO LISO AZ MAR P", "GORRO LISO PT M", "GORRO LISO PRETO/BRANCO M", "GORRO LISO OFF WHITE M",
    ])).toEqual([
      ["CONJUNTO MASCULINO 31476", "Branco", "1T"], ["CONJUNTO MASCULINO 31476", "Branco", "8"], ["CONJUNTO MASCULINO 31476", "Azul planeta", "8"],
      ["CONJUNTO MASCULINO 31476", "Marinho", "4"], ["GORRO LISO", "Azul marinho", "P"], ["GORRO LISO", "Preto", "M"],
      ["GORRO LISO", "Preto/branco", "M"], ["GORRO LISO", "Off white", "M"],
    ]);
  });

  test("tamanho no começo, no meio e só no código do item", () => {
    expect(ler(["P BLUSA CANELADA AZUL", "M BLUSA CANELADA AZUL"])).toEqual([["BLUSA CANELADA", "Azul", "P"], ["BLUSA CANELADA", "Azul", "M"]]);
    expect(ler(["CALCA JOGGER 38 PRETA", "CALCA JOGGER 40 PRETA"], "62034200")).toEqual([["CALCA JOGGER", "Preta", "38"], ["CALCA JOGGER", "Preta", "40"]]);
    expect(ler([["BODY LISO", "1020-RN"], ["BODY LISO", "1020-P"]])).toEqual([["BODY LISO", null, "RN"], ["BODY LISO", null, "P"]]);
  });

  test("rótulos: TAM, COR e tamanho único", () => {
    expect(ler(["BODY TAM: 3 MESES COR: AZUL", "BODY TAM: 6 MESES COR: AZUL", "GORRO TAMANHO UNICO PRETO"])).toEqual([
      ["BODY", "Azul", "3 meses"], ["BODY", "Azul", "6 meses"], ["GORRO", "Preto", "Único"],
    ]);
  });

  test.each([
    ["adulto", ["PP", "P", "M", "G", "GG", "EXG", "EXGG"]],
    ["números de adulto", ["34", "36", "38", "40", "42", "44", "46", "48", "50", "52", "54", "56", "58", "60"]],
    ["bebê", ["RN", "P", "M", "G", "GG"]],
    ["infantil", ["1", "2", "3", "4", "5", "6", "7", "8"]],
    ["infantil com T", ["1T", "2T", "3T", "4T", "5T", "6T", "7T", "8T"]],
    ["meses", ["3 MESES", "6 MESES", "9 MESES", "12 MESES"]],
    ["anos", ["1 ANO", "2 ANOS", "3 ANOS", "8 ANOS"]],
    ["faixa de meses", ["0-3M", "3-6M", "6-9M", "9-12M"]],
    ["par bebê", ["0/3", "3/6", "6/9"]],
  ])("todos os tamanhos: %s", (_n, tams) => {
    for (const molde of [(t: string) => "VESTIDO RODADO VERDE " + t, (t: string) => "VESTIDO RODADO " + t + " VERDE"]) {
      const r = ler(tams.map(molde));
      expect(r.map((x) => [x[0], x[1]])).toEqual(tams.map(() => ["VESTIDO RODADO", "Verde"]));
      expect(new Set(r.map((x) => x[2])).size).toBe(tams.length);
      expect(r.every((x) => !!x[2])).toBe(true);
    }
  });

  test("calçado, inclusive numeração dupla", () => {
    expect(ler(["TENIS RUNNER 1020 34 PRETO", "TENIS RUNNER 1020 35 PRETO", "CHINELO SLIDE ROSA 33/34", "CHINELO SLIDE ROSA 35/36"], "64029990")).toEqual([
      ["TENIS RUNNER 1020", "Preto", "34"], ["TENIS RUNNER 1020", "Preto", "35"], ["CHINELO SLIDE", "Rosa", "33/34"], ["CHINELO SLIDE", "Rosa", "35/36"],
    ]);
  });
});

describe("sigla da cor seguida de um nome que não está na lista", () => {
  const so = (ds: D[]) => ler(ds).map((x) => x.slice(0, 2));

  test("a nota prova o lugar da sigla: o que vem depois é a cor, mesmo tecido ou desconhecido", () => {
    const tams = ["RN", "P", "M"];
    const r = ler(["AZ VENEZA", "CM OFF WHITE", "RS LINHO"].flatMap((c) => tams.map((t) => "MACACAO LONGO 50210 " + c + " " + t)));
    expect(r).toEqual(["Azul veneza", "Off white", "Rosa linho"].flatMap((c) => tams.map((t) => ["MACACAO LONGO 50210", c, t])));
    // Uma linha de cada cor, no mesmo tamanho: as outras da nota mostram onde fica o tamanho.
    expect(ler(["SAIA RODADA 61300 PT PRETO 8", "SAIA RODADA 61300 RS LINHO 8", "BLUSA LISA 61400 BC BRANCO 4", "BLUSA LISA 61400 BC BRANCO 6", "BLUSA LISA 61400 BC BRANCO 8"]).slice(0, 2))
      .toEqual([["SAIA RODADA 61300", "Preto", "8"], ["SAIA RODADA 61300", "Rosa linho", "8"]]);
  });

  test("sigla que não está na lista vale quando aparece com a cor em outra linha; a referência separa", () => {
    expect(ler(["POLO LISA 70110 CM CREME 4", "POLO LISA 70110 CM CREME 6", "BERMUDA SARJA 70220 CM VISCOSE 4", "BERMUDA SARJA 70220 CM VISCOSE 6"])).toEqual([
      ["POLO LISA 70110", "Creme", "4"], ["POLO LISA 70110", "Creme", "6"], ["BERMUDA SARJA 70220", "Viscose", "4"], ["BERMUDA SARJA 70220", "Viscose", "6"],
    ]);
  });

  test("sem prova, com sigla de várias cores ou com palavra de feitio, fica no nome", () => {
    expect(so(["BERMUDA 70220 CM VISCOSE 4", "BERMUDA 70220 CM VISCOSE 6"])).toEqual([["BERMUDA 70220 CM VISCOSE", null], ["BERMUDA 70220 CM VISCOSE", null]]);
    expect(so(["BLUSA 70110 ML AZUL P", "BLUSA 70110 ML VERDE P", "BLUSA 70330 ML VISCOSE P", "BLUSA 70330 ML VISCOSE M"]).slice(2)).toEqual([["BLUSA 70330 ML VISCOSE", null], ["BLUSA 70330 ML VISCOSE", null]]);
    expect(so(["BLUSA 70110 PT PRETO P", "BLUSA 70110 PT PRETO M", "BLUSA 70330 PT COM BOLSO P", "BLUSA 70330 PT COM BOLSO M"])[2]).toEqual(["BLUSA 70330 PT COM BOLSO", null]);
  });
});

describe("lerLinhas: número que não é tamanho", () => {
  test("quantidade, medida e número da estampa ficam no nome", () => {
    expect(ler([
      "KIT 3 CUECAS P", "KIT 3 CUECAS M", "PIJAMA 2 PECAS 4", "PIJAMA 2 PECAS 6", "CAMISETA TIME 10 P", "CAMISETA TIME 10 M", "TOALHA 50X100 AZUL", "TOALHA 70X140 AZUL",
    ])).toEqual([
      ["KIT 3 CUECAS", null, "P"], ["KIT 3 CUECAS", null, "M"], ["PIJAMA 2 PECAS", null, "4"], ["PIJAMA 2 PECAS", null, "6"],
      ["CAMISETA TIME 10", null, "P"], ["CAMISETA TIME 10", null, "M"], ["TOALHA 50X100 AZUL", null, null], ["TOALHA 70X140 AZUL", null, null],
    ]);
  });

  test("fora de roupa e calçado, número não vira tamanho e a cor não separa", () => {
    expect(ler(["BATOM MATTE 01", "BATOM MATTE 02", "ESMALTE ROSA 8ML", "ESMALTE NUDE 8ML"], "33041000").every((x) => x[1] === null && x[2] === null)).toBe(true);
    expect(ler(["PARAFUSO SEXTAVADO 8", "PARAFUSO SEXTAVADO 10"], "73181500").every((x) => x[2] === null)).toBe(true);
  });
});

describe("regras do fornecedor", () => {
  test("a palavra que a lojista disse que é nome sai da cor em toda a nota", () => {
    const ds = ["BLUSA MENTA AZUL P", "BLUSA MENTA AZUL M"];
    expect(ler(ds, undefined, { versao: 1, palavras: { AZUL: "nome" } }).map((x) => x[0]).every((n) => /AZUL/.test(String(n)))).toBe(true);
  });

  test("ajustar a leitura vira regra; sem mudança, as mesmas regras", () => {
    const [l] = lerLinhas(nota(["CALCA SARJA 12 PRETA"], "62034200"));
    const regras: RegrasDoFornecedor = { versao: 1 };
    expect(regrasDoAjuste(l.leitura, l.leitura, regras)).toBe(regras);
    const nova = l.leitura.map((p) => (p.texto === "SARJA" || /SARJA/.test(p.texto) ? { ...p, papel: "ignorar" as const } : p));
    expect(regrasDoAjuste(l.leitura, nova, regras).palavras).toMatchObject({ SARJA: "ignorar" });
  });
});
