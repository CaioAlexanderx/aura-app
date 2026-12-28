/** Nota com cores e tamanhos: "2 e 2T são o mesmo?" e "Qual cor e tamanho chegou?". */
import { agruparNota } from "@/components/screens/estoque/chegou/modelos/agrupar";
import { editar } from "@/components/screens/estoque/chegou/modelos/editar";
import { itensDosModelos, partesDosModelos } from "@/components/screens/estoque/chegou/modelos/gravarModelos";
import { linhasDoModelo } from "@/components/screens/estoque/chegou/modelos/resumir";
import {
  OPCAO_NOVA, OPCAO_VARIOS, celulaDe, maximoNaCelula, type AcaoDoModelo, type ConferenciaPorModelo, type Modelo, type VarianteDaLoja,
} from "@/components/screens/estoque/chegou/modelos/tipos";
import { congelar, nota, porNome, produto, quadro, variante } from "./fixtures/notaComGrade";

const fazer = (c: ConferenciaPorModelo, ...as: AcaoDoModelo[]) => as.reduce((x, a) => congelar(editar(x, a)), c);
const cab = { chave: "chave-do-teste", origem: "nota" as const, fornecedorId: null, numeroDaNota: null, chaveDaNota: null, usarMedio: true };

describe("2 e 2T na mesma nota", () => {
  const LINHAS = ["VESTIDO RODADO 2T ROSA", "VESTIDO RODADO 3T ROSA", "VESTIDO RODADO 2 AZUL", "VESTIDO RODADO 3T AZUL"];
  const abrir = (grade?: VarianteDaLoja[]) => congelar(agruparNota(nota(LINHAS), grade ? [produto("p1", "Vestido rodado", { has_variants: true, grade })] : [], null));
  const m = (c: ConferenciaPorModelo) => c.modelos[0];
  const responder = (c: ConferenciaPorModelo, resposta: string | null) => fazer(c, { tipo: "responder", modeloId: m(c).id, perguntaId: m(c).perguntas[0].id, resposta });

  test("sem nenhum dos dois na loja, fica o 2T", () => {
    const c = abrir();
    const p = m(c).perguntas[0];
    expect([p.texto, p.opcoes.map((o) => o.rotulo)]).toEqual(["O tamanho 2 e o 2T da nota são o mesmo tamanho?", ["É o mesmo: usar 2T", "São dois tamanhos"]]);
    expect(m(responder(c, "mesmo")).tamanhos).toEqual(["2T", "3T"]);
  });

  test("fica o nome que a loja já usa no modelo, e o rótulo acompanha", () => {
    const c = abrir([variante("v1", "Rosa", "2"), variante("v2", "Azul", "2"), variante("v3", "Rosa", "3T")]);
    const p = m(c).perguntas[0];
    expect([m(c).perguntas.length, p.tipo, p.texto, p.opcoes[0].rotulo]).toEqual([1, "tamanho_nota", "O tamanho 2 e o 2T da nota são o mesmo tamanho?", "É o mesmo: usar 2"]);
    const r = responder(c, "mesmo");
    expect(m(r).tamanhos).toEqual(["2", "3T"]);
    expect(m(r).celulas.find((x) => x.linhasDaNota.includes(1))).toMatchObject({ tamanho: "2", variantId: "v1" });
    const t = abrir([variante("v1", "Rosa", "2T"), variante("v2", "Azul", "2T")]);
    expect(m(t).perguntas[0].opcoes[0].rotulo).toBe("É o mesmo: usar 2T");
    expect(m(responder(t, "mesmo")).celulas.find((x) => x.linhasDaNota.includes(3))).toMatchObject({ tamanho: "2T", variantId: "v2" });
  });

  test("dá para mudar a resposta depois, e o nome continua editável", () => {
    const c = abrir();
    const r = responder(c, "mesmo");
    expect(quadro(m(responder(r, "outro")))).toEqual(quadro(m(c)));
    const n = fazer(r, { tipo: "mudarTamanho", modeloId: m(r).id, tamanho: "2T", para: "2 anos" });
    expect(m(n).tamanhos).toEqual(expect.arrayContaining(["2 anos", "3T"]));
    expect(m(n).perguntas[0]).toMatchObject({ resposta: "mesmo", opcoes: [{ rotulo: "É o mesmo: usar 2 anos" }, {}] });
    expect(m(responder(n, "outro")).tamanhos).toHaveLength(3);
    // Trocar o 2T pelo 2: os dois papéis se invertem e a volta ainda separa.
    const d = fazer(r, { tipo: "mudarTamanho", modeloId: m(r).id, tamanho: "2T", para: "2" });
    expect([m(d).tamanhos, m(d).perguntas[0].opcoes[0].rotulo]).toEqual([["2", "3T"], "É o mesmo: usar 2"]);
    expect(quadro(m(responder(d, null)))).toEqual(quadro(m(c)));
  });
});

const GRADE = [
  variante("v1", "Branco", "P", { ncm: "61091000", ncmOrigem: "manual" }), variante("v2", "Branco", "M"), variante("v3", "Azul", "P"), variante("v4", "Azul", "M"),
];
const abrir = (q = 6, c = 10, grade = GRADE) => {
  const itens = nota([{ d: "CAMISETA BASICA", q, c, lote: "L77" }, "SACOLA KRAFT"]).map((i) => (i.n === 1 ? { ...i, validade: "2028-12-10" } : i));
  return congelar(agruparNota(itens, [produto("p1", "Camiseta basica", { has_variants: true, grade }), produto("s1", "Sacola kraft")], null));
};
const cam = (c: ConferenciaPorModelo): Modelo => c.modelos.find((x) => linhasDoModelo(x).includes(1))!;
const id = cam(abrir()).id;
const responder = (resposta: string | null): AcaoDoModelo => ({ tipo: "responder", modeloId: id, perguntaId: "variante", resposta });
const por = (corId: string | null, tamanho: string | null, quantidade: number): AcaoDoModelo => ({ tipo: "mudarQuantidade", modeloId: id, corId, tamanho, quantidade });
const corDe = (c: ConferenciaPorModelo, nome: string) => cam(c).cores.find((x) => x.nome === nome)!.id;
const corpos = (c: ConferenciaPorModelo) => itensDosModelos(c, false, true);

describe("qual chegou: a pergunta", () => {
  test("o título diz o que o produto tem", () => {
    const texto = (g: VarianteDaLoja[]) => cam(abrir(6, 10, g)).perguntas[0].texto;
    expect(texto(GRADE)).toBe("Qual cor e tamanho chegou?");
    expect(texto([variante("a", null, "P"), variante("b", null, "M")])).toBe("Qual tamanho chegou?");
    expect(texto([variante("a", "Azul", null), variante("b", "Rosa", null)])).toBe("Qual cor chegou?");
  });

  test("todas as opções, e 'Chegou mais de um' só com quantidade maior que 1", () => {
    const ids = (c: ConferenciaPorModelo) => cam(c).perguntas[0].opcoes.map((o) => o.id);
    expect(ids(abrir(6))).toEqual(["v1", "v2", "v3", "v4", OPCAO_NOVA, OPCAO_VARIOS]);
    expect(ids(abrir(1))).toEqual(["v1", "v2", "v3", "v4", OPCAO_NOVA]);
    expect(ids(fazer(abrir(1), por(null, null, 3)))).toContain(OPCAO_VARIOS);
    expect(fazer(abrir(1), responder(OPCAO_VARIOS)).historico.passos).toHaveLength(0);
  });
});

describe("a linha sem resposta espera, e o resto entra", () => {
  test("não vai no corpo enviado ao servidor", () => {
    const c = abrir();
    const partes = partesDosModelos(corpos(c), cab);
    const enviado = JSON.stringify(partes.map((p) => p.corpo));
    expect(enviado).not.toMatch(/CAMISETA|Camiseta|"p1"/);
    expect(partes[0].itens.map((i) => i.produtoId)).toEqual(["s1"]);
    expect(JSON.stringify(partesDosModelos(corpos(fazer(c, responder("v2"))), cab).map((p) => p.corpo))).toMatch(/"p1".*"v2"/);
  });

  test("conta 1 pergunta, não trava, e o resumo separa o que entra do que espera", () => {
    const c = abrir();
    expect(cam(c).situacao).toBe("pergunta");
    expect(c.resumo).toMatchObject({
      faltamRespostas: 1, podeDarEntrada: true, itens: 2, itensQueEntram: 1, pecas: 2, totalQueEntra: 20,
      itensEsperando: 1, pecasEsperando: 6, totalEsperando: 60, itensQueNaoEntram: 1, pecasQueNaoEntram: 6, totalQueNaoEntra: 60, total: 80, bate: true,
    });
    const f = fazer(c, { tipo: "deixarDeFora", modeloId: id });
    expect(f.resumo).toMatchObject({ faltamRespostas: 0, itensFora: 1, itensEsperando: 0, pecasQueNaoEntram: 6, totalQueNaoEntra: 60 });
  });

  test("sozinha na nota, não há o que dar entrada; outra pergunta ainda trava", () => {
    const so = abrir();
    expect(fazer(so, { tipo: "deixarDeFora", modeloId: so.modelos.find((x) => x.id !== id)!.id }).resumo.podeDarEntrada).toBe(false);
    const semGrade = agruparNota(nota(["CAMISETA BASICA", "SACOLA KRAFT"]), [produto("p1", "Camiseta basica", { has_variants: true }), produto("s1", "Sacola kraft")], null);
    expect(semGrade.resumo).toMatchObject({ faltamRespostas: 1, podeDarEntrada: false }); // a grade da loja ainda está vindo
  });
});

describe("outra cor ou tamanho", () => {
  test("de uma vez: a peça vai para uma cor e um tamanho que a loja não tem", () => {
    const c = fazer(abrir(), { tipo: "responderNova", modeloId: id, cor: "Verde", tamanho: "GG" });
    expect([quadro(cam(c)), cam(c).perguntas[0].resposta, cam(c).perguntas[0].falta, cam(c).situacao]).toEqual([{ "Verde GG": 6 }, OPCAO_NOVA, null, "pronto"]);
    const [item] = corpos(c);
    expect(item.corpo).toMatchObject({ product_id: "p1", new_variants: [{ color_name: "Verde", size: "GG", quantity: 6, unit_cost: 10, lote: "L77", validade: "2028-12-10" }] });
    expect(item.corpo.variants).toBeUndefined();
    expect(fazer(c, { tipo: "desfazer" })).toEqual(abrir());
  });

  test("um por vez, pelos campos da grade, espera até ter os dois; escolher de novo troca", () => {
    let c = fazer(abrir(), responder(OPCAO_NOVA));
    expect([cam(c).perguntas[0].falta, c.resumo.itensEsperando]).toEqual(["Falta a cor e o tamanho", 1]);
    c = fazer(c, { tipo: "acrescentarCor", modeloId: id, nome: "Verde" });
    expect([cam(c).perguntas[0].falta, corpos(c).length, c.resumo.itensEsperando]).toEqual(["Falta o tamanho", 1, 1]);
    c = fazer(c, { tipo: "acrescentarTamanho", modeloId: id, tamanho: "GG" }, { tipo: "acrescentarCor", modeloId: id, nome: "Rosa" });
    expect([quadro(cam(c)), cam(c).perguntas[0].falta, c.resumo.itensEsperando]).toEqual([{ "Rosa GG": 6 }, null, 0]);
    c = fazer(c, { tipo: "mudarTamanho", modeloId: id, tamanho: "GG", para: "XG" }, { tipo: "mudarCor", modeloId: id, corId: cam(c).cores[0].id, nome: "Lilás" });
    expect([quadro(cam(c)), cam(c).perguntas[0].resposta]).toEqual([{ "Lilás XG": 6 }, OPCAO_NOVA]);
  });

  test("uma que a loja já tem liga nela; só tamanho não pede cor", () => {
    expect(cam(fazer(abrir(), { tipo: "responderNova", modeloId: id, cor: "azul", tamanho: "GG" })).cores[0].nome).toBe("Azul");
    expect(cam(fazer(abrir(), { tipo: "responderNova", modeloId: id, cor: "azul", tamanho: "m" })).celulas[0].variantId).toBe("v4");
    const c = fazer(abrir(6, 10, [variante("a", null, "P"), variante("b", null, "M")]), { tipo: "responderNova", modeloId: id, cor: "Azul", tamanho: "G" });
    expect([quadro(cam(c)), cam(c).situacao]).toEqual([{ G: 6 }, "pronto"]);
  });
});

describe("chegou mais de um", () => {
  const comecar = (q = 6, custo = 10) => fazer(abrir(q, custo), responder(OPCAO_VARIOS));

  test("abre a grade da loja com 0, diz quanto falta e não deixa passar da linha", () => {
    let c = comecar();
    expect(quadro(cam(c))).toEqual({ "Branco P": 0, "Branco M": 0, "Azul P": 0, "Azul M": 0 });
    expect(cam(c).distribuicao).toMatchObject({ total: 6, distribuido: 0, faltam: 6, texto: "Faltam 6 de 6" });
    const azul = corDe(c, "Azul"), branco = corDe(c, "Branco");
    c = fazer(c, por(azul, "M", 2));
    expect([cam(c).distribuicao!.texto, cam(c).perguntas[0].falta, maximoNaCelula(cam(c), azul, "M"), maximoNaCelula(cam(c), branco, "P")]).toEqual(["Faltam 4 de 6", "Faltam 4 de 6", 6, 4]);
    c = fazer(c, por(branco, "P", 99));
    expect([quadro(cam(c)), cam(c).distribuicao!.texto]).toEqual([{ "Branco P": 4, "Branco M": 0, "Azul P": 0, "Azul M": 2 }, null]);
    expect(editar(c, por(branco, "M", 1))).toBe(c);
    expect(cam(fazer(c, por(branco, "P", 3))).distribuicao!.texto).toBe("Falta 1 de 6");
  });

  test("com parte distribuída a linha inteira espera; completa, entra só o que chegou", () => {
    let c = comecar();
    const azul = corDe(c, "Azul"), branco = corDe(c, "Branco");
    c = fazer(c, por(azul, "M", 2));
    expect(corpos(c).map((i) => i.produtoId)).toEqual(["s1"]);
    expect(c.resumo).toMatchObject({ faltamRespostas: 1, podeDarEntrada: true, pecas: 2, totalQueEntra: 20, itensEsperando: 1, pecasEsperando: 6, totalEsperando: 60, total: 80 });
    c = fazer(c, por(branco, "P", 4));
    expect(c.resumo).toMatchObject({ faltamRespostas: 0, itensEsperando: 0, itensQueEntram: 2, pecas: 8, totalQueEntra: 80, total: 80, mudouQuantidadeOuCusto: false });
    const corpo = corpos(c).find((i) => i.produtoId === "p1")!.corpo as { variants: Array<Record<string, unknown>>; new_variants?: unknown };
    expect(corpo.variants.map((v) => [v.variant_id, v.quantity, v.unit_cost, v.lote, v.validade])).toEqual([["v1", 4, 10, "L77", "2028-12-10"], ["v4", 2, 10, "L77", "2028-12-10"]]);
    expect(corpo.new_variants).toBeUndefined();
  });

  test("o total da linha se reparte sem perder centavo; lote acompanha", () => {
    const itens = nota([{ d: "CAMISETA BASICA", q: 7, c: 14.2857, lote: "L77" }]).map((i) => ({ ...i, total: 100 }));
    let c = fazer(congelar(agruparNota(itens, [produto("p1", "Camiseta basica", { has_variants: true, grade: GRADE })], null)), responder(OPCAO_VARIOS));
    const azul = corDe(c, "Azul"), branco = corDe(c, "Branco");
    c = fazer(c, por(azul, "P", 3), por(branco, "P", 1), por(branco, "M", 3));
    const com = cam(c).celulas.filter((x) => x.quantidade > 0);
    expect(Math.round(com.reduce((s, x) => s + x.totalDaNota * 100, 0))).toBe(10000);
    expect(com.every((x) => x.lote?.lote === "L77" && x.custo === 14.2857)).toBe(true);
    expect(c.resumo).toMatchObject({ total: 100, totalQueEntra: 100, diferenca: 0, pecas: 7, itensQueEntram: 1 });
  });

  test("cor e tamanho que faltam se acrescentam; o que ficou com 0 não vai", () => {
    let c = fazer(comecar(), { tipo: "acrescentarCor", modeloId: id, nome: "Verde" }, { tipo: "acrescentarTamanho", modeloId: id, tamanho: "GG" });
    expect([cam(c).cores.length, cam(c).tamanhos, cam(c).distribuicao!.faltam]).toEqual([3, ["P", "M", "GG"], 6]);
    c = fazer(c, por(corDe(c, "Verde"), "GG", 5), por(corDe(c, "Azul"), "P", 1));
    const corpo = corpos(c)[0].corpo as { variants: unknown[]; new_variants: Array<Record<string, unknown>> };
    expect(corpo.variants).toHaveLength(1);
    expect(corpo.new_variants.map((v) => [v.color_name, v.size, v.quantity, v.supplier_code])).toEqual([["Verde", "GG", 5, undefined]]);
    c = fazer(c, { tipo: "mudarCor", modeloId: id, corId: corDe(c, "Verde"), nome: "Azul" });
    expect([quadro(cam(c))["Azul GG"], cam(c).distribuicao!.faltam]).toEqual([5, 0]);
  });

  test("mudar a resposta devolve a linha inteira; desfazer volta passo a passo", () => {
    const c0 = abrir();
    let c = fazer(comecar(), por(null, null, 1));
    c = fazer(c, por(corDe(c, "Azul"), "M", 2));
    const v = fazer(c, responder("v2"));
    expect([quadro(cam(v)), cam(v).distribuicao, cam(v).celulas[0].totalDaNota]).toEqual([{ "Branco M": 6 }, undefined, 60]);
    expect(cam(fazer(v, responder(null)))).toEqual(cam(c0));
    let d = v;
    while (d.historico.passos.length) d = editar(d, { tipo: "desfazer" });
    expect(d).toEqual(c0);
  });
});

test("separar de novo não repete peças quando um tamanho já saiu do modelo juntado", () => {
  const c0 = congelar(agruparNota(nota(["BLUSA AZUL P", "BLUSA AZUL M", "REGATA AZUL P", "REGATA AZUL G"]), [], null));
  const a = porNome(c0, "Blusa").id, b = porNome(c0, "Regata").id;
  const j = fazer(c0, { tipo: "juntar", modeloId: a, comModeloId: b });
  const s = fazer(j, { tipo: "separar", modeloId: a, tamanhos: ["P"] });
  expect(s.modelos[0].juntado).toBeNull();
  expect(editar(s, { tipo: "separarDeNovo", modeloId: a })).toBe(s);
  const v = fazer(s, { tipo: "juntarDeVolta", modeloId: a });
  expect(v.modelos[0].juntado).toEqual({ nome: "Regata" });
  expect(fazer(v, { tipo: "separarDeNovo", modeloId: a }).modelos.map((x) => x.nome)).toEqual(["Blusa", "Regata"]);
});

test("tamanho renomeado leva a variação dele: acrescentar o nome antigo cria uma nova", () => {
  const loja = [produto("p1", "Camiseta basica", { has_variants: true, grade: GRADE })];
  const c0 = congelar(agruparNota(nota(["CAMISETA BASICA BRANCO P", "CAMISETA BASICA BRANCO M"]), loja, null));
  const modeloId = c0.modelos[0].id;
  const c = fazer(c0, { tipo: "mudarTamanho", modeloId, tamanho: "P", para: "PP" }, { tipo: "acrescentarTamanho", modeloId, tamanho: "P" });
  expect(c.modelos[0].celulas.map((x) => [x.tamanho, x.variantId])).toEqual(expect.arrayContaining([["PP", "v1"], ["M", "v2"], ["P", null]]));
  const d = fazer(c0, { tipo: "mudarTamanho", modeloId, tamanho: "P", para: "PP" }, { tipo: "mudarTamanho", modeloId, tamanho: "PP", para: "P" });
  expect(d.modelos[0].celulas.find((x) => x.tamanho === "P")!.variantId).toBe("v1");
});

test("300 sequências ao acaso na linha que não diz qual chegou: soma, peças e corpo sempre certos", () => {
  let s = 7;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const um = <T,>(a: readonly T[]): T => a[Math.floor(rnd() * a.length)];
  for (let k = 0; k < 300; k++) {
    const c0 = abrir(um([1, 5, 7]), um([10, 3.3333, 7.77]));
    let c = c0;
    for (let j = 0; j < 14; j++) {
      const m = um([cam(c), um(c.modelos)]), cel = um(m.celulas), o = um(c.modelos), cor = um(m.cores.length ? m.cores : [{ id: "x", nome: "x", hex: null }]);
      const tam = cel.tamanho || "P";
      const acao = um<AcaoDoModelo>([
        ...[null, "v1", "v4", OPCAO_NOVA, OPCAO_VARIOS, OPCAO_VARIOS].map((resposta): AcaoDoModelo => ({ tipo: "responder", modeloId: m.id, perguntaId: "variante", resposta })),
        { tipo: "responderNova", modeloId: m.id, cor: um([null, "Rosa", "Azul"]), tamanho: um([null, "M", "9"]) },
        ...(m.distribuicao ? [0, 1, 2, 3, 50].map((quantidade): AcaoDoModelo => ({ tipo: "mudarQuantidade", modeloId: m.id, corId: cel.corId, tamanho: cel.tamanho, quantidade })) : []),
        { tipo: "mudarCor", modeloId: m.id, corId: cor.id, nome: um(["Azul", "Branco", "Verde"]) }, { tipo: "mudarTamanho", modeloId: m.id, tamanho: tam, para: um(["P", "M", "GG"]) },
        { tipo: "acrescentarCor", modeloId: m.id, nome: um(["Verde", "Azul"]) }, { tipo: "acrescentarTamanho", modeloId: m.id, tamanho: um(["GG", "P"]) },
        { tipo: "separar", modeloId: m.id, tamanhos: [tam] }, { tipo: "juntarDeVolta", modeloId: m.id }, { tipo: "juntar", modeloId: m.id, comModeloId: o.id }, { tipo: "separarDeNovo", modeloId: m.id },
        { tipo: "ligarAoProduto", modeloId: m.id, produtoId: um([null, "p1", "s1"]) }, { tipo: "mudarNcm", modeloId: m.id, ncm: "61099000" },
        { tipo: "ajustarLeitura", modeloId: m.id, leitura: m.leitura.map((p) => (rnd() < 0.3 ? { ...p, papel: um(["nome", "cor", "codigo"] as const) } : p)) },
        { tipo: "deixarDeFora", modeloId: m.id }, { tipo: "trazerDeVolta", modeloId: m.id }, { tipo: "desfazer" },
      ]);
      c = congelar(editar(c, acao));
      const r = c.resumo;
      expect(Array.from(new Set(c.modelos.flatMap(linhasDoModelo))).sort()).toEqual([1, 2]);
      expect(r.pecas + r.pecasQueNaoEntram).toBeCloseTo(r.pecasDaNota, 3);
      expect(Math.abs(r.diferenca)).toBeLessThan(0.021);
      expect(r.totalQueEntra + r.totalQueNaoEntra).toBeCloseTo(r.total, 2);
      expect(corpos(c).reduce((q, i) => q + i.quantidade, 0)).toBeCloseTo(r.pecas, 3);
      for (const m2 of c.modelos) {
        const ks = m2.celulas.map((x) => x.corId + "|" + x.tamanho), vs = m2.celulas.map((x) => x.variantId).filter(Boolean);
        expect([new Set(ks).size, new Set(vs).size]).toEqual([ks.length, vs.length]);
        for (const x of m2.celulas) expect(celulaDe(m2, x.corId, x.tamanho)).toBe(x);
        if (m2.distribuicao) expect(m2.distribuicao.faltam).toBeGreaterThanOrEqual(0);
      }
    }
    while (c.historico.passos.length) c = editar(c, { tipo: "desfazer" });
    expect(c).toEqual(c0);
  }
}, 60000);
