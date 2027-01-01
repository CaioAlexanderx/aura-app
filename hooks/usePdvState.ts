// ============================================================
// usePdvState — ViewModel hook do PDV (Caixa)
//
// Extrai todo estado, queries, handlers e dados derivados de
// CaixaScreenInner. O componente pdv.tsx fica responsável
// apenas pela camada de layout/renderização.
//
// 14/05/2026: interceptação do crediário parcelado em
// handleFinalize() — showCrediario + handleCrediarioConfirm.
//
// 26/05/2026 (crediario fase 1): handleCrediarioConfirm agora
// recebe { installments, first_due_date } do modal e repassa
// para finalizeSale(), que inclui os campos no POST /pdv/sale.
// O backend cria as credit_installments inline (best-effort).
//
// 13/06/2026 (unify): handleCrediarioConfirm detecta payload.unify.
// Quando presente:
//   1. Chama finalizeSale() com installments=1 (só débito, sem cronograma próprio).
//      A venda é registrada normalmente no crediário.
//   2. Após obter o sale_id no callback onSuccess do saleMutation,
//      o hook chama creditApi.applyUnify() para montar o cronograma unificado.
//      DECISÃO: o fluxo atual de finalizeSale() não exposes o sale_id diretamente
//      ao caller (ele seta lastSale internamente). Para obter o sale_id:
//        - guardamos o payload de unify em pendingUnifyRef (useRef)
//        - um useEffect monitora lastSale e, quando a venda muda + há pendingUnify,
//          chama applyUnify com sale_id = lastSale.id.
//      Esta abordagem é segura: lastSale só muda no onSuccess de finalizeSale,
//      e o ref é limpo imediatamente após o dispatch.
//
// 29/08/2026 (QA do Caixa):
//   · cartProps passa `finalizeDisabled` — o caminho de bloqueio do botão
//     "Finalizar venda" existia no CartPanel mas nunca era acionado.
//   · requiredHints deixou de ser string[] e virou RequiredHint[] com onPress,
//     apontando pros seletores da ActionToolbar (refs abaixo).
//   · orderSuffix (número de venda aleatório, recalculado a cada render)
//     removido — ver comentário em orderLabel.
//   · customerOptions não abre mais em ordem alfabética.
//
// 01/09/2026 (QA onda 2): a ordenação por recência do seletor de cliente era
// client-side sobre a PÁGINA que tinha chegado — o topo era "o mais recente
// entre os primeiros alfabeticamente", não o mais recente da base. Agora o
// hook pede useCustomers({ sort: "recent" }) e o servidor ordena por
// last_purchase_at DESC NULLS LAST, name ASC. Sobrou só a contagem de quantos
// clientes do topo entram no bloco "Atendidos recentemente".
//
// 22/09/2026 (Matcon M1 — docs/matcon-faseamento-po-ux.md §3):
//   · "Salvar orçamento": useMatconQuote monta a mutation + o card de
//     sucesso; aqui só compomos os dados do carrinho/cliente/vendedora e
//     colamos o resultado em cartProps (onSaveQuote/savingQuote/savedQuote).
//   · `?quote={id}` na rota do Caixa (com o toggle ligado): busca o
//     orçamento (hooks/useOrcamentoNoCaixa) e povoa o carrinho via
//     addToCart+setQty (mesmo par que o campo decimal do CartPanel usa),
//     identifica o cliente se houver customer_id, e tira o `quote` da URL
//     pra não recarregar de novo num refresh/voltar. Sem `?quote`, nada
//     muda — é só mais um useEffect que nunca dispara.
// ============================================================
import { nomeDaLojaDe } from "@/utils/nomeDaLoja";
import { decisaoDoEnter, indiceDoDestaque, moverDestaque } from "@/utils/destaqueDaBusca";
import { marcarEntrada } from "@/services/temposDaVenda";
import { useOrdemNoCaixa } from "@/hooks/useOrdemNoCaixa";
import { SEM_DESCRICAO, vendaSemCadastroLigada } from "@/utils/vendaSemCadastro";
import { osDeVeiculoLigada } from "@/utils/frenteMecanica";
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
// 18/12/2026 (Perfumaria, fase 4): filtro por família e busca pela nota.
import { olfativoApi } from "@/services/olfativoApi";
import { familiasComProduto, mapaDasFichas, mapaOlfativoLigado, textoDaBusca } from "@/utils/olfativo";
// 18/12/2026 (Mecânica e Autopeças, fase 2): a busca "pastilha gol 2015" e os
// códigos original/similares da peça. Só a frente mecânica lê o índice.
import { useIndiceDePecas } from "@/hooks/useIndiceDePecas";
import { filtroDaBusca, textoExtraDaPeca } from "@/utils/aplicacoes";
import type { NotaFiscal } from "@/utils/notaDoItem";
import { router, useLocalSearchParams } from "expo-router";

import { useAuthStore } from "@/stores/auth";
import { useProducts } from "@/hooks/useProducts";
import { useCart, PAYMENTS } from "@/hooks/useCart";
import { useCustomers } from "@/hooks/useCustomers";
import { usePdvSettings, validateSaleAgainstSettings } from "@/hooks/usePdvSettings";
import { usePagination } from "@/hooks/usePagination";
import { useCategories } from "@/hooks/useCategories";
import { expandirComDescendentes } from "@/utils/categoryFilter";
import { falhaDeConexao } from "@/utils/leituraRapida";
import { lerCodigoDoVale } from "@/utils/valeTroca";
import { useValeNoCaixa } from "@/hooks/useValeNoCaixa";
import {
  codigoDeValeNoBipe, ehQrDoVale, lerValePresenteLigado, lerValidadeEmMeses, TEXTOS_DO_VALE, textosDoAviso, validadeDoValeNovo,
} from "@/utils/valePresente";
import { temVarianteAtiva } from "@/utils/varianteAtivaNoBipe";
import { produtosComCodigo } from "@/utils/codigoNoCatalogo";
import { useGlobalBarcodeScanner } from "@/hooks/useGlobalBarcodeScanner";
import { useViewport, productColumnsFor, cartWidthFor } from "@/hooks/useViewport";
import { useCaixa } from "@/hooks/useCaixa";
import { clientesNoCaixaHabilitado } from "@/utils/clientesNoCaixa";

import { couponsApi, employeesApi, pdvApi, request } from "@/services/api";
import { nfceApi } from "@/services/nfceApi";
import { creditApi } from "@/services/creditApi";
// 17/11/2026 (INC-2026-11-17-03): crédito da cliente abatido na venda.
import { useCreditoDaCliente, CHAVE_DO_CREDITO } from "@/hooks/useCreditoDaCliente";
import { creditoQueVale, creditoSugerido } from "@/components/screens/pdv/creditoDaCliente";
import { readMatconSettings } from "@/constants/matcon";
import { useMatconQuote, type MatconQuoteEditing } from "@/hooks/useMatconQuote";
import { useMatconReferral } from "@/hooks/useMatconReferral";
import { useOrcamentoNoCaixa, chaveDoOrcamento } from "@/hooks/useOrcamentoNoCaixa";
import { useCompanyProfile } from "@/hooks/useCompanyProfile";
import { useComandaNoCaixa } from "@/hooks/useComandaNoCaixa";
import { useComandasAbertas } from "@/components/screens/pdv/ComandasAbertasPanel";
import { lerComandaEnabled, ehIdDeCatalogo, numeroDaComanda, cobradoNoCarrinho, TAXA_DE_SERVICO_PCT } from "@/utils/comanda";
import { lerFreteEnabled } from "@/utils/frete";
import {
  precisaPedirEntrega, entregaValeParaACliente,
  type EntregaDaVenda, type PedidoDeEntrega,
} from "@/utils/entregaDaVenda";
import { algumPrecoMudou } from "@/utils/vendaRecuperada";
import { promoDoItem } from "@/utils/precoEfetivo";

import { toast } from "@/components/Toast";
import { MSG_TESTER_NAO_VENDE } from "@/utils/testerNoCaixa";
import { flyToCart } from "@/components/screens/pdv/flyToCart";
import { textoDoErro } from "@/components/screens/pdv/erroNoCaixa";
import { fraseDoCupomAplicado } from "@/components/screens/pdv/rotulosDoCaixa";
import { IS_WEB } from "@/components/screens/pdv/types";
// 03/11/2026 — cadastrar vendedora pelo Caixa (utils/vendedoraNoCaixa.ts).
import { podeCadastrarVendedora } from "@/utils/vendedoraNoCaixa";
import { permissionsQueryKey } from "@/utils/permissionsQueryKey";
import { pedidoNoCaixa } from "@/utils/pedido";
import { condicionalNoMenuDoCaixa, linhaEhPecaDaCondicional } from "@/utils/condicionalDoCaixa";
import { semRepetidos } from "@/components/screens/pdv/troca/clienteDoCredito";
import { idDaCondicionalGuardada } from "@/utils/condicionalParaAbrir";
import { useCondicionalAcesso } from "@/hooks/useAbaCondicionais";
import { pedidoLiberado } from "@/utils/pedidoLiberado";
import { reservadoDoProduto, vendaInvadeReserva, camposDaReserva } from "@/utils/reservaDoPedido";
import { avisoDoLink, camposDoLink, type ComLink } from "@/utils/reservaPeloLink";
import { comClientesDoProduto, vendaInvadeComClientes, camposDeComClientes } from "@/utils/comClientes";
import { useCondicionalLiberada } from "@/hooks/useCondicionalLiberada";
// C12: o Caixa aberto pela condicional (só com a trava; sem ela, nada disto roda).
import { useCondicionalNoCaixa } from "@/hooks/useCondicionalNoCaixa";
import { condicionalDaUrl, TEXTOS_DO_CAIXA_CONDICIONAL as TCOND } from "@/utils/condicionalNoCaixa";
import type { ControleDaCondicional } from "@/hooks/useCart";
// 28/12/2026: "Lançar a venda" do histórico do produto (só com ?mudanca= na URL).
import { useVendaNoLugarNoCaixa } from "@/hooks/useVendaNoLugarNoCaixa";
import { mudancaDaUrl, TEXTOS_DA_MUDANCA, type ControleDaMudanca } from "@/utils/vendaNoLugar";
import type { AvisoDeCondicionalDados } from "@/components/screens/pdv/AvisoDeCondicional";
import type { AvisoDeReservaDados } from "@/components/screens/pdv/AvisoDeReserva";
import type { CartDisplayItem, PayChip, RequiredHint } from "@/components/screens/pdv/CartPanel";
import type { PersonPickerHandle } from "@/components/screens/pdv/ActionToolbar";
import type { Product } from "@/components/screens/estoque/types";
import type { CrediarioConfirmPayload } from "@/components/screens/pdv/PdvModals";
import { lerOrdensDeNovo } from "@/utils/lerOrdensDeNovo";

import { openQuotePdf, type QuoteItem } from "@/utils/quotePdf";
import { descontoDoCupom, lerConfigDoCartao, precoNoCartaoNaGrade, type RefDoProdutoNaGrade } from "@/utils/precoNoCartao";
import { normalizeText, buildProductHaystack, matchesQuery } from "@/utils/productSearch";
import { apareceParaVender, lerVendaSemEstoque, produtoTemEstoque } from "@/utils/vendaSemEstoque";
import { warrantiesApi } from "@/services/warrantiesApi";
import { useWarrantyDraft, diasValidos } from "@/stores/warrantyDraft";
import { resumoDoEndereco } from "@/components/endereco/endereco";
// 10/11/2026 (NFS-e automática, mockup nfse-cadastro-servico.html, tela 3).
import { useNfseAutomaticaConfig } from "@/hooks/useNfseAutomatica";
import { avisoDasNotas, composicaoDaVenda, pedeTomador } from "@/utils/nfseAutomatica";
import { dialogoAbertoNaTela } from "@/hooks/useAtalhosDoCaixa";
import type { TextInput } from "react-native";
import { marcarOcupado } from "@/lib/atualizacaoDesktop";
import { validadesApi } from "@/services/validadesApi";
import { loteValidadeLigado, modoVencidoNoCaixa } from "@/utils/loteValidade";
import { chaveDaLinha, chaveDoVencido, kitZeradoPorVencido, kitsComVencido, limparConferidos, mapaDoVencido, primeiroVencidoSemConferir, vencidoAoLancar, type AvisoDeVencidoDados } from "@/utils/vencidoNoCaixa";
import { lerItensDosKits } from "@/services/kitsApi";
import { KIT_QUERY_KEY } from "@/hooks/useKits";
// 31/12/2026 (Quero essa): a reserva que chegou pelo link da peça.
import { useReservaNoCaixa, type InicialDoCadastro } from "@/hooks/useReservaNoCaixa";
import { useFrenteDeModa } from "@/hooks/useFrenteDeModa";
// 31/12/2026: "3*" na busca, a quantidade do próximo produto.
import { useTemTeclado } from "@/hooks/useTemTeclado";
import { useReceber } from "@/hooks/useReceber";
import { PAGAMENTO_PELO_TECLADO, TEXTOS_DO_RECEBER, rajadaCurtaEhCodigo } from "@/utils/receberNoCaixa";
import { useSeloDaQuantidade, SEM_QUANTIDADE, type Vez } from "@/hooks/useSeloDaQuantidade";
import {
  conferirNumero, conferirQuantidade, escreverNumero, lerBusca, termoDaBusca, tituloDaPrevia,
  TEXTOS_DA_QUANTIDADE, type LeituraDaBusca,
} from "@/utils/quantidadeNaBusca";
import { ehMilheiro } from "@/utils/matconUnits";
import { OCIOSO_MS } from "@/utils/leituraRapida";

const PAGE_SIZE = 12;

// Quantos clientes entram no bloco "Atendidos recentemente" do seletor.
const MAX_RECENT_CUSTOMERS = 8;

/** Já comprou alguma vez? useCustomers mapeia last_purchase_at pra
 *  Customer.lastPurchase e usa "---" quando o cliente nunca comprou —
 *  que é exatamente o grupo do NULLS LAST do `?sort=recent`. */
function jaComprou(c: { lastPurchase?: string | null }): boolean {
  const v = (c.lastPurchase || "").trim();
  return v.length > 0 && v !== "---";
}

/** products.card_price do scan: null/lixo = segue o % da loja. */
function parseCardPrice(v: any): number | null {
  const n = parseFloat(v);
  return isFinite(n) && n > 0 ? n : null;
}


const PAY_ICONS: Record<string, string> = {
  pix:       "dollar",
  dinheiro:  "wallet",
  cartao:    "receipt",
  debito:    "trending_up",
  crediario: "clock",
};

export const PAY_METHODS: PayChip[] = PAYMENTS.map(p => ({
  key:   p.key,
  label: p.label,
  icon:  PAY_ICONS[p.key] || "dollar",
}));

/** A linha embaixo do campo da busca (components/screens/pdv/CampoDoProximo). */
export type PreviaDaBusca =
  | { tipo: "produto"; titulo: string; valor?: number; acao: string }
  | { tipo: "pergunta" | "erro"; texto: string };

export function usePdvState() {
  const { company, isDemo, token, consolidatedView } = useAuthStore();
  // 17/11/2026 (Pedido): o is_staff do backend libera o Pedido para a equipe Aura.
  const user = useAuthStore(s => (s as any).user);
  const qc = useQueryClient();
  const companyLogo = useAuthStore(s => s.companyLogo);
  const perfilDaEmpresa = useCompanyProfile();
  const { products, isLoading: carregandoProdutos, semNenhum: semNenhumProduto } = useProducts();
  // D2 (F0): arvore para expandir o filtro de categoria na subarvore.
  const { flattened: categoriasFlat } = useCategories();
  // ?sort=recent: o seletor de cliente do balcão abre pelo último atendido.
  const { customers } = useCustomers({ sort: "recent" });
  const { settings: pdvSettings } = usePdvSettings();
  // 22/09/2026 (Matcon M1): única leitura do toggle neste hook — "Salvar
  // orçamento" e o `?quote=` abaixo dependem só de matcon.matcon_enabled.
  const matcon = useMemo(() => readMatconSettings(pdvSettings), [pdvSettings]);
  // 22/09/2026 (preço no cartão, docs/mockups/preco-no-cartao.html). Única
  // leitura da opção neste hook; desligada, o useCart segue o caminho de
  // sempre e nada abaixo mostra preço no cartão.
  const cardCfg = useMemo(() => lerConfigDoCartao(pdvSettings), [pdvSettings]);
  const cardPriceOn = cardCfg.enabled;

  // ── Plano / módulos ─────────────────────────────────────────────────────────
  const plan = (company?.plan || "essencial").toLowerCase();
  const isNegocioPlus = plan === "negocio" || plan === "expansao" || plan === "personalizado";
  // 16/06/2026: equipe/vendedoras tambem disponivel no Essencial quando ha
  // acesso extra pago (extra_seats_granted > 0). Espelha o hasTeamCapacity do
  // gate de Equipe (#255). Sem isso, a lista de vendedoras so carregava no
  // Negocio+ e sumia ao devolver o cliente pra Essencial + acesso extra (caso
  // Encanto: 3 vendedoras cadastradas, picker vazio no PDV).
  const extraSeatsGranted = Number((company as any)?.extra_seats_granted || 0);
  const hasTeamCapacity = isNegocioPlus || extraSeatsGranted > 0;
  // 13/10/2026 (INC-2026-10-13-01): Clientes e Essencial desde 11/05/2026
  // (MODULE_PLAN_MAP). O default aqui era isNegocioPlus e deixava o botao
  // "Cliente" do Caixa desabilitado no Essencial. Agora segue o mapa + o
  // override da empresa (utils/clientesNoCaixa.ts).
  const moduleOverrides = ((company as any)?.module_overrides ?? {}) as Record<string, boolean>;
  const clientesEnabled = clientesNoCaixaHabilitado(plan, moduleOverrides);

  // ── Toggles PDV settings ───────────────────────────────────────────────────────
  const caixaEnabled      = !!(pdvSettings as any)?.caixa_enabled;
  const cashTenderEnabled = (pdvSettings as any)?.cash_tender_modal_enabled !== false;
  const crediarioEnabled  = !!(pdvSettings as any)?.crediario_enabled;
  // 06/10/2026: loja que vende sem estoque vê os zerados direto no Caixa —
  // senão um cadastro recém-importado (tudo zerado) abriria vazio.
  const vendeSemEstoque   = lerVendaSemEstoque(pdvSettings);

  // ── Caixa ──────────────────────────────────────────────────────────────
  const { sessaoAtiva, isAberto, isLoading: caixaLoading, invalidate: invalidateCaixa } = useCaixa();
  const [showCaixaModal, setShowCaixaModal] = useState(false);

  // ── Modal de troco ────────────────────────────────────────────────────────
  const [showChangeModal,  setShowChangeModal]  = useState(false);
  const [cashModalAmount,  setCashModalAmount]  = useState(0);
  const [cashModalIsSplit, setCashModalIsSplit] = useState(false);

  // ── Crediário parcelado ──────────────────────────────────────────────────
  const [showCrediario, setShowCrediario] = useState(false);

  // Ref para o payload de unify pendente (ver comentário no topo do arquivo).
  // Tipo inline para evitar import circular.
  const pendingUnifyRef = useRef<{
    account_id: string;
    installments: number;
    first_due_date: string;
    amount: number;
  } | null>(null);

  // ── Scanner ───────────────────────────────────────────────────────────
  const [lastScannedCode, setLastScannedCode] = useState<string | null>(null);

  // ── Employees ───────────────────────────────────────────────────────────
  const { data: empData } = useQuery({
    queryKey:  ["employees", company?.id],
    queryFn:   () => employeesApi.list(company!.id),
    // 03/11/2026: carrega em TODOS os planos. O Essencial cadastra até 3
    // pessoas em Equipe (PLAN-02, POST /employees) e elas nunca apareciam no
    // seletor F2 sem acesso extra — a vendedora cadastrada "sumia" no Caixa.
    // hasTeamCapacity continua valendo para os ACESSOS (login de membro).
    enabled:   !!company?.id,
    staleTime: 60_000,
  });
  // Mesma query/chave de useVisibleModules: não custa chamada nova.
  const { data: permData } = useQuery({
    queryKey: permissionsQueryKey(company?.id, !!consolidatedView),
    queryFn:  () => request<any>("/auth/my-permissions"),
    enabled:  !!token,
    staleTime: 5 * 60_000,
    retry: 1,
  });
  // ── Pedido separado de venda (17/11/2026, A1) ───────────────────────────
  // "Guardar > Pedido" no rodapé. Só com a trava PEDIDO_LIBERADO ligada (ou a
  // equipe Aura, a mesma regra da aba Pedidos, utils/pedidoLiberado.ts), o
  // módulo próprio vendas.pedidos no plano e no override, o membro com pdv
  // OU vendas (18/11/2026, com a mesma permData acima), uma loja escolhida e
  // fora da demonstração (utils/pedido.ts). Desligado: cartProps.pedido =
  // null e o rodapé é o de sempre. O Essencial tem o módulo, então o plano
  // guardado no JWT não muda a resposta (sem refetch de /auth/me aqui).
  const pedidoAtivo = pedidoNoCaixa({
    user,
    plano: company?.plan,
    overrides: moduleOverrides,
    permissoes: permData,
    companyId: company?.id,
    consolidado: !!consolidatedView,
    isDemo,
  });
  const [showPedido, setShowPedido] = useState(false);
  // ── Reserva do Pedido (17/11/2026, A4) ────────────────────────────────
  // Selo "N reservado" no cartão e o aviso ao vender peça separada. Só com a
  // trava (a mesma da aba Pedidos) e com os campos de reserva na resposta do
  // servidor; sem eles a reserva é 0 e o toque e o bipe são os de sempre.
  const reservaLiberada = pedidoLiberado(user);
  const [avisoReserva, setAvisoReserva] = useState<(AvisoDeReservaDados & { vender: () => void }) | null>(null);
  // Perfumaria, fase 1 (18/12/2026): "Produto vencido" ao lançar item cujo
  // próximo lote do carrinho já venceu (utils/vencidoNoCaixa). Só com o
  // controle de lote e validade ligado; desligado, nenhuma chamada nova.
  const [avisoVencido, setAvisoVencido] = useState<(AvisoDeVencidoDados & { chave: string; vender: () => void }) | null>(null);
  // "Só avisar": a resposta "A embalagem está no prazo" vale para o produto
  // (ou a apresentação) até o carrinho esvaziar ou o item sair dele — não
  // pergunta a cada unidade. "Não deixar vender" não guarda nada.
  const vencidoConferido = useRef<Set<string>>(new Set());
  // C13 (Venda condicional): selo "N com clientes" e o aviso ao bipar peça que
  // consta com cliente. Trava CONDICIONAL_LIBERADA (ou equipe Aura) e os campos
  // out_qty do servidor; sem eles, o toque e o bipe são os de sempre.
  const comClientesLiberado = useCondicionalLiberada();
  const [avisoComClientes, setAvisoComClientes] = useState<(AvisoDeCondicionalDados & { vender: () => void }) | null>(null);
  useEffect(() => { if (!pedidoAtivo && showPedido) setShowPedido(false); }, [pedidoAtivo, showPedido]);

  const employees = useMemo(
    () => ((empData?.employees || []) as any[]).map(e => ({
      id: e.id, name: e.name || "", subtitle: e.role || undefined,
    })),
    [empData],
  );

  // ── NFC-e config ─────────────────────────────────────────────────────────
  const { data: nfceConfigData } = useQuery({
    queryKey:  ["nfce-config", company?.id],
    queryFn:   () => nfceApi.getConfig(company!.id),
    enabled:   !!company?.id && !isDemo,
    staleTime: 5 * 60_000,
  });
  const autoEmitNfce =
    !!nfceConfigData?.config?.auto_emit_nfce && nfceConfigData?.config?.is_active;
  // 14/11/2026 (NF-e 55, CP4b): nota fiscal ligada na loja? undefined enquanto
  // a config não chegou (a tela final fica como sempre até saber).
  const nfceAtiva: boolean | undefined = nfceConfigData ? !!nfceConfigData.config?.is_active : undefined;

  // ── NFS-e automática (10/11/2026, Aura-backend#984) ───────────────────
  // Opt-in da loja (GET /nfse/automatica/config → ativa). Desligada, sem a
  // rota no servidor ou em erro: false, e o Caixa fica exatamente como antes.
  // 10/11/2026 (botão "Emitir NFS-e"): `emite` = a loja emite NFS-e pelo
  // botão, sem a automática. Aí o campo de quem contratou aparece, opcional.
  const { ativa: nfseAtiva, emite: nfseEmite } = useNfseAutomaticaConfig(company?.id, !isDemo);

  // ── Cart ──────────────────────────────────────────────────────────────
  // 14/10/2026: Caixa aberto com ?quote= monta o carrinho do orçamento — não
  // restaura a venda guardada por cima (o useCart decide isso só na
  // montagem). Os parâmetros sobem para cá; a esteira do orçamento (mais
  // abaixo) lê os mesmos.
  const quoteRouteParams = useLocalSearchParams<{ quote?: string; edit?: string; condicional?: string; loja?: string; itens?: string; comanda?: string; taxa?: string; modo?: string; mudanca?: string; produto?: string; variacao?: string; pecas?: string; ordem?: string }>();
  // C12: Caixa aberto por "Cobrar no Caixa". Sem a trava os parâmetros não
  // valem nada (condNaUrl null) e o Caixa abre como sempre.
  const condNaUrl = comClientesLiberado ? condicionalDaUrl(quoteRouteParams) : null;
  const condControle = useRef<ControleDaCondicional | null>(null);
  const mudancaControle = useRef<ControleDaMudanca | null>(null);
  const valeNoCaixaRef = useRef<ReturnType<typeof useValeNoCaixa> | null>(null);
  const reservaRef = useRef<ReturnType<typeof useReservaNoCaixa> | null>(null);
  const {
    cart, payment, setPayment, lastSale, total: totalRaw, totalAfterCoupon,
    itemCount, isProcessing,
    addToCart, adicionarSemCadastro, setQty, updateQty, setUnitPrice, removeItem, tirarDoCarrinho, linhaSaindo, finalizeSale, newSale: rawNewSale,
    setQuoteId, retomarGuardada, guardarVendaDaTela,
    comanda: comandaNoCarrinho, setComanda,
    registrarOrdemNoCarrinho, ordensNaVenda,
    registrarReservaNoCarrinho, reservas: reservasNoCarrinho,
    freteValor, setFreteValor, frete,
    entrega, setEntrega,
    entregaDispensada, setEntregaDispensada,
    referredProfessionalId, setReferredProfessionalId,
    setLotAllocations,
    selectedCustomerId, selectedCustomerName, selectedCustomerPhone, selectCustomer,
    selectedEmployeeId, selectedEmployeeName, selectEmployee,
    sellerName, setSellerName,
    couponCode, setCouponCode, couponApplied, setCouponApplied, clearCoupon,
    discountType, setDiscountType, discountValue, setDiscountValue, manualDiscountAmount, clearDiscount,
    descontoManual, confirmacaoDoDesconto, pedirConfirmacaoDoDesconto,
    cpfNaNota, setCpfNaNota,
    nomeNaNota, setNomeNaNota,
    splitMode, toggleSplitMode, dividirPagamento,
    splitPayments, addSplitPayment, updateSplitPayment, removeSplitPayment,
    splitRemaining, splitIsBalanced,
    precoNoCartao, couponDiscount: cartCouponDiscount, setCouponRule,
    splitStatus,
    vendaRecuperada, dispensarVendaRecuperada,
    itensDaProximaVenda,
    creditoPedido, setCreditoPedido, creditoUsado, aPagar, aPagarPorForma,
    vales, adicionarVale, removerVale, mudarValorDoVale, valesVendidos, valeSemPagamento,
    valesLidos, setValesLidos, usadoDeCadaVale, valeUsado, nadaNaVenda, vendaDeOutraOrigem,
  } = useCart(cardCfg, {
    recuperar: !quoteRouteParams.quote && !condNaUrl && !mudancaDaUrl(quoteRouteParams),
    condicional: condControle,
    mudanca: mudancaControle,
    // 09/11/2026: 422 DELIVERY_ADDRESS_REQUIRED — o cadastro não tinha o
    // endereço que a lista mostrava. A próxima tentativa pergunta.
    aoFaltarEntrega: (id) => { if (id) setCadastroSemEndereco(id); },
    // 22/12/2026: um vale-presente usado na venda foi recusado — lê de novo.
    aoRecusarVale: () => { void valeNoCaixaRef.current?.conferirDeNovo(); },
    // ap-37: sem internet, a venda pela fila também exige caixa aberto.
    caixaObrigatorio: caixaEnabled,
    // Quero essa: a venda com reserva saiu; a lista do cartão se atualiza.
    aoVenderReservas: (venda, ids) => { void reservaRef.current?.aoVender(venda, ids); },
  });
  // "Alguns itens": o que desta cobrança ainda está no carrinho. Sem nada
  // dela, a venda já não é da comanda e a faixa sai.
  const daParte = comandaNoCarrinho?.porLinha ? cobradoNoCarrinho(comandaNoCarrinho.porLinha, cart) : null;

  // ── Vale-presente (22/12/2026, hooks/useValeNoCaixa) ─────────────────
  // Vender e usar, sempre da loja aberta: em "Todas as lojas" e no modo
  // demonstrativo não aparece. O desligar das Configurações só tira o vender.
  const valeLigado = !!company?.id && !isDemo && !consolidatedView;
  const valeNoCaixa = useValeNoCaixa({
    companyId: company?.id,
    ligado: valeLigado,
    valesLidos, setValesLidos, usadoDeCadaVale,
    faltaDosProdutos: Math.max(0, totalAfterCoupon - valesVendidos - creditoUsado - valeUsado),
  });
  valeNoCaixaRef.current = valeNoCaixa;

  // ── Crédito da cliente (INC-2026-11-17-03) ───────────────────────────
  // O saldo a favor da cliente escolhida, NESTA loja. Vale em qualquer plano
  // e com o crediário desligado (o crédito da troca existe sem ele). Trocar
  // de cliente zera o que estava em uso; saldo menor que o pedido (outra
  // venda gastou) baixa o pedido para o saldo.
  const { saldo: saldoDoCredito } = useCreditoDaCliente(company?.id, selectedCustomerId, !isDemo);
  useEffect(() => { setCreditoPedido(0); }, [selectedCustomerId, setCreditoPedido]);
  useEffect(() => {
    if (creditoPedido > saldoDoCredito + 0.005) setCreditoPedido(Math.max(0, saldoDoCredito));
  }, [saldoDoCredito, creditoPedido, setCreditoPedido]);
  // Venda registrada: o saldo da cliente mudou (ou pode ter mudado).
  useEffect(() => {
    if (!lastSale) return;
    qc.invalidateQueries({ queryKey: [CHAVE_DO_CREDITO] });
  }, [lastSale, qc]);
  const credito = saldoDoCredito > 0 && !!selectedCustomerId && cart.length > 0
    ? {
        saldo: saldoDoCredito,
        usado: creditoUsado,
        aPagar,
        usar: () => setCreditoPedido(creditoSugerido(saldoDoCredito, totalAfterCoupon - valesVendidos - valeUsado)),
        // O crédito não paga vale-presente à venda.
        mudar: (valor: number) => setCreditoPedido(creditoQueVale(valor, saldoDoCredito, totalAfterCoupon - valesVendidos)),
        naoUsar: () => setCreditoPedido(0),
      }
    : null;

  // Venda com serviço numa loja que emite NFS-e (automática ou só pelo
  // botão): o "CPF ou CNPJ de quem contratou (opcional)". Sempre opcional
  // (decisão do dono em 10/11/2026, como o "CPF na nota" da NFC-e): nunca
  // bloqueia o Finalizar. Preenchido e válido, vai como nfse_tomador
  // (useCart); inválido o campo mostra o erro e o documento não vai; vazio,
  // a NFS-e sai sem identificar o cliente. Venda só de produto: o "CPF na
  // nota (opcional)" de sempre.
  const composicao = composicaoDaVenda(cart);
  const docPedido = pedeTomador({ temServico: composicao.temServico, nfseAtiva, nfseEmite });
  const docTomadorRef = useRef<TextInput | null>(null);

  // ap-26 (12/12/2026): app para PC não reinicia para atualizar no meio da
  // venda. Ocupado = carrinho com item (do primeiro item até finalizar,
  // limpar ou cancelar); sair do Caixa libera. Fora do app para PC, nada.
  useEffect(() => { marcarOcupado(!nadaNaVenda); }, [nadaNaVenda]);
  useEffect(() => () => marcarOcupado(false), []);

  // ── Matcon M1 — editar orçamento (07/10/2026) ───────────────────────────
  // "Editar" em /matcon/orcamentos abre o Caixa com ?quote=<id>&edit=1. O
  // carrinho passa a SER o orçamento e o botão "Orçamento" salva por cima
  // dele (useMatconQuote). Sai do modo ao salvar, ao cancelar ou quando o
  // carrinho esvazia (Limpar, Nova venda, venda finalizada).
  const [editingQuote, setEditingQuote] = useState<MatconQuoteEditing | null>(null);
  useEffect(() => {
    if (editingQuote && cart.length === 0) setEditingQuote(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cart.length]);

  // ── Matcon M1 — "Salvar orçamento" ──────────────────────────────────────
  // useMatconQuote é quem sabe montar o QuoteCreateBody e falar com
  // matconApi; aqui só passamos o retrato atual do carrinho/cliente/
  // vendedora. `discount` é o desconto EFETIVO da venda (cupom + manual),
  // mesma soma que já alimenta o resumo do carrinho mais abaixo.
  // Preço no cartão: o orçamento salvo guarda o preço do DINHEIRO por item
  // (é ele que o Caixa trata como base ao reabrir com ?quote=) e o desconto
  // no dinheiro; o total no cartão viaja só pro card e pro WhatsApp.
  const matconQuoteDiscount = precoNoCartao
    ? precoNoCartao.descontoDinheiro
    : (couponApplied?.discount || 0) + (manualDiscountAmount || 0);
  const matconQuote = useMatconQuote({
    companyId: company?.id,
    matconEnabled: matcon.matcon_enabled,
    cart: cart.map(i => ({ productId: i.productId, name: i.name, price: i.cashPrice ?? i.price, qty: i.qty, unit: i.unit })),
    cardTotal: precoNoCartao ? precoNoCartao.totalCartao : null,
    customerId: selectedCustomerId,
    customerName: selectedCustomerName,
    customerPhone: selectedCustomerPhone,
    sellerId: selectedEmployeeId,
    discount: matconQuoteDiscount,
    // QA final 23/09: um clique no "Orçamento" IMPRIME (já, dentro do
    // clique — o navegador bloqueia a janela depois de esperar a API) e
    // SALVA em seguida. O toast é do useMatconQuote ("impresso e salvo" ou
    // "impresso, mas não ficou guardado"), por isso aqui a impressão é muda.
    onPrint: () => handleGenerateQuote(null),
    editing: editingQuote,
    onSaved: (quote, info) => {
      // O Caixa lê o orçamento desta chave ao abrir com ?quote= — sem isto,
      // editar o mesmo orçamento de novo em seguida traria os itens velhos.
      if (company?.id) qc.setQueryData(chaveDoOrcamento(company.id, quote.id), { quote });
      qc.invalidateQueries({ queryKey: ["matcon-quotes"] });
      if (info.edited) setEditingQuote(null);
    },
  });

  // ── Matcon M3 — "Indicado por" (chip do Caixa) ───────────────────────────
  // useMatconReferral cuida da busca/seleção do profissional; aqui só
  // sincronizamos a escolha com o carrinho (referredProfessionalId, que vai
  // como referred_by_professional_id no POST da venda) e limpamos o chip
  // quando o carrinho recomeça — mesmo padrão do useMatconQuote acima, uma
  // única leitura de matcon.* neste hook.
  const matconReferral = useMatconReferral({
    companyId: company?.id,
    matconEnabled: matcon.matcon_enabled,
    clubEnabled: matcon.matcon_club_enabled,
    pointsPer100: matcon.matcon_points_per_100,
  });
  // QA 23/09/2026: a tela final diz "Abbey ganhou 10 pontos com esta venda",
  // mas a resposta da venda não traz o nome e o chip some logo depois da
  // venda. Guarda o último profissional escolhido: a tela final só consulta
  // quando a resposta diz que houve indicação, e aí ele é o que foi na venda.
  const ultimoIndicadoRef = useRef<string | null>(null);
  useEffect(() => {
    setReferredProfessionalId(matconReferral.referred?.id || null);
    if (matconReferral.referred) ultimoIndicadoRef.current = matconReferral.referred.customer_name || null;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matconReferral.referred]);
  // QA final 23/09: venda registrada → o chip "Indicado por" some. O
  // useCart já zera referredProfessionalId no sucesso, mas o chip ficava
  // mostrando o profissional até "Nova venda" — e a próxima venda saía SEM
  // a indicação apesar do chip na tela. Uma vez por venda (id).
  const referralClearedForSaleRef = useRef<string | null>(null);
  useEffect(() => {
    if (!lastSale || lastSale.id === referralClearedForSaleRef.current) return;
    referralClearedForSaleRef.current = lastSale.id;
    matconReferral.clear();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastSale]);
  // "Nova venda" reabre o balcão do zero — o chip "Indicado por" some junto
  // com cliente/vendedora/cupom (setCart/setQuoteId já zeram
  // referredProfessionalId dentro de useCart; aqui só falta esquecer QUEM
  // era o profissional exibido no chip).
  // QA 23/09/2026: a busca também recomeça vazia (o "Tijolo" da venda
  // anterior grudava no "Piso" da próxima: "TijoloPiso").
  // 17/11/2026 (p-147): a venda concluída na frente, lida na hora (o bipe e
  // o Enter da tela final chegam no mesmo tique; quem começar a venda nova
  // primeiro zera isto, e o outro não começa outra por cima).
  const lastSaleRef = useRef(lastSale);
  lastSaleRef.current = lastSale;
  // C12: a condicional no Caixa. useRef/useQuery(enabled:false) quando a trava
  // está desligada ou a URL não traz condicional: nada de rede, nada na tela.
  const switchCompany = useAuthStore(s => s.switchCompany);
  const cond = useCondicionalNoCaixa({
    liberada: comClientesLiberado,
    rota: quoteRouteParams,
    companyId: company?.id,
    isDemo,
    temItens: cart.length > 0,
    limpar: () => newSale({ manterGuarda: true }),
    retomar: retomarGuardada,
    produtos: products as any,
    addToCart,
    selectCustomer,
    trocarDeLoja: switchCompany,
  });
  condControle.current = cond.ativa ? { naVenda: cond.naVenda, aoErro: cond.aoErro, aoVender: cond.aoVender } : null;
  const condTravada = cond.ativa;
  /** Peça da condicional não muda no Caixa: avisa e não faz. */
  function avisarTravada(mensagem: string = TCOND.travado) { toast.info(mensagem); }

  // Venda no lugar de uma mudança à mão: carrinho livre, só não se mistura com
  // o que vira outra coisa (orçamento, pedido, comanda, condicional, OS).
  const mudanca = useVendaNoLugarNoCaixa({
    rota: quoteRouteParams,
    companyId: company?.id,
    usuarioId: user?.id,
    isDemo,
    temItens: !nadaNaVenda || itensDaProximaVenda.length > 0,
    itens: cart,
    guardar: guardarVendaDaTela,
    limpar: () => newSale({ manterGuarda: true, novaChave: true }),
    retomar: retomarGuardada,
    addToCart, setQty,
    produtos: products as any[], carregandoProdutos: !!carregandoProdutos,
    trocarDeLoja: switchCompany,
  });
  mudancaControle.current = mudanca.controle;
  const vendaPresa = cond.ativa || mudanca.ativa;
  /** Até o produto entrar no carrinho, nada mais entra nem se conclui. */
  function esperandoAMudanca(): boolean {
    if (!mudanca.ativa || mudanca.estado === "pronta") return false;
    toast.info(mudanca.aviso || TEXTOS_DA_MUDANCA.naoPronta);
    return true;
  }

  // ── Quantidade antes do produto (31/12/2026, utils/quantidadeNaBusca) ────
  // Só com teclado. No toque e no Caixa de uma mão a busca é a de sempre e o
  // asterisco é um caractere como outro.
  const temTeclado = useTemTeclado();
  const [naUmaMao, setNaUmaMao] = useState(false);
  const quantidadeLigada = temTeclado && !naUmaMao;
  const selo = useSeloDaQuantidade({ ligado: quantidadeLigada, lojaId: company?.id });
  /** Nenhuma quantidade fica esperando: nem no selo, nem escrita no campo ("3*"). */
  function soltarQuantidade() {
    selo.guardar(null);
    if (quantidadeLigada) setQuery((q) => (q.indexOf("*") >= 0 ? "" : q));
  }
  // Venda concluída, outra loja ou Caixa de uma mão: não passa adiante.
  useEffect(() => {
    selo.guardar(null);
    setQuery((q) => (temTeclado && q.indexOf("*") >= 0 ? "" : q));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!lastSale, company?.id, quantidadeLigada]);

  function newSale(opts?: { manterGuarda?: boolean; manterVales?: boolean; novaChave?: boolean }) {
    soltarQuantidade();
    receber.zerar(); // a forma escolhida nunca passa para a venda seguinte
    lastSaleRef.current = null;
    valeNoCaixa.reiniciar();
    matconReferral.clear();
    rawNewSale(opts);
    setQuery("");
  }

  // ── Venda recuperada (14/10/2026) ───────────────────────────────────────
  // O useCart restaurou a venda guardada ao abrir o Caixa: a faixa do topo
  // mostra quantos itens voltaram e, se algum preço de tabela mudou no
  // catálogo desde então, pede para conferir os valores (só avisa; o preço
  // do carrinho segue o que o lojista tinha). "Limpar" é a Nova venda.
  const avisoVendaRecuperada = useMemo(() => {
    if (!vendaRecuperada || cart.length === 0) return null;
    return {
      itens: vendaRecuperada.itens.length,
      conferirValores: algumPrecoMudou(vendaRecuperada.itens, products as any),
    };
  }, [vendaRecuperada, cart.length, products]);

  // ── Comandas (09/10/2026) ───────────────────────────────────────────────
  // "Adicionar à comanda" manda o carrinho para a comanda N; "Fechar
  // comanda" traz o consumo de volta e a venda segue normal. Só com
  // pdv_settings.comanda_enabled; desligada, nada disso aparece.
  const comandaEnabled = lerComandaEnabled(pdvSettings);
  const comandas = useComandaNoCaixa({
    companyId: company?.id,
    enabled: comandaEnabled,
    isDemo,
    cart,
    comanda: comandaNoCarrinho,
    setComanda,
    // O vale-presente à venda não vai para a comanda: fica no carrinho.
    limpar: () => newSale({ manterVales: true }),
    addToCart,
    setQty,
    products,
    dividir: dividirPagamento,
    pronto: !!user?.id && !carregandoProdutos && !isProcessing,
    aoPorNoCarrinho: rolarAteOCarrinho,
  });
  // 17/10/2026 (tc-02): quantas estão abertas, para o "Comandas (N)" do
  // rodapé. Mesma chave do painel e dos modais.
  const comandasAbertas = useComandasAbertas(company?.id, comandaEnabled && !isDemo);
  const comandasAbertasCount = comandasAbertas.data?.comandas?.length ?? 0;

  // ── Salão (16/12/2026, Adegas e Bares fase 1) ──────────────────────────
  // A conta da mesa abre o Caixa com ?comanda=N&taxa=10|0 ("Cobrar no
  // Caixa") ou &modo=dividir ("Dividir"). Uma vez por número: depois a URL
  // fica limpa, para o voltar/recarregar não cobrar de novo. Sem comandas
  // ligadas, o parâmetro não vale nada.
  //
  // 21/12/2026 (QA qa-ad-01: os dois botões abriam o Caixa vazio, e pelo
  // endereço recarregado funcionava). A URL era limpa na hora, na primeira
  // montagem; se o Caixa monta de novo na chegada (o que já aconteceu com o
  // ?quote=, hooks/useOrcamentoNoCaixa), a montagem que fica achava a URL
  // sem a comanda, e a busca da primeira caía numa tela que já tinha saído.
  // Agora é o desenho do orçamento: só a montagem viva aplica, e a URL só é
  // limpa depois que a comanda está no carrinho (Cobrar; ou a busca falhou,
  // com aviso: tocar de novo na mesa vale) ou depois que o
  // modal de dividir aberto pela mesa fecha. URL sem comanda: o próximo
  // ?comanda= vale de novo, mesmo sendo o mesmo número.
  const comandaDaMesa = numeroDaComanda(quoteRouteParams.comanda);
  const comandaDaMesaFeita = useRef<string | null>(null);
  const dividirDaMesa = useRef<"esperando" | "aberto" | null>(null);
  function limparUrlDaMesa() {
    try { router.setParams({ comanda: undefined, taxa: undefined, modo: undefined } as any); } catch {}
  }
  useEffect(() => {
    if (!comandaDaMesa) { comandaDaMesaFeita.current = null; return; }
    if (!comandaEnabled || !company?.id || isDemo) return;
    const marca = company.id + ":" + comandaDaMesa + ":" + (quoteRouteParams.taxa || "") + ":" + (quoteRouteParams.modo || "");
    if (comandaDaMesaFeita.current === marca) return;
    comandaDaMesaFeita.current = marca;
    const taxaPct = quoteRouteParams.taxa === String(TAXA_DE_SERVICO_PCT) ? TAXA_DE_SERVICO_PCT : 0;
    const modo = quoteRouteParams.modo === "dividir" ? "dividir" : "tudo";
    let vivo = true;
    let terminou = false;
    if (modo === "dividir") dividirDaMesa.current = "esperando";
    comandas.cobrarDaMesa(comandaDaMesa, taxaPct, modo, {
      vivo: () => vivo,
      aoTerminar: () => { terminou = true; limparUrlDaMesa(); },
    });
    if (modo === "dividir") terminou = true;
    return () => {
      vivo = false;
      if (!terminou) comandaDaMesaFeita.current = null;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [comandaDaMesa, comandaEnabled, company?.id, isDemo]);
  // Dividir: a URL sai quando o modal aberto pela mesa fecha (cobrou ou desistiu).
  useEffect(() => {
    if (comandas.showFechar && dividirDaMesa.current === "esperando") dividirDaMesa.current = "aberto";
    else if (!comandas.showFechar && dividirDaMesa.current === "aberto") { dividirDaMesa.current = null; limparUrlDaMesa(); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [comandas.showFechar]);

  // ── Frete no Caixa (30/10/2026, utils/frete) ────────────────────────────
  // Só com pdv_settings.frete_enabled. A seção abre pelo atalho "Frete" (ou
  // sozinha quando a venda guardada volta com frete) e fecha ao tirar o
  // valor ou ao esvaziar o carrinho. O cliente da entrega é o da venda.
  // C12: a venda da condicional é só as peças dela (o frete é uma linha sem produto).
  const freteEnabled = lerFreteEnabled(pdvSettings) && !cond.ativa;
  // ── Condicional a partir do Caixa (29/11/2026, pedido do Caio) ───────────
  // Opções › Condicional: só com o interruptor "Venda condicional" da loja ligado
  // (Políticas do Caixa), a trava CONDICIONAL_LIBERADA e o módulo vendas.condicionais
  // (utils/condicionalDoCaixa.ts). Desligado, o rodapé é o de sempre.
  const { visivel: condicionalAcesso } = useCondicionalAcesso();
  const condicionalNoMenu = condicionalNoMenuDoCaixa({
    liberadaComModulo: condicionalAcesso, settings: pdvSettings as any, companyId: company?.id, consolidado: !!consolidatedView, isDemo,
    // Comanda sendo cobrada: a opção some (a comanda ficaria aberta com as mesmas peças).
    comandaNoCarrinho: !!comandaNoCarrinho,
  });
  const [showCondicional, setShowCondicional] = useState(false);
  const [condicionalGuardada, setCondicionalGuardada] = useState<{ id: string; numero: string; cliente: string | null; companyId: string; pecas: number; due: string | null } | null>(null);
  useEffect(() => { if (!condicionalNoMenu && showCondicional) setShowCondicional(false); }, [condicionalNoMenu, showCondicional]);
  /** O aviso de que a condicional foi guardada, e as listas que mudaram. */
  function mostrarCondicionalGuardada(c: any, nome: string | null) {
    setCondicionalGuardada({
      id: idDaCondicionalGuardada(c) || "", numero: c?.numero_exibicao || "", cliente: c?.customer_name || nome || null, companyId: company?.id || "",
      pecas: Array.isArray(c?.items) ? c.items.length : 0, due: c?.due_date || null,
    });
    if (company?.id) {
      qc.invalidateQueries({ queryKey: ["products", company.id] });
      qc.invalidateQueries({ queryKey: ["condicionais"] });
    }
  }
  const [freteAberto, setFreteAberto] = useState(false);
  useEffect(function() { if (cart.length === 0) setFreteAberto(false); }, [cart.length]);
  const freteOpen = freteEnabled && (freteAberto || frete > 0 || freteValor.length > 0);

  // ── Entrega da venda com frete (09/11/2026, utils/entregaDaVenda) ──────
  // "Finalizar venda" com frete e sem endereço abre, ANTES do pagamento,
  // "Para onde vai a entrega?" (cliente sem endereço) ou "Quem recebe a
  // entrega?" (sem cliente). "Voltar" fecha e o carrinho fica como estava;
  // o que foi digitado fica no rascunho. "Salvar e continuar" guarda a
  // entrega e retoma o Finalizar (num efeito, para ler o cliente novo).
  // 10/11/2026 (incidente): perguntar não é exigir. "Seguir sem
  // identificar" (dispensarEntrega) retoma o Finalizar sem entrega.
  const [pedidoDeEntrega, setPedidoDeEntrega] = useState<PedidoDeEntrega | null>(null);
  const [rascunhoDaEntrega, setRascunhoDaEntrega] = useState<EntregaDaVenda | null>(null);
  const [cadastroSemEndereco, setCadastroSemEndereco] = useState<string | null>(null);
  const [retomarFinalizar, setRetomarFinalizar] = useState(0);
  const clienteDaVenda = selectedCustomerId ? customers.find(c => c.id === selectedCustomerId) || null : null;
  const clienteTemEndereco = !!clienteDaVenda?.hasAddress && cadastroSemEndereco !== selectedCustomerId;
  useEffect(function() { if (!(frete > 0)) setEntrega(null); }, [frete]);
  useEffect(function() { if (cart.length === 0) setRascunhoDaEntrega(null); }, [cart.length]);
  // Venda com entrega pode ter criado cliente ou endereço: a lista recarrega.
  useEffect(function() {
    if (lastSale && lastSale.entrega) qc.invalidateQueries({ queryKey: ["customers"] });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastSale]);

  // ── Produto vencido (perfumaria, fase 1, 18/12/2026) ──────────────────
  // Lê a rota do Caixa ao abrir e de novo depois de cada venda (a venda
  // consome os lotes). Controle desligado: a query nem existe.
  const loteNoCaixa = loteValidadeLigado(pdvSettings as any, (company as any)?.segment ?? null);
  const modoDoVencido = modoVencidoNoCaixa(pdvSettings as any);
  const vencidosDoCaixa = useQuery({
    queryKey: ["validades-caixa", company?.id],
    queryFn: () => validadesApi.doCaixa(company!.id),
    enabled: loteNoCaixa && !!company?.id && !isDemo && !consolidatedView,
    staleTime: 60000,
    refetchOnMount: "always",
    retry: 1,
  });
  const mapaVencidos = useMemo(() => mapaDoVencido(loteNoCaixa ? vencidosDoCaixa.data : null), [loteNoCaixa, vencidosDoCaixa.data]);
  // 29/12/2026 (qa-pf-01): o que os kits com item vencido levam, para somar
  // com o mesmo item avulso. Sem kit assim, nenhuma chamada.
  const kitsVencidos = useMemo(() => kitsComVencido(mapaVencidos), [mapaVencidos]);
  const itensDosKits = useQuery({
    queryKey: [KIT_QUERY_KEY, company?.id, "itens", kitsVencidos],
    queryFn: () => lerItensDosKits(company!.id, kitsVencidos),
    enabled: loteNoCaixa && !!company?.id && kitsVencidos.length > 0,
    staleTime: 5 * 60000,
  }).data;
  useEffect(function() {
    if (!lastSale || !loteNoCaixa || !company?.id) return;
    qc.invalidateQueries({ queryKey: ["validades-caixa", company.id] });
    qc.invalidateQueries({ queryKey: ["validades"] });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastSale]);
  // Item que saiu do carrinho (ou carrinho vazio) volta a perguntar.
  useEffect(function() { limparConferidos(vencidoConferido.current, cart as any, itensDosKits); }, [cart, itensDosKits]);
  /** Lançar mais uma unidade pega lote vencido? Abre o aviso e devolve true
   *  (quem chama para; "A embalagem está no prazo" segue com `vender`). */
  function perguntarSeVencido(productId: string, variantId: string | null, nome: string, vender: () => void, entra: number = 1): boolean {
    return perguntarVencidoPelaChave(chaveDoVencido(String(productId), variantId), nome, entra, vender);
  }
  function perguntarVencidoPelaChave(chave: string, nome: string, entra: number, vender: () => void): boolean {
    if (!loteNoCaixa || mapaVencidos.size === 0 || !(entra > 0)) return false;
    const v = vencidoAoLancar({ modo: modoDoVencido, conferidos: vencidoConferido.current, chave, nome: nome || "", entra, cart: cart as any, mapa: mapaVencidos, kits: itensDosKits });
    if (!v) return false;
    // O kit pode levar dois itens vencidos: conferido um, pergunta do outro.
    const seguir = () => { if (!perguntarVencidoPelaChave(chave, nome, entra, vender)) vender(); };
    setAvisoVencido({ nome: v.nome, lote: v.item.lote || null, validade: v.item.validade || null, modo: modoDoVencido, chave: v.chave, vender: seguir });
    return true;
  }
  /** 21/12/2026 (qa-pf-01): o "+" e a quantidade digitada no carrinho
   *  perguntam como o bipe e o toque. `entra` = quantas unidades a mais. */
  function perguntarSeVencidoNaLinha(id: string, entra: number, vender: () => void): boolean {
    const linha = (cart as any[]).find((i) => i.productId === id);
    return perguntarVencidoPelaChave(chaveDaLinha(id), linha?.name || "", entra, vender);
  }
  /** 29/12/2026 (qa-pf-01): antes de cobrar, o mesmo aviso para o que entrou
   *  de uma vez (comanda, orçamento, ordem, venda recuperada). Só no "Só
   *  avisar": no "Não deixar vender" quem recusa a venda é o servidor. As
   *  peças da condicional e da venda no lugar já saíram do estoque. */
  function perguntarVencidoAoFinalizar(): boolean {
    if (!loteNoCaixa || modoDoVencido === "trava" || vendaPresa) return false;
    const v = primeiroVencidoSemConferir(cart as any[], mapaVencidos, vencidoConferido.current, itensDosKits);
    if (!v) return false;
    setAvisoVencido({ nome: v.nome, lote: v.item.lote || null, validade: v.item.validade || null, modo: modoDoVencido, chave: v.chave, vender: handleFinalize });
    return true;
  }
  function confirmarEntrega(e: EntregaDaVenda, cliente?: { id: string; name: string; phone?: string | null } | null) {
    if (cliente) selectCustomer(cliente.id, cliente.name, cliente.phone || null);
    if (cliente && cadastroSemEndereco === cliente.id) setCadastroSemEndereco(null);
    setEntrega(e);
    setEntregaDispensada(false);
    setRascunhoDaEntrega(null);
    setPedidoDeEntrega(null);
    setRetomarFinalizar(n => n + 1);
  }
  // 10/11/2026 (incidente, decisão do Caio): identificar é opcional.
  // "Seguir sem identificar" / "Seguir sem endereço" vai para o pagamento
  // com o frete cobrado, sem entrega vinculada e sem delivery_check. O
  // modal não abre de novo nesta venda (zera com o carrinho). Se a pessoa
  // já tinha escolhido um cliente na busca, ele fica na venda.
  function dispensarEntrega(cliente?: { id: string; name: string; phone?: string | null } | null) {
    if (cliente) selectCustomer(cliente.id, cliente.name, cliente.phone || null);
    setEntrega(null);
    setEntregaDispensada(true);
    setRascunhoDaEntrega(null);
    setPedidoDeEntrega(null);
    setRetomarFinalizar(n => n + 1);
  }
  function voltarDaEntrega(rascunho: EntregaDaVenda | null) {
    setRascunhoDaEntrega(rascunho);
    setPedidoDeEntrega(null);
  }

  // ── Matcon M1 — Caixa abre orçamento convertido (`?quote={id}`) ─────────
  // A esteira de Orçamentos manda pra cá com `?quote=<id>` depois de
  // "Virar pedido". A busca, a proteção contra montar duas vezes e o aviso
  // único moram em hooks/useOrcamentoNoCaixa.ts (QA 23/09/2026: eram 4
  // avisos e um GET /quotes/undefined); aqui só dizemos COMO o orçamento
  // vira carrinho. Sem Matcon ou sem `?quote`, nada acontece.
  useOrcamentoNoCaixa({
    quoteParam: quoteRouteParams.quote,
    editParam: quoteRouteParams.edit,
    companyId: company?.id,
    enabled: matcon.matcon_enabled,
    aplicar: (quote, { editando }) => {
      // Editando, o carrinho tem que ser o orçamento e mais nada: o que
      // estava no balcão (o Caixa guarda o carrinho entre visitas) iria
      // parar dentro dele ao salvar.
      if (editando) rawNewSale();
      quote.items.forEach((it, idx) => {
        // 30/12/2026: a linha só com o valor, guardada num orçamento, volta como
        // venda sem cadastro: "sem descrição" nunca vira o nome dela na nota.
        if (!it.product_id && it.name === SEM_DESCRICAO && Number(it.unit_price) > 0 && vendaSemCadastroLigada(pdvSettings)) {
          adicionarSemCadastro({ nome: null, valor: Number(it.unit_price), quantidade: Number(it.quantity) || 1 });
          return;
        }
        // Item sem product_id (avulso, digitado no orçamento) ganha uma
        // chave sintética só pra existir no carrinho — não bate com
        // nenhum produto do catálogo, então não soma quantidade com
        // nada que já esteja lá.
        const key = it.product_id || ("orcamento-" + quote.id + "-" + idx);
        // Preço no cartão: o unit_price do orçamento é o preço no
        // dinheiro; o do cartão sai do card_price/% do produto (mesma
        // proporção quando o preço do orçamento é outro).
        const doCatalogo = it.product_id ? products.find(p => p.id === it.product_id) : undefined;
        addToCart({
          id: key, name: it.name, price: it.unit_price, unit: it.unit || undefined,
          cardPrice: doCatalogo?.cardPrice ?? null,
          refPrice: doCatalogo ? doCatalogo.price : undefined,
          notaFiscal: doCatalogo?.notaFiscal ?? null, // "Sai em" (migration 442)
        });
        setQty(key, it.quantity);
      });
      if (quote.customer_id) {
        selectCustomer(quote.customer_id, quote.customer_name || null, quote.customer_phone || null);
      }
      setQuoteId(quote.id); // vai como quote_id no POST da venda (M1)
      if (editando) {
        // O desconto do orçamento volta como desconto em R$ — sem isto,
        // salvar a edição apagaria o desconto que o cliente já viu.
        if (quote.discount > 0) {
          setDiscountType("R$");
          setDiscountValue(quote.discount.toFixed(2).replace(".", ","));
        }
        setEditingQuote({ id: quote.id, number: quote.number, customerId: quote.customer_id || null });
      }
    },
  });

  // ── p-208 (23/11/2026): OS de ótica SEM sinal vai ao carrinho ──────────
  // A OS aberta sem sinal não tem venda nenhuma: o Caixa cobra como venda
  // nova (a primeira e única) e, na tela final, "Entregar e imprimir" vincula
  // a OS a ela (OsActions). A armação do estoque entra com o product_id e
  // baixa o estoque agora; lente e montagem entram como item avulso, com
  // chave sintética (mesmo idioma do orçamento acima). A OS COM sinal nunca
  // passa por aqui: o saldo dela é recebido na faixa, sem venda nova.
  //
  // 19/12/2026 (Mecânica, fase 1): a OS de veículo manda as linhas já como o
  // Caixa cobra (caixa.itens do servidor, utils/veiculos.linhasDoCarrinho):
  // mão de obra e feito fora chegam com unit 'srv' e nota 'nfse' e saem da
  // NFC-e; a peça do cliente nem chega. Sem os dois campos (ótica), igual a
  // antes: a nota vem do cadastro.
  function lancarOsNoCarrinho(osId: string, itens: { description: string; product_id?: string | null; quantity: number | string; unit_price: number | string; unit?: string | null; notaFiscal?: NotaFiscal | null; chave?: string }[]) {
    if (condTravada) { avisarTravada(); return; }
    if (mudanca.ativa) { toast.info(TEXTOS_DA_MUDANCA.semMistura); return; }
    // 21/12/2026 (qa-me-01): a venda leva service_order_ids com esta ordem
    // (useCart) e já nasce ligada a ela; entregar na tela final é opcional.
    // `chave`: a mesma peça com dois preços na ordem do carro (utils/veiculos).
    const chaveDe = (it: (typeof itens)[number], idx: number) => it.chave || it.product_id || ("os-" + osId + "-" + idx);
    registrarOrdemNoCarrinho(osId, itens.map(chaveDe));
    itens.forEach((it, idx) => {
      const key = chaveDe(it, idx);
      const doCatalogo = it.product_id ? products.find(p => p.id === it.product_id) : undefined;
      addToCart({
        id: key, name: it.description, price: Number(it.unit_price) || 0,
        cardPrice: doCatalogo?.cardPrice ?? null,
        refPrice: doCatalogo ? doCatalogo.price : undefined,
        unit: it.product_id ? undefined : (it.unit || undefined),
        notaFiscal: doCatalogo?.notaFiscal ?? (it.product_id ? null : (it.notaFiscal ?? null)),
      });
      setQty(key, Number(it.quantity) || 1);
    });
  }

  // 29/12/2026 (qa-me-02): "Cobrar no Caixa" na ordem do carro abre o Caixa
  // por ?ordem=, já com o cliente e os itens. Só na oficina com OS ligada.
  const osDeCarro = osDeVeiculoLigada((company as any)?.segment ?? null, (pdvSettings as any)?.os_enabled);
  const ordemNoCaixa = useOrdemNoCaixa({
    ordemParam: quoteRouteParams.ordem,
    companyId: company?.id,
    ligado: osDeCarro && !isDemo,
    pronto: !!user?.id && !carregandoProdutos && !isProcessing && itensDaProximaVenda.length === 0,
    vendaPresa,
    temVenda: !nadaNaVenda,
    ordensNoCarrinho: ordensNaVenda,
    limpar: () => newSale(),
    selectCustomer,
    lancar: (osId, itens) => { lancarOsNoCarrinho(osId, itens); rolarAteOCarrinho(); },
  });
  // A venda mudou a ordem (cobrada): a ficha e a caixa do cliente leem de novo.
  useEffect(() => {
    if (!lastSale || !osDeCarro) return;
    lerOrdensDeNovo(qc);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastSale]);

  // ── Viewport ──────────────────────────────────────────────────────────────
  const vp         = useViewport();
  const wide        = vp.wide;
  // Vale-presente fora de ordem lido por bipe: no celular a caixa do carrinho
  // fica abaixo da grade, então o motivo também aparece no topo.
  const avisoDoVale = valeNoCaixa.aviso;
  useEffect(() => {
    if (avisoDoVale && !avisoDoVale.noPainel && !wide) toast.info(textosDoAviso(avisoDoVale).titulo);
  }, [avisoDoVale, wide]);
  const productCols = productColumnsFor(vp);
  const cartWidth   = cartWidthFor(vp);

  // ── Ref do CartPanel (flyToCart) ────────────────────────────────────────────────
  const cartHeadRef = useRef<any>(null);
  // No celular o carrinho fica abaixo dos produtos: a mesa ou a ordem que
  // chega para cobrar leva a tela até ele. A espera é a de o carrinho crescer.
  function rolarAteOCarrinho() {
    if (wide || !IS_WEB) return;
    setTimeout(() => { cartHeadRef.current?.scrollIntoView?.({ behavior: "smooth", block: "start" }); }, 150);
  }

  // ── Refs dos seletores da ActionToolbar (29/08/2026) ───────────────────────
  // Os popovers de vendedora/cliente são estado interno do ActPerson. Em vez de
  // duplicar esse controle, o componente expõe um handle `open()` e o rodapé do
  // carrinho usa ele pra transformar os avisos de bloqueio em atalho.
  // Só um layout (wide OU mobile) monta por vez, então um ref por seletor basta.
  const sellerPickerRef   = useRef<PersonPickerHandle | null>(null);
  const customerPickerRef = useRef<PersonPickerHandle | null>(null);

  // ── Filtros / busca ──────────────────────────────────────────────────────────
  const [query,          setQuery]          = useState("");
  const [cat,            setCat]            = useState<string>("all");
  const [showOutOfStock, setShowOutOfStock] = useState(false);
  // 18/12/2026 (Perfumaria, fase 4): família escolhida nos chips ("all" = todas).
  const [familia, setFamilia] = useState<string>("all");

  // ── Estados de modais ────────────────────────────────────────────────────────
  const [showNewCustomer, setShowNewCustomer] = useState(false);
  // Quero essa: nome e telefone de quem reservou, já no cadastro rápido.
  const [inicialDoCadastro, setInicialDoCadastro] = useState<InicialDoCadastro | null>(null);
  // 03/11/2026 — Nova vendedora pelo seletor F2 (null = fechado; string =
  // aberto, com o nome já digitado).
  const [novaVendedora, setNovaVendedora] = useState<string | null>(null);
  const [pendingProduct,  setPendingProduct]  = useState<Product | null>(null);
  // 11/10/2026: o bipe não lança mais a variante direto — abre o seletor com
  // o tamanho bipado já marcado, para o lojista conferir e confirmar no Enter.
  const [pendingBipe, setPendingBipe] = useState<{ code: string; variantId?: string } | null>(null);
  const [showTroca,       setShowTroca]       = useState(false);
  // 13/10/2026 (vale-troca): QR do cupom bipado no Caixa — a Troca abre com
  // essa venda já carregada. Null = Troca aberta pelo botão, busca de sempre.
  const [valeTroca, setValeTroca] = useState<{ saleId: string } | null>(null);

  // ── Categorias ───────────────────────────────────────────────────────────────
  const categories = useMemo(() => {
    const map: Record<string, number> = {};
    for (const p of products) {
      const k = p.category || "Produtos";
      map[k] = (map[k] || 0) + 1;
    }
    return [
      { id: "all", label: "Todos", count: products.length },
      ...Object.keys(map).sort().map(k => ({ id: k, label: k, count: map[k] })),
    ];
  }, [products]);

  // Com "vender sem estoque" ligado o contador vai a zero de propósito: é ele
  // que decide se o botão "Mostrar zerados" aparece (app/(tabs)/pdv.tsx), e
  // nessa loja não há o que esconder.
  const outOfStockCount = useMemo(
    () => (vendeSemEstoque ? 0 : products.reduce((acc, p) => acc + (kitZeradoPorVencido(p, mapaVencidos) || produtoTemEstoque(p) ? 0 : 1), 0)),
    [products, vendeSemEstoque, mapaVencidos],
  );

  // ── Mapa olfativo (Perfumaria, fase 4) ──────────────────────────────────────
  // Só a frente perfumaria lê as fichas (uma chamada ao abrir o Caixa). Outras
  // frentes: a query nem existe, a busca e o filtro ficam como sempre.
  const olfativoNoCaixa = mapaOlfativoLigado((company as any)?.segment ?? null) && !isDemo && !consolidatedView;
  const fichasQuery = useQuery({
    queryKey: ["olfativo-fichas", company?.id],
    queryFn: () => olfativoApi.fichas(company!.id),
    enabled: olfativoNoCaixa && !!company?.id,
    staleTime: 60000,
    retry: 1,
  });
  const fichasOlfativas = useMemo(
    () => (olfativoNoCaixa ? mapaDasFichas(fichasQuery.data?.produtos) : {}),
    [olfativoNoCaixa, fichasQuery.data],
  );
  // Chips de família: só as famílias com produto; null = a linha não aparece.
  const familiasDoCaixa = useMemo(() => {
    if (!olfativoNoCaixa) return null;
    const lista = familiasComProduto(fichasOlfativas, products.map((p: any) => String(p.id)));
    if (lista.length === 0) return null;
    return [{ id: "all", label: "Todas", count: products.length }, ...lista];
  }, [olfativoNoCaixa, fichasOlfativas, products]);
  // A família escolhida sumiu (ficha mudou, loja trocou): volta para todas.
  useEffect(() => {
    if (familia !== "all" && !(familiasDoCaixa || []).some((f) => f.id === familia)) setFamilia("all");
  }, [familiasDoCaixa, familia]);

  // 31/12/2026: o que o campo quer dizer ("3*cabo") e a parte que procura ("cabo").
  const codigoNaLoja = (code: string) => produtosComCodigo(products as any[], code, company?.id).length > 0;
  const leituraDaBusca: LeituraDaBusca = quantidadeLigada ? lerBusca(query, codigoNaLoja) : { tipo: "produto", texto: query, n: null };
  const termo = quantidadeLigada ? termoDaBusca(query, leituraDaBusca) : query;
  const vendeMilheiro = useMemo(() => matcon.matcon_enabled && (products as any[]).some((p) => ehMilheiro(p.unit)), [matcon.matcon_enabled, products]);

  // ── Índice de busca ────────────────────────────────────────────────────────────
  // Perfumaria: a família e as notas da ficha entram no texto ("cedro" acha a linha).
  // Mecânica (fase 2): os códigos original e similares também (índice lido
  // uma vez; com 20 mil peças o mapa sobe em ~30 ms no computador, uma vez).
  const pecasDoCaixa = useIndiceDePecas({ query: termo });
  const indiceDePecas = pecasDoCaixa.ligado ? pecasDoCaixa.indice : null;
  const productIndex = useMemo(() => {
    const idx = new Map<string, string>();
    for (const p of products) {
      const olf = textoDaBusca(fichasOlfativas[(p as any).id]);
      const cod = indiceDePecas ? textoExtraDaPeca(indiceDePecas, String((p as any).id)) : "";
      const extra = olf && cod ? olf + " " + cod : olf || cod;
      idx.set((p as any).id, extra ? buildProductHaystack(p) + " " + extra : buildProductHaystack(p));
    }
    return idx;
  }, [products, fichasOlfativas, indiceDePecas]);

  // D2 (F0): filtro de categoria hierarquico. Escolher "Feminino" no PDV
  // tem que trazer o que esta em "Feminino > Calcados > Botas" -- senao a
  // arvore piora a vida de quem esta no caixa com o cliente na frente.
  // Igualdade exata vira pertencimento a subarvore; base sem arvore cai
  // no comportamento antigo. Ver utils/categoryFilter.ts.
  const catsAceitas = useMemo(
    () => (cat === "all" ? [] : expandirComDescendentes([cat], categoriasFlat)),
    [cat, categoriasFlat]
  );

  const filtered = useMemo(() => {
    const normQuery = normalizeText(termo);
    // Busca com carro: uma conta por busca (não por peça). null = a de sempre.
    const filtro = indiceDePecas ? filtroDaBusca(indiceDePecas, termo) : null;
    return products.filter(p => {
      const haystack = productIndex.get((p as any).id) ?? buildProductHaystack(p);
      const casaBusca = filtro
        ? matchesQuery(haystack, filtro.resto) && (filtro.ids.has(String((p as any).id)) || matchesQuery(haystack, filtro.termos))
        : matchesQuery(haystack, normQuery);
      return (
        casaBusca &&
        (catsAceitas.length === 0 || catsAceitas.includes(p.category)) &&
        (familia === "all" || fichasOlfativas[(p as any).id]?.familia === familia) &&
        (apareceParaVender(p, { mostrarZerados: showOutOfStock, vendeSemEstoque }) || kitZeradoPorVencido(p, mapaVencidos))
      );
    });
  }, [products, productIndex, termo, catsAceitas, familia, fichasOlfativas, showOutOfStock, vendeSemEstoque, indiceDePecas, mapaVencidos]);

  // 31/12/2026: no Caixa novo a página acompanha as colunas (mudarPorPagina). Na tela de hoje, 12.
  const [porPagina, setPorPagina] = useState(PAGE_SIZE);
  const { paginated, page, totalPages, total: filteredTotal, goTo, primeiro, irAoItem } =
    usePagination(filtered, porPagina, termo + cat + (showOutOfStock ? "1" : "0") + (familia === "all" ? "" : "|" + familia));

  // 17/11/2026 (p-156): com texto na busca, o primeiro resultado da página
  // fica destacado; ↑ ↓ trocam; Enter coloca ele na venda.
  const [destaque, setDestaque] = useState(0);
  const mudouSoOTamanho = useRef<string | null>(null);
  const ondeEstou = termo + "|" + cat + "|" + familia + "|" + showOutOfStock;
  useEffect(() => {
    const so = mudouSoOTamanho.current === ondeEstou + "|" + page;
    mudouSoOTamanho.current = null;
    if (!so) setDestaque(0);
  }, [termo, cat, familia, page, showOutOfStock]);
  const idxDestaque = termo.trim() ? indiceDoDestaque(destaque, paginated.length) : -1;
  // O produto que o Enter coloca agora: o do código exato ou o destacado.
  // null = quem sabe é o servidor (ou o código é de mais de um produto).
  const doEnter: Product | null = (() => {
    const t = termo.trim();
    if (!quantidadeLigada || !t) return null;
    const exatos = destaque === 0 || (leituraDaBusca.tipo === "produto" && leituraDaBusca.porCodigo) || leituraDaBusca.tipo === "faltaNumero"
      ? (produtosComCodigo(products as any[], t, company?.id) as Product[]) : [];
    if (exatos.length) return exatos.length === 1 ? exatos[0] : null;
    return decisaoDoEnter(t, t, paginated.length) === "adicionar" && idxDestaque >= 0 ? (paginated[idxDestaque] as Product) : null;
  })();
  // Com um código exato, o cartão destacado é o dele (o Enter coloca ele).
  const destaqueId = (doEnter && paginated.some((p) => p.id === doEnter.id) ? doEnter.id : null)
    ?? (idxDestaque >= 0 ? paginated[idxDestaque]?.id ?? null : null);
  /** A página mudou de tamanho: o destaque segue no mesmo produto. Se ele não couber na página que mantém o primeiro à vista, a página vai até ele. null = 12. */
  function mudarPorPagina(quantos: number | null) {
    const n = quantos || PAGE_SIZE;
    if (n === porPagina) return;
    setPorPagina(n);
    let pagina = Math.floor(primeiro / n);
    if (idxDestaque < 0) return;
    const destacado = (page - 1) * porPagina + idxDestaque;
    if (Math.floor(destacado / n) !== pagina) { pagina = Math.floor(destacado / n); irAoItem(destacado); }
    mudouSoOTamanho.current = pagina + 1 === page ? null : ondeEstou + "|" + (pagina + 1);
    setDestaque(destacado - pagina * n);
  }
  function moverDestaqueDaBusca(passo: number) {
    setDestaque(function(i) { return moverDestaque(i, passo, paginated.length); });
  }

  // "3*" fechado: vira o selo e o campo limpa. Espera o tempo do leitor: se
  // vier outra tecla colada atrás, é um código com asterisco, não quantidade.
  const seloPronto = leituraDaBusca.tipo === "quantidade" && leituraDaBusca.pronta && !conferirNumero(leituraDaBusca.n, vendeMilheiro) ? leituraDaBusca.n : null;
  useEffect(() => {
    if (seloPronto === null) return;
    const t = setTimeout(() => { selo.guardar(seloPronto); setQuery(""); }, OCIOSO_MS);
    return () => clearTimeout(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seloPronto, query]);

  /** O que aparece embaixo do campo antes do Enter: a prévia, a pergunta ou o erro. */
  const previaDaBusca: PreviaDaBusca | null = (() => {
    if (!quantidadeLigada) return null;
    if (selo.aviso) return { tipo: "erro", texto: selo.aviso };
    const l = leituraDaBusca;
    if (l.tipo === "vazio") return null;
    if (l.tipo === "faltaNumero") {
      return { tipo: "pergunta", texto: l.codigo ? TEXTOS_DA_QUANTIDADE.quantasDe(doEnter?.name || l.codigo) : TEXTOS_DA_QUANTIDADE.quantasDoProximo };
    }
    if (l.tipo === "quantidade") {
      const erro = conferirNumero(l.n, vendeMilheiro);
      return erro ? { tipo: "erro", texto: erro }
        : { tipo: "produto", titulo: TEXTOS_DA_QUANTIDADE.doProximo(escreverNumero(l.n)), acao: TEXTOS_DA_QUANTIDADE.enterConfirma };
    }
    const n = l.n ?? selo.selo;
    if (!doEnter) {
      // Sem produto à vista, só o número errado já pode ser dito.
      const erro = l.n === null ? null : conferirNumero(l.n, vendeMilheiro);
      return erro ? { tipo: "erro", texto: erro } : null;
    }
    const c = n === null ? { ok: true as const, qty: 1 } : conferirQuantidade(n, doEnter, matcon.matcon_enabled);
    if (!c.ok) return { tipo: "erro", texto: c.erro };
    const titulo = n === null && ehMilheiro(doEnter.unit) ? doEnter.name : tituloDaPrevia(n ?? 1, doEnter, matcon.matcon_enabled);
    // Com tamanho ou cor o preço pode mudar: o Enter abre a escolha.
    if (doEnter.has_variants) return { tipo: "produto", titulo, acao: TEXTOS_DA_QUANTIDADE.enterEscolhe };
    const preco = promoDoItem(doEnter as any)?.por ?? doEnter.price;
    return { tipo: "produto", titulo, valor: Math.round(preco * c.qty * 100) / 100, acao: TEXTOS_DA_QUANTIDADE.enterColoca };
  })();

  const qtyById = useMemo(() => {
    const m: Record<string, number> = {};
    for (const it of cart) {
      const base = it.productId.split("__")[0].replace(/~c[0-9]+$/, "");
      m[base] = (m[base] || 0) + it.qty;
    }
    return m;
  }, [cart]);

  // 18/12/2026 (Perfumaria, fase 5): ids do carrinho na ordem em que
  // entraram (sem repetir) para o "Parecido com" / "Combina com a compra", e
  // se algum tem ficha olfativa. Fora da perfumaria fica vazio.
  const idsDoCarrinho = useMemo(() => {
    if (!olfativoNoCaixa) return [] as string[];
    const out: string[] = [];
    const vistos = new Set<string>();
    for (const it of cart) {
      const b = String(it.productId).split("__")[0].replace(/~c[0-9]+$/, "");
      if (!vistos.has(b)) { vistos.add(b); out.push(b); }
    }
    return out;
  }, [olfativoNoCaixa, cart]);
  const perfumeNoCarrinho = idsDoCarrinho.some((id) => !!fichasOlfativas[id]);

  // ── Handlers ────────────────────────────────────────────────────────────────

  function pickCustomerWithPhone(v: { id: string; name: string } | null) {
    if (!v) { selectCustomer(null, null, null); return; }
    const c = customers.find(c => c.id === v.id);
    selectCustomer(v.id, v.name, c?.phone || null);
  }

  // 01/12/2026: código gravado em mais de um produto — a pessoa escolhe.
  const [avisandoChegada, setAvisandoChegada] = useState(false);
  const [escolhaDoCodigo, setEscolhaDoCodigo] = useState<{ code: string; produtos: Product[]; vez: Vez } | null>(null);
  function lancarDoCodigo(p: Product, code: string, vez: Vez) {
    if (p.has_variants) abrirEscolha(p, { code }, vez);
    else handleAddProduct(p, undefined, "grade", vez);
  }
  /** Quantas entram deste produto. null = não serve: avisa, devolve e nada entra. */
  function quantasEntram(p: { name?: string | null; unit?: string | null }, vez: Vez): number | null {
    if (vez.n === null) return 1;
    const c = conferirQuantidade(vez.n, p, matcon.matcon_enabled);
    if (c.ok) return c.qty;
    vez.devolver();
    selo.avisar(c.erro);
    return null;
  }
  /** O clique na grade leva o selo ou o que está escrito no campo ("3*cabo"),
   *  como a prévia diz. */
  function vezDoClique(): Vez {
    const vez = selo.pegar();
    const l = leituraDaBusca;
    if ((l.tipo !== "produto" && l.tipo !== "quantidade") || l.n === null) return vez;
    const digitado = query;
    setQuery("");
    return selo.daVez(l.n, () => setQuery((q) => q || digitado));
  }
  // A quantidade espera junto com a escolha do tamanho ou da cor. Fechar sem
  // escolher devolve ela ao selo.
  const vezDaEscolha = useRef<Vez>(SEM_QUANTIDADE);
  function abrirEscolha(p: Product, bipe: { code: string; variantId?: string } | null, vez: Vez) {
    if (quantasEntram(p, vez) === null) return;
    vezDaEscolha.current = vez;
    setPendingBipe(bipe);
    setPendingProduct(p);
  }

  const scanFeedbackTimerRef = useRef<any>(null);
  function flashScanFeedback(code: string) {
    setLastScannedCode(code);
    if (scanFeedbackTimerRef.current) clearTimeout(scanFeedbackTimerRef.current);
    scanFeedbackTimerRef.current = setTimeout(() => {
      setLastScannedCode(null);
      scanFeedbackTimerRef.current = null;
    }, 800);
  }
  useEffect(
    () => () => { if (scanFeedbackTimerRef.current) clearTimeout(scanFeedbackTimerRef.current); },
    [],
  );

  // 17/11/2026 (Pedido, A4): lançar esta peça invade a reserva? Pergunta
  // "Não vender / Vender mesmo assim" e devolve true (quem chama para e o
  // aviso lança se ela quiser). Sem reserva devolve false e nada muda. Nunca
  // trava a venda.
  // 31/12/2026: a reserva feita pelo link "Quero essa" pergunta também, sem
  // depender da trava do Pedido. `propria` é a reserva que está virando venda.
  type PecaDoAviso = { id: string; name?: string; reservedQty?: number; reservedByVariant?: Record<string, number>; outQty?: number; outByVariant?: Record<string, number> } & ComLink;
  // A última leitura de cada peça lançada: o carrinho não guarda o estoque, e o
  // "+" precisa dele.
  const pecasLancadas = useRef(new Map<string, { produto: PecaDoAviso; estoque: number }>());
  function perguntarSeReservado(
    produto: PecaDoAviso | null | undefined,
    variantId: string | null,
    estoque: number,
    vender: () => void,
    propria?: string,
    entra: number = 1,
  ): boolean {
    if (!produto) return false;
    pecasLancadas.current.set(variantId ? produto.id + "__" + variantId : produto.id, { produto, estoque });
    if (perguntarSeSeparado(produto, variantId, estoque, vender, entra)) return true;
    return perguntarSeReservadoPeloLink(produto, variantId, estoque, entra, vender, propria);
  }
  /** Livres = estoque − pedido − com clientes − reservas do link de outras vendas. Falta por causa do link: o texto é o dele. */
  function perguntarSeReservadoPeloLink(produto: PecaDoAviso, variantId: string | null, estoque: number, adicionar: number, vender: () => void, propria?: string): boolean {
    const linha = variantId ? produto.id + "__" + variantId : produto.id;
    const outras = reservaRef.current?.outras(produto, variantId, linha, reservasNoCarrinho, propria);
    if (!outras?.total) return false;
    const separado = reservadoDoProduto(produto, reservaLiberada, variantId) + comClientesDoProduto(produto, comClientesLiberado, variantId);
    const noCarrinho = cart.filter(i => i.productId === linha).reduce((t, i) => t + (Number(i.qty) || 0), 0);
    if (!vendaInvadeReserva({ estoque, reservado: separado + outras.total, noCarrinho, adicionar })) return false;
    setAvisoReserva({ nome: produto.name || "", estoque, reservado: outras.total, doLink: avisoDoLink(outras, estoque, moda), vender });
    return true;
  }
  /** O "+" e a quantidade digitada no carrinho. Peça que não passou por aqui nesta visita (venda recuperada) só pergunta se estiver na lista. */
  function perguntarDoLinkNaLinha(linha: string, entra: number, vender: () => void): boolean {
    if (!(entra > 0)) return false;
    const [produtoId, variantId = null] = linha.split("__");
    const lancada = pecasLancadas.current.get(linha);
    const naLista = (products as any[]).find((p) => p.id === produtoId);
    const produto = naLista || lancada?.produto;
    const estoque = variantId || !naLista ? lancada?.estoque : naLista.stock;
    if (!produto || estoque == null) return false;
    return perguntarSeReservadoPeloLink(produto, variantId, estoque, entra, vender);
  }
  function perguntarSeSeparado(produto: PecaDoAviso, variantId: string | null, estoque: number, vender: () => void, adicionar: number = 1): boolean {
    const reservado = reservadoDoProduto(produto, reservaLiberada, variantId);
    const comClientes = comClientesDoProduto(produto, comClientesLiberado, variantId);
    if (!(reservado > 0) && !(comClientes > 0)) return false;
    const chave = variantId ? produto.id + "__" + variantId : produto.id;
    const noCarrinho = cart.filter(i => i.productId === chave).reduce((t, i) => t + (Number(i.qty) || 0), 0);
    // C13: a peça consta com cliente e não sobra outra livre (provável devolução
    // não registrada). Vem antes do aviso da reserva; nunca trava.
    if (vendaInvadeComClientes({ estoque, comClientes, reservado, noCarrinho, adicionar })) {
      setAvisoComClientes({ nome: produto.name || "", estoque, comClientes, vender });
      return true;
    }
    if (!(reservado > 0)) return false;
    if (!vendaInvadeReserva({ estoque, reservado, noCarrinho, adicionar })) return false;
    setAvisoReserva({ nome: produto.name || "", estoque, reservado, vender });
    return true;
  }

  // ── Quero essa (31/12/2026, hooks/useReservaNoCaixa) ───────────────────
  // A folha das reservas mora no cartão; aberta, segura o leitor e os atalhos.
  const [folhaDasReservas, setFolhaDasReservas] = useState(false);
  // 31/12/2026: a confirmação de "Entregar o mimo" (cartão fidelidade), do mesmo jeito.
  const [entregandoMimo, setEntregandoMimo] = useState(false);
  // 31/12/2026: uma folha do Caixa de uma mão (pagamento, peças, valor, busca), do mesmo jeito.
  const [folhaDeUmaMao, setFolhaDeUmaMao] = useState(false);
  const moda = useFrenteDeModa();
  const reservaNoCaixa = useReservaNoCaixa({
    companyId: company?.id,
    barrada: () => {
      if (condTravada) { avisarTravada(); return true; }
      if (mudanca.ativa) { toast.info(TEXTOS_DA_MUDANCA.semMistura); return true; }
      return isProcessing;
    },
    produtos: products as any[],
    clientes: customers as any[],
    clientesEnabled,
    clienteDaVenda: { id: selectedCustomerId, nome: selectedCustomerName },
    moda,
    selectCustomer, addToCart,
    registrar: registrarReservaNoCarrinho,
    perguntar: (produto, v, lancar, reservaId) => {
      const separado = () => perguntarSeReservado(produto, v ? v.id : null, v ? v.stock : produto.stock, lancar, reservaId);
      return perguntarSeVencido(produto.id, v ? v.id : null, produto.name + (v ? " · " + v.label : ""), () => { if (!separado()) lancar(); }) || separado();
    },
    abrirCadastro: (inicial) => { setInicialDoCadastro(inicial); setShowNewCustomer(true); },
    mostrarCarrinho: rolarAteOCarrinho,
    aoGuardarCondicional: mostrarCondicionalGuardada,
  });
  reservaRef.current = reservaNoCaixa;

  // Lê um vale-presente fora do painel. O resultado fica no carrinho; no
  // celular ele está abaixo da grade, então o aviso também sobe.
  async function usarVale(codigo: string, opts?: { seNaoExistir?: "calado" }) {
    const leitura = await valeNoCaixa.ler(codigo, opts);
    if (leitura === "lido") toast.success(TEXTOS_DO_VALE.lido);
    return leitura;
  }

  // `aoNaoAchar`: quem chama mostra o recado na própria tela, no lugar do aviso.
  // Devolve true quando o código lançou algo (item no carrinho ou seletor de
  // variante aberto); false quando virou busca.
  async function handleScan(...p: Parameters<typeof lerCodigo>): Promise<boolean> {
    const lancou = await lerCodigo(...p);
    receber.bipeLido();
    return lancou;
  }
  async function lerCodigo(code: string, origem: "leitor" | "busca" = "leitor", aoNaoAchar?: (motivo: "nada" | "rede") => void, daBusca?: Vez): Promise<boolean> {
    const cleaned = (code || "").trim();
    if (!cleaned) return false;
    // 22/12/2026: vale-presente (AURA-VALE:<código> ou "VP-…") — antes de
    // produto e busca, em qualquer entrada do Caixa. É pagamento: vale também
    // cobrando uma condicional.
    const valePresente = valeLigado ? codigoDeValeNoBipe(cleaned) : null;
    if (valePresente?.certeza === "certo" || (valeLigado && ehQrDoVale(cleaned))) {
      if (lastSaleRef.current) newSale();
      await usarVale(valePresente ? valePresente.codigo : cleaned);
      return true;
    }
    // C12: na condicional o bipe não acrescenta nada.
    if (condTravada) { avisarTravada(); return false; }
    if (esperandoAMudanca()) return false;
    receber.aoBipar(); // no passo Receber, volta à venda
    marcarEntrada(origem); // p-152
    // 17/11/2026 (p-147): bipe com a tela de venda concluída na frente. A
    // venda nova começa só quando o código lança algo (produto, seletor de
    // tamanho, vale-troca); código que não existe avisa e a tela fica.
    const abrirVendaNova = () => { if (lastSaleRef.current) newSale(); };
    // 13/10/2026: QR do vale-troca (AURA-TROCA:<venda>) — vale em qualquer
    // entrada do Caixa (leitor global, busca, código manual). Abre a Troca com
    // a venda carregada; nunca é produto nem texto de busca.
    const vale = lerCodigoDoVale(cleaned);
    if (vale) {
      abrirVendaNova();
      setValeTroca({ saleId: vale.saleId });
      setShowTroca(true);
      return true;
    }
    // 31/12/2026: a quantidade é de quem chegou primeiro. Pega já, antes de
    // esperar o servidor: o bipe seguinte não leva a mesma.
    const vez = daBusca || selo.pegar();
    if (origem === "leitor") flashScanFeedback(cleaned);
    // 29/09/2026: código LIDO que não existe avisa e não vai para a busca —
    // antes ia, e o bipe seguinte grudava nele até o lojista apagar. Texto
    // DIGITADO (Enter na busca) continua virando busca.
    const naoAchou = async (motivo?: "rede"): Promise<boolean> => {
      // Oito letras e números soltos podem ser um vale-presente digitado sem
      // o "VP-": só pergunta depois de não achar produto com esse código.
      // (Na tela final não: o vale lido sumiria na venda nova.)
      if (motivo !== "rede" && valePresente && !lastSaleRef.current) {
        const leitura = await usarVale(valePresente.codigo, { seNaoExistir: "calado" });
        if (leitura !== "nada") return true;
      }
      vez.devolver();
      if (origem === "busca") { if (vez.n === null || !daBusca) setQuery(cleaned); return false; }
      if (aoNaoAchar) { aoNaoAchar(motivo || "nada"); return false; }
      if (motivo === "rede") toast.error("Não deu para consultar o código " + cleaned + ". Confira a conexão e bipe de novo.");
      else toast.error("Não achei produto com o código " + cleaned + ". Confira o cadastro ou busque pelo nome.");
      return false;
    };

    // Código do pai ou de um dos tamanhos (variant_barcodes vem na lista):
    // acha na hora, sem ir ao servidor.
    const locais = produtosComCodigo(products as any[], cleaned, company?.id) as Product[];
    if (locais.length) {
      abrirVendaNova();
      // 01/12/2026: o mesmo código em dois produtos — o bipe não escolhe.
      if (locais.length > 1) setEscolhaDoCodigo({ code: cleaned, produtos: locais, vez });
      else lancarDoCodigo(locais[0], cleaned, vez);
      return true;
    }
    if (!company?.id || isDemo) return naoAchou();

    try {
      const result = await pdvApi.scan(company.id, cleaned);
      if (result.match === "exact" && result.source === "variant_barcode" && result.product && result.variant_id) {
        // 17/12/2026 (perfumaria, fase 0): código de um tester. O servidor
        // manda variant_nao_vende (e o aviso); não abre o seletor nem põe
        // nada no carrinho. Backend antigo (sem o campo): segue como antes.
        if ((result as any).variant_nao_vende === true) {
          vez.devolver();
          toast.error(String((result as any).aviso || "").trim() || MSG_TESTER_NAO_VENDE);
          return false;
        }
        const parentLocal  = products.find(p => p.id === result.product.id);
        const suffix       = (result.product as any).sku_suffix || "Variante";
        const parentName   = parentLocal?.name || (result.product as any).name || "Produto";
        const parentPrice  = parentLocal?.price ?? (result.product as any).price ?? 0;
        const price        = result.effective_price || parentPrice;
        // Preço no cartão: o scan devolve o card_price do PAI mesmo quando a
        // variante tem preço próprio — o addToCart leva na proporção.
        const parentCard   = parentLocal ? parentLocal.cardPrice : parseCardPrice((result.product as any).card_price);
        // De/Por: variante sem preço próprio segue a promoção do pai.
        const promoPai     = parentLocal ? null : promoDoItem(result.product);
        const parent: any  = parentLocal || {
          id: result.product.id, name: parentName, price: parentPrice, cardPrice: parentCard,
          ...(promoPai ? { emPromocao: true, precoEfetivo: promoPai.por } : {}),
          // A4: a reserva da variante bipada (só vem com a trava do Pedido).
          ...((result as any).variant_reserved_qty !== undefined
            ? { reservedByVariant: { [result.variant_id]: Number((result as any).variant_reserved_qty) || 0 } }
            : {}),
          // 31/12/2026: a reserva da variante bipada feita pelo link "Quero essa".
          ...((result as any).variant_link_reserved_qty !== undefined
            ? { linkReservedByVariant: { [result.variant_id]: Number((result as any).variant_link_reserved_qty) || 0 } }
            : {}),
          // C13: peças com cliente da variante bipada (só com a trava da condicional).
          ...((result as any).variant_out_qty !== undefined
            ? { outByVariant: { [result.variant_id]: Number((result as any).variant_out_qty) || 0 } }
            : {}),
        };
        // Não lança direto: o seletor abre com este tamanho marcado.
        abrirVendaNova();
        abrirEscolha(parent, { code: cleaned, variantId: result.variant_id }, vez);
        return true;
      }
      if (result.match === "exact" && result.product) {
        const full = products.find(p => p.id === result.product.id);
        if (full) { abrirVendaNova(); handleAddProduct(full, undefined, "grade", vez); return true; }
        // De/Por (p-87): com `preco_efetivo` no bipe, o preço normal fica em
        // `price` e o addToCart usa o da promoção (e mostra "de/por").
        // Backend antigo: o bp é o de sempre.
        const cru: any = result.product;
        const promoBipe = promoDoItem(cru);
        const bp: any = {
          id:    result.product.id,
          name:  cru.name || "Produto",
          price: promoBipe ? promoBipe.de : (result.effective_price || cru.price || 0),
          cardPrice: parseCardPrice(cru.card_price),
          refPrice: parseFloat(cru.price) || undefined,
          ...(promoBipe ? { emPromocao: true, precoEfetivo: promoBipe.por } : {}),
        };
        // 19/10/2026 (tq-30): pai com tamanho ativo não entra sem tamanho.
        // Abre o seletor como no bipe local: o código vai como preselect
        // (tamanho com esse código vem marcado; código só do pai, nada).
        if (await temVarianteAtiva(company.id, result.product)) {
          abrirVendaNova();
          abrirEscolha(bp, { code: cleaned }, vez);
          return true;
        }
        abrirVendaNova();
        // A4: peça separada em pedido pergunta antes (o bipe devolve reserved_qty).
        const qtd = quantasEntram(bp, vez);
        if (qtd === null) return false;
        const lancarBp = () => { addToCart(bp, undefined, qtd); toast.success(bp.name); };
        const seguirBp = () => {
          if (perguntarSeReservado({ ...bp, ...camposDaReserva(cru), ...camposDoLink(cru), ...camposDeComClientes(cru) }, null, parseFloat(cru.stock_qty) || 0, lancarBp, undefined, qtd)) return;
          lancarBp();
        };
        // 18/12/2026 (perfumaria, fase 1): lote vencido pergunta antes.
        if (perguntarSeVencido(bp.id, null, bp.name, seguirBp, qtd)) return true;
        seguirBp();
        return true;
      }
      return naoAchou();
    } catch (err) {
      return naoAchou(falhaDeConexao(err) ? "rede" : undefined);
    }
  }

  // 28/09/2026: Enter na busca do Caixa. O leitor global não lê quando o foco
  // está num campo, então quem bipa com o cursor na busca mandava o código
  // para o texto da busca — e o próximo bipe grudava no anterior até o
  // lojista apagar. Agora o Enter trata o texto como código: limpa o campo na
  // hora (o bipe seguinte já cai limpo) e, se não era código, handleScan
  // devolve o texto para a busca.
  async function handleSearchSubmit(text: string) {
    let cleaned = (text || "").trim();
    // 31/12/2026: Enter com o selo e sem produto.
    if (!cleaned) { if (selo.selo !== null) selo.avisar(TEXTOS_DA_QUANTIDADE.faltaProduto); return; }
    // 22/12/2026: "VP-…" ou o QR do vale-presente nunca é o item destacado.
    if (valeLigado && (ehQrDoVale(cleaned) || codigoDeValeNoBipe(cleaned)?.certeza === "certo")) {
      setQuery("");
      await handleScan(cleaned, "busca");
      return;
    }
    // 31/12/2026: "3*", "*3", "3*4681" e "4681*3" (utils/quantidadeNaBusca).
    let vez: Vez | undefined;
    let porCodigo = false;
    if (quantidadeLigada) {
      const l = lerBusca(cleaned, codigoNaLoja);
      if (l.tipo === "faltaNumero") return; // a pergunta já está embaixo do campo
      if (l.tipo === "quantidade") {
        if (conferirNumero(l.n, vendeMilheiro)) return; // o erro também
        selo.guardar(l.n);
        setQuery("");
        return;
      }
      // Não serve para este produto: fica tudo como está, com o motivo embaixo.
      const n = l.tipo === "produto" ? l.n ?? selo.selo : null;
      if (l.tipo === "produto" && n !== null && doEnter && l.texto === termo.trim()) {
        const c = conferirQuantidade(n, doEnter, matcon.matcon_enabled);
        if (!c.ok) { selo.avisar(c.erro); return; }
      }
      if (l.tipo === "produto" && l.n !== null) {
        const digitado = cleaned;
        cleaned = l.texto;
        porCodigo = l.porCodigo === true;
        // A quantidade escrita vale no lugar do selo; se não servir, o texto volta.
        vez = selo.daVez(l.n, () => setQuery((q) => q || digitado));
      }
    }
    // 17/11/2026 (p-156): nome com resultado na grade = o destacado entra.
    // 01/12/2026: código exato da loja vai pelo caminho do bipe. Quem andou
    // com as setas escolheu: vale o destacado.
    const codigoExato = porCodigo || (destaque === 0 && codigoNaLoja(cleaned));
    if (decisaoDoEnter(cleaned, termo, paginated.length, codigoExato) === "adicionar" && idxDestaque >= 0) {
      const escolhido = paginated[idxDestaque];
      setQuery("");
      if (escolhido) handleAddProduct(escolhido as Product, undefined, "busca", vez);
      return;
    }
    setQuery("");
    const lancou = await handleScan(cleaned, "busca", undefined, vez);
    if (lancou && !lerCodigoDoVale(cleaned) && !codigoDeValeNoBipe(cleaned)) flashScanFeedback(cleaned);
  }

  function handleAddProduct(
    p: Product,
    evt?: { x: number; y: number; accent: string; letter: string },
    origem: "grade" | "busca" = "grade",
    daBusca?: Vez,
  ) {
    if (condTravada) { avisarTravada(); return; }
    if (esperandoAMudanca()) return;
    marcarEntrada(origem); // p-152
    const vez = daBusca || vezDoClique();
    if (p.has_variants) { abrirEscolha(p, null, vez); return; }
    const qtd = quantasEntram(p, vez);
    if (qtd === null) return;
    const lancar = () => addToCart(p, undefined, qtd);
    // 18/12/2026 (perfumaria, fase 1): lote vencido pergunta antes de tudo.
    if (perguntarSeVencido(p.id, null, p.name, () => { if (perguntarSeReservado(p, null, p.stock, lancar, undefined, qtd)) return; lancar(); }, qtd)) return;
    // 17/11/2026 (Pedido, A4): peça separada em pedido pergunta antes.
    if (perguntarSeReservado(p, null, p.stock, lancar, undefined, qtd)) return;
    lancar();
    if (evt && cartHeadRef.current && IS_WEB) {
      const target = cartHeadRef.current.getBoundingClientRect?.();
      if (target) {
        flyToCart(
          { x: evt.x, y: evt.y },
          { x: target.left + target.width / 2 - 22, y: target.top + 30 },
          evt.accent,
          evt.letter,
        );
      }
    }
  }

  // 30/12/2026 (vender sem cadastrar): a linha só com o valor. Nunca na condicional
  // nem na venda lançada no lugar de uma mudança: as duas são de peças certas.
  const semCadastro = vendaSemCadastroLigada(pdvSettings) && !isDemo && !vendaPresa
    ? {
        // A lista chegou vazia: a tela é a do valor. Carregando ou com erro, a de sempre.
        vazio: semNenhumProduto === true,
        adicionar: (v: { nome: string | null; valor: number }) => adicionarSemCadastro(v),
        /** Põe a linha e segue o Finalizar de sempre (caixa fechado, cliente obrigatório, troco), já com ela. */
        cobrar: (v: { nome: string | null; valor: number }) => { adicionarSemCadastro(v); setRetomarFinalizar(n => n + 1); },
      }
    : null;

  function handleVariantSelected(variant: { id: string; label: string; price: number; stock: number }) {
    if (!pendingProduct) return;
    if (condTravada) { setPendingProduct(null); setPendingBipe(null); avisarTravada(); return; }
    const produto = pendingProduct;
    setPendingProduct(null);
    setPendingBipe(null);
    const qtd = quantasEntram(produto, vezDaEscolha.current);
    vezDaEscolha.current = SEM_QUANTIDADE;
    if (qtd === null) return;
    const lancar = () => {
      // 17/11/2026 (Pedido, A4): o tamanho separado em pedido pergunta antes.
      if (variant.id && perguntarSeReservado(produto, variant.id, variant.stock, () => addToCart(produto, variant, qtd), undefined, qtd)) return;
      addToCart(produto, variant.id ? variant : undefined, qtd);
    };
    // 18/12/2026 (perfumaria, fase 1): lote vencido do tamanho pergunta antes.
    if (perguntarSeVencido(produto.id, variant.id || null, produto.name + (variant.label ? " · " + variant.label : ""), lancar, qtd)) return;
    lancar();
  }

  function handleFinalize() {
    // C12: no modo condicional só vende com o contexto fixado na montagem; sem
    // ele, uma venda comum cobraria de novo as peças da condicional.
    if (cond.ativa && !cond.naVenda) {
      toast.error(cond.aviso || TCOND.naoFinalizar);
      return;
    }
    if (esperandoAMudanca()) return;
    // 31/12/2026: no computador, ninguém escolheu a forma: o passo Receber pergunta.
    if (receber.falta()) { receber.abrir(); return; }
    if (caixaEnabled && !isAberto) {
      toast.error("Abra o caixa antes de finalizar a venda");
      setShowCaixaModal(true);
      return;
    }
    const v = validateSaleAgainstSettings(pdvSettings, {
      customerId: selectedCustomerId,
      sellerId:   selectedEmployeeId,
      sellerName,
    });
    if (!v.ok) {
      toast.error("Selecione " + v.missing.join(" e ") + " antes de finalizar a venda");
      return;
    }

    // 22/12/2026: vale-presente se paga em dinheiro, Pix ou cartão.
    if (valeSemPagamento && (!splitMode || splitIsBalanced)) { toast.error(TEXTOS_DO_VALE.pagoEmDinheiro); return; }

    // 29/12/2026 (qa-pf-01): vencido que entrou sem perguntar.
    if (perguntarVencidoAoFinalizar()) return;

    // 12/11/2026: desconto manual acima de 50% pede confirmação antes de
    // qualquer outro passo (entrega, crediário, troco). "Confirmar desconto"
    // retoma o Finalizar; "Voltar" para aqui e nada é vendido.
    if (!pedirConfirmacaoDoDesconto(handleFinalize)) return;

    // 09/11/2026: venda com frete pergunta para onde vai, antes de cobrar.
    // 10/11/2026: só pergunta; "Seguir sem identificar" passa direto.
    const pedido = precisaPedirEntrega({ frete, customerId: selectedCustomerId, clienteTemEndereco, entrega, dispensada: entregaDispensada });
    if (pedido) {
      setPedidoDeEntrega(pedido);
      return;
    }

    // INC-2026-11-17-03: a venda toda no crédito da cliente não tem o que
    // cobrar hoje (nem crediário, nem troco).
    // 22/12/2026: nem a venda toda no vale-presente.
    if (creditoUsado + valeUsado > 0 && !(aPagar > 0.005)) {
      finalizeSale();
      return;
    }

    // Crediário Parcelado — intercepta antes do modal de troco.
    if (payment === "crediario" && !splitMode) {
      if (!selectedCustomerId) {
        toast.error("Selecione um cliente para usar o crediário parcelado");
        return;
      }
      setShowCrediario(true);
      return;
    }

    // Split com uma parcela no crediário
    const splitHasCrediario = splitMode &&
      splitPayments.some(p => p.method === "crediario" && (Number(p.value) || 0) > 0);
    if (splitHasCrediario) {
      if (!splitIsBalanced) {
        toast.error(splitRemaining > 0
          ? `Faltam R$ ${splitRemaining.toFixed(2)} pra fechar`
          : `Sobrando R$ ${Math.abs(splitRemaining).toFixed(2)} nos pagamentos`);
        return;
      }
      if (!selectedCustomerId) {
        toast.error("Selecione um cliente para usar o crediário");
        return;
      }
      setShowCrediario(true);
      return;
    }

    const splitOk    = !splitMode || splitIsBalanced;
    const cashAmount = splitMode
      ? splitPayments
          .filter(p => p.method === "dinheiro")
          .reduce((s, p) => s + (Number(p.value) || 0), 0)
      : (payment === "dinheiro" ? aPagar : 0);
    if (cashTenderEnabled && cashAmount > 0 && splitOk) {
      setCashModalAmount(cashAmount);
      setCashModalIsSplit(splitMode);
      setShowChangeModal(true);
      return;
    }
    finalizeSale();
  }

  // Depois de "Salvar e continuar": segue o Finalizar com a entrega (e o
  // cliente escolhido) já no estado.
  useEffect(function() {
    if (retomarFinalizar > 0) handleFinalize();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [retomarFinalizar]);

  function handleConfirmCashChange() {
    setShowChangeModal(false);
    finalizeSale();
  }

  // ── Unify: useEffect monitora lastSale e despacha applyUnify quando pendente ──
  // Quando o lojista confirma com unify ativo, handleCrediarioConfirm:
  //   1. Grava o payload em pendingUnifyRef
  //   2. Chama finalizeSale() com installments=1 (débito puro)
  // Quando finalizeSale() resolve, lastSale muda → este effect dispara.
  const lastSaleIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (!lastSale) return;
    if (lastSale.id === lastSaleIdRef.current) return; // já processou esta venda
    lastSaleIdRef.current = lastSale.id;

    const pu = pendingUnifyRef.current;
    if (!pu || !company?.id || !selectedCustomerId) {
      pendingUnifyRef.current = null;
      return;
    }
    // Limpamos imediatamente para não re-disparar
    pendingUnifyRef.current = null;

    const { account_id, installments, first_due_date, amount } = pu;
    const saleId = lastSale.id;
    const compId = company.id;
    const custId = selectedCustomerId;

    creditApi.applyUnify(compId, custId, account_id, {
      amount,
      installments,
      first_due_date,
      sale_id: saleId,
    }).then(() => {
      toast.success("Carnê unificado com sucesso!");
    }).catch((err: any) => {
      // A venda já foi registrada; o unify é best-effort.
      // Informamos o lojista para que possa corrigir manualmente na ficha.
      toast.error(
        "Venda registrada, mas a unificação falhou: " +
        (err?.message || "erro desconhecido") +
        ". Unifique manualmente na ficha do cliente."
      );
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastSale]);

  // Parcelas configuradas no modal — fecha e conclui a venda com os parâmetros.
  function handleCrediarioConfirm(payload: CrediarioConfirmPayload) {
    setShowCrediario(false);

    if (payload.unify) {
      // Fluxo de unify: a venda vai com installments=1 (só débito).
      // O applyUnify será feito pelo useEffect acima após lastSale atualizar.
      pendingUnifyRef.current = {
        account_id:    payload.unify.account_id,
        installments:  payload.unify.installments,
        first_due_date: payload.unify.first_due_date,
        amount:        aPagar, // valor da nova compra no crediário (sem o crédito da cliente)
      };
      // 10/10/2026 (Aura-backend#803): a venda já nasce NAQUELE carnê
      // (credit_account_id) — sem isso o backend novo criaria um carnê só
      // para ela. O /unify depois continua, como sempre, para montar o
      // cronograma único.
      finalizeSale(undefined, {
        installments: 1,
        first_due_date: payload.first_due_date,
        credit_account_id: payload.unify.account_id,
      });
    } else {
      // Fluxo normal — inalterado: não manda carnê, o backend cria o da venda.
      // Limpa uma unificação que tenha ficado pendurada de uma tentativa que
      // falhou (ex.: 422 do carnê escolhido) — senão ela seria aplicada nesta.
      pendingUnifyRef.current = null;
      finalizeSale(undefined, payload);
    }
  }

  async function handleValidateCoupon(code: string) {
    if (!company?.id) return { ok: false, error: "Empresa não identificada" };
    try {
      // selectedCustomerId vai junto: cupom nominal (aniversário / crédito
      // livre) só é válido para o próprio cliente. O backend é quem decide —
      // aqui só informamos quem está na venda. Sem cliente selecionado o
      // cupom nominal é recusado com mensagem explicando o que fazer.
      // Preço no cartão: o mínimo do cupom confere pelo total no DINHEIRO —
      // trocar pra cartão nunca derruba o cupom. A regra (percent/fixed)
      // fica guardada pra o % valer sobre o preço do método escolhido.
      const baseDoCupom = precoNoCartao ? precoNoCartao.subtotalDinheiro : totalRaw;
      const res = await couponsApi.validate(company.id, code, baseDoCupom, selectedCustomerId);
      if (res.valid && res.code) {
        // QA 23/09: o toast fala o desconto do MÉTODO escolhido (no cartão o
        // 15% sai de outro subtotal). No dividido o valor depende de quanto
        // vai no cartão — aí o toast não fala valor.
        let valorNoMetodo: number | null = res.discount_amount || 0;
        if (precoNoCartao) {
          const valor = Number(res.discount_value);
          const regra = res.discount_type === "percent" && isFinite(valor)
            ? { tipo: "percent" as const, valor: valor }
            : { tipo: "fixed" as const, valor: isFinite(valor) && valor > 0 ? valor : (res.discount_amount || 0) };
          setCouponRule({ code: res.code, ...regra });
          valorNoMetodo = splitMode
            ? null
            : descontoDoCupom(regra, precoNoCartao.noCartao ? precoNoCartao.subtotalCartao : precoNoCartao.subtotalDinheiro);
        }
        setCouponApplied({ code: res.code, discount: res.discount_amount || 0 });
        setCouponCode(res.code);
        toast.success(fraseDoCupomAplicado(res.code, valorNoMetodo));
        return { ok: true, code: res.code, discount: res.discount_amount };
      }
      return { ok: false, error: res.error || "Cupom inválido" };
    } catch (err: any) {
      return { ok: false, error: textoDoErro(err, "Não deu para conferir o cupom agora") };
    }
  }

  // `avisoAoAbrir` null = imprime sem toast (quem chamou avisa).
  function handleGenerateQuote(avisoAoAbrir: string | null = "Orçamento gerado") {
    if (cart.length === 0) {
      toast.info("Adicione produtos ao carrinho antes de gerar orçamento");
      return;
    }
    // 22/09/2026 (Matcon M0): a unidade vai junto pro orçamento impresso —
    // "12,5 m²" em vez de "12.5". Item sem unidade imprime como sempre.
    // 07/10/2026: aqui se lia `company.profile`, que o store de auth nunca
    // teve — logo, telefone e endereço saíam sempre vazios e o orçamento
    // impresso mostrava só a inicial da loja. A fonte é o perfil da empresa
    // (a mesma da logo do Caixa). 20/10/2026: sem gate de plano — a logo sai
    // em qualquer plano (decisão do Caio).
    const perfil        = perfilDaEmpresa.profile as any;
    const profile       = {
      logo_url: perfilDaEmpresa.logoUrl || companyLogo || null,
      phone:    perfil?.phone || null,
      address:  perfil?.address || null,
    };
    // Preço no cartão: dois preços por linha e dois totais, "Dinheiro ou
    // PIX" e "No cartão" (decisão 4 do Caio — nunca "à vista").
    if (precoNoCartao) {
      const pc = precoNoCartao;
      openQuotePdf({
        items: cart.map(i => ({
          name: i.name, qty: i.qty, unit: i.unit,
          unitPrice: i.cashPrice ?? i.price,
          cardUnitPrice: i.cardPrice ?? i.price,
        })),
        customerName:       selectedCustomerName,
        sellerName:         selectedEmployeeName || sellerName || null,
        total:              pc.subtotalDinheiro,
        totalAfterDiscount: pc.descontoDinheiro > 0 ? pc.totalDinheiro : undefined,
        discount:           pc.descontoDinheiro > 0 ? pc.descontoDinheiro : undefined,
        card: {
          total:              pc.subtotalCartao,
          totalAfterDiscount: pc.totalCartao,
          discount:           pc.descontoCartao > 0 ? pc.descontoCartao : undefined,
        },
        companyName:        nomeDaLojaDe(company) || "Sua empresa",
        companyLogoUrl:     profile.logo_url || null,
        companyPhone:       profile.phone || null,
        companyAddress:     profile.address || null,
      });
      if (avisoAoAbrir) toast.success(avisoAoAbrir);
      return;
    }
    const items: QuoteItem[] = cart.map(i => ({ name: i.name, qty: i.qty, unitPrice: i.price, unit: i.unit }));
    const discount      = couponApplied ? couponApplied.discount : (manualDiscountAmount || 0);
    const afterDiscount = totalRaw - discount;
    openQuotePdf({
      items,
      customerName:       selectedCustomerName,
      sellerName:         selectedEmployeeName || sellerName || null,
      total:              totalRaw,
      totalAfterDiscount: discount > 0 ? afterDiscount : undefined,
      discount:           discount > 0 ? discount : undefined,
      companyName:        nomeDaLojaDe(company) || "Sua empresa",
      companyLogoUrl:     profile.logo_url || null,
      companyPhone:       profile.phone || null,
      companyAddress:     profile.address || null,
    });
    if (avisoAoAbrir) toast.success(avisoAoAbrir);
  }

  // ── Janela por cima do Caixa (17/11/2026, p-153) ────────────────────────
  // Com qualquer uma aberta os atalhos (hooks/useAtalhosDoCaixa) seguram a
  // tecla F e não fazem nada: antes F2/F3/F4 abriam o seletor POR BAIXO da
  // Troca e levavam o foco para um campo escondido.
  const janelaAberta =
    !!pendingProduct ||
    showCaixaModal ||
    showTroca ||
    showChangeModal ||
    showNewCustomer ||
    showCrediario ||
    novaVendedora !== null ||
    !!pedidoDeEntrega ||
    !!ordemNoCaixa.pergunta ||
    !!confirmacaoDoDesconto?.aberta ||
    !!comandas.showAdicionar ||
    !!comandas.showFechar ||
    !!comandas.showPainel ||
    !!comandas.pergunta ||
    showPedido ||
    !!avisoReserva ||
    !!avisoComClientes ||
    !!avisoVencido ||
    avisandoChegada ||
    folhaDasReservas ||
    entregandoMimo ||
    folhaDeUmaMao ||
    !!reservaNoCaixa.condicional ||
    !!escolhaDoCodigo;

  // ── Receber pelo teclado (31/12/2026, hooks/useReceber) ─────────────────
  const formasDoPasso = PAY_METHODS.filter((m) => m.key !== "crediario" || (crediarioEnabled && vales.length === 0));
  const receber = useReceber({
    ligado: PAGAMENTO_PELO_TECLADO && quantidadeLigada,
    venda: [company?.id || "", comandaNoCarrinho?.id || "", cond.ativa, mudanca.ativa].join("|"),
    concluida: !!lastSale,
    vazio: nadaNaVenda,
    emVoo: !!isProcessing,
    // O preço do dinheiro: escolher cartão muda o preço da linha, não a venda.
    carrinho: cart.map((i) => i.productId + ":" + i.qty + ":" + (i.cashPrice ?? i.price)).join("|") + "|" + vales.map((v) => v.id + ":" + v.valor).join("|"),
    formas: formasDoPasso,
    forma: payment,
    mudarForma: setPayment,
    dividido: !!splitMode,
    desfazerDivisao: toggleSplitMode,
    semCobranca: creditoUsado + valeUsado > 0 && !(aPagar > 0.005),
    impedido: (cond.ativa && !cond.naVenda) || (mudanca.ativa && mudanca.estado !== "pronta"),
    janela: janelaAberta,
    registrar: handleFinalize,
    onBipe: (code) => { void handleScan(code); },
    avisarDoBipe: () => toast.info(TEXTOS_DO_RECEBER.bipou),
    codigoCurto: (code, comEnter) => rajadaCurtaEhCodigo(code, comEnter, codigoNaLoja),
  });

  // ── Scanner gate ──────────────────────────────────────────────────────────
  // 17/11/2026 (p-147): o leitor fica ligado também na tela de venda
  // concluída — bipar ali começa a venda nova com o item (handleScan). Com
  // uma janela aberta por cima dela (assistente da NF-e…), o bipe é ignorado.
  const scannerListening =
    !pendingProduct &&
    !showCaixaModal &&
    !showTroca &&
    !showChangeModal &&
    !showNewCustomer &&
    !showCrediario &&
    // 17/11/2026 (Pedido, A2): a busca de cliente do Novo pedido é digitada.
    !showPedido &&
    !avisoReserva &&
    !avisoComClientes &&
    // 18/12/2026: "Produto vencido" aberto segura o leitor (e o Enter do bipe).
    !avisoVencido &&
    !escolhaDoCodigo &&
    // 31/12/2026: com "Avisar quando chegar" aberto, o bipe não entra na venda por baixo.
    !avisandoChegada &&
    // Quero essa: a folha das reservas e a condicional aberta por uma delas.
    !folhaDasReservas &&
    !reservaNoCaixa.condicional &&
    // Cartão fidelidade: o Enter do bipe não confirma a entrega do mimo.
    !entregandoMimo &&
    // Caixa de uma mão: o Enter do bipe não confirma o pagamento.
    !folhaDeUmaMao &&
    // Passo Receber: quem lê o bipe é o passo (número lá é forma de pagamento).
    !receber.aberto &&
    // Número de comanda é digitado: o leitor não pode engolir as teclas.
    !comandas.showAdicionar &&
    !comandas.showFechar &&
    // Busca do painel das abertas também é digitada.
    !comandas.showPainel &&
    !comandas.pergunta;
  useGlobalBarcodeScanner({
    onScan: (code: string) => {
      if (lastSaleRef.current && dialogoAbertoNaTela()) return;
      handleScan(code);
    },
    enabled: scannerListening,
    aceitaCurto: codigoNaLoja,
    // 17/12/2026: com um aviso aberto, o Enter do bipe não aperta o botão dele.
    seguraEnterDesligado: true,
  });

  // ── Dados derivados para renderização ────────────────────────────────────────────
  // 22/09/2026 (Matcon M0): unit/purchaseUnit/purchaseFactor descem pro
  // CartPanel, que decide entre campo decimal e stepper pela unidade do
  // produto. Item sem unidade (scanner que não achou o produto local) chega
  // com undefined e cai no stepper de sempre.
  const displayItems: CartDisplayItem[] = cart.map(it => {
    const base = it.productId.split("__")[0].replace(/~c[0-9]+$/, "");
    // Preço no cartão: a linha mostra, em cinza ao lado, o preço do OUTRO
    // método ("· cartão R$ 42,20"). Desligada, o objeto é o de sempre.
    // No dividido a linha já é o preço rateado desta venda (useCart) — não
    // há "o outro" preço a mostrar.
    if (precoNoCartao && !splitMode) {
      const outroNoCartao = !precoNoCartao.noCartao;
      return {
        productId: it.productId, productBaseId: base, name: it.name, price: it.price, qty: it.qty, listPrice: it.listPrice,
        unit: it.unit, purchaseUnit: it.purchaseUnit, purchaseFactor: it.purchaseFactor, promoDe: it.promoDe,
        otherPrice: outroNoCartao ? (it.cardPrice ?? it.price) : (it.cashPrice ?? it.price),
        otherLabel: outroNoCartao ? "cartão" : "dinheiro",
      };
    }
    return {
      productId: it.productId, productBaseId: base, name: it.name, price: it.price, qty: it.qty, listPrice: it.listPrice,
      unit: it.unit, purchaseUnit: it.purchaseUnit, purchaseFactor: it.purchaseFactor, promoDe: it.promoDe,
    };
  });

  const subtotal       = totalRaw;
  // cartCouponDiscount = o desconto do cupom NO MÉTODO escolhido (com o
  // preço no cartão, 5% de R$ 1.110,00 no crédito); desligado, é o
  // couponApplied.discount de sempre.
  const couponDiscount = cartCouponDiscount;
  const discountAmount = couponDiscount + (manualDiscountAmount || 0);
  const totalFinal     = totalAfterCoupon;

  const crediarioSplitAmount = Math.round(
    splitPayments.filter(p => p.method === "crediario")
      .reduce((s, p) => s + (Number(p.value) || 0), 0) * 100
  ) / 100;
  const crediarioModalAmount = splitMode && crediarioSplitAmount > 0
    ? crediarioSplitAmount
    : aPagar;
  const discountLabel  = couponApplied?.code
    ? couponApplied.code
    : manualDiscountAmount > 0
      ? discountType === "%" ? (discountValue + "%") : "manual"
      : null;

  // 29/08/2026: cada aviso leva ao seletor que resolve a pendência. Antes era
  // texto puro — dizia o que faltava e deixava o lojista procurar sozinho.
  // "Cliente obrigatório" só vira botão quando o módulo Clientes está liberado
  // (com o gate de plano ativo o ActPerson está disabled e não abriria nada).
  // Garantia de produto (extensão da OS): com a caixa marcada e produtos
  // escolhidos, a venda só fecha com cliente de cadastro completo (nome, CPF,
  // telefone) — senão a venda sairia e a garantia não, e o aviso viria tarde.
  const warrantyDraft = useWarrantyDraft();
  const warrantyItems = Object.keys(diasValidos(warrantyDraft.days, cart.map(i => i.productId)));
  const warrantyActive = pdvSettings.os_enabled === true && warrantyDraft.on && warrantyItems.length > 0 && !vendaPresa;
  const warrantyCheck = useQuery({
    queryKey: ["warranty-customer-check", company?.id, selectedCustomerId],
    queryFn: () => warrantiesApi.customerCheck(company!.id, selectedCustomerId as string),
    enabled: warrantyActive && !!company?.id && !!selectedCustomerId,
    staleTime: 0,
  });

  const requiredHints: RequiredHint[] = [];
  if (pdvSettings.require_customer && !selectedCustomerId) {
    requiredHints.push({
      label: "Cliente obrigatório",
      onPress: clientesEnabled ? () => customerPickerRef.current?.open() : undefined,
    });
  }
  if (warrantyActive && !selectedCustomerId) {
    requiredHints.push({
      label: "Cliente para a garantia",
      onPress: clientesEnabled ? () => customerPickerRef.current?.open() : undefined,
    });
  } else if (warrantyActive && warrantyCheck.data && !warrantyCheck.data.complete) {
    requiredHints.push({ label: "Completar cadastro (garantia)", onPress: warrantyDraft.openModal });
  }
  if (pdvSettings.require_seller && !selectedEmployeeId && !(sellerName || "").trim()) {
    requiredHints.push({
      label: "Vendedora obrigatória",
      onPress: () => sellerPickerRef.current?.open(),
    });
  }
  if (caixaEnabled && !isAberto) {
    requiredHints.push({ label: "Caixa fechado", onPress: () => setShowCaixaModal(true) });
  }

  const activeSellerValue = selectedEmployeeId
    ? { id: selectedEmployeeId, name: selectedEmployeeName || "Vendedora" }
    : sellerName?.trim()
      ? { id: "__free__" + sellerName.trim(), name: sellerName.trim() }
      : null;

  const activeCustomerValue = selectedCustomerId
    ? {
        id:       selectedCustomerId,
        name:     selectedCustomerName || "Cliente",
        subtitle: customers.find(c => c.id === selectedCustomerId)?.phone || undefined,
      }
    : null;

  // 01/09/2026: a lista já chega ordenada do servidor (?sort=recent =
  // last_purchase_at DESC NULLS LAST, name ASC). Não reordenamos nada aqui —
  // a ordenação local só sabia reordenar a página carregada e mentia sobre
  // quem era o "mais recente". Só medimos onde termina o bloco de recentes:
  // como os que nunca compraram vêm todos DEPOIS (NULLS LAST), basta contar
  // os primeiros que já compraram, até o teto do bloco. Busca digitada não
  // passa por aqui (o ActPerson filtra a lista inteira).
  const { customerOptions, customerRecentCount } = useMemo(() => {
    // 29/11/2026 (Nina): o mesmo cadastro (mesmo id, ou mesmo nome e telefone) aparece uma vez só, como
    // na janela da condicional ("Teste QA Aura" duplicado nos recentes). A primeira, a mais recente, fica.
    const clientes = semRepetidos(customers as any[]) as typeof customers;
    let recentCount = 0;
    while (
      recentCount < clientes.length &&
      recentCount < MAX_RECENT_CUSTOMERS &&
      jaComprou(clientes[recentCount])
    ) recentCount++;

    return {
      // 09/11/2026: o bairro (e a rua) entram na linha e o selo diz se o
      // cliente tem endereço para entrega (mockup "Entrega no Caixa", B).
      customerOptions: clientes.map(c => ({
        id: c.id, name: c.name,
        subtitle: [c.phone || c.email, resumoDoEndereco(c.endereco)].filter(Boolean).join(" · ") || undefined,
        semEndereco: !c.hasAddress,
      })),
      customerRecentCount: recentCount,
    };
  }, [customers]);

  // 29/08/2026: aqui existia um `orderSuffix` = Date.now() % 100000, recalculado
  // A CADA RENDER — o cabeçalho trocava de "número da venda" várias vezes
  // durante uma única venda. Como a venda ainda é rascunho (não existe no
  // backend), não há número real: mostramos um rótulo de estado. Um contador
  // local persistido seria igualmente falso e divergiria do backend.
  const orderLabel = cond.ativa && cond.numero ? TCOND.carrinho(cond.numero) : "Nova venda";

  const validadeDoVale = validadeDoValeNovo(lerValidadeEmMeses(pdvSettings));

  const cartProps = {
    orderNumber:       orderLabel,
    items:             displayItems,
    subtotal,
    discountAmount,
    total:             totalFinal,
    itemCount,
    payMethods:        PAY_METHODS,
    // No computador nada vem marcado: a forma que ninguém escolheu não aparece.
    activePay:         receber.ligado && !receber.escolhida ? "" : payment,
    onPay:             receber.escolher,
    onInc:             (id: string) => {
      if (condTravada) { avisarTravada(TCOND.travadoPeca); return; }
      const somar = () => { if (!perguntarDoLinkNaLinha(id, 1, () => updateQty(id, 1))) updateQty(id, 1); };
      if (perguntarSeVencidoNaLinha(id, 1, somar)) return;
      somar();
    },
    onDec:             (id: string) => { if (condTravada) { avisarTravada(TCOND.travadoPeca); return; } updateQty(id, -1); },
    onSetQty:          (id: string, qty: number) => {
      if (condTravada) { avisarTravada(TCOND.travadoPeca); return; }
      const atual = Number((cart as any[]).find((i) => i.productId === id)?.qty) || 0;
      const entra = (Number(qty) || 0) - atual;
      const mudar = () => { if (!perguntarDoLinkNaLinha(id, entra, () => setQty(id, qty))) setQty(id, qty); };
      if (perguntarSeVencidoNaLinha(id, entra, mudar)) return;
      mudar();
    },
    // 22/09/2026 (Matcon M4): o CartPanel calcula de quais lotes sai cada
    // item (LoteDoItem) e devolve aqui; o useCart guarda e manda como
    // `items[].lot_allocations` no POST da venda. Sem lote controlado
    // nunca é chamado, e a venda baixa FIFO como sempre.
    onLotAllocations:  setLotAllocations,
    onPriceChange:     setUnitPrice,
    onRemove:          (id: string) => { if (condTravada) { avisarTravada(TCOND.travadoPeca); return; } removeItem(id); },
    onClear:           () => { soltarQuantidade(); if (condTravada) { cond.sair(); return; } if (mudanca.ativa) { mudanca.encerrar(); return; } cart.forEach(i => tirarDoCarrinho(i.productId)); vales.forEach(v => removerVale(v.id)); setValesLidos(() => []); valeNoCaixa.reiniciar(); clearCoupon(); },
    linhaSaindo,
    onFinalize:        handleFinalize,
    // 17/11/2026 (p-157): bipe com o cursor num campo do carrinho.
    onScan:            (code: string) => { handleScan(code); },
    // 17/11/2026 (p-147): o que espera a próxima venda, no aviso "Finalizando".
    proximaVenda:      itensDaProximaVenda,
    onGenerateQuote:   () => handleGenerateQuote(),
    showOrcamento:     !vendaPresa,
    onSaveQuote:       vendaPresa ? undefined : matconQuote.saveQuote,
    savingQuote:       matconQuote.saving,
    savedQuote:        matconQuote.savedQuote,
    editingQuote:      editingQuote ? { number: editingQuote.number, onCancel: newSale } : null,
    // Frete: null com a chave desligada = carrinho de sempre.
    frete: freteEnabled
      ? {
          value: freteValor,
          onChange: setFreteValor,
          amount: frete,
          open: freteOpen,
          onToggle: () => setFreteAberto(true),
          onClear: () => { setFreteValor(""); setFreteAberto(false); },
          customerName: selectedCustomerName,
          onPickCustomer: clientesEnabled ? () => customerPickerRef.current?.open() : undefined,
          // 09/11/2026: para onde vai (mockup "Entrega no Caixa", C).
          entregaResumo: entregaValeParaACliente(entrega, selectedCustomerId)
            ? entrega!.endereco
            : (clienteTemEndereco ? clienteDaVenda!.endereco : null),
          faltaEndereco: !!selectedCustomerId && !clienteTemEndereco && !entregaValeParaACliente(entrega, selectedCustomerId),
        }
      : null,
    // Pedido (A1): null com a trava desligada ou sem o módulo = rodapé de sempre.
    pedido: pedidoAtivo && !vendaPresa ? { onNovoPedido: () => setShowPedido(true) } : null,
    // Condicional (Opções): null com o interruptor desligado = rodapé de sempre.
    condicionalMenu: condicionalNoMenu && !vendaPresa && !comandaNoCarrinho ? { onAbrir: () => setShowCondicional(true) } : null,
    // C12: a condicional no Caixa (null = Caixa de sempre).
    condicional: cond.ativa
      ? { numero: cond.numero, cliente: cond.cliente, travada: condTravada, onSair: cond.sair, textoDoBotao: TCOND.concluir, textoSair: TCOND.sair }
      : null,
    // Comandas: null com a chave desligada = rodapé de sempre.
    comanda: comandaEnabled && !vendaPresa
      ? {
          onAdd:   comandas.abrirAdicionar,
          onList:  comandas.abrirPainel,
          openCount: comandasAbertasCount,
          charging: comandaNoCarrinho && !(daParte && daParte.ids.length === 0)
            ? { number: comandaNoCarrinho.number, name: comandaNoCarrinho.name ?? null, feePct: comandaNoCarrinho.feePct, parcial: daParte ? daParte.sobra : comandaNoCarrinho.parcial === true, onCancel: comandas.cancelarCobranca }
            : null,
        }
      : null,
    discountLabel,
    discountType,
    setDiscountType,
    discountValue,
    setDiscountValue,
    manualDiscountAmount,
    clearDiscount,
    // 12/11/2026: até 100%, com confirmação acima de 50% (DiscountSection).
    discountConfirm: confirmacaoDoDesconto,
    discountPending: descontoManual.pendente,
    isProcessing,
    // Bloqueio por requisito. O CartPanel usa isso só pra APARÊNCIA (opacidade
    // + sem brilho + aria-disabled) e mantém o Pressable ativo, porque é o
    // handleFinalize que explica no toast o que está faltando.
    finalizeDisabled:  requiredHints.length > 0,
    requiredHints,
    cpfNaNota,
    onCpfNaNotaChange: setCpfNaNota,
    // 10/11/2026 (NFS-e automática): null = campo de sempre.
    tomador: docPedido
      ? {
          temProduto: composicao.temProduto,
          mostrarNome: !selectedCustomerId,
          nome: nomeNaNota,
          onNome: setNomeNaNota,
          inputRef: docTomadorRef,
        }
      : null,
    avisoNotas: avisoDasNotas({
      temServico: composicao.temServico, temProduto: composicao.temProduto, nfseAtiva, nfceAutomatica: !!autoEmitNfce,
    }),
    // Preço no cartão (tela 3/5 do mockup): o par "dinheiro e PIX · cartão"
    // sempre à vista no topo. null com a opção desligada = topo de sempre.
    // 30/10/2026: o par mostra o total da venda, frete incluído (o mesmo nos
    // dois lados — o frete não muda com a forma de pagamento).
    pricePair: precoNoCartao
      ? {
          cash: Math.round((precoNoCartao.totalDinheiro + frete + valesVendidos) * 100) / 100,
          card: Math.round((precoNoCartao.totalCartao + frete + valesVendidos) * 100) / 100,
          active: (splitMode ? "split" : precoNoCartao.noCartao ? "card" : "cash") as "split" | "card" | "cash",
        }
      : null,
    // 22/12/2026: vales-presente à venda, na lista mas fora dos produtos
    // (null = nenhum) e a venda paga inteira com vale.
    vales: vales.length > 0
      ? {
          linhas: vales.map(v => ({ id: v.id, valor: v.valor, detalhe: TEXTOS_DO_VALE.linhaDoCarrinho(v.paraQuem, validadeDoVale) })),
          total: valesVendidos,
          onRemove: removerVale,
          onChange: mudarValorDoVale,
        }
      : null,
    todaNoVale: valeUsado > 0 && !splitMode && !(aPagar > 0.005),
    subtotalLabel: precoNoCartao && precoNoCartao.noCartao ? "Subtotal no cartão" : undefined,
    splitMode,
    splitPayments,
    splitRemaining,
    splitIsBalanced,
    // Preço no cartão: a conta do dividido numa frase só ("Faltam R$ X no
    // dinheiro ou PIX, ou R$ Y no cartão" / "Pronto · …"). null = painel
    // de sempre.
    splitStatusText: splitStatus,
    onToggleSplit:        () => { receber.aoDividir(); toggleSplitMode(); },
    onAddSplitPayment:    () => { receber.aoMexerNaDivisao(); addSplitPayment(); },
    onUpdateSplitPayment: (idx: number, patch: Parameters<typeof updateSplitPayment>[1]) => { receber.aoMexerNaDivisao(); updateSplitPayment(idx, patch); },
    onRemoveSplitPayment: (idx: number) => { receber.aoMexerNaDivisao(); removeSplitPayment(idx); },
  };

  return {
    // Company / auth
    company, isDemo, plan, isNegocioPlus, clientesEnabled, crediarioEnabled,
    // Caixa
    caixaEnabled, sessaoAtiva, isAberto, caixaLoading, invalidateCaixa,
    showCaixaModal,
    openCaixaModal:  () => setShowCaixaModal(true),
    closeCaixaModal: () => setShowCaixaModal(false),
    // Change modal
    showChangeModal, cashModalAmount, cashModalIsSplit,
    handleConfirmCashChange,
    cancelChange: () => setShowChangeModal(false),
    // Crediário parcelado
    showCrediario,
    crediarioModalAmount,
    handleCrediarioConfirm,
    closeCrediario: () => setShowCrediario(false),
    // Scanner
    lastScannedCode, scannerListening,
    // Atalhos do Caixa: alguma janela aberta por cima (p-153).
    janelaAberta,
    // Passo Receber (PassoReceber.tsx) e a barra de teclas.
    receber,
    // Employees / NFC-e
    employees, autoEmitNfce, nfceAtiva,
    // Comandas (modais em PdvModals)
    comandas,
    // Cart
    payment, setPayment, lastSale, newSale, isProcessing,
    // 17/11/2026 (p-147): "N produtos já estão esperando" na tela final.
    itensDaProximaVenda,
    // Faixa "Venda recuperada (N itens)" — null = nada a mostrar.
    vendaRecuperada: avisoVendaRecuperada,
    limparVendaRecuperada: newSale,
    dispensarVendaRecuperada,
    // Matcon M3 — chip "Indicado por" do Caixa (IndicadoPorChip)
    referral: matconReferral,
    selectedCustomerId, selectedCustomerName, selectCustomer,
    // p-208: a OS de ótica sem sinal vira venda no carrinho.
    lancarOsNoCarrinho,
    // qa-me-02: ordens com itens no carrinho e a pergunta do ?ordem=.
    ordensNaVenda, ordemNoCaixa,
    selectedEmployeeId, selectedEmployeeName, selectEmployee,
    sellerName, setSellerName,
    couponApplied, setCouponApplied, clearCoupon, setCouponCode,
    cpfNaNota, setCpfNaNota,
    splitMode, splitPayments, splitRemaining, splitIsBalanced,
    toggleSplitMode, addSplitPayment, updateSplitPayment, removeSplitPayment,
    // INC-2026-11-17-03: a caixa "Crédito da cliente" (null = nada a mostrar).
    credito,
    // 22/12/2026: vale-presente (null = sem botão, sem caixa).
    vale: valeLigado
      ? {
          podeVender: lerValePresenteLigado(pdvSettings) && !vendaDeOutraOrigem && !vendaPresa && !editingQuote,
          validoAte: validadeDoVale,
          vender: (v: { valor: number; paraQuem: string | null }) => adicionarVale(v),
          carrinhoVazio: cart.length === 0,
          aPagar: Math.max(0, aPagar),
          ...valeNoCaixa,
        }
      : null,
    valesVendidos, nadaNaVenda,
    // Viewport
    vp, wide, productCols, cartWidth,
    // Produtos / busca
    products, query, setQuery, cat, setCat, showOutOfStock, setShowOutOfStock,
    categories, outOfStockCount, vendeSemEstoque, paginated, page, totalPages, filteredTotal, goTo, porPagina, mudarPorPagina, qtyById,
    // 18/12/2026 (Perfumaria, fase 4): chips de família (null = sem a linha) e
    // se a caixa "Do que o cliente gosta" aparece.
    familia, setFamilia, familiasDoCaixa, olfativoNoCaixa,
    // 18/12/2026 (Perfumaria, fase 5): o carrinho para o recomendador.
    idsDoCarrinho, perfumeNoCarrinho,
    // 17/11/2026 (p-156): destaque da busca.
    destaqueId, moverDestaqueDaBusca,
    // 31/12/2026: a quantidade do próximo produto (só com teclado).
    termoDaBusca: termo,
    quantidade: {
      selo: selo.selo === null ? null : escreverNumero(selo.selo) + " ×",
      previa: previaDaBusca,
      tirar: () => selo.guardar(null),
      /** A pessoa voltou a digitar: o recado de antes sai. */
      aoDigitar: () => selo.avisar(null),
      definirUmaMao: setNaUmaMao,
    },
    // Modais (openers/closers nomeados)
    pendingProduct, pendingBipe,
    closePendingProduct: () => {
      const vez = vezDaEscolha.current;
      vezDaEscolha.current = SEM_QUANTIDADE;
      setPendingProduct(null); setPendingBipe(null);
      vez.voltar();
    },
    showNewCustomer,
    openNewCustomer:  () => { setInicialDoCadastro(null); setShowNewCustomer(true); },
    closeNewCustomer: () => setShowNewCustomer(false),
    inicialDoCadastro,
    // Quero essa: o cartão no topo do Caixa. null = nada na tela e nenhuma pergunta ao
    // servidor. Só com uma loja aberta e o catálogo já na tela, para não atrasar a abertura.
    reserva: company?.id && !isDemo && !consolidatedView && !carregandoProdutos && !vendaPresa
      ? {
          loja: company.id,
          noCarrinho: Object.keys(reservasNoCarrinho),
          comCondicional: condicionalNoMenu,
          vender: reservaNoCaixa.vender,
          abrirCondicional: reservaNoCaixa.abrirCondicional,
          aoAbrirFolha: setFolhaDasReservas,
        }
      : null,
    condicionalDaReserva: reservaNoCaixa.condicional,
    aoEntregarMimo: setEntregandoMimo,
    aoAbrirFolhaDeUmaMao: setFolhaDeUmaMao,
    // O que falta cobrar e se o dinheiro passa pela janela do troco.
    aPagar, aPagarPorForma, creditoUsado, valeUsado, perguntaTroco: cashTenderEnabled,
    novaVendedora,
    podeCadastrarVendedora: podeCadastrarVendedora(permData),
    openNewSeller:  (nome?: string) => setNovaVendedora(nome || ""),
    closeNewSeller: () => setNovaVendedora(null),
    customers, customerOptions, customerRecentCount,
    sellerPickerRef, customerPickerRef,
    // 09/11/2026: a trava da venda com frete (EntregaModal).
    pedidoDeEntrega, rascunhoDaEntrega, confirmarEntrega, voltarDaEntrega, dispensarEntrega,
    showTroca,
    valeTroca,
    openTroca:  () => { setValeTroca(null); setShowTroca(true); },
    // A troca pode ter soltado a ordem de serviço da venda original.
    closeTroca: () => { setShowTroca(false); setValeTroca(null); lerOrdensDeNovo(qc); },
    // C12: a faixa "Cobrando a condicional" (ativa=false: nada na tela).
    condicional: {
      ativa: cond.ativa, travada: condTravada, naVenda: cond.naVenda, estado: cond.estado, numero: cond.numero, cliente: cond.cliente, aviso: cond.aviso,
      sair: cond.sair, voltarACondicional: cond.voltarACondicional, trocarDeLoja: cond.trocarDeLoja, tentarDeNovo: cond.tentarDeNovo,
    },
    // "Lançar a venda" do histórico do produto (ativa=false: nada na tela).
    mudanca,
    // Pedido separado de venda (A1): o Novo pedido abre pelo Guardar.
    pedidoAtivo, showPedido,
    // Condicional no Caixa (Opções): a "Nova condicional" com a cliente e as peças do carrinho.
    // visible=false (ou ativo=false) = nada montado.
    condicionalDoCaixa: {
      ativo: condicionalNoMenu && !vendaPresa && !comandaNoCarrinho,
      visible: showCondicional,
      doCaixa: {
        cliente: selectedCustomerId ? { id: selectedCustomerId, name: selectedCustomerName || "", phone: selectedCustomerPhone || null } : null,
        linhas: cart.map((i: any) => ({ productId: i.productId, name: i.name, price: i.price, qty: i.qty, cashPrice: i.cashPrice, unit: i.unit })),
        // Por peso/medida e avulsas ficam FORA da condicional e seguem no carrinho.
        foraDaCondicional: cart.filter((i: any) => !linhaEhPecaDaCondicional(i, ehIdDeCatalogo)).length,
      },
      onClose: () => setShowCondicional(false),
      // Guardou: o carrinho esvazia e aparece o aviso (nada foi cobrado). Só aqui.
      onCriada: (c: any) => {
        setShowCondicional(false);
        // Esvazia o carrinho; se houver linha que ficou fora (por peso, avulsa), só as peças saem dele.
        const foram = cart.filter((i: any) => linhaEhPecaDaCondicional(i, ehIdDeCatalogo));
        if (foram.length === cart.length) newSale({ manterVales: true });
        else foram.forEach((i: any) => removeItem(i.productId));
        mostrarCondicionalGuardada(c, selectedCustomerName);
        // Quero essa: a peça reservada foi junto; a reserva sai da lista.
        const reservadas = Object.keys(reservasNoCarrinho).filter((id) => foram.some((i: any) => i.productId === reservasNoCarrinho[id]));
        if (company?.id && reservadas.length) void reservaNoCaixa.virouCondicional(company.id, reservadas);
      },
      guardada: condicionalGuardada,
      fecharAviso: () => setCondicionalGuardada(null),
    },
    // A4: selo no cartão e o aviso "Não vender / Vender mesmo assim".
    reservaLiberada,
    comClientesLiberado,
    avisoComClientes,
    naoVenderComClientes: () => setAvisoComClientes(null),
    venderComClientes: () => { const a = avisoComClientes; setAvisoComClientes(null); a?.vender(); },
    codigoNaLoja,
    setAvisandoChegada,
    escolhaDoCodigo,
    escolherDoCodigo: (p: Product) => {
      const e = escolhaDoCodigo;
      setEscolhaDoCodigo(null);
      if (e) lancarDoCodigo(p, e.code, e.vez);
    },
    fecharEscolhaDoCodigo: () => { setEscolhaDoCodigo(null); escolhaDoCodigo?.vez.voltar(); },
    avisoReserva,
    naoVenderReservado: () => setAvisoReserva(null),
    venderReservado: () => { const a = avisoReserva; setAvisoReserva(null); a?.vender(); },
    // Perfumaria, fase 1: "Produto vencido" (no modo trava não há "vender").
    avisoVencido,
    naoVenderVencido: () => setAvisoVencido(null),
    venderVencido: () => {
      const a = avisoVencido;
      setAvisoVencido(null);
      if (!a || a.modo === "trava") return;
      vencidoConferido.current.add(a.chave);
      a.vender();
    },
    closePedido: () => setShowPedido(false),
    // A2: o que o Novo pedido recebe (PdvModals). null = nada montado.
    pedidoModal: pedidoAtivo
      ? {
          visible: showPedido,
          itens: cart,
          // Mesmo desconto do orçamento do Matcon: cupom + manual, no preço do dinheiro.
          desconto: matconQuoteDiscount,
          clienteDoCarrinho: selectedCustomerId
            ? { id: selectedCustomerId, name: selectedCustomerName || "", phone: selectedCustomerPhone || null }
            : null,
          // O servidor guardou: o carrinho volta vazio para a próxima venda. Só aqui.
          onGuardado: () => {
            newSale({ manterVales: true });
            // A4: a reserva nova aparece na grade (GET /products devolve reserved_qty).
            if (company?.id) qc.invalidateQueries({ queryKey: ["products", company.id] });
          },
          onClose: () => setShowPedido(false),
        }
      : null,
    // Handlers
    semCadastro,
    handleScan, handleSearchSubmit, handleAddProduct, handleVariantSelected, handleFinalize,
    handleValidateCoupon, handleGenerateQuote,
    pickCustomerWithPhone,
    // Dados derivados
    cartHeadRef, cartProps, orderLabel,
    subtotal, discountAmount, totalFinal, discountLabel,
    requiredHints, activeSellerValue, activeCustomerValue, displayItems,
    // 22/09/2026 (QA Matcon): o grid e o fim da venda mostram o milheiro em
    // peças ("20 mlh em estoque · 20.000 un", "500 produtos").
    matconEnabled: matcon.matcon_enabled,
    // Tela final (SaleComplete): prazo da entrega criada pela venda e o nome
    // de quem indicou (QA 23/09/2026).
    matconDeliveryDays: matcon.matcon_default_delivery_days,
    referralName: matconReferral.referred?.customer_name || ultimoIndicadoRef.current,
    // Preço no cartão: o grid mostra "cartão R$ X" embaixo do preço.
    cardPriceOn,
    // De/Por (QA 08/11/2026): em promoção, o cartão do preço "por".
    gridCardPrice: (p: RefDoProdutoNaGrade) => precoNoCartaoNaGrade(p, cardCfg),
  };
}
