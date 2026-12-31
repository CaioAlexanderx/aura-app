import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { pdvApi } from "@/services/api";
import * as tempos from "@/services/temposDaVenda";
import { baixarEstoqueNoCache, produtosComVarianteVendida, FOLGA_MS } from "@/utils/estoqueAposVenda";
import { esquecerVariacoes } from "@/utils/cacheDeVariacoes";
import type { PdvSaleResponse } from "@/services/salesApi";
import { METODO_CREDITO, pagamentosComCredito } from "@/components/screens/pdv/creditoDaCliente";
import {
  ehErroDoVale, METODO_VALE, pagamentosDosVales, repartirVales, somaDosVales, TEXTOS_DO_VALE, valesNoCorpo, valesValidos, VALES_POR_VENDA,
  type ValeEmUso, type ValeNoCarrinho, type ValesDaVenda,
} from "@/utils/valePresente";
import { valesDaResposta } from "@/services/valePresenteApi";
import type { MatconDaVenda } from "@/components/screens/pdv/matconDaVenda";
import type { LotAllocation } from "@/services/matconApi";
import { useAuthStore } from "@/stores/auth";
import { toast } from "@/components/Toast";
import { avisoDeEstoque } from "@/utils/salao";
import { textoDoErro } from "@/components/screens/pdv/erroNoCaixa";
import { aoRecarregar, apagarVendaGuardada, guardarVenda, recuperarVenda } from "@/utils/vendaGuardada";
import { chaveDaTaxa, chaveDasComandas, chaveDoCouvert, cobradoNoCarrinho, ehIdDeCatalogo, linhaDoCouvert, taxaDeServico, type Comanda, type ItensPorLinha } from "@/utils/comanda";
import { chaveDaComandaNoSalao, chaveDoSalao, salaoApi } from "@/services/salaoApi";
import { comandaApi } from "@/services/comandaApi";
import { camposDaCondicionalNaVenda, ehErroDaCondicional } from "@/utils/condicionalNoCaixa";
import { TEXTOS_DA_MUDANCA, avisoDaVendaNoLugar, camposDaMudancaNaVenda, ehRecusaDaMudanca, ehVendaNoLugar, itensQueBaixam, lerNoLugar, levouDoProduto, type ControleDaMudanca } from "@/utils/vendaNoLugar";
import { linhaDoFrete, valorDoFrete } from "@/utils/frete";
import { camposDaEntregaNaVenda, entregaValeParaACliente, type EntregaDaVenda } from "@/utils/entregaDaVenda";
import { enderecoDoCliente, type Endereco } from "@/components/endereco/endereco";
import { mensagemErroCarneDaVenda } from "@/utils/crediarioCarne";
import { novaChaveDaVenda } from "@/utils/chaveDaVenda";
import { falhaDeConexao } from "@/utils/leituraRapida";
import { chaveSemCadastro, comIdDaVenda, SEM_DESCRICAO, type SemCadastro } from "@/utils/vendaSemCadastro";
import { finalizarPelaFila } from "@/lib/offline/caixaPelaFila";
import { enviarVendaOnline } from "@/lib/offline/clienteNaVendaOnline";
import { mensagemDaVendaSemConexao, mensagemDaFilaRecusada } from "@/components/screens/pdv/vendaSemInternet";

import { ehDesktop } from "@/lib/desktop";

// ap-30b: recusas do crediário na fila do PC. A lojista lê a frase que o
// Caixa online mostraria (crédito bloqueado, parcelas acima do máximo, sem cliente).
const RECUSAS_DO_CREDIARIO = ["CLIENTE_BLOQUEADO", "PARCELAS_ACIMA_DO_MAXIMO", "CREDIARIO_SEM_CLIENTE"];
import { QUERY_KEY as CHAVE_DO_CAIXA } from "@/hooks/useCaixa";
import { promoDoItem } from "@/utils/precoEfetivo";
import { docValido, ehServico } from "@/utils/nfseAutomatica";
import type { NotaFiscal } from "@/utils/notaDoItem";
import {
  CARTAO_DESLIGADO, contaComOServidor, ehCartao, editarPrecoNoDividido, editarPrecoProporcional, linhasNoMetodo, linhasRateadas,
  precoNoCartaoDoItem, r2, resolverDividido, statusDoDividido, totalComoNoServidor,
  type ConfigDoCartao, type ContaDaVenda, type DescontosDaVenda, type LinhaDoPayload, type PrecosDaLinha, type RegraDoCupom,
} from "@/utils/precoNoCartao";
import { idsDasOrdensNaVenda, ordensValidas, registrarOrdem, type OrdensNoCarrinho } from "@/utils/ordensNoCarrinho";
import { RESERVA_JA_VENDIDA, RESERVA_SEM_INTERNET, avisoDaReserva, reservasValidas, semReserva, soComPeca, type ReservasNoCarrinho } from "@/utils/reservasNoCarrinho";
import { somarQuantidade } from "@/utils/quantidadeNaBusca";
import { aoCentavo, mensagemDaConfirmacao, resolverDescontoManual, type DescontoManual } from "@/utils/descontoManual";

// 16/12/2026: quanto o Caixa espera a fila do PC guardar a venda sem internet.
const PRAZO_DA_FILA_MS = 15000;

// 22/09/2026 (Matcon M0): o item carrega a unidade de venda do produto e,
// quando existe, a unidade de compra + o fator (caixa de 2,32 m²). Tudo
// opcional: produto sem unidade cadastrada, ou loja sem o toggle, continua
// exatamente como antes — quem decide o controle do carrinho é o CartPanel,
// aqui só viajam os dados. `qty` sempre foi number e continua number: nenhum
// parseInt/Math.round no caminho até o payload da venda.
export type CartItem = {
  productId: string;
  name: string;
  price: number;
  qty: number;
  listPrice?: number;
  unit?: string;
  purchaseUnit?: string | null;
  purchaseFactor?: number | null;
  // 22/09/2026 (preço no cartão, docs/mockups/preco-no-cartao.html tela 3).
  // Só existem com a opção da loja ligada. No estado do carrinho `price` e
  // `listPrice` são SEMPRE os do dinheiro e estes dois, os do cartão —
  // guardados no momento em que o item entra, como o preço de hoje. O
  // `cart` que o hook devolve é a VISTA do chip escolhido: `price`/
  // `listPrice` do método, e os quatro preços em cash*/card*.
  cardPrice?: number;
  cardListPrice?: number;
  cashPrice?: number;
  cashListPrice?: number;
  // 08/11/2026 (De/Por, p-87): preço normal ("De") de item em promoção, só
  // para mostrar "de R$ X por R$ Y". Nunca vai no POST: o unit_price é o
  // preço da promoção (`price`/`listPrice`), como o contrato pede. O do
  // cartão vai em `promoDeCard` (opção da loja ligada).
  promoDe?: number;
  promoDeCard?: number;
  // 10/11/2026 (migration 442): "Sai em" do cadastro — decide se o item conta
  // como da NFS-e no carrinho (utils/notaDoItem.vaiNaNfse). Só viaja.
  notaFiscal?: NotaFiscal | null;
  // 30/12/2026 (vender sem cadastrar): só o valor e o que a pessoa digitou.
  // `name` é o que a tela mostra; `itemId`, a linha gravada na venda.
  semCadastro?: SemCadastro;
  itemId?: string;
};

// Multi-pagamento: cada entrada vira uma `detPag` no SEFAZ NFC-e (tPag = method, vPag = value).
// O backend mapeia method PDV → tPag SEFAZ (dinheiro→01, cartao→03, debito→04, pix→17,
// crediario→05 — Crédito Loja; F4 correcao 29/05/2026).
export type PaymentEntry = {
  method: string;        // chave do PDV: "dinheiro" | "pix" | "debito" | "cartao" | "crediario"
  value: number;         // valor em R$
  change?: number;       // troco (só faz sentido em dinheiro)
  // 22/09/2026 (preço no cartão, só com a opção ligada): a linha "o que
  // falta" — se preenche sozinha pela regra do dividido até alguém digitar
  // nela. Nunca vai no POST.
  auto?: boolean;
  // 22/12/2026 (vale-presente): só na linha method "vale_presente". O vale
  // de onde sai o valor e o "Aceitar mesmo assim" do vencido.
  codigo?: string;
  aceitar_vencido?: boolean;
};

/** A venda em andamento, como vai para o localStorage (por empresa e
 *  usuário, 24 h — utils/vendaGuardada). */
type VendaGuardada = {
  cart: CartItem[];
  payment: string;
  selectedCustomerId: string | null;
  selectedCustomerName: string | null;
  selectedCustomerPhone: string | null;
  selectedEmployeeId: string | null;
  selectedEmployeeName: string | null;
  sellerName: string;
  couponCode: string;
  couponApplied: { code: string; discount: number } | null;
  couponRule: (RegraDoCupom & { code: string }) | null;
  discountType: "%" | "R$";
  discountValue: string;
  cpfNaNota: string;
  /** 10/11/2026 (NFS-e): nome de quem contratou o serviço. Ausente = vazio. */
  nomeNaNota?: string;
  splitMode: boolean;
  splitPayments: PaymentEntry[];
  quoteId: string | null;
  comanda?: ComandaNoCarrinho | null;
  /** 21/12/2026 (qa-me-01): ordens de serviço no carrinho. Ausente = nenhuma. */
  ordens?: OrdensNoCarrinho;
  /** 31/12/2026 (Quero essa): reservas no carrinho. Ausente = nenhuma. */
  reservas?: ReservasNoCarrinho;
  lotAllocations: Record<string, LotAllocation[]>;
  /** 30/10/2026: o frete digitado (texto do campo). Ausente = sem frete. */
  frete?: string;
  /** 22/12/2026: vales-presente à venda e os lidos para pagar. Ausentes = nenhum. */
  vales?: ValeNoCarrinho[];
  valesLidos?: ValeEmUso[];
  /** 17/10/2026 (tq-15): a chave de idempotência da venda viaja junto —
   *  duas abas com o mesmo carrinho restaurado mandam a MESMA chave.
   *  Ausente em venda guardada antes disso (a aba fica com a sua). */
  idempotencyKey?: string;
};

// 17/10/2026 (tq-15, Aura-backend#850): chave de idempotência da venda. Um
// uuid por carrinho, enviado no cabeçalho Idempotency-Key do POST /pdv/sale.
// Nasce com o carrinho, vai junto na venda guardada e só é renovada depois de
// uma venda concluída (ou quando o servidor avisa que a chave já foi usada
// com outros itens). Timeout seguido de nova tentativa, a repetição
// automática do request() e a segunda aba mandam a mesma chave: o servidor
// devolve a venda já registrada em vez de gravar outra.
// 18/10/2026 (tq-18): a função mora em utils/chaveDaVenda (o Studio, a Ótica e
// o Financeiro usam a mesma) e segue exportada daqui como antes.
export { novaChaveDaVenda };

/** A comanda que este carrinho está cobrando (09/10/2026). `name` (17/10,
 *  tc-01) só para o aviso de cobrança.
 *  `itemIds`/`itemQty` (17/10, tc-04): os itens da comanda que esta venda
 *  cobra (comanda_item_ids / comanda_item_qty no POST). Ausentes = a comanda
 *  inteira, como antes. */
export type ComandaNoCarrinho = {
  id: string; number: number; feePct: number; name?: string | null;
  itemIds?: string[]; itemQty?: Record<string, number>;
  /** Só uma parte da comanda: ela continua aberta depois da venda. É da tela;
   *  não vai no POST. */
  parcial?: boolean;
  /** Na cobrança de uma parte: os itens da comanda por trás de cada linha, para
   *  a venda cobrar o que ficou no carrinho. É da tela; não vai no POST. */
  porLinha?: ItensPorLinha;
  /** De onde sai a taxa de serviço: as linhas da comanda no carrinho e o que
   *  falta nelas para dar o consumo do servidor (centavos de arredondamento).
   *  É da tela; não vai no POST. */
  taxaSobre?: { linhas: string[]; ajuste: number };
};

/** C12: o que o Caixa da condicional entrega ao carrinho (hooks/useCondicionalNoCaixa). */
export type ControleDaCondicional = {
  /** A condicional que esta venda cobra; null = venda comum. */
  naVenda: { id: string; itemIds: string[] } | null;
  /** Recusa COND_* do servidor (409/422). */
  aoErro: (err: any) => void;
  /** Venda registrada. */
  aoVender: () => void;
};

export type SaleResult = {
  id: string;
  /** ap-30 (14/12/2026): venda guardada no PC (sem internet), na fila para
   *  subir. `id` é o sale_id que o servidor vai gravar; ainda não tem número
   *  nem nota. */
  offline?: boolean;
  /** C12: venda que cobrou uma condicional (sem garantia de rascunho antigo). */
  daCondicional?: boolean;
  /** 28/12/2026: venda lançada pelo histórico do produto, no lugar de uma mudança à mão. */
  noLugar?: { texto: string; produto: string };
  // 01/09/2026: sequencial legivel por empresa que o backend passou a devolver
  // em body.sale.sale_number. SO EXIBICAO (recibo) — `id` continua sendo a
  // chave de toda rota. null/undefined em venda antiga ou fallback offline.
  saleNumber?: number | null;
  total: number;
  payment: string;       // método "primário" — primeira entrada quando split, ou o único quando single
  payments?: PaymentEntry[]; // populado quando splitMode foi usado (length >= 1)
  items: CartItem[];
  date: string;
  // 31/08/2026 (OS): id do cliente vinculado. SaleComplete usa pra buscar
  // as OS "pronta" dele e oferecer entrega+vinculo na tela de sucesso.
  customerId?: string;
  customerName?: string;
  customerPhone?: string;   // pra wa.me share da NFC-e
  employeeName?: string;
  sellerName?: string;
  couponCode?: string;
  couponDiscount?: number;
  manualDiscount?: number;
  // QA 23/09/2026: a conta que a tela final mostra, do jeito que o servidor
  // gravou (subtotal − discount = total). Ausentes em venda antiga: a tela
  // cai na soma dos itens.
  subtotal?: number;
  discount?: number;
  /** 30/10/2026 (Frete no Caixa): o frete cobrado nesta venda. Ausente ou
   *  0 = venda sem frete. Está dentro de `subtotal` e `total`. */
  frete?: number;
  /** 22/12/2026 (vale-presente): o que o servidor vendeu e baixou nesta
   *  venda, com código e saldo. Ausente = venda sem vale-presente.
   *  `total`, `subtotal` e `items` são SÓ dos produtos (o vale vendido não é
   *  faturamento); venda só de vale tem `total` 0 e `items` vazio. */
  valePresente?: ValesDaVenda;
  /** O que a cliente pagou: `total` + vales-presente vendidos. Só existe na
   *  venda que vendeu vale-presente. */
  totalPago?: number;
  /** 09/11/2026 (entrega, parte 2): para onde vai a entrega desta venda —
   *  o retrato que o servidor gravou (sales.delivery_address) ou o que a
   *  trava do frete juntou. Ausente = a tela final usa o cadastro do
   *  cliente (venda sem frete). */
  entrega?: Endereco | null;
  cpfNaNota?: string;       // CPF do consumidor (opcional, pra NFC-e)
  /** 10/11/2026 (NFS-e automática): CPF/CNPJ (válido) e nome de quem
   *  contratou, quando o carrinho tinha serviço. Vai no POST /pdv/sale
   *  (nfse_tomador) e a tela final ainda o usa como rede de segurança
   *  (utils/entregarTomador). Ausente em venda só de produto. */
  tomador?: { doc: string; nome?: string | null };
  // QA 23/09/2026 (Matcon): o `matcon` da resposta do POST /pdv/sale —
  // entrega criada pela venda de orçamento e pontos da indicação. Ausente
  // em loja sem Matcon/venda de balcão; a tela final só lê se vier.
  matcon?: MatconDaVenda | null;
};

// Crediário (F1 29/05/2026): venda fica como "a receber" no ledger do cliente
// (customer_credit_transactions debit + transactions A Receber).
// OBRIGATÓRIO: customer_id deve estar preenchido quando payment=crediario.
// Backend retorna 422 CREDIARIO_REQUIRES_CUSTOMER caso contrário — o onError
// abaixo trata esse caso com mensagem acionável para o lojista.
export const PAYMENTS = [
  { key: "dinheiro",  label: "Dinheiro" },
  { key: "pix",       label: "PIX" },
  { key: "debito",    label: "Débito" },
  { key: "cartao",    label: "Crédito" },
  { key: "crediario", label: "Crediário" },
];

// 12/11/2026: o desconto manual vai até 100% do total, com confirmação
// acima de 50% (utils/descontoManual). Antes havia aqui um teto silencioso
// de 50% (MAX_DISCOUNT_PCT): R$ 80 numa peça de R$ 139,90 virava R$ 69,95.

// FIX 06/05/2026: pid estava retornando cartKey inteiro (incluía __variantId),
// causando "invalid input syntax for type uuid" no backend ao finalizar split.
// 09/10/2026: linha sem produto do cadastro (taxa de serviço da comanda, item
// avulso de orçamento) tem chave sintética no carrinho. Mandá-la como
// product_id derrubava a venda no backend ("invalid input syntax for type
// uuid"); sem product_id o item entra só com o nome e não mexe em estoque.
function idDoCadastro(pid: string): string | undefined {
  return ehIdDeCatalogo(pid) ? pid : undefined;
}

/** O lápis. Sem cadastro não há preço de tabela: mudar o valor é corrigir, não é desconto. */
function comPrecoNovo(i: CartItem, cash: number, card: number): CartItem {
  return i.semCadastro
    ? { ...i, price: cash, listPrice: cash, cardPrice: card, cardListPrice: card }
    : { ...i, price: cash, cardPrice: card };
}

function decomposeCartKey(cartKey: string): { pid: string; vid: string | null } {
  // C12: "~cN" separa linhas do mesmo produto+variante com preços diferentes (condicional).
  cartKey = cartKey.replace(/~c[0-9]+$/, "");
  var idx = cartKey.indexOf("__");
  if (idx < 0) return { pid: cartKey, vid: null };
  return { pid: cartKey.slice(0, idx), vid: cartKey.slice(idx + 2) };
}

/** C12: o "~cN" que separa linhas da condicional não sai do carrinho (NFC-e, garantia, tela final). */
function semSufixoDaCondicional(itens: CartItem[]): CartItem[] {
  if (!itens.some(function(i) { return /~c[0-9]+$/.test(i.productId); })) return itens;
  return itens.map(function(i) { return { ...i, productId: i.productId.replace(/~c[0-9]+$/, "") }; });
}

function round2(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

// 22/09/2026 (preço no cartão): o hook recebe a opção da loja
// (utils/precoNoCartao.lerConfigDoCartao). Sem ela — ou com ela desligada —
// todo o caminho é o de antes: nenhum item ganha preço no cartão, a vista é
// o próprio estado e o payload sai idêntico.
export function useCart(
  cardCfg: ConfigDoCartao = CARTAO_DESLIGADO,
  // 14/10/2026: `recuperar: false` = não restaura a venda guardada (Caixa
  // aberto com ?quote=: o carrinho é o do orçamento). Vale só na montagem.
  opcoes: {
    recuperar?: boolean;
    /** 09/11/2026: o servidor recusou a venda com frete por falta de
     *  endereço (422 DELIVERY_ADDRESS_REQUIRED). Recebe o cliente da venda. */
    aoFaltarEntrega?: (customerId: string | null) => void;
    /** Quero essa: a venda com reserva saiu (a primeira foi no POST; as outras ainda
     *  precisam apontar para a venda) ou foi recusada, sem `vendaId`, porque a reserva
     *  já tem outra venda. */
    aoVenderReservas?: (vendaId: string | null, reservas: string[]) => void;
    /** 22/12/2026: o servidor recusou a venda por causa de um vale-presente
     *  usado nela (saldo gasto em outra venda, venceu…). A frase já saiu; o
     *  carrinho fica como está e a caixa do vale se atualiza. */
    aoRecusarVale?: (err: any) => void;
    /** C12 (26/11/2026): o Caixa aberto pela condicional. Um ref lido na hora
     *  de vender: sem condicional (o caso de sempre) é null e o POST, a guarda
     *  da venda e os erros são exatamente os de antes. */
    condicional?: { current: ControleDaCondicional | null };
    /** 28/12/2026: o Caixa aberto por "Lançar a venda" do histórico do produto.
     *  Mesmo desenho da condicional: null = a venda de sempre, sem campo a mais. */
    mudanca?: { current: ControleDaMudanca | null };
    /** ap-37 (22/12/2026): a loja exige caixa aberto (pdv_settings.caixa_enabled).
     *  No app para PC sem internet, a venda pela fila sem sessão de caixa
     *  (aberta online ou neste computador) é barrada como online. */
    caixaObrigatorio?: boolean;
  } = {},
) {
  const cartaoOn = cardCfg.enabled === true;
  // 22/09/2026 (Matcon M1): id do orçamento que montou este carrinho
  // (Caixa aberto com ?quote=). Vai como quote_id no POST da venda — o
  // backend grava converted_sale_id e cria a 1ª entrega; sem isso o
  // pedido nasceria duas vezes (docs/CONTRACT_MATCON.md, convert). Zera
  // junto com o carrinho.
  var [quoteId, setQuoteId] = useState<string | null>(null);

  // 09/10/2026 (Comandas): a comanda que montou este carrinho ("Fechar
  // comanda"). Vai como comanda_id no POST da venda e o backend fecha a
  // comanda na mesma transação. Zera junto com o carrinho, como o quoteId —
  // e também quando o operador esvazia o carrinho na mão (efeito abaixo):
  // carrinho vazio não está cobrando comanda nenhuma.
  var [comanda, setComanda] = useState<ComandaNoCarrinho | null>(null);
  // 29/12/2026: a comanda DESTE desenho da tela, para a resposta do couvert.
  const comandaRef = useRef<ComandaNoCarrinho | null>(null);
  comandaRef.current = comanda;
  // A comanda cujo couvert está sendo tirado no servidor (a ref segura o toque
  // duplo; o estado esmaece a linha).
  const tirandoCouvertRef = useRef<string | null>(null);
  const [tirandoCouvert, setTirandoCouvert] = useState<string | null>(null);

  // 21/12/2026 (qa-me-01, utils/ordensNoCarrinho): ordens de serviço postas
  // no carrinho (carro pronto, óculos sem sinal). Vão como service_order_ids
  // no POST da venda e o backend grava o vínculo na mesma transação; sem
  // isso a ordem paga continuava pronta e o Caixa oferecia cobrar de novo.
  // Zera junto com o carrinho, como o quoteId.
  var [ordens, setOrdens] = useState<OrdensNoCarrinho>({});
  function registrarOrdemNoCarrinho(osId: string, chaves: string[]) {
    setOrdens(function (prev) { return registrarOrdem(prev, osId, chaves); });
  }

  // 31/12/2026 (Quero essa, utils/reservasNoCarrinho): a reserva que virou
  // linha do carrinho. A primeira vai como reserva_id no POST da venda.
  const [reservas, setReservas] = useState<ReservasNoCarrinho>({});
  function registrarReservaNoCarrinho(reservaId: string, linha: string) {
    setReservas(function (prev) { return { ...prev, [reservaId]: linha }; });
  }
  function soltarReserva(reservaId: string) { setReservas(function (prev) { return semReserva(prev, reservaId); }); }

  // 30/10/2026 (Frete no Caixa, utils/frete): o valor digitado no campo
  // "Frete / entrega". Vira a linha "Frete" do POST da venda e soma no
  // total DEPOIS do desconto — desconto é sobre os produtos, nunca sobre o
  // frete. Zera junto com o carrinho.
  var [freteValor, setFreteValor] = useState("");

  // 09/11/2026 (entrega, parte 2 — utils/entregaDaVenda): o que a trava da
  // venda com frete juntou ("Para onde vai a entrega?" / "Quem recebe a
  // entrega?"). Vale só para o cliente para quem foi preenchida. Zera
  // junto com o carrinho.
  var [entrega, setEntrega] = useState<EntregaDaVenda | null>(null);
  // 10/11/2026 (incidente): "Seguir sem identificar" / "Seguir sem
  // endereço" no modal da entrega. Vale para esta venda (o modal não abre
  // de novo) e zera junto com o carrinho: a venda seguinte pergunta.
  var [entregaDispensada, setEntregaDispensada] = useState(false);

  // 22/09/2026 (Matcon M3): id do profissional "indicado por" desta venda
  // (chip do Caixa — IndicadoPorChip via useMatconReferral). Vai como
  // referred_by_professional_id no POST da venda; o backend credita
  // floor(total/100) × matcon_points_per_100 no profissional
  // (docs/CONTRACT_MATCON.md, M3). Zera junto com o carrinho, mesmo padrão
  // de quoteId acima.
  var [referredProfessionalId, setReferredProfessionalId] = useState<string | null>(null);

  // 22/09/2026 (Matcon M4): de quais LOTES sai cada item, por productId do
  // carrinho (a mesma chave do setQty/removeItem, com o sufixo da variante).
  // Quem calcula é o carrinho — CartPanel/LoteDoItem, que conhece os saldos;
  // aqui só viajam os dados até `items[].lot_allocations` no POST da venda.
  // Item sem alocação NÃO manda o campo: o backend baixa do lote mais antigo
  // (FIFO), que é o default do contrato. Zera junto com o carrinho.
  var [lotAllocations, setLotAllocationsMap] = useState<Record<string, LotAllocation[]>>({});

  function mesmasAlocacoes(a: LotAllocation[] | undefined, b: LotAllocation[]): boolean {
    if (!a) return b.length === 0;
    if (a.length !== b.length) return false;
    return a.every(function (x, i) { return x.lot_id === b[i].lot_id && x.quantity === b[i].quantity; });
  }

  // Idempotente de propósito: o CartPanel reporta a cada recálculo (mudou a
  // quantidade, o lote preferido ou o saldo), e sem esta comparação o estado
  // novo a cada render viraria loop de render no item.
  function setLotAllocations(productId: string, allocations: LotAllocation[]) {
    var next = allocations || [];
    setLotAllocationsMap(function (prev) {
      if (mesmasAlocacoes(prev[productId], next)) return prev;
      if (next.length === 0) {
        if (!prev[productId]) return prev;
        var limpo = { ...prev };
        delete limpo[productId];
        return limpo;
      }
      var atualizado = { ...prev };
      atualizado[productId] = next;
      return atualizado;
    });
  }

  function clearLotAllocations() {
    setLotAllocationsMap(function (prev) { return Object.keys(prev).length === 0 ? prev : {}; });
  }
  const { company, isDemo, user } = useAuthStore();
  const qc = useQueryClient();
  const companyId = company?.id;

  const [cart, setCart] = useState<CartItem[]>([]);
  // 22/12/2026 (vale-presente): os vales à venda moram FORA de `cart`. Assim
  // desconto, cupom, preço no cartão, orçamento, condicional, pedido e comanda
  // nem os enxergam: só somam no total a cobrar, como o frete.
  const [vales, setVales] = useState<ValeNoCarrinho[]>([]);
  // Os vales lidos para pagar esta venda. Podem chegar antes do primeiro item.
  const [valesLidos, setValesLidos] = useState<ValeEmUso[]>([]);
  const nadaNaVenda = cart.length === 0 && vales.length === 0;
  // 10/11/2026: a saída "seguir sem identificar" vale só para esta venda.
  useEffect(function() { if (cart.length === 0) setEntregaDispensada(false); }, [cart.length]);
  const [payment, setPayment] = useState("pix");
  const [lastSale, setLastSale] = useState<SaleResult | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [selectedCustomerName, setSelectedCustomerName] = useState<string | null>(null);
  const [selectedCustomerPhone, setSelectedCustomerPhone] = useState<string | null>(null);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string | null>(null);
  const [selectedEmployeeName, setSelectedEmployeeName] = useState<string | null>(null);

  // Seller name (free text) — used by all plans
  const [sellerName, setSellerName] = useState<string>("");

  const [couponCode, setCouponCode] = useState("");
  const [couponApplied, setCouponApplied] = useState<{ code: string; discount: number } | null>(null);
  // O cupom de agora, lido por quem roda no mesmo tique de um setCouponApplied (venda guardada reposta + bipe).
  const couponRef = useRef(couponApplied);
  couponRef.current = couponApplied;
  // Preço no cartão: a REGRA do cupom (percent/fixed + valor), vinda do
  // validate. Com ela o cupom em % vale sobre o preço do método escolhido;
  // sem ela (ou opção desligada) vale o `discount` de sempre, fixo.
  const [couponRule, setCouponRule] = useState<(RegraDoCupom & { code: string }) | null>(null);

  const [discountType, setDiscountType] = useState<"%" | "R$">("%");
  const [discountValue, setDiscountValue] = useState("");
  // 12/11/2026: desconto acima de 50% só vai na venda depois de confirmado
  // ("Desconto de 80% (R$ 119,92). Confirma?"). A chave confirmada fica num
  // ref porque o "Confirmar desconto" retoma o Finalizar de um render
  // anterior; o state só redesenha a tela.
  const [, setDescontoConfirmado] = useState<string | null>(null);
  const descontoConfirmadoRef = useRef<string | null>(null);
  const [perguntaDoDesconto, setPerguntaDoDesconto] = useState<DescontoManual | null>(null);
  const continuarDepoisDoDescontoRef = useRef<null | (() => void)>(null);
  const perguntadoAoDigitarRef = useRef<string | null>(null);

  // CPF na nota (NFC-e) — caixa digita ou cliente fala. Independente de
  // selectedCustomer, mas o front pode pre-preencher quando aplicavel.
  const [cpfNaNota, setCpfNaNota] = useState<string>("");
  // 10/11/2026 (NFS-e automática): com serviço no carrinho o mesmo campo vira
  // "CPF ou CNPJ de quem contratou" e ganha o nome (opcional) ao lado.
  const [nomeNaNota, setNomeNaNota] = useState<string>("");

  // ── Multi-pagamento ─────────────────────────────────────────
  // splitMode=false → comportamento legado, único `payment` chip
  // splitMode=true → soma dos splitPayments deve fechar com totalAfterCoupon
  const [splitMode, setSplitMode] = useState(false);
  const [splitPayments, setSplitPayments] = useState<PaymentEntry[]>([]);

  // 17/11/2026 (INC-2026-11-17-03): quanto do crédito da cliente a venda usa
  // (a caixa "Crédito da cliente" do Caixa). O teto no saldo é do pai
  // (usePdvState, que lê o saldo); aqui o teto é o total da venda. Zero =
  // venda de sempre: nada abaixo muda e o POST sai idêntico.
  const [creditoPedido, setCreditoPedido] = useState(0);

  // tq-15: a chave da venda em andamento (ver novaChaveDaVenda). O ref é o
  // que o POST lê: o mesmo valor da tela no momento de finalizar.
  const [chaveDaVenda, setChaveDaVenda] = useState<string>(novaChaveDaVenda);
  const chaveDaVendaRef = useRef(chaveDaVenda);
  chaveDaVendaRef.current = chaveDaVenda;

  // ── A venda em andamento sobrevive à troca de página (14/10/2026) ───
  // Antes (QA 23/09/2026) só a troca de tema guardava a venda. Agora ela é
  // gravada a cada mudança (debounce curto) e ao sair da tela, no
  // localStorage, numa chave por EMPRESA + USUÁRIO, com validade de 24 h
  // (utils/vendaGuardada). Ao abrir o Caixa com o carrinho vazio ela volta em
  // silêncio e `vendaRecuperada` acende a faixa "Venda recuperada (N itens)".
  // O "indicado por" não viaja: quem manda nele é o chip do usePdvState.
  const usuarioId = user?.id ? String(user.id) : null;
  const vendaAtual: VendaGuardada | null = nadaNaVenda ? null : {
    cart, payment,
    selectedCustomerId, selectedCustomerName, selectedCustomerPhone,
    selectedEmployeeId, selectedEmployeeName, sellerName,
    couponCode, couponApplied, couponRule,
    discountType, discountValue, cpfNaNota,
    ...(nomeNaNota ? { nomeNaNota } : {}),
    splitMode, splitPayments,
    quoteId, comanda, lotAllocations,
    ...(Object.keys(ordens).length ? { ordens } : {}),
    ...(Object.keys(reservas).length ? { reservas } : {}),
    frete: freteValor,
    ...(vales.length ? { vales } : {}),
    ...(valesLidos.length ? { valesLidos } : {}),
    idempotencyKey: chaveDaVenda,
  };
  const vendaRef = useRef<VendaGuardada | null>(vendaAtual);
  vendaRef.current = vendaAtual;
  const empresaRef = useRef(companyId);
  empresaRef.current = companyId;
  const usuarioRef = useRef(usuarioId);
  usuarioRef.current = usuarioId;
  // Demo não guarda nada (empresa de mentira).
  const demoRef = useRef(isDemo);
  demoRef.current = isDemo;
  // Venda sendo registrada agora: nada é regravado até o servidor responder.
  // Sem isto, sair da tela com a venda em voo (o callback do mutate não roda
  // depois do unmount) deixaria o carrinho guardado de uma venda que o
  // servidor já registrou — e voltar ao Caixa a refaria.
  const finalizandoRef = useRef(false);
  // 17/11/2026 (p-146): o que foi bipado ou clicado com a venda em voo. Não
  // entra no carrinho que está sendo gravado (nem na tela, nem na venda, nem
  // no carrinho que volta se o servidor recusar): espera aqui e vira o
  // carrinho da próxima venda (newSale). O ref é o que addToCart lê (dois
  // bipes no mesmo render); o state só redesenha quem quiser mostrar.
  const proximaVendaRef = useRef<CartItem[]>([]);
  const [itensDaProximaVenda, setItensDaProximaVenda] = useState<CartItem[]>([]);
  function guardarParaAProximaVenda(itens: CartItem[]) {
    proximaVendaRef.current = itens;
    setItensDaProximaVenda(itens);
  }
  // Esta tela já teve itens: carrinho que VOLTA a ficar vazio apaga a guarda.
  // (Vazio na abertura não apaga: é quando a guarda ainda vai ser restaurada.)
  const jaTeveItens = useRef(false);
  // Restaurar é decisão da abertura (o Caixa aberto com ?quote= monta o
  // carrinho do orçamento e não pode herdar a venda antiga): fixa no mount.
  const podeRecuperar = useRef(opcoes.recuperar !== false);

  function guardarAgora(): boolean {
    if (demoRef.current || finalizandoRef.current || !vendaRef.current) return false;
    // C12: o carrinho da condicional não é guardado (Sair = nada gravado).
    if (condAtiva()) return false;
    return guardarVenda(empresaRef.current, usuarioRef.current, vendaRef.current);
  }
  // C12: no modo condicional a venda guardada da lojista não é gravada nem apagada.
  function condAtiva(): boolean {
    return !!(opcoes.condicional && opcoes.condicional.current) || !!(opcoes.mudanca && opcoes.mudanca.current);
  }
  /** "Lançar esta agora": a venda em memória vai para a guarda. false = não guardou. */
  function guardarVendaDaTela(): boolean {
    if (demoRef.current || finalizandoRef.current || !vendaRef.current) return false;
    return guardarVenda(empresaRef.current, usuarioRef.current, vendaRef.current);
  }
  // Venda da condicional concluída: a próxima "Nova venda" não apaga a guardada, recupera.
  const condVendaRef = useRef(false);
  // Pede ao efeito de recuperação para rodar de novo (depois de Sair da condicional).
  const [retomada, setRetomada] = useState(0);
  function retomarGuardada() {
    podeRecuperar.current = true;
    jaRecuperou.current = false;
    setRetomada(function(n) { return n + 1; });
  }
  function apagarGuarda() {
    if (condAtiva()) return;
    apagarVendaGuardada(empresaRef.current, usuarioRef.current);
  }

  // Troca de tema: descarga síncrona antes do reload (o debounce abaixo ainda
  // pode estar esperando). Devolve true quando guardou (o toggle avisa).
  useEffect(() => aoRecarregar(guardarAgora),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  []);

  // Guarda a cada mudança. Debounce curto: digitar a quantidade ou o desconto
  // não grava a cada tecla. O cleanup cancela o pendente; quem leva o último
  // estado ao sair da tela é o efeito de unmount, logo abaixo.
  useEffect(() => {
    if (nadaNaVenda) {
      if (jaTeveItens.current) {
        jaTeveItens.current = false;
        apagarGuarda();
      }
      return;
    }
    // C12: o carrinho da condicional não conta como "venda da lojista".
    if (condAtiva()) return;
    jaTeveItens.current = true;
    if (isProcessing || finalizandoRef.current) return;
    const t = setTimeout(guardarAgora, 400);
    return () => clearTimeout(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    cart, payment, selectedCustomerId, selectedCustomerName, selectedCustomerPhone,
    selectedEmployeeId, selectedEmployeeName, sellerName, couponCode, couponApplied, couponRule,
    discountType, discountValue, cpfNaNota, nomeNaNota, splitMode, splitPayments, quoteId, comanda, ordens, reservas, lotAllocations,
    vales, valesLidos, chaveDaVenda, isProcessing, companyId, usuarioId,
  ]);

  // Saiu da tela (trocou de página): leva o último estado, sem esperar o
  // debounce. Carrinho vazio ou venda em voo: não toca na guarda.
  // Com a tela final aberta, o que foi bipado para a próxima venda vira o
  // carrinho guardado (22/12/2026: "Preencher o NCM" sai direto dela).
  useEffect(() => () => {
    if (guardarAgora()) return;
    const espera = proximaVendaRef.current;
    if (!espera.length || vendaRef.current || demoRef.current || finalizandoRef.current || condAtiva() || condVendaRef.current) return;
    guardarVenda<VendaGuardada>(empresaRef.current, usuarioRef.current, {
      cart: espera, payment: "pix",
      selectedCustomerId: null, selectedCustomerName: null, selectedCustomerPhone: null,
      selectedEmployeeId: null, selectedEmployeeName: null, sellerName: "",
      couponCode: "", couponApplied: null, couponRule: null,
      discountType: "%", discountValue: "", cpfNaNota: "",
      splitMode: false, splitPayments: [], quoteId: null, lotAllocations: {},
    });
  },
  // eslint-disable-next-line react-hooks/exhaustive-deps
  []);

  // A venda que acabou de voltar (faixa "Venda recuperada"). Some quando o
  // carrinho esvazia ou o lojista dispensa.
  const [recuperada, setRecuperada] = useState<{ itens: CartItem[] } | null>(null);
  useEffect(() => {
    if (recuperada && cart.length === 0) setRecuperada(null);
  }, [cart.length, recuperada]);

  // Recuperação: só com a empresa E o usuário conhecidos. Na abertura o
  // /auth/me ainda não voltou (company null) ou a empresa ativa pode ser
  // outra (multi-CNPJ) — em vez de desistir, tenta de novo a cada empresa que
  // chegar, até recuperar uma vez. Venda de outra empresa fica guardada.
  // Carrinho que já começou nesta página NUNCA é sobrescrito.
  const jaRecuperou = useRef(false);
  // Repõe a venda guardada (usada ao abrir, depois de Sair da condicional e, de forma
  // síncrona, em newSale depois de uma venda da condicional). `extra` entra por cima.
  function aplicarGuardada(extra: CartItem[]): boolean {
    if (!companyId || !usuarioId) return false;
    const v = recuperarVenda<VendaGuardada>(companyId, usuarioId);
    if (!v || !Array.isArray(v.cart)) return false;
    // Não confia no que veio do storage: item sem id, sem quantidade ou sem
    // preço válido fica de fora.
    const itens = v.cart.filter(function (i) {
      return !!i && typeof i.productId === "string" && i.productId !== ""
        && isFinite(i.qty) && i.qty > 0 && isFinite(i.price) && i.price >= 0;
    });
    const valesGuardados = valesValidos(v.vales);
    if (itens.length === 0 && valesGuardados.length === 0) { apagarVendaGuardada(companyId, usuarioId); return false; }
    jaRecuperou.current = true;
    setCart(extra.length ? itens.concat(extra) : itens);
    if (itens.length > 0) setRecuperada({ itens: itens });
    setVales(valesGuardados);
    // O saldo guardado pode ter mudado: quem confere é o servidor, na venda.
    setValesLidos(Array.isArray(v.valesLidos) ? v.valesLidos.filter(function(l) { return !!l && !!l.vale && !!l.vale.codigo && Number(l.vale.saldo) > 0; }) : []);
    if (v.payment) setPayment(v.payment);
    setSelectedCustomerId(v.selectedCustomerId ?? null);
    setSelectedCustomerName(v.selectedCustomerName ?? null);
    setSelectedCustomerPhone(v.selectedCustomerPhone ?? null);
    setSelectedEmployeeId(v.selectedEmployeeId ?? null);
    setSelectedEmployeeName(v.selectedEmployeeName ?? null);
    setSellerName(v.sellerName || "");
    setCouponCode(v.couponCode || "");
    couponRef.current = v.couponApplied ?? null;
    setCouponApplied(v.couponApplied ?? null);
    setCouponRule(v.couponRule ?? null);
    setDiscountType(v.discountType === "R$" ? "R$" : "%");
    setDiscountValue(v.discountValue || "");
    setCpfNaNota(v.cpfNaNota || "");
    setNomeNaNota(v.nomeNaNota || "");
    setSplitMode(!!v.splitMode);
    setSplitPayments(Array.isArray(v.splitPayments) ? v.splitPayments : []);
    setQuoteId(v.quoteId ?? null);
    setComanda(v.comanda && v.comanda.id ? v.comanda : null);
    if (v.comanda && v.comanda.id) conferirCouvert(v.comanda);
    setOrdens(ordensValidas(v.ordens));
    setReservas(reservasValidas(v.reservas));
    setLotAllocationsMap(v.lotAllocations && typeof v.lotAllocations === "object" ? v.lotAllocations : {});
    setFreteValor(typeof v.frete === "string" ? v.frete : "");
    // tq-15: a venda restaurada continua com a chave dela (outra aba pode
    // estar com o mesmo carrinho). Guardada antes disso: fica a desta aba.
    if (typeof v.idempotencyKey === "string" && v.idempotencyKey) setChaveDaVenda(v.idempotencyKey);
    return true;
  }
  useEffect(() => {
    if (jaRecuperou.current || !podeRecuperar.current || demoRef.current || !companyId || !usuarioId) return;
    if (vendaRef.current) return;
    aplicarGuardada([]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyId, usuarioId, retomada]);

  // 29/12/2026: mudou a quantidade ou o preço do consumo da comanda, a taxa de
  // serviço muda junto (o preço dela não se edita). Só o valor da linha: sem
  // mexer no carrinho ele é o de sempre. Taxa excluída não volta.
  useEffect(() => {
    if (!comanda || !comanda.taxaSobre) return;
    const chave = chaveDaTaxa(comanda.id);
    const linha = cart.find(function(i) { return i.productId === chave; });
    if (!linha) return;
    const { linhas, ajuste } = comanda.taxaSobre;
    const doConsumo = cart.filter(function(i) { return linhas.indexOf(i.productId) >= 0; });
    const consumo = doConsumo.reduce(function(s, i) { return s + i.price * i.qty; }, 0);
    const taxa = doConsumo.length > 0 ? taxaDeServico(r2(consumo + ajuste), comanda.feePct) : 0;
    if (Math.abs(taxa - linha.price) < 0.005) return;
    setCart(function(prev) {
      if (!(taxa > 0)) return prev.filter(function(i) { return i.productId !== chave; });
      return prev.map(function(i) {
        if (i.productId !== chave) return i;
        const noCartaoNovo = i.cardPrice != null ? precoNoCartaoDoItem(taxa, null, cardCfg) : null;
        return {
          ...i, price: taxa, listPrice: taxa,
          ...(noCartaoNovo != null ? { cardPrice: noCartaoNovo, cardListPrice: noCartaoNovo } : {}),
        };
      });
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cart, comanda]);

  // 29/12/2026: a parte aumentada no carrinho até virar a comanda inteira leva
  // o couvert, como quem marca tudo; diminuiu de novo, ele sai. Sem isto o
  // servidor só recusava a venda no fim, com o cliente esperando.
  useEffect(() => {
    const por = comanda ? comanda.porLinha : null;
    if (!por || !por.couvert) return;
    const couvert = por.couvert;
    const cabe = !cobradoNoCarrinho(por, cart).sobra;
    const esta = cart.some(function(i) { return i.productId === couvert.key; });
    if (cabe && !esta) addToCart({ id: couvert.key, name: couvert.name, price: couvert.price });
    else if (!cabe && esta) setCart(function(prev) { return prev.filter(function(i) { return i.productId !== couvert.key; }); });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cart, comanda]);

  useEffect(() => {
    if (comanda && cart.length === 0) setComanda(null);
    // 29/12/2026 (qa-me-01): olha as ordens DESTE desenho da tela, como a comanda
    // acima. Com a função (prev), a limpeza apagava também as ordens que a
    // recuperação da venda acabou de repor, e a ordem podia ser cobrada de novo.
    if (cart.length === 0 && Object.keys(ordens).length) setOrdens({});
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cart.length]);

  // Tirou a peça do carrinho (ou diminuiu a quantidade): a reserva dela sai
  // junto e volta a aparecer no cartão do Caixa.
  useEffect(() => {
    const ficam = soComPeca(reservas, cart);
    if (ficam !== reservas) setReservas(ficam);
  }, [cart, reservas]);

  // 17/11/2026 (p-149): o catálogo é conferido com o servidor uma vez,
  // FOLGA_MS depois da última venda (utils/estoqueAposVenda.ts).
  const recargaDoCatalogo = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    // Saindo do Caixa com recarga marcada: confere já (a próxima tela vê o
    // estoque do servidor).
    if (recargaDoCatalogo.current) {
      clearTimeout(recargaDoCatalogo.current);
      recargaDoCatalogo.current = null;
      qc.invalidateQueries({ queryKey: ["products", companyId] });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyId]);

  const saleMutation = useMutation({
    // ap-13a: cliente criada no PC sem internet vai com o id que o servidor
    // conhece (lib/offline/clienteNaVendaOnline). Sem isso, a internet volta
    // e a venda dela trava em 404 "Cliente não encontrado".
    // ap-37: caixa aberto no PC sem internet cuja abertura ainda está na fila:
    // no 409 CAIXA_REQUIRED a fila sobe e o POST repete (mesmo arquivo).
    mutationFn: (body: any) => enviarVendaOnline(body, (b: any) => pdvApi.createSale(companyId!, b, { idempotencyKey: chaveDaVendaRef.current }), { companyId }),
    // 16/12/2026: sem isto o React Query PAUSAVA a venda quando o navegador
    // avisava "offline": nenhum POST, nenhum onError, e o Caixa preso em
    // "Finalizando a venda…" até a internet voltar. A venda tem de sair e
    // falhar na hora: no PC vai para a fila; no navegador, o aviso.
    networkMode: "always",
    onSuccess: (_res: any, body: any) => {
      // 17/11/2026 (p-149): antes o catálogo inteiro descia de novo a cada
      // venda. Agora o estoque dos itens vendidos baixa no cache na hora e a
      // conferência com o servidor vem uma vez, depois da última venda.
      var itensVendidos = Array.isArray(body?.items) ? body.items : [];
      // Venda no lugar de uma mudança à mão: aquelas peças já tinham saído.
      itensVendidos = itensQueBaixam(itensVendidos, lerNoLugar(_res), (opcoes.mudanca && opcoes.mudanca.current) || null);
      if (typeof qc.setQueriesData === "function") {
        qc.setQueriesData({ queryKey: ["products", companyId] }, function(old: any) { return baixarEstoqueNoCache(old, itensVendidos); });
      }
      produtosComVarianteVendida(itensVendidos).forEach(function(pid) { esquecerVariacoes(companyId, pid); });
      if (recargaDoCatalogo.current) clearTimeout(recargaDoCatalogo.current);
      recargaDoCatalogo.current = setTimeout(function() {
        recargaDoCatalogo.current = null;
        qc.invalidateQueries({ queryKey: ["products", companyId] });
      }, FOLGA_MS);
      qc.invalidateQueries({ queryKey: ["dashboard", companyId] });
      qc.invalidateQueries({ queryKey: ["transactions", companyId] });
      // 01/09/2026: invalida o prefixo inteiro (nao so ["customers", companyId]).
      // Com ?sort=recent a venda muda a ORDEM da lista, e o modo consolidado
      // guarda a lista sob ["customers","me"] — que a chave antiga nao alcancava.
      qc.invalidateQueries({ queryKey: ["customers"] });
      qc.invalidateQueries({ queryKey: ["employees", companyId] });
      // Crediário: invalida saldos pra UI de /clientes refletir o novo debit.
      qc.invalidateQueries({ queryKey: ["credit-balances", companyId] });
      // Fase 1: invalida credit-installments pra dashboard de inadimplência
      qc.invalidateQueries({ queryKey: ["credit-installments", companyId] });
      qc.invalidateQueries({ queryKey: ["credit-profile", companyId] });
    },
  });

  // ── Preço no cartão: a vista do chip ─────────────────────────
  // Crediário, dinheiro e PIX = preço do dinheiro; débito e crédito = preço
  // no cartão. Trocar de chip NÃO mexe no estado do carrinho (nem no cupom):
  // só escolhe qual dos dois preços guardados vale.
  const noCartao = cartaoOn && !splitMode && ehCartao(payment);
  const cartView: CartItem[] = useMemo(() => {
    if (!cartaoOn) return cart;
    return cart.map(function(i) {
      const card = i.cardPrice ?? i.price;
      const cardList = i.cardListPrice ?? card;
      return {
        ...i,
        cashPrice: i.price, cashListPrice: i.listPrice,
        cardPrice: card, cardListPrice: cardList,
        price: noCartao ? card : i.price,
        listPrice: noCartao ? cardList : i.listPrice,
        promoDe: noCartao ? i.promoDeCard : i.promoDe,
      };
    });
  }, [cart, cartaoOn, noCartao]);

  const total = cartView.reduce((s, i) => s + i.price * i.qty, 0);
  const itemCount = cart.reduce((s, i) => s + i.qty, 0);

  // 12/11/2026: até 100% do total, ao centavo como o backend (meio centavo
  // para cima), R$ acima do total vira o total — e a tela diz isso
  // (DiscountSection). Com preço no cartão, é o subtotal do método da vista.
  const descontoManual = resolverDescontoManual(r2(total), discountType, discountValue);
  let manualDiscountAmount = descontoManual.valor;

  let couponDiscount = couponApplied?.discount || 0;
  // 12/11/2026: ao centavo — sem isso a tela final ficava com 29,980000000000004.
  let totalAfterCoupon = Math.max(0, aoCentavo(total - manualDiscountAmount - couponDiscount));
  // Frete: fora de toda a conta dos produtos (subtotal, cupom, desconto,
  // preço no cartão). Entra só no total da venda e no que o dividido reparte.
  // Só vale-presente no carrinho: não há o que entregar.
  const frete = cart.length === 0 && vales.length > 0 ? 0 : valorDoFrete(freteValor);
  // Vales-presente à venda: mais um valor fora da conta dos produtos. Quem
  // paga o vale é dinheiro, Pix ou cartão: crédito da cliente, crediário e
  // outro vale-presente têm teto nos produtos + frete.
  const valesVendidos = somaDosVales(vales);
  const foraDosProdutos = r2(frete + valesVendidos);

  // Com a opção ligada, os dois totais (dinheiro e cartão) saem do MESMO
  // cálculo do POST /pdv/sale (totalComoNoServidor): o que a tela mostra é
  // o que o backend grava. Cupom e desconto em % valem sobre o preço do
  // método; desconto em R$ tira o mesmo valor dos dois (teto no subtotal de
  // cada um, 100%). O mínimo do cupom foi conferido pelo total no
  // dinheiro (usePdvState.handleValidateCoupon).
  const precosDasLinhas: PrecosDaLinha[] = cartaoOn
    ? cart.map(function(i) {
        const card = i.cardPrice ?? i.price;
        return { qty: i.qty, cash: i.price, cashList: i.listPrice ?? i.price, card: card, cardList: i.cardListPrice ?? card };
      })
    : [];
  let descontosDaVenda: DescontosDaVenda = {};
  // A conta do método escolhido (opção ligada, fora do dividido).
  let simDoMetodo: ContaDaVenda | null = null;
  let precoNoCartao: {
    totalDinheiro: number; totalCartao: number;
    subtotalDinheiro: number; subtotalCartao: number;
    descontoDinheiro: number; descontoCartao: number;
    noCartao: boolean;
  } | null = null;
  if (cartaoOn) {
    const linhasD = linhasNoMetodo(precosDasLinhas, false);
    const linhasK = linhasNoMetodo(precosDasLinhas, true);
    const subtotalD = totalComoNoServidor(linhasD, {}).subtotal;
    const cupom: RegraDoCupom | null = couponApplied
      ? (couponRule && couponRule.code === couponApplied.code
          ? { tipo: couponRule.tipo, valor: couponRule.valor }
          : { tipo: "fixed", valor: couponApplied.discount || 0 })
      : null;
    descontosDaVenda = { cupom: cupom };
    if (descontoManual.digitado > 0 && subtotalD > 0) {
      if (discountType === "%") descontosDaVenda.manualPct = Math.min(descontoManual.digitado, 100);
      else descontosDaVenda.manualValor = aoCentavo(descontoManual.digitado);
    }
    const simD = totalComoNoServidor(linhasD, descontosDaVenda);
    const simK = totalComoNoServidor(linhasK, descontosDaVenda);
    const sim = noCartao ? simK : simD;
    simDoMetodo = sim;
    manualDiscountAmount = sim.manual;
    couponDiscount = sim.cupom;
    totalAfterCoupon = sim.total;
    precoNoCartao = {
      totalDinheiro: simD.total, totalCartao: simK.total,
      subtotalDinheiro: simD.subtotal, subtotalCartao: simK.subtotal,
      descontoDinheiro: simD.desconto, descontoCartao: simK.desconto,
      noCartao: noCartao,
    };
  }

  // Splits — derivados puros
  const splitTotalLegado = useMemo(
    () => round2(splitPayments.reduce((s, p) => s + (Number(p.value) || 0), 0)),
    [splitPayments],
  );
  // INC-2026-11-17-03: o crédito que vale (só com cliente; teto no total).
  const creditoUsado = selectedCustomerId && creditoPedido > 0
    ? round2(Math.min(creditoPedido, Math.max(0, totalAfterCoupon + frete)))
    : 0;
  // Vale-presente usado: o máximo possível (ou o digitado), com teto nos
  // produtos + frete. Com o carrinho vazio é zero: o vale fica só lido.
  const usadoDeCadaVale = repartirVales(valesLidos, Math.max(0, totalAfterCoupon + frete - creditoUsado));
  const valeUsado = r2(usadoDeCadaVale.reduce((s, v) => s + v, 0));
  const jaPago = round2(creditoUsado + valeUsado);
  // 31/12/2026 (Caixa de uma mão): o que se cobra em cada forma, pela mesma
  // conta (o teto do crédito e do vale muda com o total). null = um preço só.
  function aCobrarCom(produtos: number): number {
    const base = Math.max(0, produtos + frete);
    const credito = selectedCustomerId && creditoPedido > 0 ? round2(Math.min(creditoPedido, base)) : 0;
    const vale = repartirVales(valesLidos, Math.max(0, base - credito)).reduce((s, v) => s + v, 0);
    return round2(Math.max(0, produtos + foraDosProdutos - credito - vale));
  }
  const aPagarPorForma = precoNoCartao
    ? { dinheiro: aCobrarCom(precoNoCartao.totalDinheiro), cartao: aCobrarCom(precoNoCartao.totalCartao) }
    : null;
  // Restante = totalAfterCoupon + frete + vales à venda − crédito − vale usado − soma dos splits.
  // Pode ser negativo (overpay).
  const splitRemainingLegado = useMemo(
    () => round2(totalAfterCoupon + foraDosProdutos - jaPago - splitTotalLegado),
    [totalAfterCoupon, foraDosProdutos, jaPago, splitTotalLegado],
  );

  // ── Preço no cartão: a regra do dividido (tela 4 do mockup) ──────
  // base = total no dinheiro; fator = total no cartão ÷ total no dinheiro
  // desta venda. Dinheiro/PIX/crediário abatem da base pelo valor, cartão
  // abate valor ÷ fator, e a linha "auto" é o que falta. Recalcula sozinho
  // quando o carrinho muda (as linhas digitadas ficam, a "auto" acompanha).
  // Desligada: null, e o dividido é o de sempre (valores digitados).
  // O frete entra nos dois totais que o dividido reparte (vale o mesmo no
  // dinheiro e no cartão); `precoNoCartao` continua só dos produtos.
  // INC-2026-11-17-03: o crédito da cliente abate da base pelo valor, como o
  // dinheiro — entra na conta como uma linha fixa na frente e sai da vista.
  // O vale-presente usado entra do mesmo jeito.
  const dividirComCredito = (entradas: PaymentEntry[], C: number, K: number) => {
    if (!(jaPago > 0)) return resolverDividido(entradas, C, K);
    const dv = resolverDividido([{ method: creditoUsado > 0 ? METODO_CREDITO : METODO_VALE, value: jaPago }, ...entradas], C, K);
    return { ...dv, entradas: dv.entradas.slice(1) };
  };
  const dividido = cartaoOn && precoNoCartao
    ? dividirComCredito(splitPayments, r2(precoNoCartao.totalDinheiro + foraDosProdutos), r2(precoNoCartao.totalCartao + foraDosProdutos))
    : null;
  const splitTotal = dividido ? dividido.total : splitTotalLegado;
  const splitRemaining = dividido ? dividido.falta : splitRemainingLegado;
  // Tolerância: 1 centavo (mesma do backend validatePayments).
  const splitIsBalanced = dividido ? dividido.equilibrado : Math.abs(splitRemaining) < 0.01;
  const splitPaymentsVista: PaymentEntry[] = dividido ? dividido.entradas : splitPayments;
  // O que a venda cobra: no dividido com preço no cartão, a soma dos
  // pagamentos (+ o que falta, no dinheiro, enquanto não fecha).
  const totalDaVenda = dividido && splitMode ? r2(dividido.total + Math.max(0, dividido.falta)) : r2(totalAfterCoupon + foraDosProdutos);
  // QA 23/09/2026: uma frase só. A explicação do valor no cartão ("os
  // R$ 742,40 que faltavam ficam R$ 824,13") vai DENTRO do "Pronto · a
  // conta fecha" — antes era uma segunda frase começando com "Faltam",
  // embaixo do "Pronto", e as duas se contradiziam.
  const splitStatus = dividido && splitMode ? statusDoDividido(dividido) : null;

  // ── Preço no cartão: a vista do DIVIDIDO (QA 23/09/2026) ─────────
  // O topo mostrava o total da venda dividida com o desconto do dinheiro, e
  // as linhas voltavam ao preço do dinheiro. Agora o carrinho mostra as
  // linhas como vão no POST (acréscimo da parte no cartão rateado no preço
  // de cada item) e o desconto/subtotal saem delas — subtotal − desconto =
  // o total do topo. Sobrando pagamento, a vista para no preço do cartão
  // (o status já avisa para diminuir). Desligada ou fora do dividido: nada.
  let linhasDaVista: LinhaDoPayload[] | null = null;
  let subtotalDaVista: number | null = null;
  if (dividido && splitMode && precoNoCartao && cart.length > 0) {
    const C = precoNoCartao.totalDinheiro;
    const K = precoNoCartao.totalCartao;
    // As linhas rateadas são só dos produtos: o frete e o vale à venda saem do alvo.
    const alvoVista = Math.min(Math.max(r2(totalDaVenda - foraDosProdutos), Math.min(C, K)), Math.max(C, K));
    linhasDaVista = linhasRateadas(precosDasLinhas, alvoVista, descontosDaVenda);
    const simDaVista = totalComoNoServidor(linhasDaVista, descontosDaVenda);
    couponDiscount = simDaVista.cupom;
    manualDiscountAmount = simDaVista.manual;
    subtotalDaVista = simDaVista.subtotal;
  }
  const vistaDoCarrinho: CartItem[] = linhasDaVista
    ? cartView.map(function(i, idx) {
        const lp = linhasDaVista![idx];
        return lp && i.qty > 0 ? { ...i, price: lp.totalDaLinha / i.qty, listPrice: lp.unit_price } : i;
      })
    : cartView;

  function addSplitPayment(entry?: Partial<PaymentEntry>) {
    if (cartaoOn && precoNoCartao) {
      // As linhas que já estão lá viram valor fixo (o que mostravam) e a
      // nova é "o que falta" — a regra se preenche sozinha.
      const C = r2(precoNoCartao.totalDinheiro + foraDosProdutos);
      const K = r2(precoNoCartao.totalCartao + foraDosProdutos);
      setSplitPayments(prev => {
        const fixas = dividirComCredito(prev, C, K).entradas.map(p => ({ method: p.method, value: round2(p.value), change: p.change }));
        const method = entry?.method || (prev.length === 0 ? payment : "cartao");
        if (entry?.value !== undefined) return [...fixas, { method: method, value: round2(entry.value), change: entry.change }];
        return [...fixas, { method: method, value: 0, auto: true }];
      });
      return;
    }
    setSplitPayments(prev => [
      ...prev,
      {
        method: entry?.method || (prev.length === 0 ? payment : "dinheiro"),
        // Se nada informado, sugere o restante (até 0).
        value: entry?.value !== undefined
          ? round2(entry.value)
          : round2(Math.max(0, totalAfterCoupon + foraDosProdutos - jaPago - prev.reduce((s, p) => s + p.value, 0))),
        change: entry?.change,
      },
    ]);
  }

  function updateSplitPayment(idx: number, patch: Partial<PaymentEntry>) {
    setSplitPayments(prev => prev.map((p, i) => i === idx ? {
      ...p,
      // Preço no cartão: digitar o valor fixa a linha (deixa de ser "o que falta").
      ...(cartaoOn && patch.value !== undefined ? { auto: false } : {}),
      ...(patch.method !== undefined ? { method: patch.method } : {}),
      ...(patch.value !== undefined ? { value: round2(patch.value) } : {}),
      ...(patch.change !== undefined ? { change: round2(patch.change) } : {}),
    } : p));
  }

  function removeSplitPayment(idx: number) {
    setSplitPayments(prev => {
      const resto = prev.filter((_, i) => i !== idx);
      // Preço no cartão: saiu a linha "o que falta" — a última assume.
      if (cartaoOn && prev[idx]?.auto && resto.length > 0 && !resto.some(p => p.auto)) {
        return resto.map((p, i) => i === resto.length - 1 ? { ...p, auto: true } : p);
      }
      return resto;
    });
  }

  function clearSplitPayments() {
    setSplitPayments([]);
  }

  function toggleSplitMode() {
    setSplitMode(prev => {
      const next = !prev;
      if (next) {
        // Inicia com 1 entrada cobrindo total no chip atual. Com preço no
        // cartão ela é "o que falta" (se preenche pelo método escolhido).
        setSplitPayments(cartaoOn
          ? [{ method: payment, value: 0, auto: true }]
          : [{ method: payment, value: round2(totalAfterCoupon + foraDosProdutos - jaPago) }]);
      } else {
        setSplitPayments([]);
      }
      return next;
    });
  }

  // 17/10/2026 (tc-04, "Dividir a conta" da comanda): o dividido já nasce
  // com uma parte por pessoa. É o mesmo dividido de sempre — o operador
  // ainda pode trocar forma ou valor no carrinho, e a venda só sai quando
  // a soma fecha (finalizeSale).
  function dividirPagamento(partes: PaymentEntry[]) {
    const entradas = (partes || [])
      .filter(p => p && p.method && (Number(p.value) || 0) > 0)
      .map(p => ({ method: p.method, value: round2(p.value) }));
    if (entradas.length === 0) return;
    setSplitMode(true);
    setSplitPayments(entradas);
  }

  // ── Cart ops ────────────────────────────────────────────────

  // 22/09/2026 (Matcon M0): os 3 campos novos do produto são opcionais no
  // tipo do parâmetro — quem chama com o objeto de hoje (o scanner monta um
  // `{id,name,price}` na mão) continua compilando e o item nasce sem unidade,
  // ou seja, com o stepper de sempre.
  // 22/09/2026 (preço no cartão): `cardPrice` é o products.card_price do
  // catálogo (null = segue o %) e `refPrice` o preço do catálogo ao qual ele
  // se refere — quando o preço que entra é outro (variante com preço
  // próprio, linha de orçamento), o do cartão vai na mesma proporção.
  function addToCart(
    product: {
      id: string; name: string; price: number; unit?: string; purchaseUnit?: string | null; purchaseFactor?: number | null;
      cardPrice?: number | null; refPrice?: number;
      // 08/11/2026 (De/Por, p-87): campos do catálogo (useProducts) ou do
      // bipe. Sem eles (backend antigo) o preço é o de sempre.
      emPromocao?: boolean; precoEfetivo?: number | null;
      // 10/11/2026 (migration 442): "Sai em" do cadastro (null = segue o tipo).
      notaFiscal?: NotaFiscal | null;
    },
    variant?: { id: string; label: string; price?: number; promoDe?: number | null },
    // 31/12/2026: quantas entram de uma vez ("3*" na busca). Já no carrinho, soma.
    quantidade: number = 1,
  ) {
    var cartKey = variant ? product.id + "__" + variant.id : product.id;
    var displayName = variant ? product.name + " (" + variant.label + ")" : product.name;
    // De/Por: produto sem variante em promoção entra pelo preço da promoção;
    // a variante já chega com o preço dela resolvido (VariantPickerModal).
    var promo = variant ? null : promoDoItem(product);
    var effectivePrice = (variant?.price != null && variant.price > 0) ? variant.price : (promo ? promo.por : product.price);
    var promoDe = variant
      ? (variant.promoDe != null && variant.promoDe > effectivePrice + 0.001 ? variant.promoDe : null)
      : (promo ? promo.de : null);
    var refCartao = { price: product.refPrice ?? product.price, cardPrice: product.cardPrice };
    var cardPrice = cartaoOn
      ? precoNoCartaoDoItem(effectivePrice, refCartao, cardCfg)
      : null;
    var promoDeCard = cartaoOn && promoDe != null ? precoNoCartaoDoItem(promoDe, refCartao, cardCfg) : null;

    function juntar(prev: CartItem[]): CartItem[] {
      var existing = prev.find(function(i) { return i.productId === cartKey; });
      if (existing) return prev.map(function(i) { return i.productId === cartKey ? { ...i, qty: somarQuantidade(i.qty, quantidade) } : i; });
      return [...prev, {
        productId: cartKey, name: displayName, price: effectivePrice, qty: quantidade, listPrice: effectivePrice,
        unit: product.unit || undefined,
        purchaseUnit: product.purchaseUnit ?? undefined,
        purchaseFactor: product.purchaseFactor ?? undefined,
        ...(product.notaFiscal ? { notaFiscal: product.notaFiscal } : {}),
        ...(cardPrice != null ? { cardPrice: cardPrice, cardListPrice: cardPrice } : {}),
        ...(promoDe != null ? { promoDe: promoDe } : {}),
        ...(promoDeCard != null ? { promoDeCard: promoDeCard } : {}),
      }];
    }

    // 17/11/2026 (p-146): venda em voo. Antes o item entrava no carrinho que
    // estava sendo gravado e sumia quando a resposta esvaziava o carrinho.
    // Agora espera a próxima venda; o cupom da venda em voo fica como está.
    if (finalizandoRef.current) {
      guardarParaAProximaVenda(juntar(proximaVendaRef.current));
      return;
    }

    setLastSale(null);
    setCart(juntar);
    // 17/11/2026 (p-152): o primeiro item marca o começo do atendimento.
    tempos.aoAdicionarItem();
    if (couponRef.current) { couponRef.current = null; setCouponApplied(null); }
  }

  // ── Vender sem cadastrar (30/12/2026) ────────────────────────
  /** Uma linha só com o valor. O mesmo preço no dinheiro e no cartão: é o que a pessoa digitou. */
  function adicionarSemCadastro(venda: { nome: string | null; valor: number; quantidade?: number }) {
    var linha: CartItem = {
      productId: chaveSemCadastro(), name: venda.nome || SEM_DESCRICAO, semCadastro: { nome: venda.nome },
      price: venda.valor, listPrice: venda.valor, qty: venda.quantidade || 1,
      ...(cartaoOn ? { cardPrice: venda.valor, cardListPrice: venda.valor } : {}),
    };
    if (finalizandoRef.current) {
      guardarParaAProximaVenda([...proximaVendaRef.current, linha]);
      return;
    }
    setLastSale(null);
    setCart(function(prev) { return [...prev, linha]; });
    tempos.aoAdicionarItem();
    if (couponRef.current) { couponRef.current = null; setCouponApplied(null); }
  }

  // ── Vale-presente (22/12/2026) ───────────────────────────────
  /** Põe um vale à venda no carrinho. false = venda em voo ou lista cheia. */
  function adicionarVale(vale: { valor: number; paraQuem: string | null }): boolean {
    if (finalizandoRef.current || vales.length >= VALES_POR_VENDA) return false;
    setLastSale(null);
    setVales(function(prev) { return [...prev, { id: novaChaveDaVenda(), valor: vale.valor, paraQuem: vale.paraQuem }]; });
    tempos.aoAdicionarItem();
    return true;
  }
  function removerVale(id: string) {
    setVales(function(prev) { return prev.filter(function(v) { return v.id !== id; }); });
  }
  /** Muda o valor de um vale à venda. A regra do valor é a da venda
   *  (lerValorDoVale, na tela); com a venda em voo nada muda. */
  function mudarValorDoVale(id: string, valor: number) {
    if (finalizandoRef.current || !(valor > 0)) return;
    setVales(function(prev) { return prev.map(function(v) { return v.id === id ? { ...v, valor: round2(valor) } : v; }); });
  }
  // Dinheiro, Pix e cartão desta venda: só eles pagam o vale à venda.
  const pagoEmDinheiroPixOuCartao = splitMode
    ? round2(splitPaymentsVista.reduce((s, p) => s + (p.method === "crediario" ? 0 : Number(p.value) || 0), 0))
    : (payment === "crediario" ? 0 : round2(totalDaVenda - jaPago));
  const valeSemPagamento = valesVendidos > 0 && pagoEmDinheiroPixOuCartao < valesVendidos - 0.005;
  // A venda toda no vale-presente não é venda no cartão: com o preço no
  // cartão ligado, vale o preço do dinheiro.
  const todaNoVale = valeUsado > 0 && !splitMode && round2(totalDaVenda - jaPago) < 0.005;
  useEffect(function() {
    if (todaNoVale && cartaoOn && ehCartao(payment)) setPayment("pix");
    // Com vale à venda o carrinho não oferece o Crediário (fora do dividido).
    if (valesVendidos > 0 && !splitMode && payment === "crediario") setPayment("pix");
  }, [todaNoVale, cartaoOn, payment, valesVendidos, splitMode]);

  // 22/09/2026 (Matcon M0): `qty` pode chegar fracionada (12,5 m²) vinda do
  // campo decimal do carrinho. Nada aqui trunca — o valor entra no item como
  // veio e segue assim até `quantity` no POST /pdv/sale. Zero (ou lixo) ainda
  // remove o item, que é a regra que o stepper já usava.
  function setQty(productId: string, qty: number) {
    if (!isFinite(qty) || qty <= 0) { setCart(function(prev) { return prev.filter(function(i) { return i.productId !== productId; }); }); return; }
    setCart(function(prev) { return prev.map(function(i) { return i.productId === productId ? { ...i, qty: qty } : i; }); });
    if (couponApplied) setCouponApplied(null);
  }

  // FIX 05/05/2026: `-` no qty=1 remove o item (fluxo natural do PDV).
  // Antes mantinha em 1 e o usuário precisava usar a lixeira separada.
  function updateQty(productId: string, delta: number) {
    setCart(function(prev) {
      // Calcula primeiro pra decidir se filtra (remove) ou mapeia (atualiza)
      var item = prev.find(function(i) { return i.productId === productId; });
      if (!item) return prev;
      var newQty = item.qty + delta;
      if (newQty <= 0) {
        return prev.filter(function(i) { return i.productId !== productId; });
      }
      return prev.map(function(i) { return i.productId === productId ? { ...i, qty: newQty } : i; });
    });
    if (couponApplied) setCouponApplied(null);
  }

  // Mai/2026: alteração livre do preço unitário do item no carrinho.
  // Caixa pode descontar/promover sem cap. Limpa cupom (precisa revalidar).
  // Round 2 casas pra evitar artefatos de digitação tipo 99.99000001.
  function setUnitPrice(productId: string, price: number) {
    if (!isFinite(price) || price < 0) return;
    const rounded = Math.round(price * 100) / 100;
    // Dividido com preço no cartão: a linha mostra o preço rateado. Editar
    // leva dinheiro e cartão na mesma proporção do que foi digitado sobre o
    // que estava na tela. Sair do campo sem mudar (o rateado tem mais casas
    // que o campo) não mexe em nada.
    const mostrado = linhasDaVista ? vistaDoCarrinho.find(function(i) { return i.productId === productId; }) : undefined;
    if (mostrado) {
      if (Math.abs(rounded - r2(mostrado.price)) < 0.005) return;
      setCart(function(prev) {
        return prev.map(function(i) {
          if (i.productId !== productId) return i;
          const novo = editarPrecoNoDividido({ cash: i.price, card: i.cardPrice ?? i.price }, mostrado.price, rounded);
          return comPrecoNovo(i, novo.cash, novo.card);
        });
      });
      if (couponApplied) setCouponApplied(null);
      return;
    }
    setCart(function(prev) {
      return prev.map(function(i) {
        if (i.productId !== productId) return i;
        if (!cartaoOn) return i.semCadastro ? { ...i, price: rounded, listPrice: rounded } : { ...i, price: rounded };
        // Preço no cartão (decisão 5 do Caio): o lápis mexe no preço do
        // método escolhido e o outro vai junto, na mesma proporção.
        const novo = editarPrecoProporcional({ cash: i.price, card: i.cardPrice ?? i.price }, rounded, noCartao);
        return comPrecoNovo(i, novo.cash, novo.card);
      });
    });
    if (couponApplied) setCouponApplied(null);
  }

  // 29/12/2026: a lixeira na linha do couvert faz o mesmo que zerar no
  // "Ajustar" da conta da mesa. Só no carrinho não adiantava: na parte que virou
  // a comanda inteira a linha voltava, e na comanda inteira o servidor recusava
  // a venda. A linha só sai com a resposta; o servidor diz quem pode.
  function tirarCouvert() {
    if (!comanda || isProcessing || tirandoCouvertRef.current) return;
    const alvo = comanda;
    if (isDemo || !companyId) {
      semCouvertNoCarrinho(alvo.id);
      toast.success("Couvert tirado desta comanda.");
      return;
    }
    const empresa = companyId;
    const atualizar = function(nova?: Comanda) {
      if (nova) qc.setQueryData(chaveDaComandaNoSalao(empresa, alvo.number), { comanda: nova });
      else qc.invalidateQueries({ queryKey: chaveDaComandaNoSalao(empresa, alvo.number) });
      qc.invalidateQueries({ queryKey: chaveDoSalao(empresa) });
      qc.invalidateQueries({ queryKey: chaveDasComandas(empresa) });
    };
    const falhou = function(err: any) {
      const code = err?.data?.code;
      // Pago em outra venda: não se cobra de novo, a linha sai.
      if (code === "COUVERT_JA_COBRADO") semCouvertNoCarrinho(alvo.id);
      if (err?.isNetworkError && err?.code !== "timeout") {
        toast.warning("O couvert entra quando a comanda inteira é cobrada. Para tirar ou mudar, use \"Ajustar\" na conta da mesa.");
        return;
      }
      atualizar();
      toast.error(code === "COMANDA_NOT_FOUND"
        ? "Não há comanda " + alvo.number + " aberta."
        : textoDoErro(err, "Não deu para tirar o couvert. Tente de novo."));
    };
    let pedido: Promise<{ comanda: Comanda }>;
    try {
      pedido = salaoApi.couvert(empresa, alvo.number, { unit: 0, motivo: "Tirado no Caixa", comanda_id: alvo.id });
    } catch (err) { falhou(err); return; }
    tirandoCouvertRef.current = alvo.id;
    setTirandoCouvert(alvo.id);
    pedido
      .then(function(r) {
        semCouvertNoCarrinho(alvo.id);
        atualizar(r?.comanda);
        toast.success("Couvert tirado desta comanda.");
      }, falhou)
      .finally(function() { tirandoCouvertRef.current = null; setTirandoCouvert(null); });
  }

  /** Tira a linha do couvert DESTA comanda e não deixa ela voltar quando a
   *  parte vira a comanda inteira. Outra comanda no carrinho: não mexe. */
  function semCouvertNoCarrinho(comandaId: string) {
    if (comandaRef.current?.id !== comandaId) return;
    porCouvertNaComanda(comandaId, null);
    tirarDoCarrinho(chaveDoCouvert(comandaId));
  }
  function porCouvertNaComanda(comandaId: string, linha: ItensPorLinha["couvert"] | null) {
    setComanda(function(prev) {
      if (!prev || prev.id !== comandaId || !prev.porLinha) return prev;
      const { couvert: _antes, ...por } = prev.porLinha;
      return { ...prev, porLinha: linha ? { ...por, couvert: linha } : por };
    });
  }

  /** A venda voltou (página recarregada, outra tela): o couvert pode ter sido
   *  tirado, ajustado ou pago nesse meio tempo. Vale o do servidor. */
  function conferirCouvert(guardada: ComandaNoCarrinho) {
    if (!companyId || isDemo) return;
    const chave = chaveDoCouvert(guardada.id);
    let pedido: Promise<{ comanda: Comanda }>;
    try { pedido = comandaApi.get(companyId, guardada.number); } catch { return; }
    pedido.then(function(r) {
      const atual = comandaRef.current;
      if (!r?.comanda || r.comanda.id !== guardada.id || atual?.id !== guardada.id || finalizandoRef.current) return;
      const linha = linhaDoCouvert(r.comanda);
      if (linha === undefined) return;
      const noCarrinho = vendaRef.current?.cart.find(function(i) { return i.productId === chave; });
      porCouvertNaComanda(guardada.id, linha);
      if (!linha) { if (noCarrinho) tirarDoCarrinho(chave); return; }
      if (!noCarrinho) {
        // Parte da comanda: quem põe a linha é o efeito acima, se couber.
        if (!atual.parcial) addToCart({ id: linha.key, name: linha.name, price: linha.price });
        return;
      }
      if (noCarrinho.name === linha.name) return;
      setCart(function(prev) {
        return prev.map(function(i) {
          if (i.productId !== chave) return i;
          const noCartaoNovo = i.cardPrice != null ? precoNoCartaoDoItem(linha.price, null, cardCfg) : null;
          return {
            ...i, name: linha.name, price: linha.price, listPrice: linha.price,
            ...(noCartaoNovo != null ? { cardPrice: noCartaoNovo, cardListPrice: noCartaoNovo } : {}),
          };
        });
      });
    }).catch(function() { /* sem resposta: o servidor confere na venda */ });
  }

  function removeItem(productId: string) {
    if (comanda && chaveDoCouvert(comanda.id) === productId) { tirarCouvert(); return; }
    tirarDoCarrinho(productId);
  }

  /** Só do carrinho (a comanda não muda): é o que "Limpar" usa. */
  function tirarDoCarrinho(productId: string) {
    setCart(function(prev) { return prev.filter(function(i) { return i.productId !== productId; }); });
    setLotAllocations(productId, []);
    // Pela ref: a resposta do couvert chega depois do desenho que a pediu.
    if (couponRef.current) { couponRef.current = null; setCouponApplied(null); }
  }

  function selectCustomer(id: string | null, name: string | null, phone?: string | null) {
    setSelectedCustomerId(id);
    setSelectedCustomerName(name);
    setSelectedCustomerPhone(phone || null);
  }
  function selectEmployee(id: string | null, name: string | null) { setSelectedEmployeeId(id); setSelectedEmployeeName(name); }
  function clearCoupon() { setCouponCode(""); setCouponApplied(null); setCouponRule(null); }
  function clearDiscount() {
    setDiscountValue("");
    descontoConfirmadoRef.current = null;
    perguntadoAoDigitarRef.current = null;
    setDescontoConfirmado(null);
  }

  // ── Desconto acima de 50%: confirmação (12/11/2026) ─────────────
  /** true = pode seguir. Acima de 50% e ainda não confirmado: abre a
   *  pergunta e guarda `continuar` para depois do "Confirmar desconto". */
  function pedirConfirmacaoDoDesconto(continuar?: () => void): boolean {
    if (!descontoManual.precisaConfirmar || descontoConfirmadoRef.current === descontoManual.chave) return true;
    continuarDepoisDoDescontoRef.current = continuar || null;
    setPerguntaDoDesconto(descontoManual);
    return false;
  }
  /** Saiu do campo: pergunta uma vez por valor (o Finalizar sempre confere). */
  function aoTerminarDeDigitarDesconto() {
    if (!descontoManual.precisaConfirmar || perguntadoAoDigitarRef.current === descontoManual.chave) return;
    perguntadoAoDigitarRef.current = descontoManual.chave;
    pedirConfirmacaoDoDesconto();
  }
  function confirmarDesconto() {
    const pergunta = perguntaDoDesconto;
    if (pergunta) {
      descontoConfirmadoRef.current = pergunta.chave;
      setDescontoConfirmado(pergunta.chave);
    }
    setPerguntaDoDesconto(null);
    const continuar = continuarDepoisDoDescontoRef.current;
    continuarDepoisDoDescontoRef.current = null;
    if (continuar) continuar();
  }
  function voltarDoDesconto() {
    continuarDepoisDoDescontoRef.current = null;
    setPerguntaDoDesconto(null);
  }

  /**
   * finalizeSale
   * @param saleDate  - data retroativa opcional (YYYY-MM-DD)
   * @param crediario - parâmetros de parcelamento quando payment=crediario e installments>1.
   *                    Passados diretamente no body do POST /pdv/sale para o backend
   *                    criar as credit_installments inline (F1 creditLedger, 29/05/2026).
   *                    credit_account_id (10/10/2026, Aura-backend#803): a lojista
   *                    escolheu juntar a venda a um carnê existente. Sem ele o
   *                    campo nem vai no JSON e o backend cria o carnê da venda.
   */
  function finalizeSale(
    saleDate?: string,
    crediario?: { installments: number; first_due_date: string; credit_account_id?: string },
  ) {
    // finalizandoRef: duas chamadas antes de a tela redesenhar são uma venda só.
    if (nadaNaVenda || isProcessing || finalizandoRef.current) return;
    // O couvert está saindo da comanda: a venda cobraria o que já não existe.
    if (comanda && tirandoCouvertRef.current === comanda.id) {
      toast.info("O couvert está sendo tirado. Espere um instante e finalize de novo.");
      return;
    }
    // 12/11/2026: desconto acima de 50% sem confirmação não vai para a venda.
    if (!pedirConfirmacaoDoDesconto(function() { finalizeSale(saleDate, crediario); })) return;
    // Bloqueio só quando split está ativo e não fecha
    if (splitMode && !splitIsBalanced) {
      toast.error(splitRemaining > 0
        ? `Faltam R$ ${splitRemaining.toFixed(2)} pra fechar`
        : `Sobrando R$ ${Math.abs(splitRemaining).toFixed(2)} nos pagamentos`);
      return;
    }
    // O crediário não paga vale-presente (o servidor recusa igual).
    if (valeSemPagamento) { toast.error(TEXTOS_DO_VALE.pagoEmDinheiro); return; }

    setIsProcessing(true);
    // 17/11/2026 (p-152): Finalizar (fim do atendimento, começo da espera).
    if (companyId && !isDemo) tempos.aoFinalizar(cart.length);
    // 14/10/2026: a venda sai do carrinho guardado ANTES do POST. Se o
    // lojista trocar de página com a venda em voo (o callback do mutate não
    // roda depois do unmount) o servidor registra e a guarda já não existe —
    // voltar ao Caixa não refaz a venda. Se o POST falhar com a tela aberta,
    // o onError libera e o efeito de guarda regrava o carrinho.
    finalizandoRef.current = true;
    apagarGuarda();

    // Vista do chip: com a opção desligada é o próprio `cart` (mesmo payload
    // de sempre); ligada, `price`/`listPrice` já são os do método escolhido.
    var cartSnapshot = [...cartView];
    var effectiveSellerName = sellerName.trim() || selectedEmployeeName || null;
    var cleanCpf = cpfNaNota.replace(/\D/g, "");
    // 10/11/2026 (NFS-e automática): carrinho com serviço e documento válido
    // = o tomador da nota de serviço. Vai JUNTO com a venda (nfse_tomador,
    // abaixo): o backend grava na própria venda e o documento digitado aqui
    // vence o do cadastro do cliente. Venda só de produto: nada muda.
    var tomadorDaVenda = cart.some(ehServico) && docValido(cleanCpf)
      ? { doc: cleanCpf, nome: nomeNaNota.trim() || selectedCustomerName || null }
      : undefined;

    // Pagamento "primário" (o que vai no campo singular tanto na sale quanto no resumo)
    // Preço no cartão: os pagamentos são os RESOLVIDOS (a linha "o que
    // falta" com o valor calculado); linha zerada não vai no POST.
    var entradasDaVenda: PaymentEntry[] = splitPaymentsVista;
    if (dividido) {
      var comValor = splitPaymentsVista.filter(function(p) { return (Number(p.value) || 0) > 0; });
      entradasDaVenda = comValor.length > 0 ? comValor : splitPaymentsVista.slice(0, 1);
    }
    var primaryPayment = splitMode && entradasDaVenda.length > 0 ? entradasDaVenda[0].method : payment;
    var paymentsSnapshot: PaymentEntry[] | undefined = splitMode && entradasDaVenda.length > 0
      ? entradasDaVenda.map(p => ({ method: p.method, value: round2(p.value), change: p.change ? round2(p.change) : undefined }))
      : undefined;
    // O rateio do preço no cartão é só do dividido (os pagamentos digitados).
    var pagamentosDoDividido = paymentsSnapshot;

    // Preço no cartão + dividido: o acréscimo da parte no cartão é rateado
    // no preço de cada item (resíduo de centavos na última linha), e a soma
    // das linhas fecha com a soma dos pagamentos — é esse preço que vai na
    // nota (SaleComplete/NfceActions usam items[].price) e que a troca
    // devolve. Venda toda num método = exatamente o preço daquele método.
    var linhasDoPayload: LinhaDoPayload[] | null = null;
    if (dividido && pagamentosDoDividido) {
      // O frete está nos pagamentos, mas não nas linhas dos produtos. O
      // crédito da cliente (INC-2026-11-17-03) também paga os produtos.
      var alvo = round2(pagamentosDoDividido.reduce(function(s, p) { return s + p.value; }, 0) + jaPago - foraDosProdutos);
      linhasDoPayload = linhasRateadas(precosDasLinhas, alvo, descontosDaVenda);
      var rateadas = linhasDoPayload;
      cartSnapshot = cartSnapshot.map(function(i, idx) {
        var lp = rateadas[idx];
        return lp ? { ...i, price: i.qty > 0 ? lp.totalDaLinha / i.qty : i.price, listPrice: lp.unit_price } : i;
      });
    }

    // 29/12/2026: cobrando uma parte da comanda, vale o que ficou no carrinho.
    var daParte = comanda && comanda.porLinha ? cobradoNoCarrinho(comanda.porLinha, cartSnapshot) : null;
    var idsDaComanda = daParte ? daParte.ids : (comanda && comanda.itemIds) || [];
    var qtdsDaComanda = daParte ? daParte.qtd : (comanda && comanda.itemQty) || {};
    // Nada da comanda sobrou no carrinho: a venda não é dela (sem os itens, o
    // servidor entenderia a comanda inteira).
    var comandaDaVenda = daParte && idsDaComanda.length === 0 ? null : comanda;
    var reservasDaVenda = Object.keys(soComPeca(reservas, cart));
    var saleData: any = {
      items: cartSnapshot.map(function(i, idx) {
        var decomposed = decomposeCartKey(i.productId);
        // Lapis do PDV: mantem o preco de tabela do estoque (listPrice) como
        // unit_price e lanca a diferenca como desconto do item (total da linha).
        // O backend desconta item_discount do total da linha.
        var listPrice = (i.listPrice != null && i.listPrice > 0) ? i.listPrice : i.price;
        var unitOriginal = Math.max(listPrice, i.price);
        var itemDiscount = round2(Math.max(0, unitOriginal - i.price) * i.qty);
        // Matcon M4: soma das alocações = quantity do item (o rateio é
        // feito em cima da quantidade atual). Sem alocação o campo nem vai
        // no JSON, e o backend baixa FIFO.
        var allocs = lotAllocations[i.productId] || [];
        // 30/12/2026: sem cadastro vai com a marca e o que foi digitado (ou null), nunca "sem descrição".
        if (i.semCadastro) {
          var lpSem = linhasDoPayload && linhasDoPayload[idx];
          var descontoSem = lpSem ? lpSem.item_discount : itemDiscount;
          return {
            sem_cadastro: true,
            name: i.semCadastro.nome,
            quantity: i.qty,
            unit_price: lpSem ? lpSem.unit_price : unitOriginal,
            item_discount: descontoSem && descontoSem > 0 ? descontoSem : undefined,
          };
        }
        if (linhasDoPayload && linhasDoPayload[idx]) {
          var lp = linhasDoPayload[idx];
          return {
            product_id: idDoCadastro(decomposed.pid),
            variant_id: decomposed.vid || undefined,
            quantity: i.qty,
            unit_price: lp.unit_price,
            item_discount: lp.item_discount,
            product_name_snapshot: i.name,
            lot_allocations: allocs.length > 0
              ? allocs.map(function(a) { return { lot_id: a.lot_id, quantity: a.quantity }; })
              : undefined,
          };
        }
        return {
          product_id: idDoCadastro(decomposed.pid),
          variant_id: decomposed.vid || undefined,
          quantity: i.qty,
          unit_price: unitOriginal,
          item_discount: itemDiscount > 0 ? itemDiscount : undefined,
          product_name_snapshot: i.name,
          lot_allocations: allocs.length > 0
            ? allocs.map(function(a) { return { lot_id: a.lot_id, quantity: a.quantity }; })
            : undefined,
        };
      }),
      payment_method: primaryPayment,
      customer_id: selectedCustomerId || undefined,
      employee_id: selectedEmployeeId || undefined,
      seller_name: effectiveSellerName || undefined,
      quote_id: quoteId || undefined,
      comanda_id: comandaDaVenda ? comandaDaVenda.id : undefined,
      // qa-me-01: ordens com linha no carrinho. Nenhuma: campo ausente.
      service_order_ids: idsDasOrdensNaVenda(ordens, cart),
      // Quero essa: a reserva que esta venda encerra. Nenhuma: campo ausente.
      reserva_id: reservasDaVenda[0],
      comanda_service_fee_pct: comandaDaVenda && comandaDaVenda.feePct > 0 ? comandaDaVenda.feePct : undefined,
      // tc-04: só estes itens da comanda (sem eles, a comanda inteira).
      comanda_item_ids: comandaDaVenda && idsDaComanda.length > 0 ? idsDaComanda : undefined,
      comanda_item_qty: comandaDaVenda && idsDaComanda.length > 0 && Object.keys(qtdsDaComanda).length > 0 ? qtdsDaComanda : undefined,
      referred_by_professional_id: referredProfessionalId || undefined,
      // C12: peças da condicional que esta venda cobra. Sem condicional: nada.
      ...camposDaCondicionalNaVenda(opcoes.condicional && opcoes.condicional.current ? opcoes.condicional.current.naVenda : null),
      // Venda que ficou no lugar de uma mudança à mão. Venda comum: nada.
      ...camposDaMudancaNaVenda(opcoes.mudanca && opcoes.mudanca.current ? opcoes.mudanca.current.naVenda : null),
    };
    var produtoDaMudanca = opcoes.mudanca && opcoes.mudanca.current ? opcoes.mudanca.current.produto : null;

    // Frete: uma linha sem produto de cadastro (utils/frete). O servidor
    // fecha a conta pelas linhas, então é assim que o frete entra no total,
    // no cupom e no histórico.
    if (frete > 0) saleData.items.push(linhaDoFrete(frete));
    // 09/11/2026: venda com frete leva delivery_check (o servidor confere o
    // endereço) e o que a trava juntou. Sem frete e sem entrega: nada.
    // 10/11/2026: "Seguir sem identificar" = sem delivery_check (sem trava).
    Object.assign(saleData, camposDaEntregaNaVenda(entrega, { frete: frete, customerId: selectedCustomerId, dispensada: entregaDispensada }));
    var entregaDaVenda = entregaValeParaACliente(entrega, selectedCustomerId) ? entrega : null;

    // INC-2026-11-17-03: o crédito da cliente vai como a primeira forma
    // (credito_cliente) e o resto na forma escolhida. A forma principal da
    // venda continua a de dinheiro de hoje; só a venda toda no crédito leva
    // credito_cliente. Sem crédito: nada muda.
    if (creditoUsado > 0) {
      var restoDaVenda = round2(totalDaVenda - creditoUsado);
      paymentsSnapshot = pagamentosComCredito(creditoUsado, paymentsSnapshot, payment, restoDaVenda);
      if (!(restoDaVenda > 0.005)) primaryPayment = METODO_CREDITO;
      saleData.payment_method = primaryPayment;
    }
    // 22/12/2026: vales-presente à venda, fora de `items`. Nenhum: campo ausente.
    if (vales.length > 0) saleData.vales_presente = valesNoCorpo(vales);
    // Vale-presente usado: uma linha por vale, na frente das outras formas.
    // A forma principal continua a de sempre; só a venda toda no vale leva
    // vale_presente.
    if (valeUsado > 0) {
      var faltaDepoisDoVale = round2(totalDaVenda - jaPago);
      var semOVale = (paymentsSnapshot || []).filter(function(p) { return p.value > 0; });
      if (creditoUsado > 0) {
        // O resto de uma forma só saiu com o valor cheio lá em cima.
        semOVale = pagamentosDoDividido
          ? semOVale
          : pagamentosComCredito(creditoUsado, undefined, payment, faltaDepoisDoVale) || [];
      } else if (!pagamentosDoDividido && faltaDepoisDoVale > 0.005) {
        semOVale = [{ method: payment, value: faltaDepoisDoVale }];
      }
      paymentsSnapshot = [...pagamentosDosVales(valesLidos, usadoDeCadaVale), ...semOVale];
      if (!(faltaDepoisDoVale > 0.005)) primaryPayment = creditoUsado > 0 ? METODO_CREDITO : METODO_VALE;
      saleData.payment_method = primaryPayment;
    }
    if (paymentsSnapshot) saleData.payments = paymentsSnapshot;
    if (saleDate) saleData.sale_date = saleDate;
    if (couponApplied?.code) saleData.coupon_code = couponApplied.code;
    // 10/11/2026: quem contratou o serviço vai no próprio POST da venda
    // (Aura-backend, migration 440: sales.nfse_tomador). Assim o documento
    // não se perde se a aba fechar antes da nota sair. Sem serviço ou sem
    // documento válido o campo nem existe e o corpo é o de sempre.
    if (tomadorDaVenda) {
      saleData.nfse_tomador = { doc: tomadorDaVenda.doc, nome: tomadorDaVenda.nome || null };
    }

    if (cartaoOn) {
      // O endpoint recebe a regra escolhida no seletor, não os campos legados
      // discount_pct/discount_amount. Mantemos a mesma base usada no cálculo
      // local para que o valor exibido e o total recalculado no servidor fechem.
      if (descontosDaVenda.manualValor && descontosDaVenda.manualValor > 0) {
        saleData.discount_type = "fixed";
        saleData.discount_value = descontosDaVenda.manualValor;
      } else if (descontosDaVenda.manualPct && descontosDaVenda.manualPct > 0) {
        saleData.discount_type = "percent";
        saleData.discount_value = descontosDaVenda.manualPct;
      }
    } else if (descontoManual.campos.discount_type) {
      saleData.discount_type = descontoManual.campos.discount_type;
      saleData.discount_value = descontoManual.campos.discount_value;
    }

    // Crediário parcelado: adiciona installments no body da venda.
    // O backend (F1 creditLedger) cria as credit_installments DENTRO da transacao principal.
    // Crediario parcelado: anexa installments quando ha QUALQUER parcela no
    // credito -- single (primaryPayment) OU split (uma das entradas e crediario).
    // O backend (creditLedger) cria as credit_installments sobre o valor do
    // crediario (calcCreditAmount), nao sobre o total da venda.
    var hasCreditPortion = primaryPayment === "crediario" ||
      (!!paymentsSnapshot && paymentsSnapshot.some(function(p){ return p.method === "crediario" && p.value > 0; }));
    if (crediario && crediario.installments > 1 && hasCreditPortion) {
      saleData.installments = crediario.installments;
      saleData.first_due_date = crediario.first_due_date;
    }
    // 10/10/2026 (carnês por compra): venda juntada a um carnê existente.
    // Vai mesmo com installments=1 (o fluxo de unificar manda a venda como
    // débito puro e monta o cronograma depois, no /unify). Backend antigo
    // ignora o campo.
    if (crediario && crediario.credit_account_id && hasCreditPortion) {
      saleData.credit_account_id = crediario.credit_account_id;
    }

    // Com frete, o desconto manual vai em R$ (o valor já calculado sobre os
    // produtos): em %, o servidor aplicaria o percentual também sobre a
    // linha do frete e a conta não fecharia com a da tela.
    if (frete > 0 && saleData.discount_type === "percent") {
      var manualSobreOsProdutos = linhasDoPayload
        ? totalComoNoServidor(linhasDoPayload, descontosDaVenda).manual
        : (simDoMetodo ? simDoMetodo.manual : manualDiscountAmount);
      if (manualSobreOsProdutos > 0) {
        saleData.discount_type = "fixed";
        saleData.discount_value = round2(manualSobreOsProdutos);
      } else {
        delete saleData.discount_type;
        delete saleData.discount_value;
      }
    }

    // A conta da tela final. Dividido: a das linhas rateadas que vão no
    // POST (o cupom em % recalculado sobre elas, como o servidor faz);
    // opção ligada num método só: a do método; desligada: a de sempre.
    var contaLocal: ContaDaVenda;
    if (linhasDoPayload) {
      contaLocal = totalComoNoServidor(linhasDoPayload, descontosDaVenda);
    } else if (simDoMetodo) {
      contaLocal = simDoMetodo;
    } else {
      var descontoDeSempre = round2(Math.max(0, total - totalAfterCoupon));
      var manualDeSempre = round2(Math.min(manualDiscountAmount || 0, descontoDeSempre));
      contaLocal = {
        subtotal: round2(total),
        cupom: round2(descontoDeSempre - manualDeSempre),
        manual: manualDeSempre,
        desconto: descontoDeSempre,
        total: totalAfterCoupon,
      };
    }
    // O frete entra no subtotal e no total da tela final (subtotal − desconto
    // = total continua valendo), como o servidor grava.
    if (frete > 0) {
      contaLocal = { ...contaLocal, subtotal: r2(contaLocal.subtotal + frete), total: r2(contaLocal.total + frete) };
    }

    var daCondicional = !!(opcoes.condicional && opcoes.condicional.current && opcoes.condicional.current.naVenda);
    function buildLastSale(saleId: string, saleNumber?: number | null, venda?: any, matcon?: any, offline?: boolean, valesDaVenda?: ValesDaVenda | null): SaleResult {
      // Com a resposta do servidor, vale o que ele gravou.
      var conta = contaComOServidor(contaLocal, venda);
      return {
        id: String(saleId),
        ...(offline ? { offline: true } : {}),
        ...(daCondicional ? { daCondicional: true } : {}),
        saleNumber: saleNumber ?? null,
        total: conta.total,
        payment: primaryPayment,
        payments: paymentsSnapshot,
        items: comIdDaVenda(semSufixoDaCondicional(cartSnapshot), venda && venda.items),
        date: new Date().toLocaleString("pt-BR"),
        // Cliente cadastrado na própria venda (frete sem cliente): o id vem
        // do servidor e o nome é o de quem recebe.
        customerId: selectedCustomerId || (venda && venda.customer_id ? String(venda.customer_id) : undefined),
        customerName: selectedCustomerName || (entregaDaVenda && entregaDaVenda.novoCliente ? entregaDaVenda.nome : undefined) || undefined,
        customerPhone: selectedCustomerPhone || (entregaDaVenda && entregaDaVenda.novoCliente ? entregaDaVenda.telefone : undefined) || undefined,
        employeeName: selectedEmployeeName || undefined,
        sellerName: effectiveSellerName || undefined,
        couponCode: couponApplied?.code,
        couponDiscount: conta.cupom > 0 ? conta.cupom : undefined,
        manualDiscount: conta.manual > 0 ? conta.manual : undefined,
        subtotal: conta.subtotal,
        discount: conta.desconto,
        frete: frete > 0 ? frete : undefined,
        ...(valesDaVenda ? { valePresente: valesDaVenda } : {}),
        ...(valesVendidos > 0 ? { totalPago: r2(conta.total + valesVendidos) } : {}),
        entrega: venda && venda.delivery_address
          ? enderecoDoCliente(venda.delivery_address)
          : (entregaDaVenda ? entregaDaVenda.endereco : undefined),
        // CNPJ (14) só existe no campo do serviço: vai para a NFS-e, não para
        // o "CPF na nota" do cupom fiscal. Venda só de produto: igual a antes.
        cpfNaNota: cleanCpf && cleanCpf.length !== 14 ? cleanCpf : undefined,
        tomador: tomadorDaVenda,
        matcon: matcon && typeof matcon === "object" ? (matcon as MatconDaVenda) : null,
      };
    }

    if (companyId && !isDemo) {
      saleMutation.mutate(saleData, {
        onSuccess: function(raw: any) {
          var res = raw as PdvSaleResponse;
          var saleId = res?.sale?.id || (res as any)?.id || Date.now().toString(36).toUpperCase().slice(-6);
          // sale_number pode vir null (venda de ambiente nao migrado) — o
          // recibo cai no UUID encurtado nesse caso.
          var saleNumber = typeof res?.sale?.sale_number === "number" ? res.sale.sale_number : null;
          tempos.aoResponder(true, res?.sale?.id || (res as any)?.id || null);
          var vendaFeita = buildLastSale(String(saleId), saleNumber, res?.sale, res?.matcon, false, valesDaResposta(res));
          var textoNoLugar = produtoDaMudanca && ehVendaNoLugar(saleData)
            ? avisoDaVendaNoLugar(saleNumber, lerNoLugar(res), levouDoProduto(saleData.items, produtoDaMudanca)) : null;
          if (textoNoLugar && produtoDaMudanca) vendaFeita.noLugar = { texto: textoNoLugar, produto: produtoDaMudanca };
          concluirVenda(vendaFeita, "Venda registrada!");
          // Salão (16/12/2026): a venda da comanda passa mesmo sem estoque;
          // o aviso vem depois, curto.
          var avisoDoEstoque = avisoDeEstoque(res?.avisos_estoque);
          if (avisoDoEstoque) toast.warning(avisoDoEstoque);
          // Quero essa: reserva_aviso não é erro, a venda está feita.
          var avisoReserva = avisoDaReserva((res?.sale as any)?.reserva_aviso);
          if (avisoReserva) toast.warning(avisoReserva);
          if (reservasDaVenda.length > 0 && opcoes.aoVenderReservas) opcoes.aoVenderReservas(res?.sale?.id ? String(res.sale.id) : null, reservasDaVenda);
        },
        onError: function(err: any) {
          tempos.aoResponder(false, null);
          // ap-30 (14/12/2026): no app para PC, sem internet, a venda de
          // balcão vai para a fila do computador com a MESMA chave da
          // tentativa online (o servidor não duplica se ela chegou a gravar).
          // Fora do PC, venda que não pode ir pela fila ou cópia local
          // incompleta: o erro de sempre.
          // (No navegador e no celular a decisão é na hora, sem esperar nada.)
          // 22/12/2026: venda que vende ou usa vale-presente NUNCA vai para a
          // fila: o saldo só o servidor garante, e o código nasce nele.
          if (vales.length > 0 || valeUsado > 0) {
            erroDaVenda(err, err?.isNetworkError === true && err?.code !== "timeout"
              ? TEXTOS_DO_VALE.precisaDeInternet + ". " + TEXTOS_DO_VALE.porqueInternet
              : undefined);
            return;
          }
          // 28/12/2026: a venda no lugar de uma mudança NUNCA vai para a fila (o
          // estoque baixaria de novo). Prazo vencido segue com a frase de sempre:
          // ela pode ter sido gravada, e a mesma chave não duplica.
          if (ehVendaNoLugar(saleData)) {
            erroDaVenda(err, err?.isNetworkError === true && err?.code !== "timeout" ? TEXTOS_DA_MUDANCA.semInternetNaVenda : undefined);
            return;
          }
          if (falhaDeConexao(err) && companyId && ehDesktop()) {
            var chaveDaTentativa = chaveDaVendaRef.current;
            // A sessão do caixa aberta (a última que o Caixa leu do servidor).
            // ap-37: a aberta neste computador sem internet vale mais (a fila resolve).
            var statusDoCaixa: any = typeof (qc as any).getQueryData === "function" ? (qc as any).getQueryData([CHAVE_DO_CAIXA, companyId]) : null;
            var sessaoDoCaixa = statusDoCaixa && statusDoCaixa.sessao_ativa ? statusDoCaixa.sessao_ativa.id : null;
            // ap-33: o motivo da recusa (licença vencida tem frase própria).
            var motivoDaFila: string | null = null;
            // ap-30b: a frase da recusa do crediário (a mesma do Caixa online).
            var mensagemDaFila: string | null = null;
            // 16/12/2026: a fila que não responde não prende o Caixa. Se a
            // gravação terminar depois do prazo, a venda fica na fila com a
            // MESMA chave do carrinho (que não muda no erro): finalizar de
            // novo não duplica, nem no computador nem no servidor.
            // Revisão: a gravação que termina DEPOIS do prazo é venda feita
            // (ela sobe sozinha). Sem avisar, a tela dizia "não foi
            // concluída" com a venda na fila: carrinho mexido ou abandonado
            // virava venda que ninguém viu, ou recibo diferente do gravado.
            // Então, se o Caixa ainda está nesta mesma venda e parado, ela
            // conclui na hora em que a fila responde.
            var prazoDaFila: ReturnType<typeof setTimeout> | null = null;
            var prazoVenceu = false;
            var vendaFoiParaAFila = function(pelaFila: any) {
              // O estoque da tela baixa como na venda online.
              var itensVendidos = Array.isArray(saleData.items) ? saleData.items : [];
              if (typeof qc.setQueriesData === "function") {
                qc.setQueriesData({ queryKey: ["products", companyId] }, function(old: any) { return baixarEstoqueNoCache(old, itensVendidos); });
              }
              produtosComVarianteVendida(itensVendidos).forEach(function(pid) { esquecerVariacoes(companyId, pid); });
              concluirVenda(buildLastSale(pelaFila.saleId, null, undefined, undefined, true), "Sem internet: venda guardada no computador. Ela sobe sozinha quando a conexão voltar.");
              // ap-30b: passou do limite do crediário (vende, como online, e avisa).
              (Array.isArray(pelaFila.avisos) ? pelaFila.avisos : []).forEach(function(a: string) { toast.warning(a); });
              if (reservasDaVenda.length > 0) toast.info(RESERVA_SEM_INTERNET);
            };
            var filaComPrazo = new Promise<any>(function(resolve) {
              prazoDaFila = setTimeout(function() { prazoVenceu = true; motivoDaFila = motivoDaFila || "FILA_SEM_RESPOSTA"; resolve(null); }, PRAZO_DA_FILA_MS);
              finalizarPelaFila(saleData, {
                chave: chaveDaTentativa, companyId: companyId, totalDaTela: contaLocal.total, userId: user?.id ?? null, sessaoLocalId: sessaoDoCaixa,
                caixaObrigatorio: !!opcoes.caixaObrigatorio,
                aoRecusar: function(motivo: string, mensagem?: string) { motivoDaFila = motivo; mensagemDaFila = mensagem || null; },
              }).then(function(pelaFila) {
                // Outra tentativa em andamento (mesma chave: ela mesma acha a
                // venda na fila) ou a venda já concluiu/trocou de chave: nada.
                if (prazoVenceu && pelaFila && !finalizandoRef.current && chaveDaVendaRef.current === chaveDaTentativa) {
                  try { vendaFoiParaAFila(pelaFila); } catch (e) { console.warn("[venda pela fila, depois do prazo]", e); }
                }
                resolve(pelaFila);
              }, function() { resolve(null); });
            });
            filaComPrazo
              .then(function(pelaFila) {
                if (prazoDaFila) clearTimeout(prazoDaFila);
                if (!pelaFila) {
                  if (motivoDaFila === "LICENCA_VENCIDA") { erroDaVenda({ code: "LICENCA_VENCIDA" }); return; }
                  // ap-37: caixa fechado barra a venda sem internet como barra com internet.
                  if (motivoDaFila === "CAIXA_FECHADO") { erroDaVenda(err, "Abra o caixa antes de finalizar a venda. Sem internet, o caixa abre neste computador e sobe quando a conexão voltar."); return; }
                  if (motivoDaFila && RECUSAS_DO_CREDIARIO.indexOf(motivoDaFila) >= 0 && mensagemDaFila) { erroDaVenda(err, mensagemDaFila); return; }
                  erroDaVenda(err, mensagemDaFilaRecusada(motivoDaFila, err));
                  return;
                }
                vendaFoiParaAFila(pelaFila);
              })
              .catch(function(e) {
                // Nunca deixa o Caixa preso em "processando".
                console.warn("[venda pela fila]", e);
                finalizandoRef.current = false;
                setIsProcessing(false);
                try { guardarAgora(); } catch { /* melhor esforço */ }
              });
            return;
          }
          erroDaVenda(err);
        },
      });
    } else {
      finalizandoRef.current = false;
      apagarGuarda();
      setLastSale(buildLastSale(Date.now().toString(36).toUpperCase().slice(-6)));
      setCart([]); setQuoteId(null); setComanda(null); setOrdens({}); setReservas({}); setReferredProfessionalId(null); clearLotAllocations(); setIsProcessing(false);
      setVales([]); setValesLidos([]);
      setFreteValor("");
      setEntrega(null);
      setCreditoPedido(0);
      voltarAoPagamentoInicial();
    }

    // Venda concluída (online, ou guardada no PC pelo ap-30).
    function concluirVenda(resultado: SaleResult, aviso: string) {
      setLastSale(resultado);
      if (opcoes.condicional && opcoes.condicional.current && opcoes.condicional.current.naVenda) { condVendaRef.current = true; opcoes.condicional.current.aoVender(); }
      if (opcoes.mudanca && opcoes.mudanca.current) { condVendaRef.current = true; opcoes.mudanca.current.aoVender(); }
      // tq-15: venda concluída — a próxima é outra venda, com outra chave.
      setChaveDaVenda(novaChaveDaVenda());
      finalizandoRef.current = false;
      apagarGuarda();
      setCart([]); setQuoteId(null); setComanda(null); setOrdens({}); setReservas({}); setReferredProfessionalId(null); clearLotAllocations(); toast.success(aviso); setIsProcessing(false); clearCoupon(); clearDiscount();
      setVales([]); setValesLidos([]);
      setFreteValor("");
      setEntrega(null);
      setSellerName("");
      setCpfNaNota("");
      setNomeNaNota("");
      setCreditoPedido(0);
      // QA 23/09/2026 (decisão do Caio): a próxima venda começa limpa —
      // sem dividido e no PIX (antes herdava "0× SPLIT" e o método).
      voltarAoPagamentoInicial();
    }

    // A venda não saiu: a mensagem certa e o carrinho guardado de novo.
    function erroDaVenda(err: any, textoPronto?: string) {
      // F3-3A (29/05/2026): trata 422 CREDIARIO_REQUIRES_CUSTOMER com mensagem acionavel.
      // ApiError.data contem o body JSON do backend; .code eh o codigo do erro.
      const errCode = err?.data?.code || err?.code;
      // 10/10/2026: os dois 422 do carnê escolhido para juntar a venda.
      const erroDoCarne = mensagemErroCarneDaVenda(errCode);
      // tq-15: a chave deste carrinho já registrou uma venda com OUTROS
      // itens (a aba velha que ficou com a chave e montou outra venda). A
      // mensagem do servidor diz qual; a chave é trocada e o próximo
      // "Finalizar" registra esta como venda nova.
      if (errCode === "IDEMPOTENCY_KEY_REUSED") setChaveDaVenda(novaChaveDaVenda());
      const condErro = opcoes.condicional && opcoes.condicional.current;
      if (condErro && condErro.naVenda && ehErroDaCondicional(err)) {
        // C12: a frase do servidor aparece na faixa do Caixa, com "Voltar à condicional".
        condErro.aoErro(err);
      } else if (opcoes.mudanca && opcoes.mudanca.current && ehRecusaDaMudanca(err)) {
        // A frase do servidor fica na faixa do Caixa; o carrinho não muda.
        opcoes.mudanca.current.aoErro(err);
      } else if (errCode === "CREDIARIO_REQUIRES_CUSTOMER") {
        toast.error("Selecione um cliente antes de finalizar no crediário.");
      } else if (errCode === "DELIVERY_ADDRESS_REQUIRED") {
        // 09/11/2026: o servidor conferiu e falta o endereço (o cadastro
        // não tinha o que a lista mostrava). O próximo "Finalizar venda"
        // pergunta de novo.
        setEntrega(null);
        if (opcoes.aoFaltarEntrega) opcoes.aoFaltarEntrega(selectedCustomerId || null);
        toast.error("Falta o endereço da entrega. Toque em Finalizar venda para preencher ou seguir sem endereço.");
      } else if (erroDoCarne) {
        toast.error(erroDoCarne);
      } else if (errCode === "COUVERT_JA_COBRADO") {
        // Salão (16/12/2026): o couvert desta comanda já saiu numa venda
        // anterior. Vale a frase do servidor; a venda não sai.
        toast.error(String(err?.data?.error || "").trim() || "O couvert desta comanda já foi cobrado. Abra a comanda de novo para conferir.");
      } else if (errCode === "COUVERT_TIRADO" && comanda) {
        // 29/12/2026: outra pessoa tirou o couvert com a linha ainda aqui.
        semCouvertNoCarrinho(comanda.id);
        toast.error("O couvert foi tirado desta comanda. Confira o total e finalize de novo.");
      } else if (errCode === "RESERVA_RESOLVIDA") {
        // A reserva já é de outra venda e nada foi gravado. O carrinho fica; o
        // vínculo sai, e finalizar de novo registra uma venda comum.
        if (reservasDaVenda[0]) {
          soltarReserva(reservasDaVenda[0]);
          if (opcoes.aoVenderReservas) opcoes.aoVenderReservas(null, [reservasDaVenda[0]]);
        }
        toast.error(RESERVA_JA_VENDIDA);
      } else if (errCode === "LICENCA_VENCIDA") {
        // ap-33: sem internet e a licença offline deste computador venceu (7 dias).
        toast.error("Sem internet, e o modo sem internet deste computador venceu. Conecte o computador para vender: com internet o Caixa funciona normal.");
      } else if (textoPronto) {
        toast.error(textoPronto);
      } else if (ehErroDoVale(err)) {
        // A frase do servidor diz o que houve (404 inclusive); a caixa do
        // vale se atualiza e o carrinho fica como está.
        toast.error(String(err?.data?.error || "").trim() || "Não deu para registrar a venda. Tente de novo.");
        if (valeUsado > 0 && opcoes.aoRecusarVale) opcoes.aoRecusarVale(err);
      } else {
        // 16/12/2026: sem internet (ou sem resposta), a frase diz isso.
        toast.error(mensagemDaVendaSemConexao(err) || textoDoErro(err, "Não deu para registrar a venda. Tente de novo."));
      }
      // A venda não saiu: o carrinho volta a ser guardado, já.
      finalizandoRef.current = false;
      guardarAgora();
      setIsProcessing(false);
    }
  }

  // Venda nova: sem dividido e no PIX (QA 23/09/2026, decisão do Caio).
  function voltarAoPagamentoInicial() {
    setSplitMode(false);
    setSplitPayments([]);
    setPayment("pix");
  }

  function newSale(opts?: { manterGuarda?: boolean; manterVales?: boolean; novaChave?: boolean }) {
    // novaChave: a venda guardada fica com a chave dela; esta que começa tem a sua.
    if (opts && opts.novaChave === true) setChaveDaVenda(novaChaveDaVenda());
    // 14/10/2026: nova venda / Limpar / lançar na comanda: a guarda sai junto.
    // C12: depois de uma venda da condicional (ou ao esvaziar para montá-la) a
    // guarda da lojista fica; ela volta pela retomada.
    var veioDaCond = condVendaRef.current;
    condVendaRef.current = false;
    finalizandoRef.current = false;
    if (!veioDaCond && !(opts && opts.manterGuarda === true)) apagarGuarda();
    setRecuperada(null);
    // 17/11/2026 (p-146): o que foi lançado durante a espera da venda
    // anterior abre a venda nova (sem nada esperando, é o carrinho vazio de
    // sempre). Com itens, o efeito de guarda grava esse carrinho novo.
    var daEspera = proximaVendaRef.current;
    // 17/11/2026 (p-152): fim do tempo parado na tela final.
    tempos.aoNovaVenda(daEspera.length > 0);
    if (daEspera.length > 0) guardarParaAProximaVenda([]);
    setLastSale(null); setCart(daEspera); setQuoteId(null); setComanda(null); setOrdens({}); setReservas({}); setReferredProfessionalId(null); clearLotAllocations(); setIsProcessing(false);
    // manterVales: os produtos viraram pedido, condicional ou consumo da
    // comanda. O vale à venda não vai junto: continua no carrinho.
    if (!(opts && opts.manterVales === true)) setVales([]);
    setValesLidos([]);
    setFreteValor("");
    setEntrega(null);
    setSelectedCustomerId(null); setSelectedCustomerName(null); setSelectedCustomerPhone(null);
    setSelectedEmployeeId(null); setSelectedEmployeeName(null);
    setSellerName("");
    setCpfNaNota("");
    setNomeNaNota("");
    setCreditoPedido(0);
    clearCoupon(); clearDiscount();
    // QA 23/09/2026: não herda mais o dividido nem o método da venda
    // anterior ("0× SPLIT" com carrinho vazio, preços no cartão).
    voltarAoPagamentoInicial();
    // C12: a venda guardada da lojista volta já, junto com o que foi lançado na espera;
    // o que for bipado em seguida entra por cima (nada é sobrescrito pelo autosave).
    if (veioDaCond && !aplicarGuardada(daEspera)) retomarGuardada();
  }

  return {
    // C12: depois de Sair da condicional o Caixa recupera a venda guardada.
    retomarGuardada, guardarVendaDaTela,
    quoteId, setQuoteId,
    comanda, setComanda,
    // qa-me-01: usePdvState registra a ordem lançada no carrinho.
    registrarOrdemNoCarrinho,
    ordensNaVenda: idsDasOrdensNaVenda(ordens, cart) || [],
    // Quero essa: usePdvState registra a reserva que lançou no carrinho.
    registrarReservaNoCarrinho, reservas,
    // 30/10/2026 (Frete no Caixa): o texto do campo e o valor que vale.
    freteValor, setFreteValor, frete,
    // 09/11/2026 (entrega, parte 2): o que a trava do frete juntou.
    entrega, setEntrega,
    // 10/11/2026: seguiu sem identificar nesta venda (zera com o carrinho).
    entregaDispensada, setEntregaDispensada,
    referredProfessionalId, setReferredProfessionalId,
    // Matcon M4 — o pai (usePdvState/cartProps) liga `setLotAllocations` no
    // `onLotAllocations` do CartPanel; sem isso a linha do lote continua
    // aparecendo e a venda baixa FIFO.
    lotAllocations, setLotAllocations, clearLotAllocations,
    // `cart` é a VISTA do chip (ver cartView; no dividido, as linhas
    // rateadas). Sem preço no cartão, é o estado.
    cart: vistaDoCarrinho, payment, setPayment, lastSale,
    total: subtotalDaVista ?? total, totalAfterCoupon: totalDaVenda, itemCount, isProcessing,
    // Preço no cartão: os dois totais (null com a opção desligada), o
    // desconto efetivo do cupom no método e a regra do cupom.
    precoNoCartao, couponDiscount, setCouponRule,
    addToCart, adicionarSemCadastro, setQty, updateQty, setUnitPrice, removeItem, tirarDoCarrinho, finalizeSale, newSale,
    // 29/12/2026: a linha do couvert que está saindo da comanda (null = nenhuma).
    linhaSaindo: tirandoCouvert ? chaveDoCouvert(tirandoCouvert) : null,
    // 17/11/2026 (p-146): itens lançados durante a espera da venda, que abrem
    // a próxima (newSale). A tela ainda não mostra; o aviso vem em outro card.
    itensDaProximaVenda,
    selectedCustomerId, selectedCustomerName, selectedCustomerPhone, selectCustomer,
    selectedEmployeeId, selectedEmployeeName, selectEmployee,
    sellerName, setSellerName,
    couponCode, setCouponCode, couponApplied, setCouponApplied, clearCoupon,
    discountType, setDiscountType, discountValue, setDiscountValue, manualDiscountAmount, clearDiscount,
    // 12/11/2026: desconto até 100%, com confirmação acima de 50%.
    descontoManual: {
      ...descontoManual,
      pendente: descontoManual.precisaConfirmar && descontoConfirmadoRef.current !== descontoManual.chave,
    },
    confirmacaoDoDesconto: {
      aberta: !!perguntaDoDesconto,
      mensagem: perguntaDoDesconto ? mensagemDaConfirmacao(perguntaDoDesconto) : "",
      confirmar: confirmarDesconto,
      voltar: voltarDoDesconto,
      aoTerminarDeDigitar: aoTerminarDeDigitarDesconto,
    },
    pedirConfirmacaoDoDesconto,
    cpfNaNota, setCpfNaNota,
    nomeNaNota, setNomeNaNota,
    // Multi-pagamento
    splitMode, toggleSplitMode, dividirPagamento,
    splitPayments: splitPaymentsVista, addSplitPayment, updateSplitPayment, removeSplitPayment, clearSplitPayments,
    splitTotal, splitRemaining, splitIsBalanced,
    // INC-2026-11-17-03: crédito da cliente na venda (o pedido e o que vale)
    // e o que falta pagar fora dele.
    creditoPedido, setCreditoPedido, creditoUsado,
    aPagar: round2(Math.max(0, totalDaVenda - jaPago)), aPagarPorForma,
    // 22/12/2026 (vale-presente): os à venda (fora de `cart`) e os lidos para
    // pagar, com quanto cada um cobre. `nadaNaVenda` = nem item, nem vale à venda.
    vales, adicionarVale, removerVale, mudarValorDoVale, valesVendidos, valeSemPagamento,
    valesLidos, setValesLidos, usadoDeCadaVale, valeUsado, nadaNaVenda,
    // Vale-presente não se vende junto de orçamento, comanda ou ordem de serviço.
    vendaDeOutraOrigem: !!quoteId || !!comanda || Object.keys(ordens).length > 0,
    // Preço no cartão: a conta do dividido numa frase só, nas duas línguas
    // (null com a opção desligada).
    splitStatus,
    // 14/10/2026: a venda que o Caixa restaurou ao abrir (null = nenhuma, ou
    // já limpa/dispensada) e o botão de dispensar a faixa.
    vendaRecuperada: recuperada,
    dispensarVendaRecuperada: () => setRecuperada(null),
  };
}
