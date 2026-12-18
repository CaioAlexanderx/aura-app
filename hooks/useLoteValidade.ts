// ============================================================
// AURA. — Lote e validade da loja ativa (perfumaria, fase 1, 18/12/2026)
//
// O valor efetivo vem do pdv_settings (mesma query de sempre, sem chamada
// nova) e da frente da loja: ausente = ligado só na perfumaria.
// ============================================================
import { usePdvSettings } from "@/hooks/usePdvSettings";
import { useAuthStore } from "@/stores/auth";
import { loteValidadeLigado, modoVencidoNoCaixa, type ModoVencidoNoCaixa } from "@/utils/loteValidade";

export function useLoteValidade(): { ligado: boolean; modo: ModoVencidoNoCaixa; carregando: boolean } {
  const { settings, isLoading } = usePdvSettings();
  const company = useAuthStore().company as any;
  return {
    ligado: loteValidadeLigado(settings, company?.segment ?? null),
    modo: modoVencidoNoCaixa(settings),
    carregando: isLoading,
  };
}
