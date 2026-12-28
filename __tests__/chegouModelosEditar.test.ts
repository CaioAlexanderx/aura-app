/** Nota com cores e tamanhos: tudo se edita, tudo se desfaz, nada se perde. */
import { agruparNota, produtosSemGradeLida, regrasParaGuardar } from "@/components/screens/estoque/chegou/modelos/agrupar";
import { editar, MAX_PASSOS, podeJuntar, podeLigar, receberGrades } from "@/components/screens/estoque/chegou/modelos/editar";
import { itensDosModelos, partesDosModelos } from "@/components/screens/estoque/chegou/modelos/gravarModelos";
import { linhasDoModelo } from "@/components/screens/estoque/chegou/modelos/resumir";
import { celulaDe, ultimoPasso, type AcaoDoModelo, type ConferenciaPorModelo, type Modelo } from "@/components/screens/estoque/chegou/modelos/tipos";
import { congelar, nota, porNome, produto, quadro, variante } from "./fixtures/notaComGrade";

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
const body = (c: ConferenciaPorModelo) => porNome(c, "Body canelado");
const id = body(comeco()).id;
const conj = porNome(comeco(), "Conjunto moletom").id;

test("a nota do teste: 4 quadros e a soma certa", () => {
  const c = comeco();
  expect(c.modelos.map((m) => [m.nome, m.tipo])).toEqual([["Body canelado", "novo"], ["Conjunto moletom", "grade"], ["Regata", "novo"], ["SACOLA KRAFT", "unico"]]);
  expect(c.resumo).toMatchObject({ total: 248, totalDaNota: 248, diferenca: 0, bate: true, faltamRespostas: 2, faltamPrecos: 2, faltaDecidir: 4 });
});

describe("cada edição, e desfazer", () => {
  const branco = body(comeco()).cores[0].id, azul = body(comeco()).cores[1].id;
  const casos: Array<[string, AcaoDoModelo, (m: Modelo, c: ConferenciaPorModelo) => unknown, unknown]> = [
    ["nome", { tipo: "mudarNome", modeloId: id, nome: "Body novo" }, (m) => m.nome, "Body novo"],
    ["categoria", { tipo: "mudarCategoria", modeloId: id, categoria: "Bebê" }, (m) => m.categoria, "Bebê"],
    ["cor", { tipo: "mudarCor", modeloId: id, corId: azul, nome: "Azul céu" }, (m) => m.cores.map((x) => x.nome), ["Branco", "Azul céu"]],
    ["cor para uma que já existe: junta", { tipo: "mudarCor", modeloId: id, corId: azul, nome: "branco" }, (m) => quadro(m), { "Branco RN": 4, "Branco P": 4, "Branco 2": 2, "Branco 4": 2 }],
    ["tamanho", { tipo: "mudarTamanho", modeloId: id, tamanho: "P", para: "3M" }, (m) => m.tamanhos.includes("P"), false],
    ["tamanho para um que já existe: junta", { tipo: "mudarTamanho", modeloId: id, tamanho: "RN", para: "P" }, (m) => [celulaDe(m, branco, "P")!.quantidade, celulaDe(m, azul, "P")!.quantidade], [4, 4]],
    ["quantidade", { tipo: "mudarQuantidade", modeloId: id, corId: branco, tamanho: "P", quantidade: 5 }, (m, c) => [celulaDe(m, branco, "P")!.quantidade, c.resumo.diferenca, c.resumo.bate, c.resumo.mudouQuantidadeOuCusto], [5, 30, false, true]],
    ["quantidade numa célula que não existia", { tipo: "mudarQuantidade", modeloId: id, corId: azul, tamanho: "4", quantidade: 1 }, (m) => celulaDe(m, azul, "4"), expect.objectContaining({ quantidade: 1, custo: 12, ncm: "61091000", ncmOrigem: "herdado", linhasDaNota: [] })],
    ["custo de um tamanho", { tipo: "mudarCusto", modeloId: id, tamanho: "RN", custo: 11 }, (m) => m.celulas.map((x) => x.custo), [11, 10, 12, 12, 11, 10]],
    ["custo de todos", { tipo: "mudarCusto", modeloId: id, custo: 9 }, (m) => m.celulas.every((x) => x.custo === 9), true],
    ["NCM de um tamanho", { tipo: "mudarNcm", modeloId: id, tamanhos: ["4"], ncm: "6109.90.00" }, (m) => [celulaDe(m, branco, "4")!.ncm, celulaDe(m, branco, "4")!.ncmOrigem], ["61099000", "manual"]],
    ["código de barras", { tipo: "mudarBarras", modeloId: id, corId: azul, tamanho: "P", barras: " 789 " }, (m) => celulaDe(m, azul, "P")!.barras, "789"],
    ["preço do modelo", { tipo: "mudarPreco", modeloId: id, preco: 39.9 }, (m) => [m.preco, m.situacao], [39.9, "pronto"]],
    ["preço de tamanhos", { tipo: "mudarPrecoDosTamanhos", modeloId: id, tamanhos: ["2", "4"], preco: 45 }, (m) => m.celulas.map((x) => x.preco), [null, null, 45, 45, null, null]],
    ["mínimo do modelo", { tipo: "mudarMinimo", modeloId: id, minimo: 3 }, (m) => m.minimo, 3],
    ["mínimo de tamanhos", { tipo: "mudarMinimoDosTamanhos", modeloId: id, tamanhos: ["RN"], minimo: 1 }, (m) => m.celulas.filter((x) => x.minimo === 1).length, 2],
    ["mínimo para todos", { tipo: "minimoParaTodos", minimo: 2 }, (_m, c) => c.modelos.every((x) => x.minimo === 2), true],
    ["margem", { tipo: "aplicarMargem", margem: 100 }, (_m, c) => c.modelos.map((x) => x.preco), [24, 80, 20, 20]],
    ["acrescentar cor", { tipo: "acrescentarCor", modeloId: id, nome: "Verde" }, (m) => [m.cores.length, m.celulas.length, m.celulas.filter((x) => x.quantidade === 0).length], [3, 10, 4]],
    ["acrescentar tamanho", { tipo: "acrescentarTamanho", modeloId: id, tamanho: "1" }, (m) => m.tamanhos, ["RN", "P", "1", "2", "4"]],
    ["separar tamanhos", { tipo: "separar", modeloId: id, tamanhos: ["2", "4"] }, (m, c) => [m.tamanhos, m.separado!.valores, c.modelos[1].nome, quadro(c.modelos[1])], [["RN", "P"], ["2", "4"], "Body canelado 2 e 4", { "Branco 2": 2, "Branco 4": 2 }]],
    ["separar cor", { tipo: "separar", modeloId: id, cores: [azul] }, (m, c) => [m.cores.length, c.modelos[1].nome], [1, "Body canelado Azul"]],
    ["não agrupar", { tipo: "naoAgrupar", modeloId: id }, (m, c) => [m.naoAgrupado, c.resumo.semCorETamanho], [true, 7]],
    ["não agrupar nada", { tipo: "naoAgruparNada" }, (_m, c) => [c.semAgrupar, c.resumo.modelos], [true, 1]],
    ["deixar de fora", { tipo: "deixarDeFora", modeloId: id }, (m, c) => [m.situacao, c.resumo.itensFora, c.resumo.bate], ["fora", 6, true]],
  ];
  test.each(casos)("%s", (_n, acao, ver, esperado) => {
    const c = comeco();
    const d = fazer(c, acao);
    expect(ver(d.modelos.find((x) => x.id === id)!, d)).toEqual(esperado);
    expect(ultimoPasso(d)!.acao).toBe(acao.tipo);
    expect(fazer(d, { tipo: "desfazer" })).toEqual(c);
    expect(editar(d, acao)).toBe(d); // repetir não muda nada
  });

  test("ação que não muda nada devolve o mesmo objeto", () => {
    const c = comeco();
    for (const a of [
      { tipo: "desfazer" }, { tipo: "mudarNome", modeloId: "nao-existe", nome: "x" }, { tipo: "mudarCor", modeloId: id, corId: branco, nome: "Branco" },
      { tipo: "mudarNcm", modeloId: id, ncm: "123" }, { tipo: "juntarDeVolta", modeloId: id }, { tipo: "separarDeNovo", modeloId: id }, { tipo: "agruparTudo" },
      { tipo: "separar", modeloId: id, cores: [branco, azul] }, { tipo: "ligarAoProduto", modeloId: id, produtoId: "nao-existe" },
    ] as AcaoDoModelo[]) expect(editar(c, a)).toBe(c);
  });

  test("digitar no mesmo campo é um passo só; o histórico tem limite", () => {
    let c = comeco();
    c = fazer(c, { tipo: "mudarPreco", modeloId: id, preco: 3 }, { tipo: "mudarPreco", modeloId: id, preco: 39 }, { tipo: "mudarPreco", modeloId: id, preco: 39.9 });
    expect(c.historico.passos).toHaveLength(1);
    expect(body(editar(c, { tipo: "desfazer" })).preco).toBeNull();
    for (let i = 0; i < 80; i++) c = editar(c, { tipo: "mudarNome", modeloId: i % 2 ? id : conj, nome: "N" + i });
    expect(c.historico.passos).toHaveLength(MAX_PASSOS);
  });
});

describe("volta por ação própria", () => {
  test("separar e juntar de volta", () => {
    const c = comeco();
    const d = fazer(c, { tipo: "separar", modeloId: id, tamanhos: ["2", "4"] }, { tipo: "juntarDeVolta", modeloId: id });
    expect(quadro(body(d))).toEqual(quadro(body(c)));
    expect(body(d).separado).toBeNull();
    expect(d.modelos).toHaveLength(4);
  });

  test("juntar dois e separar de novo", () => {
    const c = comeco();
    const outro = porNome(c, "Regata").id;
    const d = fazer(c, { tipo: "juntar", modeloId: id, comModeloId: outro });
    expect([d.modelos.length, body(d).cores.length, body(d).juntado]).toEqual([3, 3, { nome: "Regata" }]);
    expect(d.resumo.total).toBe(c.resumo.total);
    expect(fazer(d, { tipo: "separarDeNovo", modeloId: id }).modelos.map((m) => m.nome).sort()).toEqual(c.modelos.map((m) => m.nome).sort());
  });

  test("linha que ficou sozinha entra no modelo com a cor e o tamanho lidos; sem os dois, não junta", () => {
    const c = agruparNota(nota(["BLUSA CANELADA AZUL P", "BLUSA CANELADA AZUL M", "BLUSA CANEL VERDE G", "SACOLA KRAFT"]), [], null);
    const [m, solta, sacola] = c.modelos;
    expect([podeJuntar(m, solta), podeJuntar(m, sacola)]).toEqual([true, false]);
    expect(quadro(editar(c, { tipo: "juntar", modeloId: m.id, comModeloId: solta.id }).modelos[0])).toEqual({ "Azul P": 2, "Azul M": 2, "Verde G": 2 });
    expect(editar(c, { tipo: "juntar", modeloId: m.id, comModeloId: sacola.id })).toBe(c);
  });

  test("separar da loja e juntar de volta recupera a ligação com a grade", () => {
    const d = fazer(comeco(), { tipo: "separar", modeloId: conj, tamanhos: ["1T"] });
    const filho = d.modelos.find((m) => m.id === conj + "~")!;
    expect([filho.tipo, filho.produtoId, filho.celulas[0].variantId]).toEqual(["novo", null, null]);
    const v = fazer(d, { tipo: "juntarDeVolta", modeloId: conj });
    expect(v.modelos.find((m) => m.id === conj)!.celulas.find((x) => x.tamanho === "1T")!.variantId).toBe("v1");
  });
});

describe("modelo da loja", () => {
  const m = (c: ConferenciaPorModelo) => c.modelos.find((x) => x.id === conj)!;
  test("responder que é o mesmo soma no 2T; mudar a resposta volta, com a quantidade nova", () => {
    let c = fazer(comeco(), { tipo: "responder", modeloId: conj, perguntaId: "tamanho:2", resposta: "mesmo" });
    expect(m(c).celulas.find((x) => x.tamanho === "2T")).toMatchObject({ variantId: "v2", estoqueAtual: 1, quantidade: 2, preco: 85 });
    const corId = m(c).cores[0].id;
    c = fazer(c, { tipo: "mudarQuantidade", modeloId: conj, corId, tamanho: "2T", quantidade: 6 }, { tipo: "responder", modeloId: conj, perguntaId: "tamanho:2", resposta: null });
    expect(m(c).celulas.find((x) => x.tamanho === "2")).toMatchObject({ variantId: null, quantidade: 6 });
    c = fazer(c, { tipo: "responder", modeloId: conj, perguntaId: "tamanho:2", resposta: "outro" });
    expect(m(c).tamanhosNovos).toEqual(["2", "8"]);
  });

  test("acrescentar cor que a loja já tem liga na grade", () => {
    const c = fazer(comeco(), { tipo: "acrescentarCor", modeloId: conj, nome: "VERDE" });
    expect(m(c).cores[1].nome).toBe("Verde");
    expect(m(c).celulas.find((x) => x.corId === m(c).cores[1].id && x.tamanho === "1T")!.variantId).toBe("v3");
  });

  test("cor ou tamanho que a loja já tem: as peças passam para ele, sem renomear o que a loja tem", () => {
    const corId = m(comeco()).cores[0].id;
    const verde = fazer(comeco(), { tipo: "mudarCor", modeloId: conj, corId, nome: "verde" });
    expect(m(verde).celulas.map((x) => [x.tamanho, x.variantId])).toEqual([["1T", "v3"], ["2", null], ["8", null]]);
    const t2 = fazer(comeco(), { tipo: "mudarTamanho", modeloId: conj, tamanho: "1T", para: "2T" });
    expect(m(t2).celulas[0]).toMatchObject({ tamanho: "2T", variantId: "v2", estoqueAtual: 1, preco: 85 });
    const novo = fazer(comeco(), { tipo: "mudarTamanho", modeloId: conj, tamanho: "1T", para: "1 ano" });
    expect(m(novo).celulas.find((x) => x.tamanho === "1 ano")!.variantId).toBe("v1");
  });

  test("não liga quando um tem cor e o outro não; linha sem cor e tamanho pergunta qual chegou", () => {
    const soTam = produto("p2", "Meia", { has_variants: true, grade: [variante("m1", null, "P"), variante("m2", null, "M")] });
    const c = agruparNota(nota(["BLUSA AZUL P", "BLUSA AZUL M", "MEIA SOQUETE"]), [soTam], null);
    expect([podeLigar(c.modelos[0], soTam), podeLigar(c.modelos[1], soTam)]).toEqual([false, true]);
    expect(editar(c, { tipo: "ligarAoProduto", modeloId: c.modelos[0].id, produtoId: "p2" })).toBe(c);
    const d = editar(c, { tipo: "ligarAoProduto", modeloId: c.modelos[1].id, produtoId: "p2" });
    expect(d.modelos[1].perguntas[0].opcoes.map((o) => o.rotulo)).toEqual(["P", "M", "Outra cor ou tamanho", "Chegou mais de um"]);
  });

  test("a grade que chega depois liga as células e guarda o que já foi mudado", () => {
    const grade = LOJA[0].grade!;
    const c = fazer(agruparNota(NOTA, [{ ...LOJA[0], grade: undefined }], null), { tipo: "mudarPreco", modeloId: conj, preco: 99 });
    expect(produtosSemGradeLida(c)).toEqual(["p1"]);
    const d = receberGrades(c, { p1: grade });
    expect([m(d).preco, m(d).celulas[0].variantId, produtosSemGradeLida(d), d.historico.passos.length]).toEqual([99, "v1", [], 1]);
    expect(receberGrades(d, { p1: grade })).toBe(d);
  });

  test("é produto novo, e ligar de novo ao da loja", () => {
    const c = fazer(comeco(), { tipo: "ligarAoProduto", modeloId: conj, produtoId: null });
    expect([m(c).tipo, m(c).situacao, m(c).celulas.every((x) => !x.variantId)]).toEqual(["novo", "falta_preco", true]);
    const v = fazer(c, { tipo: "ligarAoProduto", modeloId: conj, produtoId: "p1" });
    expect(m(v).celulas.map((x) => x.variantId)).toEqual(["v1", null, null]);
  });
});

describe("o número da estampa vale para a nota toda", () => {
  const linhas = ["REGATA", "VESTIDO", "BODY"].flatMap((n) => [n + " G AB2611 ABSTRATO 2611", n + " M AB2611 ABSTRATO 2611"]);
  const ver = (c: ConferenciaPorModelo) => c.modelos.map((x) => [x.perguntas[0].resposta, x.cores[0].nome]);
  const responder = (i: number, resposta: string | null): AcaoDoModelo => ({ tipo: "responder", modeloId: agruparNota(nota(linhas), [], null).modelos[i].id, perguntaId: "estampa", resposta });

  test("responder em um vale nos outros; mudar em um muda só nele; desfazer volta todos", () => {
    const c0 = congelar(agruparNota(nota(linhas), [], null));
    expect(c0.resumo.faltamRespostas).toBe(3);
    const c = fazer(c0, responder(0, "nao"));
    expect(ver(c)).toEqual([["nao", "Abstrato"], ["nao", "Abstrato"], ["nao", "Abstrato"]]);
    expect(fazer(c, { tipo: "desfazer" })).toEqual(c0);
    const d = fazer(c, responder(1, null), responder(1, "sim"));
    expect(ver(d)).toEqual([["nao", "Abstrato"], ["sim", "Abstrato 2611"], ["nao", "Abstrato"]]);
    // Um modelo diferente não muda a regra guardada do fornecedor.
    expect(regrasParaGuardar(d).numeroNaEstampa).toBe("nao");
  });

  test("ajustar a leitura não faz a pergunta de novo", () => {
    const c = fazer(congelar(agruparNota(nota(linhas), [], null)), responder(0, "nao"));
    const m = c.modelos[0];
    const d = fazer(c, { tipo: "ajustarLeitura", modeloId: m.id, leitura: m.leitura.map((p) => (p.papel === "nome" ? { ...p, papel: "cor" as const } : p)) });
    expect(d).not.toBe(c);
    expect(d.resumo.faltamRespostas).toBe(0);
  });
});

describe("ajustar a leitura", () => {
  test("vale para a nota inteira, guarda o que já foi feito e se desfaz", () => {
    const c0 = agruparNota(nota(["BLUSA TRICOT AZUL P", "BLUSA TRICOT AZUL M", "SAIA MIDI AZUL P", "SAIA MIDI AZUL M"]), [], null);
    const blusa = porNome(c0, "Blusa tricot").id;
    const c = fazer(congelar(c0), { tipo: "mudarPreco", modeloId: blusa, preco: 70 });
    const leitura = porNome(c, "Blusa tricot").leitura.map((p) => (/AZUL/.test(p.texto) ? { ...p, papel: "nome" as const } : p));
    const d = fazer(c, { tipo: "ajustarLeitura", modeloId: blusa, leitura });
    expect(d.modelos.map((m) => [m.nome, m.cores.length, m.preco])).toEqual([["Blusa tricot azul", 0, 70], ["Saia midi azul", 0, null]]);
    expect(d.resumo.total).toBe(c.resumo.total);
    expect(fazer(d, { tipo: "desfazer" })).toEqual(c);
  });

  test("número que era tamanho passa a ser nome", () => {
    const c = agruparNota(nota(["CALCA SARJA 10 PRETA", "CALCA SARJA 12 PRETA"], "62034200"), [], null);
    const m = c.modelos[0];
    expect(m.tamanhos).toEqual(["10", "12"]);
    const d = editar(c, { tipo: "ajustarLeitura", modeloId: m.id, leitura: m.leitura.map((p) => (p.papel === "tamanho" ? { ...p, papel: "nome" as const } : p)) });
    expect(d.modelos.every((x) => x.tamanhos.length === 0)).toBe(true);
    expect(d.modelos.flatMap((x) => x.celulas.flatMap((y) => y.linhasDaNota)).sort()).toEqual([1, 2]);
  });
});

test("400 sequências ao acaso: nada muda no lugar, nenhuma linha some, desfazer volta tudo", () => {
  let s = 11;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const um = <T,>(a: readonly T[]): T => a[Math.floor(rnd() * a.length)];
  for (let k = 0; k < 400; k++) {
    const c0 = comeco();
    let c = c0;
    for (let j = 0; j < 12; j++) {
      const m = um(c.modelos), o = um(c.modelos), cel = um(m.celulas), tam = um(m.tamanhos.length ? m.tamanhos : ["P"]), cor = um(m.cores.length ? m.cores : [{ id: "x", nome: "x", hex: null }]);
      const perg = m.perguntas.length ? um(m.perguntas) : null;
      const a = um<AcaoDoModelo>([
        { tipo: "mudarCor", modeloId: m.id, corId: cor.id, nome: um(["Azul", "Branco", "Verde", "Cinza", "Abstrato", "Rosa"]) },
        { tipo: "mudarTamanho", modeloId: m.id, tamanho: tam, para: um(["P", "2", "2T", "RN", "1T", "M", "8"]) },
        { tipo: "separar", modeloId: m.id, tamanhos: [tam] }, { tipo: "separar", modeloId: m.id, cores: [cor.id] },
        { tipo: "juntar", modeloId: m.id, comModeloId: o.id }, { tipo: "juntarDeVolta", modeloId: m.id }, { tipo: "separarDeNovo", modeloId: m.id },
        { tipo: "acrescentarCor", modeloId: m.id, nome: um(["Verde", "Roxo", "Azul"]) }, { tipo: "acrescentarTamanho", modeloId: m.id, tamanho: um(["1", "2T", "G"]) },
        { tipo: "naoAgrupar", modeloId: m.id }, { tipo: "naoAgruparNada" }, { tipo: "agruparTudo" }, { tipo: "deixarDeFora", modeloId: m.id }, { tipo: "trazerDeVolta", modeloId: m.id },
        { tipo: "ligarAoProduto", modeloId: m.id, produtoId: um([null, "p1"]) }, { tipo: "mudarNcm", modeloId: m.id, tamanhos: [cel.tamanho], ncm: um([null, "61099000"]) },
        { tipo: "ajustarLeitura", modeloId: m.id, leitura: m.leitura.map((p) => (rnd() < 0.3 ? { ...p, papel: um(["nome", "cor", "tamanho", "codigo"] as const) } : p)) },
        { tipo: "responderNova", modeloId: m.id, cor: um([null, "Rosa", "Verde"]), tamanho: um([null, "1T", "9"]) },
        ...(m.distribuicao ? [1, 2, 5].map((quantidade): AcaoDoModelo => ({ tipo: "mudarQuantidade", modeloId: m.id, corId: cel.corId, tamanho: cel.tamanho, quantidade })) : []),
        ...(perg ? [0, 1, 2].map((): AcaoDoModelo => ({ tipo: "responder", modeloId: m.id, perguntaId: perg.id, resposta: um([null, ...perg.opcoes.map((x) => x.id)]) })) : []),
      ]);
      const antes = c;
      c = congelar(editar(c, a));
      const vezes = c.modelos.flatMap(linhasDoModelo).sort((x, y) => x - y);
      // Só a linha dividida entre cores e tamanhos pode estar em dois quadros (depois de separar).
      const linhas = Array.from(new Set(vezes));
      const pecas = c.modelos.reduce((q, x) => q + (x.distribuicao ? x.distribuicao.total : x.celulas.reduce((w, y) => w + y.quantidade, 0)), 0);
      const onde = JSON.stringify(a) + "\n" + antes.modelos.map((x) => x.nome + JSON.stringify(quadro(x))).join("\n") + "\n->\n" + c.modelos.map((x) => x.nome + JSON.stringify(quadro(x))).join("\n");
      if (linhas.join() !== NOTA.map((x) => x.n).join() || Math.abs(c.resumo.pecasDaNota - pecas) > 0.001) throw new Error("perdeu item: " + onde);
      if (Math.abs(c.resumo.diferenca) > 0.02) throw new Error("a soma mudou " + c.resumo.diferenca + ": " + onde);
      expect(new Set(c.modelos.map((x) => x.id)).size).toBe(c.modelos.length);
      for (const x of c.modelos) {
        const chaves = x.celulas.map((y) => y.corId + "|" + y.tamanho);
        if (new Set(chaves).size !== chaves.length) throw new Error("célula repetida: " + onde);
        const vs = x.celulas.map((y) => y.variantId).filter(Boolean);
        if (new Set(vs).size !== vs.length) throw new Error("variante repetida: " + onde);
        if (new Set(x.cores.map((y) => y.nome.toLowerCase())).size !== x.cores.length) throw new Error("cor repetida: " + onde);
        for (const y of x.celulas) if ((y.corId !== null && !x.cores.some((z) => z.id === y.corId)) || (y.tamanho !== null && !x.tamanhos.includes(y.tamanho))) throw new Error("célula sem cor ou tamanho: " + onde);
        if (x.tipo !== "unico" && x.tipo !== "soltos" && new Set(x.celulas.map((y) => (y.corId === null) + "" + (y.tamanho === null))).size > 1) throw new Error("grade misturada: " + onde);
      }
      // O corpo leva exatamente as peças que entram.
      const itens = itensDosModelos(c, false);
      expect(itens.reduce((q, x) => q + x.quantidade, 0)).toBeCloseTo(c.resumo.pecas, 3);
      partesDosModelos(itens, { chave: "chave-do-teste", origem: "nota", fornecedorId: null, numeroDaNota: null, chaveDaNota: null, usarMedio: true });
    }
    while (c.historico.passos.length) c = editar(c, { tipo: "desfazer" });
    expect(c).toEqual(c0);
  }
}, 60000);
