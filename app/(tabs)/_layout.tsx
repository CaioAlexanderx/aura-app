import { useState, useEffect, useMemo } from "react";
import { View, Text, StyleSheet, Pressable, ScrollView, Platform, Image } from "react-native";
import { Slot, usePathname, useRouter } from "expo-router";
// 05/10/2026: tour dos primeiros passos (spotlight no botao da tela alvo).
import { PendingTourHost } from "@/components/onboarding/PendingTourHost";
// 27/11/2026: anúncio do WhatsApp no Painel (alvo nav.whatsapp), atrás da trava da tela nova.
import { GuiaAnuncio, seloNovoWhatsapp } from "@/components/whatsapp/guias/GuiaAnuncio";
import { useWaGuias } from "@/stores/waGuias";
import { Colors, useColors, useThemeStore } from "@/constants/colors";
import { Fonts, GOOGLE_FONTS_CSS, cssDeExcecaoDeFonte } from "@/constants/fonts";
import { useAuthStore } from "@/stores/auth";
import { Icon } from "@/components/Icon";
import { PageTransition } from "@/components/PageTransition";
import { ToastContainer } from "@/components/Toast";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { useModules } from "@/hooks/useModules";
import { useVerticalTheme } from "@/hooks/useVerticalTheme";
import { useVisibleModules, MODULE_PLAN_MAP, PLAN_LEVEL } from "@/hooks/useVisibleModules";
import { usePdvSettings } from "@/hooks/usePdvSettings";
import { loteValidadeLigado } from "@/utils/loteValidade";
import { lerKitsEnabled } from "@/utils/kits";
import { painelNaFrente } from "@/utils/painelPerfumaria";
import { useFrenteMecanica } from "@/hooks/useFrenteMecanica";
import { useSidebarLayout, applyLayoutToNav } from "@/hooks/useSidebarLayout";
import { moduloEstaOculto } from "@/constants/modulosOcultos";
import { modulosDoMenu } from "@/utils/whatsappConsolidado";
import { MODULO_WHATSAPP_OFICIAL, empresaSandbox, whatsappOficialLiberadoPara } from "@/utils/whatsappOficialLiberado";
import { personalizadosAtivo } from "@/utils/personalizados";
import { usePersonalizadosLiberado } from "@/hooks/usePersonalizadosLiberado";
import { useLojasComPersonalizados } from "@/hooks/useLojasComPersonalizados";
import { useBlackFridayLiberada } from "@/hooks/useBlackFridayLiberada";
import { SidebarEditor } from "@/components/SidebarEditor";
import { CompanySwitcher } from "@/components/CompanySwitcher"; // M1-06: Multi-CNPJ switcher
import { NotificationBell } from "@/components/NotificationBell";
import { SuporteButton } from "@/components/SuporteButton";
import { tourTarget } from "@/utils/tourTarget";
import { useAbertasNoMenu } from "@/hooks/useParaConferir";

const LOGO_SVG="https://cdn.jsdelivr.net/gh/CaioAlexanderx/aura-app@main/assets/Icon.png";
type NavItem = { r: string; l: string; ic: string; soon?: boolean; plan?: string; mod?: string; staff?: boolean; osToggle?: boolean; oticaToggle?: boolean; matconToggle?: boolean; comandaToggle?: boolean; personalizadosToggle?: boolean; temporada?: boolean; soComPendencia?: boolean; loteToggle?: boolean; kitsToggle?: boolean; perfumariaToggle?: boolean; mecanicaToggle?: boolean };
type NavSection = { s: string; i: NavItem[] };

// ============================================================
// Selo de plano na sidebar — 29/08/2026 (QA de coerencia).
//
// O selo era renderizado a partir de um campo estatico `plan` escrito a
// mao em cada item do NAV, e aparecia SEMPRE que o campo existia. Duas
// consequencias: (1) uma conta no Expansao — o plano mais alto — via
// "NEG"/"EXP" pendurado em item que ela ja usa, o que le como upsell de
// coisa comprada; (2) o campo estava velho: /clientes e /folha ainda
// diziam "negocio" apesar de MODULE_PLAN_MAP te-los movido pro Essencial
// (11 e 12/05/2026). Duas fontes de verdade, e a errada era a que
// aparecia na tela.
//
// Agora o selo sai de MODULE_PLAN_MAP + PLAN_LEVEL — a MESMA fonte que
// decide visibilidade em useVisibleModules — e so aparece quando o
// modulo esta de fato acima do plano da empresa. Na pratica isso
// significa: item liberado por `module_overrides` (acesso avulso
// concedido a uma conta abaixo do plano exigido). Nos outros casos o
// item so chega ate aqui se ja estiver liberado, entao nao ha selo.
// ============================================================
const PLAN_LABEL: Record<string, string> = { negocio: "Negócio", expansao: "Expansão" };

function planoExigidoSeBloqueado(mod: string | undefined, planoAtual: string): string | null {
  if (!mod) return null;
  const exigido = MODULE_PLAN_MAP[mod];
  if (!exigido) return null;
  const nivelAtual = PLAN_LEVEL[planoAtual] ?? 0;
  const nivelExigido = PLAN_LEVEL[exigido] ?? 0;
  if (nivelAtual >= nivelExigido) return null;
  return exigido;
}

// Labels e icones das verticais. Usados pra renderizar a seção "Meu Segmento"
// dinamicamente quando company.vertical_active esta setado. Sem isso, a tela
// /vertical existe mas fica orfa — sem link no menu = usuario nao vai ver.
// Icones: ver components/Icon.tsx (tooth/scissors/utensils/sparkles/paw/dumbbell).
//
// EXCECAO odonto: ver buildRawNav abaixo. Odonto tem porta dedicada e NAO
// aparece nessa secao.
const VERTICAL_NAV: Record<string, { label: string; icon: string }> = {
  odonto:   { label: "Odontologia",    icon: "tooth" },
  barber:   { label: "Barber / Salão", icon: "scissors" },
  food:     { label: "Food Service",   icon: "utensils" },
  estetica: { label: "Estética",       icon: "sparkles" },
  pet:      { label: "Pet Shop",       icon: "paw" },
  academia: { label: "Academia",       icon: "dumbbell" },
};

const NAV: NavSection[] = [
  // 13/10/2026 — "Black Friday" logo abaixo de Painel: pagina da temporada de
  // fim de ano (o que vai faltar, assento, vale-troca). Chave PROPRIA
  // "black_friday" (regra 3, ja em MODULE_PLAN_MAP/PERM_TO_MODULES). `temporada`
  // esconde o item fora do periodo (constants/blackFriday.ts), como os toggles
  // escondem OS/Otica/Matcon — filtrado em buildRawNav.
  // 18/12/2026 (Perfumaria, fase 6): "Painel da perfumaria" logo abaixo de
  // Painel (depois da Black Friday, que so aparece na temporada) — marcas,
  // margem, mais vendidos, parados, validade/testers e kits.
  // Chave PROPRIA "painel_perfumaria" (regra 3: MODULE_PLAN_MAP como Negocio e
  // PERM_TO_MODULES junto do painel). `perfumariaToggle`: so na frente
  // perfumaria ou com o override true da equipe (utils/painelPerfumaria).
  { s: "Principal", i: [{ r: "/", l: "Painel", ic: "dashboard", mod: "painel" },{ r: "/black-friday", l: "Black Friday", ic: "tag", mod: "black_friday", temporada: true },{ r: "/painel-perfumaria", l: "Painel da perfumaria", ic: "bar_chart", mod: "painel_perfumaria", perfumariaToggle: true },{ r: "/financeiro", l: "Financeiro", ic: "wallet", mod: "financeiro" },{ r: "/nfe", l: "NF-e", ic: "file_text", mod: "nfe" }]},
  // 26/11/2026 (Caio): a secao "Contabil" (Contabilidade + Seu Analista) saiu
  // da sidebar. As rotas /contabilidade e /suporte seguem existindo; o Suporte
  // virou o botao SuporteButton ao lado do sino (mod "suporte").
  // /vendas (15/05/2026) — modulo proprio "vendas"; nao herda mais do pdv.
  // Permite controlar visibilidade separadamente do Caixa (ex: Kaila/Vitoria).
  // /crediario (14/05/2026) — dashboard inadimplencia + regua de cobranca.
  // Modulo proprio "crediario" (negocio+); nao herda mais do pdv.
  // /cupons (24/08/2026 — F6): a rota ja existia mas nada linkava pra ela; a
  // unica porta de entrada era uma aba dentro do Financeiro, que reimplementava
  // o mesmo CRUD. Cupom e ferramenta de venda (aplicada no Caixa), nao dado
  // financeiro — entra aqui. 14/09/2026: ganhou modulo proprio "cupons" (antes
  // usava mod "pdv"), com a mesma visibilidade que tinha.
  // 29/08/2026: o campo estatico `plan` saiu dos itens. Ele duplicava (e
  // contradizia) MODULE_PLAN_MAP e era o que fazia o selo aparecer pra quem
  // ja tinha o modulo liberado. O plano exigido agora vem de `mod`.
  // 11/11/2026 (p-108): a conferencia de estoque tem chave PROPRIA
  // "conferencia_estoque" (regra 3: MODULE_PLAN_MAP e PERM_TO_MODULES).
  // 12/11/2026 (Caio): saiu do menu lateral; a entrada e o botao
  // "Conferir estoque" da tela de Estoque.
  // 16/12/2026 (ap-34): "Para conferir" (pendencias das vendas feitas sem
  // internet no app para PC), logo abaixo de Vendas. Chave PROPRIA
  // "para_conferir" (regra 3, em MODULE_PLAN_MAP e PERM_TO_MODULES).
  // `soComPendencia`: o item so aparece com algo aberto (ou com a tela
  // aberta), com o numero ao lado; loja que nao vende offline nao ganha item
  // vazio. Filtrado em buildRawNav.
  // 16/12/2026 (Adegas e Bares, fase 1): "Salao" logo abaixo do Caixa — mesas,
  // a conta da mesa e a rodada do garcom. Chave PROPRIA "salao" (regra 3, em
  // MODULE_PLAN_MAP como Negocio e em PERM_TO_MODULES junto do pdv).
  // `comandaToggle`: so com pdv_settings.comanda_enabled (filtrado em
  // buildRawNav), como a OS com os_enabled.
  // 17/12/2026 (fase 2): "Bar e cozinha" logo abaixo do Salao — a tela de
  // preparo para TV/tablet. Chave PROPRIA "bar_cozinha" (Negocio, permissao
  // do Caixa), tambem so com as comandas ligadas.
  // 16/12/2026 (fase 3): "Noites" logo abaixo do Bar e cozinha, chave PROPRIA
  // "noites", tambem so com as comandas ligadas.
  // 18/12/2026 (perfumaria, fase 1): "Validades" depois de Fornecedores (que
  // fica colado no Estoque, matconNav.test) — lotes
  // vencidos e a vencer, com "Tirar do estoque". Chave PROPRIA "validades"
  // (regra 3, em MODULE_PLAN_MAP com o plano do Estoque e em PERM_TO_MODULES
  // junto do estoque). `loteToggle`: so com o controle de lote e validade
  // ligado (pdv_settings.lote_validade; ausente = so na frente perfumaria),
  // filtrado em buildRawNav. No consolidado (sem loja aberta) o item some,
  // como os outros que dependem do pdv_settings da loja (Comandas); a rota
  // aberta pelo endereco pede a loja (RequireCompanyScope).
  // 18/12/2026 (Perfumaria, fase 2): "Kits" depois de Estoque e Fornecedores (que
  // fica colado no Estoque), chave PROPRIA "kits", so com "Vender kits" ligado (`kitsToggle`).
  { s: "Vendas", i: [{ r: "/pdv", l: "Caixa", ic: "cart", mod: "pdv" },{ r: "/salao", l: "Salão", ic: "grid", mod: "salao", comandaToggle: true },{ r: "/bar-cozinha", l: "Bar e cozinha", ic: "utensils", mod: "bar_cozinha", comandaToggle: true },{ r: "/noites", l: "Noites", ic: "moon", mod: "noites", comandaToggle: true },{ r: "/vendas", l: "Vendas", ic: "receipt", mod: "vendas" },{ r: "/para-conferir", l: "Para conferir", ic: "clipboard", mod: "para_conferir", soComPendencia: true },{ r: "/cupons", l: "Cupons", ic: "tag", mod: "cupons" },{ r: "/crediario", l: "Crediário", ic: "percent", mod: "crediario" },{ r: "/os", l: "Ordem de Serviço", ic: "tool", mod: "os", osToggle: true },{ r: "/veiculos", l: "Veículos", ic: "car", mod: "veiculos", mecanicaToggle: true },{ r: "/estoque", l: "Estoque", ic: "package", mod: "estoque" },{ r: "/fornecedores", l: "Fornecedores", ic: "truck", mod: "fornecedores" },{ r: "/validades", l: "Validades", ic: "calendar", mod: "validades", loteToggle: true },{ r: "/kits", l: "Kits", ic: "layers", mod: "kits", kitsToggle: true }]},
  // 16/11/2026 (p-128) — Personalizados: a frente Studio dentro do shell
  // Negocio (decisao do Caio de 16/11: deixam de nascer empresas no /studio).
  // Desenho: mockup p-131 aprovado (secao logo depois de Vendas, com
  // Orcamentos 3D, Producao e Insumos, nessa ordem). Mesmo modelo da Otica e
  // do Matcon: sem shell proprio, cada item com `mod` PROPRIO (regra 3), em
  // MODULE_PLAN_MAP (Negocio: no Essencial os itens somem, sem cadeado) e em
  // PERM_TO_MODULES sob personalizados.access. O opt-in e
  // `personalizadosToggle`, filtrado em buildRawNav: a secao so existe para
  // empresa com pdv_settings.studio_enabled E sem vertical_active
  // (utils/personalizados.ts). Quem tem vertical_active='studio' continua no
  // shell /studio e nao ve nada disto. Item cuja tela ainda nao nasceu no
  // shell Negocio fica em constants/modulosOcultos.ts ate nascer. "Orcamentos
  // 3D" porque "Orcamentos" ja e do Matcon.
  { s: "Personalizados", i: [{ r: "/personalizados/orcamentos", l: "Orçamentos 3D", ic: "clipboard", mod: "personalizados.orcamentos", personalizadosToggle: true },{ r: "/personalizados/producao", l: "Produção", ic: "layers", mod: "personalizados.producao", personalizadosToggle: true },{ r: "/personalizados/insumos", l: "Insumos", ic: "package", mod: "personalizados.insumos", personalizadosToggle: true }]},
  // ============================================================
  // 16/09/2026 — "Clientes e WhatsApp" sobe para a quarta posição.
  //
  // O grupo era o penúltimo, depois de Ótica e Equipe, e num 1080p só
  // cabiam ~9 dos 17 itens sem rolar: quem entrava nunca via que existe
  // WhatsApp, e muito menos a Reativação. Duas das telas mais caras de
  // construir eram, na prática, invisíveis — uma delas (/clientes/reativacao)
  // estava órfã: nenhum item do NAV apontava para ela desde a Fase 7.
  //
  // A ordem interna é a da jornada: o cliente existe (Clientes), você fala
  // com ele (WhatsApp), ele se serve sozinho (Canal Digital).
  // 26/11/2026 (Caio): a Reativação saiu da sidebar e do "Mais" do celular;
  // a rota /clientes/reativacao e a chave "clientes.reativacao" continuam
  // (a tela é aberta pelos cartões de Clientes e do Painel).
  //
  // Cada item com `mod` PRÓPRIO (regra 3 do CLAUDE.md): "whatsapp" já tinha
  // plano em MODULE_PLAN_MAP e ganhou permissão em PERM_TO_MODULES;
  // "clientes.reativacao" é chave nova nos dois mapas. Nenhum deles herda o
  // "clientes", que é Essencial — disparo de mensagem é Negócio+.
  // ============================================================
  { s: "Clientes e WhatsApp", i: [{ r: "/clientes", l: "Clientes", ic: "users", mod: "clientes" },{ r: "/whatsapp", l: "WhatsApp", ic: "message", mod: "whatsapp" },{ r: "/canal", l: "Canal Digital", ic: "globe", mod: "canal" }]},
  // 15/09/2026 — semi-vertical Ótica: dois itens com chave própria, ligados
  // pelo toggle pdv_settings.otica_enabled (como a OS). Sem shell dedicado.
  { s: "Ótica", i: [{ r: "/otica", l: "Laboratório", ic: "glasses", mod: "otica.laboratorio", oticaToggle: true },{ r: "/otica/receitas", l: "Receitas", ic: "eye", mod: "otica.receitas", oticaToggle: true }]},
  // 22/09/2026 (M1/M3) — semi-vertical Matcon: a secao "Matcon" nasce com as
  // duas esteiras de M1 (docs/matcon-faseamento-po-ux.md §3). Mesmo desenho
  // da Otica: opt-in por pdv_settings.matcon_enabled (`matconToggle`, filtrado
  // em buildRawNav), sem shell nem paleta propria. Cada item com `mod`
  // PROPRIO (regra 3 do CLAUDE.md), ja cadastrado em MODULE_PLAN_MAP e em
  // PERM_TO_MODULES sob a umbrella matcon.access. "Profissionais Parceiros" (M3,
  // ranking dos parceiros; rota /matcon/profissionais, rotulo trocado em
  // 22/09/2026 porque "Profissionais" nao dizia nada pro dono da loja)
  // entra depois de Entregas — o gate
  // fino de matcon_club_enabled fica dentro da propria tela, nao aqui:
  // o item so some com matconToggle (Matcon desligado), nunca so porque o
  // matcon_club_enabled esta desligado. No celular estes itens caem no menu "Mais", como
  // a Otica: MORE_PRIORIDADE nao muda (§4 do faseamento).
  // 25/09/2026 — "Compras" saiu daqui: virou parte de /fornecedores (secao
  // Vendas, depois do Estoque, para todo varejo; com o Matcon ligado a tela
  // mostra a reposicao e os pedidos de compra de cada fornecedor).
  // Historico — 22/09/2026 (M4): "Compras" entrava depois de Profissionais Parceiros: e a unica
  // tela nova de M4 (lote e devolucao de sobra entram em telas que ja
  // existem, docs/CONTRACT_MATCON.md §M4). Mesmo desenho: mod PROPRIO
  // (matcon.compras, ja em MODULE_PLAN_MAP/PERM_TO_MODULES) e matconToggle.
  { s: "Matcon", i: [{ r: "/matcon/orcamentos", l: "Orçamentos", ic: "clipboard", mod: "matcon.orcamentos", matconToggle: true },{ r: "/matcon/entregas", l: "Entregas", ic: "truck", mod: "matcon.entregas", matconToggle: true },{ r: "/matcon/profissionais", l: "Profissionais Parceiros", ic: "building", mod: "matcon.profissionais", matconToggle: true }]},
  { s: "Equipe", i: [{ r: "/folha", l: "Folha", ic: "payroll", mod: "folha" },{ r: "/agendamento", l: "Agenda", ic: "calendar", mod: "agendamento" }]},
  { s: "Crescimento", i: [{ r: "/agentes", l: "Agentes", ic: "brain", mod: "agentes" }]},
  { s: "Admin", i: [{ r: "/gestao-aura", l: "Gestão Aura", ic: "shield", staff: true }]},
];

// Rotas hasteadas pro topo do menu "Mais" no mobile, nesta ordem. Ver
// comentario em MBar.filteredMore.
// 16/11/2026 (p-128) — a Producao dos Personalizados vem primeiro: e a tela
// que a loja de personalizados abre o dia inteiro no celular. O hasteamento
// respeita o filteredNav, entao quem nao tem a frente nao ve diferenca.
const MORE_PRIORIDADE = ["/personalizados/producao", "/clientes", "/whatsapp"];


function useWebFonts() {
  useEffect(() => {
    if (Platform.OS !== "web") return;
    // O AuthStage também pode criar `aura-fonts` antes do painel montar.
    // A presença do link evita duplicá-lo, mas NÃO deve pular os CSS do painel.
    if (!document.getElementById("aura-fonts")) {
      const p1 = document.createElement("link"); p1.rel = "preconnect"; p1.href = "https://fonts.googleapis.com"; document.head.appendChild(p1);
      const p2 = document.createElement("link"); p2.rel = "preconnect"; p2.href = "https://fonts.gstatic.com"; p2.crossOrigin = ""; document.head.appendChild(p2);
      const lk = document.createElement("link"); lk.id = "aura-fonts"; lk.rel = "stylesheet"; lk.href = GOOGLE_FONTS_CSS; document.head.appendChild(lk);
    }
    if (!document.getElementById("aura-font-override")) {
      const st = document.createElement("style"); st.id = "aura-font-override";
    // ============================================================
    // A regra de fonte do painel — SEM !important.
    //
    // O trabalho dela e um so: vencer as fontes de sistema que o
    // react-native-web espalha em classe atomica. Ela fazia isso com
    // `!important` num seletor universal, e o efeito colateral era que
    // NENHUM componente conseguia escolher outra fonte. Varredura de
    // 25/08: 14 chamadas de Fonts.heading/Fonts.mono dentro do alcance do
    // painel, TODAS mortas — os numeros monoespacados do estoque, o titulo
    // serifado de 64px, o nome da loja na sidebar. Nada quebrava e nada
    // avisava: o texto so saia na fonte errada.
    //
    // A troca e de arma, nao de objetivo. `html body [class]` tem
    // especificidade (0,1,2) e vence a classe atomica do RNW (0,1,0) sem
    // precisar de `!important` — e, por nao ser !important, PERDE para
    // estilo inline, que e exatamente como um componente diz "aqui eu
    // quero outra fonte".
    //
    // Medido nos dois sentidos antes de escrever isto (ver
    // __tests__/regraDeFonteDoPainel.test.ts, que carrega este mesmo CSS
    // e mede com jsdom): a classe atomica continua perdendo pra regra, e
    // as 14 chamadas voltam a ser respeitadas.
    // ============================================================
    st.textContent =
        "html body [class], html body [class]::before, html body [class]::after { font-family: " + Fonts.body + "; }\n"
      + "html body [dir] { font-family: " + Fonts.body + "; }\n"
      // As excecoes continuam com !important: elas precisam vencer tambem
      // o estilo inline que o proprio componente possa ter deixado pra tras.
      + cssDeExcecaoDeFonte() + "\n"
      + "@keyframes auraShimmer { 0% { background-position: 200% 0; } 100% { background-position: -200% 0; } }";
      document.head.appendChild(st);
    }
    document.documentElement.lang = "pt-BR";
    if (!document.getElementById("aura-favicon")) { const fav = document.createElement("link"); fav.id = "aura-favicon"; fav.rel = "icon"; fav.type = "image/png"; fav.href = "https://cdn.jsdelivr.net/gh/CaioAlexanderx/aura-app@main/assets/Icon.png"; document.head.appendChild(fav); }
    if (!document.getElementById("aura-wow-css")) { const wc = document.createElement("style"); wc.id = "aura-wow-css"; wc.textContent = "* { font-variant-numeric: tabular-nums; } a, button, [role=button] { cursor: pointer !important; } ::selection { background: rgba(124,58,237,0.3); color: inherit; } ::-webkit-scrollbar { width: 6px; } ::-webkit-scrollbar-track { background: transparent; } ::-webkit-scrollbar-thumb { background: rgba(124,58,237,0.25); border-radius: 3px; } ::-webkit-scrollbar-thumb:hover { background: rgba(124,58,237,0.4); } @keyframes auraStagger { from { opacity: 0; transform: translateY(12px); } to { opacity: 1; transform: translateY(0); } } .skip-nav { position: absolute; left: -9999px; top: 4px; z-index: 9999; background: #7c3aed; color: #fff; padding: 8px 16px; border-radius: 8px; font-size: 14px; font-weight: 600; text-decoration: none; } .skip-nav:focus { left: 8px; } @keyframes auraBounce { 0% { transform: scale(1); } 40% { transform: scale(1.12); } 70% { transform: scale(0.95); } 100% { transform: scale(1); } }"; document.head.appendChild(wc); }
    // ============================================================
    // Sidebar Premium v2 — animations & hover styles (08/05/2026)
    // Aurora drift, brand spin/halo, plan pulse, ws shimmer + nav
    // hover transforms. Lives outside React render to play well with
    // CSS keyframes and to avoid re-injecting on each Sidebar mount.
    // ============================================================
    if (!document.getElementById("aura-sb-premium-css")) {
      const sb = document.createElement("style"); sb.id = "aura-sb-premium-css";
      sb.textContent = `
@keyframes auraDrift { 0% { transform: translate(0, 0) scale(1); } 50% { transform: translate(-4%, 2%) scale(1.05); } 100% { transform: translate(3%, -2%) scale(1.02); } }
@keyframes brandSpin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
@keyframes brandHalo { 0%, 100% { opacity: 0.55; transform: scale(0.95); } 50% { opacity: 1; transform: scale(1.1); } }
@keyframes auraPlanPulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.5; } }
@keyframes auraWsShimmer { 0% { background-position: 200% 0; } 50% { background-position: -100% 0; } 100% { background-position: -100% 0; } }
.aura-sb-aurora { position: absolute; inset: -10% -20% -10% -20%; z-index: 0; pointer-events: none; animation: auraDrift 18s cubic-bezier(0.4, 0, 0.2, 1) infinite alternate; filter: blur(2px); }
.aura-sb-aurora-dark { background: radial-gradient(ellipse 380px 220px at 30% 8%, rgba(167,139,250,0.32) 0%, transparent 65%), radial-gradient(ellipse 260px 180px at 80% 26%, rgba(91,140,255,0.22) 0%, transparent 65%), radial-gradient(ellipse 320px 200px at 20% 78%, rgba(124,58,237,0.20) 0%, transparent 65%), radial-gradient(ellipse 200px 150px at 90% 92%, rgba(167,139,250,0.18) 0%, transparent 65%); }
.aura-sb-aurora-light { background: radial-gradient(ellipse 380px 220px at 30% 8%, rgba(124,58,237,0.32) 0%, transparent 65%), radial-gradient(ellipse 260px 180px at 80% 26%, rgba(167,139,250,0.40) 0%, transparent 65%), radial-gradient(ellipse 320px 200px at 20% 78%, rgba(139,92,246,0.32) 0%, transparent 65%), radial-gradient(ellipse 200px 150px at 90% 92%, rgba(196,181,253,0.45) 0%, transparent 65%); opacity: 0.85; }
.aura-sb-seam { position: absolute; top: 0; bottom: 0; right: 0; width: 1px; background: linear-gradient(180deg, transparent 0%, rgba(167,139,250,0.4) 30%, rgba(124,58,237,0.5) 50%, rgba(91,140,255,0.3) 70%, transparent 100%); z-index: 1; opacity: 0.7; pointer-events: none; }
.aura-brand-glyph { position: relative; width: 40px; height: 40px; flex-shrink: 0; display: flex; align-items: center; justify-content: center; }
.aura-brand-glyph::before { content: ""; position: absolute; inset: -6px; border-radius: 50%; background: radial-gradient(circle, rgba(167,139,250,0.45) 0%, transparent 65%); animation: brandHalo 3.4s ease-in-out infinite; z-index: 1; }
.aura-brand-glyph img { width: 40px; height: 40px; position: relative; z-index: 2; border-radius: 50%; animation: brandSpin 80s linear infinite; filter: drop-shadow(0 0 16px rgba(124,58,237,0.55)); }
.aura-ws-shimmer::before { content: ""; position: absolute; inset: 0; background: linear-gradient(115deg, transparent 30%, rgba(255,255,255,0.12) 48%, rgba(255,255,255,0.18) 50%, rgba(255,255,255,0.12) 52%, transparent 70%); background-size: 250% 100%; background-position: 200% 0; animation: auraWsShimmer 5.5s cubic-bezier(0.4, 0, 0.2, 1) infinite; pointer-events: none; border-radius: inherit; }
.aura-ws-shimmer.aura-ws-shimmer-light::before { background: linear-gradient(115deg, transparent 30%, rgba(255,255,255,0.5) 48%, rgba(255,255,255,0.85) 50%, rgba(255,255,255,0.5) 52%, transparent 70%); background-size: 250% 100%; }
.aura-plan-dot { width: 5px; height: 5px; border-radius: 50%; background: #34d399; box-shadow: 0 0 8px rgba(52,211,153,0.8); animation: auraPlanPulse 2.4s ease-in-out infinite; }
.aura-nav-item { transition: all 0.22s cubic-bezier(0.4, 0, 0.2, 1); position: relative; overflow: hidden; }
.aura-nav-item:hover { transform: translateX(2px); }
.aura-nav-item .aura-nav-tile { transition: all 0.22s cubic-bezier(0.4, 0, 0.2, 1); }
.aura-nav-item:not(.is-active):hover .aura-nav-tile { background: rgba(124,58,237,0.10) !important; color: var(--aura-sb-violet3, #a78bfa) !important; border-color: rgba(120,100,240,0.30) !important; }
.aura-nav-item:not(.is-active):hover { background: rgba(124,58,237,0.06); color: var(--aura-sb-ink, #f0edff) !important; }
.aura-fa-row { transition: all 0.18s cubic-bezier(0.4, 0, 0.2, 1); }
.aura-fa-row:hover { background: rgba(124,58,237,0.10); }
.aura-fa-row .aura-fa-chev { opacity: 0; transition: opacity 0.18s cubic-bezier(0.4, 0, 0.2, 1); }
.aura-fa-row:hover .aura-fa-chev { opacity: 0.6; }
.aura-fa-row.aura-fa-row-danger:hover { background: rgba(248,113,113,0.10); }
.aura-icon-btn { transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1); }
.aura-icon-btn:hover { background: rgba(124,58,237,0.10); transform: translateY(-1px); }
.aura-ws-card { transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1); }
.aura-ws-card:hover { transform: translateY(-1px); border-color: rgba(124,58,237,0.5) !important; }
`;
      document.head.appendChild(sb);
    }
  }, []);
}

function useScreenWidth() {
  const [width, setWidth] = useState(Platform.OS === "web" ? (typeof window !== "undefined" ? window.innerWidth : 1024) : 375);
  useEffect(() => {
    if (Platform.OS !== "web" || typeof window === "undefined") return;
    const handler = () => setWidth(window.innerWidth);
    window.addEventListener("resize", handler);
    return () => window.removeEventListener("resize", handler);
  }, []);
  return width;
}

function isA(p: string, r: string) {
  if (r === "/") return p === "/" || p === "" || p.endsWith("/index") || p === "/(tabs)";
  return p.includes(r.replace("/", ""));
}

// ============================================================
// Helper: monta o NAV "cru" — filtrado por plano/staff/vertical,
// MAS sem aplicar customizacoes do cliente (layout salvo).
// Usado tanto na renderizacao (depois aplica layout) quanto pra
// passar como baseNav pro SidebarEditor (cliente ve TUDO no editor).
// ============================================================
function buildRawNav(visibleMods: Set<string>, isStaff: boolean, activeVertical: string | null | undefined, osEnabled?: boolean, oticaEnabled?: boolean, matconEnabled?: boolean, blackFridayOn?: boolean, personalizadosOn?: boolean, paraConferirNoMenu?: boolean, comandaEnabled?: boolean, loteValidadeOn?: boolean, kitsEnabled?: boolean, painelPerfumariaOn?: boolean, mecanicaOn?: boolean): NavSection[] {
  const base = NAV.map(section => ({
    ...section,
    i: section.i.filter(item => {
      if (item.staff && !isStaff) return false;
      // 31/08/2026 — Ordem de Servico e opt-in por toggle (pdv_settings.
      // os_enabled), nao por modulo/plano: a loja liga deliberadamente em
      // Configuracoes e so entao o item aparece no menu. Alem do toggle, o
      // item passa pelo modulo proprio "os" (14/09/2026 — antes usava "pdv").
      if (item.osToggle && osEnabled !== true) return false;
      // 15/09/2026 — mesmo desenho para a Otica (pdv_settings.otica_enabled).
      if (item.oticaToggle && oticaEnabled !== true) return false;
      // 22/09/2026 — mesmo desenho para o Matcon (pdv_settings.
      // matcon_enabled). Desde M1 a secao "Matcon" existe no NAV acima com
      // os dois itens marcados `matconToggle: true`: loja sem o toggle nao
      // ve secao nenhuma.
      if (item.matconToggle && matconEnabled !== true) return false;
      // 16/12/2026 — Salao, Bar e cozinha e Noites: so com as comandas ligadas (pdv_settings.comanda_enabled).
      if (item.comandaToggle && comandaEnabled !== true) return false;
      // 18/12/2026 — Validades: so com o controle de lote e validade ligado.
      if (item.loteToggle && loteValidadeOn !== true) return false;
      // 18/12/2026 — Kits: so com "Vender kits" efetivo (utils/kits.lerKitsEnabled).
      if (item.kitsToggle && kitsEnabled !== true) return false;
      // 18/12/2026 — Painel da perfumaria: so na frente perfumaria (ou override true).
      if (item.perfumariaToggle && painelPerfumariaOn !== true) return false;
      // 19/12/2026 — Veículos: só na frente mecanica (utils/frenteMecanica).
      if (item.mecanicaToggle && mecanicaOn !== true) return false;
      // 16/11/2026 (p-128) — Personalizados: studio_enabled ligado E empresa
      // sem vertical_active (a conta decidida em utils/personalizados.ts).
      if (item.personalizadosToggle && personalizadosOn !== true) return false;
      // 13/10/2026 — pagina de temporada: some fora do periodo (de 13/10/2026
      // ate 02/02/2027) e, por enquanto, para quem nao e conta de teste
      // (BLACK_FRIDAY_LIBERADA_PARA_TODOS, constants/blackFriday.ts).
      if (item.temporada && blackFridayOn !== true) return false;
      // 16/12/2026 (ap-34) — Para conferir: so com pendencia aberta (ou na tela).
      if (item.soComPendencia && paraConferirNoMenu !== true) return false;
      // 21/09/2026 — feature que ainda nao esta operante fica fora do
      // menu (constants/modulosOcultos.ts). Filtro de APRESENTACAO: o
      // item segue declarado no NAV e o plano/permissao dele continuam
      // valendo por baixo, entao tirar a chave da lista devolve a
      // visibilidade exatamente como era. Fica aqui, e nao nos dois
      // call sites, porque buildRawNav e o unico ponto por onde passam
      // tanto a Sidebar (web) quanto a MBar (mobile) — e tambem o
      // baseNav do SidebarEditor, que assim nao oferece ao cliente uma
      // tela que o menu nao mostra.
      if (moduloEstaOculto(item.mod)) return false;
      // 18/11/2026 — o WhatsApp oficial (Cloud API da Meta) fica fora do
      // menu até a Meta aprovar o app (utils/whatsappOficialLiberado). O
      // menu não tem o status da conexão à mão; a tela guarda a rota.
      // 26/11/2026 — a equipe Aura (isStaff, o is_staff do usuário) já vê.
      if (item.mod === MODULO_WHATSAPP_OFICIAL && !whatsappOficialLiberadoPara({ is_staff: isStaff }, undefined, empresaSandbox(useAuthStore.getState().company, useAuthStore.getState().consolidatedView))) return false;
      return !item.mod || visibleMods.has(item.mod);
    }),
  })).filter(section => section.i.length > 0);

  // Odonto NAO aparece em "Meu Segmento": tem porta dedicada
  // /dental/(clinic)/hoje (decisao 2026-04-25, ver memory:
  // plano_aura_odonto_portal). Outras verticais continuam aqui.
  if (activeVertical && activeVertical !== "odonto") {
    const meta = VERTICAL_NAV[activeVertical] || { label: "Módulo Vertical", icon: "star" };
    const verticalSection: NavSection = {
      s: "Meu Segmento",
      i: [{ r: "/vertical", l: meta.label, ic: meta.icon }],
    };
    const adminIdx = base.findIndex(s => s.s === "Admin");
    if (adminIdx >= 0) {
      base.splice(adminIdx, 0, verticalSection);
    } else {
      base.push(verticalSection);
    }
  }
  return base;
}

// ============================================================
// Brand Glyph — logo girando devagar com halo pulsante. Esconde
// o wordmark no modo collapsed.
// ============================================================
function BrandGlyph({ collapsed }: { collapsed: boolean }) {
  const C = useColors();
  if (Platform.OS !== "web") {
    // Native fallback (não usado de fato porque Sidebar só renderiza no web)
    return (
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <Image source={{ uri: LOGO_SVG }} style={{ width: 36, height: 36 }} resizeMode="contain" />
        {!collapsed && <Text style={{ fontSize: 22, fontWeight: "800", color: C.ink, letterSpacing: -0.5 }}>Aura<Text style={{ color: "#7c3aed" }}>.</Text></Text>}
      </View>
    );
  }
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12 } as any}>
      <div className="aura-brand-glyph">
        <img src={LOGO_SVG} alt="Aura" />
      </div>
      {!collapsed && (
        <span style={{ fontFamily: Fonts.heading, fontSize: 26, fontWeight: 400, letterSpacing: "-0.6px", color: C.ink, lineHeight: 1 } as any}>
          Aura<span style={{ color: "#7c3aed" } as any}>.</span>
        </span>
      )}
    </div>
  );
}

// ============================================================
// NavItem (web) — item da sidebar no novo design. Tile + texto +
// selo de plano. Active state com gradient + tile colorido.
// Hover/transitions tratados via CSS classes (aura-nav-item).
//
// `pl` = plano EXIGIDO pelo modulo quando ele esta acima do plano da
// empresa (null quando liberado). Ver planoExigidoSeBloqueado.
// ============================================================
function NavItemRow({ l, ic, a, onP, soon, C, collapsed, pl, isDark, tour, badge }: { l: string; ic: string; a: boolean; onP: () => void; soon?: boolean; C: ReturnType<typeof useColors>; collapsed: boolean; pl?: string | null; isDark: boolean; tour?: string; badge?: string }) {
  if (Platform.OS !== "web") {
    // Native fallback
    return (
      <Pressable onPress={soon ? undefined : onP}
        style={[{ flexDirection: "row", alignItems: "center", gap: collapsed ? 0 : 11, paddingVertical: 4, paddingHorizontal: collapsed ? 0 : 10, borderRadius: 11, marginBottom: 1, justifyContent: collapsed ? "center" : "flex-start" }, a && { backgroundColor: C.violetD }, soon && { opacity: 0.5 }]}>
        <View style={[{ width: 32, height: 32, borderRadius: 9, backgroundColor: C.bg3, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: C.border }, a && { backgroundColor: C.violet, borderColor: C.violet2 }]}>
          <Icon name={ic as any} size={16} color={a ? "#fff" : soon ? C.ink3 + "66" : C.ink3} />
        </View>
        {!collapsed && <Text style={[{ fontSize: 13.5, color: C.ink3, fontWeight: "500", flex: 1 }, a && { color: C.ink, fontWeight: "600" }]}>{l}</Text>}
      </Pressable>
    );
  }

  const activeBg = a
    ? (isDark ? "linear-gradient(90deg, rgba(124,58,237,0.20) 0%, rgba(124,58,237,0.04) 90%)" : "linear-gradient(90deg, rgba(124,58,237,0.12) 0%, rgba(124,58,237,0.02) 90%)")
    : "transparent";
  const tileBg = a ? "linear-gradient(135deg, " + C.violet2 + " 0%, " + C.violet + " 100%)" : C.bg3;
  const tileColor = a ? "#fff" : (soon ? C.ink3 + "66" : C.ink3);
  const tileBorder = a ? "rgba(167,139,250,0.4)" : C.border;
  const planBg = pl === "expansao" ? "rgba(52,211,153,0.12)" : "rgba(167,139,250,0.14)";
  const planFg = pl === "expansao" ? C.green : C.violet3;
  const planBorder = pl === "expansao" ? "rgba(52,211,153,0.24)" : "rgba(167,139,250,0.22)";

  // Tooltip do item: quando ha bloqueio, o `title` explica o selo — a
  // sidebar nao tem largura pra escrever "Disponível no plano Negócio"
  // inteiro ao lado do rotulo.
  const planoLabel = pl ? (PLAN_LABEL[pl] || pl) : null;
  const tituloItem = planoLabel ? l + " — disponível no plano " + planoLabel : l;

  return (
    <a
      onClick={(e: any) => { e.preventDefault(); if (!soon) onP(); }}
      title={tituloItem}
      {...(tour ? { "data-tour": tour } : {})}
      className={"aura-nav-item" + (a ? " is-active" : "")}
      style={{
        display: "flex",
        alignItems: "center",
        gap: collapsed ? 0 : 11,
        // 16/09/2026 — 8px → 4px. A linha passa de 49px (8+32+8+1 de margem)
        // para 41px sem tocar em tipografia nem no tile de 32: o alvo de
        // clique continua 40px, o mínimo confortável. São 8px por item, 136px
        // recuperados num menu de 17 itens — a diferença entre o grupo
        // Clientes e WhatsApp nascer dentro ou fora da primeira tela.
        padding: collapsed ? "4px 0" : "4px 10px",
        borderRadius: 11,
        marginBottom: 1,
        cursor: soon ? "not-allowed" : "pointer",
        textDecoration: "none",
        color: a ? C.ink : C.ink3,
        background: activeBg,
        opacity: soon ? 0.5 : 1,
        justifyContent: collapsed ? "center" : "flex-start",
      } as any}
    >
      <div className="aura-nav-tile" style={{
        width: 32,
        height: 32,
        borderRadius: 9,
        background: tileBg,
        border: "1px solid " + tileBorder,
        color: tileColor,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
        boxShadow: a ? "0 4px 12px rgba(124,58,237,0.45), inset 0 1px 0 rgba(255,255,255,0.2)" : "none",
      } as any}>
        <Icon name={ic as any} size={16} color={tileColor} />
      </div>
      {!collapsed && (
        <span style={{
          flex: 1,
          fontSize: 13.5,
          fontWeight: a ? 600 : 500,
          letterSpacing: "-0.1px",
          color: a ? C.ink : "inherit",
        } as any}>{l}</span>
      )}
      {!collapsed && !!badge && (
        // pílula "novo" do artboard GuiaAnuncio (item WhatsApp, atrás da trava da tela nova: o próprio item só aparece para quem passa por ela)
        <span data-testid="nav-badge-novo" style={{ marginLeft: "auto", fontSize: 11, fontWeight: 700, padding: "2px 8px", borderRadius: 999, background: "rgba(167,139,250,.3)", color: C.ink, whiteSpace: "nowrap", flexShrink: 0 } as any}>{badge}</span>
      )}
      {!collapsed && soon && (
        <span style={{ background: C.bg4, borderRadius: 4, padding: "1px 5px", fontSize: 8, color: C.ink3, fontWeight: 600, letterSpacing: "0.3px" } as any}>Em breve</span>
      )}
      {!collapsed && planoLabel && (
        <span
          title={"Disponível no plano " + planoLabel}
          style={{
            fontSize: 9,
            fontWeight: 700,
            letterSpacing: "0.3px",
            padding: "2px 6px",
            borderRadius: 4,
            background: planBg,
            color: planFg,
            border: "1px solid " + planBorder,
            whiteSpace: "nowrap",
            flexShrink: 0,
          } as any}
        >{planoLabel}</span>
      )}
    </a>
  );
}

// ============================================================
// FooterRow — botões do rodapé (Personalizar / Tema /
// Configurações / Sair). No collapsed vira só ícone centralizado.
// ============================================================
function FooterRow({ icon, label, onPress, danger, collapsed, C }: { icon: string; label: string; onPress: () => void; danger?: boolean; collapsed: boolean; C: ReturnType<typeof useColors> }) {
  if (Platform.OS !== "web") {
    return (
      <Pressable onPress={onPress} style={{ flexDirection: "row", alignItems: "center", gap: 11, paddingVertical: 6, paddingHorizontal: 6, borderRadius: 8 }}>
        <Icon name={icon as any} size={16} color={danger ? C.red : C.ink3} />
        {!collapsed && <Text style={{ fontSize: 12.5, color: danger ? C.red : C.ink3, fontWeight: "500" }}>{label}</Text>}
      </Pressable>
    );
  }
  if (collapsed) {
    return (
      <button
        onClick={onPress}
        title={label}
        className="aura-icon-btn"
        style={{
          alignSelf: "center",
          width: 32,
          height: 32,
          borderRadius: 10,
          border: "1px solid " + C.border,
          background: C.bg3,
          color: danger ? C.red : C.ink3,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          cursor: "pointer",
          marginBottom: 4,
        } as any}
      >
        <Icon name={icon as any} size={14} color={danger ? C.red : C.ink3} />
      </button>
    );
  }
  return (
    <button
      onClick={onPress}
      className={"aura-fa-row" + (danger ? " aura-fa-row-danger" : "")}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 11,
        padding: "6px 6px",
        border: "none",
        background: "transparent",
        color: danger ? C.red : C.ink3,
        fontSize: 12.5,
        fontWeight: 500,
        cursor: "pointer",
        borderRadius: 8,
        textAlign: "left",
        width: "100%",
      } as any}
    >
      <Icon name={icon as any} size={16} color={danger ? C.red : C.ink3} />
      <span style={{ flex: 1 } as any}>{label}</span>
      <svg className="aura-fa-chev" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M9 18l6-6-6-6"/></svg>
    </button>
  );
}

// 29/11/2026 — no consolidado o WhatsApp entra no menu quando ao menos uma loja do grupo o tem
// (a tela pede para escolher a loja). Fora do consolidado, o conjunto é o de sempre.
function useModulosDoMenu(): Set<string> {
  const mods = useVisibleModules();
  const { consolidatedView, availableCompanies } = useAuthStore();
  return useMemo(() => modulosDoMenu(mods, consolidatedView === true, availableCompanies as any), [mods, consolidatedView, availableCompanies]);
}

function Sidebar({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  const C = useColors();
  const { isDark, toggle } = useThemeStore();
  const p = usePathname(), ro = useRouter(), { user: u, company: co, logout, consolidatedView } = useAuthStore();
  const visibleMods = useModulosDoMenu();
  const vistosWa = useWaGuias((s) => s.vistos);
  const { layout } = useSidebarLayout();
  const [editorOpen, setEditorOpen] = useState(false);
  const planoAtual = (co?.plan || "essencial") as string;
  const pl = planoAtual === "negocio" ? "Negócio" : planoAtual === "expansao" ? "Expansão" : "Essencial";
  const sw = collapsed ? 64 : 280;
  const isStaff = (u as any)?.is_staff === true;
  // Ordem de Servico no menu so quando o toggle da loja esta ligado.
  const { settings: pdvSettingsNav } = usePdvSettings();
  const osEnabled = pdvSettingsNav.os_enabled === true;
  const oticaEnabled = pdvSettingsNav.otica_enabled === true;
  const matconEnabled = pdvSettingsNav.matcon_enabled === true;
  const comandaEnabledNav = pdvSettingsNav.comanda_enabled === true;
  const loteValidadeNav = loteValidadeLigado(pdvSettingsNav, (co as any)?.segment ?? null);
  const kitsEnabledNav = lerKitsEnabled(pdvSettingsNav, (co as any)?.segment);
  const painelPerfumariaNav = painelNaFrente(co as any);
  const mecanicaNav = useFrenteMecanica();
  const blackFridayOn = useBlackFridayLiberada();
  const activeVertical = (co as any)?.vertical_active as string | null | undefined;
  // p-188: trava geral OU empresa de teste (reage quando o /auth/me chega).
  const personalizadosLiberadoNav = usePersonalizadosLiberado();
  const personalizadosOn = personalizadosAtivo(pdvSettingsNav, activeVertical, personalizadosLiberadoNav);
  // 17/11/2026 (p-187): no consolidado não há loja ativa para ler o
  // interruptor; a seção aparece quando alguma loja do grupo tem a frente
  // (hooks/useLojasComPersonalizados.ts). Com a trava desligada, vazio.
  const lojasComPersonalizados = useLojasComPersonalizados();
  const personalizadosNoMenu = personalizadosOn || lojasComPersonalizados.ligadas.size > 0;

  // rawFilteredNav: NAV cru (so plano/staff/vertical), passado pro editor pra
  // cliente ver TUDO disponivel.
  // 16/12/2026 (ap-34): numero de pendencias abertas das vendas offline.
  const abertasParaConferir = useAbertasNoMenu(visibleMods.has("para_conferir"));
  const paraConferirNoMenu = abertasParaConferir > 0 || isA(p || "", "/para-conferir");
  const rawFilteredNav = useMemo(
    () => buildRawNav(visibleMods, isStaff, activeVertical, osEnabled, oticaEnabled, matconEnabled, blackFridayOn, personalizadosNoMenu, paraConferirNoMenu, comandaEnabledNav, loteValidadeNav, kitsEnabledNav, painelPerfumariaNav, mecanicaNav),
    [visibleMods, isStaff, activeVertical, osEnabled, oticaEnabled, matconEnabled, blackFridayOn, personalizadosNoMenu, paraConferirNoMenu, comandaEnabledNav, loteValidadeNav, kitsEnabledNav, painelPerfumariaNav, mecanicaNav]
  );

  // filteredNav: rawFilteredNav + customizacoes do cliente aplicadas.
  // Se layout for null, retorna o raw inalterado.
  const filteredNav = useMemo(
    () => applyLayoutToNav(rawFilteredNav, layout),
    [rawFilteredNav, layout]
  );

  // ============================================================
  // Native fallback — preserva o sidebar antigo pra mobile native
  // (que de qualquer forma não chama Sidebar; usa MBar). Mantido só
  // por segurança caso TabsLayout mude no futuro.
  // ============================================================
  if (Platform.OS !== "web") {
    return (
      <View style={{ width: sw, height: '100%', backgroundColor: C.bg2, borderRightWidth: 1, borderRightColor: C.border, paddingTop: 16, paddingBottom: 12, paddingHorizontal: 14 }}>
        <Text style={{ color: C.ink }}>Sidebar (native)</Text>
      </View>
    );
  }

  // ============================================================
  // Web — novo design Premium v2 (08/05/2026)
  // ============================================================
  const sbBg = isDark
    ? "linear-gradient(180deg, #0a0c1f 0%, #06081a 100%)"
    : "linear-gradient(180deg, #f5eefe 0%, #ebe0fb 100%)";
  const sbBorder = isDark ? "rgba(124,58,237,0.12)" : "rgba(109,40,217,0.18)";
  const sectionBg = isDark ? "rgba(124,58,237,0.04)" : "rgba(124,58,237,0.06)";
  const sectionBorder = isDark ? "rgba(124,58,237,0.08)" : "rgba(124,58,237,0.14)";
  const labelColor = isDark ? C.violet3 : "#6d28d9";
  const labelBorder = isDark ? "rgba(124,58,237,0.18)" : "rgba(109,40,217,0.22)";

  return (
    <div style={{
      width: sw,
      flexShrink: 0,
      height: "100%",
      display: "flex",
      flexDirection: "column",
      position: "relative",
      overflow: "hidden",
      isolation: "isolate",
      background: sbBg,
      borderRight: "1px solid " + sbBorder,
      transition: "width 0.25s cubic-bezier(0.4, 0, 0.2, 1)",
      ["--aura-sb-ink" as any]: C.ink,
      ["--aura-sb-violet3" as any]: C.violet3,
    } as any}>
      {/* Aurora drift */}
      <div className={"aura-sb-aurora " + (isDark ? "aura-sb-aurora-dark" : "aura-sb-aurora-light")} />
      {/* Right edge seam glow */}
      <div className="aura-sb-seam" />

      {/* Inner content */}
      <div style={{ position: "relative", zIndex: 2, height: "100%", display: "flex", flexDirection: "column", minHeight: 0 } as any}>

        {/* Brand + collapse toggle */}
        <header style={{
          // 16/09/2026 — o menu disputa altura com a marca, o switcher e o
          // rodapé. Estes 8px do topo são os mais baratos da sidebar inteira.
          padding: collapsed ? "16px 8px 10px" : "16px 18px 10px",
          display: "flex",
          alignItems: "center",
          justifyContent: collapsed ? "center" : "space-between",
          flexShrink: 0,
        } as any}>
          <a onClick={(e: any) => { e.preventDefault(); ro.push("/"); }} style={{ cursor: "pointer", textDecoration: "none" } as any}>
            <BrandGlyph collapsed={collapsed} />
          </a>
          {!collapsed && (
            <button
              onClick={onToggle}
              title="Recolher"
              className="aura-icon-btn"
              style={{
                width: 32,
                height: 32,
                borderRadius: 10,
                border: "1px solid " + C.border,
                background: C.bg3,
                color: C.ink3,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                cursor: "pointer",
              } as any}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6"/></svg>
            </button>
          )}
        </header>

        {/* When collapsed, show expand button right below brand */}
        {collapsed && (
          <button
            onClick={onToggle}
            title="Expandir"
            className="aura-icon-btn"
            style={{
              alignSelf: "center",
              width: 32,
              height: 32,
              borderRadius: 10,
              border: "1px solid " + C.border,
              background: C.bg3,
              color: C.ink3,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer",
              marginBottom: 10,
            } as any}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 18l6-6-6-6"/></svg>
          </button>
        )}

        {/* Workspace card (CompanySwitcher) */}
        <div style={{ padding: collapsed ? "0 8px 8px" : "0 18px 10px", flexShrink: 0 } as any}>
          <CompanySwitcher collapsed={collapsed} variant={collapsed ? "sidebar" : "card"} />
        </div>

        {/* Nav (scrollable) */}
        <nav style={{ flex: 1, overflowY: "auto", padding: collapsed ? "0 8px 8px" : "0 14px 8px", minHeight: 0 } as any}>
          {filteredNav.map(s => (
            <div key={s.s} style={{
              // 16/09/2026 — cartão do grupo mais justo: 14→8 de respiro entre
              // grupos e 4/6→2/3 de padding interno. O cartão (fundo + borda +
              // rótulo) custava 45px por grupo antes dos itens; agora custa 29.
              marginBottom: collapsed ? 6 : 8,
              padding: collapsed ? 0 : "2px 6px 3px",
              borderRadius: collapsed ? 0 : 14,
              background: collapsed ? "transparent" : sectionBg,
              border: collapsed ? "none" : "1px solid " + sectionBorder,
            } as any}>
              {!collapsed && (
                <div style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  // Rótulo do grupo: só o espaço em volta encolhe. fontSize 10,
                  // peso 800 e letter-spacing 1.4px seguem intactos.
                  padding: "4px 10px 3px",
                  marginBottom: 2,
                  fontFamily: Fonts.body,
                  fontSize: 10,
                  fontWeight: 800,
                  color: labelColor,
                  letterSpacing: "1.4px",
                  textTransform: "uppercase",
                  borderBottom: "1px solid " + labelBorder,
                } as any}>
                  <span>{s.s}</span>
                  <span style={{ flex: 1, height: 1, background: "linear-gradient(90deg, " + labelBorder + " 0%, transparent 100%)" } as any} />
                </div>
              )}
              {collapsed && <div style={{ height: 1, background: C.border, margin: "8px 4px" } as any} />}
              {s.i.map(i => (
                <NavItemRow key={i.r} l={i.l} ic={i.ic} a={isA(p, i.r)} onP={() => ro.push(i.r as any)} soon={i.soon} C={C} collapsed={collapsed} pl={i.r === "/whatsapp" && ((co as any)?.whatsapp_loja?.liberado === true || consolidatedView) ? null : planoExigidoSeBloqueado(i.mod, planoAtual)} isDark={isDark} tour={i.r === "/whatsapp" ? "nav.whatsapp" : undefined} badge={i.r === "/whatsapp" && seloNovoWhatsapp(co, vistosWa) ? "novo" : i.r === "/para-conferir" && abertasParaConferir > 0 ? String(abertasParaConferir) : undefined} />
              ))}
            </div>
          ))}
        </nav>

        {/* Footer */}
        <footer style={{
          // 16/09/2026 — o rodape encolhe junto com o menu (ver conta no PR):
          // 10/14 -> 8/12 aqui, 8/12 no cartao do usuario e 8 -> 6 nas quatro
          // linhas de acao. Sao 31px que voltam pro <nav> sem mexer em fonte.
          padding: collapsed ? "8px 8px 12px" : "8px 18px 12px",
          borderTop: "1px solid " + C.border,
          background: "linear-gradient(180deg, transparent 0%, rgba(124,58,237,0.04) 100%)",
          flexShrink: 0,
        } as any}>
          {!collapsed ? (
            <>
              {/* User card */}
              <div style={{ display: "flex", alignItems: "center", gap: 11, padding: "6px 4px 8px" } as any}>
                <div style={{ position: "relative", width: 38, height: 38, flexShrink: 0, borderRadius: "50%" } as any}>
                  <div style={{ position: "absolute", inset: -3, borderRadius: "50%", background: "radial-gradient(circle, rgba(167,139,250,0.45) 0%, transparent 70%)", zIndex: 0 } as any} />
                  <div style={{
                    position: "relative",
                    width: "100%",
                    height: "100%",
                    borderRadius: "50%",
                    background: "linear-gradient(135deg, #c4b5fd 0%, #7c3aed 60%, #5b21b6 100%)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    color: "#fff",
                    fontWeight: 700,
                    fontSize: 15,
                    letterSpacing: "-0.5px",
                    boxShadow: "0 4px 12px rgba(124,58,237,0.4), inset 0 1px 0 rgba(255,255,255,0.25)",
                    zIndex: 1,
                  } as any}>{(u?.name || "A").charAt(0).toUpperCase()}</div>
                </div>
                <div style={{ flex: 1, minWidth: 0 } as any}>
                  <div style={{ fontSize: 13, fontWeight: 600, color: C.ink, letterSpacing: "-0.1px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" } as any}>{u?.name || "---"}</div>
                  <div style={{ marginTop: 3, fontSize: 11, fontWeight: 600, color: C.violet3, letterSpacing: "0.3px", textTransform: "uppercase" } as any}>{"Membro " + pl}</div>
                </div>
              </div>
              {/* Actions */}
              <div style={{ display: "flex", flexDirection: "column", gap: 1, paddingTop: 6, borderTop: "1px solid " + C.border } as any}>
                <FooterRow icon="edit" label="Personalizar menu" onPress={() => setEditorOpen(true)} collapsed={false} C={C} />
                <FooterRow icon={isDark ? "sun" : "moon"} label={isDark ? "Modo claro" : "Modo escuro"} onPress={toggle} collapsed={false} C={C} />
                <FooterRow icon="settings" label="Configurações" onPress={() => ro.push("/configuracoes" as any)} collapsed={false} C={C} />
                <FooterRow icon="logout" label="Sair" onPress={logout} danger collapsed={false} C={C} />
              </div>
            </>
          ) : (
            <>
              {/* Collapsed footer: avatar + icon-only buttons */}
              <a onClick={(e: any) => { e.preventDefault(); ro.push("/configuracoes" as any); }} title={u?.name || "Perfil"} style={{ display: "flex", justifyContent: "center", marginBottom: 6, cursor: "pointer", textDecoration: "none" } as any}>
                <div style={{ position: "relative", width: 34, height: 34, borderRadius: "50%" } as any}>
                  <div style={{ position: "absolute", inset: -3, borderRadius: "50%", background: "radial-gradient(circle, rgba(167,139,250,0.45) 0%, transparent 70%)", zIndex: 0 } as any} />
                  <div style={{
                    position: "relative",
                    width: "100%",
                    height: "100%",
                    borderRadius: "50%",
                    background: "linear-gradient(135deg, #c4b5fd 0%, #7c3aed 60%, #5b21b6 100%)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    color: "#fff",
                    fontWeight: 700,
                    fontSize: 13,
                    boxShadow: "0 4px 12px rgba(124,58,237,0.4), inset 0 1px 0 rgba(255,255,255,0.25)",
                    zIndex: 1,
                  } as any}>{(u?.name || "A").charAt(0).toUpperCase()}</div>
                </div>
              </a>
              <FooterRow icon="edit" label="Personalizar menu" onPress={() => setEditorOpen(true)} collapsed={true} C={C} />
              <FooterRow icon={isDark ? "sun" : "moon"} label={isDark ? "Modo claro" : "Modo escuro"} onPress={toggle} collapsed={true} C={C} />
              <FooterRow icon="settings" label="Configurações" onPress={() => ro.push("/configuracoes" as any)} collapsed={true} C={C} />
              <FooterRow icon="logout" label="Sair" onPress={logout} danger collapsed={true} C={C} />
            </>
          )}
        </footer>
      </div>

      <SidebarEditor visible={editorOpen} onClose={() => setEditorOpen(false)} baseNav={rawFilteredNav} />
    </div>
  );
}

function MBar() {
  const C = useColors();
  const p = usePathname(), ro = useRouter();
  const { user: u, company: co, logout } = useAuthStore();
  const visibleMods = useModulosDoMenu();
  const { layout } = useSidebarLayout();
  const [showMore, setShowMore] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const isStaff = (u as any)?.is_staff === true;
  // Ordem de Servico no menu so quando o toggle da loja esta ligado.
  const { settings: pdvSettingsNav } = usePdvSettings();
  const osEnabled = pdvSettingsNav.os_enabled === true;
  const oticaEnabled = pdvSettingsNav.otica_enabled === true;
  const matconEnabled = pdvSettingsNav.matcon_enabled === true;
  const comandaEnabledNav = pdvSettingsNav.comanda_enabled === true;
  const loteValidadeNav = loteValidadeLigado(pdvSettingsNav, (co as any)?.segment ?? null);
  const kitsEnabledNav = lerKitsEnabled(pdvSettingsNav, (co as any)?.segment);
  const painelPerfumariaNav = painelNaFrente(co as any);
  const mecanicaNav = useFrenteMecanica();
  const blackFridayOn = useBlackFridayLiberada();
  const activeVertical = (co as any)?.vertical_active as string | null | undefined;
  // p-188: trava geral OU empresa de teste (reage quando o /auth/me chega).
  const personalizadosLiberadoNav = usePersonalizadosLiberado();
  const personalizadosOn = personalizadosAtivo(pdvSettingsNav, activeVertical, personalizadosLiberadoNav);
  // 17/11/2026 (p-187): no consolidado não há loja ativa para ler o
  // interruptor; a seção aparece quando alguma loja do grupo tem a frente
  // (hooks/useLojasComPersonalizados.ts). Com a trava desligada, vazio.
  const lojasComPersonalizados = useLojasComPersonalizados();
  const personalizadosNoMenu = personalizadosOn || lojasComPersonalizados.ligadas.size > 0;

  // 4 tabs fixas no rodape (nao editaveis pelo cliente).
  const MTABS = [
    { r: "/", l: "Painel", ic: "dashboard", mod: "painel" },
    { r: "/pdv", l: "Caixa", ic: "cart", mod: "pdv" },
    { r: "/financeiro", l: "Financeiro", ic: "wallet", mod: "financeiro" },
    { r: "/estoque", l: "Estoque", ic: "package", mod: "estoque" },
  ];
  const fixedTabKeys = new Set(MTABS.map(t => t.r));

  // rawFilteredNav: mesma logica do desktop, base unica de items disponiveis.
  // 16/12/2026 (ap-34): numero de pendencias abertas das vendas offline.
  const abertasParaConferir = useAbertasNoMenu(visibleMods.has("para_conferir"));
  const paraConferirNoMenu = abertasParaConferir > 0 || isA(p || "", "/para-conferir");
  const rawFilteredNav = useMemo(
    () => buildRawNav(visibleMods, isStaff, activeVertical, osEnabled, oticaEnabled, matconEnabled, blackFridayOn, personalizadosNoMenu, paraConferirNoMenu, comandaEnabledNav, loteValidadeNav, kitsEnabledNav, painelPerfumariaNav, mecanicaNav),
    [visibleMods, isStaff, activeVertical, osEnabled, oticaEnabled, matconEnabled, blackFridayOn, personalizadosNoMenu, paraConferirNoMenu, comandaEnabledNav, loteValidadeNav, kitsEnabledNav, painelPerfumariaNav, mecanicaNav]
  );

  // filteredNav: aplica layout custom do cliente.
  const filteredNav = useMemo(
    () => applyLayoutToNav(rawFilteredNav, layout),
    [rawFilteredNav, layout]
  );

  // Items pro menu "Mais" = todos do filteredNav que NAO estao nas tabs fixas.
  //
  // 16/09/2026 — as tres primeiras vagas sao reservadas. No desktop o grupo
  // "Clientes e WhatsApp" subiu pra quarta posicao e isso basta pra ele
  // aparecer na primeira tela; aqui nao bastaria: o "Mais" e uma grade de 4
  // colunas achatada a partir do NAV, e a ordem plana deixaria NF-e,
  // Vendas, Cupons, Crediario e OS na frente (Contabilidade e Seu Analista
  // sairam do menu em 26/11/2026) —
  // o WhatsApp cairia na terceira fileira, que e justamente o que ninguem
  // rola no celular. Entao Clientes/WhatsApp sao hasteados pro
  // topo, nessa ordem, e o resto segue a ordem do NAV. Item ausente (sem
  // plano, sem permissao, escondido no editor) simplesmente nao entra: o
  // hasteamento respeita o filteredNav, nao reintroduz nada.
  const filteredMore = useMemo(() => {
    const flat: NavItem[] = [];
    for (const section of filteredNav) {
      for (const item of section.i) {
        if (!fixedTabKeys.has(item.r)) flat.push(item);
      }
    }
    const ordenado = [
      ...MORE_PRIORIDADE.map(r => flat.find(i => i.r === r)).filter(Boolean) as NavItem[],
      ...flat.filter(i => !MORE_PRIORIDADE.includes(i.r)),
    ];
    ordenado.push({ r: "/configuracoes", l: "Configurações", ic: "settings" });
    return ordenado;
  }, [filteredNav]);

  const filteredTabs = MTABS.filter(t => visibleMods.has(t.mod));

  return (
    <View style={{ position: "relative", flexShrink: 0, zIndex: 50 } as any}>
      {showMore && Platform.OS === "web" && (
        <div style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, zIndex: 998, background: "rgba(0,0,0,0.5)" } as any} onClick={() => setShowMore(false)}>
          <div style={{ position: "absolute", bottom: 56, left: 8, right: 8, background: C.bg2, borderRadius: 16, border: "1px solid " + C.border, padding: 12, maxHeight: "60vh", overflowY: "auto", zIndex: 999 } as any} onClick={(e: any) => e.stopPropagation()}>
            {/* M1-06: Switcher de empresa no topo do menu Mais (mobile) */}
            <View style={{ marginBottom: 12 }}>
              <CompanySwitcher variant="mobile" />
            </View>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 8 } as any}>
              {filteredMore.map(item => {
                const active = isA(p, item.r);
                return (
                  <div key={item.r} {...(item.r === "/whatsapp" ? { "data-tour": "nav.whatsapp" } : {})} onClick={() => { ro.push(item.r as any); setShowMore(false); }} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4, padding: 12, borderRadius: 12, cursor: "pointer", background: active ? C.violetD : "transparent", border: active ? "1px solid " + C.border2 : "1px solid transparent" } as any}>
                    <div style={{ width: 36, height: 36, borderRadius: 10, display: "flex", alignItems: "center", justifyContent: "center", background: active ? C.violet + "22" : C.bg4 } as any}><Icon name={item.ic as any} size={18} color={active ? C.violet3 : C.ink3} /></div>
                    <span style={{ fontSize: 10, color: active ? C.violet3 : C.ink3, fontWeight: active ? "600" : "500", textAlign: "center" } as any}>{item.l}</span>
                  </div>
                );
              })}
              {/* Botao "Personalizar menu" no rodape do menu Mais */}
              <div onClick={() => { setShowMore(false); setEditorOpen(true); }} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4, padding: 12, borderRadius: 12, cursor: "pointer", background: "transparent", border: "1px dashed " + C.border2 } as any}>
                <div style={{ width: 36, height: 36, borderRadius: 10, display: "flex", alignItems: "center", justifyContent: "center", background: C.bg4 } as any}><Icon name="edit" size={18} color={C.ink3} /></div>
                <span style={{ fontSize: 10, color: C.ink3, fontWeight: "500", textAlign: "center" } as any}>Personalizar</span>
              </div>
              {/* 28/12/2026: o Painel no Vidro nao tem mais o "Sair" no canto; no celular ele mora aqui. NOVO (fora do mockup). */}
              <div role="button" data-testid="menu-sair" onClick={() => { setShowMore(false); logout(); }} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4, padding: 12, borderRadius: 12, cursor: "pointer", background: "transparent", border: "1px dashed " + C.border2 } as any}>
                <div style={{ width: 36, height: 36, borderRadius: 10, display: "flex", alignItems: "center", justifyContent: "center", background: C.bg4 } as any}><Icon name="logout" size={18} color={C.ink3} /></div>
                <span style={{ fontSize: 10, color: C.ink3, fontWeight: "500", textAlign: "center" } as any}>Sair</span>
              </div>
            </div>
          </div>
        </div>
      )}
      <View style={{ flexDirection: "row", backgroundColor: C.bg2, borderTopWidth: 1, borderTopColor: C.border, paddingBottom: Platform.OS === "ios" ? 20 : 6, paddingTop: 6, flexShrink: 0 }}>
        {filteredTabs.map(t => {
          const a = isA(p, t.r);
          return (
            <Pressable key={t.r} style={{ flex: 1, alignItems: "center", gap: 3 }} onPress={() => ro.push(t.r as any)}>
              <View style={[{ width: 32, height: 32, borderRadius: 10, alignItems: "center", justifyContent: "center" }, a && { backgroundColor: C.violetD }]}><Icon name={t.ic as any} size={18} color={a ? C.violet3 : C.ink3} /></View>
              <Text style={[{ fontSize: 9, color: C.ink3, fontWeight: "500" }, a && { color: C.violet3, fontWeight: "600" }]}>{t.l}</Text>
            </Pressable>
          );
        })}
        <Pressable {...tourTarget("nav.mais")} style={{ flex: 1, alignItems: "center", gap: 3 }} onPress={() => setShowMore(!showMore)}>
          <View style={[{ width: 32, height: 32, borderRadius: 10, alignItems: "center", justifyContent: "center" }, showMore && { backgroundColor: C.violetD }]}>
            <Icon name="grid" size={18} color={showMore ? C.violet3 : C.ink3} />
          </View>
          <Text style={[{ fontSize: 9, color: C.ink3, fontWeight: "500" }, showMore && { color: C.violet3, fontWeight: "600" }]}>Mais</Text>
        </Pressable>
      </View>

      <SidebarEditor visible={editorOpen} onClose={() => setEditorOpen(false)} baseNav={rawFilteredNav} />
    </View>
  );
}

export default function TabsLayout() {
  const { activeModules, hasModule, primaryModule } = useModules();
  const verticalTheme = useVerticalTheme();
  useWebFonts();
  const C = useColors();
  const { isDark } = useThemeStore();
  const { token } = useAuthStore();
  const refreshMe = useAuthStore(s => s.refreshMe);
  const themeKey = isDark ? "dark" : "light";

  // Armadilha 1 do CLAUDE.md (plano stale no JWT): a sidebar decide
  // visibilidade de modulo (useVisibleModules) e o selo de plano a partir de
  // company.plan, que vem do JWT na hidratacao e nunca revalida sozinho. Sem
  // este refetch, quem faz upgrade so ve os modulos novos depois de deslogar.
  // O shell inteiro depende disso, entao o refetch mora aqui — uma vez por
  // montagem do layout — e nao em cada tela. 29/08/2026.
  useEffect(() => { if (token) refreshMe().catch(() => {}); }, [token, refreshMe]);
  const screenW = useScreenWidth();
  const w = Platform.OS === "web";
  const isNarrow = screenW <= 768;
  const [sidebarCollapsed, setSidebarCollapsed] = useState(isNarrow);

  useEffect(() => { setSidebarCollapsed(isNarrow); }, [isNarrow]);

  const grad = isDark
    ? `radial-gradient(ellipse at 20% 0%,rgba(109,40,217,0.12) 0%,transparent 50%),radial-gradient(ellipse at 80% 100%,rgba(139,92,246,0.08) 0%,transparent 45%),radial-gradient(ellipse at 50% 50%,rgba(91,140,255,0.05) 0%,transparent 60%),${C.bg}`
    : `radial-gradient(ellipse at 20% 0%,rgba(109,40,217,0.06) 0%,transparent 50%),radial-gradient(ellipse at 80% 100%,rgba(139,92,246,0.04) 0%,transparent 45%),${C.bg}`;

  // ── Web narrow (mobile) ──────────────────────────────────────
  if (w && isNarrow) return (
    <div key={themeKey} style={{ display: "flex", flexDirection: "column", height: "100vh", width: "100%", background: grad, position: "relative", overflow: "hidden" } as any}>
      {/* Topbar sininho */}
      <div style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", padding: "8px 16px", flexShrink: 0 } as any}>
        <SuporteButton compact />
        <NotificationBell />
      </div>
      <ToastContainer />
      <PendingTourHost />
      <GuiaAnuncio />
      <div style={{ flex: 1, overflow: "auto", position: "relative", minHeight: 0, minWidth: 0 } as any}>
        <PageTransition><Slot /></PageTransition>
      </div>
      <MBar />
    </div>
  );

  // ── Web wide (desktop) ───────────────────────────────────────
  if (w) return (
    <div style={{ display: "flex", flexDirection: "row", height: "100vh", width: "100%", background: C.bg, position: "relative" } as any}>
      <Sidebar collapsed={sidebarCollapsed} onToggle={() => setSidebarCollapsed(!sidebarCollapsed)} />
      <div key={themeKey} style={{ flex: 1, minHeight: "100%", background: grad, overflow: "auto", position: "relative", minWidth: 0, display: "flex", flexDirection: "column" } as any}>
        {/* Topbar sininho */}
        <div style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", padding: "10px 24px 0", flexShrink: 0 } as any}>
          <SuporteButton />
          <NotificationBell />
        </div>
        <ToastContainer />
        <PendingTourHost />
      <GuiaAnuncio />
        <PageTransition><Slot /></PageTransition>
      </div>
    </div>
  );

  // ── Native ───────────────────────────────────────────────────
  return (
    <ErrorBoundary>
      <View style={{ flex: 1, backgroundColor: C.bg }}>
        {/* Topbar sininho nativo */}
        <View style={{ flexDirection: "row", justifyContent: "flex-end", alignItems: "center", padding: 8 }}>
          <SuporteButton compact />
          <NotificationBell />
        </View>
        <View key={themeKey} style={{ flex: 1 }}>
          <ToastContainer />
          <PendingTourHost />
      <GuiaAnuncio />
          <PageTransition><Slot /></PageTransition>
        </View>
        <MBar />
      </View>
    </ErrorBoundary>
  );
}
