// "Quero essa" (31/12/2026): textos, vínculo com o carrinho, legenda e fila sem internet.
jest.mock("expo-secure-store", () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));
import { ateQuando, ateQuandoCurto, etiquetaDaOrigem, haQuanto, pecaDaReserva, prazoValido, primeiroNome, reservasNaTela, T, TEXTOS_DO_PRAZO } from "@/components/reservas/textos";
import { avisoDaReserva, reservasValidas, semReserva, soComPeca } from "@/utils/reservasNoCarrinho";
import { legendaDaPeca, linkDaReserva } from "@/utils/arte/legenda";
import { clienteDoTelefone } from "@/hooks/useReservaNoCaixa";
import { payloadDaVenda } from "@/lib/offline/vendaLocal";
import { motivoParaNaoIrPelaFila } from "@/lib/offline/vendaPelaFila";

const AGORA = Date.parse("2027-01-05T15:00:00Z"); // 12:00 em Brasília
const em = (min: number) => new Date(AGORA + min * 60_000).toISOString();
const r = (id: string, min: number) => ({ id, vence_em: em(min) }) as any;

test("nome curto, sem quebrar a tela com o que alguém digitou no formulário", () => {
  expect(primeiroNome("  Ana Paula Souza ")).toBe("Ana");
  expect(primeiroNome("x".repeat(80)).length).toBeLessThanOrEqual(18);
  expect(primeiroNome("")).toBe("Cliente");
});

test("a peça com o tamanho; variação de mais de uma palavra vai entre parênteses", () => {
  const produto = { id: "p", nome: "Vestido Midi Azul", foto: null };
  expect(pecaDaReserva({ produto, rotulo: "M" }, true)).toBe("Vestido Midi Azul\u00a0M");
  expect(pecaDaReserva({ produto, rotulo: "Azul · M" }, true)).toBe("Vestido Midi Azul (Azul · M)");
  expect(pecaDaReserva({ produto, rotulo: null }, true)).toBe("Vestido Midi Azul");
  expect(pecaDaReserva({ produto: { ...produto, nome: "" }, rotulo: null }, false)).toBe("Produto");
});

test("a origem só aparece quando é conhecida", () => {
  expect([etiquetaDaOrigem("status"), etiquetaDaOrigem("arte"), etiquetaDaOrigem("outra"), etiquetaDaOrigem(null)])
    .toEqual(["reserva pelo Status", "reserva pela arte", "reserva", "reserva"]);
});

test("há quanto tempo e até quando, no horário de Brasília", () => {
  expect([0, -1, -4, -60, -150, -1440, -3000].map((m) => haQuanto(em(m), AGORA)))
    .toEqual(["agora", "há 1 minuto", "há 4 minutos", "há 1 hora", "há 2 horas", "há 1 dia", "há 2 dias"]);
  expect(ateQuando(em(150), AGORA)).toBe("hoje, às 14:30");
  expect(ateQuando(em(24 * 60), AGORA)).toBe("amanhã, às 12:00");
  expect(ateQuando(em(3 * 24 * 60), AGORA)).toBe("08/01, às 12:00");
  // 22:30 em Brasília já é o dia seguinte em UTC.
  expect(ateQuando("2027-01-06T01:30:00Z", AGORA)).toBe("hoje, às 22:30");
  // Na linha do Caixa novo: mais curta, e a hora cheia sem os minutos.
  expect(ateQuandoCurto(em(150), AGORA)).toBe("hoje, 14h30"); expect(ateQuandoCurto(em(24 * 60), AGORA)).toBe("amanhã, 12h"); expect(ateQuandoCurto(em(21 * 60 + 5), AGORA)).toBe("amanhã, 9h05");
  expect(T.emLinha("Vestido M", "hoje, 14h30", true)).toBe("Vestido M: peça reservada até hoje, 14h30."); expect(T.emLinha("Vestido M", "amanhã, 14h", false)).toBe("Vestido M: produto reservado até amanhã, 14h.");
});

test("na tela: só as que valem, a que vence primeiro na frente, sem as do carrinho", () => {
  expect(reservasNaTela([r("c", 90), r("vencida", -1), r("a", 10), r("b", 30)], ["b"], AGORA).map((x) => x.id)).toEqual(["a", "c"]);
  expect(reservasNaTela(null, [], AGORA)).toEqual([]);
});

test("cada reserva precisa da unidade dela no carrinho", () => {
  const cart = [{ productId: "p1__m", qty: 1 }, { productId: "p2", qty: 2 }];
  const duas = { r1: "p2", r2: "p2" };
  expect(soComPeca(duas, cart)).toBe(duas); // nada mudou: a mesma referência
  expect(soComPeca({ r1: "p1__m", r2: "p1__m", r3: "fora" }, cart)).toEqual({ r1: "p1__m" });
  expect(semReserva({ r1: "a", r2: "b" }, "r1")).toEqual({ r2: "b" });
  expect(reservasValidas({ r1: "a", r2: 3, r3: "" })).toEqual({ r1: "a" });
  expect(reservasValidas(["a"])).toEqual({});
});

test("reserva_aviso: uma linha, sempre dizendo que a venda foi feita", () => {
  expect(avisoDaReserva(undefined)).toBeNull();
  for (const c of ["RESERVA_RESOLVIDA", "RESERVA_NAO_ENCONTRADA", "VENDA_SEM_A_PECA", "ERRO", "OUTRO"]) expect(avisoDaReserva(c)).toMatch(/^Venda feita\. [^\n]+$/);
});

test("prazo da loja: de 1 a 168 horas inteiras", () => {
  expect([0, 1, 168, 169, 1.5, NaN].map(prazoValido)).toEqual([false, true, true, false, false, false]);
});

test("nenhum texto promete envio nem fala no gênero de quem reservou", () => {
  const frases = [...Object.values(T), ...Object.values(TEXTOS_DO_PRAZO)].flatMap((v: any) => (typeof v === "function" ? [v("Ana", true), v("Ana", false), v(2, true)] : [v])).join(" ");
  expect(frases).not.toMatch(/enviad|enviamos|vamos avisar|ela |cliente a|obrigada/i);
});

test("telefone: acha o cadastro com ou sem 55; dois iguais, o do mesmo nome", () => {
  const clientes = [{ id: "1", name: "Bia Exemplo", phone: "(11) 90000-0000" }, { id: "2", name: "Ána Exemplo", phone: "5511900000000" }];
  expect(clienteDoTelefone(clientes, { nome: "ana paula", telefone: "5511900000000" })?.id).toBe("2");
  expect(clienteDoTelefone(clientes, { nome: "Caio", telefone: "5511900000000" })?.id).toBe("1");
  expect(clienteDoTelefone(clientes, { nome: "Ana", telefone: "5511911111111" })).toBeNull();
  expect(clienteDoTelefone([{ id: "3", name: "Sem número", phone: "" }], { nome: "Ana", telefone: "" })).toBeNull();
});

describe("legenda da arte", () => {
  const arte = { tipo: "produto", nome: "Vestido midi", selo: "Voltou", loja: { id: "L", nome: "Loja", contato: "loja.exemplo.com/a", link: "https://loja.exemplo.com/a" } } as any;
  const link = linkDaReserva("https://loja.exemplo.com/a/", "p 1");
  test("com a função ligada, o link da peça entra no lugar do endereço", () => {
    expect(link).toBe("https://loja.exemplo.com/a/quero/p%201?de=status");
    expect(legendaDaPeca(arte, link)).toBe(`Voltou: Vestido midi.\nPara reservar: ${link}`);
  });
  test("contato escrito à mão continua; sem reserva, tudo como era", () => {
    expect(legendaDaPeca({ ...arte, loja: { ...arte.loja, contato: "Rua Exemplo, 10", link: null } }, link)).toBe(`Voltou: Vestido midi.\nPara reservar: ${link}\nRua Exemplo, 10`);
    expect(legendaDaPeca(arte)).toBe("Voltou: Vestido midi.\nhttps://loja.exemplo.com/a");
    expect(legendaDaPeca(arte, null)).toBe(legendaDaPeca(arte));
  });
});

test("venda sem internet: a reserva não barra a fila e vai na operação só quando existe", () => {
  const corpo = { items: [{ product_id: "p", quantity: 1, unit_price: 10 }], payment_method: "pix" };
  expect(motivoParaNaoIrPelaFila({ ...corpo, reserva_id: "r1" } as any)).toBe(motivoParaNaoIrPelaFila(corpo as any));
  const venda = { itens: [], pagamentos: [] } as any;
  const conta = { linhas: [], pagamentos: [] } as any;
  expect(payloadDaVenda({ ...venda, reservaId: "r1" }, conta, "s")).toMatchObject({ reserva_id: "r1" });
  expect(payloadDaVenda(venda, conta, "s")).not.toHaveProperty("reserva_id");
});

describe("peça reservada pelo link", () => {
  const { avisoDoLink, camposDoLink, outrasDoLink, reservadoNoSelo, reservadoPeloLink } = require("@/utils/reservaPeloLink");
  test("lê os campos do servidor; sem eles, nada", () => {
    expect(camposDoLink({ id: "p" })).toEqual({});
    expect(camposDoLink({ link_reserved_qty: 0, link_reserved_by_variant: {} })).toEqual({ linkReservedQty: 0, linkReservedByVariant: {} });
    expect(camposDoLink({ link_reserved_qty: 3, link_reserved_by_variant: { a: 2, b: 0 } })).toEqual({ linkReservedQty: 3, linkReservedByVariant: { a: 2 } });
  });
  test("o selo soma pedido e link; o do pedido segue com a trava dele", () => {
    const p = { reservedQty: 2, linkReservedQty: 1, linkReservedByVariant: { a: 1 } };
    expect([reservadoNoSelo(p, true), reservadoNoSelo(p, false), reservadoNoSelo({}, true), reservadoNoSelo(null, true)]).toEqual([3, 1, 0, 0]);
    expect([reservadoPeloLink(p, "a"), reservadoPeloLink(p, "b")]).toEqual([1, 0]);
  });
  test("a vencida e a de outra variação não contam; a que acabou de chegar, sim", () => {
    const agora = Date.now(); const r = (id: string, min: number, v: string | null) => ({ id, nome: "Ana Exemplo", produto: { id: "p" }, variant_id: v, vence_em: new Date(agora + min * 60_000).toISOString() });
    const base = { produto: { id: "p", linkReservedQty: 0, linkReservedByVariant: {} }, variantId: "a", linha: "p__a", noCarrinho: {}, agora };
    expect(outrasDoLink({ ...base, lista: [r("1", -1, "a"), r("2", 9, "b")] })).toEqual({ total: 0, nome: null });
    expect(outrasDoLink({ ...base, lista: [r("3", 9, "a")] })).toEqual({ total: 1, nome: "Ana" });
  });
  test("os textos fora de moda e sem unidade no estoque", () => {
    expect(avisoDoLink({ total: 1, nome: "Ana" }, 1, false).quem).toBe("Ana reservou este produto pelo link.");
    expect(avisoDoLink({ total: 1, nome: null }, 1, false).quem).toBe("Este produto está reservado pelo link.");
    expect(avisoDoLink({ total: 3, nome: null }, 1, false).quem).toBe("3 pessoas reservaram este produto pelo link.");
    expect(avisoDoLink({ total: 1, nome: "Ana" }, 0, true).estoque).toBe("Não tem mais no estoque.");
  });
});
