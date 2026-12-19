// ============================================================
// AURA. — Assinatura dos relatórios (18/12/2026, pedido do Caio)
//
// "Documento emitido pela Aura - www.getaura.com.br" no canto do cabeçalho
// e no rodapé de todas as páginas, acima do "Página X de Y".
//   1. O texto e o link moram num lugar só.
//   2. jsPDF: desenha alinhado à direita, com link.
//   3. HTML de impressão (DRE e fechamento de caixa): canto do cabeçalho,
//      rodapé de cada folha (caixa de margem do @page) e nada do antigo
//      "gerado pela Aura".
// (O PDF de Relatórios › Produtos é conferido em relatorioArquivo.test.tsx.)
// ============================================================
jest.mock("react-native", () => ({ Platform: { OS: "web" } }));
jest.mock("@/lib/impressaoDesktop", () => ({ ligarBarraNoDesktop: () => {} }));

import {
  ASSINATURA_TEXTO, ASSINATURA_URL, assinaturaRodapeHtml, assinaturaTopoHtml, cssAssinaturaHtml, desenharAssinaturaPdf,
} from "@/utils/assinaturaAura";
import { buildDreReportHtml } from "@/utils/dreReport";
import { buildCashClosePdfHtml } from "@/utils/cashClosePdf";
import { ENTRADAS_SEM_TROCA } from "./__fixtures__/cashClose/entradasSemTroca";

function vezes(html: string, trecho: string): number {
  return html.split(trecho).length - 1;
}

describe("texto e link", () => {
  it("a frase pedida, com o site", () => {
    expect(ASSINATURA_TEXTO).toBe("Documento emitido pela Aura - www.getaura.com.br");
    expect(ASSINATURA_URL).toBe("https://www.getaura.com.br");
  });
  it("HTML: canto e fim levam o link; o CSS põe a frase e a página no rodapé de cada folha", () => {
    expect(assinaturaTopoHtml()).toContain('<a href="https://www.getaura.com.br"');
    expect(assinaturaTopoHtml()).toContain(ASSINATURA_TEXTO);
    expect(assinaturaTopoHtml("#fff")).toContain('style="color:#fff"');
    expect(assinaturaRodapeHtml()).toContain(ASSINATURA_TEXTO);
    const css = cssAssinaturaHtml();
    expect(css).toContain('@bottom-right { content: "' + ASSINATURA_TEXTO + '\\A Página " counter(page) " de " counter(pages);');
    expect(css).toContain("font-size: 5.8pt");
    // na impressão, a linha do fim some (o rodapé de cada folha já diz)
    expect(css).toContain("@media print { .aura-assin-fim { display: none !important; } }");
    expect(css).not.toContain("margin:");
    expect(cssAssinaturaHtml({ margemDaFolha: "10mm" })).toContain("@page { margin: 10mm;");
  });
});

describe("jsPDF", () => {
  it("alinhada à direita no x dado, com link por cima", () => {
    const chamadas: any[] = [];
    const doc = {
      setFont: () => {}, setFontSize: (n: number) => chamadas.push(["tam", n]), setTextColor: () => {},
      getTextWidth: (t: string) => t.length,
      text: (t: string, x: number, y: number) => chamadas.push(["texto", t, x, y]),
      link: (x: number, y: number, w: number, h: number, o: any) => chamadas.push(["link", x, w, o]),
    };
    desenharAssinaturaPdf(doc, 285, 200);
    const n = ASSINATURA_TEXTO.length;
    expect(chamadas).toEqual([["tam", 5.8], ["texto", ASSINATURA_TEXTO, 285 - n, 200], ["link", 285 - n, n, { url: ASSINATURA_URL }]]);
  });
  it("sem doc.link (jsPDF falso), só o texto", () => {
    const textos: string[] = [];
    desenharAssinaturaPdf({ setFont() {}, setFontSize() {}, setTextColor() {}, getTextWidth: () => 10, text: (t: string) => textos.push(t) }, 100, 10);
    expect(textos).toEqual([ASSINATURA_TEXTO]);
  });
});

describe("DRE gerencial", () => {
  const html = buildDreReportHtml({
    periodLabel: "Dezembro/2026", companyLabel: "Loja Exemplo", consolidated: false,
    transactions: [{ id: "1", type: "income", amount: 100, status: "confirmed", category: "Vendas", description: "Venda", due_date: "2026-12-10" } as any],
  }, new Date("2026-12-18T15:00:00Z"));

  it("canto do cabeçalho, antes do nome da empresa", () => {
    expect(html).toContain('<div class="meta">' + assinaturaTopoHtml() + "<b>Loja Exemplo</b>");
  });
  it("rodapé de cada folha com Página X de Y, e a linha no fim da tela", () => {
    expect(html).toContain(cssAssinaturaHtml());
    expect(html).toContain(assinaturaRodapeHtml());
    expect(vezes(html, ">" + ASSINATURA_TEXTO + "</a>")).toBe(2);
  });
  it("sem o antigo \"gerado pela Aura\"; o aviso da contabilidade fica", () => {
    expect(html).not.toMatch(/gerado pela Aura/i);
    expect(html).toContain("Relatório gerencial · não substitui a contabilidade oficial.");
  });
});

describe("fechamento de caixa", () => {
  const html = buildCashClosePdfHtml(ENTRADAS_SEM_TROCA[0].data);

  it("canto do cabeçalho (em branco, no cabeçalho violeta)", () => {
    expect(html).toContain('<div class="meta">' + assinaturaTopoHtml("rgba(255,255,255,0.9)"));
  });
  it("rodapé de cada folha (margem de baixo com espaço) e a linha no rodapé da tela", () => {
    expect(html).toContain(cssAssinaturaHtml({ margemDaFolha: "10mm 10mm 14mm 10mm" }));
    expect(html).toMatch(/<div class="foot"><span>[^<]*<\/span><div class="aura-assin-fim">/);
    expect(vezes(html, ">" + ASSINATURA_TEXTO + "</a>")).toBe(2);
  });
  it("sem o antigo \"Gerado por Aura\"", () => {
    expect(html).not.toMatch(/Gerado por/i);
    expect(vezes(html, "getaura.com.br")).toBe(vezes(html, ASSINATURA_TEXTO) + vezes(html, ASSINATURA_URL));
  });
});
