// ============================================================
// /estoque/quem-esperava?aviso=<id>&loja=<id>  Avisar quando chegar (30/12/2026)
//
// Sem item no menu: abre pelo aviso "Chegou o que estavam esperando". Módulo
// próprio (estoque.avisar_chegada). Refaz o /auth/me ao abrir e só decide
// depois. A tela mostra nome e telefone: além do Estoque, o servidor confere a
// permissão de Clientes na loja.
// ============================================================
import { Redirect, useLocalSearchParams } from "expo-router";
import { useVisibleModules, useVisibleModulesProntos } from "@/hooks/useVisibleModules";
import { useMeAtualizado } from "@/components/screens/conferencia/PortaDaConferencia";
import { useAuthStore } from "@/stores/auth";
import { MOD_AVISAR_CHEGADA, lerPedidoDaTela } from "@/components/avisar-chegada/links";
import { TelaQuemEsperava } from "@/components/avisar-chegada/TelaQuemEsperava";

export default function QuemEsperavaScreen() {
  const pedido = lerPedidoDaTela(useLocalSearchParams());
  const { isDemo } = useAuthStore();
  const meAtualizado = useMeAtualizado();
  const prontos = useVisibleModulesProntos();
  const visiveis = useVisibleModules();
  if (!meAtualizado || !prontos) return null;
  if (!visiveis.has(MOD_AVISAR_CHEGADA)) return <Redirect href={"/" as any} />;
  if (isDemo) return <Redirect href={"/estoque" as any} />;
  return <TelaQuemEsperava key={String(pedido.aviso) + pedido.loja} pedido={pedido} />;
}
