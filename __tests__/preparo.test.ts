// ============================================================
// Bar e cozinha (Adegas e Bares, fase 2, 17/12/2026) — as contas puras.
//
// O que estes testes seguram (mockup, tela 3 e estados das telas 1 e 2):
//  1. Os cartões vão para Bar · N, Cozinha · N e "Para o garçom levar";
//     entregue fica fora; N conta só os novos; o mais antigo primeiro.
//  2. Atraso: novo há MAIS de 10 min no bar / 20 na cozinha (ou o servidor
//     já disse); pronto nunca está atrasado. Minutos pelo relógio do servidor.
//  3. O Salão: estado da rodada e o selo da mesa.
//  4. A observação do item e a rodada do garçom levando `obs`.
//  (18/12/2026: a impressão por setor saiu desta fase.)
// ============================================================
import {
  quadroDoPreparo, cartaoAtrasado, minutosDoCartao, desvioDoRelogio, atrasoDaResposta, comMarca,
  rotuloDoCartao, textoDoItem, linhaDoPronto,
  estadoDaRodada, textoDoEstadoDaRodada, estadoDaMesa, obsDoItem, relogio, tempoDoCartao,
  lerPreferencias, gravarPreferencias, ATRASO_PADRAO, type Cartao,
} from "@/utils/preparo";
import { itensDaRodada } from "@/utils/salao";

const AGORA = Date.parse("2026-12-19T00:12:00Z"); // 21:12 em São Paulo

function cartao(p: Partial<Cartao>): Cartao {
  return {
    chave: "k", comanda_id: "c1", comanda_number: 14, comanda_name: null, mesa: { numero: 7 }, rodada: 1,
    setor: "bar", status: "novo", desde: "2026-12-19T00:05:00Z", minutos: 7, atrasado: false, impresso: false,
    itens: [{ item_id: "i1", nome: "Caipirinha", quantidade: 2, obs: "1 sem açúcar", pronto: false }],
    ...p,
  };
}

describe("quadroDoPreparo", () => {
  const cartoes: Cartao[] = [
    cartao({ chave: "b-novo", setor: "bar", desde: "2026-12-19T00:05:00Z" }),
    cartao({ chave: "b-velho", setor: "bar", desde: "2026-12-19T00:01:00Z" }),
    cartao({ chave: "c-atrasado", setor: "cozinha", desde: "2026-12-18T23:50:00Z", mesa: { numero: 10 } }),
    cartao({ chave: "c-pronto", setor: "cozinha", status: "pronto", mesa: { numero: 8 }, desde: "2026-12-19T00:10:00Z" }),
    cartao({ chave: "b-entregue", setor: "bar", status: "entregue" }),
  ];

  it("separa por coluna, conta só os novos e põe o mais antigo primeiro", () => {
    const q = quadroDoPreparo(cartoes, "todos", AGORA, ATRASO_PADRAO);
    expect(q.bar.map((c) => c.chave)).toEqual(["b-velho", "b-novo"]);
    expect(q.cozinha.map((c) => c.chave)).toEqual(["c-atrasado"]);
    expect(q.levar.map((c) => c.chave)).toEqual(["c-pronto"]);
    expect(q.contagem).toEqual({ bar: 2, cozinha: 1 });
    expect(q.bar[0].min).toBe(11);
    expect(q.cozinha[0].min).toBe(22);
    expect(q.cozinha[0].atrasadoAgora).toBe(true);
    expect(q.bar[0].atrasadoAgora).toBe(true); // 11 > 10 no bar
    expect(q.bar[1].atrasadoAgora).toBe(false);
  });

  it("o filtro deixa só um setor, inclusive no 'Para o garçom levar'", () => {
    const q = quadroDoPreparo(cartoes, "bar", AGORA, ATRASO_PADRAO);
    expect(q.cozinha).toEqual([]);
    expect(q.levar).toEqual([]);
    expect(q.contagem).toEqual({ bar: 2, cozinha: 0 });
  });

  it("sem cartões não quebra", () => {
    expect(quadroDoPreparo(undefined, "todos", AGORA, ATRASO_PADRAO).contagem).toEqual({ bar: 0, cozinha: 0 });
  });
});

describe("atraso e minutos", () => {
  it("mais de 10 min no bar, mais de 20 na cozinha; exatamente no limite ainda não", () => {
    expect(cartaoAtrasado({ status: "novo", setor: "bar" }, 10, ATRASO_PADRAO)).toBe(false);
    expect(cartaoAtrasado({ status: "novo", setor: "bar" }, 11, ATRASO_PADRAO)).toBe(true);
    expect(cartaoAtrasado({ status: "novo", setor: "cozinha" }, 20, ATRASO_PADRAO)).toBe(false);
    expect(cartaoAtrasado({ status: "novo", setor: "cozinha" }, 21, ATRASO_PADRAO)).toBe(true);
  });
  it("o servidor já disse atrasado; pronto nunca está atrasado", () => {
    expect(cartaoAtrasado({ status: "novo", setor: "cozinha", atrasado: true }, 2, ATRASO_PADRAO)).toBe(true);
    expect(cartaoAtrasado({ status: "pronto", setor: "bar", atrasado: true }, 40, ATRASO_PADRAO)).toBe(false);
  });
  it("os limites da resposta valem; faltando, os do contrato", () => {
    expect(atrasoDaResposta({ cartoes: [], atraso_min: { bar: 5 } })).toEqual({ bar: 5, cozinha: 20 });
    expect(atrasoDaResposta(null)).toEqual({ bar: 10, cozinha: 20 });
  });
  it("minutos no relógio do servidor; data ruim usa os minutos da resposta", () => {
    const desvio = desvioDoRelogio("2026-12-19T00:12:00Z", AGORA - 120000); // aparelho 2 min atrasado
    expect(desvio).toBe(120000);
    expect(minutosDoCartao({ desde: "2026-12-19T00:05:00Z" }, AGORA - 120000 + desvio)).toBe(7);
    expect(minutosDoCartao({ desde: "lixo", minutos: 4 }, AGORA)).toBe(4);
    expect(minutosDoCartao({ desde: "2026-12-19T00:20:00Z" }, AGORA)).toBe(0);
    expect(desvioDoRelogio(null, AGORA)).toBe(0);
  });
});

describe("textos do cartão", () => {
  it("mesa ou balcão, item, tempo, linha do pronto e relógio", () => {
    expect(rotuloDoCartao({ mesa: { numero: 7 }, comanda_number: 3 })).toBe("Mesa 07");
    expect(rotuloDoCartao({ mesa: null, comanda_number: 14 })).toBe("Balcão 14");
    expect(textoDoItem({ quantidade: 2, nome: "Caipirinha" })).toBe("2× Caipirinha");
    expect(textoDoItem({ quantidade: 0.5, nome: "Porção" })).toBe("0,5× Porção");
    expect(tempoDoCartao(7)).toBe("7 min");
    expect(tempoDoCartao(72)).toBe("1h12");
    expect(linhaDoPronto({ setor: "cozinha" }, 2)).toBe("Cozinha · há 2 min");
    expect(linhaDoPronto({ setor: "bar" }, 0)).toBe("Bar · agora");
    expect(relogio(AGORA)).toBe("21:12");
  });
});

describe("comMarca (otimista)", () => {
  const r = { cartoes: [cartao({ chave: "a" }), cartao({ chave: "b" })], agora: null };
  it("pronto marca os itens; entregue; desfazer volta para novo", () => {
    const p = comMarca(r, "a", "pronto")!;
    expect(p.cartoes[0].status).toBe("pronto");
    expect(p.cartoes[0].itens[0].pronto).toBe(true);
    expect(p.cartoes[1].status).toBe("novo");
    expect(comMarca(p, "a", "entregue")!.cartoes[0].status).toBe("entregue");
    const d = comMarca(p, "a", "desfazer")!;
    expect(d.cartoes[0].status).toBe("novo");
    expect(d.cartoes[0].itens[0].pronto).toBe(false);
    expect(comMarca(undefined, "a", "pronto")).toBeUndefined();
  });
  it("desfazer o cartão não apaga a entrega do item que já tinha ido sozinho", () => {
    const ido = cartao({ chave: "a" });
    ido.itens = [{ ...ido.itens[0], item_id: "x", pronto: true, entregue: true }, { ...ido.itens[0], item_id: "y", pronto: true }];
    const d = comMarca({ cartoes: [ido], agora: null }, "a", "desfazer")!.cartoes[0];
    expect(d.status).toBe("novo");
    expect(d.itens.map((i) => [i.pronto, !!i.entregue])).toEqual([[true, true], [false, false]]);
  });
});

describe("o Salão", () => {
  it("estado da rodada pelos itens de bar e cozinha", () => {
    expect(estadoDaRodada([{ preparo: null }, {}])).toBeNull();
    expect(estadoDaRodada([{ preparo: { setor: "bar", status: "novo" } }, { preparo: { setor: "cozinha", status: "pronto" } }])).toBe("preparando");
    expect(estadoDaRodada([{ preparo: { setor: "bar", status: "pronto" } }, { preparo: { setor: "cozinha", status: "entregue" } }])).toBe("pronto");
    expect(estadoDaRodada([{ preparo: { setor: "bar", status: "entregue" } }, { preparo: null }])).toBe("entregue");
    expect(textoDoEstadoDaRodada("preparando")).toBe("Preparando");
    expect(textoDoEstadoDaRodada("pronto")).toBe("Pronto");
    expect(textoDoEstadoDaRodada("entregue")).toBe("Entregue");
  });
  it("selo da mesa: pronto para levar antes de atrasado", () => {
    expect(estadoDaMesa({ pronto_para_levar: true, atrasado: "cozinha" })).toEqual({ tipo: "pronto", texto: "Pronto para levar" });
    expect(estadoDaMesa({ atrasado: "cozinha" })).toEqual({ tipo: "atrasado", texto: "Atrasado na cozinha" });
    expect(estadoDaMesa({ atrasado: "bar" })).toEqual({ tipo: "atrasado", texto: "Atrasado no bar" });
    expect(estadoDaMesa({})).toBeNull();
    expect(estadoDaMesa(null)).toBeNull();
  });
});

describe("observação do item", () => {
  it("apara, colapsa espaços e corta em 80", () => {
    expect(obsDoItem("  1   sem   açúcar ")).toBe("1 sem açúcar");
    expect(obsDoItem(null)).toBe("");
    expect(obsDoItem("x".repeat(100))).toHaveLength(80);
  });
  it("a rodada do garçom leva obs só quando preenchida", () => {
    const produtos = [{ id: "p1", name: "Caipirinha", price: 22 }, { id: "p2", name: "Chope", price: 11 }];
    const itens = itensDaRodada({ p1: 2, p2: 1 }, produtos, { p1: " 1 sem açúcar ", p2: "  " });
    expect(itens.find((i) => i.name === "Caipirinha")!.obs).toBe("1 sem açúcar");
    expect("obs" in itens.find((i) => i.name === "Chope")!).toBe(false);
    expect(itensDaRodada({ p1: 1 }, produtos).every((i) => !("obs" in i))).toBe(true);
  });
});

describe("preferências do aparelho", () => {
  it("lembra o filtro por loja; sem nada, o padrão", () => {
    // jsdom: o localStorage de verdade da janela de teste.
    window.localStorage.clear();
    expect(lerPreferencias("loja-1")).toEqual({ filtro: "todos" });
    gravarPreferencias("loja-1", { filtro: "bar" });
    expect(lerPreferencias("loja-1")).toEqual({ filtro: "bar" });
    // Aparelho que guardou a impressão antes da revisão: ela é ignorada.
    window.localStorage.setItem("aura_bar_cozinha:loja-3", JSON.stringify({ filtro: "cozinha", imprimir: { bar: true, cozinha: true } }));
    expect(lerPreferencias("loja-3")).toEqual({ filtro: "cozinha" });
    expect(lerPreferencias("loja-2").filtro).toBe("todos");
    window.localStorage.clear();
  });
});


// 18/12/2026: cartão cancelado e item cancelado.
describe("item cancelado (18/12)", () => {
  const { quadroDoPreparo, itemCancelado, TEXTO_CANCELADO } = require("@/utils/preparo");
  const base = { comanda_id: "c", comanda_number: 1, rodada: 1, desde: "2026-12-19T00:05:00Z", itens: [] };
  it("o cartão cancelado fica na coluna do setor, sem contar, nunca atrasado", () => {
    const q = quadroDoPreparo([
      { ...base, chave: "a", setor: "bar", status: "novo" },
      { ...base, chave: "b", setor: "bar", status: "cancelado", atrasado: true },
      { ...base, chave: "c", setor: "cozinha", status: "cancelado" },
    ], "todos", Date.parse("2026-12-19T01:00:00Z"), { bar: 10, cozinha: 20 });
    expect(q.bar.map((c: any) => c.chave).sort()).toEqual(["a", "b"]);
    expect(q.cozinha.map((c: any) => c.chave)).toEqual(["c"]);
    expect(q.contagem).toEqual({ bar: 1, cozinha: 0 });
    expect(q.bar.find((c: any) => c.chave === "b").atrasadoAgora).toBe(false);
    expect(q.levar).toEqual([]);
  });
  it("itemCancelado só com cancelado: true (backend antigo = ativo)", () => {
    expect(itemCancelado({ cancelado: true })).toBe(true);
    expect(itemCancelado({})).toBe(false);
    expect(itemCancelado(null)).toBe(false);
    expect(TEXTO_CANCELADO).toBe("Cancelado");
  });
});
