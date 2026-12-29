// "Comparar": as regras puras, contra o formato do contrato (29/12/2026).
jest.mock("@/services/api", () => ({ request: jest.fn() }));
jest.mock("expo-router", () => ({ router: {} }));
import { lerComparacao, lerPar } from "@/services/historicoProdutoApi";
import { fatiaPronta, filaPronta, fraseDoTopo, haDias, medidaMarcada, medidaPronta, notasDasMedidas, quantosProdutos, rotaDaFilaToda, saiuSemVenda, soEleNaCategoria, tituloDaFila } from "@/components/historico-produto/comparar/regras";
import { atalhos, barrasDoPar, detalheDoAchado, fraseDoPar, linhasDoPar, ritmo } from "@/components/historico-produto/comparar/regrasDoPar";
import { estadoDoPedido, lerPedidoDoRelatorio } from "@/utils/relatorioPeloLink";
import { COMPARAR, LADO, PAR } from "./fixtures/historicoComparar";

const limpo = (t: string | null) => (t || "").replace(/\u00a0/g, " ");
const igual = (t: string) => t;
const semLoja = () => null;
const fila = (c: any, o: any = {}) => filaPronta(lerComparacao(c), { lojaDe: semLoja, ...o });

describe("leitura", () => {
  test("sem custo, lucro e margem não aparecem nem se vierem", () => {
    expect(lerComparacao(COMPARAR({ permissoes: { custo: false } })).medidas.map((m) => m.chave)).toEqual(["pecas", "faturamento", "ultima_venda", "sem_venda"]);
  });
  test("resposta de outro formato vale como servidor sem a rota", () => {
    for (const r of [null, {}, { medidas: [] }, { linhas: [] }]) {
      let erro: any; try { lerComparacao(r); } catch (e) { erro = e; }
      expect(erro.status).toBe(404);
    }
  });
  test("sem categoria, o âmbito é a loja; quem não tem posição sai da fila", () => {
    const c = lerComparacao(COMPARAR({ categoria: null, fila: [{ id: "P1", nome: "A", posicao: null, valor: null, este: true }] }));
    expect(c.ambito).toBe("loja");
    expect(c.fila).toEqual([]);
  });
});

describe("medidas", () => {
  const de = (chave: string, este: any, media: any, posicao: any = 2, o: any = {}) => medidaPronta({ chave: chave as any, este, media, posicao, de: 6 }, o);
  test("formatos do mockup", () => {
    expect([null, 0, 0.4, 1, 14.6].map(haDias)).toEqual(["sem venda", "hoje", "hoje", "há 1 dia", "há 15 dias"]);
    expect([0, 1, 5, 1.1].map((n) => saiuSemVenda(n))).toEqual(["nenhuma", "1 peça", "5 peças", "1,1 peças"]);
    expect(de("pecas", 4, 4.3)).toMatchObject({ posicao: "2º de 6", este: "4", media: "4,3", rotulo: "Peças vendidas" });
    expect(de("pecas", 0, 4.3).este).toBe("nenhuma");
    expect(de("margem", 56.84, 50).este).toBe("56,8%");
    expect(limpo(de("faturamento", 759.6, 1).este)).toBe("R$ 759,60");
  });
  test("larguras: a maior com folga, mínimo de 2% e dias com teto de 120", () => {
    expect(de("pecas", 4, 8)).toMatchObject({ larguraEste: 46, larguraMedia: 93 });
    expect(de("pecas", 0, 8).larguraEste).toBe(2);
    expect(de("ultima_venda", null, 60)).toMatchObject({ este: "sem venda", larguraEste: 93, larguraMedia: 46 });
  });
  test("lucro sem custo: traço, sem posição e sem barra", () => {
    expect(de("lucro", null, 351.2, null)).toMatchObject({ este: "—", posicao: null, larguraEste: 0 });
  });
  test("aviso só quando saiu sem venda mais que a média", () => {
    expect(de("sem_venda", 2, 1.1).aviso).toBe(true);
    expect(de("sem_venda", 1, 1.1).aviso).toBe(false);
    expect(de("pecas", 9, 1).aviso).toBe(false);
  });
  test("vendido por medida ou unidades misturadas", () => {
    expect(de("pecas", 4, 8, 2, { unidade: "m²" }).rotulo).toBe("Quantidade vendida");
    expect(de("pecas", 4, null, null, { misturadas: true })).toMatchObject({ rotulo: "Quantidade vendida", este: "4", media: null, posicao: null });
    expect(de("sem_venda", 4, null, null, { misturadas: true })).toMatchObject({ rotulo: "Saiu sem venda", este: "4 peças", media: null, aviso: false });
    expect(de("faturamento", 4, 8, 2, { misturadas: true }).posicao).toBe("2º de 6");
  });
  test("unidades misturadas: a marca fica na medida da fila que veio", () => {
    const c = lerComparacao(COMPARAR({ unidades_misturadas: true, medida: "faturamento" }));
    expect([medidaMarcada(c, "pecas"), medidaMarcada(c, "margem"), medidaMarcada({ ...c, unidadesMisturadas: false }, "pecas")]).toEqual(["faturamento", "margem", "pecas"]);
  });
  test("letras miúdas: o que a média não conta", () => {
    const notas = (o: any, de = 6) => notasDasMedidas(lerComparacao(COMPARAR({ ...o, medidas: COMPARAR().medidas.map((x: any) => (x.chave === "lucro" ? { ...x, de } : x)) })));
    expect(notas({})).toEqual([]);
    expect(notas({}, 4)).toEqual(["Lucro e margem contam só os 4 produtos que venderam e têm custo cadastrado."]);
    expect(notas({}, 1)).toEqual(["Lucro e margem contam só o produto que vendeu e tem custo cadastrado."]);
    expect(notas({}, 0)).toEqual([]);
    expect(notas({ unidades_misturadas: true })).toEqual(["Vestidos tem produtos em unidades diferentes. Aqui a comparação vale pelo faturamento."]);
    expect(notas({ unidades_misturadas: true, ambito: "loja" })).toEqual(["A loja vende em unidades diferentes. Aqui a comparação vale pelo faturamento."]);
  });
  test("dinheiro escondido; peças, não", () => {
    const m = () => "••";
    expect(de("lucro", 1, 1, 1, { m }).este).toBe("••");
    expect(de("pecas", 1, 1, 1, { m }).este).toBe("1");
  });
});

describe("frases do âmbito", () => {
  const c = (o: any = {}) => lerComparacao(COMPARAR(o));
  test("topo, contagem e fatia", () => {
    expect(fraseDoTopo(c().periodo)).toBe("Como este produto se sai perto dos outros, de 29/11 a 28/12.");
    expect(quantosProdutos(c())).toBe("6 produtos em Vestidos. Toque numa medida para ver a fila dela.");
    expect(fatiaPronta(c())).toEqual({ texto: "Este produto fez 18% do faturamento de Vestidos neste período.", largura: 18 });
    expect(fatiaPronta(c({ ambito: "loja", fatia: 1.84 }))).toEqual({ texto: "Este produto fez 1,8% do faturamento da loja neste período.", largura: 2 });
  });
  test("sem venda: do produto e do âmbito", () => {
    const zero = COMPARAR().medidas.map((m: any) => (m.chave === "pecas" ? { ...m, este: 0 } : m));
    expect(fatiaPronta(c({ fatia: 0, medidas: zero })).texto).toBe("Nenhuma venda deste produto neste período.");
    expect(fatiaPronta(c({ fatia: null, faturamento_total: 0 })).texto).toBe("Vestidos não teve venda neste período.");
    expect(fatiaPronta(c({ fatia: null, faturamento_total: 0, ambito: "loja" })).texto).toBe("A loja não teve venda neste período.");
  });
  test("título da fila por medida e só ele na categoria", () => {
    expect(tituloDaFila(c({ medida: "sem_venda" }))).toBe("Quem teve menos saída sem venda em Vestidos");
    expect(tituloDaFila(c({ medida: "ultima_venda", ambito: "loja" }))).toBe("Quem vendeu há menos tempo na loja");
    expect(soEleNaCategoria(c({ produtos: 1 }))).toBe(true);
    expect(soEleNaCategoria(c({ produtos: 1, ambito: "loja" }))).toBe(false);
  });
});

describe("fila", () => {
  test("marca o salto e o tamanho da barra", () => {
    const base = COMPARAR().fila;
    const r = fila(COMPARAR({ fila: [base[0], base[2], { ...base[1], posicao: 41 }] }));
    expect(r.map((l) => [l.posicao, l.salto, l.largura])).toEqual([["1º", false, 100], ["3º", true, 33], ["41º", true, 44]]);
  });
  test("empatados têm a mesma posição, sem parecer que falta alguém no meio", () => {
    const [a, b, c] = COMPARAR().fila;
    const r = fila(COMPARAR({ medida: "sem_venda", fila: [{ ...a, lugar: 1, posicao: 1, valor: 0 }, { ...c, lugar: 2, posicao: 1, valor: 0 }, { ...b, lugar: 9, posicao: 1, valor: 0 }] }));
    expect(r.map((l) => [l.posicao, l.salto, l.valor])).toEqual([["1º", false, "nenhuma"], ["1º", false, "nenhuma"], ["1º", true, "nenhuma"]]);
  });
  test("quem não vendeu: nenhuma, igual à medida", () => {
    const [a] = COMPARAR().fila;
    expect(fila(COMPARAR({ fila: [{ ...a, valor: 0 }] }))[0].valor).toBe("nenhuma");
  });
  test("na loja inteira a categoria vai embaixo do nome, menos no próprio produto", () => {
    expect(fila(COMPARAR({ ambito: "loja" })).map((l) => l.detalhe).slice(0, 2)).toEqual(["Vestidos", null]);
    expect(fila(COMPARAR())[0].detalhe).toBeNull();
  });
  test("todas as lojas: de onde veio cada parte", () => {
    const [a, b] = COMPARAR().fila;
    const c = COMPARAR({ escopo: "todas", fila: [{ ...a, valor: 15, por_loja: [{ loja_id: "L1", nome: "Loja Centro", valor: 9 }, { loja_id: "L2", nome: "Loja Sol", valor: 6 }] }, { ...b, posicao: 2 }] });
    const lojaDe = (id: string | null) => (id === "L1" ? "Loja Centro" : null);
    expect(fila(c, { lojaDe }).map((l) => l.detalhe)).toEqual(["Loja Centro 9 · Loja Sol 6", "só na Loja Centro"]);
    // Margem não é a soma das lojas.
    expect(fila({ ...c, medida: "margem", fila: [b] }, { lojaDe })[0].detalhe).toBeNull();
  });
});

describe("lado a lado", () => {
  test("quem não vendeu: nenhuma, como na medida e na fila", () => {
    const base = lerPar(PAR());
    const l = linhasDoPar({ ...base, este: { ...base.este, pecas: 0 } }, (v) => v)[0];
    expect([l.este, l.melhor]).toEqual(["nenhuma", "outro"]);
  });
  const par = (este: any = {}, outro: any = {}, o: any = {}) => lerPar(PAR({ este: LADO("P1", "Este", este), outro: LADO("P2", "Vestido liso", outro), ...o }));
  const igualSemVenda = { sem_venda: 2 };
  test("a frase, com singular e plural", () => {
    const f = (a: number, b: number) => fraseDoPar(par({ pecas: a }, { pecas: b, ...igualSemVenda }));
    expect(f(4, 3)).toBe("Este produto vendeu 1 peça a mais que Vestido liso neste período.");
    expect(f(4, 9)).toBe("Vestido liso vendeu 5 peças a mais que este produto neste período.");
    expect(f(1, 1)).toBe("Os dois venderam 1 peça neste período.");
    expect(f(0, 0)).toBe("Nenhum dos dois vendeu neste período.");
    expect(fraseDoPar(par({}, { sem_venda: 0 }))).toBe("Os dois venderam 4 peças neste período. Saíram sem venda: 2 peças deste e nenhuma do outro.");
  });
  test("medidas de venda diferentes: diz as duas e não marca o melhor em peças", () => {
    const p = par({ pecas: 4 }, { pecas: 12.5, unidade: "m²", ...igualSemVenda });
    expect(fraseDoPar(p)).toBe("Este produto vendeu 4 peças e Vestido liso vendeu 12,5 m² neste período.");
    const de = (x: typeof p, rotulo: string) => linhasDoPar(x, igual).find((l) => l.rotulo === rotulo);
    expect(de(p, "Peças vendidas")).toBeUndefined();
    expect(de(p, "Quantidade vendida")).toMatchObject({ este: "4", outro: "12,5 m²", melhor: null });
    expect(de(p, "Ritmo")!.melhor).toBeNull();
    // 2 peças ou 2 m² perdidos não se comparam; perder nada é melhor que perder algo.
    expect(de(par({ sem_venda: 2 }, { sem_venda: 3, unidade: "m²" }), "Saiu sem venda")!.melhor).toBeNull();
    expect(de(par({ sem_venda: 2 }, { sem_venda: 0, unidade: "m²" }), "Saiu sem venda")!.melhor).toBe("outro");
  });
  test("preço na etiqueta: um só, ou a faixa das variações", () => {
    const l = linhasDoPar(par({ preco: 89.9, preco_maior: 99.9 }, { preco: 149.9, preco_maior: 149.9 }), igual).find((x) => x.rotulo === "Preço na etiqueta")!;
    expect([l.este, l.outro, l.melhor].map((x) => x && x.replace(/\u00a0/g, " "))).toEqual(["R$ 89,90 a R$ 99,90", "R$ 149,90", null]);
  });
  test("ritmo", () => {
    expect([0, 0.23, 0.47, 0.93, 1, 2.3].map((porSemana) => ritmo({ porSemana, unidade: "un" }))).toEqual(["sem venda", "1 a cada 4 semanas", "1 a cada 2 semanas", "1 por semana", "1 por semana", "2,3 por semana"]);
  });
  test("a tabela marca o melhor, nunca em preço e estoque", () => {
    const linhas = linhasDoPar(lerPar(PAR()), igual);
    expect(linhas.map((l) => [l.rotulo, l.melhor])).toEqual([
      ["Peças vendidas", "outro"], ["Faturamento", "outro"], ["Lucro", "outro"], ["Margem", "este"], ["Ritmo", "outro"], ["Última venda", "outro"], ["Saiu sem venda", "outro"], ["Preço na etiqueta", null], ["No estoque hoje", null],
    ]);
    expect(linhasDoPar(lerPar(PAR({ permissoes: { custo: false } })), igual).map((l) => l.rotulo)).not.toContain("Lucro");
  });
  test("empate, sem custo e sem venda não ganham ponto; kit não tem estoque", () => {
    const l = linhasDoPar(par({ margem: null, lucro: null, ultima_venda: null }, { estoque: null, ultima_venda: 200 }), igual);
    const de = (r: string) => l.find((x) => x.rotulo === r)!;
    expect(de("Peças vendidas").melhor).toBeNull();
    expect(de("Margem")).toMatchObject({ este: "—", melhor: null });
    expect(de("Última venda")).toMatchObject({ este: "sem venda", outro: "há 200 dias", melhor: "outro" });
    expect(de("No estoque hoje").outro).toBe("—");
    expect(linhasDoPar(par({ ultima_venda: null }, { ultima_venda: null }), igual).find((x) => x.rotulo === "Última venda")!.melhor).toBeNull();
  });
  test("barras: 84 no máximo, 3 no mínimo", () => {
    const b = barrasDoPar(lerPar(PAR()));
    expect(b.titulo).toBe("Peças vendidas por semana");
    expect(b.barras[1]).toMatchObject({ este: 28, outro: 84 });
    expect(b.barras[3]).toMatchObject({ este: 3, vazioEste: true, vazioOutro: false });
    expect(barrasDoPar(lerPar(PAR({ barras: { por: "mes", itens: [] } }))).titulo).toBe("Peças vendidas por mês");
  });
  test("atalhos e resultado da busca", () => {
    const v = lerComparacao(COMPARAR()).vizinhos;
    expect(atalhos(v, v[1])).toEqual(v);
    expect(atalhos(v, { id: "X", nome: "Outro" }).map((x) => x.id)).toEqual(["P2", "P3", "P4", "X"]);
    expect(detalheDoAchado({ id: "1", nome: "a", categoria: "Calças", unidade: "un", vendidas: 22 })).toBe("Calças · 22 vendidas");
    expect(detalheDoAchado({ id: "1", nome: "a", categoria: null, unidade: "un", vendidas: 1 })).toBe("1 vendida");
    expect(detalheDoAchado({ id: "1", nome: "a", categoria: null, unidade: "un", vendidas: 0 })).toBe("sem venda");
    expect(detalheDoAchado({ id: "1", nome: "a", categoria: "Tecidos", unidade: "m", vendidas: 12.5 })).toBe("Tecidos · 12,5 m vendidos");
  });
});

describe("o link do Relatório de produtos", () => {
  const ler = (rota: string) => lerPedidoDoRelatorio(Object.fromEntries(new URLSearchParams(rota.split("?")[1])));
  test("leva categoria, período e ordem, e volta igual", () => {
    expect(rotaDaFilaToda(lerComparacao(COMPARAR({ medida: "faturamento" })))).toBe("/financeiro?tab=relatorios&categoria=K1&de=2026-11-29&ate=2026-12-28&ordem=faturamento");
    expect(ler(rotaDaFilaToda(lerComparacao(COMPARAR({ ambito: "loja", medida: "sem_venda" }))))).toEqual({ categoria: null, de: "2026-11-29", ate: "2026-12-28", ordem: "vendidos" });
    expect(ler(rotaDaFilaToda(lerComparacao(COMPARAR({ categoria: { nome: "Cama & banho", filtro: "Cama & banho" } }))))!.categoria).toBe("Cama & banho");
  });
  test("mais de um ano: os últimos 366 dias", () => {
    expect(rotaDaFilaToda(lerComparacao(COMPARAR({ periodo: { de: "2024-01-10", ate: "2026-12-28" } })))).toContain("de=2025-12-28&ate=2026-12-28");
    expect(rotaDaFilaToda(lerComparacao(COMPARAR({ periodo: { de: "2025-12-28", ate: "2026-12-28" } })))).toContain("de=2025-12-28&ate=2026-12-28");
  });
  test("endereço limpo ou torto não abre nada estranho", () => {
    expect(lerPedidoDoRelatorio({ tab: "relatorios" })).toBeNull();
    expect(lerPedidoDoRelatorio({ categoria: "undefined", de: "undefined", ate: "undefined", ordem: "undefined" })).toBeNull();
    expect(lerPedidoDoRelatorio({ de: "2026-12-30", ate: "2026-12-01", ordem: "drop" })).toBeNull();
    expect(lerPedidoDoRelatorio({ categoria: "K1", de: "31/12/2026" })).toEqual({ categoria: "K1", de: null, ate: null, ordem: "vendidos" });
  });
  test("abre em Personalizado, por produto, com a coluna da ordem", () => {
    expect(estadoDoPedido({ categoria: "K1", de: null, ate: null, ordem: "margem" })).toMatchObject({ escolha: "personalizado", agrupar: "produto", ordem: "margem", direcao: "desc", colunas: ["estoque", "vendidos", "faturamento", "lucro", "margem"], filtros: { categoria: "K1", vendeu: true, sem_custo: false } });
    expect(estadoDoPedido({ categoria: null, de: null, ate: null, ordem: "ultima_venda" })).toMatchObject({ colunas: ["estoque", "vendidos", "faturamento", "ultima_venda"], filtros: { categoria: null, vendeu: null } });
  });
});
