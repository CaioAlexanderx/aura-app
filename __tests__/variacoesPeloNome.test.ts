// ============================================================
// AURA. — Motor que acha cor/tamanho no nome do produto (15/12/2026)
//
// Nomes reais do catálogo da Lulume Baby & Kids (cada cor/tamanho um
// produto, tudo no nome) e da planilha nova dela. O que estes testes
// seguram:
//   1. o que o motor separa: modelo, tamanho, cor e o código da cor;
//   2. o que ele JUNTA (mesmo modelo, 2+ combinações);
//   3. o que ele RECUSA (na dúvida, não separa);
//   4. aplicarVariacoes escreve Nome/Cor/Tamanho/Referência nas linhas
//      confirmadas, sem mexer nas outras nem na ordem.
// ============================================================
import {
  aplicarVariacoes,
  aprenderDoLote,
  ehCodigo,
  ehTamanho,
  ordenarTamanhos,
  separarNome,
  sugerirVariacoes,
  type LinhaParaSeparar,
} from "@/utils/variacoesPeloNome";

const LULUME = [
  "BODY MANGA CURTA EM SUEDINE M 120722 BAUNILHA",
  "BODY MANGA CURTA EM SUEDINE P 120722 BAUNILHA",
  "BODY MANGA CURTA EM SUEDINE G 000101 BRANCO ESPECIAL",
  "BODY MANGA CURTA EM SUEDINE RN 120722 BAUNILHA",
  "BODY MANGA CURTA EM SUEDINE GG 000101 BRANCO ESPECIAL",
  "BLUSA EM COTTON COM GOLA EM RENDA 01 000106 NATURAL",
  "BLUSA EM COTTON COM GOLA EM RENDA 02 000106 NATURAL",
  "BLUSA EM COTTON COM GOLA EM RENDA 08 000106 NATURAL",
  "CONJUNTO MASCULINO 19219 LR SEVILHA 4",
  "CONJUNTO MASCULINO 19219 LR SEVILHA 2T",
  "BODY MANGA CURTA PESSEGO M 120915",
  "BODY MANGA CURTA PESSEGO P 120915",
  "BODY MANGA CURTA VERDE  PR 136007",
  "CONJ CAMISETA SUEDINE E BERMUDA 000101 2 BRANCO ESPECIAL",
  "CONJ CAMISETA SUEDINE E BERMUDA 000101 4 BRANCO ESPECIAL",
  "MACACAO MANGA LONGA PLUSH M DIG358",
  "MACACAO MANGA LONGA PLUSH G DIG358",
  "MACACAO MANGA LONGA PLUSH M AB2611",
];

const linhas = (nomes: string[], extra: Partial<LinhaParaSeparar> = {}): LinhaParaSeparar[] =>
  nomes.map((nome, index) => ({ index, nome, unidade: "un", marca: null, preco: "39,90", ...extra }));

const grupoDe = (gs: ReturnType<typeof sugerirVariacoes>, modelo: string) => gs.find((g) => g.modelo === modelo);

describe("peças", () => {
  it("tamanhos conhecidos", () => {
    for (const t of ["RN", "PP", "P", "M", "G", "GG", "XG", "EG", "U", "1", "16", "01", "08", "2T", "8T", "34", "48", "único"]) {
      expect(ehTamanho(t)).toBe(true);
    }
    for (const t of ["PR", "17", "0", "9T", "33", "49", "XL2", "120722"]) expect(ehTamanho(t)).toBe(false);
  });
  it("códigos de cor/estampa", () => {
    for (const t of ["120722", "000101", "19219", "DIG358", "AB2611"]) expect(ehCodigo(t)).toBe(true);
    for (const t of ["M", "2T", "12", "BAUNILHA", "G1"]) expect(ehCodigo(t)).toBe(false);
  });
  it("ordena tamanhos como na arara", () => {
    expect(ordenarTamanhos(["GG", "M", "RN", "P", "G"])).toEqual(["RN", "P", "M", "G", "GG"]);
    expect(ordenarTamanhos(["4", "2T", "2", "10"])).toEqual(["2", "2T", "4", "10"]);
  });
});

describe("aprenderDoLote", () => {
  it("aprende a cor que anda sempre com o mesmo código de 6 dígitos", () => {
    const ctx = aprenderDoLote(LULUME);
    expect(ctx.aprendidas.get("baunilha")).toBe("120722");
    expect(ctx.aprendidas.get("natural")).toBe("000106");
    expect(ctx.aprendidas.get("pessego")).toBe("120915");
    expect(ctx.compostas.has("branco especial")).toBe(true);
    // 19219 tem 5 dígitos: não é código de cor
    expect(ctx.aprendidas.has("lr sevilha")).toBe(false);
  });
  it("cor que aparece com dois códigos diferentes não é aprendida", () => {
    const ctx = aprenderDoLote([
      "BODY X M 120722 BAUNILHA", "BODY X P 120722 BAUNILHA",
      "BODY Y M 999999 BAUNILHA",
    ]);
    expect(ctx.aprendidas.has("baunilha")).toBe(false);
  });
  it("uma linha só não ensina nada", () => {
    const ctx = aprenderDoLote(["BODY X M 120722 BAUNILHA"]);
    expect(ctx.aprendidas.size).toBe(0);
  });
});

describe("separarNome", () => {
  const ctx = aprenderDoLote(LULUME);

  it("MODELO TAMANHO CÓDIGO COR", () => {
    expect(separarNome("BODY MANGA CURTA EM SUEDINE M 120722 BAUNILHA", ctx)).toMatchObject({
      modelo: "BODY MANGA CURTA EM SUEDINE", tamanho: "M", cor: "BAUNILHA", codigo: "120722", tipoDaCor: "aprendida",
    });
  });
  it("cor composta que o lote repete", () => {
    expect(separarNome("BODY MANGA CURTA EM SUEDINE G 000101 BRANCO ESPECIAL", ctx)).toMatchObject({
      modelo: "BODY MANGA CURTA EM SUEDINE", tamanho: "G", cor: "BRANCO ESPECIAL", codigo: "000101",
    });
  });
  it("tamanho 01..08", () => {
    expect(separarNome("BLUSA EM COTTON COM GOLA EM RENDA 01 000106 NATURAL", ctx)).toMatchObject({
      modelo: "BLUSA EM COTTON COM GOLA EM RENDA", tamanho: "01", cor: "NATURAL",
    });
  });
  it("MODELO CÓDIGO TAMANHO COR", () => {
    expect(separarNome("CONJ CAMISETA SUEDINE E BERMUDA 000101 2 BRANCO ESPECIAL", ctx)).toMatchObject({
      modelo: "CONJ CAMISETA SUEDINE E BERMUDA", tamanho: "2", cor: "BRANCO ESPECIAL", codigo: "000101",
    });
  });
  it("MODELO COR TAMANHO CÓDIGO", () => {
    expect(separarNome("BODY MANGA CURTA PESSEGO M 120915", ctx)).toMatchObject({
      modelo: "BODY MANGA CURTA", tamanho: "M", cor: "PESSEGO", codigo: "120915",
    });
  });
  it("cor da paleta, sem precisar do lote", () => {
    expect(separarNome("CALCA LEGGING AZUL MARINHO M")).toMatchObject({ modelo: "CALCA LEGGING", cor: "AZUL MARINHO", tamanho: "M" });
    expect(separarNome("Vestido Rodado Preta P")).toMatchObject({ modelo: "Vestido Rodado", cor: "Preta", tamanho: "P" });
  });
  it("palavra desconhecida antes do tamanho fica no modelo (SEVILHA não é cor conhecida)", () => {
    expect(separarNome("CONJUNTO MASCULINO 19219 LR SEVILHA 4", ctx)).toMatchObject({
      modelo: "CONJUNTO MASCULINO 19219 LR SEVILHA", tamanho: "4", cor: null, codigo: null,
    });
  });
  it("estampa (DIG358) sem cor fica no modelo", () => {
    expect(separarNome("MACACAO MANGA LONGA PLUSH M DIG358", ctx)).toMatchObject({
      modelo: "MACACAO MANGA LONGA PLUSH DIG358", tamanho: "M", cor: null,
    });
  });
  it("cor que o lote não confirma: só o tamanho sai, o bloco código+cor fica no modelo", () => {
    // na Lulume, NATURAL aparece com 000106 e com 000133: são duas cores
    const lote = aprenderDoLote([
      "CONJUNTO BODY E CALCA EM SUEDINE G 000106 NATURAL", "CONJUNTO BODY E CALCA EM SUEDINE G 000133 NATURAL",
      "CONJUNTO BODY E CALCA EM SUEDINE M 000106 NATURAL", "CONJUNTO BODY E CALCA EM SUEDINE M 000133 NATURAL",
    ]);
    expect(lote.aprendidas.has("natural")).toBe(false);
    expect(separarNome("CONJUNTO BODY E CALCA EM SUEDINE G 000133 NATURAL", lote)).toMatchObject({
      modelo: "CONJUNTO BODY E CALCA EM SUEDINE 000133 NATURAL", tamanho: "G", cor: null,
    });
    // estampa com nome e número
    expect(separarNome("BODY MANGA CURTA EM SUEDINE GG AB2615 ABSTRATO 2615")).toMatchObject({
      modelo: "BODY MANGA CURTA EM SUEDINE AB2615 ABSTRATO 2615", tamanho: "GG",
    });
  });

  it("na dúvida não separa", () => {
    // PR pode ser prematuro ou preto: não é tamanho conhecido
    expect(separarNome("BODY MANGA CURTA VERDE  PR 136007", ctx)).toBeNull();
    // palavra desconhecida no fim do nome, sem código junto
    expect(separarNome("BLUSA RENDA 01 NATURAL")).toBeNull();
    // tamanho sem nada depois que dê para ler, só palavras
    expect(separarNome("CONJUNTO FEMININO 12889 CM OFF WHITE GB")).toBeNull();
    // sem modelo
    expect(separarNome("M 120722 BAUNILHA", ctx)).toBeNull();
    // nada no fim
    expect(separarNome("CANECA DE PORCELANA")).toBeNull();
    expect(separarNome("")).toBeNull();
  });
});

describe("sugerirVariacoes — junta", () => {
  const gs = sugerirVariacoes(linhas(LULUME));

  it("o body de suedine vira um modelo com 2 cores e 5 tamanhos", () => {
    const g = grupoDe(gs, "BODY MANGA CURTA EM SUEDINE")!;
    expect(g).toBeTruthy();
    expect(g.cores).toEqual(["BAUNILHA", "BRANCO ESPECIAL"]);
    expect(g.tamanhos).toEqual(["RN", "P", "M", "G", "GG"]);
    expect(g.linhas.map((l) => l.index)).toEqual([0, 1, 2, 3, 4]);
    expect(g.linhas[0]).toMatchObject({ cor: "BAUNILHA", codigoCor: "120722", tamanho: "M" });
    // BAUNILHA veio do lote, não da paleta: confiança média, com o motivo
    expect(g.confianca).toBe("media");
    expect(g.motivos.join(" ")).toContain("BAUNILHA sempre com o código 120722");
  });

  it("uma cor só no grupo: a cor fica no nome e variam os tamanhos", () => {
    const g = grupoDe(gs, "BLUSA EM COTTON COM GOLA EM RENDA 000106 NATURAL")!;
    expect(g.cores).toEqual([]);
    expect(g.tamanhos).toEqual(["01", "02", "08"]);
    const c = grupoDe(gs, "CONJ CAMISETA SUEDINE E BERMUDA 000101 BRANCO ESPECIAL")!;
    expect(c.tamanhos).toEqual(["2", "4"]);
  });

  it("tamanho infantil com T", () => {
    const g = grupoDe(gs, "CONJUNTO MASCULINO 19219 LR SEVILHA")!;
    expect(g.tamanhos).toEqual(["2T", "4"]);
  });

  it("estampa diferente é outro modelo", () => {
    const g = grupoDe(gs, "MACACAO MANGA LONGA PLUSH DIG358")!;
    expect(g.tamanhos).toEqual(["M", "G"]);
    expect(grupoDe(gs, "MACACAO MANGA LONGA PLUSH AB2611")).toBeUndefined();
  });

  it("cores da paleta: confiança alta", () => {
    const g = sugerirVariacoes(linhas(["LEGGING BASICA PRETA P", "LEGGING BASICA PRETA M", "LEGGING BASICA ROSA P"]));
    expect(g).toHaveLength(1);
    expect(g[0]).toMatchObject({ modelo: "LEGGING BASICA", confianca: "alta", cores: ["PRETA", "ROSA"], tamanhos: ["P", "M"] });
  });

  it("cada linha fica com a sua posição (o índice do backend)", () => {
    const g = sugerirVariacoes([
      { index: 7, nome: "SAIA TULE P" }, { index: 3, nome: "SAIA TULE M" },
    ]);
    expect(g[0].linhas.map((l) => l.index).sort()).toEqual([3, 7]);
  });
});

describe("sugerirVariacoes — recusa", () => {
  it("o mesmo código de 6 dígitos com cores diferentes é referência de modelo: não junta modelos diferentes", () => {
    const gs = sugerirVariacoes(linhas([
      "TENIS RUNNER 123456 PRETO 38", "TENIS RUNNER 123456 PRETO 40",
      "TENIS RUNNER 654321 PRETO 38", "TENIS RUNNER 654321 PRETO 40",
    ]));
    expect(gs.map((g) => g.modelo).sort()).toEqual(["TENIS RUNNER 123456 PRETO", "TENIS RUNNER 654321 PRETO"]);
  });

  it("mesma palavra de cor com dois códigos (NATURAL 000106 x 000133) vira dois modelos", () => {
    const gs = sugerirVariacoes(linhas([
      "CONJUNTO BODY E CALCA EM SUEDINE P 000106 NATURAL", "CONJUNTO BODY E CALCA EM SUEDINE M 000106 NATURAL",
      "CONJUNTO BODY E CALCA EM SUEDINE P 000133 NATURAL", "CONJUNTO BODY E CALCA EM SUEDINE M 000133 NATURAL",
    ]));
    expect(gs.map((g) => g.modelo).sort()).toEqual([
      "CONJUNTO BODY E CALCA EM SUEDINE 000106 NATURAL", "CONJUNTO BODY E CALCA EM SUEDINE 000133 NATURAL",
    ]);
  });

  it("tamanhos de letra e de número juntos: confiança média e aviso", () => {
    const gs = sugerirVariacoes(linhas(["MACAQUINHO EM SUEDINE G AB2613 ABSTRATO 2613", "MACAQUINHO EM SUEDINE 01 AB2613 ABSTRATO 2613"]));
    expect(gs[0].confianca).toBe("media");
    expect(gs[0].avisos.join(" ")).toContain("letra (P, M, G) e de número");
  });

  it("a mesma combinação repetida dentro de um grupo: confiança média (estoque somado)", () => {
    const gs = sugerirVariacoes(linhas(["SAIA TULE P", "SAIA TULE P", "SAIA TULE M"]));
    expect(gs[0].confianca).toBe("media");
    expect(gs[0].avisos.join(" ")).toContain("estoque é somado");
  });

  it("só a cor mudando (sem tamanho) não vira grupo", () => {
    expect(sugerirVariacoes(linhas(["SUCO UVA", "SUCO LARANJA"]))).toEqual([]);
    expect(sugerirVariacoes(linhas(["CANETA ESFEROGRAFICA AZUL", "CANETA ESFEROGRAFICA PRETA"]))).toEqual([]);
  });

  it("uma linha só, ou a mesma combinação repetida, não vira grupo", () => {
    expect(sugerirVariacoes(linhas(["BODY LISO M"]))).toEqual([]);
    expect(sugerirVariacoes(linhas(["BODY LISO M", "BODY LISO M"]))).toEqual([]);
  });

  it("unidade ou marca diferentes não juntam", () => {
    const gs = sugerirVariacoes([
      { index: 0, nome: "MEIA SOQUETE P", marca: "Lupo" },
      { index: 1, nome: "MEIA SOQUETE M", marca: "Puket" },
    ]);
    expect(gs).toEqual([]);
  });

  it("modelo com o mesmo nome de uma linha solta da planilha: o grupo cai", () => {
    const todas = linhas(["BODY LISO", "BODY LISO P", "BODY LISO M"]);
    expect(sugerirVariacoes(todas.slice(1), todas)).toEqual([]);
  });

  it("grupo com linha sem tamanho não sai (o backend recusaria a linha)", () => {
    const gs = sugerirVariacoes(linhas(["BODY LISO BRANCO P", "BODY LISO BRANCO M", "BODY LISO ROSA"]));
    // ROSA sem tamanho fica de fora; BRANCO P/M continua (uma cor só: cor no nome)
    expect(gs.map((g) => g.modelo)).toEqual(["BODY LISO BRANCO"]);
  });

  it("só números mudando: sugere, mas com confiança média e aviso", () => {
    const gs = sugerirVariacoes(linhas(["ALICATE UNIVERSAL 10", "ALICATE UNIVERSAL 12"]));
    expect(gs).toHaveLength(1);
    expect(gs[0].confianca).toBe("media");
    expect(gs[0].avisos.join(" ")).toContain("Confira se são mesmo tamanhos");
  });

  it("preço diferente ou código interno diferente: avisa e baixa a confiança", () => {
    const gs = sugerirVariacoes([
      { index: 0, nome: "LEGGING BASICA PRETA P", preco: "39,90", sku: "A1" },
      { index: 1, nome: "LEGGING BASICA PRETA M", preco: "42,90", sku: "A2" },
      { index: 2, nome: "LEGGING BASICA ROSA P", preco: "39,90", sku: "A3" },
    ]);
    expect(gs[0].confianca).toBe("media");
    expect(gs[0].limparCodigo).toBe(true);
    expect(gs[0].avisos.join(" ")).toMatch(/Preços diferentes/);
  });
});

describe("aplicarVariacoes", () => {
  const rows = [
    { NOME: "BODY MANGA CURTA EM SUEDINE M 120722 BAUNILHA", "PREÇO": "39,90", "CÓDIGO": "" },
    { NOME: "BODY MANGA CURTA EM SUEDINE P 120722 BAUNILHA", "PREÇO": "39,90", "CÓDIGO": "" },
    { NOME: "CANECA", "PREÇO": "10", "CÓDIGO": "X9" },
  ];
  const mapa = { NOME: "name", "PREÇO": "price", "CÓDIGO": "sku" };

  it("escreve nome, cor e tamanho nas linhas confirmadas; cria as colunas que faltam", () => {
    const r = aplicarVariacoes(rows, mapa, [{
      modelo: "BODY MANGA CURTA EM SUEDINE",
      linhas: [{ index: 0, cor: "BAUNILHA", tamanho: "M" }, { index: 1, cor: "BAUNILHA", tamanho: "P" }],
    }]);
    expect(r.mapa).toEqual({ ...mapa, "Cor (do nome)": "color", "Tamanho (do nome)": "size" });
    expect(r.rows[0]).toEqual({ NOME: "BODY MANGA CURTA EM SUEDINE", "PREÇO": "39,90", "CÓDIGO": "", "Cor (do nome)": "BAUNILHA", "Tamanho (do nome)": "M" });
    expect(r.rows[1]["Tamanho (do nome)"]).toBe("P");
    // a outra linha e a planilha original não mudam
    expect(r.rows[2]).toBe(rows[2]);
    expect(rows[0].NOME).toBe("BODY MANGA CURTA EM SUEDINE M 120722 BAUNILHA");
    expect(r.rows).toHaveLength(3);
  });

  it("usa as colunas Cor/Tamanho da planilha quando existem", () => {
    const rs = [{ Produto: "SAIA TULE P", Valor: "1", Cor: "", Tam: "" }, { Produto: "SAIA TULE M", Valor: "1", Cor: "", Tam: "" }];
    const r = aplicarVariacoes(rs, { Produto: "name", Valor: "price", Cor: "color", Tam: "size" }, [{
      modelo: "SAIA TULE", linhas: [{ index: 0, cor: null, tamanho: "P" }, { index: 1, cor: null, tamanho: "M" }],
    }]);
    expect(Object.keys(r.mapa)).toEqual(["Produto", "Valor", "Cor", "Tam"]);
    expect(r.rows.map((x) => [x.Produto, x.Tam])).toEqual([["SAIA TULE", "P"], ["SAIA TULE", "M"]]);
  });

  it("referência: igual no grupo fica; diferente (ou limparCodigo) sai, para o backend juntar pelo nome", () => {
    const rs = [
      { N: "SAIA TULE P", V: "1", R: "77" },
      { N: "SAIA TULE M", V: "1", R: "" },
      { N: "BLUSA P", V: "1", R: "A" },
      { N: "BLUSA M", V: "1", R: "B" },
    ];
    const r = aplicarVariacoes(rs, { N: "name", V: "price", R: "sku" }, [
      { modelo: "SAIA TULE", linhas: [{ index: 0, cor: null, tamanho: "P" }, { index: 1, cor: null, tamanho: "M" }] },
      { modelo: "BLUSA", linhas: [{ index: 2, cor: null, tamanho: "P" }, { index: 3, cor: null, tamanho: "M" }] },
    ]);
    expect(r.rows.map((x) => x.R)).toEqual(["77", "77", "", ""]);
  });

  it("nome de coluna nova não pisa numa coluna da planilha", () => {
    const rs = [{ NOME: "SAIA P", V: "1", "Tamanho (do nome)": "x" }];
    const r = aplicarVariacoes(rs, { NOME: "name", V: "price" }, [{ modelo: "SAIA", linhas: [{ index: 0, cor: null, tamanho: "P" }] }]);
    expect(r.mapa["Tamanho (do nome) 2"]).toBe("size");
    expect(r.rows[0]["Tamanho (do nome)"]).toBe("x");
  });

  it("sem grupos, devolve o mesmo", () => {
    const r = aplicarVariacoes(rows, mapa, []);
    expect(r.rows).toBe(rows);
    expect(r.mapa).toBe(mapa);
  });
});
