// Histórico do produto (28/12/2026): leitura do contrato e as contas da tela.
jest.mock("@/services/api", () => ({ request: jest.fn(), ApiError: class extends Error {} }));
import * as XLSX from "xlsx";
import { request } from "@/services/api";
import { historicoProdutoApi, lerLinha, lerPagina, lerResumo } from "@/services/historicoProdutoApi";
import { lerPedido, periodoDaVenda, rotaDoHistorico } from "@/components/historico-produto/links";
import { celulasDaConta, fraseDaConta, fraseLimitada, fraseSemConta, fraseSemMotivo, seloDaConta } from "@/components/historico-produto/regras/conta";
import { barrasProntas, estoqueDoRitmo, fraseDoRitmo, numerosDoResultado } from "@/components/historico-produto/regras/resultado";
import { destinoDaCompra, eloDaVenda, filtrosComContagem, prepararLinha, nomeDaLinha } from "@/components/historico-produto/regras/linhas";
import { fraseSemCliente, gradePronta, larguraDaBarra, tituloDasVendasDe } from "@/components/historico-produto/regras/pessoasEGrade";
import { avisoDeCorte, colunasDaLista, montarLista, nomeDoArquivo } from "@/components/historico-produto/regras/planilha";
import { LINHA_A_MAO, LINHA_VENDA, OUTRAS_LINHAS, PAGINA, RESUMO } from "./fixtures/historicoProduto";

const portas = { vendas: true, clientes: true };
const linha = (l: any, p: any = {}) => prepararLinha(lerLinha(l), { portas, lojaDe: () => null, ...p });
const outra = (id: string) => OUTRAS_LINHAS.find((l) => l.id === id);

describe("a conta do estoque", () => {
  const d = lerResumo(RESUMO());
  test("tinha 10, vendeu 2, era para ter 8, tem 6: faltam 2", () => {
    expect(celulasDaConta(d.conta!).map((c) => c.sinal + " " + c.rotulo + " " + c.valor)).toEqual([
      " Tinha em 28/11 10", "+ Entrou 0", "− Vendeu 2", "+ Voltou 0", "− Outras saídas 0", "= Era para ter 8",
    ]);
    expect(d.conta!.tem).toBe(6);
    expect(seloDaConta(d.conta!.diferenca)).toEqual({ texto: "Faltam 2", fecha: false });
    expect(fraseDaConta(-2, "un")).toBe("2 peças saíram do estoque sem venda e sem motivo.");
    expect(fraseSemMotivo(d.semMotivo.itens[0])).toBe("Em 19/12, às 18h40, o estoque do Azul · M foi mudado à mão de 4 para 2 por Bia, sem dizer o motivo.");
  });
  test("os outros selos e frases", () => {
    expect([0, -1, 1, 3].map((n) => seloDaConta(n).texto)).toEqual(["A conta fecha", "Falta 1", "Sobra 1", "Sobram 3"]);
    expect(fraseDaConta(0)).toBe("Tudo o que entrou e saiu neste período tem registro.");
    expect(fraseDaConta(1, "un")).toBe("Uma peça apareceu no estoque sem entrada e sem motivo.");
    expect(fraseDaConta(-1.5, "m²")).toContain("1,5 m²");
    expect(fraseLimitada("2026-10-01")).toContain("desde 01/10");
    expect(fraseSemConta("servico")).not.toBe(fraseSemConta("kit_na_hora"));
  });
  test("produto cadastrado dentro do período, e kit sem conta", () => {
    const c = lerResumo(RESUMO({ conta: { ...RESUMO().conta, inicial: { tipo: "cadastro", em: "2026-12-05", pecas: 4 } } })).conta!;
    expect(celulasDaConta(c)[0]).toMatchObject({ rotulo: "Cadastrado em 05/12 com", valor: "4" });
    expect(lerResumo(RESUMO({ conta: null, sem_conta: "kit_na_hora" }))).toMatchObject({ conta: null, semConta: "kit_na_hora" });
  });
});

describe("o resultado", () => {
  const d = lerResumo(RESUMO());
  const de = (r: any) => lerResumo(RESUMO({ resultado: { ...RESUMO().resultado, ...r } })).resultado;
  test("os números, com custo só quando o servidor manda", () => {
    const n = Object.fromEntries(numerosDoResultado(d.resultado, d.produto).map((x) => [x.chave, x.valor + " | " + x.sub]));
    expect(n.vendeu).toBe("2 peças | ");
    expect(n.faturou.replace(/\s/g, " ")).toBe("R$ 379,80 | 2 vendas");
    expect(n.lucro.replace(/\s/g, " ")).toBe("R$ 218,20 | margem de 57,5%");
    expect(n.preco.replace(/\s/g, " ")).toBe("R$ 189,90 | na etiqueta, R$ 189,90");
    expect(n.ultima).toBe("há 15 dias | 13/12 · vendeu Rafa");
    const { custo, custo_medio, lucro, margem, tem_custo, ...sem } = RESUMO().resultado;
    const r = lerResumo(RESUMO({ permissoes: { custo: false, clientes: true, vendas: true }, resultado: sem }));
    expect(r.resultado.custo).toBeNull();
    expect(numerosDoResultado(r.resultado, r.produto).map((x) => x.chave)).toEqual(["vendeu", "faturou", "preco", "ultima"]);
  });
  test("sem venda, sem custo cadastrado, e com devolução", () => {
    const zero = numerosDoResultado(de({ vendeu: 0, vendas: 0, faturou: 0, preco_medio: null, ultima_venda: null }), d.produto);
    expect(zero.find((x) => x.chave === "preco")!.valor).toBe("—");
    expect(zero.find((x) => x.chave === "ultima")!.valor).toBe("nenhuma");
    const semCusto = numerosDoResultado(de({ tem_custo: false, custo: null, custo_medio: null, lucro: null, margem: null, voltou: 1 }), d.produto);
    expect(semCusto.find((x) => x.chave === "custo")).toMatchObject({ valor: "—", sub: "sem custo no cadastro" });
    expect(semCusto.find((x) => x.chave === "vendeu")!.sub).toBe("1 peça voltou em troca ou devolução");
    expect(numerosDoResultado(de({ voltou: 3 }), d.produto)[0].sub).toBe("3 peças voltaram em troca ou devolução");
    expect(numerosDoResultado(de({ voltou: 0 }), d.produto)[0].sub).toBe("");
    expect(semCusto.some((x) => x.chave === "lucro")).toBe(false);
  });
  test("dois cadastros unidos não viram entrada de mercadoria", () => {
    expect(nomeDaLinha({ tipo: "unificado", grupo: "entradas" } as any)).toEqual({ titulo: "Cadastros unificados", verbo: "unificou" });
  });
  test("ritmo e quanto dura", () => {
    expect(fraseDoRitmo(d.resultado.ritmo, "un", 6)).toBe("Sai 1 peça a cada 2 semanas. Nesse ritmo, o que tem hoje dura umas 12 semanas.");
    expect(fraseDoRitmo({ porSemana: 0.93 }, "un", 9)).toBe("Sai 1 peça por semana. Nesse ritmo, o que tem hoje dura umas 9 semanas.");
    expect(fraseDoRitmo({ porSemana: 2.3 }, "un", 2)).toBe("Sai 2,3 peças por semana. Nesse ritmo, o que tem hoje dura cerca de 1 semana.");
    expect(fraseDoRitmo({ porSemana: 2.3 }, "un", 23)).toBe("Sai 2,3 peças por semana. Nesse ritmo, o que tem hoje dura umas 10 semanas.");
    expect(fraseDoRitmo({ porSemana: 2.3 }, "un", 0)).toBe("Sai 2,3 peças por semana.");
    expect(fraseDoRitmo({ porSemana: 2.3 }, "un", null)).toBe("Sai 2,3 peças por semana.");
    expect(fraseDoRitmo(null)).toBe("Nenhuma venda neste período.");
  });
  test("quanto dura: nem kit, nem o estoque de todas no ritmo de uma loja só", () => {
    expect(estoqueDoRitmo(d)).toBe(6);
    expect(estoqueDoRitmo({ ...d, conta: null, semConta: "kit_na_hora" })).toBeNull();
    expect(estoqueDoRitmo({ ...d, conta: null, semConta: "antes_do_registro" })).toBe(6);
    const dividido = { ...d, produto: { ...d.produto, compartilhado: true } };
    expect(estoqueDoRitmo({ ...dividido, todas: false })).toBeNull();
    expect(estoqueDoRitmo({ ...dividido, todas: true })).toBe(6);
  });
  test("barras: 64 px na maior, nunca menos de 3; por mês, o nome do mês", () => {
    const b = barrasProntas(d.resultado.barras, "semana", "un");
    expect(b.map((x) => [x.rotulo, x.numero, x.altura])).toEqual([["29/11", "", 3], ["01/12", "1", 64], ["08/12", "1", 64], ["15/12", "", 3], ["22/12", "", 3]]);
    expect(barrasProntas([{ de: "2026-08-14", ate: "2026-08-31", pecas: 3 }], "mes")[0]).toMatchObject({ rotulo: "ago", aria: "ago: 3 peças" });
  });
});

describe("tudo o que entrou e saiu", () => {
  test("a venda abre AQUELA venda, e em todas as lojas diz de que loja é", () => {
    const v = linha(LINHA_VENDA);
    expect(v).toMatchObject({ titulo: "Venda nº 1322", quando: "13/12 · 15h02", pecas: "−1", ficou: "ficou com 8", quem: "vendeu Rafa", sub: "Azul · P · sem cliente identificado", cliente: null });
    expect(v.extra.replace(/\s/g, " ")).toBe("lucro R$ 109,10");
    expect(v.destino).toMatchObject({ texto: "Abrir a venda", rota: "/vendas?venda=S14", rotaEmTodas: "/vendas?venda=S14&loja=L1", loja: "L1" });
    expect(linha(LINHA_VENDA, { portas: { vendas: false, clientes: false } }).destino).toBeNull();
  });
  test("a mudança sem motivo fica âmbar e sem link", () => {
    expect(linha(LINHA_A_MAO)).toMatchObject({ titulo: "Mudado à mão", sub: "Azul · M · de 4 para 2 · sem motivo", aviso: true, tom: "aviso", destino: null, quem: "mudou Bia" });
  });
  test("entrada sem link, devolução na própria folha, transferência, pedido, contagem e loja restrita", () => {
    const e = linha(outra("e1"));
    expect(e).toMatchObject({ titulo: "Entrada de mercadoria", sub: "Nota 4821 · Malharia Exemplo", pecas: "+6", destino: null });
    expect(e.valor.replace(/\s/g, " ")).toBe("R$ 80,80 cada");
    expect(linha(outra("d1"))).toMatchObject({ titulo: "Devolução da venda nº 1201", destino: { texto: "Abrir a devolução", rota: "/vendas?venda=D1" }, vendas: ["S10", "D1"] });
    expect(linha(outra("t1"))).toMatchObject({ titulo: "Foi para Loja Sol", destino: null });
    expect(linha(outra("p1"))).toMatchObject({ titulo: "Pedido nº W-55 da loja online", destino: null, cliente: { nome: "Compradora Online", destino: null } });
    expect(linha(outra("c1"))).toMatchObject({ titulo: "Contagem", sub: "Bateu com a Aura", pecas: "0", tom: "neutro" });
    expect(linha(outra("r1"))).toMatchObject({ sub: "em outra loja", destino: null, quem: "" });
  });
  test("o pedido da loja online abre AQUELE pedido, só para quem tem a loja online", () => {
    const p = linha(outra("p1"), { portas: { vendas: false, clientes: false, pedidos: true } });
    const id = lerLinha(outra("p1") as any).pedido!.id;
    expect(p.destino).toMatchObject({ texto: "Abrir o pedido", rota: "/canal?tab=pedidos&order_id=" + id, soNaLoja: true });
    expect(p.vendas).toEqual([id]);
    expect(linha(outra("p1"), { portas: { vendas: true, clientes: true, pedidos: false } }).destino).toBeNull();
    // A venda continua abrindo a venda.
    expect(linha(LINHA_VENDA, { portas: { ...portas, pedidos: true } }).destino).toMatchObject({ texto: "Abrir a venda" });
  });
  test("sem permissão de clientes a linha não fala do cliente", () => {
    const { cliente, ...sem } = LINHA_VENDA;
    expect(linha(sem).sub).toBe("Azul · P");
  });
  test("tipo que o app não conhece cai no grupo, sem quebrar", () => {
    expect(linha({ id: "x", quando: "2026-12-05T13:00:00.000Z", tipo: "novidade", grupo: "saidas", pecas: -1 })).toMatchObject({ titulo: "Saída registrada", tom: "saiu" });
  });
  test("filtros com contagem: os vazios somem, Tudo fica", () => {
    expect(filtrosComContagem(lerPagina(PAGINA()).contagem).map((f) => f.texto)).toEqual(["Tudo · 3", "Vendas · 2", "À mão e contagem · 1"]);
    expect(filtrosComContagem({}).map((f) => f.texto)).toEqual(["Tudo · 0"]);
  });
  test("o elo de uma venda", () => {
    expect(eloDaVenda({ id: "S13", numero: 1290, quando: "2026-12-06T14:14:00.000Z", loja: "L1" })).toEqual({ texto: "Venda nº 1290", dia: "06/12", aria: "Abrir a venda nº 1290, de 06/12" });
  });
});

describe("cores, clientes e vendedores", () => {
  test("a grade cruza cor e tamanho; sem os dois, uma linha por variação", () => {
    const d = lerResumo(RESUMO());
    const g = gradePronta(d.grade!)!;
    expect(g.colunas).toEqual(["P", "M"]);
    expect(g.linhas.map((l) => [l.nome, l.casas.map((c) => c && c.vendidas + "/" + c.tem)])).toEqual([["Azul", ["1/tem 0", "1/tem 2"]], ["Verde", [null, "0/tem 4"]]]);
    expect(gradePronta(d.grade!.map((c) => ({ ...c, tamanho: null })))!.colunas).toEqual([]);
    expect(fraseSemCliente(d.compraram!.semCliente!, "un")).toBe("1 peça em 1 venda sem cliente identificado:");
    expect(larguraDaBarra(1, 2)).toBe(50);
  });
  test("o pedido da loja online tem o número dele e abre o pedido, nunca uma venda", () => {
    const pedido = { id: "D1", numero: null, online: true, pedido_numero: "0012", quando: "2026-12-15T15:00:00.000Z", pecas: 1, loja_id: "L1" };
    const [c] = lerResumo(RESUMO({ quem_comprou: { clientes: [{ id: "C1", nome: "Marina Alves", pecas: 1, total_vendas: 1, vendas: [pedido] }] } })).compraram!.lista;
    expect(eloDaVenda(c.vendas[0])).toEqual({ texto: "Pedido nº 0012", dia: "15/12", aria: "Abrir o pedido nº 0012 da loja online, de 15/12" });
    expect(eloDaVenda({ ...c.vendas[0], pedido: { numero: null } }).aria).toBe("Abrir o pedido da loja online, de 15/12");
    expect(destinoDaCompra(c.vendas[0], { ...portas, pedidos: true })).toMatchObject({ rota: "/canal?tab=pedidos&order_id=D1", loja: "L1", soNaLoja: true });
    expect(destinoDaCompra(c.vendas[0], portas)).toBeNull();
    const venda = lerResumo(RESUMO()).compraram!.lista[0].vendas[0];
    expect(venda).not.toHaveProperty("pedido");
    expect(destinoDaCompra(venda, portas)!.rota).toBe("/vendas?venda=S13");
    expect(destinoDaCompra(venda, { ...portas, vendas: false, pedidos: true })).toBeNull();
    expect([{ chave: "online", nome: "Loja online" }, { chave: "e:E1", nome: "Bia" }, { chave: "sem", nome: null }].map(tituloDasVendasDe))
      .toEqual(["Pedidos da loja online", "Vendas de Bia", "Vendas sem vendedor"]);
  });
  test("sem permissão de clientes, null; sem venda avulsa, sem a frase", () => {
    expect(lerResumo(RESUMO({ quem_comprou: null })).compraram).toBeNull();
    expect(lerResumo(RESUMO({ quem_comprou: { clientes: [], sem_cliente: { total_vendas: 0 } } })).compraram).toEqual({ lista: [], semCliente: null });
  });
  test("resposta pela metade não quebra", () => {
    expect(() => lerResumo({})).not.toThrow();
    expect(lerPagina(null)).toMatchObject({ linhas: [], total: 0, proximo: null });
  });
});

describe("a planilha", () => {
  const ops = { comCusto: true, comLoja: false, lojaDe: () => null };
  test("custo só para quem vê; números como números; corte avisado", () => {
    expect(colunasDaLista({ comCusto: false, comLoja: false })).not.toContain("Custo");
    const linhas = lerPagina(PAGINA({ linhas: [LINHA_A_MAO, LINHA_VENDA, ...OUTRAS_LINHAS] })).linhas;
    const ws = montarLista(XLSX, linhas, { ...ops, aviso: avisoDeCorte(5000, 7200) }).Sheets["Histórico"];
    const json: any[] = XLSX.utils.sheet_to_json(ws);
    expect(json[0]).toMatchObject({ "Data": "19/12/2026 18:40", "O que houve": "Mudado à mão", "Cor e tamanho": "Azul · M", "Peças": -2, "Motivo": "sem motivo", "Quem registrou": "Bia" });
    expect(json[1]).toMatchObject({ "O que houve": "Venda nº 1322", "Peças": -1, "Valor": 189.9, "Custo": 80.8 });
    expect(json[2]).toMatchObject({ "O que houve": "Entrada de mercadoria · Nota 4821 · Malharia Exemplo", "Custo": 484.8 });
    expect(JSON.stringify(json[json.length - 1])).toContain("7.200");
    expect(nomeDoArquivo("Calça Jeans 38/40", "2026-11-29", "2026-12-28")).toBe("historico-calca-jeans-38-40-2026-11-29-a-2026-12-28.xlsx");
  });
});

describe("endereços e rotas", () => {
  const pega = request as jest.Mock;
  test("o endereço vai e volta; texto estranho vira 30 dias", () => {
    const r = rotaDoHistorico({ produto: "P1", periodo: { tipo: "faixa", de: "2026-01-01", ate: "2026-01-31" }, loja: "L2", venda: "S1", todas: true });
    expect(r).toBe("/estoque/historico?produto=P1&de=2026-01-01&ate=2026-01-31&loja=L2&escopo=todas&venda=S1");
    expect(lerPedido(Object.fromEntries(new URLSearchParams(r.split("?")[1])))).toEqual({ produto: "P1", periodo: { tipo: "faixa", de: "2026-01-01", ate: "2026-01-31" }, loja: "L2", todas: true, venda: "S1" });
    expect(lerPedido({ produto: "P1", periodo: "xis", loja: "undefined", de: "", ate: "" })).toEqual({ produto: "P1", periodo: { tipo: "30" }, loja: null, todas: false, venda: null });
    expect(lerPedido({ produto: "undefined" })).toBeNull();
    expect(rotaDoHistorico({ produto: "P1" })).toBe("/estoque/historico?produto=P1");
  });
  test("vindo de uma venda, o menor período que mostra a venda", () => {
    const p = (d: string) => periodoDaVenda(d, "2026-12-28").tipo;
    expect([p("2026-12-20T12:00:00.000Z"), p("2026-10-20T12:00:00.000Z"), p("2025-10-20T12:00:00.000Z"), p("")]).toEqual(["30", "90", "tudo", "30"]);
  });
  test("cada busca pede o que o contrato manda", async () => {
    pega.mockResolvedValue({ itens: [{ product_id: "P1", diferenca: -2 }], linhas: [], produto: {} });
    const alvo = { companyId: "L1", produto: "P1", periodo: { tipo: "90" as const }, todas: true };
    await historicoProdutoApi.resumo(alvo);
    await historicoProdutoApi.linhas(alvo, { tipo: "vendas", vendedor: "e:E1" }, { limite: 50, cursor: "abc" });
    await historicoProdutoApi.lista({ ...alvo, todas: false, periodo: { tipo: "faixa", de: "2026-01-01", ate: "2026-01-31" } }, { tipo: "tudo" });
    expect(await historicoProdutoApi.diferencas("L1", ["P1", "P2"])).toEqual({ P1: -2 });
    expect(pega.mock.calls.map((c) => decodeURIComponent(c[0]))).toEqual([
      "/companies/L1/products/P1/historico?periodo=90&escopo=todas",
      "/companies/L1/products/P1/historico/linhas?periodo=90&escopo=todas&tipo=vendas&vendedor=e:E1&limite=50&cursor=abc",
      "/companies/L1/products/P1/historico/lista?de=2026-01-01&ate=2026-01-31",
      "/companies/L1/products/historico/diferencas?ids=P1,P2",
    ]);
    pega.mockResolvedValue({ qualquer: 1 });
    await expect(historicoProdutoApi.diferencas("L1", ["P1"])).rejects.toThrow();
  });
});

describe("a volta do navegador", () => {
  test("só quem voltou agora, e no mesmo produto, cai na linha de onde saiu", () => {
    const m = require("@/components/historico-produto/voltaDaLinha");
    const agora = jest.spyOn(Date, "now").mockReturnValue(100000);
    m.guardarLinhaAberta("P1", "V1");
    expect(m.linhaDaVolta("P1")).toBeNull();
    window.dispatchEvent(new Event("popstate"));
    expect(m.linhaDaVolta("P1")).toBe("V1");
    expect(m.linhaDaVolta("P2")).toBeNull();
    agora.mockReturnValue(110000);
    expect(m.linhaDaVolta("P1")).toBeNull();
    agora.mockRestore();
  });
});
