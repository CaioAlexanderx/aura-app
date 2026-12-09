// ============================================================
// KarateShell — Aura Karatê
//
// Shell responsivo (mobile: bottom-tabs + topbar; web: sidebar).
// Usa expo-router Slot para renderizar a tela ativa.
// Cores Shoji: vermelhão primary, fundo paper, faixa oxblood (head-red).
//
// Track B: adicionado item Financeiro à navegação.
// Track C: adicionado item Eventos à navegação.
// Track E: adicionado item Competições à navegação.
// Fase 5: adicionado item Conexões (lado federação; só na sidebar).
// Track G (acesso real): NAV_ITEMS filtrado por papel karatê
//   (Financeiro=admin; Conexões/Importar=admin+staff; resto=todos).
//   karateRole null (mock/dev) → nada é escondido (comportamento antigo).
// Track H: adicionado item Configurações (só federation_admin, só sidebar).
// Track J: adicionado item Certificados (todos os papéis, visível no mobile).
//   (rota /karate/exames = tela de Certificados/Selo; exames de faixa
//    vivem em "Eventos"). Renomeado de "Exames" p/ desfazer a confusão.
// Track L: adicionado item Saúde da Rede (admin+staff, só sidebar).
// F6: adicionado item Filiações (inbox de pedidos de conexão vindos dos
//   dojôs) — REMOVIDO da sidebar em 27/07/2026 (convergência): virou aba
//   "Filiações" dentro de Conexões (ver app/karate/(federation)/
//   conexoes/index.tsx e .../tabs/FiliacoesTab.tsx), não item próprio.
//   A rota /karate/filiacao segue viva como redirect fino.
//
// IA/Nav P1:
//   • isActive — o item índice (Dashboard, route "/karate/") casa por
//     IGUALDADE EXATA ("/karate" | "/karate/"); os demais por startsWith.
//   • Busca global: submeter navega para /karate/praticantes?q=<termo>.
//
// Nav P2 (3.5): breadcrumb leve em rotas aninhadas.
//
// ── Shell premium (v5 Shoji / 障子) ────────────────────────
//   Identidade e navegação concentradas na SIDEBAR (web); o header fica
//   limpo, só com o caminho atual. Layout (25/06, feedback Caio):
//   • Sidebar — topo: marca Aura Karatê (selo 空 sobre gradiente oxblood +
//     wordmark, "Karatê" inteiro vermelho — G2).
//   • Sidebar — bloco da federação: logo da PRÓPRIA federação (FederationLogo,
//     monograma quando não há logo cadastrada) + nome da federação (nome
//     completo sem truncamento — G4), no separador vermelho.
//     ⚠️ 16/09/2026: era a FpktLogo — o bitmap da FPKT aparecia na sidebar de
//     qualquer federação (a JKA Teste expôs). Nome e logo agora saem do
//     cadastro (useKarateFederation), nunca do código.
//   • Sidebar — busca global (de volta à sidebar): abaixo do bloco da
//     federação, acima da navegação; submeter → /karate/praticantes?q=.
//   • Sidebar — rodapé: chip de usuário (avatar com iniciais + nome +
//     papel + botão Sair).
//   • Topbar OXBLOOD (head-red #a44c3e) no topo da área de conteúdo (web):
//     o breadcrumb (<federação> / <página atual>) em texto claro à esquerda e o
//     SINO de notificações à direita. Sem logos e sem busca (vivem na
//     sidebar) — o header segue uma faixa fina.
//     ⚠️ 18/08/2026: o sino VOLTOU (decisão Caio). Até então este bloco
//     dizia "sem sino" e a faixa era só o caminho; a expansão das
//     notificações para Dojô/Karatê/Studio (backend PR #506) trouxe o
//     sino para os três shells. Sobre o oxblood ele usa tone="onDark".
//   • Sidebar refinada: nav-labels em maiúsculas + separadores vermelhos.
//
//   Usuário/papel: useAuthStore (user.name || user.email;
//   company.karate_role). Logout: store.logout() (já limpa storage +
//   redireciona). Cores via tokens Shoji (KarateColors.headRed etc.).
//   Mobile preservado: topbar enxuta + bottom tabs (sem oxblood/chip —
//   essa chrome é do layout web/sidebar).
//
// ⚠️ ÍCONES (fix 25/06): a shell renderizava ícones via @expo/vector-icons
//   Ionicons, que NÃO é dependência deste app — a fonte de glifos nunca é
//   carregada na web e cada ícone virava um retângulo vazio (tofu). Agora
//   usamos <Icon> (components/Icon.tsx), o motor SVG-inline já padrão no
//   app: sem fonte, sem gate de carregamento, glyphs sempre presentes.
//   Os nomes em NAV_ITEMS são chaves válidas do Icon (ou aliases mapeados).
// ⚠️ Armadilha RN-web: entradas top-level de StyleSheet.create devem ser
//   objetos (cor/string solta crasha "Invalid value used as weak map key".
// ============================================================
import React, { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Pressable,
  Animated,
  Easing,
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
import { Motion, webTransition } from "@/constants/motion";
import { usePrefersReducedMotion } from "@/components/karate/anim/useReducedMotion";
import { useKarateFederation } from "@/contexts/KarateFederation";
import { useShojiFonts } from "@/components/karate/shoji";
import { FederationLogo } from "@/components/karate/FederationLogo";
import { useAuthStore } from "@/stores/auth";
import { NotificationBell } from "@/components/NotificationBell";
import { InstalarKarateCard } from "@/components/karate/InstalarKarateCard";
import { useCorDaBarraDeStatus } from "@/hooks/useCorDaBarraDeStatus";
import { useDojoLayout } from "@/hooks/useDojoLayout";
import { karateNotificationColors } from "@/constants/karateNotificationColors";
import { useKarateWebMobileFixes } from "@/hooks/useKarateWebMobileFixes";

// roles=null → visível para todos os papéis da federação.
// roles=[...] → visível só para os papéis listados.
// sidebarOnly=true → não aparece na bottom tab bar mobile.
// icon → chave válida do componente <Icon> (components/Icon.tsx) ou alias.
const NAV_ITEMS = [
  { label: "Painel",          icon: "grid",      route: "/karate/",              roles: null,          sidebarOnly: false },
  { label: "Saúde da Rede",   icon: "activity",  route: "/karate/saude-rede",    roles: ["federation_admin", "federation_staff"], sidebarOnly: true },
  { label: "Dojôs",           icon: "building",  route: "/karate/dojos",         roles: null,          sidebarOnly: false },
  { label: "Praticantes",     icon: "users",     route: "/karate/praticantes",   roles: null,          sidebarOnly: false },
  // Conexões agora é um container de 3 abas (Filiações/Praticantes/
  // Sincronização — ver app/karate/(federation)/conexoes/index.tsx).
  // Filiações teve item PRÓPRIO na sidebar (F6) até 27/07/2026, quando a
  // investigação confirmou que era o mesmo domínio — virou aba, não rota.
  { label: "Conexões",        icon: "network",   route: "/karate/conexoes",      roles: ["federation_admin", "federation_staff"], sidebarOnly: true },
  { label: "Financeiro",      icon: "wallet",    route: "/karate/financeiro",    roles: ["federation_admin"], sidebarOnly: false },
  // Track J: Certificados (rota /karate/exames = tela de Selo/Certificados).
  { label: "Certificados",    icon: "ribbon",    route: "/karate/exames",        roles: null,          sidebarOnly: false },
  // Sisteminha de gestão de impressão (fila A imprimir/Impressa/Entregue).
  // Módulo próprio (não sub-tab de Certificados) — ver comentário no topo
  // de app/karate/(federation)/carteirinhas/index.tsx.
  { label: "Carteirinhas",    icon: "credit-card", route: "/karate/carteirinhas", roles: null,        sidebarOnly: false },
  { label: "Eventos",         icon: "calendar",  route: "/karate/eventos",       roles: null,          sidebarOnly: false },
  { label: "Competições",    icon: "trophy",    route: "/karate/competicoes",   roles: null,          sidebarOnly: false },
  { label: "Importar",        icon: "upload",    route: "/karate/importacao",    roles: ["federation_admin", "federation_staff"], sidebarOnly: true },
  // Track H: Configurações — só federation_admin, posicionado no rodapé da sidebar
  { label: "Configurações",   icon: "settings",  route: "/karate/configuracoes", roles: ["federation_admin"], sidebarOnly: true },
] as const;

type NavItem = (typeof NAV_ITEMS)[number];

// Filtra a navegação pelo papel karatê. role null/desconhecido (mock/dev)
// = mostra tudo, preservando o comportamento anterior ao Track G.
function visibleNav(role: string | null): readonly NavItem[] {
  return NAV_ITEMS.filter(
    (i) => !i.roles || role == null || (i.roles as readonly string[]).includes(role)
  );
}

// IA/Nav P1 — estado ativo correto (índice por igualdade, resto por prefixo).
function isItemActive(item: NavItem, path: string): boolean {
  const isIndex = item.route === "/karate/" || item.route === "/karate";
  if (isIndex) return path === "/karate" || path === "/karate/";
  return path.startsWith(item.route);
}

// ── Papel karatê → rótulo humano (chip de usuário) ───────────
// federation_admin → "Administração"; federation_staff → "Equipe";
// sensei/dojo → "Sensei"; null/desconhecido → "Federação".
const ROLE_LABEL: Record<string, string> = {
  federation_admin: "Administração",
  federation_staff: "Equipe",
  dojo_owner: "Sensei",
  dojo_sensei: "Sensei",
  sensei: "Sensei",
};
function roleLabel(role: string | null): string {
  if (!role) return "Federação";
  return ROLE_LABEL[role] ?? "Federação";
}

// Iniciais a partir de um nome (1 ou 2 letras). Espelha o Avatar do kit.
// Sanitiza pontuacao antes de extrair as iniciais - nomes como "Davi (Dojo X)"
// nao podem virar "D(" (o "(" nao e letra e nao deve compor a inicial).
function initialsOf(name: string): string {
  const clean = String(name || "").replace(/[^\p{L}\s]/gu, " ");
  const parts = clean.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "··";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

// ── Breadcrumb / seção atual ─────────────────────────
// Mapa segmento-da-seção → rótulo, derivado de NAV_ITEMS.
const SECTION_LABEL: Record<string, string> = (() => {
  const map: Record<string, string> = {};
  for (const it of NAV_ITEMS) {
    const seg = it.route.replace(/^\/karate\/?/, "").replace(/\/$/, "");
    if (seg) map[seg] = it.label;
  }
  return map;
})();

// Sub-rotas NOMEADAS (não são "<id>" dinâmico, são abas/páginas fixas dentro
// de uma seção — ex.: /karate/competicoes/ranking). Sem essa exceção,
// deriveLocation trata qualquer 2º segmento como "detalhe" genérico e o
// breadcrumb mostra "Detalhe" em vez do nome real da página.
// Chave: `${secao}/${subrota}` → rótulo exibido no breadcrumb.
const NAMED_SUBROUTE_LABEL: Record<string, string> = {
  // Chave pelo SEGMENTO da URL (sem acento) — com "competições" a exceção
  // nunca casava e o breadcrumb do Ranking dizia "Detalhe".
  "competicoes/ranking": "Ranking",
};

// Deriva, a partir da pathname, a seção atual e se estamos num detalhe.
//   /karate                  → { section: "Painel", route: "/karate/", detail: false }
//   /karate/dojos            → { section: "Dojôs", route: "/karate/dojos", detail: false }
//   /karate/dojos/<id>       → { section: "Dojôs", route: "/karate/dojos", detail: true }
//   /karate/competicoes/ranking → { section: "Ranking", route: "/karate/competicoes/ranking", detail: false }
function deriveLocation(path: string): { section: string; route: string; detail: boolean } {
  const clean = (path || "").split("?")[0].split("#")[0];
  const parts = clean.split("/").filter(Boolean); // ["karate", "dojos", "<id>", ...]
  if (parts[0] !== "karate" || parts.length <= 1) {
    return { section: "Painel", route: "/karate/", detail: false };
  }
  const sectionSeg = parts[1];
  const label = SECTION_LABEL[sectionSeg];
  if (!label) {
    // seção desconhecida → não arrisca rótulo errado; cai no Painel.
    return { section: "Painel", route: "/karate/", detail: false };
  }
  if (parts.length > 2) {
    const namedLabel = NAMED_SUBROUTE_LABEL[`${sectionSeg}/${parts[2]}`];
    if (namedLabel) {
      return { section: namedLabel, route: `/karate/${sectionSeg}/${parts[2]}`, detail: false };
    }
  }
  return { section: label, route: `/karate/${sectionSeg}`, detail: parts.length > 2 };
}

// #1520: a régua de tamanho mora em hooks/useDojoLayout (hasSidebar = web ≥ 768).

// ── Topbar oxblood (web) — SÓ o breadcrumb (caminho atual) ───
//   Header reduzido a uma faixa fina oxblood com o caminho de navegação.
//   Logos, busca global e sino foram movidos/removidos (vivem na sidebar).
function Topbar() {
  const router = useRouter();
  const path = usePathname();
  const loc = deriveLocation(path);
  // Raiz do caminho = nome da federação logada. Era "FPKT" fixo até
  // 16/09/2026: no print do Caio o breadcrumb de um campeonato da JKA dizia
  // "FPKT / Competições / Detalhe".
  const { federationName } = useKarateFederation();

  return (
    <View style={styles.topbar}>
      <View style={styles.topbarInner}>
        {/* Breadcrumb: <federação> / <seção> [ › Detalhe ] em texto claro */}
        <View style={styles.crumbs} accessibilityRole="header">
          <Text style={styles.crumbRoot} numberOfLines={1}>{federationName}</Text>
          <Text style={styles.crumbSep}>/</Text>
          {loc.detail ? (
            <>
              <TouchableOpacity
                onPress={() => router.push(loc.route as any)}
                accessibilityRole="link"
                accessibilityLabel={`Voltar para ${loc.section}`}
                hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
              >
                <Text style={styles.crumbLink}>{loc.section}</Text>
              </TouchableOpacity>
              <Text style={styles.crumbSep}>/</Text>
              <Text style={styles.crumbCurrent} numberOfLines={1}>Detalhe</Text>
            </>
          ) : (
            <Text style={styles.crumbCurrent} numberOfLines={1}>{loc.section}</Text>
          )}
        </View>

        <View style={{ flex: 1 }} />

        {/* Sino de notificações — tone onDark porque a faixa é oxblood */}
        <NotificationBell tone="onDark" />
      </View>
    </View>
  );
}

// ── Motion pack Shoji — item 1 (hover sidebar) + item 2 (pulse seleção) ──
const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
const IS_WEB = Platform.OS === "web";

// Item 1: hover só-web — leve realce de fundo + translateX(~2px) + cor do
// ícone/texto transicionando. Item ativo mantém destaque próprio (hover
// não se aplica quando `active`, pra não competir). Fallback touch: sem
// hover, só press-feedback (scale ~0.97).
// Item 2: ao SELECIONAR (active passa de false → true), um pulse sutil de
// scale (1 → 1.035 → 1), uma vez só — nunca em loop.
function SidebarNavItem({ item, active, onPress }: { item: NavItem; active: boolean; onPress: () => void }) {
  const reducedMotion = usePrefersReducedMotion();
  const hoverAnim = useRef(new Animated.Value(0)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const pressAnim = useRef(new Animated.Value(1)).current;
  const [hovered, setHovered] = useState(false);
  const wasActive = useRef(active);

  useEffect(() => {
    if (active && !wasActive.current && !reducedMotion) {
      pulseAnim.setValue(1);
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.035, duration: 110, easing: Easing.out(Easing.quad), useNativeDriver: false }),
        Animated.timing(pulseAnim, { toValue: 1,     duration: 150, easing: Easing.out(Easing.quad), useNativeDriver: false }),
      ]).start();
    }
    wasActive.current = active;
  }, [active, reducedMotion, pulseAnim]);

  const setHover = (v: boolean) => {
    if (!IS_WEB || active || reducedMotion) return;
    setHovered(v);
    Animated.timing(hoverAnim, { toValue: v ? 1 : 0, duration: v ? Motion.fast : 160, useNativeDriver: false }).start();
  };

  const translateX = hoverAnim.interpolate({ inputRange: [0, 1], outputRange: [0, 2] });
  const hoverBg = hoverAnim.interpolate({ inputRange: [0, 1], outputRange: ["rgba(184,70,58,0)", "rgba(184,70,58,0.055)"] });
  const iconColor = active ? KarateColors.primary : hovered ? ShojiPalette.red2 : KarateColors.ink3;

  return (
    <AnimatedPressable
      onPress={onPress}
      onHoverIn={() => setHover(true)}
      onHoverOut={() => setHover(false)}
      onPressIn={() => Animated.timing(pressAnim, { toValue: 0.97, duration: 90, useNativeDriver: false }).start()}
      onPressOut={() => Animated.timing(pressAnim, { toValue: 1, duration: Motion.fast, useNativeDriver: false }).start()}
      accessibilityRole="link"
      accessibilityLabel={item.label}
      accessibilityState={{ selected: active }}
      style={[
        styles.sidebarItem,
        active && styles.sidebarItemActive,
        !active && { backgroundColor: hoverBg as any },
        { transform: [{ translateX }, { scale: Animated.multiply(pulseAnim, pressAnim) }] },
        IS_WEB ? (webTransition(["background-color"], Motion.fast) as any) : null,
      ]}
    >
      <Icon name={item.icon} size={18} color={iconColor} />
      <Text
        style={[
          styles.sidebarItemLabel,
          active && styles.sidebarItemLabelActive,
          !active && hovered && { color: ShojiPalette.ink },
          IS_WEB ? (webTransition(["color"], Motion.fast) as any) : null,
        ]}
      >
        {item.label}
      </Text>
    </AnimatedPressable>
  );
}

// Item 2 (aba mobile): mesmo pulse de seleção da sidebar, sem hover (touch).
function BottomTabItem({ item, active, onPress }: { item: NavItem; active: boolean; onPress: () => void }) {
  const reducedMotion = usePrefersReducedMotion();
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const wasActive = useRef(active);

  useEffect(() => {
    if (active && !wasActive.current && !reducedMotion) {
      pulseAnim.setValue(1);
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.08, duration: 110, easing: Easing.out(Easing.quad), useNativeDriver: false }),
        Animated.timing(pulseAnim, { toValue: 1,    duration: 150, easing: Easing.out(Easing.quad), useNativeDriver: false }),
      ]).start();
    }
    wasActive.current = active;
  }, [active, reducedMotion, pulseAnim]);

  return (
    <AnimatedPressable
      style={[styles.tabItem, { transform: [{ scale: pulseAnim }] }]}
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityLabel={item.label}
      accessibilityState={{ selected: active }}
    >
      <Icon name={item.icon} size={22} color={active ? KarateColors.primary : KarateColors.ink4} />
      <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>{item.label}</Text>
    </AnimatedPressable>
  );
}

function SidebarNav() {
  const router = useRouter();
  const path   = usePathname();
  const { federationName, federationLogoUrl, karateRole } = useKarateFederation();
  const items = visibleNav(karateRole);

  // Usuário logado (chip de rodapé). Nome cai no email se vier vazio.
  const user   = useAuthStore((s) => s.user) as any;
  const logout = useAuthStore((s) => s.logout);
  const userName = (user?.name || user?.email || "Usuário") as string;
  const userRole = roleLabel(karateRole);

  // Busca global (de volta à sidebar): submeter → lista de Praticantes (?q=).
  const [term, setTerm] = useState("");
  const submitSearch = () => {
    const q = term.trim();
    if (!q) return;
    router.push(("/karate/praticantes?q=" + encodeURIComponent(q)) as any);
  };

  // Separa os itens "normais" dos itens de rodapé (Configurações).
  const mainItems   = items.filter((i) => i.label !== "Configurações");
  const footerItems = items.filter((i) => i.label === "Configurações");

  const renderItem = (item: NavItem) => {
    const active = isItemActive(item, path);
    return (
      <SidebarNavItem
        key={item.route}
        item={item}
        active={active}
        onPress={() => router.push(item.route as any)}
      />
    );
  };

  return (
    <View style={styles.sidebar}>
      {/* G2: Marca Aura Karatê — "Karatê" inteiro no vermelho */}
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

      {/* Bloco da federação: logo da PRÓPRIA federação + nome (separadores
          vermelhos). Até 16/09/2026 aqui vinha a FpktLogo — o bitmap da FPKT
          na sidebar de qualquer federação. Sem logo cadastrada, o
          FederationLogo desenha o monograma das iniciais. */}
      <View style={styles.orgSlug}>
        <FederationLogo name={federationName} logoUrl={federationLogoUrl} size={36} />
        <View style={styles.orgSlugMeta}>
          <Text style={styles.orgSlugLabel}>Federação</Text>
          <Text
            style={styles.orgSlugName}
            {...(Platform.OS === "web"
              ? ({ accessibilityLabel: federationName, title: federationName } as any)
              : {})}
          >
            {federationName}
          </Text>
        </View>
      </View>

      {/* Busca global → /karate/praticantes?q= */}
      <View style={styles.sbSearch}>
        <Icon name="search" size={15} color={KarateColors.ink3} />
        <TextInput
          style={styles.sbSearchInput as any}
          value={term}
          onChangeText={setTerm}
          placeholder="Buscar praticante…"
          placeholderTextColor={KarateColors.ink4}
          returnKeyType="search"
          onSubmitEditing={submitSearch}
          accessibilityLabel="Buscar praticante"
        />
      </View>

      {/* Navigation principal — MIOLO rolável (bug do usuário: sidebar
          cortava itens sem rolagem em telas menores). Mesmo fix de
          components/studio/StudioShell/Sidebar.tsx (13/06/2026): o
          container (styles.sidebar) ganhou alignSelf:"stretch" +
          overflow:"hidden" pra travar a altura no que o pai (wideContainer,
          flex:1 row) já dá; só então o ScrollView flex:1 do miolo passa a
          rolar de verdade em vez de crescer junto com o conteúdo. Marca/
          federação/busca ficam ACIMA (fixos), Configurações/chip de
          usuário ficam ABAIXO (fixos) — só os itens de navegação rolam.
          O espaçador <View flex:1/> que empurrava o rodapé foi substituído
          pelo próprio flex:1 do ScrollView. */}
      <Text style={styles.navLabel}>Navegação</Text>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.navSection}
        showsVerticalScrollIndicator={Platform.OS === "web"}
      >
        {mainItems.map(renderItem)}
      </ScrollView>

      {/* Rodapé: Configurações (se houver) */}
      {footerItems.length > 0 && (
        <View style={styles.navSectionFooter}>
          {footerItems.map(renderItem)}
        </View>
      )}

      {/* Chip de usuário: avatar + nome + papel + Sair */}
      <View style={styles.sbFoot}>
        <View style={styles.sbAv}>
          <Text style={styles.sbAvTxt}>{initialsOf(userName)}</Text>
        </View>
        <View style={styles.sbMeta}>
          <Text style={styles.sbName} numberOfLines={1}>{userName}</Text>
          <Text style={styles.sbRole} numberOfLines={1}>{userRole}</Text>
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
  const path   = usePathname();
  const { karateRole } = useKarateFederation();

  // No mobile, excluímos Importar, Conexões, Saúde da Rede e Configurações
  // (tarefas web da federação) para manter a barra inferior enxuta.
  const MOBILE_TABS = visibleNav(karateRole).filter((i) => !i.sidebarOnly);

  return (
    <View style={styles.bottomBar}>
      {MOBILE_TABS.map((item) => {
        const active = isItemActive(item, path);
        return (
          <BottomTabItem
            key={item.route}
            item={item}
            active={active}
            onPress={() => router.push(item.route as any)}
          />
        );
      })}
    </View>
  );
}

export function KarateShell() {
  useShojiFonts();   // carrega as fontes Shoji (web) em todo o shell
  // PWA 2b.1 (22/09/2026): barra de status no tom do papel enquanto o shell
  // do Karatê estiver montado. Ver o mesmo bloco em DojoShell.
  useCorDaBarraDeStatus(ShojiPalette.paperWarm);
  useKarateWebMobileFixes(); // #1520: campos 16px no celular (sem zoom do iPhone)
  const { hasSidebar } = useDojoLayout();
  // Topbar mobile: marca e nome da federação logada (ver FederationLogo).
  const { federationName, federationLogoUrl } = useKarateFederation();
  const isWide    = hasSidebar;

  if (isWide) {
    return (
      <View style={styles.wideContainer}>
        <SidebarNav />
        <View style={styles.content}>
          {/* Topbar oxblood: só o breadcrumb (caminho atual) */}
          <Topbar />
          <PageTransition>
            <Slot />
          </PageTransition>
        </View>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.mobileContainer}>
      {/* Topbar mobile (enxuta) */}
      <View style={styles.mobileTopbar}>
        <FederationLogo
          name={federationName}
          logoUrl={federationLogoUrl}
          size={32}
          style={{ marginRight: 9 }}
        />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.mobileTopbarEyebrow}>Aura Karatê</Text>
          <Text style={styles.mobileTopbarTitle} numberOfLines={1}>{federationName}</Text>
        </View>
        <View style={{ flex: 1 }} />
        {/* Topbar mobile é clara (KarateColors.glass) — sino no tom default */}
        <NotificationBell colors={karateNotificationColors} />
      </View>
      {/* PWA 2b.1 (22/09/2026): convite para instalar o app. Ver o mesmo
          bloco em DojoShell — a federação também não passa pelas abas. */}
      <InstalarKarateCard contexto="federacao" />
      <View style={styles.content}>
        <PageTransition>
          <Slot />
        </PageTransition>
      </View>
      <BottomTabNav />
    </SafeAreaView>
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

  // ── Topbar oxblood (web) — só breadcrumb ────────────────
  topbar: {
    backgroundColor: KarateColors.headRed,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(43,38,32,0.20)",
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
    // A raiz era "FPKT" (4 letras) e podia ocupar o que quisesse. Agora é o
    // nome cadastrado da federação — "Federação Paulista de Karatê-Dô
    // Tradicional" empurraria a seção atual para fora da faixa. Trunca a
    // raiz, que é a parte redundante (o usuário sabe em qual federação está).
    flexShrink: 1,
    maxWidth: 260,
  } as TextStyle,
  crumbLink: {
    fontFamily: KarateFonts.body,
    fontSize: 12,
    color: "rgba(253,248,242,0.74)",
    letterSpacing: 0.2,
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

  // ── Sidebar ────────────────────────────────────────
  sidebar: {
    width: 236,
    // Fix scroll (bug do usuário): alignSelf:"stretch" ocupa 100% da
    // altura do pai (row, flex:1) sem crescer pelo conteúdo; overflow:
    // "hidden" é ESSENCIAL no web — sem ele o View cresce junto com o
    // miolo e o ScrollView interno nunca aciona (mesmo racional de
    // StudioShell/Sidebar.tsx).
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

  // Marca Aura Karatê: selo 空 + wordmark ("Karatê" inteiro vermelho — G2)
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
    borderRadius: 10,  // ~23% de 42
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#a44230",  // fallback sólido oxblood (gradiente no web)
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

  // Bloco da federação: logo da federação + nome (separadores vermelhos)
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
  // (o quadro da marca virou responsabilidade do próprio FederationLogo)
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
  // G4: fontSize reduzido (14→12) e lineHeight (18→16) para o nome completo
  // caber em 2 linhas sem truncamento (numberOfLines removido do JSX).
  orgSlugName: {
    fontFamily: KarateFonts.heading,
    fontSize: 12,
    fontWeight: "500",
    color: KarateColors.ink,
    lineHeight: 16,
  } as TextStyle,

  // Busca global na sidebar
  sbSearch: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: KarateColors.glass2,
    borderWidth: 1,
    borderColor: KarateColors.border2,
    borderRadius: KarateRadius.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginBottom: 16,
  } as ViewStyle,
  sbSearchInput: {
    flex: 1,
    fontFamily: KarateFonts.body,
    fontSize: 12.5,
    color: KarateColors.ink,
    minHeight: 20,
    outlineStyle: "none",
  } as any,

  // nav sections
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
  sidebarItemLabel:  { fontFamily: KarateFonts.body, fontSize: 13, fontWeight: "500", color: KarateColors.ink2 } as TextStyle,
  sidebarItemLabelActive: { color: KarateColors.primary, fontWeight: "700" } as TextStyle,

  // ── Chip de usuário (sb-foot) ─────────────────────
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

  // ── Topbar mobile (enxuta) ───────────────────────
  mobileTopbar: {
    height: 54,
    backgroundColor: KarateColors.glass,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: KarateColors.border,
  } as ViewStyle,
  // Eyebrow + título (espelha o DojoShell): "Aura Karatê" vira a sobrancelha
  // e a linha grande passa a ser o nome da federação logada.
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
    // 16 (não 18): o nome de uma federação é bem mais longo que "Aura Karatê".
    fontSize: 16,
    color: KarateColors.ink,
    letterSpacing: 0.3,
  } as TextStyle,

  // ── Bottom tabs ──────────────────────────────────
  bottomBar: {
    flexDirection: "row",
    borderTopWidth: 1,
    borderTopColor: KarateColors.border,
    backgroundColor: KarateColors.bg,
    paddingBottom: Platform.OS === "ios" ? 16 : 6,
  } as ViewStyle,
  tabItem: {
    flex: 1,
    alignItems: "center",
    paddingTop: 8,
    gap: 2,
  } as ViewStyle,
  tabLabel:       { fontSize: 10, color: KarateColors.ink4, fontWeight: "600" } as TextStyle,
  tabLabelActive: { color: KarateColors.primary, fontWeight: "700" } as TextStyle,
});
