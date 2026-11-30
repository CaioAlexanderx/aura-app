// ============================================================
// WhatsApp (varejo) — Fase 6i
//
// Esta tela era 100% maquete: conversas, automações e campanhas saíam de
// MOCK_* em components/screens/whatsapp/types. O modo demonstração ainda
// precisa dela (é o que o vendedor mostra), então a maquete continua
// viva — mas SÓ para `isDemo`. Company real nunca vê mock: ela vê o
// WhatsApp oficial da loja, com as mesmas guardas de custo do dojô.
//
// Duas abas no topo:
//   Conversas      — a caixa de atendimento (HubView). Só aparece com o módulo
//                    hub_social visível; sem ele a tela é só Configurações.
//   Configurações  — Conexão (ligar o número). Lojas reais, até a liberação,
//                    seguem com Conexão, Cobranças e Templates como antes.
//
// 29/11/2026 — o hub (E1b): a tela nova (equipe Aura, sandbox, ou a trava aberta) tem só
// Conversas e Configurações. Saem Automáticas, Venda+, Mensagens e os saldos; entra o
// contador das 1.000 respostas pela Aura no lugar do medidor. A fila do dia (E2b) e as
// respostas da Aura (E4) entram entre as duas abas quando existirem: é só somar uma
// entrada em `tabsHero` e o bloco dela.
// ============================================================
import { useState, useRef, useEffect } from "react";
import { View, Text, ScrollView, StyleSheet, Pressable, Dimensions, ActivityIndicator, Platform } from "react-native";
import { router, Redirect } from "expo-router";
import { lojasComWhatsapp } from "@/utils/whatsappConsolidado";
import { nomeDaLojaDe } from "@/utils/nomeDaLoja";
import { empresaSandbox, faixaEmTestesVisivel, whatsappOficialLiberadoPara, whatsappOficialVisivel } from "@/utils/whatsappOficialLiberado";
import { Colors } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import { useAuthStore } from "@/stores/auth";
import { useWhatsApp } from "@/hooks/useWhatsApp";
import { useWaVarejo } from "@/hooks/useWaVarejo";
import { useWaRespostas } from "@/hooks/useWaRespostas";
import { TabConversas } from "@/components/screens/whatsapp/TabConversas";
import { TabAutomacoes } from "@/components/screens/whatsapp/TabAutomacoes";
import { TabCampanhas } from "@/components/screens/whatsapp/TabCampanhas";
import { TabConfig } from "@/components/screens/whatsapp/TabConfig";
import { TABS } from "@/components/screens/whatsapp/types";
import { ConexaoCard } from "@/components/whatsapp/ConexaoCard";
import { UsoCard } from "@/components/whatsapp/UsoCard";
import { FilaCard, filtrarCrediario } from "@/components/whatsapp/FilaCard";
import { TemplatesCard } from "@/components/whatsapp/TemplatesCard";
// Fases 7/8: marketing (aniversário e reativação) é outra categoria na
// Meta, custa mais e exige consentimento declarado. A declaração mora na
// aba Conexão porque é uma propriedade do NÚMERO, não de uma rotina.
import { ConsentimentoMarketingCard } from "@/components/whatsapp/ConsentimentoMarketingCard";
import { fmtPhoneBR } from "@/components/whatsapp/waGuards";
import { ScreenHero, ScreenTabs, type ScreenTabItem } from "@/components/ScreenHero";
import { HubView } from "@/components/screens/hub/HubView";
import { ContadorRespostas, chaveDaFaixa, textoPertoDoLimite } from "@/components/screens/hub/ContadorRespostas";
import { useVisibleModules } from "@/hooks/useVisibleModules";
import { FaixaEmTestes } from "@/components/whatsapp/FaixaEmTestes";
import { FaixaDos14Dias } from "@/components/whatsapp/FaixaDos14Dias";
import { FilaDoDia, rotuloDoDia } from "@/components/screens/hub/fila/FilaDoDia";
import { abaDaFilaExiste, useWaFila } from "@/stores/waFila";
import { abaDasRespostasExiste, useWaRespostasAura } from "@/stores/waRespostasAura";
import { RespostasDaAura } from "@/components/screens/hub/respostas/RespostasDaAura";
import { PapeisDaLoja } from "@/components/screens/hub/papeis/PapeisDaLoja";
import { cartazDisponivel, qrNosPapeisDisponivel, secaoDosPapeisAparece, useWaPapeis } from "@/stores/waPapeis";
import { dadosDoCartaz, imprimirCartaz } from "@/utils/cartazWhatsapp";
import { toast } from "@/components/Toast";
import { guardarEscolha, lerEscolha } from "@/components/whatsapp/waAbaGuardada";
import { contagens } from "@/components/screens/hub/fila/envio";
import { ESCURO, Pilula, Spots, V, t, useWaFontes, useWaKeyframes, useWaQuedas, Meta, Titulo } from "@/components/whatsapp/waVidro";
import { CabecalhoWa, ListaAbas } from "@/components/whatsapp/CabecalhoWa";
import { FaixaReconectar, precisaReconectar } from "@/components/whatsapp/FaixaReconectar";
import { WaGuiasHost } from "@/components/whatsapp/guias/WaGuiasHost";
import { useWaGuias } from "@/stores/waGuias";
import type { Respostas } from "@/stores/waRespostas";
import type { ChaveVisto } from "@/utils/waGuiasVistos";
import type { DestinoAba } from "@/components/whatsapp/guias/guiasConteudo";

const IS_WIDE = (typeof window !== "undefined" ? window.innerWidth : Dimensions.get("window").width) > 768;

type AbaReal = "conversas" | "fila" | "respostas" | "config";
const ABAS_REAIS: readonly AbaReal[] = ["conversas", "fila", "respostas", "config"];

// Seções da aba Configurações, na ordem em que aparecem.
// Tela nova: a Conexão e, quando o servidor tem os papéis (E5), Papéis da loja; com uma só, sem lista de abas.
// Lojas reais, até a liberação: Conexão, Cobranças e Templates.
const SECOES_NOVAS = [
  { key: "conexao", label: "Conexão" },
] as const;
const SECOES_NOVAS_COM_PAPEIS = [
  { key: "conexao", label: "Conexão" },
  { key: "papeis", label: "Papéis da loja" },
] as const;
const SECOES_ANTIGAS = [
  { key: "conexao", label: "Conexão" },
  { key: "cobrancas", label: "Cobranças" },
  { key: "templates", label: "Templates" },
] as const;
type SecaoKey = "conexao" | "cobrancas" | "templates" | "papeis";
const SECOES_GUARDADAS: readonly SecaoKey[] = ["conexao", "cobrancas", "templates", "papeis"];

/** Chaves da faixa "Faltam N respostas" já mostradas nesta sessão: a tela monta duas vezes (PageTransition) e a faixa não pode sumir na troca. */
const faixasMostradas = new Set<string>();

/** "Faltam 88 respostas pela Aura em novembro. Depois delas, responda pelo WhatsApp do celular até o dia 1º." Dispensável, uma vez por mês e loja. */
function FaixaPertoDoLimite({ companyId, respostas }: { companyId: string; respostas: Respostas | null }) {
  const vistos = useWaGuias((s) => s.vistos);
  const marcar = useWaGuias((s) => s.marcar);
  const userId = (useAuthStore() as any)?.user?.id as string | undefined;
  const carregar = useWaGuias((s) => s.carregar);
  useEffect(() => { carregar(userId); }, [carregar, userId]);
  const [dispensada, setDispensada] = useState(false);
  const perto = !!respostas && respostas.conta && respostas.nivel === "perto" && !!companyId && !!userId;
  const chave = perto ? chaveDaFaixa(companyId, respostas as Respostas) : null;
  const visivel = !!chave && !dispensada && (faixasMostradas.has(chave) || !vistos[chave as ChaveVisto]);
  useEffect(() => {
    if (!chave || !visivel || faixasMostradas.has(chave)) return;
    faixasMostradas.add(chave);
    marcar(chave as ChaveVisto);
  }, [chave, visivel, marcar]);
  if (!visivel || !respostas) return null;
  return (
    <View
      testID="wa-faixa-respostas" accessibilityRole="alert"
      style={{
        flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12, borderRadius: 18, padding: 14,
        backgroundColor: ESCURO ? "rgba(252,211,77,.08)" : "rgba(217,119,6,.10)", borderWidth: 1, borderColor: ESCURO ? "rgba(252,211,77,.3)" : "rgba(217,119,6,.35)",
      }}
    >
      <Text style={[t(14, V.ink), { flex: 1, minWidth: 220 }]} testID="wa-faixa-respostas-texto">{textoPertoDoLimite(respostas)}</Text>
      <Pilula peq onPress={() => { setDispensada(true); if (chave) faixasMostradas.delete(chave); }} testID="wa-faixa-respostas-ok" label="Entendi, fechar o aviso das respostas">
        <Text style={t(13, V.ink, "600")}>Entendi</Text>
      </Pilula>
    </View>
  );
}

export default function WhatsAppScreen() {
  useWaFontes();
  useWaKeyframes();
  useWaQuedas();
  const [tab, setTab] = useState(0);
  const [emConversa, setEmConversa] = useState(false);
  // A aba escolhida sobrevive ao remonte (a PageTransition monta a tela duas vezes) e à troca de tema (recarrega a página).
  const [abaReal, setAbaRealEstado] = useState<AbaReal>(() => lerEscolha<AbaReal>("wa-aba", ABAS_REAIS, "conversas"));
  const setAbaReal = (k: AbaReal) => { guardarEscolha("wa-aba", k); setAbaRealEstado(k); };
  // A seção da aba Configurações também sobrevive ao remonte; "QR no cupom e no carnê", em Configurações › Impressão e
  // etiquetas, guarda "papeis" antes de abrir esta tela (sem rota nova). Sem a seção (servidor sem papéis), volta à Conexão.
  const [secaoSel, setSecaoEstado] = useState<SecaoKey>(() => lerEscolha<SecaoKey>("wa-secao", SECOES_GUARDADAS, "conexao"));
  const setSecao = (k: SecaoKey) => { guardarEscolha("wa-secao", k); setSecaoEstado(k); };
  const scrollRef = useRef<any>(null);
  const { company, isDemo, user, consolidatedView, availableCompanies, loadCompanies, switchCompany } = useAuthStore();
  const [trocando, setTrocando] = useState(false);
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
  // Consolidado: a lista de lojas (seletor) vem do próprio app, sem chamada de WhatsApp.
  useEffect(() => {
    if (consolidatedView === true && (!availableCompanies || availableCompanies.length === 0)) {
      try { Promise.resolve((loadCompanies as any)?.()).catch(() => {}); } catch {}
    }
  }, [consolidatedView]);
  const companyId = company?.id || "";
  const demo = isDemo === true;

  const wa = useWaVarejo(companyId, !demo);
  // Telas novas: só equipe Aura ou empresa sandbox, até a liberação.
  const novas = whatsappOficialLiberadoPara(user, undefined, empresaSandbox(company, consolidatedView === true));
  // Os papéis da loja (E5): tela nova, por loja (no consolidado nada é lido). 404 ou corpo sem `cupom`/`carne` = a seção não aparece.
  const papeisLigado = !demo && !consolidatedView && novas;
  const papeis = useWaPapeis(companyId, papeisLigado);
  const papeisVisivel = papeisLigado && secaoDosPapeisAparece(papeis.estado, papeis.erro);
  const secoes: readonly { key: SecaoKey; label: string }[] = novas ? (papeisVisivel ? SECOES_NOVAS_COM_PAPEIS : SECOES_NOVAS) : SECOES_ANTIGAS;
  // A escolha guardada de "papeis" espera a primeira resposta do servidor; sem a seção, volta à Conexão.
  const secao: SecaoKey = secoes.some((sc) => sc.key === secaoSel) ? secaoSel : "conexao";

  // Atendimento (hub social): sem o módulo não existe a aba Conversas.
  const modulosVisiveis = useVisibleModules();
  const hubVisible = modulosVisiveis.has("hub_social");
  const comCrediario = modulosVisiveis.has("crediario");
  // A fila do dia (E2b): só na tela nova, por loja (no consolidado nada é lido). 404 = a aba não aparece.
  const filaLigada = !demo && !consolidatedView && novas && hubVisible;
  const fila = useWaFila(companyId, filaLigada);
  const filaVisivel = filaLigada && abaDaFilaExiste(fila.estado);
  // As respostas da Aura (E4): mesma regra da fila (tela nova, por loja, nada no consolidado). 404 ou corpo sem `opcoes` = a aba não aparece.
  const respostasAura = useWaRespostasAura(companyId, filaLigada);
  const respostasAuraVisivel = filaLigada && abaDasRespostasExiste(respostasAura.estado);
  const aguarda = (ligada: boolean, estado: string) => ligada && (estado === "carregando" || estado === "nada");
  const abaAtiva: AbaReal = !hubVisible ? "config"
    // Enquanto a aba ainda não respondeu, a escolha guardada espera; se ela não existe, cai nas Conversas.
    : abaReal === "fila" && !filaVisivel ? (aguarda(filaLigada, fila.estado) ? "fila" : "conversas")
    : abaReal === "respostas" && !respostasAuraVisivel ? (aguarda(filaLigada, respostasAura.estado) ? "respostas" : "conversas")
    : abaReal;

  // O contador das respostas do mês pela Aura é por loja: no consolidado não se lê (e nada é chamado).
  const respostas = useWaRespostas(companyId, !demo && !consolidatedView && novas && hubVisible);
  const lojaNome = String((company as any)?.trade_name || (company as any)?.name || "");
  // Bônus do Essencial: a data do fim vem do servidor (company.whatsapp_loja), desde o 1º dia, antes de conectar o número.
  const lojaWa = (company as any)?.whatsapp_loja;
  const bonusAteDaLoja: string | null = lojaWa?.fase === "bonus" && lojaWa?.liberado === true && typeof lojaWa?.bonus_ate === "string" ? lojaWa.bonus_ate : null;

  // A maquete só aparece no modo demonstração; o hook dela já não busca
  // nada em company real (queries com enabled: !isDemo).
  const mock = useWhatsApp();

  const abas: string[] = demo ? TABS : [];
  const ativa = Math.min(tab, Math.max(abas.length - 1, 0));

  // Abas do topo: Conversas · Fila do dia · Respostas da Aura · Configurações (no celular: Conversas, Fila, Respostas).
  const tabsHero: (ScreenTabItem & { contagem?: number; curto?: string })[] = demo
    ? abas.map((t2, i) => ({ key: String(i), label: t2, testID: `wa-varejo-aba-${i}` }))
    : [
        ...(hubVisible ? [{ key: "conversas", label: "Conversas", testID: "wa-varejo-aba-conversas" }] : []),
        ...(filaVisivel ? [{ key: "fila", label: "Fila do dia", curto: "Fila", testID: "wa-varejo-aba-fila", contagem: contagens(fila.fila?.itens || []).prontas }] : []),
        ...(respostasAuraVisivel ? [{ key: "respostas", label: "Respostas da Aura", curto: "Respostas", testID: "wa-varejo-aba-respostas" }] : []),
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

  // E11: só a tela nova, fora da maquete; dojô, federação e a conta da própria Aura ficam sem a faixa.
  const faixaDeTestes = novas && !demo && faixaEmTestesVisivel(company) ? <FaixaEmTestes celular={!IS_WIDE} /> : null;
  const hero = <ScreenHero eyebrow="Canal oficial da loja" title="WhatsApp" subtitle={heroSub} />;

  // Tela nova no consolidado multi-CNPJ: o WhatsApp é por loja. Nenhuma chamada é feita (sem empresa, nada é buscado).
  if (novas && !demo && consolidatedView) {
    return (
      <View style={[s.screen, fundoTela]} testID="wa-varejo-consolidado" {...({ dataSet: { waRoot: "1" } } as any)}>
        <View style={[s.content, { flex: 1, maxWidth: 1360, gap: 14, ...alturaMin }]}>
          <Spots />
          {faixaDeTestes}
          <Meta>WhatsApp</Meta>
          <Titulo tamanho={IS_WIDE ? 52 : 36}>WhatsApp</Titulo>
          <Text testID="wa-varejo-escolha-loja" style={{ fontSize: 15, color: Colors.ink2, lineHeight: 22 }}>Escolha uma loja para ver o WhatsApp dela.</Text>
          {lojasComWhatsapp(availableCompanies).map((l: any) => (
            <Pressable
              key={l.id}
              testID={"wa-varejo-loja-" + l.id}
              accessibilityRole="button"
              disabled={trocando}
              onPress={async () => {
                if (trocando) return;
                setTrocando(true);
                try { await switchCompany(l.id); router.push("/whatsapp" as any); } catch {} finally { setTrocando(false); }
              }}
              style={[s.linkCard, { minHeight: 44 }, trocando && { opacity: 0.6 }]}
            >
              <Icon name="arrow_right" size={14} color={Colors.violet3} />
              <Text style={[s.linkTxt, { fontSize: 15, lineHeight: 20 }]}>{nomeDaLojaDe(l) || "Loja"}</Text>
            </Pressable>
          ))}
        </View>
      </View>
    );
  }

  const irPara = (k: AbaReal) => { setAbaReal(k); scrollRef.current?.scrollTo?.({ y: 0, animated: true }); };
  // Ponto de troca do "Conectar WhatsApp" das Conversas: leva a Configurações → Conexão; o Guia 1 troca por aqui.
  const abrirConexao = () => { setSecao("conexao"); irPara("config"); };

  // Cabeçalho das telas novas (artboard Main): título à esquerda; abas
  // (pílulas translúcidas) e o botão "Guias" à direita, na mesma linha. No celular, uma
  // linha só, rolável, com o Guias só em ícone.
  const cabecalhoNovo = () => (
    <>
    {faixaDeTestes}
    {!demo && !consolidatedView && precisaReconectar(wa.status) && <FaixaReconectar companyId={companyId} status={wa.status ?? null} onChanged={wa.reloadAll} />}
    <CabecalhoWa
      largo={IS_WIDE} lojaNome={lojaNome} tabs={tabsHero} ativa={abaAtiva}
      // Em Configurações o título é o do momento da Conexão (a aba já diz "Configurações"): sem título empilhado.
      titulo={abaAtiva === "conversas" ? "Conversas" : abaAtiva === "fila" ? "Fila do dia" : abaAtiva === "respostas" ? "A cliente pergunta, a Aura responde" : ""}
      sub={abaAtiva === "fila" ? "A Aura separa quem chamar hoje e deixa o texto pronto. Você toca, o seu WhatsApp abre na conversa e você envia. O envio e a resposta aparecem aqui sozinhos."
        : abaAtiva === "respostas" ? "Quando a cliente escreve, a Aura responde na hora o que está no sistema: parcelas, Pix, comprovante e horário. O resto fica para você. Tudo dentro da conversa que ela abriu." : undefined}
      metaExtra={abaAtiva === "fila" ? rotuloDoDia(fila.fila?.dia) : abaAtiva === "respostas" ? "respostas na conversa" : undefined}
      voltar={false}
      onSelect={(k) => irPara(k as AbaReal)} onVoltar={() => {}}
      onGuias={() => useWaGuias.getState().abrirMenu()}
      extra={abaAtiva === "conversas" && !consolidatedView ? <ContadorRespostas respostas={respostas} /> : undefined}
    />
    {/* Faixa dos 15 dias do Essencial (só na fase "bonus"; sem botão de oferta; a data vem do servidor, com ou sem número conectado) */}
    {!demo && !consolidatedView && (
      <FaixaDos14Dias
        bonusAte={bonusAteDaLoja}
        // Só um dado real de conexão (status lido e sem número) pede para conectar; carregando ou erro não afirmam nada.
        conectado={wa.statusLoading || !wa.status ? null : wa.status.connected === true}
        // Sem botão repetido: na aba Conversas e na seção Conexão a tela já mostra o "Conectar" logo abaixo.
        onConectar={abaAtiva === "conversas" || (abaAtiva === "config" && secao === "conexao") ? undefined : abrirConexao}
      />
    )}
    {/* "Faltam N respostas…": uma vez por mês e loja, dispensável (o mesmo aviso vai ao sino pelo servidor) */}
    {!demo && !consolidatedView && abaAtiva === "conversas" && <FaixaPertoDoLimite companyId={companyId} respostas={respostas} />}
    </>
  );

  // Guias: só a tela nova. O guia troca a aba antes de procurar o alvo.
  const guiaIrPara = (d: DestinoAba) => {
    if (d.secao) setSecao(d.secao as SecaoKey);
    setAbaReal(d.aba);
    if (d.sub) scrollRef.current?.scrollTo?.({ y: 0, animated: true });
  };
  const guias = novas && !demo ? (
    <WaGuiasHost
      userId={(user as any)?.id}
      ctx={{
        companyId, lojaNome, status: wa.status ?? null, conectado: wa.status?.connected === true,
        telefone: fmtPhoneBR(wa.status?.phone_display), hubVisible, celular: !IS_WIDE,
        irPara: guiaIrPara,
      }}
    />
  ) : null;

  // Conversas: container próprio — o HubView tem os seus ScrollViews
  // internos (lista + thread) e não pode ficar dentro de outro ScrollView.
  // No consolidado multi-CNPJ o próprio HubView mostra "Escolha uma loja".
  if (!demo && abaAtiva === "conversas") {
    return (
      <View style={[s.screen, novas && fundoTela]} testID="wa-varejo-conversas" {...({ dataSet: { waRoot: "1" } } as any)}>
        {/* Celular, dentro de uma conversa: sem título e abas; a conversa ocupa a tela, só com o cabeçalho de vidro (artboard Celular). */}
        <View style={[s.content, { flex: 1 }, novas && { maxWidth: 1360, gap: 16, ...alturaMin }, !IS_WIDE && emConversa && { padding: 0 }]}>
          {novas && <Spots />}
          {!(IS_WIDE === false && emConversa) && (novas ? cabecalhoNovo() : (<>{hero}<ScreenTabs tabs={tabsHero} active="conversas" onSelect={(k) => setAbaReal(k as AbaReal)} /></>))}
          <HubView precisaReconectar={wa.status?.precisa_reconectar === true} onConversaAberta={setEmConversa} numeroConectado={wa.status ? !!wa.status.connected : undefined} statusCarregando={wa.statusLoading} aoConectarNumero={abrirConexao} />
        </View>
        {guias}
      </View>
    );
  }

  return (
    <ScrollView ref={scrollRef} style={[s.screen, novas && !demo && fundoTela]} {...({ dataSet: { waRoot: "1" } } as any)} contentContainerStyle={[s.content, novas && !demo && { maxWidth: 1360, gap: 16, ...alturaMin }]}>
      {novas && !demo && <Spots />}
      {novas && !demo ? cabecalhoNovo() : (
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
      ) : (
        <View style={{ gap: novas ? 24 : 14, zIndex: 1 }} testID="wa-varejo-real" {...({ role: "tabpanel", "aria-labelledby": `wa-tab-${abaAtiva}` } as any)}>
          {abaAtiva === "fila" && <FilaDoDia companyId={companyId} largo={IS_WIDE} onConectar={abrirConexao} lojaNome={lojaNome} />}
          {abaAtiva === "respostas" && <RespostasDaAura companyId={companyId} largo={IS_WIDE} lojaNome={lojaNome} />}

          {/* Seções de Configurações: uma de cada vez, cada uma num bloco próprio. Na tela nova há só a Conexão: sem lista. */}
          {secoes.length > 1 && abaAtiva === "config" && (
            <View style={s.secoes}>
              <ListaAbas
                rotulo="Configurações" testIDLista="wa-varejo-config-secoes" ativa={secao}
                onSelect={(k) => setSecao(k as SecaoKey)}
                abas={secoes.map((sc) => ({ key: sc.key, label: sc.label, testID: `wa-varejo-secao-${sc.key}` }))}
              />
            </View>
          )}

          {wa.statusLoading && !wa.status && abaAtiva === "config" && (
            <View style={s.loadingBox} testID="wa-varejo-carregando">
              <ActivityIndicator size="small" color={Colors.violet3} />
            </View>
          )}

          {abaAtiva === "config" && secao === "conexao" && (
            <View style={{ gap: 14 }} testID="wa-varejo-bloco-conexao">
              {novas ? (
                <View testID="wa-varejo-conexao-col" style={{ minWidth: 0, maxWidth: "100%" }}>
                  <ConexaoCard
                    companyId={companyId} status={wa.status} onChanged={wa.reloadAll} vidro lojaNome={lojaNome}
                    filaDoDia={filaVisivel}
                    respostasDaAura={respostasAuraVisivel}
                    cartazDaLoja={papeisVisivel && cartazDisponivel(papeis.dados)}
                    papeisDaLoja={papeis.estado === "ok" && qrNosPapeisDisponivel(papeis.dados)}
                    onProximo={(alvo) => {
                      if (alvo === "respostas") irPara("respostas");
                      else if (alvo === "papeis") { setSecao("papeis"); irPara("config"); }
                      else if (alvo === "conversas") irPara(hubVisible ? "conversas" : "config");
                      else if (alvo === "cartaz") {
                        // Dentro do toque: a janela de impressão abre antes de qualquer espera (A4; o A5 está em Papéis da loja).
                        void imprimirCartaz(dadosDoCartaz(papeis.dados?.cartaz, lojaNome, comCrediario), "a4").then((r) => {
                          if (r === "blocked") toast.error("Pop-up bloqueado. Permita pop-ups para baixar o cartaz.");
                          else if (r === "error") toast.error("Não deu para abrir o cartaz agora. Tente de novo.");
                        });
                      }
                    }}
                  />
                </View>
              ) : (
                <ConexaoCard companyId={companyId} status={wa.status} onChanged={wa.reloadAll} />
              )}
              {/* "Uso do mês" e o link da régua do Crediário: lojas reais seguem como estão até a virada (#1414). */}
              {!novas && <UsoCard status={wa.status} companyId={companyId} onChanged={wa.reloadStatus} />}
              {!novas && (
                <ConsentimentoMarketingCard
                  companyId={companyId}
                  status={wa.status}
                  onChanged={wa.reloadStatus}
                  novo={false}
                />
              )}
              {!novas && (
                <Pressable
                  onPress={() => router.push("/crediario/settings")}
                  accessibilityRole="button"
                  style={s.linkCard}
                  testID="wa-varejo-ir-para-regua"
                >
                  <Icon name="arrow_right" size={14} color={Colors.violet3} />
                  <Text style={s.linkTxt}>
                    O envio automático das cobranças liga na régua, em Configurações do Crediário.
                  </Text>
                </Pressable>
              )}
            </View>
          )}

          {abaAtiva === "config" && secao === "papeis" && papeisVisivel && (
            <PapeisDaLoja companyId={companyId} largo={IS_WIDE} lojaNome={lojaNome} crediario={comCrediario} onAbrirRespostas={respostasAuraVisivel ? () => irPara("respostas") : undefined} onAbrirConexao={abrirConexao} />
          )}

          {abaAtiva === "config" && secao === "cobrancas" && (
            <FilaCard
              items={filtrarCrediario(wa.outbox)}
              loading={wa.outboxLoading}
              notConnected={wa.outboxNotConnected}
              error={wa.outboxError}
              onReload={wa.reloadOutbox}
            />
          )}

          {abaAtiva === "config" && secao === "templates" && (
            <TemplatesCard
              companyId={companyId}
              templates={wa.templates}
              status={wa.status}
              loading={wa.templatesLoading}
              notConnected={wa.templatesNotConnected}
              error={wa.templatesError}
              onReload={() => { wa.reloadTemplates(); wa.reloadStatus(); }}
            />
          )}
        </View>
      )}
      {guias}
    </ScrollView>
  );
}
// Fundo da tela (linguagem de vidro): no escuro, o --bg do artboard (#04020f), sem o fundo do shell; no claro, #e6e4f0.
// O fundo e os brilhos cobrem a viewport inteira (sem borda dura onde o conteúdo acaba): altura mínima = tela menos a barra do topo (e a de baixo no celular).
const alturaMin: any = Platform.OS === "web" ? { minHeight: IS_WIDE ? "calc(100vh - 48px)" : "calc(100vh - 114px)" } : {};
const fundoTela: any = {
  backgroundColor: V.bgTela,
  ...alturaMin,
  ...(Platform.OS === "web" && !ESCURO ? { backgroundImage: "linear-gradient(180deg,#f4f2fc,#ded9ef)" } : {}),
};

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "transparent" },
  content: { padding: IS_WIDE ? 32 : 20, paddingBottom: 48, maxWidth: 960, alignSelf: "center", width: "100%" },
  secoes: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  loadingBox: { paddingVertical: 28, alignItems: "center" },
  linkCard: {
    flexDirection: "row", alignItems: "center", gap: 9, backgroundColor: Colors.violetD,
    borderRadius: 12, borderWidth: 1, borderColor: Colors.border2, paddingVertical: 12, paddingHorizontal: 14,
  },
  linkTxt: { flex: 1, fontSize: 12, color: Colors.ink2, fontWeight: "600", lineHeight: 17 },
  demoBanner: { alignSelf: "center", backgroundColor: Colors.violetD, borderRadius: 20, paddingHorizontal: 16, paddingVertical: 8, marginTop: 16 },
  demoText: { fontSize: 11, color: Colors.violet3, fontWeight: "500" },
});
