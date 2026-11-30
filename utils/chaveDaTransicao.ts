// ============================================================
// Chave da transição de página (PageTransition)
//
// PageTransition usa a rota como `key` do conteúdo: trocar de rota remonta a
// tela. Configurações tem casca própria (menu, busca, refetch de /auth/me) e
// vários grupos por baixo (/configuracoes/loja, /configuracoes/caixa...):
// remontar a casca a cada grupo refaria tudo e perderia o menu em pé. Todas
// as rotas de Configurações dividem uma chave só; as outras seguem o pathname.
// Função pura, sem React, para testar sem montar tela.
// ============================================================

const RAIZ = "/configuracoes";

export function chaveDaTransicao(pathname: string | null | undefined): string {
  const p = typeof pathname === "string" ? pathname : "";
  // Barra final e grupo de rota do expo-router não mudam a decisão.
  const limpo = p.replace(/^\/\(tabs\)(?=\/)/, "").replace(/\/+$/, "");
  if (limpo === RAIZ || limpo.startsWith(RAIZ + "/")) return RAIZ;
  return p;
}
