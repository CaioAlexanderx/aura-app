// ============================================================
// Salão (Adegas e Bares, fase 1, 16/12/2026) — as contas puras.
//
// O que estes testes seguram (mockup: telas 1, 2 e 4; contrato fase1-contrato.md):
//  1. A conta da mesa: consumo, 10% SÓ sobre o consumo (nunca sobre o
//     couvert), couvert, total e por pessoa — os números da tela 2.
//  2. Tirar o 10% tira só o 10%.
//  3. O couvert vira uma linha sem produto no carrinho, igual à taxa, e não
//     entra na base dos 10%; cobrando só uma parte, o couvert não vai.
//  4. O resumo do salão: ocupadas X de Y, pessoas, couvert, cartões.
//  5. As rodadas agrupadas e na ordem, com a hora.
//  6. A rodada em montagem vira os itens do lançamento, com total e unidades.
//  7. Número livre, formatos e o aviso de estoque depois da venda.
//  8. Revisão de 16/12: couvert pago (`couvert.pago`) não entra em total,
//     divisão, carrinho nem indicador; "Alguns itens" com tudo marcado é a
//     comanda inteira; o preço da rodada segue o De/Por do Caixa.
// ============================================================
import {
  contaDaComanda, resumoDoSalao, rodadasDaComanda, mudarNaRodada, itensDaRodada, resumoDaRodada,
  proximoNumeroLivre, numerosAbertos, reaisCurto, numeroDaMesa, tempoNaMesa, rotuloDoBalcao, textoDoCouvert,
  avisoDeEstoque, filtrarProdutosDaRodada, numeroDeMesaDigitado, horaCurta, produtosDaRodada, abasComSalao, type DadosDoSalao,
} from "@/utils/salao";
import {
  linhasParaOCarrinho, comandaSoComOsItens, valorDoCouvert, nomeDaLinhaDoCouvert, htmlDoConsumo, couvertPago,
  selecaoEhAComandaToda, type Comanda,
} from "@/utils/comanda";

const LONG = "11111111-1111-4111-8111-111111111111";
const AGUA = "22222222-2222-4222-8222-222222222222";

// A mesa 07 do mockup: 198 de consumo, 4 pessoas, couvert 4 × R$ 15.
const MESA7: Comanda = {
  id: "c7", number: 14, status: "open", opened_at: "2026-12-18T23:00:00Z", items_count: 4, subtotal: 198,
  pessoas: 4, mesa: { id: "m7", numero: 7 },
  couvert: { unit: 15, pessoas: 4, total: 60, motivo: null },
  items: [
    { id: "i1", product_id: LONG, variant_id: null, name: "Balde com 5 long necks", unit: null, quantity: 1, unit_price: 54, total: 54, rodada: 1, created_at: "2026-12-18T23:14:00Z" },
    { id: "i2", product_id: null, variant_id: null, name: "Frango a passarinho", unit: null, quantity: 1, unit_price: 42, total: 42, rodada: 1, created_at: "2026-12-18T23:14:30Z" },
    { id: "i3", product_id: null, variant_id: null, name: "Caipirinha", unit: null, quantity: 2, unit_price: 22, total: 44, rodada: 2, created_at: "2026-12-19T00:05:00Z" },
    { id: "i4", product_id: null, variant_id: null, name: "Tábua de frios", unit: null, quantity: 1, unit_price: 58, total: 58, rodada: 2, created_at: "2026-12-19T00:06:00Z" },
  ],
};

test("1. a conta da mesa 07 do mockup: 198 + 19,80 + 60 = 277,80, 69,45 por pessoa", () => {
  expect(contaDaComanda(MESA7, true)).toEqual({ consumo: 198, servico: 19.8, couvert: 60, total: 277.8, pessoas: 4, porPessoa: 69.45 });
});

test("1b. o 10% nunca sai do couvert", () => {
  const soCouvert = contaDaComanda({ subtotal: 0, pessoas: 2, couvert: { unit: 20, pessoas: 2 } }, true);
  expect(soCouvert.servico).toBe(0);
  expect(soCouvert.total).toBe(40);
});

test("2. tirar o 10% tira só o 10%", () => {
  const c = contaDaComanda(MESA7, false);
  expect(c.servico).toBe(0);
  expect(c.total).toBe(258);
  expect(c.porPessoa).toBe(64.5);
});

test("2b. sem pessoas na comanda vale a do couvert; sem nenhuma, não há por pessoa", () => {
  expect(contaDaComanda({ subtotal: 100, pessoas: null, couvert: { unit: 10, pessoas: 2 } }, false).porPessoa).toBe(60);
  expect(contaDaComanda({ subtotal: 100, pessoas: null, couvert: null }, true).porPessoa).toBeNull();
});

test("3. o couvert entra no carrinho como linha sem produto, depois da taxa (que é só do consumo)", () => {
  const linhas = linhasParaOCarrinho(MESA7, 10);
  expect(linhas.slice(-2)).toEqual([
    { key: "comanda-taxa-c7", name: "Taxa de serviço (10%)", price: 19.8, qty: 1 },
    { key: "comanda-couvert-c7", name: "Couvert artístico (4 × R$ 15,00)", price: 60, qty: 1 },
  ]);
  expect(nomeDaLinhaDoCouvert({ unit: 15, pessoas: 4 })).toBe("Couvert artístico (4 × R$ 15,00)");
  // sem couvert: nada a mais (a comanda de antes continua igual)
  const semCouvert = linhasParaOCarrinho({ ...MESA7, couvert: null }, 0);
  expect(semCouvert.some((l) => l.key.startsWith("comanda-couvert"))).toBe(false);
});

test("3b. cobrando só uma parte, o couvert fica para a cobrança do resto", () => {
  const parte = comandaSoComOsItens(MESA7, { i3: 2 });
  expect(parte.couvert).toBeNull();
  expect(linhasParaOCarrinho(parte, 10).map((l) => l.name)).toEqual(["Caipirinha", "Taxa de serviço (10%)"]);
});

test("3c. valor do couvert: o total do servidor manda; sem ele, valor × pessoas", () => {
  expect(valorDoCouvert({ unit: 15, pessoas: 4, total: 45 })).toBe(45); // ajustado no servidor
  expect(valorDoCouvert({ unit: 12.5, pessoas: 3 })).toBe(37.5);
  expect(valorDoCouvert({ unit: 0, pessoas: 3 })).toBe(0);
  expect(valorDoCouvert(null)).toBe(0);
});

test("3d. a conta impressa traz a mesa, o couvert e o total com ele", () => {
  const html = htmlDoConsumo({ comanda: MESA7, loja: "Adega de Teste", taxaPct: 10, agora: new Date("2026-12-19T01:00:00Z") });
  expect(html).toContain("MESA 07");
  expect(html).toContain("Couvert artístico (4 × R$ 15,00)");
  expect(html).toContain("R$ 277,80");
});

const AGORA = Date.parse("2026-12-19T00:12:00Z");
const SALAO: DadosDoSalao = {
  mesas: [
    { id: "m2", numero: 2, lugares: 2, comandas: [] },
    { id: "m1", numero: 1, lugares: 4, pessoas: 4, total: 164, aberta_desde: "2026-12-18T23:24:00Z",
      comandas: [{ id: "a", number: 3, pessoas: 4, subtotal: 164, items_count: 5, opened_at: "2026-12-18T23:24:00Z", couvert_total: 60 }] },
    { id: "m7", numero: 7, lugares: 6, comandas: [
      { id: "b", number: 14, pessoas: 2, subtotal: 100, items_count: 3, opened_at: "2026-12-18T23:00:00Z", couvert_total: 30 },
      { id: "c", number: 15, pessoas: 2, subtotal: 78.5, items_count: 2, opened_at: "2026-12-18T23:30:00Z", couvert_total: null },
    ] },
    { id: "m4", numero: 4, comandas: [] },
  ],
  balcao: [{ id: "d", number: 22, name: "João", subtotal: 32, items_count: 2, opened_at: "2026-12-19T00:00:00Z" }],
};

test("4. o resumo do salão: ocupadas X de Y, pessoas, couvert e os cartões em ordem", () => {
  const r = resumoDoSalao(SALAO, AGORA);
  expect([r.ocupadas, r.totalDeMesas, r.pessoas, r.couvert]).toEqual([2, 4, 8, 90]);
  expect(r.cartoes.map((c) => [c.mesa.numero, c.ocupada, c.linha, c.total])).toEqual([
    // com os 10% de cada comanda (qa-ad-10), sem 10% sobre o couvert
    [1, true, "4 pessoas · 48 min", 180.4],
    [2, false, "Livre · 2 lugares", 0],
    [4, false, "Livre", 0],
    [7, true, "4 pessoas · 1h12 · 2 comandas", 226.35],
  ]);
  expect(r.balcao.map(rotuloDoBalcao)).toEqual(["Nº 22 · João · R$ 32"]);
  // O couvert entra (sem 10%); o já pago, não.
  const balcao = { number: 5, name: null, subtotal: 29.8, couvert_total: 15 };
  expect(rotuloDoBalcao(balcao)).toBe("Nº 5 · R$ 44,80");
  expect(rotuloDoBalcao({ ...balcao, couvert_pago: true })).toBe("Nº 5 · R$ 29,80");
  expect(rotuloDoBalcao({ ...balcao, couvert: { pago: true } })).toBe("Nº 5 · R$ 29,80");
  expect(resumoDoSalao(null, AGORA)).toMatchObject({ ocupadas: 0, totalDeMesas: 0, cartoes: [], balcao: [] });
});

test("4c. barra de baixo do celular: Salão no lugar do Financeiro só na frente adega e com o item no menu (qa-ad-09)", () => {
  const abas = [{ r: "/" }, { r: "/pdv" }, { r: "/financeiro" }, { r: "/estoque" }];
  const rotas = (seg: string | null, noMenu: boolean) => abasComSalao(abas, { r: "/salao" }, seg, noMenu).map((a) => a.r);
  expect(rotas("adega", true)).toEqual(["/", "/pdv", "/salao", "/estoque"]);
  expect(rotas("adega", false)).toEqual(["/", "/pdv", "/financeiro", "/estoque"]);
  expect(rotas("varejo", true)).toEqual(["/", "/pdv", "/financeiro", "/estoque"]);
  expect(rotas(null, true)).toEqual(["/", "/pdv", "/financeiro", "/estoque"]);
});

test("4b. formatos da tela 1", () => {
  expect(reaisCurto(164)).toBe("R$ 164");
  expect(reaisCurto(1230)).toBe("R$ 1.230");
  expect(reaisCurto(178.5)).toBe("R$ 178,50");
  expect(numeroDaMesa(7)).toBe("07");
  expect(numeroDaMesa(112)).toBe("112");
  expect([tempoNaMesa(9), tempoNaMesa(72), tempoNaMesa(120), tempoNaMesa(null)]).toEqual(["9 min", "1h12", "2h", ""]);
  expect(textoDoCouvert({ unit: 15, pessoas: 4 })).toBe("4 × R$ 15");
});

test("5. as rodadas em ordem, com a hora do primeiro lançamento; as sem rodada vêm antes", () => {
  const rs = rodadasDaComanda([
    ...MESA7.items.slice(2),
    { id: "x", product_id: null, variant_id: null, name: "Água", unit: null, quantity: 1, unit_price: 5, total: 5, rodada: null },
    ...MESA7.items.slice(0, 2),
  ]);
  expect(rs.map((r) => [r.rodada, r.hora, r.itens.map((i) => i.id)])).toEqual([
    [null, "", ["x"]],
    [1, "20h14", ["i1", "i2"]],
    [2, "21h05", ["i3", "i4"]],
  ]);
  expect(horaCurta("lixo")).toBe("");
});

test("6. a rodada em montagem: soma, tira, vira os itens do lançamento", () => {
  const produtos = [
    { id: LONG, name: "Long neck", price: 12 },
    { id: AGUA, name: "Água", price: 5, unit: "un" },
    { id: "avulso", name: "Sem cadastro", price: 3 },
  ];
  let r = {};
  for (let i = 0; i < 5; i++) r = mudarNaRodada(r, LONG, 1);
  r = mudarNaRodada(r, LONG, -1);
  r = mudarNaRodada(r, AGUA, 1);
  r = mudarNaRodada(r, "avulso", 1);
  r = mudarNaRodada(r, "avulso", -1);
  expect(r).toEqual({ [LONG]: 4, [AGUA]: 1 });
  expect(resumoDaRodada(r, produtos)).toEqual({ unidades: 5, total: 53 }); // "5 itens · R$ 53,00"
  expect(itensDaRodada(r, produtos)).toEqual([
    { product_id: LONG, variant_id: null, name: "Long neck", unit: null, quantity: 4, unit_price: 12 },
    { product_id: AGUA, variant_id: null, name: "Água", unit: "un", quantity: 1, unit_price: 5 },
  ]);
  // produto que sumiu do catálogo não vai
  expect(itensDaRodada({ fantasma: 2 }, produtos)).toEqual([]);
  expect(filtrarProdutosDaRodada(produtos, "agua").map((p) => p.name)).toEqual(["Água"]);
});

test("7. número livre, mesa digitada e o aviso de estoque", () => {
  expect(numerosAbertos(SALAO).sort((a, b) => a - b)).toEqual([3, 14, 15, 22]);
  expect(proximoNumeroLivre([1, 2, 4])).toBe(3);
  expect(proximoNumeroLivre([])).toBe(1);
  expect([numeroDeMesaDigitado("07"), numeroDeMesaDigitado("0"), numeroDeMesaDigitado("1000"), numeroDeMesaDigitado("a")]).toEqual([7, null, null, null]);
  expect(avisoDeEstoque(undefined)).toBeNull();
  expect(avisoDeEstoque([])).toBeNull();
  expect(avisoDeEstoque([{ product_id: LONG, nome: "Long neck", faltou: 3 }]))
    .toBe("Venda feita. O estoque ficou negativo em Long neck (faltou 3).");
  expect(avisoDeEstoque([
    { nome: "A", faltou: 1 }, { nome: "B", faltou: 0.5 }, { nome: "C", faltou: 2 }, { nome: "D", faltou: 1 },
  ])).toBe("Venda feita. O estoque ficou negativo em A (faltou 1), B (faltou 0,5), C (faltou 2) e mais 1.");
});

test("8. couvert pago: fora do total, da divisão, do carrinho e da conta impressa", () => {
  const paga: Comanda = { ...MESA7, couvert: { unit: 15, pessoas: 4, total: 60, pago: true } };
  expect(couvertPago(paga.couvert)).toBe(true);
  expect(couvertPago(MESA7.couvert)).toBe(false);
  expect(valorDoCouvert(paga.couvert)).toBe(0);
  // 198 + 19,80, dividido pelas 4 pessoas da comanda
  expect(contaDaComanda(paga, true)).toEqual({ consumo: 198, servico: 19.8, couvert: 0, total: 217.8, pessoas: 4, porPessoa: 54.45 });
  const linhas = linhasParaOCarrinho(paga, 10);
  expect(linhas.map((l) => l.name)).not.toContain("Couvert artístico (4 × R$ 15,00)");
  expect(linhas.reduce((t, l) => t + l.price * l.qty, 0)).toBeCloseTo(217.8, 2);
  const html = htmlDoConsumo({ comanda: paga, loja: "Adega de Teste", taxaPct: 10, agora: new Date("2026-12-19T00:12:00Z") });
  expect(html).toContain("Couvert pago");
  expect(html).not.toContain("Couvert artístico");
  expect(html).toContain("R$ 217,80");
});

test("8b. o indicador de couvert do salão deixa de fora a comanda com couvert pago", () => {
  const dados: DadosDoSalao = {
    mesas: [{ id: "m1", numero: 1, comandas: [
      { id: "a", number: 3, pessoas: 2, subtotal: 50, items_count: 1, opened_at: "2026-12-18T23:24:00Z", couvert_total: 30 },
      { id: "b", number: 4, pessoas: 2, subtotal: 50, items_count: 1, opened_at: "2026-12-18T23:24:00Z", couvert_total: 30, couvert_pago: true },
      { id: "c", number: 5, pessoas: 2, subtotal: 50, items_count: 1, opened_at: "2026-12-18T23:24:00Z", couvert_total: 30, couvert: { pago: true } },
    ] }],
    balcao: [],
  };
  expect(resumoDoSalao(dados, AGORA).couvert).toBe(30);
});

test("8c. \"Alguns itens\" com tudo marcado é a comanda inteira; faltando um item ou uma unidade, é parte", () => {
  expect(selecaoEhAComandaToda(MESA7, { i1: 1, i2: 1, i3: 2, i4: 1 })).toBe(true);
  expect(selecaoEhAComandaToda(MESA7, { i1: 1, i2: 1, i3: 1, i4: 1 })).toBe(false);
  expect(selecaoEhAComandaToda(MESA7, { i1: 1, i2: 1, i3: 2 })).toBe(false);
  expect(selecaoEhAComandaToda(MESA7, {})).toBe(false);
});

test("8d. preço da rodada: o mesmo do Caixa (De/Por vale o Por; promoção estranha vale o normal)", () => {
  const ps = produtosDaRodada([
    { id: LONG, name: "Long neck", price: 12, emPromocao: true, precoEfetivo: 9.9 },
    { id: AGUA, name: "Água", price: 5, em_promocao: true, preco_efetivo: 6 },
    { id: "33333333-3333-4333-8333-333333333333", name: "Camiseta", price: 50, has_variants: true },
    { id: "44444444-4444-4444-8444-444444444444", name: "Gelo", price: "8.5", emPromocao: false, precoEfetivo: 4 },
  ]);
  expect(ps.map((p) => [p.name, p.price])).toEqual([["Água", 5], ["Gelo", 8.5], ["Long neck", 9.9]]);
  expect(itensDaRodada({ [LONG]: 2 }, ps)).toEqual([
    { product_id: LONG, variant_id: null, name: "Long neck", unit: null, quantity: 2, unit_price: 9.9 },
  ]);
});
