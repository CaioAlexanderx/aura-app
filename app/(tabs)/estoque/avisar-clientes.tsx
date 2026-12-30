// ============================================================
// /estoque/avisar-clientes  Avisar clientes (30/12/2026)
//
// Sem item no menu: abre pela linha "Avisar clientes" do Canal Digital e pela
// sugestão de arte do Painel. Módulo próprio (estoque.artes). Refaz o /auth/me ao abrir (armadilha 1 do CLAUDE.md) e só
// decide depois. Vale numa loja e em "Todas as lojas" (cada peça com a sua).
// ============================================================
import { Redirect } from "expo-router";
import { useVisibleModules, useVisibleModulesProntos } from "@/hooks/useVisibleModules";
import { useMeAtualizado } from "@/components/screens/conferencia/PortaDaConferencia";
import { TelaAvisarClientes } from "@/components/artes/TelaAvisarClientes";

export const MOD_ARTES = "estoque.artes";

export default function AvisarClientesScreen() {
  const meAtualizado = useMeAtualizado();
  const prontos = useVisibleModulesProntos();
  const visiveis = useVisibleModules();
  if (!meAtualizado || !prontos) return null;
  if (!visiveis.has(MOD_ARTES)) return <Redirect href={"/" as any} />;
  return <TelaAvisarClientes />;
}
