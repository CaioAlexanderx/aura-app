import { useState, useMemo, useRef, useEffect, useCallback, createElement, type ReactNode } from "react";
import { View, Text, ScrollView, StyleSheet, ActivityIndicator, useWindowDimensions } from "react-native";
import { Colors } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import { EmptyState } from "@/components/EmptyState";
import { useSalesList, useHideSale } from "@/hooks/useSales";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { WebPortal } from "@/components/WebPortal";
import { toast } from "@/components/Toast";
import { SaleDetailModal } from "@/components/screens/vendas/SaleDetailModal";
import { VendaDoLink, type VendaAberta } from "@/components/screens/vendas/VendaDoLink";
import { valorDoLink } from "@/hooks/useLimparEndereco";
import { AbrePeloLink } from "@/components/AbrePeloLink";
import { FechamentosTab } from "@/components/screens/vendas/FechamentosTab";
import { SalesRanking } from "@/components/screens/vendas/SalesRanking";
import { VendasFiltros, type StatusKey } from "@/components/screens/vendas/VendasFiltros";
import { useAuthStore } from "@/stores/auth";
import type { SalesFilters } from "@/services/api";
import type { SalesBreakdown } from "@/services/meAggregates";
import { useLocalSearchParams, router } from "expo-router";
import { vazioDeVendas } from "@/utils/mensagensDoApp";
import {
  periodToRange, periodoDoLink, spCurrentMonth,
  PAGE_SIZE, MONTH_NAMES,
  type PeriodKey, type MonthAnchor,
} from "@/utils/vendasPeriodo";
// 09/12/2026 (lucro por venda): cabeçalho, abas, placa, lista e planilha no vidro.
import { CabecalhoDeVendas, AbasDeVendas, type AbaDeVendasItem } from "@/components/screens/vendas/CabecalhoDeVendas";
import { PlacaDoLucro } from "@/components/screens/vendas/PlacaDoLucro";
import { ListaDeVendas, PaginacaoDeVendas, PorEmpresa, type LinhaDaLista } from "@/components/screens/vendas/ListaDeVendas";
import { BaixarPlanilhaDeVendas } from "@/components/screens/vendas/BaixarPlanilhaDeVendas";
import { Pilula } from "@/components/screens/vendas/vendasVidro";
import { C, WEB, estiloSpot, tx, useCfgBase } from "@/components/screens/configuracoes/casca/cfgVisual";
import { AJUDA_RECEITA_DE_VENDAS, gravarMostrarLucro, lerMostrarLucro, partesDoSubtitulo, rotuloDoPeriodo } from "@/utils/lucroDaVenda";
import { diaSP } from "@/utils/planilhaDeVendas";
import { nomeDaLojaDe } from "@/utils/nomeDaLoja";
// 17/11/2026 (A5a): aba Pedidos, atras da trava PEDIDO_LIBERADO e do modulo
// vendas.pedidos. Sem os dois, a tela e a de antes, aba por aba.
import { useAbaPedidos, usePedidos } from "@/hooks/usePedidos";
import { AbaPedidos } from "@/components/screens/vendas/pedidos/AbaPedidos";
import { TEXTOS_DOS_PEDIDOS } from "@/components/screens/vendas/pedidos/regrasDosPedidos";
// 25/11/2026 (C4): aba Condicionais, a segunda, atras da trava
// CONDICIONAL_LIBERADA e do modulo vendas.condicionais. Sem os dois, a tela e
// a de antes: nenhuma aba, botao, selo ou cadeado.
import { useAbaCondicionais } from "@/hooks/useAbaCondicionais";
import { espiarCondicionalParaAbrir, pedirParaAbrirCondicional } from "@/utils/condicionalParaAbrir";
import { useCondicionais } from "@/hooks/useCondicionais";
import { AbaCondicionais, TEXTOS_DAS_CONDICIONAIS } from "@/components/screens/vendas/condicionais/AbaCondicionais";

// ============================================================
// AURA. — Tela de Vendas (Item 3 Eryca)
//
// 09/05/2026: Aba "Fechamentos de Caixa" ao lado da listagem de Vendas.
// Abas no topo logo abaixo do subtitle; tab "vendas" mantem todo
// comportamento legado, tab "fechamentos" renderiza FechamentosTab
// (KPIs + filtros multi-CNPJ + tabela + drawer).
//
// MULTICNPJ Onda 2.4 (03/05/2026): em modo consolidated, lista vendas
// agregadas de TODAS as empresas do user. Cada linha tem badge violeta
// com nome da loja onde foi feita. Ao abrir o detalhe, passamos
// companyId+companyName pro SaleDetailModal — assim cancel/detail vai
// pra empresa correta.
//
// 09/11/2026: o "Editar lancamento" a partir da venda saiu. A venda tem
// "Editar venda" proprio (forma de pagamento, vendedor(a) e cliente,
// Aura-backend#972), que funciona tambem no consolidado: vai para a empresa
// dona da venda (selectedSale.company_id). O "Editar lancamento" do
// Financeiro continua para os lancamentos que nao sao de venda.
//
// 10/11/2026: venda CANCELADA ganha "Excluir" na propria linha
// (Aura-backend#985). Exclusao logica: a linha sai da lista, o registro fica
// no banco (hidden_at/hidden_by) e os totais nao mudam — os KPIs continuam
// contando a venda. Botao sempre visivel (nada de hover-reveal: funciona no
// toque igual). Confirmacao no ConfirmDialog do app, via WebPortal para nao
// ficar preso no z-index do ScrollView. No consolidado vai para a empresa
// dona da venda (sale.company_id), igual ao cancelar.
//
// 13/05/2026: fix periodToRange — substituido new Date(y,m,d) por
// Date.UTC(y,m,d,3,0,0) para calcular meia-noite SP corretamente
// independente do fuso do navegador (bug: vendas do dia anterior
// apareciam na listagem do dia seguinte quando browser em UTC).
//
// 29/05/2026: badge "Troca" nas linhas com type='troca'. A troca sempre
// apareceu na listagem (backend nao filtra type), mas sem rotulo parecia
// venda normal.
//
// 02/06/2026: a linha da troca agora mostra o LIQUIDO (net_amount =
// levado - devolvido) como valor principal em laranja, com o valor cheio
// dos produtos (total_amount) riscado/secundario embaixo. Antes mostrava
// o "levado" cheio, inflando a leitura de faturamento. Backend manda
// net_amount/returned_value na listagem (Aura-backend#138).
//
// 02/08/2026: aba "Ranking" entre Vendas e Fechamentos, migrada da tela
// de Folha. Ranking por vendedor e leitura de venda, nao de folha — e
// assim fica visivel tambem pro Essencial (ver Aura-backend#454).
//
// 28/08/2026 (relato Eryca #2) — HISTORICO COMPLETO:
// A tela pedia limit=100 numa tacada so, sem paginacao, com ORDER BY
// created_at DESC. Numa loja de ~20 vendas/dia as 100 linhas acabavam por
// volta do dia 15 e o resto do mes simplesmente nao existia na tela (nao era
// "carregue mais": nao havia mais nada). Duas mudancas:
//   1. Paginacao de 30 em 30 (PAGE_SIZE), com rodape Anterior/Proxima. Os KPIs
//      continuam vindo do periodo inteiro — o backend conta separado da pagina.
//   2. "Mes" virou seletor navegavel (< Agosto de 2026 >) sem limite pra tras,
//      no lugar do par "Mes"/"Mes anterior" que so alcancava dois meses.
//
// 29/08/2026 (QA de coerencia entre telas):
//   · Cabecalho editorial compartilhado (ScreenHero) — era o terceiro padrao
//     de titulo do app; agora e o mesmo de /estoque e /clientes.
//   · Abas viraram pilula (ScreenTabs). O sublinhado daqui era o unico do app.
//   · "Receita" virou "Receita de vendas": o Painel usava a MESMA palavra pra
//     um numero maior (819,40 x 639,50 no mesmo mes) porque la entram tambem
//     pedidos do Canal Digital e lancamentos manuais. Mesmo peso tipografico,
//     dois valores, nenhuma nota — agora cada rotulo diz o seu escopo.
//
// 09/12/2026 — LUCRO POR VENDA (mockup aprovado pelo Caio, contrato do
// backend na mesma data). A tela ganha a linguagem vidro de Configurações
// (tokens de casca/cfgVisual, tema claro e escuro): fundo com os brilhos
// violeta, cabeçalho "Vendas." com gradiente (CabecalhoDeVendas), abas em
// pílula com setas do teclado, filtros em pílula e busca "dry".
//   · Os 4 cartões (Vendas, Receita, Ticket, Ativas) saíram: os números vão
//     para o subtítulo; o porquê da "receita de vendas" ficou no title (web).
//   · Placa "Lucro das vendas" (PlacaDoLucro) com o interruptor "Mostrar
//     lucro" (ligado por padrão, localStorage aura_vendas_mostrar_lucro) e
//     o aviso dos itens sem custo com "Cadastrar custos".
//   · Lista (ListaDeVendas): tabela de vidro no computador com Custo e Lucro;
//     no celular (< 720 px) a segunda linha com custo e lucro.
//   · Consolidado: "Por empresa" com Faturamento, Custo e Lucro por loja, e
//     o selo da loja em cada venda. O banner de "vendas consolidadas" saiu:
//     a meta do cabeçalho diz "Todas as lojas".
//   · Quem não vê custo (useEstoqueConsulta / pode_ver_custo:false): sem
//     placa, sem colunas Custo/Lucro, sem interruptor; o resto igual.
//   · "Baixar planilha" (BaixarPlanilhaDeVendas): abas Vendas e Itens.
// As abas Condicionais, Pedidos, Ranking e Fechamentos continuam iguais;
// só o cabeçalho e as abas, que são comuns, mudaram.
// ============================================================

type AbaDeVendas = "vendas" | "condicionais" | "pedidos" | "ranking" | "fechamentos";

// MULTICNPJ Onda 2.4: tipo do item da lista. Em consolidated tem
// company_id+company_name; em per-company eles sao undefined.
type SaleListRow = LinhaDaLista;

export default function VendasScreen() {
  useCfgBase();
  const { company, consolidatedView } = useAuthStore();
  // Celular abaixo de 720 px (a linha do Celular.dc.html); filtros numa linha a partir de 1024 px (I0.6).
  const { width: larguraDaJanela } = useWindowDimensions();
  const celular = larguraDaJanela < 720;
  const filtrosLargos = larguraDaJanela >= 1024;
  // "Mostrar lucro": ligado por padrão, lembrado no aparelho.
  const [mostrarLucro, setMostrarLucro] = useState<boolean>(function() { return lerMostrarLucro(); });
  function trocarMostrarLucro(v: boolean) { setMostrarLucro(v); gravarMostrarLucro(v); }
  const [period, setPeriod] = useState<PeriodKey>("month");
  // Periodo personalizado: BR (dd/mm/aaaa) pro input + ISO (YYYY-MM-DD) pra logica.
  const [customFromBr, setCustomFromBr] = useState("");
  const [customToBr, setCustomToBr] = useState("");
  const [customFromIso, setCustomFromIso] = useState<string | null>(null);
  const [customToIso, setCustomToIso] = useState<string | null>(null);
  const [status, setStatus] = useState<StatusKey>("all");
  const [search, setSearch] = useState("");
  const [selectedSale, setSelectedSale] = useState<VendaAberta | null>(null);
  // Venda cancelada que a pessoa pediu para excluir da lista (confirmacao aberta).
  const [hideTarget, setHideTarget] = useState<SaleListRow | null>(null);
  const { hideSale, isHiding } = useHideSale();
  // Mes que o seletor esta mostrando (so vale quando period === "month").
  const [monthAnchor, setMonthAnchor] = useState<MonthAnchor>(spCurrentMonth);
  // Pagina atual (0-based). 30 vendas por pagina.
  const [page, setPage] = useState(0);
  // 09/05/2026: aba Fechamentos de Caixa (KPIs+lista) ao lado da listagem de Vendas
  // 02/08/2026: aba "Ranking" entra no meio (Vendas | Ranking | Fechamentos).
  // Veio da tela de Folha; ranking por vendedor e leitura de venda, nao de
  // folha — e assim o plano Essencial (que nao tem folha) tambem enxerga.
  const params = useLocalSearchParams<{ tab?: string; condicional?: string; loja?: string; venda?: string; periodo?: string }>();
  const paramTab = typeof params.tab === "string" ? params.tab : undefined;
  // C12: "Voltar à condicional" do Caixa (?tab=condicionais&condicional=<id>&loja=<id>).
  const idDaVolta = typeof params.condicional === "string" && params.condicional && params.condicional !== "undefined" ? params.condicional : null;
  const lojaDaVolta = typeof params.loja === "string" && params.loja && params.loja !== "undefined" ? params.loja : null;
  // "Ver a condicional" do Caixa também deixa um recado em memória (utils/condicionalParaAbrir): vale quando a URL já veio limpa.
  const recadoDoCaixa = useRef(espiarCondicionalParaAbrir()).current;
  const [voltaDoCaixa, setVoltaDoCaixa] = useState<{ id: string; loja: string | null } | null>(idDaVolta ? { id: idDaVolta, loja: lojaDaVolta } : null);
  useEffect(() => {
    if (!idDaVolta) return;
    // Vendas já montada (as abas ficam montadas): o link "Ver a condicional" do Caixa chega só como parâmetro novo.
    // Sem isto a tela ficava na lista em vez de abrir a gaveta da condicional recém-guardada (Nina, 29/11).
    setVoltaDoCaixa({ id: idDaVolta, loja: lojaDaVolta });
    setActiveTab("condicionais");
    // O pedido vai para a memória (não só para o estado): esta tela pode montar duas vezes na navegação (chave
    // velha do PageTransition) e a 2ª montagem já nasce com a URL limpa. Só é gasto quando a gaveta abre ou a
    // pessoa a fecha (onGastouPedido); expira em 30 s.
    const pedido = espiarCondicionalParaAbrir();
    if (!pedido || pedido.id !== idDaVolta) pedirParaAbrirCondicional(idDaVolta, lojaDaVolta);
    try { router.setParams({ condicional: undefined, loja: undefined } as any); } catch {}
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idDaVolta]);
  const [activeTab, setActiveTab] = useState<AbaDeVendas>(
    recadoDoCaixa ? "condicionais" :
    paramTab === "ranking" || paramTab === "fechamentos" || paramTab === "pedidos" || paramTab === "condicionais" ? paramTab : "vendas"
  );
  // 17/11/2026 (A5a): a aba Pedidos so existe com a trava e o modulo. O numero
  // da aba e o dos abertos (mesma consulta da aba, entao o cache e um so).
  const { visivel: comPedidos } = useAbaPedidos();
  const pedidosDaAba = usePedidos("abertos", "", { enabled: comPedidos });
  const { visivel: comCondicionais } = useAbaCondicionais();
  // C5: o numero da aba sao as condicionais em aberto (a mesma consulta, e a
  // mesma chave, do filtro padrao da aba).
  const condicionaisDaAba = useCondicionais("em_aberto", "", { enabled: comCondicionais });
  const abaAtiva = (activeTab === "pedidos" && !comPedidos) || (activeTab === "condicionais" && !comCondicionais)
    ? "vendas" : activeTab;

  const range = useMemo(
    function() { return periodToRange(period, customFromIso, customToIso, monthAnchor); },
    [period, customFromIso, customToIso, monthAnchor.y, monthAnchor.m]
  );

  // Trocar filtro volta pra pagina 1 — senao a pessoa filtra "Hoje" estando na
  // pagina 4 e cai numa pagina que nao existe mais (vazio parecendo "sem
  // vendas"). Ajuste feito no próprio render (padrão "derivar estado de props"):
  // usar effectivePage aqui evita disparar um fetch com o offset velho.
  const filterSignature = [period, range.from || "", range.to || "", status, search.trim()].join("|");
  const lastSignature = useRef(filterSignature);
  const filtersChanged = lastSignature.current !== filterSignature;
  if (filtersChanged) lastSignature.current = filterSignature;
  const effectivePage = filtersChanged ? 0 : page;
  if (filtersChanged && page !== 0) setPage(0);

  const filters: SalesFilters = {
    date_from: range.from,
    date_to: range.to,
    status: status,
    q: search.trim() || undefined,
    limit: PAGE_SIZE,
    offset: effectivePage * PAGE_SIZE,
  };

  const { sales, stats, total, isLoading, isFetching, error, refetch, breakdown, companyCount, podeVerCusto } = useSalesList(filters as any);
  // Custo e lucro na tela: quem vê custo (servidor confirmou) e com "Mostrar lucro" ligado.
  const comLucro = !!podeVerCusto && mostrarLucro;

  // `total` e o tamanho do filtro inteiro — o backend conta separado da pagina,
  // entao os KPIs continuam falando do periodo, nao das 30 linhas visiveis.
  const totalPages = Math.max(1, Math.ceil((total || 0) / PAGE_SIZE));
  const canPrev = effectivePage > 0;
  const canNext = effectivePage + 1 < totalPages;
  const firstOnPage = (sales?.length || 0) === 0 ? 0 : effectivePage * PAGE_SIZE + 1;
  const lastOnPage = effectivePage * PAGE_SIZE + (sales?.length || 0);

  // MULTICNPJ Onda 2.4: badge da loja so quando o user tem 2+ empresas
  const showCompanyBadge = (companyCount || 1) > 1;

  // 28/12/2026: /vendas?venda=<id> abre aquela venda ("Últimas vendas" do Painel).
  const vendaDoLink = valorDoLink(params.venda);
  // /vendas?periodo=hoje mostra a lista daquele período, sem busca nem filtro que
  // tenham ficado de antes: o número do Painel tem de ser o que aparece aqui.
  const periodoPedido = periodoDoLink(valorDoLink(params.periodo));
  const mostrarPeriodoPedido = useCallback(function() {
    if (!periodoPedido) return;
    setActiveTab("vendas");
    setStatus("all");
    setSearch("");
    setMonthAnchor(spCurrentMonth());
    setPeriod(periodoPedido);
  }, [periodoPedido]);

  function handleSaleClick(sale: SaleListRow) {
    setSelectedSale(sale);
  }

  async function confirmHide() {
    const alvo = hideTarget;
    if (!alvo || isHiding) return;
    try {
      await hideSale({ saleId: alvo.id, companyId: alvo.company_id });
      toast.success("Venda cancelada excluída da lista.");
      setHideTarget(null);
    } catch (err: any) {
      toast.error(err?.data?.error || err?.message || "Não deu para excluir a venda agora. Tente de novo.");
      setHideTarget(null);
    }
  }

  // Lista vazia (item 12): o texto e o botão dependem do que está filtrando.
  const vazio = vazioDeVendas({
    periodo: period,
    mes: MONTH_NAMES[monthAnchor.m].toLowerCase() + " de " + monthAnchor.y,
    filtrando: !!search.trim() || status !== "all",
  });
  function acaoDoVazio() {
    if (vazio.acao === "caixa") { router.push("/(tabs)/pdv" as any); return; }
    if (vazio.acao === "limpar") { setSearch(""); setStatus("all"); }
    setPeriod("all");
  }

  const rotuloPeriodo = rotuloDoPeriodo(period, monthAnchor);

  const TABS_VENDAS: AbaDeVendasItem[] = [
    { key: "vendas", label: "Vendas" },
    // Mockup da condicional (C4): Vendas · Condicionais · Pedidos · Ranking ·
    // Fechamentos de caixa.
    ...(comCondicionais ? [{
      key: "condicionais",
      label: TEXTOS_DAS_CONDICIONAIS.aba + (condicionaisDaAba.contagem && condicionaisDaAba.contagem.em_aberto > 0 ? " " + condicionaisDaAba.contagem.em_aberto : ""),
      testID: "aba-vendas-condicionais",
    }] : []),
    // Mockup (parte 3): "Pedidos" entre Vendas e Ranking, com o numero dos abertos.
    ...(comPedidos ? [{
      key: "pedidos",
      label: TEXTOS_DOS_PEDIDOS.aba + (pedidosDaAba.numeros && pedidosDaAba.numeros.abertos > 0 ? " " + pedidosDaAba.numeros.abertos : ""),
      testID: "aba-vendas-pedidos",
    }] : []),
    { key: "ranking", label: "Ranking" },
    { key: "fechamentos", label: "Fechamentos de caixa" },
  ];

  // Subtítulo da aba Vendas (quadro aprovado): "42 vendas em dezembro de 2026 ·
  // R$ 6.438,30 de receita de vendas · ticket médio de R$ 152,82". O porquê da
  // "receita de vendas" (menor que a Receita do Painel) fica no title, no web.
  let subVendas: ReactNode = "Conferência das vendas do Caixa: detalhe, lançamento financeiro e cancelamento.";
  if (stats) {
    const partes = partesDoSubtitulo(stats, period, monthAnchor);
    const receita = partes.receita + " de receita de vendas";
    subVendas = (
      <>
        {partes.vendas + " · "}
        {WEB
          ? createElement("span", { title: AJUDA_RECEITA_DE_VENDAS, "data-testid": "vendas-receita-ajuda", style: { cursor: "help" } }, receita)
          : receita}
        {celular ? "" : " · " + partes.ticket}
      </>
    );
  }
  const heroSub = abaAtiva === "condicionais"
    ? TEXTOS_DAS_CONDICIONAIS.subtitulo
    : abaAtiva === "pedidos"
    ? TEXTOS_DOS_PEDIDOS.subtitulo
    : abaAtiva === "vendas"
    ? subVendas
    : abaAtiva === "ranking"
    ? "Quem vendeu mais no período: pódio, receita, ticket médio e evolução por vendedor."
    : "Fechamentos de caixa: totais do mês, filtros por empresa e por divergência, detalhe no drawer.";

  const nomeDaLoja = consolidatedView ? "Todas as lojas" : nomeDaLojaDe(company as any);
  const meta = "Conferência do caixa" + (!celular && nomeDaLoja ? " · " + nomeDaLoja : "");

  const ocupado = abaAtiva === "pedidos" ? pedidosDaAba.isFetching : isFetching;
  const planilha = (compacto: boolean) => (
    <BaixarPlanilhaDeVendas
      companyId={company?.id}
      consolidado={!!consolidatedView}
      podeVerCusto={!!podeVerCusto}
      filtros={{ date_from: range.from, date_to: range.to, status: status, q: search.trim() || undefined }}
      period={period}
      mes={monthAnchor}
      hoje={diaSP(new Date().toISOString())}
      compacto={compacto}
    />
  );
  const acoes = abaAtiva === "condicionais" ? undefined : (
    <>
      <Pilula
        peq={celular}
        testID="vendas-atualizar"
        disabled={ocupado}
        onPress={function() { if (abaAtiva === "pedidos") pedidosDaAba.refetch(); else refetch(); }}
      >
        {ocupado ? "Atualizando…" : "Atualizar"}
      </Pilula>
      {abaAtiva === "vendas" && !celular ? planilha(false) : null}
    </>
  );

  return (
    <ScrollView
      testID="vendas-tela"
      style={{ flex: 1, backgroundColor: C.bg }}
      contentContainerStyle={{ flexGrow: 1 }}
      {...(WEB ? ({ dataSet: { cfgRoot: "1" } } as any) : {})}
    >
      <View style={[s.content, { paddingHorizontal: celular ? 16 : 32, paddingTop: celular ? 22 : 40, paddingBottom: celular ? 28 : 56, gap: celular ? 16 : 22 }]}>
        {/* Os brilhos violeta de trás da tela (.spot), sem prender a rolagem. */}
        {WEB ? (
          <View style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, overflow: "hidden", pointerEvents: "none" } as any}>
            <View style={estiloSpot(celular ? { left: "-20%", top: 80, width: 420, height: 420 } : { left: "14%", top: 60, width: 900, height: 600 })} />
            <View style={estiloSpot(celular ? { left: "30%", top: 620, width: 360, height: 360, opacity: 0.5 } : { left: "58%", top: 620, width: 700, height: 560, opacity: 0.5 })} />
          </View>
        ) : null}

        <CabecalhoDeVendas meta={meta} subtitle={heroSub} actions={acoes} celular={celular} />

        {/* Abas em pílula (quadro aprovado); setas do teclado andam entre elas.
            25/11/2026 (C4): no celular, com a aba Condicionais, as pílulas
            quebram em linhas; sem ela, rolam de lado. */}
        <AbasDeVendas
          tabs={TABS_VENDAS}
          active={abaAtiva}
          onSelect={function(k: string) { setActiveTab(k as AbaDeVendas); }}
          quebraNoCelular={comCondicionais}
          celular={celular}
        />

        {abaAtiva === "condicionais" && <AbaCondicionais abrirId={voltaDoCaixa} onGastouPedido={() => setVoltaDoCaixa(null)} />}
        {abaAtiva === "pedidos" && <AbaPedidos />}

        {/* Ranking depende de um CNPJ especifico (o endpoint e
            /companies/:id/employees/ranking e o vinculo vendedor->empresa e por
            CNPJ). Em modo consolidado nao ha company.id — avisa em vez de
            renderizar um ranking vazio que parece "nenhuma venda". */}
        {abaAtiva === "ranking" && (consolidatedView || !company?.id ? (
          <View style={s.consolidatedBanner}>
            <Icon name="cart" size={14} color="#a78bfa" />
            <View style={{ flex: 1 }}>
              <Text style={s.consolidatedTitle}>Ranking disponível por empresa</Text>
              <Text style={s.consolidatedSub}>
                O ranking de vendedores é calculado por CNPJ. Escolha uma empresa específica no seletor para ver o pódio.
              </Text>
            </View>
          </View>
        ) : <SalesRanking />)}

        {abaAtiva === "fechamentos" && <FechamentosTab />}

        {abaAtiva === "vendas" && (<>

        {/* Lucro das vendas: só para quem vê custo (o servidor confirmou). */}
        {podeVerCusto ? (
          <PlacaDoLucro
            lucro={stats?.lucro}
            mostrar={mostrarLucro}
            onMostrar={trocarMostrarLucro}
            rotuloDoPeriodo={rotuloPeriodo}
            celular={celular}
          />
        ) : null}

        {/* MULTICNPJ Onda 2.4: "Por empresa" no consolidado, agora com custo e lucro. */}
        {consolidatedView && breakdown && breakdown.length > 1 && (
          <PorEmpresa lojas={breakdown as SalesBreakdown[]} comLucro={comLucro} rotuloDoPeriodo={rotuloPeriodo} celular={celular} />
        )}

        {/* FILTROS — I0.6 (16/09/2026): em telas largas (>=1024px)
            periodo+mes+status+busca ficam numa linha so. No celular o botão
            "Planilha" fica ao lado da busca (quadro aprovado). */}
        <VendasFiltros
          wide={filtrosLargos}
          period={period}
          onPeriodChange={setPeriod}
          monthAnchor={monthAnchor}
          onMonthAnchorChange={setMonthAnchor}
          customFromBr={customFromBr}
          onCustomFromBrChange={setCustomFromBr}
          customToBr={customToBr}
          onCustomToBrChange={setCustomToBr}
          onCustomFromIsoChange={setCustomFromIso}
          onCustomToIsoChange={setCustomToIso}
          status={status}
          onStatusChange={setStatus}
          search={search}
          onSearchChange={setSearch}
          aoLadoDaBusca={celular ? planilha(true) : undefined}
        />

        {/* LISTA */}
        {isLoading && (
          <View style={s.loadingBox}>
            <ActivityIndicator color={C.acc} />
            <Text style={tx(13, C.ink3)}>Carregando vendas…</Text>
          </View>
        )}

        {!isLoading && error && (
          <View style={s.errorBox}>
            <Icon name="alert" size={16} color={C.erro} />
            <Text style={[tx(13, C.erro), { flex: 1 }]}>
              {(error as any)?.data?.error || error.message || "Erro ao carregar vendas"}
            </Text>
          </View>
        )}

        {/* Pagina alem do fim (ex.: filtro encolheu a lista): oferecer a volta,
            senao a tela mente dizendo que nao existe venda no periodo. */}
        {!isLoading && !error && sales.length === 0 && effectivePage > 0 && (
          <View style={s.pagerEmpty}>
            <Text style={tx(13, C.ink3, "400", { textAlign: "center" })}>
              Não há mais vendas depois da página {totalPages} neste período.
            </Text>
            <Pilula peq onPress={function() { setPage(0); }}>‹ Voltar pra primeira página</Pilula>
          </View>
        )}

        {/* 25/10/2026 (tom das mensagens, item 12): reconhece, diz o que fazer
            e um botão — abrir o Caixa, ver o histórico inteiro ou limpar os filtros. */}
        {!isLoading && !error && sales.length === 0 && effectivePage === 0 && (
          <EmptyState
            icon="cart"
            iconColor={Colors.violet3}
            title={vazio.titulo}
            subtitle={vazio.texto}
            actionLabel={vazio.botao}
            onAction={acaoDoVazio}
          />
        )}

        {!isLoading && !error && sales.length > 0 && (
          <ListaDeVendas
            vendas={sales as SaleListRow[]}
            comLucro={comLucro}
            comLoja={showCompanyBadge}
            celular={celular}
            onAbrir={handleSaleClick}
            onExcluir={function(v: SaleListRow) { setHideTarget(v); }}
            rodape={total > PAGE_SIZE ? (
              /* PAGINACAO — 30 por pagina. Antes a tela pedia 100 de uma vez e
                 parava ali: numa loja movimentada o mes acabava no dia 15. */
              <PaginacaoDeVendas
                pagina={effectivePage}
                totalDePaginas={totalPages}
                primeira={firstOnPage}
                ultima={lastOnPage}
                total={total}
                podeVoltar={canPrev}
                podeAvancar={canNext}
                ocupado={isFetching}
                irPara={setPage}
              />
            ) : undefined}
          />
        )}

        </>)}
      </View>

      <AbrePeloLink pedido={periodoPedido} limpar={["periodo"]} mod="vendas" noConsolidado abrir={mostrarPeriodoPedido} />
      {vendaDoLink ? (
        <VendaDoLink
          key={vendaDoLink}
          venda={vendaDoLink}
          loja={valorDoLink(params.loja)}
          lojaDaLinha={(sales as SaleListRow[]).find(function(v) { return v.id === vendaDoLink; })?.company_id}
          listaPronta={!isLoading}
          onAbrir={setSelectedSale}
        />
      ) : null}

      {/* MODAL DE DETALHES — em consolidated, passa companyId+companyName do sale clicado */}
      <SaleDetailModal
        visible={!!selectedSale}
        saleId={selectedSale?.id ?? null}
        companyId={selectedSale?.company_id}
        companyName={showCompanyBadge ? selectedSale?.company_name : undefined}
        onClose={function() { setSelectedSale(null); }}
      />

      {/* 10/11/2026: confirmacao de excluir da lista a venda cancelada. */}
      <WebPortal active={!!hideTarget}>
        <ConfirmDialog
          visible={!!hideTarget}
          title="Excluir venda cancelada?"
          message="A venda cancelada sai da lista. O registro continua guardado para a contabilidade."
          confirmLabel={isHiding ? "Excluindo..." : "Excluir"}
          cancelLabel="Voltar"
          destructive
          onConfirm={confirmHide}
          onCancel={function() { if (!isHiding) setHideTarget(null); }}
        />
      </WebPortal>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  content: { width: "100%", maxWidth: 1244, alignSelf: "center", flexGrow: 1 },

  // Aviso do Ranking no consolidado (a aba continua como era).
  consolidatedBanner: {
    flexDirection: "row",
    gap: 10,
    alignItems: "flex-start",
    backgroundColor: "rgba(124,58,237,0.10)",
    borderWidth: 1,
    borderColor: "rgba(124,58,237,0.28)",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  consolidatedTitle: { fontSize: 12.5, fontWeight: "700", color: "#c4b5fd", letterSpacing: 0.2 },
  consolidatedSub: { fontSize: 11, color: Colors.ink3, marginTop: 2, lineHeight: 14 },

  // LISTA
  loadingBox: { paddingVertical: 60, alignItems: "center", gap: 12 },
  errorBox: { flexDirection: "row", alignItems: "center", gap: 10, padding: 16, backgroundColor: "rgba(248,113,113,.10)", borderRadius: 16, borderWidth: 1, borderColor: "rgba(248,113,113,.3)" },
  pagerEmpty: { alignItems: "center", gap: 10, padding: 24, borderRadius: 22, borderWidth: 1, borderColor: C.db },
});
