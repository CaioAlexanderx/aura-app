// F-01 (CF Pages trigger 2026-05-25T15:35 — hotfix studio shell)
if (typeof document !== "undefined" && !document.getElementById("aura-splash")) { const _s = document.createElement("style"); _s.id = "aura-splash"; _s.textContent = "@keyframes splashFade{0%{opacity:1}80%{opacity:1}100%{opacity:0}} @keyframes splashLogo{0%{opacity:0;transform:scale(0.8)}30%{opacity:1;transform:scale(1.02)}50%,100%{opacity:1;transform:scale(1)}} @keyframes splashRing{0%{opacity:0;transform:scale(0.6)}40%{opacity:0.4;transform:scale(1)}100%{opacity:0.2;transform:scale(1.1)}}"; document.head.appendChild(_s); }

import "@/utils/micrositeBootstrap"; // {slug}.getaura.com.br → /karate/{slug} (web, antes do router ler a URL)
import { useEffect } from "react";
import { Platform, View, ActivityIndicator } from "react-native";
import { Slot, useRouter, useSegments } from "expo-router";
import { useAuthStore } from "@/stores/auth";
import { authApi } from "@/services/api";
import { isMicrositeHost, getMicrositeSlug, micrositeTargetPath } from "@/utils/microsite";
import { setVerifyLinkError } from "@/utils/verifyLinkStatus";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { LGPDConsent } from "@/components/LGPDConsent";
import { StudioThemeProvider } from "@/contexts/StudioThemeMode";
import { vaiParaOStudio } from "@/utils/personalizados";
import { UpdateBanner } from "@/components/UpdateBanner";
import { AvisoDeAtualizacaoDesktop } from "@/components/desktop/AvisoDeAtualizacaoDesktop";
import { MotorOfflineDesktop } from "@/components/desktop/MotorOfflineDesktop";
import { GlobalOverlays } from "@/components/GlobalOverlays";
import { KarateLoginTransition } from "@/components/karate/KarateLoginTransition";
import { useKarateIntro } from "@/stores/karateIntro";
import { useRegistroDeTelas } from "@/hooks/useRegistroDeTelas";
import { useRevalidarMe } from "@/hooks/useRevalidarMe";
import { ehVitrinePublica } from "@/components/studio/storefront/rotasDaVitrine";
import { mostrarCarregandoSessao } from "@/utils/carregandoSessao";
import { semAssinatura, destinoSemAssinatura, caixaPausado, estadoDaLoja, faseDoAtraso } from "@/utils/muroDeAssinatura";
import { pedeOAssento, secaoDaBarraDeEndereco, destinoDoAssentoSemAssinatura } from "@/utils/linkDoAssento";
import { guardarDestino, consumirDestino, limparDestino } from "@/utils/destinoDepoisDoLogin";
import { versoDoCadastroAberto } from "@/utils/versoDoCadastro";
import { useEmpresaPeloLink } from "@/hooks/useEmpresaPeloLink";
import { ehEquipeAura } from "@/utils/equipeAura";
import { guardarOrigemDaEntrada, veioDoChatgpt } from "@/utils/origemDoCadastro";
import { ROTA_ENTRADA_CHATGPT } from "@/constants/entradaChatgpt";

// 16/12/2026: ação (mutation) nunca fica pausada esperando a internet. Com o
// padrão do React Query ("online"), o evento "offline" do navegador pausava a
// mutation sem erro nem resposta: a venda do Caixa ficou em "Finalizando a
// venda…" para sempre. Com "always" o pedido sai, falha na hora e a tela
// decide (fila do PC ou aviso). As consultas (queries) seguem como antes.
const queryClient = new QueryClient({ defaultOptions: { mutations: { networkMode: "always" } } });

// b-mk-33 (17/11/2026): origem do cadastro guardada ANTES de o router montar.
// O AuthGuard troca "/" pelo login com router.replace e a query (utm_* e
// origem_* que o site põe no "Entrar") se perde. Só no web e só nas telas de
// entrada ("/", "/login", "/register"); nunca lança.
guardarOrigemDaEntrada();

// URL do app administrativo (login/painel da federação). O microsite
// ({slug}.getaura.com.br) é PÚBLICO-only e manda admin/login pra cá.
const APP_URL = "https://app.getaura.com.br";

function checkVerifiedParam() {
  if (Platform.OS !== "web" || typeof window === "undefined") return false;
  const params = new URLSearchParams(window.location.search);
  const verified = params.get("email_verified") === "true";
  const verifyError = params.get("verify_error");
  if (verified || verifyError) {
    // Task Sign Up 03/08: o verify_error era apagado sem nunca ser lido —
    // link expirado voltava para a tela de espera sem explicação. Agora o
    // valor é capturado ANTES da limpeza e consumido pela verify-email.
    if (verifyError) setVerifyLinkError(verifyError);
    const url = new URL(window.location.href);
    url.searchParams.delete("email_verified");
    url.searchParams.delete("verify_error");
    window.history.replaceState({}, "", url.pathname + url.search);
  }
  return verified;
}

// tq-91: caminho + query da tela aberta agora (só web: no nativo não há URL
// de link para guardar).
function caminhoAtual(): string | null {
  if (Platform.OS !== "web" || typeof window === "undefined") return null;
  try { return window.location.pathname + window.location.search; } catch { return null; }
}

function AuthGuard() {
  const { token, user, company, isHydrated, isDemo, isStaff, trialActive, hydrate } = useAuthStore();
  const karateIntroPending = useKarateIntro((st) => st.pending);
  const consumeKarateIntro = useKarateIntro((st) => st.consume);
  const segments = useSegments();
  const router = useRouter();

  // 13/10/2026: conta as telas visitadas e manda em lote (Gestão Aura).
  // Aqui, e só aqui — o AuthGuard monta uma vez, no layout raiz.
  useRegistroDeTelas();

  // 14/10/2026 (t2-16): frente/módulo/plano mudados pela Gestão Aura chegam
  // à loja com a aba aberta (revalida o /auth/me a cada 2 min e ao voltar o
  // foco, no máximo 1 por minuto). Aqui, uma vez, para todos os shells.
  useRevalidarMe();

  // tq-92 (24/10/2026): ?empresa=<company_id> troca a empresa ANTES da tela.
  // Enquanto a troca está pendente, o carregamento neutro fica no lugar.
  const trocandoEmpresa = useEmpresaPeloLink();

  useEffect(() => {
    hydrate();
    // ap-00 (05/12/2026): a fila antiga (services/offlineSync) saiu. Ela tirava
    // da fila qualquer 4xx (um 401 de token vencido perdia a venda) e nao tinha
    // chave de idempotencia. A fila nova vem no nucleo offline (ap-18).
  }, []);

  useEffect(() => {
    if (!isHydrated || !token) return;
    const verified = checkVerifiedParam();
    if (verified) {
      authApi.me(token).then(res => {
        if ((res.user as any)?.email_verified) {
          useAuthStore.setState({ user: { ...res.user, email_verified: true } as any });
        }
      }).catch(() => {});
    }
  }, [isHydrated, token]);

  useEffect(() => {
    // Microsite ({slug}.getaura.com.br): domínio PÚBLICO-only. Só as páginas
    // públicas (hub, portal do dojô, portal/perfil do praticante, inscrição,
    // ranking embed, verificação de carteirinha) renderizam aqui. Qualquer
    // rota de login/admin sai do subdomínio para o app principal — redirect de
    // página inteira (não router.replace, que é mesmo host). Gateado por
    // isMicrositeHost() → no domínio principal e no nativo este bloco é inerte.
    if (isMicrositeHost()) {
      // Backstop de roteamento: o replaceState do micrositeBootstrap nem sempre
      // é lido pelo Expo Router no bundle web, então a raiz ("fpkt.getaura.com.br")
      // e links limpos ("/inscricao/x") caiam no app. Aqui reescrevemos para a
      // forma interna /karate/{slug}/... via router.replace (confiável).
      const micrositeSlug = getMicrositeSlug();
      if (micrositeSlug && segments[0] !== "karate") {
        const cleanPath = typeof window !== "undefined" ? window.location.pathname : "/";
        router.replace(micrositeTargetPath(micrositeSlug, cleanPath) as any);
        return;
      }
      const onPublicMicrosite = segments[0] === "karate" && (
        segments.length <= 2 ||                 // hub: /karate/{slug}
        segments[1] === "verify" ||             // carteirinha pública
        segments[1] === "carteirinha" ||        // carteirinha virtual (link compartilhável, PR#416/#417)
        segments[2] === "dojo" ||               // portal do dojô (OTP)
        segments[2] === "praticante" ||         // portal do praticante (OTP)
        segments[2] === "p" ||                  // perfil público reduzido
        segments[2] === "inscricao" ||          // inscrição pública
        segments[2] === "campeonato" ||         // campeonato público (conferência + chaves)
        segments[2] === "ranking" ||              // ranking embed
        segments[2] === "consulta" ||          // consulta publica de praticante
        segments[2] === "meus-certificados" || // participante: meus certificados
        segments[1] === "roster-update" ||     // portal do sensei: validação de quadro por token
        segments[1] === "roster-self" ||       // auto-atendimento do próprio praticante (G1 item 7)
        segments[1] === "pix"                  // página pública de pagamento PIX (Fase F4/PIX)
      );
      if (!onPublicMicrosite) {
        if (typeof window !== "undefined") window.location.href = APP_URL;
        return;
      }
      return; // rota pública do microsite: renderiza sem o guard de auth
    }

    if (!isHydrated) return;

    const inAuth     = segments[0] === "(auth)";
    const onVerify   = segments[1] === "verify-email";
    // tq-69 (26/10/2026): o cadastro acabou de criar a conta e mostra o verso
    // do cartão (código do WhatsApp, QR, "Confirmar meu e-mail"). O botão do
    // verso leva à verificação; até lá, nada de redirecionar.
    if (token && inAuth && (segments as string[])[1] === "register" && versoDoCadastroAberto()) return;
    const inTabs     = segments[0] === "(tabs)";
    const onCheckout = segments[1] === "checkout";
    const emailVerified = !!(user as any)?.email_verified;

    // Equipe Aura: só o is_staff do backend (utils/equipeAura), nunca o domínio do e-mail.
    const isInternalAura = ehEquipeAura(user);

    const onInvite       = segments[0] === "invite";
    const onPublicDental = segments[0] === "dental" && (segments[1] === "book" || segments[1] === "portal");
    const onPublicReport = segments[0] === "relatorios";
    // Fase 4: cardápio QR público da mesa em /m/[tableId].
    const onPublicQrTable = segments[0] === "m";
    // Fase 5: storefront público de delivery em /cardapio/[slug].
    const onPublicCardapio = segments[0] === "cardapio";
    // 04/09/2026: a vitrine de personalizados em /[slug] — o endereço
    // público servido em loja.getaura.com.br/<slug>. É uma LOJA: quem
    // abre é a cliente, que não tem conta.
    //
    // `useSegments` devolve o nome da ROTA, não o caminho: o segmento
    // dinâmico da raiz chega como o literal "[slug]". Por isso a
    // comparação é exata e não pega nenhuma rota declarada do painel —
    // "/studio", "/empresas", "/cardapio" e as outras são estáticas e
    // aparecem com o próprio nome.
    // Onda 1B (25/09/2026): a vitrine ganhou telas aninhadas
    // (`[slug]/p/[id]`, `[slug]/finalizar`...). TODAS são públicas — a
    // comparação por `segments.length === 1` mandaria a cliente para o
    // login ao abrir um produto. Ver ehVitrinePublica.
    const onVitrinePublica = ehVitrinePublica(segments);
    // Fase 5 Studio: aprovação de arte pública em /aprovacao/[token]
    // (link enviado via wa.me pro cliente — não exige login).
    const onPublicApproval = segments[0] === "aprovacao";
    // 2026-08-18 Studio: orçamento público em /orcamento/[token]. Mesma família
    // do /aprovacao — link enviado via wa.me pro cliente externo (não usuário
    // do Aura). A rota já foi construída como pública (app/orcamento/[token].tsx
    // usa studioApi.getPublicQuote com skipAuth), e o backend GET/POST
    // /api/v1/orcamento/:token[/respond] responde 200 sem Authorization. Faltava
    // apenas o pass-through aqui — sem ele o AuthGuard mandava o cliente para
    // /(auth)/login, matando o link de venda.
    const onPublicOrcamento = segments[0] === "orcamento";
    // K3 (18/08/2026): acompanhamento público da encomenda em
    // /acompanhar/[token]. Link vai na mensagem da venda — o cliente final
    // não tem conta, então exigir login mataria a função.
    const onPublicTrack = segments[0] === "acompanhar";
    // Hub P2.1 (23/08/2026): mesa PÚBLICA do mesário em /mesa?t=<token>.
    // O mesário do campeonato NÃO tem conta Aura — o acesso é o token
    // opaco da convocação (aura-backend PR #579). Sem este pass-through
    // o AuthGuard mandaria o link da federação direto pro login.
    const onPublicMesa = segments[0] === "mesa";
    // Track D Karatê: páginas PÚBLICAS sob /karate (sem login). Ficam FORA do
    // grupo autenticado (federation) — que é transparente, então também tem
    // segments[0]==="karate". Distinguimos pelos marcadores públicos:
    //   /karate/verify/[token]           → verify
    //   /karate/carteirinha/[token]      → carteirinha virtual (link compartilhável, PR#416/#417)
    //   /karate/claim?t=…                → claim (F0: criação da conta do dojô por convite)
    //   /karate/[slug]/praticante        → praticante (portal OTP)
    //   /karate/[slug]/p/[publicToken]   → p (perfil público reduzido)
    //   /karate/[slug]/inscricao/[id]    → inscricao
    //   /karate/[slug]/ranking           → ranking (embed público — Track E)
    //   /karate/roster-update/[token]    → portal do sensei (validação de quadro por token)
    //   /karate/roster-self/[token]      → auto-atendimento do próprio praticante (G1 item 7)
    //   /karate/pix/[token]              → pagamento PIX da cobrança (Fase F4/PIX)
    // As rotas do shell (dojos, eventos, financeiro, importacao, praticantes…)
    // nunca batem nesses marcadores.
    const onKaratePublic = segments[0] === "karate" && (
      segments[1] === "verify" ||
      segments[1] === "carteirinha" ||  // carteirinha virtual (link compartilhável, PR#416/#417)
      segments[1] === "claim" ||    // F0 (Canal B): claim da conta do dojô por convite (?t=) — pública, sem login
      segments[2] === "praticante" ||
      segments[2] === "p" ||
      segments[2] === "inscricao" ||
      segments[2] === "campeonato" ||
      segments[2] === "ranking" ||
      segments[2] === "consulta" ||
      segments[2] === "meus-certificados" ||
      segments[1] === "roster-update" ||
      segments[1] === "roster-self" ||
      segments[1] === "pix"          // página pública de pagamento PIX (Fase F4/PIX)
    );
    // 07/12/2026: /conectar?pedido=<id>, a autorização da conexão com o
    // ChatGPT. Sem sessão, a própria página mostra o login da Aura no palco
    // e volta ao consentimento; o bloqueio (teste grátis, pausa) vem do
    // backend no pedido. Nada de redirect daqui (nem verificação de e-mail
    // nem checkout): o pedido vence em 10 minutos.
    const onConectar = segments[0] === "conectar";
    // 30/12/2026: /manda-foto/<token>, a página que o código do computador abre
    // no celular para mandar as fotos. Sem login: o token vale 24 horas.
    const onMandaFoto = segments[0] === "manda-foto";
    if (onInvite || onPublicDental || onPublicReport || onPublicQrTable || onPublicCardapio || onVitrinePublica || onPublicApproval || onPublicOrcamento || onPublicTrack || onPublicMesa || onKaratePublic || onConectar || onMandaFoto) return;

    const onDentalClinic = segments[0] === "dental";
    const onFoodSalao    = segments[0] === "food";
    // 2026-05-25 (hotfix Sheid Mania): Studio também tem porta dedicada
    // /studio/(estudio) com shell próprio (navy + magenta).
    const onStudio       = segments[0] === "studio";

    const isOdonto = (company as any)?.vertical_active === "odonto";
    const isFood   = (company as any)?.vertical_active === "food";
    // 17/11/2026 (p-189): a casa no Negócio (utils/personalizados) leva ao
    // shell Negócio mesmo quem foi Studio. Trava PERSONALIZADOS_LIBERADO
    // em false: igual a antes (só vertical_active === "studio").
    const isStudio = vaiParaOStudio(company as any);
    const isKarate = ["karate_federation", "karate_dojo"]
  .includes(((company as any)?.vertical_active ?? (company as any)?.vertical) as string);
    // 2026-07-17 (hotfix FPKT): federação de karatê tem checkout próprio
    // (KarateBillingGate, montado em app/karate/(federation)/_layout.tsx —
    // valor único R$169, sem seleção de plano). Historicamente dojô NÃO
    // tinha gate próprio e por isso ficava de fora desta exclusão (senão
    // as 104 empresas karate_dojo em produção ficariam sem cobrança
    // nenhuma se saíssem do redirect genérico sem ter pra onde ir).
    // F3c (19/07): dojô ganhou o gate dele (DojoBillingGate, montado em
    // app/karate/(dojo)/_layout.tsx — R$140, contrato próprio no mesmo
    // endpoint /billing/karate-gate) — agora as DUAS verticais saem do
    // checkout genérico.
    const karateVerticalKey = ((company as any)?.vertical_active ?? (company as any)?.vertical) as string;
    const isKarateFederation = karateVerticalKey === "karate_federation";
    const isKarateDojoVertical = karateVerticalKey === "karate_dojo";

    if (!token && !inAuth) {
      // tq-91 (24/10/2026): o link aberto sem sessão volta para esta tela
      // depois do login. Só caminho interno (utils/destinoDepoisDoLogin); o
      // botão Sair não deixa a tela de onde saiu como destino.
      guardarDestino(caminhoAtual());
      router.replace("/(auth)/login");
      return;
    }

    if (token && !isDemo && user && !emailVerified && !isInternalAura && !onVerify) {
      router.replace("/(auth)/verify-email");
      return;
    }

    // tq-91: entrou (login, cadastro ou e-mail confirmado) → volta para a
    // tela do link, se houver; senão, a casa da vertical. Karatê mantém a
    // entrada Shoji em /karate. Uma vertical que não é a da tela guardada
    // é corrigida pelos redirects logo abaixo, como sempre.
    const casa =
      isOdonto ? "/dental/(clinic)/hoje" :
      isFood   ? "/food/(salao)/mesas"   :
      isStudio ? "/studio/(estudio)"     :
      isKarate ? "/karate"               :
      "/(tabs)";
    const destinoDaEntrada = () => {
      if (isKarate) { limparDestino(); return casa; }
      return consumirDestino() || casa;
    };
    if (token && (emailVerified || isDemo || isInternalAura) && inAuth && !onVerify) {
      router.replace(destinoDaEntrada() as any);
      return;
    }
    if (token && (emailVerified || isInternalAura) && onVerify) {
      // 30/12/2026: conta criada por quem veio do ChatGPT começa em "Sua conta
      // está pronta". Com o envio desligado, a própria tela segue ao Painel.
      const destino = destinoDaEntrada();
      router.replace((destino === "/(tabs)" && veioDoChatgpt() ? ROTA_ENTRADA_CHATGPT : destino) as any);
      return;
    }

    if (token && (emailVerified || isDemo || isInternalAura) && isOdonto && inTabs && !onCheckout) {
      router.replace("/dental/(clinic)/hoje");
      return;
    }

    if (token && (emailVerified || isDemo || isInternalAura) && isFood && inTabs && !onCheckout) {
      router.replace("/food/(salao)/mesas");
      return;
    }

    // 2026-05-25 (hotfix Sheid Mania): mesma lógica para Studio.
    if (token && (emailVerified || isDemo || isInternalAura) && isStudio && inTabs && !onCheckout) {
      router.replace("/studio/(estudio)");
      return;
    }

    if (token && (emailVerified || isDemo || isInternalAura) && isKarate && inTabs && !onCheckout) {
      router.replace("/karate");
      return;
    }

    // 24/10/2026 (tq-86): o estado do muro sai de estadoDaLoja, com as datas
    // do atraso do objeto da empresa (/auth/me): em atraso, as telas pausam
    // no dia 7 e o Caixa no dia 14 (utils/muroDeAssinatura).
    const estadoDoMuro     = estadoDaLoja({ company, user, trialActive, isDemo, isStaff });
    // 2026-07-17 (hotfix FPKT) + F3c (19/07): federação E dojô de karatê são
    // excluídos do checkout genérico — cada um tem o gate próprio dele
    // (KarateBillingGate / DojoBillingGate, ver comentário acima). Sem essa
    // exclusão o redirect de 2026-06-18 (dispara em QUALQUER rota
    // autenticada) arranca o usuário de /karate antes do gate montar.
    const needsCheckout    = semAssinatura({ ...estadoDoMuro, isKarateFederation, isKarateDojoVertical });

    // 2026-06-18: removida a condição de rota (inTabs || onDentalClinic || …).
    // O redirect agora dispara de QUALQUER rota autenticada, incluindo /empresas.
    // Antes, usuário com billing inativo que chegava em /empresas ficava preso
    // sem nunca ser encaminhado ao checkout.
    //
    // 11/10/2026: no shell Negócio o Caixa fica vivo — sem assinatura, qualquer
    // outra tela leva ao Caixa, que mostra o aviso com o botão do checkout
    // (utils/muroDeAssinatura). Verticais com casa própria seguem no checkout.
    //
    // 24/10/2026 (tq-86): no dia 14 de atraso o Caixa também pausa e o shell
    // Negócio vai ao checkout, como as outras verticais.
    //
    // 11/11/2026 (p-105): o link do assento (/black-friday#assento ou
    // ?secao=assento) de quem não está em dia vai ao checkout com o motivo
    // (?de=assento): sem assinatura, com o Negócio marcado (nunca a Expansão);
    // em atraso, com o link da cobrança em aberto. Só o shell Negócio; Studio,
    // Odonto e Food seguem como estão (utils/linkDoAssento).
    if (token && needsCheckout) {
      const varejo = !isOdonto && !isFood && !isStudio && !isKarate;
      const caixaVivo = varejo && !caixaPausado(estadoDoMuro);
      const destino = varejo && pedeOAssento(segments, secaoDaBarraDeEndereco())
        ? destinoDoAssentoSemAssinatura({ emAtraso: faseDoAtraso(estadoDoMuro) !== null })
        : destinoSemAssinatura(segments, { caixaVivo });
      if (destino) { router.replace(destino as any); return; }
    }
  }, [token, user, company, isHydrated, isDemo, isStaff, trialActive, segments]);

  return (
    <>
      {mostrarCarregandoSessao(segments, isHydrated) || trocandoEmpresa ? <CarregandoSessao /> : <Slot />}
      {karateIntroPending && <KarateLoginTransition onDone={consumeKarateIntro} />}
    </>
  );
}

// Carregamento neutro enquanto a sessão é restaurada — sem formulário,
// sem "Bem-vindo de volta". Mesmo padrão de components/DashboardGuard.tsx.
function CarregandoSessao() {
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 12, padding: 20, backgroundColor: "#060816" }}>
      <ActivityIndicator size="large" color="#8b5cf6" />
    </View>
  );
}

export default function RootLayout() {
  // 26/05/2026 (fix critico): StudioThemeProvider envolve TUDO pra que
  // useStudioTokens()/useStudioTheme() funcionem nas telas /studio/*.
  // Antes nao estava montado — toggle de tema era no-op silencioso.
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <StudioThemeProvider>
          <AuthGuard />
          <LGPDConsent />
          <UpdateBanner />
          {/* ap-26: só no app para PC ("Nova versão pronta" + sinal de saúde). */}
          <AvisoDeAtualizacaoDesktop />
          {/* ap-29b: só no app para PC; cadastra o PC, sobe a fila e baixa a cópia local. */}
          <MotorOfflineDesktop />
          {/* 22/09/2026 (PWA Fase 2): aqui, e nao no _layout das abas, para
              alcancar Food, Odonto, Studio e Karate, que tem shell proprio. */}
          <GlobalOverlays />
        </StudioThemeProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
