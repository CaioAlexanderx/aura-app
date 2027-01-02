// ============================================================
// AURA. -- Caixa (PDV) — orquestrador de layout
//
// Toda a lógica de estado e handlers vive em hooks/usePdvState.
// Todos os modais estão em components/screens/pdv/PdvModals.
// Este arquivo é responsável apenas pela camada de layout/JSX.
//
// 14/05/2026: decomposição + CreditInstallmentModal + ActCrediario.
//
// 17/05/2026 (Davi 13/14"): actBar com `repeat(${actCols}, 1fr)` forçava
// 5/6 colunas em qualquer largura — em 1366×768 @125% scale isso dava
// ~117px/card e truncava todos os labels (L. V.S. C.V em vez de "Scanner",
// "Vendedora", "Cliente"). Agora usa `auto-fit, minmax(140px, 1fr)`:
// cards quebram em 2/3 linhas automaticamente conforme a largura,
// mantendo labels legíveis sempre.
//
// 17/06/2026 (Davi — "Finalizar" cortado em todos os monitores): o painel
// do carrinho e o catálogo usavam height/maxHeight: 100vh, mas no layout
// (app/(tabs)/_layout.tsx) o conteúdo fica ABAIXO da topbar do sininho
// (~46px = 10px padding + 36px do sino). Então 100vh transbordava por baixo
// exatamente a altura da topbar e cortava o rodapé do carrinho em qualquer
// monitor. FIX: a área do PDV usa a altura REAL disponível
// (calc(100vh - TOPBAR_H)) num único lugar (s.main no web) e os filhos
// (catálogo + carrinho) usam height/maxHeight: 100%.
// O carrinho desktop recebe `fill` (corpo rola + checkout ancora no fundo);
// o mobile NÃO recebe fill → altura natural, a página rola (sem vazio).
//
// 16/09/2026 (Fase 0 · I0.3) — a grade só começava na metade da tela:
//   · O MerchantBanner era um painel roxo de 200px (+18 de margem) que só
//     segurava a logo do lojista. Saiu. A logo agora abre o cabeçalho, em
//     48px ao lado do título, e reaparece grande (120px) no carrinho vazio —
//     em evidência, sem custar altura da grade.
//   · O estado do leitor saiu do card de 52px da barra de ações (onde
//     truncava em "Escutando · pode b…") e virou chip na linha da busca.
//   · A barra de ações virou botões de TEXTO de 40px com largura natural.
//   Alturas acima da grade, catálogo desktop (viewport 1920×911 → 865 úteis):
//     antes  28 + 70 (topo) + 218 (painel roxo) + 70 (ações) + 42 (categorias)
//            = 428px, 47% da altura útil — fora do primeiro terço (288px).
//     agora  24 + 70 (topo) + 56 (busca) + 52 (ações) + 42 (categorias)
//            = 244px, 28% — dentro do primeiro terço.
//   Mobile 390×780 (669 úteis, fora topbar do sino e barra de abas):
//     antes 610px até a grade (entrava meio par de produtos);
//     agora 272px, e os cards `dense` deixam dois pares inteiros na dobra.
// ============================================================
import { nomeDaLojaDe } from "@/utils/nomeDaLoja";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  View, Text, ScrollView, StyleSheet, Pressable, Platform,
} from "react-native";
import { router, useLocalSearchParams } from "expo-router";

import { Colors } from "@/constants/colors";
import { RequireCompanyScope } from "@/components/RequireCompanyScope";
import { Pagination } from "@/components/Pagination";
import { EmptyState } from "@/components/EmptyState";

import { SaleComplete, type SaleCompleteHandle } from "@/components/screens/pdv/SaleComplete";
import { CaixaBackdrop } from "@/components/screens/pdv/CaixaBackdrop";
import { CaixaDesignStyle, IS_WEB } from "@/components/screens/pdv/types";
import { SearchBox, type CampoDaBusca, type SearchBoxHandle } from "@/components/screens/pdv/SearchBox";
import { MerchantLogo } from "@/components/screens/pdv/MerchantLogo";
import { ScannerStatusChip } from "@/components/screens/pdv/ScannerStatusChip";
import {
  ActBarcode, ActPerson, ActUmaMao, ActCoupon, ActTroca, ActVale, ActMais,
  type AlternarHandle, type MaisHandle,
} from "@/components/screens/pdv/ActionToolbar";
import { CategoryChips } from "@/components/screens/pdv/CategoryChips";
import { ProductGrid, type GridProduct } from "@/components/screens/pdv/ProductGrid";
import { CartPanel } from "@/components/screens/pdv/CartPanel";
import { CreditoDaClienteBox } from "@/components/screens/pdv/CreditoDaClienteBox";
import { ValePresenteBox } from "@/components/screens/pdv/ValePresenteBox";
import { OculosDoClienteBox } from "@/components/screens/pdv/OculosDoClienteBox";
import { CarrosDoClienteBox } from "@/components/screens/pdv/CarrosDoClienteBox";
import { osDeVeiculoLigada } from "@/utils/frenteMecanica";
import { TEXTOS_DA_ORDEM_NO_CAIXA } from "@/hooks/useOrdemNoCaixa";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { WebPortal } from "@/components/WebPortal";
// 18/12/2026 (Perfumaria, fase 4): "Do que o cliente gosta" e os chips de família.
import { GostoDoClienteBox } from "@/components/screens/pdv/GostoDoClienteBox";
// 18/12/2026 (Perfumaria, fase 5): "Parecido com" / "Pode gostar" e "Combina com a compra".
import { PodeGostarBox } from "@/components/screens/pdv/PodeGostarBox";
import { WarrantyBox } from "@/components/screens/pdv/WarrantyBox";
import { usePdvSettings } from "@/hooks/usePdvSettings";
import { useFidelidadeNaLoja } from "@/hooks/useFidelidade";
import { CartaoNoCaixa } from "@/components/fidelidade/CartaoNoCaixa";
import { CaixaButton, fmtSince } from "@/components/screens/pdv/CaixaButton";
import { PdvModals } from "@/components/screens/pdv/PdvModals";
import { NovaCondicionalModal } from "@/components/screens/vendas/condicionais/nova/NovaCondicionalModal";
import { CondicionalGuardadaAviso } from "@/components/screens/pdv/CondicionalGuardadaAviso";
import { IndicadoPorChip, IndicadoPorPontos } from "@/components/matcon/IndicadoPorChip";

import { FaixaDaManha } from "@/components/volta/FaixaDaManha";
// 31/12/2026 (Quero essa): a peça que alguém separou pelo link da arte.
import { CartaoDaReserva } from "@/components/reservas/CartaoDaReserva";
// 30/12/2026: vender só com o valor (settings.venda_sem_cadastro; desligada, nada muda aqui).
import { BotaoVenderSemCadastro, CaixaSemProdutos, LinhaSemCadastro } from "@/components/screens/pdv/VenderSemCadastro";
// 31/12/2026: o Caixa de uma mão, só no celular. A venda é a mesma.
import { CaixaDeUmaMao } from "@/components/screens/pdv/uma-mao/CaixaDeUmaMao";
import { cameraDoCaixaDisponivel } from "@/components/screens/pdv/CameraDoCaixa";
import { useCaixaDeUmaMao } from "@/hooks/useCaixaDeUmaMao";
import { useFrenteDeModa } from "@/hooks/useFrenteDeModa";
// 31/12/2026: a organização nova do Caixa no computador (utils/caixaNovo.ts). A venda é a mesma.
import { CaixaNovo } from "@/components/screens/pdv/novo/CaixaNovo";
import { Produtos } from "@/components/screens/pdv/novo/Produtos";
import { FaixaNaVenda, ReservaEmLinha, VendaRecuperada } from "@/components/screens/pdv/novo/pecas";
import { SomeComOPrimeiroItem, visualDaVendaAnterior } from "@/components/screens/pdv/novo/VendaAnterior";
import { useAvisosDaTelaNova } from "@/components/screens/pdv/novo/avisosDoApp";
import { useVendaSemInternet } from "@/hooks/useVendaSemInternet";
import { peca } from "@/components/screens/pdv/novo/visual";
import { useCaixaRecolheOMenu } from "@/hooks/useMenuDoCaixa";
import { ehCelularNoCaixa, haDias, medidasDoCaixaNovo } from "@/utils/caixaNovo";
import type { AjustesHandle } from "@/components/screens/pdv/novo/AjustesDaVenda";
import { useCaixaNovo } from "@/hooks/useCaixaNovo";
import { TEXTOS_DO_CAIXA_NOVO } from "@/utils/caixaNovo";
import { Pilula } from "@/components/screens/vendas/vendasVidro";
import { usePdvState } from "@/hooks/usePdvState";
import { useAtalhosDoCaixa, dialogoAbertoNaTela } from "@/hooks/useAtalhosDoCaixa";
import {
  criarDoisToques, focoEmCampo, PAGAMENTO_DO_ATALHO,
  moverEscolha, escolhaValida, itemQueEntrou, mudancaDaQuantidade,
} from "@/utils/atalhosDoCaixa";
import { useTemTeclado } from "@/hooks/useTemTeclado";
// 31/12/2026: a quantidade antes do produto e o cursor sempre na busca (só com teclado).
import { useCursorNaBusca, pedirCursorNaBusca } from "@/hooks/useCursorNaBusca";
import { conferirDoItem, escreverNumero, TEXTOS_DA_QUANTIDADE as TQ } from "@/utils/quantidadeNaBusca";
import { RotuloDoCampo, PreviaDoCampo } from "@/components/screens/pdv/CampoDoProximo";
import { usaCampoDecimal, usaPecasNoMilheiro, milheiroParaUnidades } from "@/components/screens/pdv/matconQty";
import { ehTaxaOuCouvert } from "@/utils/comanda";
import { querAbrirTroca } from "@/utils/devolucaoOuTroca";
import { productMinCardFor } from "@/hooks/useViewport";
import type { Product } from "@/components/screens/estoque/types";
import { useAuthStore } from "@/stores/auth";
import { itensComAro } from "@/utils/aroNaTela";
import { AvisoAssine } from "@/components/screens/pdv/AvisoAssine";
import { NovaVendedoraModal } from "@/components/screens/pdv/NovaVendedoraModal";
import { EntregaModal } from "@/components/screens/pdv/EntregaModal";
import { AvisoVendaRecuperada } from "@/components/screens/pdv/AvisoVendaRecuperada";
// C12: faixa "Cobrando a condicional" (só com a trava e ?condicional= na URL).
import { FaixaDaCondicional } from "@/components/screens/pdv/FaixaDaCondicional";
import { FaixaDaVendaNoLugar, PerguntaDaVendaComecada, VendaLancadaNoLugar } from "@/components/screens/pdv/FaixaDaVendaNoLugar";
import { rotaDoHistorico } from "@/components/historico-produto/links";
// 04/11/2026: convite para ligar os avisos no celular (uma vez por aparelho).
import { ConviteDeAvisos } from "@/components/ConviteDeAvisos";
// 17/11/2026 (p-155): botão "Atalhos", dica da busca e a legenda.
import { PassoReceber } from "@/components/screens/pdv/PassoReceber";
import { BarraDeTeclas, type MomentoDaBarra } from "@/components/screens/pdv/BarraDeTeclas";
import { rajadaCurtaEhCodigo } from "@/utils/receberNoCaixa";
import { BotaoDosAtalhos, DicaDaBusca, LegendaDosAtalhos } from "@/components/screens/pdv/LegendaDosAtalhos";
// 17/11/2026 (p-147): a faixa da venda anterior.
import { FaixaDaVendaAnterior, imprimirCupomDaFaixa } from "@/components/screens/pdv/FaixaDaVendaAnterior";
import { useVendaAnterior, guardarSeANotaEspera, guardarVendaAnterior, aoRegistrarVenda, notaPrende } from "@/stores/vendaAnterior";
import { faixasVisiveis, rotuloDaVenda, totalDaFaixa } from "@/utils/faixaDaVendaAnterior";
import { semAssinatura, avisoDeAtraso, estadoDaLoja, temCaixaVivo } from "@/utils/muroDeAssinatura";
// 14/12/2026 (ap-33): só no app para PC — operador por PIN e a licença offline.
import { OperadorDoCaixa, useEscolhaComPin } from "@/components/desktop/OperadorDoCaixa";
// 16/12/2026 (ap-32): só no app para PC — faixa de conexão (online, sem
// internet, enviando) e o que fica desligado sem internet (cupom, troca).
import { FaixaDeConexao, useConexaoDoCaixa } from "@/components/desktop/FaixaDeConexao";
import { precisaDeInternet } from "@/lib/offline/conexaoDoCaixa";
import { toast } from "@/components/Toast";

const PAGE_SIZE = 12;

// Altura da topbar do sininho no layout desktop (app/(tabs)/_layout.tsx):
// padding 10px (top) + NotificationBell 36px = 46px. A área útil do PDV é
// a viewport menos essa barra — senão o painel do carrinho (100vh) transborda
// por baixo e corta o "Finalizar venda" (report Davi 17/06, em todo monitor).
const TOPBAR_H = 46;
const CONTENT_H = `calc(100vh - ${TOPBAR_H}px)`;

function CaixaScreenInner() {
  const st = usePdvState();
  // ap-32: sem internet (só no app para PC) troca e cupom ficam desligados.
  const conexao = useConexaoDoCaixa();
  const semInternet = precisaDeInternet(conexao);
  const semInternetRef = useRef(semInternet);
  semInternetRef.current = semInternet;
  const abrirTroca = () => {
    if (semInternetRef.current) { toast.info("Troca e devolução precisam de internet."); return; }
    st.openTroca();
  };

  // 16/09/2026: "Trocar tamanho ou produto" do Editar lançamento chega aqui
  // com ?troca=1 e já abre a Troca (caso MHT / Karina Quadros).
  const params = useLocalSearchParams<{ troca?: string }>();
  useEffect(() => {
    if (!querAbrirTroca(params.troca)) return;
    abrirTroca();
    try { router.setParams({ troca: undefined } as any); } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.troca]);

  const { company, isDemo, isNegocioPlus, clientesEnabled, vp, wide } = st;

  // 11/10/2026: Caixa vivo sem assinatura — o aviso no topo é o único lugar da
  // tela que fala de assinar (ver utils/muroDeAssinatura).
  // 24/10/2026 (tq-86): em atraso a mesma faixa avisa a data da pausa
  // (antes do dia 7, sem bloquear nada) e, com as telas pausadas, até quando
  // o Caixa vende. Datas do objeto da empresa do /auth/me.
  const auth = useAuthStore();
  const estadoDoMuro = { ...estadoDaLoja(auth), isKarateFederation: false, isKarateDojoVertical: false };
  const atraso = avisoDeAtraso(estadoDoMuro);
  const mostrarAvisoAssine = semAssinatura(estadoDoMuro) || !!atraso;
  const { caixaEnabled, sessaoAtiva, isAberto, caixaLoading, invalidateCaixa } = st;
  const { employees, autoEmitNfce, scannerListening, lastScannedCode } = st;
  const { query, setQuery, cat, setCat, showOutOfStock, setShowOutOfStock } = st;
  const { categories, outOfStockCount, paginated, page, totalPages, filteredTotal, goTo, qtyById } = st;
  const { selectedCustomerId, selectedCustomerName, crediarioEnabled } = st;
  const { couponApplied, setCouponApplied, clearCoupon } = st;
  const { activeSellerValue, activeCustomerValue, customerOptions, customerRecentCount, pickCustomerWithPhone } = st;
  const { sellerPickerRef, customerPickerRef } = st;
  const { handleScan, handleSearchSubmit, handleAddProduct, handleVariantSelected, handleValidateCoupon } = st;
  const { selectEmployee, setSellerName } = st;
  const { cartProps, cartHeadRef, orderLabel } = st;
  // ap-33 (16/12/2026): no PC, escolher na lista uma vendedora com PIN pede o
  // PIN dela (o mesmo teclado do operador). Tirar a vendedora segue livre.
  const escolhaComPin = useEscolhaComPin();
  // ap-33: no app para PC, quem entrou por PIN é a vendedora de cada venda
  // nova (o componente não desenha nada fora do PC).
  const operadorDoCaixa = (
    <>
    <OperadorDoCaixa
      vendedoraDaVenda={st.selectedEmployeeId ?? null}
      carrinhoVazio={st.nadaNaVenda}
      aoTrocar={(op) => { selectEmployee(op.id, op.nome); setSellerName(op.nome); }}
      aoSair={(op) => {
        // Saiu do Caixa: a venda em aberto deixa de ir no nome dela.
        if (st.selectedEmployeeId === op.id) { selectEmployee(null, null); setSellerName(""); }
      }}
    />
    {escolhaComPin.teclado}
    </>
  );
  // 22/09/2026 (Matcon M3): chip "Indicado por" — st.referral vem de
  // useMatconReferral (busca/seleção do profissional); referral.active já
  // é matcon_enabled && matcon_club_enabled (única leitura do toggle, em
  // usePdvState). totalFinal é o total ATUAL do carrinho (subtotal −
  // descontos), o mesmo número que o CartPanel mostra em "Total".
  const { referral, totalFinal } = st;
  // 29/12/2026: em Joias o carrinho mostra "Aro 18". Só o que se lê aqui: a
  // venda (e a nota) segue com o nome do item como sempre.
  const frenteDaLoja = (auth.company as any)?.segment ?? null;
  const linhasDoCarrinho = {
    items: itensComAro(frenteDaLoja, cartProps.items),
    proximaVenda: cartProps.proximaVenda && itensComAro(frenteDaLoja, cartProps.proximaVenda),
  };

  // 16/06/2026: grid de produtos fluido + crediário só como modalidade de
  // pagamento (card removido da toolbar). Gateamos o chip por crediarioEnabled.
  const productMinCard = productMinCardFor(vp);
  // As políticas do Caixa (Configurações) viram ponto âmbar no botão: o
  // usePdvState só cria o `requiredHint` quando o campo é exigido E está
  // vazio — que é exatamente quando o ponto deve aparecer.
  const precisaCliente   = st.requiredHints.some(h => h.label === "Cliente obrigatório");
  const precisaVendedora = st.requiredHints.some(h => h.label === "Vendedora obrigatória");
  // Garantia de produto: caixa acima das modalidades, só com a OS ligada.
  const { settings: pdvSettingsGarantia } = usePdvSettings();
  const { loja: lojaDoCartao } = useFidelidadeNaLoja();
  const warrantySlot = pdvSettingsGarantia.os_enabled === true && company?.id && cartProps.items.length > 0 && !(st.condicional && st.condicional.ativa) && !(st.mudanca && st.mudanca.ativa) ? (
    <WarrantyBox
      companyId={company.id}
      items={cartProps.items.map((i: any) => ({ key: i.productId, name: i.name, qty: i.qty }))}
      customerId={st.selectedCustomerId}
      customerName={st.selectedCustomerName}
      onPickCustomer={st.clientesEnabled ? () => st.customerPickerRef.current?.open() : undefined}
    />
  ) : null;
  // 17/11/2026 (INC-2026-11-17-03): o crédito a favor da cliente escolhida,
  // nesta loja, com o jeito de abater na venda. null = sem caixa.
  const creditoDaCliente = st.credito ? <CreditoDaClienteBox credito={st.credito} disabled={st.isProcessing} onScan={cartProps.onScan} /> : null;
  // p-208 (23/11/2026): a OS de ótica no Caixa — faixa "Óculos deste
  // cliente". Só com o módulo Ótica ligado e cliente na venda; fora disso a
  // tela fica como sempre. Mora no mesmo lugar do crédito da cliente.
  const oticaNoCaixa = pdvSettingsGarantia.otica_enabled === true && !!company?.id && !!st.selectedCustomerId && !st.isDemo && !(st.condicional && st.condicional.ativa) && !(st.mudanca && st.mudanca.ativa) ? (
    <OculosDoClienteBox
      key={st.selectedCustomerId}
      companyId={company.id}
      customerId={st.selectedCustomerId}
      disabled={st.isProcessing}
      onLancarNoCarrinho={st.lancarOsNoCarrinho}
    />
  ) : null;
  // 19/12/2026 (Mecânica, fase 1): o carro pronto no Caixa, "Carros deste
  // cliente". Só na frente mecanica com a Ordem de Serviço ligada e cliente
  // na venda; outras frentes não fazem consulta nenhuma.
  const carrosNoCaixa = osDeVeiculoLigada((company as any)?.segment ?? null, pdvSettingsGarantia.os_enabled) && !!company?.id && !!st.selectedCustomerId && !st.isDemo && !(st.condicional && st.condicional.ativa) && !(st.mudanca && st.mudanca.ativa) ? (
    <CarrosDoClienteBox
      key={"carros-" + st.selectedCustomerId}
      companyId={company.id}
      customerId={st.selectedCustomerId}
      noCarrinho={st.ordensNaVenda}
      disabled={st.isProcessing}
      onLancarNoCarrinho={st.lancarOsNoCarrinho}
    />
  ) : null;
  // 18/12/2026 (Perfumaria, fase 4): do que o cliente gosta. Só na frente
  // perfumaria e com cliente na venda; tocar numa família filtra a grade.
  const gostoDoCliente = st.olfativoNoCaixa && !!company?.id && !!st.selectedCustomerId && !(st.condicional && st.condicional.ativa) ? (
    <GostoDoClienteBox
      key={"gosto-" + st.selectedCustomerId}
      companyId={company.id}
      customerId={st.selectedCustomerId}
      customerName={st.selectedCustomerName}
      disabled={st.isProcessing}
      onFiltrarFamilia={(f) => { st.setCat("all"); st.setFamilia(f); }}
    />
  ) : null;
  // 18/12/2026 (Perfumaria, fase 5): logo abaixo do gosto, com cliente na
  // venda ou perfume com ficha no carrinho. O servidor decide o plano
  // (Negócio) e a frente; com 403 a caixa some. Tocar = tocar na grade.
  const podeGostar = st.olfativoNoCaixa && !!company?.id && (!!st.selectedCustomerId || st.perfumeNoCarrinho) && !(st.condicional && st.condicional.ativa) ? (
    <PodeGostarBox
      key={"pode-gostar-" + company.id}
      companyId={company.id}
      userId={auth.user?.id ?? null}
      customerId={st.selectedCustomerId || null}
      carrinho={st.idsDoCarrinho}
      produtos={st.products as any[]}
      disabled={st.isProcessing}
      onAdd={(p) => handleAddProduct(p)}
    />
  ) : null;
  // 22/12/2026: o vale-presente lido (com o carrinho vazio também: é a consulta de saldo).
  const valePresente = st.vale && (st.vale.lidos.length > 0 || st.vale.aviso)
    ? <ValePresenteBox vale={st.vale} disabled={st.isProcessing} onScan={cartProps.onScan} />
    : null;
  // 31/12/2026: o cartão fidelidade de quem está na venda. Sem settings.fidelidade, nenhuma consulta.
  const cartaoFidelidade = lojaDoCartao && !!st.selectedCustomerId && !(st.condicional && st.condicional.ativa) && !(st.mudanca && st.mudanca.ativa) ? (
    <CartaoNoCaixa key={"cartao-" + st.selectedCustomerId} loja={lojaDoCartao} cliente={st.selectedCustomerId} nome={st.selectedCustomerName} onJanela={st.aoEntregarMimo} />
  ) : null;
  const creditoSlot = cartaoFidelidade || oticaNoCaixa || carrosNoCaixa || creditoDaCliente || gostoDoCliente || podeGostar || valePresente
    ? <>{cartaoFidelidade}{gostoDoCliente}{podeGostar}{oticaNoCaixa}{carrosNoCaixa}{creditoDaCliente}{valePresente}</>
    : null;
  const pdvPayMethods = crediarioEnabled
    ? cartProps.payMethods
    : cartProps.payMethods.filter((m: any) => m.key !== "crediario");

  // 09/11/2026 (entrega, parte 2): a tela final usa o endereço do cadastro
  // quando a venda não trouxe um (venda sem frete de cliente com endereço).
  const clienteDaUltimaVenda = st.lastSale?.customerId
    ? st.customers.find((c: any) => c.id === st.lastSale!.customerId)
    : null;
  const enderecoDoClienteDaVenda = clienteDaUltimaVenda?.hasAddress ? clienteDaUltimaVenda.endereco : null;

  // ── Atalhos do Caixa (17/11/2026, p-153; teclas novas p-154) ───────────
  // Um listener só para a tela inteira (utils/atalhosDoCaixa), montado ANTES
  // de escolher entre o Caixa e a tela de venda concluída: as teclas do mapa
  // valem nas duas (na final o F5 não recarrega mais a página). Só um layout
  // (largo ou estreito) monta por vez; o ref do que não está na tela é null.
  const buscaRef = useRef<SearchBoxHandle | null>(null);
  // 17/11/2026 (p-155): a legenda "Atalhos", ancorada na linha da busca.
  const linhaDaBuscaRef = useRef<any>(null);
  const [legendaAberta, setLegendaAberta] = useState(false);
  const codigoManualRef = useRef<AlternarHandle | null>(null);
  const cupomRef = useRef<AlternarHandle | null>(null);
  // Caixa novo: Desconto, Cupom, CPF e Frete abrem no mesmo lugar (um ref para os quatro).
  const ajustesRef = useRef<AjustesHandle | null>(null);
  const maisRef = useRef<MaisHandle | null>(null);
  const [semCadastroAberto, setSemCadastroAberto] = useState(false);
  const valeRef = useRef<AlternarHandle | null>(null);
  const telaFinalRef = useRef<SaleCompleteHandle | null>(null);
  // Quando a tela final apareceu: Enter/Esc/F9 só começam a próxima venda
  // depois de 250 ms (o Enter do troco ou o F9 segurado não pulam a tela).
  const telaFinalDesde = useRef<number | null>(null);
  const idDaTelaFinal = st.lastSale ? st.lastSale.id : null;
  useEffect(() => { telaFinalDesde.current = idDaTelaFinal ? Date.now() : null; }, [idDaTelaFinal]);
  // p-155: a legenda não volta aberta depois da tela final.
  useEffect(() => { if (idDaTelaFinal) setLegendaAberta(false); }, [idDaTelaFinal]);
  // ── Faixa da venda anterior (17/11/2026, p-147) ──────────────────────
  // A tela final saiu (Enter, Esc, F9, "Nova venda" ou o bipe do próximo
  // produto): a venda vai para a faixa no topo do catálogo. Venda nova
  // registrada: as faixas antigas saem, menos a de nota ainda sendo enviada
  // ou recusada sem ninguém ter visto (stores/vendaAnterior).
  const vendaNaTela = useRef<{ sale: NonNullable<typeof st.lastSale>; desde: number } | null>(null);
  useEffect(() => {
    const anterior = vendaNaTela.current;
    if (st.lastSale) {
      vendaNaTela.current = { sale: st.lastSale, desde: Date.now() };
      aoRegistrarVenda();
      return;
    }
    vendaNaTela.current = null;
    // ap-30: venda guardada só no PC não vira faixa (cupom e nota vêm do servidor).
    if (anterior && company?.id && !anterior.sale.offline) {
      guardarVendaAnterior({
        companyId: company.id,
        saleId: anterior.sale.id,
        rotulo: rotuloDaVenda(anterior.sale),
        total: totalDaFaixa(anterior.sale),
        vendaEm: anterior.desde,
      });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idDaTelaFinal]);
  // 22/12/2026: saiu da página com a tela final aberta ("Preencher o NCM", ou
  // o menu). A nota que ainda não saiu espera na faixa quando voltar.
  const empresaDaTela = useRef(company?.id);
  empresaDaTela.current = company?.id;
  useEffect(() => () => {
    const v = vendaNaTela.current;
    if (v && empresaDaTela.current && !v.sale.offline) {
      guardarSeANotaEspera({
        companyId: empresaDaTela.current,
        saleId: v.sale.id,
        rotulo: rotuloDaVenda(v.sale),
        total: totalDaFaixa(v.sale),
        vendaEm: v.desde,
      });
    }
  }, []);
  const todasAsFaixas = useVendaAnterior(s => s.faixas);
  // As faixas que ficam dependem da nota (lida na hora); cada faixa assina a
  // própria nota e o Caixa redesenha com o carrinho, a busca, a próxima venda.
  const faixas = faixasVisiveis(todasAsFaixas, company?.id, notaPrende);
  const faixaDaFrente = faixas[0] || null;
  // O vale-troca do cupom lê as políticas do Caixa (as mesmas da tela final).
  const configDoVale = pdvSettingsGarantia as any;
  const cd = st.condicional;
  const caixaNovo = useCaixaNovo({ largo: wide });
  const naoRegistra = useVendaSemInternet(caixaNovo.ligado, conexao);
  useAvisosDaTelaNova(caixaNovo.ligado);
  useCaixaRecolheOMenu(caixaNovo.ligado && medidasDoCaixaNovo(vp.width, 900).estreito);
  // A coluna da venda do Caixa novo é estreita: as faixas usam o arranjo de coluna.
  const emColuna = !wide || caixaNovo.ligado;
  // Até 720 px o Caixa novo é uma coluna só, com a venda na folha (novo/Folha).
  const noCelular = ehCelularNoCaixa(vp.width);
  const faixaDaCondicional = cd && cd.ativa ? (
    <FaixaDaCondicional
      estado={cd.estado}
      numero={cd.numero}
      cliente={cd.cliente}
      aviso={cd.aviso}
      onSair={cd.sair}
      onVoltar={cd.voltarACondicional}
      onTrocarDeLoja={cd.trocarDeLoja}
      onTentarDeNovo={cd.tentarDeNovo}
      compact={emColuna}
    />
  ) : null;
  // "Lançar a venda" do histórico do produto (sem ?mudanca= na URL: nada).
  const mu = st.mudanca;
  const faixaDaMudanca = mu && mu.ativa ? (
    <FaixaDaVendaNoLugar estado={mu.estado} nome={mu.nome} noCarrinho={mu.noCarrinho} aviso={mu.aviso} ocupado={st.isProcessing}
      onDesistir={mu.desistir} onTrocarDeLoja={mu.trocarDeLoja} onTentarDeNovo={mu.tentarDeNovo} />
  ) : null;
  const cartaoDaReserva = st.reserva ? (
    <CartaoDaReserva key={st.reserva.loja} loja={st.reserva.loja} celular={emColuna} noCarrinho={st.reserva.noCarrinho} ocupado={!!st.isProcessing}
      comCondicional={st.reserva.comCondicional} onVender={st.reserva.vender} onCondicional={st.reserva.abrirCondicional} onJanela={st.reserva.aoAbrirFolha}
      emLinha={caixaNovo.ligado && (!st.nadaNaVenda || (caixaEnabled && !caixaLoading && !isAberto) || !!st.semCadastro?.vazio) ? (p) => <ReservaEmLinha {...p} /> : null} />
  ) : null;
  const vendaNoLugar = st.lastSale && st.lastSale.noLugar ? st.lastSale.noLugar : null;
  const avisoNoLugar = vendaNoLugar ? (
    <VendaLancadaNoLugar texto={vendaNoLugar.texto} onVoltar={() => { st.newSale(); router.push(rotaDoHistorico({ produto: vendaNoLugar.produto }) as any); }} />
  ) : null;
  const blocoDasFaixas = faixas.length > 0 ? (
    <View testID="faixas-venda-anterior">
      {faixas.map((f, i) => (caixaNovo.ligado ? (
        <SomeComOPrimeiroItem key={f.saleId} venda={f.saleId} comItem={!st.nadaNaVenda} presa={notaPrende(f.saleId)}>
          <FaixaDaVendaAnterior faixa={f} antiga={i > 0} compact={!wide} token={auth.token} config={configDoVale} visual={visualDaVendaAnterior()} />
        </SomeComOPrimeiroItem>
      ) : (
        <FaixaDaVendaAnterior key={f.saleId} faixa={f} antiga={i > 0} compact={!wide} token={auth.token} config={configDoVale} />
      )))}
    </View>
  ) : null;

  // F8 / Alt+X: duas vezes em 2 s tiram o último item (como a lixeira).
  const doisToques = useRef(criarDoisToques(2000)).current;
  const [remocaoArmada, setRemocaoArmada] = useState<string | null>(null);
  useEffect(() => {
    if (!remocaoArmada) return;
    const t = setTimeout(() => { doisToques.desarmar(); setRemocaoArmada(null); }, 2000);
    return () => clearTimeout(t);
  }, [remocaoArmada, doisToques]);
  // 30/12/2026: o item escolhido no carrinho pelo teclado (↑ ↓; + e − do
  // numérico mudam a quantidade dele). O que acabou de entrar ou ganhou
  // quantidade fica escolhido sozinho; saiu do carrinho, vale o último.
  const temTeclado = useTemTeclado();
  const [escolhido, setEscolhido] = useState<string | null>(null);
  // 31/12/2026: ↑ com a busca vazia põe o campo para mudar a quantidade do item escolhido.
  const [mudandoItem, setMudandoItem] = useState(false);
  const [textoDoItem, setTextoDoItem] = useState("");
  const [erroDoItem, setErroDoItem] = useState<string | null>(null);
  const itensAntes = useRef(cartProps.items);
  useEffect(() => {
    const entrou = itemQueEntrou(itensAntes.current, cartProps.items);
    itensAntes.current = cartProps.items;
    if (!entrou) return;
    setEscolhido(entrou);
    // Entrou outro produto enquanto a quantidade de um item era mudada: volta ao próximo produto.
    if (mudandoItem && entrou !== escolhido) sairDoItem();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cartProps.items]);
  const idsDoCarrinho = cartProps.items.map(i => i.productId);
  const escolhidoAgora = escolhaValida(idsDoCarrinho, escolhido);
  function mudarQuantidadePeloTeclado(passo: 1 | -1) {
    const id = escolhaValida(cartProps.items.map(i => i.productId), escolhido);
    const it = id ? cartProps.items.find(i => i.productId === id) : null;
    if (!it || cartProps.isProcessing) return;
    const seDigita = usaCampoDecimal(!!st.matconEnabled, (it as any).unit) || usaPecasNoMilheiro(!!st.matconEnabled, (it as any).unit);
    const mudanca = mudancaDaQuantidade({ passo, qty: it.qty, seDigita, semQuantidade: ehTaxaOuCouvert(it.productId) });
    if (mudanca === "nada") {
      if (passo < 0 && !ehTaxaOuCouvert(it.productId)) toast.info("Para tirar o item, aperte F8 duas vezes.");
      return;
    }
    // Metro, m², kg, milheiro: o número se digita. Abre o campo dele.
    if (mudanca === "digitar" && abrirCampoDaQuantidade(it.productId)) return;
    if (passo > 0) cartProps.onInc(it.productId);
    else cartProps.onDec(it.productId);
  }
  /** O campo da quantidade da linha, com o número selecionado. false: a
   *  linha não tem campo (taxa, couvert, peça travada da condicional). */
  function abrirCampoDaQuantidade(id: string): boolean {
    const el: any = typeof document !== "undefined"
      ? Array.from(document.querySelectorAll('[data-testid^="carrinho-qty-"]')).find((n: any) => n.getAttribute("data-testid") === "carrinho-qty-" + id)
      : null;
    if (!el || typeof el.focus !== "function" || String(el.tagName || "").toLowerCase() !== "input") return false;
    el.focus();
    if (typeof el.select === "function") el.select();
    if (typeof el.scrollIntoView === "function") el.scrollIntoView({ block: "nearest" });
    return true;
  }

  // ── Mudar um item pelo campo da busca (31/12/2026) ────────────────────
  // O campo diz de quem é a quantidade; número + Enter muda, ↑ ↓ trocam de
  // item, Del duas vezes tira, Esc (ou ↓ no último) volta ao próximo produto.
  // Taxa e couvert não têm quantidade e ficam de fora.
  const idsQueMudam = cartProps.items.filter(i => !ehTaxaOuCouvert(i.productId)).map(i => i.productId);
  const itemMudando = mudandoItem && temTeclado ? cartProps.items.find(i => i.productId === escolhido && idsQueMudam.includes(i.productId)) || null : null;
  useEffect(() => { if (mudandoItem && !itemMudando) sairDoItem(); });
  function limparOItem() { setTextoDoItem(""); setErroDoItem(null); setRemocaoArmada(null); }
  function sairDoItem() { setMudandoItem(false); limparOItem(); pedirCursorNaBusca(); }
  function entrarNoItem() {
    const id = escolhaValida(idsQueMudam, escolhido);
    if (!id || cartProps.isProcessing) return;
    setEscolhido(id); limparOItem(); setMudandoItem(true); pedirCursorNaBusca();
  }
  function outroItem(passo: 1 | -1) {
    if (passo > 0 && escolhido === idsQueMudam[idsQueMudam.length - 1]) { sairDoItem(); return; }
    setEscolhido(moverEscolha(idsQueMudam, escolhido, passo)); limparOItem();
  }
  /** true = o campo ficou livre (mudou, ou não havia número). */
  function confirmarItem(texto: string): boolean {
    if (!itemMudando || !texto.trim() || cartProps.isProcessing) { sairDoItem(); return true; }
    const c = conferirDoItem(texto, itemMudando, !!st.matconEnabled);
    if (!c.ok) { setErroDoItem(c.erro); return false; }
    if (c.qty !== itemMudando.qty) cartProps.onSetQty(itemMudando.productId, c.qty);
    sairDoItem();
    return true;
  }
  function tirarItem() {
    if (!itemMudando || cartProps.isProcessing) return;
    if (remocaoArmada !== itemMudando.productId) { setErroDoItem(null); setRemocaoArmada(itemMudando.productId); return; }
    cartProps.onRemove(itemMudando.productId);
    sairDoItem();
  }
  const numeroDoItem = (qty: number, unit?: string | null) => escreverNumero(usaPecasNoMilheiro(!!st.matconEnabled, unit) ? milheiroParaUnidades(qty) : qty);
  function previaDoItem() {
    if (!itemMudando) return null;
    if (remocaoArmada === itemMudando.productId) return { tipo: "pergunta" as const, texto: TQ.delDeNovo(itemMudando.name) };
    if (erroDoItem) return { tipo: "erro" as const, texto: erroDoItem };
    if (!textoDoItem.trim()) return null; // as teclas já estão na linha de baixo
    const c = conferirDoItem(textoDoItem, itemMudando, !!st.matconEnabled);
    if (!c.ok) return { tipo: "erro" as const, texto: c.erro };
    return { tipo: "produto" as const, titulo: itemMudando.name + ": " + TQ.ficaCom(numeroDoItem(c.qty, itemMudando.unit)), acao: TQ.enterConfirma };
  }
  // O campo do computador. No toque (undefined) a busca é a de sempre.
  const campo: CampoDaBusca | undefined = temTeclado ? {
    selo: itemMudando ? null : st.quantidade?.selo ?? null,
    rotulo: itemMudando ? TQ.rotuloDoItem(itemMudando.name) : TQ.rotulo,
    mudandoItem: !!itemMudando,
    onTecla: (key, texto, e) => {
      const vazio = !texto.trim();
      if (itemMudando) {
        if (key === "ArrowUp" || key === "ArrowDown") { outroItem(key === "ArrowUp" ? -1 : 1); return true; }
        if (key === "Delete" && vazio) { tirarItem(); return true; }
        if (key === "Escape") { sairDoItem(); return true; }
        return false;
      }
      if (key === "Escape" && vazio && (st.quantidade?.selo || st.quantidade?.previa)) { st.quantidade.tirar(); return true; }
      // Enter com a busca vazia abre o passo Receber (hooks/useReceber diz quando vale).
      if (key === "Enter" && vazio && !st.quantidade?.selo) st.receber?.abrirComEnter(e);
      return false;
    },
    // Rajada curta é o leitor. O cursor mora aqui, então o código curto (4680)
    // que antes chegava pelo leitor de fora do campo tem de valer aqui também.
    aceitaCurta: (code, comEnter) => {
      const quantidadeNao = !!itemMudando || code.includes("*"); // nunca vira quantidade
      return rajadaCurtaEhCodigo(code, comEnter, (c) => quantidadeNao || st.codigoNaLoja(c));
    },
  } : undefined;
  const busca = {
    ref: buscaRef,
    campo,
    value: itemMudando ? textoDoItem : query,
    placeholder: !campo ? undefined : itemMudando ? TQ.vazioDoItem(numeroDoItem(itemMudando.qty, itemMudando.unit)) : campo.selo ? TQ.vazioComSelo : TQ.vazio,
    onChange: itemMudando
      ? (v: string) => { setTextoDoItem(v); setErroDoItem(null); setRemocaoArmada(null); }
      : campo ? (v: string) => { st.quantidade?.aoDigitar(); setQuery(v); } : setQuery,
    onSubmit: itemMudando ? (v: string) => { confirmarItem(v); } : handleSearchSubmit,
    // Um bipe é sempre produto, nunca a quantidade do item.
    onScan: (code: string) => { if (itemMudando) sairDoItem(); handleScan(code); },
    onMoverDestaque: st.moverDestaqueDaBusca,
  };
  const rotuloDoCampo = campo ? <RotuloDoCampo item={itemMudando ? itemMudando.name : null} /> : null;
  const previaDoCampo = campo ? <PreviaDoCampo previa={itemMudando ? previaDoItem() : st.quantidade?.previa ?? null} /> : null;
  const termoDaBusca = st.termoDaBusca ?? query;

  // O cursor volta para a busca (hooks/useCursorNaBusca): ao abrir, depois de
  // "Nova venda", quando o carrinho muda e quando uma janela fecha.
  // Com o passo Receber no lugar da busca, o foco descansa nele.
  const receber = st.receber;
  const recebendo = !!receber?.aberto;
  const passoRef = useRef<any>(null);
  const recebendoRef = useRef(recebendo);
  recebendoRef.current = recebendo;
  const ondeFicaOCursor = useMemo(() => ({
    get current(): SearchBoxHandle | null {
      if (!recebendoRef.current) return buscaRef.current;
      const passo = passoRef.current;
      if (!passo || typeof passo.focus !== "function") return null;
      return {
        focar: () => passo.focus(),
        temFoco: () => typeof document !== "undefined" && passo.contains?.(document.activeElement),
        soltar: () => {},
        receberTecla: () => {},
      } as SearchBoxHandle;
    },
  }), []);
  useEffect(() => {
    if (!recebendo) return;
    setLegendaAberta(false);
    if (mudandoItem) sairDoItem();
    // O clique no botão deixa o foco nele, e o Enter apertaria o botão de novo.
    const ativo: any = typeof document !== "undefined" ? document.activeElement : null;
    if (ativo && ativo !== document.body && typeof ativo.blur === "function") ativo.blur();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recebendo]);
  useCursorNaBusca({ ligado: temTeclado, busca: ondeFicaOCursor, ocupado: () => !!st.lastSale || !!st.janelaAberta });
  const carrinhoAgora = cartProps.items.map(i => i.productId + ":" + i.qty).join("|");
  // Janela aberta por cima: a busca solta o cursor. Com ele preso ali, o Esc
  // não chegava aos avisos e um bipe lançava por baixo deles.
  useEffect(() => {
    if (temTeclado && st.janelaAberta) buscaRef.current?.soltar?.();
    if (!idDaTelaFinal && !st.janelaAberta) pedirCursorNaBusca();
  }, [idDaTelaFinal, st.janelaAberta, carrinhoAgora, semCadastroAberto, temTeclado, recebendo, receber?.escolhida]);
  useEffect(() => { if (idDaTelaFinal) { setMudandoItem(false); setTextoDoItem(""); setErroDoItem(null); } }, [idDaTelaFinal]);

  // F9 com o cursor na quantidade ou no preço: o campo grava no blur. Sai do
  // campo primeiro e finaliza no tique seguinte, com o carrinho já gravado
  // (o ref aponta para o handleFinalize do render novo).
  const finalizarRef = useRef(cartProps.onFinalize);
  finalizarRef.current = cartProps.onFinalize;

  useAtalhosDoCaixa({
    estado: () => ({
      telaFinal: !!st.lastSale,
      // Na tela final as janelas do Caixa não estão montadas: vale o que
      // estiver de fato aberto na página.
      janelaAberta: st.lastSale ? dialogoAbertoNaTela() : st.janelaAberta,
      temItens: !st.nadaNaVenda,
      telaFinalDesde: telaFinalDesde.current,
      temVendaAnterior: !!faixaDaFrente,
      // 30/12/2026: o Guardar e outros menus andam com ↑ ↓; o carrinho espera.
      dialogoNaTela: !st.lastSale && dialogoAbertoNaTela(),
    }),
    executar: (acao) => {
      // p-155: qualquer outra tecla do mapa fecha a legenda (ela não segura o Caixa).
      if (acao !== "legenda" && acao !== "fechar" && legendaAberta) setLegendaAberta(false);
      switch (acao) {
        case "codigoManual":
          // Estreito: o código manual mora no "Mais…".
          if (codigoManualRef.current) codigoManualRef.current.alternar();
          else maisRef.current?.abrir();
          return true;
        case "vendedora": sellerPickerRef.current?.alternar(); return true;
        case "cliente":   customerPickerRef.current?.alternar(); return true;
        case "cupom":
          // ap-32: sem internet o F4 só avisa (o botão já diz "Precisa de internet").
          if (semInternetRef.current && !couponApplied) { toast.info("Cupom de desconto precisa de internet."); return true; }
          if (cupomRef.current) cupomRef.current.alternar();
          else if (ajustesRef.current) ajustesRef.current.alternar();
          else maisRef.current?.abrir();
          return true;
        case "troca":
          maisRef.current?.fechar();
          abrirTroca();
          return true;
        case "busca": if (recebendo && !cartProps.isProcessing) receber.voltar(); else buscaRef.current?.focar(); return true;
        case "legenda": setLegendaAberta(v => !v); return true;
        case "desconto": {
          if (ajustesRef.current) ajustesRef.current.abrirDesconto(); // no Caixa novo o campo abre primeiro
          // O campo do desconto do carrinho (DiscountSection, testID).
          const el: any = typeof document !== "undefined" ? document.querySelector('[data-testid="desconto-campo"]') : null;
          if (el && typeof el.focus === "function") {
            el.focus();
            if (typeof el.select === "function") el.select();
            if (typeof el.scrollIntoView === "function") el.scrollIntoView({ block: "nearest" });
          }
          return true;
        }
        case "removerUltimo": {
          const ultimo = cartProps.items[cartProps.items.length - 1];
          if (!ultimo || cartProps.isProcessing) return true;
          if (doisToques.tocar(ultimo.productId, Date.now()) === "confirmou") {
            setRemocaoArmada(null);
            cartProps.onRemove(ultimo.productId);
          } else {
            setRemocaoArmada(ultimo.productId);
          }
          return true;
        }
        case "finalizar":
          // O mesmo que o botão: travado com a venda em voo, carrinho vazio
          // ou dividido que não fecha (CartPanel.finalizeHardBlocked). O
          // resto (caixa fechado, cliente obrigatório…) o handleFinalize
          // explica, como no clique.
          if (cartProps.isProcessing || st.nadaNaVenda) return true;
          if (cartProps.splitMode && !cartProps.splitIsBalanced) return true;
          // O número digitado para um item vale antes de cobrar, como no campo da linha.
          if (itemMudando && textoDoItem.trim()) {
            if (confirmarItem(textoDoItem)) setTimeout(() => finalizarRef.current(), 0);
            return true;
          }
          {
            const ativo: any = typeof document !== "undefined" ? document.activeElement : null;
            if (ativo && focoEmCampo(ativo) && typeof ativo.blur === "function") {
              ativo.blur();
              setTimeout(() => finalizarRef.current(), 0);
            } else {
              cartProps.onFinalize();
            }
          }
          return true;
        case "pagamento1": case "pagamento2": case "pagamento3": case "pagamento4": case "pagamento5": {
          // Ordem de PAYMENTS; só o que o chip mostra (crediário só com o
          // módulo) e fora do dividido (lá os chips não aparecem).
          if (cartProps.splitMode) return true;
          const forma = cartProps.payMethods[PAGAMENTO_DO_ATALHO[acao]];
          if (forma && !(cartProps.vales && forma.key === "crediario") && pdvPayMethods.some((m: any) => m.key === forma.key)) cartProps.onPay(forma.key);
          return true;
        }
        case "fechar": {
          // p-155: a legenda fecha primeiro.
          if (legendaAberta) { setLegendaAberta(false); return true; }
          // Cadastro rápido não fecha sozinho no Esc; a pergunta do desconto
          // volta. As outras janelas cuidam do próprio Esc (Modal, Troca,
          // abrir/fechar caixa, comandas).
          if (st.showNewCustomer) { st.closeNewCustomer(); return true; }
          if (cartProps.discountConfirm?.aberta) { cartProps.discountConfirm.voltar(); return true; }
          if (st.janelaAberta) return false;
          let fechou = false;
          for (const h of [customerPickerRef.current, sellerPickerRef.current, cupomRef.current, ajustesRef.current, valeRef.current, codigoManualRef.current, maisRef.current]) {
            if (h && h.fechar()) fechou = true;
          }
          if (!fechou && recebendo) { if (!cartProps.isProcessing) receber.voltar(); return true; }
          if (!fechou && itemMudando) { sairDoItem(); return true; }
          if (!fechou && campo?.selo) { st.quantidade.tirar(); return true; }
          return fechou;
        }
        // 30/12/2026: quantidade do carrinho pelo teclado.
        // 31/12/2026: ↑ abre a mudança no campo. Com o selo "3 ×" esperando o
        // próximo produto, nem ↑ nem + − mexem no que já entrou.
        case "itemAcima":
        case "itemAbaixo":
          if (recebendo) return true; // no passo Receber, o carrinho espera
          if (itemMudando) { outroItem(acao === "itemAcima" ? -1 : 1); return true; }
          if (campo?.selo) return true;
          if (campo && acao === "itemAcima") { entrarNoItem(); return true; }
          setEscolhido(moverEscolha(cartProps.items.map(i => i.productId), escolhaValida(cartProps.items.map(i => i.productId), escolhido), acao === "itemAcima" ? -1 : 1));
          return true;
        case "maisUm": if (!campo?.selo && !recebendo) mudarQuantidadePeloTeclado(1); return true;
        case "menosUm": if (!campo?.selo && !recebendo) mudarQuantidadePeloTeclado(-1); return true;
        case "digitarQuantidade": {
          if (recebendo) return true;
          if (itemMudando) sairDoItem();
          const id = escolhaValida(cartProps.items.map(i => i.productId), escolhido);
          if (id && !cartProps.isProcessing && !abrirCampoDaQuantidade(id) && st.condicional && st.condicional.ativa) cartProps.onInc(id); // avisa da peça travada
          return true;
        }
        case "novaVenda": st.newSale(); return true;
        case "imprimir": telaFinalRef.current?.imprimir(); return true;
        // p-147: Ctrl/⌘+P com a faixa na tela (CTRL_P_IMPRIME_VENDA_ANTERIOR).
        case "imprimirAnterior":
          if (faixaDaFrente) imprimirCupomDaFaixa(faixaDaFrente, auth.token, configDoVale);
          return true;
      }
      return false;
    },
  });

  // 31/12/2026: o Caixa de uma mão. O que ele não mostra (condicional, venda no lugar,
  // comanda, pagamento dividido) e a loja sem produto nenhum ficam no Caixa de sempre.
  const moda = useFrenteDeModa();
  const umaMao = useCaixaDeUmaMao({
    largo: wide,
    impedido: !!(cd && cd.ativa) || !!(mu && mu.ativa) || !!cartProps.comanda?.charging || !!cartProps.splitMode || !!st.semCadastro?.vazio,
    vendaConcluida: idDaTelaFinal,
  });
  // Lá a busca é outra: nenhuma quantidade esperando atravessa.
  const definirUmaMao = st.quantidade?.definirUmaMao;
  useEffect(() => { definirUmaMao?.(umaMao.ligada); }, [umaMao.ligada, definirUmaMao]);

  const modals = (
    <>
    {/* 09/11/2026 — venda com frete sem endereço (utils/entregaDaVenda.ts). */}
    <EntregaModal
      pedido={st.pedidoDeEntrega}
      cliente={st.selectedCustomerId ? {
        id: st.selectedCustomerId,
        name: st.selectedCustomerName || "O cliente",
        phone: st.customers.find((c: any) => c.id === st.selectedCustomerId)?.phone || null,
      } : null}
      clientes={st.clientesEnabled ? st.customers : []}
      rascunho={st.rascunhoDaEntrega}
      onVoltar={st.voltarDaEntrega}
      onConfirmar={st.confirmarEntrega}
      onSeguirSem={st.dispensarEntrega}
    />
    {/* 03/11/2026 — Nova vendedora pelo seletor F2 (utils/vendedoraNoCaixa.ts). */}
    <NovaVendedoraModal
      visible={st.novaVendedora !== null}
      nomeInicial={st.novaVendedora || ""}
      equipe={employees}
      onClose={st.closeNewSeller}
      onCriada={(p) => { selectEmployee(p.id, p.name); setSellerName(p.name); st.closeNewSeller(); }}
      onUsarSoNestaVenda={(nome) => { selectEmployee(null, null); setSellerName(nome); st.closeNewSeller(); }}
    />
    <PdvModals
      showNewCustomer={st.showNewCustomer}
      onCloseNewCustomer={st.closeNewCustomer}
      inicialDoCadastro={st.inicialDoCadastro}
      onCustomerCreated={c => st.selectCustomer(c.id, c.name, (c as any).phone || null)}
      pendingProduct={st.pendingProduct}
      onVariantSelected={handleVariantSelected}
      onClosePendingProduct={st.closePendingProduct}
      onAvisandoChegada={st.setAvisandoChegada}
      pendingBipe={st.pendingBipe}
      confirmaBipado={umaMao.ligada}
      onScanAgain={handleScan}
      aceitaCurto={st.codigoNaLoja}
      escolhaDoCodigo={st.escolhaDoCodigo}
      onEscolherDoCodigo={st.escolherDoCodigo}
      onFecharEscolha={st.fecharEscolhaDoCodigo}
      showTroca={st.showTroca}
      valeTroca={st.valeTroca}
      companyId={company?.id || ""}
      products={st.products}
      onCloseTroca={st.closeTroca}
      showCaixaModal={st.showCaixaModal}
      companyName={nomeDaLojaDe(company) || "Sua empresa"}
      companyCnpj={(company as any)?.cnpj || (company as any)?.profile?.cnpj || null}
      sessaoAtiva={sessaoAtiva}
      onCloseCaixa={st.closeCaixaModal}
      onCaixaSuccess={invalidateCaixa}
      showChangeModal={st.showChangeModal}
      cashModalAmount={st.cashModalAmount}
      cashModalIsSplit={st.cashModalIsSplit}
      onCancelChange={st.cancelChange}
      onConfirmChange={st.handleConfirmCashChange}
      showCrediario={st.showCrediario}
      customerId={selectedCustomerId}
      customerName={selectedCustomerName}
      saleTotal={st.crediarioModalAmount}
      onCrediarioConfirm={st.handleCrediarioConfirm}
      onCrediarioClose={st.closeCrediario}
      comandas={st.comandas}
      cartItemCount={cartProps.items.length}
      cartTotal={cartProps.subtotal}
      pedido={st.pedidoModal}
      avisoReserva={st.avisoReserva}
      avisoComClientes={st.avisoComClientes}
      onNaoVenderComClientes={st.naoVenderComClientes}
      onVenderComClientes={st.venderComClientes}
      onNaoVenderReservado={st.naoVenderReservado}
      onVenderReservado={st.venderReservado}
      avisoVencido={st.avisoVencido}
      onNaoVenderVencido={st.naoVenderVencido}
      onVenderVencido={st.venderVencido}
    />
    {mu && mu.ativa ? <PerguntaDaVendaComecada visivel={mu.estado === "perguntando"} aviso={mu.aviso} onLancar={mu.lancarEsta} onContinuar={mu.continuarAOutra} /> : null}
    {/* 29/11/2026 — Opções › Condicional: a "Nova condicional" com a cliente e as peças do carrinho. */}
    {!!st.condicionalDoCaixa?.ativo && st.condicionalDoCaixa.visible && (
      <NovaCondicionalModal
        visible
        onClose={st.condicionalDoCaixa.onClose}
        onCriada={st.condicionalDoCaixa.onCriada}
        doCaixa={st.condicionalDoCaixa.doCaixa}
      />
    )}
    {/* 31/12/2026 (Quero essa): a condicional de uma reserva. O carrinho não muda. */}
    {!!st.condicionalDaReserva && (
      <NovaCondicionalModal visible onClose={st.condicionalDaReserva.onClose} onCriada={st.condicionalDaReserva.onCriada} doCaixa={st.condicionalDaReserva.doCaixa} />
    )}
    {!!st.condicionalDoCaixa?.guardada && (
      <CondicionalGuardadaAviso guardada={st.condicionalDoCaixa.guardada} onFechar={st.condicionalDoCaixa.fecharAviso} />
    )}
    {/* 29/12/2026 (qa-me-02): a ordem do carro chegou com outra venda começada. */}
    {!!st.ordemNoCaixa?.pergunta && (
      <WebPortal active>
        <ConfirmDialog
          visible
          title={TEXTOS_DA_ORDEM_NO_CAIXA.perguntaTitulo}
          message={TEXTOS_DA_ORDEM_NO_CAIXA.perguntaTexto(st.ordemNoCaixa.pergunta.numero)}
          confirmLabel={TEXTOS_DA_ORDEM_NO_CAIXA.limpar}
          cancelLabel={TEXTOS_DA_ORDEM_NO_CAIXA.ficar}
          onConfirm={st.ordemNoCaixa.confirmar}
          onCancel={st.ordemNoCaixa.ficar}
        />
      </WebPortal>
    )}
    {/* 29/12/2026: a mesa (ou a comanda) chegou com outra venda começada. */}
    {!!st.comandas?.pergunta && (
      <WebPortal active>
        <ConfirmDialog
          visible
          title={st.comandas.pergunta.titulo}
          message={st.comandas.pergunta.texto}
          confirmLabel={st.comandas.pergunta.limpar}
          cancelLabel={st.comandas.pergunta.ficar}
          onConfirm={st.comandas.confirmarCobranca}
          onCancel={st.comandas.ficarNaVenda}
        />
      </WebPortal>
    )}
    </>
  );

  // Lido de novo, já com esta venda. A guardada sem internet ainda não chegou ao servidor.
  const cartaoDepoisDaVenda = lojaDoCartao && st.lastSale?.customerId && !st.lastSale.offline ? (
    <CartaoNoCaixa key={"cartao-" + st.lastSale.id} loja={lojaDoCartao} cliente={st.lastSale.customerId} nome={st.lastSale.customerName} venda={st.lastSale.id} onJanela={st.aoEntregarMimo} />
  ) : null;
  // No Caixa novo a venda registrada fica na mesma tela (novo/CaixaNovo), mais abaixo.
  // Com o Caixa de uma mão escolhido, a tela final é a dele. Decidido quando a venda
  // registra e mantido até a próxima: trocar no meio montaria a tela final duas vezes.
  const placaDaVenda = useRef<{ venda: string; placa: boolean } | null>(null);
  if (!st.lastSale) placaDaVenda.current = null;
  else if (placaDaVenda.current?.venda !== st.lastSale.id) placaDaVenda.current = { venda: st.lastSale.id, placa: caixaNovo.ligado && !umaMao.escolhida };
  const naMesmaTela = !!placaDaVenda.current?.placa;
  if (st.lastSale && !naMesmaTela) {
    // 31/12/2026: a barra de teclas também na venda concluída. A tela rola
    // acima dela; sem a barra (toque), fica como sempre foi.
    const barraDoFim = st.receber?.ligado ? <BarraDeTeclas momento={{ tipo: "concluida" }} colada={!wide} /> : null;
    const emTela = (tela: any) => (barraDoFim ? <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1 }}>{tela}</ScrollView> : tela);
    if (wide) {
      return (
        <View style={[s.root, barraDoFim ? ({ height: CONTENT_H } as any) : null]}>
          <CaixaDesignStyle />
          <CaixaBackdrop />
          {emTela(<>
          {avisoNoLugar}
          <SaleComplete ref={telaFinalRef} sale={st.lastSale} onNewSale={st.newSale} autoEmit={autoEmitNfce} notaAtiva={st.nfceAtiva} matconEnabled={st.matconEnabled} matconDeliveryDays={st.matconDeliveryDays} referralName={st.referralName} pdvSettings={pdvSettingsGarantia} enderecoDoCliente={enderecoDoClienteDaVenda} itensEsperando={st.itensDaProximaVenda.length} cartaoFidelidade={cartaoDepoisDaVenda} />
          </>)}
          {barraDoFim}
        </View>
      );
    }
    const telaFinal = <SaleComplete ref={telaFinalRef} sale={st.lastSale} onNewSale={st.newSale} autoEmit={autoEmitNfce} notaAtiva={st.nfceAtiva} matconEnabled={st.matconEnabled} matconDeliveryDays={st.matconDeliveryDays} referralName={st.referralName} pdvSettings={pdvSettingsGarantia} enderecoDoCliente={enderecoDoClienteDaVenda} itensEsperando={st.itensDaProximaVenda.length} cartaoFidelidade={cartaoDepoisDaVenda} pelaCamera={umaMao.ligada && cameraDoCaixaDisponivel()} />;
    return avisoNoLugar || barraDoFim ? <View style={{ flex: 1 }}>{avisoNoLugar}{telaFinal}{barraDoFim}</View> : telaFinal;
  }

  // 17/11/2026 (p-148): a grade e o "Mostrar zerados" são componentes de
  // FORA da tela (logo abaixo). Declarados aqui dentro, cada render da tela
  // criava um tipo novo e o React remontava a grade inteira a cada tecla da
  // busca e a cada item lançado, repetindo a cascata de entrada de 1 s.
  const gradeProps: PropsDaGrade = {
    temProdutos: st.products.length > 0,
    paginated, qtyById,
    showOutOfStock, outOfStockCount,
    onAdd: handleAddProduct,
    compact: vp.compact,
    matconEnabled: st.matconEnabled,
    // 22/09/2026 (preço no cartão): "cartão R$ X" embaixo do preço —
    // só com a opção da loja ligada; desligada o card é o de sempre.
    cardPriceFor: st.cardPriceOn ? (p => st.gridCardPrice(p as Product)) : undefined,
    page, totalPages, filteredTotal, goTo,
    destaqueId: st.destaqueId ?? null,
    // 17/11/2026 (Pedido, A4): trava do Pedido; desligada, o cartão de sempre.
    reservaLiberada: st.reservaLiberada,
    comClientesLiberado: st.comClientesLiberado,
  };
  const alternarZerados = () => setShowOutOfStock(v => !v);

  // 30/12/2026: vender sem cadastrar (null = Caixa de sempre).
  const sc = st.semCadastro;
  const semProdutos = sc && sc.vazio ? sc : null;
  const cartaoSemProdutos = semProdutos ? (
    <CaixaSemProdutos
      celular={!wide}
      companyId={company?.id}
      forma={receber?.ligado ? receber.escolhida || "" : st.payment}
      onForma={cartProps.onPay}
      comItens={!st.nadaNaVenda}
      ocupado={!!st.isProcessing}
      onCobrar={semProdutos.cobrar}
      onAdicionar={semProdutos.adicionar}
      onScan={cartProps.onScan}
      antes={!wide && caixaEnabled && !caixaNovo.ligado ? (
        <CaixaButton isAberto={isAberto} isLoading={caixaLoading} openedByName={sessaoAtiva?.opened_by?.name || null} openedAtIso={sessaoAtiva?.opened_at || null} onClick={st.openCaixaModal} />
      ) : null}
    />
  ) : null;
  const botaoSemCadastro = sc && !semProdutos
    ? <BotaoVenderSemCadastro aberta={semCadastroAberto} onPress={() => setSemCadastroAberto(v => !v)} />
    : null;
  const linhaSemCadastro = sc && !semProdutos && semCadastroAberto ? (
    <LinhaSemCadastro
      celular={!wide}
      nomeInicial={filteredTotal === 0 && /[a-zà-ú]{2}/i.test(termoDaBusca) ? termoDaBusca.trim() : ""}
      onAdicionar={(v) => { sc.adicionar(v); setSemCadastroAberto(false); }}
      onFechar={() => setSemCadastroAberto(false)}
      onScan={cartProps.onScan}
    />
  ) : null;

  // ── Passo Receber e barra de teclas (31/12/2026) ──────────────
  // No Caixa novo o passo mora no cartão da venda (novo/Receber) e a lista fica.
  const passoReceber = recebendo && !caixaNovo.ligado ? (
    <View ref={linhaDaBuscaRef}>
      <PassoReceber
        ref={passoRef}
        total={st.aPagar}
        formas={receber.formas}
        escolhida={receber.escolhida}
        chamada={receber.chamada}
        ocupado={!!cartProps.isProcessing}
        onEscolher={receber.escolher}
        onVoltar={receber.voltar}
      />
    </View>
  ) : null;
  const temNaLista = !!termoDaBusca.trim() && paginated.length > 0;
  const dicaDaBusca = receber?.ligado ? null : <DicaDaBusca visivel={temNaLista} mudandoItem={!!itemMudando} />;
  const previaAgora = st.quantidade?.previa;
  const momento: MomentoDaBarra =
    cartProps.isProcessing ? { tipo: "espera" }
    : recebendo ? { tipo: "receber", formas: receber.formas.length }
    : itemMudando ? { tipo: "item" }
    : semProdutos || query.trim() === "" ? {
        tipo: "vazio",
        semBusca: !!semProdutos,
        comItens: idsQueMudam.length > 0,
        comSelo: !!campo?.selo,
        abreComEnter: !semProdutos && !!receber?.cabe,
        podeFinalizar: !st.nadaNaVenda && !receber?.impedido && !(cartProps.splitMode && !cartProps.splitIsBalanced),
        comCliente: clientesEnabled,
      }
    : { tipo: "texto", comResultado: temNaLista, ...(caixaNovo.ligado && previaAgora?.tipo === "produto" && previaAgora.acao === TQ.enterEscolhe ? { abreEscolha: true } : null) };
  const barraDeTeclas = receber?.ligado ? <BarraDeTeclas momento={momento} colada={!wide} /> : null;

  // ── Layout wide (desktop) ─────────────────────────────────────
  // O que as duas telas do computador mostram igual.
  const avisoDaAssinatura = mostrarAvisoAssine ? <AvisoAssine trialEndsAt={auth.trialEndsAt} trial={(auth.company as any)?.trial} atraso={atraso} caixaVivo={temCaixaVivo(auth.company)} lojaOnlineDe={auth.company?.id} /> : null;
  const recuperada = st.vendaRecuperada
    ? { itens: st.vendaRecuperada.itens, conferirValores: st.vendaRecuperada.conferirValores, onLimpar: st.limparVendaRecuperada, onDispensar: st.dispensarVendaRecuperada }
    : null;
  const seletorDeCliente = {
    ref: customerPickerRef,
    kind: "cliente" as const, shortcut: "F3",
    value: activeCustomerValue,
    onChange: pickCustomerWithPhone,
    options: customerOptions,
    recentCount: customerRecentCount,
    required: precisaCliente,
    searchable: true,
    addable: clientesEnabled,
    onAddNew: st.openNewCustomer,
    disabled: !clientesEnabled,
    disabledHint: "Disponível no plano Negócio",
  };
  const seletorDeVendedora = {
    ref: sellerPickerRef,
    kind: "vendedora" as const, shortcut: "F2",
    value: activeSellerValue,
    onChange: (v: { id: string; name: string } | null) => {
      if (!v) { selectEmployee(null, null); setSellerName(""); return; }
      if (v.id.startsWith("__free__")) { selectEmployee(null, null); setSellerName(v.name); }
      else void escolhaComPin.escolher({ id: v.id, nome: v.name }, () => { selectEmployee(v.id, v.name); setSellerName(v.name); });
    },
    options: employees,
    required: precisaVendedora,
    searchable: employees.length > 5,
    addable: st.podeCadastrarVendedora,
    onAddNew: st.openNewSeller,
  };
  const indicacao = (
    <IndicadoPorChip referral={referral} saleTotal={totalFinal - st.valesVendidos} matconOn={referral.active}
      convite={caixaNovo.ligado ? (abrir) => <Pilula peq onPress={abrir} testID="indicadopor-abrir" extra={peca("aperta")}>{TEXTOS_DO_CAIXA_NOVO.quemIndicou}</Pilula> : undefined} />
  );
  const pontosDaIndicacao = <IndicadoPorPontos referral={referral} saleTotal={totalFinal - st.valesVendidos} matconOn={referral.active} />;
  const gradeDeProdutos = <ProductSection {...gradeProps} columns={st.productCols} minCard={productMinCard} />;
  const doCarrinho = {
    ...cartProps, ...linhasDoCarrinho, payMethods: pdvPayMethods, warrantySlot, creditoSlot,
    remocaoArmada, itemEscolhido: temTeclado ? escolhidoAgora : null, mudandoQuantidade: !!itemMudando,
  };

  // No celular o que chega à venda aparece nos produtos: a folha pode estar embaixo.
  const chegaNaVenda = <>{recuperada ? <VendaRecuperada {...recuperada} /> : null}<FaixaNaVenda>{cartaoDaReserva}</FaixaNaVenda><FaixaNaVenda>{faixaDaCondicional}</FaixaNaVenda></>;
  if (caixaNovo.ligado && (st.lastSale ? naMesmaTela : !umaMao.ligada)) {
    return (
      <View style={s.root}>
        <CaixaDesignStyle />
        <CaixaNovo
          altura={CONTENT_H}
          busca={busca}
          item={itemMudando ? { nome: itemMudando.name, quantidade: numeroDoItem(itemMudando.qty, itemMudando.unit) } : null}
          buscaRef={linhaDaBuscaRef}
          onTroca={abrirTroca}
          mais={{
            vale: st.vale || null, semInternet, onScan: handleScan, listening: scannerListening, lastCode: lastScannedCode, semCodigo: !!semProdutos,
            semCadastro: sc && !semProdutos ? { aberto: semCadastroAberto, alternar: () => setSemCadastroAberto(v => !v) } : null,
            caixa: caixaEnabled && !caixaLoading ? {
              aberto: isAberto, alternar: st.openCaixaModal,
              quem: isAberto ? [sessaoAtiva?.opened_by?.name, sessaoAtiva?.opened_at ? haDias(sessaoAtiva.opened_at) || fmtSince(sessaoAtiva.opened_at) : null].filter(Boolean).join(" · ") || null : null,
            } : null,
            onTelaDeAntes: caixaNovo.usarAntes,
            umaMao: umaMao.comChave ? () => umaMao.mudar(true) : null,
            refs: { codigo: codigoManualRef, vale: valeRef, mais: maisRef },
          }}
          embaixoDaBusca={<>{previaDoCampo}{dicaDaBusca}{linhaSemCadastro}</>}
          filtros={semProdutos ? null : { categorias: categories, categoria: cat, escolher: setCat, zerados: { quantos: outOfStockCount, mostrando: showOutOfStock, alternar: alternarZerados } }}
          familias={st.familiasDoCaixa ? { itens: st.familiasDoCaixa, ativa: st.familia, escolher: st.setFamilia } : null}
          registrada={st.lastSale ? (
            <>
              {avisoNoLugar}
              <SaleComplete key={st.lastSale.id} ref={telaFinalRef} placa sale={st.lastSale} onNewSale={st.newSale} autoEmit={autoEmitNfce} notaAtiva={st.nfceAtiva} matconEnabled={st.matconEnabled} matconDeliveryDays={st.matconDeliveryDays} referralName={st.referralName} pdvSettings={pdvSettingsGarantia} enderecoDoCliente={enderecoDoClienteDaVenda} itensEsperando={st.itensDaProximaVenda.length} cartaoFidelidade={cartaoDepoisDaVenda} />
            </>
          ) : null}
          avisosDaLista={<>
            {avisoDaAssinatura}
            {wide && !auth.isDemo && !semProdutos && <ConviteDeAvisos />}
            {noCelular ? <View style={{ gap: 2, marginBottom: 10 }}>{chegaNaVenda}</View> : null}
            <FaixaDaManha />
            {faixaDaMudanca}
            {blocoDasFaixas}
            {operadorDoCaixa}
          </>}
          produtos={(st.lastSale ? null : cartaoSemProdutos) || <Produtos {...gradeProps} todos={st.products} vendeSemEstoque={st.vendeSemEstoque} porPagina={st.porPagina} onPorPagina={st.mudarPorPagina} estreito={medidasDoCaixaNovo(vp.width, 900).estreito} celular={noCelular} />}
          celular={noCelular}
          onReceber={receber?.cabe ? cartProps.onFinalize : null}
          demonstracao={!!isDemo}
          momento={receber?.ligado ? st.lastSale ? { tipo: "concluida" } : (momento.tipo === "vazio" ? { ...momento, comCliente: false } : momento) : null}
          atalhos={{ aberta: legendaAberta, alternar: () => setLegendaAberta(v => !v) }}
          estado={{
            conexao, naoRegistra, lendo: scannerListening || recebendo, ultimoCodigo: lastScannedCode, notaAutomatica: !!autoEmitNfce,
            aberto: caixaEnabled && !caixaLoading ? isAberto : null, abrir: caixaEnabled && !caixaLoading ? st.openCaixaModal : null,
          }}
          venda={{
            cart: doCarrinho, cabecaRef: cartHeadRef, ajustesRef, cliente: seletorDeCliente, vendedora: seletorDeVendedora,
            cupom: { value: couponApplied, onChange: v => { if (v) setCouponApplied(v); else clearCoupon(); }, onValidate: handleValidateCoupon, semInternet },
            recuperada: !!recuperada,
            avisos: <><FaixaNaVenda>{indicacao}</FaixaNaVenda><FaixaNaVenda>{pontosDaIndicacao}</FaixaNaVenda>{noCelular ? null : chegaNaVenda}</>,
            receber: recebendo ? {
              passoRef, total: st.aPagar, formas: receber.formas, escolhida: receber.escolhida, chamada: receber.chamada, ocupado: !!cartProps.isProcessing,
              onEscolher: receber.escolher, onVoltar: receber.voltar, onRegistrar: receber.confirmar, onDividir: cartProps.onToggleSplit || null,
            } : null,
            produtos: st.products,
            caixaFechado: caixaEnabled && !caixaLoading && !isAberto, onAbrirCaixa: st.openCaixaModal,
          }}
        />
        {st.lastSale ? null : modals}
        {st.lastSale ? null : <LegendaDosAtalhos aberta={legendaAberta} onFechar={() => setLegendaAberta(false)} ancora={linhaDaBuscaRef} />}
      </View>
    );
  }

  if (wide) {
    return (
      <View style={s.root}>
        <CaixaDesignStyle />
        <CaixaBackdrop />

        <View style={[s.main, IS_WEB && ({ display: "grid", gridTemplateColumns: `1fr ${st.cartWidth}px`, height: CONTENT_H } as any)]}>

          <View style={s.ladoEsquerdo}>
          <ScrollView
            style={[s.catalog, IS_WEB && ({ maxHeight: "100%", overflow: "auto" } as any)]}
            contentContainerStyle={{ padding: vp.sm ? 16 : 28, paddingTop: vp.sm ? 14 : 24, paddingBottom: 48 }}
            className={IS_WEB ? "caixa-scrollable" : undefined}
          >
            <View style={IS_WEB && vp.xxl ? ({ maxWidth: 1700, alignSelf: "center", width: "100%" } as any) : null}>
              {avisoDaAssinatura}
              {recuperada ? <AvisoVendaRecuperada {...recuperada} /> : null}
              {/* Sem produto nenhum, o valor da venda é a tela: o convite espera. */}
              {!auth.isDemo && !semProdutos && <ConviteDeAvisos />}
              {cartaoDaReserva}
              <FaixaDaManha />
              {faixaDaCondicional}
              {faixaDaMudanca}
              {blocoDasFaixas}
              <FaixaDeConexao />
              {operadorDoCaixa}

              {/* Cabeçalho: a logo do lojista abre a tela, em 48px. Sem logo
                  (ou plano sem direito a ela) entra o tile violeta com a
                  inicial da loja — o mesmo do menu lateral, nunca a da Aura. */}
              <View style={s.topRow}>
                <MerchantLogo size={48} />
                <View style={{ minWidth: 0 }}>
                  <Text style={s.title}>Caixa</Text>
                  <View style={s.titleSub}>
                    {IS_WEB && (
                      <span style={{
                        width: 5, height: 5, borderRadius: "50%",
                        background:  caixaEnabled && !isAberto ? "rgba(170,160,235,0.65)" : "#34d399",
                        boxShadow:   caixaEnabled && !isAberto ? "none" : "0 0 6px #34d399",
                        display:     "inline-block",
                        animation:   caixaEnabled && !isAberto ? "none" : "caixaPulse 1.8s ease-in-out infinite",
                      } as any} />
                    )}
                    <Text style={s.titleSubTxt} numberOfLines={1}>
                      {/* 29/08/2026: era "· venda #12345" com um numero
                          aleatorio que trocava a cada render. Enquanto a venda
                          e rascunho nao ha numero real pra mostrar. */}
                      {(nomeDaLojaDe(company) || "Sua loja") + " · " + orderLabel}
                      {autoEmitNfce ? " · NFC-e auto" : ""}
                    </Text>
                  </View>
                </View>
                <View style={{ flex: 1, minWidth: 8 }} />
                {/* Só a loja com a tela nova liberada (utils/caixaNovo.ts). */}
                {caixaNovo.liberado ? <Pilula peq onPress={caixaNovo.usarNova} testID="caixa-usar-tela-nova">{TEXTOS_DO_CAIXA_NOVO.telaNova}</Pilula> : null}
                {caixaEnabled && (
                  <CaixaButton
                    isAberto={isAberto}
                    isLoading={caixaLoading}
                    openedByName={sessaoAtiva?.opened_by?.name || null}
                    openedAtIso={sessaoAtiva?.opened_at || null}
                    onClick={st.openCaixaModal}
                  />
                )}
              </View>

              {/* Busca + estado do leitor: o lojista já está olhando pra cá
                  quando vai bipar, então o status mora aqui. */}
              {passoReceber || (
              <>
              {rotuloDoCampo}
              <View style={[s.searchRow, campo ? s.searchRowDoCampo : null]} ref={linhaDaBuscaRef}>
                <SearchBox {...busca} maxWidth={560} />
                {botaoSemCadastro}
                <BotaoDosAtalhos aberta={legendaAberta} onPress={() => setLegendaAberta(v => !v)} />
                <ScannerStatusChip listening={scannerListening} lastCode={lastScannedCode} />
              </View>
              {previaDoCampo}
              {dicaDaBusca}
              {linhaSemCadastro}
              </>
              )}

              {/* Barra de ações — botões de TEXTO com largura natural. Nada de
                  grid de colunas iguais (era o que truncava os rótulos). */}
              <View style={[s.actBar, IS_WEB && ({ position: "relative", zIndex: 50 } as any)]}>
                <ActPerson {...seletorDeCliente} />
                <ActPerson {...seletorDeVendedora} />
                {indicacao}
                <ActCoupon
                  ref={cupomRef}
                  value={couponApplied}
                  onChange={v => { if (v) setCouponApplied(v); else clearCoupon(); }}
                  onValidate={handleValidateCoupon}
                  semInternet={semInternet}
                />
                <ActTroca onOpen={abrirTroca} semInternet={semInternet} />
                {st.vale && <ActVale ref={valeRef} vale={st.vale} onScan={handleScan} semInternet={semInternet} />}
                <View style={{ flex: 1, minWidth: 8 }} />
                {semProdutos ? null : <ActBarcode ref={codigoManualRef} onScan={handleScan} listening={scannerListening} lastCode={lastScannedCode} />}
              </View>
              {/* A frase dos pontos da indicação mora abaixo da barra, numa
                  linha própria — dentro dela desalinhava os chips (QA 23/09). */}
              {pontosDaIndicacao}

              {semProdutos || recebendo ? null : (
              <View style={s.catRow}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <CategoryChips items={categories} active={cat} onSelect={setCat} />
                </View>
                <StockToggle count={outOfStockCount} mostrando={showOutOfStock} onAlternar={alternarZerados} />
              </View>
              )}
              {/* Perfumaria, fase 4: uma linha de família (só as que têm produto). */}
              {st.familiasDoCaixa && !recebendo ? (
                <View testID="caixa-familias">
                  <CategoryChips items={st.familiasDoCaixa} active={st.familia} onSelect={st.setFamilia} />
                </View>
              ) : null}

              {recebendo ? null : cartaoSemProdutos || gradeDeProdutos}

              {isDemo && (
                <View style={s.demoBanner}>
                  <Text style={s.demoTxt}>Modo demonstrativo</Text>
                </View>
              )}
            </View>
          </ScrollView>
          {barraDeTeclas}
          </View>

          <View style={[
            s.cartWrap,
            { width: st.cartWidth },
            IS_WEB && ({ height: "100%" } as any),
          ]}>
            <CartPanel ref={cartHeadRef} {...doCarrinho} compact={vp.compact} estreito={st.cartWidth < 384} fill />
          </View>
        </View>

        {modals}
        <LegendaDosAtalhos aberta={legendaAberta} onFechar={() => setLegendaAberta(false)} ancora={linhaDaBuscaRef} />
      </View>
    );
  }

  // Os avisos que abrem o Caixa no celular, no de sempre e no de uma mão.
  const avisosDoCelular = (
    <>
      {mostrarAvisoAssine && <AvisoAssine trialEndsAt={auth.trialEndsAt} trial={(auth.company as any)?.trial} atraso={atraso} caixaVivo={temCaixaVivo(auth.company)} lojaOnlineDe={auth.company?.id} compact />}
      {st.vendaRecuperada && (
        <AvisoVendaRecuperada
          itens={st.vendaRecuperada.itens}
          conferirValores={st.vendaRecuperada.conferirValores}
          onLimpar={st.limparVendaRecuperada}
          onDispensar={st.dispensarVendaRecuperada}
        />
      )}
    </>
  );

  // ── Caixa de uma mão (celular, quando a pessoa ligou a chave) ─────
  if (umaMao.ligada) {
    return (
      <>
        <CaixaDesignStyle />
        <CaixaDeUmaMao
          st={st}
          itens={linhasDoCarrinho.items}
          moda={moda}
          onDesligar={() => umaMao.mudar(false)}
          onCompleto={umaMao.abrirCompleto}
          antes={avisosDoCelular}
          depois={<>{cartaoDaReserva}{blocoDasFaixas}</>}
        />
        {modals}
      </>
    );
  }

  // ── Layout mobile ──────────────────────────────────────────
  const botaoUmaMao = umaMao.comChave ? <ActUmaMao onPress={() => umaMao.mudar(true)} /> : null;
  // Em mobile usa grid auto-fit também (2 colunas em <360px, 3 em >360px).
  // Loja sem produto nenhum, vendendo sem cadastro: a tela é a do valor, e o
  // resto (cliente, vendedora, carrinho) entra quando há uma venda ou o que pedir.
  // A tela é curta: a altura mínima (menos as barras de cima e de baixo) leva o fundo até o fim.
  const soOValor = !!semProdutos && st.nadaNaVenda && st.requiredHints.length === 0 && !cartProps.comanda && !creditoSlot
    && !st.selectedCustomerId && !activeSellerValue && !st.isProcessing;
  return (
    <View style={soOValor && IS_WEB ? ({ flex: 1, minHeight: "calc(100dvh - 112px)" } as any) : { flex: 1 }}>
      <CaixaDesignStyle />
      <CaixaBackdrop />
      <ScrollView
        style={{ flex: 1, backgroundColor: "transparent" }}
        contentContainerStyle={{ padding: 16, paddingBottom: 48 }}
      >
        {avisosDoCelular}
        {cartaoDaReserva}
        <FaixaDaManha />
        {faixaDaCondicional}
        {faixaDaMudanca}
        {blocoDasFaixas}
        <FaixaDeConexao />
        {operadorDoCaixa}
        {passoReceber || (cartaoSemProdutos ? <View style={{ marginBottom: soOValor ? 0 : 14 }}>{cartaoSemProdutos}</View> : (
        <>
        {/* Só a loja com a tela nova liberada (utils/caixaNovo.ts). */}
        {caixaNovo.liberado ? <View style={{ flexDirection: "row", marginBottom: 10 }}><Pilula onPress={caixaNovo.usarNova} testID="caixa-usar-tela-nova">{TEXTOS_DO_CAIXA_NOVO.telaNova}</Pilula></View> : null}
        <View style={s.topRowMobile}>
          <MerchantLogo size={44} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={s.title}>Caixa</Text>
            <Text style={s.titleSubTxt} numberOfLines={1}>
              {(nomeDaLojaDe(company) || "Sua loja") + " · " + orderLabel}
            </Text>
          </View>
        </View>

        {caixaEnabled && (
          <View style={{ marginBottom: 10 }}>
            <CaixaButton
              isAberto={isAberto}
              isLoading={caixaLoading}
              openedByName={sessaoAtiva?.opened_by?.name || null}
              openedAtIso={sessaoAtiva?.opened_at || null}
              onClick={st.openCaixaModal}
            />
          </View>
        )}

        {rotuloDoCampo}
        <View style={[s.searchRow, campo ? s.searchRowDoCampo : null]} ref={linhaDaBuscaRef}>
          <SearchBox {...busca} />
          <BotaoDosAtalhos aberta={legendaAberta} onPress={() => setLegendaAberta(v => !v)} />
          <ScannerStatusChip listening={scannerListening} lastCode={lastScannedCode} compact />
        </View>
        {previaDoCampo}
        {dicaDaBusca}
        {botaoSemCadastro ? <View style={{ flexDirection: "row", marginBottom: 12 }}>{botaoSemCadastro}</View> : null}
        {linhaSemCadastro}
        </>
        ))}

        {soOValor ? null : (
        <>
        {/* Mobile: Cliente, Vendedora e "Mais…". Cupom, troca e digitação
            manual do código moram dentro do Mais — escritos, não em ícones. */}
        <View style={[s.actBar, IS_WEB && ({ position: "relative", zIndex: 50 } as any)]}>
          <ActPerson
            ref={customerPickerRef}
            kind="cliente" shortcut="F3"
            value={activeCustomerValue}
            onChange={pickCustomerWithPhone}
            options={customerOptions}
            recentCount={customerRecentCount}
            required={precisaCliente}
            searchable
            addable={clientesEnabled}
            onAddNew={st.openNewCustomer}
            disabled={!clientesEnabled}
            disabledHint="Disponível no plano Negócio"
          />
          <ActPerson
            ref={sellerPickerRef}
            kind="vendedora" shortcut="F2"
            value={activeSellerValue}
            onChange={v => {
              if (!v) { selectEmployee(null, null); setSellerName(""); return; }
              if (v.id.startsWith("__free__")) { selectEmployee(null, null); setSellerName(v.name); }
              else void escolhaComPin.escolher({ id: v.id, nome: v.name }, () => { selectEmployee(v.id, v.name); setSellerName(v.name); });
            }}
            options={employees}
            required={precisaVendedora}
            searchable={employees.length > 5}
            addable={st.podeCadastrarVendedora}
            onAddNew={st.openNewSeller}
          />
          {vp.width < 380 ? null : botaoUmaMao}
          <IndicadoPorChip referral={referral} saleTotal={totalFinal - st.valesVendidos} matconOn={referral.active} />
          <View style={{ flex: 1, minWidth: 4 }} />
          <ActMais
            ref={maisRef}
            coupon={couponApplied}
            onCouponChange={v => { if (v) setCouponApplied(v); else clearCoupon(); }}
            onValidateCoupon={handleValidateCoupon}
            onTroca={abrirTroca}
            vale={st.vale}
            semInternet={semInternet}
            onScan={handleScan}
            listening={scannerListening}
            lastCode={lastScannedCode}
          />
          {/* Em tela estreita não cabe ao lado: desce, e o "Mais…" fica onde sempre esteve. */}
          {vp.width < 380 ? botaoUmaMao : null}
        </View>
        <IndicadoPorPontos referral={referral} saleTotal={totalFinal - st.valesVendidos} matconOn={referral.active} />

        {cartaoSemProdutos || recebendo ? null : (
        <>
        <View style={[s.catRow, { marginBottom: 8 }]}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <CategoryChips items={categories} active={cat} onSelect={setCat} />
          </View>
          <StockToggle count={outOfStockCount} mostrando={showOutOfStock} onAlternar={alternarZerados} />
        </View>
        {st.familiasDoCaixa ? (
          <View testID="caixa-familias">
            <CategoryChips items={st.familiasDoCaixa} active={st.familia} onSelect={st.setFamilia} />
          </View>
        ) : null}

        <ProductSection {...gradeProps} columns={2} dense />
        </>
        )}

        <View style={{ marginTop: cartaoSemProdutos ? 8 : 20 }}>
          <CartPanel ref={cartHeadRef} {...cartProps} {...linhasDoCarrinho} payMethods={pdvPayMethods} warrantySlot={warrantySlot} creditoSlot={creditoSlot} compact={vp.compact} remocaoArmada={remocaoArmada} itemEscolhido={temTeclado ? escolhidoAgora : null} mudandoQuantidade={!!itemMudando} />
        </View>
        </>
        )}
      </ScrollView>
      {barraDeTeclas}

      {modals}
      <LegendaDosAtalhos aberta={legendaAberta} onFechar={() => setLegendaAberta(false)} ancora={linhaDaBuscaRef} />
    </View>
  );
}

// ── Grade do Caixa e "Mostrar zerados" (17/11/2026, p-148) ───────────────
// Fora de CaixaScreenInner de propósito: o tipo do componente fica o mesmo
// entre renders e a grade não remonta (ver gradeProps).
function StockToggle({ count, mostrando, onAlternar }: { count: number; mostrando: boolean; onAlternar: () => void }) {
  if (count === 0) return null;
  return (
    <Pressable
      onPress={onAlternar}
      style={[stkStyles.btn, mostrando && stkStyles.btnActive]}
    >
      <Text style={[stkStyles.txt, mostrando && stkStyles.txtActive]}>
        {mostrando
          ? "Ocultar zerados (" + count + ")"
          : "Mostrar zerados (" + count + ")"}
      </Text>
    </Pressable>
  );
}

type PropsDaGrade = {
  temProdutos: boolean;
  paginated: Product[];
  qtyById: Record<string, number>;
  showOutOfStock: boolean;
  outOfStockCount: number;
  onAdd: (p: Product, evt?: { x: number; y: number; accent: string; letter: string }) => void;
  compact?: boolean;
  matconEnabled?: boolean;
  cardPriceFor?: (p: GridProduct) => number | null;
  page: number;
  totalPages: number;
  filteredTotal: number;
  goTo: (p: number) => void;
  destaqueId?: string | null;
  /** 17/11/2026 (Pedido, A4): selo "N reservado" no cartão. */
  reservaLiberada?: boolean;
  /** C13: selo "N com clientes" no cartão. */
  comClientesLiberado?: boolean;
};

function ProductSection({ columns, minCard, dense, ...g }: PropsDaGrade & { columns: number; minCard?: number; dense?: boolean }) {
  if (!g.temProdutos)
    return (
      <EmptyState icon="package" iconColor={Colors.amber}
        title="Nenhum produto cadastrado"
        subtitle="Cadastre produtos no Estoque para eles aparecerem aqui no Caixa."
      />
    );
  if (g.paginated.length === 0)
    return (
      <View style={{ alignItems: "center", paddingVertical: 40 }}>
        <Text style={{ fontSize: 13, color: Colors.ink3 }}>
          {!g.showOutOfStock && g.outOfStockCount > 0
            ? "Nenhum produto encontrado com estoque. Tente \"Mostrar zerados\" acima."
            : "Nenhum produto encontrado"}
        </Text>
      </View>
    );
  return (
    <>
      <ProductGrid
        products={g.paginated}
        qtyById={g.qtyById}
        onAdd={(p, e) => g.onAdd(p as Product, e)}
        columns={columns}
        minCard={minCard}
        compact={g.compact}
        dense={dense}
        matconEnabled={g.matconEnabled}
        cardPriceFor={g.cardPriceFor}
        destaqueId={g.destaqueId}
        reservaLiberada={g.reservaLiberada}
        comClientesLiberado={g.comClientesLiberado}
      />
      <Pagination page={g.page} totalPages={g.totalPages} total={g.filteredTotal}
        pageSize={PAGE_SIZE} onPage={g.goTo} />
    </>
  );
}

export default function CaixaScreen() {
  return (
    <RequireCompanyScope context="pdv" actionLabel="abrir o caixa">
      <CaixaScreenInner />
    </RequireCompanyScope>
  );
}

const s = StyleSheet.create({
  root:        { flex: 1 },
  main:        { flex: 1, flexDirection: "row", minWidth: 0 },
  // A barra de teclas fica embaixo da área que rola: não cobre nada.
  ladoEsquerdo:{ flex: 1, minWidth: 0, minHeight: 0, ...(IS_WEB ? { height: "100%" } : {}) } as any,
  catalog:     { flex: 1, minWidth: 0 },
  cartWrap:    { overflow: "hidden" },
  topRow:      { flexDirection: "row", alignItems: "center", gap: 14, marginBottom: 14 },
  topRowMobile:{ flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 10 },
  title:       { fontSize: 26, color: Colors.ink, letterSpacing: -0.4, fontWeight: "700" },
  titleSub:    { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 3 },
  titleSubTxt: {
    fontFamily: Platform.OS === "web" ? ("ui-monospace, monospace" as any) : "monospace",
    fontSize: 11, color: Colors.ink3, letterSpacing: 0.6, textTransform: "uppercase",
  },
  // Coluna estreita (1024): o campo fica com a linha dele e os botões descem.
  searchRowDoCampo: { flexWrap: "wrap" },
  searchRow:   { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 12 },
  actBar:      { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 12, flexWrap: "wrap" },
  catRow:      { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 10 },
  demoBanner:  { alignSelf: "center", backgroundColor: Colors.violetD, borderRadius: 20, paddingHorizontal: 16, paddingVertical: 8, marginTop: 16 },
  demoTxt:     { fontSize: 11, color: Colors.violet3, fontWeight: "600" },
});

const stkStyles = StyleSheet.create({
  btn:       { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 8, backgroundColor: "rgba(124,58,237,0.06)", borderWidth: 1, borderColor: "rgba(124,58,237,0.25)", flexShrink: 0 },
  btnActive: { backgroundColor: "rgba(124,58,237,0.18)", borderColor: "rgba(124,58,237,0.55)" },
  txt:       { fontSize: 11, color: Colors.ink3, fontWeight: "600" },
  txtActive: { color: "#a78bfa" },
});
