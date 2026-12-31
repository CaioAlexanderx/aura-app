// As telas do caderno de fiado seguem o acesso ao Crediário (30/12/2026).
// Refaz o /auth/me ao abrir (armadilha 1 do CLAUDE.md) e só decide depois. Os
// fiados são de uma loja: em "Todas as lojas", pergunta qual.
import type { ReactNode } from "react";
import { Redirect } from "expo-router";
import { TelaDeUmaLoja } from "@/components/TelaDeUmaLoja";
import { useMeAtualizado } from "@/components/screens/conferencia/PortaDaConferencia";
import { useVisibleModules, useVisibleModulesProntos } from "@/hooks/useVisibleModules";
import { useAuthStore } from "@/stores/auth";

export function PortaDoCaderno({ mod, acao, descricao, children }: { mod: string; acao: string; descricao: string; children: (companyId: string) => ReactNode }) {
  const meAtualizado = useMeAtualizado();
  const prontos = useVisibleModulesProntos();
  const visiveis = useVisibleModules();
  const { isDemo, company } = useAuthStore();
  if (!meAtualizado || !prontos) return null;
  if (!visiveis.has(mod) || isDemo) return <Redirect href={"/" as any} />;
  return <TelaDeUmaLoja mod={mod} acao={acao} descricao={descricao}>{company?.id ? children(company.id) : null}</TelaDeUmaLoja>;
}
