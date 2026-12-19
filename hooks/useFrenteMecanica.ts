// ============================================================
// AURA. — A frente Mecânica e Autopeças está ligada? (fase 1, 19/12/2026)
//
// company.segment vem do banco (/auth/me). Na visão "Todas as lojas" não há
// loja ativa (company = null): vale se alguma loja da lista do seletor
// (que traz o segment de cada uma) for da frente.
// ============================================================
import { useAuthStore } from "@/stores/auth";
import { frenteMecanica } from "@/utils/frenteMecanica";

export function frenteMecanicaNoEscopo(s: { company?: any; consolidatedView?: boolean; availableCompanies?: any[] }): boolean {
  if (s.company) return frenteMecanica(s.company.segment ?? null);
  if (!s.consolidatedView) return false;
  return (s.availableCompanies || []).some((c) => frenteMecanica(c && c.segment));
}

export function useFrenteMecanica(): boolean {
  const company = useAuthStore((s: any) => s.company);
  const consolidatedView = useAuthStore((s: any) => s.consolidatedView);
  const availableCompanies = useAuthStore((s: any) => s.availableCompanies);
  return frenteMecanicaNoEscopo({ company, consolidatedView, availableCompanies });
}
