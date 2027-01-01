// ============================================================
// AURA. -- PDV/Caixa · Cart panel (header + body + foot)
// Violet glass hero with big total, items list with qty controls,
// payment chips, summary rows, and Limpar/Orçamento/Finalizar CTAs.
//
// Mai/2026:
//   · Input "CPF na nota" com validação mod-11
//   · Modo "Dividir pagamento" com lista de N entradas (NFC-e payments[])
//   · CartItem ganha lixeira (confirm 2-cliques) + edição inline do preço
//   · CartItem em 2 linhas (1: avatar+nome+total+trash, 2: preço+qty)
//     pra preço/qty/total não competirem por espaço em sidebar estreita
//
// 17/06/2026 (Davi 13-15"): rodapé crescia (pagamento+split+resumo+CPF+
//   hint+CTAs 2 linhas) e empurrava o "Finalizar venda" pra fora da tela.
//   FIX estrutural: tudo que pode crescer (chips, split, resumo, CPF) foi
//   pra DENTRO do ScrollView. O rodapé fixo agora tem só o aviso de bloqueio
//   + a barra de CTAs — então "Finalizar venda" fica SEMPRE visível,
//   independente de altura de tela, zoom, split ou CPF.
//   17/06 (tarde): bloco de checkout ancorado ao FUNDO do scroll (espaçador
//   flex:1 + flexGrow no contentContainer) pra não deixar vazio enorme entre
//   o checkout e o rodapé quando há pouco conteúdo.
//   17/06 (noite): prop `fill` — o "esticar + ancorar no fundo" só vale quando
//   o painel tem altura limitada (desktop). No mobile (sem fill) o carrinho
//   fica em altura natural e a página rola — senão o espaçador estica e cria
//   um vazio gigante (report Davi no zoom 100% / janela estreita).
//
// 29/08/2026 (QA do Caixa):
//   · `finalizeDisabled` virou prop. O caminho visual de bloqueio existia mas
//     nunca era acionado — o pai não passava nada e o botão ficava com cara de
//     clicável mesmo faltando cliente/vendedora/caixa aberto.
//   · `requiredHints` deixou de ser texto morto: cada aviso pode carregar um
//     `onPress` que abre o seletor correspondente.
//
// 22/09/2026 (Matcon M0 — docs/matcon-faseamento-po-ux.md §2):
//   · A quantidade do item passa a ser dirigida pela UNIDADE do produto, e só
//     com `matcon_enabled` ligado. Unidade fracionada (m, m², m³, kg, g, L,
//     ml, ton) → campo decimal mono tabular com o sufixo da unidade ao lado,
//     sem os botões − +, porque ninguém clica 25 vezes pra chegar em 12,5 m².
//     Qualquer outro caso → o stepper de sempre.
//   · Com o toggle on, o teto do stepper sobe de 3 pra 6 dígitos (1.200
//     tijolos cabem). Com o toggle OFF nada muda: stepper e maxLength 3,
//     item por item, unidade por unidade.
//   · QA em produção (22/09): o campo inteiro apagava a vírgula ("0,5" → 5,
//     "12,5" → 125). Agora guarda o separador e, ao sair do campo, corta ali
//     ("12,5" → 12, "0,5" → 0 = não muda) — em toda loja, com ou sem Matcon
//     (parseInteiroDigitado em ./matconQty).
//   · Milheiro (mlh, tijolo/bloco) com o toggle on: o vendedor digita PEÇAS
//     ("500", sufixo "un", sem − e +) e o item guarda milheiro (0,5), que é o
//     que estoque, venda e nota usam. A linha 3 mostra a conta:
//     "500 un = 0,5 mlh · R$ 890,00/mlh → R$ 445,00". Decisão do Caio.
//   · Abaixo do campo decimal, e só quando "arredondar para embalagem" está
//     ligado na config e o produto tem fator de compra, entra a linha
//     "= 6 caixas · 13,92 m² · sobra 1,42 m²". Ela INFORMA — não mexe na
//     quantidade vendida (decisão de produto, registrada no contrato).
//   · O botão "calcular ambiente" do mockup é M3. Não está aqui, nem como
//     placeholder.
//
// 22/09/2026 (Matcon M1 — docs/matcon-faseamento-po-ux.md §3, mockup
// docs/mockups/matcon-modulo.html #carrinho "Salvar orçamento"):
//   · QA em produção (22/09, decisão do Caio): o quarto botão do M1 sobrecarregava
//     o rodapé (4 CTAs numa linha só, "Salvar orç…" truncando). Voltou a três
//     botões sempre — Limpar / Orçamento / Finalizar venda. Com matcon_enabled
//     + onSaveQuote, o botão "Orçamento" passa a SALVAR (onSaveQuote) em vez de
//     imprimir; sem Matcon ele continua imprimindo (onGenerateQuote), igual
//     sempre foi. `onSaveQuote`/`savedQuote`/`savingQuote` continuam OPCIONAIS.
//     Toda a chamada de API/wa.me/markQuoteSent vive em hooks/useMatconQuote.ts;
//     este componente só dispara o handler e mostra o card de sucesso.
//   · Carrinho vazio desabilita o botão (mesma regra do "Finalizar venda").
//   · O card "Orçamento #N salvo" ganhou "Imprimir" (onGenerateQuote, o
//     gerador de sempre) ao lado de "Enviar no WhatsApp" e "Ver orçamentos"
//     (era "Ver na esteira" — texto de tela é língua do lojista).
//
// 22/09/2026 (preço no cartão — docs/mockups/preco-no-cartao.html, telas 3
// e 5). Tudo opcional e só com a opção da loja ligada:
//   · `pricePair`: o par "Dinheiro ou PIX · Cartão" dentro do bloco violeta,
//     logo abaixo do total — o vendedor responde "e no cartão?" sem tocar
//     em nada. O lado do chip escolhido acende. No celular é a única linha
//     a mais (≈ 36px); o rodapé continua Limpar · Orçamento · Finalizar.
//   · item com `otherPrice`: o preço do outro método em cinza, ao lado do
//     unitário ("· cartão R$ 42,20"). Sempre visível, nada de hover.
//   · card do orçamento salvo com os dois totais.
// Sem essas props o painel é byte a byte o de antes.
// ============================================================
import { pedirCursorNaBusca } from "@/hooks/useCursorNaBusca";
import { Fragment, forwardRef, useEffect, useMemo, useRef, useState, type ReactNode, type Ref } from "react";
import { View, Text, Pressable, StyleSheet, ScrollView, Platform, ActivityIndicator, TextInput } from "react-native";
import { Colors, Glass, IS_DARK_MODE } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import { IS_WEB, webOnly, accentForProduct, productLetter, fmtCurrency, fmtInt } from "./types";
import { MerchantLogo, useMerchantBrand } from "./MerchantLogo";
import { validateCpf, maskCpf, onlyDigits } from "@/lib/validators";
import { usePdvSettings } from "@/hooks/usePdvSettings";
import { readMatconSettings } from "@/constants/matcon";
import { parseQtyInput, fmtQty } from "@/utils/matconUnits";
import {
  usaCampoDecimal, qtyMaxLength, fraseDeEmbalagem, usaCalculadoraAmbiente, usaLoteNoItem,
  usaPecasNoMilheiro, unidadesParaMilheiro, milheiroParaUnidades, parseInteiroDigitado,
  fraseDoMilheiro,
} from "./matconQty";
import { nomeDoPagamento, rotuloDoLadoDinheiro, rotuloDoPagamento } from "./rotulosDoCaixa";
import { lerValorDoVale, METODO_VALE, TEXTOS_DO_VALE } from "@/utils/valePresente";
import { DiscountSection, type ConfirmacaoDoDesconto } from "./DiscountSection";
import { FreteSection, type FreteProps } from "./FreteSection";
import { CalculadoraAmbiente } from "@/components/matcon/CalculadoraAmbiente";
import { LoteDoItem } from "@/components/matcon/LotePicker";
import type { LotAllocation } from "@/services/matconApi";
import { useTemTeclado } from "@/hooks/useTemTeclado";
import { ehTaxaOuCouvert, nomeEConta, rotuloDaComanda } from "@/utils/comanda";
import { GuardarMenu } from "./GuardarMenu";
import { contarProdutosDoCarrinho } from "@/utils/contarProdutosDoCarrinho";
import { estadoDoDoc, mascararDoc, mensagemDoDoc } from "@/utils/nfseAutomatica";
import { useLeitorNoCampo } from "@/hooks/useLeitorNoCampo";
import { EtiquetaDeTecla } from "./EtiquetaDeTecla";
import { acaoDoPagamento } from "@/utils/atalhosDoCaixa";
import { TEXTOS_DA_TELA_FINAL as TF } from "./textosDaTelaFinal";

/** 10/11/2026 (NFS-e automática, mockup nfse-cadastro-servico.html, tela 3).
 *  Carrinho com serviço numa loja que emite NFS-e: o "CPF na nota" vira
 *  "CPF ou CNPJ de quem contratou (opcional)", com dígito verificador.
 *  Sempre opcional, inclusive com a emissão automática (decisão do dono em
 *  10/11/2026, como o "CPF na nota" da NFC-e): sem ele a NFS-e sai sem
 *  identificar o cliente; inválido mostra o erro e não vai na nota.
 *  Sem a prop o campo é o "CPF na nota (opcional)" de sempre. */
export type TomadorDoCaixa = {
  temProduto: boolean;
  /** Nome de quem contratou (só sem cliente selecionado). */
  mostrarNome?: boolean;
  nome?: string;
  onNome?: (v: string) => void;
  inputRef?: Ref<TextInput>;
};

export type CartDisplayItem = {
  productId: string;
  productBaseId: string;
  name: string;
  price: number;
  qty: number;
  listPrice?: number;
  // 22/09/2026 (Matcon M0). Os três são opcionais: item sem unidade — que é
  // o caso de todo mundo hoje — renderiza o stepper de sempre.
  unit?: string | null;
  purchaseUnit?: string | null;
  purchaseFactor?: number | null;
  // 22/09/2026 (preço no cartão): preço unitário no OUTRO método e o nome
  // dele ("cartão" / "dinheiro"). Ausente = linha de sempre.
  otherPrice?: number | null;
  otherLabel?: string;
  // 08/11/2026 (De/Por, p-87): preço normal de item em promoção. A linha
  // mostra "de R$ X por R$ Y". Ausente = linha de sempre.
  promoDe?: number;
};

/** Preço no cartão: totais nos dois métodos e qual está valendo. */
export type PricePair = { cash: number; card: number; active: "cash" | "card" | "split"; split?: number };

export type PayChip = { key: string; label: string; icon: string };

/** 22/09/2026 (Matcon M1). Card "Orçamento #N salvo" do rodapé — monta e
 *  controla em hooks/useMatconQuote.ts, o CartPanel só renderiza. */
export type SavedQuoteCard = {
  number: number;
  /** O último salvar foi uma edição: o card diz "atualizado" em vez de "salvo". */
  updated?: boolean;
  /** "29/09" — já formatado (o CartPanel não sabe de fuso/parse de data). */
  validUntilLabel: string;
  total: number;
  /** Preço no cartão: total no cartão do orçamento salvo. */
  cardTotal?: number;
  onSendWhatsApp: () => void;
  onViewEsteira: () => void;
  onDismiss?: () => void;
};

/** Aviso de bloqueio do rodapé. Quando traz `onPress`, o aviso vira botão e
 *  leva direto ao seletor que resolve a pendência (29/08/2026). */
export type RequiredHint = { label: string; onPress?: () => void };

// Mantido isolado de useCart pra evitar dep ciclica e permitir uso standalone.
// `auto` (preço no cartão): a linha "o que falta", que se preenche sozinha.
export type SplitEntry = { method: string; value: number; change?: number; auto?: boolean };

export type PropsDoCarrinho = {
  orderNumber?: string | null;
  items: CartDisplayItem[];
  subtotal: number;
  discountAmount: number;
  total: number;
  /** Soma das quantidades. Mantido por compatibilidade; o topo conta
   *  produtos (linhas) desde o QA de 23/09/2026. */
  itemCount: number;
  payMethods: PayChip[];
  /** Garantia de produto (caixa acima das modalidades). Só com a OS ligada. */
  warrantySlot?: ReactNode;
  /** 17/11/2026 (INC-2026-11-17-03): caixa "Crédito da cliente", logo acima
   *  das modalidades. Ausente = carrinho de sempre. */
  creditoSlot?: ReactNode;
  /** 22/12/2026: vales-presente à venda. Aparecem na lista e somam no total,
   *  mas não são produto: sem quantidade, desconto ou cupom. O valor se edita
   *  na linha, como o preço do produto. */
  vales?: {
    linhas: { id: string; valor: number; detalhe: string }[]; total: number;
    onRemove: (id: string) => void; onChange: (id: string, valor: number) => void;
  } | null;
  /** A venda paga inteira com vale-presente: não há forma a escolher. */
  todaNoVale?: boolean;
  activePay: string;
  onPay: (k: string) => void;
  onInc: (id: string) => void;
  onDec: (id: string) => void;
  onSetQty?: (id: string, qty: number) => void;
  onPriceChange?: (id: string, price: number) => void;
  /** 17/11/2026 (p-157): o leitor de código nos campos de quantidade, preço e
   *  desconto. Bipe com o cursor num deles vai para o carrinho (o mesmo
   *  caminho do bipe fora de campo) em vez de ser digitado no campo. */
  onScan?: (code: string) => void;
  onRemove: (id: string) => void;
  onClear: () => void;
  onFinalize: () => void;
  onGenerateQuote?: () => void;
  /** 22/09/2026 (Matcon M4). Devolve as alocações por lote do item — vira
   *  `items[].lot_allocations` no POST /pdv/sale (useCart.setLotAllocations).
   *  Opcional: sem ele a linha do lote continua aparecendo, só não viaja
   *  na venda (o backend baixa FIFO, que é o default do contrato). */
  onLotAllocations?: (id: string, allocations: LotAllocation[]) => void;
  showOrcamento?: boolean;
  // 22/09/2026 (Matcon M1). Todos opcionais — sem eles o rodapé é o de hoje.
  onSaveQuote?: () => void;
  savingQuote?: boolean;
  savedQuote?: SavedQuoteCard | null;
  /** 07/10/2026: orçamento aberto pelo "Editar" da tela de Orçamentos. Com
   *  ele o rodapé avisa o que está sendo editado e o botão "Orçamento" vira
   *  "Salvar orçamento" (o onSaveQuote já sabe salvar por cima). */
  editingQuote?: { number: number; onCancel: () => void } | null;
  /** 09/10/2026 (Comandas). Com ele: "Adicionar à comanda" ao lado de
   *  "Dividir pagamento" e "Comandas (N)" no lugar de "Orçamento" (17/10,
   *  tc-02: era "Fechar comanda"; agora abre o painel das abertas).
   *  27/10/2026: numa loja com o Matcon ligado o "Orçamento" NÃO sai do
   *  rodapé (é a porta da esteira de Orçamentos) — o "Comandas (N)" desce
   *  para o atalho ao lado de "Adicionar à comanda". Ver comandasNoRodape.
   *  `charging` = este carrinho é o consumo de uma comanda sendo cobrada.
   *  null/ausente (chave desligada) = rodapé de sempre. */
  comanda?: {
    onAdd: () => void;
    /** Abre o painel das comandas abertas. */
    onList: () => void;
    /** Quantas estão abertas (0 = sem contagem no botão). */
    openCount?: number;
    charging: { number: number; name?: string | null; feePct: number; /** Só alguns itens: a comanda não fecha. */ parcial?: boolean; onCancel: () => void } | null;
  } | null;
  /** 30/10/2026 (Frete no Caixa, mockup docs/mockups/frete-no-caixa.html).
   *  Com ele: atalho "Frete" na linha de atalhos; aberto, a seção "Frete /
   *  entrega" no resumo e, com valor, a linha "Frete" entre Desconto e
   *  Total. null/ausente (chave desligada) = carrinho de sempre. */
  frete?: (FreteProps & { open: boolean; onToggle: () => void }) | null;
  /** 17/11/2026 (Pedido separado de venda, A1). Com ele o botão do meio vira
   *  "Guardar" com o menu Pedido / Orçamento (GuardarMenu); o Orçamento faz
   *  o mesmo de antes. Com a Comanda ligada, "Comandas (N)" sobe para a
   *  linha de atalhos, como na loja Matcon (pendência 2 do mockup).
   *  null/ausente (trava PEDIDO_LIBERADO desligada, sem o módulo
   *  vendas.pedidos, consolidado, demonstração) = rodapé de sempre, botão a
   *  botão (__tests__/components/CartPanelRodapeIgual.test.tsx). */
  pedido?: { onNovoPedido: () => void } | null;
  /** 29/11/2026 (Condicional no Caixa, pedido do Caio; item 18 da Nina). Com ele, o botão
   *  do meio ("Orçamento") vira "Opções", com o menu Orçamento / Condicional (e Pedido, se
   *  houver). Só vem com o interruptor "Venda condicional" da loja ligado, a trava
   *  liberada e o módulo (utils/condicionalDoCaixa.ts). null/ausente (interruptor
   *  desligado, o padrão) = rodapé de sempre, "Limpar · Orçamento · Finalizar venda"
   *  (__tests__/components/CartPanelOpcoes.test.tsx). */
  condicionalMenu?: { onAbrir: () => void } | null;
  /** C12 (26/11/2026): o carrinho é o de uma condicional sendo cobrada.
   *  Com ele: itens travados (sem + − nem lixeira; o preço continua
   *  editável), "Limpar" vira "Sair", sem Guardar/Orçamento/Comandas e o
   *  botão principal diz "Concluir a venda". null/ausente = carrinho de
   *  sempre (__tests__/components/CartPanelRodapeIgual.test.tsx). */
  condicional?: { onSair: () => void; textoDoBotao: string; textoSair: string } | null;
  discountLabel?: string | null;
  /** Desconto manual editável. Opcional para preservar os usos legados do painel. */
  discountType?: "%" | "R$";
  setDiscountType?: (type: "%" | "R$") => void;
  discountValue?: string;
  setDiscountValue?: (value: string) => void;
  manualDiscountAmount?: number;
  clearDiscount?: () => void;
  /** 12/11/2026: desconto acima de 50% pede confirmação (ConfirmDialog). */
  discountConfirm?: ConfirmacaoDoDesconto;
  /** Acima de 50% e ainda não confirmado. */
  discountPending?: boolean;
  isProcessing?: boolean;
  /** Bloqueio "de requisito" (cliente/vendedora/caixa). Deixa o botão com
   *  aparência inativa mas AINDA clicável — ver comentário em finalizeInactive. */
  finalizeDisabled?: boolean;
  requiredHints?: (string | RequiredHint)[];
  emptyCta?: string;
  headerSubtitle?: string | null;
  /** Densidade reduzida (carrinho estreito): CTAs em 2 linhas. */
  compact?: boolean;
  /** Painel com altura limitada (desktop): corpo rola e o checkout ancora no
   *  fundo. No mobile (sem fill) o painel tem altura natural e a página rola. */
  fill?: boolean;
  /** 22/09/2026 (preço no cartão). null/ausente = topo de sempre. */
  pricePair?: PricePair | null;
  /** "Subtotal no cartão" quando o chip é de cartão. */
  subtotalLabel?: string;
  // CPF na nota (NFC-e). Opcional — se passado, mostra o input.
  cpfNaNota?: string;
  onCpfNaNotaChange?: (v: string) => void;
  /** 10/11/2026 (NFS-e automática): ver TomadorDoCaixa. */
  tomador?: TomadorDoCaixa | null;
  /** "Esta venda sai em duas notas…" (null = sem aviso). */
  avisoNotas?: string | null;

  // Multi-pagamento (opcional). Se onToggleSplit não passar, modo split fica oculto.
  splitMode?: boolean;
  splitPayments?: SplitEntry[];
  splitRemaining?: number;
  splitIsBalanced?: boolean;
  onToggleSplit?: () => void;
  onAddSplitPayment?: () => void;
  onUpdateSplitPayment?: (idx: number, patch: Partial<SplitEntry>) => void;
  onRemoveSplitPayment?: (idx: number) => void;
  /** Preço no cartão (tela 4 do mockup): a conta do dividido numa linha. */
  splitNote?: string | null;
  /** Preço no cartão: status nas duas línguas (substitui o de sempre). */
  splitStatusText?: string | null;
  /** 17/11/2026 (p-154): F8 / Alt+X armou a remoção deste item (productId).
   *  A lixeira dele fica no estado de confirmação, como no primeiro clique. */
  remocaoArmada?: string | null;
  /** 30/12/2026: o item escolhido pelo teclado (↑ ↓; + e − do numérico mudam
   *  a quantidade dele). Linha destacada. Null: nenhum (no toque, sempre). */
  itemEscolhido?: string | null;
  /** 31/12/2026 (↑ na busca vazia): o item escolhido está com a quantidade
   *  sendo mudada no campo da busca. Brilho violeta na linha. */
  mudandoQuantidade?: boolean;
  /** 31/12/2026: coluna do carrinho em 1024. O campo da quantidade encolhe para o + caber. */
  estreito?: boolean;
  /** 29/12/2026: a linha que está saindo no servidor (o couvert da comanda):
   *  esmaecida e sem lixeira até a resposta. */
  linhaSaindo?: string | null;
  /** 17/11/2026 (p-147): o que foi lançado com a venda em voo e espera a
   *  próxima (useCart.itensDaProximaVenda). Aparece no aviso "Finalizando a
   *  venda…" em cima dos itens. */
  proximaVenda?: { name: string; qty: number }[];
};

type Props = PropsDoCarrinho;

const HEAD_INK = "#ffffff";
const HEAD_INK_SOFT = "rgba(255,255,255,0.9)";
const HEAD_INK_DIM = "rgba(255,255,255,0.65)";
const HEAD_INK_DIMMER = "rgba(255,255,255,0.55)";

/** 0 dígitos, menos de 11, válido ou inválido. */
export function estadoDoCpf(cpf?: string): "empty" | "incomplete" | "valid" | "invalid" {
  const d = onlyDigits(cpf || "");
  if (d.length === 0) return "empty";
  if (d.length < 11) return "incomplete";
  return validateCpf(d) ? "valid" : "invalid";
}

/** O que vale para o carrinho de hoje e para a venda da tela nova. */
export function regrasDoCarrinho(p: Props, matconLigado: boolean) {
  const splitAvailable = p.onToggleSplit !== undefined; // fica off quando o pai não wireou
  const splitOn = !!p.splitMode && splitAvailable;
  const temVales = !!p.vales && p.vales.linhas.length > 0;
  const finalizeHardBlocked = !!p.isProcessing || (p.items.length === 0 && !temVales) || (splitOn && !p.splitIsBalanced);
  // Avisos de bloqueio normalizados (aceita string pura por retrocompat).
  const hints: RequiredHint[] = (p.requiredHints || []).map(h => (typeof h === "string" ? { label: h } : h));
  // 22/09/2026 (Matcon M1): com matcon_enabled + onSaveQuote o "Orçamento" salva; sem, imprime.
  const quoteSaveMode = matconLigado && !!p.onSaveQuote;
  return {
    splitAvailable, splitOn, temVales,
    // Só vale-presente: não é venda de produto (sem desconto, frete nem CPF na nota).
    soVales: temVales && p.items.length === 0,
    finalizeHardBlocked,
    finalizeInactive: finalizeHardBlocked || !!p.finalizeDisabled,
    hints,
    menuNoRodape: !!p.pedido || !!p.condicionalMenu,
    quoteSaveMode,
    acaoDoOrcamento: quoteSaveMode ? (p.onSaveQuote || null) : (p.showOrcamento && p.onGenerateQuote ? p.onGenerateQuote : null),
  };
}

export const CartPanel = forwardRef<any, Props>(function CartPanel(props, headRef) {
  const {
    orderNumber, items, subtotal, discountAmount, total,
    payMethods, activePay, onPay, warrantySlot, creditoSlot, vales, todaNoVale,
    onInc, onDec, onSetQty, onPriceChange, onRemove, onClear, onFinalize, onGenerateQuote,
    onLotAllocations,
    onScan,
    showOrcamento, onSaveQuote, savingQuote, savedQuote, editingQuote, comanda, frete, pedido, condicionalMenu, condicional,
    discountLabel, isProcessing, finalizeDisabled, requiredHints,
    discountType, setDiscountType, discountValue, setDiscountValue, manualDiscountAmount, clearDiscount,
    discountConfirm, discountPending,
    emptyCta, headerSubtitle, compact, fill,
    cpfNaNota, onCpfNaNotaChange, tomador, avisoNotas,
    pricePair, subtotalLabel, remocaoArmada, itemEscolhido, mudandoQuantidade, estreito, linhaSaindo, proximaVenda,
    splitMode, splitPayments, splitRemaining, splitIsBalanced,
    onToggleSplit, onAddSplitPayment, onUpdateSplitPayment, onRemoveSplitPayment,
    splitNote, splitStatusText,
  } = props;

  const marca = useMerchantBrand();
  const comTeclado = useTemTeclado();
  // 22/09/2026 (Matcon M0): o toggle e o "arredondar para embalagem" vêm de
  // pdv_settings. Loja sem Matcon lê `matcon_enabled: false` (o default do
  // readMatconSettings) e daqui pra baixo nada do Matcon existe.
  const { settings: pdvSettings } = usePdvSettings();
  const matcon = useMemo(() => readMatconSettings(pdvSettings), [pdvSettings]);
  // 27/10/2026 — Comandas × Matcon. Com as duas chaves ligadas, o botão
  // "Comandas" tomava o lugar do "Orçamento" no rodapé e a esteira de
  // Orçamentos (M1) ficava sem entrada no Caixa. Regra: com Matcon, o
  // "Orçamento" fica no rodapé e o "Comandas (N)" vira o atalho da linha
  // de "Adicionar à comanda" (abre o mesmo painel). Sem Matcon, o rodapé
  // das comandas continua o de 09/10: "Comandas" no lugar do "Orçamento".
  // 17/11/2026 (Pedido, pendência 2): com o "Guardar" no rodapé a Comanda
  // faz como no Matcon — "Comandas (N)" vai para o atalho. Sem o Pedido
  // (pedido nulo) as duas contas são as de antes.
  // 29/11/2026: com "Opções" (condicionalMenu) acontece o mesmo que com o "Guardar".
  const { menuNoRodape, splitOn, splitAvailable, temVales, soVales, finalizeHardBlocked, finalizeInactive, hints, quoteSaveMode, acaoDoOrcamento } = regrasDoCarrinho(props, !!matcon.matcon_enabled);
  const comandasNoRodape = !!comanda && !matcon.matcon_enabled && !menuNoRodape;
  const comandasNoAtalho = !!comanda && (matcon.matcon_enabled || menuNoRodape);
  const showCpfInput = onCpfNaNotaChange !== undefined;

  // Estado de validação CPF: só avalia quando temos 11 dígitos.
  // Antes disso fica neutro (sem indicador, sem border colorido).
  const cpfState = useMemo(() => estadoDoCpf(cpfNaNota), [cpfNaNota]);

  const cpfBorderColor =
    cpfState === "valid" ? "rgba(34,197,94,0.55)" :
    cpfState === "invalid" ? "rgba(239,68,68,0.55)" :
    Glass.lineBorderCard;

  // ── Bloqueio do "Finalizar venda" em DOIS níveis (29/08/2026) ──────────────
  // 1) HARD (`disabled` de verdade no Pressable): estados em que apertar não
  //    tem resposta útil e ainda pode fazer estrago — venda em processamento
  //    (duplo POST), carrinho vazio, split que não fecha com o total. O
  //    handleFinalize do hook NÃO barra split desbalanceado sem crediário, então
  //    tirar o `disabled` aqui deixaria passar venda com pagamento errado.
  // 2) INATIVO (só aparência): bloqueio por requisito — cliente/vendedora/caixa
  //    fechado, vindo de `finalizeDisabled`. Aqui o botão CONTINUA clicável de
  //    propósito: handleFinalize mostra o toast explicando o que falta. Se
  //    desabilitássemos o Pressable, o lojista clicaria e não aconteceria
  //    absolutamente nada — pior do que o bug original.
  // QA 23/09/2026: no dividido a conta ("Faltam R$ 742,40. No cartão fica
  // …") e o status ficavam atrás do rodapé fixo até rolar. No painel de
  // altura limitada (fill/desktop), ligar o dividido ou mudar o número de
  // pagamentos rola o corpo até o fim — o painel do dividido, a frase e o
  // resumo ficam logo acima do "Finalizar venda". No celular a página rola
  // inteira e o rodapé não é fixo: nada muda.
  // QA 23/09/2026 (Matcon): rolar a cada mudança no número de pagamentos
  // fazia o painel andar por baixo do cursor enquanto o lojista digitava —
  // a linha "o que falta" entra e sai sozinha conforme o valor digitado.
  // Agora rola UMA vez, ao ligar o dividido; depois quem rola é o lojista.
  const bodyRef = useRef<ScrollView | null>(null);
  const divididoJaRolou = useRef(false);
  useEffect(() => {
    if (!splitOn) { divididoJaRolou.current = false; return; }
    if (!fill || divididoJaRolou.current) return;
    const t = setTimeout(() => {
      divididoJaRolou.current = true;
      try { (bodyRef.current as any)?.scrollToEnd?.({ animated: true }); } catch {}
    }, 0);
    return () => clearTimeout(t);
  }, [fill, splitOn]);

  return (
    <View
      style={[
        s.cart,
        Platform.OS === "web"
          ? ({
              background: Glass.cardMid,
              backdropFilter: "blur(20px) saturate(150%)",
              WebkitBackdropFilter: "blur(20px) saturate(150%)",
              borderLeft: "1px solid " + Glass.lineBorderCard,
            } as any)
          : { backgroundColor: Colors.bg2, borderLeftWidth: 1, borderLeftColor: Colors.border },
      ]}
    >
      {/* HEAD */}
      <View
        ref={headRef as any}
        style={[
          s.head,
          Platform.OS === "web"
            ? ({
                background: Glass.cartHeadGrad,
                borderBottom: "1px solid " + Glass.lineBorderCard,
              } as any)
            : { backgroundColor: Colors.violet, borderBottomWidth: 1, borderBottomColor: Colors.border },
        ]}
      >
        {IS_WEB && (
          <span
            aria-hidden
            style={{
              position: "absolute",
              top: "-40%",
              right: "-30%",
              width: "80%",
              height: "200%",
              background:
                "radial-gradient(ellipse, rgba(167,139,250,0.45), transparent 60%)",
              animation: "caixaHeroShift 12s ease-in-out infinite",
              pointerEvents: "none",
            } as any}
          />
        )}
        <View style={s.headRow}>
          <Text style={s.headLabel}>Total da venda</Text>
          {orderNumber ? <Text style={s.headOrd}>{orderNumber}</Text> : null}
        </View>
        <View style={s.totalRow}>
          <Text style={s.cur}>R$ </Text>
          <Text style={s.totalInt}>{fmtInt(Math.floor(total))}</Text>
          <Text style={s.cents}>
            ,{String(Math.round((total - Math.floor(total)) * 100)).padStart(2, "0")}
          </Text>
        </View>
        {pricePair ? (
          <View style={s.par} testID="carrinho-par-precos">
            {/* QA 23/09/2026: "Dinheiro ou PIX" (o mesmo do papel e da
                etiqueta). Com Crediário o destaque cai deste lado, então o
                rótulo cita o crediário — e pode quebrar em 2 linhas no
                carrinho estreito em vez de cortar. */}
            <View style={[s.parItem, pricePair.active === "cash" && s.parItemOn]}>
              <Text testID="carrinho-par-dinheiro" style={s.parK} numberOfLines={2}>
                {rotuloDoLadoDinheiro(activePay, splitOn)}
              </Text>
              <Text style={s.parV} numberOfLines={1}>{fmtCurrency(pricePair.cash)}</Text>
            </View>
            <View style={[s.parItem, pricePair.active === "card" && s.parItemOn]}>
              <Text testID="carrinho-par-cartao" style={s.parK} numberOfLines={1}>Cartão</Text>
              <Text style={s.parV} numberOfLines={1}>{fmtCurrency(pricePair.card)}</Text>
            </View>
          </View>
        ) : null}
        <View style={s.meta}>
          <View>
            <Text style={s.metaK}>Produtos</Text>
            {/* QA 23/09/2026: somar tudo misturava unidades (10 m² de piso
                + 500 tijolos = "510"). 16/11/2026 (pedido do Caio): conta
                peças. Item sem unidade ou em "un" (qty inteira) soma a
                quantidade; m², kg, milheiro, fracionário etc. contam 1 por
                linha. Regra em contarProdutosDoCarrinho. */}
            <Text testID="carrinho-produtos" style={s.metaV}>{contarProdutosDoCarrinho(items)}</Text>
          </View>
          <View>
            <Text style={s.metaK}>Desconto</Text>
            <Text style={[s.metaV, { color: discountAmount > 0 ? "#b9f6ca" : HEAD_INK }]}>
              {discountAmount > 0 ? "− " + fmtCurrency(discountAmount) : "R$ 0,00"}
            </Text>
          </View>
          <View>
            <Text style={s.metaK}>Pagamento</Text>
            {/* QA 23/09/2026: era a chave interna em caixa alta ("CARTAO",
                "1× SPLIT"). Agora o nome do balcão, e o dividido conta só as
                linhas com valor. */}
            <Text testID="carrinho-pagamento" style={[s.metaV, { color: "#e9d5ff" }]} numberOfLines={1}>
              {todaNoVale ? nomeDoPagamento(METODO_VALE) : rotuloDoPagamento(activePay, splitOn, splitPayments) || "—"}
            </Text>
          </View>
        </View>
        {headerSubtitle ? <Text style={s.subtitle}>{headerSubtitle}</Text> : null}
      </View>

      {/* BODY — rola tudo que pode crescer: itens + pagamento + divisão +
          resumo + CPF. O "Finalizar venda" fica fixo no FOOT, sempre visível.
          Só ancora o checkout no fundo (espaçador) quando fill (desktop). */}
      <ScrollView ref={bodyRef} style={s.body} contentContainerStyle={fill ? { padding: 14, paddingHorizontal: 16, flexGrow: 1 } : { padding: 14, paddingHorizontal: 16 }}>
        {/* 17/11/2026 (p-147): a venda está sendo registrada. O que for
            bipado agora espera a próxima venda (useCart, p-146) e aparece
            aqui, para a pessoa saber que não sumiu. */}
        {isProcessing ? (
          <View style={s.finalizando} testID="carrinho-finalizando" accessibilityLiveRegion="polite">
            <ActivityIndicator color={Colors.violet3} size="small" style={{ marginTop: 1 }} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={s.finalizandoT}>{TF.avisoFinalizandoTitulo}</Text>
              <Text style={s.finalizandoTxt}>{TF.avisoFinalizando}</Text>
              {proximaVenda && proximaVenda.length > 0 ? (
                <View style={s.guardado} testID="carrinho-guardado">
                  <Icon name="check" size={14} color={Colors.green} />
                  <Text style={s.guardadoTxt}>
                    {TF.guardado(proximaVenda.map(i => (i.qty > 1 ? `${i.name} (${String(i.qty).replace(".", ",")})` : i.name)).join(", "))}
                  </Text>
                </View>
              ) : null}
            </View>
          </View>
        ) : null}
        {temVales ? vales!.linhas.map(v => (
          <LinhaDoVale key={v.id} detalhe={v.detalhe} valor={v.valor} onRemove={() => vales!.onRemove(v.id)}
            onChange={valor => vales!.onChange(v.id, valor)} onScan={onScan} travada={!!isProcessing} />
        )) : null}
        {soVales ? null : items.length === 0 ? (
          <View style={s.empty}>
            {/* 16/09/2026 (Fase 0 · I0.3): é aqui que a marca da loja fica em
                destaque de verdade — cabeçalho de recibo no carrinho vazio.
                Sai assim que o primeiro item entra, e não custa um pixel da
                altura da grade de produtos. */}
            <MerchantLogo size={120} dim />
            {marca.name ? <Text style={s.emptyLoja}>{marca.name}</Text> : null}
            <Text style={s.emptyTxt}>Carrinho vazio</Text>
            <Text style={[s.emptyTxt, { marginTop: 4, fontWeight: "400", color: Colors.ink3 }]}>
              {emptyCta || "Clique em um produto para adicionar"}
            </Text>
          </View>
        ) : (
          items.map(it => (
            <CartItem
              key={it.productId}
              item={it}
              onInc={() => onInc(it.productId)}
              onDec={() => onDec(it.productId)}
              onRemove={() => onRemove(it.productId)}
              armadaPorTecla={!!remocaoArmada && remocaoArmada === it.productId}
              escolhido={!!itemEscolhido && itemEscolhido === it.productId}
              estreito={estreito}
              mudando={!!mudandoQuantidade && itemEscolhido === it.productId}
              onQtySet={qty => onSetQty?.(it.productId, qty)}
              onPriceChange={onPriceChange ? (price => onPriceChange(it.productId, price)) : undefined}
              onScan={onScan}
              matconEnabled={matcon.matcon_enabled}
              roundToPackage={matcon.matcon_round_to_package}
              defaultWastePct={matcon.matcon_default_waste_pct}
              lotsEnabled={matcon.matcon_lots_enabled}
              onLotAllocations={onLotAllocations}
              travado={!!condicional}
              saindo={!!linhaSaindo && linhaSaindo === it.productId}
            />
          ))
        )}

        {/* Espaçador flexível (só no modo fill/desktop): empurra o checkout pro
            fundo da área de rolagem quando há pouco conteúdo (sem vazio entre
            checkout e rodapé). Com muitos itens colapsa pra 0 e tudo rola. No
            mobile (sem fill) NÃO entra — senão estica e cria vazio gigante. */}
        {fill && <View style={{ flex: 1, minHeight: 14 }} />}

        {/* ── Pagamento / divisão / resumo / CPF (rolam junto) ─────────── */}
        <View style={s.checkoutBlock}>
          {warrantySlot}
          {creditoSlot}
          {/* Payment chips — só quando NÃO está em modo split */}
          {/* 22/12/2026: a venda toda no vale-presente não tem forma a escolher;
              com vale à venda, o Crediário não aparece (ele não paga vale). */}
          {!splitOn && !todaNoVale && (
            <View style={s.payGrid}>
              {payMethods.filter(m => !(temVales && m.key === "crediario")).map(m => {
                const isActive = activePay === m.key;
                const webChip = webOnly({
                  background: isActive ? "rgba(124,58,237,0.22)" : Glass.lineFaint,
                  border: isActive ? "1px solid rgba(124,58,237,0.5)" : "1px solid " + Glass.lineBorderCard,
                  color: isActive ? (IS_DARK_MODE ? "#fff" : Colors.ink) : Colors.ink2,
                  transition: "all 0.2s cubic-bezier(0.4,0,0.2,1)",
                  cursor: "pointer",
                  boxShadow: isActive ? "0 4px 12px rgba(124,58,237,0.3)" : "none",
                });
                return (
                  <Pressable
                    key={m.key}
                    onPress={() => onPay(m.key)}
                    style={[
                      s.payChip,
                      isActive && s.payChipActive,
                      Platform.OS === "web" ? (webChip as any) : null,
                    ] as any}
                  >
                    <Icon name={m.icon as any} size={15} color={isActive ? (IS_DARK_MODE ? "#fff" : Colors.violet) : Colors.ink2} />
                    <Text style={[s.payLabel, isActive && { color: IS_DARK_MODE ? "#fff" : Colors.ink }]}>{m.label}</Text>
                    {/* 17/11/2026 (p-155): Alt+1…5 numa terceira linha (decisão 3). */}
                    {acaoDoPagamento(m.key) ? <EtiquetaDeTecla acao={acaoDoPagamento(m.key)!} /> : null}
                  </Pressable>
                );
              })}
            </View>
          )}

          {/* Toggle "Dividir pagamento" — só aparece quando o pai wireou. */}
          {/* 09/10/2026 (Comandas): "Adicionar à comanda" mora ao lado. Some
              enquanto o carrinho já é uma comanda sendo cobrada — lançar de
              novo dobraria o consumo. */}
          {((splitAvailable && !todaNoVale) || (comanda && !comanda.charging) || comandasNoAtalho || (!!frete && !soVales)) && (
            <View style={s.linksRow}>
              {splitAvailable && !todaNoVale && (
                <Pressable onPress={onToggleSplit} style={s.splitToggle}>
                  <Icon name={splitOn ? "x" : "wallet"} size={13} color={Colors.violet3} />
                  <Text style={s.splitToggleTxt}>
                    {splitOn ? "Cancelar divisão" : "Dividir pagamento"}
                  </Text>
                </Pressable>
              )}
              {comanda && !comanda.charging && (
                <Pressable
                  testID="cta-adicionar-comanda"
                  onPress={comanda.onAdd}
                  disabled={items.length === 0}
                  style={[s.splitToggle, items.length === 0 && { opacity: 0.45 }]}
                >
                  <Icon name="clipboard" size={13} color={Colors.violet3} />
                  <Text style={s.splitToggleTxt}>Adicionar à comanda</Text>
                </Pressable>
              )}
              {/* 27/10/2026: loja Matcon — o "Comandas (N)" mora aqui, porque o
                  rodapé é do "Orçamento". Fica mesmo cobrando uma comanda
                  (o painel das abertas continua útil); só "Adicionar" some. */}
              {/* 30/10/2026 (Frete): o atalho abre a seção; aberto, vira
                  "Sem frete" e tocar tira o valor e fecha. */}
              {frete && !soVales && (
                <Pressable
                  testID="cta-frete"
                  onPress={frete.open ? frete.onClear : frete.onToggle}
                  disabled={!!isProcessing}
                  style={[s.splitToggle, isProcessing && { opacity: 0.5 }]}
                  accessibilityLabel={frete.open ? "Tirar o frete" : "Cobrar frete na venda"}
                >
                  <Icon name={frete.open ? "x" : "truck"} size={13} color={Colors.violet3} />
                  <Text style={s.splitToggleTxt}>{frete.open ? "Sem frete" : "Frete"}</Text>
                </Pressable>
              )}
              {comandasNoAtalho && comanda && (
                <Pressable
                  testID="cta-comandas-atalho"
                  onPress={comanda.onList}
                  disabled={!!isProcessing}
                  style={[s.splitToggle, isProcessing && { opacity: 0.5 }]}
                  accessibilityLabel={comanda.openCount ? "Comandas, " + comanda.openCount + " abertas" : "Comandas"}
                >
                  <Icon name="list" size={13} color={Colors.violet3} />
                  <Text style={s.splitToggleTxt}>
                    {comanda.openCount && comanda.openCount > 0
                      ? "Comandas (" + (comanda.openCount > 99 ? "99+" : comanda.openCount) + ")"
                      : "Comandas"}
                  </Text>
                </Pressable>
              )}
            </View>
          )}

          {/* Lista de splits */}
          {splitOn && (
            <View style={s.splitPanel}>
              {(splitPayments || []).map((entry, idx) => (
                <SplitRow
                  key={idx}
                  entry={entry}
                  methods={payMethods}
                  onChangeMethod={(method) => onUpdateSplitPayment?.(idx, { method })}
                  onChangeValue={(value) => onUpdateSplitPayment?.(idx, { value })}
                  onRemove={() => onRemoveSplitPayment?.(idx)}
                  canRemove={(splitPayments?.length || 0) > 1}
                />
              ))}
              <Pressable onPress={onAddSplitPayment} style={s.splitAdd}>
                <Icon name="plus" size={14} color={Colors.violet3} />
                <Text style={s.splitAddTxt}>Adicionar pagamento</Text>
              </Pressable>

              {/* QA 23/09/2026: uma frase por vez. Quem chama com o preço no
                  cartão manda só o status (que já explica o valor no
                  cartão); a nota avulsa, se vier, nunca aparece junto do
                  "Pronto". */}
              {splitNote && !splitIsBalanced ? (
                <Text testID="carrinho-dividido-conta" style={s.splitNote}>{splitNote}</Text>
              ) : null}

              {/* Status balance */}
              <View style={[
                s.splitStatus,
                splitIsBalanced
                  ? { backgroundColor: "rgba(34,197,94,0.12)", borderColor: "rgba(34,197,94,0.35)" }
                  : { backgroundColor: "rgba(251,191,36,0.12)", borderColor: "rgba(251,191,36,0.35)" },
              ]}>
                <Icon
                  name={splitIsBalanced ? "check" : "alert"}
                  size={12}
                  color={splitIsBalanced ? "#22c55e" : Colors.amber}
                />
                <Text style={[s.splitStatusTxt, { color: splitIsBalanced ? "#22c55e" : Colors.amber }]}>
                  {splitStatusText ? splitStatusText : splitIsBalanced
                    ? "Pronto · soma fecha com o total"
                    : (splitRemaining || 0) > 0
                      ? `Faltam ${fmtCurrency(splitRemaining || 0)}`
                      : `Sobrando ${fmtCurrency(Math.abs(splitRemaining || 0))}`}
                </Text>
              </View>
            </View>
          )}

          {/* Summary */}
          {setDiscountType && setDiscountValue && clearDiscount && !soVales ? (
            <DiscountSection
              total={subtotal}
              discountType={discountType || "%"}
              setDiscountType={setDiscountType}
              discountValue={discountValue || ""}
              setDiscountValue={setDiscountValue}
              manualDiscountAmount={manualDiscountAmount || 0}
              clearDiscount={clearDiscount}
              onScan={onScan}
              confirmacao={discountConfirm}
              pendente={discountPending}
            />
          ) : null}
          {frete && frete.open && !soVales ? (
            <FreteSection
              value={frete.value}
              onChange={frete.onChange}
              amount={frete.amount}
              onClear={frete.onClear}
              customerName={frete.customerName}
              onPickCustomer={frete.onPickCustomer}
              entregaResumo={frete.entregaResumo}
              faltaEndereco={frete.faltaEndereco}
            />
          ) : null}
          <View style={s.sumRow}>
            <Text style={s.sumK}>{subtotalLabel || "Subtotal"}</Text>
            <Text style={s.sumV}>{fmtCurrency(subtotal + (temVales ? vales!.total : 0))}</Text>
          </View>
          <View style={s.sumRow}>
            <Text style={[s.sumK, discountAmount > 0 && { color: Colors.green }]}>
              Desconto{discountLabel ? " · " + discountLabel : ""}
            </Text>
            <Text style={[s.sumV, discountAmount > 0 && { color: Colors.green }]}>
              {discountAmount > 0 ? "− " + fmtCurrency(discountAmount) : "R$ 0,00"}
            </Text>
          </View>
          {frete && frete.amount > 0 && (
            <View style={s.sumRow} testID="resumo-frete">
              <Text style={s.sumK}>Frete</Text>
              <Text style={s.sumV}>{fmtCurrency(frete.amount)}</Text>
            </View>
          )}
          <View style={[s.sumRow, s.sumRowTotal]}>
            <Text style={{ fontSize: 13, color: Colors.ink2, fontWeight: "700" }}>Total</Text>
            <Text style={[s.sumV, { color: Colors.violet3, fontSize: 15 }]}>{fmtCurrency(total)}</Text>
          </View>

          {/* CPF na nota (NFC-e) — input opcional, aparece só quando wirado.
              Indicador visual de validação mod-11 ao lado direito quando 11 dígitos.
              FIX: paddingVertical movido do cpfRow pro cpfInput para que toda a
              área visual do row seja clicável (antes o padding ficava no View e
              clicks na borda não focavam o TextInput). */}
          {!!avisoNotas && (
            <View style={s.duasNotas} testID="carrinho-aviso-notas">
              <Icon name="receipt" size={13} color={Colors.violet3} />
              <Text style={s.duasNotasTxt}>{avisoNotas}</Text>
            </View>
          )}

          {soVales ? null : showCpfInput && tomador ? (
            <DocDeQuemContratou
              valor={cpfNaNota || ""}
              onChange={(v) => onCpfNaNotaChange?.(v)}
              tomador={tomador}
            />
          ) : showCpfInput && (
            <>
              <View style={[s.cpfRow, { borderColor: cpfBorderColor }]}>
                <Icon name="file_text" size={14} color={Colors.ink3} />
                <Text style={s.cpfLabel}>CPF na nota</Text>
                <TextInput
                  style={[
                    s.cpfInput,
                    IS_WEB && (webOnly({ cursor: "text" }) as any),
                  ]}
                  value={cpfNaNota || ""}
                  onChangeText={(v) => onCpfNaNotaChange?.(maskCpf(v))}
                  placeholder="(opcional)"
                  placeholderTextColor={Colors.ink3}
                  keyboardType="number-pad"
                  maxLength={14}
                />
                {cpfState === "valid" && (
                  <View style={[s.cpfBadge, { backgroundColor: "rgba(34,197,94,0.18)" }]}>
                    <Icon name="check" size={12} color="#22c55e" />
                  </View>
                )}
                {cpfState === "invalid" && (
                  <View style={[s.cpfBadge, { backgroundColor: "rgba(239,68,68,0.18)" }]}>
                    <Icon name="x" size={12} color="#ef4444" />
                  </View>
                )}
              </View>
              {cpfState === "invalid" && (
                <Text style={s.cpfErr}>CPF inválido — confira os dígitos</Text>
              )}
            </>
          )}
        </View>
      </ScrollView>

      {/* FOOT — fixo, sempre visível: aviso de bloqueio + barra de CTAs.
          (Finalizar nunca mais sai da tela, mesmo em telas baixas / zoom.) */}
      <View
        style={[
          s.foot,
          Platform.OS === "web"
            ? ({ background: Glass.cardDeep, borderTop: "1px solid " + Glass.lineBorderCard } as any)
            : { backgroundColor: Colors.bg, borderTopWidth: 1, borderTopColor: Colors.border },
        ]}
      >
        {/* Required hints — fica no rodapé pra o motivo do bloqueio aparecer
            ao lado do botão inativo (ex.: "Caixa fechado").
            29/08/2026: cada aviso com `onPress` vira botão e abre o seletor que
            resolve a pendência. Nada de hover-reveal (CLAUDE.md #7): o chip já
            nasce visível, com borda e seta, e é tocável direto no dedo. */}
        {/* 22/09/2026 (Matcon M1): card "Orçamento #N salvo" — só com o
            toggle ligado e depois de salvar. Fica ACIMA dos hints/CTAs pra
            não sumir atrás do aviso de bloqueio. */}
        <CartoesDoRodape comanda={comanda} matconLigado={!!matcon.matcon_enabled} editingQuote={editingQuote} savedQuote={savedQuote} onGenerateQuote={onGenerateQuote} />

        {hints.length > 0 && (
          <View style={s.hintsBox}>
            <Icon name="alert" size={11} color={Colors.amber} />
            <View style={s.hintsList}>
              {hints.map((h, i) => (
                <Fragment key={h.label}>
                  {i > 0 && <Text style={s.hintsSep}>·</Text>}
                  {h.onPress ? (
                    <Pressable
                      onPress={h.onPress}
                      accessibilityRole="button"
                      accessibilityLabel={h.label + " — tocar para resolver"}
                      style={[
                        s.hintChip,
                        IS_WEB && (webOnly({ cursor: "pointer" }) as any),
                      ] as any}
                    >
                      <Text style={s.hintChipTxt} numberOfLines={1}>{h.label}</Text>
                      <Icon name="chevron_right" size={10} color={Colors.amber} />
                    </Pressable>
                  ) : (
                    <Text style={s.hintsTxt} numberOfLines={1}>{h.label}</Text>
                  )}
                </Fragment>
              ))}
            </View>
          </View>
        )}

        {/* CTA row — em carrinho estreito (compact) o "Finalizar venda"
            ganha a própria linha, largura cheia, e Limpar/Orçamento dividem
            a linha de cima. Evita truncar/estourar fora da tela. */}
        {(() => {
          // 29/12/2026: numa linha só, cada botão tem a largura do próprio texto e
          // divide a sobra; em partes fixas, "Finalizar venda" e "Comandas" cortavam.
          const naLinha = compact ? null : s.ctaNaLinha;
          const clearBtn = (
            <Pressable onPress={condicional ? condicional.onSair : onClear} style={[s.ctaSec, naLinha]} testID={condicional ? "cond-sair-carrinho" : undefined}>
              <Text style={s.ctaSecTxt} numberOfLines={1}>{condicional ? condicional.textoSair : "Limpar"}</Text>
            </Pressable>
          );
          // 22/09/2026 (Matcon M1, revisto no QA de 22/09): um botão só,
          // "Orçamento". Com matcon_enabled + onSaveQuote ele SALVA (mesma
          // regra de desabilitar do "Finalizar venda": carrinho vazio ou
          // savingQuote — spinner no lugar do texto). Sem Matcon, ou sem
          // onSaveQuote, ele continua imprimindo via onGenerateQuote, do
          // jeito que sempre foi.
          // 09/10/2026 (Comandas): com a chave ligada, o botão das comandas
          // ocupa o lugar do "Orçamento". Funciona com o carrinho vazio —
          // é por ele que o consumo chega. 17/10 (tc-02): "Comandas (N)"
          // abre o painel das abertas; sem nenhuma aberta, sem contagem.
          // 27/10: só SEM Matcon (comandasNoRodape) — com Matcon o
          // "Orçamento" fica e as comandas vão para o atalho lá em cima.
          // 17/11/2026 (Pedido, A1): o "Guardar" abre Pedido / Orçamento. O
          // Orçamento chama a MESMA ação do botão de antes (salvar no Matcon
          // ou imprimir). Editando um orçamento do Matcon o botão continua
          // "Salvar orçamento" direto: ali o carrinho já é o orçamento.
          const quoteBtn = condicional ? null : menuNoRodape && !(quoteSaveMode && editingQuote) ? (
            <GuardarMenu
              onPedido={pedido ? pedido.onNovoPedido : null}
              onCondicional={condicionalMenu ? condicionalMenu.onAbrir : null}
              onOrcamento={acaoDoOrcamento}
              disabled={items.length === 0 || !!isProcessing}
              busy={quoteSaveMode && !!savingQuote}
              style={[s.ctaAlt, naLinha]}
              textStyle={s.ctaAltTxt}
            />
          ) : comandasNoRodape && comanda ? (
            <Pressable
              testID="cta-comandas"
              onPress={comanda.onList}
              disabled={!!isProcessing}
              style={[s.ctaAlt, naLinha, isProcessing && { opacity: 0.5 }]}
              accessibilityLabel={comanda.openCount ? "Comandas, " + comanda.openCount + " abertas" : "Comandas"}
            >
              {/* Na linha do computador, com a contagem, o ícone não cabe. */}
              {compact || !comanda.openCount ? <Icon name="clipboard" size={15} color={Colors.violet3} /> : null}
              <Text style={s.ctaAltTxt} numberOfLines={1}>Comandas</Text>
              {!!comanda.openCount && comanda.openCount > 0 && (
                <View style={s.comandasBadge} testID="cta-comandas-contagem">
                  <Text style={s.comandasBadgeTxt}>{comanda.openCount > 99 ? "99+" : comanda.openCount}</Text>
                </View>
              )}
            </Pressable>
          ) : quoteSaveMode ? (
            <Pressable
              testID="cta-salvar-orcamento"
              onPress={onSaveQuote}
              disabled={!!savingQuote || items.length === 0}
              style={[s.ctaAlt, naLinha, (savingQuote || items.length === 0) && { opacity: 0.5 }]}
            >
              {savingQuote ? (
                <ActivityIndicator color={Colors.violet3} size="small" />
              ) : (
                <>
                  <Icon name="clipboard" size={15} color={Colors.violet3} />
                  <Text style={s.ctaAltTxt} numberOfLines={1}>{editingQuote ? "Salvar orçamento" : "Orçamento"}</Text>
                </>
              )}
            </Pressable>
          ) : showOrcamento && onGenerateQuote ? (
            <Pressable onPress={onGenerateQuote} disabled={!!isProcessing} style={[s.ctaAlt, naLinha, isProcessing && { opacity: 0.5 }]}>
              <Icon name="file_text" size={15} color={Colors.violet3} />
              <Text style={s.ctaAltTxt} numberOfLines={1}>Orçamento</Text>
            </Pressable>
          ) : null;
          const finalizeBtn = (
            <Pressable
              onPress={onFinalize}
              disabled={finalizeHardBlocked}
              aria-disabled={finalizeInactive}
              accessibilityRole="button"
              accessibilityState={{ disabled: finalizeInactive, busy: !!isProcessing }}
              style={[
                s.ctaPri,
                compact ? s.ctaPriFull : s.ctaPriRow,
                Platform.OS === "web"
                  ? ({
                      background: "linear-gradient(135deg, #8b5cf6, #6d28d9)",
                      boxShadow: finalizeInactive
                        ? "none"
                        : "0 8px 20px rgba(124,58,237,0.5), inset 0 1px 0 rgba(255,255,255,0.2)",
                      position: "relative",
                      overflow: "hidden",
                      // Clicável (o toast explica o que falta) mas o cursor já
                      // avisa que a venda não vai fechar assim.
                      cursor: finalizeInactive ? "not-allowed" : "pointer",
                    } as any)
                  : { backgroundColor: Colors.violet },
                finalizeInactive && { opacity: 0.5 },
              ]}
            >
              {/* Brilho animado só quando o botão está de fato liberado —
                  botão inativo que pisca sugere ação que não vai acontecer. */}
              {IS_WEB && !finalizeInactive && (
                <span
                  aria-hidden
                  style={{
                    content: '"',
                    position: "absolute",
                    top: 0,
                    left: "-100%",
                    width: "100%",
                    height: "100%",
                    background:
                      "linear-gradient(90deg, transparent, rgba(255,255,255,0.25), transparent)",
                    animation: "caixaShine 3s ease-in-out infinite",
                    pointerEvents: "none",
                  } as any}
                />
              )}
              {isProcessing ? (
                <>
                  <ActivityIndicator color="#fff" size="small" />
                  <Text style={s.ctaPriTxt} numberOfLines={1}>{TF.botaoFinalizando}</Text>
                </>
              ) : (
                <>
                  {/* Na linha do computador a tecla fica no lugar do ícone: com os dois,
                      faltava espaço para "Limpar" e "Comandas". */}
                  {compact || !comTeclado ? <Icon name="check" size={16} color="#fff" /> : null}
                  <Text style={s.ctaPriTxt} numberOfLines={1}>{condicional ? condicional.textoDoBotao : "Finalizar venda"}</Text>
                  <EtiquetaDeTecla acao="finalizar" inv />
                </>
              )}
            </Pressable>
          );

          if (compact) {
            return (
              <View style={{ marginTop: 12, gap: 8 }}>
                <View style={s.ctaRowTop}>
                  {clearBtn}
                  {quoteBtn}
                </View>
                {finalizeBtn}
              </View>
            );
          }
          return (
            <View style={s.ctaRow}>
              {clearBtn}
              {quoteBtn}
              {finalizeBtn}
            </View>
          );
        })()}
      </View>
    </View>
  );
});

/** Comanda sendo cobrada, orçamento em edição e orçamento salvo. */
export function CartoesDoRodape({ comanda, matconLigado, editingQuote, savedQuote, onGenerateQuote }: Pick<Props, "comanda" | "editingQuote" | "savedQuote" | "onGenerateQuote"> & { matconLigado: boolean }) {
  return (
    <>
      {comanda && comanda.charging && (
        <View style={s.quoteCard} testID="comanda-cobrando">
          <View style={s.quoteCardHead}>
            <Text style={s.quoteCardTitle} numberOfLines={2}>
              Cobrando a comanda {rotuloDaComanda(comanda.charging.number, comanda.charging.name)}
            </Text>
            <Pressable onPress={comanda.charging.onCancel} style={[s.quoteCardGhostBtn, { flexGrow: 0 }]} testID="comanda-cancelar-cobranca">
              <Text style={s.quoteCardGhostTxt} numberOfLines={1}>Cancelar</Text>
            </Pressable>
          </View>
          <Text style={s.quoteCardSub}>
            {comanda.charging.parcial
              ? "Só os itens marcados" + (comanda.charging.feePct > 0 ? ", com a taxa de serviço de " + comanda.charging.feePct + "%" : "") + ". A comanda continua aberta com o resto."
              : (comanda.charging.feePct > 0
                ? "Consumo com a taxa de serviço de " + comanda.charging.feePct + "%. "
                : "") + "Ao finalizar a venda a comanda fecha. Cancelar deixa a comanda aberta."}
          </Text>
        </View>
      )}
      {matconLigado && editingQuote && (
        <View style={s.quoteCard} testID="matcon-orcamento-editando">
          <View style={s.quoteCardHead}>
            <Text style={s.quoteCardTitle} numberOfLines={1}>
              Editando o orçamento #{editingQuote.number}
            </Text>
            <Pressable onPress={editingQuote.onCancel} style={s.quoteCardGhostBtn} testID="matcon-orcamento-cancelar-edicao">
              <Text style={s.quoteCardGhostTxt} numberOfLines={1}>Cancelar</Text>
            </Pressable>
          </View>
          <Text style={s.quoteCardSub}>
            Mude os itens e toque em Salvar orçamento. O número e o link do cliente continuam os mesmos.
          </Text>
        </View>
      )}
      {matconLigado && savedQuote && !editingQuote && (
        <View style={s.quoteCard} testID="matcon-orcamento-salvo-card">
          <View style={s.quoteCardHead}>
            <Text style={s.quoteCardTitle} numberOfLines={1}>
              Orçamento #{savedQuote.number} {savedQuote.updated ? "atualizado" : "salvo"}.
            </Text>
            {savedQuote.onDismiss && (
              <Pressable onPress={savedQuote.onDismiss} hitSlop={8}>
                <Icon name="x" size={13} color={Colors.violet3} />
              </Pressable>
            )}
          </View>
          <Text style={s.quoteCardSub}>
            {savedQuote.cardTotal != null
              ? "Vale até " + savedQuote.validUntilLabel + " · " + fmtCurrency(savedQuote.total) +
                " no dinheiro ou PIX · " + fmtCurrency(savedQuote.cardTotal) + " no cartão"
              : <>Vale até {savedQuote.validUntilLabel} · {fmtCurrency(savedQuote.total)}</>}
          </Text>
          <View style={s.quoteCardActs}>
            <Pressable onPress={savedQuote.onSendWhatsApp} style={s.quoteCardWaBtn}>
              <Icon name="send" size={12} color="#fff" />
              <Text style={s.quoteCardWaTxt} numberOfLines={1}>Enviar no WhatsApp</Text>
            </Pressable>
            {onGenerateQuote && (
              <Pressable testID="matcon-orcamento-imprimir" onPress={onGenerateQuote} style={s.quoteCardGhostBtn}>
                <Text style={s.quoteCardGhostTxt} numberOfLines={1}>Imprimir</Text>
              </Pressable>
            )}
            <Pressable onPress={savedQuote.onViewEsteira} style={s.quoteCardGhostBtn}>
              <Text style={s.quoteCardGhostTxt} numberOfLines={1}>Ver orçamentos</Text>
            </Pressable>
          </View>
        </View>
      )}
    </>
  );
}

// ── Vale-presente à venda (22/12/2026, mockup v3 1c) ────────────
// Sem quantidade, desconto nem cupom: o que é, o valor (com o lápis e a
// edição das linhas de produto, a pedido da Nina) e tirar.
export function LinhaDoVale({ detalhe, valor, onRemove, onChange, onScan, travada, visual }: {
  visual?: VisualDaLinha;
  detalhe: string; valor: number; onRemove: () => void; onChange: (valor: number) => void; onScan?: (code: string) => void; travada?: boolean;
}) {
  const e = visual ? visual.estilos : s;
  const [buf, setBuf] = useState<string | null>(null);
  // O valor de antes de editar: campo vazio ou fora da regra volta a ele.
  const antes = useRef(valor);
  const editando = buf !== null && !travada;

  function abrir() {
    antes.current = valor;
    setBuf(valor.toFixed(2).replace(".", ","));
  }
  // Como no produto, o carrinho acompanha a digitação: "Finalizar" sem sair do
  // campo já cobra o valor novo.
  function digitar(v: string) {
    const texto = v.replace(/[^\d,.]/g, "");
    setBuf(texto);
    const n = lerValorDoVale(texto);
    if (n !== null && n !== valor) onChange(n);
  }
  function fechar() {
    if (buf !== null && !travada && lerValorDoVale(buf) === null && valor !== antes.current) onChange(antes.current);
    setBuf(null);
  }
  const ligarLeitor = useLeitorNoCampo({ escrever: digitar, onLeitura: onScan });

  return (
    <View style={[e.item, e.linhaDoVale]} testID="carrinho-vale-presente">
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={e.valeNomeRow}>
          <Text style={e.valeNome}>{TEXTOS_DO_VALE.nome}</Text>
          <Text style={e.valeSelo}>{TEXTOS_DO_VALE.naoEProduto}</Text>
        </View>
        <Text style={e.valeDetalhe}>{detalhe}</Text>
      </View>
      {editando ? (
        <View style={[e.priceEditRow, e.valeEditando]}>
          <Text style={e.priceEditPrefix}>R$</Text>
          <TextInput
            ref={ligarLeitor}
            testID="carrinho-vale-presente-campo"
            style={[e.priceEditInput, e.valeCampo]}
            value={buf!}
            onChangeText={digitar}
            onBlur={fechar}
            onSubmitEditing={fechar}
            keyboardType="decimal-pad"
            autoFocus
            selectTextOnFocus
            accessibilityLabel={TEXTOS_DO_VALE.valor}
          />
        </View>
      ) : (
        <Pressable
          testID="carrinho-vale-presente-valor" onPress={abrir} disabled={travada}
          accessibilityRole="button" accessibilityLabel={TEXTOS_DO_VALE.valor + " " + fmtCurrency(valor)}
          style={[e.priceEditableTouch, e.valeValor]}
        >
          <Text style={e.itemPrice} numberOfLines={1}>{fmtCurrency(valor)}</Text>
          <Icon name="edit" size={9} color={Colors.violet3} />
        </Pressable>
      )}
      <Pressable
        testID="carrinho-vale-presente-tirar" onPress={onRemove} disabled={travada}
        accessibilityRole="button" accessibilityLabel="Tirar o vale-presente do carrinho"
        style={e.valeTirar}
      >
        <Icon name="trash" size={13} color={Colors.ink3} />
      </Pressable>
    </View>
  );
}

// ── Linha do split: chips de método + input valor + remover ─────
/** "CPF ou CNPJ de quem contratou (opcional)" (tela 3 do mockup da NFS-e
 *  automática). Nunca bloqueia o Finalizar. */
export function DocDeQuemContratou({ valor, onChange, tomador }: {
  valor: string; onChange: (v: string) => void; tomador: TomadorDoCaixa;
}) {
  const est = estadoDoDoc(valor);
  const ok = est === "cpf" || est === "cnpj";
  const bad = est === "invalido";
  const msg = mensagemDoDoc(valor, { temProduto: tomador.temProduto });
  const d = onlyDigits(valor);
  return (
    <View
      testID="carrinho-doc-tomador"
      style={[s.docBox, ok && { borderColor: "rgba(34,197,94,0.55)" }, bad && { borderColor: "rgba(239,68,68,0.55)" }]}
    >
      <View style={s.docHead}>
        <Icon name="file_text" size={14} color={Colors.violet3} />
        <Text style={s.docTitle}>
          CPF ou CNPJ de quem contratou{" "}
          <Text style={{ color: Colors.ink3, fontWeight: "500" }} testID="carrinho-doc-tomador-opcional">(opcional)</Text>
        </Text>
      </View>
      <Text style={s.docWhy}>
        Vai na nota de serviço (NFS-e), no nome de quem contratou. Se o cliente não quiser informar, pode deixar em branco: a nota sai sem identificar o cliente.
      </Text>
      <View style={[s.cpfRow, { marginTop: 8, borderColor: ok ? "rgba(34,197,94,0.55)" : bad ? "rgba(239,68,68,0.55)" : Glass.lineBorderCard }]}>
        <TextInput
          ref={tomador.inputRef as any}
          style={[s.cpfInput, { textAlign: "left" }, IS_WEB && (webOnly({ cursor: "text" }) as any)]}
          value={valor}
          onChangeText={(v) => onChange(mascararDoc(v))}
          placeholder={d.length > 11 ? "00.000.000/0000-00" : "000.000.000-00"}
          placeholderTextColor={Colors.ink3}
          keyboardType="number-pad"
          maxLength={18}
          accessibilityLabel="CPF ou CNPJ de quem contratou"
          testID="carrinho-doc-tomador-input"
        />
        {ok && (
          <View style={[s.cpfBadge, { backgroundColor: "rgba(34,197,94,0.18)" }]}>
            <Icon name="check" size={12} color="#22c55e" />
          </View>
        )}
        {bad && (
          <View style={[s.cpfBadge, { backgroundColor: "rgba(239,68,68,0.18)" }]}>
            <Icon name="x" size={12} color="#ef4444" />
          </View>
        )}
      </View>
      <Text
        testID="carrinho-doc-tomador-msg"
        style={[s.docMsg, msg.tom === "ok" && { color: "#22c55e" }, msg.tom === "erro" && { color: "#ef4444" }]}
      >
        {msg.tom === "ok" ? "✓ " + msg.texto : msg.texto}
      </Text>
      {tomador.mostrarNome && tomador.onNome && (
        <View style={[s.cpfRow, { marginTop: 8, borderColor: Glass.lineBorderCard }]}>
          <TextInput
            style={[s.cpfInput, { textAlign: "left", fontFamily: undefined }, IS_WEB && (webOnly({ cursor: "text" }) as any)]}
            value={tomador.nome || ""}
            onChangeText={tomador.onNome}
            placeholder="Nome de quem contratou (opcional)"
            placeholderTextColor={Colors.ink3}
            accessibilityLabel="Nome de quem contratou"
            testID="carrinho-doc-tomador-nome"
          />
        </View>
      )}
    </View>
  );
}

export function SplitRow({
  entry, methods, onChangeMethod, onChangeValue, onRemove, canRemove, visual,
}: {
  visual?: VisualDaLinha;
  entry: SplitEntry;
  methods: PayChip[];
  onChangeMethod: (m: string) => void;
  onChangeValue: (v: number) => void;
  onRemove: () => void;
  canRemove: boolean;
}) {
  const e = visual ? visual.estilos : s;
  // Edição de valor com buffer local (evita rerender em cada tecla quando user digita "12,50")
  const [buf, setBuf] = useState<string | null>(null);
  const isEditing = buf !== null;
  const display = isEditing ? buf! : entry.value.toFixed(2).replace(".", ",");

  function handleCommit() {
    if (buf !== null) {
      const cleaned = buf.replace(",", ".").replace(/[^\d.]/g, "");
      const n = parseFloat(cleaned);
      // A linha "o que falta" (preço no cartão) só vira valor fixo se o
      // vendedor DIGITAR outro valor — focar e sair não fixa nada.
      const mudou = !entry.auto || Math.abs(n - entry.value) > 0.0001;
      if (!isNaN(n) && n >= 0 && mudou) onChangeValue(n);
    }
    setBuf(null);
  }

  // QA 23/09/2026: os cinco métodos e o valor na mesma linha quebravam em
  // três linhas no painel estreito. Agora cada pagamento tem duas linhas
  // fixas: os métodos numa faixa só (rótulo curto, sem ícone, dividindo a
  // largura) e, embaixo, o valor — com "o que falta" à esquerda.
  const autoTag = entry.auto
    ? "o que falta" + (entry.method === "cartao" || entry.method === "debito" ? ", com o acréscimo do cartão" : "")
    : null;
  return (
    <View style={e.splitEntry}>
      <View style={e.splitChips} testID="carrinho-dividido-metodos">
        {methods.map(m => {
          const active = entry.method === m.key;
          return (
            <Pressable
              key={m.key}
              onPress={() => onChangeMethod(m.key)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              style={[e.splitChip, active && e.splitChipActive]}
            >
              <Text style={[e.splitChipTxt, active && { ...(visual ? null : { color: Colors.violet }), fontWeight: "700" }]} numberOfLines={1}>{m.label}</Text>
            </Pressable>
          );
        })}
      </View>

      <View style={e.splitRow}>
        {autoTag ? (
          <Text testID="carrinho-dividido-falta" style={e.splitAutoTag} numberOfLines={2}>{autoTag}</Text>
        ) : (
          <View style={{ flex: 1 }} />
        )}

        {/* Valor */}
        <View style={entry.auto ? [e.splitValBox, e.splitValBoxAuto] : e.splitValBox}>
          <Text style={e.splitValPrefix}>R$</Text>
          <TextInput
            style={e.splitValInput}
            value={display}
            onFocus={() => setBuf(entry.value.toFixed(2).replace(".", ","))}
            onChangeText={(v) => setBuf(v.replace(/[^\d,.]/g, ""))}
            onBlur={handleCommit}
            onSubmitEditing={handleCommit}
            keyboardType="decimal-pad"
            selectTextOnFocus
          />
        </View>

        {/* Remover */}
        {canRemove ? (
          <Pressable onPress={onRemove} style={e.splitRemove} accessibilityLabel="Tirar este pagamento">
            <Icon name="x" size={12} color={Colors.ink3} />
          </Pressable>
        ) : visual ? null : (
          <View style={e.splitRemove} />
        )}
      </View>
    </View>
  );
}

// ── CartItem em 2 linhas ─────────────────────────────────────
// Linha 1: [avatar] [nome flex:1]                  [total] [trash]
// Linha 2:          [R$ unit ✏]    spacer    [- qty +]
// Avatar ocupa só linha 1; linha 2 alinha à esquerda do nome (indent).
function parseCurrencyInput(raw: string): number | null {
  const sanitized = raw.replace(/[^\d,.]/g, "");
  const normalized = sanitized.includes(",")
    ? sanitized.replace(/\./g, "").replace(",", ".")
    : sanitized;
  if (!normalized) return null;
  const n = parseFloat(normalized);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

export function CartItem({
  item, onInc, onDec, onRemove, onQtySet, onPriceChange, onScan,
  matconEnabled, roundToPackage, defaultWastePct, lotsEnabled, onLotAllocations,
  armadaPorTecla, escolhido, mudando, estreito, travado, saindo, visual, miniatura,
}: {
  /** 31/12/2026 (Caixa novo): a foto de 46 px do lado esquerdo da linha. Só com `visual`. */
  miniatura?: ReactNode;
  /** 31/12/2026 (Caixa novo): a mesma linha com a folha de estilo da tela nova. */
  visual?: VisualDaLinha;
  /** 30/12/2026: escolhido pelo teclado (↑ ↓ no Caixa). */
  escolhido?: boolean;
  /** 29/12/2026: o couvert está sendo tirado da comanda no servidor. */
  saindo?: boolean;
  /** C12: peça da condicional — sem + − nem lixeira. */
  travado?: boolean;
  item: CartDisplayItem;
  onInc: () => void;
  onDec: () => void;
  onRemove: () => void;
  /** 17/11/2026 (p-154): primeiro F8 / Alt+X. Mesma aparência do primeiro
   *  clique na lixeira; o segundo toque (tecla ou clique) tira o item. */
  armadaPorTecla?: boolean;
  mudando?: boolean;
  estreito?: boolean;
  onQtySet: (qty: number) => void;
  onPriceChange?: (price: number) => void;
  /** 17/11/2026 (p-157): bipe com o cursor na quantidade ou no preço. */
  onScan?: (code: string) => void;
  /** 22/09/2026 (Matcon M0). Opcionais com default = comportamento de hoje:
   *  quem renderiza o CartItem sem passar nada continua no stepper. */
  matconEnabled?: boolean;
  roundToPackage?: boolean;
  /** 22/09/2026 (Matcon M3). Perda padrão da config, sugerida na
   *  calculadora de ambiente. Só chega aqui com o toggle ligado. */
  defaultWastePct?: number;
  /** 22/09/2026 (Matcon M4). Frase da config "Controlo lote e tonalidade…".
   *  Sem ela (o default de toda loja) o item não tem linha de lote nem
   *  dispara a busca dos lotes. */
  lotsEnabled?: boolean;
  onLotAllocations?: (id: string, allocations: LotAllocation[]) => void;
}) {
  const e = visual ? visual.estilos : s;
  // Campo decimal só quando toggle on E a unidade é fracionada (§2 do doc).
  const decimalQty = usaCampoDecimal(!!matconEnabled, item.unit);
  const qtyMaxLen = qtyMaxLength(!!matconEnabled, item.unit);
  const fraseEmbalagem = fraseDeEmbalagem({
    matconEnabled: !!matconEnabled,
    roundToPackage: !!roundToPackage,
    qty: item.qty,
    unit: item.unit,
    purchaseUnit: item.purchaseUnit,
    purchaseFactor: item.purchaseFactor,
  });
  // 22/09/2026 (Matcon M3, §4b): o botão "calcular ambiente" só existe em
  // produto de piso — unidade m², com o toggle ligado. No cimento em "sc"
  // ele não aparece: ninguém calcula ambiente de saco.
  const temCalculadora = usaCalculadoraAmbiente(!!matconEnabled, item.unit);
  const [calcAberta, setCalcAberta] = useState(false);
  // 22/09/2026 (Matcon M4, mockup #carrinho): a linha "lote 27B · 95,12 m²
  // disponíveis" + o aviso dos lotes. Todo o componente (inclusive a busca
  // dos lotes) só existe quando o gate está ligado E o produto é vendido em
  // m²/m³ — cimento em "sc" nunca vê nada disso.
  const temLote = usaLoteNoItem(!!matconEnabled, !!lotsEnabled, item.unit);
  // QA 22/09/2026: tijolo em milheiro. O vendedor digita PEÇAS ("500"), o
  // item guarda milheiro (0,5) e a linha 3 mostra a conta inteira:
  // "500 un = 0,5 mlh · R$ 890,00/mlh → R$ 445,00". Só com o toggle ligado.
  const pecasMilheiro = usaPecasNoMilheiro(!!matconEnabled, item.unit);
  const fraseMilheiro = pecasMilheiro ? fraseDoMilheiro(item.qty, item.price) : null;
  const fraseApoio = fraseEmbalagem || fraseMilheiro;

  // Buffer pra edição de qty
  const [inputVal, setInputVal] = useState<string | null>(null);
  const isEditing = inputVal !== null;

  // Buffer pra edição de preço
  const [priceBuf, setPriceBuf] = useState<string | null>(null);
  const isEditingPrice = priceBuf !== null;

  // Lixeira: 2 cliques (1o vira vermelho/alerta, 2o deleta dentro de 2s)
  const [confirmDelete, setConfirmDelete] = useState(false);
  const confirmTimer = useRef<any>(null);

  // 17/11/2026 (p-157): o leitor de código também nos campos da linha. A
  // rajada do bipe volta o campo ao que era e o código vai para o carrinho.
  const ligarLeitorNaQtd = useLeitorNoCampo({
    escrever: v => setInputVal(v.replace(/[^\d.,]/g, "")),
    onLeitura: onScan,
  });
  const ligarLeitorNoPreco = useLeitorNoCampo({
    escrever: v => handlePriceChangeText(v),
    onLeitura: onScan,
  });

  function handleFocus() {
    // No campo decimal o buffer abre já em pt-BR ("12,5"), que é o que o
    // vendedor vê — e o parseQtyInput lê de volta a vírgula sem reclamar.
    // No milheiro o buffer abre em peças ("500"), que é o que se digita.
    setInputVal(
      pecasMilheiro ? String(milheiroParaUnidades(item.qty))
        : decimalQty ? fmtQty(item.qty)
        : String(item.qty)
    );
  }

  // 30/12/2026: escolhido pelo teclado, a linha aparece na rolagem.
  const linhaRef = useRef<any>(null);
  useEffect(() => {
    const el: any = linhaRef.current;
    // No Caixa novo quem rola a lista é novo/rolagem.
    if (escolhido && !visual && IS_WEB && el && typeof el.scrollIntoView === "function") el.scrollIntoView({ block: "nearest" });
  }, [escolhido]);

  // 30/12/2026: Enter na quantidade grava e devolve o teclado ao Caixa (o
  // foco sai do campo): ↑ ↓ e + − voltam a valer sem mouse.
  function handleSubmitQty() {
    handleCommit();
    const el: any = IS_WEB && typeof document !== "undefined" ? document.activeElement : null;
    if (el && /^carrinho-qty-/.test(String(el.getAttribute?.("data-testid") || "")) && typeof el.blur === "function") el.blur();
    pedirCursorNaBusca();
  }

  function handleCommit() {
    if (inputVal !== null) {
      if (decimalQty) {
        // parseQtyInput aceita "12,5", "12.5" e "1.200,5"; devolve null pra
        // vazio/zero/lixo — e aí o campo só volta pro valor que já estava.
        const dec = parseQtyInput(inputVal);
        if (dec !== null && dec !== item.qty) onQtySet(dec);
      } else {
        // Inteiro: "12,5" corta em 12 e "0,5" em 0 (QA 22/09/2026 — antes a
        // vírgula sumia e "0,5" virava 5). Zero ou vazio não muda nada,
        // como sempre foi; "1.500" é mil e quinhentos.
        const n = parseInteiroDigitado(inputVal);
        if (n !== null && n > 0) {
          const nova = pecasMilheiro ? unidadesParaMilheiro(n) : n;
          if (nova !== item.qty) onQtySet(nova);
        }
      }
    }
    setInputVal(null);
  }

  function handlePriceFocus() {
    if (!onPriceChange) return;
    setPriceBuf(item.price.toFixed(2).replace(".", ","));
  }

  function commitPriceBuffer(buf: string | null) {
    if (buf === null || !onPriceChange) return;
    const n = parseCurrencyInput(buf);
    if (n !== null && n !== item.price) onPriceChange(n);
  }

  function handlePriceChangeText(v: string) {
    const next = v.replace(/[^\d,.]/g, "");
    setPriceBuf(next);
    // Atualiza o carrinho enquanto o caixa digita. Assim, se ele clicar em
    // "Finalizar" sem sair do campo, o POST /pdv/sale e a NFC-e já usam o
    // valor editado em vez do preço original do estoque.
    commitPriceBuffer(next);
  }

  function handlePriceCommit() {
  commitPriceBuffer(priceBuf);
  setPriceBuf(null);
  }

  function handleDeletePress() {
    if (confirmDelete || armadaPorTecla) {
      if (confirmTimer.current) clearTimeout(confirmTimer.current);
      setConfirmDelete(false);
      onRemove();
      return;
    }
    setConfirmDelete(true);
    confirmTimer.current = setTimeout(() => setConfirmDelete(false), 2000);
  }

  const accent = accentForProduct(item.productBaseId);
  const letter = productLetter(item.name);
  // Lápis = desconto: se o preço efetivo ficou abaixo do preço de tabela
  // (listPrice), mostra o preço cheio riscado + o % de desconto.
  const hasDiscount = item.listPrice != null && item.listPrice > item.price + 0.001;
  const discPct = hasDiscount ? Math.round((1 - item.price / (item.listPrice as number)) * 100) : 0;
  // De/Por: o "De" da promoção, quando o lápis não deu outro desconto.
  const promoDe = !hasDiscount && item.promoDe != null && item.promoDe > item.price + 0.001 ? item.promoDe : null;
  const imgBg = webOnly({
    background:
      "radial-gradient(circle at 30% 30%, " +
      accent +
      "55, " +
      accent +
      "18)",
    border: "1px solid " + accent + "40",
  });

  const semLinha2 = ehTaxaOuCouvert(item.productId);
  const lixeira = travado ? null : (
        <Pressable
          onPress={handleDeletePress}
          disabled={saindo}
          style={[e.itemTrash, (confirmDelete || armadaPorTecla) && e.itemTrashConfirm]}
          testID={armadaPorTecla ? "pdv-remocao-armada" : undefined}
          {...(visual ? { accessibilityRole: "button" as const, accessibilityLabel: "Tirar " + item.name } : null)}
        >
          <Icon
            name={confirmDelete || armadaPorTecla ? "alert" : visual ? "x" : "trash"}
            size={visual ? 15 : 13}
            color={confirmDelete || armadaPorTecla ? (visual ? visual.perigo : "#ef4444") : visual ? visual.apagado : Colors.ink3}
          />
        </Pressable>
  );

  return (
    <View
      ref={linhaRef}
      testID={escolhido ? "carrinho-item-escolhido" : undefined}
      accessibilityState={escolhido ? ({ selected: true } as any) : undefined}
      style={[e.item, escolhido && e.itemEscolhido, visual && miniatura ? { paddingLeft: escolhido ? 66 : 56 } : null, mudando && e.itemMudando, saindo && { opacity: 0.5 }]}
    >
      {visual && miniatura ? <View style={{ position: "absolute", left: escolhido ? 10 : 0, top: escolhido ? 10 : 13, width: 46 }}>{miniatura}</View> : null}
      {/* Linha 1: avatar | nome | total | trash */}
      <View style={e.itemRow1}>
        {visual ? null : <View style={[e.itemImg, Platform.OS === "web" ? (imgBg as any) : { backgroundColor: accent + "22", borderWidth: 1, borderColor: accent + "44" }]}>
          <Text style={e.itemLetter}>{letter}</Text>
        </View>}
        <Text numberOfLines={visual || ehTaxaOuCouvert(item.productId) ? 2 : 1} style={e.itemName}>
          {ehTaxaOuCouvert(item.productId) ? <>{nomeEConta(item.name)[0]}<Text style={{ whiteSpace: "nowrap" } as any}>{nomeEConta(item.name)[1]}</Text></> : item.name}
        </Text>
        <Text style={e.itemPrice} numberOfLines={1}>
          {fmtCurrency(item.price * item.qty)}
        </Text>
        {visual && !semLinha2 ? null : lixeira}
      </View>

      {/* Linha 2: indent | preço unitário editável | spacer | qtyCtrl.
          A taxa de serviço e o couvert da comanda não têm: tirar é na lixeira. */}
      {ehTaxaOuCouvert(item.productId) ? null : (
      <View style={e.itemRow2}>
        <View style={e.itemIndent} />
        {isEditingPrice ? (
          <View style={e.priceEditRow}>
            <Text style={e.priceEditPrefix}>R$</Text>
            <TextInput
              ref={ligarLeitorNoPreco}
              style={e.priceEditInput}
              value={priceBuf!}
              onChangeText={handlePriceChangeText}
              onBlur={handlePriceCommit}
              onSubmitEditing={() => { handlePriceCommit(); pedirCursorNaBusca(); }}
              keyboardType="decimal-pad"
              autoFocus
              selectTextOnFocus
            />
          </View>
        ) : onPriceChange ? (
          <Pressable onPress={handlePriceFocus} style={e.priceEditableTouch}>
            {hasDiscount && (
              <Text style={e.itemMetaStrike} numberOfLines={1}>
                {fmtCurrency(item.listPrice as number)}
              </Text>
            )}
            {promoDe != null && (
              <Text testID={"carrinho-de-" + item.productId} style={e.itemMetaStrike} numberOfLines={1}>
                de {fmtCurrency(promoDe)}
              </Text>
            )}
            <Text testID={"carrinho-preco-" + item.productId} style={[e.itemMeta, (hasDiscount || promoDe != null) && e.itemMetaDiscounted]} numberOfLines={1}>
              {promoDe != null ? "por " : ""}{fmtCurrency(item.price)}
            </Text>
            {hasDiscount && (
              <Text style={e.itemDiscBadge} numberOfLines={1}>−{discPct}%</Text>
            )}
            <Icon name="edit" size={visual ? 13 : 9} color={visual ? visual.apagado : Colors.violet3} />
          </Pressable>
        ) : promoDe != null ? (
          <View style={e.priceEditableTouch}>
            <Text testID={"carrinho-de-" + item.productId} style={e.itemMetaStrike} numberOfLines={1}>de {fmtCurrency(promoDe)}</Text>
            <Text testID={"carrinho-preco-" + item.productId} style={[e.itemMeta, e.itemMetaDiscounted]} numberOfLines={1}>por {fmtCurrency(item.price)}</Text>
          </View>
        ) : (
          <Text style={e.itemMeta} numberOfLines={1}>
            {fmtCurrency(item.price)}
          </Text>
        )}
        {item.otherPrice != null ? (
          <Text testID={"carrinho-outro-preco-" + item.productId} style={e.itemOther} numberOfLines={1}>
            {" · " + (item.otherLabel || "cartão") + " " + fmtCurrency(item.otherPrice)}
          </Text>
        ) : null}
        <View style={estreito ? { flex: 1, minWidth: 6 } : { flex: 1 }} />
        {travado ? (
          <Text testID={"carrinho-qty-travada-" + item.productId} style={e.itemMeta} numberOfLines={1}>
            {item.qty === 1 ? "1 peça" : fmtQty(item.qty) + " peças"}
          </Text>
        ) : decimalQty ? (
          /* Campo decimal: o número se digita, não se clica. Sem − e +,
             com o sufixo da unidade em fonte menor ao lado (mockup .dec). */
          <View style={e.decCtrl}>
            <TextInput
              ref={ligarLeitorNaQtd}
              testID={"carrinho-qty-" + item.productId}
              style={[
                e.decVal,
                IS_WEB && (webOnly({ outline: "none", cursor: "text" }) as any),
              ]}
              value={isEditing ? inputVal! : fmtQty(item.qty)}
              onFocus={handleFocus}
              onChangeText={v => setInputVal(v.replace(/[^\d.,]/g, ""))}
              onBlur={handleCommit}
              onSubmitEditing={handleSubmitQty}
              keyboardType="decimal-pad"
              selectTextOnFocus
              maxLength={qtyMaxLen}
            />
            <Text style={e.decUnit}>{item.unit}</Text>
          </View>
        ) : pecasMilheiro ? (
          /* Milheiro: só o campo, em peças inteiras, com "un" ao lado. Sem
             − e + — de 1 em 1 ou de 100 em 100 ninguém chega a 3.500
             tijolos clicando; o número se digita, como no campo decimal. */
          <View style={e.decCtrl}>
            <TextInput
              ref={ligarLeitorNaQtd}
              testID={"carrinho-qty-" + item.productId}
              accessibilityLabel={"Quantas peças de " + item.name}
              style={[
                e.decVal,
                IS_WEB && (webOnly({ outline: "none", cursor: "text" }) as any),
              ]}
              value={isEditing ? inputVal! : fmtQty(milheiroParaUnidades(item.qty))}
              onFocus={handleFocus}
              onChangeText={v => setInputVal(v.replace(/[^\d.,]/g, ""))}
              onBlur={handleCommit}
              onSubmitEditing={handleSubmitQty}
              keyboardType="number-pad"
              selectTextOnFocus
              maxLength={qtyMaxLen}
            />
            <Text style={e.decUnit}>un</Text>
          </View>
        ) : (
          <View style={estreito ? [e.qtyCtrl, e.encolhe] : e.qtyCtrl}>
            <Pressable testID={"carrinho-dec-" + item.productId} onPress={onDec} style={e.qtyBtn}>
              <Text style={e.qtyBtnTxt}>−</Text>
            </Pressable>
            <TextInput
              ref={ligarLeitorNaQtd}
              testID={"carrinho-qty-" + item.productId}
              style={[
                estreito ? [e.qtyVal, { flexShrink: 1 }] : e.qtyVal,
                IS_WEB && (webOnly({ outline: "none", cursor: "text" }) as any),
              ]}
              value={isEditing ? inputVal! : String(item.qty)}
              onFocus={handleFocus}
              // Guarda vírgula e ponto até sair do campo: é o
              // parseInteiroDigitado que corta "12,5" em 12. Apagar aqui
              // era o que fazia "0,5" virar 5.
              onChangeText={v => setInputVal(v.replace(/[^\d.,]/g, ""))}
              onBlur={handleCommit}
              onSubmitEditing={handleSubmitQty}
              keyboardType="number-pad"
              selectTextOnFocus
              maxLength={qtyMaxLen}
            />
            <Pressable testID={"carrinho-inc-" + item.productId} onPress={onInc} style={e.qtyBtn}>
              <Text style={e.qtyBtnTxt}>+</Text>
            </Pressable>
          </View>
        )}
        {visual ? lixeira : null}
      </View>
      )}

      {/* Linha 3 (só Matcon): "= 6 caixas · 13,92 m² · sobra 1,42 m²".
          É o momento "olha isso" do M0 (§4b do doc) — e é só informação:
          a venda continua sendo os 12,5 m² que o vendedor digitou.
          No milheiro a mesma linha mostra a conta das peças:
          "500 un = 0,5 mlh · R$ 890,00/mlh → R$ 445,00". */}
      {fraseApoio || temCalculadora ? (
        <View style={e.itemRow3}>
          <View style={e.itemIndent} />
          {fraseApoio ? (
            <Text
              testID={(fraseMilheiro ? "carrinho-milheiro-" : "carrinho-embalagem-") + item.productId}
              style={e.pkgHint}
              numberOfLines={2}
            >
              {fraseApoio}
            </Text>
          ) : (
            <View style={{ flex: 1, minWidth: 0 }} />
          )}
          {/* Sempre visível (regra 7 do CLAUDE.md): nada de hover-reveal —
              no balcão a venda é no dedo, em tela de toque. */}
          {temCalculadora ? (
            <Pressable
              testID={"carrinho-calcular-" + item.productId}
              onPress={() => setCalcAberta(true)}
              style={e.calcBtn}
              accessibilityLabel={"Calcular ambiente de " + item.name}
            >
              <Icon name="calculator" size={11} color={Colors.violet3} />
              <Text style={e.calcBtnTxt} numberOfLines={1}>calcular ambiente</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {/* Linha 4 (só M4): de qual lote sai o material, e o aviso quando a
          quantidade não cabe em um lote só. Nunca bloqueia a venda. */}
      {temLote ? (
        <LoteDoItem
          productId={item.productBaseId}
          productName={item.name}
          unit={item.unit || ""}
          qty={item.qty}
          purchaseFactor={item.purchaseFactor}
          purchaseUnit={item.purchaseUnit}
          onAllocations={onLotAllocations ? (allocs => onLotAllocations(item.productId, allocs)) : undefined}
        />
      ) : null}

      {/* A folha do M3: sobe no celular, vira balão no computador. Devolve a
          quantidade pelo mesmo caminho do campo decimal (onQtySet). */}
      {temCalculadora ? (
        <CalculadoraAmbiente
          visible={calcAberta}
          onClose={() => setCalcAberta(false)}
          productName={item.name}
          unit={item.unit || "m²"}
          purchaseUnitLabel={item.purchaseUnit}
          purchaseFactor={item.purchaseFactor}
          defaultWastePct={defaultWastePct ?? 0}
          onUse={qty => onQtySet(qty)}
          // QA 23/09/2026: cada opção mostra quanto custa, no preço da
          // linha (o do chip escolhido) e, com o preço no cartão, no outro.
          unitPrice={item.price}
          otherUnitPrice={item.otherPrice}
          otherLabel={item.otherLabel}
        />
      ) : null}
    </View>
  );
}

/** A folha de estilo de outra tela para as linhas da venda (nomes de `s`). */
export type VisualDaLinha = { estilos: any; perigo: string; apagado: string };
/** Os estilos de hoje, para a tela nova trocar só o que muda. */
export const estilosDaLinha = () => s;

const ITEM_AVATAR = 32;
const ITEM_AVATAR_GAP = 8;

const s = StyleSheet.create({
  // 17/11/2026 (p-147): "Finalizando a venda…" em cima dos itens.
  finalizando: { flexDirection: "row", alignItems: "flex-start", gap: 10, padding: 10, paddingHorizontal: 12, borderRadius: 10, backgroundColor: Colors.violetD, borderWidth: 1, borderColor: Colors.border2, marginBottom: 10 },
  finalizandoT: { fontSize: 13, fontWeight: "700", color: Colors.ink },
  finalizandoTxt: { fontSize: 12.5, color: Colors.ink2, lineHeight: 18 },
  guardado: { flexDirection: "row", alignItems: "flex-start", gap: 6, marginTop: 6, paddingTop: 6, borderTopWidth: 1, borderTopColor: Colors.border2 },
  guardadoTxt: { flex: 1, fontSize: 12.5, color: Colors.green, fontWeight: "600", lineHeight: 18 },
  cart: { flex: 1, flexDirection: "column", overflow: "hidden" },
  head: { flexShrink: 0, padding: 18, paddingHorizontal: 20, position: "relative", overflow: "hidden" },
  headRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  headLabel: { fontSize: 9, fontWeight: "700", color: HEAD_INK_DIM, letterSpacing: 1.5, textTransform: "uppercase" },
  // 29/08/2026: não é mais um número de venda (a venda ainda nem existe no
  // backend) — é um rótulo de estado. Saiu do monospace pra não ser lido como
  // número fiscal.
  headOrd: { color: "#e9d5ff", fontSize: 9, fontWeight: "700", letterSpacing: 1.2, textTransform: "uppercase" },
  totalRow: { flexDirection: "row", alignItems: "baseline", marginTop: 10, marginBottom: 6 },
  cur: { fontSize: 20, color: HEAD_INK, opacity: 0.75, marginRight: 6, lineHeight: 40, fontWeight: "400" },
  totalInt: { fontSize: 40, color: HEAD_INK, fontWeight: "700", letterSpacing: -1, lineHeight: 42 },
  cents: { fontSize: 20, color: HEAD_INK, opacity: 0.8, lineHeight: 40, fontWeight: "500" },
  meta: { flexDirection: "row", justifyContent: "space-between", paddingTop: 12, marginTop: 4, borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.22)" },
  metaK: { fontSize: 9, fontWeight: "700", color: HEAD_INK_DIMMER, letterSpacing: 1, textTransform: "uppercase" },
  metaV: { fontFamily: Platform.OS === "web" ? ("ui-monospace, monospace" as any) : "monospace", fontSize: 12, color: HEAD_INK, fontWeight: "700", marginTop: 3 },
  subtitle: { fontSize: 10, color: HEAD_INK_DIMMER, marginTop: 10 },
  // Par "Dinheiro ou PIX · Cartão" (preço no cartão). Cabe no bloco violeta
  // do celular em ≈ 36px: rótulo 10 + valor 13 + respiro.
  par: { flexDirection: "row", gap: 6, marginBottom: 8 },
  parItem: {
    flex: 1, minWidth: 0, borderRadius: 9, paddingVertical: 4, paddingHorizontal: 8,
    borderWidth: 1, borderColor: "rgba(255,255,255,0.18)",
  },
  parItemOn: { backgroundColor: "rgba(255,255,255,0.18)", borderColor: "rgba(255,255,255,0.55)" },
  parK: { fontSize: 10, color: HEAD_INK_DIM, fontWeight: "600" },
  parV: { fontFamily: Platform.OS === "web" ? ("ui-monospace, monospace" as any) : "monospace", fontSize: 13, color: HEAD_INK, fontWeight: "700" },
  body: { flex: 1, minHeight: 0 },
  empty: { alignItems: "center", padding: 40, paddingHorizontal: 20, gap: 4 },
  emptyLoja: { color: Colors.ink, fontSize: 14, fontWeight: "700", letterSpacing: 0.2, textAlign: "center", marginTop: 12, marginBottom: 6 },
  emptyTxt: { color: Colors.ink2, fontSize: 12, fontFamily: Platform.OS === "web" ? ("ui-monospace, monospace" as any) : "monospace", letterSpacing: 0.6, textTransform: "uppercase", fontWeight: "700", textAlign: "center" },
  // Bloco de checkout que agora rola junto com os itens (pagamento+resumo+CPF).
  // Separador no topo pra destacar do fim da lista de itens.
  checkoutBlock: { marginTop: 8, paddingTop: 12, borderTopWidth: 1, borderTopColor: Glass.lineSoft },
  // CartItem 2-linhas. Linha 1: avatar+nome+total+trash. Linha 2: preço+qty.
  item: {
    paddingVertical: 8,
    borderBottomWidth: 1, borderBottomColor: Glass.lineFaint,
  },
  // 30/12/2026: linha escolhida pelo teclado. Barra violeta à esquerda e
  // fundo leve; o padding não muda (nada pula ao andar com ↑ ↓).
  itemEscolhido: {
    backgroundColor: Colors.violetD,
    borderRadius: 8,
    marginHorizontal: -6,
    paddingHorizontal: 6,
    borderLeftWidth: 3,
    borderLeftColor: Colors.violet,
  } as any,
  itemMudando: Platform.OS === "web"
    ? ({ boxShadow: "0 0 0 2px " + Colors.violet + ", 0 0 20px rgba(124,58,237,0.42)", borderLeftColor: "transparent", borderBottomColor: "transparent" } as any)
    : { borderWidth: 2, borderColor: Colors.violet },
  linhaDoVale: { flexDirection: "row", alignItems: "center", gap: ITEM_AVATAR_GAP },
  valeNomeRow: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 6 },
  valeNome: { fontSize: 13, color: Colors.ink, fontWeight: "600" },
  valeSelo: { fontSize: 10, fontWeight: "800", textTransform: "uppercase", letterSpacing: 0.6, color: Colors.violet3, backgroundColor: Colors.violetD, borderRadius: 5, paddingHorizontal: 6, paddingVertical: 2, overflow: "hidden" },
  valeDetalhe: { fontSize: 11, color: Colors.ink3, marginTop: 2 },
  valeValor: { minHeight: 44, marginVertical: -8 },
  valeEditando: { paddingVertical: 0, marginVertical: -8 },
  valeCampo: { width: 64, minHeight: 44, fontSize: 13 },
  valeTirar: { width: 44, height: 44, marginVertical: -8, marginLeft: -10, marginRight: -10, alignItems: "center", justifyContent: "center" },
  itemRow1: { flexDirection: "row", alignItems: "center", gap: ITEM_AVATAR_GAP },
  itemRow2: { flexDirection: "row", alignItems: "center", marginTop: 6 },
  itemIndent: { width: ITEM_AVATAR + ITEM_AVATAR_GAP, flexShrink: 0 },
  itemImg: { width: ITEM_AVATAR, height: ITEM_AVATAR, borderRadius: 8, alignItems: "center", justifyContent: "center", flexShrink: 0 },
  itemLetter: { fontSize: 12, color: "#ffffff", fontWeight: "700", textShadowColor: "rgba(0,0,0,0.25)" as any, textShadowRadius: Platform.OS === "web" ? 4 : 0 as any },
  itemName: { fontSize: 13, color: Colors.ink, fontWeight: "600", flex: 1, minWidth: 0 },
  itemMeta: { fontFamily: Platform.OS === "web" ? ("ui-monospace, monospace" as any) : "monospace", fontSize: 10.5, color: Colors.ink3, letterSpacing: 0.2 },
  // Preço no cartão: o outro método, em cinza, depois do unitário. Encolhe
  // antes do controle de quantidade.
  itemOther: { fontFamily: Platform.OS === "web" ? ("ui-monospace, monospace" as any) : "monospace", fontSize: 10, color: Colors.ink3, opacity: 0.85, flexShrink: 1, minWidth: 0, marginRight: 6 },
  itemMetaStrike: { fontFamily: Platform.OS === "web" ? ("ui-monospace, monospace" as any) : "monospace", fontSize: 10, color: Colors.ink3, letterSpacing: 0.2, textDecorationLine: "line-through", opacity: 0.7 },
  itemMetaDiscounted: { color: Colors.green, fontWeight: "700" },
  itemDiscBadge: { fontSize: 9, fontWeight: "800", color: Colors.green, backgroundColor: Colors.green + "1A", paddingHorizontal: 4, paddingVertical: 1, borderRadius: 4, overflow: "hidden" },
  // Edição inline do preço — Pressable que vira TextInput
  priceEditableTouch: {
    flexDirection: "row", alignItems: "center", gap: 4,
  },
  priceEditRow: {
    flexDirection: "row", alignItems: "center", gap: 4,
    backgroundColor: Colors.bg, borderRadius: 6,
    paddingHorizontal: 6, paddingVertical: 2,
    borderWidth: 1, borderColor: "rgba(124,58,237,0.4)",
  },
  priceEditPrefix: { fontSize: 10, color: Colors.ink3, fontWeight: "600" },
  priceEditInput: {
    fontFamily: Platform.OS === "web" ? ("ui-monospace, monospace" as any) : "monospace",
    fontSize: 11, color: Colors.ink, fontWeight: "700",
    minWidth: 60, paddingVertical: 0,
    textAlign: "right",
  },
  // Linha 3 (Matcon): a frase das embalagens, indentada como a linha 2.
  itemRow3: { flexDirection: "row", alignItems: "center", marginTop: 6 },
  pkgHint: {
    flex: 1, minWidth: 0,
    fontFamily: Platform.OS === "web" ? ("ui-monospace, monospace" as any) : "monospace",
    fontSize: 10.5, color: Colors.violet3, fontWeight: "600", letterSpacing: 0.2,
    backgroundColor: Colors.violetD,
    borderWidth: 1, borderColor: Colors.border2, borderRadius: 8,
    paddingHorizontal: 8, paddingVertical: 5,
  },
  // Botão "calcular ambiente" (M3): mesma linha da frase das embalagens,
  // encolhe antes dela e nunca some.
  calcBtn: {
    flexDirection: "row", alignItems: "center", gap: 5, flexShrink: 0,
    marginLeft: 6,
    paddingHorizontal: 9, paddingVertical: 6,
    borderRadius: 8, borderWidth: 1, borderColor: Colors.border2,
    backgroundColor: Colors.bg3,
  },
  calcBtnTxt: { fontSize: 10.5, fontWeight: "700", color: Colors.violet3, letterSpacing: 0.2 },
  // Campo decimal do Matcon (mockup .dec): borda violeta, número à direita e
  // a unidade em fonte menor ao lado. Sem − e + de propósito.
  decCtrl: {
    flexDirection: "row", alignItems: "center", gap: 5, flexShrink: 0,
    paddingHorizontal: 8, paddingVertical: 3,
    backgroundColor: Glass.lineSoft, borderRadius: 7,
    borderWidth: 1, borderColor: "rgba(124,58,237,0.45)",
  },
  decVal: {
    fontFamily: Platform.OS === "web" ? ("ui-monospace, monospace" as any) : "monospace",
    fontSize: 13, color: Colors.ink, fontWeight: "700",
    minWidth: 52, textAlign: "right", paddingVertical: 0,
  },
  decUnit: {
    fontFamily: Platform.OS === "web" ? ("ui-monospace, monospace" as any) : "monospace",
    fontSize: 10, color: Colors.ink3, fontWeight: "600",
  },
  // 31/12/2026: no carrinho estreito (1024) quem encolhe é o campo do número;
  // antes o + saía cortado na borda.
  encolhe: { flexShrink: 1, minWidth: 0 },
  // qtyCtrl tem espaço próprio na linha 2 — sem aperto.
  qtyCtrl: { flexDirection: "row", alignItems: "center", gap: 4, padding: 2, backgroundColor: Glass.lineSoft, borderRadius: 7, flexShrink: 0 },
  qtyBtn: { width: 24, height: 24, borderRadius: 6, backgroundColor: Glass.lineFaint, alignItems: "center", justifyContent: "center" },
  qtyBtnTxt: { color: Colors.ink, fontWeight: "700", fontSize: 14 },
  qtyVal: { fontFamily: Platform.OS === "web" ? ("ui-monospace, monospace" as any) : "monospace", fontSize: 13, color: Colors.ink, fontWeight: "700", minWidth: 18, textAlign: "center", paddingHorizontal: 2 },
  // Total à direita da linha 1, sem competir com qtyCtrl.
  itemPrice: { fontFamily: Platform.OS === "web" ? ("ui-monospace, monospace" as any) : "monospace", fontSize: 13, color: Colors.violet3, fontWeight: "700", textAlign: "right", flexShrink: 0 },
  // Lixeira: estado normal e estado de confirm (2o clique deleta)
  itemTrash: {
    width: 24, height: 24, borderRadius: 6,
    alignItems: "center", justifyContent: "center",
    backgroundColor: "transparent",
    flexShrink: 0,
  },
  itemTrashConfirm: {
    backgroundColor: "rgba(239,68,68,0.14)",
    borderWidth: 1, borderColor: "rgba(239,68,68,0.45)",
  },
  foot: { flexShrink: 0, padding: 12, paddingHorizontal: 16, paddingBottom: 16 },
  // 5 chips em uma linha (gap menor + paddingHorizontal menor pra crediário caber).
  payGrid: { flexDirection: "row", gap: 4, marginBottom: 10, flexWrap: "wrap" },
  payChip: { flex: 1, alignItems: "center", gap: 4, paddingVertical: 9, paddingHorizontal: 4, borderRadius: 9, minWidth: 56 },
  payChipActive: { backgroundColor: Colors.violetD, borderWidth: 1, borderColor: Colors.border2 },
  payLabel: { fontSize: 9.5, color: Colors.ink2, fontWeight: "600" },
  // Toggle "Dividir pagamento" — link sutil (não compete com chips)
  splitToggle: {
    flexDirection: "row", alignItems: "center", justifyContent: "center",
    gap: 6, paddingVertical: 6,
  },
  // "Dividir pagamento" e "Adicionar à comanda" lado a lado; em carrinho
  // estreito um desce para baixo do outro em vez de cortar.
  linksRow: {
    flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "center",
    columnGap: 18, rowGap: 0, marginBottom: 8,
  },
  splitToggleTxt: { fontSize: 11, color: Colors.violet3, fontWeight: "700", textTransform: "uppercase", letterSpacing: 0.5 },
  // Painel de splits
  splitPanel: {
    marginBottom: 12,
    padding: 8,
    backgroundColor: Glass.lineFaint,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Glass.lineBorderCard,
    gap: 8,
  },
  // Um pagamento do dividido: faixa de métodos + linha do valor.
  splitEntry: { gap: 5 },
  splitRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  // Os métodos dividem a largura numa linha só (nunca quebram): em 320px de
  // carrinho cada um tem ≈ 48px, o suficiente para "Crediário" em 10px.
  splitChips: { flexDirection: "row", flexWrap: "nowrap", gap: 3 },
  splitChip: {
    flex: 1, minWidth: 0, alignItems: "center", justifyContent: "center",
    paddingVertical: 6, paddingHorizontal: 2,
    borderRadius: 6,
    backgroundColor: Glass.lineSoft,
    borderWidth: 1, borderColor: "transparent",
  },
  splitChipActive: { backgroundColor: Colors.violetD, borderColor: "rgba(124,58,237,0.4)" },
  splitChipTxt: { fontSize: 10, color: Colors.ink3, fontWeight: "600" },
  splitValBox: {
    flexDirection: "row", alignItems: "center", gap: 4,
    backgroundColor: Colors.bg, borderRadius: 6,
    paddingHorizontal: 6, paddingVertical: 4,
    borderWidth: 1, borderColor: Glass.lineBorderCard,
    minWidth: 88,
  },
  splitValPrefix: { fontSize: 10, color: Colors.ink3, fontWeight: "600" },
  splitValInput: {
    flex: 1, textAlign: "right",
    fontFamily: Platform.OS === "web" ? ("ui-monospace, monospace" as any) : "monospace",
    fontSize: 12, color: Colors.ink, fontWeight: "700",
    paddingVertical: 0,
  },
  splitRemove: {
    width: 22, height: 22, borderRadius: 6,
    alignItems: "center", justifyContent: "center",
  },
  splitAdd: {
    flexDirection: "row", alignItems: "center", justifyContent: "center",
    gap: 5, paddingVertical: 6, borderRadius: 8,
    borderWidth: 1, borderStyle: "dashed", borderColor: "rgba(124,58,237,0.4)",
  },
  splitAddTxt: { fontSize: 11, color: Colors.violet3, fontWeight: "700" },
  // Preço no cartão: linha "o que falta" (tracejada, violeta) e a conta.
  splitAutoTag: { flex: 1, minWidth: 0, fontSize: 10, color: Colors.violet3, fontWeight: "700" },
  splitValBoxAuto: { borderStyle: "dashed" as any, borderColor: Colors.violet },
  splitNote: {
    fontSize: 11, color: Colors.ink2, lineHeight: 16,
    backgroundColor: Colors.violetD, borderWidth: 1, borderColor: Colors.border2,
    borderRadius: 9, paddingHorizontal: 10, paddingVertical: 7,
  },
  splitStatus: {
    flexDirection: "row", alignItems: "center", gap: 6,
    paddingVertical: 6, paddingHorizontal: 10,
    borderRadius: 8, borderWidth: 1,
  },
  splitStatusTxt: { fontSize: 10, fontWeight: "700", flex: 1 },
  sumRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 4 },
  sumRowTotal: { paddingTop: 10, marginTop: 6, borderTopWidth: 1, borderTopColor: Glass.lineSoft },
  sumK: { fontSize: 12, color: Colors.ink2, fontWeight: "500" },
  sumV: { fontFamily: Platform.OS === "web" ? ("ui-monospace, monospace" as any) : "monospace", color: Colors.ink, fontWeight: "700", fontSize: 12 },
  // FIX: paddingVertical removido do cpfRow e movido pro cpfInput.
  // Antes: padding ficava no View → clicks na borda do row não focavam o input.
  // Agora: input é o elemento que define a altura, toda a área visual é clicável.
  cpfRow: {
    flexDirection: "row", alignItems: "center", gap: 8,
    paddingHorizontal: 10,
    backgroundColor: Glass.lineFaint, borderRadius: 8,
    marginTop: 10, borderWidth: 1,
  },
  cpfLabel: {
    fontSize: 11, color: Colors.ink3, fontWeight: "600",
    textTransform: "uppercase", letterSpacing: 0.5,
  },
  cpfInput: {
    flex: 1, alignSelf: "stretch", textAlign: "right",
    fontFamily: Platform.OS === "web" ? ("ui-monospace, monospace" as any) : "monospace",
    fontSize: 12, color: Colors.ink, fontWeight: "600",
    paddingVertical: 8,
  },
  cpfBadge: {
    width: 20, height: 20, borderRadius: 10,
    alignItems: "center", justifyContent: "center",
  },
  cpfErr: {
    fontSize: 10, color: "#ef4444", fontWeight: "600",
    marginTop: 4, marginLeft: 4,
  },
  // 10/11/2026 (NFS-e automática): aviso das duas notas e o documento de
  // quem contratou (tela 3 do mockup).
  duasNotas: {
    flexDirection: "row", alignItems: "flex-start", gap: 8, marginTop: 10,
    paddingVertical: 8, paddingHorizontal: 10, borderRadius: 8,
    backgroundColor: Colors.violetD, borderWidth: 1, borderColor: Colors.border2,
  },
  duasNotasTxt: { flex: 1, fontSize: 11, color: Colors.ink2, lineHeight: 16 },
  docBox: {
    marginTop: 10, padding: 10, borderRadius: 10, borderWidth: 1,
    borderColor: Colors.border2, backgroundColor: Glass.lineFaint,
  },
  docHead: { flexDirection: "row", alignItems: "center", gap: 6 },
  docTitle: { fontSize: 11, color: Colors.ink, fontWeight: "800", textTransform: "uppercase", letterSpacing: 0.4 },
  docWhy: { fontSize: 11, color: Colors.ink3, lineHeight: 16, marginTop: 4 },
  docMsg: { fontSize: 10, color: Colors.ink3, fontWeight: "600", marginTop: 4, marginLeft: 2 },
  hintsBox: { flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 6, paddingHorizontal: 10, backgroundColor: Colors.amberD, borderRadius: 8, marginBottom: 10, borderWidth: 1, borderColor: "rgba(251,191,36,0.25)" },
  hintsList: { flex: 1, flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 4 },
  hintsTxt: { fontSize: 10, color: Colors.amber, fontWeight: "600" },
  hintsSep: { fontSize: 10, color: Colors.amber, opacity: 0.5 },
  // Chip tocável: borda + seta deixam claro que resolve ali mesmo, sem hover.
  // Altura mínima de 28 pra ter alvo de toque decente no tablet do balcão.
  hintChip: {
    flexDirection: "row", alignItems: "center", gap: 3,
    minHeight: 28, paddingVertical: 4, paddingHorizontal: 8,
    borderRadius: 7,
    backgroundColor: "rgba(251,191,36,0.12)",
    borderWidth: 1, borderColor: "rgba(251,191,36,0.45)",
  },
  hintChipTxt: { fontSize: 10, color: Colors.amber, fontWeight: "700" },
  ctaRow: { flexDirection: "row", gap: 8 },
  ctaRowTop: { flexDirection: "row", gap: 8 },
  ctaPriRow: { flexGrow: 1, flexShrink: 0, flexBasis: "auto" as any, paddingHorizontal: 8 },
  ctaNaLinha: { flexGrow: 1, flexShrink: 1, flexBasis: "auto" as any, paddingHorizontal: 8 },
  ctaPriFull: { alignSelf: "stretch", width: "100%" },
  ctaSec: { flex: 1, height: 46, borderRadius: 12, backgroundColor: Glass.lineFaint, borderWidth: 1, borderColor: Glass.lineBorderCard, alignItems: "center", justifyContent: "center" },
  ctaSecTxt: { fontSize: 13, color: Colors.ink, fontWeight: "700" },
  ctaAlt: { flex: 1.3, height: 46, borderRadius: 12, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, backgroundColor: Glass.lineFaint, borderWidth: 1, borderColor: "rgba(124,58,237,0.3)" },
  ctaAltTxt: { fontSize: 13, color: Colors.violet3, fontWeight: "700" },
  comandasBadge: { minWidth: 20, height: 20, paddingHorizontal: 6, borderRadius: 10, backgroundColor: Colors.violet, alignItems: "center", justifyContent: "center" },
  comandasBadgeTxt: { fontSize: 11, fontWeight: "700", color: "#fff" },
  // Card "Orçamento #N salvo" — mockup docs/mockups/matcon-modulo.html
  // (bloco "Salvar orçamento" do #carrinho).
  quoteCard: {
    backgroundColor: Colors.violetD, borderRadius: 10, borderWidth: 1, borderColor: "rgba(124,58,237,0.35)",
    padding: 10, marginBottom: 10, gap: 6,
  },
  quoteCardHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  quoteCardTitle: { fontSize: 12.5, color: Colors.ink, fontWeight: "800", flex: 1 },
  quoteCardSub: { fontSize: 11.5, color: Colors.ink2, fontWeight: "500" },
  // 22/09/2026 (QA): três ações agora (Enviar/Imprimir/Ver orçamentos) — em
  // carrinho estreito não cabem numa linha só, então quebra com flexWrap.
  quoteCardActs: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 2 },
  quoteCardWaBtn: {
    flexGrow: 1, flexBasis: 150, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5,
    height: 34, borderRadius: 8, backgroundColor: "#25D366",
  },
  quoteCardWaTxt: { fontSize: 11.5, color: "#fff", fontWeight: "700" },
  quoteCardGhostBtn: {
    flexGrow: 1, flexBasis: 90, minWidth: 80, alignItems: "center", justifyContent: "center", height: 34, borderRadius: 8,
    backgroundColor: Glass.lineFaint, borderWidth: 1, borderColor: Glass.lineBorderCard,
  },
  quoteCardGhostTxt: { fontSize: 11.5, color: Colors.ink, fontWeight: "700" },
  ctaPri: { height: 46, borderRadius: 12, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  ctaPriTxt: { fontSize: 13, color: "#fff", fontWeight: "700", letterSpacing: 0.3 },
});

export default CartPanel;
