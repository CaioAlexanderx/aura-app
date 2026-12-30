// Porta das telas da mudança (30/12/2026): refaz o /auth/me ao abrir (armadilha
// 1 do CLAUDE.md), confere o módulo da tela e, em Todas as lojas, pergunta qual
// antes: a mudança é de uma loja só.
import type { ReactNode } from "react";
import { Redirect } from "expo-router";
import { RequireCompanyScope } from "@/components/RequireCompanyScope";
import { useMeAtualizado } from "@/components/screens/conferencia/PortaDaConferencia";
import { useVisibleModules, useVisibleModulesProntos } from "@/hooks/useVisibleModules";
import { useAuthStore } from "@/stores/auth";

export function PortaDaMudanca({ mod, children }: { mod: string; children: (companyId: string) => ReactNode }) {
  const { company, isDemo } = useAuthStore();
  const meAtualizado = useMeAtualizado();
  const prontos = useVisibleModulesProntos();
  const visiveis = useVisibleModules();
  if (!meAtualizado || !prontos) return null;
  if (!visiveis.has(mod) || isDemo) return <Redirect href={"/" as any} />;
  return (
    <RequireCompanyScope context="mudanca" actionLabel="conferir a importação">
      {company?.id ? children(company.id) : null}
    </RequireCompanyScope>
  );
}
