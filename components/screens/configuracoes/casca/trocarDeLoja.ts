// Troca de loja a partir de Configurações: guarda a rota de volta (o grupo
// atual) no mesmo sessionStorage que o reloadAfterSwitch do store lê, e troca.
// Sem isso a pessoa cairia no Painel depois de escolher a loja.
export const CHAVE_DO_REDIRECT = "aura_post_switch_redirect";

export function trocarDeLoja(switchCompany: (id: string) => any, id: string, destino: string): void {
  try {
    if (typeof window !== "undefined" && destino && destino !== "/") window.sessionStorage.setItem(CHAVE_DO_REDIRECT, destino);
  } catch { /* sem sessionStorage: volta para onde a página recarregar */ }
  switchCompany(id);
}
