// ============================================================
// AURA. — "Sua mensalidade vence hoje" no Painel (08/12/2026)
//
// No dia do vencimento, com a assinatura em dia, o Painel lembra de pagar,
// no mesmo lugar da faixa de atraso (AvisoDeAtrasoNoPainel). Uma faixa só:
// com a de atraso na tela, esta não aparece.
//
// Quem vê: quem o muro alcança (utils/muroDeAssinatura: dono, com empresa,
// e-mail verificado, fora de demo, staff e Karatê), fora do teste, com a
// assinatura ativa e fora do consolidado.
//
// Para não chamar a Asaas a cada abertura do Painel: primeiro o
// /billing/status (só banco), que traz next_billing_date; só se ele for hoje
// (São Paulo) vem a lista de cobranças, e a faixa aparece se a mensalidade em
// aberto mais antiga for PENDING e vencer hoje. Cobrança no cartão fica de
// fora: a Asaas debita sozinha no vencimento. Erro: nada na tela.
//
// Visual: placa de vidro com o acento pêssego de aviso (cfgVisual) e a
// pílula de ação da MensalidadeEmAberto. O AvisoAssine não muda.
// ============================================================
import { View, Text, useWindowDimensions } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { useAuthStore } from "@/stores/auth";
import { billingApi } from "@/services/api";
import type { BillingInvoice, BillingStatusResponse } from "@/services/billingApi";
import { Icon } from "@/components/Icon";
import { toast } from "@/components/Toast";
import { fmtBRL, pickOpenInvoice } from "@/components/billing/couponText";
import { PilulaDeAcao, BOTAO_PAGAR_MENSALIDADE, abrirFatura } from "@/components/billing/MensalidadeEmAberto";
import { AVISO_CFG, C, superficie, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { useWaFontes } from "@/components/whatsapp/waVisual";
import { IS_WIDE } from "@/components/screens/dashboard/types";
import {
  alcancadoPeloMuro, avisoDeAtraso, estadoDaLoja, hojeEmSaoPaulo, lerDataDoAtraso, type EstadoDeAssinatura,
} from "@/utils/muroDeAssinatura";

export const TITULO_VENCE_HOJE = "Sua mensalidade vence hoje";
export function corpoDoVenceHoje(valor: number): string {
  return fmtBRL(Number(valor) || 0) + ". Pague até o fim do dia para seguir tudo normal.";
}

const CINCO_MINUTOS = 5 * 60 * 1000;

/** Quem pode ver a faixa (antes de qualquer consulta). */
export function podeVerVenceHoje(e: EstadoDeAssinatura, consolidado: boolean): boolean {
  if (consolidado || !alcancadoPeloMuro(e) || e.trialActive) return false;
  if (e.billingStatus !== "active") return false;
  return !avisoDeAtraso(e); // uma faixa só
}

/** Só busca as cobranças (Asaas) quando o banco diz que a próxima vence hoje. */
export function precisaBuscarCobrancas(st: Pick<BillingStatusResponse, "billing_status" | "next_billing_date"> | null | undefined, hoje: string): boolean {
  if (!st || st.billing_status !== "active") return false;
  return lerDataDoAtraso(st.next_billing_date) === hoje;
}

/** A mensalidade em aberto mais antiga, se for PENDING, vencer hoje e não for no cartão. */
export function faturaQueVenceHoje(invoices: BillingInvoice[] | null | undefined, hoje: string): BillingInvoice | null {
  const inv = pickOpenInvoice(invoices);
  if (!inv || String(inv.status).toUpperCase() !== "PENDING") return null;
  if (String(inv.due_date || "").slice(0, 10) !== hoje) return null;
  if (String(inv.billing_type || "").toUpperCase() === "CREDIT_CARD") return null;
  return inv;
}

export function AvisoVenceHojeNoPainel({ hoje: hojeFixo }: { hoje?: string } = {}) {
  const company = useAuthStore((s) => s.company);
  const user = useAuthStore((s) => s.user);
  const trialActive = useAuthStore((s) => s.trialActive);
  const isDemo = useAuthStore((s) => s.isDemo);
  const isStaff = useAuthStore((s) => s.isStaff);
  const consolidatedView = useAuthStore((s) => (s as any).consolidatedView);
  const largura = useWindowDimensions().width;
  useWaFontes();

  const hoje = hojeFixo || hojeEmSaoPaulo();
  const id = (company as any)?.id as string | undefined;
  const pode = !!id && podeVerVenceHoje(estadoDaLoja({ company, user, trialActive, isDemo, isStaff }), consolidatedView === true);

  const { data: status } = useQuery({
    queryKey: ["billing-status", id],
    queryFn: () => billingApi.status(id!),
    enabled: pode,
    retry: 1, staleTime: CINCO_MINUTOS,
  });
  const buscar = pode && precisaBuscarCobrancas(status, hoje);
  const { data: cobrancas } = useQuery({
    queryKey: ["billing-invoices", id],
    queryFn: () => billingApi.invoices(id!),
    enabled: buscar,
    retry: 1, staleTime: CINCO_MINUTOS,
  });
  const fatura = buscar ? faturaQueVenceHoje(cobrancas?.invoices, hoje) : null;
  if (!fatura || !fatura.invoice_url) return null;

  const url = fatura.invoice_url;
  const estreito = largura < 640;
  function pagar() {
    abrirFatura(url).catch(() => toast.error("Não conseguimos abrir a mensalidade. Tente de novo."));
  }

  return (
    // Mesma largura e margem da faixa de atraso (AvisoDeAtrasoNoPainel).
    <View style={{ paddingHorizontal: IS_WIDE ? 32 : 20, paddingTop: IS_WIDE ? 24 : 16, maxWidth: 1200, alignSelf: "center", width: "100%", position: "relative", zIndex: 2 }}>
      <View
        testID="painel-aviso-vence-hoje"
        accessibilityRole="alert"
        style={[
          superficie("glass", 18),
          { borderColor: AVISO_CFG.borda, padding: 14, gap: 12, marginBottom: 14, flexDirection: estreito ? "column" : "row", alignItems: estreito ? "stretch" : "center" },
        ]}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12, flex: estreito ? undefined : 1, minWidth: 0 }}>
          <View style={{ width: 36, height: 36, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: AVISO_CFG.fundo, flexShrink: 0 }}>
            <Icon name="alert" size={18} color={AVISO_CFG.tinta} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={tx(14.5, C.ink, "700")}>{TITULO_VENCE_HOJE}</Text>
            <Text testID="painel-aviso-vence-hoje-corpo" style={tx(13, C.ink2, "400", { marginTop: 2, lineHeight: 18 })}>{corpoDoVenceHoje(fatura.value)}</Text>
          </View>
        </View>
        <PilulaDeAcao testID="painel-aviso-vence-hoje-pagar" onPress={pagar} cheia={estreito}>{BOTAO_PAGAR_MENSALIDADE}</PilulaDeAcao>
      </View>
    </View>
  );
}

export default AvisoVenceHojeNoPainel;
