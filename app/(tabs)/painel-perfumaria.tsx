// ============================================================
// /painel-perfumaria — Como vai a perfumaria (Perfumaria, fase 6, 18/12/2026)
//
// Refaz o /auth/me ao abrir (armadilha 1 do CLAUDE.md) e só decide depois.
// Sem o módulo `painel_perfumaria` (plano Negócio, override ou permissão
// Painel), volta para o Painel. Fora da frente perfumaria (e sem o override
// true da equipe da Aura), também volta. No consolidado multi-CNPJ pede a
// loja (RequireCompanyScope); a própria tela oferece "Todas as lojas".
// ============================================================
import { Redirect } from "expo-router";
import { useVisibleModules, useVisibleModulesProntos } from "@/hooks/useVisibleModules";
import { useAuthStore } from "@/stores/auth";
import { useMeAtualizado } from "@/components/screens/conferencia/PortaDaConferencia";
import { RequireCompanyScope } from "@/components/RequireCompanyScope";
import { TelaPainelPerfumaria } from "@/components/screens/painelPerfumaria/TelaPainelPerfumaria";
import { MOD_PAINEL_PERFUMARIA, painelNaFrente } from "@/utils/painelPerfumaria";

function SoNaPerfumaria() {
  const company = useAuthStore((s: any) => s.company);
  if (!painelNaFrente(company)) return <Redirect href={"/" as any} />;
  return <TelaPainelPerfumaria />;
}

export default function PainelPerfumariaScreen() {
  const meAtualizado = useMeAtualizado();
  const prontos = useVisibleModulesProntos();
  const visiveis = useVisibleModules();
  if (!meAtualizado || !prontos) return null;
  if (!visiveis.has(MOD_PAINEL_PERFUMARIA)) return <Redirect href={"/" as any} />;
  return (
    <RequireCompanyScope context={MOD_PAINEL_PERFUMARIA} actionLabel="ver o painel da perfumaria">
      <SoNaPerfumaria />
    </RequireCompanyScope>
  );
}
