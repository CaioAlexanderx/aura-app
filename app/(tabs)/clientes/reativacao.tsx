// ============================================================
// /clientes/reativacao — rota legada (virada do WhatsApp, 30/11/2026)
//
// Com o WhatsApp da loja liberado pelo servidor, quem sumiu está na Fila do dia
// (WhatsApp › Fila do dia, "faz tempo que não compra"): a rota só redireciona.
// Sem o WhatsApp liberado (Essencial fora do período) segue o "Chamar quem
// sumiu" pelo wa.me, um toque por cliente. O disparo de cupom pela API paga e a
// reativação automática semanal saíram. Sem item de menu; a chave de módulo
// "clientes.reativacao" segue nos mapas como legado.
// ============================================================
import { Redirect } from "expo-router";
import { useAuthStore } from "@/stores/auth";
import { useVisibleModules } from "@/hooks/useVisibleModules";
import { modulosDoMenu } from "@/utils/whatsappConsolidado";
import { ChamarSumidos } from "@/components/screens/clientes/ChamarSumidos";

export default function ReativacaoScreen() {
  const modulos = useVisibleModules();
  const { consolidatedView, availableCompanies } = useAuthStore();
  const temWhatsapp = modulosDoMenu(modulos, consolidatedView === true, availableCompanies as any).has("whatsapp");
  if (temWhatsapp) return <Redirect href={"/whatsapp?aba=fila" as any} />;
  return <ChamarSumidos />;
}
