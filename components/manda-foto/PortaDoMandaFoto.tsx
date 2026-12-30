// As telas de foto da loja moram dentro do Estoque e seguem a permissão dele
// (30/12/2026). Só consulta, demonstração e quem não vê o Estoque não entram;
// em Todas as lojas, pergunta qual loja antes (o lote é de uma loja só).
import type { ReactNode } from "react";
import { Redirect } from "expo-router";
import { RequireCompanyScope } from "@/components/RequireCompanyScope";
import { useMeAtualizado } from "@/components/screens/conferencia/PortaDaConferencia";
import { useEstoqueConsulta } from "@/hooks/useEstoqueConsulta";
import { useVisibleModules, useVisibleModulesProntos } from "@/hooks/useVisibleModules";
import { useAuthStore } from "@/stores/auth";

export function PortaDoMandaFoto({ children }: { children: (companyId: string) => ReactNode }) {
  const { company, isDemo } = useAuthStore();
  const meAtualizado = useMeAtualizado();
  const prontos = useVisibleModulesProntos();
  const visiveis = useVisibleModules();
  const { consulta, carregando } = useEstoqueConsulta();
  if (!meAtualizado || !prontos || carregando) return null;
  if (!visiveis.has("estoque")) return <Redirect href={"/" as any} />;
  if (consulta || isDemo) return <Redirect href={"/estoque" as any} />;
  return (
    <RequireCompanyScope context="manda_foto" actionLabel="mandar fotos">
      {company?.id ? children(company.id) : null}
    </RequireCompanyScope>
  );
}
