// ============================================================
// /crediario/vencem?dia=AAAA-MM-DD  Quem tem fiado vencendo no dia (30/12/2026)
//
// Sem item no menu: abre pelo "Precisa de você" do Painel. Módulo próprio
// (crediario.vencem). Refaz o /auth/me ao abrir (armadilha 1 do CLAUDE.md) e só
// decide depois. Vale numa loja e em "Todas as lojas" (cada linha com a sua).
// ============================================================
import { Redirect, useLocalSearchParams } from "expo-router";
import { useMeAtualizado } from "@/components/screens/conferencia/PortaDaConferencia";
import { VencemNoDia } from "@/components/screens/crediario/VencemNoDia";
import { MOD_VENCEM, lerPedidoDeVencem } from "@/components/screens/crediario/links";
import { useVisibleModules, useVisibleModulesProntos } from "@/hooks/useVisibleModules";
import { useAuthStore } from "@/stores/auth";

export default function VencemNoDiaScreen() {
  const pedido = lerPedidoDeVencem(useLocalSearchParams());
  const meAtualizado = useMeAtualizado();
  const prontos = useVisibleModulesProntos();
  const visiveis = useVisibleModules();
  const { isDemo, company, consolidatedView } = useAuthStore();
  if (!meAtualizado || !prontos) return null;
  // Em "Todas as lojas" vale a permissão de Vendas: o servidor só traz as lojas com o Crediário.
  if (isDemo || !(visiveis.has(MOD_VENCEM) || (consolidatedView && visiveis.has("vendas")))) return <Redirect href={"/" as any} />;
  return <VencemNoDia key={(consolidatedView ? "todas" : company?.id) + pedido.dia} {...pedido} />;
}
