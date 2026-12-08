// ============================================================
// Configurações › Plano e conta › Mensalidade em aberto (08/12/2026)
//
// O mesmo cartão do checkout e de Planos (components/billing/
// MensalidadeEmAberto), no topo do grupo, quando a loja tem mensalidade em
// aberto. É da loja ("Vale para <loja>"): quem decide se monta é o
// ConteudoConta (só o dono e fora do consolidado, como o atalho do Assento
// no bloco Plano).
//
// Para não chamar a Asaas à toa: primeiro o /billing/status (banco); a lista
// de cobranças só vem com a assinatura fora do ar ou com o vencimento
// (next_billing_date) nos próximos dias. Erro: nada na tela.
// ============================================================
import React from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuthStore } from "@/stores/auth";
import { billingApi } from "@/services/api";
import { toast } from "@/components/Toast";
import { pickOpenInvoice } from "@/components/billing/couponText";
import { MensalidadeEmAberto, abrirFatura, deveMostrarMensalidade, venceEmBreve } from "@/components/billing/MensalidadeEmAberto";
import { EtiquetaDeAlcance } from "./cfgUi";
import { useCascaSeHouver } from "./cascaContext";

export function BlocoMensalidadeEmAberto() {
  const id = useAuthStore((s) => (s as any).company?.id ?? null) as string | null;
  const nomeDaLoja = (useCascaSeHouver() || { nomeDaLoja: "" }).nomeDaLoja;

  const { data: status } = useQuery({
    queryKey: ["billing-status", id],
    queryFn: () => billingApi.status(id!),
    enabled: !!id,
    retry: 1, staleTime: 60000,
  });
  const foraDoAr = !!status && status.billing_status !== "active";
  const buscar = !!status && (foraDoAr || venceEmBreve(status.next_billing_date));
  const { data: cobrancas } = useQuery({
    queryKey: ["billing-invoices", id],
    queryFn: () => billingApi.invoices(id!),
    enabled: !!id && buscar,
    retry: 1, staleTime: 60000,
  });
  const fatura = buscar ? pickOpenInvoice(cobrancas?.invoices) : null;
  if (!fatura || !deveMostrarMensalidade(fatura, status?.billing_status)) return null;

  const url = fatura.invoice_url as string;
  function pagar() {
    abrirFatura(url)
      .then(() => toast.info("Assim que o pagamento cair, sua conta volta ao normal."))
      .catch(() => toast.error("Não conseguimos abrir a mensalidade. Tente de novo."));
  }

  return (
    <MensalidadeEmAberto
      invoice={fatura}
      onPay={pagar}
      style={{ marginBottom: 0 }}
      etiqueta={<EtiquetaDeAlcance testID="mensalidade-alcance">{nomeDaLoja ? "Vale para " + nomeDaLoja : "Vale para a loja"}</EtiquetaDeAlcance>}
    />
  );
}
