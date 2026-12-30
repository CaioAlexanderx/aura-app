// O que ainda não foi salvo no servidor fica neste computador, por envio
// (30/12/2026): fechar a aba no meio de 40 peças não perde o trabalho.
import type { PecaEmMontagem } from "@/utils/mandaFotoEquipe";

const chave = (loteId: string) => "aura_montagem_fotos_" + loteId;
const loja = () => { try { return typeof window !== "undefined" ? window.localStorage : null; } catch { return null; } };

export function lerCopia(loteId: string): PecaEmMontagem[] | null {
  try { const v = JSON.parse(loja()?.getItem(chave(loteId)) || "null"); return Array.isArray(v) && v.length ? v : null; } catch { return null; }
}
export function guardarCopia(loteId: string, pecas: PecaEmMontagem[]) { try { loja()?.setItem(chave(loteId), JSON.stringify(pecas)); } catch { /* ok */ } }
export function apagarCopia(loteId: string) { try { loja()?.removeItem(chave(loteId)); } catch { /* ok */ } }
