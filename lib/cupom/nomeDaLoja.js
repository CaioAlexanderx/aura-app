// Copia da regra de Aura-backend/src/utils/nomeDaLoja.js (so a funcao que o
// cupom usa). Nome da loja = nome fantasia quando preenchido; senao, razao
// social. O valor sai como esta gravado (sem trim).
'use strict';

const preenchido = (v) => typeof v === 'string' && v.trim() !== '';

function nomeDaLoja(company, fallback) {
  if (company) {
    if (preenchido(company.trade_name)) return company.trade_name;
    if (preenchido(company.legal_name)) return company.legal_name;
  }
  return fallback === undefined ? '' : fallback;
}

module.exports = { nomeDaLoja };
