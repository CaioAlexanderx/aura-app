// ============================================================
// AURA. — components/screens/pdv/SaleComplete.tsx
//
// 25/05/2026 — Refatorado: bloco de emissão NFC-e extraído pra
// <NfceActions/> (componente reutilizado também no Step5Success da
// Troca). Zero mudança de UX — mesma tela, mesmos botoes.
//
// 29/08/2026 — Acabamento pós-QA: UUID cru virou "Código da venda"
// (8 caracteres, copiável), check de sucesso virou ícone de verdade,
// plural com concordância e rótulo neutro "Quem vendeu".
//
// 01/09/2026 — O backend passou a devolver `sale.sale_number` (sequencial
// por empresa, começa em 1). O recibo agora mostra "Nº 170" sob o rótulo
// "Número da venda"; o UUID encurtado ficou só como fallback pra venda
// sem número (ambiente não migrado). O toque continua copiando o UUID
// inteiro — é o que o suporte pede.
//
// 23/09/2026 (QA em produção) — a conta fecha na tela: subtotal, desconto e
// total vêm do que o POST /pdv/sale gravou (useCart → contaComOServidor).
// Antes, com cupom e preço no cartão/dividido, a tela mostrava o cupom do
// dinheiro (R$ 201,60) sobre o subtotal rateado e o banco gravava R$ 216,02.
// O desconto manual ganhou a própria linha — subtotal − cupom − desconto =
// total, sempre.
//
// 23/09/2026 (QA Matcon, com o backend no ar) — a venda de orçamento diz
// "Entrega nº 1 criada para 25/09 — acompanhe em Entregas" (toque abre
// /matcon/entregas) e a venda indicada diz "Abbey ganhou 10 pontos com
// esta venda". As frases vêm de ./matconDaVenda.ts a partir de
// `sale.matcon` (resposta do POST); sem `matcon`, nada muda na tela.
//
// 09/11/2026 (entrega, parte 2 — mockup "Entrega no Caixa", F) — a venda
// com endereço ganha a linha "Entrega" e a caixinha "Imprimir papel de
// entrega": marcada quando há frete, desmarcada sem frete (aparece só se o
// cliente já tem endereço). Bobina ou A4, lembrado no computador. Marcada,
// o botão vira "Imprimir cupom e entrega" e tudo sai numa janela só
// (utils/entregaDaVenda.ts). Desmarcada, o cupom é pedido exatamente como
// antes, na mesma rota.
//
// 10/11/2026 (NFS-e automática — mockup nfse-cadastro-servico.html, tela 4)
// — loja com a emissão automática ligada e venda com serviço: dois cartões,
// "Cupom fiscal (NFC-e) — produtos" (o NfceActions de sempre; o backend
// tira os serviços da nota, Aura-backend#983) e "Nota de serviço (NFS-e) —
// serviços" (components/nfse/NfseVendaCard, polling leve da situação), mais
// a ajuda fiscal. Venda só de produto ou loja sem o opt-in: tela igual.
//
// 10/11/2026 (botão "Emitir NFS-e", Aura-backend#989) — loja que EMITE NFS-e
// (config.emite) mas sem a automática: venda com serviço ganha os mesmos
// dois cartões, e o da NFS-e mostra o botão "Emitir NFS-e" no padrão do
// "Emitir NFC-e" (pede o CPF/CNPJ na hora se faltar). Com a automática
// ligada, nada muda. Venda só de produto ou loja que não emite: tela igual.
//
// 17/11/2026 (p-147, mockup "Caixa e Troca" Parte 2) — a tela final não
// segura a próxima venda. A nota da venda é pedida com a chave da venda
// (services/emissaoDaNfce): sair da tela não interrompe a emissão, e a
// faixa da venda anterior mostra o resultado. Enquanto a nota é enviada,
// uma linha avisa isso; embaixo dos botões, que dá para bipar o próximo
// produto (ou quantos já esperam a próxima venda). O cupom impresso aqui
// (botão ou automático) fica marcado para a faixa.
//
// 22/12/2026 (vale-presente, mockup v3, telas 1d e 4a): a venda que vendeu um
// vale ganha o bloco "Vale-presente criado"; a que usou, quanto saiu e o saldo
// que sobra. "Imprimir cupom" e "Nova venda" continuam. Venda só de vale: sem
// nota (a nota sai na compra) e sem o QR de vale-troca no cupom. Na impressão
// automática o papel do vale sai junto. Venda sem vale: tela e cupom iguais.
// ============================================================
import { nomeDaLojaDe } from "@/utils/nomeDaLoja";
import { GuardarDepoisDaVenda } from "@/components/vendidos/ConviteDeGuardar";
import { camposFiscaisDaLinhaAvulsa } from "@/utils/linhaAvulsaNaNota";
import { forwardRef, useEffect, useImperativeHandle, useRef, useState, type ReactNode } from "react";
import { View, Text, StyleSheet, Pressable, Platform } from "react-native";
import { Colors } from "@/constants/colors";
import { useAuthStore } from "@/stores/auth";
import { BASE_URL } from "@/services/api";
import { toast } from "@/components/Toast";
import { Icon } from "@/components/Icon";
import { copyText } from "@/utils/clipboard";
import { pluralize } from "@/utils/plural";
import type { SaleResult } from "@/hooks/useCart";
import { PAYMENTS } from "@/hooks/useCart";
import { METODO_CREDITO, TEXTOS_DO_CREDITO } from "./creditoDaCliente";
import { ValeNaTelaFinal } from "./ValeNaTelaFinal";
import { METODO_VALE, NOME_DO_VALE, somaDosVales } from "@/utils/valePresente";
import { pagamentosDosProdutos, valesVendidos, vendaSoDeVale } from "@/utils/valePresentePapel";
import { comValeNoCupom } from "@/services/valePresenteApi";
import { imprimirPapelDoVale } from "@/services/imprimirVale";
import { type NfceActionsItem } from "./NfceActions";
import { NotaDeProdutosDaVenda } from "@/components/nfe55/NotaDeProdutosDaVenda";
import { OsActions } from "./OsActions";
import { WarrantySaleActions } from "./WarrantySaleActions";
import { openPrintWindow, type PrintOutcome } from "@/services/printWindow";
import { imprimirNoQuadro, jaImprimiuSozinho, marcarImpressaSozinha, ehVendaDoServidor } from "@/services/impressaoNoQuadro";
import { abrirGavetaUmaVezPorVenda } from "@/lib/impressaoDesktop";
import { AvisoDaImpressoraDoCupom } from "./AvisoDaImpressoraDoCupom";
import { imprimeNesteAparelho } from "@/utils/impressaoAutomatica";
import { ehIphoneInstalado } from "@/services/instalarApp";
import type { NfcePaymentEntry } from "@/services/nfceApi";
import { router } from "expo-router";
import { frasesMatconDaVenda } from "./matconDaVenda";
import { EtiquetaDeTecla } from "./EtiquetaDeTecla";
import { cupomComVale } from "@/utils/valeTrocaCupom";
import { comWaQr } from "@/utils/waQrPapeis";
import { NOME_DO_FRETE } from "@/utils/frete";
import type { ConfigDoVale } from "@/utils/valeTroca";
import { resumoDoEndereco, type Endereco } from "@/components/endereco/endereco";
import { useNfseAutomaticaConfig } from "@/hooks/useNfseAutomatica";
import { composicaoDaVenda, ehServico, mascararDoc, modoDaNfseNaVenda, rotuloDoDoc } from "@/utils/nfseAutomatica";
import { NfseVendaCard } from "@/components/nfse/NfseVendaCard";
import { chaveDaNotaDaVenda } from "@/services/emissaoDaNfce";
import { useEmissaoDaNfce } from "@/hooks/useEmissaoDaNfce";
import { notaNaFaixa } from "@/utils/faixaDaVendaAnterior";
import { marcarCupom } from "@/stores/vendaAnterior";
import { TEXTOS_DA_TELA_FINAL as TF } from "./textosDaTelaFinal";
import { TEXTOS_DO_CAIXA_NOVO } from "@/utils/caixaNovo";
import { Placa, type LinhaDaConta } from "./novo/Registrada";
import { AjudaFiscal } from "@/components/nfse/AjudaFiscal";
import { ehTaxaOuCouvert } from "@/utils/comanda";
import { MarcoDaVenda } from "@/components/marcos/MarcoDaVenda";
import { ConviteDaVolta } from "@/components/volta/ConviteDaVolta";
import { MandarComprovante } from "@/components/comprovante/MandarComprovante";
import {
  caixinhaDaEntrega, encadearPapelA4, gravarFormatoDoPapel, lerFormatoDoPapel, rotaDoCupom, rotaDoPapelA4,
  type FormatoDoPapel,
} from "@/utils/entregaDaVenda";

const fmt = (n: number) => `R$ ${n.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`;

function paymentLabel(key: string): string {
  // INC-2026-11-17-03: o crédito da cliente usado na venda.
  if (key === METODO_CREDITO) return TEXTOS_DO_CREDITO.forma;
  if (key === METODO_VALE) return NOME_DO_VALE;
  return PAYMENTS.find(p => p.key === key)?.label || key;
}

/**
 * `papel`: null = só o cupom (a rota de sempre). "bobina" = o papel depois
 * do cupom, no mesmo documento. "a4" = o cupom e, quando a impressão dele
 * fecha, o papel em A4 na MESMA janela. Um pop-up só nos três casos.
 */
function openPrintReceipt(companyId: string, saleId: string, token: string | null, vendaEm: Date, config?: ConfigDoVale, papel: FormatoDoPapel | null = null): Promise<PrintOutcome> {
  if (!token || !companyId) { toast.error("Sessão expirada"); return Promise.resolve("error"); }
  if (Platform.OS !== "web" || typeof window === "undefined") {
    toast.info("Impressão disponível apenas na versão web");
    return Promise.resolve("error");
  }
  // Fix 10/07 (relato Davi): janela abre SINCRONA no clique (printWindow) —
  // window.open depois do await perdia a user activation e o Chrome
  // bloqueava o pop-up de forma intermitente ("nem sempre imprime").
  return openPrintWindow(async () => {
    // E5: `wa_qr=1` só com a tela nova liberada (utils/waQrPapeis); sem ela a URL é a de sempre.
    const res = await fetch(comWaQr(rotaDoCupom(BASE_URL, companyId, saleId, papel === "bobina")), {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return { ok: false as const, error: "Erro ao gerar cupom" };
    // 13/10/2026: bloco "Vale-troca" (QR) — ver utils/valeTroca.ts. 12/11/2026:
    // qualquer venda com a opção ligada, com "Troca até" = hoje (a venda) +
    // prazo da loja. Loja com a opção desligada: o HTML do backend segue intacto.
    let html = cupomComVale(await res.text(), { companyId, saleId, vendaEm, config });
    if (papel === "a4") {
      // O papel em A4 é buscado já, e a própria janela do cupom navega para
      // ele depois de imprimir (o Chrome bloquearia um segundo pop-up).
      try {
        const r2 = await fetch(rotaDoPapelA4(BASE_URL, companyId, saleId), { headers: { Authorization: `Bearer ${token}` } });
        if (r2.ok) {
          const url = URL.createObjectURL(new Blob([await r2.text()], { type: "text/html" }));
          setTimeout(() => { try { URL.revokeObjectURL(url); } catch {} }, 10 * 60_000);
          html = encadearPapelA4(html, url);
        } else {
          toast.error("O cupom vai sair, mas não deu para gerar o papel de entrega.");
        }
      } catch {
        toast.error("O cupom vai sair, mas não deu para gerar o papel de entrega.");
      }
    }
    return { ok: true as const, html };
  // ap-24a: no app para PC o cupom vai direto para a impressora. O papel em A4
  // encadeado segue na janela (ele depende do afterprint da janela do cupom).
  }, undefined, papel === "a4" ? undefined : { tipoNoDesktop: "cupom" }).then((r) => {
    if (r === "blocked") toast.error("Pop-up bloqueado. Permita pop-ups para imprimir.");
    return r;
  });
}

/** 22/12/2026: vendas só de vale-presente desta sessão. O cupom delas não leva
 *  o QR de vale-troca, também quando sai pela faixa da venda anterior. */
const vendasSoDeVale = new Set<string>();

/** 17/11/2026 (p-147): o cupom da venda, só o cupom (a faixa da venda
 *  anterior e o Ctrl/⌘+P com ela na tela). Chamar dentro do clique/tecla. */
export function imprimirCupomDaVenda(companyId: string, saleId: string, token: string | null, vendaEm: Date, config?: ConfigDoVale): Promise<PrintOutcome> {
  return openPrintReceipt(companyId, saleId, token, vendaEm, vendasSoDeVale.has(saleId) ? null : config, null);
}

type Props = {
  sale: SaleResult;
  onNewSale: () => void;
  /** Se true, dispara nfceApi.emit() automaticamente no mount.
      Lido de nfce_config.auto_emit_nfce pela tela do PDV. */
  autoEmit?: boolean;
  /** 22/09/2026 (QA Matcon). Sem uso desde 23/09/2026 — "N produtos"
   *  conta linhas, em qualquer loja. Mantido para não mexer em quem chama. */
  matconEnabled?: boolean;
  /** pdv_settings.matcon_default_delivery_days — data da entrega criada. */
  matconDeliveryDays?: number;
  /** Nome de quem indicou (a resposta da venda não traz). */
  referralName?: string | null;
  /** pdv_settings da loja: o vale-troca do cupom lê vale_troca_enabled daqui;
   *  a impressão automática (p-160), auto_print_receipt. */
  pdvSettings?: (NonNullable<ConfigDoVale> & { auto_print_receipt?: boolean | null; otica_enabled?: boolean | null; comprovante?: boolean }) | null;
  /** 09/11/2026: endereço do cadastro do cliente da venda (venda sem
   *  retrato, ex.: sem frete). null = cliente sem endereço ou sem cliente. */
  enderecoDoCliente?: Endereco | null;
  /** 14/11/2026 (NF-e 55, CP4b): nfce_config.is_active. false = convite para
   *  ligar a nota no lugar do "Emitir NFC-e". undefined = como sempre. */
  notaAtiva?: boolean;
  /** 17/11/2026 (p-147): produtos lançados durante a espera da venda, que
   *  abrem a próxima (useCart.itensDaProximaVenda). */
  itensEsperando?: number;
  /** Caixa de uma mão: a próxima etiqueta é pela câmera, depois de "Nova venda". */
  pelaCamera?: boolean;
  /** 31/12/2026: a linha do cartão fidelidade, já com esta venda. */
  cartaoFidelidade?: ReactNode;
  /** 31/12/2026 (Caixa novo): a placa da tela nova. Só o arranjo muda. */
  placa?: boolean;
};

/** 17/11/2026 (p-154): Ctrl/⌘+P na tela final imprime o cupom. A tecla vem
 *  do listener único da tela do Caixa (hooks/useAtalhosDoCaixa), pelo ref. */
export type SaleCompleteHandle = { imprimir: () => void };

export const SaleComplete = forwardRef<SaleCompleteHandle, Props>(function SaleComplete({ sale, onNewSale, autoEmit, matconDeliveryDays, referralName, pdvSettings, enderecoDoCliente, notaAtiva, itensEsperando, pelaCamera, cartaoFidelidade, placa }, handleRef) {
  const { company, token, companyCount } = useAuthStore();
  // NFS-e automática: opt-in da loja que vendeu (o Caixa é sempre de uma
  // loja — company.id é a empresa da venda, também no grupo multi-CNPJ).
  const { ativa: nfseAtiva, emite: nfseEmite } = useNfseAutomaticaConfig(company?.id);
  const composicao = composicaoDaVenda(sale.items);
  const modoNfse = modoDaNfseNaVenda({ temServico: composicao.temServico, nfseAtiva, nfseEmite });
  const duasNotas = modoNfse !== "nenhuma";
  const itensServico = sale.items.filter(ehServico);
  const itensProduto = sale.items.filter((i) => !ehServico(i));
  // 22/12/2026: o que a venda vendeu e usou de vale-presente.
  const vales = sale.valePresente || null;
  const vendidos = valesVendidos(vales);
  const soDeVale = vendaSoDeVale({ vales, produtos: sale.items.length });
  if (soDeVale) vendasSoDeVale.add(sale.id);
  const configDoCupom = soDeVale ? null : pdvSettings;
  const nomes = (l: typeof sale.items) => l.map((i) => i.name).join(", ");
  const somar = (l: typeof sale.items) => Math.round(l.reduce((t, i) => t + i.price * i.qty, 0) * 100) / 100;
  const nomeDaLoja = (companyCount || 0) > 1 ? (nomeDaLojaDe(company) || null) : null;
  // Instante em que a tela final abriu = o da venda (o vale-troca do cupom
  // vale pelo dia da venda, não pelo da impressão).
  const vendaEm = useRef(new Date()).current;
  const matconFrases = frasesMatconDaVenda(sale.matcon, {
    diasDeEntrega: matconDeliveryDays ?? 2,
    nomeDoIndicado: referralName,
  });
  const cupom = sale.couponDiscount && sale.couponDiscount > 0 ? sale.couponDiscount : 0;
  const manual = sale.manualDiscount && sale.manualDiscount > 0 ? sale.manualDiscount : 0;
  const desconto = sale.discount != null ? sale.discount : cupom + manual;
  const subtotal = sale.subtotal != null
    ? sale.subtotal
    : sale.items.reduce((s, i) => s + i.price * i.qty, 0);
  const hasCoupon = !!(sale.couponCode && cupom > 0);
  const hasDiscount = desconto > 0.004;
  // 30/10/2026 (Frete no Caixa): o frete está dentro do subtotal gravado;
  // a tela mostra os produtos, o frete e o total, cada um na sua linha.
  const frete = sale.frete && sale.frete > 0 ? sale.frete : 0;
  const subtotalProdutos = Math.round((subtotal - frete) * 100) / 100;

  // 09/11/2026: papel de entrega. O endereço da venda vale primeiro; sem
  // ele, o do cadastro do cliente.
  const enderecoDaEntrega = sale.entrega || enderecoDoCliente || null;
  const caixinha = caixinhaDaEntrega({ frete, endereco: enderecoDaEntrega });
  const [comPapel, setComPapel] = useState(caixinha.marcada);
  const [formatoDoPapel, setFormatoDoPapel] = useState<FormatoDoPapel>(() => lerFormatoDoPapel());
  const [estreito, setEstreito] = useState(false);
  const imprimirPapel = caixinha.mostra && comPapel;
  function escolherFormato(f: FormatoDoPapel) {
    setFormatoDoPapel(f);
    gravarFormatoDoPapel(f);
  }

  const hasSplit = !!(sale.payments && sale.payments.length > 0);
  const payments: NfcePaymentEntry[] | undefined = hasSplit
    ? sale.payments!.map(p => ({ method: p.method, value: p.value, change: p.change }))
    : undefined;

  // 22/12/2026: na nota, só o que pagou os produtos (o vale não é faturamento).
  const valorDosVales = somaDosVales(vendidos.map((v) => ({ valor: v.valor_inicial })));
  const pagamentosDaNota = pagamentosDosProdutos(payments, valorDosVales);

  const nfceItems: NfceActionsItem[] = sale.items.map(i => ({
    product_id: i.productId,
    product_name: i.name,
    quantity: i.qty,
    unit_price: i.price,
    // 19/12/2026 (Mecânica): mão de obra da OS (item avulso) sai da NFC-e.
    // Produto do catálogo nunca leva unit/nota_fiscal no corpo.
    ...camposFiscaisDaLinhaAvulsa(i.productId, i.unit, i.notaFiscal),
    // 30/12/2026: vendido sem cadastro vai com o que foi digitado, nunca "sem descrição".
    ...(i.semCadastro ? { sem_cadastro: true, item_id: i.itemId, product_id: null, product_name: i.semCadastro.nome } : {}),
  }));
  // O frete foi uma linha da venda: vai na nota também, senão a soma dos
  // pagamentos não fecha com os itens.
  if (frete > 0) nfceItems.push({ product_id: "frete", product_name: NOME_DO_FRETE, quantity: 1, unit_price: frete });
  // 13/11/2026: o desconto da venda (cupom + manual) não entra nos itens
  // daqui. O backend lê a venda gravada (sale_id) e rateia o desconto no
  // vDesc de cada item, frete fora; `desconto` é o que o servidor gravou
  // (contaComOServidor) e vai junto só para conferência.

  // 14/11/2026 (NF-e 55, CP4b): o documento que a venda conhece — quem
  // contratou (venda com serviço) ou o CPF/CNPJ na nota.
  const documentoDoCliente = (sale.tomador && sale.tomador.doc) || sale.cpfNaNota || null;
  // 24/11/2026 (hotfix ótica): com a Ótica ligada, o cliente com cadastro
  // completo tem a NF-e sugerida (NotaDeProdutosDaVenda). Sem ótica, nada muda.
  const oticaLigada = pdvSettings?.otica_enabled === true;

  // QA 23/09/2026: conta PRODUTOS (linhas) — somar quantidades misturava
  // unidades (10 m² + 500 tijolos = "510 produtos").
  // A taxa de serviço e o couvert da comanda não são produto.
  const totalProdutos = sale.items.filter((i) => !ehTaxaOuCouvert(i.productId)).length;
  // 30/12/2026: o que foi vendido sem cadastro ainda não é produto.
  const temSemCadastro = sale.items.some((i) => i.semCadastro);

  // 01/09/2026 — número de venda de verdade. Vem sequencial POR EMPRESA, então
  // é o que o lojista dita no balcão. Quando vier null (venda de ambiente não
  // migrado) caímos no UUID encurtado, que era o comportamento anterior.
  const hasSaleNumber = typeof sale.saleNumber === "number" && sale.saleNumber > 0;
  // ap-30 (14/12/2026): venda guardada no PC sem internet. Ainda não existe
  // no servidor: sem nota, OS, garantia nem cupom do servidor por enquanto.
  const offline = !!sale.offline;
  const shortSaleId = String(sale.id || "").slice(0, 8).toUpperCase();
  const saleIdLabel = hasSaleNumber ? "Número da venda" : "Código da venda";
  const saleIdValue = hasSaleNumber
    ? `Nº ${sale.saleNumber!.toLocaleString("pt-BR")}`
    : `#${shortSaleId}`;

  function handleCopyId() {
    // Copia o UUID INTEIRO (e não o número/código exibido): o número curto
    // serve pra ditar/anotar no balcão, o UUID é o que o suporte precisa.
    copyText(sale.id, "Código completo copiado");
  }

  function handlePrint() {
    if (!company?.id) return;
    // ap-30: a venda guardada no PC ainda não existe no servidor (o cupom
    // vem de lá). Cupom offline é o ap-38.
    if (offline) { toast.info("Esta venda ainda está só no computador: o cupom sai quando ela subir."); return; }
    const id = sale.id;
    openPrintReceipt(company.id, id, token, vendaEm, configDoCupom, imprimirPapel ? formatoDoPapel : null)
      .then((r) => { if (r === "ok") marcarCupom(id, "impresso"); });
  }
  // 17/11/2026 (p-147): a nota desta venda mora fora da tela (a faixa da
  // venda anterior lê o mesmo estado depois que esta tela sai).
  const chaveDaNota = chaveDaNotaDaVenda(sale.id);
  const notaEnviando = notaNaFaixa(useEmissaoDaNfce(chaveDaNota)) === "enviando";
  const imprimirRef = useRef(handlePrint);
  imprimirRef.current = handlePrint;
  useImperativeHandle(handleRef, () => ({ imprimir: () => imprimirRef.current() }), []);

  // 12/12/2026 (ap-25): app para PC com a gaveta ligada e "abrir na venda em
  // dinheiro" marcado NESTE computador → a gaveta abre ao chegar aqui (o
  // pulso entra na fila da impressora, depois do cupom). No navegador não
  // faz nada.
  useEffect(() => {
    if (!ehVendaDoServidor(sale.id)) return;
    void abrirGavetaUmaVezPorVenda(sale.id, sale.payment, sale.payments);
  // Só na abertura da tela final de cada venda.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sale.id]);

  // 17/11/2026 (p-160): impressão automática do cupom não fiscal. A loja liga
  // em Políticas do Caixa (auto_print_receipt) e este aparelho não disse
  // "Neste aparelho não" (utils/impressaoAutomatica). Uma vez por venda, ao
  // abrir a tela final; por quadro oculto, porque o pop-up do botão só abre
  // dentro do clique. Mesmo HTML do botão, com o vale-troca; papel de entrega
  // em bobina junto quando a caixinha nasce marcada (A4 continua no botão).
  // A nota fiscal nunca sai sozinha (decisão do Caio). O botão "Imprimir
  // cupom" continua igual, de reserva.
  useEffect(() => {
    if (Platform.OS !== "web" || typeof window === "undefined") return;
    const companyId = company?.id;
    if (!companyId || !token || !ehVendaDoServidor(sale.id) || sale.offline) return;
    if (jaImprimiuSozinho(sale.id)) return;
    if (!imprimeNesteAparelho(pdvSettings as any, companyId)) return;
    if (ehIphoneInstalado()) return;
    marcarImpressaSozinha(sale.id);
    const comBobina = imprimirPapel && formatoDoPapel === "bobina";
    let vivo = true;
    (async () => {
      try {
        // 22/12/2026: a loja que imprime sozinha recebe o papel do vale junto.
        const rota = rotaDoCupom(BASE_URL, companyId, sale.id, comBobina);
        const res = await fetch(comWaQr(vendidos.length ? comValeNoCupom(rota) : rota), {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!vivo) return;
        if (!res.ok) { toast.error("O cupom não saiu sozinho. Toque em Imprimir cupom."); return; }
        const html = cupomComVale(await res.text(), { companyId, saleId: sale.id, vendaEm, config: configDoCupom });
        if (!vivo) return;
        if (imprimirNoQuadro(html) !== "ok") toast.error("O cupom não saiu sozinho. Toque em Imprimir cupom.");
        else marcarCupom(sale.id, "impresso");
      } catch {
        if (vivo) toast.error("O cupom não saiu sozinho. Toque em Imprimir cupom.");
      }
    })();
    return () => { vivo = false; };
  // Só na abertura da tela final de cada venda.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sale.id]);

  // ── Os blocos da tela ────────────────────────────────────────────────
  // 31/12/2026 (Caixa novo): os mesmos blocos nos dois arranjos. Aqui só se
  // desenha; quem calcula e quem emite está acima.
  const blocoMatcon = (
    <>
      {(matconFrases.entrega || matconFrases.pontos) && (
        <View style={s.matconBox}>
          {matconFrases.entrega && (
            <Pressable
              onPress={() => router.push("/matcon/entregas" as any)}
              style={s.matconLinha}
              accessibilityRole="link"
              testID="venda-matcon-entrega"
            >
              <Icon name="truck" size={14} color={Colors.violet3} />
              <Text style={s.matconTexto}>{matconFrases.entrega}</Text>
            </Pressable>
          )}
          {matconFrases.pontos && (
            <View style={s.matconLinha} testID="venda-matcon-pontos">
              <Icon name="tag" size={14} color={Colors.violet3} />
              <Text style={s.matconTexto}>{matconFrases.pontos}</Text>
            </View>
          )}
        </View>
      )}
    </>
  );
  const blocoMarco = (
    <>
      <MarcoDaVenda venda={sale} />
    </>
  );
  const blocoVale = (
    <>
      <ValeNaTelaFinal
        vales={vales}
        nomeDaLoja={nomeDaLojaDe(company)}
        onImprimir={() => { if (company?.id) void imprimirPapelDoVale(company.id, sale.id, token); }}
      />
    </>
  );
  const blocoNota = (
    <>
      {/* 14/11/2026 (NF-e 55, CP4b): a nota dos produtos escolhe NFC-e ou
          NF-e pelo documento do cliente (CNPJ → NF-e sugerida e a
          automática da NFC-e espera). Loja sem nota ativa: convite. */}
      {company?.id && !offline && !duasNotas && !soDeVale && (
        <NotaDeProdutosDaVenda
          companyId={company.id}
          saleId={sale.id}
          saleNumber={hasSaleNumber ? sale.saleNumber! : null}
          items={nfceItems}
          total={sale.total}
          customerName={sale.customerName}
          customerCpf={sale.cpfNaNota}
          customerPhone={sale.customerPhone}
          paymentMethod={sale.payment}
          payments={pagamentosDaNota}
          saleDiscount={hasDiscount ? desconto : undefined}
          autoEmit={autoEmit}
          documentoDoCliente={documentoDoCliente}
          notaAtiva={notaAtiva}
          otica={oticaLigada}
          customerId={sale.customerId || null}
          chave={chaveDaNota}
        />
      )}

      {/* 10/11/2026 (tela 4): as duas notas da venda com serviço. A NFC-e
          recebe a venda inteira (os pagamentos fecham com ela) e o backend
          deixa os serviços de fora. */}
      {company?.id && !offline && duasNotas && (
        <View style={s.notas} testID="venda-duas-notas">
          {composicao.temProduto && (
            <View style={s.notaCard} testID="venda-nota-nfce">
              <View style={s.notaHead}>
                <View style={s.notaIco}><Icon name="receipt" size={15} color={Colors.violet3} /></View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={s.notaT}>Cupom fiscal (NFC-e) — produtos</Text>
                  <Text style={s.notaSub} numberOfLines={2}>{nomes(itensProduto)} · {fmt(somar(itensProduto))}</Text>
                </View>
              </View>
              <NotaDeProdutosDaVenda
                companyId={company.id}
                saleId={sale.id}
                saleNumber={hasSaleNumber ? sale.saleNumber! : null}
                items={nfceItems}
                total={sale.total}
                customerName={sale.customerName}
                customerCpf={sale.cpfNaNota}
                customerPhone={sale.customerPhone}
                paymentMethod={sale.payment}
                payments={pagamentosDaNota}
                saleDiscount={hasDiscount ? desconto : undefined}
                autoEmit={autoEmit}
                documentoDoCliente={documentoDoCliente}
                notaAtiva={notaAtiva}
                otica={oticaLigada}
                customerId={sale.customerId || null}
                chave={chaveDaNota}
              />
            </View>
          )}
          <NfseVendaCard
            companyId={company.id}
            saleId={sale.id}
            servicos={nomes(itensServico)}
            totalServicos={somar(itensServico)}
            tomador={sale.tomador || null}
            customerPhone={sale.customerPhone}
            nomeDaLoja={nomeDaLoja}
            automatica={modoNfse === "automatica"}
          />
          <AjudaFiscal />
        </View>
      )}
    </>
  );
  const blocoSemInternet = (
    <>
      {offline && (
        <View style={s.notaCard} testID="venda-offline">
          <View style={s.notaHead}>
            <View style={s.notaIco}><Icon name="cloud-offline" size={15} color="#f0bf9a" /></View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={s.notaT}>Venda guardada no computador</Text>
              <Text style={s.notaSub} numberOfLines={3}>Sem internet agora. A venda sobe sozinha quando a conexão voltar. Cupom e nota fiscal desta venda ainda não saem do computador.</Text>
            </View>
          </View>
        </View>
      )}
    </>
  );
  const blocoNotaContinua = (
    <>
      {company?.id && notaEnviando && (
        <Text style={s.notaContinua} testID="venda-nota-continua">{TF.notaContinua}</Text>
      )}
    </>
  );
  const blocoServicos = (
    <>
      {/* 31/08/2026 (OS): fecha o ciclo da OS na tela de sucesso — lista
          as OS PRONTAS do cliente e entrega vinculando esta venda. Nao
          renderiza nada sem toggle/cliente/OS pronta. */}
      {company?.id && !offline && !soDeVale && (
        <OsActions companyId={company.id} saleId={sale.id} customerId={sale.customerId} />
      )}

      {/* Garantia de produto (extensão da OS): emite o que foi escolhido
          no PDV e oferece imprimir. Silencioso sem rascunho. */}
      {company?.id && !offline && !sale.daCondicional && (
        <WarrantySaleActions companyId={company.id} saleId={sale.id} saleKeys={(sale.items || []).map((i: any) => i.productId)} />
      )}
    </>
  );
  const blocoPapel = (
    <>
      {caixinha.mostra && (
        <View style={s.papel} testID="venda-papel-entrega">
          <Pressable
            onPress={() => setComPapel((v) => !v)}
            style={s.papelLinha}
            testID="venda-papel-caixinha"
            accessibilityRole="checkbox"
            accessibilityState={{ checked: comPapel }}
            accessibilityLabel="Imprimir papel de entrega"
          >
            <View style={[s.caixa, comPapel && s.caixaOn]}>
              {comPapel && <Icon name="check" size={13} color="#fff" />}
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={s.papelTitulo}>Imprimir papel de entrega</Text>
              {!estreito && <Text style={s.papelSub}>Nome, telefone, endereço e itens, para colar no pacote.</Text>}
            </View>
          </Pressable>
          <View style={s.seg}>
            {(["bobina", "a4"] as const).map((f) => (
              <Pressable
                key={f}
                onPress={() => escolherFormato(f)}
                style={[s.segItem, formatoDoPapel === f && s.segOn]}
                testID={`venda-papel-${f}`}
                accessibilityRole="radio"
                accessibilityState={{ selected: formatoDoPapel === f }}
              >
                <Text style={[s.segTxt, formatoDoPapel === f && s.segTxtOn]}>{f === "a4" ? "A4" : "Bobina"}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      )}
    </>
  );
  const blocoCliente = (
    <>
      {cartaoFidelidade ? <View style={{ width: "100%", marginTop: 8 }}>{cartaoFidelidade}</View> : null}

      {/* 30/12/2026 (4B): só com settings.comprovante; desligado, não desenha nada. */}
      <MandarComprovante companyId={company?.id} loja={nomeDaLojaDe(company)} venda={sale} settings={pdvSettings} onNovaVenda={onNewSale} />
    </>
  );
  const blocoDepois = (
    <>
      {!offline && <GuardarDepoisDaVenda companyId={company?.id} saleId={sale.id} itens={sale.items} />}
      {/* ap-24 (12/12/2026): só no app para PC, sem impressora de cupom escolhida neste computador. */}
      <AvisoDaImpressoraDoCupom imprimeSozinho={Platform.OS === "web" && imprimeNesteAparelho(pdvSettings as any, company?.id)} />
      <ConviteDaVolta venda={{ saleNumber: sale.saleNumber, offline }} />
    </>
  );

  const recadoDoBipe = itensEsperando && itensEsperando > 0 ? TF.esperando(itensEsperando) : pelaCamera ? TF.proximaEtiqueta : null;
  const contagem = temSemCadastro ? pluralize(totalProdutos, "item", "itens") : pluralize(totalProdutos, "produto");

  if (placa) {
    const linhas: LinhaDaConta[] = [];
    if (hasCoupon) linhas.push({ rotulo: "Cupom " + sale.couponCode, valor: "-" + fmt(cupom), testID: "venda-cupom", bom: true });
    if (hasDiscount || frete > 0) linhas.push({ rotulo: "Subtotal", valor: fmt(subtotalProdutos), testID: "venda-subtotal", riscado: hasDiscount });
    if (manual > 0) linhas.push({ rotulo: "Desconto", valor: "-" + fmt(manual), testID: "venda-desconto", bom: true });
    if (frete > 0) linhas.push({ rotulo: "Frete", valor: fmt(frete), testID: "venda-frete" });
    if (vendidos.length > 0 && !soDeVale) linhas.push({ rotulo: NOME_DO_VALE, valor: fmt(valorDosVales), testID: "venda-vale-vendido" });
    if (caixinha.mostra) linhas.push({ rotulo: "Entrega", valor: resumoDoEndereco(enderecoDaEntrega), testID: "venda-entrega" });
    if (duasNotas && sale.tomador) linhas.push({ rotulo: rotuloDoDoc(sale.tomador.doc), valor: mascararDoc(sale.tomador.doc), testID: "venda-doc-tomador" });
    else if (sale.cpfNaNota) linhas.push({ rotulo: "CPF na nota", valor: sale.cpfNaNota });
    if (sale.employeeName) linhas.push({ rotulo: "Quem vendeu", valor: sale.employeeName });
    return (
      <Placa
        numero={{ rotulo: saleIdLabel, valor: saleIdValue, temNumero: hasSaleNumber, copiar: handleCopyId }}
        total={fmt(sale.totalPago ?? sale.total)}
        selos={[
          ...(hasSplit
            ? payments!.map((p) => ({ tom: "bom" as const, texto: paymentLabel(p.method) + " " + fmt(p.value) }))
            : [{ tom: "bom" as const, texto: paymentLabel(sale.payment), label: "Pagamento: " + paymentLabel(sale.payment) }]),
          ...(soDeVale ? [] : [{ tom: "neutro" as const, texto: contagem, testID: "venda-produtos" }]),
          ...(sale.customerName ? [{ tom: "neutro" as const, texto: sale.customerName, label: "Cliente: " + sale.customerName }] : []),
        ]}
        linhas={linhas}
        antes={<>{blocoSemInternet}{blocoVale}{blocoPapel}</>}
        nota={blocoNota}
        imprimir={offline ? null : { texto: imprimirPapel ? "Imprimir cupom e entrega" : "Imprimir cupom", fazer: handlePrint, largo: imprimirPapel }}
        depois={<>{blocoNotaContinua}{blocoMarco}{blocoMatcon}{blocoServicos}{blocoCliente}{blocoDepois}</>}
        recado={recadoDoBipe || TEXTOS_DO_CAIXA_NOVO.podeBipar}
        onNovaVenda={onNewSale}
      />
    );
  }

  return (
    <View style={s.container}>
      <View style={s.card} onLayout={(e) => setEstreito(e.nativeEvent.layout.width < 400)}>
        <View style={s.checkCircle}><Icon name="check" size={32} color={Colors.green} /></View>
        <Text style={s.title}>Venda registrada!</Text>
        <Pressable onPress={handleCopyId} style={s.saleIdBox}>
          <Text style={s.saleIdLabel}>{saleIdLabel}</Text>
          <Text style={s.saleId}>{saleIdValue}</Text>
        </Pressable>

        {hasCoupon && (
          <View style={s.couponRow}>
            <View style={s.couponBadge}>
              <Text style={s.couponBadgeText}>{sale.couponCode}</Text>
            </View>
            <Text testID="venda-cupom" style={s.couponDiscount}>-{fmt(cupom)}</Text>
          </View>
        )}

        {(hasDiscount || frete > 0) && (
          <View style={s.row}>
            <Text style={s.label}>Subtotal</Text>
            <Text testID="venda-subtotal" style={hasDiscount ? s.metaStrike : s.meta}>{fmt(subtotalProdutos)}</Text>
          </View>
        )}
        {manual > 0 && (
          <View style={s.row}>
            <Text style={s.label}>Desconto</Text>
            <Text testID="venda-desconto" style={s.meta}>-{fmt(manual)}</Text>
          </View>
        )}
        {frete > 0 && (
          <View style={s.row}>
            <Text style={s.label}>Frete</Text>
            <Text testID="venda-frete" style={s.meta}>{fmt(frete)}</Text>
          </View>
        )}
        {vendidos.length > 0 && !soDeVale && (
          <View style={s.row}>
            <Text style={s.label}>{NOME_DO_VALE}</Text>
            <Text testID="venda-vale-vendido" style={s.meta}>{fmt(valorDosVales)}</Text>
          </View>
        )}
        <View style={s.row}>
          <Text style={s.label}>Total</Text>
          <Text testID="venda-total" style={s.value}>{fmt(sale.totalPago ?? sale.total)}</Text>
        </View>
        {hasSplit ? (
          <View style={s.splitBox}>
            <Text style={s.splitTitle}>Pagamentos ({payments!.length})</Text>
            {payments!.map((p, i) => (
              <View key={i} style={s.splitLine}>
                <Text style={s.splitMethod}>{paymentLabel(p.method)}</Text>
                <Text style={s.splitValue}>{fmt(p.value)}</Text>
              </View>
            ))}
          </View>
        ) : (
          <View style={s.row}>
            <Text style={s.label}>Pagamento</Text>
            <Text style={s.meta}>{paymentLabel(sale.payment)}</Text>
          </View>
        )}
        {!soDeVale && (
        <View style={s.row}>
          <Text style={s.label}>Itens</Text>
          <Text testID="venda-produtos" style={s.meta}>{contagem}</Text>
        </View>
        )}
        {sale.customerName && (
          <View style={s.row}>
            <Text style={s.label}>Cliente</Text>
            <Text style={s.meta}>{sale.customerName}</Text>
          </View>
        )}
        {caixinha.mostra && (
          <View style={s.row}>
            <Text style={s.label}>Entrega</Text>
            <Text testID="venda-entrega" style={[s.meta, s.metaDireita]} numberOfLines={2}>{resumoDoEndereco(enderecoDaEntrega)}</Text>
          </View>
        )}
        {duasNotas && sale.tomador ? (
          <View style={s.row}>
            <Text style={s.label}>{rotuloDoDoc(sale.tomador.doc)}</Text>
            <Text testID="venda-doc-tomador" style={s.meta}>{mascararDoc(sale.tomador.doc)}</Text>
          </View>
        ) : sale.cpfNaNota ? (
          <View style={s.row}>
            <Text style={s.label}>CPF na nota</Text>
            <Text style={s.meta}>{sale.cpfNaNota}</Text>
          </View>
        ) : null}
        {sale.employeeName && (
          <View style={s.row}>
            <Text style={s.label}>Quem vendeu</Text>
            <Text style={s.meta}>{sale.employeeName}</Text>
          </View>
        )}

        {blocoMatcon}

        {blocoMarco}

        <View style={s.divider} />

        {blocoVale}

        {blocoNota}

        {blocoSemInternet}

        {blocoNotaContinua}

        {blocoServicos}

        {blocoPapel}

        {blocoCliente}
        <View style={[s.actions, { marginTop: 14 }, imprimirPapel && estreito && s.actionsCol]}>
          {!offline && (
          <Pressable onPress={handlePrint} style={[s.secondaryBtn, imprimirPapel && estreito && s.btnCheio]} testID="venda-imprimir">
            <Text style={s.secondaryText}>{imprimirPapel ? "Imprimir cupom e entrega" : "Imprimir cupom"}</Text>
            {/* 17/11/2026 (p-155): Ctrl+P (⌘P no Mac). */}
            <EtiquetaDeTecla acao="imprimir" />
          </Pressable>
          )}
          <Pressable onPress={onNewSale} style={[s.primaryBtn, imprimirPapel && estreito && s.btnCheio]}>
            <Text style={s.primaryText}>{TF.novaVenda}</Text>
            <EtiquetaDeTecla acao="novaVenda" inv />
          </Pressable>
        </View>
        {blocoDepois}
        {/* 17/11/2026 (p-147): bipar aqui começa a venda nova com o item. */}
        <View style={s.bipe} testID="venda-pode-bipar">
          <View style={s.bipePonto} />
          <Text style={s.bipeTxt}>{recadoDoBipe || TF.podeBipar}</Text>
        </View>
      </View>
    </View>
  );
});

const s = StyleSheet.create({
  container: { flex: 1, justifyContent: "center", alignItems: "center", padding: 20 },
  card: { backgroundColor: Colors.bg3, borderRadius: 20, padding: 32, alignItems: "center", borderWidth: 1, borderColor: Colors.border, maxWidth: 460, width: "100%" },
  checkCircle: { width: 64, height: 64, borderRadius: 32, backgroundColor: Colors.greenD, alignItems: "center", justifyContent: "center", marginBottom: 16, borderWidth: 2, borderColor: Colors.green },
  title: { fontSize: 20, color: Colors.ink, fontWeight: "700", marginBottom: 4 },
  saleIdBox: { alignItems: "center", gap: 2, marginBottom: 20, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, backgroundColor: Colors.bg4 },
  saleIdLabel: { fontSize: 10, color: Colors.ink3, fontWeight: "700", textTransform: "uppercase", letterSpacing: 0.5 },
  saleId: { fontSize: 14, color: Colors.ink, fontWeight: "700", letterSpacing: 1 },
  row: { flexDirection: "row", justifyContent: "space-between", width: "100%", paddingVertical: 8 },
  label: { fontSize: 13, color: Colors.ink3 },
  value: { fontSize: 18, color: Colors.green, fontWeight: "800" },
  meta: { fontSize: 13, color: Colors.ink, fontWeight: "600" },
  metaStrike: { fontSize: 13, color: Colors.ink3, fontWeight: "500", textDecorationLine: "line-through" },
  couponRow: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: Colors.greenD, borderRadius: 10, padding: 10, width: "100%", marginBottom: 8, borderWidth: 1, borderColor: Colors.green + "33" },
  couponBadge: { backgroundColor: Colors.green + "22", borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 },
  couponBadgeText: { fontSize: 11, color: Colors.green, fontWeight: "800", letterSpacing: 1 },
  couponDiscount: { fontSize: 14, color: Colors.green, fontWeight: "700", flex: 1, textAlign: "right" },
  matconBox: { width: "100%", gap: 6, marginTop: 8 },
  matconLinha: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: Colors.violetD, borderRadius: 10, borderWidth: 1, borderColor: Colors.border2, paddingHorizontal: 12, paddingVertical: 9 },
  matconTexto: { flex: 1, fontSize: 13, color: Colors.ink, fontWeight: "600", lineHeight: 18 },
  divider: { height: 1, backgroundColor: Colors.border, width: "100%", marginVertical: 16 },
  actions: { flexDirection: "row", gap: 10, width: "100%" },
  secondaryBtn: { flex: 1, backgroundColor: Colors.bg4, borderRadius: 12, paddingVertical: 13, alignItems: "center", borderWidth: 1, borderColor: Colors.border, flexDirection: "row", justifyContent: "center", gap: 8, flexWrap: "wrap" },
  secondaryText: { fontSize: 13, color: Colors.ink, fontWeight: "700" },
  primaryBtn: { flex: 1, backgroundColor: Colors.violet, borderRadius: 12, paddingVertical: 13, alignItems: "center", flexDirection: "row", justifyContent: "center", gap: 8 },
  primaryText: { fontSize: 14, color: "#fff", fontWeight: "700" },
  splitBox: { width: "100%", paddingVertical: 8, gap: 4 },
  splitTitle: { fontSize: 11, color: Colors.ink3, fontWeight: "700", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 4 },
  splitLine: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 2 },
  splitMethod: { fontSize: 12, color: Colors.ink2, fontWeight: "600" },
  splitValue: { fontSize: 12, color: Colors.ink, fontWeight: "700" },
  // 10/11/2026 (NFS-e automática, tela 4): as duas notas.
  notas: { width: "100%", gap: 10 },
  notaCard: { width: "100%", gap: 10, padding: 12, borderRadius: 12, backgroundColor: Colors.bg4, borderWidth: 1, borderColor: Colors.border },
  notaHead: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  notaIco: { width: 30, height: 30, borderRadius: 8, backgroundColor: Colors.violetD, alignItems: "center", justifyContent: "center" },
  notaT: { fontSize: 13, color: Colors.ink, fontWeight: "800" },
  notaSub: { fontSize: 11, color: Colors.ink3, marginTop: 2 },
  // 09/11/2026: papel de entrega (mockup "Entrega no Caixa", F).
  metaDireita: { flex: 1, textAlign: "right", marginLeft: 12 },
  papel: { width: "100%", marginTop: 14, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: Colors.border2, backgroundColor: Colors.bg2, gap: 10 },
  papelLinha: { flexDirection: "row", alignItems: "flex-start", gap: 10, minHeight: 32, width: "100%" },
  caixa: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: Colors.violet, alignItems: "center", justifyContent: "center", marginTop: 1 },
  caixaOn: { backgroundColor: Colors.violet },
  papelTitulo: { fontSize: 14, color: Colors.ink, fontWeight: "700" },
  papelSub: { fontSize: 12, color: Colors.ink3, marginTop: 2 },
  seg: { flexDirection: "row", alignSelf: "flex-start", borderWidth: 1, borderColor: Colors.border2, borderRadius: 9, overflow: "hidden", marginLeft: 32 },
  segItem: { paddingHorizontal: 14, paddingVertical: 8, minHeight: 36, justifyContent: "center" },
  segOn: { backgroundColor: Colors.violet },
  segTxt: { fontSize: 12, color: Colors.ink2, fontWeight: "700" },
  segTxtOn: { color: "#fff" },
  actionsCol: { flexDirection: "column" },
  // 17/11/2026 (p-147)
  notaContinua: { width: "100%", fontSize: 12, color: Colors.ink2, marginTop: 6, lineHeight: 17 },
  bipe: { flexDirection: "row", alignItems: "center", gap: 8, width: "100%", marginTop: 12 },
  bipePonto: { width: 6, height: 6, borderRadius: 3, backgroundColor: Colors.green },
  bipeTxt: { flex: 1, fontSize: 12.5, color: Colors.ink2, lineHeight: 17 },
  btnCheio: { flex: 0, width: "100%" },
});

export default SaleComplete;
