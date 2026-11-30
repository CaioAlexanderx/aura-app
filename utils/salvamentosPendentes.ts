// ============================================================
// Salvamentos pendentes (Configurações salvam sozinhas, 29/11/2026)
//
// Cada campo que salva sozinho (hooks/useCampoQueSalva) se registra aqui
// enquanto está montado. Quem precisa de uma saída segura pergunta:
//   - a troca de loja (casca/trocarDeLoja) chama `esperarSalvamentos` ANTES de
//     trocar: faz o flush dos campos e espera (no máximo 8 s);
//   - fechar a aba: `avisoAoFecharInstalado` pergunta se há algo pendente
//     (só web, instalado uma vez).
// Sem React aqui: testa sem montar tela.
// ============================================================

export type SalvamentoRegistrado = {
  /** Há algo digitado e ainda não gravado, ou um PUT no ar, ou uma tentativa à espera. */
  pendente: () => boolean;
  /** Grava agora o que estiver pendente. Resolve quando o campo termina (certo ou não). */
  flush: () => Promise<unknown>;
};

const registro = new Set<SalvamentoRegistrado>();
let avisoInstalado = false;

export function registrarSalvamento(item: SalvamentoRegistrado): () => void {
  registro.add(item);
  instalarAvisoAoFechar();
  return () => { registro.delete(item); };
}

export function haSalvamentoPendente(): boolean {
  let achou = false;
  registro.forEach((r) => { if (!achou && r.pendente()) achou = true; });
  return achou;
}

/**
 * Faz o flush de todos os campos com algo pendente e espera terminarem, até `maxMs`.
 * Sem pendência, volta na hora. Nunca rejeita: quem chama segue com a troca.
 */
export async function esperarSalvamentos(maxMs: number = 8000): Promise<void> {
  const lista: SalvamentoRegistrado[] = [];
  registro.forEach((r) => { if (r.pendente()) lista.push(r); });
  if (lista.length === 0) return;
  let timer: any;
  const limite = new Promise<void>((resolve) => { timer = setTimeout(resolve, maxMs); });
  const todos = Promise.all(lista.map((r) => { try { return Promise.resolve(r.flush()).catch(() => undefined); } catch { return Promise.resolve(); } })).then(() => undefined);
  try { await Promise.race([todos, limite]); } finally { clearTimeout(timer); }
}

/** Fechar a aba com algo pendente: o navegador pergunta (só web, uma vez). */
export function instalarAvisoAoFechar(): void {
  if (avisoInstalado) return;
  if (typeof window === "undefined" || typeof window.addEventListener !== "function") return;
  avisoInstalado = true;
  window.addEventListener("beforeunload", (e: any) => {
    if (!haSalvamentoPendente()) return;
    try { e.preventDefault(); } catch { /* ok */ }
    try { e.returnValue = ""; } catch { /* ok */ }
    return "";
  });
}

/** Só para os testes. */
export function zerarSalvamentosPendentes(): void {
  registro.clear();
}
