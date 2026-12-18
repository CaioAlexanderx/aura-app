// ============================================================
// /decants — Decants (Perfumaria, fase 3, 18/12/2026)
//
// Refaz o /auth/me ao abrir (armadilha 1 do CLAUDE.md) e só decide depois.
// Sem o módulo `decants` (plano Negócio e a permissão do Estoque, ou
// override), volta para o Painel. No consolidado multi-CNPJ pede a loja (o
// frasco e o decant são de uma loja). Sem pdv_settings.decants === true
// (ausente = desligado, em qualquer frente), também volta: quem liga é a
// dona, em Configurações, depois do aceite.
// ============================================================
import { Redirect } from "expo-router";
import { useVisibleModules, useVisibleModulesProntos } from "@/hooks/useVisibleModules";
import { usePdvSettings } from "@/hooks/usePdvSettings";
import { useMeAtualizado } from "@/components/screens/conferencia/PortaDaConferencia";
import { RequireCompanyScope } from "@/components/RequireCompanyScope";
import { TelaDecants } from "@/components/screens/decants/TelaDecants";
import { MOD_DECANTS, lerDecantsLigados } from "@/utils/decants";

function SoComDecantsLigados() {
  const { settings, isLoading } = usePdvSettings();
  if (isLoading) return null;
  if (!lerDecantsLigados(settings as any)) return <Redirect href={"/" as any} />;
  return <TelaDecants />;
}

export default function DecantsScreen() {
  const meAtualizado = useMeAtualizado();
  const prontos = useVisibleModulesProntos();
  const visiveis = useVisibleModules();
  if (!meAtualizado || !prontos) return null;
  if (!visiveis.has(MOD_DECANTS)) return <Redirect href={"/" as any} />;
  return (
    <RequireCompanyScope context={MOD_DECANTS} actionLabel="fracionar os decants">
      <SoComDecantsLigados />
    </RequireCompanyScope>
  );
}
