// ============================================================
// AURA. — Mensalidade em aberto (08/12/2026)
//
// O aviso do Caixa ("Pagar a mensalidade") leva ao checkout, mas lá o único
// jeito de pagar a cobrança em aberto ficava dentro do cartão de desconto:
// quem não tinha cupom só via "assinar de novo", que cria OUTRA assinatura
// na Asaas. Agora a mensalidade em aberto (a mais antiga, PENDING ou
// OVERDUE, com link) aparece para todo mundo, com ou sem desconto: no
// checkout, em Planos e em Configurações › Plano e conta.
//
// Quando aparece (deveMostrarMensalidade):
//   · OVERDUE: sempre;
//   · PENDING: só com a assinatura fora do ar (billing_status ≠ active). Com
//     a assinatura em dia, a cobrança do mês seguinte já nasce PENDING na
//     Asaas (e no cartão é debitada sozinha); mostrar "pagar" ali confunde.
//
// Visual: a linguagem de vidro de Configurações e do hub do WhatsApp
// (tokens C, superficie, tx e AVISO_CFG de casca/cfgVisual; fontes, modo
// leve e o degradê do botão de waVisual). Sem animação e sem hover: o
// botão é o mesmo no toque e no mouse, com 44 px de altura.
// ============================================================
import React from "react";
import { View, Text, Pressable, ActivityIndicator, Platform, Linking } from "react-native";
import type { BillingInvoice } from "@/services/billingApi";
import { fmtBRL, fmtDateBR } from "@/components/billing/couponText";
import { AVISO_CFG, C, WEB, estiloMeta, superficie, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { GRAD_BTN, useWaFontes } from "@/components/whatsapp/waVisual";
import { hojeEmSaoPaulo } from "@/utils/muroDeAssinatura";

export const TITULO_MENSALIDADE_EM_ABERTO = "Mensalidade em aberto";
export const BOTAO_PAGAR_MENSALIDADE = "Pagar mensalidade";
export const NOTA_NAO_ASSINAR_DE_NOVO =
  "Pague esta mensalidade em vez de assinar de novo: assinar de novo cria outra cobrança.";

function venceuJa(inv: BillingInvoice): boolean {
  return String(inv.status).toUpperCase() === "OVERDUE";
}

/** "venceu em dd/mm/aaaa", "vence hoje" ou "vence em dd/mm/aaaa". `hoje` em YYYY-MM-DD (São Paulo). */
export function textoDoVencimento(inv: BillingInvoice, hoje: string = hojeEmSaoPaulo()): string {
  const venc = String(inv.due_date || "").slice(0, 10);
  if (venceuJa(inv)) return "venceu em " + fmtDateBR(venc);
  if (venc && venc === hoje) return "vence hoje";
  return "vence em " + fmtDateBR(venc);
}

/** Valor e vencimento numa linha: "R$ 169,00 · venceu em 30/11/2026". */
export function textoDaMensalidade(inv: BillingInvoice, hoje: string = hojeEmSaoPaulo()): string {
  return fmtBRL(Number(inv.value) || 0) + " · " + textoDoVencimento(inv, hoje);
}

/** Ver o cabeçalho: OVERDUE sempre; PENDING só com a assinatura fora do ar. */
export function deveMostrarMensalidade(inv: BillingInvoice | null | undefined, billingStatus: string | null | undefined): boolean {
  if (!inv || !inv.invoice_url) return false;
  const st = String(inv.status).toUpperCase();
  if (st === "OVERDUE") return true;
  return st === "PENDING" && !!billingStatus && billingStatus !== "active";
}

/** Abre a fatura da Asaas: nova aba na web, Linking no nativo. */
export async function abrirFatura(url: string): Promise<void> {
  if (Platform.OS === "web" && typeof window !== "undefined") { window.open(url, "_blank"); return; }
  await Linking.openURL(url);
}

/** Pílula de ação cheia, na cor de acento (o degradê do botão principal do WhatsApp no web). 44 px de altura. */
export function PilulaDeAcao({ children, onPress, carregando, cheia, testID, label }: {
  children: string; onPress: () => void; carregando?: boolean; cheia?: boolean; testID?: string; label?: string;
}) {
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={!!carregando}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!carregando, busy: !!carregando }}
      style={[
        {
          minHeight: 44, paddingHorizontal: 20, borderRadius: 999, backgroundColor: C.acc2,
          alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 8,
          alignSelf: cheia ? "stretch" : "flex-start", opacity: carregando ? 0.6 : 1,
        } as any,
        WEB ? ({
          backgroundImage: GRAD_BTN, cursor: carregando ? "default" : "pointer",
          boxShadow: "inset 0 1px 0 rgba(255,255,255,.35), 0 10px 24px rgba(60,20,140,.28)",
        } as any) : null,
      ]}
    >
      {carregando ? <ActivityIndicator size="small" color="#fff" /> : null}
      <Text style={tx(15, "#fff", "700", { whiteSpace: "nowrap" })}>{children}</Text>
    </Pressable>
  );
}

type Props = {
  invoice: BillingInvoice | null | undefined;
  onPay: () => void;
  loading?: boolean;
  /** Esperando a confirmação do pagamento (polling do checkout). */
  aguardando?: boolean;
  /** No canto do cabeçalho (a EtiquetaDeAlcance em Configurações). */
  etiqueta?: React.ReactNode;
  style?: any;
  /** YYYY-MM-DD; só os testes passam. */
  hoje?: string;
};

export function MensalidadeEmAberto({ invoice, onPay, loading, aguardando, etiqueta, style, hoje }: Props) {
  useWaFontes();
  if (!invoice || !invoice.invoice_url) return null;
  const venceu = venceuJa(invoice);
  const valor = fmtBRL(Number(invoice.value) || 0);
  const vencimento = textoDoVencimento(invoice, hoje);
  return (
    <View
      testID="mensalidade-em-aberto"
      accessibilityLabel={TITULO_MENSALIDADE_EM_ABERTO + ": " + valor + ", " + vencimento}
      style={[superficie("glass", 22), { padding: 18, gap: 4, marginBottom: 18, minWidth: 0 }, venceu ? { borderColor: AVISO_CFG.borda } : null, style]}
    >
      <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <View style={{ flexShrink: 1, minWidth: 0, gap: 2 }}>
          <Text style={estiloMeta(11)}>Assinatura</Text>
          <Text accessibilityRole="header" style={tx(18, C.ink, "700", { letterSpacing: -0.27 })}>{TITULO_MENSALIDADE_EM_ABERTO}</Text>
        </View>
        {etiqueta || null}
      </View>
      <Text testID="mensalidade-em-aberto-valor" style={tx(30, C.ink, "800", { letterSpacing: -0.9, marginTop: 6, lineHeight: 36 })}>{valor}</Text>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        {venceu ? <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: AVISO_CFG.tinta }} /> : null}
        <Text testID="mensalidade-em-aberto-vencimento" style={tx(14, venceu ? AVISO_CFG.tinta : C.ink2, venceu ? "600" : "500")}>
          {vencimento.charAt(0).toUpperCase() + vencimento.slice(1)}
        </Text>
      </View>
      <View style={{ marginTop: 12 }}>
        <PilulaDeAcao testID="mensalidade-em-aberto-pagar" onPress={onPay} carregando={loading} label={BOTAO_PAGAR_MENSALIDADE + " de " + valor}>
          {BOTAO_PAGAR_MENSALIDADE}
        </PilulaDeAcao>
      </View>
      {aguardando ? <ActivityIndicator testID="mensalidade-em-aberto-aguardando" color={C.acc} style={{ marginTop: 10, alignSelf: "flex-start" }} /> : null}
      <Text style={tx(12.5, C.ink3, "400", { marginTop: 10, lineHeight: 18 })}>{NOTA_NAO_ASSINAR_DE_NOVO}</Text>
    </View>
  );
}
