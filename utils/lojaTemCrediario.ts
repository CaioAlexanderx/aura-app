// ============================================================
// AURA. — A LOJA tem o crediário? (28/12/2026)
//
// Plano + módulos liberados da empresa, sem olhar a permissão de quem está
// logado: serve para o que é da empresa (preferência de aviso), não para
// decidir se ESTA pessoa abre o Crediário (isso é useVisibleModules).
// ============================================================
import { computeVisibleModules } from "@/hooks/useVisibleModules";

export function lojaTemCrediario(company: unknown): boolean {
  const c = company as { plan?: string | null; module_overrides?: Record<string, boolean> | null } | null | undefined;
  return !!c && computeVisibleModules(c.plan, c.module_overrides, null).has("crediario");
}
