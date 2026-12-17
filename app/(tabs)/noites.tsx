// ============================================================
// /noites — Noites com música ao vivo (Adegas e Bares, fase 3, 16/12/2026)
//
// Refaz o /auth/me ao abrir (armadilha 1 do CLAUDE.md) e só decide depois.
// Sem o módulo `noites` (plano Negócio, override ou permissão do PDV), volta
// para o Painel. No consolidado multi-CNPJ pede a loja (a noite é de uma
// empresa). Com a comanda desligada na loja (pdv_settings.comanda_enabled),
// também volta: a noite só existe para quem usa comanda.
// ============================================================
import { Redirect } from "expo-router";
import { useVisibleModules, useVisibleModulesProntos } from "@/hooks/useVisibleModules";
import { usePdvSettings } from "@/hooks/usePdvSettings";
import { useMeAtualizado } from "@/components/screens/conferencia/PortaDaConferencia";
import { RequireCompanyScope } from "@/components/RequireCompanyScope";
import { TelaNoites } from "@/components/screens/noites/TelaNoites";
import { lerComandaEnabled } from "@/utils/comanda";

export const MOD_NOITES = "noites";

function SoComComanda() {
  const { settings, isLoading } = usePdvSettings();
  if (isLoading) return null;
  if (!lerComandaEnabled(settings)) return <Redirect href={"/" as any} />;
  return <TelaNoites />;
}

export default function NoitesScreen() {
  const meAtualizado = useMeAtualizado();
  const prontos = useVisibleModulesProntos();
  const visiveis = useVisibleModules();
  if (!meAtualizado || !prontos) return null;
  if (!visiveis.has(MOD_NOITES)) return <Redirect href={"/" as any} />;
  return (
    <RequireCompanyScope context={MOD_NOITES} actionLabel="ver as noites">
      <SoComComanda />
    </RequireCompanyScope>
  );
}
