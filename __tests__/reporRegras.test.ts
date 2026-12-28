// ============================================================
// Repor estoque (28/12/2026): as regras puras. O que segura:
// 1. "Estoque baixo" só com mínimo; zerado sem mínimo é outra coisa;
// 2. o que a linha diz (peças, metros, rolo de 100 m) e a legenda;
// 3. o texto do pedido, palavra por palavra do mockup; 0 não entra;
// 4. todas as lojas: um cartão por fornecedor e por loja;
// 5. o link do aviso: "undefined" não abre nada e o endereço fica limpo.
// ============================================================
import {
  aceitaVirgula, cartoesDaLista, custoDeRepor, diaDoEnvio, diaMes, enderecoDoEmail, enderecoSemRepor, estaNoMinimo, itensDoPedido,
  legendaDaCompra, lerLinkDoRepor, lerQuantidade, produtosNoMinimo, quantidadePorExtenso, resumoDoRodape, situacaoDoItem, textoDoPedido, variacaoDoItem,
} from "@/components/screens/estoque/repor/reporRegras";
import type { ItemDoRepor, ListaDoRepor } from "@/services/reporApi";

const LOJA = { company_id: "loja-1", nome: "Loja Aurora" }, OUTRA = { company_id: "loja-2", nome: "Loja Serena" };
const item = (o: Partial<ItemDoRepor>): ItemDoRepor => ({
  chave: (o.product_id || "p1") + "|" + (o.variant_id || ""), product_id: "p1", variant_id: null, nome: "Body manga longa canelado", variacao: null,
  estoque: 2, minimo: 3, situacao: "no_minimo", unidade: null, quantidade_sugerida: 6, compra: null, loja: LOJA, ...o,
});
const P = item({ variant_id: "v1", chave: "p1|v1", variacao: "Branco · P" });
const M = item({ variant_id: "v2", chave: "p1|v2", variacao: "Cinza mescla · M" });
const LACO = item({ product_id: "p2", chave: "p2|", nome: "Laço de gorgurão sortido", quantidade_sugerida: 12 });
const FIO = item({ product_id: "p3", chave: "p3|", nome: "Fio flexível 2,5 mm azul", estoque: 38, minimo: 50, unidade: "m", quantidade_sugerida: 2, compra: { unidade: "rolo", fator: 100 } });
const PARAFUSO = item({ product_id: "p4", chave: "p4|", nome: "Parafuso sextavado", unidade: "un", quantidade_sugerida: 1, compra: { unidade: "cx", fator: 200 } });
const com = (i: ItemDoRepor, quantidade = i.quantidade_sugerida) => ({ item: i, quantidade });
const FORN = { id: "f1", nome: "Malharia Girassol", whatsapp: "(41) 90000-0101", email: null };
const lista = (o: Partial<ListaDoRepor> = {}): ListaDoRepor => ({
  escopo: "loja", matcon: false, pode_editar: true, loja: LOJA, aviso: null,
  totais: { no_minimo: 3, a_pedir: 3, ja_pedidos: 0, zerado: 0, fornecedores: 1, sem_fornecedor: 1 },
  grupos: [{ id: "fornecedor:f1", fornecedor: FORN, pedido: null, itens: [P, M] }, { id: "sem_fornecedor", fornecedor: null, pedido: null, itens: [LACO] }],
  zerados: { total: 0, pagina: 1, tem_mais: false, itens: [] }, ...o,
});

test("estoque baixo: só quem tem mínimo", () => {
  const p = (stock: number, minStock: number, unit = "un") => ({ id: "x", stock, minStock, unit });
  expect(estaNoMinimo(p(2, 3))).toBe(true);
  expect(estaNoMinimo(p(3, 3))).toBe(true);
  expect(estaNoMinimo(p(4, 3))).toBe(false);
  expect(estaNoMinimo(p(0, 0))).toBe(false);
  expect(estaNoMinimo(p(-1, 0))).toBe(false);
  expect(estaNoMinimo(p(0, 2, "srv"))).toBe(false);
  // Com a lista do servidor, vale ela: um tamanho no mínimo num produto cheio.
  expect(estaNoMinimo(p(90, 3), new Set(["x"]))).toBe(true);
  expect(estaNoMinimo(p(1, 3), new Set())).toBe(false);
  expect([...produtosNoMinimo(lista())!]).toEqual(["p1", "p2"]);
  expect(produtosNoMinimo(null)).toBeNull();
});

test("o que a linha diz", () => {
  expect(situacaoDoItem(P)).toBe("Restam 2 · mínimo 3");
  expect(situacaoDoItem({ estoque: 1, minimo: 2, unidade: null })).toBe("Resta 1 · mínimo 2");
  expect(situacaoDoItem({ estoque: 0, minimo: 3, unidade: null })).toBe("Acabou · mínimo 3");
  expect(situacaoDoItem({ estoque: -4, minimo: 3, unidade: null })).toBe("Acabou · mínimo 3");
  expect(situacaoDoItem(FIO)).toBe("Restam 38 m · mínimo 50 m");
  expect(variacaoDoItem(LACO)).toBe("Sem cor e tamanho");
  expect(variacaoDoItem(FIO)).toBe("Você compra em rolo de 100 m");
  expect(variacaoDoItem(PARAFUSO)).toBe("Você compra em caixa de 200 un");
});

test("a legenda da unidade de compra acompanha a quantidade", () => {
  expect([0, 1, 2].map((n) => legendaDaCompra(FIO, n))).toEqual(["rolos · 0 m", "rolo · 100 m", "rolos · 200 m"]);
  expect(legendaDaCompra(P, 6)).toBeNull();
  expect(quantidadePorExtenso(FIO, 2)).toBe("2 rolos · 200 m");
  expect(quantidadePorExtenso(P, 6)).toBe("6");
  expect(aceitaVirgula(FIO)).toBe(false);
  expect(aceitaVirgula(item({ unidade: "m" }))).toBe(true);
  expect(lerQuantidade("12,5", true)).toBe(12.5);
  expect(lerQuantidade("", false)).toBe(0);
});

test("o texto do pedido, com cor e tamanho", () => {
  expect(textoDoPedido("Loja Aurora", [com(P), com(M, 4), com(LACO)], false)).toBe(
    "Olá! Aqui é da Loja Aurora.\nQuero fazer um pedido:\n\n"
    + "Body manga longa canelado\n- Branco, P: 6\n- Cinza mescla, M: 4\n\nLaço de gorgurão sortido: 12\n\n"
    + "Pode me confirmar o valor e o prazo de entrega?\nFico no aguardo.");
});

test("o texto do pedido, em rolo, em caixa e em metros", () => {
  const cabo = item({ product_id: "p5", nome: "Corda trançada", unidade: "m", quantidade_sugerida: 30 });
  expect(textoDoPedido("Casa Ipê", [com(FIO), com(PARAFUSO), com(cabo)], true)).toBe(
    "Olá! Aqui é da Casa Ipê.\nQuero fazer um pedido:\n\n"
    + "- Fio flexível 2,5 mm azul: 2 rolos de 100 m\n- Parafuso sextavado: 1 caixa de 200 un\n- Corda trançada: 30 m\n\n"
    + "Pode me confirmar o valor e o prazo de entrega?\nFico no aguardo.");
});

test("item com 0 não entra no pedido", () => {
  const [c] = cartoesDaLista(lista(), LOJA);
  expect(itensDoPedido(c, {}).map((x) => x.quantidade)).toEqual([6, 6]);
  expect(itensDoPedido(c, { [c.id + "#p1|v1"]: 0, [c.id + "#p1|v2"]: 9 }).map((x) => [x.item.variant_id, x.quantidade])).toEqual([["v2", 9]]);
});

test("todas as lojas: o mesmo fornecedor vira um pedido por loja", () => {
  const l = lista({ escopo: "grupo", grupos: [{ id: "fornecedor:f1", fornecedor: FORN, pedido: null, itens: [P, { ...M, loja: OUTRA }] }] });
  expect(cartoesDaLista(l, null).map((c) => [c.id, c.loja.nome, c.itens.length])).toEqual([
    ["fornecedor:f1@loja-1", "Loja Aurora", 1], ["fornecedor:f1@loja-2", "Loja Serena", 1],
  ]);
  // Uma loja aberta: grava nela, mesmo o produto que o grupo divide.
  expect(cartoesDaLista(l, LOJA).map((c) => [c.id, c.loja.company_id, c.itens.length])).toEqual([["fornecedor:f1", "loja-1", 2]]);
});

test("o rodapé", () => {
  const c = cartoesDaLista(lista(), LOJA);
  expect(resumoDoRodape(3, c)).toBe("3 produtos para repor · 1 fornecedor · 1 grupo sem fornecedor");
  // Um fornecedor já pedido sai da conta.
  expect(resumoDoRodape(1, c.map((x) => (x.fornecedor ? { ...x, pedido: {} as any } : x)))).toBe("1 produto para repor · 1 grupo sem fornecedor");
  expect(resumoDoRodape(3, c.map((x) => ({ ...x, pedido: {} as any })))).toBe("Tudo pedido. A Aura volta a avisar quando a mercadoria chegar e baixar de novo.");
});

test("datas e custo", () => {
  expect(diaMes("2026-12-20")).toBe("20/12");
  expect(diaMes(null)).toBe("");
  const agora = new Date(2026, 11, 28, 15);
  expect(diaDoEnvio(new Date(2026, 11, 28, 9).toISOString(), agora)).toBe("");
  expect(diaDoEnvio(new Date(2026, 11, 26, 9).toISOString(), agora)).toBe("26/12");
  expect(custoDeRepor(lista({ grupos: [{ id: "a", fornecedor: FORN, pedido: null, itens: [P, FIO] }, { id: "b", fornecedor: FORN, pedido: {} as any, itens: [LACO] }] }), { p1: 10, p3: 2, p2: 99 })).toBe(460);
});

test("o e-mail leva o texto; o grande abre vazio para colar", () => {
  expect(enderecoDoEmail("vendas@exemplo.com", "Pedido", "a\nb")).toBe("mailto:vendas@exemplo.com?subject=Pedido&body=a%0D%0Ab");
  expect(enderecoDoEmail(null, "Pedido", "x".repeat(3000))).toBe("mailto:?subject=Pedido");
});

test("cada modelo junto, cada cor junta, tamanhos na ordem da grade", () => {
  const i = (product_id: string, variacao: string | null) => ({ ...P, product_id, variacao, chave: product_id + "|" + variacao });
  const itens = [i("body", "Azul · P"), i("mochila", null), i("body", "Rosa · M"), i("body", "Azul · RN"), i("body", "Rosa · P"), i("conj", "10"), i("conj", "2")];
  const l = lista({ grupos: [{ id: "fornecedor:f1", fornecedor: FORN, pedido: null, itens }] });
  const ordem = ["body|Azul · RN", "body|Azul · P", "body|Rosa · P", "body|Rosa · M", "mochila|null", "conj|2", "conj|10"];
  expect(cartoesDaLista(l, LOJA)[0].itens.map((x) => x.chave)).toEqual(ordem);
  expect(cartoesDaLista(l, null).flatMap((c) => c.itens.map((x) => x.chave))).toEqual(ordem);
});

describe("link do aviso", () => {
  test("abre com o aviso, e só com repor=1", () => {
    expect(lerLinkDoRepor({ repor: "1", aviso: "81273" })).toEqual({ aviso: "81273" });
    expect(lerLinkDoRepor({ repor: ["1"], aviso: ["81273"] })).toEqual({ aviso: "81273" });
    expect(lerLinkDoRepor({ repor: "1" })).toEqual({ aviso: null });
    expect(lerLinkDoRepor({ repor: "1", aviso: "undefined" })).toEqual({ aviso: null });
    expect(lerLinkDoRepor({ repor: "undefined", aviso: "81273" })).toBeNull();
    expect(lerLinkDoRepor({ aviso: "81273" })).toBeNull();
    expect(lerLinkDoRepor({ repor: "1", aviso: "a/b?c" })).toEqual({ aviso: null });
  });
  test("o endereço fica limpo e o resto continua", () => {
    expect(enderecoSemRepor("/estoque", "?repor=1&aviso=81273")).toBe("/estoque");
    expect(enderecoSemRepor("/estoque", "?aba=etiquetas&repor=1&aviso=2", "#x")).toBe("/estoque?aba=etiquetas#x");
  });
});
