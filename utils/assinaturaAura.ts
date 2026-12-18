// ============================================================
// AURA. — Assinatura dos relatórios (18/12/2026, pedido do Caio)
//
// "Documento emitido pela Aura - www.getaura.com.br", bem pequeno e
// discreto, em dois lugares de todo relatório que o sistema gera:
//   - no canto do cabeçalho principal (primeira página, acima do título);
//   - no rodapé de TODAS as páginas, logo acima do "Página X de Y".
// Mesmo desenho do PDF do backend (Aura-backend#1269): ~5,8 pt, cinza a
// 80%, com link para o site.
//
// O texto e o link moram SÓ aqui. Quem usa:
//   - utils/relatorioPdf.ts (jsPDF: Relatórios › Produtos);
//   - utils/dreReport.ts (HTML de impressão: DRE gerencial);
//   - utils/cashClosePdf.ts (HTML de impressão: fechamento de caixa, também
//     na reimpressão de utils/fechamentoReimpresso.ts).
//
// HTML de impressão (DRE, fechamento): o rodapé de cada folha é uma caixa
// de margem do CSS (`@page { @bottom-right }`, Chrome 131+ e o app para
// PC): fica NA margem da folha, então nunca cobre conteúdo, e traz também o
// "Página X de Y" logo abaixo. Um `position: fixed` cobria a última linha
// de cada folha (medido no Chrome em 18/12/2026). Na tela, a frase fica no
// fim do próprio documento, com link.
// ============================================================

export const ASSINATURA_TEXTO = "Documento emitido pela Aura - www.getaura.com.br";
export const ASSINATURA_URL = "https://www.getaura.com.br";

/** Tamanho no PDF (pt) e cor: cinza a 80% sobre o branco. */
export const ASSINATURA_PT = 5.8;
export const ASSINATURA_COR_PDF: [number, number, number] = [138, 134, 158];

// ── jsPDF ───────────────────────────────────────────────────────────────
/**
 * Escreve a assinatura alinhada à direita em `xDireita` (mm), na linha de
 * base `y`, com link para o site. Deixa fonte, tamanho e cor trocados: quem
 * chama define os seus antes do próximo texto.
 */
export function desenharAssinaturaPdf(doc: any, xDireita: number, y: number): void {
  doc.setFont("helvetica", "normal");
  doc.setFontSize(ASSINATURA_PT);
  doc.setTextColor(ASSINATURA_COR_PDF[0], ASSINATURA_COR_PDF[1], ASSINATURA_COR_PDF[2]);
  var largura = doc.getTextWidth(ASSINATURA_TEXTO);
  var x = xDireita - largura;
  doc.text(ASSINATURA_TEXTO, x, y);
  // Área clicável sobre o texto (5,8 pt ≈ 2 mm de altura).
  if (typeof doc.link === "function") doc.link(x, y - 2, largura, 2.6, { url: ASSINATURA_URL });
}

// ── HTML de impressão ───────────────────────────────────────────────────
var COR_HTML = "rgba(90, 86, 110, 0.8)";
var FONTE_HTML = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";

/**
 * CSS das peças: `.aura-assin-topo` (canto do cabeçalho), `.aura-assin-fim`
 * (fim do documento, só na tela) e o rodapé de cada folha impressa, com
 * "Página X de Y" embaixo (caixa de margem `@bottom-right`).
 * `margemDaFolha`: margem do `@page` quando o relatório não define a sua; a
 * de baixo precisa de uns 10 mm para as duas linhas.
 */
export function cssAssinaturaHtml(opts?: { margemDaFolha?: string }): string {
  return (
    ".aura-assin-topo, .aura-assin-fim { font-size: " + ASSINATURA_PT + "pt; line-height: 1.35; letter-spacing: 0.1px; color: " + COR_HTML + "; font-weight: 400; font-family: " + FONTE_HTML + "; text-transform: none; }" +
    ".aura-assin-topo a, .aura-assin-fim a { color: inherit; text-decoration: none; }" +
    ".aura-assin-topo { display: block; text-align: right; margin-bottom: 3px; }" +
    ".aura-assin-fim { display: block; text-align: right; margin-top: 6px; }" +
    "@media print { .aura-assin-fim { display: none !important; } }" +
    "@page {" +
    (opts && opts.margemDaFolha ? " margin: " + opts.margemDaFolha + ";" : "") +
    " @bottom-right { content: \"" + ASSINATURA_TEXTO + "\\A Página \" counter(page) \" de \" counter(pages);" +
    " white-space: pre; text-align: right; vertical-align: middle; font-size: " + ASSINATURA_PT + "pt; line-height: 1.5; color: " + COR_HTML + "; font-family: " + FONTE_HTML + "; }" +
    " }"
  );
}

function linkHtml(): string {
  return '<a href="' + ASSINATURA_URL + '" target="_blank" rel="noopener">' + ASSINATURA_TEXTO + "</a>";
}

/** Linha do canto do cabeçalho. `cor` troca a cor (ex.: cabeçalho escuro). */
export function assinaturaTopoHtml(cor?: string): string {
  return '<div class="aura-assin-topo"' + (cor ? ' style="color:' + cor + '"' : "") + ">" + linkHtml() + "</div>";
}

/** Fim do documento na tela (no papel, o rodapé de cada folha vem do @page). */
export function assinaturaRodapeHtml(): string {
  return '<div class="aura-assin-fim">' + linkHtml() + "</div>";
}
