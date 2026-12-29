// ============================================================
// Imprimir o pedido da loja online (tq-48, 29/12/2026)
//
// O mesmo caminho do cupom do Caixa: janela aberta dentro do clique
// (services/printWindow) e, no app para PC, direto na impressora de cupom.
// Chamar SEMPRE direto do onPress, antes de qualquer await.
// ============================================================
import { Platform } from "react-native";
import { toast } from "@/components/Toast";
import { openPrintWindow } from "@/services/printWindow";
import { htmlDoPedido } from "@/utils/pedidoImpresso";

export async function imprimirPedidoOnline(pedido: any, nomeDaLoja = ""): Promise<void> {
  if (Platform.OS !== "web") {
    toast.info("Impressão disponível apenas na versão web");
    return;
  }
  const r = await openPrintWindow(
    async () => ({ ok: true as const, html: htmlDoPedido(pedido, nomeDaLoja) }),
    undefined,
    { tipoNoDesktop: "cupom" },
  );
  if (r === "blocked") toast.error("Pop-up bloqueado. Permita pop-ups para imprimir.");
}
