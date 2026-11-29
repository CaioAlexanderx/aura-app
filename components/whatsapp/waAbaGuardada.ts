// ============================================================
// A aba (e o filtro da fila) que a lojista escolheu sobrevive ao remonte da tela: trocar o tema recarrega a
// página, e a PageTransition monta a tela duas vezes. Guardada em sessionStorage (só desta janela); sem
// storage (modo privado, jest), vale o padrão. Nada que precise persistir de verdade mora aqui.
// ============================================================
const CHAVE = "aura:wa-escolhas:v1";

function ler(): Record<string, string> {
  try {
    if (typeof sessionStorage === "undefined") return {};
    const o = JSON.parse(sessionStorage.getItem(CHAVE) || "{}");
    return o && typeof o === "object" ? o : {};
  } catch { return {}; }
}

export function lerEscolha<T extends string>(nome: string, validos: readonly T[], padrao: T): T {
  const v = ler()[nome];
  return (validos as readonly string[]).includes(v) ? (v as T) : padrao;
}

export function guardarEscolha(nome: string, valor: string): void {
  try {
    if (typeof sessionStorage === "undefined") return;
    sessionStorage.setItem(CHAVE, JSON.stringify({ ...ler(), [nome]: valor }));
  } catch { /* sem storage: fica só na memória */ }
}
