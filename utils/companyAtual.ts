// A empresa ativa (company do auth store) para quem só precisa LER o whatsapp_loja.
// O require é protegido: telas e testes que não carregam o store (expo-secure-store) seguem
// funcionando, e a leitura vira null (comportamento de hoje: nada bloqueia).
let store: any = null;
try { store = require("@/stores/auth").useAuthStore; } catch { store = null; }

/** Hook: a empresa ativa (null sem store). A chamada ao store é constante por módulo, então a ordem dos hooks não muda. */
export function useCompanyAtual(): any {
  const st: any = store ? store((s: any) => s) : null;
  return st?.company ?? null;
}

/** Leitura fora de React. */
export function companyAtual(): any {
  try { return store?.getState?.()?.company ?? null; } catch { return null; }
}
