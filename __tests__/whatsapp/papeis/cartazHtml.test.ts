// ============================================================
// E5 · o HTML do cartaz (A4 e A5): textos do quadro, QR vetorial inline, link do WhatsApp, cor da loja só se for
// escura, nome comprido, sem número e o gesto da impressão (a janela abre antes de qualquer espera).
// ============================================================
jest.mock("@/services/printWindow", () => ({
  openPrintWindow: jest.fn(async (fetchContent: () => Promise<any>) => { const r = await fetchContent(); return r && r.ok ? "ok" : "error"; }),
}));

import { openPrintWindow } from "@/services/printWindow";
import {
  corDoCartaz, dadosDoCartaz, fraseDoCartaz, htmlDoCartaz, imprimirCartaz, linkDoCartaz, qrDoCartaz, tituloDoCartaz,
} from "@/utils/cartazWhatsapp";

const LOJA = { loja: "Loja Exemplo", telefone: "5511987650000", crediario: true };

describe("o link do QR", () => {
  it("wa.me do número da loja com a mensagem pronta", () => {
    expect(linkDoCartaz(LOJA)).toBe("https://wa.me/5511987650000?text=Oi!%20Vim%20pelo%20cartaz%20da%20loja.");
  });
  it("aceita o número formatado (só dígitos entram)", () => {
    expect(linkDoCartaz({ telefone: "+55 (11) 98765-0000" })).toBe("https://wa.me/5511987650000?text=Oi!%20Vim%20pelo%20cartaz%20da%20loja.");
  });
  it("sem número: usa só um link wa.me do servidor; qualquer outro endereço não vira QR", () => {
    expect(linkDoCartaz({ telefone: null, url: "https://wa.me/5511987650000" })).toBe("https://wa.me/5511987650000");
    expect(linkDoCartaz({ telefone: "", url: "https://exemplo.com/loja" })).toBeNull();
    expect(linkDoCartaz({ telefone: null, url: null })).toBeNull();
  });
});

describe("os textos do quadro", () => {
  it("título e frase", () => {
    expect(tituloDoCartaz("Loja Exemplo")).toBe("Fale com a Loja Exemplo");
    expect(fraseDoCartaz(true)).toBe("Novidades, reservas e o seu crediário pelo WhatsApp");
    expect(fraseDoCartaz(undefined)).toBe("Novidades, reservas e o seu crediário pelo WhatsApp");
    expect(fraseDoCartaz(false)).toBe("Novidades e reservas pelo WhatsApp");
  });
  it("dadosDoCartaz: o crediário do servidor vale sobre o da tela; a loja do servidor sobre o nome da tela", () => {
    expect(dadosDoCartaz({ telefone: "5511987650000", loja: "Do Servidor", crediario: false }, "Da Tela", true)).toMatchObject({ loja: "Do Servidor", crediario: false });
    expect(dadosDoCartaz({ telefone: "5511987650000" }, "Da Tela", false)).toMatchObject({ loja: "Da Tela", crediario: false });
  });
});

describe("o HTML", () => {
  it.each([["a4", "A4", "210mm", "297mm"], ["a5", "A5", "148mm", "210mm"]] as const)("%s: página, textos, QR vetorial inline e nada remoto", (f, nome, w, h) => {
    const html = htmlDoCartaz(LOJA, f)!;
    expect(html).toContain(`@page{size:${nome};margin:0}`);
    expect(html).toContain(`width:${w};height:${h}`);
    expect(html).toContain("Fale com a Loja Exemplo");
    expect(html).toContain("Novidades, reservas e o seu crediário pelo WhatsApp");
    expect(html).toContain("(11) 98765-0000");
    expect(html).toMatch(/<svg [^>]*viewBox=/);
    expect(html).toContain("shape-rendering=\"crispEdges\"");
    // Nada remoto: sem imagem, sem folha de estilo e sem script de fora (o único script é o que chama a impressão).
    expect(html).not.toMatch(/<img|<link|src=|url\(|@import/i);
    expect(html.replace(/xmlns="http:\/\/www\.w3\.org\/2000\/svg"/g, "")).not.toMatch(/https?:\/\//);
    expect(html.match(/<script/g)).toHaveLength(1);
    expect(html).toContain("window.print()");
  });

  it("todo branco: sem faixas pretas em cima e embaixo", () => {
    for (const f of ["a4", "a5"] as const) {
      const html = htmlDoCartaz({ ...LOJA, cor: "#ef4444" }, f)!;
      expect(html).not.toMatch(/faixa/);
      expect(html).toContain("background:#fff");
    }
  });

  it("loja sem crediário: a frase curta", () => {
    const html = htmlDoCartaz({ ...LOJA, crediario: false }, "a4")!;
    expect(html).toContain("Novidades e reservas pelo WhatsApp");
    expect(html).not.toContain("crediário");
  });

  it("o QR é preto sobre branco, com a zona de silêncio de pelo menos 4 módulos", () => {
    const svg = qrDoCartaz(linkDoCartaz(LOJA)!)!;
    expect(svg).toContain("fill:#000000");
    expect(svg).toContain("fill:#ffffff");
    const lado = Number(/viewBox="0 0 (\d+) \d+"/.exec(svg)![1]);
    const primeiro = Number(/ d="M([\d.]+),/.exec(svg)![1]);
    // 4 módulos de borda em ~41 (33 + 8): perto de 9,8% da largura.
    expect(primeiro / lado).toBeGreaterThanOrEqual(0.08);
  });

  it("o texto do HTML é escapado (nome com < & ' \")", () => {
    const html = htmlDoCartaz({ ...LOJA, loja: `Joia & <Cia> "Top"` }, "a4")!;
    expect(html).toContain("Fale com a Joia &amp; &lt;Cia&gt; &quot;Top&quot;");
    expect(html).not.toContain("<Cia>");
  });

  it("nome comprido encolhe por faixa e quebra (nunca passa da folha)", () => {
    const tam = (loja: string) => Number(/h1\{[^}]*font-size:([\d.]+)mm/.exec(htmlDoCartaz({ ...LOJA, loja }, "a4")!)![1]);
    const curto = tam("Lume");
    const medio = tam("Casa das Flores e Presentes Ltda");
    const longo = tam("Armarinho e Aviamentos Santa Terezinha do Menino Jesus de Praga");
    expect(curto).toBeGreaterThan(medio);
    expect(medio).toBeGreaterThan(longo);
    expect(longo).toBeGreaterThanOrEqual(8);
    const html = htmlDoCartaz(LOJA, "a4")!;
    expect(html).toMatch(/h1\{[^}]*overflow-wrap:anywhere/);
    expect(html).toMatch(/h1\{[^}]*max-width:100%/);
  });

  it("A5 escala as medidas do A4 (a mesma folha, menor)", () => {
    const a4 = Number(/\.qr\{width:([\d.]+)mm/.exec(htmlDoCartaz(LOJA, "a4")!)![1]);
    const a5 = Number(/\.qr\{width:([\d.]+)mm/.exec(htmlDoCartaz(LOJA, "a5")!)![1]);
    expect(a5).toBeCloseTo(a4 * 148 / 210, 1);
  });

  it("sem número (nem wa.me): não há cartaz", () => {
    expect(htmlDoCartaz({ loja: "Loja Exemplo", telefone: null }, "a4")).toBeNull();
  });
});

describe("a cor da loja", () => {
  it("escura vira a moldura; clara demais cai no preto; inválida também", () => {
    expect(corDoCartaz("#7C3AED")).toBe("#7c3aed");
    expect(corDoCartaz("#EF4444")).toBe("#ef4444");
    expect(corDoCartaz("#fde68a")).toBe("#111111");
    expect(corDoCartaz("vermelho")).toBe("#111111");
    expect(corDoCartaz(null)).toBe("#111111");
  });
  it("o texto fica sempre quase preto, qualquer que seja a cor (legível em preto e branco)", () => {
    const html = htmlDoCartaz({ ...LOJA, cor: "#ef4444" }, "a4")!;
    expect(html).toContain("border:1.4mm solid #ef4444");
    expect(html).toMatch(/h1\{[^}]*color:#111/);
    expect(html).toMatch(/\.frase\{[^}]*color:#111/);
  });
});

describe("a impressão", () => {
  beforeEach(() => jest.clearAllMocks());
  it("abre a janela de impressão de forma síncrona e entrega o HTML do cartaz", async () => {
    const p = imprimirCartaz(LOJA, "a4");
    expect(openPrintWindow).toHaveBeenCalledTimes(1); // antes de qualquer await
    expect(await p).toBe("ok");
    const r = await (openPrintWindow as jest.Mock).mock.calls[0][0]();
    expect(r.ok).toBe(true);
    expect(r.html).toContain("Fale com a Loja Exemplo");
  });
  it("sem número: a janela mostra a frase de erro, não um cartaz sem QR", async () => {
    expect(await imprimirCartaz({ loja: "Loja Exemplo", telefone: null }, "a5")).toBe("error");
    const r = await (openPrintWindow as jest.Mock).mock.calls[0][0]();
    expect(r.ok).toBe(false);
  });
});
