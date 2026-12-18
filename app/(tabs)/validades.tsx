// ============================================================
// /validades — lotes vencidos e a vencer (perfumaria, fase 1, 18/12/2026)
//
// Refaz o /auth/me ao abrir (armadilha 1 do CLAUDE.md) e só decide depois.
// Sem o módulo `validades` (plano, override ou permissão), volta para o
// Painel. Multi-CNPJ: no consolidado não há loja aberta (company é null) e o
// controle de lote é de cada loja, então a rota pede a loja antes, como a
// Conferência (RequireCompanyScope). Com a loja escolhida, controle
// desligado volta para o Painel. Quem tem mais de uma loja vê as outras pela
// escolha "Todas as lojas" da própria tela (GET /me/validades).
// ============================================================
import { Redirect } from "expo-router";
import { useVisibleModules, useVisibleModulesProntos } from "@/hooks/useVisibleModules";
import { useMeAtualizado } from "@/components/screens/conferencia/PortaDaConferencia";
import { RequireCompanyScope } from "@/components/RequireCompanyScope";
import { useLoteValidade } from "@/hooks/useLoteValidade";
import { TelaValidades } from "@/components/screens/validades/TelaValidades";

export const MOD_VALIDADES = "validades";

/** Já com uma loja: só abre com o controle de lote e validade ligado nela. */
function ValidadesDaLoja() {
  const { ligado, carregando } = useLoteValidade();
  if (carregando) return null;
  if (!ligado) return <Redirect href={"/" as any} />;
  return <TelaValidades />;
}

export default function ValidadesScreen() {
  const meAtualizado = useMeAtualizado();
  const prontos = useVisibleModulesProntos();
  const visiveis = useVisibleModules();
  if (!meAtualizado || !prontos) return null;
  if (!visiveis.has(MOD_VALIDADES)) return <Redirect href={"/" as any} />;
  return (
    <RequireCompanyScope context={MOD_VALIDADES} actionLabel="ver as validades">
      <ValidadesDaLoja />
    </RequireCompanyScope>
  );
}
