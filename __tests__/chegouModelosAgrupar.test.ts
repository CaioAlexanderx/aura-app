/** Nota com cores e tamanhos: juntar em modelos, ligar à loja, perguntar na dúvida. */
import { agruparNota, comAsGrades, gradeDaResposta, produtosSemGradeLida, regrasLidas, regrasParaGuardar } from "@/components/screens/estoque/chegou/modelos/agrupar";
import { editar } from "@/components/screens/estoque/chegou/modelos/editar";
import { OPCAO_NOVA, OPCAO_VARIOS } from "@/components/screens/estoque/chegou/modelos/tipos";
import { nota, porNome, produto, quadro, variante } from "./fixtures/notaComGrade";

const linhasDe = (c: ReturnType<typeof agruparNota>) => c.modelos.flatMap((m) => m.celulas.flatMap((x) => x.linhasDaNota)).sort((a, b) => a - b);

describe("juntar", () => {
  test("nome, cor e tamanho viram um modelo; a soma é a da nota", () => {
    const itens = nota(["BLUSA CANELADA AZUL P", "BLUSA CANELADA AZUL M", "BLUSA CANELADA PRETO P", "SACOLA KRAFT"]);
    const c = agruparNota(itens, [], null);
    expect(c.modelos.map((m) => [m.nome, m.tipo])).toEqual([["Blusa canelada", "novo"], ["SACOLA KRAFT", "unico"]]);
    expect(quadro(c.modelos[0])).toEqual({ "Azul P": 2, "Azul M": 2, "Preto P": 2 });
    expect(c.modelos[0].tamanhos).toEqual(["P", "M"]);
    expect(linhasDe(c)).toEqual([1, 2, 3, 4]);
    expect(c.resumo).toMatchObject({ itens: 4, modelos: 1, itensAgrupados: 3, semCorETamanho: 1, total: 80, bate: true, faltamPrecos: 2, podeDarEntrada: false });
  });

  test("linha sem par segue como hoje, com a descrição inteira", () => {
    const c = agruparNota(nota(["BLUSA CANELADA AZUL P", "CALCA SARJA PRETA M"]), [], null);
    expect(c.modelos.map((m) => [m.tipo, m.nome, m.celulas[0].tamanho])).toEqual([["unico", "BLUSA CANELADA AZUL P", null], ["unico", "CALCA SARJA PRETA M", null]]);
  });

  test("a mesma peça em duas linhas se soma, com o custo médio; peças diferentes não", () => {
    const igual = agruparNota(nota([{ d: "BLUSA AZUL P", b: "111111", q: 1, c: 10 }, { d: "BLUSA AZUL P", b: "111111", q: 3, c: 20 }, "BLUSA AZUL M"]), [], null);
    const p = igual.modelos[0].celulas.find((x) => x.tamanho === "P")!;
    expect([p.quantidade, p.custo, p.linhasDaNota, p.totalDaNota]).toEqual([4, 17.5, [1, 2], 70]);
    const outra = agruparNota(nota(["BLUSA AZUL P", "BLUSA AZUL P", "BLUSA AZUL M", "BLUSA AZUL G"]), [], null);
    expect(outra.modelos.map((m) => m.tipo).sort()).toEqual(["novo", "unico", "unico"]);
    expect(linhasDe(outra)).toEqual([1, 2, 3, 4]);
  });

  test("linha com cor e linha sem cor não dividem a grade", () => {
    const c = agruparNota(nota(["BLUSA P", "BLUSA M", "BLUSA AZUL P", "BLUSA AZUL M"]), [], null);
    for (const m of c.modelos) expect(new Set(m.celulas.map((x) => x.corId === null)).size).toBe(1);
    expect(linhasDe(c)).toEqual([1, 2, 3, 4]);
  });

  test("mais de 30 cores: outro modelo, sem perder nada", () => {
    const itens = nota(Array.from({ length: 34 }, (_, i) => ["P", "M"].map((t) => "BLUSA ESTAMPADA " + t + " " + (100200 + i) + " ESTAMPA " + String.fromCharCode(65 + (i % 26)) + (i > 25 ? "Z" : "Y") + "K")).flat());
    const c = agruparNota(itens, [], null);
    expect(c.modelos.every((m) => m.cores.length <= 30)).toBe(true);
    expect(linhasDe(c)).toHaveLength(68);
    expect(new Set(c.modelos.map((m) => m.id)).size).toBe(c.modelos.length);
  });

  test("código de barras repetido em peças diferentes não vai", () => {
    const c = agruparNota(nota([{ d: "BLUSA AZUL P", b: "7891111111111" }, { d: "BLUSA AZUL M", b: "7891111111111" }]), [], null);
    expect(c.modelos[0].celulas.map((x) => x.barras)).toEqual([null, null]);
  });
});

describe("NCM por tamanho", () => {
  test("o de cada tamanho é o da nota; o vazio herda do mesmo lado e, sem ninguém, fica pendente", () => {
    const c = agruparNota(nota([
      { d: "BODY BRANCO RN" }, { d: "BODY BRANCO P", ncm: null }, { d: "BODY BRANCO 2", ncm: "61091000" }, { d: "BODY BRANCO 4", ncm: "00000000" },
    ]), [], null);
    expect(c.modelos[0].celulas.map((x) => [x.tamanho, x.ncm, x.ncmOrigem])).toEqual([
      ["RN", "61112000", "nota"], ["P", "61112000", "herdado"], ["2", "61091000", "nota"], ["4", "61091000", "herdado"],
    ]);
    const p = agruparNota(nota([{ d: "BODY BRANCO RN" }, { d: "BODY BRANCO 4", ncm: null }]), [], null);
    expect(p.modelos[0].celulas.map((x) => x.ncm)).toEqual(["61112000", null]);
  });
});

describe("o que a loja já tem", () => {
  const grade = [variante("v1", "Branco", "1T"), variante("v2", "Branco", "2T"), variante("v3", "Branco", "3T", { barras: "7899" })];
  const conjunto = produto("p1", "Conjunto masculino 31476", { has_variants: true, grade, price: 79.9 });
  const linhas = ["CONJUNTO MASCULINO 31476 BC BRANCO 1T", "CONJUNTO MASCULINO 31476 BC BRANCO 2", "CONJUNTO MASCULINO 31476 BC BRANCO 8"];

  test("casa pela grade; tamanho parecido pergunta; tamanho que falta é novo", () => {
    const c = agruparNota(nota(linhas), [conjunto], null);
    const m = c.modelos[0];
    expect([m.tipo, m.produtoId, m.achadoPor, m.preco, m.tamanhosNovos]).toEqual(["grade", "p1", "nome", 79.9, ["8"]]);
    expect(m.celulas.map((x) => [x.tamanho, x.variantId])).toEqual([["1T", "v1"], ["2", null], ["8", null]]);
    expect(m.perguntas.map((p) => [p.texto, p.apoio, p.opcoes.map((o) => o.rotulo)])).toEqual([[
      "O tamanho 2 da nota é o 2T da sua loja?", "Este modelo já tem 1T, 2T e 3T na sua loja. Na nota veio 2.", ["É o mesmo: somar no 2T", "É outro: criar o tamanho 2"],
    ]]);
    expect(c.resumo).toMatchObject({ faltamRespostas: 1, faltamPrecos: 0, podeDarEntrada: false });
  });

  test("grade ainda não lida: diz qual buscar e, com ela, casa", () => {
    const semGrade = { ...conjunto, grade: undefined };
    const c = agruparNota(nota(linhas), [semGrade], null);
    expect(produtosSemGradeLida(c)).toEqual(["p1"]);
    const c2 = agruparNota(nota(linhas), comAsGrades([semGrade], { p1: grade }), null);
    expect(c2.modelos[0].celulas[0].variantId).toBe("v1");
    expect(produtosSemGradeLida(c2)).toEqual([]);
  });

  test("uma linha só, sem par na nota, também acha o modelo da loja", () => {
    const c = agruparNota(nota(["CONJUNTO MASCULINO 31476 BRANCO 3T"]), [conjunto], null);
    expect([c.modelos[0].produtoId, c.modelos[0].celulas[0].variantId]).toEqual(["p1", "v3"]);
  });

  test("linha ligada que não diz a cor nem o tamanho pergunta qual chegou", () => {
    const c = agruparNota(nota([{ d: "CONJ MASC DIVERSOS", f: "X1" }]), [conjunto], null, { codigos: { X1: "p1" } });
    expect(c.modelos[0].perguntas[0]).toMatchObject({ tipo: "variante", opcoes: [{ id: "v1", rotulo: "Branco · 1T" }, { id: "v2" }, { id: "v3" }, { id: OPCAO_NOVA }, { id: OPCAO_VARIOS }] });
    const r = editar(c, { tipo: "responder", modeloId: c.modelos[0].id, perguntaId: "variante", resposta: "v2" });
    expect(r.modelos[0].celulas[0]).toMatchObject({ variantId: "v2", tamanho: "2T", quantidade: 2 });
    const volta = editar(r, { tipo: "responder", modeloId: c.modelos[0].id, perguntaId: "variante", resposta: null });
    expect(volta.modelos[0].celulas[0]).toMatchObject({ variantId: null, tamanho: null });
  });

  test("produtos soltos continuam soltos, num quadro só", () => {
    const loja = [produto("a", "Calça moletom 4", { barcode: "7890000000001" }), produto("b", "Calça moletom 6", { barcode: "7890000000002" })];
    const c = agruparNota(nota(["CALCA MOLETOM CINZA 4", "CALCA MOLETOM CINZA 6", "CALCA MOLETOM CINZA 8", "CALCA MOLETOM CINZA 10"]), loja, null);
    expect(c.modelos.map((m) => [m.tipo, m.celulas.map((x) => x.produtoId)])).toEqual([["soltos", ["a", "b"]], ["novo", [null, null]]]);
    expect(c.modelos[0].situacao).toBe("pronto");
  });

  test("NCM que a loja digitou não é trocado pela nota; o vazio é", () => {
    const g = [variante("v1", "Branco", "P", { ncm: "61091000", ncmOrigem: "manual" }), variante("v2", "Branco", "M")];
    const c = agruparNota(nota(["BODY BRANCO P", "BODY BRANCO M"]), [produto("p", "Body", { has_variants: true, grade: g })], null);
    expect(c.modelos[0].celulas.map((x) => [x.ncm, x.ncmOrigem])).toEqual([["61091000", "manual"], ["61112000", "nota"]]);
  });

  test("gradeDaResposta lê a cor e o tamanho dos atributos", () => {
    expect(gradeDaResposta([
      { id: "x", stock_qty: "4", barcode: "", color_name: "Azul", price_override: null, attributes: [{ attribute: "Cor", value: "#0000FF" }, { attribute: "Tamanho", value: "M" }] },
      { id: "y", is_active: false, attributes: [] },
    ])).toEqual([{ id: "x", cor: "Azul", hex: "#0000FF", tamanho: "M", estoque: 4, barras: null, preco: null, minimo: null, ncm: null, cest: null, ncmOrigem: null }]);
  });
});

describe("o número da estampa e as regras guardadas", () => {
  const linhas = ["REGATA G AB2611 ABSTRATO 2611", "REGATA M AB2611 ABSTRATO 2611", "REGATA M FL3307 FLORAL 3307"];

  test("pergunta com o texto do mockup; a resposta muda o nome e volta", () => {
    const c = agruparNota(nota(linhas), [], null);
    const m = c.modelos[0];
    expect(m.perguntas[0]).toMatchObject({
      texto: "O número faz parte do nome da estampa?", apoio: 'A nota traz "ABSTRATO 2611" e "FLORAL 3307".',
      opcoes: [{ id: "sim", rotulo: "Sim: Abstrato 2611" }, { id: "nao", rotulo: "Não: só Abstrato" }],
    });
    const nao = editar(c, { tipo: "responder", modeloId: m.id, perguntaId: "estampa", resposta: "nao" });
    expect(nao.modelos[0].cores.map((x) => x.nome)).toEqual(["Abstrato", "Floral"]);
    const sim = editar(nao, { tipo: "responder", modeloId: m.id, perguntaId: "estampa", resposta: "sim" });
    expect(sim.modelos[0].cores.map((x) => x.nome)).toEqual(["Abstrato 2611", "Floral 3307"]);
  });

  test("a segunda nota do mesmo fornecedor já vem respondida", () => {
    const c = agruparNota(nota(linhas), [], null);
    const regras = regrasParaGuardar(editar(c, { tipo: "responder", modeloId: c.modelos[0].id, perguntaId: "estampa", resposta: "nao" }));
    expect(regras).toMatchObject({ versao: 1, numeroNaEstampa: "nao" });
    const c2 = agruparNota(nota(linhas), [], JSON.parse(JSON.stringify(regras)));
    expect(c2.modelos[0].cores.map((x) => x.nome)).toEqual(["Abstrato", "Floral"]);
    expect(c2.resumo.faltamRespostas).toBe(0);
  });

  test("guarda o tamanho respondido, o nome do modelo e o nome da cor", () => {
    const loja = [produto("p1", "Conjunto", { has_variants: true, grade: [variante("v1", "Selva", "2T"), variante("v2", "Selva", "4T")] })];
    let c = agruparNota(nota(["CONJUNTO 2 112233 SELVA", "CONJUNTO 4T 112233 SELVA", "BODY LISO P 445566 PLANETA", "BODY LISO M 445566 PLANETA"]), loja, null);
    c = editar(c, { tipo: "responder", modeloId: porNome(c, "Conjunto").id, perguntaId: "tamanho:2", resposta: "mesmo" });
    const body = porNome(c, "Body liso");
    c = editar(c, { tipo: "mudarNome", modeloId: body.id, nome: "Body básico" });
    c = editar(c, { tipo: "mudarCor", modeloId: body.id, corId: body.cores[0].id, nome: "Azul galáxia" });
    const r = regrasParaGuardar(c);
    expect(r).toMatchObject({ tamanhos: { "2": "2T" }, cores: { PLANETA: "Azul galáxia" } });
    expect(Object.values(r.nomes || {})).toEqual(["Body básico"]);
    const c2 = agruparNota(nota(["BODY LISO P 445566 PLANETA", "BODY LISO M 445566 PLANETA", "CONJUNTO 2 112233 SELVA"]), loja, r);
    expect(porNome(c2, "Body básico").cores[0].nome).toBe("Azul galáxia");
    expect(porNome(c2, "Conjunto").celulas[0]).toMatchObject({ variantId: "v1", tamanho: "2T" });
  });

  test("2 e 2T na mesma nota nunca se juntam sozinhos", () => {
    const c = agruparNota(nota(["VESTIDO 2T ROSA", "VESTIDO 3T ROSA", "VESTIDO 2 AZUL", "VESTIDO 3T AZUL"]), [], null);
    expect(c.modelos[0].tamanhos).toEqual(["2", "2T", "3T"]);
    expect(c.modelos[0].perguntas.map((p) => p.tipo)).toEqual(["tamanho_nota"]);
    const r = editar(c, { tipo: "responder", modeloId: c.modelos[0].id, perguntaId: c.modelos[0].perguntas[0].id, resposta: "mesmo" });
    expect(r.modelos[0].tamanhos).toEqual(["2T", "3T"]);
  });

  test("regras estranhas do servidor não derrubam; as grandes cabem em 20 KB", () => {
    for (const x of [null, 3, "x", [], { versao: 9 }, { palavras: [1], formas: "a", tamanhos: { a: 1 } }]) expect(regrasLidas(x)).toEqual({ versao: 1 });
    const nomes = Object.fromEntries(Array.from({ length: 900 }, (_, i) => ["NOME NUMERO " + i, "Nome escolhido número " + i]));
    const r = regrasParaGuardar(agruparNota(nota(["BODY AZUL P"]), [], { versao: 1, nomes }));
    expect(Buffer.byteLength(JSON.stringify(r))).toBeLessThan(20000);
    expect(r.nomes!["NOME NUMERO 899"]).toBeTruthy();
  });
});

test("1.000 itens com 5.000 produtos na loja em menos de 1 segundo", () => {
  const cores = ["AZUL", "PRETO", "BRANCO", "ROSA BEBE", "VERDE MUSGO"], tams = ["RN", "P", "M", "G", "2", "4", "6", "8"];
  const itens = nota(Array.from({ length: 25 }, (_, m) => cores.flatMap((c) => tams.map((t) => "CONJUNTO MODELO " + (20100 + m) + " " + c + " " + t))).flat());
  expect(itens).toHaveLength(1000);
  const loja = Array.from({ length: 5000 }, (_, i) => produto("p" + i, i < 10 ? "Conjunto modelo " + (20100 + i) : "Produto da loja " + i, {
    barcode: String(6000000000000 + i), code: "C" + i, has_variants: i < 10,
    grade: i < 10 ? cores.flatMap((c) => tams.slice(0, 5).map((t) => variante(i + c + t, c, t))) : undefined,
  }));
  agruparNota(itens.slice(0, 50), loja, null); // aquece
  const t0 = performance.now();
  const c = agruparNota(itens, loja, null);
  const agrupar = performance.now() - t0;
  const t1 = performance.now();
  editar(c, { tipo: "mudarPreco", modeloId: c.modelos[3].id, preco: 10 });
  const edicao = performance.now() - t1;
  expect(c.modelos).toHaveLength(25);
  expect(c.modelos.filter((m) => m.tipo === "grade")).toHaveLength(10);
  expect(agrupar).toBeLessThan(1000);
  expect(edicao).toBeLessThan(100);
  if (process.env.MEDIR) console.log("agrupar " + agrupar.toFixed(0) + " ms, editar " + edicao.toFixed(1) + " ms");
});
