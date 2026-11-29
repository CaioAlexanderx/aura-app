// ============================================================
// AURA. — WhatsApp na visão consolidada multi-CNPJ (29/11/2026)
//
// O WhatsApp é por loja: no consolidado a tela só pede para escolher uma
// (e nenhuma chamada de WhatsApp é feita). Para essa frase ser alcançável,
// o item precisa estar no menu quando ao menos uma loja do grupo tem o
// WhatsApp liberado.
//
// O consolidado não carrega `whatsapp_loja` (esse campo vem do /auth/me da
// loja ativa). O item do seletor (GET /auth/companies) traz o plano de cada
// loja; sem o campo por loja, vale o mesmo critério de plano do menu
// (MODULE_PLAN_MAP.whatsapp). Se o servidor passar a mandar `whatsapp_loja`
// no item do seletor, ele decide, como na loja ativa.
// ============================================================

import { computeVisibleModules } from "@/hooks/useVisibleModules";

export interface LojaDoSeletor {
  id: string;
  plan?: string | null;
  whatsapp_loja?: { liberado?: boolean | null } | null;
  [k: string]: unknown;
}

/** A loja do seletor tem o WhatsApp liberado? */
export function lojaTemWhatsapp(loja: LojaDoSeletor | null | undefined): boolean {
  if (!loja) return false;
  const wl = loja.whatsapp_loja;
  if (wl && typeof wl.liberado === "boolean") return wl.liberado;
  return computeVisibleModules(loja.plan, null, null).has("whatsapp");
}

/** As lojas do grupo com o WhatsApp liberado, na ordem recebida. */
export function lojasComWhatsapp<T extends LojaDoSeletor>(lojas: readonly T[] | null | undefined): T[] {
  return (lojas || []).filter(lojaTemWhatsapp);
}

/**
 * Módulos do menu: no consolidado, com ao menos uma loja liberada, o item
 * WhatsApp entra. Fora do consolidado devolve o mesmo conjunto, sem copiar.
 * (A trava da tela nova continua sendo aplicada pelo menu, em buildRawNav.)
 */
export function modulosDoMenu(
  modulos: Set<string>,
  consolidado: boolean,
  lojas: readonly LojaDoSeletor[] | null | undefined,
): Set<string> {
  if (!consolidado || modulos.has("whatsapp")) return modulos;
  if (lojasComWhatsapp(lojas).length === 0) return modulos;
  const novo = new Set(modulos);
  novo.add("whatsapp");
  return novo;
}
