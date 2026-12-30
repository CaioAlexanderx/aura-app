// ============================================================
// /estoque/vendidos-sem-cadastro  Guardar os vendidos (2.3, 30/12/2026)
//
// Sem item no menu: abre pela venda, pelo Estoque e pelos relatórios. Módulo
// próprio (estoque.vendidos_sem_cadastro), com a permissão de Estoque; quem só
// consulta não entra. Refaz o /auth/me ao abrir (armadilha 1 do CLAUDE.md) e,
// em Todas as lojas, pergunta qual antes: o produto nasce numa loja só.
// ============================================================
import { Redirect, useLocalSearchParams } from "expo-router";
import { RequireCompanyScope } from "@/components/RequireCompanyScope";
import { useMeAtualizado } from "@/components/screens/conferencia/PortaDaConferencia";
import { TelaDosVendidos } from "@/components/vendidos/TelaDosVendidos";
import { useEstoqueConsulta } from "@/hooks/useEstoqueConsulta";
import { useVisibleModules, useVisibleModulesProntos } from "@/hooks/useVisibleModules";
import { useAuthStore } from "@/stores/auth";
import { nomeDaLojaDe } from "@/utils/nomeDaLoja";
import { MOD_VENDIDOS } from "@/utils/vendidosSemCadastro";

export default function VendidosSemCadastroScreen() {
  const { item } = useLocalSearchParams<{ item?: string }>();
  const { company, isDemo } = useAuthStore();
  const meAtualizado = useMeAtualizado();
  const prontos = useVisibleModulesProntos();
  const visiveis = useVisibleModules();
  const { consulta, carregando } = useEstoqueConsulta();
  if (!meAtualizado || !prontos || carregando) return null;
  if (!visiveis.has(MOD_VENDIDOS)) return <Redirect href={"/" as any} />;
  if (consulta || isDemo) return <Redirect href={"/estoque" as any} />;
  return (
    <RequireCompanyScope context="vendidos_sem_cadastro" actionLabel="guardar o que foi vendido">
      {company?.id ? <TelaDosVendidos companyId={company.id} loja={nomeDaLojaDe(company) || ""} item={typeof item === "string" ? item : null} /> : null}
    </RequireCompanyScope>
  );
}
