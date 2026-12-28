import { nomeDaLojaDe } from "@/utils/nomeDaLoja";
import { useState, useEffect } from "react";
import { View, Text, ScrollView, StyleSheet, TouchableOpacity, Platform, RefreshControl } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useAuthStore } from "@/stores/auth";
import { dashboardApi } from "@/services/api";
import { meAggregatesApi } from "@/services/meAggregates";
import { Colors, Glass } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import { TrialBanner } from "@/components/TrialBanner";
import { AvisoDeAtrasoNoPainel } from "@/components/AvisoDeAtrasoNoPainel";
import { AvisoVenceHojeNoPainel } from "@/components/billing/AvisoVenceHojeNoPainel";
import { SkeletonDashboard, SkeletonStyle } from "@/components/Skeleton";
import { toast } from "@/components/Toast";
import { ProfileBanner } from "@/components/ProfileBanner";
import { BrandBanner } from "@/components/BrandBanner";
import { VerifyEmailBanner } from "@/components/VerifyEmailBanner";
import { InstallBanner } from "@/components/InstallBanner";
import { ConviteDeAvisos } from "@/components/ConviteDeAvisos";
import { useCompanyProfile } from "@/hooks/useCompanyProfile";
import { useVisibleModules, useVisibleModulesProntos } from "@/hooks/useVisibleModules";
import { useNetworkStatus } from "@/hooks/useNetworkStatus";
import { painelPodeAparecer } from "@/utils/portaDoPainel";
import { useCheckinGate } from "@/hooks/useCheckin";
// 29/08/2026: helper compartilhado de plural (o ranking mostrava "1 vendas").
import { pluralize } from "@/utils/plural";

import { IS_WIDE, IS_WEB, MOCK_DASHBOARD, EMPTY_DATA, greeting, brToday, monthNameBR, daysInMonth, webOnly, fmt, formatTransactionDescription } from "@/components/screens/dashboard/types";
import { Avatar } from "@/components/screens/dashboard/Avatar";
import { PlanBadge } from "@/components/screens/dashboard/PlanBadge";
import { HeroCard } from "@/components/screens/dashboard/HeroCard";
import { FaixaNotaFiscalMei } from "@/components/screens/dashboard/FaixaNotaFiscalMei";
import { usePainelMei } from "@/hooks/usePainelMei";
import { rotaDoGraficoMei } from "@/utils/painelMei";
import { AvisoDoLimite } from "@/components/screens/nfe/LimiteDeNotas";
import { useAvisoDoLimiteNoPainel } from "@/hooks/useLimiteDeNotas";
import { KPIGrid } from "@/components/screens/dashboard/KPIGrid";
import { SaleRow } from "@/components/screens/dashboard/SaleRow";
import { ObligationRow } from "@/components/screens/dashboard/ObligationRow";
import { SalesAnalyticsCard } from "@/components/screens/dashboard/SalesAnalyticsCard";
import { TopSellersCard } from "@/components/screens/dashboard/TopSellersCard";
import { BirthdaysCard } from "@/components/screens/dashboard/BirthdaysCard";
import { DashboardEmptyState } from "@/components/screens/dashboard/DashboardEmptyState";
import { ConsolidatedBreakdownCard } from "@/components/screens/dashboard/ConsolidatedBreakdownCard";
import { CalendarioComercialCard } from "@/components/screens/dashboard/CalendarioComercialCard";
import { CartaoCalendarioPainel } from "@/components/calendario-financeiro/CartaoCalendarioPainel";
import { MOD_CALENDARIO } from "@/components/calendario-financeiro/regras";
import { PrimeirosPassosCard } from "@/components/onboarding/PrimeirosPassosCard";
import { ConfigurarJuntosCard } from "@/components/onboarding/ConfigurarJuntosCard";
import { WhatsappNaoConfirmadoFaixa } from "@/components/onboarding/WhatsappNaoConfirmadoFaixa";

var FALLBACK_ROUTES: { mod: string; route: string }[] = [
  { mod: "pdv", route: "/pdv" },
  { mod: "estoque", route: "/estoque" },
  { mod: "financeiro", route: "/financeiro" },
  { mod: "clientes", route: "/clientes" },
  { mod: "nfe", route: "/nfe" },
  { mod: "contabilidade", route: "/contabilidade" },
  { mod: "folha", route: "/folha" },
  { mod: "agendamento", route: "/agendamento" },
  { mod: "canal", route: "/canal" },
  { mod: "agentes", route: "/agentes" },
  { mod: "configuracoes", route: "/configuracoes" },
];

function AuraDesignStyle() {
  if (!IS_WEB) return null;
  const css = `
    @keyframes auraSpin { to { transform: rotate(360deg); } }
    @keyframes auraDrawLine { from { stroke-dashoffset: 1200; } to { stroke-dashoffset: 0; } }
    @keyframes auraPulse { 0%,100% { opacity: 1; transform: scale(1); } 50% { opacity: 0.4; transform: scale(1.4); } }
    @keyframes auraHeroShift { 0%,100% { transform: translate(0,0); } 50% { transform: translate(-80px, 40px); } }
    @keyframes auraOrbFloat {
      0%,100% { transform: translate(0,0) scale(1); }
      33%      { transform: translate(60px,-40px) scale(1.10); }
      66%      { transform: translate(-40px,60px) scale(0.95); }
    }
    @keyframes auraFadeUp { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: translateY(0); } }
    @keyframes auraRingExpand { 0% { r: 6; opacity: 0.8; } 100% { r: 18; opacity: 0; } }

    /* 01/09/2026 — QA de tato. A sidebar respondia ao mouse; os cards de KPI,
       não: elementos clicáveis que não pareciam clicáveis. A regra abaixo só
       REALÇA o que já está na tela (elevação de 2px + sombra + borda). Nada é
       revelado por hover, então em touch, onde hover não existe, não se perde
       nenhuma informação nem nenhuma ação — CLAUDE.md item 7.
       16/09/2026 (Fase 0): o bloco "Acesso rápido" que também usava esta
       regra foi removido (duplicava o menu lateral); [data-aura-hover="card"]
       continua servindo os cards de KPI. */
    [data-aura-hover="card"] {
      transition: transform 0.16s cubic-bezier(0.3, 0, 0.2, 1),
                  box-shadow 0.16s cubic-bezier(0.3, 0, 0.2, 1),
                  border-color 0.16s cubic-bezier(0.3, 0, 0.2, 1);
    }
    @media (hover: hover) and (pointer: fine) {
      [data-aura-hover="card"]:hover {
        transform: translateY(-2px);
        border-color: rgba(124,58,237,0.45) !important;
        box-shadow: 0 12px 26px -14px rgba(124,58,237,0.55), 0 2px 6px rgba(15,10,40,0.10);
      }
    }
    /* Teclado: o foco precisa ser tão visível quanto o hover. */
    [data-aura-hover="card"]:focus-visible {
      outline: 2px solid #a78bfa;
      outline-offset: 3px;
      border-color: rgba(124,58,237,0.45) !important;
    }
    /* Touch e mouse: o realce do toque não depende de hover nenhum. */
    [data-aura-hover="card"]:active {
      transform: translateY(0);
      border-color: rgba(124,58,237,0.45) !important;
    }
    @media (prefers-reduced-motion: reduce) {
      [data-aura-hover="card"] {
        transition: box-shadow 0.16s linear, border-color 0.16s linear;
      }
      [data-aura-hover="card"]:hover,
      [data-aura-hover="card"]:active { transform: none; }
      .aura-orb { animation: none !important; }
    }
  `;
  return <style dangerouslySetInnerHTML={{ __html: css }} />;
}

function AuraBackdrop() {
  if (!IS_WEB) return null;
  const style = {
    position: "fixed", inset: 0, zIndex: 0, pointerEvents: "none", overflow: "hidden",
  } as any;
  const orb = {
    position: "absolute", borderRadius: "50%", filter: "blur(80px)",
    opacity: 0.40, animation: "auraOrbFloat 18s ease-in-out infinite",
  } as any;
  const grid = {
    position: "absolute", inset: 0,
    backgroundImage:
      "linear-gradient(rgba(124,58,237,0.04) 1px, transparent 1px), linear-gradient(90deg, rgba(124,58,237,0.04) 1px, transparent 1px)",
    backgroundSize: "56px 56px",
    maskImage: "radial-gradient(ellipse at center, #000 0%, transparent 75%)",
    WebkitMaskImage: "radial-gradient(ellipse at center, #000 0%, transparent 75%)",
  } as any;
  return (
    <div style={style}>
      <div style={grid} />
      {/* className só existe pro @media (prefers-reduced-motion) desligar
          a animação — o estilo continua inline. */}
      <div className="aura-orb" style={{ ...orb, width: 520, height: 520, top: -120, left: -80, background: "radial-gradient(circle, #6d28d9, transparent 70%)" }} />
      <div className="aura-orb" style={{ ...orb, width: 460, height: 460, bottom: -80, right: -60, background: "radial-gradient(circle, #4f5bd5, transparent 70%)", animationDelay: "-6s", animationDuration: "22s" }} />
      <div className="aura-orb" style={{ ...orb, width: 380, height: 380, top: "40%", left: "50%", background: "radial-gradient(circle, #8b5cf6, transparent 70%)", opacity: 0.28, animationDelay: "-12s", animationDuration: "26s" }} />
    </div>
  );
}

export default function DashboardScreen() {
  // MULTICNPJ Sessao 2 Onda 2.1: detecta consolidatedView e usa /me/dashboard
  // em vez de /companies/:id/dashboard quando user esta em modo "todas as empresas".
  var { user, company, token, isDemo, logout, consolidatedView, companyCount } = useAuthStore();
  var router = useRouter();
  var queryClient = useQueryClient();
  var visibleMods = useVisibleModules();
  // 22/12/2026: ver utils/portaDoPainel (os números já vão carregando).
  var modulosProntos = useVisibleModulesProntos();
  var { isOnline } = useNetworkStatus();
  // 14/10/2026 (t1-12 parte 2): cadastro novo passa pelo check-in de entrada
  // (3 perguntas em chip, Pular sempre visivel) antes do Painel. So leva ate
  // la quando o backend diz `habilitado`; erro ou 404 = segue no Painel.
  useCheckinGate();
  var { tradeName } = useCompanyProfile();
  // F1-3 (Painel do MEI, 21/12/2026): na loja MEI o cartão principal mostra
  // o ano contra o limite e, a partir de 28/12, a faixa da nota fiscal. Fora
  // do MEI, no consolidado e na demonstração, nada muda (o hook devolve vazio).
  var painelMei = usePainelMei();
  // F1-4 (21/12/2026): aviso das 150 notas do Essencial (passou ou dois
  // meses). O servidor decide quem vê; consolidado e demonstração, nada.
  var avisoLimite = useAvisoDoLimiteNoPainel(!isDemo && !consolidatedView ? company?.id : null, painelMei.ehMei);
  var [redirecting, setRedirecting] = useState(false);
  var [refreshing, setRefreshing] = useState(false);

  // Query: ramifica entre per-company e consolidated.
  // 11/05/2026: staleTime 60s -> 15s + refetchOnWindowFocus true. KPI
  // "Vendas Hoje" e operacional ao vivo; cache longo confunde lojista
  // quando uma venda nova nao aparece logo (Eryca Finesse 11/05).
  var { data, isLoading, isError, isFetching, error: erroDoPainel } = useQuery({
    queryKey: consolidatedView ? ["dashboard", "me"] : ["dashboard", company?.id],
    queryFn: function () {
      return consolidatedView
        ? meAggregatesApi.dashboard()
        : dashboardApi.aggregate(company!.id);
    },
    enabled: (consolidatedView || !!company?.id) && !!token && !isDemo && !redirecting,
    retry: 1,
    staleTime: 15_000,
    refetchOnWindowFocus: true,
  });

  useEffect(function() {
    if (visibleMods.size === 0) return;
    if (visibleMods.has("painel")) return;
    setRedirecting(true);
    for (var i = 0; i < FALLBACK_ROUTES.length; i++) {
      if (visibleMods.has(FALLBACK_ROUTES[i].mod)) {
        router.replace(FALLBACK_ROUTES[i].route as any);
        return;
      }
    }
  }, [visibleMods]);

  useEffect(function() {
    if (!isError || isDemo) return;
    // O dono desligou o Painel desta pessoa com o app aberto: o servidor já
    // nega; relê as permissões e a regra acima leva à primeira tela liberada.
    if ((erroDoPainel as any)?.data?.code === "SEM_ACESSO_AO_PAINEL") {
      queryClient.invalidateQueries({ queryKey: ["my-permissions"] });
      return;
    }
    toast.error("Erro ao carregar dashboard.");
  }, [isError, erroDoPainel]);

  var verCalendarioDeContas = !isDemo && visibleMods.has(MOD_CALENDARIO);

  function onRefresh() {
    setRefreshing(true);
    queryClient.invalidateQueries({ queryKey: consolidatedView ? ["dashboard", "me"] : ["dashboard", company?.id] });
    queryClient.invalidateQueries({ queryKey: ["salesAnalytics"] });
    queryClient.invalidateQueries({ queryKey: ["products-ranking"] });
    queryClient.invalidateQueries({ queryKey: ["employees-ranking"] });
    queryClient.invalidateQueries({ queryKey: ["birthdays", company?.id] });
    queryClient.invalidateQueries({ queryKey: ["birthday-sent", company?.id] });
    queryClient.invalidateQueries({ queryKey: ["commercial-dates", company?.id] });
    queryClient.invalidateQueries({ queryKey: ["calendario-financeiro"] });
    setTimeout(function() { setRefreshing(false); }, 600);
  }

  if (!painelPodeAparecer({ isDemo: !!isDemo, prontos: modulosProntos, online: isOnline, redirecionando: redirecting, visiveis: visibleMods })) {
    return <View style={{ flex: 1, backgroundColor: "transparent" }} />;
  }

  var d = isDemo ? MOCK_DASHBOARD : (data || EMPTY_DATA);
  // 01/09/2026: "mês atual zerado" continua sendo o gatilho do estado
  // vazio, mas quem decide o TEXTO agora é o DashboardEmptyState — conta
  // nova e mês novo são coisas diferentes.
  var isEmpty = !isDemo && !isLoading && !isError && d.revenue === 0 && d.expenses === 0 && d.salesToday === 0;
  var go = function(p: string) { router.push(p as any); };
  // Toque no gráfico do ano: Financeiro › Retirada, rolando até o quadro do
  // MEI. Sem acesso ao Financeiro (plano, módulo ou permissão), não abre.
  var rotaMei = rotaDoGraficoMei(visibleMods);
  var abrirMei = rotaMei ? function() { go(rotaMei as string); } : undefined;
  var cartaoPrincipal = (
    <HeroCard
      net={d.net}
      sparkNet={d.sparkNet}
      revenue={d.revenue}
      expenses={d.expenses}
      projection={projection}
      netDelta={d.netDelta}
      mei={painelMei.grafico}
      onAbrirMei={abrirMei}
    />
  );

  // 01/09/2026: dia/mês/ano sempre no fuso do Brasil. Com new Date() em
  // UTC a virada acontece às 21h do dia 31 — o Painel mudava de mês três
  // horas antes e a projeção dividia pelo tamanho do mês errado.
  var brNow = brToday();

  // Projection fim-do-mes
  var projection = (d as any).projection;
  if (!projection && d.revenue) {
    var dom = brNow.day;
    var dim = daysInMonth(brNow.year, brNow.month);
    projection = Math.round(d.net * (dim / Math.max(dom, 1)));
  }

  var firstName = user?.name?.split(" ")[0] ?? "usuário";
  // MULTICNPJ Sessao 2: header reflete o modo (consolidado vs empresa especifica)
  var companyLabel = consolidatedView
    ? "Visão consolidada · " + pluralize(companyCount, "empresa", "empresas")
    : (tradeName || nomeDaLojaDe(company) || "---");

  // Breakdown so existe quando consolidated
  var breakdown = consolidatedView ? (d as any).breakdown : null;

  return (
    <View style={{ flex: 1, position: "relative" }}>
      <AuraDesignStyle />
      <AuraBackdrop />
      <TrialBanner />
      {/* tq-86: mensalidade em aberto, antes da pausa das telas (dia 7). */}
      <AvisoDeAtrasoNoPainel />
      {/* 08/12/2026: no dia do vencimento, com a assinatura em dia (com a faixa de atraso, esta some). */}
      <AvisoVenceHojeNoPainel />
      <SkeletonStyle />
      <ScrollView
        style={s.scroll}
        contentContainerStyle={s.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing || (isFetching && !isLoading)}
            onRefresh={onRefresh}
            tintColor={Colors.violet3}
            colors={[Colors.violet3]}
          />
        }
      >

        {/* ---- HEADER ---- */}
        <View style={s.header}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 14, flexShrink: 1, minWidth: 0 }}>
            <Avatar name={user?.name ?? "A"} size={IS_WIDE ? 48 : 42} />
            <View style={{ flexShrink: 1, minWidth: 0 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 3 }}>
                <View style={s.liveDot} />
                <Text style={s.gh}>{greeting()}, {firstName}</Text>
              </View>
              <Text style={s.cn} numberOfLines={1}>{companyLabel}  ·  ao vivo</Text>
            </View>
          </View>
          <BrandBanner mode="header" />
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            {/* Em modo consolidado, plan badge vem do company.plan que e null — esconde. */}
            {!consolidatedView && <PlanBadge plan={company?.plan ?? "essencial"} />}
            <TouchableOpacity onPress={logout} style={s.lo}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Icon name="logout" size={14} color={Colors.ink3} />
                <Text style={s.lt}>Sair</Text>
              </View>
            </TouchableOpacity>
          </View>
        </View>

        {!consolidatedView && <ProfileBanner />}
        {!isDemo && !consolidatedView && <VerifyEmailBanner />}
        {/* tq-115 (26/10/2026): WhatsApp do cadastro ainda não confirmado.
            Uma leitura do /auth/me ao abrir; só o dono; some quando confirma. */}
        {!isDemo && !consolidatedView && <WhatsappNaoConfirmadoFaixa />}
        {/* PWA (22/09/2026): convite para instalar a Aura no celular. Só em
            tela de celular, só na web, só enquanto não estiver instalada e
            não tiver sido dispensado; o componente decide sozinho. */}
        {!isDemo && <InstallBanner />}
        {/* 04/11/2026: convite para ligar os avisos no celular (venda,
            crediário, orçamento, pedido online). Uma vez por aparelho, só
            para quem decide (dona, admin, acesso total); o componente
            decide sozinho. */}
        {!isDemo && <ConviteDeAvisos />}

        {/* 05/10/2026: primeiros passos da frente — cartão no fluxo da página
            (não é modal nem banner flutuante). Some sozinho na visão
            consolidada, sem frente, dispensado ou com tudo feito. */}
        {/* F1-4: aviso do limite de notas no fluxo da página, depois dos
            avisos que já existem e antes dos primeiros passos. Nunca modal. */}
        {avisoLimite.dados && avisoLimite.aviso ? (
          <AvisoDoLimite dados={avisoLimite.dados} aviso={avisoLimite.aviso} onAgoraNao={avisoLimite.agoraNao} />
        ) : null}
        {!isDemo && !consolidatedView && <PrimeirosPassosCard />}
        {/* 18/10/2026 (f2-04): oferta de 20 minutos "configurar junto" pelo
            WhatsApp, cartão no fluxo logo abaixo dos primeiros passos. O
            servidor decide se aparece (cadastro novo, sem assinatura). */}
        {!isDemo && !consolidatedView && <ConfigurarJuntosCard />}

        {isLoading && !isDemo && <SkeletonDashboard />}
        {/* F1-3: faixa da nota fiscal da loja MEI, acima do cartão principal
            (decide sozinha a data, o "Agora não" e o estado da nota). */}
        {!isLoading && painelMei.ehMei && painelMei.companyId && <FaixaNotaFiscalMei companyId={painelMei.companyId} semOfertaDaAutomatica={!!avisoLimite.aviso} />}
        {/* F1-3: na loja MEI o cartão aparece mesmo com o mês zerado (senão o
            gráfico do ano some todo dia 1º). */}
        {isEmpty && painelMei.grafico && cartaoPrincipal}
        {isEmpty && <DashboardEmptyState name={firstName} data={d} onPress={go} />}
        {/* Mês zerado (todo dia 1º) é quando mais importa ver o que vence. */}
        {isEmpty && verCalendarioDeContas && <CartaoCalendarioPainel />}

        {!isLoading && !isEmpty && (
          <>
            {cartaoPrincipal}

            {/* ---- MULTICNPJ: Breakdown por empresa (so consolidated) ---- */}
            {consolidatedView && breakdown && breakdown.length > 0 && (
              <ConsolidatedBreakdownCard breakdown={breakdown} />
            )}

            {/* ---- VISAO GERAL (KPI grid) ---- */}
            <View style={s.secTitleRow}>
              <View style={s.secBar} />
              <Text style={s.secTitle}>Visão geral</Text>
              <View style={s.secCount}><Text style={s.secCountText}>{monthNameBR(brNow.month, false).slice(0, 3)} {String(brNow.year).slice(-2)}</Text></View>
            </View>
            <KPIGrid d={d} onNavigate={go} />

            {/* ---- CALENDÁRIO DE CONTAS (28/12/2026) ----
                O que vence na semana, acima dos cartões de consulta. Busca os
                próprios dados depois dos números e some se a rota falhar. */}
            {verCalendarioDeContas && <CartaoCalendarioPainel />}

            {/* ---- VENDAS (analytics) ----
                16/09/2026 (Fase 0): Vendas do dia, Aniversariantes e Top
                vendedores pedem ação hoje — sobem pra cima do Calendário
                comercial, que é mais consulta do que ação.
                MULTICNPJ Onda 2.6: SalesAnalyticsCard agora funciona em consolidated
                via /me/sales/analytics (useSalesAnalytics ramifica internamente).
                TopSellersCard ainda per-company (escondido em consolidated por ora
                — proxima onda de polish, se houver demanda). BirthdaysCard passou
                a somar todas as lojas no consolidado (Fase 1, C1.8).
                06/05/2026: "Ver análise completa" deep-linka pra Curva ABC dentro
                da aba Receitas (foco abc -> auto-scroll na tela de Financeiro). */}
            {!isDemo && <SalesAnalyticsCard onPress={function() { go("/financeiro?tab=receitas&focus=abc"); }} />}
            {/* MULTICNPJ Fase 1 (C1.8): BirthdaysCard agora sabe se virar
                sozinho no consolidado (soma todas as lojas via
                /me/customers) — o motivo de estar escondido era só
                `company` ficar null nesse modo, não falta de dado. Ver o
                comentário grande em BirthdaysCard.tsx. */}
            {!isDemo && <BirthdaysCard />}
            {/* 02/08/2026: ranking completo migrou de /folha pra aba propria em
                /vendas — deep-link direto na aba pra nao cair na listagem. */}
            {!isDemo && !consolidatedView && <TopSellersCard onSeeAll={function() { go("/vendas?tab=ranking"); }} />}

            {/* ---- CALENDARIO COMERCIAL (datas que movimentam o comercio) ----
                Posicao: abaixo do Top vendedores e acima de Obrigações/Últimas
                transações — é consulta, não pede ação no dia. Per-company
                (escondido em consolidado e demo). */}
            {!isDemo && !consolidatedView && <CalendarioComercialCard />}

            {/* ---- OBRIGACOES ---- */}
            {d.obligations && d.obligations.length > 0 && (
              <>
                <View style={s.secTitleRow}>
                  <View style={s.secBar} />
                  <Text style={s.secTitle}>Obrigações contábeis</Text>
                  <View style={[s.secCount, { backgroundColor: "rgba(251,191,36,0.14)", borderColor: "rgba(251,191,36,0.28)", borderWidth: 1 }]}>
                    <Text style={[s.secCountText, { color: Colors.amber, fontWeight: "700" }]}>{pluralize(d.obligations.length, "aberta", "abertas")}</Text>
                  </View>
                </View>
                <View style={s.panel}>
                  {d.obligations.map(function(o: any) {
                    // Em consolidated, prefixa nome da empresa pra distinguir.
                    var nameWithCompany = consolidatedView && o.company_name
                      ? o.company_name + " — " + o.name
                      : o.name;
                    return <ObligationRow key={o.id} name={nameWithCompany} due={o.due} amount={o.amount} status={o.status} category={o.category} />;
                  })}
                  <View style={s.panelFoot}><Text style={s.panelFootText}>Apoio contábil informativo  ·  estimativa</Text></View>
                </View>
              </>
            )}

            {/* ---- ULTIMAS TRANSACOES ---- */}
            {d.recentSales && d.recentSales.length > 0 && (
              <>
                <View style={s.secTitleRow}>
                  <View style={s.secBar} />
                  <Text style={s.secTitle}>Últimas transações</Text>
                  <TouchableOpacity onPress={function() { go("/financeiro"); }} style={{ marginLeft: "auto" }}>
                    <Text style={s.secCta}>Ver todas  ›</Text>
                  </TouchableOpacity>
                </View>
                <View style={s.panel}>
                  {d.recentSales.map(function(sl: any) {
                    // 16/09/2026 (Fase 0): descrição sem o id do sistema — o
                    // backend cai em "Crediario – venda <uuid>" quando não
                    // tem nome melhor pra mostrar.
                    var description = formatTransactionDescription(sl);
                    // Em consolidated, mostra de qual empresa veio.
                    var customerWithCompany = consolidatedView && sl.company_name
                      ? description + " · " + sl.company_name
                      : description;
                    return <SaleRow key={sl.id || description + sl.time} customer={customerWithCompany} amount={sl.amount} time={sl.time} method={sl.method} type={sl.type} />;
                  })}
                </View>
              </>
            )}
          </>
        )}

        {isDemo && (
          <View style={s.dm}><Text style={s.dmt}>Modo demonstrativo · dados ilustrativos</Text></View>
        )}
      </ScrollView>
    </View>
  );
}

var s = StyleSheet.create({
  scroll: { flex: 1, position: "relative", zIndex: 1 },
  content: {
    padding: IS_WIDE ? 32 : 20,
    paddingBottom: 64,
    maxWidth: 1200,
    alignSelf: "center",
    width: "100%",
  },
  header: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    marginBottom: 24, flexWrap: "wrap", gap: 12,
  },
  liveDot: {
    width: 6, height: 6, borderRadius: 3, backgroundColor: Colors.green,
    shadowColor: Colors.green, shadowOpacity: 1 as any, shadowRadius: 6,
    ...(Platform.OS === "web" ? (webOnly({ animation: "auraPulse 1.8s ease-in-out infinite" }) as any) : null),
  },
  gh: { fontSize: 20, color: Colors.ink, fontWeight: "600", letterSpacing: -0.3 },
  cn: { fontSize: 11, color: Colors.ink3, fontWeight: "500", letterSpacing: 0.6, textTransform: "uppercase", fontFamily: (Platform.OS === "web" ? "ui-monospace, SFMono-Regular, Menlo, Monaco, monospace" : undefined) },
  lo: {
    paddingHorizontal: 10, paddingVertical: 8, borderRadius: 10,
    borderWidth: 1, borderColor: Glass.lineBorderCard,
    backgroundColor: Glass.lineWhisper,
  },
  lt: { fontSize: 11, color: Colors.ink3, fontWeight: "600" },

  secTitleRow: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 8, marginBottom: 14 },
  secBar: { width: 4, height: 18, borderRadius: 2, backgroundColor: Colors.violet },
  secTitle: { fontSize: 17, color: Colors.ink, fontWeight: "600", letterSpacing: -0.2 },
  secCount: {
    paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6,
    backgroundColor: Glass.lineFaint,
  },
  secCountText: { fontSize: 10, color: Colors.ink3, letterSpacing: 0.5, fontFamily: (Platform.OS === "web" ? "ui-monospace, SFMono-Regular, Menlo, Monaco, monospace" : undefined) },
  secCta: { fontSize: 12, color: Colors.violet3, fontWeight: "600" },

  panel: {
    backgroundColor: Colors.bg3, borderRadius: 20, padding: 16,
    borderWidth: 1, borderColor: Glass.lineBorderCard,
    marginBottom: 24,
    ...(Platform.OS === "web" ? (webOnly({ backdropFilter: "blur(14px)", WebkitBackdropFilter: "blur(14px)", background: Glass.card, boxShadow: Glass.cardShadow }) as any) : null),
  },
  panelFoot: { paddingTop: 12, alignItems: "center" },
  panelFootText: { fontSize: 10, color: Colors.ink3, letterSpacing: 0.3 },

  dm: {
    alignSelf: "center",
    backgroundColor: "rgba(124,58,237,0.14)",
    borderRadius: 999, paddingHorizontal: 18, paddingVertical: 8,
    marginTop: 12, borderWidth: 1, borderColor: "rgba(124,58,237,0.28)",
  },
  dmt: { fontSize: 11, color: Colors.violet3, fontWeight: "700", letterSpacing: 0.8, textTransform: "uppercase" },
});
