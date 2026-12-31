import { nomeDaLojaDe } from "@/utils/nomeDaLoja";
import { useState, useCallback, useEffect, useRef, useMemo } from "react";
import {
  View, Text, ScrollView, StyleSheet, Pressable,
  ActivityIndicator, RefreshControl, useWindowDimensions,
  TextInput, Platform,
} from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { querNovoFiado } from "@/utils/checkinDestino";
import { clienteDaRota, rotaFichaNaLoja } from "@/utils/creditoOutraLoja";
import { clientesDoVencimento, detalheDoVencimento, parcelaDaRota, vencimentoDaRota } from "@/utils/crediarioLinks";
import { useCalendarioFinanceiro } from "@/hooks/useCalendarioFinanceiro";
import { isCustomerOverdue, statusDaCarteira } from "@/utils/creditOverdue";
import { detalheDoCliente, situacaoDoCliente } from "@/utils/crediarioSituacao";
import { SeloDaSituacao } from "@/components/crediario/ficha/SeloDaSituacao";
import { CorDaFicha } from "@/components/crediario/ficha/fichaStyles";
import { Colors, IS_DARK_MODE } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import { useAuthStore } from "@/stores/auth";
import { creditApi, valorAPagarParcela } from "@/services/creditApi";
import { request } from "@/services/api";
import { chavePixDoQr, diaMes, ROTA_DA_CHAVE_PIX_DO_QR } from "@/utils/crediarioCarne";
import { waApi, WA_CREDIARIO_TEMPLATES } from "@/services/waApi";
import { isWaErrorCode, mapWaError, waAutoBlockers } from "@/components/whatsapp/waGuards";
import { toast } from "@/components/Toast";
import type { AgingRow, CreditBalanceItem } from "@/services/creditApi";
import { CriarLancamentoModal } from "@/components/crediario/CriarLancamentoModal";
import { escolherRecentes } from "@/components/crediario/lancamento/calculos";
import { ClienteCrediarioModal } from "@/components/crediario/ClienteCrediarioModal";
import { ListaDaFicha, type ClienteDaLista } from "@/components/crediario/ficha/ListaDaFicha";
import { JANELA_DO_CELULAR, layoutDaFicha, posicaoNaLista, vizinhaNaLista } from "@/utils/crediarioFichaTela";
import { CobrancaPreviewModal } from "@/components/crediario/CobrancaPreviewModal";
import { useModelosDeMensagem, salvarSobre } from "@/hooks/useModelosDeMensagem";
import {
  MODELO_DE_RESERVA, chavePixDaMensagem, diasDeAtraso, modeloInicial, parcelaDaCobranca, preencher,
  primeiroNome, situacaoDaParcela,
  type DadosDaMensagem, type Situacao,
} from "@/utils/crediarioMensagem";
import { ParcelasDeHoje } from "@/components/crediario/ParcelasDeHoje";
import { AbrePeloLink } from "@/components/AbrePeloLink";
import { TelaDeUmaLoja } from "@/components/TelaDeUmaLoja";
import { MOD_ANOTAR, ROTA_ANOTAR } from "@/components/screens/crediario/links";
import { useVisibleModules } from "@/hooks/useVisibleModules";
import { valorDoLink } from "@/hooks/useLimparEndereco";
import { CreditoLivreTab } from "@/components/crediario/CreditoLivreTab";
import { GlassCard } from "@/components/GlassCard";
import { Button } from "@/components/Button";
import { Motion, Shadows, webTransition } from "@/constants/motion";
import { useCountUp } from "@/hooks/useCountUp";
import { FadeInUp } from "@/components/anim";
import { Skeleton } from "@/components/Skeleton";
import { ScreenHero, ScreenTabs } from "@/components/ScreenHero";
import { pluralize } from "@/utils/plural";
import { OlhoValores } from "@/components/OlhoValores";
import { useValoresOcultos } from "@/stores/valoresOcultos";

// ============================================================
// AURA. — Crediário (F2 do redesign — spec docs/crediario-redesign-spec.md §2.2)
//
// F2 (08/07/2026):
//  - Header enxuto (sem subtítulo) + Button unificado
//  - Hero GLASS unificado: 1 herói (count-up) + stats inline clicáveis
//    (Vencido/Clientes em atraso filtram a carteira) — some o trio de KPIs
//  - "Carteira por atraso": o mapa de risco É o filtro (barra + pills);
//    chips Com saldo/Em atraso/Em dia removidos (redundantes)
//  - Carteira: hover lift (web, aditivo — sem hover-reveal), pill colorida
//    de atraso, telefone sai da linha (vive na ficha), alvo WhatsApp 40px
//  - Entrada escalonada das seções (FadeInUp) + skeleton com pulse
//  - Fix display-side [ao vivo]: cliente overdue sem next_due_date mostrava
//    "Em atraso" + "—" na coluna de atraso; agora mostra pill "Em atraso"
//  Lógica preservada: busca debounce, A–Z, atraso-por-data, cobrança, modais.
//  refreshMe() no mount mantido (armadilha_plano_stale_jwt).
// F4.1 (09/07/2026): aderência ao modo claro — o hero usa gradiente denso
//  no light (feito p/ texto branco); cores do hero viraram theme-aware.
// ============================================================

var fmt = function(n: number) {
  return "R$ " + (Number(n) || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

// A1-FE: data de calendário não passa por new Date() (meia-noite UTC vira o
// dia anterior em São Paulo). QA 23/11/2026 (P1-6): o vencimento chega também
// como "2026-11-27T00:00:00.000Z" — só "YYYY-MM-DD" era tratado como data
// pura, e a prévia do Cobrar mandava "vence 26/11" para a cliente de uma
// parcela de 27/11. Agora é o mesmo diaMes da ficha (utils/crediarioCarne).
var fmtDate = function(iso: string) {
  return diaMes(iso);
};

/** Hoje em America/Sao_Paulo no formato YYYY-MM-DD (tz-safe). */
function todaySP(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
}

/** Dias de atraso a partir de next_due_date (0 se em dia / sem data). */
function daysLate(nextDue?: string | null): number {
  if (!nextDue) return 0;
  const due = nextDue.slice(0, 10);
  const today = todaySP();
  if (due >= today) return 0;
  const a = new Date(due + "T00:00:00Z").getTime();
  const b = new Date(today + "T00:00:00Z").getTime();
  return Math.max(0, Math.round((b - a) / 86400000));
}

/** Faixa de aging do cliente a partir dos dias de atraso (casa com AGING_ORDER). */
function agingBucket(dl: number): string {
  if (dl <= 0) return "a_vencer";
  if (dl <= 30) return "1_30_dias";
  if (dl <= 60) return "31_60_dias";
  if (dl <= 90) return "61_90_dias";
  return "acima_90";
}

/** Iniciais do cliente para o avatar. */
function initials(name: string): string {
  const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

// Atraso e "Conferir" da linha: utils/creditOverdue.ts (isCustomerOverdue,
// statusDaCarteira) — a mesma fonte da ficha, testada em
// __tests__/crediarioStatusDaCarteira.test.ts. O selo (Em dia / A vencer /
// Atrasado / A conferir) sai de utils/crediarioSituacao (25/11/2026).

/**
 * Data-base do aging. next_due_date é só "o próximo a vencer" — quem manda no
 * atraso é oldest_overdue_date (a mais antiga que a regra REALMENTE conta).
 * Sem ele, um cliente em atraso de 60 dias que já tem a próxima parcela do mês
 * seguinte caía em "Em dia" no mapa de risco.
 */
function overdueRefDate(cust: CreditBalanceItem & { oldest_overdue_date?: string | null; next_due_date?: string | null }): string | null {
  return cust.oldest_overdue_date ?? cust.next_due_date ?? null;
}

/**
 * Selo e subtítulo da linha da carteira (página e lista ao lado da ficha;
 * no consolidado multi-CNPJ a carteira é a mesma lista).
 */
function situacaoDaLinha(cust: CreditBalanceItem) {
  const situacao = situacaoDoCliente(cust as any);
  const conferir = statusDaCarteira(cust as any) === "conferir";
  // Dias só quando a regra chamou de atraso: dentro da carência não há "1 dias".
  const diasDeAtraso = situacao === "atrasado" ? daysLate(overdueRefDate(cust as any)) : 0;
  const detalhe = detalheDoCliente(situacao, {
    diasDeAtraso, conferirSaldo: conferir, aConferir: cust.to_review_count || 0, vencimento: cust.next_due_date,
  });
  return { situacao, detalhe, conferir };
}

const AGING_LABELS: Record<string, string> = {
  a_vencer: "Em dia", "1_30_dias": "1–30 dias",
  "31_60_dias": "31–60 dias", "61_90_dias": "61–90 dias", acima_90: "90+ dias",
};

// 25/11/2026 (cores por situação, mockup crediario-cores-e-movimento §3):
// todo atraso é vermelho, mais forte quanto mais antigo; o âmbar fica só para
// o que ainda vai vencer. Saíram o laranja e o vermelho literal do 90+.
const AGING_COLORS: Record<string, string> = {
  a_vencer: Colors.green, "1_30_dias": Colors.red,
  "31_60_dias": Colors.red, "61_90_dias": Colors.red, acima_90: Colors.red,
};
const AGING_OPACITY: Record<string, number> = {
  a_vencer: 1, "1_30_dias": 0.45, "31_60_dias": 0.65, "61_90_dias": 0.82, acima_90: 1,
};

const AGING_ORDER = ["a_vencer", "1_30_dias", "31_60_dias", "61_90_dias", "acima_90"];

const IS_WEB = Platform.OS === "web";

// F3 da ficha (23/11/2026): a ficha em tela cheia ocupa a área útil, como o
// Caixa (pdv.tsx): a viewport menos a barra do sininho (46 px).
const FICHA_ALTURA = IS_WEB ? ({ height: "calc(100vh - 46px)" } as any) : { flex: 1 };

// F4.1: no modo claro o Glass.heroGradSoft é um gradiente violeta DENSO
// (feito para texto branco, como no Painel) — os tokens ink/ink3/violet3
// invertem para cores escuras e perderiam contraste sobre ele.
const HERO_LABEL = IS_DARK_MODE ? Colors.violet3 : "rgba(255,255,255,0.9)";
const HERO_INK   = IS_DARK_MODE ? Colors.ink : "#ffffff";
const HERO_META  = IS_DARK_MODE ? Colors.ink3 : "rgba(255,255,255,0.75)";

type CobrancaPreviewState = {
  recipientName: string;
  phone: string;
  valorLabel?: string;
  valorDesc?: string;
  message: string;
  /**
   * Fase 6k — parcela que o envio pelo WhatsApp OFICIAL cobraria (a mais
   * antiga em aberto, a mesma que o texto do wa.me cita). Sem ela não há
   * o que enfileirar: o botão do canal oficial nem aparece.
   */
  installmentId?: string | null;
  /** Modelos (21/11/2026): os dados das variáveis e a situação da parcela. */
  dados: DadosDaMensagem;
  situacao: Situacao;
  /** Código Pix copia e cola (EMV) do valor cobrado. null = sem chave/sem valor. */
  pixCopiaECola: string | null;
};

type SortOrder = "balance" | "az";
/** F2: filtro único — "todos" | "atraso" (qualquer vencido) | faixa de aging. */
type FilterSel = "todos" | "atraso" | string;

// 25/11/2026 (movimento): o count-up do herói é o do app (hooks/useCountUp),
// a entrada das seções é o FadeInUp de components/anim e o skeleton é o
// components/Skeleton — os três respeitam o "menos movimento" do sistema.

// ── F2: stat inline do hero (clicável quando tem onPress) ──────────────
function HeroStat({ dot, label, value, sub, color, onPress, active }: {
  dot: string; label: string; value: string; sub?: string; color: string;
  onPress?: () => void; active?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? "button" : "text"}
      accessibilityLabel={`${label}: ${value}${onPress ? ". Toque para filtrar a carteira" : ""}`}
      style={({ hovered, pressed }: any) => [
        s.stat,
        active && s.statActive,
        onPress && (hovered || pressed) && ({
          transform: [{ translateY: -2 }],
          borderColor: Colors.border2,
          ...(IS_WEB ? ({ boxShadow: Shadows.soft } as any) : null),
        } as any),
        IS_WEB ? (webTransition(["transform", "box-shadow", "border-color"], Motion.base) as any) : null,
      ]}
    >
      <View style={[s.statDot, { backgroundColor: dot }]} />
      <View style={{ minWidth: 0 }}>
        <Text style={s.statLabel} numberOfLines={1}>{label}</Text>
        <Text style={[s.statValue, { color }]} numberOfLines={1}>{value}</Text>
        {!!sub && <Text style={s.statSub} numberOfLines={1}>{sub}</Text>}
      </View>
    </Pressable>
  );
}

/**
 * 28/12/2026 (pv-01): em "Todas as lojas" o Crediário entrou no menu, e a
 * carteira é de uma loja: pede a loja antes (o ?cliente=, ?receber= e ?novo=
 * do endereço vão junto). ?parcelas=hoje continua lendo o grupo inteiro; quem
 * chega por ele não é interrompido pela janela.
 */
export default function CrediarioScreen() {
  const params = useLocalSearchParams<{ parcelas?: string }>();
  const parcelas = valorDoLink(params.parcelas) === "hoje";
  const [veioVerParcelas] = useState(parcelas);
  return (
    <TelaDeUmaLoja
      mod="crediario"
      acao="abrir o Crediário"
      descricao="O Crediário mostra uma loja por vez."
      semPerguntar={veioVerParcelas}
      junto={<ParcelasDeHojePeloLink pedido={parcelas} />}
    >
      <Crediario />
    </TelaDeUmaLoja>
  );
}

function ParcelasDeHojePeloLink({ pedido }: { pedido: boolean }) {
  const { consolidatedView } = useAuthStore();
  const [aberta, setAberta] = useState(false);
  const fechar = useCallback(() => setAberta(false), []);
  return (
    <>
      {/* Em "Todas as lojas" não há plano de uma loja para olhar: vale a permissão
          de Vendas, e o servidor diz se alguma loja tem crediário. */}
      <AbrePeloLink
        pedido={pedido ? "parcelas" : null}
        limpar={["parcelas"]}
        mod={consolidatedView ? "vendas" : "crediario"}
        noConsolidado
        abrir={() => setAberta(true)}
      />
      {aberta && <ParcelasDeHoje onFechar={fechar} />}
    </>
  );
}

function Crediario() {
  const { company, refreshMe, consolidatedView } = useAuthStore();
  // Olho: só o que aparece na tela passa por m(). A mensagem de cobrança
  // (WhatsApp) usa fmt() direto — vai para o cliente com o valor real.
  const { m } = useValoresOcultos();
  const availableCompanies = useAuthStore((st) => st.availableCompanies);
  const companiesLoading = useAuthStore((st) => st.companiesLoading);
  const loadCompanies = useAuthStore((st) => st.loadCompanies);
  const switchCompany = useAuthStore((st) => st.switchCompany);
  const switching = useAuthStore((st) => st.switching);
  const params = useLocalSearchParams<{ cliente?: string; filtro?: string; novo?: string; vencimento?: string; parcela?: string; receber?: string; parcelas?: string }>();
  const qc = useQueryClient();
  const modulos = useVisibleModules();
  const [refreshing, setRefreshing] = useState(false);
  // Fase 2 do Credito Livre (02/08/2026): esta tela nao tinha abas -- era
  // uma coluna unica (hero -> carteira por atraso -> carteira). "Carteira"
  // continua sendo o default pra nao mudar o que o lojista ja faz aqui.
  const [activeTab, setActiveTab] = useState<"carteira" | "leads">("carteira");
  const [triggeringId, setTriggeringId] = useState<string | null>(null);
  const [showCriar, setShowCriar] = useState(false);
  // 19/10/2026 (tq-31): "Controlar fiado" no check-in chega com ?novo=1 e
  // abre o Novo lançamento. Na visão consolidada não abre (o lançamento é
  // de uma loja só). O parâmetro não é limpo no mount (montagem dupla: a
  // segunda montagem, a visível, precisa vê-lo); sai da URL ao fechar.
  const fiadoPeloParamRef = useRef(false);
  useEffect(() => {
    if (!querNovoFiado(params.novo) || consolidatedView) return;
    fiadoPeloParamRef.current = true;
    setShowCriar(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.novo]);
  function fecharCriar() {
    setShowCriar(false);
    if (fiadoPeloParamRef.current) {
      fiadoPeloParamRef.current = false;
      try { router.setParams({ novo: undefined } as any); } catch {}
    }
  }
  // doEndereco: aberta pelo ?cliente= (recarga, troca de loja), não por um toque.
  const [modalCust, setModalCust] = useState<{ id: string; name: string; doEndereco?: boolean } | null>(null);
  const [cobrancaPreview, setCobrancaPreview] = useState<CobrancaPreviewState | null>(null);

  // ── Cliente com dívida em outra loja do grupo (16/09/2026) ────────────
  // A ficha mostra "também deve na Villa Branca" com um botão que troca de
  // loja. No web a troca recarrega a página: o redirect pós-troca traz
  // ?cliente=<id> e a ficha reabre sozinha na loja nova.
  const accessibleCompanyIds = useMemo(
    () => (availableCompanies || []).map((c) => c.id),
    [availableCompanies],
  );
  useEffect(() => {
    if (!availableCompanies?.length && !companiesLoading) loadCompanies().catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // F3 (23/11/2026): ?cliente=<id> fica no endereço enquanto a ficha está
  // aberta (antes abria a ficha e era apagado): recarregar a página continua
  // nela, e o redirect da troca de loja (rotaFichaNaLoja) reabre a ficha na
  // loja nova. Sem o parâmetro, a ficha fecha.
  useEffect(() => {
    if (!company?.id) return;
    const cid = clienteDaRota(params.cliente);
    if (!cid) { setModalCust(null); return; }
    setModalCust((prev) => (prev?.id === cid ? prev : { id: cid, name: "", doEndereco: true }));
  }, [params.cliente, company?.id]);

  // 28/12/2026: ?parcela= acompanha ?cliente= (link do calendário) e a ficha
  // rola até ela. Abrir outra cliente ou fechar leva a parcela embora.
  const abrirFicha = useCallback((c: { id: string; name: string; parcela?: string | null }) => {
    setModalCust({ id: c.id, name: c.name });
    try { router.setParams({ cliente: c.id, parcela: c.parcela || undefined } as any); } catch {}
  }, []);
  const fecharFicha = useCallback(() => {
    setModalCust(null);
    try { router.setParams({ cliente: undefined, parcela: undefined } as any); } catch {}
  }, []);
  const parcelaAlvo = modalCust && modalCust.id === clienteDaRota(params.cliente)
    ? parcelaDaRota(params.cliente, params.parcela)
    : null;

  async function handleOpenInCompany(targetCompanyId: string, customerId: string) {
    const web = Platform.OS === "web" && typeof window !== "undefined";
    if (web) {
      try { window.sessionStorage.setItem("aura_post_switch_redirect", rotaFichaNaLoja(customerId)); } catch {}
    }
    try {
      // No celular não há reload: a ficha continua aberta e recarrega com a
      // empresa nova (companyId é chave das queries dela).
      await switchCompany(targetCompanyId);
    } catch {
      if (web) {
        try { window.sessionStorage.removeItem("aura_post_switch_redirect"); } catch {}
      }
      toast.error("Não conseguimos abrir a loja. Troque de loja no alto do menu.");
    }
  }

  // ── Refetch de plano no mount (combate armadilha_plano_stale_jwt) ──────
  useEffect(() => {
    refreshMe().catch(() => {});
  }, []);

  // ── Busca (DESIGN-38) ──────────────────────────────────────────────
  const [searchInput, setSearchInput] = useState("");
  const [searchQ, setSearchQ] = useState("");
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => { setSearchQ(searchInput.trim()); }, 300);
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current); };
  }, [searchInput]);

  const [sortOrder, setSortOrder] = useState<SortOrder>("balance");
  // F2: filtro único (todos | atraso | faixa de aging) — substitui chips + agingFilter.
  const [filterSel, setFilterSel] = useState<FilterSel>("todos");
  // F4 (29/09/2026): o atraso clicado no Financeiro chega com ?filtro=atraso.
  useEffect(() => {
    if (params.filtro !== "atraso") return;
    setFilterSel("atraso");
    try { router.setParams({ filtro: undefined } as any); } catch {}
  }, [params.filtro]);

  // 28/12/2026: "Ver as parcelas de 15/01 no Crediário" chega com
  // ?vencimento=AAAA-MM-DD. O filtro mora no endereço (recarregar mantém;
  // tirar limpa) e quem vence no dia sai da rota do calendário.
  const vencimento = vencimentoDaRota(params.vencimento);
  const vencQ = useCalendarioFinanceiro({
    start: vencimento || "", end: vencimento || "", enabled: !!vencimento && !!company?.id,
  });
  const doVencimento = useMemo(() => {
    // Trocando de dia, o hook segura o dia anterior até o novo chegar.
    if (!vencimento || !vencQ.data || vencQ.data.periodo.start !== vencimento) return null;
    const dia = (vencQ.data.crediario?.dias || []).find((d) => d.data === vencimento);
    return { n: dia?.n || 0, total: dia?.total || 0, clientes: clientesDoVencimento(dia?.parcelas) };
  }, [vencimento, vencQ.data]);
  // Chegar pelo link mostra o dia inteiro: a busca e o filtro de antes saem.
  useEffect(() => {
    if (!vencimento) return;
    setActiveTab("carteira");
    setFilterSel("todos");
    setSearchInput("");
  }, [vencimento]);
  const tirarVencimento = useCallback(() => {
    try { router.setParams({ vencimento: undefined } as any); } catch {}
  }, []);
  const buscandoVencimento = !!vencimento && !doVencimento && !vencQ.isError;

  const toggleFilter = useCallback((f: FilterSel) => {
    setFilterSel(prev => (prev === f ? "todos" : f));
  }, []);

  const { width } = useWindowDimensions();
  const isWide   = width > 720;
  const isNarrow = width < 500;

  // ── F3 (23/11/2026): ficha em tela cheia ──────────────────────────────
  // A casca sai da largura ÚTIL (ao lado do menu do app), medida no onLayout
  // da raiz; até medir, vale a janela. Celular e telas estreitas seguem com a
  // janela de sempre (até a F5).
  const [larguraUtil, setLarguraUtil] = useState(width);
  const layoutFicha = layoutDaFicha(larguraUtil, width);
  const fichaEmTela = !!modalCust && layoutFicha !== "janela";
  // A lista de baixo não desmonta (busca, filtro e ordem ficam); a rolagem
  // dela volta para onde estava quando a ficha fecha.
  const listaRef = useRef<ScrollView>(null);
  const rolagemDaLista = useRef(0);
  useEffect(() => {
    if (fichaEmTela) return;
    const y = rolagemDaLista.current;
    if (y <= 0) return;
    const raf = requestAnimationFrame(() => { try { listaRef.current?.scrollTo({ y, animated: false }); } catch {} });
    return () => cancelAnimationFrame(raf);
  }, [fichaEmTela]);

  const dashQ = useQuery({
    queryKey: ["credit-dashboard", company?.id],
    queryFn: () => creditApi.getDashboard(company!.id),
    enabled: !!company?.id,
    staleTime: 60_000,
  });

  const agingQ = useQuery({
    queryKey: ["credit-aging", company?.id],
    queryFn: () => creditApi.getAging(company!.id),
    enabled: !!company?.id,
    staleTime: 60_000,
  });

  const carteiraQ = useQuery({
    queryKey: ["credit-balances", company?.id, searchQ],
    queryFn: () => creditApi.listBalances(company!.id, { onlyOpen: true, q: searchQ || undefined }),
    enabled: !!company?.id,
    staleTime: 60_000,
    // QA 23/11 (P2): enquanto a busca nova carrega, fica a lista anterior —
    // a lista ao lado da ficha piscava "0 clientes" a cada letra.
    // Só da mesma loja (revisão #1360): trocar de loja não mostra a carteira
    // da outra enquanto carrega.
    placeholderData: (anterior, consultaAnterior) =>
      consultaAnterior?.queryKey?.[1] === company?.id ? anterior : undefined,
  });

  // 10/10/2026: config do canal digital — de onde sai a chave Pix do QR do
  // carnê. Mesma queryKey do useDigitalChannel (divide o cache com o Canal
  // Digital). retry curto: se falhar, a ficha só deixa de mostrar o aviso.
  const canalQ = useQuery({
    queryKey: ["digitalChannel", company?.id],
    queryFn: () => request<any>(`/companies/${company!.id}/digital-channel`),
    enabled: !!company?.id,
    staleTime: 60_000,
    retry: 1,
  });

  const rulesQ = useQuery({
    queryKey: ["credit-rules", company?.id],
    queryFn: () => creditApi.getCollectionRules(company!.id),
    enabled: !!company?.id,
    staleTime: 5 * 60_000,
  });

  // ── Fase 6k: o canal oficial só aparece se TUDO liberar ──────────────
  // Falhar aqui devolve null, e null bloqueia (waAutoBlockers → SEM_STATUS).
  // Nunca o contrário: mensagem paga não sai por omissão de campo.
  const waStatusQ = useQuery({
    queryKey: ["wa-status", company?.id],
    queryFn: () => waApi.getStatus(company!.id).catch(() => null),
    enabled: !!company?.id,
    staleTime: 5 * 60_000,
  });
  const waPodeOficial =
    waAutoBlockers(waStatusQ.data || null, { templateKeys: WA_CREDIARIO_TEMPLATES }).length === 0;

  /**
   * Enfileira UMA cobrança pelo número oficial (mensagem paga). O modal
   * já confirmou com o lojista; aqui só traduzimos a resposta — inclusive
   * `queued: false`, que é uma guarda do backend tendo funcionado.
   */
  const enviarCobrancaOficial = useCallback(async (installmentId: string) => {
    try {
      const res = await creditApi.triggerCollection(company!.id, installmentId, { channel: "whatsapp_auto" });
      return { queued: res?.queued === true, reason: res?.reason ?? null };
    } catch (e: any) {
      const code = e?.data?.code ?? e?.code ?? null;
      return {
        queued: false,
        erro: isWaErrorCode(code) ? mapWaError(e).message : (e?.data?.error || e?.message || "Não foi possível enviar agora."),
      };
    }
  }, [company?.id]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["credit-dashboard", company?.id] }),
      qc.invalidateQueries({ queryKey: ["credit-aging", company?.id] }),
      qc.invalidateQueries({ queryKey: ["credit-balances", company?.id, searchQ] }),
      qc.invalidateQueries({ queryKey: ["calendario-financeiro"] }),
    ]);
    setRefreshing(false);
  }, [company?.id, searchQ]);

  // Modelos de mensagem da LOJA ativa (multi-CNPJ: a chave leva o id).
  // Falhou a rota: o hook entrega os prontos da Aura embutidos no app.
  const modelosMsg = useModelosDeMensagem(company?.id);

  /**
   * Monta a prévia do Cobrar. `carne` (21/11/2026): o Cobrar do cartão de um
   * carnê cobra a parcela DAQUELE carnê (id null = grupo sem carnê). Antes
   * caía sempre na parcela mais antiga da cliente, de qualquer carnê.
   */
  const handleCobrar = useCallback(async (
    customerId: string, customerName: string, phone: string | null, carne?: { id: string | null },
  ) => {
    if (!phone) { toast.error("Cliente sem telefone cadastrado"); return; }
    setTriggeringId(customerId);
    try {
      const detail = await creditApi.getCustomerHistory(company!.id, customerId);
      const store  = nomeDaLojaDe(company) || "nossa loja";
      // Uma chave só: a do canal digital (a do código copia e cola e do QR)
      // quando existe; senão a da régua.
      const pixKey = chavePixDaMensagem(chavePixDoQr(canalQ), (rulesQ.data as any)?.pix_key);
      const nextDue = parcelaDaCobranca(detail.open_installments, carne);

      let valorLabel: string | undefined;
      let valorDesc: string | undefined;
      const dados: DadosDaMensagem = {
        nome: primeiroNome(customerName) || customerName,
        loja: store,
        saldo: fmt(detail.balance),
        pix: pixKey || null,
      };
      let situacao: Situacao = "a_vencer";

      if (nextDue) {
        const valor = valorAPagarParcela(nextDue);
        const atraso = diasDeAtraso(nextDue.due_date);
        // 25/11/2026: a parcela inteira (is_overdue do backend): dentro da
        // carência não é "em atraso", como na ficha.
        situacao = situacaoDaParcela(nextDue);
        const parcela = `${nextDue.installment_number}/${nextDue.total_installments}`;
        valorLabel = fmt(valor);
        // "vence 10/10" de parcela vencida era o defeito do texto antigo.
        valorDesc = situacao === "em_atraso"
          ? `Parcela ${parcela} · venceu ${fmtDate(nextDue.due_date)} · ${pluralize(atraso, "dia", "dias")} de atraso`
          : situacao === "vence_hoje"
            ? `Parcela ${parcela} · vence hoje`
            : atraso > 0
              // Na carência: não é atraso, mas a data já passou.
              ? `Parcela ${parcela} · venceu ${fmtDate(nextDue.due_date)}`
              : `Parcela ${parcela} · vence ${fmtDate(nextDue.due_date)}`;
        dados.valor = fmt(valor);
        dados.vencimento = fmtDate(nextDue.due_date);
        dados.parcela = parcela;
        dados.dias = atraso > 0 ? String(atraso) : null;
      } else {
        valorLabel = fmt(detail.balance);
      }

      // Pix copia e cola (21/11/2026): o código vai numa 2ª mensagem, só com
      // ele. Usa a chave do canal digital (a do QR do carnê). Sem chave
      // conhecida (null) nem pergunta; falhou: a prévia segue sem o código.
      let pixCopiaECola: string | null = null;
      if (chavePixDoQr(canalQ) !== null) {
        try {
          const pix = nextDue
            ? await creditApi.getInstallmentPix(company!.id, nextDue.id)
            : Number(detail.balance) > 0
              ? await creditApi.getFreePix(company!.id, customerId, Number(detail.balance))
              : null;
          pixCopiaECola = pix && pix.emv ? String(pix.emv) : null;
        } catch { pixCopiaECola = null; }
      }

      // Sem parcela (só saldo) abre no modelo do {saldo}; nunca texto vazio.
      const padrao = modeloInicial(modelosMsg.modelos, situacao, dados) || MODELO_DE_RESERVA;
      setCobrancaPreview({
        recipientName: customerName,
        phone,
        valorLabel,
        valorDesc,
        message: preencher(padrao.body, dados).texto,
        installmentId: nextDue?.id || null,
        dados,
        situacao,
        pixCopiaECola,
      });
    } catch {
      toast.error("Erro ao montar a cobrança");
    } finally {
      setTriggeringId(null);
    }
  }, [company?.id, nomeDaLojaDe(company), rulesQ.data, modelosMsg.modelos, canalQ]);

  const kpis = dashQ.data?.kpis;
  const aging: AgingRow[] = agingQ.data || [];
  const agingMap = Object.fromEntries(aging.map(r => [r.faixa, r]));
  const agingTotal = aging.reduce((s2, r) => s2 + Number(r.amount), 0) || 1;
  const hasOverdueAging = aging.some(r => r.faixa !== "a_vencer" && Number(r.amount) > 0);

  // Prefere portfolio_open_amount (carteira real: parcelado + à vista + avulsos).
  // Fallbacks para total_open de /balances e total_open_amount do dashboard.
  const totalOpen = kpis?.portfolio_open_amount ?? carteiraQ.data?.total_open ?? kpis?.total_open_amount ?? 0;
  const overdueAmount = kpis?.overdue_amount || 0;
  const heroValue = useCountUp(Number(totalOpen) || 0, 500);

  // Carteira: filtro único + ordenação.
  const carteiraRaw = carteiraQ.data?.customers || [];
  // 01/09/2026: a contagem de clientes com saldo tinha tres fontes e era
  // remontada em cada lugar que precisava dela (hero, cabecalho, rotulo de
  // acessibilidade). Uma so, e o pluralize cuida da concordancia.
  const customersOpen = Number(kpis?.customers_with_balance ?? carteiraQ.data?.customers_open ?? carteiraRaw.length) || 0;
  const carteira = [...carteiraRaw]
    .filter((c) => {
      if (vencimento && !doVencimento?.clientes.has(c.id)) return false;
      if (filterSel === "todos") return true;
      if (filterSel === "atraso") return isCustomerOverdue(c as any);
      // faixa de aging: "a_vencer" = em dia (quem está "a conferir" não é
      // em dia nem em atraso: só aparece em Todos); demais por dias de atraso
      if (filterSel === "a_vencer") return statusDaCarteira(c as any) === "em_dia";
      return isCustomerOverdue(c as any) && agingBucket(daysLate(overdueRefDate(c as any))) === filterSel;
    })
    .sort((a, b) => {
      if (sortOrder === "az") return a.name.localeCompare(b.name, "pt-BR");
      // padrão: maior atraso primeiro, depois saldo desc
      const la = daysLate(overdueRefDate(a as any));
      const lb = daysLate(overdueRefDate(b as any));
      if (la !== lb) return lb - la;
      return Number(b.balance) - Number(a.balance);
    });

  // 12/10/2026 (redesenho do Novo lançamento): "Recentes" do passo 1 saem
  // desta carteira, sem endpoint novo. Com a busca da tela ativa a carteira
  // vem filtrada; aí usa o cache da carteira sem filtro, se houver.
  const recentesDoLancamento = useMemo(() => {
    const base = searchQ
      ? qc.getQueryData<{ customers: CreditBalanceItem[] }>(["credit-balances", company?.id, ""])?.customers
      : carteiraQ.data?.customers;
    return escolherRecentes(base || []);
  }, [searchQ, carteiraQ.data, qc, company?.id]);

  const isLoading = dashQ.isLoading || agingQ.isLoading;

  // 28/12/2026 (atalho "Receber parcela" do Painel): /crediario?receber=1 chega
  // na busca de cliente, com a carteira inteira. Escolheu, a ficha abre com as
  // parcelas e o Receber de sempre. O foco espera a busca estar à vista.
  const buscaRef = useRef<TextInput>(null);
  const [irParaBusca, setIrParaBusca] = useState(false);
  const receberParcela = () => {
    setActiveTab("carteira");
    setFilterSel("todos");
    setSearchInput("");
    setIrParaBusca(true);
  };
  useEffect(() => {
    if (!irParaBusca || isLoading || !!modalCust || activeTab !== "carteira" || !buscaRef.current) return;
    setIrParaBusca(false);
    buscaRef.current.focus();
    if (IS_WEB) try { (buscaRef.current as any).scrollIntoView?.({ block: "center" }); } catch {}
  }, [irParaBusca, isLoading, modalCust, activeTab]);

  const pad = isWide ? 32 : 16;

  if (isLoading) {
    return (
      <ScrollView style={s.screen} contentContainerStyle={[s.content, { padding: pad }]}>
        <ScreenHero
          eyebrow="Relacionamento · fiado"
          title="Crediário"
          subtitle="Carregando a carteira…"
        />
        <GlassCard tone="gradient" style={{ padding: 22 }}>
          <Skeleton width={90} height={10} borderRadius={5} style={{ marginBottom: 12 }} />
          <Skeleton width={180} height={36} borderRadius={8} style={{ marginBottom: 16 }} />
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Skeleton width={120} height={44} borderRadius={11} />
            <Skeleton width={120} height={44} borderRadius={11} />
            <Skeleton width={120} height={44} borderRadius={11} />
          </View>
        </GlassCard>
      </ScrollView>
    );
  }

  const clearOrLabel = filterSel !== "todos" ? "toque de novo p/ limpar" : "toque numa faixa p/ filtrar";

  // Com o filtro de vencimento, a linha diz a parcela daquele dia e a ficha
  // abre nela.
  const parcelaDoDia = (id: string) => (vencimento && doVencimento?.clientes.get(id)?.parcelaId) || null;
  const detalheDaLinha = (id: string, detalhe: string) => {
    const doDia = vencimento ? doVencimento?.clientes.get(id) : null;
    return doDia ? detalheDoVencimento(doDia, m(fmt(doDia.total))) : detalhe;
  };

  // F3: a lista estreita ao lado da ficha usa a MESMA carteira da página
  // (busca, filtro e ordem); as setas andam nela.
  const idsDaLista = carteira.map((c) => c.id);
  const naLista = posicaoNaLista(idsDaLista, modalCust?.id ?? null);
  const irPara = (delta: 1 | -1) => {
    const id = vizinhaNaLista(idsDaLista, modalCust?.id ?? null, delta);
    const alvo = id ? carteira.find((c) => c.id === id) : null;
    return alvo ? () => abrirFicha({ id: alvo.id, name: alvo.name, parcela: parcelaDoDia(alvo.id) }) : undefined;
  };
  const clientesDaLista: ClienteDaLista[] = fichaEmTela
    ? carteira.map((cust) => {
        const { situacao, detalhe, conferir } = situacaoDaLinha(cust);
        return {
          id: cust.id,
          nome: cust.name,
          situacao,
          detalhe: detalheDaLinha(cust.id, detalhe),
          valor: conferir ? m(fmt(cust.open_installments || 0)) : m(fmt(cust.balance)),
        };
      })
    : [];

  const propsDaFicha = {
    companyId: company?.id || "",
    customerId: modalCust?.id || null,
    customerName: modalCust?.name || null,
    // A chave do QR do carnê é a do canal digital, NÃO a pix_key da régua
    // (essa só entra no texto da cobrança). undefined enquanto carrega ou
    // se a leitura falhar: a ficha só acusa "sem chave Pix" quando sabe.
    pixKey: chavePixDoQr(canalQ),
    storeName: nomeDaLojaDe(company) || null,
    onOpenSettings: () => { fecharFicha(); router.push(ROTA_DA_CHAVE_PIX_DO_QR as any); },
    onCobrar: handleCobrar,
    onChanged: () => {
      qc.invalidateQueries({ queryKey: ["credit-balances", company?.id] });
      qc.invalidateQueries({ queryKey: ["credit-dashboard", company?.id] });
      qc.invalidateQueries({ queryKey: ["credit-aging", company?.id] });
      // Receber ou mudar a data muda o calendário, o cartão do Painel e o
      // filtro de vencimento desta tela.
      qc.invalidateQueries({ queryKey: ["calendario-financeiro"] });
    },
    onClose: fecharFicha,
    abertaPeloEndereco: !!modalCust?.doEndereco,
    parcelaAlvo,
    cobrando: !!modalCust && triggeringId === modalCust.id,
    accessibleCompanyIds,
    onOpenInCompany: handleOpenInCompany,
    switchingCompany: switching,
  };

  return (
    <View style={{ flex: 1 }} onLayout={(e) => setLarguraUtil(e.nativeEvent.layout.width)}>
    {fichaEmTela && (
      <View style={FICHA_ALTURA} testID="crediario-ficha-em-tela">
        <ClienteCrediarioModal
          {...propsDaFicha}
          visible
          casca="tela"
          layout={layoutFicha === "larga" ? "larga" : "media"}
          navegacao={{ posicao: naLista.posicao, total: naLista.total, onAnterior: irPara(-1), onProxima: irPara(1) }}
          listaLateral={
            <ListaDaFicha
              clientes={clientesDaLista}
              selecionadaId={modalCust?.id ?? null}
              onEscolher={(id, nome) => abrirFicha({ id, name: nome, parcela: parcelaDoDia(id) })}
              onVoltar={fecharFicha}
              busca={searchInput}
              onBusca={setSearchInput}
              filtro={vencimento ? "vencimento" : filterSel}
              onFiltro={(f) => { if (vencimento) tirarVencimento(); setFilterSel(f); }}
              rotuloDaFaixa={vencimento ? `Vencimento ${diaMes(vencimento)}` : AGING_LABELS[filterSel] || null}
              carregando={carteiraQ.isLoading || buscandoVencimento}
            />
          }
        />
      </View>
    )}
    <ScrollView
      ref={listaRef}
      style={[s.screen, fichaEmTela && { display: "none" }]}
      contentContainerStyle={[s.content, { padding: pad }]}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.violet3} />}
      onScroll={fichaEmTela ? undefined : (e) => { rolagemDaLista.current = e.nativeEvent.contentOffset.y; }}
      scrollEventThrottle={64}
    >
      {/* ── Header (01/09/2026, QA onda 2 — cabeçalho unificado) ──
          A tela já tinha eyebrow + título próprios, quase o desenho certo.
          Agora é o MESMO componente das outras onze abas (ScreenHero), então
          a escala tipográfica e a altura passam a bater com /estoque,
          /clientes e /vendas em vez de chegar perto.

          Métricas do subtítulo: quanto está em aberto · quantos clientes
          devem · quanto já venceu. É a leitura de risco da carteira, e o
          vencido é o único que pede ação hoje — por isso carrega a cor. */}
      <ScreenHero
        eyebrow="Relacionamento · fiado"
        title="Crediário"
        live
        subtitle={
          <>
            {m(fmt(Number(totalOpen) || 0))} em aberto · {pluralize(customersOpen, "cliente com saldo", "clientes com saldo")}
            {overdueAmount > 0 ? (
              <Text style={{ color: Colors.red, fontWeight: "600" }}>{" · " + m(fmt(overdueAmount)) + " vencidos"}</Text>
            ) : (
              <Text style={{ color: Colors.green, fontWeight: "600" }}>{" · nada vencido"}</Text>
            )}
          </>
        }
        actions={
          <>
            <OlhoValores variant="botao" />
            {modulos.has(MOD_ANOTAR) && (
              <Button title="Anotar fiado" icon="edit" variant="secondary" onPress={() => router.push(ROTA_ANOTAR as any)} testID="crediario-anotar-fiado" />
            )}
            <Button
              title="Novo lançamento"
              icon="plus"
              variant="secondary"
              onPress={() => setShowCriar(true)}
            />
            <Button
              title=""
              icon="settings"
              variant="secondary"
              accessibilityLabel="Configurações do crediário"
              onPress={() => router.push("/crediario/settings" as any)}
              style={{ paddingHorizontal: 13, gap: 0 } as any}
            />
          </>
        }
      />

      {/* ── Abas: Carteira | Prontos pra comprar (Fase 2, 02/08/2026)
          01/09/2026: sublinhado -> pílula (ScreenTabs), como /vendas fez. ── */}
      <ScreenTabs
        tabs={[
          { key: "carteira", label: "Carteira" },
          { key: "leads", label: "Prontos pra comprar" },
        ]}
        active={activeTab}
        onSelect={(k) => setActiveTab(k as "carteira" | "leads")}
      />

      {activeTab === "leads" && (
        <CreditoLivreTab
          companyId={company?.id}
          consolidated={consolidatedView}
          onOpenCustomer={(c) => abrirFicha(c)}
        />
      )}

      {activeTab === "carteira" && (<>

      {/* ── Hero GLASS unificado: 1 herói + stats inline (F2) ── */}
      <FadeInUp>
        <GlassCard tone="gradient" style={{ padding: isNarrow ? 18 : 24, marginBottom: 14 }}>
          <Text style={s.heroLabel}>Em aberto · total</Text>
          <Text style={[s.heroValue, { fontSize: isNarrow ? 30 : 42 }]}>{m(fmt(heroValue))}</Text>
          <Text style={s.heroMeta}>
            {pluralize(customersOpen, "cliente com saldo em aberto", "clientes com saldo em aberto")}
          </Text>
          <View style={s.heroStats}>
            <HeroStat
              dot={Colors.red} color={Colors.red}
              label="Vencido" value={m(fmt(overdueAmount))}
              sub={pluralize(kpis?.overdue_count || 0, "parcela")}
              onPress={() => toggleFilter("atraso")}
              active={filterSel === "atraso"}
            />
            <HeroStat
              dot={Colors.green} color={Colors.green}
              label="Recebido no mês" value={m(fmt(kpis?.paid_this_month_amount || 0))}
              sub={pluralize(kpis?.paid_this_month_count || 0, "recebimento")}
            />
            <HeroStat
              dot={Colors.red} color={Colors.red}
              label="Clientes em atraso" value={String(kpis?.defaulting_customers ?? 0)}
              sub="com parcela vencida"
              onPress={() => toggleFilter("atraso")}
              active={filterSel === "atraso"}
            />
          </View>
        </GlassCard>
      </FadeInUp>

      {/* ── Carteira por atraso: o mapa É o filtro (F2) ── */}
      {aging.length > 0 && (
        <FadeInUp delay={60}>
          <GlassCard style={{ padding: 18, marginBottom: 16 }}>
            <View style={s.riskHead}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <View style={s.riskTick} />
                <Text style={s.riskTitle}>Carteira por atraso</Text>
              </View>
              <Text style={s.riskMeta}>{clearOrLabel}</Text>
            </View>

            <View style={s.stackBar}>
              {AGING_ORDER.map((faixa) => {
                const row = agingMap[faixa];
                const amt = row ? Number(row.amount) : 0;
                if (amt <= 0) return null;
                const pct = Math.max(2, Math.round((amt / agingTotal) * 100));
                const dimmed = filterSel !== "todos" && filterSel !== faixa && !(filterSel === "atraso" && faixa !== "a_vencer");
                return (
                  <Pressable
                    key={faixa}
                    onPress={() => toggleFilter(faixa)}
                    accessibilityRole="button"
                    accessibilityLabel={`${AGING_LABELS[faixa]}: ${m(fmt(amt))}, ${pluralize(row.count, "cliente")}. Toque para filtrar`}
                    style={({ hovered }: any) => [
                      {
                        width: (`${pct}%` as any),
                        backgroundColor: AGING_COLORS[faixa],
                        opacity: (AGING_OPACITY[faixa] ?? 1) * (dimmed ? 0.3 : 1),
                        borderRadius: 999,
                      },
                      hovered && ({ transform: [{ scaleY: 1.3 }] } as any),
                      IS_WEB ? (webTransition(["transform", "opacity"], Motion.base) as any) : null,
                    ]}
                  />
                );
              })}
            </View>

            <View style={s.pillRow}>
              <Pressable
                onPress={() => setFilterSel("todos")}
                style={({ hovered }: any) => [s.pill, filterSel === "todos" && s.pillActive, hovered && s.pillHover, IS_WEB ? (webTransition(["transform", "border-color", "background-color"], Motion.base) as any) : null]}
              >
                <Text style={[s.pillLabel, filterSel === "todos" && s.pillLabelActive]}>Todos</Text>
                <Text style={[s.pillAmount, filterSel === "todos" && s.pillLabelActive]}>{m(fmt(totalOpen))}</Text>
              </Pressable>

              {AGING_ORDER.map((faixa) => {
                const row = agingMap[faixa];
                if (!row || Number(row.amount) <= 0) return null;
                const on = filterSel === faixa;
                return (
                  <Pressable
                    key={faixa}
                    onPress={() => toggleFilter(faixa)}
                    style={({ hovered }: any) => [s.pill, on && s.pillActive, hovered && s.pillHover, IS_WEB ? (webTransition(["transform", "border-color", "background-color"], Motion.base) as any) : null]}
                  >
                    <View style={[s.pillDot, { backgroundColor: AGING_COLORS[faixa], opacity: AGING_OPACITY[faixa] ?? 1 }]} />
                    <Text style={[s.pillLabel, on && s.pillLabelActive]}>{AGING_LABELS[faixa]}</Text>
                    <Text style={[s.pillAmount, on && s.pillLabelActive]}>{m(fmt(row.amount))}</Text>
                  </Pressable>
                );
              })}

              {hasOverdueAging && (
                <Pressable
                  onPress={() => toggleFilter("atraso")}
                  style={({ hovered }: any) => [s.pill, filterSel === "atraso" && s.pillActive, hovered && s.pillHover, IS_WEB ? (webTransition(["transform", "border-color", "background-color"], Motion.base) as any) : null]}
                >
                  <View style={[s.pillDot, { backgroundColor: Colors.red }]} />
                  <Text style={[s.pillLabel, filterSel === "atraso" && s.pillLabelActive]}>Em atraso · todos</Text>
                </Pressable>
              )}
            </View>
          </GlassCard>
        </FadeInUp>
      )}

      {/* ── Toolbar enxuta: busca + A–Z (F2: chips de estado saíram) ── */}
      <View style={s.toolbar}>
        <View style={s.searchBox}>
          <Icon name="search" size={14} color={Colors.ink3} />
          <TextInput
            ref={buscaRef}
            style={s.searchInput}
            placeholder="Buscar cliente…"
            placeholderTextColor={Colors.ink3}
            value={searchInput}
            onChangeText={setSearchInput}
            returnKeyType="search"
            autoCorrect={false}
            autoCapitalize="none"
            clearButtonMode="while-editing"
          />
          {searchInput.length > 0 && Platform.OS !== "ios" && (
            <Pressable onPress={() => setSearchInput("")} hitSlop={8}>
              <Icon name="x" size={13} color={Colors.ink3} />
            </Pressable>
          )}
        </View>
        <Pressable
          onPress={() => setSortOrder(p => p === "az" ? "balance" : "az")}
          style={({ hovered }: any) => [s.chip, sortOrder === "az" && s.chipActive, hovered && s.pillHover, IS_WEB ? (webTransition(["transform", "border-color"], Motion.base) as any) : null]}
        >
          <Text style={[s.chipText, sortOrder === "az" && s.chipTextActive]}>A–Z</Text>
        </Pressable>
      </View>

      {/* ── Filtro de vencimento (28/12/2026): à vista e com um toque para tirar ── */}
      {!!vencimento && (
        <View style={s.vencRow}>
          <Pressable
            onPress={tirarVencimento}
            accessibilityRole="button"
            accessibilityLabel={`Tirar o filtro do vencimento ${diaMes(vencimento)}`}
            testID="crediario-filtro-vencimento"
            style={({ hovered }: any) => [s.pill, s.pillActive, s.vencPill, hovered && s.pillHover, IS_WEB ? (webTransition(["transform", "border-color"], Motion.base) as any) : null]}
          >
            <Icon name="calendar" size={13} color={Colors.violet3} />
            <Text style={[s.pillLabel, s.pillLabelActive]}>{`Vencimento ${diaMes(vencimento)}`}</Text>
            {!!doVencimento && doVencimento.n > 0 && (
              <Text style={[s.pillAmount, s.pillLabelActive]}>{`${pluralize(doVencimento.n, "parcela")} · ${m(fmt(doVencimento.total))}`}</Text>
            )}
            <Icon name="x" size={13} color={Colors.violet3} />
          </Pressable>
        </View>
      )}

      {/* ── Carteira ── */}
      <FadeInUp delay={120}>
        <GlassCard style={{ overflow: "hidden" }}>
          <View style={s.tableHeadRow}>
            <Text style={[s.th, { flex: 1 }]}>Cliente</Text>
            <Text style={[s.th, s.thRight, { width: 110 }]}>Saldo</Text>
            {isWide && <Text style={[s.th, { width: 110 }]}>Situação</Text>}
            <Text style={[s.th, s.thRight, { width: isWide ? 96 : 64 }]}>Ações</Text>
          </View>

          {vencimento && vencQ.isError ? (
            <View style={{ paddingVertical: 32, paddingHorizontal: 16, alignItems: "center", gap: 14 }}>
              <Text style={[s.emptyText, { textAlign: "center" }]}>Não foi possível buscar as parcelas deste vencimento agora.</Text>
              <Button title="Tentar de novo" variant="secondary" onPress={() => { vencQ.refetch(); }} />
            </View>
          ) : carteiraQ.isLoading || buscandoVencimento ? (
            <View style={{ padding: 16 }}>
              {[0, 1, 2].map(i => <Skeleton key={i} width="100%" height={16} borderRadius={6} style={{ marginBottom: 12 }} />)}
            </View>
          ) : carteira.length === 0 ? (
            <View style={{ paddingVertical: 32, alignItems: "center", gap: 14 }}>
              <Text style={s.emptyText}>
                {searchQ ? `Nenhum cliente encontrado para "${searchQ}".`
                  : vencimento ? `Nenhuma parcela a receber com vencimento em ${diaMes(vencimento)}.`
                  : filterSel === "atraso" ? "Nenhum cliente em atraso. 🎉"
                  : filterSel !== "todos" ? `Nenhum cliente na faixa ${AGING_LABELS[filterSel] || filterSel}.`
                  : "Nenhum cliente com saldo em aberto."}
              </Text>
              {!searchQ && !vencimento && filterSel === "todos" && (
                <Button title="Novo lançamento" icon="plus" variant="secondary" onPress={() => setShowCriar(true)} />
              )}
            </View>
          ) : (
            carteira.map((cust) => {
              // 25/11/2026: um selo por linha (utils/crediarioSituacao, a
              // mesma regra da ficha e da lista ao lado dela). Parcela aberta
              // sem dívida no razão mostra o valor das parcelas.
              const { situacao, detalhe: detalheDaSituacao, conferir } = situacaoDaLinha(cust);
              const detalhe = detalheDaLinha(cust.id, detalheDaSituacao);
              const overdue = situacao === "atrasado";
              return (
                <Pressable
                  key={cust.id}
                  onPress={() => abrirFicha({ id: cust.id, name: cust.name, parcela: parcelaDoDia(cust.id) })}
                  accessibilityRole="button"
                  accessibilityLabel={`Abrir ficha de ${cust.name}, saldo ${m(fmt(cust.balance))}`}
                  style={({ hovered, pressed }: any) => [
                    s.row,
                    (hovered || pressed) && ({
                      backgroundColor: Colors.violetD,
                      ...(IS_WEB ? ({ transform: [{ translateY: -1 }], boxShadow: Shadows.soft } as any) : null),
                    } as any),
                    IS_WEB ? (webTransition(["background-color", "transform", "box-shadow"], Motion.fast) as any) : null,
                  ]}
                >
                  {/* Cliente: avatar + nome + status (F2: telefone saiu — vive na ficha) */}
                  <View style={s.rowClient}>
                    <View style={[s.avatar, { backgroundColor: overdue ? Colors.red : Colors.violet3 }]}>
                      <Text style={s.avatarText}>{initials(cust.name)}</Text>
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={s.rowName} numberOfLines={1}>{cust.name}</Text>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 2 }}>
                        {!isWide && <SeloDaSituacao situacao={situacao} testID={`crediario-linha-selo-${cust.id}`} />}
                        {!!detalhe && <Text style={[s.rowMeta, { flexShrink: 1 }]} numberOfLines={1}>{detalhe}</Text>}
                      </View>
                    </View>
                  </View>

                  {/* Saldo */}
                  <Text style={[s.rowBalance, { width: 110, color: overdue ? CorDaFicha.vermelhoTexto : Colors.ink }]} numberOfLines={1}>
                    {conferir ? m(fmt(cust.open_installments || 0)) : m(fmt(cust.balance))}
                  </Text>

                  {/* Situação (desktop): o selo substitui ponto + texto e a pílula de atraso */}
                  {isWide && (
                    <View style={{ width: 110 }}>
                      <SeloDaSituacao situacao={situacao} testID={`crediario-linha-selo-${cust.id}`} />
                    </View>
                  )}

                  {/* Ações — alvo 40px + hover glow */}
                  <View style={[s.rowActions, { width: isWide ? 96 : 64 }]}>
                    <Pressable
                      disabled={triggeringId === cust.id}
                      onPress={() => handleCobrar(cust.id, cust.name, cust.phone)}
                      accessibilityRole="button"
                      accessibilityLabel={`Cobrar ${cust.name} no WhatsApp`}
                      hitSlop={4}
                      style={({ hovered, pressed }: any) => [
                        s.actBtn,
                        triggeringId === cust.id && { opacity: 0.4 },
                        (hovered || pressed) && ({
                          transform: [{ translateY: -2 }],
                          ...(IS_WEB ? ({ boxShadow: Shadows.glowGreen } as any) : null),
                        } as any),
                        IS_WEB ? (webTransition(["transform", "box-shadow"], Motion.fast) as any) : null,
                      ]}
                    >
                      {triggeringId === cust.id
                        ? <ActivityIndicator size="small" color={Colors.green} />
                        : <Icon name="whatsapp" size={16} color={Colors.green} />}
                    </Pressable>
                    <Icon name="chevron_right" size={15} color={Colors.ink3} />
                  </View>
                </Pressable>
              );
            })
          )}
        </GlassCard>
      </FadeInUp>

      {carteira.length > 0 && (
        <Text style={s.footerCount}>
          {carteira.length} cliente{carteira.length !== 1 ? "s" : ""}
          {" · "}
          {vencimento ? `vencimento ${diaMes(vencimento)}`
            : filterSel === "atraso" ? "em atraso (toque na pill p/ limpar)"
            : filterSel !== "todos" ? `faixa ${AGING_LABELS[filterSel] || filterSel} (toque p/ limpar)`
            : sortOrder === "az" ? "ordem alfabética" : "maior atraso primeiro"}
        </Text>
      )}

      </>)}

      <AbrePeloLink pedido={valorDoLink(params.receber) === "1" ? "receber" : null} limpar={["receber"]} mod="crediario" abrir={receberParcela} />
      {/* /crediario?parcelas=hoje: a janela das parcelas que vencem hoje. */}
      <ParcelasDeHojePeloLink pedido={valorDoLink(params.parcelas) === "hoje"} />

      <CriarLancamentoModal visible={showCriar} onClose={fecharCriar} recentes={recentesDoLancamento} />

      {/* F5 (23/11/2026): no celular (janela ≤ 768 px) a ficha é página
          inteira (era folha de 94%). Computador com a janela estreita ao lado
          do menu continua com o diálogo de 700 px. Na tela larga e média a
          ficha está acima. */}
      {!fichaEmTela && (
        <ClienteCrediarioModal {...propsDaFicha} visible={!!modalCust} casca={width > JANELA_DO_CELULAR ? "janela" : "pagina"} />
      )}

      {cobrancaPreview && (
        <CobrancaPreviewModal
          visible={!!cobrancaPreview}
          recipientName={cobrancaPreview.recipientName}
          phone={cobrancaPreview.phone}
          valorLabel={cobrancaPreview.valorLabel}
          valorDesc={cobrancaPreview.valorDesc}
          initialMessage={cobrancaPreview.message}
          podeEnviarOficial={waPodeOficial && !!cobrancaPreview.installmentId}
          onEnviarOficial={
            cobrancaPreview.installmentId
              ? () => enviarCobrancaOficial(cobrancaPreview.installmentId as string)
              : undefined
          }
          onClose={() => setCobrancaPreview(null)}
          modelos={modelosMsg.modelos}
          modelosDaAura={modelosMsg.daAura}
          limiteDeModelos={modelosMsg.limite}
          dados={cobrancaPreview.dados}
          situacao={cobrancaPreview.situacao}
          pixCopiaECola={cobrancaPreview.pixCopiaECola}
          onGerenciarModelos={() => {
            setCobrancaPreview(null);
            fecharFicha();
            router.push("/crediario/settings" as any);
          }}
          onSalvarModelo={async (como, base, m) => {
            const salvo = como === "novo"
              ? await modelosMsg.criar({ name: m.name, body: m.body, situation: m.situation })
              : await salvarSobre(modelosMsg, base, m);
            toast.success("Modelo salvo.");
            return salvo;
          }}
        />
      )}
    </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1 },
  // Fase 2: abas Carteira | Credito livre. Mesmo visual da tab bar de
  // /vendas (sublinhado violeta), pra nao inventar um terceiro padrao.
  content: { paddingBottom: 48, maxWidth: 1040, alignSelf: "center", width: "100%" },

  // Header

  // Hero (glass gradient) — F4.1: cores theme-aware p/ contraste no claro
  heroLabel: { fontSize: 10, fontWeight: "800", color: HERO_LABEL, letterSpacing: 1.4, textTransform: "uppercase" },
  heroValue: { fontWeight: "800", color: HERO_INK, letterSpacing: -1, marginTop: 10, marginBottom: 4, fontVariant: ["tabular-nums"] as any },
  heroMeta: { fontSize: 12, color: HERO_META, marginBottom: 16 },
  heroStats: { flexDirection: "row", gap: 10, flexWrap: "wrap" },
  stat: {
    flexDirection: "row", alignItems: "center", gap: 9,
    paddingVertical: 9, paddingHorizontal: 14, borderRadius: 12,
    backgroundColor: Colors.bg2, borderWidth: 1, borderColor: Colors.border,
    minHeight: 44,
  },
  statActive: { borderColor: Colors.violet2, backgroundColor: Colors.violetD },
  statDot: { width: 8, height: 8, borderRadius: 4 },
  statLabel: { fontSize: 9.5, fontWeight: "800", letterSpacing: 0.8, textTransform: "uppercase", color: Colors.ink3 },
  statValue: { fontSize: 15, fontWeight: "700", fontVariant: ["tabular-nums"] as any },
  statSub: { fontSize: 10, color: Colors.ink3, marginTop: 1 },

  // Carteira por atraso (risco = filtro)
  riskHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 14 },
  riskTick: { width: 4, height: 14, borderRadius: 2, backgroundColor: Colors.violet3 },
  riskTitle: { fontSize: 11.5, fontWeight: "800", color: Colors.ink2, letterSpacing: 0.3 },
  riskMeta: { fontSize: 11, color: Colors.ink3 },
  stackBar: { flexDirection: "row", height: 14, borderRadius: 999, backgroundColor: Colors.bg4, gap: 2 },
  pillRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 14 },
  pill: {
    flexDirection: "row", alignItems: "center", gap: 7,
    paddingHorizontal: 13, paddingVertical: 8, borderRadius: 999,
    borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.bg2,
    minHeight: 36,
  },
  pillActive: { borderColor: Colors.violet2, backgroundColor: Colors.violetD },
  pillHover: { transform: [{ translateY: -1 }], borderColor: Colors.border2 },
  pillDot: { width: 8, height: 8, borderRadius: 4 },
  pillLabel: { fontSize: 12, fontWeight: "600", color: Colors.ink2 },
  pillLabelActive: { color: Colors.violet3 },
  pillAmount: { fontSize: 12, fontWeight: "800", color: Colors.ink, fontVariant: ["tabular-nums"] as any },

  // Toolbar
  toolbar: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 14, flexWrap: "wrap" },
  searchBox: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: Colors.bg3, borderRadius: 11, borderWidth: 1, borderColor: Colors.border, paddingHorizontal: 12, paddingVertical: 9, flex: 1, minWidth: 220, maxWidth: 360 },
  searchInput: { flex: 1, fontSize: 13, color: Colors.ink, outlineStyle: "none" } as any,
  vencRow: { flexDirection: "row", marginTop: -4, marginBottom: 14 },
  vencPill: { minHeight: 44, flexWrap: "wrap" },
  chip: { paddingHorizontal: 13, paddingVertical: 9, borderRadius: 11, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.bg3 },
  chipActive: { borderColor: Colors.violet3, backgroundColor: Colors.violetD },
  chipText: { fontSize: 12, fontWeight: "700", color: Colors.ink3 },
  chipTextActive: { color: Colors.violet3 },

  // Table
  tableHeadRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 18, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: Colors.border },
  th: { fontSize: 10, fontWeight: "800", color: Colors.ink3, letterSpacing: 0.8, textTransform: "uppercase" },
  thRight: { textAlign: "right" },

  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 18, paddingVertical: 13, borderBottomWidth: 1, borderBottomColor: Colors.border2 },
  rowClient: { flex: 1, flexDirection: "row", alignItems: "center", gap: 12, minWidth: 0 },
  avatar: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
  avatarText: { color: "#fff", fontWeight: "800", fontSize: 13 },
  rowName: { fontSize: 14, fontWeight: "600", color: Colors.ink },
  rowMeta: { fontSize: 11, color: Colors.ink3 },
  rowBalance: { fontSize: 14, fontWeight: "800", textAlign: "right", fontVariant: ["tabular-nums"] as any },
  rowActions: { flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 10 },
  actBtn: { width: 40, height: 40, borderRadius: 11, backgroundColor: "rgba(52,211,153,0.12)", borderWidth: 1, borderColor: "rgba(52,211,153,0.35)", alignItems: "center", justifyContent: "center" },

  footerCount: { fontSize: 11, color: Colors.ink3, textAlign: "right", marginTop: 10 },
  emptyText: { fontSize: 13, color: Colors.ink3 },
});
