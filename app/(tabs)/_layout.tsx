import { useState, useEffect, useMemo } from "react";
import { View, Text, StyleSheet, Pressable, ScrollView, Platform } from "react-native";
import { Slot, usePathname, useRouter } from "expo-router";
import { rotaDoMenuAberta } from "@/utils/rotaDoMenu";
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
import { abasComSalao } from "@/utils/salao";
import { useSidebarLayout, applyLayoutToNav } from "@/hooks/useSidebarLayout";
// 30/12/2026: loja MEI. "Meu ano" e o menu curto (Vender, Minhas notas, Meu ano).
import { useMenuCurto } from "@/hooks/useMenuCurto";
import { itensDoMenuCurto, soNaLojaMei } from "@/utils/meuAno";
import { BarraCurta } from "@/components/meu-ano/BarraCurta";
import { toast } from "@/components/Toast";
import { moduloEstaOculto } from "@/constants/modulosOcultos";
import { linhaDoPlanoNoMenu } from "@/utils/planoDoGrupo";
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
// 29/12/2026: a barra lateral geometrica e o topo com tema, Configuracoes e conta.
import { CSS_DA_CASCA, LARGURA_DA_BARRA, LARGURA_RECOLHIDA } from "@/components/casca/cssDaCasca";
import { AJUSTES, Cantos, ItemDoMenu, MarcaDaAura, Traco } from "@/components/casca/pecas";
import { TopoDaCasca, papelNaConta } from "@/components/casca/TopoDaCasca";
// 31/12/2026: em tela estreita o Caixa novo recolhe o menu, sem mudar a escolha da pessoa.
import { useMenuLateral, useTelaOcupada } from "@/hooks/useMenuDoCaixa";
import { useCascaDoCaixaNovo } from "@/hooks/useCaixaNovo";
import { rotaDoGrupo } from "@/components/screens/configuracoes/casca/grupos";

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
  // 30/12/2026: "Meu ano" (o ano da loja MEI contra o limite). Chave PROPRIA
  // "meu_ano" (regra 3). So na loja MEI: utils/meuAno.soNaLojaMei tira o item
  // nas outras, em "Todas as lojas" e com o servidor de antes.
  { s: "Principal", i: [{ r: "/", l: "Painel", ic: "dashboard", mod: "painel" },{ r: "/black-friday", l: "Black Friday", ic: "tag", mod: "black_friday", temporada: true },{ r: "/painel-perfumaria", l: "Painel da perfumaria", ic: "bar_chart", mod: "painel_perfumaria", perfumariaToggle: true },{ r: "/financeiro", l: "Financeiro", ic: "wallet", mod: "financeiro" },{ r: "/nfe", l: "NF-e", ic: "file_text", mod: "nfe" },{ r: "/meu-ano", l: "Meu ano", ic: "bar_chart", mod: "meu_ano" }]},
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
    // A barra lateral e o topo (components/casca/cssDaCasca.ts). Uma vez so,
    // fora do React, para nao reinjetar a cada montagem.
    if (!document.getElementById("aura-casca-css")) {
      const sb = document.createElement("style"); sb.id = "aura-casca-css";
      sb.textContent = CSS_DA_CASCA;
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

const isA = rotaDoMenuAberta;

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

function Sidebar({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  const C = useColors();
  const p = usePathname(), ro = useRouter(), { user: u, company: co, consolidatedView } = useAuthStore();
  // 28/12/2026 (pv-01): em "Todas as lojas", o que alguma loja da pessoa tem.
  const visibleMods = useVisibleModules();
  const vistosWa = useWaGuias((s) => s.vistos);
  const { layout } = useSidebarLayout();
  const menuCurto = useMenuCurto();
  const [editorOpen, setEditorOpen] = useState(false);
  const planoAtual = (co?.plan || "essencial") as string;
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
    () => soNaLojaMei(buildRawNav(visibleMods, isStaff, activeVertical, osEnabled, oticaEnabled, matconEnabled, blackFridayOn, personalizadosNoMenu, paraConferirNoMenu, comandaEnabledNav, loteValidadeNav, kitsEnabledNav, painelPerfumariaNav, mecanicaNav), menuCurto.lojaMei),
    [visibleMods, isStaff, activeVertical, osEnabled, oticaEnabled, matconEnabled, blackFridayOn, personalizadosNoMenu, paraConferirNoMenu, comandaEnabledNav, loteValidadeNav, kitsEnabledNav, painelPerfumariaNav, mecanicaNav, menuCurto.lojaMei]
  );

  // filteredNav: rawFilteredNav + customizacoes do cliente aplicadas.
  // Se layout for null, retorna o raw inalterado.
  const filteredNav = useMemo(
    () => applyLayoutToNav(rawFilteredNav, layout),
    [rawFilteredNav, layout]
  );

  // Loja MEI com o menu curto ligado; null e o menu inteiro.
  const curto = menuCurto.ligado ? itensDoMenuCurto(rawFilteredNav) : null;
  const verTudo = () => { menuCurto.mudar(false).then((ok) => { if (!ok) toast.error("Não deu para guardar o menu. Tente de novo."); }); };

  // ============================================================
  // Native fallback — preserva o sidebar antigo pra mobile native
  // (que de qualquer forma não chama Sidebar; usa MBar). Mantido só
  // por segurança caso TabsLayout mude no futuro.
  // ============================================================
  if (Platform.OS !== "web") {
    return (
      <View style={{ width: collapsed ? LARGURA_RECOLHIDA : LARGURA_DA_BARRA, height: '100%', backgroundColor: C.bg2, borderRightWidth: 1, borderRightColor: C.border, paddingTop: 16, paddingBottom: 12, paddingHorizontal: 14 }}>
        <Text style={{ color: C.ink }}>Sidebar (native)</Text>
      </View>
    );
  }

  // Web: barra geometrica minimalista (29/12/2026, components/casca). Sem
  // numeros de notificacao (decisao do Caio): "Para conferir" ja so aparece
  // quando ha algo aberto.
  return (
    <div className={"casca-barra" + (collapsed ? " recolhida" : "")} data-testid="casca-barra">
      <div className="casca-cabeca">
        <MarcaDaAura recolhida={collapsed} onAbrir={() => ro.push("/")} onAlternar={onToggle} />
        <CompanySwitcher variant="casca" />
      </div>
      <nav className="casca-lista" aria-label="Menu">
        {curto ? (
          <div className="casca-grupo">
            {curto.map((i, pos) => <ItemDoMenu key={i.r} ordem={pos} nome={i.l} icone={i.ic} atual={isA(p, i.r)} onAbrir={() => ro.push(i.r as any)} />)}
          </div>
        ) : filteredNav.map((s, g) => (
          <div key={s.s} className="casca-grupo">
            <div className="casca-meta casca-grupo-nome casca-rotulo">{s.s}</div>
            {s.i.map((i, pos) => {
              const exigido = consolidatedView || (i.r === "/whatsapp" && (co as any)?.whatsapp_loja?.liberado === true) ? null : planoExigidoSeBloqueado(i.mod, planoAtual);
              return (
                <ItemDoMenu key={i.r} ordem={filteredNav.slice(0, g).reduce((n, x) => n + x.i.length, pos)} nome={i.l} icone={i.ic} atual={isA(p, i.r)} emBreve={i.soon} plano={exigido ? PLAN_LABEL[exigido] || exigido : null} selo={i.r === "/whatsapp" && seloNovoWhatsapp(co, vistosWa) ? "novo" : undefined} tour={i.r === "/whatsapp" ? "nav.whatsapp" : undefined} onAbrir={() => ro.push(i.r as any)} />
              );
            })}
          </div>
        ))}
        {curto ? (
          <button type="button" className="casca-item casca-personalizar" data-testid="menu-ver-tudo" onClick={verTudo} title="Ver tudo">
            <Cantos />
            <span className="casca-ic"><Icon name="grid" size={16} color="currentColor" /></span>
            <span className="casca-nome casca-rotulo">Ver tudo</span>
          </button>
        ) : (
        <button type="button" className="casca-item casca-personalizar" onClick={() => setEditorOpen(true)} title="Personalizar menu">
          <Cantos />
          <span className="casca-ic"><Traco d={AJUSTES} px={16} /></span>
          <span className="casca-nome casca-rotulo">Personalizar menu</span>
        </button>
        )}
      </nav>
      <SidebarEditor visible={editorOpen} onClose={() => setEditorOpen(false)} baseNav={rawFilteredNav} />
    </div>
  );
}

// O topo do computador: Suporte, sino, tema, Configuracoes e a conta.
function TopoDoComputador() {
  const { isDark, toggle } = useThemeStore();
  const ro = useRouter(), p = usePathname();
  const { user, company, logout, consolidatedView, availableCompanies } = useAuthStore();
  const linha = [papelNaConta((company as any)?.member_role), linhaDoPlanoNoMenu({ company, consolidado: consolidatedView === true, lojas: availableCompanies })].filter(Boolean).join(" · ");
  return (
    <TopoDaCasca escuro={isDark} nome={user?.name} linha={linha} emConfiguracoes={isA(p, "/configuracoes")} onTema={toggle} onConfiguracoes={() => ro.push("/configuracoes" as any)} onConta={() => ro.push(rotaDoGrupo("conta") as any)} onSair={logout}>
      <SuporteButton />
      <NotificationBell redondo />
    </TopoDaCasca>
  );
}

function MBar() {
  const C = useColors();
  const p = usePathname(), ro = useRouter();
  const { user: u, company: co, logout } = useAuthStore();
  const visibleMods = useVisibleModules();
  const { layout } = useSidebarLayout();
  const menuCurto = useMenuCurto();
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

  // rawFilteredNav: mesma logica do desktop, base unica de items disponiveis.
  // 16/12/2026 (ap-34): numero de pendencias abertas das vendas offline.
  const abertasParaConferir = useAbertasNoMenu(visibleMods.has("para_conferir"));
  const paraConferirNoMenu = abertasParaConferir > 0 || isA(p || "", "/para-conferir");
  const rawFilteredNav = useMemo(
    () => soNaLojaMei(buildRawNav(visibleMods, isStaff, activeVertical, osEnabled, oticaEnabled, matconEnabled, blackFridayOn, personalizadosNoMenu, paraConferirNoMenu, comandaEnabledNav, loteValidadeNav, kitsEnabledNav, painelPerfumariaNav, mecanicaNav), menuCurto.lojaMei),
    [visibleMods, isStaff, activeVertical, osEnabled, oticaEnabled, matconEnabled, blackFridayOn, personalizadosNoMenu, paraConferirNoMenu, comandaEnabledNav, loteValidadeNav, kitsEnabledNav, painelPerfumariaNav, mecanicaNav, menuCurto.lojaMei]
  );

  // filteredNav: aplica layout custom do cliente.
  const filteredNav = useMemo(
    () => applyLayoutToNav(rawFilteredNav, layout),
    [rawFilteredNav, layout]
  );

  // 4 tabs fixas no rodape (nao editaveis pelo cliente). Na frente Adega e bar
  // o Salao fica no lugar do Financeiro, que vai para o "Mais" (qa-ad-09).
  const MTABS = abasComSalao([
    { r: "/", l: "Painel", ic: "dashboard", mod: "painel" },
    { r: "/pdv", l: "Caixa", ic: "cart", mod: "pdv" },
    { r: "/financeiro", l: "Financeiro", ic: "wallet", mod: "financeiro" },
    { r: "/estoque", l: "Estoque", ic: "package", mod: "estoque" },
  ], { r: "/salao", l: "Salão", ic: "users", mod: "salao" }, (co as any)?.segment, filteredNav.some(sec => sec.i.some(i => i.r === "/salao")));
  const fixedTabKeys = new Set(MTABS.map(t => t.r));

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
  }, [filteredNav, MTABS.map(t => t.r).join()]);

  const filteredTabs = MTABS.filter(t => visibleMods.has(t.mod));

  // Loja MEI com o menu curto ligado: so os tres. O "Ver tudo" mora em Meu ano.
  const curto = menuCurto.ligado ? itensDoMenuCurto(rawFilteredNav) : null;
  if (curto) return <BarraCurta itens={curto} atual={(r) => isA(p, r)} onAbrir={(r) => ro.push(r as any)} />;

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

/** A altura sem a barra do navegador do celular (100dvh), onde existe. */
const ALTURA_VISIVEL = typeof CSS !== "undefined" && CSS.supports?.("height", "100dvh") ? "100dvh" : "100vh";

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
  // 02/01/2027: o Caixa novo entre 721 e 768 px (tablet em pé) usa o menu recolhido.
  const caixaNoTablet = useCascaDoCaixaNovo(usePathname(), screenW);
  const isNarrow = screenW <= 768 && !caixaNoTablet;
  const telaOcupada = useTelaOcupada();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(isNarrow);

  useEffect(() => { setSidebarCollapsed(isNarrow); }, [isNarrow]);
  const menu = useMenuLateral(sidebarCollapsed, setSidebarCollapsed);

  const grad = isDark
    ? `radial-gradient(ellipse at 20% 0%,rgba(109,40,217,0.12) 0%,transparent 50%),radial-gradient(ellipse at 80% 100%,rgba(139,92,246,0.08) 0%,transparent 45%),radial-gradient(ellipse at 50% 50%,rgba(91,140,255,0.05) 0%,transparent 60%),${C.bg}`
    : `radial-gradient(ellipse at 20% 0%,rgba(109,40,217,0.06) 0%,transparent 50%),radial-gradient(ellipse at 80% 100%,rgba(139,92,246,0.04) 0%,transparent 45%),${C.bg}`;

  // ── Web narrow (mobile) ──────────────────────────────────────
  if (w && isNarrow) return (
    <div key={themeKey} style={{ display: "flex", flexDirection: "column", height: telaOcupada ? ALTURA_VISIVEL : "100vh", width: "100%", background: grad, position: "relative", overflow: "hidden" } as any}>
      {/* Topbar sininho */}
      <div className="casca-topo-celular" style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", padding: "8px 16px", flexShrink: 0 } as any}>
        <SuporteButton compact />
        <NotificationBell />
      </div>
      <ToastContainer />
      <PendingTourHost />
      <GuiaAnuncio />
      <div style={{ flex: 1, overflow: telaOcupada ? "hidden" : "auto", position: "relative", minHeight: 0, minWidth: 0, ...(telaOcupada ? { display: "flex", flexDirection: "column" } : null) } as any}>
        <PageTransition><Slot /></PageTransition>
      </div>
      <MBar />
    </div>
  );

  // ── Web wide (desktop) ───────────────────────────────────────
  if (w) return (
    <div style={{ display: "flex", flexDirection: "row", height: "100vh", width: "100%", background: C.bg, position: "relative" } as any}>
      <Sidebar collapsed={menu.recolhido} onToggle={menu.alternar} />
      <div key={themeKey} style={{ flex: 1, minHeight: "100%", background: grad, overflow: "auto", position: "relative", minWidth: 0, display: "flex", flexDirection: "column" } as any}>
        {/* Topbar sininho */}
        <TopoDoComputador />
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
