// ============================================================
// AURA. — Painel no Vidro (28/12/2026, mockup da Nina aprovado)
//
// Este arquivo guarda a PORTA (quem pode ver o Painel) e os números de
// /dashboard; o desenho mora em components/painel-vidro. As travas, na ordem:
//   1. sem "painel" nos módulos visíveis: vai para a primeira tela liberada;
//   2. permissão ainda carregando: tela vazia, nenhum número pisca;
//   3. o servidor nega (SEM_ACESSO_AO_PAINEL): a tela se fecha na hora e relê as
//      permissões, sem aviso.
// Loja sem nenhum produto e sem nenhuma venda vê o Painel de estreia no lugar
// (30/12/2026, components/estreia).
// ============================================================
import { useEffect, useState } from "react";
import { RefreshControl, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useAuthStore } from "@/stores/auth";
import { dashboardApi } from "@/services/api";
import { meAggregatesApi } from "@/services/meAggregates";
import { Colors } from "@/constants/colors";
import { TrialBanner } from "@/components/TrialBanner";
import { AvisoDeAtrasoNoPainel } from "@/components/AvisoDeAtrasoNoPainel";
import { AvisoVenceHojeNoPainel } from "@/components/billing/AvisoVenceHojeNoPainel";
import { SkeletonDashboard, SkeletonStyle } from "@/components/Skeleton";
import { toast } from "@/components/Toast";
import { useCompanyProfile } from "@/hooks/useCompanyProfile";
import { useModulosPorLoja, useVisibleModules, useVisibleModulesProntos } from "@/hooks/useVisibleModules";
import { useNetworkStatus } from "@/hooks/useNetworkStatus";
import { useEstoqueConsulta } from "@/hooks/useEstoqueConsulta";
import { useCheckinGate } from "@/hooks/useCheckin";
import { usePainelMei } from "@/hooks/usePainelMei";
import { useAvisoDoLimiteNoPainel } from "@/hooks/useLimiteDeNotas";
import { useValoresOcultos } from "@/stores/valoresOcultos";
import { painelPodeAparecer } from "@/utils/portaDoPainel";
import { rotaDoGraficoMei } from "@/utils/painelMei";
import { nomeDaLojaDe } from "@/utils/nomeDaLoja";
import { AvisoDoLimite } from "@/components/screens/nfe/LimiteDeNotas";
import { EMPTY_DATA, MOCK_DASHBOARD, greeting } from "@/components/screens/dashboard/types";
import { DashboardEmptyState } from "@/components/screens/dashboard/DashboardEmptyState";
import { FaixaNotaFiscalMei } from "@/components/screens/dashboard/FaixaNotaFiscalMei";
import { CartaoCalendarioPainel } from "@/components/calendario-financeiro/CartaoCalendarioPainel";
import { MOD_CALENDARIO, hojeEmSaoPaulo, reais } from "@/components/calendario-financeiro/regras";
import { PrimeirosPassosCard } from "@/components/onboarding/PrimeirosPassosCard";
import { ConfigurarJuntosCard } from "@/components/onboarding/ConfigurarJuntosCard";
import { useAbrirNaLoja } from "@/components/personalizados/consolidado/PartesDoConsolidado";
import { C, WEB, tx, useCfgBase } from "@/components/screens/configuracoes/casca/cfgVisual";
import { AnoDoMei } from "@/components/painel-vidro/AnoDoMei";
import { Atalhos } from "@/components/painel-vidro/Atalhos";
import { Cabecalho } from "@/components/painel-vidro/Cabecalho";
import { EscolherLoja } from "@/components/painel-vidro/EscolherLoja";
import { FilaDeAvisos } from "@/components/painel-vidro/FilaDeAvisos";
import { FundoDoPainel } from "@/components/painel-vidro/FundoDoPainel";
import { PainelVidro } from "@/components/painel-vidro/PainelVidro";
import { PrecisaDeVoce } from "@/components/painel-vidro/PrecisaDeVoce";
import { primeiraTelaLiberada } from "@/components/painel-vidro/portas";
import { LINK_NOVA_VENDA, atalhosDoPainel } from "@/components/painel-vidro/regras/atalhos";
import { fraseDoDia, metaDoPainel } from "@/components/painel-vidro/regras/cabecalho";
import { comparar, contraQuem, periodoDeAntes } from "@/components/painel-vidro/regras/comparacao";
import { lojasParaAbrir, modulosDeAlgumaLoja, pilulasDeLoja } from "@/components/painel-vidro/regras/lojas";
import { parcelasDeHoje } from "@/components/painel-vidro/regras/precisaDeVoce";
import { AO_VIVO, CHAVE_DAS_VENDAS_DO_PAINEL, useAgora, useVendasDoPainel } from "@/components/painel-vidro/useDadosDoPainel";
import { LARGURA_CELULAR } from "@/components/painel-vidro/useAvisosDaConta";
import { EstreiaDaLoja } from "@/components/estreia/EstreiaDaLoja";
import { nomeDoCumprimento } from "@/utils/nomeDoCumprimento";
import { EsperaDoPainel } from "@/components/estreia/PainelDeEstreia";
import { useEstreia } from "@/components/estreia/useEstreia";
import { MarcoNoPainel } from "@/components/marcos/MarcoNoPainel";
import { usePendencias } from "@/components/painel-vidro/usePendencias";

// No celular a página só tem a altura do que está nela, e a estreia é curta:
// ocupa a tela entre o topo (52) e a barra de baixo (60).
const TELA_CHEIA: any = WEB ? { minHeight: "calc(100dvh - 112px)" } : null;

export default function DashboardScreen() {
  // "Todas as lojas": /me/dashboard no lugar de /companies/:id/dashboard.
  var { user, company, token, isDemo, consolidatedView, companyCount, availableCompanies, loadCompanies, switchCompany } = useAuthStore();
  var router = useRouter();
  var queryClient = useQueryClient();
  var { width } = useWindowDimensions();
  var visibleMods = useVisibleModules();
  var modsPorLoja = useModulosPorLoja();
  // 22/12/2026: ver utils/portaDoPainel (os números já vão carregando).
  var modulosProntos = useVisibleModulesProntos();
  var { isOnline } = useNetworkStatus();
  // Cadastro novo passa pelo check-in de entrada; erro ou 404 = segue aqui.
  useCheckinGate();
  useCfgBase();
  var { tradeName } = useCompanyProfile();
  // Loja MEI: o ano contra o limite e a faixa da nota fiscal.
  var painelMei = usePainelMei();
  // Aviso das 150 notas do Essencial: o servidor decide quem vê.
  var avisoLimite = useAvisoDoLimiteNoPainel(!isDemo && !consolidatedView ? company?.id : null, painelMei.ehMei);
  var estoque = useEstoqueConsulta();
  var { m, ocultos } = useValoresOcultos();
  var agora = useAgora();
  var { abrir: abrirNaLoja, abrindo } = useAbrirNaLoja();
  var [redirecting, setRedirecting] = useState(false);
  var [refreshing, setRefreshing] = useState(false);
  var [emQualLoja, setEmQualLoja] = useState<{ nome: string; link: string; mod: string } | null>(null);

  // Os números se atualizam sozinhos (AO_VIVO), menos com a aba escondida.
  var { data, isLoading, isError, isFetching, error: erroDoPainel } = useQuery({
    queryKey: consolidatedView ? ["dashboard", "me"] : ["dashboard", company?.id],
    queryFn: function (): Promise<any> {
      return consolidatedView
        ? meAggregatesApi.dashboard()
        : dashboardApi.aggregate(company!.id);
    },
    enabled: (consolidatedView || !!company?.id) && !!token && !isDemo && !redirecting,
    retry: 1,
    staleTime: 15_000,
    refetchOnWindowFocus: true,
    ...AO_VIVO,
  });

  var negado = !isDemo && isError && (erroDoPainel as any)?.data?.code === "SEM_ACESSO_AO_PAINEL";

  useEffect(function() {
    if (visibleMods.size === 0) return;
    if (visibleMods.has("painel")) return;
    setRedirecting(true);
    var rota = primeiraTelaLiberada(visibleMods);
    if (rota) router.replace(rota as any);
  }, [visibleMods]);

  useEffect(function() {
    if (!isError || isDemo) return;
    // O dono desligou o Painel desta pessoa com o app aberto: o servidor já
    // nega; relê as permissões e a regra acima leva à primeira tela liberada.
    if (negado) {
      queryClient.invalidateQueries({ queryKey: ["my-permissions"] });
      return;
    }
    // Com números na tela, uma atualização que falhou não vira aviso a cada minuto.
    if (!data) toast.error("Erro ao carregar dashboard.");
  }, [isError, erroDoPainel]);

  useEffect(function() {
    if ((companyCount || 0) > 1 && !(availableCompanies || []).length && typeof loadCompanies === "function") {
      Promise.resolve(loadCompanies()).catch(function() {});
    }
  }, [companyCount]);

  var consolidado = !!consolidatedView;
  var hoje = hojeEmSaoPaulo(agora);
  var podeVer = !negado && painelPodeAparecer({ isDemo: !!isDemo, prontos: modulosProntos, online: isOnline, redirecionando: redirecting, visiveis: visibleMods });
  var verVendas = podeVer && !isDemo && visibleMods.has("vendas");
  var consultaDeVendas = useVendasDoPainel(verVendas);
  var vendas = consultaDeVendas.data?.sales || [];
  // Loja sem produto e sem venda: o Painel de estreia (components/estreia).
  var estreia = useEstreia({
    podeVer: podeVer, online: isOnline, visiveis: visibleMods, estoque: estoque, comCodigo: width > LARGURA_CELULAR,
    painel: { data: data, isError: isError, isFetching: isFetching }, vendas: verVendas ? consultaDeVendas : null,
  });
  var pendencias = usePendencias({ visiveis: podeVer ? visibleMods : new Set<string>(), isDemo: !!isDemo, consolidado: consolidado, hoje: hoje });

  function onRefresh() {
    setRefreshing(true);
    ([
      consolidatedView ? ["dashboard", "me"] : ["dashboard", company?.id],
      ["salesAnalytics"], [CHAVE_DAS_VENDAS_DO_PAINEL], ["employees-ranking"],
      ["birthdays", company?.id], ["commercial-dates", company?.id], ["nfce-emissions", company?.id],
    ] as any[]).forEach(function(chave) { queryClient.invalidateQueries({ queryKey: chave }); });
    queryClient.invalidateQueries({ queryKey: ["calendario-financeiro"] });
    setTimeout(function() { setRefreshing(false); }, 600);
  }

  if (!podeVer) return <View style={{ flex: 1, backgroundColor: "transparent" }} testID="painel-fechado" />;

  var celular = width <= LARGURA_CELULAR;
  var d: any = isDemo ? MOCK_DASHBOARD : (data || EMPTY_DATA);
  var semNumeros = !isDemo && !data;
  // Mês zerado: quem decide o texto (conta nova ou mês novo) é o DashboardEmptyState.
  var isEmpty = !isDemo && !isLoading && !semNumeros && d.revenue === 0 && d.expenses === 0 && d.salesToday === 0;
  // Olho fechado: a comparação também conta o valor.
  var seloDeHoje = isLoading || semNumeros || isDemo || ocultos ? null : comparar(d.salesToday, d.salesTodayPrev);
  var go = function(p: string) { router.push(p as any); };
  // Toque no gráfico do ano: Financeiro › Retirada. Sem o Financeiro, não abre.
  var rotaMei = rotaDoGraficoMei(visibleMods);
  var abrirMei = rotaMei ? function() { go(rotaMei as string); } : undefined;
  var verCalendarioDeContas = !isDemo && visibleMods.has(MOD_CALENDARIO);

  var lojas: any[] = availableCompanies || [];
  var nLojas = lojas.length || companyCount || 1;
  var nomeDaLoja = tradeName || nomeDaLojaDe(company);
  var firstName = nomeDoCumprimento(user?.name);
  // Em "Todas as lojas", o que cria alguma coisa pergunta a loja antes.
  var abrirAcao = function(nome: string, link: string, mod: string) {
    if (consolidado) setEmQualLoja({ nome: nome, link: link, mod: mod });
    else go(link);
  };
  var atalhos = atalhosDoPainel({ visiveis: consolidado ? modulosDeAlgumaLoja(modsPorLoja) : visibleMods, semMexerNoEstoque: estoque.consulta || estoque.carregando });

  return (
    <View style={[{ flex: 1, position: "relative" }, celular && estreia.fase !== "painel" ? TELA_CHEIA : null]} {...(WEB ? ({ dataSet: { cfgRoot: "1" } } as any) : null)}>
      <FundoDoPainel celular={celular} />
      {/* Na estreia a faixa do teste já faz parte da tela. */}
      {estreia.fase === "painel" ? <TrialBanner celular={celular} /> : null}
      {/* Mensalidade em aberto, antes da pausa das telas; no dia do vencimento, o lembrete. */}
      <AvisoDeAtrasoNoPainel />
      <AvisoVenceHojeNoPainel />
      {estreia.fase === "espera" ? <EsperaDoPainel celular={celular} /> : null}
      {estreia.fase === "estreia" ? (
        <EstreiaDaLoja celular={celular} loja={nomeDaLoja} nome={firstName} hoje={hoje} agora={agora} visiveis={visibleMods} foto={estreia.foto} mudanca={estreia.mudanca} onVerCompleto={estreia.verCompleto} />
      ) : null}
      {estreia.fase !== "painel" ? null : <>
      <SkeletonStyle />
      <ScrollView
        style={{ flex: 1, position: "relative", zIndex: 1 }}
        contentContainerStyle={celular
          ? { padding: 16, paddingBottom: 32, gap: 12, width: "100%" }
          : { paddingTop: 14, paddingHorizontal: 32, paddingBottom: 44, maxWidth: 1160, alignSelf: "center", width: "100%" }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.violet3} colors={[Colors.violet3]} />}
      >
        <Cabecalho
          celular={celular}
          meta={metaDoPainel({ loja: nomeDaLoja, consolidado: consolidado, nLojas: nLojas, hoje: hoje })}
          saudacao={greeting() + (firstName ? ", " + firstName : "")}
          frase={isLoading || semNumeros || isDemo ? null : fraseDoDia({
            valor: m(reais(d.salesToday)), n: d.salesCountToday || 0, consolidado: consolidado, nLojas: nLojas,
          })}
          selo={seloDeHoje ? { ...seloDeHoje, texto: seloDeHoje.texto + " " + contraQuem(seloDeHoje, periodoDeAntes("hoje", hoje)) } : null}
          lojas={isDemo ? [] : pilulasDeLoja({ consolidado: consolidado, atual: company as any, nomeAtual: nomeDaLoja, lojas: lojas })}
          onLoja={function(id) { switchCompany(id as any).catch(function(e: any) { toast.error(e?.message || "Não foi possível trocar de loja"); }); }}
          onNovaVenda={visibleMods.has("pdv") ? function() { abrirAcao("Nova venda", LINK_NOVA_VENDA, "pdv"); } : undefined}
        />

        <MarcoNoPainel ligado={isOnline && !semNumeros} celular={celular} loja={nomeDaLoja} hoje={hoje} vendeuHoje={(d.salesCountToday || 0) > 0} agora={agora} escreveValor={m}
          visiveis={visibleMods} semMexerNoEstoque={estoque.consulta || estoque.carregando} onAbrir={go} />
        {!isDemo && !consolidatedView && <FilaDeAvisos celular={celular} />}

        <View style={{ gap: 12, marginBottom: celular ? 4 : 22 }}>
          <Atalhos lista={atalhos} selos={{ receber: parcelasDeHoje(pendencias) }} celular={celular} onAbrir={function(a) { abrirAcao(a.nome, a.link, a.mod); }} />
          {consolidado && emQualLoja ? (
            <EscolherLoja acao={emQualLoja.nome} lojas={lojasParaAbrir(lojas, modsPorLoja, emQualLoja.mod)} abrindo={abrindo} celular={celular}
              onEscolher={function(id) { abrirNaLoja(id, emQualLoja!.link, id); }} onVoltar={function() { setEmQualLoja(null); }} />
          ) : null}
        </View>

        {/* Limite de notas, primeiros passos e "configurar junto": cartões no
            fluxo da página, cada um decide sozinho se aparece. Nunca modal. */}
        {avisoLimite.dados && avisoLimite.aviso ? (
          <AvisoDoLimite dados={avisoLimite.dados} aviso={avisoLimite.aviso} onAgoraNao={avisoLimite.agoraNao} />
        ) : null}
        {!isDemo && !consolidatedView && <PrimeirosPassosCard />}
        {!isDemo && !consolidatedView && <ConfigurarJuntosCard />}

        {isLoading && !isDemo && <SkeletonDashboard />}
        {!isLoading && painelMei.ehMei && painelMei.companyId && <FaixaNotaFiscalMei companyId={painelMei.companyId} semOfertaDaAutomatica={!!avisoLimite.aviso} />}

        {isEmpty && (
          <View style={{ gap: 16 }}>
            {pendencias && pendencias.length > 0 ? <PrecisaDeVoce lista={pendencias} celular={celular} onAbrir={go} /> : null}
            {/* Na loja MEI o ano aparece mesmo com o mês zerado (senão some todo dia 1º). */}
            {painelMei.grafico ? <AnoDoMei mei={painelMei.grafico} onAbrir={abrirMei} celular={celular} /> : null}
            <DashboardEmptyState name={firstName} data={d} onPress={go} visiveis={visibleMods} />
            {/* Mês zerado é quando mais importa ver o que vence. */}
            {verCalendarioDeContas && <CartaoCalendarioPainel />}
          </View>
        )}

        {!isLoading && !isEmpty && (
          <PainelVidro
            d={d}
            semNumeros={semNumeros}
            visiveis={visibleMods}
            isDemo={!!isDemo}
            consolidado={consolidado}
            escopo={consolidado ? "all" : company?.id || ""}
            nLojas={nLojas}
            agora={agora}
            hoje={hoje}
            celular={celular}
            pendencias={pendencias}
            vendas={vendas}
            mei={painelMei.grafico}
            onAbrirMei={abrirMei}
            verCalendario={verCalendarioDeContas}
            podePromocao={visibleMods.has("black_friday") && visibleMods.has("estoque") && !estoque.consulta && !estoque.carregando}
            onAbrir={go}
            onAbrirNaLoja={function(id) { abrirNaLoja(id, "/", id); }}
          />
        )}

        {isDemo && (
          <Text style={tx(12.5, C.ink3, "600", { textAlign: "center", marginTop: 16 })}>Modo demonstrativo · dados ilustrativos</Text>
        )}
      </ScrollView>
      </>}
    </View>
  );
}
