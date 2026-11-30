// ============================================================
// Hub — onde abre um orçamento de Personalizados que já existe: a lista com o
// modal dele por cima (?orcamento=<id>), ou o detalhe no /studio. null = a
// pessoa não tem a tela (o aviso aparece sem o botão).
// ============================================================
import { useVisibleModules } from "@/hooks/useVisibleModules";
import { useAuthStore } from "@/stores/auth";
import { PARAM_DO_ORCAMENTO } from "@/components/personalizados/regrasDoConsolidado";

export function useRotaDoOrcamento(): ((id: string) => string) | null {
  const mods = useVisibleModules();
  const vertical = useAuthStore((s: any) => s.company?.vertical_active);
  if (mods.has("personalizados.orcamentos")) return (id) => `/personalizados/orcamentos?${PARAM_DO_ORCAMENTO}=${encodeURIComponent(id)}`;
  if (vertical === "studio") return (id) => `/studio/gestao/orcamentos/${encodeURIComponent(id)}`;
  return null;
}
