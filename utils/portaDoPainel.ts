// 22/12/2026: o Painel pode aparecer agora?
//
// Antes de /auth/my-permissions responder, os módulos visíveis são um palpite
// só pelo plano, e o Painel aparecia por um instante para quem o dono deixou
// sem acesso. Sem resposta ainda, espera (tela vazia). Sem internet a resposta
// não vem: segue como sempre foi, e o servidor nega os números de todo jeito.
export function painelPodeAparecer(p: {
  isDemo: boolean; prontos: boolean; online: boolean; redirecionando: boolean; visiveis: Set<string>;
}): boolean {
  if (p.redirecionando) return false;
  if (!p.isDemo && !p.prontos && p.online) return false;
  return p.visiveis.size === 0 || p.visiveis.has("painel");
}
