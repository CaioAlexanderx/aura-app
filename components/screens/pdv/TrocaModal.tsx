// ============================================================
// AURA. — PDV · TrocaModal v3 (shell)
//
// 24/05/2026 — REDESIGN v3 (após Davi não conseguir trocar).
// Mockup: Aura/mockup_troca_v3.html
// Memory: projeto_troca_v3_redesign_24mai2026
//
// 25/05/2026 (fix sem-NFC-e):
//   - V2 path: nfce_strategy='per_origin' só quando alguma venda tem
//     has_nfce=true. Senão 'none'.
//
// 26/05/2026 (fix split fiscal):
//   - Passa paymentSplits como prop pro Step5Success montar
//     payments[] array corretamente quando ha split (em vez de
//     paymentMethod singular).
//
// 29/05/2026 (fase2):
//   - idempotency_key gerado uma vez ao abrir o modal (crypto.randomUUID
//     com fallback Math.random). Incluido no payload v1 e v2.
//   - Botao Confirmar desabilitado quando returnEntries.length === 0.
//
// 29/05/2026 (C3):
//   - canConfirm via useMemo — semantica explicita + reatividade correta.
//   - Desabilita quando netAmount > 0 e nenhum split de pagamento
//     preenchido (evita clique-que-falha sem travar troca par-a-par).
//
// 13/06/2026 (Trocar/Devolver):
//   - Textos visíveis "Trocar" → "Trocar / Devolver" (botão, título,
//     cabeçalho e texto de confirmação).
//   - Fix de valoração: unit_price dos itens devolvidos agora usa
//     effectiveUnit = total_price / quantity em vez de unit_price bruto
//     (que ignorava descontos por item). Fallback: se quantity ≤ 0,
//     cai em unit_price.
//
// 04/08/2026 (fix crédito zerado):
//   - effectiveUnitPrice assumia total_price presente, mas os endpoints
//     sales-for-troca e sales-by-product-barcode NÃO devolvem o campo:
//     Number(undefined)=NaN zerava o "Crédito devolução" (fmtBRL trata
//     NaN como 0) e o netAmount NaN desarmava o gate de pagamento da
//     diferença. Novo fallback: total_price ausente/não-numérico → usa
//     unit_price. Caso real: troca Nike 249,99 → crédito "R$ 0,00".
//
// 22/09/2026 (Matcon M4 — "devolução de sobra de obra", docs/
// CONTRACT_MATCON.md §"Devolução de sobra de obra (delta no wizard de
// troca)"):
//   - returned_items[] ganha lot_id (quando o item devolvido veio de um
//     lote) — quantity decimal já viajava como e.returnQty, sem mudança.
//   - Payload ganha settlement ∈ store_credit | refund (inferSettlement),
//     derivado do refundSplits[0].method que o Step4Confirm já mantém —
//     nenhum campo novo de UI, só o que já existia.
//   - devolverValor: estado explícito (era sinal de módulo em
//     troca/types.ts) — o botão âmbar do Step3 ("Não vai levar nada —
//     devolver o valor") passa por onDevolverValor aqui, que limpa
//     newEntries, marca devolverValor e avança; Step4Confirm recebe o
//     boolean e pré-seleciona "Crédito na loja" no mount.
//   - products passa também pro Step2Returns (opcional) — fallback de
//     unit/purchase_factor quando o item da venda não os traz.
//
// 13/10/2026 (vale-troca por QR no cupom — utils/valeTroca.ts):
//   - prop `vale`: o Caixa bipou um QR AURA-TROCA:<venda>. O modal abre,
//     busca a venda direto (sem passar pela busca do Step 1) e já entra no
//     Step 2. Bipar o QR no campo do Step 1 faz o mesmo.
//   - ValeTrocaBanner mostra "lido pelo vale-troca" e o prazo; prazo vencido
//     avisa, não bloqueia. Venda inexistente/de fora do grupo: aviso claro e
//     o Step 1 segue disponível para a busca de sempre.
//   - O resto do fluxo (passos, payload, fiscal) não muda.
//   - 12/11/2026: prazo = dia da venda + prazo da loja que vendeu (o
//     sales-for-troca traz; sem o campo, o da loja ativa). Vencido, a faixa
//     pergunta "Quer trocar mesmo assim?": "Trocar mesmo assim" só registra a
//     resposta, "Não trocar" fecha a Troca. Nunca bloqueia.
//
// 27/10/2026 (troca de pedido da loja online — troca/pedidoOnline.ts):
//   - Pedido da loja online selecionado no Step 1 força o contrato v2: os
//     pedidos vão em original_digital_order_ids[] e seus itens com
//     original_digital_order_id + original_digital_order_item_id
//     (montarOrigensDaTroca). Sem pedido online, payload idêntico ao de antes.
//   - Fiscal: pedido online não tem NFC-e (has_nfce=false) → 'none', como
//     venda sem nota. O backend repõe o estoque do item uma vez só.
//
// 29/10/2026 (incidente Davi Calçados — "não consegue dar descontos/alterar
// preço na troca"): não havia campo nenhum. Agora (troca/descontoDaTroca.ts):
//   - lápis no preço do item novo (Step3) e desconto R$/% da troca (Step4),
//     mesmas regras e teto do Caixa;
//   - newValue = subtotal dos novos − desconto; netAmount sai líquido, e o
//     split simples acompanha quando o valor muda (acertarSplits);
//   - payload v1 e v2: new_items com item_discount e discount_type/
//     discount_value (contrato do POST /pdv/sale). Sem desconto, payload igual.
//
// 17/11/2026 (p-166 — cliente do crédito dentro da troca; mockup "Caixa e
// Troca", Parte 4): o crédito ia sempre para o cliente da venda original, e
// venda sem cliente só dava erro no último passo. Agora (troca/CreditoPara,
// troca/clienteDoCredito):
//   - linha "Crédito para" no passo 3 (Crédito na conta) e no passo 4 (estorno
//     "Crédito conta"), preenchida com o cliente da venda e com "Trocar";
//   - o destino do passo 3 mora aqui (destPasso3), para o rodapé avisar
//     "falta escolher o cliente do crédito" sem travar o Continuar;
//   - no passo 4 só o Confirmar trava, com o motivo no lugar de "Confira e
//     confirme";
//   - o payload v2 leva o customer_id escolhido quando há crédito na conta
//     (sem crédito, o da venda, como antes); 422 CREDITO_EXIGE_CLIENTE e 404
//     CUSTOMER_NOT_FOUND (Aura-backend#1043) viram mensagem clara.
//
// 17/11/2026 (p-167): "+ Novo cliente" na última linha da busca troca o miolo
// do passo pelo formulário (troca/NovoClienteNaTroca), sem segundo modal. O
// passo fica montado e escondido (itens, destino e escolhas no lugar), a
// barra de passos fica, e o rodapé vira "Cancelar / Salvar cliente". Salvou:
// o cliente fica escolhido e a troca segue no mesmo passo. Esc fecha o
// formulário antes de fechar a Troca.
//
// 22/12/2026 (vale-presente): no Finalizar, com diferença a pagar, o vale
// entra como uma linha de payment_splits (contrato v2) e as formas cobrem o
// resto. Compra devolvida que foi paga com vale: o servidor devolve primeiro
// ao mesmo vale; aqui só o resto pede a forma de devolver. É outra coisa que o
// vale-troca acima (`vale`, AURA-TROCA).
// ============================================================
import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import {
  View, Text, Pressable, StyleSheet,
  ActivityIndicator, ScrollView,
} from "react-native";
import { Colors, IS_DARK_MODE } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import { trocaApi } from "@/services/trocaApi";
import { toast } from "@/components/Toast";
import { IS_WEB, webOnly } from "./types";
import { dialogoAbertoNaTela } from "@/hooks/useAtalhosDoCaixa";

import { Step1Search } from "./troca/Step1Search";
import { Step2Returns } from "./troca/Step2Returns";
import { Step3NewItems } from "./troca/Step3NewItems";
import { Step4Confirm, inferFiscalStrategy, canConfirmStep4 } from "./troca/Step4Confirm";
import { Step5Success } from "./troca/Step5Success";
import { ValeTrocaBanner, type ValeNoWizard } from "./troca/ValeTrocaBanner";
import { buscarVendaDoVale } from "./troca/valeTrocaBusca";
import { usePdvSettings } from "@/hooks/usePdvSettings";
import { VALE_TROCA_PRAZO_PADRAO_DIAS, lerPrazoDoValeEmDias } from "@/utils/valeTroca";
import { isPedidoOnline, montarOrigensDaTroca } from "./troca/pedidoOnline";
import { valorUnitDevolvido } from "./troca/devolucaoUtil";
import {
  subtotalDosNovos, descontoDaTroca, camposDoDesconto, itemNovoDoPayload,
  acertarSplits, type TipoDesconto,
} from "./troca/descontoDaTroca";
import { mensagemDaConfirmacao, type DescontoManual } from "@/utils/descontoManual";
import { CreditoPara } from "./troca/CreditoPara";
import { NovoClienteNaTroca } from "./troca/NovoClienteNaTroca";
import {
  clienteDaVenda, clienteEfetivo, temCreditoNaConta, erroDoClienteDaTroca,
  type EscolhaDoCliente,
} from "./troca/clienteDoCredito";
import { TEXTOS_DO_CLIENTE } from "./troca/textosDoCliente";
import type { Dest } from "./troca/Step3NewItems";
import { ValeNaTroca } from "./troca/ValeNaTroca";
import type { ValeDoCaixa } from "./ValePresenteBox";
import { useValeNoCaixa } from "@/hooks/useValeNoCaixa";
import { linhaDoValeNaTroca } from "@/services/valePresenteApi";
import { avisoDoErro, ehErroDoVale, repartirVales, textosDoAviso, type ValeEmUso } from "@/utils/valePresente";
import { parteQueVoltaParaOVale } from "@/utils/valePresentePapel";

import type {
  Step, SelectedSaleRow, ReturnEntry, NewEntry,
  PaymentSplit, RefundSplit, CustomerAddress,
} from "./troca/types";
import { fmtBRL } from "./troca/types";
import { EMPTY_ADDRESS } from "./troca/AddressForm";

type StepV3 = 1 | 2 | 3 | 4 | 5;

const STEP_LABELS_V3: Record<Exclude<StepV3, 5>, string> = {
  1: "Venda",
  2: "Devolver",
  3: "Levar",
  4: "Finalizar",
};

type Props = {
  visible: boolean;
  companyId: string;
  products: any[];
  onClose: () => void;
  onSuccess?: (result: any) => void;
  /** 13/10/2026: vale-troca lido no Caixa (QR do cupom). Abre o modal com a
   *  venda carregada, no passo 2. */
  vale?: { saleId: string } | null;
};

// Gera idempotency_key usando crypto.randomUUID quando disponivel,
// com fallback para Math.random + timestamp (nao criptografico mas
// suficiente para dedup de troca no mesmo modal).
function genIdempotencyKey(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return Math.random().toString(36).slice(2) + Date.now().toString(36);
  }
}

// Calcula o preço unitário efetivo de um item devolvido.
// Usa total_price / quantity para capturar descontos por item.
// Fallbacks para unit_price:
//   - quantity inválido (≤ 0);
//   - total_price ausente/não-numérico (04/08/2026): os endpoints
//     sales-for-troca e sales-by-product-barcode não devolvem o campo —
//     Number(undefined)=NaN zerava o crédito da devolução na UI e
//     propagava NaN pro netAmount, desarmando o gate de pagamento.
// 19/11/2026 (INC-2026-11-19-01): com `valor_pago_unit` do backend (o que a
// cliente pagou, já com o desconto da venda inteira), vale ele; o cálculo
// acima fica de fallback para backend antigo (devolucaoUtil.valorUnitDevolvido).
function effectiveUnitPrice(item: { unit_price: number; total_price?: number | null; quantity: number; valor_pago_unit?: number | null }): number {
  const qty = Number(item.quantity);
  if (!qty || qty <= 0) return valorUnitDevolvido(item, Number(item.unit_price));
  const total = Number(item.total_price);
  if (item.total_price == null || !Number.isFinite(total)) return valorUnitDevolvido(item, Number(item.unit_price));
  return valorUnitDevolvido(item, total / qty);
}

// 22/09/2026 (M4 — docs/CONTRACT_MATCON.md §"Devolução de sobra de obra
// (delta no wizard de troca)"): settlement ∈ store_credit | refund só
// existe quando a troca DEVOLVE valor ao cliente (netAmount < 0) — troca
// par-a-par ou cliente pagando diferença não tem settlement, a chave nem
// entra no payload. crediario_credito no Step4Confirm é o "Crédito na
// loja" (vale do crediário) -> store_credit; qualquer outro método de
// estorno (dinheiro/pix/cartao_estorno/vale) é dinheiro saindo do caixa
// -> refund.
function inferSettlement(
  netAmount: number,
  refundSplits: RefundSplit[]
): "store_credit" | "refund" | undefined {
  if (netAmount >= 0) return undefined;
  const method = refundSplits[0]?.method;
  if (!method) return undefined;
  return method === "crediario_credito" ? "store_credit" : "refund";
}

export function TrocaModal({
  visible, companyId, products, onClose, onSuccess, vale,
}: Props) {
  const [step, setStep] = useState<StepV3>(1);
  const [submitting, setSubmitting] = useState(false);

  const [selectedSales, setSelectedSales] = useState<SelectedSaleRow[]>([]);
  const [returnEntries, setReturnEntries] = useState<ReturnEntry[]>([]);
  const [newEntries, setNewEntries] = useState<NewEntry[]>([]);
  const [paymentSplits, setPaymentSplits] = useState<PaymentSplit[]>([]);
  const [refundSplits, setRefundSplits] = useState<RefundSplit[]>([]);
  const [customerAddress, setCustomerAddress] = useState<CustomerAddress>(EMPTY_ADDRESS);
  // idempotency_key: gerado uma vez por abertura do modal.
  const [idempotencyKey, setIdempotencyKey] = useState<string>("");
  // 22/09/2026 (M4) — true quando o cliente veio pelo botão âmbar "Não vai
  // levar nada — devolver o valor" do Step3. Step4Confirm usa isso pra
  // pré-selecionar "Crédito na loja" no mount. Estado explícito do wizard
  // (era sinal de módulo em troca/types.ts).
  const [devolverValor, setDevolverValor] = useState(false);
  // 29/10/2026: desconto R$/% da troca (mesmo seletor do Caixa).
  const [discountType, setDiscountType] = useState<TipoDesconto>("%");
  const [discountValue, setDiscountValue] = useState("");
  // 17/11/2026 (p-166): destino do passo 3 e o cliente escolhido para o
  // crédito (undefined = segue o da venda original).
  const [destPasso3, setDestPasso3] = useState<Dest>("outro");
  const [escolhaDoCliente, setEscolhaDoCliente] = useState<EscolhaDoCliente>(undefined);
  // 17/11/2026 (p-167): formulário "Novo cliente" aberto no lugar do passo
  // (com o que foi digitado na busca) e o último cliente cadastrado aqui.
  const [novoCliente, setNovoCliente] = useState<{ busca: string } | null>(null);
  const [clienteSalvoId, setClienteSalvoId] = useState<string | null>(null);

  const [successResult, setSuccessResult] = useState<any | null>(null);
  const [showExitConfirm, setShowExitConfirm] = useState(false);

  // 13/10/2026 (vale-troca): a venda lida pelo QR, o aviso de venda não
  // encontrada e o "carregando". valeReq descarta resposta de leitura antiga.
  const [valeLido, setValeLido] = useState<ValeNoWizard | null>(null);
  const [valeAviso, setValeAviso] = useState<string | null>(null);
  const [valeCarregando, setValeCarregando] = useState(false);
  // O vale vindo do Caixa já foi resolvido (achou ou não)? Antes disso o modal
  // não monta a busca do passo 1 — seria uma consulta à toa por baixo da leitura.
  const [valeResolvido, setValeResolvido] = useState(false);
  const valeReq = useRef(0);
  // Prazo da loja ativa: só vale quando o backend não manda o da venda.
  const { settings: pdvDaLoja } = usePdvSettings();
  // Em ref: as configurações chegando depois não podem reabrir o vale já lido.
  const prazoDaLojaDias = useRef(VALE_TROCA_PRAZO_PADRAO_DIAS);
  prazoDaLojaDias.current = lerPrazoDoValeEmDias(pdvDaLoja);

  const returnedValue = useMemo(
    () => returnEntries.reduce((s, e) => s + e.returnQty * effectiveUnitPrice(e.item), 0),
    [returnEntries]
  );
  // 29/10/2026: subtotal dos novos (preço da tela, já com o lápis) menos o
  // desconto da troca. newValue é o que a troca cobra pelos itens novos.
  const newSubtotal = useMemo(() => subtotalDosNovos(newEntries), [newEntries]);
  // 12/11/2026: até 100% (antes, teto silencioso de 50%), com confirmação
  // acima de 50% — a mesma regra do Caixa (utils/descontoManual).
  const descontoTroca = useMemo(
    () => descontoDaTroca(newSubtotal, discountType, discountValue),
    [newSubtotal, discountType, discountValue]
  );
  const discountAmount = descontoTroca.valor;
  const descontoConfirmadoRef = useRef<string | null>(null);
  const [, setDescontoConfirmado] = useState<string | null>(null);
  const [perguntaDoDesconto, setPerguntaDoDesconto] = useState<DescontoManual | null>(null);
  const perguntadoAoDigitarRef = useRef<string | null>(null);
  const continuarDepoisDoDescontoRef = useRef<null | (() => void)>(null);
  const descontoPendente = descontoTroca.precisaConfirmar && descontoConfirmadoRef.current !== descontoTroca.chave;
  function pedirConfirmacaoDoDesconto(continuar?: () => void): boolean {
    if (!descontoTroca.precisaConfirmar || descontoConfirmadoRef.current === descontoTroca.chave) return true;
    continuarDepoisDoDescontoRef.current = continuar || null;
    setPerguntaDoDesconto(descontoTroca);
    return false;
  }
  function zerarConfirmacaoDoDesconto() {
    descontoConfirmadoRef.current = null;
    perguntadoAoDigitarRef.current = null;
    continuarDepoisDoDescontoRef.current = null;
    setDescontoConfirmado(null);
    setPerguntaDoDesconto(null);
  }
  const confirmacaoDoDesconto = {
    aberta: !!perguntaDoDesconto,
    mensagem: perguntaDoDesconto ? mensagemDaConfirmacao(perguntaDoDesconto) : "",
    confirmar: function () {
      if (perguntaDoDesconto) {
        descontoConfirmadoRef.current = perguntaDoDesconto.chave;
        setDescontoConfirmado(perguntaDoDesconto.chave);
      }
      setPerguntaDoDesconto(null);
      const continuar = continuarDepoisDoDescontoRef.current;
      continuarDepoisDoDescontoRef.current = null;
      if (continuar) continuar();
    },
    voltar: function () {
      continuarDepoisDoDescontoRef.current = null;
      setPerguntaDoDesconto(null);
    },
    aoTerminarDeDigitar: function () {
      if (!descontoTroca.precisaConfirmar || perguntadoAoDigitarRef.current === descontoTroca.chave) return;
      perguntadoAoDigitarRef.current = descontoTroca.chave;
      pedirConfirmacaoDoDesconto();
    },
  };
  const newValue = useMemo(
    () => parseFloat((newSubtotal - discountAmount).toFixed(2)),
    [newSubtotal, discountAmount]
  );
  const netAmount = useMemo(
    () => parseFloat((newValue - returnedValue).toFixed(2)),
    [newValue, returnedValue]
  );

  // 22/12/2026 (vale-presente): os vales lidos ficam com a troca; quanto cada
  // um paga sai da diferença de agora. `netDasFormas` é o que as formas de
  // pagamento (> 0) ou de estorno (< 0) ainda cobrem.
  const [valesLidos, setValesLidos] = useState<ValeEmUso[]>([]);
  const usadoDeCadaVale = useMemo(() => repartirVales(valesLidos, Math.max(0, netAmount)), [valesLidos, netAmount]);
  const valorDoVale = parseFloat(usadoDeCadaVale.reduce((t, v) => t + v, 0).toFixed(2));
  const devolvidoPorVenda = useMemo(() => selectedSales.map((v) => ({
    devolvido: returnEntries.filter((e) => e.saleId === v.id).reduce((t, e) => t + e.returnQty * effectiveUnitPrice(e.item), 0),
    vale: v.vale_presente_devolve,
  })), [selectedSales, returnEntries]);
  const voltaParaOVale = useMemo(() => parteQueVoltaParaOVale(Math.max(0, -netAmount), devolvidoPorVenda), [netAmount, devolvidoPorVenda]);
  const netDasFormas = parseFloat((netAmount - valorDoVale + voltaParaOVale.total).toFixed(2));
  const valePresente = useValeNoCaixa({
    companyId, ligado: visible, valesLidos, setValesLidos, usadoDeCadaVale, faltaDosProdutos: Math.max(0, netDasFormas),
  });
  const valeNoFinalizar: ValeDoCaixa = {
    ...valePresente,
    podeVender: false, validoAte: "", vender: () => false, carrinhoVazio: false, aPagar: Math.max(0, netDasFormas),
  };
  const zerarVale = () => { setValesLidos([]); valePresente.reiniciar(); };

  useEffect(() => {
    if (!visible) {
      zerarVale();
      setStep(1);
      setSelectedSales([]);
      setReturnEntries([]);
      setNewEntries([]);
      setPaymentSplits([]);
      setRefundSplits([]);
      setCustomerAddress(EMPTY_ADDRESS);
      setSuccessResult(null);
      setSubmitting(false);
      setShowExitConfirm(false);
      setIdempotencyKey("");
      setDevolverValor(false);
      setDiscountType("%");
      setDiscountValue("");
      setDestPasso3("outro");
      setEscolhaDoCliente(undefined);
      setNovoCliente(null);
      setClienteSalvoId(null);
      zerarConfirmacaoDoDesconto();
      valeReq.current++;
      setValeLido(null);
      setValeAviso(null);
      setValeCarregando(false);
      setValeResolvido(false);
    } else {
      // Gera chave uma unica vez ao abrir.
      setIdempotencyKey(genIdempotencyKey());
    }
  }, [visible]);

  // 13/10/2026 (vale-troca): carrega a venda do QR e pula para o passo 2.
  // Chamado pelo Caixa (prop `vale`) e pelo campo do Step 1 (QR bipado com o
  // modal já aberto).
  const abrirVale = useCallback(async (saleId: string) => {
    const req = ++valeReq.current;
    setValeCarregando(true);
    setValeAviso(null);
    const r = await buscarVendaDoVale(companyId, saleId, new Date(), prazoDaLojaDias.current);
    if (req !== valeReq.current) return;
    // Ordem importa: "carregando" só cai por último, com o passo já trocado —
    // sem lote automático de estado (teste/legado) o passo 1 não monta por um
    // instante e dispara a busca de vendas recentes à toa.
    if (!r.ok) {
      setValeLido(null);
      setValeAviso(r.mensagem);
      setStep(1);
      setValeCarregando(false);
      setValeResolvido(true);
      return;
    }
    setReturnEntries([]);
    setNewEntries([]);
    setSelectedSales([{ ...r.venda, items: r.venda.items || [] } as SelectedSaleRow]);
    setValeLido({
      saleId: r.venda.id,
      prazoAte: r.prazoAte,
      vencido: r.vencido,
      filial: r.venda.is_cross_filial ? r.venda.company_name : null,
    });
    setStep(2);
    setValeCarregando(false);
    setValeResolvido(true);
  }, [companyId]);

  const valeDoCaixa = vale?.saleId || null;
  const lendoVale = valeCarregando || (!!valeDoCaixa && !valeResolvido);
  useEffect(() => {
    if (visible && valeDoCaixa) abrirVale(valeDoCaixa);
  }, [visible, valeDoCaixa, abrirVale]);

  useEffect(() => {
    const ids = new Set(selectedSales.map((s) => s.id));
    setReturnEntries((prev) => prev.filter((e) => ids.has(e.saleId)));
  }, [selectedSales]);

  // 17/11/2026 (p-166): trocou a venda original, o cliente volta a ser o dela.
  const vendaPrincipalId = selectedSales[0]?.id || null;
  useEffect(() => {
    setEscolhaDoCliente(undefined);
  }, [vendaPrincipalId]);

  const clienteDoCredito = clienteEfetivo(escolhaDoCliente, selectedSales);
  const clienteDaVendaOriginal = clienteDaVenda(selectedSales);
  const creditoNaConta = temCreditoNaConta(refundSplits);
  const faltaClienteDoCredito = creditoNaConta && !clienteDoCredito;

  // 22/09/2026 (M4) — se o cliente marcou "não vai levar nada" e depois
  // volta pro Step3 e acaba levando algo, o destino "Crédito na loja" não
  // faz mais sentido pré-selecionado; solta a flag.
  useEffect(() => {
    if (newEntries.length > 0 && devolverValor) setDevolverValor(false);
  }, [newEntries.length, devolverValor]);

  // 29/10/2026: o valor a pagar/devolver mudou (desconto, preço, item) — o
  // split simples acompanha; dividido em várias formas, a vendedora escolhe
  // de novo. Sem isso o Confirmar travava em "Soma dos pagamentos não bate".
  useEffect(() => {
    const r = acertarSplits(netDasFormas, paymentSplits, refundSplits);
    if (r.paymentSplits !== paymentSplits) setPaymentSplits(r.paymentSplits);
    if (r.refundSplits !== refundSplits) setRefundSplits(r.refundSplits);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [netDasFormas]);

  const canAdvance = useCallback((): boolean => {
    if (step === 1) return selectedSales.length > 0;
    if (step === 2) return returnEntries.length > 0;
    if (step === 3) return returnEntries.length > 0 || newEntries.length > 0;
    return false;
  }, [step, selectedSales.length, returnEntries.length, newEntries.length]);

  // C3: canConfirm via useMemo — semantica explicita, reatividade correta.
  // Desabilita quando netAmount > 0 e nenhum split de pagamento preenchido
  // (evita clique-que-falha sem travar troca par-a-par ou com estorno).
  const canConfirm = useMemo(() => {
    if (submitting || returnEntries.length === 0) return false;
    // Se cliente deve pagar diferenca e nao ha nenhum split de pagamento,
    // o botao desabilita — evita clique-que-falha sem atrapalhar troca par-a-par.
    if (netDasFormas > 0.005 && (!Array.isArray(paymentSplits) || paymentSplits.length === 0)) {
      return false;
    }
    // 17/11/2026 (p-166): crédito na conta sem cliente não confirma.
    if (faltaClienteDoCredito) return false;
    return true;
  }, [submitting, returnEntries.length, netDasFormas, paymentSplits, faltaClienteDoCredito]);

  const next = useCallback(() => {
    setStep((s) => (Math.min(4, s + 1) as StepV3));
  }, []);
  const prev = useCallback(() => {
    setStep((s) => (Math.max(1, s - 1) as StepV3));
  }, []);

  // 22/09/2026 (M4) — botão âmbar do Step3 ("Não vai levar nada —
  // devolver o valor"): limpa o carrinho da troca (mesmo efeito dos
  // cards "Crédito"/"Dinheiro"), marca devolverValor e avança pro
  // Step4Confirm, que pré-seleciona "Crédito na loja".
  const handleDevolverValor = useCallback(() => {
    setNewEntries((prev) => (prev.length > 0 ? [] : prev));
    setDevolverValor(true);
    next();
  }, [next]);

  const temPedidoOnline = selectedSales.some(isPedidoOnline);
  function shouldUseV2(): boolean {
    // 27/10/2026: pedido da loja online só existe no contrato v2.
    if (temPedidoOnline) return true;
    // 22/12/2026: vale-presente (usado ou devolvido) só existe no contrato v2.
    if (valorDoVale > 0 || selectedSales.some((v) => !!v.vale_presente_devolve)) return true;
    if (selectedSales.length > 1) return true;
    if (paymentSplits.length > 1) return true;
    if (refundSplits.length > 1) return true;
    if (refundSplits.some((r) => r.method === "crediario_credito" || r.method === "vale")) return true;
    return false;
  }
  function hasRealSaleItemIds(): boolean {
    return returnEntries.every((e) =>
      e.item.id && !String(e.item.id).startsWith("synth-")
    );
  }

  async function handleSubmit() {
    if (returnEntries.length === 0 && newEntries.length === 0) {
      toast.error("Adicione ao menos um item devolvido ou novo");
      return;
    }
    // 12/11/2026: desconto acima de 50% sem confirmação não vai para a troca.
    if (!pedirConfirmacaoDoDesconto(function () { handleSubmit(); })) return;

    const fiscal = inferFiscalStrategy(selectedSales, returnEntries);

    const validation = canConfirmStep4({
      netAmount: netDasFormas, paymentSplits, refundSplits,
      fiscalStrategy: fiscal.strategy, customerAddress,
    });
    if (!validation.ok) {
      const blocking = validation.reason || "";
      const isAddressOnly = /endere|cep|rua|bairro|cidade/i.test(blocking);
      if (!isAddressOnly) {
        toast.error(blocking);
        return;
      }
    }
    if (faltaClienteDoCredito) {
      toast.error(TEXTOS_DO_CLIENTE.rodapeTravado);
      return;
    }

    const anyHasNfce = selectedSales.some((s) => s.has_nfce === true);
    // Garante que temos uma chave valida (caso algo tenha zerado o estado).
    const iKey = idempotencyKey || genIdempotencyKey();

    const v2 = shouldUseV2();
    // 29/10/2026: desconto da troca (vazio sem desconto — payload de sempre).
    const desconto = camposDoDesconto(discountType, discountValue, discountAmount);
    setSubmitting(true);
    try {
      let result: any;
      if (v2) {
        if (!hasRealSaleItemIds()) {
          toast.error("Servidor desatualizado — faça uma troca por venda original.");
          setSubmitting(false);
          return;
        }
        // 27/10/2026: com pedido da loja online, origens e itens devolvidos
        // são divididos entre venda do Caixa e pedido (pedidoOnline.ts).
        const origensComPedido = temPedidoOnline
          ? montarOrigensDaTroca(selectedSales, returnEntries as any, (e: any) => effectiveUnitPrice(e.item))
          : null;
        result = await trocaApi.createV2(companyId, {
          original_sale_ids: origensComPedido
            ? origensComPedido.original_sale_ids
            : selectedSales.map((s) => s.id),
          original_digital_order_ids: origensComPedido ? origensComPedido.original_digital_order_ids : undefined,
          returned_items: origensComPedido ? origensComPedido.returned_items : returnEntries.map((e) => ({
            original_sale_id: e.saleId,
            original_sale_item_id: e.item.id,
            product_id: e.item.product_id,
            variant_id: (e.item as any).variant_id || null,
            quantity: e.returnQty,
            // Fix 13/06/2026: usa preço efetivo líquido (total_price / quantity)
            // em vez de unit_price bruto, que ignorava descontos por item.
            // Antes: Number(e.item.unit_price)
            // Depois: effectiveUnitPrice({ unit_price, total_price, quantity })
            unit_price: effectiveUnitPrice(e.item),
            product_name_snapshot: (e.item as any).product_name || e.item.product_name_snapshot,
            // 22/09/2026 (M4): volta ao saldo do lote de origem quando a
            // venda/devolução trouxer lot_id (troca/types.ts,
            // ReturnableSaleItemExtra). Omitido (não null) quando ausente.
            lot_id: (e.item as any).lot_id || undefined,
          })),
          // 29/10/2026: lápis vira item_discount (descontoDaTroca.ts).
          new_items: newEntries.map(itemNovoDoPayload),
          ...desconto,
          // 22/12/2026: o vale-presente primeiro; as formas pagam o resto.
          payment_splits: netAmount > 0 ? [
            ...valesLidos.map((v, i) => linhaDoValeNaTroca(v.vale, usadoDeCadaVale[i] || 0, v.aceitarVencido)).filter((l) => l.amount > 0),
            ...paymentSplits,
          ] : undefined,
          refund_splits: netAmount < 0 ? refundSplits : undefined,
          // 17/11/2026 (p-166): com crédito na conta, o cliente escolhido na
          // linha "Crédito para"; sem crédito, o da venda, como antes.
          customer_id: (creditoNaConta ? clienteDoCredito?.id : selectedSales[0]?.customer_id) || undefined,
          customer_address: undefined,
          nfce_strategy: anyHasNfce ? "per_origin" : "none",
          idempotency_key: iKey,
          // 22/09/2026 (M4): ver inferSettlement acima.
          settlement: inferSettlement(netAmount, refundSplits),
        } as any);
      } else {
        const sale = selectedSales[0];
        const paymentMethod = netAmount > 0
          ? (paymentSplits[0]?.method || "dinheiro")
              .replace("cartao_credito", "cartao")
              .replace("cartao_debito", "debito")
          : (refundSplits[0]?.method || "dinheiro").replace("cartao_estorno", "cartao");

        result = await trocaApi.create(companyId, {
          original_sale_id: sale.id,
          returned_items: returnEntries.map((e) => ({
            product_id: e.item.product_id,
            variant_id: (e.item as any).variant_id,
            quantity: e.returnQty,
            // Fix 13/06/2026: usa preço efetivo líquido (total_price / quantity)
            // em vez de unit_price bruto, que ignorava descontos por item.
            // Antes: Number(e.item.unit_price)
            // Depois: effectiveUnitPrice({ unit_price, total_price, quantity })
            unit_price: effectiveUnitPrice(e.item),
            product_name_snapshot: (e.item as any).product_name || e.item.product_name_snapshot,
            // 22/09/2026 (M4): ver comentário na v2 acima.
            lot_id: (e.item as any).lot_id || undefined,
          })),
          new_items: newEntries.map(itemNovoDoPayload),
          ...desconto,
          payment_method: netAmount !== 0 ? paymentMethod : undefined,
          customer_id: sale.customer_id || undefined,
          // 17/11/2026 (b-troca-prazo-nfce): o servidor decide pelo prazo de
          // cancelamento da UF (per_origin), igual à v2. Antes ia
          // cancel_reissue explícito com venda de menos de 24 h e a SEFAZ
          // recusava o cancelamento depois de 30 min.
          nfce_strategy: anyHasNfce && fiscal.strategy !== "none" ? "per_origin" : "none",
          customer_address: undefined,
          idempotency_key: iKey,
          // 22/09/2026 (M4): ver inferSettlement acima.
          settlement: inferSettlement(netAmount, refundSplits),
        } as any);
      }

      setSuccessResult(result);
      setStep(5);
      onSuccess?.(result);
    } catch (e: any) {
      // 17/11/2026 (p-166): cliente do crédito recusado pelo servidor.
      const doCliente = erroDoClienteDaTroca(e);
      if (doCliente) {
        if (doCliente.limparEscolha) { setEscolhaDoCliente(null); setClienteSalvoId(null); }
        toast.error(doCliente.mensagem);
        return;
      }
      // 22/12/2026: o vale foi recusado. Lê de novo: a caixa mostra o porquê
      // e o que já estava na troca fica no lugar.
      if (ehErroDoVale(e)) {
        toast.error(String(e?.data?.error || "").trim() || textosDoAviso(avisoDoErro(e)).titulo);
        void valePresente.conferirDeNovo();
        return;
      }
      toast.error(e?.message || "Erro ao registrar troca / devolução");
    } finally {
      setSubmitting(false);
    }
  }

  // Troca em andamento = ha selecao/itens e ainda nao concluiu (step < 5).
  const hasProgress =
    step < 5 &&
    (selectedSales.length > 0 || returnEntries.length > 0 || newEntries.length > 0);
  const requestClose = () => {
    if (hasProgress) setShowExitConfirm(true);
    else onClose();
  };

  // 17/11/2026 (p-154): Esc fecha a Troca pelo mesmo caminho do X (com troca
  // em andamento, pergunta antes). Com a pergunta na tela, Esc é "Continuar".
  // Janela de diálogo aberta por cima (Modal): o Esc é dela.
  const novoClienteAberto = !!novoCliente && step !== 5;
  const escRef = useRef({ requestClose, showExitConfirm, submitting, novoClienteAberto });
  escRef.current = { requestClose, showExitConfirm, submitting, novoClienteAberto };
  useEffect(() => {
    if (!visible || !IS_WEB || typeof window === "undefined") return;
    function aoTecla(e: KeyboardEvent) {
      if (e.key !== "Escape" || e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey) return;
      if (dialogoAbertoNaTela() || escRef.current.submitting) return;
      e.preventDefault();
      if (escRef.current.showExitConfirm) setShowExitConfirm(false);
      // 17/11/2026 (p-167): com o "Novo cliente" aberto, Esc volta para a troca.
      else if (escRef.current.novoClienteAberto) setNovoCliente(null);
      else escRef.current.requestClose();
    }
    window.addEventListener("keydown", aoTecla);
    return () => window.removeEventListener("keydown", aoTecla);
  }, [visible]);

  if (!visible) return null;

  const panelWeb = webOnly({
    background: IS_DARK_MODE ? "rgba(18,10,35,0.98)" : "rgba(255,255,255,0.98)",
    backdropFilter: "blur(20px)",
    WebkitBackdropFilter: "blur(20px)",
    border: "1px solid rgba(124,58,237,0.3)",
    boxShadow: IS_DARK_MODE
      ? "0 24px 60px -10px rgba(0,0,0,0.7)"
      : "0 24px 60px -10px rgba(124,58,237,0.22)",
  });

  let footerInfo = "";
  if (step === 1) {
    footerInfo = selectedSales.length === 0
      ? "Busque ou escolha uma venda recente"
      : `${selectedSales.length} ${selectedSales.length === 1 ? "venda" : "vendas"} · ${fmtBRL(selectedSales.reduce((s, r) => s + r.total_amount, 0))}`;
  } else if (step === 2) {
    footerInfo = returnEntries.length === 0
      ? "Marque os itens que o cliente devolveu"
      : `Devolvendo ${returnEntries.length} ${returnEntries.length === 1 ? "item" : "itens"} · ${fmtBRL(returnedValue)}`;
  } else if (step === 3) {
    if (netAmount > 0) footerInfo = `Cliente paga ${fmtBRL(netAmount)}`;
    else if (netAmount < 0) footerInfo = `Loja devolve ${fmtBRL(-netAmount)}`;
    else footerInfo = "Troca par-a-par (sem diferenca)";
    // 17/11/2026 (p-166): o passo 3 deixa seguir, mas avisa.
    if (destPasso3 === "credito") {
      footerInfo += " · " + (clienteDoCredito
        ? TEXTOS_DO_CLIENTE.rodapeCreditoPara(clienteDoCredito.name)
        : TEXTOS_DO_CLIENTE.rodapeFaltaCliente);
    }
  } else if (step === 4) {
    footerInfo = "Confira e confirme";
  }
  const rodapeTravado = step === 4 && faltaClienteDoCredito;
  // Valor do crédito para o texto do formulário "Novo cliente".
  const valorDoCredito = refundSplits
    .filter((r) => r.method === "crediario_credito")
    .reduce((t, r) => t + (Number(r.amount) || 0), 0) || Math.max(0, -netAmount);

  // 17/11/2026 (p-166): a mesma linha "Crédito para" nos passos 3 e 4.
  function linhaCreditoPara(nota?: string) {
    return (
      <CreditoPara
        cliente={clienteDoCredito}
        daVendaOriginal={!!clienteDoCredito && !!clienteDaVendaOriginal && clienteDoCredito.id === clienteDaVendaOriginal.id}
        onEscolher={(c) => { setEscolhaDoCliente(c); setClienteSalvoId(null); }}
        nota={nota}
        // 17/11/2026 (p-167): "+ Novo cliente" na última linha da busca.
        onNovoCliente={(busca) => setNovoCliente({ busca })}
        salvoAgora={!!clienteDoCredito && clienteDoCredito.id === clienteSalvoId}
      />
    );
  }

  return (
    <View style={s.overlay}>
      <Pressable style={s.backdrop} onPress={step === 5 ? undefined : requestClose} />
      <View style={[s.panel, IS_WEB ? (panelWeb as any) : { backgroundColor: Colors.bg3 }]}>

        <View style={s.header}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <View style={s.headerIco}>
              <Icon name="repeat" size={16} color="#a78bfa" />
            </View>
            <View>
              <Text style={s.headerTitle}>
                {step === 5 ? "Concluido" : "Trocar / Devolver"}
              </Text>
              <Text style={s.headerSub}>
                {step === 1 && "Encontre a venda original — em qualquer filial do grupo"}
                {step === 2 && "Marque o que o cliente esta devolvendo"}
                {step === 3 && "Adicione itens novos ou pule para fazer so a devolução"}
                {step === 4 && "NF-e e estoque cuidados automaticamente"}
                {step === 5 && "NF-e emitida · Estoque atualizado · Caixa registrado"}
              </Text>
            </View>
          </View>
          <Pressable onPress={requestClose} style={s.closeBtn}>
            <Icon name="x" size={16} color={Colors.ink3} />
          </Pressable>
        </View>

        {step !== 5 && (
          <View style={s.stepBar}>
            {([1, 2, 3, 4] as const).map((n, idx) => {
              const done = step > n;
              const active = step === n;
              return (
                <View key={n} style={s.stepItem}>
                  <View style={[s.stepDot, done && s.stepDotDone, active && s.stepDotActive]}>
                    {done
                      ? <Icon name="check" size={10} color="#fff" />
                      : <Text style={[s.stepDotTxt, active && { color: "#fff" }]}>{n}</Text>}
                  </View>
                  <Text
                    style={[
                      s.stepLabel,
                      (active || done) && { color: active ? "#a78bfa" : Colors.ink2, fontWeight: active ? "700" : "500" },
                    ]}
                    numberOfLines={1}
                  >
                    {n === 3 ? "Levar (opcional)" : STEP_LABELS_V3[n]}
                  </Text>
                  {idx < 3 && <View style={[s.stepSep, done && { backgroundColor: "rgba(124,58,237,0.4)" }]} />}
                </View>
              );
            })}
          </View>
        )}

        {step !== 5 && (
          <ValeTrocaBanner
            carregando={lendoVale}
            aviso={valeAviso}
            vale={valeLido}
            onTrocarMesmoAssim={() => setValeLido((v) => (v ? { ...v, aceitoForaDoPrazo: true } : v))}
            onNaoTrocar={onClose}
          />
        )}

        {novoClienteAberto && (
          <NovoClienteNaTroca
            companyId={companyId}
            valorDoCredito={valorDoCredito}
            busca={novoCliente!.busca}
            onCancelar={() => setNovoCliente(null)}
            onPronto={(c, criado) => {
              setEscolhaDoCliente(c);
              setClienteSalvoId(criado ? c.id : null);
              setNovoCliente(null);
            }}
          />
        )}

        <ScrollView
          // 17/11/2026 (p-167): escondido, não desmontado, com o formulário aberto.
          style={[s.body, novoClienteAberto && s.escondido]}
          contentContainerStyle={s.bodyContent}
          keyboardShouldPersistTaps="handled"
        >
          {step === 1 && !lendoVale && (
            <Step1Search
              companyId={companyId}
              selectedSales={selectedSales}
              onChangeSelected={(next) => {
                // Mexer na seleção à mão desfaz a origem "vale-troca".
                if (valeLido && !next.some((x) => x.id === valeLido.saleId)) setValeLido(null);
                setValeAviso(null);
                setSelectedSales(next);
              }}
              onVale={abrirVale}
            />
          )}
          {step === 2 && (
            <Step2Returns
              selectedSales={selectedSales}
              returnEntries={returnEntries}
              onChangeEntries={setReturnEntries}
              // 22/09/2026 (M4): fallback de unit/purchase_factor quando o
              // item da venda não os traz — Step2Returns busca por
              // product_id só quando o item não tem o campo (ver ali).
              products={products}
            />
          )}
          {step === 3 && (
            <Step3NewItems
              products={products}
              newEntries={newEntries}
              onChangeEntries={setNewEntries}
              returnedValue={returnedValue}
              newValue={newSubtotal}
              discountAmount={discountAmount}
              netAmount={netAmount}
              onSkip={next}
              // 22/09/2026 (M4): botão âmbar "Não vai levar nada".
              onDevolverValor={handleDevolverValor}
              // 17/11/2026 (p-166): destino aqui e a linha "Crédito para".
              dest={destPasso3}
              onChangeDest={setDestPasso3}
              creditoPara={linhaCreditoPara(TEXTOS_DO_CLIENTE.notaPasso3)}
              // 22/12/2026: se não levar nada, isto volta para o vale-presente.
              voltaParaOVale={parteQueVoltaParaOVale(returnedValue, devolvidoPorVenda)}
            />
          )}
          {step === 4 && (
            <Step4Confirm
              selectedSales={selectedSales}
              returnEntries={returnEntries}
              newEntries={newEntries}
              returnedValue={returnedValue}
              newValue={newValue}
              netAmount={netAmount}
              paymentSplits={paymentSplits}
              refundSplits={refundSplits}
              customerAddress={customerAddress}
              onChangePaymentSplits={setPaymentSplits}
              onChangeRefundSplits={setRefundSplits}
              onChangeAddress={setCustomerAddress}
              // 22/09/2026 (M4): pré-seleciona "Crédito na loja" no mount.
              devolverValor={devolverValor}
              // 29/10/2026: desconto R$/% da troca.
              newSubtotal={newSubtotal}
              discountAmount={discountAmount}
              discountType={discountType}
              discountValue={discountValue}
              onChangeDiscountType={setDiscountType}
              onChangeDiscountValue={setDiscountValue}
              discountConfirm={confirmacaoDoDesconto}
              discountPending={descontoPendente}
              creditoPara={creditoNaConta ? linhaCreditoPara() : null}
              // 22/12/2026: vale-presente.
              vale={<ValeNaTroca vale={valeNoFinalizar} disabled={submitting} />}
              valorDoVale={valorDoVale}
              voltaParaOVale={voltaParaOVale}
              valeNaoUsado={valesLidos.length > 0}
            />
          )}
          {step === 5 && successResult && (
            <Step5Success
              companyId={companyId}
              result={successResult}
              selectedSales={selectedSales}
              returnedValue={returnedValue}
              newValue={newValue}
              netAmount={netAmount}
              paymentSplits={paymentSplits}
              valeNaoUsado={valesLidos.length > 0 && netAmount <= 0}
              pdvSettings={pdvDaLoja as any}
              onClose={onClose}
              onNew={() => {
                zerarVale();
                setStep(1);
                setSelectedSales([]);
                setReturnEntries([]);
                setNewEntries([]);
                setPaymentSplits([]);
                setRefundSplits([]);
                setCustomerAddress(EMPTY_ADDRESS);
                setSuccessResult(null);
                setDiscountType("%");
                setDiscountValue("");
                setDestPasso3("outro");
                setEscolhaDoCliente(undefined);
                setNovoCliente(null);
                setClienteSalvoId(null);
                zerarConfirmacaoDoDesconto();
                setValeLido(null);
                setValeAviso(null);
              }}
            />
          )}
        </ScrollView>

        {step !== 5 && !novoClienteAberto && (
          <View style={s.footer}>
            {rodapeTravado ? (
              <View style={s.footerTravado} testID="troca-rodape-travado">
                <Icon name="alert" size={15} color={Colors.amber} />
                <Text style={s.footerTravadoTxt} numberOfLines={2}>{TEXTOS_DO_CLIENTE.rodapeTravado}</Text>
              </View>
            ) : (
              <Text style={s.footerInfo} numberOfLines={1} testID="troca-rodape-info">{footerInfo}</Text>
            )}
            <View style={s.footerActions}>
              {step > 1 && (
                <Pressable style={s.btnSec} onPress={prev}>
                  <Text style={s.btnSecTxt}>← Voltar</Text>
                </Pressable>
              )}
              {step < 4 && (
                <Pressable
                  style={[s.btnPri, !canAdvance() && { opacity: 0.45 }]}
                  onPress={next}
                  disabled={!canAdvance()}
                >
                  <Text style={s.btnPriTxt}>Continuar →</Text>
                </Pressable>
              )}
              {step === 4 && (
                <Pressable
                  style={[s.btnConfirm, !canConfirm && { opacity: 0.45 }]}
                  onPress={canConfirm ? handleSubmit : undefined}
                  disabled={!canConfirm}
                >
                  {submitting
                    ? <ActivityIndicator size="small" color="#fff" />
                    : (
                      <>
                        <Icon name="check" size={14} color="#fff" />
                        <Text style={s.btnPriTxt}>
                          {newEntries.length === 0 ? "Confirmar devolução" : "Confirmar troca"}
                        </Text>
                      </>
                    )}
                </Pressable>
              )}
            </View>
          </View>
        )}

      </View>

      {showExitConfirm && (
        <View style={s.exitOverlay}>
          <View style={s.exitCard}>
            <Text style={s.exitTitle}>Descartar esta operação?</Text>
            <Text style={s.exitMsg}>
              Você tem uma troca / devolução em andamento. Se sair agora, os itens
              selecionados serão perdidos.
            </Text>
            <View style={s.exitActions}>
              <Pressable style={s.exitStay} onPress={() => setShowExitConfirm(false)}>
                <Text style={s.exitStayTxt}>Continuar</Text>
              </Pressable>
              <Pressable
                style={s.exitLeave}
                onPress={() => { setShowExitConfirm(false); onClose(); }}
              >
                <Text style={s.exitLeaveTxt}>Descartar e sair</Text>
              </Pressable>
            </View>
          </View>
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  overlay: {
    position: "absolute" as any,
    top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: "rgba(0,0,0,0.55)",
    alignItems: "center", justifyContent: "center",
    zIndex: 100, padding: 20,
  },
  backdrop: {
    position: "absolute" as any,
    top: 0, left: 0, right: 0, bottom: 0,
  },
  panel: {
    width: "100%", maxWidth: 960, maxHeight: "94%",
    borderRadius: 18, overflow: "hidden", flexDirection: "column",
  },
  header: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    paddingHorizontal: 22, paddingTop: 18, paddingBottom: 14,
    borderBottomWidth: 1, borderBottomColor: "rgba(124,58,237,0.15)",
  },
  headerIco: {
    width: 32, height: 32, borderRadius: 9,
    backgroundColor: "rgba(124,58,237,0.18)",
    alignItems: "center", justifyContent: "center",
  },
  headerTitle: { fontSize: 17, fontWeight: "700", color: Colors.ink, letterSpacing: -0.2 },
  headerSub: { fontSize: 12, color: Colors.ink3, marginTop: 1 },
  closeBtn: {
    width: 32, height: 32, borderRadius: 8,
    backgroundColor: "rgba(255,255,255,0.05)",
    borderWidth: 1, borderColor: "rgba(255,255,255,0.08)",
    alignItems: "center", justifyContent: "center",
  },
  stepBar: {
    flexDirection: "row", alignItems: "center",
    paddingHorizontal: 22, paddingVertical: 14,
    backgroundColor: "rgba(0,0,0,0.18)",
    borderBottomWidth: 1, borderBottomColor: "rgba(124,58,237,0.1)",
    gap: 6,
  },
  stepItem: { flexDirection: "row", alignItems: "center", gap: 8 },
  stepDot: {
    width: 24, height: 24, borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.06)",
    borderWidth: 1, borderColor: "rgba(255,255,255,0.1)",
    alignItems: "center", justifyContent: "center", flexShrink: 0,
  },
  stepDotActive: { backgroundColor: Colors.violet, borderColor: Colors.violet, shadowColor: Colors.violet, shadowOpacity: 0.4, shadowRadius: 8 },
  stepDotDone: { backgroundColor: "rgba(52,211,153,0.85)", borderColor: "#34d399" },
  stepDotTxt: { color: Colors.ink3, fontSize: 12, fontWeight: "700" },
  stepLabel: { color: Colors.ink3, fontSize: 12.5, fontWeight: "500" },
  stepSep: {
    width: 28, height: 1.5,
    backgroundColor: "rgba(255,255,255,0.1)",
    marginHorizontal: 4,
  },
  body: { flex: 1 },
  escondido: { display: "none" },
  bodyContent: { padding: 22, paddingBottom: 8 },
  footer: {
    paddingHorizontal: 22, paddingVertical: 14,
    borderTopWidth: 1, borderTopColor: "rgba(124,58,237,0.15)",
    backgroundColor: "rgba(0,0,0,0.18)",
    flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12,
  },
  footerInfo: { flex: 1, fontSize: 12.5, color: Colors.ink2, fontWeight: "500" },
  footerTravado: { flex: 1, flexDirection: "row", alignItems: "flex-start", gap: 8, minWidth: 0 },
  footerTravadoTxt: { flex: 1, fontSize: 13, color: Colors.amber, fontWeight: "700", lineHeight: 18 },
  footerActions: { flexDirection: "row", gap: 8, flexShrink: 0 },
  btnPri: {
    backgroundColor: Colors.violet,
    paddingVertical: 11, paddingHorizontal: 20, borderRadius: 10,
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6,
  },
  btnConfirm: {
    backgroundColor: "#10b981",
    paddingVertical: 11, paddingHorizontal: 20, borderRadius: 10,
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8,
    minWidth: 200,
  },
  btnPriTxt: { color: "#fff", fontSize: 13.5, fontWeight: "700" },
  btnSec: {
    backgroundColor: "rgba(255,255,255,0.06)",
    borderWidth: 1, borderColor: "rgba(255,255,255,0.1)",
    paddingVertical: 11, paddingHorizontal: 16, borderRadius: 10,
  },
  btnSecTxt: { color: Colors.ink, fontSize: 13, fontWeight: "500" },
  exitOverlay: {
    position: "absolute" as any,
    top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: "rgba(0,0,0,0.6)",
    alignItems: "center", justifyContent: "center",
    zIndex: 200, padding: 24,
  },
  exitCard: {
    width: "100%", maxWidth: 380, borderRadius: 16, padding: 22,
    backgroundColor: Colors.bg3,
    borderWidth: 1, borderColor: "rgba(124,58,237,0.25)",
  },
  exitTitle: { fontSize: 16, fontWeight: "700", color: Colors.ink, marginBottom: 8 },
  exitMsg: { fontSize: 13, color: Colors.ink2, lineHeight: 19, marginBottom: 18 },
  exitActions: { flexDirection: "row", justifyContent: "flex-end", gap: 10 },
  exitStay: {
    paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10,
    backgroundColor: "rgba(124,58,237,0.18)",
    borderWidth: 1, borderColor: "rgba(124,58,237,0.4)",
  },
  exitStayTxt: { fontSize: 13, fontWeight: "700", color: "#a78bfa" },
  exitLeave: {
    paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10,
    backgroundColor: "rgba(239,68,68,0.12)",
    borderWidth: 1, borderColor: "rgba(239,68,68,0.35)",
  },
  exitLeaveTxt: { fontSize: 13, fontWeight: "700", color: "#f87171" },
});

export default TrocaModal;
