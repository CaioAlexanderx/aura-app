// ============================================================
// AURA. — Histórico do produto: a linha de onde a pessoa saiu (29/12/2026)
//
// Abriu a venda ou o pedido e voltou pelo navegador: a linha está destacada.
// O endereço não serve: o roteador descarta o setParams feito junto com o push.
// Quem diz "voltou" é o `popstate`; entrar de novo por um link começa no topo.
// ============================================================
const JANELA_MS = 1500;
let voltouEm = 0;
let aberta: { produto: string; id: string } | null = null;

if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
  window.addEventListener("popstate", () => { voltouEm = Date.now(); });
}

export function guardarLinhaAberta(produto: string, id: string): void { aberta = { produto, id }; }

/** A venda ou o pedido aberto por último neste produto, se a pessoa acabou de voltar. */
export function linhaDaVolta(produto: string): string | null {
  return aberta && aberta.produto === produto && Date.now() - voltouEm < JANELA_MS ? aberta.id : null;
}
