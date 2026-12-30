// ============================================================
// AURA. — PDV · Troca v3 · Step 4 — FINALIZAR
//
// 24/05/2026 — Reescrito do zero pra v3.
// Mockup: Aura/mockup_troca_v3.html (tela 4)
//
// 25/05/2026 (fix sem-NFC-e):
//   inferFiscalStrategy passa a ignorar vendas sem has_nfce=true ao
//   inferir cancel_reissue/devolucao_55. Se nenhuma venda envolvida
//   tem NFC-e, retorna 'none' — backend processa troca sem fiscal.
//
// 29/05/2026 (fase2):
//   - Card fiscal exibe label correto para todos os 4 estados
//     (cancel_reissue / devolucao_55 / per_origin / none).
//
// 29/05/2026 (fase3):
//   - Toggle "Pagamento avançado" / "Estorno avançado" no bloco de
//     metodo de pagamento, que abre PaymentSplitForm / RefundSplitForm
//     (SplitForm.tsx) para split multi-metodo.
//   - Chip simples permanece como caminho padrao (auto-preenche 100%
//     do valor em um unico split). Toggle avancado habilita edicao
//     granular de splits.
//
// 22/09/2026 (Matcon M4 — "devolução de sobra de obra"):
//   - devolverValor (prop do TrocaModal, estado explícito do wizard):
//     quando true, no mount pré-seleciona o refund method
//     crediario_credito ("Crédito na loja") caso ainda não haja
//     refundSplits — só quando netAmount < 0 (há algo a devolver). Vem
//     do botão âmbar "Não vai levar nada — devolver o valor" do Step3.
//
// 29/10/2026 (incidente Davi Calçados — desconto na troca):
//   - Com itens novos, o mesmo DiscountSection do Caixa (R$ ou %; desde
//     12/11/2026 até 100%, com confirmação acima de 50%) aparece antes da
//     forma de pagamento. O TrocaModal guarda o estado
//     e recalcula o valor a pagar/devolver; o resumo mostra subtotal do
//     carrinho, "− Desconto" e "− Crédito devolução".
//
// 17/11/2026 (p-166): com o estorno em "Crédito conta", a linha "Crédito
// para" (creditoPara, montada pelo TrocaModal) aparece logo abaixo dos chips.
//
// 17/11/2026 (b-troca-prazo-nfce): o card fiscal mostra o que o SERVIDOR vai
// fazer (sale.nfce_troca_estrategia, prazo de cancelamento por UF — 30 min
// em SP, AP, RJ e MG). Antes adivinhava por created_at < 24 h e prometia um
// cancelamento que a SEFAZ recusava depois de 30 min. Textos novos em
// constants/textosPrazoNfce.ts.
//
// 22/12/2026 (vale-presente, mockup v3 tela 3a): o vale lido paga a diferença
// antes das formas; a compra paga com vale volta para o mesmo vale, sem
// Dinheiro nem Pix. Sem vale, a tela é a mesma.
// ============================================================
import { useState, useMemo, useEffect, type ReactNode } from "react";
import {
  View, Text, Pressable, StyleSheet, useWindowDimensions,
} from "react-native";
import { SEM_DESCRICAO } from "@/utils/vendaSemCadastro";
import { Colors } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import { ValeNaoUsado, VoltaParaOVale } from "./ValeNaTroca";
import { PaymentSplitForm, RefundSplitForm } from "./SplitForm";
import { DiscountSection, type ConfirmacaoDoDesconto } from "../DiscountSection";
import type { TipoDesconto } from "./descontoDaTroca";
import type {
  SelectedSaleRow, ReturnEntry, NewEntry,
  PaymentSplit, RefundSplit, CustomerAddress, FiscalStrategy,
  PaymentMethod, RefundMethod,
} from "./types";
import { fmtBRL } from "./types";
import { valorUnitDevolvido } from "./devolucaoUtil";
import { estrategiaDaVenda, minutosDoPrazoDaTroca } from "@/utils/prazoNfce";
import { TEXTOS_PRAZO_NFCE } from "@/constants/textosPrazoNfce";

type Props = {
  selectedSales: SelectedSaleRow[];
  returnEntries: ReturnEntry[];
  newEntries: NewEntry[];
  returnedValue: number;
  newValue: number;
  netAmount: number;
  paymentSplits: PaymentSplit[];
  refundSplits: RefundSplit[];
  customerAddress: CustomerAddress;
  onChangePaymentSplits: (next: PaymentSplit[]) => void;
  onChangeRefundSplits: (next: RefundSplit[]) => void;
  onChangeAddress: (next: CustomerAddress) => void;
  /** 22/09/2026 (M4): true quando o cliente veio pelo botão âmbar "Não
   *  vai levar nada — devolver o valor" do Step3. */
  devolverValor?: boolean;
  /** 29/10/2026: subtotal dos itens novos (antes do desconto da troca). */
  newSubtotal?: number;
  /** 29/10/2026: desconto R$/% da troca já calculado (12/11/2026: até 100%). */
  discountAmount?: number;
  discountType?: TipoDesconto;
  discountValue?: string;
  onChangeDiscountType?: (t: TipoDesconto) => void;
  onChangeDiscountValue?: (v: string) => void;
  /** 12/11/2026: confirmação do desconto acima de 50% (TrocaModal). */
  discountConfirm?: ConfirmacaoDoDesconto;
  discountPending?: boolean;
  /** 17/11/2026 (p-166): linha "Crédito para" — o TrocaModal só manda quando
   *  algum estorno vai como crédito na conta. */
  creditoPara?: ReactNode;
  /** 22/12/2026 (vale-presente): o campo ou a caixa do vale; só quando há
   *  diferença a pagar (TrocaModal). */
  vale?: ReactNode;
  /** Quanto da diferença o vale paga. As formas pagam o resto. */
  valorDoVale?: number;
  /** Compra paga com vale: a parte que volta para ele, sem escolha de forma. */
  voltaParaOVale?: { total: number; codigos: string[] };
  /** Um vale foi lido, mas não há mais diferença a pagar. */
  valeNaoUsado?: boolean;
};

// ─── Fiscal strategy inference (mantém contrato com shell) ─────
export function inferFiscalStrategy(
  selectedSales: SelectedSaleRow[],
  returnEntries: ReturnEntry[]
): { strategy: FiscalStrategy; cancelReissueCount: number; devolucao55Count: number } {
  if (returnEntries.length === 0) {
    return { strategy: "none", cancelReissueCount: 0, devolucao55Count: 0 };
  }
  const salesWithReturn = new Set(returnEntries.map((e) => e.saleId));
  const involved = selectedSales.filter(
    (s) => salesWithReturn.has(s.id) && s.has_nfce === true
  );
  if (involved.length === 0) {
    return { strategy: "none", cancelReissueCount: 0, devolucao55Count: 0 };
  }
  // 17/11/2026: a prévia do backend (prazo da UF), não a idade da venda.
  let recent = 0;
  let old = 0;
  for (const s of involved) {
    const e = estrategiaDaVenda(s);
    if (e === "cancel_reissue") recent += 1;
    else if (e === "devolucao_55") old += 1;
  }
  if (recent === 0 && old === 0) {
    return { strategy: "none", cancelReissueCount: 0, devolucao55Count: 0 };
  }
  if (recent > 0 && old === 0) {
    return { strategy: "cancel_reissue", cancelReissueCount: recent, devolucao55Count: 0 };
  }
  if (old > 0 && recent === 0) {
    return { strategy: "devolucao_55", cancelReissueCount: 0, devolucao55Count: old };
  }
  return { strategy: "per_origin", cancelReissueCount: recent, devolucao55Count: old };
}

// ─── Validação pra liberar Confirmar ──────────────────────────
export function canConfirmStep4(args: {
  netAmount: number;
  paymentSplits: PaymentSplit[];
  refundSplits: RefundSplit[];
  fiscalStrategy: FiscalStrategy;
  customerAddress: CustomerAddress;
}): { ok: boolean; reason?: string } {
  const { netAmount, paymentSplits, refundSplits } = args;
  if (netAmount > 0) {
    if (paymentSplits.length === 0) {
      return { ok: false, reason: "Escolha como o cliente vai pagar a diferenca" };
    }
    const sum = paymentSplits.reduce((s, p) => s + (p.amount || 0), 0);
    if (Math.abs(sum - netAmount) > 0.01) {
      return { ok: false, reason: `Soma dos pagamentos (${fmtBRL(sum)}) nao bate com a diferenca (${fmtBRL(netAmount)})` };
    }
  }
  if (netAmount < 0) {
    if (refundSplits.length === 0) {
      return { ok: false, reason: "Escolha como devolver o valor ao cliente" };
    }
    const sum = refundSplits.reduce((s, r) => s + (r.amount || 0), 0);
    if (Math.abs(sum - Math.abs(netAmount)) > 0.01) {
      return { ok: false, reason: "Soma dos estornos não bate com o valor a devolver" };
    }
  }
  return { ok: true };
}

// ─── Label do card fiscal por estrategia ─────────────────────
// Helper no escopo do modulo — nunca injetar dentro de .map().
function getFiscalCardInfo(strategy: FiscalStrategy, prazoMin: number): {
  title: string;
  sub: string;
  color: string;
  borderColor: string;
  iconBg: string;
} {
  switch (strategy) {
    case "cancel_reissue":
      return {
        title: "NFC-e original será cancelada",
        sub: TEXTOS_PRAZO_NFCE.trocaCancelaSub(prazoMin),
        color: "#6ee7b7",
        borderColor: "rgba(16,185,129,0.3)",
        iconBg: "#10b981",
      };
    case "devolucao_55":
      return {
        title: "NF-e de devolução será emitida",
        sub: "CFOP 1.202 · Natureza: Devolução de venda · Série 1",
        color: "#6ee7b7",
        borderColor: "rgba(16,185,129,0.3)",
        iconBg: "#10b981",
      };
    case "per_origin":
      return {
        title: "Fiscal por origem (misto)",
        sub: TEXTOS_PRAZO_NFCE.trocaMistaSub,
        color: "#fde68a",
        borderColor: "rgba(251,191,36,0.3)",
        iconBg: "#d97706",
      };
    case "none":
    default:
      return {
        title: "Sem emissão fiscal",
        sub: "Nenhuma NFC-e foi emitida na venda original",
        color: Colors.ink3,
        borderColor: "rgba(255,255,255,0.1)",
        iconBg: "rgba(255,255,255,0.12)",
      };
  }
}

const PAY_METHODS: Array<{ id: PaymentMethod; label: string; icon: string }> = [
  { id: "dinheiro",        label: "Dinheiro",       icon: "dollar-sign" },
  { id: "pix",             label: "Pix",            icon: "zap" },
  { id: "cartao_debito",   label: "Cartão débito",  icon: "credit-card" },
  { id: "cartao_credito",  label: "Cartão crédito", icon: "credit-card" },
];

const REFUND_METHODS: Array<{ id: RefundMethod; label: string; icon: string }> = [
  { id: "dinheiro",           label: "Dinheiro",      icon: "dollar-sign" },
  { id: "pix",                label: "Pix",           icon: "zap" },
  { id: "cartao_estorno",     label: "Estorno cartão", icon: "credit-card" },
  { id: "crediario_credito",  label: "Crédito conta",  icon: "user" },
];

export function Step4Confirm({
  selectedSales, returnEntries, newEntries,
  returnedValue, newValue, netAmount,
  paymentSplits, refundSplits,
  onChangePaymentSplits, onChangeRefundSplits,
  devolverValor,
  newSubtotal, discountAmount = 0,
  discountType = "%", discountValue = "",
  onChangeDiscountType, onChangeDiscountValue,
  discountConfirm, discountPending,
  creditoPara,
  vale, valorDoVale = 0, voltaParaOVale, valeNaoUsado,
}: Props) {
  // 22/12/2026: o que as formas de pagamento (ou de estorno) cobrem, já sem o
  // vale-presente. Sem vale, é o próprio netAmount.
  const aPagar = parseFloat((netAmount - valorDoVale).toFixed(2));
  const volta = netAmount < 0 && voltaParaOVale ? voltaParaOVale.total : 0;
  const aDevolver = parseFloat((Math.max(0, -netAmount) - volta).toFixed(2));
  const subtotalCarrinho = newSubtotal ?? newValue;
  const { width } = useWindowDimensions();
  const isWide = width > 880;

  const fiscal = useMemo(
    () => inferFiscalStrategy(selectedSales, returnEntries),
    [selectedSales, returnEntries]
  );

  const fiscalCard = getFiscalCardInfo(fiscal.strategy, minutosDoPrazoDaTroca(selectedSales));

  const isCrossFilial = useMemo(() => {
    return selectedSales.some((s) => s.is_cross_filial);
  }, [selectedSales]);

  const originFilialName = useMemo(() => {
    const f = selectedSales.find((s) => s.is_cross_filial);
    return f?.company_name || selectedSales[0]?.company_name || "—";
  }, [selectedSales]);

  const selectedPayMethod = paymentSplits[0]?.method || null;
  const selectedRefundMethod = refundSplits[0]?.method || null;

  // Toggle modo avancado (split multi-metodo)
  const [showPaySplit, setShowPaySplit] = useState(false);
  const [showRefundSplit, setShowRefundSplit] = useState(false);

  // 22/09/2026 (M4) — no mount, se devolverValor (prop do TrocaModal)
  // veio true: pré-seleciona "Crédito na loja" (crediario_credito) —
  // caminho "não vai levar nada" do Step3. Só uma vez por montagem do
  // Step4 (Step3/Step4 são irmãos condicionais — cada visita ao Step4
  // remonta o componente) e só quando ainda não há refundSplits, pra não
  // sobrescrever uma escolha manual do vendedor.
  useEffect(() => {
    if (aDevolver > 0 && refundSplits.length === 0 && devolverValor) {
      onChangeRefundSplits([{ method: "crediario_credito", amount: aDevolver }]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function pickPay(method: PaymentMethod) {
    // Chip simples: substitui splits por um unico com valor total.
    onChangePaymentSplits([{ method, amount: aPagar }]);
  }
  function pickRefund(method: RefundMethod) {
    onChangeRefundSplits([{ method, amount: aDevolver }]);
  }

  // Ao ativar modo avancado: preserva selecao simples existente como
  // ponto de partida (ja tem amount correto se chip foi tocado antes).
  function togglePaySplit() {
    if (!showPaySplit && paymentSplits.length === 0) {
      // Nenhuma selecao ainda — inicializa com pix pelo valor total.
      onChangePaymentSplits([{ method: "pix", amount: aPagar }]);
    }
    setShowPaySplit((v) => !v);
  }
  function toggleRefundSplit() {
    if (!showRefundSplit && refundSplits.length === 0) {
      onChangeRefundSplits([{ method: "pix", amount: aDevolver }]);
    }
    setShowRefundSplit((v) => !v);
  }

  const [showNfeDetails, setShowNfeDetails] = useState(false);

  return (
    <View style={isWide ? s.grid : undefined}>
      <View style={isWide ? { flex: 1, minWidth: 0 } : undefined}>
        {newEntries.length > 0 && onChangeDiscountType && onChangeDiscountValue && (
          <View style={s.discountWrap} testID="troca-desconto">
            <DiscountSection
              total={subtotalCarrinho}
              discountType={discountType}
              setDiscountType={onChangeDiscountType}
              discountValue={discountValue}
              setDiscountValue={onChangeDiscountValue}
              manualDiscountAmount={discountAmount}
              clearDiscount={() => onChangeDiscountValue("")}
              confirmacao={discountConfirm}
              pendente={discountPending}
            />
          </View>
        )}
        {netAmount > 0 && vale}
        {netAmount > 0 && (
          <View style={s.bigAmountCard} testID="troca-cliente-paga">
            <Text style={s.bigAmountLabel}>Cliente paga</Text>
            <Text style={[s.bigAmountValue, { color: "#10b981" }]}>{fmtBRL(aPagar)}</Text>
            <Text style={s.bigAmountSub}>
              Diferença entre carrinho ({fmtBRL(newValue)}) e crédito ({fmtBRL(returnedValue)}){valorDoVale > 0 ? `, menos o vale-presente (${fmtBRL(valorDoVale)})` : ""}
            </Text>
          </View>
        )}
        {netAmount < 0 && (
          <View style={s.bigAmountCard}>
            <Text style={s.bigAmountLabel}>Loja devolve</Text>
            <Text style={[s.bigAmountValue, { color: "#60a5fa" }]}>{fmtBRL(-netAmount)}</Text>
            <Text style={s.bigAmountSub}>
              Crédito ({fmtBRL(returnedValue)}) maior que carrinho ({fmtBRL(newValue)})
            </Text>
          </View>
        )}
        {netAmount === 0 && (
          <View style={s.bigAmountCard}>
            <Text style={s.bigAmountLabel}>Troca par-a-par</Text>
            <Text style={[s.bigAmountValue, { color: Colors.ink }]}>{fmtBRL(0)}</Text>
            <Text style={s.bigAmountSub}>Sem diferenca a receber ou devolver</Text>
          </View>
        )}

        {valeNaoUsado && netAmount <= 0 && <ValeNaoUsado />}
        {volta > 0 && voltaParaOVale && <VoltaParaOVale total={volta} codigos={voltaParaOVale.codigos} />}

        {aPagar > 0 && (
          <View style={s.payBlock}>
            <View style={s.payLabelRow}>
              <Text style={s.payLabel}>Como o cliente vai pagar?</Text>
              <Pressable onPress={togglePaySplit} style={s.advancedToggle}>
                <Icon name={showPaySplit ? "chevron-up" : "sliders"} size={12} color="#a78bfa" />
                <Text style={s.advancedToggleTxt}>
                  {showPaySplit ? "Simples" : "Pagamento avançado"}
                </Text>
              </Pressable>
            </View>

            {!showPaySplit && (
              <View style={s.chips}>
                {PAY_METHODS.map((m) => {
                  const sel = selectedPayMethod === m.id;
                  return (
                    <Pressable
                      key={m.id}
                      onPress={() => pickPay(m.id)}
                      style={[s.chip, sel && s.chipSel]}
                    >
                      <Icon name={m.icon as any} size={14} color={sel ? "#fff" : "#a78bfa"} />
                      <Text style={[s.chipTxt, sel && { color: "#fff" }]}>{m.label}</Text>
                    </Pressable>
                  );
                })}
              </View>
            )}

            {showPaySplit && (
              <View style={s.splitWrap}>
                <PaymentSplitForm
                  splits={paymentSplits}
                  onChange={onChangePaymentSplits}
                  target={aPagar}
                />
              </View>
            )}
          </View>
        )}

        {aDevolver > 0 && (
          <View style={s.payBlock}>
            <View style={s.payLabelRow}>
              <Text style={s.payLabel}>Como devolver o valor ao cliente?{volta > 0 ? " " + fmtBRL(aDevolver) : ""}</Text>
              <Pressable onPress={toggleRefundSplit} style={s.advancedToggle}>
                <Icon name={showRefundSplit ? "chevron-up" : "sliders"} size={12} color="#a78bfa" />
                <Text style={s.advancedToggleTxt}>
                  {showRefundSplit ? "Simples" : "Estorno avançado"}
                </Text>
              </Pressable>
            </View>

            {!showRefundSplit && (
              <View style={s.chips}>
                {REFUND_METHODS.map((m) => {
                  const sel = selectedRefundMethod === m.id;
                  return (
                    <Pressable
                      key={m.id}
                      onPress={() => pickRefund(m.id)}
                      style={[s.chip, sel && s.chipSel]}
                    >
                      <Icon name={m.icon as any} size={14} color={sel ? "#fff" : "#a78bfa"} />
                      <Text style={[s.chipTxt, sel && { color: "#fff" }]}>{m.label}</Text>
                    </Pressable>
                  );
                })}
              </View>
            )}

            {showRefundSplit && (
              <View style={s.splitWrap}>
                <RefundSplitForm
                  splits={refundSplits}
                  onChange={onChangeRefundSplits}
                  target={aDevolver}
                />
              </View>
            )}

            {creditoPara}
          </View>
        )}

        {/* Card fiscal — exibido para todas as estrategias */}
        <View style={s.nfeWrap}>
          <View style={[
            s.nfeCard,
            {
              backgroundColor: fiscal.strategy === "none"
                ? "rgba(255,255,255,0.03)"
                : "rgba(16,185,129,0.10)",
              borderColor: fiscalCard.borderColor,
            },
          ]}>
            <View style={[s.nfeCheck, { backgroundColor: fiscalCard.iconBg }]}>
              <Icon
                name={fiscal.strategy === "none" ? "minus" : "check"}
                size={18}
                color="#fff"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[s.nfeTitle, { color: fiscalCard.color }]}>
                {fiscalCard.title}
              </Text>
              <Text style={[s.nfeSub, { color: fiscalCard.color, opacity: 0.8 }]}>
                {fiscalCard.sub}
              </Text>
            </View>
            {fiscal.strategy !== "none" && (
              <Pressable style={s.nfeToggle} onPress={() => setShowNfeDetails((v) => !v)}>
                <Text style={s.nfeToggleTxt}>{showNfeDetails ? "Ocultar" : "Detalhes"}</Text>
              </Pressable>
            )}
          </View>

          {showNfeDetails && fiscal.strategy !== "none" && (
            <View style={s.nfeDetails}>
              <DetailRow label="Estrategia" value={fiscal.strategy === "cancel_reissue" ? "Cancelamento da NFC-e" : fiscal.strategy === "per_origin" ? "Por origem (misto)" : "Emissão de NF-e 55 (devolução)"} />
              <DetailRow label="CFOP" value="1.202 — Devolução de venda" />
              <DetailRow label="Natureza" value="Devolução de venda" />
              <DetailRow label="CSOSN" value="102 (Simples Nacional)" />
              <DetailRow label="NF-e referenciada" value={selectedSales[0]?.id ? `...${String(selectedSales[0].id).slice(-12)}` : "—"} />
              <DetailRow label="Valor" value={fmtBRL(returnedValue)} />
            </View>
          )}
        </View>

        {isCrossFilial && (
          <View style={s.xfilial}>
            <Icon name="repeat" size={16} color="#60a5fa" />
            <View style={{ flex: 1 }}>
              <Text style={s.xfilialTitle}>Troca entre filiais</Text>
              <Text style={s.xfilialBody}>
                {"↩ "}<Text style={s.xfilialBold}>{originFilialName}</Text>{" recebe os itens devolvidos no estoque\n"}
                {"↪ Esta loja tira os "}{newEntries.length}{" "}{newEntries.length === 1 ? "item" : "itens"}{" do carrinho\n"}
                {"  A diferenca entra/sai do caixa desta loja"}
              </Text>
            </View>
          </View>
        )}
      </View>

      <View style={isWide ? s.sideRail : { marginTop: 18 }}>
        <View style={s.summaryCard}>
          <Text style={s.summaryTitle}>Resumo da troca</Text>

          {returnEntries.length > 0 && (
            <>
              <Text style={s.summarySection}>DEVOLVIDO (vai pra {originFilialName})</Text>
              {returnEntries.map((e, i) => (
                <View key={i} style={s.summaryRow}>
                  <Text style={s.summaryRowLabel} numberOfLines={1}>
                    {e.returnQty}x {e.item.product_name_snapshot || (e.item as any).product_name || SEM_DESCRICAO}
                  </Text>
                  <Text style={s.summaryRowValue}>{fmtBRL(e.returnQty * valorUnitDevolvido(e.item, Number(e.item.unit_price)))}</Text>
                </View>
              ))}
            </>
          )}

          {newEntries.length > 0 && (
            <>
              <Text style={[s.summarySection, { marginTop: 12 }]}>LEVADO</Text>
              {newEntries.map((n, i) => (
                <View key={i} style={s.summaryRow}>
                  <Text style={s.summaryRowLabel} numberOfLines={1}>
                    {n.quantity}x {n.product_name_snapshot}
                  </Text>
                  <Text style={s.summaryRowValue}>{fmtBRL(n.quantity * n.unit_price)}</Text>
                </View>
              ))}
            </>
          )}

          <View style={s.summaryDivider} />

          <View style={s.summaryRow}>
            <Text style={s.summaryRowLabel}>Subtotal carrinho</Text>
            <Text style={s.summaryRowValue}>{fmtBRL(subtotalCarrinho)}</Text>
          </View>
          {discountAmount > 0 && (
            <View style={s.summaryRow} testID="troca-resumo-desconto">
              <Text style={s.summaryRowLabel}>- Desconto</Text>
              <Text style={[s.summaryRowValue, { color: "#10b981" }]}>- {fmtBRL(discountAmount)}</Text>
            </View>
          )}
          <View style={s.summaryRow}>
            <Text style={s.summaryRowLabel}>- Crédito devolução</Text>
            <Text style={[s.summaryRowValue, { color: "#60a5fa" }]}>- {fmtBRL(returnedValue)}</Text>
          </View>
          {valorDoVale > 0 && (
            <View style={s.summaryRow} testID="troca-resumo-vale">
              <Text style={s.summaryRowLabel}>- Vale-presente</Text>
              <Text style={[s.summaryRowValue, { color: "#10b981" }]}>- {fmtBRL(valorDoVale)}</Text>
            </View>
          )}

          <View style={s.summaryDivider} />

          <View style={s.summaryTotal}>
            {netAmount > 0 && (
              <>
                <Text style={s.summaryTotalLabel}>Cliente paga</Text>
                <Text style={[s.summaryTotalValue, { color: "#10b981" }]}>{fmtBRL(aPagar)}</Text>
              </>
            )}
            {netAmount < 0 && (
              <>
                <Text style={s.summaryTotalLabel}>Loja devolve</Text>
                <Text style={[s.summaryTotalValue, { color: "#60a5fa" }]}>{fmtBRL(-netAmount)}</Text>
              </>
            )}
            {netAmount === 0 && (
              <>
                <Text style={s.summaryTotalLabel}>Sem diferenca</Text>
                <Text style={[s.summaryTotalValue, { color: Colors.ink }]}>{fmtBRL(0)}</Text>
              </>
            )}
          </View>
        </View>
      </View>
    </View>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={s.detailRow}>
      <Text style={s.detailLabel}>{label}</Text>
      <Text style={s.detailValue}>{value}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  grid: { flexDirection: "row", gap: 18, alignItems: "flex-start" },
  sideRail: { width: 300, flexShrink: 0 },
  discountWrap: {
    backgroundColor: "rgba(255,255,255,0.03)",
    borderWidth: 1, borderColor: "rgba(124,58,237,0.2)",
    borderRadius: 14, paddingHorizontal: 16, paddingVertical: 12,
    marginBottom: 12,
  },
  bigAmountCard: {
    backgroundColor: "rgba(255,255,255,0.03)",
    borderWidth: 1, borderColor: "rgba(124,58,237,0.2)",
    borderRadius: 14, padding: 18,
  },
  bigAmountLabel: { color: Colors.ink3, fontSize: 11.5, fontWeight: "700", textTransform: "uppercase", letterSpacing: 0.5 },
  bigAmountValue: { fontSize: 34, fontWeight: "800", letterSpacing: -0.6, marginTop: 4 },
  bigAmountSub: { color: Colors.ink3, fontSize: 12, marginTop: 4 },
  payBlock: { marginTop: 16 },
  payLabelRow: {
    flexDirection: "row", justifyContent: "space-between",
    alignItems: "center", marginBottom: 10,
  },
  payLabel: { color: Colors.ink, fontSize: 13.5, fontWeight: "700" },
  advancedToggle: {
    flexDirection: "row", alignItems: "center", gap: 5,
    backgroundColor: "rgba(124,58,237,0.08)",
    borderWidth: 1, borderColor: "rgba(124,58,237,0.25)",
    paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8,
  },
  advancedToggleTxt: { color: "#a78bfa", fontSize: 11.5, fontWeight: "700" },
  splitWrap: {
    backgroundColor: "rgba(255,255,255,0.02)",
    borderWidth: 1, borderColor: "rgba(124,58,237,0.18)",
    borderRadius: 12, padding: 14, marginTop: 4,
  },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    flexDirection: "row", alignItems: "center", gap: 7,
    backgroundColor: "rgba(255,255,255,0.04)",
    borderWidth: 1.5, borderColor: "rgba(255,255,255,0.08)",
    paddingHorizontal: 14, paddingVertical: 9, borderRadius: 10,
  },
  chipSel: { backgroundColor: Colors.violet, borderColor: Colors.violet },
  chipTxt: { color: Colors.ink2, fontSize: 13, fontWeight: "600" },
  nfeWrap: { marginTop: 16 },
  nfeCard: {
    flexDirection: "row", alignItems: "center", gap: 12,
    borderWidth: 1,
    borderRadius: 12, padding: 14,
  },
  nfeCheck: {
    width: 36, height: 36, borderRadius: 999,
    alignItems: "center", justifyContent: "center",
    flexShrink: 0,
  },
  nfeTitle: { fontSize: 14, fontWeight: "700" },
  nfeSub: { fontSize: 12, marginTop: 2 },
  nfeToggle: {
    backgroundColor: "rgba(16,185,129,0.18)",
    paddingHorizontal: 10, paddingVertical: 6, borderRadius: 7,
  },
  nfeToggleTxt: { color: "#6ee7b7", fontSize: 11.5, fontWeight: "700" },
  nfeDetails: {
    marginTop: 8, padding: 14,
    backgroundColor: "rgba(255,255,255,0.03)",
    borderRadius: 10,
    borderWidth: 1, borderColor: "rgba(255,255,255,0.06)",
    gap: 8,
  },
  detailRow: { flexDirection: "row", justifyContent: "space-between", gap: 12 },
  detailLabel: { color: Colors.ink3, fontSize: 11.5, fontWeight: "600", textTransform: "uppercase", letterSpacing: 0.3 },
  detailValue: { color: Colors.ink, fontSize: 12.5, fontWeight: "500", flexShrink: 1, textAlign: "right" },
  xfilial: {
    flexDirection: "row", alignItems: "flex-start", gap: 10,
    backgroundColor: "rgba(37,99,235,0.10)",
    borderWidth: 1, borderColor: "rgba(96,165,250,0.3)",
    borderRadius: 12, padding: 14,
    marginTop: 16,
  },
  xfilialTitle: { color: "#bfdbfe", fontSize: 13.5, fontWeight: "700" },
  xfilialBody: { color: "#93c5fd", fontSize: 12.5, marginTop: 4, lineHeight: 19 },
  xfilialBold: { color: "#dbeafe", fontWeight: "700" },
  summaryCard: {
    backgroundColor: "rgba(255,255,255,0.04)",
    borderWidth: 1, borderColor: "rgba(255,255,255,0.08)",
    borderRadius: 14, padding: 16,
  },
  summaryTitle: { color: Colors.ink, fontSize: 13, fontWeight: "700", marginBottom: 12 },
  summarySection: {
    color: Colors.ink3, fontSize: 10.5, fontWeight: "700",
    textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 6,
  },
  summaryRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 4, gap: 10 },
  summaryRowLabel: { color: Colors.ink2, fontSize: 12, flex: 1, minWidth: 0 },
  summaryRowValue: { color: Colors.ink, fontSize: 12, fontWeight: "600" },
  summaryDivider: { height: 1, backgroundColor: "rgba(255,255,255,0.08)", marginVertical: 10 },
  summaryTotal: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    paddingTop: 4,
  },
  summaryTotalLabel: { color: Colors.ink, fontSize: 13.5, fontWeight: "700" },
  summaryTotalValue: { fontSize: 18, fontWeight: "800", letterSpacing: -0.3 },
});

export default Step4Confirm;
