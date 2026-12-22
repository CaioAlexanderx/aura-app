// ============================================================
// AURA. — PDF do fechamento do mês do MEI (F1-5, 22/12/2026)
//
// Opcional: um botão no cartão, só no mês fechado. Repete as linhas do mês
// na mesma ordem do cartão (utils/fechamentoMei.ts#linhasDoMes), inclusive
// a divisão de "Sem nota". jsPDF + autotable chegam por parâmetro, como em
// utils/relatorioPdf.ts (a tela carrega com import() só no clique; o jest
// passa falsos). A4 em pé, papel claro, assinatura da Aura no cabeçalho e
// no rodapé (utils/assinaturaAura.ts). Nada de imposto, nada de aviso.
// ============================================================
import { paraWinAnsi } from "@/utils/relatorioArquivo";
import { desenharAssinaturaPdf } from "@/utils/assinaturaAura";
import { linhasDoMes, partesDoMes, tituloDoMes, nomeDoMes, TXT, reais, type MesDoFechamento } from "@/utils/fechamentoMei";
import type { GerarPdfDeps } from "@/utils/relatorioPdf";

var VIOLETA: [number, number, number] = [124, 58, 237];
var TINTA: [number, number, number] = [26, 26, 46];
var CINZA: [number, number, number] = [91, 87, 120];
var LILAS: [number, number, number] = [239, 234, 249];

export type EmpresaDoPdf = { nome: string; cnpj: string };

/** "fechamento-janeiro-2027.pdf" */
export function nomeDoPdf(m: MesDoFechamento): string {
  var p = partesDoMes(m.mes);
  var mes = nomeDoMes(p.mes).normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  return "fechamento-" + mes + "-" + p.ano + ".pdf";
}

/** Linhas da tabela do PDF: [rótulo com recuo, valor, detalhe]. */
export function linhasDoPdf(m: MesDoFechamento): string[][] {
  return linhasDoMes(m).map(function(l) {
    var recuo = l.nivel === 2 ? "        " : l.nivel === 1 ? "    " : "";
    return [recuo + l.rotulo, reais(l.valor), l.detalhe || ""];
  });
}

/** Monta o PDF do mês. Devolve o documento do jsPDF (a tela chama .save(nome)). */
export function gerarPdfDoMes(m: MesDoFechamento, empresa: EmpresaDoPdf, deps: GerarPdfDeps, emitidoEm: string): any {
  var doc = new deps.jsPDF({ orientation: "portrait", unit: "mm", format: "a4", compress: true });
  var W = doc.internal.pageSize.getWidth();
  var H = doc.internal.pageSize.getHeight();
  var M = 14;
  var T = paraWinAnsi;
  var p = partesDoMes(m.mes);

  // Faixa: Aura. à esquerda, a loja à direita.
  var y = M + 4;
  desenharAssinaturaPdf(doc, W - M, M - 4.5);
  doc.setFont("helvetica", "bold"); doc.setFontSize(17); doc.setTextColor(TINTA[0], TINTA[1], TINTA[2]);
  doc.text("Aura", M, y + 3);
  var wAura = doc.getTextWidth("Aura");
  doc.setTextColor(VIOLETA[0], VIOLETA[1], VIOLETA[2]);
  doc.text(".", M + wAura, y + 3);
  doc.setFont("helvetica", "bold"); doc.setFontSize(10.5); doc.setTextColor(TINTA[0], TINTA[1], TINTA[2]);
  doc.text(T(empresa.nome || ""), W - M, y, { align: "right" });
  if (empresa.cnpj) {
    doc.setFont("helvetica", "normal"); doc.setFontSize(8.5); doc.setTextColor(CINZA[0], CINZA[1], CINZA[2]);
    doc.text(T("CNPJ " + empresa.cnpj), W - M, y + 4.6, { align: "right" });
  }
  var base = y + 9;
  doc.setDrawColor(VIOLETA[0], VIOLETA[1], VIOLETA[2]); doc.setLineWidth(0.6);
  doc.line(M, base, W - M, base);

  y = base + 10;
  doc.setFont("helvetica", "bold"); doc.setFontSize(15); doc.setTextColor(TINTA[0], TINTA[1], TINTA[2]);
  doc.text(T(TXT.titulo + " · " + tituloDoMes(p.ano, p.mes)), M, y);
  y += 6;
  doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor(CINZA[0], CINZA[1], CINZA[2]);
  doc.text(T(TXT.subtitulo), M, y);
  y += 4.6;
  doc.text(T("Emitido em: " + emitidoEm), M, y);

  var linhas = linhasDoPdf(m);
  var negrito: Record<number, true> = {};
  linhasDoMes(m).forEach(function(l, i) { if (l.nivel === 0) negrito[i] = true; });

  deps.autoTable(doc, {
    startY: y + 5,
    margin: { left: M, right: M, bottom: 18 },
    body: linhas.map(function(l) { return l.map(T); }),
    theme: "plain",
    styles: { font: "helvetica", fontSize: 10, cellPadding: { top: 2.2, bottom: 2.2, left: 2, right: 2 }, textColor: TINTA, lineColor: [236, 233, 245], lineWidth: { bottom: 0.2 } },
    columnStyles: { 0: { cellWidth: "auto" }, 1: { halign: "right", cellWidth: 38 }, 2: { textColor: CINZA, fontSize: 8.6, cellWidth: 70 } },
    didParseCell: function(data: any) {
      if (data.section !== "body") return;
      if (negrito[data.row.index] && data.column.index < 2) data.cell.styles.fontStyle = "bold";
      if (data.row.index === 0) data.cell.styles.fillColor = LILAS;
    },
  });

  var total = doc.getNumberOfPages();
  for (var i = 1; i <= total; i++) {
    doc.setPage(i);
    doc.setDrawColor(217, 214, 230); doc.setLineWidth(0.2);
    doc.line(M, H - 12, W - M, H - 12);
    desenharAssinaturaPdf(doc, W - M, H - 9);
    doc.setFont("helvetica", "normal"); doc.setFontSize(7.5); doc.setTextColor(106, 102, 138);
    doc.text(T("Página " + i + " de " + total), W - M, H - 6, { align: "right" });
  }
  return doc;
}
