// ============================================================
// AURA. — Cupom nao fiscal no aparelho (card ap-24b, 05/12/2026)
//
// receiptHtml.js, qrInline.js e autoPrintScript.js sao COPIAS identicas dos
// arquivos do Aura-backend (src/shared/cupom/receiptHtml.js e src/utils/*).
// fixtures/ e a copia de Aura-backend/__tests__/fixtures/cupom/: o mesmo
// dado tem de dar o mesmo HTML, byte a byte, no servidor e no aparelho
// (__tests__/lib/cupomModuloComum.test.ts). Mudou la, copie aqui.
//
// Uso: a venda offline (ap-30) monta o cupom com o retrato da venda local e
// imprime pela casca (ap-24a). Online, o app segue usando o /print do servidor.
// ============================================================
'use strict';

const { criarCupom } = require('./receiptHtml');
const { qrInlineSvg } = require('./qrInline');
const { nomeDaLoja } = require('./nomeDaLoja');
const { autoPrintScript } = require('./autoPrintScript');

const cupom = criarCupom({ qrSvg: qrInlineSvg, nomeDaLoja, autoPrintScript });

module.exports = { cupom, criarCupom };
