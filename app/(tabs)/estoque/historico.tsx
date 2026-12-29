// ============================================================
// /estoque/historico?produto=<id>  Histórico do produto (28/12/2026)
//
// Sem item no menu: abre pela linha do Estoque, pelo cadastro, pela venda, pelo
// histórico do cliente e pelo Relatório de produtos. A barra lateral marca o
// Estoque pelo prefixo da rota. Módulo próprio (estoque.historico_produto).
//
// Refaz o /auth/me ao abrir (armadilha 1 do CLAUDE.md) e só decide depois: até
// lá, e para quem não vê o Estoque, nada aparece. Multi-CNPJ: a loja vem no
// endereço e a própria tela tem as outras lojas e "Todas as lojas".
// ============================================================
import { Redirect, useLocalSearchParams } from "expo-router";
import { useVisibleModules, useVisibleModulesProntos } from "@/hooks/useVisibleModules";
import { useMeAtualizado } from "@/components/screens/conferencia/PortaDaConferencia";
import { useAuthStore } from "@/stores/auth";
import { MOD_HISTORICO, lerPedido } from "@/components/historico-produto/links";
import { TelaDoHistorico } from "@/components/historico-produto/TelaDoHistorico";

export default function HistoricoDoProdutoScreen() {
  const pedido = lerPedido(useLocalSearchParams());
  const { isDemo } = useAuthStore();
  const meAtualizado = useMeAtualizado();
  const prontos = useVisibleModulesProntos();
  const visiveis = useVisibleModules();
  if (!meAtualizado || !prontos) return null;
  if (!visiveis.has(MOD_HISTORICO)) return <Redirect href={"/" as any} />;
  if (!pedido || isDemo) return <Redirect href={"/estoque" as any} />;
  // Outro produto (Comparar abre o histórico dele) é outra tela: começa do alto.
  return <TelaDoHistorico key={pedido.produto} pedido={pedido} />;
}
