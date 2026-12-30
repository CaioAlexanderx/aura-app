// Artes da loja (30/12/2026): as regras sem tela. Onde cada coisa cai na
// imagem (nada cortado, nada sobreposto), cores legíveis, quem assina, a
// legenda, o compartilhar e o que fica lembrado.
import { AREA_LIVRE_DO_STORIES, comporArte, quebrar, caber, caberPorPalavra, type Disponivel, type Medir, type Peca } from "@/utils/arte/compor";
import { NEUTRAS, contraste, coresDaArte } from "@/utils/arte/cores";
import { nomeDoArquivo } from "@/utils/arte/desenhar";
import { enderecoDaFoto } from "@/utils/arte/imagens";
import { legendaDaPeca } from "@/utils/arte/legenda";
import { montarLojaDaArte, telefoneNaArte } from "@/utils/arte/lojaDaArte";
import { encaixe } from "@/utils/arte/pintar";
import { postarArte } from "@/utils/arte/postar";
import { comoAssina, dispensarHoje, guardarPreferencias, lerPreferencias, sugestoesDeHoje } from "@/utils/arte/preferencias";
import { tituloDasSugestoes } from "@/utils/arte/sugestoes";
import type { Arte, ArteDeProduto, FormatoDaArte, LojaDaArte } from "@/utils/arte/tipos";
import { pecaParaArte } from "@/components/artes/avisarPecaNova";
import { frenteDeModa } from "@/utils/frenteDeModa";

// Letra de mentira, larga de propósito: se cabe com ela, cabe com a de verdade.
const medir: Medir = (txt, f, esp = 0) => [...txt].length * (f.px * (f.familia === "serif" ? 0.46 : 0.58) + esp);
const loja: LojaDaArte = { id: "L1", nome: "Loja Exemplo", contato: "loja.getaura.com.br/loja-exemplo", link: "https://loja.getaura.com.br/loja-exemplo" };
const peca = (m: Partial<ArteDeProduto> = {}): ArteDeProduto => ({ tipo: "produto", loja, nome: "Vestido midi linho", foto: "x", tamanhos: ["P", "M", "G"], preco: 189.9, selo: "Chegou novidade", ...m });
const TUDO: Disponivel = { foto: true, logo: 1 };
const textos = (ps: Peca[]) => ps.filter((p): p is Extract<Peca, { t: "texto" }> => p.t === "texto");
const comporta = (a: Arte, f: FormatoDaArte, tem = TUDO) => comporArte(a, f, coresDaArte(a.loja.cor), tem, medir);

/** Tudo dentro da imagem, e nenhum texto em cima de outro nem da foto (fora o selo). */
function conferir(a: Arte, f: FormatoDaArte, tem = TUDO) {
  const r = comporta(a, f, tem);
  const ts = textos(r.pecas);
  for (const t of ts) {
    expect({ txt: t.txt, dentro: t.caixa.x >= 30 && t.caixa.x + t.caixa.w <= r.largura - 30 && t.caixa.y >= 30 && t.caixa.y + t.caixa.h <= r.altura - 20 }).toEqual({ txt: t.txt, dentro: true });
  }
  const bate = (p: any, q: any) => p.x < q.x + q.w - 1 && q.x < p.x + p.w - 1 && p.y < q.y + q.h - 1 && q.y < p.y + p.h - 1;
  ts.forEach((t, i) => ts.slice(i + 1).forEach((u) => expect([t.txt, u.txt, bate(t.caixa, u.caixa)]).toEqual([t.txt, u.txt, false])));
  const foto = r.pecas.find((p) => p.t === "foto") as any;
  if (f === "stories") {
    // As barras do Instagram e do Status: 250 px em cima e embaixo sem nada escrito.
    for (const p of r.pecas.filter((x) => x.t !== "foto")) {
      const c = p.t === "texto" ? p.caixa : p;
      expect([(p as any).txt || p.t, c.y >= AREA_LIVRE_DO_STORIES.topo, c.y + c.h <= AREA_LIVRE_DO_STORIES.base + 0.01]).toEqual([(p as any).txt || p.t, true, true]);
    }
    // A assinatura termina na base, com ou sem logotipo.
    expect(Math.max(...r.pecas.map((p) => (p.t === "texto" ? p.caixa.y + p.caixa.h : p.y + p.h)))).toBeCloseTo(1670, 0);
  }
  if (foto) {
    // A etiqueta fica dentro da foto.
    const etiqueta = ts.find((x) => x.txt === (a as any).selo);
    if (etiqueta) expect(etiqueta.caixa.y >= foto.y && etiqueta.caixa.y + etiqueta.caixa.h <= foto.y + foto.h).toBe(true);
    expect(foto.h).toBeGreaterThan(f === "stories" ? 700 : 280);
    for (const t of ts.filter((x) => x.txt !== (a as any).selo)) expect([t.txt, bate(t.caixa, foto)]).toEqual([t.txt, false]);
  }
  return { r, ts, foto };
}

const NOME_COMPRIDO = "Vestido longo de festa com manga bufante, fenda lateral e bordado feito à mão em pedraria";
const GRADE_GRANDE = ["34", "35", "36", "37", "38", "39", "40", "41", "42", "43", "44"];

describe("a peça na imagem", () => {
  const casos: [string, Partial<ArteDeProduto>, Disponivel?][] = [
    ["do mockup", {}],
    ["nome comprido", { nome: NOME_COMPRIDO }],
    ["nome de uma palavra enorme", { nome: "Superextraordinariamentecomprido" }],
    ["preço de quatro dígitos", { preco: 12489.9 }],
    ["De/Por", { preco: 1149.9, precoDe: 1489.9 }],
    ["grade grande com De/Por", { tamanhos: GRADE_GRANDE, preco: 1149.9, precoDe: 1489.9 }],
    ["sem preço", { preco: null }],
    ["sem tamanho nem preço", { tamanhos: [], preco: null }],
    ["sem foto", {}, { foto: false, logo: 1 }],
    ["sem foto, nome comprido e De/Por", { nome: NOME_COMPRIDO, tamanhos: GRADE_GRANDE, preco: 1149.9, precoDe: 1489.9 }, { foto: false, logo: 0 }],
    ["sem logotipo", {}, { foto: true, logo: 0 }],
    ["logotipo comprido", {}, { foto: true, logo: 3.4 }],
    ["loja de nome comprido", { loja: { ...loja, nome: "Comércio de Roupas e Acessórios da Família Exemplo", contato: "loja.getaura.com.br/comercio-de-roupas-e-acessorios-da-familia" } }],
    ["selo comprido", { selo: "Só PP, P, M, G, GG e XG até acabar o estoque" }],
  ];
  test.each(casos)("%s: nada cortado nem sobreposto, nos dois formatos", (_, m, tem = TUDO) => {
    conferir(peca(m), "stories", tem);
    conferir(peca(m), "quadrada", tem);
  });

  test("os textos são os do mockup", () => {
    const { ts } = conferir(peca(), "stories");
    expect(ts.map((t) => t.txt)).toEqual(["Loja Exemplo", "loja.getaura.com.br/loja-exemplo", "feito na Aura", "Chegou novidade", "Vestido midi linho", "P · M · G", "R$ 189,90"]);
  });

  test("De/Por: o De vem riscado e menor; sem preço, nada de R$", () => {
    const { ts } = conferir(peca({ preco: 99.9, precoDe: 189.9 }), "stories");
    const de = ts.find((t) => t.txt === "R$ 189,90")!, por = ts.find((t) => t.txt === "R$ 99,90")!;
    expect(de.riscado).toBe(true);
    expect(por.riscado).toBeFalsy();
    expect(de.fonte.px).toBeLessThan(por.fonte.px);
    expect(textos(comporta(peca({ preco: null, precoDe: 189.9 }), "stories").pecas).some((t) => t.txt.includes("R$"))).toBe(false);
    // "De" que não é maior não é promoção.
    expect(conferir(peca({ preco: 100, precoDe: 100 }), "stories").ts.filter((t) => t.txt.includes("R$"))).toHaveLength(1);
  });

  test("nome de 90 letras sai inteiro nos dois formatos", () => {
    for (const f of ["stories", "quadrada"] as const) {
      const letras: Medir = (txt, x, esp = 0) => [...txt].length * (x.px * (x.familia === "serif" ? 0.38 : 0.52) + esp);
      const r = comporArte(peca({ nome: NOME_COMPRIDO }), f, NEUTRAS, TUDO, letras);
      expect(textos(r.pecas).map((t) => t.txt).join(" ")).toContain(NOME_COMPRIDO);
    }
  });

  test("o endereço da loja nunca é cortado", () => {
    const contato = "loja.getaura.com.br/comercio-de-roupas-e-acessorios-da-familia";
    const { ts } = conferir(peca({ loja: { ...loja, contato } }), "quadrada");
    expect(ts.map((t) => t.txt).join("")).toContain(contato);
  });

  test("sem foto: nome em letra maior, sem espaço vazio de foto", () => {
    const com = conferir(peca(), "stories").ts.find((t) => t.txt.startsWith("Vestido"))!;
    const { r, ts } = conferir(peca(), "stories", { foto: false, logo: 1 });
    expect(r.pecas.some((p) => p.t === "foto")).toBe(false);
    expect(ts.find((t) => t.txt.startsWith("Vestido"))!.fonte.px).toBeGreaterThan(com.fonte.px * 1.4);
  });

  test("Stories: a etiqueta em y 270 e a foto ainda no topo; quadrada como era", () => {
    const s = conferir(peca(), "stories"), q = conferir(peca(), "quadrada");
    expect([s.ts.find((t) => t.txt === "Chegou novidade")!.caixa.y, s.foto.y]).toEqual([270, 54]);
    expect([q.ts.find((t) => t.txt === "Chegou novidade")!.caixa.y, q.foto.y]).toEqual([90, 54]);
    expect(Math.max(...q.ts.map((t) => t.caixa.y + t.caixa.h))).toBeGreaterThan(1000);
  });

  test("sem contato, o pé fica só com o nome; sem logotipo, nada no lugar", () => {
    const { r, ts } = conferir(peca({ loja: { id: "x", nome: "Loja Exemplo" } }), "stories", { foto: true, logo: 0 });
    expect(ts.map((t) => t.txt)).not.toContain("");
    expect(r.pecas.some((p) => p.t === "logo")).toBe(false);
  });
});

describe("frase e lista", () => {
  test.each(["Um ano de loja.", "Cem vendas. A gente agradece.", "212 vendas em janeiro", NOME_COMPRIDO])("frase %s", (frase) => {
    for (const f of ["stories", "quadrada"] as const) conferir({ tipo: "frase", loja, frase, apoio: "A gente agradece cada visita." }, f);
  });
  test("lista só com o título, como no mockup, e com as cinco peças", () => {
    const titulo = "As 5 mais vendidas de janeiro";
    for (const f of ["stories", "quadrada"] as const) {
      conferir({ tipo: "lista", loja, titulo }, f);
      const { ts } = conferir({ tipo: "lista", loja, titulo, itens: ["Vestido midi linho", NOME_COMPRIDO, "Blusa", "Saia", "Calça", "Sexta"] }, f);
      expect(ts.map((t) => t.txt)).toEqual(expect.arrayContaining(["1", "2", "3", "4", "5", "Blusa"]));
      expect(ts.map((t) => t.txt)).not.toContain("6");
      // Nome comprido corta na palavra inteira.
      const curto = ts.map((t) => t.txt).find((x) => x.startsWith("Vestido longo"))!;
      expect(curto.endsWith("…")).toBe(true);
      expect(NOME_COMPRIDO.split(/[ ,]+/)).toContain(curto.slice(0, -1).split(" ").pop());
    }
  });
  test("o traço do topo: y 270 no Stories, na margem na quadrada", () => {
    const traco = (f: FormatoDaArte) => comporta({ tipo: "frase", loja, frase: "Um ano de loja." }, f).pecas[0] as any;
    expect([traco("stories").y, Math.round(traco("quadrada").y)]).toEqual([270, 88]);
  });
});

test("quebrar e cortar texto", () => {
  const f = { familia: "sans", peso: 400, px: 10 } as const;
  expect(quebrar("um dois três", f, 50, medir)).toEqual(["um dois", "três"]);
  expect(quebrar("abcdefghij", f, 30, medir).join("")).toBe("abcdefghij");
  expect(quebrar("vendas. A gente", f, 55, medir)).toEqual(["vendas.", "A gente"]);
  expect(caber("abcdefghij", f, 30, medir)).toBe("abcd…");
  expect(caberPorPalavra("um dois três", f, 200, medir)).toBe("um dois três");
  expect(caberPorPalavra("um dois três", f, 60, medir)).toBe("um dois…");
  expect(caberPorPalavra("um dois, três", f, 60, medir)).toBe("um dois…");
  expect(caberPorPalavra("abcdefghij", f, 30, medir)).toBe("abcd…");
});

describe("cores", () => {
  test("sem cor escolhida (ou com o violeta de fábrica), as do mockup", () => {
    for (const c of [null, "", "azul", "#7c3aed", "#7C3AED"]) expect(coresDaArte(c)).toEqual(NEUTRAS);
  });
  test.each(["#f5d90a", "#ffffff", "#000000", "#00a86b", "#ff8fb1", "#123456", "#0ff"])("com %s, tudo legível", (cor) => {
    const c = coresDaArte(cor);
    expect(contraste(c.tinta, c.fundo)).toBeGreaterThanOrEqual(7);
    expect(contraste(c.apoio, c.fundo)).toBeGreaterThanOrEqual(4.5);
    expect(contraste(c.noSelo, c.selo)).toBeGreaterThanOrEqual(4.5);
  });
  test("as do mockup também", () => {
    expect(contraste(NEUTRAS.tinta, NEUTRAS.fundo)).toBeGreaterThan(7);
    expect(contraste(NEUTRAS.apoio, NEUTRAS.fundo)).toBeGreaterThan(4.5);
    expect(contraste(NEUTRAS.noSelo, NEUTRAS.selo)).toBeGreaterThan(4.5);
  });
});

describe("a foto", () => {
  test("o endereço antigo vira o domínio próprio; o resto fica", () => {
    expect(enderecoDaFoto(`https://pub-${"a".repeat(32)}.r2.dev/products/x.webp?v=2`)).toBe("https://r2.getaura.com.br/products/x.webp?v=2");
    expect(enderecoDaFoto("https://r2.getaura.com.br/a.jpg")).toBe("https://r2.getaura.com.br/a.jpg");
    expect(enderecoDaFoto("data:image/png;base64,xx")).toBe("data:image/png;base64,xx");
    expect(enderecoDaFoto(" ")).toBeNull();
  });
  test("preenche quando o corte é pequeno; senão entra inteira", () => {
    const moldura = { x: 10, y: 10, w: 300, h: 400 };
    expect(encaixe({ w: 1000, h: 1000 }, moldura)).toMatchObject({ inteira: false, h: 400 });
    expect(encaixe({ w: 1600, h: 900 }, moldura)).toMatchObject({ inteira: true, w: 300, x: 10 });
    expect(encaixe({ w: 600, h: 2400 }, moldura)).toMatchObject({ inteira: true, h: 400 });
  });
});

describe("quem assina", () => {
  const empresa = { id: "L1", trade_name: "Loja Exemplo", legal_name: "Exemplo LTDA" };
  const canal = { exists: true, is_published: true, slug: "loja-exemplo", primary_color: "#00a86b", whatsapp: "5511999990000" };
  test("loja online no ar: o endereço, sem https", () => {
    expect(montarLojaDaArte(empresa, { logo_url: "https://x/l.png" }, canal)).toEqual({
      id: "L1", nome: "Loja Exemplo", logo: "https://x/l.png", contato: "loja.getaura.com.br/loja-exemplo", link: "https://loja.getaura.com.br/loja-exemplo", cor: "#00a86b",
    });
    expect(montarLojaDaArte(empresa, null, { ...canal, custom_domain: "loja.exemplo.test", custom_domain_status: "active" }).contato).toBe("loja.exemplo.test");
    expect(montarLojaDaArte(empresa, null, { ...canal, custom_domain: "loja.exemplo.test", custom_domain_status: "pending" }).contato).toBe("loja.getaura.com.br/loja-exemplo");
  });
  test("sem loja online no ar, o WhatsApp da loja; sem ele, nada", () => {
    expect(montarLojaDaArte(empresa, null, { ...canal, is_published: false })).toMatchObject({ contato: "WhatsApp (11) 99999-0000", link: null });
    expect(montarLojaDaArte(empresa, { phone: "11999990000" }, { exists: false, slug: null, primary_color: "#7c3aed" })).toMatchObject({ contato: null, link: null, cor: null, logo: null });
    expect(montarLojaDaArte(empresa)).toMatchObject({ nome: "Loja Exemplo", contato: null });
  });
  test("telefone", () => {
    expect(telefoneNaArte("(11) 3333-4444")).toBe("(11) 3333-4444");
    expect(telefoneNaArte("123")).toBe("");
  });
  test("o que a loja escreveu vale; o link some quando o contato muda", () => {
    const l = montarLojaDaArte(empresa, null, canal);
    const base = lerPreferencias("nova");
    expect(comoAssina(l, base)).toEqual(l);
    expect(comoAssina(l, { ...base, assina: " Exemplo ", contato: "" })).toMatchObject({ nome: "Exemplo", contato: null, link: null });
  });
});

test("legenda: acompanha a etiqueta e as chaves", () => {
  expect(legendaDaPeca(peca())).toBe("Chegou novidade: Vestido midi linho. Tamanhos P, M e G. R$ 189,90.\nhttps://loja.getaura.com.br/loja-exemplo");
  const semContato = { id: "x", nome: "X" };
  expect(legendaDaPeca(peca({ nome: "Bota cano curto", selo: "Só 38", tamanhos: ["38"], preco: 1249.9, loja: semContato }))).toBe("Últimos tamanhos: Bota cano curto. Só 38. R$ 1.249,90.");
  expect(legendaDaPeca(peca({ nome: "Rasteira de tiras", selo: "Voltou", tamanhos: ["35", "36", "37"], preco: null, loja: semContato }))).toBe("Voltou: Rasteira de tiras. Tamanhos 35, 36 e 37.");
  expect(legendaDaPeca(peca({ selo: "Voltou", preco: 99.9, precoDe: 189.9 }))).toContain("Voltou: Vestido midi linho. Tamanhos P, M e G. De R$ 189,90 por R$ 99,90.");
});

test("nome do arquivo sem acento", () => {
  expect(nomeDoArquivo(peca({ nome: "Calça João & Cia" }), "stories", "image/jpeg")).toBe("calca-joao-cia-stories.jpg");
  expect(nomeDoArquivo(peca({ nome: "…" }), "quadrada", "image/png")).toBe("arte-quadrada.png");
});

describe("postar", () => {
  const pronta: any = { arquivo: new Blob(["x"], { type: "image/png" }), nomeDoArquivo: "a.png", largura: 1, altura: 1, fotoFalhou: false };
  const amb = (m: any = {}) => ({ podeCompartilhar: jest.fn(() => true), compartilhar: jest.fn(async () => {}), baixar: jest.fn(), ...m });
  test("com o compartilhar do aparelho, manda o arquivo e não baixa", async () => {
    const a = amb();
    expect(await postarArte(pronta, a)).toBe("compartilhou");
    expect((a.compartilhar as jest.Mock).mock.calls[0][0].name).toBe("a.png");
    expect(a.baixar).not.toHaveBeenCalled();
  });
  test("quem fecha sem postar não recebe um arquivo", async () => {
    const a = amb({ compartilhar: jest.fn(async () => { throw Object.assign(new Error("x"), { name: "AbortError" }); }) });
    expect(await postarArte(pronta, a)).toBe("desistiu");
    expect(a.baixar).not.toHaveBeenCalled();
  });
  test("sem compartilhar, ou com erro nele, baixa", async () => {
    const sem = amb({ podeCompartilhar: () => false });
    expect(await postarArte(pronta, sem)).toBe("baixou");
    expect(sem.baixar).toHaveBeenCalledTimes(1);
    const erro = amb({ compartilhar: jest.fn(async () => { throw new Error("NotAllowed"); }) });
    expect(await postarArte(pronta, erro)).toBe("baixou");
  });
});

describe("o que fica lembrado", () => {
  beforeEach(() => localStorage.clear());
  test("Mostrar preço é por loja", () => {
    expect(lerPreferencias("L1").preco).toBe(true);
    guardarPreferencias("L1", { preco: false });
    guardarPreferencias("L1", { formato: "quadrada" });
    expect(lerPreferencias("L1")).toMatchObject({ preco: false, formato: "quadrada" });
    expect(lerPreferencias("L2").preco).toBe(true);
  });
  test("cada sugestão aparece em um dia só; Agora não vale até amanhã", () => {
    expect(sugestoesDeHoje("L1", "2027-01-10", ["a", "b"])).toEqual(["a", "b"]);
    expect(sugestoesDeHoje("L1", "2027-01-10", ["a", "b"])).toEqual(["a", "b"]);
    expect(sugestoesDeHoje("L1", "2027-01-11", ["a", "b"])).toEqual([]);
    expect(sugestoesDeHoje("L1", "2027-01-11", ["c", "a"])).toEqual(["c"]);
    dispensarHoje("L1", "2027-01-11");
    expect(sugestoesDeHoje("L1", "2027-01-11", ["c", "a"])).toEqual([]);
    expect(sugestoesDeHoje("L1", "2027-01-12", ["c", "d"])).toEqual(["d"]);
    expect(sugestoesDeHoje("L2", "2027-01-12", ["c"])).toEqual(["c"]);
  });
  test("título da sugestão", () => {
    const g: any = { motivo: "grade" }, v: any = { motivo: "voltou" };
    const casos = [[g, g, v], [g], [v], [v, v]];
    expect(casos.map((c) => tituloDasSugestoes(c, true))).toEqual(["2 peças nos últimos tamanhos", "1 peça nos últimos tamanhos", "1 peça voltou", "2 peças voltaram"]);
    expect(casos.map((c) => tituloDasSugestoes(c, false))).toEqual(["2 produtos nos últimos tamanhos", "1 produto nos últimos tamanhos", "1 produto voltou", "2 produtos voltaram"]);
  });
});

describe("a peça que acabou de ser guardada", () => {
  const chave = (h: string | null, t: string | null) => `${h || ""}|${t || ""}`;
  const base = { produto: { name: " Vestido ", price: 189.9, stock: 0, unit: "un" }, loja: "L1", tamanhos: ["G", "P", "M"], grade: null, chave, cores: [], fotos: [{ corHex: null, base64: "principal", contentType: "image/jpeg" }] };
  beforeEach(() => localStorage.clear());
  test("só os tamanhos com peça, na ordem, e a foto do aparelho", () => {
    expect(pecaParaArte({ ...base, cores: [{ hex: "#111111" }, { hex: "#222222" }], grade: { "#111111|G": 1, "#222222|P": 2, "#111111|M": 0, "#222222|M": 0 },
      fotos: [{ corHex: "#111111", base64: "da-cor", contentType: "image/webp" }, { corHex: null, base64: "principal", contentType: "image/jpeg" }] })).toEqual({ loja: "L1", nome: "Vestido", tamanhos: ["P", "G"], preco: 189.9, foto: "data:image/jpeg;base64,principal" });
  });
  test("serviço, peça sem estoque e sem loja: nada", () => {
    expect(pecaParaArte(base)).toBeNull();
    expect(pecaParaArte({ ...base, produto: { ...base.produto, stock: 3, unit: "srv" } })).toBeNull();
    expect(pecaParaArte({ ...base, produto: { ...base.produto, stock: 3 }, loja: "" })).toBeNull();
    expect(pecaParaArte({ ...base, produto: { ...base.produto, stock: 3 } })).toMatchObject({ tamanhos: [] });
  });
  test("sem foto, ou com a chave desligada: nada", () => {
    const comEstoque = { ...base, produto: { ...base.produto, stock: 3 } };
    expect(pecaParaArte({ ...comEstoque, fotos: [] })).toBeNull();
    guardarPreferencias("L1", { aoGuardar: false });
    expect(pecaParaArte(comEstoque)).toBeNull();
    guardarPreferencias("L1", { aoGuardar: true });
    expect(pecaParaArte(comEstoque)).not.toBeNull();
  });
  test("um dado estranho não derruba o cadastro", () => {
    expect(pecaParaArte({ ...base, produto: null as any })).toBeNull();
  });
});

test("frente de moda: a loja comum; as outras frentes, não", () => {
  for (const segment of [null, undefined, "varejo"]) expect([segment, frenteDeModa({ segment })]).toEqual([segment, true]);
  for (const segment of ["matcon", "otica", "assistencia", "studio", "adega", "perfumaria", "joias", "mecanica"]) expect([segment, frenteDeModa({ segment })]).toEqual([segment, false]);
  // Conta antiga, sem frente gravada: a chave ligada diz qual é.
  expect([frenteDeModa({}, { matcon_enabled: true }), frenteDeModa({}, { otica_enabled: true }), frenteDeModa({ vertical_active: "food" })]).toEqual([false, false, false]);
});
