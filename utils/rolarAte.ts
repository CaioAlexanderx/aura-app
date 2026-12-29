// ============================================================
// AURA. — Leva a tela até um campo (29/12/2026, QA qa-me-03 e qa-me-09)
//
// O erro aparece no campo; quem está no fim do formulário precisa ser levado
// até ele. Espera o próximo desenho: o texto do erro entra embaixo do campo.
// `alvo` é a ref de um View (no web, o próprio elemento). Fora do web, nada.
// ============================================================
export function rolarAte(alvo: () => any): void {
  setTimeout(() => {
    try { alvo()?.scrollIntoView?.({ block: "center" }); } catch { /* o erro segue no campo */ }
  }, 0);
}
