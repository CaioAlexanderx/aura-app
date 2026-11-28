// ============================================================
// WhatsApp (varejo) — Fase 6i
//
// Esta tela era 100% maquete: conversas, automações e campanhas saíam de
// MOCK_* em components/screens/whatsapp/types. O modo demonstração ainda
// precisa dela (é o que o vendedor mostra), então a maquete continua
// viva — mas SÓ para `isDemo`. Company real nunca vê mock: ela vê o
// WhatsApp oficial da loja, com as mesmas guardas de custo do dojô.
//
// 26/11/2026 — duas abas no topo:
//   Conversas      — a caixa de atendimento (HubView), que morava em
//                    Agentes → Atendimento. Só aparece com o módulo
//                    hub_social visível; sem ele a tela é só Configurações.
//   Automáticas · Venda+ — as mensagens que trabalham sozinhas (Aniversário e
//                    Crediário abrem pelo "Ajustar" das Automáticas)
//   Configurações  — Conexão (conectar o número, os saldos e a Autorização das clientes) e Mensagens (MensagensConfig)
//
// 27/11/2026 (virada): a tela nova vale para todas as lojas. Sumiram do
// visível os templates, a fila de cobranças e o resto do bastidor (Cloud API).
import { useState, useRef, useEffect } from "react";
import { View, Text, ScrollView, StyleSheet, Pressable, Dimensions, ActivityIndicator, Platform } from "react-native";
import { router, Redirect, useLocalSearchParams } from "expo-router";
import { aurinhaVisivel } from "@/utils/aurinhaLiberada";
import { empresaSandbox, whatsappOficialVisivel } from "@/utils/whatsappOficialLiberado";
import { Colors } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import { useAuthStore } from "@/stores/auth";
import { useWhatsApp } from "@/hooks/useWhatsApp";
import { useWaVarejo } from "@/hooks/useWaVarejo";
import { TabConversas } from "@/components/screens/whatsapp/TabConversas";
import { TabAutomacoes } from "@/components/screens/whatsapp/TabAutomacoes";
import { TabCampanhas } from "@/components/screens/whatsapp/TabCampanhas";
import { TabConfig } from "@/components/screens/whatsapp/TabConfig";
import { TABS } from "@/components/screens/whatsapp/types";
import { ConexaoCard } from "@/components/whatsapp/ConexaoCard";
import { MensagensConfig } from "@/components/whatsapp/MensagensConfig";
// "Autorização das clientes": a pergunta do aceite para novidades (marketing), em Configurações > Conexão.
import { ConsentimentoMarketingCard } from "@/components/whatsapp/ConsentimentoMarketingCard";
import { fmtPhoneBR } from "@/components/whatsapp/waGuards";
import { ScreenHero, ScreenTabs, type ScreenTabItem } from "@/components/ScreenHero";
import { HubView } from "@/components/screens/hub/HubView";
import { MedidorHub } from "@/components/screens/hub/MedidorHub";
import { useVisibleModules } from "@/hooks/useVisibleModules";
import { useWaSaldo } from "@/hooks/useWaSaldo";
import { useWaAutomaticas } from "@/hooks/useWaAutomaticas";
import { AutomaticasCard } from "@/components/whatsapp/AutomaticasCard";
import { AniversarioConfig } from "@/components/whatsapp/AniversarioConfig";
import { VendaMaisConfig } from "@/components/whatsapp/VendaMaisConfig";
import { CrediarioConfig } from "@/components/whatsapp/CrediarioConfig";
import type { WaAutoKey } from "@/services/waConfigApi";
import { MedidorSaldoCard, SaldosApagados } from "@/components/whatsapp/MedidorSaldoCard";
import { ESCURO, Pilula, Spots, V, t, useWaFontes, useWaKeyframes, useWaQuedas } from "@/components/whatsapp/waVidro";
import { CabecalhoWa, ListaAbas } from "@/components/whatsapp/CabecalhoWa";
import { WaGuiasHost } from "@/components/whatsapp/guias/WaGuiasHost";
import { useWaGuias } from "@/stores/waGuias";
import type { DestinoAba } from "@/components/whatsapp/guias/guiasConteudo";

const IS_WIDE = (typeof window !== "undefined" ? window.innerWidth : Dimensions.get("window").width) > 768;

type AbaReal = "conversas" | "automaticas" | "venda_mais" | "config";

// Configurações tem uma seção só (Conexão). Aniversário e Crediário NÃO são seções: só se abrem
// pelas Automáticas ("Ajustar"), com o voltar "← Automáticas". O Venda+ é aba do topo.
// Configurações = Conexão + Mensagens (artboard aprovado). Aniversário e Crediário NÃO são seções:
// só se abrem pelas Automáticas ("Ajustar"). O Venda+ é aba do topo.
const SECOES = [
  { key: "conexao", label: "Conexão" },
  { key: "mensagens", label: "Mensagens" },
] as const;
type SecaoKey = "conexao" | "mensagens";
/** Páginas que só abrem de dentro das Automáticas ("Ajustar"). O Venda+ é uma aba própria (artboard Main). */
type SubAuto = "aniversario" | "crediario";
// Cabeçalho de cada tela nova (textos literais dos artboards aprovados).
const CABECALHO: Record<string, { titulo: string; sub: string; voltar?: boolean }> = {
  automaticas: { titulo: "Mensagens que trabalham sozinhas", sub: "Mensagem, presente e dia já vêm prontos. Um toque liga." },
  aniversario: { titulo: "Aniversário", sub: "Escolha com um toque em cada linha. Tudo já vem preenchido.", voltar: true },
  venda_mais: { titulo: "Venda+", sub: "Chame de volta quem parou de comprar, com um presente." },
  crediario: { titulo: "Crediário", sub: "Cobra sozinho quem deve. Oferece para quem paga em dia.", voltar: true },
};

export default function WhatsAppScreen() {
  useWaFontes();
  useWaKeyframes();
  useWaQuedas();
  const [tab, setTab] = useState(0);
  const [emConversa, setEmConversa] = useState(false);
  // `?aba=venda_mais` (a antiga /clientes/reativacao redireciona para cá).
  const { aba: abaParam } = useLocalSearchParams<{ aba?: string | string[] }>();
  const abaInicial = (Array.isArray(abaParam) ? abaParam[0] : abaParam) === "venda_mais" ? "venda_mais" : "conversas";
  const [abaReal, setAbaReal] = useState<AbaReal>(abaInicial);
  const [secaoSel, setSecao] = useState<SecaoKey>("conexao");
  const [subAuto, setSubAuto] = useState<SubAuto | null>(null);
  const scrollRef = useRef<any>(null);
  const { company, isDemo, user, consolidatedView } = useAuthStore();
  // Rota direta (endereço, sino, e-mail): a tela abre com o que o JWT/último
  // /me guardou (sem is_sandbox, sem is_staff) e o guard abaixo redirecionava
  // ao Painel antes de o /auth/me chegar. Só decide com o /me confirmado.
  const [meConfirmado, setMeConfirmado] = useState(false);
  useEffect(() => {
    let vivo = true;
    const fim = () => { if (vivo) setMeConfirmado(true); };
    try {
      const refresh = (useAuthStore as any)?.getState?.()?.refreshMe;
      if (typeof refresh === "function") Promise.resolve(refresh()).catch(() => {}).then(fim);
      else fim();
    } catch { fim(); }
    return () => { vivo = false; };
  }, []);
  const companyId = company?.id || "";
  const demo = isDemo === true;

  const wa = useWaVarejo(companyId, !demo);
  // Guias do WhatsApp (27/11/2026): o guia 2 precisa das automáticas lidas mesmo fora da aba delas.
  const guiaAberto = useWaGuias((s) => s.aberto);

  // Atendimento (hub social) — módulo próprio vendável como add-on. Sem ele
  // não existe a aba Conversas.
  const hubVisible = useVisibleModules().has("hub_social");
  const secao: SecaoKey = SECOES.some((sc) => sc.key === secaoSel) ? secaoSel : "conexao";
  const abaAtiva: AbaReal = hubVisible ? abaReal : abaReal === "conversas" ? "config" : abaReal;

  // O saldo é por loja: no consolidado multi-CNPJ não se lê (a tela pede para escolher a loja).
  // Aurinha fora da primeira versão (28/11/2026): sem ela os saldos são só Novidades e Avisos.
  const comAurinha = aurinhaVisivel(user, company, consolidatedView === true);
  const saldo = useWaSaldo(companyId, !demo && !consolidatedView, comAurinha);
  // As automáticas (divisão, liga/desliga, escolhas) alimentam as telas Automáticas, Venda+, Aniversário e Crediário.
  const autoAtiva = !demo && !consolidatedView
    && (guiaAberto === 2 || abaAtiva === "automaticas" || abaAtiva === "venda_mais");
  const lojaNome = String((company as any)?.trade_name || (company as any)?.name || "");
  const auto = useWaAutomaticas(companyId, autoAtiva);

  // A maquete só aparece no modo demonstração; o hook dela já não busca
  // nada em company real (queries com enabled: !isDemo).
  const mock = useWhatsApp();

  const abas: string[] = demo ? TABS : [];
  const ativa = Math.min(tab, Math.max(abas.length - 1, 0));

  // Abas do topo (artboard GuiaCentral): Conversas · Automáticas · Venda+ · Configurações.
  const tabsHero: ScreenTabItem[] = demo
    ? abas.map((t2, i) => ({ key: String(i), label: t2, testID: `wa-varejo-aba-${i}` }))
    : [
        ...(hubVisible ? [{ key: "conversas", label: "Conversas", testID: "wa-varejo-aba-conversas" }] : []),
        { key: "automaticas", label: "Automáticas", testID: "wa-varejo-aba-automaticas" },
        { key: "venda_mais", label: "Venda+", testID: "wa-varejo-aba-venda_mais" },
        { key: "config", label: "Configurações", testID: "wa-varejo-aba-config" },
      ];

  const heroSub = demo
    ? "Modo demonstrativo — conversas, automações e campanhas de exemplo."
    : wa.statusLoading && !wa.status
    ? "Verificando a conexão do WhatsApp da loja…"
    : wa.status?.connected
    ? (
      <>
        Número {fmtPhoneBR(wa.status.phone_display)} conectado
        {typeof wa.status?.usage?.month_sent === "number"
          ? ` · ${wa.status.usage.month_sent} mensagens enviadas este mês`
          : ""}
      </>
    )
    : "Número da loja ainda não conectado — conecte em Configurações.";

  // 18/11/2026 — trava do WhatsApp oficial (utils/whatsappOficialLiberado):
  // até a Meta aprovar, só a loja que já tem o número conectado abre esta
  // tela. O menu já não mostra o item; quem chega pela URL volta ao Painel,
  // depois de o status responder (sem status, a tela fica vazia).
  // 26/11/2026 — a equipe Aura abre sempre: conecta o número da própria Aura.
  if (!whatsappOficialVisivel(wa.status, user, undefined, empresaSandbox(company, consolidatedView === true))) {
    // Sem a decisão completa (usuário, empresa, /me, status) não redireciona.
    const semDados = (!company && consolidatedView !== true) || !meConfirmado;
    if (!demo && (wa.statusLoading || semDados)) return null;
    return <Redirect href={"/" as any} />;
  }

  const hero = <ScreenHero eyebrow="Canal oficial da loja" title="WhatsApp" subtitle={heroSub} />;

  const irPara = (k: AbaReal) => { setAbaReal(k); setSubAuto(null); scrollRef.current?.scrollTo?.({ y: 0, animated: true }); };
  // Ponto de troca do "Conectar WhatsApp" das Conversas: hoje leva a Configurações → Conexão; o Guia 1 troca por aqui.
  const abrirConexao = () => { setSecao("conexao"); irPara("config"); };

  // A aba destacada é sempre a aberta; Aniversário e Crediário são páginas de dentro de "Automáticas".
  const abaDestaque: AbaReal = abaAtiva;
  const chaveCab = abaAtiva === "automaticas" ? (subAuto || "automaticas") : abaAtiva === "venda_mais" ? "venda_mais" : null;
  // Cabeçalho das telas novas (artboards Main e GuiaCentral): título à esquerda; abas
  // (pílulas translúcidas) e o botão "Guias" à direita, na mesma linha. No celular, uma
  // linha só, rolável, com o Guias só em ícone.
  const cabecalhoNovo = () => (
    <CabecalhoWa
      largo={IS_WIDE} lojaNome={lojaNome} tabs={tabsHero} ativa={abaDestaque}
      titulo={chaveCab ? CABECALHO[chaveCab].titulo : abaAtiva === "conversas" ? "Conversas" : "Configurações"}
      sub={chaveCab ? CABECALHO[chaveCab].sub : undefined}
      voltar={chaveCab ? !!CABECALHO[chaveCab].voltar : false}
      onSelect={(k) => irPara(k as AbaReal)} onVoltar={() => setSubAuto(null)}
      onGuias={() => useWaGuias.getState().abrirMenu()}
      extra={abaAtiva === "conversas" && !consolidatedView ? <MedidorHub saldo={saldo.saldo} /> : undefined}
    />
  );

  // Guias (27/11/2026): só a tela nova (equipe Aura e sandbox). O guia troca a aba antes de procurar o alvo.
  // Mesmo caminho do uso normal: Automáticas → Ajustar abre Aniversário/Crediário (subAuto); a subaba antiga de Configurações não existe mais.
  const guiaIrPara = (d: DestinoAba) => {
    if (d.secao) setSecao(d.secao as SecaoKey);
    setAbaReal(d.aba);
    setSubAuto(d.aba === "automaticas" ? (d.sub || null) : null);
    if (d.sub) scrollRef.current?.scrollTo?.({ y: 0, animated: true });
  };
  const guias = !demo ? (
    <WaGuiasHost
      userId={(user as any)?.id}
      ctx={{
        companyId, lojaNome, status: wa.status ?? null, conectado: wa.status?.connected === true,
        telefone: fmtPhoneBR(wa.status?.phone_display), auto, saldo: saldo.saldo, hubVisible, celular: !IS_WIDE,
        irPara: guiaIrPara,
      }}
    />
  ) : null;

  // Conversas: container próprio — o HubView tem os seus ScrollViews
  // internos (lista + thread) e não pode ficar dentro de outro ScrollView.
  // No consolidado multi-CNPJ o próprio HubView mostra "Escolha uma loja".
  if (!demo && abaAtiva === "conversas") {
    return (
      <View style={[s.screen, fundoTela]} testID="wa-varejo-conversas" {...({ dataSet: { waRoot: "1" } } as any)}>
        {/* Celular, dentro de uma conversa: sem título e abas; a conversa ocupa a tela, só com o cabeçalho de vidro (artboard Celular). */}
        <View style={[s.content, { flex: 1 }, { maxWidth: 1360 }, !IS_WIDE && emConversa && { padding: 0 }]}>
          <Spots />
          {!(IS_WIDE === false && emConversa) && cabecalhoNovo()}
          <HubView onConversaAberta={setEmConversa} numeroConectado={wa.status ? !!wa.status.connected : undefined} statusCarregando={wa.statusLoading} aoConectarNumero={abrirConexao} />
        </View>
        {guias}
      </View>
    );
  }

  const medidor = consolidatedView ? (
    <View style={s.linkCard} testID="wa-varejo-escolha-loja">
      <Icon name="alert" size={14} color={Colors.violet3} />
      <Text style={s.linkTxt}>
        As mensagens e as automáticas do WhatsApp são por loja. Saia da visão consolidada e escolha a loja.
      </Text>
    </View>
  ) : (
    <MedidorSaldoCard
      companyId={companyId}
      saldo={saldo.saldo}
      carregando={saldo.carregando}
      falhou={saldo.falhou}
      status={wa.status}
      onRetry={saldo.recarregar}
      comAurinha={comAurinha}
    />
  );

  return (
    <ScrollView ref={scrollRef} style={[s.screen, !demo && fundoTela]} {...({ dataSet: { waRoot: "1" } } as any)} contentContainerStyle={[s.content, !demo && { maxWidth: 1360 }]}>
      {!demo && <Spots />}
      {!demo ? cabecalhoNovo() : (
        <>
          {hero}
          {demo ? (
            <ScreenTabs
              tabs={tabsHero}
              active={String(ativa)}
              onSelect={(k) => { setTab(Number(k)); scrollRef.current?.scrollTo?.({ y: 0, animated: true }); }}
            />
          ) : tabsHero.length > 1 ? (
            <ScreenTabs tabs={tabsHero} active={abaAtiva} onSelect={(k) => irPara(k as AbaReal)} quebraNoCelular />
          ) : null}
        </>
      )}

      {demo ? (
        <View testID="wa-varejo-maquete">
          {ativa === 0 && <TabConversas conversations={mock.conversations} messages={mock.messages} onSend={mock.sendMessage} />}
          {ativa === 1 && <TabAutomacoes automations={mock.automations} activeCount={mock.activeAutomations} totalSent={mock.totalSent} onToggle={mock.toggleAutomation} />}
          {ativa === 2 && <TabCampanhas campaigns={mock.campaigns} />}
          {ativa === 3 && <TabConfig isConnected={mock.isConnected} />}
          <View style={s.demoBanner}><Text style={s.demoText}>Modo demonstrativo</Text></View>
        </View>
      ) : abaAtiva === "automaticas" ? (
        <View style={{ gap: 24, zIndex: 1 }} testID="wa-varejo-real" {...({ role: "tabpanel", "aria-labelledby": `wa-tab-${abaDestaque}` } as any)}>
          {!subAuto && medidor}
          {!consolidatedView && !subAuto && (
            <View testID="wa-varejo-bloco-automaticas">
              <AutomaticasCard
                auto={auto}
                companyId={companyId}
                onAjustar={(k: WaAutoKey) => {
                  // O Venda+ é aba própria; Aniversário e Crediário abrem aqui dentro.
                  if (k === "venda_mais") { irPara("venda_mais"); return; }
                  setSubAuto(k === "aniversario" ? "aniversario" : "crediario");
                  scrollRef.current?.scrollTo?.({ y: 0, animated: true });
                }}
              />
            </View>
          )}
          {!consolidatedView && subAuto === "aniversario" && (
            <View testID="wa-varejo-bloco-aniversario">
              <AniversarioConfig companyId={companyId} auto={auto} lojaNome={lojaNome} />
            </View>
          )}
          {!consolidatedView && subAuto === "crediario" && (
            <View testID="wa-varejo-bloco-crediario">
              <CrediarioConfig companyId={companyId} auto={auto} saldo={saldo.saldo} status={wa.status} lojaNome={lojaNome} />
            </View>
          )}
        </View>      ) : abaAtiva === "venda_mais" ? (
        <View style={{ gap: 24, zIndex: 1 }} testID="wa-varejo-real" {...({ role: "tabpanel", "aria-labelledby": `wa-tab-${abaDestaque}` } as any)}>
          {!consolidatedView && (
            <View testID="wa-varejo-bloco-venda-mais">
              <VendaMaisConfig companyId={companyId} auto={auto} saldo={saldo.saldo} status={wa.status} lojaNome={lojaNome} />
            </View>
          )}
        </View>
      ) : (
        <View style={{ gap: 24, zIndex: 1 }} testID="wa-varejo-real" {...({ role: "tabpanel", "aria-labelledby": `wa-tab-${abaDestaque}` } as any)}>
          {wa.statusLoading && !wa.status && (
            <View style={s.loadingBox} testID="wa-varejo-carregando">
              <ActivityIndicator size="small" color={Colors.violet3} />
            </View>
          )}

          <View style={{ gap: 14 }} testID="wa-varejo-bloco-conexao-wrap">
            <View style={s.secoes}>
              <ListaAbas
                rotulo="Configurações" testIDLista="wa-varejo-config-secoes" ativa={secao}
                onSelect={(k) => setSecao(k as SecaoKey)}
                abas={SECOES.map((sc) => ({ key: sc.key, label: sc.label, testID: `wa-varejo-secao-${sc.key}` }))}
              />
            </View>

            {secao === "conexao" && (
              <View style={{ gap: 14 }} testID="wa-varejo-bloco-conexao">
                {/* GuiaExecucao, guia 1: a conexão e os saldos lado a lado. */}
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 18, alignItems: "flex-start" }}>
                  {/* Duas colunas que quebram para uma só no celular: flexShrink 1 + minWidth 0 (nada passa da tela; 390 e 375 sem rolagem lateral). */}
                  <View testID="wa-varejo-conexao-col" style={{ flexGrow: 1, flexShrink: 1, flexBasis: 480, minWidth: 0, maxWidth: "100%" }}>
                    <ConexaoCard companyId={companyId} status={wa.status} onChanged={wa.reloadAll} vidro />
                  </View>
                  <View testID="wa-varejo-saldos-col" style={{ flexGrow: 1, flexShrink: 1, flexBasis: 480, minWidth: 0, maxWidth: "100%" }}>{wa.status?.connected === true ? medidor : <SaldosApagados comAurinha={comAurinha} />}</View>
                </View>
                <ConsentimentoMarketingCard
                  companyId={companyId}
                  status={wa.status}
                  onChanged={wa.reloadStatus}
                  novo
                />
              </View>
            )}

            {secao === "mensagens" && (
              <MensagensConfig
                companyId={companyId} lojaNome={lojaNome} outbox={wa.outbox} outboxLoading={wa.outboxLoading}
                outboxNotConnected={wa.outboxNotConnected} outboxError={wa.outboxError} reloadOutbox={wa.reloadOutbox}
              />
            )}
          </View>
        </View>
      )}
      {guias}
    </ScrollView>
  );
}
// Fundo da tela (linguagem de vidro): no escuro, o --bg do artboard (#04020f), sem o fundo do shell; no claro, #e6e4f0.
const fundoTela: any = {
  backgroundColor: V.bgTela,
  ...(Platform.OS === "web" && !ESCURO ? { backgroundImage: "linear-gradient(180deg,#f4f2fc,#ded9ef)" } : {}),
};

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "transparent" },
  content: { padding: IS_WIDE ? 32 : 20, paddingBottom: 48, maxWidth: 960, alignSelf: "center", width: "100%" },
  abasLinha: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 10 },
  secoes: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  secaoPill: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10, backgroundColor: Colors.bg3, borderWidth: 1, borderColor: Colors.border },
  secaoPillOn: { backgroundColor: Colors.violetD, borderColor: Colors.border2 },
  secaoTxt: { fontSize: 12, fontWeight: "600", color: Colors.ink3 },
  secaoTxtOn: { color: Colors.violet3 },
  loadingBox: { paddingVertical: 28, alignItems: "center" },
  linkCard: {
    flexDirection: "row", alignItems: "center", gap: 9, backgroundColor: Colors.violetD,
    borderRadius: 12, borderWidth: 1, borderColor: Colors.border2, paddingVertical: 12, paddingHorizontal: 14,
  },
  linkTxt: { flex: 1, fontSize: 12, color: Colors.ink2, fontWeight: "600", lineHeight: 17 },
  demoBanner: { alignSelf: "center", backgroundColor: Colors.violetD, borderRadius: 20, paddingHorizontal: 16, paddingVertical: 8, marginTop: 16 },
  demoText: { fontSize: 11, color: Colors.violet3, fontWeight: "500" },
});
