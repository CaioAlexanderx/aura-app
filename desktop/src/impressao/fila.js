// ============================================================
// AURA. — app para PC (ap-24a): uma impressão de cada vez.
// Sem electron aqui de propósito (testado pelo jest da raiz).
//
// Criado: 12/12/2026 (ap-24a, impressão direta)
//
// Duas vendas seguidas (ou o cupom e a comanda da cozinha) não podem
// misturar papel na mesma bobina. Cada trabalho só começa quando o
// anterior terminou, deu erro ou estourou o tempo. Erro de um trabalho
// não trava a fila.
// ============================================================
"use strict";

function criarFila() {
  let cauda = Promise.resolve();
  let pendentes = 0;
  return {
    /** Põe `trabalho` (função que devolve Promise) na fila. */
    adicionar(trabalho) {
      pendentes++;
      const vez = cauda.then(() => trabalho());
      cauda = vez.then(() => undefined, () => undefined).then(() => { pendentes--; });
      return vez;
    },
    get pendentes() { return pendentes; },
  };
}

/** Promise que rejeita com { tempoEsgotado: true } depois de `ms`. */
function comTempo(promessa, ms) {
  let t;
  const limite = new Promise((_, rejeitar) => { t = setTimeout(() => rejeitar({ tempoEsgotado: true }), ms); });
  return Promise.race([promessa, limite]).finally(() => clearTimeout(t));
}

module.exports = { criarFila, comTempo };
