// Troca de loja a partir de Configurações: guarda a rota de volta (o grupo
// atual) no mesmo sessionStorage que o reloadAfterSwitch do store lê, e troca.
// Sem isso a pessoa cairia no Painel depois de escolher a loja.
//
// 29/11/2026 (campos que salvam sozinhos): com algo digitado e ainda não gravado
// (ou um save no ar), espera ele terminar ANTES de trocar, no máximo 8 s; senão
// o PUT sairia com a loja nova. Sem pendência a troca é imediata, como antes.
import { esperarSalvamentos, haSalvamentoPendente } from "@/utils/salvamentosPendentes";

export const CHAVE_DO_REDIRECT = "aura_post_switch_redirect";

function trocar(switchCompany: (id: string) => any, id: string, destino: string): void {
  try {
    if (typeof window !== "undefined" && destino && destino !== "/") window.sessionStorage.setItem(CHAVE_DO_REDIRECT, destino);
  } catch { /* sem sessionStorage: volta para onde a página recarregar */ }
  switchCompany(id);
}

export function trocarDeLoja(switchCompany: (id: string) => any, id: string, destino: string): Promise<void> | void {
  if (!haSalvamentoPendente()) { trocar(switchCompany, id, destino); return; }
  return esperarSalvamentos().then(() => trocar(switchCompany, id, destino), () => trocar(switchCompany, id, destino));
}
