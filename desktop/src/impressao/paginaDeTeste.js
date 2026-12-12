// ============================================================
// AURA. — app para PC (ap-24a): a página de teste de cada papel.
// Sem electron aqui de propósito (testado pelo jest da raiz).
//
// Criado: 12/12/2026 (ap-24a, impressão direta)
//
// O botão "Imprimir teste" da tela de Impressão (vem no ap-24c) manda isto.
// O lojista olha o papel e vê na hora:
//   - régua com marcas a cada 5 mm: a régua inteira dentro do papel = a
//     margem está certa; número cortado na borda = ajustar papel 80/58;
//   - acentos (ÁÉÍÓÚ ç ã õ): driver em modo texto troca por "?";
//   - bloco xadrez tipo QR: o QR do Pix e do vale-troca vai sair legível;
//   - data e hora: confere que é o papel novo, não um da fila.
// Mesma fonte do cupom (Consolas: ver receiptHtml, 14/09/2026).
// ============================================================
"use strict";

function esc(t) {
  return String(t == null ? "" : t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function dataHora(agora) {
  const d = agora instanceof Date && !isNaN(agora.getTime()) ? agora : new Date();
  const p = (n) => String(n).padStart(2, "0");
  return p(d.getDate()) + "/" + p(d.getMonth() + 1) + "/" + d.getFullYear() + " " + p(d.getHours()) + ":" + p(d.getMinutes()) + ":" + p(d.getSeconds());
}

// Bloco 21x21 tipo QR (três "olhos" nos cantos + miolo xadrez): só para ver
// se quadradinhos de 1 mm saem nítidos.
function blocoTipoQr(ladoMm) {
  const n = 21;
  const c = ladoMm / n;
  let rects = "";
  const olho = (x, y) => x >= 0 && x < 7 && y >= 0 && y < 7 && (x === 0 || x === 6 || y === 0 || y === 6 || (x >= 2 && x <= 4 && y >= 2 && y <= 4));
  // Canto com olho (7x7 + 1 de respiro) só tem o olho; o resto é miolo.
  const canto = (x, y) => (x < 8 && y < 8) || (x > 12 && y < 8) || (x < 8 && y > 12);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const preto = canto(x, y) ? olho(x, y) || olho(x - 14, y) || olho(x, y - 14) : (x * 7 + y * 3 + x * y) % 5 < 2;
      if (preto) rects += '<rect x="' + (x * c).toFixed(2) + '" y="' + (y * c).toFixed(2) + '" width="' + c.toFixed(2) + '" height="' + c.toFixed(2) + '"/>';
    }
  }
  return '<svg xmlns="http://www.w3.org/2000/svg" width="' + ladoMm + 'mm" height="' + ladoMm + 'mm" viewBox="0 0 ' + ladoMm + " " + ladoMm + '" fill="#000">' + rects + "</svg>";
}

// Régua horizontal da largura útil, com número a cada 10 mm.
function regua(larguraMm) {
  let marcas = "";
  for (let mm = 0; mm <= larguraMm; mm += 5) {
    const alta = mm % 10 === 0;
    marcas += '<line x1="' + mm + '" y1="0" x2="' + mm + '" y2="' + (alta ? 4 : 2.5) + '" stroke="#000" stroke-width="0.3"/>';
    if (alta && mm > 0 && mm < larguraMm) marcas += '<text x="' + mm + '" y="7.5" font-size="3" text-anchor="middle">' + mm + "</text>";
  }
  return '<svg xmlns="http://www.w3.org/2000/svg" width="' + larguraMm + 'mm" height="9mm" viewBox="0 0 ' + larguraMm + ' 9" font-family="Consolas,monospace">' +
    '<line x1="0" y1="0" x2="' + larguraMm + '" y2="0" stroke="#000" stroke-width="0.4"/>' + marcas +
    '<line x1="0" y1="0" x2="0" y2="9" stroke="#000" stroke-width="0.6"/><line x1="' + larguraMm + '" y1="0" x2="' + larguraMm + '" y2="9" stroke="#000" stroke-width="0.6"/></svg>';
}

/**
 * HTML da página de teste.
 * @param {{ tipo: "cupom"|"etiqueta"|"a4", papel?: 80|58, nomeDaLoja?: string,
 *           impressora?: string, agora?: Date, versao?: string }} p
 */
function paginaDeTeste(p) {
  const tipo = p && p.tipo;
  const loja = esc((p && p.nomeDaLoja) || "Sua loja");
  const imp = esc((p && p.impressora) || "");
  const quando = dataHora(p && p.agora);
  const versao = esc((p && p.versao) || "");
  let pagina, corpo, util, qr, titulo;
  if (tipo === "cupom") {
    const papel = p.papel === 58 ? 58 : 80;
    util = papel === 58 ? 48 : 72; // área imprimível usual da cabeça térmica
    const lateral = (papel - util) / 2;
    pagina = "@page { margin: 4mm " + lateral + "mm; }";
    corpo = "width:" + util + "mm; font-size:11px;";
    qr = 26;
    titulo = "Teste do cupom · bobina " + papel + " mm";
  } else if (tipo === "etiqueta") {
    util = 46;
    pagina = "@page { margin: 2mm; }";
    corpo = "width:" + util + "mm; font-size:9px;";
    qr = 14;
    titulo = "Teste da etiqueta";
  } else {
    util = 180;
    pagina = "@page { size: A4; margin: 15mm; }";
    corpo = "width:" + util + "mm; font-size:13px;";
    qr = 30;
    titulo = "Teste da folha A4";
  }
  return "<!DOCTYPE html>\n<html lang=\"pt-BR\"><head><meta charset=\"UTF-8\"><title>" + esc(titulo) + "</title><style>" +
    pagina +
    "*{margin:0;padding:0;box-sizing:border-box}" +
    "body{font-family:Consolas,'Lucida Console',Menlo,'Courier New',monospace;color:#000;" + corpo + "}" +
    ".c{text-align:center}.b{font-weight:bold}.g{font-size:1.35em}.d{border-top:1px dashed #000;margin:2mm 0}" +
    "svg{display:block;margin:1mm auto}</style></head><body>" +
    '<div class="c b g">' + loja + "</div>" +
    '<div class="c b">' + esc(titulo) + "</div>" +
    '<div class="d"></div>' +
    regua(util) +
    '<div class="c">A régua inteira tem de aparecer.<br>Número cortado: ajuste o papel.</div>' +
    '<div class="d"></div>' +
    '<div class="c b">ÁÉÍÓÚ ç ã õ â ê ô à</div>' +
    '<div class="c">0123456789 R$ 1.234,56</div>' +
    blocoTipoQr(qr) +
    '<div class="d"></div>' +
    '<div class="c">' + quando + "</div>" +
    (imp ? '<div class="c">' + imp + "</div>" : "") +
    '<div class="c">Aura para PC' + (versao ? " " + versao : "") + "</div>" +
    "</body></html>";
}

module.exports = { paginaDeTeste, regua, blocoTipoQr, dataHora };
