// ============================================================
// Bar e cozinha (Adegas e Bares, fase 2, 17/12/2026) — as contas puras.
//
// O que estes testes seguram (mockup, tela 3 e estados das telas 1 e 2):
//  1. Os cartões vão para Bar · N, Cozinha · N e "Para o garçom levar";
//     entregue fica fora; N conta só os novos; o mais antigo primeiro.
//  2. Atraso: novo há MAIS de 10 min no bar / 20 na cozinha (ou o servidor
//     já disse); pronto nunca está atrasado. Minutos pelo relógio do servidor.
//  3. Impressão: só os novos, não impressos, dos setores ligados e ainda
//     não pedidos; só o que o servidor devolveu como marcado vai ao papel.
//  4. O papel: setor, mesa/balcão, comanda e rodada, itens e observação.
//  5. O Salão: estado da rodada e o selo da mesa.
//  6. A observação do item e a rodada do garçom levando `obs`.
// ============================================================
import {
  quadroDoPreparo, cartaoAtrasado, minutosDoCartao, desvioDoRelogio, atrasoDaResposta, comMarca,
  chavesParaImprimir, chavesMarcadas, htmlDoPreparo, rotuloDoCartao, textoDoItem, linhaDoPronto,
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
});

describe("impressão por setor", () => {
  const cartoes = [
    cartao({ chave: "b1", setor: "bar" }),
    cartao({ chave: "b2", setor: "bar", impresso: true }),
    cartao({ chave: "b3", setor: "bar", status: "pronto" }),
    cartao({ chave: "c1", setor: "cozinha" }),
  ];
  it("só novos, não impressos, dos setores ligados, ainda não pedidos", () => {
    expect(chavesParaImprimir(cartoes, { bar: true, cozinha: false }, new Set())).toEqual(["b1"]);
    expect(chavesParaImprimir(cartoes, { bar: true, cozinha: true }, new Set(["b1"]))).toEqual(["c1"]);
    expect(chavesParaImprimir(cartoes, { bar: false, cozinha: false }, new Set())).toEqual([]);
  });
  it("só o que o servidor marcou e foi pedido", () => {
    expect(chavesMarcadas({ chaves: ["c1", "x", "c1"] }, ["b1", "c1"])).toEqual(["c1"]);
    expect(chavesMarcadas(["b1"], ["b1"])).toEqual(["b1"]);
    expect(chavesMarcadas({}, ["b1"])).toEqual([]);
    expect(chavesMarcadas(null, ["b1"])).toEqual([]);
  });
});

describe("htmlDoPreparo (o papel)", () => {
  it("setor, mesa, comanda e rodada, itens com observação, molde de 80 mm", () => {
    const html = htmlDoPreparo({ cartao: cartao({ setor: "cozinha", rodada: 2, comanda_name: "João <3>" }), loja: "Adega de Teste" });
    expect(html).toContain("<h1>COZINHA</h1>");
    expect(html).toContain("MESA 07");
    expect(html).toContain("Comanda 14 · João &lt;3&gt; · Rodada 2");
    expect(html).toContain("Pedido às 18/12, 21:05");
    expect(html).toContain("2x Caipirinha");
    expect(html).toContain("&gt; 1 sem açúcar");
    expect(html).toContain("size:80mm auto");
    expect(html).toContain("window.print()");
    expect(html).toContain("Adega de Teste");
  });
  it("balcão e item sem observação", () => {
    const html = htmlDoPreparo({ cartao: cartao({ mesa: null, itens: [{ item_id: "x", nome: "Chope", quantidade: 1 }] }), loja: "" });
    expect(html).toContain("BALCÃO 14");
    expect(html).not.toContain("&gt; ");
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
  it("lembra filtro e impressão por loja; sem nada, o padrão", () => {
    const mem: Record<string, string> = {};
    (global as any).window = { localStorage: { getItem: (k: string) => mem[k] ?? null, setItem: (k: string, v: string) => { mem[k] = v; } } };
    expect(lerPreferencias("loja-1")).toEqual({ filtro: "todos", imprimir: { bar: false, cozinha: false } });
    gravarPreferencias("loja-1", { filtro: "bar", imprimir: { bar: true, cozinha: false } });
    expect(lerPreferencias("loja-1")).toEqual({ filtro: "bar", imprimir: { bar: true, cozinha: false } });
    expect(lerPreferencias("loja-2").filtro).toBe("todos");
    delete (global as any).window;
  });
});
