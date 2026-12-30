// A loja aberta é da frente de moda (utils/frenteDeModa)? Em "Todas as lojas",
// só quando todas forem.
import { usePdvSettings } from "@/hooks/usePdvSettings";
import { useAuthStore } from "@/stores/auth";
import { frenteDeModa, type LojaComFrente } from "@/utils/frenteDeModa";

export function useFrenteDeModa(): boolean {
  const { company, consolidatedView, availableCompanies } = useAuthStore() as any;
  const { settings } = usePdvSettings();
  if (consolidatedView) return (availableCompanies || []).every((l: LojaComFrente) => frenteDeModa(l));
  return frenteDeModa(company, settings as any);
}
