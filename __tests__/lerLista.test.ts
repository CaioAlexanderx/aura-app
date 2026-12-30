// Leitor da lista colada do ChatGPT (1.6b, 30/12/2026). Peças inventadas.
import {
  escreverPeca, lerLista, lerNumeroDePreco, lerPrecoDoCampo, lerTamanhos, lerTamanhosDoCampo, tamanhosEmTexto, trocarItem, type PecaLida,
} from "@/utils/lerLista";

const peca = (linha: string): any => {
  const { itens } = lerLista(linha);
  expect(itens).toHaveLength(1);
  return itens[0];
};
/** "nome | tamanhos | cor | quantidade | preço" */
const curta = (p: PecaLida) => [p.nome, tamanhosEmTexto(p.tamanhos), p.cor ?? "", p.quantidade ?? "", p.preco ?? "null"].join(" | ");
const lidas = (texto: string) => lerLista(texto).itens.map((i) => (i.tipo === "peca" ? curta(i.peca) : i.tipo + (i.tipo === "duvida" ? ":" + i.motivo : "") + " " + i.texto));

describe("preço", () => {
  test.each([
    ["189,90", 189.9], ["189.90", 189.9], ["1.299,90", 1299.9], ["1,299.90", 1299.9], ["1 299,90", 1299.9], ["1.299", 1299], ["12.345,00", 12345], ["189", 189], ["189,9", 189.9], ["0,00", 0],
  ])("%s", (t, v) => expect(lerNumeroDePreco(t)).toBe(v));
  test.each(["", "R$ 189", "189,90 ou 199,90", "12-34", "1.2.3", "abc", "1,234,5"])("não é um número: %s", (t) => expect(lerNumeroDePreco(t)).toBeNull());
  test("campo: em branco é sem preço; o que não dá para ler nunca vira número", () => {
    for (const v of ["", " ", "-", "—", "sem preço", "Não informado", "n/a", "?", "em branco"]) expect(lerPrecoDoCampo(v)).toBeNull();
    expect(lerPrecoDoCampo("R$ 1.299,90")).toBe(1299.9);
    expect(lerPrecoDoCampo("0")).toBe(0);
    for (const v of ["a combinar", "189,90 ou 199", "18990x"]) expect(lerPrecoDoCampo(v)).toBeUndefined();
  });
});

describe("tamanhos", () => {
  test.each([
    ["P M G", "P M G"], ["P, M, G", "P M G"], ["P/M/G", "P M G"], ["p-m-g", "P M G"], ["P, M e G", "P M G"], ["P ao GG", "P M G GG"], ["(P M)", "P M"], ["36 38 40", "36 38 40"],
    ["35/36/37", "35 36 37"], ["35/36", "35/36"], ["36 ao 42", "36 ao 42"], ["Único", "Único"], ["tamanho único", "Único"], ["2 anos, 4 anos", "2 anos, 4 anos"], ["U", "U"],
    ["P (2) M (3) G (1)", "P (2) M (3) G (1)"], ["P: 2, M: 3", "P (2) M (3)"], ["2P 3M 1G", "P (2) M (3) G (1)"], ["P2 M3", "P (2) M (3)"], ["36 (1), 37 (2)", "36 (1) 37 (2)"], ["P=2; M=3", "P (2) M (3)"],
  ])("%s", (t, v) => expect(tamanhosEmTexto(lerTamanhos(t)!)).toBe(v));
  test.each(["azul", "42", "Vestido M", "189,90", ""])("não são tamanhos: %s", (t) => expect(lerTamanhos(t)).toBeNull());
  test("no campo, um número sozinho vale", () => {
    expect(lerTamanhosDoCampo("42")).toEqual([{ tamanho: "42", quantidade: null }]);
    expect(lerTamanhosDoCampo("")).toEqual([]);
  });
});

describe("uma peça por linha", () => {
  test("a lista do mockup", () => {
    expect(lidas("Vestido midi linho, P M G, 6 un., R$ 189,90\nBlusa canelada azul, M G, 4 un., sem preço\nRasteirinha caramelo, 35 36 37, 5 un., R$ 79,90\nSaia midi rosa, P M, 3 un., R$ 119,00")).toEqual([
      "Vestido midi linho | P M G |  | 6 | 189.9",
      "Blusa canelada azul | M G |  | 4 | null",
      "Rasteirinha caramelo | 35 36 37 |  | 5 | 79.9",
      "Saia midi rosa | P M |  | 3 | 119",
    ]);
  });
  test.each([
    ["Vestido midi - P M G - 189,90", "Vestido midi | P M G |  |  | 189.9"],
    ["Vestido midi – P, M, G – 189.90", "Vestido midi | P M G |  |  | 189.9"],
    ["Vestido midi — P/M/G — azul marinho — 6 — R$ 1.189,90", "Vestido midi | P M G | azul marinho | 6 | 1189.9"],
    ["- Vestido midi, tamanhos P, M e G, cor azul, 6 unidades, R$189", "Vestido midi | P M G | azul | 6 | 189"],
    ["1. **Vestido midi** – Tamanhos: P, M, G – Cor: azul – Quantidade: 6 – Preço: R$ 189,90", "Vestido midi | P M G | azul | 6 | 189.9"],
    ["12) Vestido midi | P M | preto e branco | 2 peças | 99,90", "Vestido midi | P M | preto e branco | 2 | 99.9"],
    ["• 👗 Vestido midi ✨ - P M - 💰 R$ 99,90", "Vestido midi | P M |  |  | 99.9"],
    ["Vestido midi P M G 189,90", "Vestido midi | P M G |  |  | 189.9"],
    ["Vestido midi (P, M, G) - R$ 189,90", "Vestido midi | P M G |  |  | 189.9"],
    ["Vestido midi: P M G, R$ 189,90", "Vestido midi | P M G |  |  | 189.9"],
    ["Vestido midi; P M G; azul; 6; 189,90", "Vestido midi | P M G | azul | 6 | 189.9"],
    ["Vestido midi,P M G,azul,6,189,90", "Vestido midi | P M G | azul | 6 | 189.9"],
    ["Vestido midi, P (2) M (3) G (1), R$ 189,90", "Vestido midi | P (2) M (3) G (1) |  |  | 189.9"],
    ["Caneca - 6 - 29,90", "Caneca |  |  | 6 | 29.9"],
    ["2x Caneca branca - R$ 29,90", "Caneca branca |  |  | 2 | 29.9"],
    ["Caneca - 29,90 reais", "Caneca |  |  |  | 29.9"],
    ["Brinde - R$ 0,00", "Brinde |  |  |  | 0"],
    ["Colar dourado", "Colar dourado |  |  |  | null"],
    ["Colar dourado - sem preço", "Colar dourado |  |  |  | null"],
    ["Colar dourado - R$ —", "Colar dourado |  |  |  | null"],
    ["Colar dourado - Preço: não informado", "Colar dourado |  |  |  | null"],
    ["Rasteirinha - 35, 36, 37 - 5 un. - R$ 79,90", "Rasteirinha | 35 36 37 |  | 5 | 79.9"],
    ["Rasteirinha - 35,36,37 - 79,90", "Rasteirinha | 35 36 37 |  |  | 79.9"],
    ["Calça jeans, tam. 42, R$ 159,90", "Calça jeans | 42 |  |  | 159.9"],
    ["Calça jeans - 42 - 2 un. - 159,90", "Calça jeans | 42 |  | 2 | 159.9"],
    ["Camiseta M", "Camiseta | M |  |  | null"],
    ["Conjunto infantil - 2 anos, 4 anos - 89,90", "Conjunto infantil | 2 anos, 4 anos |  |  | 89.9"],
    ["Vestido P ao GG - 199,90", "Vestido | P M G GG |  |  | 199.9"],
    ["Casaco - G - 1.299,90", "Casaco | G |  |  | 1299.9"],
  ])("%s", (t, v) => {
    const i = peca(t);
    expect({ tipo: i.tipo, motivo: i.motivo, peca: curta(i.peca) }).toEqual({ tipo: "peca", motivo: undefined, peca: v });
  });
});

describe("o que não dá para saber vira dúvida, nunca número inventado", () => {
  test.each([
    ["Vestido - P M G - 189", "preco_ou_quantidade"],
    ["Vestido - 6 - 189", "preco_ou_quantidade"],
    ["Calça jeans - 42 - 159,90", "tamanho_ou_quantidade"],
    ["Vestido - R$ 189,90 ou R$ 199,90", "dois_precos"],
    ["Vestido - 189,90 / 199,90", "dois_precos"],
    ["Vestido - de R$ 200,00 por R$ 150,00", "dois_precos"],
    ["Vestido - 3x de R$ 63,30", "dois_precos"],
    ["Vestido - P - 189,90 (?)", "preco"],
    ["Vestido - P - Preço: a combinar", "preco"],
    ["P M G - 189,90", "sem_nome"],
    ["R$ 189,90", "sem_nome"],
  ])("%s", (t, motivo) => {
    const i = peca(t);
    expect(i.tipo).toBe("duvida");
    expect(i.motivo).toBe(motivo);
    expect(i.peca.preco === null || t.includes("189,90") || t.includes("159,90")).toBe(true);
  });
  test("em dúvida sobre o preço, ele fica em branco", () => {
    for (const t of ["Vestido - P M G - 189", "Vestido - R$ 189,90 ou R$ 199,90", "Vestido - P - 189,90 (?)", "Vestido - 3x de R$ 63,30"]) {
      const i = peca(t);
      expect([t, i.peca.preco]).toEqual([t, null]);
    }
  });
});

describe("tabelas", () => {
  test("markdown, com régua, negrito e célula em branco", () => {
    expect(lidas([
      "| **Nome** | Tamanho | Cor | Quantidade | Preço |",
      "|:---|:---:|---|---:|---:|",
      "| Vestido midi | P, M, G | Azul | 6 | R$ 189,90 |",
      "| Blusa canelada | M G | — | 4 | |",
      "| Calça | 42 | Preta | 2 | 159 |",
      "| Casaco | P (1), M (2) | | 3 | 1.299,00 |",
    ].join("\n"))).toEqual([
      "Vestido midi | P M G | Azul | 6 | 189.9",
      "Blusa canelada | M G |  | 4 | null",
      "Calça | 42 | Preta | 2 | 159",
      "Casaco | P (1) M (2) |  | 3 | 1299",
    ]);
  });
  test("colada da tela do ChatGPT (tab)", () => {
    expect(lidas("Peça\tTam.\tQtd\tPreço (R$)\nVestido midi\tP M\t2\t189,90\nBlusa\tU\t\t"))
      .toEqual(["Vestido midi | P M |  | 2 | 189.9", "Blusa | U |  |  | null"]);
  });
  test("um tamanho por coluna", () => {
    expect(lidas("Produto | P | M | G | Preço\n--- | --- | --- | --- | ---\nVestido | 1 | 2 | | 189,90")).toEqual(["Vestido | P (1) M (2) |  |  | 189.9"]);
  });
  test("CSV com aspas, com ponto e vírgula e com o preço sem aspas", () => {
    expect(lidas('```csv\nnome,tamanho,cor,quantidade,preço\n"Vestido, longo","P, M",azul,6,"1.189,90"\nBlusa,M,,4,59.90\nSaia,P M,rosa,3,119,00\nCinto,,,,\n```')).toEqual([
      "Vestido, longo | P M | azul | 6 | 1189.9", "Blusa | M |  | 4 | 59.9", "Saia | P M | rosa | 3 | 119", "Cinto |  |  |  | null",
    ]);
    expect(lidas("Nome;Tamanho;Cor;Quantidade;Preço\nVestido;P M;azul;6;189,90")).toEqual(["Vestido | P M | azul | 6 | 189.9"]);
  });
  test("coluna que a prévia não mostra fica guardada", () => {
    const i = lerLista("Nome | Preço | Categoria | Custo\nVestido | 189,90 | Vestidos | 80,00").itens[0] as any;
    expect(i.peca.obs).toBe("Categoria Vestidos, Custo 80,00");
    expect(i.peca.preco).toBe(189.9);
  });
  test("célula que não fecha aparece para corrigir", () => {
    const itens = lerLista("Nome | Quantidade | Preço\nVestido | umas 6 | 189,90\nBlusa | 2 | consultar\n | 2 | 10,00\nSaia | 1 | 20,00 | sobra\nTotal | 11 | ").itens as any[];
    expect(itens.map((i) => i.motivo)).toEqual(["colunas", "preco", "sem_nome", "colunas", "nao_parece"]);
  });
});

describe("blocos, títulos e conversa", () => {
  test("um campo por linha", () => {
    expect(lidas("1. **Vestido midi**\n   - Tamanhos: P, M, G\n   - Cor: Azul\n   - Quantidade: 6\n   - Preço: R$ 189,90\n\n2. **Blusa**\n   - Tamanho: M\n   - Preço: em branco"))
      .toEqual(["Vestido midi | P M G | Azul | 6 | 189.9", "Blusa | M |  |  | null"]);
    const r = lerLista("Nome: Vestido midi\nTamanho: P M\nPreço: 189,90\n\nNome: Blusa\nPreço:");
    expect(r.itens.map((i: any) => curta(i.peca))).toEqual(["Vestido midi | P M |  |  | 189.9", "Blusa |  |  |  | null"]);
    expect(r.itens.map((i) => [i.de, i.ate])).toEqual([[0, 2], [4, 5]]);
    expect(lidas("### Vestido midi\nPreço: 189,90")).toEqual(["Vestido midi |  |  |  | 189.9"]);
  });
  test("título não é peça nem dúvida", () => {
    const r = lerLista("## Blusas\n- Blusa azul - 59,90\n\n**Calças:**\n- Calça preta - 99,90");
    expect(r.itens.map((i) => i.tipo)).toEqual(["titulo", "peca", "titulo", "peca"]);
    expect(r).toMatchObject({ pecas: 2, duvidas: 0 });
  });
  test("a conversa do ChatGPT aparece, e não vira peça", () => {
    const r = lerLista("Aqui está a lista passada a limpo:\n\n- Vestido - P - 189,90\n\nTotal: 1 peça\nSe quiser, posso transformar em planilha!\nDeixei em branco os preços que não estavam no caderno.");
    expect(r).toMatchObject({ pecas: 1, duvidas: 4 });
    expect(r.itens.filter((i) => i.tipo === "duvida").every((i: any) => i.motivo === "nao_parece")).toBe(true);
  });
});

test("lista vazia", () => {
  for (const t of ["", "   \n\n \t ", "---\n|---|---|\n```"]) expect(lerLista(t)).toEqual({ itens: [], pecas: 0, duvidas: 0 });
  expect(lerLista(undefined as any).itens).toEqual([]);
});

test("nenhuma linha com letra ou número some calada", () => {
  const texto = ["Oi!", "Vestido - 189,90", "asdf 123 // ??", "| solto |", "€€ 12 ££", "Blusa;;;", "42", "R$", "?", "1.", "x", "Nome", "Preço: 10"].join("\n");
  const { itens } = lerLista(texto);
  const cobertas = new Set<number>();
  itens.forEach((i) => { for (let n = i.de; n <= i.ate; n++) cobertas.add(n); });
  texto.split("\n").forEach((l, n) => { if (/[\p{L}\d]/u.test(l)) expect([l, cobertas.has(n)]).toEqual([l, true]); });
});

test("200 linhas, na ordem e depressa", () => {
  const texto = Array.from({ length: 200 }, (_, i) => `${i + 1}. Peça número ${i + 1} modelo ${"ABCDE"[i % 5]}x - P M G - ${(i % 9) + 1} un. - R$ ${i + 1}.${String(i).padStart(3, "0")},90`).join("\r\n");
  const t0 = Date.now();
  const r = lerLista(texto);
  expect(Date.now() - t0).toBeLessThan(1500);
  expect(r).toMatchObject({ pecas: 200, duvidas: 0 });
  expect((r.itens[199] as any).peca).toMatchObject({ nome: "Peça número 200 modelo Ex", preco: 200199.9, quantidade: 2 });
});

describe("editar na prévia volta para o texto", () => {
  const p = (x: Partial<PecaLida>): PecaLida => ({ nome: "Vestido midi", tamanhos: [], cor: null, quantidade: null, preco: null, obs: null, ...x });
  const t = (...l: (string | [string, number])[]) => l.map((x) => (Array.isArray(x) ? { tamanho: x[0], quantidade: x[1] } : { tamanho: x, quantidade: null }));
  const casos: [string, PecaLida][] = [
    ["Vestido midi, sem preço", p({})],
    ["Vestido midi, P M G, 6 un., R$ 189,90", p({ tamanhos: t("P", "M", "G"), quantidade: 6, preco: 189.9 })],
    ["Vestido midi, tam. 42, azul marinho, 1 un., R$ 1.299,00", p({ tamanhos: t("42"), cor: "azul marinho", quantidade: 1, preco: 1299 })],
    ["Vestido midi, P (2) M (3), R$ 0,00", p({ tamanhos: t(["P", 2], ["M", 3]), preco: 0 })],
    ["Vestido midi, 35/36, cor listras finas, 0 un., sem preço", p({ tamanhos: t("35/36"), cor: "listras finas", quantidade: 0 })],
    ["Vestido midi, 2 anos / 4 anos, sem preço", p({ tamanhos: t("2 anos", "4 anos") })],
    ["Vestido midi, 36 38, R$ 10,00, obs. Categoria Festa, Custo 80,00", p({ tamanhos: t("36", "38"), preco: 10, obs: "Categoria Festa, Custo 80,00" })],
  ];
  test.each(casos)("%s", (linha, dados) => {
    expect(escreverPeca(dados)).toBe(linha);
    expect(peca(linha)).toMatchObject({ tipo: "peca", peca: dados });
  });
  test("o separador dentro do nome não quebra a linha", () => {
    const linha = escreverPeca(p({ nome: "Vestido, longo - festa | brilho", preco: 5 }));
    expect(linha).toBe("Vestido longo festa brilho, R$ 5,00");
  });
  test("só a linha editada muda, também no meio de uma tabela", () => {
    for (const sep of [" | ", ",", ";"]) {
      const texto = ["Nome", "Tamanho", "Preço"].join(sep) + "\n" + ["Vestido", "P", "10"].join(sep) + "\n" + ["Blusa", "M", "consultar"].join(sep) + "\n" + ["Saia", "G", "30"].join(sep);
      const r = lerLista(texto);
      const novo = trocarItem(texto, r.itens[1], escreverPeca(p({ nome: "Blusa", tamanhos: t("M"), preco: 20 })));
      expect(lidas(novo)).toEqual(["Vestido | P |  |  | 10", "Blusa | M |  |  | 20", "Saia | G |  |  | 30"]);
      expect(novo.split("\n")[3]).toBe(texto.split("\n")[3]);
    }
  });
  test("bloco de várias linhas vira uma; tirar apaga só o item", () => {
    const texto = "Nome: A1 bolsa\nPreço: 10\nNome: Cinto\nPreço: 20";
    const { itens } = lerLista(texto);
    expect(trocarItem(texto, itens[0], "Bolsa, R$ 10,00")).toBe("Bolsa, R$ 10,00\nNome: Cinto\nPreço: 20");
    expect(trocarItem(texto, itens[0], null)).toBe("Nome: Cinto\nPreço: 20");
  });
});
