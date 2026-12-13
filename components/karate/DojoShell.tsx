// ============================================================
// DojoShell — Aura Karatê (F1: shell completo do dojô)
//
// Shell responsivo do produto do dojô ("Aura Karatê" — MESMA identidade
// Shoji da federação, decisão de produto; nada de design system novo):
//   • web ≥768px: SIDEBAR espelhando o DNA visual do KarateShell da
//     federação — marca Aura Karatê (selo 空 sobre oxblood + wordmark
//     com "Karatê" vermelho), bloco da entidade (logo do DOJÔ + eyebrow
//     "Aura Karatê · Dojô" + nome + código FPKT/contagem), nav-labels
//     em maiúsculas com separadores vermelhos, chip de usuário com
//     Sair no rodapé — e topbar oxblood fina só com o breadcrumb.
//   • mobile: topbar enxuta + bottom tabs (convenção da casa: sidebar
//     é só desktop).
//
// Nome do dojô: /dojo/me REAL via contexts/KarateDojo (fallback
// company.name). O fallback estático SENSEI_DOJO morreu na F1.
//
// Navegação: os pushes usam href COM o grupo ("/karate/(dojo)/…")
// porque várias seções compartilham URL com o grupo (federation)
// (index, praticantes, eventos, configuracoes). usePathname devolve o
// caminho SEM o grupo, então o estado ativo casa pelo segmento.
//
// TODO F2b (permissions): filtrar DOJO_NAV por useVisibleModules com as
// chaves karate_dojo.* já registradas em hooks/useVisibleModules.ts —
// o registro existe mas o shell ainda não consome.
//
// F6 (conexão/filiação): item "Federação" — antes desta feature o dojô
// self-serve não tinha NENHUM caminho no produto para se conectar à
// federação (linked=false travava Eventos/Anuidade/Certificados sem
// saída). Ver app/karate/(dojo)/conexao.tsx. O público que mais precisa
// dessa porta é o sensei no celular, então ela nunca pode sair da nav.
//
// F9 (04/08/2026 — pedido do Caio): o item "Solicitações" SAIU da nav.
// A tela pedia pro sensei REDIGITAR a ficha de um praticante que
// provavelmente já está cadastrado no dojô — sem sentido, e redundante
// com "Federação" (mesmo destino: o vínculo do dojô com a FPKT). As duas
// telas viraram UMA SÓ, "Federação" (conexao.tsx): o estado da conexão
// do dojô + o envio em lote (seleção múltipla) dos alunos já cadastrados
// para a federação validar. A rota antiga /karate/(dojo)/solicitacoes
// segue viva como redirect fino pra /karate/(dojo)/conexao — bookmarks
// e o compat /karate/sensei/solicitacoes continuam funcionando.
//
// QA 27/07 (item 4): <TrialBanner/> — o aviso não bloqueante de trial
// ("Seu período de teste termina em N dias") morava em DojoBillingGate
// como overlay position:absolute (irmão deste shell no _layout) e podia
// sobrepor eyebrow/título de telas com conteúdo centralizado (ex.:
// conexao.tsx). Agora vive AQUI, IN-FLOW, entre o header e o <Slot/> —
// quando aparece, empurra o conteúdo pra baixo em vez de flutuar por
// cima dele; quando não há trial ativo, não ocupa espaço nenhum (retorna
// null). Usa o hook useDojoTrialBanner (components/karate/DojoBillingGate)
// com consulta própria e leve ao gate.
//
// QA 09/08/2026 (item 2): breadcrumb declarado pela própria rota — ver
// DojoSectionLabelContext/useDojoSectionLabel abaixo, e o comentário
// dentro de Topbar().
//
// ⚠️ Ícones SÓ via wrapper @/components/Icon (nomes abaixo já são
// usados em telas karatê existentes — nada de @expo/vector-icons).
// ⚠️ Armadilha RN-web: entradas top-level de StyleSheet.create devem
// ser objetos (cor/string solta crasha weak map).
// ============================================================
import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Platform,
  ViewStyle,
  TextStyle,
  SafeAreaView,
  ScrollView,
} from "react-native";
import { Slot, usePathname, useRouter } from "expo-router";
import { Icon } from "@/components/Icon";
import { PageTransition } from "@/components/PageTransition";
import { KarateColors, KarateRadius, KarateFonts, ShojiPalette } from "@/constants/karateTheme";
import { useKarateFederation } from "@/contexts/KarateFederation";
import { useKarateDojo } from "@/contexts/KarateDojo";
import { useDojoTrialBanner } from "@/components/karate/DojoBillingGate";
import { useShojiFonts } from "@/components/karate/shoji";
import { DojoLogo } from "@/components/karate/DojoLogo";
import { BottomTabBar } from "@/components/karate/BottomTabBar";
import { useAuthStore } from "@/stores/auth";
import { NotificationBell } from "@/components/NotificationBell";
import { InstalarKarateCard } from "@/components/karate/InstalarKarateCard";
import { useCorDaBarraDeStatus } from "@/hooks/useCorDaBarraDeStatus";
import { useDojoLayout } from "@/hooks/useDojoLayout";
import { karateNotificationColors } from "@/constants/karateNotificationColors";
import { useKarateWebMobileFixes } from "@/hooks/useKarateWebMobileFixes";

interface DojoNavItem {
  label: string;
  icon: string;   // chave válida do <Icon> (ou alias)
  route: string;  // alvo do push (COM o grupo)
  match: string;  // segmento após /karate na pathname ("" = índice)
  // Onde o item cai NA SIDEBAR: true = bloco do rodapé, false = lista
  // principal. Antes se chamava sidebarOnly e fazia DUAS coisas — também
  // escondia o item da barra mobile, o que deixou Configurações sem
  // nenhum caminho no celular (28/08/2026). Quem decide o mobile agora é
  // o BottomTabBar, por ORDEM, não por flag.
  sidebarFooter: boolean;
}

const DOJO_NAV: DojoNavItem[] = [
  { label: "Painel",        icon: "grid",                route: "/karate/(dojo)",               match: "",              sidebarFooter: false },
  // F2: "Praticantes" virou "Alunos" — a tela reúne o registro PRÓPRIO do
  // dojô (aba "Meus alunos") e os federados (aba "Na federação"). A URL
  // antiga /karate/praticantes segue viva como redirect fino → /alunos.
  { label: "Alunos",        icon: "users",               route: "/karate/(dojo)/alunos",        match: "alunos",        sidebarFooter: false },
  // F4: Turmas — CRUD de turmas, matrícula e chamada (presença), com
  // check-in por QR opcional (o toggle mora em Configurações).
  { label: "Turmas",        icon: "dumbbell",            route: "/karate/(dojo)/turmas",        match: "turmas",        sidebarFooter: false },
  // F3a: Mensalidades — planos, assinaturas e cobranças (Pix) do dojô,
  // separado da Anuidade (que é a filiação do DOJÔ à federação).
  { label: "Mensalidades",  icon: "receipt",             route: "/karate/(dojo)/mensalidades",  match: "mensalidades",  sidebarFooter: false },
  // #1496: Assiduidade — % de presença por aluno/turma + alertas de baixa
  // frequência (presenças ÷ aulas marcadas; não marcado não conta). Fica
  // DEPOIS de Mensalidades para não tirar Mensalidades da barra do celular.
  { label: "Assiduidade",   icon: "bar-chart",           route: "/karate/(dojo)/assiduidade",   match: "assiduidade",   sidebarFooter: false },
  // #1484: Exames — aba própria para os exames de faixa (fichas, notas,
  // lançamento em massa). Antes só se chegava por Eventos → Meus eventos.
  { label: "Exames",        icon: "ribbon",              route: "/karate/(dojo)/exames",        match: "exames",        sidebarFooter: false },
  { label: "Eventos",       icon: "calendar",            route: "/karate/(dojo)/eventos",       match: "eventos",       sidebarFooter: false },
  // P0 Hub de Campeonatos: vitrine dos campeonatos 'open' da federação +
  // carrinho da delegação (atletas/equipes/cotação) + meus pedidos.
  { label: "Campeonatos",   icon: "trophy",              route: "/karate/(dojo)/campeonatos",   match: "campeonatos",   sidebarFooter: false },
  { label: "Anuidade",      icon: "wallet",              route: "/karate/(dojo)/anuidade",      match: "anuidade",      sidebarFooter: false },
  { label: "Certificados",  icon: "ribbon",              route: "/karate/(dojo)/certificados",  match: "certificados",  sidebarFooter: false },
  // F6: conexão/filiação do dojô à federação — sempre visível (é a
  // própria porta de saída de "não conectado", não pode ficar atrás de
  // um gate de "já conectado"). F9: também é onde o sensei envia alunos
  // do dojô para a federação validar (ver comentário de topo).
  { label: "Federação",     icon: "link",                route: "/karate/(dojo)/conexao",       match: "conexao",       sidebarFooter: false },
  // Configurações fica no RODAPÉ da sidebar (padrão do shell da federação),
  // e no mobile cai no menu "Mais" por ser o último da ordem. Até 28/08/2026
  // ela simplesmente não existia no celular — e é de onde se sobe a logo do
  // dojô, entre outras coisas.
  { label: "Configurações", icon: "settings",            route: "/karate/(dojo)/configuracoes", match: "configuracoes", sidebarFooter: true },
];

// F10 (04/08/2026 — revertido): "Eventos" ficava escondido da nav
// enquanto linked === false (Polish QA 25/07, item 3) — herança de quando
// esta tela só consumia eventos DA FEDERAÇÃO (GET .../dojo/events, que de
// fato exige conexão). Desde a F9 (ver app/karate/(dojo)/eventos.tsx) o
// dojô também cria os PRÓPRIOS eventos (curso, seminário) via
// GET/POST .../dojo/events-hub — isso não depende de vínculo nenhum, e
// escondida a nav, um dojô ainda não conectado ficava sem CAMINHO até seu
// primeiro curso (só alcançava por URL direta). O item volta a aparecer
// sempre; quem depende de vínculo é só a aba "Da federação" dentro da
// própria tela de Eventos, que já trata linked===false sozinha (mostra a
// explicação + atalho para "Federação" — mesmo padrão de anuidade.tsx).
function visibleDojoNav(_linked: boolean): DojoNavItem[] {
  return DOJO_NAV;
}

// Segmento de seção da pathname ("/karate/praticantes" → "praticantes").
function sectionSeg(path: string): string {
  const clean = (path || "").split("?")[0].split("#")[0];
  const parts = clean.split("/").filter(Boolean);
  return parts[0] === "karate" ? parts[1] ?? "" : "";
}

function isItemActive(item: DojoNavItem, path: string): boolean {
  return sectionSeg(path) === item.match;
}

// ── Breadcrumb: rótulo de seção declarado pela PRÓPRIA rota ────────────
// O breadcrumb do Topbar ("<dojô> / <seção>") por padrão deriva o rótulo
// do item de DOJO_NAV cujo `match` bate com o segmento da URL — funciona
// bem pra toda rota que É um item de menu. Rotas que só são ALCANÇADAS
// de dentro de uma seção (ex.: /karate/(dojo)/graduacao/[examId], aberta
// de dentro de "Meus eventos", sem item próprio na nav) não têm segmento
// correspondente e caíam sempre no fallback "Painel" — errado, não é onde
// o usuário está (QA 09/08/2026). Este contexto deixa a PRÓPRIA tela
// declarar o rótulo certo, em vez do shell inventar ou mentir.
const DojoSectionLabelContext = createContext<{
  label: string | null;
  setLabel: (label: string | null) => void;
} | null>(null);

/**
 * Chame no topo de uma tela do dojô que NÃO é ela mesma um item de
 * DOJO_NAV, pra declarar o rótulo de seção mostrado no breadcrumb do
 * Topbar enquanto ela estiver montada — limpa sozinho ao desmontar (ex.:
 * ao navegar pra outra tela), devolvendo o breadcrumb ao comportamento
 * padrão (item de nav correspondente, ou "Painel").
 */
export function useDojoSectionLabel(label: string | null | undefined) {
  const ctx = useContext(DojoSectionLabelContext);
  useEffect(() => {
    if (!ctx) return;
    ctx.setLabel(label ?? null);
    return () => ctx.setLabel(null);
  }, [ctx, label]);
}

const ROLE_LABEL: Record<string, string> = {
  dojo_owner: "Dono do dojô",
  dojo_sensei: "Sensei",
  sensei: "Sensei",
};
function roleLabel(role: string | null): string {
  if (!role) return "Dojô";
  return ROLE_LABEL[role] ?? "Dojô";
}

// Iniciais (mesma sanitização do KarateShell — pontuação não vira inicial).
function initialsOf(name: string): string {
  const clean = String(name || "").replace(/[^\p{L}\s]/gu, " ");
  const parts = clean.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "··";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

// #1520: a régua de tamanho mora em hooks/useDojoLayout (hasSidebar = web ≥ 768).

// ── Topbar oxblood (web) — só o breadcrumb: <dojô> / <seção> ──
function Topbar() {
  const path = usePathname();
  const { dojoName } = useKarateDojo();
  const seg = sectionSeg(path);
  const item = DOJO_NAV.find((i) => i.match === seg);
  // QA 09/08/2026 (item 2): rotas que não são elas mesmas um item de nav
  // (ver DojoSectionLabelContext acima) declaram o próprio rótulo via
  // useDojoSectionLabel(); só cai no fallback "Painel" quando ninguém
  // declarou nada E não há item de nav correspondente.
  const override = useContext(DojoSectionLabelContext)?.label;
  const section = override || (item ? item.label : "Painel");

  return (
    <View style={styles.topbar}>
      <View style={styles.topbarInner}>
        <View style={styles.crumbs} accessibilityRole="header">
          <Text style={styles.crumbRoot} numberOfLines={1}>{dojoName}</Text>
          <Text style={styles.crumbSep}>/</Text>
          <Text style={styles.crumbCurrent} numberOfLines={1}>{section}</Text>
        </View>
        <View style={{ flex: 1 }} />

        {/* Sino de notificações (18/08/2026) — tone onDark porque a faixa
            é oxblood. Mesmo tratamento do KarateShell da federação. */}
        <NotificationBell tone="onDark" />
      </View>
    </View>
  );
}

// QA 27/07 (item 4): banner de trial IN-FLOW — ocupa espaço real quando
// visível (empurra o Slot pra baixo), some sem deixar vazio quando não.
function TrialBanner() {
  const company = useAuthStore((s) => s.company) as any;
  const { show, days } = useDojoTrialBanner(company?.id ?? "");
  if (!show) return null;
  return (
    <View style={styles.trialBar}>
      <View style={styles.trialPill}>
        <Icon name="clock" size={13} color={KarateColors.warn} />
        <Text style={styles.trialPillTxt}>
          Seu período de teste na Aura Karatê termina em {days} {days === 1 ? "dia" : "dias"}.
        </Text>
      </View>
    </View>
  );
}

function SidebarNav() {
  const router = useRouter();
  const path = usePathname();
  const { karateRole } = useKarateFederation();
  const { dojoName, dojoCode, dojoMe, dojoLogoUrl, linked } = useKarateDojo();

  const user = useAuthStore((s) => s.user) as any;
  const logout = useAuthStore((s) => s.logout);
  const userName = (user?.name || user?.email || "Usuário") as string;

  // F10 (04/08/2026): "Eventos" não depende mais de vínculo — ver
  // visibleDojoNav acima. `linked` segue lido aqui só porque outros itens
  // futuros podem voltar a precisar (fail-open, nunca esconde por engano).
  const visibleNav = visibleDojoNav(linked);
  const mainItems = visibleNav.filter((i) => !i.sidebarFooter);
  const footerItems = visibleNav.filter((i) => i.sidebarFooter);

  const renderItem = (item: DojoNavItem) => {
    const active = isItemActive(item, path);
    return (
      <TouchableOpacity
        key={item.route}
        onPress={() => router.push(item.route as any)}
        accessibilityRole="link"
        accessibilityLabel={item.label}
        accessibilityState={{ selected: active }}
        activeOpacity={0.75}
        style={[styles.sidebarItem, active && styles.sidebarItemActive]}
      >
        <Icon name={item.icon as any} size={18} color={active ? KarateColors.primary : KarateColors.ink3} />
        <Text style={[styles.sidebarItemLabel, active && styles.sidebarItemLabelActive]}>
          {item.label}
        </Text>
      </TouchableOpacity>
    );
  };

  // Linha código FPKT + contagem (só quando o /dojo/me real respondeu).
  // O campo é practitionerS_count (plural) — DojoMeInfo e o backend sempre
  // usaram o plural; o singular aqui era o shape do portal Canal B e a
  // contagem simplesmente nunca aparecia na sidebar.
  const practitioners = dojoMe?.practitioners_count ?? null;
  const countLine = [
    dojoCode ? `FPKT ${dojoCode}` : null,
    practitioners != null
      ? `${practitioners} praticante${practitioners === 1 ? "" : "s"}`
      : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <View style={styles.sidebar}>
      {/* Marca Aura Karatê — mesma da federação (G2: "Karatê" vermelho) */}
      <View style={styles.brand}>
        <View style={styles.brandMark}>
          <Text style={styles.brandMarkSeal}>空</Text>
        </View>
        <View style={styles.brandWm}>
          <Text style={styles.brandWord}>
            Aura <Text style={styles.brandWordRed}>Karatê</Text>
          </Text>
        </View>
      </View>

      {/* Bloco do dojô: logo do PRÓPRIO dojô + eyebrow + nome real (/dojo/me).
          Até 27/08/2026 aqui vinha a FpktLogo — a marca da FEDERAÇÃO em cima
          do nome do dojô. A FPKT segue no shell dela (KarateShell); nesta
          visão quem manda é o dojô. Sem logo, DojoLogo desenha o monograma. */}
      <View style={styles.orgSlug}>
        <DojoLogo name={dojoName} logoUrl={dojoLogoUrl} size={36} />
        <View style={styles.orgSlugMeta}>
          <Text style={styles.orgSlugLabel}>Aura Karatê · Dojô</Text>
          <Text
            style={styles.orgSlugName}
            {...(Platform.OS === "web" ? ({ accessibilityLabel: dojoName, title: dojoName } as any) : {})}
          >
            {dojoName}
          </Text>
          {!!countLine && (
            <Text style={styles.orgSlugCode} numberOfLines={1}>{countLine}</Text>
          )}
        </View>
      </View>

      {/* Navegação principal — MIOLO rolável (mesmo fix do KarateShell:
          bug do usuário, sidebar cortava itens sem rolagem em telas
          menores). styles.sidebar ganhou alignSelf:"stretch" +
          overflow:"hidden" pra travar a altura no pai; o ScrollView
          flex:1 abaixo é quem rola de verdade. Marca/dojô ficam fixos
          acima, Configurações/chip de usuário fixos abaixo — o espaçador
          <View flex:1/> que empurrava o rodapé virou o próprio flex:1 do
          ScrollView. */}
      <Text style={styles.navLabel}>Navegação</Text>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.navSection}
        showsVerticalScrollIndicator={Platform.OS === "web"}
      >
        {mainItems.map(renderItem)}
      </ScrollView>

      {/* Rodapé: Configurações */}
      {footerItems.length > 0 && (
        <View style={styles.navSectionFooter}>{footerItems.map(renderItem)}</View>
      )}

      {/* Chip de usuário: avatar + nome + papel + Sair */}
      <View style={styles.sbFoot}>
        <View style={styles.sbAv}>
          <Text style={styles.sbAvTxt}>{initialsOf(userName)}</Text>
        </View>
        <View style={styles.sbMeta}>
          <Text style={styles.sbName} numberOfLines={1}>{userName}</Text>
          <Text style={styles.sbRole} numberOfLines={1}>{roleLabel(karateRole)}</Text>
        </View>
        <TouchableOpacity
          style={styles.sbIcoBtn}
          onPress={() => logout()}
          accessibilityRole="button"
          accessibilityLabel="Sair"
          activeOpacity={0.8}
        >
          <Icon name="logout" size={17} color={KarateColors.ink3} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

function BottomTabNav() {
  const router = useRouter();
  const path = usePathname();
  const { linked } = useKarateDojo();
  // A nav INTEIRA vai para a barra — quem não couber nos slots cai no menu
  // "Mais" (ver BottomTabBar). Antes o filtro por flag tirava Configurações
  // do mobile e, como não há nenhum outro link para ela no app, a tela
  // ficava inalcançável no celular.
  // F10 (04/08/2026): "Eventos" não depende mais de vínculo — ver visibleDojoNav.
  const tabs = visibleDojoNav(linked);

  return (
    <BottomTabBar
      items={tabs}
      isActive={(item) => isItemActive(item as DojoNavItem, path)}
      onNavigate={(route) => router.push(route as any)}
    />
  );
}

export function DojoShell() {
  useShojiFonts(); // mount point próprio de karatê — carrega as fontes Shoji
  // PWA 2b.1 (22/09/2026): o manifesto declara theme_color escuro (o painel
  // de varejo). No app instalado o Android pinta a barra de status com ela, e
  // uma faixa preta sobre o papel do Karatê parece defeito. Vale enquanto o
  // shell estiver montado; sai dele e volta ao escuro.
  useCorDaBarraDeStatus(ShojiPalette.paperWarm);
  useKarateWebMobileFixes(); // #1520: campos 16px no celular (sem zoom do iPhone)
  const { hasSidebar } = useDojoLayout();
  const { dojoName, dojoLogoUrl } = useKarateDojo();
  const isWide = hasSidebar;

  // QA 09/08/2026 (item 2): estado do breadcrumb "declarado" (ver
  // DojoSectionLabelContext acima) — vive aqui, no topo do grupo, pra ser
  // visível tanto pro Topbar quanto pra qualquer tela renderizada dentro
  // do <Slot/> via useDojoSectionLabel(). Provider envolve os dois layouts
  // (wide e mobile) — o hook precisa ser seguro de chamar independente de
  // qual esteja ativo, mesmo que só o Topbar (wide) leia o valor hoje.
  const [sectionLabel, setSectionLabel] = useState<string | null>(null);
  const sectionCtx = useMemo(() => ({ label: sectionLabel, setLabel: setSectionLabel }), [sectionLabel]);

  if (isWide) {
    return (
      <DojoSectionLabelContext.Provider value={sectionCtx}>
        <View style={styles.wideContainer}>
          <SidebarNav />
          <View style={styles.content}>
            <Topbar />
            <TrialBanner />
            <PageTransition>
              <Slot />
            </PageTransition>
          </View>
        </View>
      </DojoSectionLabelContext.Provider>
    );
  }

  return (
    <DojoSectionLabelContext.Provider value={sectionCtx}>
      <SafeAreaView style={styles.mobileContainer}>
        {/* Topbar mobile: logo do DOJÔ + eyebrow Aura Karatê + nome do dojô
            (mesma troca da sidebar — era a FpktLogo da federação) */}
        <View style={styles.mobileTopbar}>
          <DojoLogo name={dojoName} logoUrl={dojoLogoUrl} size={32} style={{ marginRight: 9 }} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.mobileTopbarEyebrow}>Aura Karatê</Text>
            <Text style={styles.mobileTopbarTitle} numberOfLines={1}>{dojoName}</Text>
          </View>
          {/* Topbar mobile é clara — sino no tom default */}
          <NotificationBell colors={karateNotificationColors} />
        </View>
        <TrialBanner />
        {/* PWA 2b.1 (22/09/2026): convite para instalar o app. O Karatê tem
            shell próprio e não passa pelo Painel das abas, onde o card da
            Fase 1 vive — sem isto, quem só usa o dojô nunca o veria. O
            componente decide sozinho quando aparecer. */}
        <InstalarKarateCard contexto="dojo" />
        <View style={styles.content}>
          <PageTransition>
            <Slot />
          </PageTransition>
        </View>
        <BottomTabNav />
      </SafeAreaView>
    </DojoSectionLabelContext.Provider>
  );
}

const styles = StyleSheet.create({
  wideContainer: {
    flex: 1,
    flexDirection: "row",
    backgroundColor: KarateColors.bg,
  } as ViewStyle,
  mobileContainer: {
    flex: 1,
    backgroundColor: KarateColors.bg,
  } as ViewStyle,
  content: {
    flex: 1,
    overflow: "hidden" as any,
  } as ViewStyle,

  // ── Topbar oxblood (web) — só breadcrumb ────────────
  topbar: {
    backgroundColor: KarateColors.headRed,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(43,38,32,0.20)",
    zIndex: 1,
  } as ViewStyle,
  topbarInner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingVertical: 12,
    paddingHorizontal: 24,
  } as ViewStyle,
  crumbs: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexShrink: 1,
  } as ViewStyle,
  crumbRoot: {
    fontFamily: KarateFonts.body,
    fontSize: 12,
    color: "rgba(253,248,242,0.74)",
    letterSpacing: 0.2,
    flexShrink: 1,
  } as TextStyle,
  crumbCurrent: {
    fontFamily: KarateFonts.body,
    fontSize: 12,
    fontWeight: "600",
    color: "#fdf8f2",
    letterSpacing: 0.2,
    flexShrink: 1,
  } as TextStyle,
  crumbSep: {
    fontFamily: KarateFonts.body,
    fontSize: 12,
    color: "rgba(253,248,242,0.4)",
  } as TextStyle,

  // ── Banner de trial in-flow (QA 27/07, item 4) ──────────
  trialBar: {
    alignItems: "center",
    paddingVertical: 8,
    paddingHorizontal: 12,
    backgroundColor: KarateColors.bg,
  } as ViewStyle,
  trialPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: KarateColors.warnSoft,
    borderWidth: 1,
    borderColor: KarateColors.border,
    borderRadius: 999,
    paddingVertical: 6,
    paddingHorizontal: 12,
  } as ViewStyle,
  trialPillTxt: {
    fontSize: 11.5,
    fontWeight: "700",
    color: KarateColors.warn,
  } as TextStyle,

  // ── Sidebar (DNA do KarateShell) ────────────
  sidebar: {
    width: 236,
    // Fix scroll (mesmo racional do KarateShell/StudioShell): alignSelf:
    // "stretch" ocupa 100% da altura do pai (row, flex:1) sem crescer
    // pelo conteúdo; overflow:"hidden" é ESSENCIAL no web — sem ele o
    // View cresce junto com o miolo e o ScrollView interno nunca aciona.
    alignSelf: "stretch",
    overflow: "hidden",
    backgroundColor: KarateColors.bg2,
    borderRightWidth: 1,
    borderRightColor: KarateColors.border2,
    paddingTop: 26,
    paddingBottom: 18,
    paddingHorizontal: 16,
    flexDirection: "column",
  } as ViewStyle,

  brand: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 4,
    marginBottom: 18,
  } as ViewStyle,
  brandMark: {
    width: 42,
    height: 42,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#a44230",
    borderWidth: 1,
    borderColor: "rgba(43,38,32,0.14)",
    overflow: "hidden",
    ...(Platform.OS === "web"
      ? ({ backgroundImage: "linear-gradient(150deg,#c0503f,#983429)" } as any)
      : {}),
  } as ViewStyle,
  brandMarkSeal: {
    fontFamily: KarateFonts.heading,
    fontSize: 23,
    color: "#fbeee4",
    lineHeight: 28,
  } as TextStyle,
  brandWm: {
    flex: 1,
    minWidth: 0,
  } as ViewStyle,
  brandWord: {
    fontFamily: KarateFonts.heading,
    fontSize: 22,
    fontWeight: "500",
    letterSpacing: 0.3,
    color: KarateColors.ink,
    lineHeight: 24,
  } as TextStyle,
  brandWordRed: {
    color: ShojiPalette.red,
  } as TextStyle,

  orgSlug: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    paddingVertical: 14,
    paddingHorizontal: 8,
    borderTopWidth: 1,
    borderTopColor: ShojiPalette.redLine,
    borderBottomWidth: 1,
    borderBottomColor: ShojiPalette.redLine,
    marginBottom: 16,
  } as ViewStyle,
  // (o quadro da marca virou responsabilidade do próprio DojoLogo)
  orgSlugMeta: {
    flex: 1,
    minWidth: 0,
  } as ViewStyle,
  orgSlugLabel: {
    fontFamily: KarateFonts.body,
    fontSize: 9,
    fontWeight: "600",
    letterSpacing: 1.5,
    textTransform: "uppercase",
    color: KarateColors.ink4,
    marginBottom: 5,
  } as TextStyle,
  orgSlugName: {
    fontFamily: KarateFonts.heading,
    fontSize: 12,
    fontWeight: "500",
    color: KarateColors.ink,
    lineHeight: 16,
  } as TextStyle,
  orgSlugCode: {
    fontFamily: KarateFonts.body,
    fontSize: 10,
    color: KarateColors.ink3,
    marginTop: 3,
  } as TextStyle,

  navSection: {
    flexDirection: "column",
    gap: 3,
  } as ViewStyle,
  navSectionFooter: {
    flexDirection: "column",
    gap: 3,
    borderTopWidth: 1,
    borderTopColor: ShojiPalette.redLine,
    paddingTop: 14,
    marginTop: 14,
  } as ViewStyle,
  navLabel: {
    fontFamily: KarateFonts.body,
    fontSize: 9,
    fontWeight: "600",
    letterSpacing: 1.8,
    textTransform: "uppercase",
    color: KarateColors.ink4,
    paddingHorizontal: 12,
    paddingTop: 2,
    paddingBottom: 8,
  } as TextStyle,

  sidebarItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 13,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: KarateRadius.md,
  } as ViewStyle,
  sidebarItemActive: { backgroundColor: KarateColors.primarySoft } as ViewStyle,
  sidebarItemLabel: { fontFamily: KarateFonts.body, fontSize: 13, fontWeight: "500", color: KarateColors.ink2 } as TextStyle,
  sidebarItemLabelActive: { color: KarateColors.primary, fontWeight: "700" } as TextStyle,

  sbFoot: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    paddingTop: 16,
    paddingHorizontal: 4,
    borderTopWidth: 1,
    borderTopColor: ShojiPalette.redLine,
    marginTop: 8,
  } as ViewStyle,
  sbAv: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: KarateColors.glass2,
    borderWidth: 1,
    borderColor: KarateColors.border2,
  } as ViewStyle,
  sbAvTxt: {
    fontFamily: KarateFonts.heading,
    fontSize: 13,
    fontWeight: "500",
    color: KarateColors.ink,
  } as TextStyle,
  sbMeta: {
    flex: 1,
    minWidth: 0,
  } as ViewStyle,
  sbName: {
    fontFamily: KarateFonts.body,
    fontSize: 12,
    fontWeight: "600",
    color: KarateColors.ink,
  } as TextStyle,
  sbRole: {
    fontFamily: KarateFonts.body,
    fontSize: 10.5,
    color: KarateColors.ink3,
    marginTop: 1,
  } as TextStyle,
  sbIcoBtn: {
    width: 28,
    height: 28,
    borderRadius: 7,
    alignItems: "center",
    justifyContent: "center",
  } as ViewStyle,

  // ── Topbar mobile ──────────────────
  mobileTopbar: {
    height: 54,
    backgroundColor: KarateColors.glass,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: KarateColors.border,
    zIndex: 1,
  } as ViewStyle,
  mobileTopbarEyebrow: {
    fontFamily: KarateFonts.body,
    fontSize: 9,
    fontWeight: "600",
    letterSpacing: 1.2,
    textTransform: "uppercase",
    color: KarateColors.ink4,
  } as TextStyle,
  mobileTopbarTitle: {
    fontFamily: KarateFonts.heading,
    fontSize: 16,
    color: KarateColors.ink,
    letterSpacing: 0.3,
  } as TextStyle,
});
