// ============================================================
// /kits — Kits e presentes (Perfumaria, fase 2, 18/12/2026)
//
// Refaz o /auth/me ao abrir (armadilha 1 do CLAUDE.md) e só decide depois.
// Sem o módulo `kits` (plano e permissão do Estoque, ou override), volta
// para o Painel. No consolidado multi-CNPJ pede a loja (o kit é de uma
// loja, com os componentes dela). Com "Vender kits" desligado na loja
// (pdv_settings.kits; ausente = ligado só na frente perfumaria), também
// volta: o menu some, mas os kits já criados seguem vendendo no Caixa.
// ============================================================
import { Redirect } from "expo-router";
import { useVisibleModules, useVisibleModulesProntos } from "@/hooks/useVisibleModules";
import { usePdvSettings } from "@/hooks/usePdvSettings";
import { useAuthStore } from "@/stores/auth";
import { useMeAtualizado } from "@/components/screens/conferencia/PortaDaConferencia";
import { RequireCompanyScope } from "@/components/RequireCompanyScope";
import { TelaKits } from "@/components/screens/kits/TelaKits";
import { lerKitsEnabled } from "@/utils/kits";

export const MOD_KITS = "kits";

function SoComKitsLigados() {
  const { settings, isLoading } = usePdvSettings();
  const company = useAuthStore((s: any) => s.company);
  if (isLoading) return null;
  if (!lerKitsEnabled(settings as any, company ? company.segment : null)) return <Redirect href={"/" as any} />;
  return <TelaKits />;
}

export default function KitsScreen() {
  const meAtualizado = useMeAtualizado();
  const prontos = useVisibleModulesProntos();
  const visiveis = useVisibleModules();
  if (!meAtualizado || !prontos) return null;
  if (!visiveis.has(MOD_KITS)) return <Redirect href={"/" as any} />;
  return (
    <RequireCompanyScope context={MOD_KITS} actionLabel="montar os kits">
      <SoComKitsLigados />
    </RequireCompanyScope>
  );
}
