// ============================================================
// AURA. — PDV · OpenCloseCashModal
//
// Modal único que cobre Abrir e Fechar Caixa.
//
// 08/05/2026: Fix overlay position fixed (web) + employee/owner role.
// 08/05/2026 hotfix: FK opened_by_employee_id null quando !isOwner.
//
// 15/05/2026 (Davi Calçados): refator pra cobrir monitor 13/14 (1366×768
// @ 125% scale). Antes: stepFooter dentro de ScrollView → em telas
// pequenas com conteúdo grande (lista de funcionários, KPIs de fechamento)
// o botão Confirmar/Avançar saía abaixo da fold e não dava pra scrollar
// até ele de forma intuitiva. Agora: cada step retorna { body, footer } e
// renderizamos body dentro da ScrollView e footer fora (sticky). Paddings
// também foram tighten: header 18→14, body 20→16, gap 10→8.
//
// 30/10/2026 (sangria e suprimento, Aura-backend#944, mockup
// docs/mockups/sangria-no-caixa.html): o passo 1 do fechamento ganha o
// bloco "Dinheiro na gaveta" com "Retirar dinheiro" / "Reforçar troco" e a
// lista do dia (com "desfazer"). Tocar num botão troca o corpo do modal
// pelo formulário (valor + motivo), sem stepper; ao confirmar, volta ao
// passo 1 com o esperado já atualizado. A retirada não passa do que o
// sistema diz estar na gaveta. Backend antigo (sem a rota): as linhas
// novas não aparecem e o esperado é o de sempre.
//
// 16/11/2026 (mockup docs/mockups/fechamento-trocas.html): com troca na
// sessão, a tela de resultado mostra a conta de Vendas do período até
// Entradas no caixa e a lista das trocas, a mesma do relatório. Sem troca
// (ou backend sem `trocas`), a tela é a de sempre.
//
// 22/12/2026 (ap-37, decisão D7, só no app para PC): sem internet, abrir o
// caixa, retirar e reforçar vão para a fila do computador e aparecem na hora
// (marcados "guardado"). Fechar o caixa é só online: sem internet o passo 1
// avisa e o "Avançar" fica desligado; com internet, antes de fechar a fila
// inteira sobe (senão a retirada feita offline chegaria depois do fechamento).
// No navegador e no celular nada muda.
// ============================================================
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  View, Text, Pressable, StyleSheet, TextInput,
  ActivityIndicator, ScrollView,
} from "react-native";
import { Colors, IS_DARK_MODE } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import { caixaApi, type CaixaSessaoAtiva, type CaixaFechamentoFull } from "@/services/caixaApi";
import { employeesApi } from "@/services/api";
import { useAuthStore } from "@/stores/auth";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "@/components/Toast";
import { IS_WEB, webOnly } from "./types";
import { openCashClosePdf, type CashClosePaymentRow } from "@/utils/cashClosePdf";
import { formasDoFechamento } from "@/utils/formasDoFechamento";
import { VendasPorForma } from "./VendasPorForma";
import { ROTULO_VALE_VENDIDO, TEXTOS_DO_VALE_NO_FECHAMENTO, valeVendidoNoFechamento } from "@/utils/valePresentePapel";
import { VendasDeOutraData } from "./VendasDeOutraData";
import { esperadoNaGaveta, podeRetirar, rotuloDoMovimento, type TipoDeMovimento } from "@/utils/caixaMovimentos";
import { ehDesktop } from "@/lib/desktop";
import { uuidV7 } from "@/lib/offline/fila";
import { MOTIVO_SEM_INTERNET, precisaDeInternet } from "@/lib/offline/conexaoDoCaixa";
import {
  abrirCaixaPelaFila, encerrarCaixaDoComputador, enviarFilaAntesDeFechar, movimentoDoCaixaPelaFila,
} from "@/lib/offline/caixaPelaFila";
import { falhaDeConexao } from "@/utils/leituraRapida";
import { useConexaoDoCaixa } from "@/components/desktop/FaixaDeConexao";
import { useCaixaDoComputador } from "@/hooks/useCaixa";
import { AvisoDoCaixaSemInternet, TEXTOS_DO_CAIXA_SEM_INTERNET as TSI, mensagemDoCaixaRecusado } from "./AvisoDoCaixaSemInternet";
import {
  contaDoFechamento, linhasDaDiferenca, nomeComQuantidade, resumoDasTrocas, temTrocas, valeUsadoNoFechamento,
  valorDaDiferenca, valorDaLinhaDaConta, valorDoDevolvido, valorDoLevado,
} from "@/utils/trocasDoFechamento";

function toNum(v: unknown): number {
  if (v == null) return 0;
  if (typeof v === "number") return isFinite(v) ? v : 0;
  const n = parseFloat(String(v));
  return isFinite(n) ? n : 0;
}

const fmt = (v: unknown) => "R$ " + toNum(v).toFixed(2).replace(".", ",");

function parseMoeda(raw: string): number {
  const clean = (raw || "").replace(/[^\d,.-]/g, "").replace(",", ".");
  const n = parseFloat(clean);
  return isNaN(n) ? 0 : n;
}

function avatarColor(idx: number): string {
  const palette = [
    "linear-gradient(135deg, #ec4899, #8b5cf6)",
    "linear-gradient(135deg, #34d399, #06b6d4)",
    "linear-gradient(135deg, #fbbf24, #f97316)",
    "linear-gradient(135deg, #a78bfa, #6366f1)",
    "linear-gradient(135deg, #f87171, #c084fc)",
    "linear-gradient(135deg, #60a5fa, #34d399)",
  ];
  return palette[idx % palette.length];
}

function initials(name: string): string {
  const parts = (name || "").trim().split(/\s+/);
  if (parts.length === 0) return "??";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

type OpenStep = 1 | 2 | 3;
type CloseStep = 1 | 2 | 3 | 4;

type Props = {
  visible: boolean;
  companyId: string;
  companyName: string;
  companyCnpj?: string | null;
  sessaoAtiva: CaixaSessaoAtiva | null;
  onClose: () => void;
  onSuccess?: () => void;
};

// "Você" no seletor de responsável: abre em nome de quem está logado.
const VOCE_ID = "__voce__";

export function OpenCloseCashModal({
  visible, companyId, companyName, companyCnpj,
  sessaoAtiva, onClose, onSuccess,
}: Props) {
  const { user } = useAuthStore();

  const [openStep, setOpenStep] = useState<OpenStep>(1);
  const [selectedEmployee, setSelectedEmployee] = useState<{ id: string; name: string; role?: string | null } | null>(null);
  const [trocoInput, setTrocoInput] = useState("0,00");
  const [submittingOpen, setSubmittingOpen] = useState(false);

  const [closeStep, setCloseStep] = useState<CloseStep>(1);
  const [dinheiroInput, setDinheiroInput] = useState("");
  const [obsInput, setObsInput] = useState("");
  const [submittingClose, setSubmittingClose] = useState(false);
  const [closeResult, setCloseResult] = useState<CaixaFechamentoFull | null>(null);
  const [sessaoSnapshot, setSessaoSnapshot] = useState<CaixaSessaoAtiva | null>(null);

  // 30/10/2026 — retirada/reforço: qual formulário está aberto (null = nenhum).
  const [movimento, setMovimento] = useState<TipoDeMovimento | null>(null);
  const [movValorInput, setMovValorInput] = useState("");
  const [movMotivoInput, setMovMotivoInput] = useState("");
  const [submittingMov, setSubmittingMov] = useState(false);
  const [removendoMov, setRemovendoMov] = useState<string | null>(null);
  // ap-37: registros do computador que não subiram antes de fechar (null = não conferido).
  const [filaAoFechar, setFilaAoFechar] = useState<number | null>(null);
  const qc = useQueryClient();
  // ap-37 (só no app para PC): sem internet e o que está guardado no computador.
  const semInternet = precisaDeInternet(useConexaoDoCaixa());
  const doComputador = useCaixaDoComputador();

  useEffect(() => {
    if (!visible) {
      setOpenStep(1); setSelectedEmployee(null); setTrocoInput("0,00");
      setSubmittingOpen(false);
      setCloseStep(1); setDinheiroInput(""); setObsInput("");
      setSubmittingClose(false); setCloseResult(null); setSessaoSnapshot(null);
      setMovimento(null); setMovValorInput(""); setMovMotivoInput(""); setSubmittingMov(false); setRemovendoMov(null);
      setFilaAoFechar(null);
    }
  }, [visible]);

  useEffect(() => {
    if (sessaoAtiva) setSessaoSnapshot(sessaoAtiva);
  }, [sessaoAtiva]);

  // 23/11/2026: o status do caixa (useCaixa) pode ter até 60 s. Ao abrir o
  // fechamento, busca de novo para a prévia das formas e a gaveta trazerem
  // a venda que acabou de sair.
  const temSessaoAoAbrir = !!sessaoAtiva;
  useEffect(() => {
    if (visible && temSessaoAoAbrir) qc.invalidateQueries({ queryKey: ["caixa-status"] });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  // 14/11/2026 (pedido do Caio): quem abre o caixa escolhe o responsável
  // entre "Você" e as pessoas cadastradas (inclusive a vendedora criada no
  // Caixa pelo F2, que não tem login). Antes: dono via só a lista de
  // funcionários (sem ninguém cadastrado, travava com "Cadastre em Equipe",
  // tela que o Essencial nem tem) e funcionário logado só abria em nome
  // próprio. "Você" vai como responsável null (o backend grava quem está
  // logado); pessoa da lista vai como responsavel_employee_id.
  useEffect(() => {
    if (!visible || !user) return;
    setSelectedEmployee((atual) => atual || {
      id: VOCE_ID,
      name: (user as any).name || (user as any).email || "Você",
      role: null,
    });
  }, [visible, user]);

  const isAberto = !!sessaoAtiva;
  const mode: "abrir" | "fechar" = (closeResult || isAberto) ? "fechar" : "abrir";
  const sessaoEff: CaixaSessaoAtiva | null = sessaoAtiva || sessaoSnapshot;
  // ap-37: sessão aberta só neste computador (o servidor ainda não sabe dela).
  const sessaoSoAqui = !!(sessaoEff && (sessaoEff as any).guardada_no_computador);
  const guardados = doComputador ? doComputador.guardados : null;

  const { data: empData, isFetching: loadingEmployees } = useQuery({
    queryKey: ["employees", companyId],
    queryFn: () => employeesApi.list(companyId),
    enabled: !!companyId && visible && mode === "abrir",
    staleTime: 60_000,
  });
  const employees = useMemo(() => {
    // A ficha ligada a quem está logado já é o "Você" do topo da lista.
    return ((empData?.employees || []) as any[])
      .filter((e) => !(user && e.user_id && e.user_id === user.id))
      .map((e) => ({
        id: e.id as string,
        name: (e.name || "") as string,
        role: (e.role || null) as string | null,
      }));
  }, [empData, user]);

  // 30/10/2026 — as movimentações da sessão aberta. Backend antigo (rota
  // inexistente): a consulta falha, fica undefined e tudo abaixo cai nos
  // campos do status (também ausentes) = zeros, o esperado de sempre.
  const { data: movData } = useQuery({
    queryKey: ["caixa-movimentos", companyId],
    queryFn: () => caixaApi.movimentos.list(companyId),
    enabled: !!companyId && visible && mode === "fechar" && isAberto && !sessaoSoAqui,
    staleTime: 15_000,
    retry: 0,
  });
  // ap-37: + as retiradas e reforços guardados no computador (ainda não subiram).
  const movimentosDaSessao: (NonNullable<typeof movData>["movimentos"][number] & { guardado?: boolean })[] = [
    ...(sessaoSoAqui ? [] : movData?.movimentos || []),
    ...(guardados ? guardados.movimentos : []),
  ];
  const sangrias = (sessaoSoAqui ? 0 : toNum(movData?.sangrias ?? sessaoEff?.sangrias)) + (guardados ? guardados.sangrias : 0);
  const suprimentos = (sessaoSoAqui ? 0 : toNum(movData?.suprimentos ?? sessaoEff?.suprimentos)) + (guardados ? guardados.suprimentos : 0);

  const trocoInicial = toNum(sessaoEff?.troco_inicial);
  const vendasEmDinheiro = toNum(sessaoEff?.totais_ao_vivo?.dinheiro);
  const dinheiroEsperado = esperadoNaGaveta({ troco: trocoInicial, dinheiro: vendasEmDinheiro, suprimentos, sangrias });
  const movValor = parseMoeda(movValorInput);
  const movForaDoCaixa = movimento === "sangria" && movValor > 0 && !podeRetirar(movValor, dinheiroEsperado);
  const podeConfirmarMov = movValor > 0 && !movForaDoCaixa;
  const dinheiroContado = parseMoeda(dinheiroInput);
  const diferenca = dinheiroInput ? Math.round((dinheiroContado - dinheiroEsperado) * 100) / 100 : 0;
  const hasDigitedClose = dinheiroInput.length > 0;

  function handleCloseModal() {
    if (closeResult || mode === "abrir") onSuccess?.();
    onClose();
  }

  // 17/11/2026 (p-154): Esc fecha pelo mesmo caminho do X (atualiza o caixa
  // quando já abriu ou fechou). Gravando (abrir, fechar, sangria): espera.
  const escRef = useRef(handleCloseModal);
  escRef.current = handleCloseModal;
  const gravandoRef = useRef(false);
  gravandoRef.current = !!(submittingOpen || submittingClose || submittingMov);
  useEffect(() => {
    if (!visible || !IS_WEB || typeof window === "undefined") return;
    function aoTecla(e: KeyboardEvent) {
      if (e.key !== "Escape" || e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey) return;
      if (gravandoRef.current) return;
      e.preventDefault();
      escRef.current();
    }
    window.addEventListener("keydown", aoTecla);
    return () => window.removeEventListener("keydown", aoTecla);
  }, [visible]);

  async function handleAbrir() {
    if (submittingOpen) return;
    if (!selectedEmployee) { toast.error("Selecione o funcionário responsável"); return; }
    const troco = parseMoeda(trocoInput);
    if (troco < 0) { toast.error("Troco inválido"); return; }
    setSubmittingOpen(true);
    const responsavel = selectedEmployee.id === VOCE_ID ? null : selectedEmployee.id;
    // ap-37: no app para PC sem internet, o caixa abre no computador (fila).
    const pelaFila = async () => {
      let motivo: string | null = null; let msg: string | null = null;
      const r = await abrirCaixaPelaFila(
        { valorInicial: troco, operadorId: responsavel || (user as any)?.id || null, operadorNome: selectedEmployee.name },
        { companyId, userId: (user as any)?.id ?? null, aoRecusar: (m, t) => { motivo = m; msg = t; } },
      );
      if (!r) { toast.error(mensagemDoCaixaRecusado(motivo, msg)); return; }
      qc.invalidateQueries({ queryKey: ["caixa-do-computador"] });
      toast.success(TSI.abriuSemInternet);
      onSuccess?.(); onClose();
    };
    try {
      if (ehDesktop() && semInternet) { await pelaFila(); return; }
      await caixaApi.abrir(companyId, troco, responsavel);
      toast.success("Caixa aberto!");
      onSuccess?.(); onClose();
    } catch (err: any) {
      if (ehDesktop() && falhaDeConexao(err)) { await pelaFila(); return; }
      toast.error(err?.data?.error || err?.message || "Erro ao abrir o caixa");
    } finally { setSubmittingOpen(false); }
  }

  async function handleFechar() {
    if (submittingClose) return;
    if (!hasDigitedClose) { toast.error("Digite o valor contado"); return; }
    if (sessaoAtiva && !sessaoSnapshot) setSessaoSnapshot(sessaoAtiva);
    // ap-37 (D7): fechar é só online.
    if (ehDesktop() && semInternet) { toast.error(TSI.fecharSemInternet); return; }
    setSubmittingClose(true);
    try {
      // ap-37: a fila do computador sobe inteira antes de fechar.
      if (ehDesktop()) {
        const fila = await enviarFilaAntesDeFechar(companyId);
        if (fila.aberturaNaoSubiu) { toast.error(TSI.aberturaNaoSubiu); return; }
        // Sobrou algo (servidor pediu para esperar): avisa uma vez; o segundo toque fecha.
        if (fila.restantes > 0 && filaAoFechar === null) { setFilaAoFechar(fila.restantes); return; }
      }
      const res = await caixaApi.fechar(companyId, dinheiroContado, obsInput.trim() || undefined);
      if (ehDesktop()) {
        await encerrarCaixaDoComputador();
        qc.invalidateQueries({ queryKey: ["caixa-do-computador"] });
      }
      setCloseResult(res.fechamento); setCloseStep(4);
    } catch (err: any) {
      if (ehDesktop() && falhaDeConexao(err)) { toast.error(TSI.fecharSemInternet); return; }
      toast.error(err?.data?.error || err?.message || "Erro ao fechar o caixa");
    } finally { setSubmittingClose(false); }
  }

  // ap-36b: a chave desta sangria/suprimento. A mesma em toda tentativa do
  // mesmo tipo, valor e motivo até dar certo: se a online ficou sem resposta
  // e vai para a fila, a fila leva a chave e o servidor não conta duas vezes.
  // Mudou o valor ou o motivo: é outra retirada, outra chave.
  const chaveDoMovRef = useRef<{ de: string; chave: string } | null>(null);

  function abrirMovimento(tipo: TipoDeMovimento) {
    setMovimento(tipo); setMovValorInput(""); setMovMotivoInput("");
    chaveDoMovRef.current = null;
  }

  async function handleRegistrarMovimento() {
    if (!movimento || submittingMov) return;
    if (!(movValor > 0)) { toast.error("Digite o valor"); return; }
    if (movForaDoCaixa) { toast.error("O caixa só tem " + fmt(dinheiroEsperado) + " em dinheiro"); return; }
    setSubmittingMov(true);
    const tipo = movimento;
    const de = tipo + "|" + movValor + "|" + movMotivoInput.trim();
    if (!chaveDoMovRef.current || chaveDoMovRef.current.de !== de) chaveDoMovRef.current = { de, chave: uuidV7() };
    const chave = chaveDoMovRef.current.chave;
    // ap-37: no app para PC sem internet, vai para a fila do computador.
    // ap-36b: `chaveOnline` só quando a tentativa online foi feita.
    const pelaFila = async (chaveOnline: string | null) => {
      let motivo: string | null = null; let msg: string | null = null;
      const r = await movimentoDoCaixaPelaFila(
        { tipo, valor: movValor, motivo: movMotivoInput.trim() || null, chaveOnline },
        {
          companyId, sessaoOnlineId: sessaoSoAqui ? null : sessaoEff?.id ?? null, userId: (user as any)?.id ?? null,
          aoRecusar: (m, t) => { motivo = m; msg = t; },
        },
      );
      if (!r) { toast.error(mensagemDoCaixaRecusado(motivo, msg)); return; }
      toast.success(TSI.movimentoSemInternet(tipo === "sangria"));
      setMovimento(null); setMovValorInput(""); setMovMotivoInput("");
      chaveDoMovRef.current = null;
      qc.invalidateQueries({ queryKey: ["caixa-do-computador"] });
    };
    try {
      if (ehDesktop() && (semInternet || sessaoSoAqui)) { await pelaFila(null); return; }
      await caixaApi.movimentos.registrar(companyId, { tipo, valor: movValor, motivo: movMotivoInput.trim() || null }, chave);
      toast.success(tipo === "sangria" ? "Retirada registrada" : "Reforço registrado");
      setMovimento(null); setMovValorInput(""); setMovMotivoInput("");
      chaveDoMovRef.current = null;
      qc.invalidateQueries({ queryKey: ["caixa-movimentos", companyId] });
      onSuccess?.(); // o status do caixa (dinheiro_em_caixa) muda junto
    } catch (err: any) {
      if (ehDesktop() && falhaDeConexao(err)) { await pelaFila(chave); return; }
      toast.error(err?.data?.error || err?.message || "Não deu para registrar");
    } finally { setSubmittingMov(false); }
  }

  async function handleDesfazerMovimento(id: string) {
    if (removendoMov) return;
    if (ehDesktop() && semInternet) { toast.error(TSI.desfazerSemInternet); return; }
    setRemovendoMov(id);
    try {
      await caixaApi.movimentos.remover(companyId, id);
      toast.success("Desfeito");
      qc.invalidateQueries({ queryKey: ["caixa-movimentos", companyId] });
      onSuccess?.();
    } catch (err: any) {
      toast.error(err?.data?.error || err?.message || "Não deu para desfazer");
    } finally { setRemovendoMov(null); }
  }

  function handleDownloadPdf() {
    if (!closeResult) return;
    const operatorName = sessaoEff?.opened_by?.name || "Operador";
    const openedAtIso = sessaoEff?.opened_at || closeResult.closed_at || new Date().toISOString();
    // 23/11/2026: a mesma lista que a prévia mostra (utils/formasDoFechamento.ts).
    const paymentMix: CashClosePaymentRow[] = formasDoFechamento(closeResult);

    openCashClosePdf({
      companyName, companyCnpj: companyCnpj || null,
      operatorName, openedAtIso,
      closedAtIso: closeResult.closed_at || new Date().toISOString(),
      sessaoLabel: closeResult.sessao_label || undefined,
      salesCount: toNum(closeResult.sales_count),
      newCustomersCount: toNum(closeResult.new_customers_count),
      // 12/08/2026 — grossRevenue = VENDAS do período (fonte única
      // sales.total_amount), não as entradas no caixa. Fallback pro
      // total_geral quando o backend ainda não envia total_vendas.
      grossRevenue: closeResult.total_vendas != null ? toNum(closeResult.total_vendas) : toNum(closeResult.total_geral),
      entradasTotal: toNum(closeResult.total_geral),
      devolucoes: toNum(closeResult.total_devolucoes),
      taxaServico: toNum(closeResult.total_taxa_servico),
      valePresenteVendido: resultVale,
      valePresenteUsado: resultValeUsado,
      trocoInicial, vendasEmDinheiro,
      suprimentos: closeResult.total_suprimentos != null ? toNum(closeResult.total_suprimentos) : suprimentos,
      sangrias: closeResult.total_sangrias != null ? toNum(closeResult.total_sangrias) : sangrias,
      dinheiroEsperado: closeResult.dinheiro_esperado != null ? toNum(closeResult.dinheiro_esperado) : dinheiroEsperado,
      dinheiroContado: closeResult.dinheiro_contado != null ? toNum(closeResult.dinheiro_contado) : dinheiroContado,
      diferenca: closeResult.diferenca != null ? toNum(closeResult.diferenca) : diferenca,
      observacao: closeResult.observacao || obsInput.trim() || null,
      paymentMix,
      // 16/11/2026: só viram conta e seção no papel quando há troca.
      trocas: closeResult.trocas,
      trocasResumo: closeResult.trocas_resumo,
    });
  }

  if (!visible) return null;

  const panelWeb = webOnly({
    background: IS_DARK_MODE ? "rgba(18,10,35,0.97)" : "rgba(255,255,255,0.97)",
    backdropFilter: "blur(20px)",
    WebkitBackdropFilter: "blur(20px)",
    border: "1px solid rgba(124,58,237,0.30)",
    boxShadow: IS_DARK_MODE
      ? "0 24px 60px -10px rgba(0,0,0,0.70)"
      : "0 24px 60px -10px rgba(124,58,237,0.22)",
  });

  const headerIcon = mode === "abrir" ? "unlock" : movimento ? (movimento === "sangria" ? "arrow_up" : "arrow_down") : "lock";
  const headerColor = mode === "abrir" ? "#a78bfa" : movimento === "suprimento" ? Colors.green : "#fbbf24";
  const headerBg = mode === "abrir" ? "rgba(124,58,237,0.15)" : movimento === "suprimento" ? "rgba(52,211,153,0.15)" : "rgba(251,191,36,0.15)";
  const headerTitle = mode === "abrir" ? "Abrir caixa" : movimento ? (movimento === "sangria" ? "Retirar dinheiro" : "Reforçar troco") : "Fechar caixa";

  const openLabels = ["FUNCIONÁRIO", "TROCO", "CONFIRMAR"];
  const closeLabels = ["CONTAGEM", "OBSERVAÇÃO", "REVISAR"];

  const resultDiferenca = closeResult ? toNum(closeResult.diferenca) : 0;
  const resultGeral     = closeResult ? toNum(closeResult.total_geral) : 0;
  // 12/08/2026 — "Vendas do período" (fonte única) ≠ "Entradas no caixa"
  // (total_geral). Fallback pro total_geral quando o backend antigo ainda
  // não envia total_vendas.
  const resultVendas    = closeResult
    ? (closeResult.total_vendas != null ? toNum(closeResult.total_vendas) : toNum(closeResult.total_geral))
    : 0;
  const resultSales     = closeResult ? toNum(closeResult.sales_count) : 0;
  // 16/12/2026 (Adegas e Bares): o 10% das comandas, já dentro das vendas do
  // período. Só aparece quando houve (backend antigo não envia: 0).
  const resultTaxa      = closeResult ? toNum(closeResult.total_taxa_servico) : 0;
  // 22/12/2026: vale-presente vendido. Não é venda, mas o dinheiro entrou:
  // aparece separado de "Vendas do período" e já está em "Entradas".
  const resultVale      = closeResult ? valeVendidoNoFechamento(closeResult.vale_presente_vendido) : 0;
  // Compras pagas com vale: em "Vendas do período", fora de "Entradas".
  const resultValeUsado = valeUsadoNoFechamento(closeResult);
  // 16/11/2026: trocas da sessão (backend novo). Sem troca: null, e a tela
  // de resultado fica como sempre.
  const resultTrocas    = closeResult && temTrocas(closeResult.trocas) ? closeResult.trocas : null;
  // Clientes novos saiu do KPI grid (deu lugar a Vendas do período ×
  // Entradas no caixa) mas segue no PDF via new_customers_count.

  // ── Build current step body + footer (footer renderiza FORA do ScrollView) ──
  let bodyNode: ReactNode = null;
  let footerNode: ReactNode = null;

  if (mode === "abrir" && openStep === 1) {
    bodyNode = (
      <>
        <Text style={s.sectionTitle}>Quem está abrindo o caixa?</Text>
        <View style={{ gap: 4 }}>
          <Pressable style={[s.pickerItem, selectedEmployee?.id === VOCE_ID && s.pickerItemSelected]}
            testID="caixa-abrir-voce"
            onPress={() => user && setSelectedEmployee({ id: VOCE_ID, name: (user as any).name || (user as any).email || "Você", role: null })}>
            <View style={[s.avatar, IS_WEB && webOnly({ background: avatarColor(0) } as any)]}>
              <Text style={s.avatarTxt}>{initials((user as any)?.name || "")}</Text>
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={s.pickerName} numberOfLines={1}>{(user as any)?.name || "Você"}</Text>
              <Text style={s.pickerRole}>Abertura em seu nome</Text>
            </View>
            <View style={[s.permTag, { backgroundColor: "rgba(52,211,153,0.10)", borderColor: "rgba(52,211,153,0.35)" }]}>
              <Text style={[s.permTagTxt, { color: "#34d399" }]}>VOCÊ</Text>
            </View>
          </Pressable>
        </View>
        {loadingEmployees ? (
          <View style={s.centered}><ActivityIndicator color={Colors.violet} /></View>
        ) : employees.length === 0 ? null : (
          <View style={{ gap: 4, marginTop: 4 }}>
            {employees.map((e, idx) => {
              const sel = selectedEmployee?.id === e.id;
              return (
                <Pressable key={e.id} style={[s.pickerItem, sel && s.pickerItemSelected]}
                  testID={"caixa-abrir-pessoa-" + e.id}
                  onPress={() => setSelectedEmployee(e)}>
                  <View style={[s.avatar, IS_WEB && webOnly({ background: avatarColor(idx + 1) } as any)]}>
                    <Text style={s.avatarTxt}>{initials(e.name)}</Text>
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={s.pickerName} numberOfLines={1}>{e.name || "Sem nome"}</Text>
                    {e.role && <Text style={s.pickerRole} numberOfLines={1}>{e.role}</Text>}
                  </View>
                  <View style={s.permTag}><Text style={s.permTagTxt}>EQUIPE</Text></View>
                </Pressable>
              );
            })}
          </View>
        )}
        <Text style={s.helpTxt}>
          Escolha quem fica responsável pelo caixa. Quem você cadastra como vendedora no Caixa (F2) aparece aqui.
        </Text>
      </>
    );
    footerNode = (
      <>
        <Text style={s.footerTxt}>PASSO 1 DE 3</Text>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Pressable style={s.btnSec} onPress={handleCloseModal}>
            <Text style={s.btnSecTxt}>Cancelar</Text>
          </Pressable>
          <Pressable style={[s.btnPri, !selectedEmployee && { opacity: 0.45 }]}
            onPress={() => selectedEmployee && setOpenStep(2)} disabled={!selectedEmployee}>
            <Text style={s.btnPriTxt}>Avançar -&gt;</Text>
          </Pressable>
        </View>
      </>
    );
  }

  if (mode === "abrir" && openStep === 2) {
    bodyNode = (
      <>
        {selectedEmployee && (
          <View style={s.infoStrip}>
            <Text style={s.infoStripTitle}>{selectedEmployee.name}</Text>
            {selectedEmployee.role && <Text style={s.infoStripSub}>{selectedEmployee.role}</Text>}
          </View>
        )}
        <Text style={[s.sectionTitle, { marginTop: 12 }]}>Valor em dinheiro de abertura</Text>
        <View style={s.moneyInput}>
          <Text style={s.moneyPrefix}>R$</Text>
          <TextInput style={s.moneyField as any} value={trocoInput} onChangeText={setTrocoInput}
            keyboardType="decimal-pad" placeholder="0,00" placeholderTextColor={Colors.ink3}
            autoFocus selectTextOnFocus />
        </View>
        <Text style={s.helpTxt}>
          Conte cédulas + moedas separadas para troco. Esse valor é o ponto de partida do
          fechamento — não inclui vendas posteriores.
        </Text>
      </>
    );
    footerNode = (
      <>
        <Text style={s.footerTxt}>PASSO 2 DE 3</Text>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Pressable style={s.btnSec} onPress={() => setOpenStep(1)}>
            <Text style={s.btnSecTxt}>&lt;- Voltar</Text>
          </Pressable>
          <Pressable style={s.btnPri} onPress={() => setOpenStep(3)}>
            <Text style={s.btnPriTxt}>Avançar -&gt;</Text>
          </Pressable>
        </View>
      </>
    );
  }

  if (mode === "abrir" && openStep === 3) {
    bodyNode = (
      <>
        <Text style={s.sectionTitle}>Revise antes de abrir</Text>
        <View style={s.summaryBox}>
          <View style={s.summaryRow}><Text style={s.summaryLab}>Operador</Text><Text style={s.summaryVal}>{selectedEmployee?.name || "-"}</Text></View>
          <View style={s.summaryRow}><Text style={s.summaryLab}>Empresa</Text><Text style={s.summaryVal}>{companyName}</Text></View>
          <View style={s.summaryRow}>
            <Text style={s.summaryLab}>Abertura</Text>
            <Text style={s.summaryVal}>{new Date().toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</Text>
          </View>
          <View style={s.summaryRow}><Text style={s.summaryLab}>Troco inicial</Text><Text style={[s.summaryVal, s.summaryValBold]}>{fmt(parseMoeda(trocoInput))}</Text></View>
        </View>
        <View style={s.netBox}>
          <Text style={s.netLab}>Caixa abrirá com</Text>
          <Text style={[s.netVal, { color: "#a78bfa" }]}>{fmt(parseMoeda(trocoInput))}</Text>
        </View>
      </>
    );
    footerNode = (
      <>
        <Pressable style={s.btnSec} onPress={() => setOpenStep(2)}>
          <Text style={s.btnSecTxt}>&lt;- Voltar</Text>
        </Pressable>
        <Pressable style={[s.btnPri, submittingOpen && { opacity: 0.6 }, { minWidth: 160 }]}
          onPress={handleAbrir} disabled={submittingOpen}>
          {submittingOpen ? <ActivityIndicator size="small" color="#fff" /> : <Text style={s.btnPriTxt}>Abrir caixa</Text>}
        </Pressable>
      </>
    );
  }

  if (mode === "fechar" && closeStep === 1 && sessaoEff) {
    bodyNode = (
      <>
        <View style={s.infoStrip}>
          <Text style={s.infoStripTitle}>
            Caixa aberto em {new Date(sessaoEff.opened_at).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
          </Text>
          <Text style={s.infoStripSub}>{sessaoEff.opened_by.name} · troco {fmt(trocoInicial)}</Text>
          {sessaoSoAqui && <Text style={s.infoStripSub} testID="caixa-aberto-sem-internet">{TSI.abertoAqui}</Text>}
        </View>
        {semInternet && <AvisoDoCaixaSemInternet testID="caixa-fechar-sem-internet" titulo={TSI.fecharTitulo} detalhe={TSI.fecharDetalhe} />}
        <Text style={[s.sectionTitle, { marginTop: 12 }]}>Dinheiro na gaveta</Text>
        <View style={s.summaryBox}>
          <View style={s.summaryRow}><Text style={s.summaryLab}>Troco de abertura</Text><Text style={s.summaryVal}>{fmt(trocoInicial)}</Text></View>
          <View style={s.summaryRow}><Text style={s.summaryLab}>Vendas em dinheiro</Text><Text style={s.summaryVal}>{fmt(vendasEmDinheiro)}</Text></View>
          {suprimentos > 0 && (
            <View style={s.summaryRow} testID="caixa-reforcos"><Text style={s.summaryLab}>Reforços de troco</Text><Text style={[s.summaryVal, { color: Colors.green }]}>+ {fmt(suprimentos)}</Text></View>
          )}
          {sangrias > 0 && (
            <View style={s.summaryRow} testID="caixa-retiradas"><Text style={s.summaryLab}>Retiradas</Text><Text style={[s.summaryVal, { color: Colors.red }]}>− {fmt(sangrias)}</Text></View>
          )}
          <View style={s.summaryRow}><Text style={s.summaryLab}>Esperado em caixa</Text><Text style={[s.summaryVal, s.summaryValBold]} testID="caixa-esperado">{fmt(dinheiroEsperado)}</Text></View>
        </View>
        {/* 30/10/2026: retirada e reforço com o caixa aberto. */}
        <View style={s.movAcoes}>
          <Pressable testID="caixa-retirar" style={s.movBtn} onPress={() => abrirMovimento("sangria")} accessibilityRole="button">
            <Icon name="arrow_up" size={12} color="#fbbf24" />
            <Text style={s.movBtnTxt}>Retirar dinheiro</Text>
          </Pressable>
          <Pressable testID="caixa-reforcar" style={s.movBtn} onPress={() => abrirMovimento("suprimento")} accessibilityRole="button">
            <Icon name="arrow_down" size={12} color={Colors.green} />
            <Text style={s.movBtnTxt}>Reforçar troco</Text>
          </Pressable>
        </View>
        {movimentosDaSessao.length > 0 && (
          <View style={s.movLista} testID="caixa-movimentos">
            {movimentosDaSessao.map((m) => (
              <View key={m.id} style={s.movItem}>
                <Text style={s.movItemTxt} numberOfLines={1}>{rotuloDoMovimento(m)}</Text>
                <Text style={[s.movItemVal, { color: m.tipo === "sangria" ? Colors.red : Colors.green }]}>
                  {(m.tipo === "sangria" ? "− " : "+ ") + fmt(m.valor)}
                </Text>
                {m.guardado ? (
                  // ap-37: ainda no computador; desfazer só depois que subir.
                  <Text style={[s.movDesfazer, { textDecorationLine: "none", opacity: 0.75 }]} testID={"caixa-mov-guardado-" + m.id}>{TSI.guardado}</Text>
                ) : (
                  <Pressable onPress={() => handleDesfazerMovimento(m.id)} hitSlop={8} disabled={removendoMov === m.id} testID={"caixa-mov-desfazer-" + m.id}>
                    <Text style={[s.movDesfazer, removendoMov === m.id && { opacity: 0.5 }]}>desfazer</Text>
                  </Pressable>
                )}
              </View>
            ))}
          </View>
        )}
        <Text style={[s.sectionTitle, { marginTop: 12 }]}>Quanto contou no caixa físico?</Text>
        <View style={s.moneyInput}>
          <Text style={s.moneyPrefix}>R$</Text>
          <TextInput style={s.moneyField as any} value={dinheiroInput} onChangeText={setDinheiroInput}
            keyboardType="decimal-pad" placeholder="0,00" placeholderTextColor={Colors.ink3}
            autoFocus selectTextOnFocus />
        </View>
        {hasDigitedClose && (
          <View style={[s.diff, diferenca === 0 ? s.diffOk : diferenca > 0 ? s.diffUp : s.diffDown]}>
            <Icon name={diferenca === 0 ? "check" : diferenca > 0 ? "arrow_up" : "arrow_down"} size={12}
              color={diferenca === 0 ? Colors.green : diferenca > 0 ? "#a78bfa" : Colors.red} />
            <Text style={[s.diffTxt, { color: diferenca === 0 ? Colors.green : diferenca > 0 ? "#a78bfa" : Colors.red }]}>
              {diferenca === 0 ? "Caixa fechado exato"
                : diferenca > 0 ? "Sobra de " + fmt(diferenca)
                : "Falta de " + fmt(Math.abs(diferenca))}
            </Text>
          </View>
        )}
        {/* 23/11/2026: as outras formas do período, depois da contagem para
            não empurrar o campo do valor para baixo em tela pequena. */}
        <View style={{ marginTop: 12 }}>
          <VendasPorForma totais={sessaoEff.totais_ao_vivo} />
        </View>
      </>
    );
    footerNode = (
      <>
        <Text style={s.footerTxt}>PASSO 1 DE 3</Text>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Pressable style={s.btnSec} onPress={handleCloseModal}>
            <Text style={s.btnSecTxt}>Cancelar</Text>
          </Pressable>
          <View style={{ alignItems: "center", gap: 4 }}>
            <Pressable style={[s.btnPri, (!hasDigitedClose || semInternet) && { opacity: 0.45 }]}
              testID="caixa-fechar-avancar"
              onPress={() => hasDigitedClose && !semInternet && setCloseStep(2)} disabled={!hasDigitedClose || semInternet}>
              <Text style={s.btnPriTxt}>Avançar -&gt;</Text>
            </Pressable>
            {semInternet && <Text style={s.footerTxt}>{MOTIVO_SEM_INTERNET}</Text>}
          </View>
        </View>
      </>
    );
  }

  if (mode === "fechar" && closeStep === 2) {
    bodyNode = (
      <>
        {diferenca !== 0 ? (
          <View style={[s.diff, diferenca > 0 ? s.diffUp : s.diffDown]}>
            <Icon name="alert" size={12} color={diferenca > 0 ? "#a78bfa" : Colors.red} />
            <Text style={[s.diffTxt, { color: diferenca > 0 ? "#a78bfa" : Colors.red }]}>
              Detectamos divergencia de {fmt(Math.abs(diferenca))} ({diferenca > 0 ? "sobra" : "falta"})
            </Text>
          </View>
        ) : null}
        <Text style={[s.sectionTitle, { marginTop: diferenca !== 0 ? 12 : 0 }]}>Quer registrar uma observação?</Text>
        <TextInput style={s.textArea as any} value={obsInput} onChangeText={setObsInput}
          placeholder="Ex: troco dado a mais na venda #00009" placeholderTextColor={Colors.ink3}
          multiline numberOfLines={3} />
        <Text style={s.helpTxt}>Quando há divergência, anotar o motivo ajuda a auditoria. Fica gravado no histórico e no PDF.</Text>
      </>
    );
    footerNode = (
      <>
        <Text style={s.footerTxt}>PASSO 2 DE 3 · opcional</Text>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Pressable style={s.btnSec} onPress={() => setCloseStep(1)}>
            <Text style={s.btnSecTxt}>&lt;- Voltar</Text>
          </Pressable>
          <Pressable style={s.btnPri} onPress={() => setCloseStep(3)}>
            <Text style={s.btnPriTxt}>Avançar -&gt;</Text>
          </Pressable>
        </View>
      </>
    );
  }

  if (mode === "fechar" && closeStep === 3 && sessaoEff) {
    bodyNode = (
      <>
        <Text style={s.sectionTitle}>Conferência de caixa</Text>
        <View style={s.summaryBox}>
          {suprimentos > 0 && (
            <View style={s.summaryRow}><Text style={s.summaryLab}>Reforços de troco</Text><Text style={[s.summaryVal, { color: Colors.green }]}>+ {fmt(suprimentos)}</Text></View>
          )}
          {sangrias > 0 && (
            <View style={s.summaryRow}><Text style={s.summaryLab}>Retiradas</Text><Text style={[s.summaryVal, { color: Colors.red }]}>− {fmt(sangrias)}</Text></View>
          )}
          <View style={s.summaryRow}><Text style={s.summaryLab}>Esperado em caixa</Text><Text style={s.summaryVal}>{fmt(dinheiroEsperado)}</Text></View>
          <View style={s.summaryRow}><Text style={s.summaryLab}>Contado em caixa</Text><Text style={s.summaryVal}>{fmt(dinheiroContado)}</Text></View>
          {obsInput.trim() ? (
            <View style={s.summaryRow}>
              <Text style={s.summaryLab}>Observação</Text>
              <Text style={[s.summaryVal, { fontStyle: "italic", color: Colors.ink3 }]} numberOfLines={1}>{obsInput.trim()}</Text>
            </View>
          ) : null}
        </View>
        <View style={[s.netBox,
          diferenca < 0 && { backgroundColor: "rgba(248,113,113,0.08)", borderColor: "rgba(248,113,113,0.25)" },
          diferenca > 0 && { backgroundColor: "rgba(124,58,237,0.07)", borderColor: "rgba(124,58,237,0.20)" },
          diferenca === 0 && { backgroundColor: "rgba(52,211,153,0.08)", borderColor: "rgba(52,211,153,0.25)" }]}>
          <Text style={s.netLab}>Diferença</Text>
          <Text style={[s.netVal, { color: diferenca === 0 ? Colors.green : diferenca > 0 ? "#a78bfa" : Colors.red }]}>
            {diferenca === 0 ? "Exato" : (diferenca > 0 ? "+ " : "- ") + fmt(Math.abs(diferenca))}
          </Text>
        </View>
        <View style={{ marginTop: 12 }}>
          <VendasPorForma totais={sessaoEff.totais_ao_vivo} testID="caixa-formas-revisar" />
        </View>
        {filaAoFechar !== null && filaAoFechar > 0 && (
          <AvisoDoCaixaSemInternet testID="caixa-fechar-fila" titulo={TSI.filaTitulo(filaAoFechar)} detalhe={TSI.filaDetalhe} />
        )}
      </>
    );
    footerNode = (
      <>
        <Pressable style={s.btnSec} onPress={() => setCloseStep(2)}>
          <Text style={s.btnSecTxt}>&lt;- Voltar e recontar</Text>
        </Pressable>
        <Pressable style={[diferenca === 0 ? s.btnPri : s.btnDanger, submittingClose && { opacity: 0.6 }, { minWidth: 160 }]}
          onPress={handleFechar} disabled={submittingClose}>
          {submittingClose ? <ActivityIndicator size="small" color="#fff" /> : <Text style={s.btnPriTxt}>{filaAoFechar ? "Fechar mesmo assim" : diferenca === 0 ? "Fechar caixa" : "Selar caixa"}</Text>}
        </Pressable>
      </>
    );
  }

  if (mode === "fechar" && closeStep === 4 && closeResult) {
    bodyNode = (
      <>
        <View style={s.successHero}>
          <View style={s.successCheck}><Icon name="check" size={26} color={Colors.green} /></View>
          <Text style={s.successTitle}>Caixa fechado com sucesso</Text>
          <Text style={s.successSub}>
            {companyName} · {new Date(closeResult.closed_at || Date.now()).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })}
          </Text>
        </View>
        <View style={s.kpiGrid}>
          <View style={s.kpi}><Text style={s.kpiL}>Vendas</Text><Text style={[s.kpiV, { color: "#a78bfa" }]}>{resultSales}</Text></View>
          <View style={s.kpi}><Text style={s.kpiL}>Vendas do período</Text><Text style={[s.kpiV, { color: "#a78bfa" }]}>{fmt(resultVendas)}</Text></View>
          <View style={s.kpi}><Text style={s.kpiL}>Entradas no caixa</Text><Text style={[s.kpiV, { color: Colors.green }]}>{fmt(resultGeral)}</Text></View>
          <View style={s.kpi}>
            <Text style={s.kpiL}>Diferença</Text>
            <Text style={[s.kpiV, { color: resultDiferenca === 0 ? Colors.green : resultDiferenca > 0 ? "#a78bfa" : Colors.red }]}>
              {resultDiferenca === 0 ? "Exato" : (resultDiferenca > 0 ? "+ " : "- ") + fmt(Math.abs(resultDiferenca))}
            </Text>
          </View>
          {resultTaxa > 0 && (
            <View style={s.kpi} testID="fechamento-taxa-servico">
              <Text style={s.kpiL}>Taxa de serviço (10%)</Text>
              <Text style={s.kpiV}>{fmt(resultTaxa)}</Text>
            </View>
          )}
          {resultVale > 0 && (
            <View style={s.kpi} testID="fechamento-vale-presente">
              <Text style={s.kpiL}>{ROTULO_VALE_VENDIDO}</Text>
              <Text style={s.kpiV}>{fmt(resultVale)}</Text>
            </View>
          )}
          {resultValeUsado > 0 && (
            <View style={s.kpi} testID="fechamento-vale-presente-usado">
              <Text style={s.kpiL}>{TEXTOS_DO_VALE_NO_FECHAMENTO.pagoComVale}</Text>
              <Text style={s.kpiV}>{fmt(resultValeUsado)}</Text>
            </View>
          )}
        </View>
        <VendasDeOutraData itens={closeResult.vendas_outras_datas} />
        {resultTrocas && (
          <TrocasDoFechamento
            vendas={resultVendas}
            entradas={resultGeral}
            trocas={resultTrocas}
            resumo={closeResult.trocas_resumo}
            valeVendido={resultVale}
            valeUsado={resultValeUsado}
          />
        )}
      </>
    );
    footerNode = (
      <>
        <Pressable style={s.btnSec} onPress={handleCloseModal}>
          <Text style={s.btnSecTxt}>Fechar</Text>
        </Pressable>
        <Pressable style={[s.btnPri, { minWidth: 200 }]} onPress={handleDownloadPdf}>
          <Icon name="download" size={13} color="#fff" />
          <Text style={[s.btnPriTxt, { marginLeft: 6 }]}>Baixar PDF de fechamento</Text>
        </Pressable>
      </>
    );
  }

  // 30/10/2026: o formulário de retirada/reforço toma o lugar do passo,
  // com o próprio rodapé. Vale só com o caixa aberto (mode fechar).
  if (mode === "fechar" && movimento && sessaoEff && !closeResult) {
    const ehSangria = movimento === "sangria";
    bodyNode = (
      <>
        <View style={s.infoStrip}>
          <Text style={s.infoStripTitle} testID="caixa-mov-em-caixa">{fmt(dinheiroEsperado)} em dinheiro na gaveta agora</Text>
          <Text style={s.infoStripSub}>
            {ehSangria
              ? "Retirada para depósito, pagamento ou troco de outro caixa. Sai do esperado do fechamento."
              : "Dinheiro que entra sem venda, como troco a mais. Soma no esperado do fechamento."}
          </Text>
        </View>
        <Text style={[s.sectionTitle, { marginTop: 12 }]}>{ehSangria ? "Quanto sai?" : "Quanto entra?"}</Text>
        <View style={s.moneyInput}>
          <Text style={s.moneyPrefix}>R$</Text>
          <TextInput testID="caixa-mov-valor" style={s.moneyField as any} value={movValorInput} onChangeText={setMovValorInput}
            keyboardType="decimal-pad" placeholder="0,00" placeholderTextColor={Colors.ink3}
            autoFocus selectTextOnFocus />
        </View>
        {movForaDoCaixa && (
          <Text style={s.movAviso} testID="caixa-mov-aviso">O caixa só tem {fmt(dinheiroEsperado)} em dinheiro.</Text>
        )}
        <Text style={[s.sectionTitle, { marginTop: 12 }]}>Motivo (opcional)</Text>
        <TextInput testID="caixa-mov-motivo" style={s.textArea as any} value={movMotivoInput} onChangeText={setMovMotivoInput}
          placeholder={ehSangria ? "ex: depósito no banco" : "ex: troco a mais"} placeholderTextColor={Colors.ink3} maxLength={200} />
      </>
    );
    footerNode = (
      <>
        <Pressable style={s.btnSec} onPress={() => setMovimento(null)} testID="caixa-mov-cancelar">
          <Text style={s.btnSecTxt}>Cancelar</Text>
        </Pressable>
        <Pressable testID="caixa-mov-confirmar" style={[s.btnPri, (!podeConfirmarMov || submittingMov) && { opacity: 0.45 }, { minWidth: 160 }]}
          onPress={handleRegistrarMovimento} disabled={!podeConfirmarMov || submittingMov}>
          {submittingMov ? <ActivityIndicator size="small" color="#fff" /> : <Text style={s.btnPriTxt}>{ehSangria ? "Confirmar retirada" : "Confirmar reforço"}</Text>}
        </Pressable>
      </>
    );
  }

  return (
    <View style={s.overlay}>
      <Pressable style={s.backdrop} onPress={handleCloseModal} />
      <View style={[s.panel, IS_WEB ? (panelWeb as any) : { backgroundColor: Colors.bg3 }]}>
        {/* Header */}
        <View style={s.header}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <View style={[s.headerIco, { backgroundColor: headerBg }]}>
              <Icon name={headerIcon} size={15} color={headerColor} />
            </View>
            <Text style={s.headerTitle}>{headerTitle}</Text>
          </View>
          <Pressable onPress={handleCloseModal} style={s.closeBtn}>
            <Icon name="x" size={14} color={Colors.ink3} />
          </Pressable>
        </View>

        {/* Stepper — some no formulário de retirada/reforço: é ação, não passo. */}
        {!(mode === "fechar" && closeStep === 4) && !(mode === "fechar" && movimento) && (
          <View style={s.stepBar}>
            {(mode === "abrir" ? openLabels : closeLabels).map((label, idx) => {
              const n = idx + 1;
              const cur = mode === "abrir" ? openStep : closeStep;
              const done = cur > n;
              const active = cur === n;
              return (
                <View key={n} style={s.stepItem}>
                  <View style={[s.stepDot, done && s.stepDotDone, active && s.stepDotActive]}>
                    {done ? <Icon name="check" size={9} color="#fff" /> : <Text style={[s.stepDotTxt, active && { color: "#fff" }]}>{n}</Text>}
                  </View>
                  <Text style={[s.stepLabel, (active || done) && { color: active ? "#a78bfa" : Colors.ink3 }]}>{label}</Text>
                </View>
              );
            })}
          </View>
        )}

        {/* Body — só conteúdo do step, rola se necessário */}
        <ScrollView
          style={s.body}
          contentContainerStyle={s.bodyContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {bodyNode}
        </ScrollView>

        {/* Footer sticky — botões Cancelar/Avançar/Confirmar/Fechar sempre visíveis */}
        {footerNode && (
          <View style={s.stickyFooter}>
            {footerNode}
          </View>
        )}
      </View>
    </View>
  );
}

// 16/11/2026 — a conta Vendas → Entradas e as trocas da sessão, na tela de
// resultado do fechamento. Mesmo texto e mesmas contas do relatório
// (utils/trocasDoFechamento.ts).
function TrocasDoFechamento({ vendas, entradas, trocas, resumo, valeVendido, valeUsado }: {
  vendas: number;
  entradas: number;
  trocas: NonNullable<CaixaFechamentoFull["trocas"]>;
  resumo?: CaixaFechamentoFull["trocas_resumo"];
  valeVendido?: number;
  valeUsado?: number;
}) {
  const conta = contaDoFechamento({ vendas, entradas, trocas, resumo, valeVendido, valeUsado });
  const tot = resumoDasTrocas(trocas, resumo);
  const corDaDif = (k: string) => (k === "in" ? Colors.green : k === "out" ? Colors.red : Colors.ink2);
  return (
    <>
      <View style={s.contaBox} testID="fechamento-conta">
        {conta.linhas.map((l) => (
          <View key={l.chave} style={s.contaRow}>
            <Text style={s.contaLab}>
              {l.rotulo}
              {l.obs ? <Text style={s.contaObs}>{" · " + l.obs}</Text> : null}
            </Text>
            <Text style={s.contaVal}>{valorDaLinhaDaConta(l, fmt)}</Text>
          </View>
        ))}
        <View style={[s.contaRow, s.contaTot]}>
          <Text style={[s.contaLab, s.contaTotTxt]}>= Entradas no caixa</Text>
          <Text style={[s.contaVal, s.contaTotTxt]}>{fmt(conta.entradas)}</Text>
        </View>
      </View>
      <Text style={s.helpTxt}>
        A troca não entra em Vendas: a peça devolvida já tinha sido vendida antes. Crediário, vale-presente e venda com data anterior paga nesta sessão também fazem os dois números diferirem — isso não é falta no caixa.
      </Text>

      <Text style={[s.sectionTitle, { marginTop: 12 }]} testID="fechamento-trocas">
        {"Trocas e devoluções da sessão (" + trocas.length + ")"}
      </Text>
      {trocas.map((t) => {
        const dev = t.devolvidos || [];
        const lev = t.levados || [];
        return (
          <View key={t.id} style={s.trocaCard} testID={"fechamento-troca-" + t.id}>
            <View style={s.trocaHead}>
              <Text style={s.trocaTipo}>{t.tipo === "devolucao" ? "Devolução" : "Troca"}</Text>
              <Text style={s.trocaHora}>
                {new Date(t.created_at).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
              </Text>
            </View>
            <View style={s.trocaCols}>
              <View style={s.trocaCol}>
                <Text style={s.trocaColTit}>Devolveu</Text>
                {dev.map((d, i) => (
                  <View key={i} style={s.trocaItem}>
                    <Text style={s.trocaItemNome}>{nomeComQuantidade(d.product_name_snapshot || "Produto", d.quantity)}</Text>
                    <Text style={s.trocaItemVal}>{fmt(valorDoDevolvido(d))}</Text>
                  </View>
                ))}
              </View>
              <View style={s.trocaCol}>
                <Text style={s.trocaColTit}>Levou</Text>
                {lev.length ? lev.map((l, i) => (
                  <View key={i} style={s.trocaItem}>
                    <Text style={s.trocaItemNome}>{nomeComQuantidade(l.product_name || "Produto", l.quantity)}</Text>
                    <Text style={s.trocaItemVal}>{fmt(valorDoLevado(l))}</Text>
                  </View>
                )) : (
                  <Text style={[s.trocaItemNome, { color: Colors.ink3 }]}>Nada</Text>
                )}
              </View>
            </View>
            {linhasDaDiferenca(t, fmt).map((d, i) => (
              <View key={i} style={s.trocaDif}>
                <Text style={s.trocaDifTxt}>{d.texto}</Text>
                <Text style={[s.trocaDifVal, { color: corDaDif(d.kind) }]}>{valorDaDiferenca(d.valor, fmt, d.semSinal)}</Text>
              </View>
            ))}
          </View>
        );
      })}
      <View style={s.kpiGrid}>
        <View style={s.kpi}><Text style={s.kpiL}>Peças devolvidas</Text><Text style={s.trocaTotV}>{fmt(tot.pecas_devolvidas)}</Text></View>
        <View style={s.kpi}><Text style={s.kpiL}>Peças levadas</Text><Text style={s.trocaTotV}>{fmt(tot.pecas_levadas)}</Text></View>
        <View style={s.kpi}><Text style={s.kpiL}>Diferença recebida</Text><Text style={s.trocaTotV}>{fmt(tot.diferenca_recebida)}</Text></View>
        <View style={s.kpi}><Text style={s.kpiL}>Devolvido ao cliente</Text><Text style={s.trocaTotV}>{fmt(tot.devolvido_cliente)}</Text></View>
      </View>
    </>
  );
}

const s = StyleSheet.create({
  overlay: {
    position: (IS_WEB ? "fixed" : "absolute") as any,
    top: 0, left: 0, right: 0, bottom: 0,
    zIndex: 1000,
    alignItems: "center", justifyContent: "center",
    padding: 12,
  },
  backdrop: {
    position: "absolute" as any,
    top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: "rgba(0,0,0,0.55)",
  },
  // maxHeight 92vh + flex column → body ScrollView ocupa o resto, footer sticky.
  panel: {
    width: "100%" as any,
    maxWidth: 580,
    maxHeight: "92vh" as any,
    borderRadius: 16,
    overflow: "hidden" as any,
    zIndex: 1,
    display: "flex" as any, flexDirection: "column" as any,
  },
  header: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    paddingHorizontal: 18, paddingVertical: 14,
    borderBottomWidth: 1, borderBottomColor: "rgba(124,58,237,0.15)",
  },
  headerIco: { width: 28, height: 28, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  headerTitle: { fontSize: 14, fontWeight: "700", color: Colors.ink },
  closeBtn: {
    width: 30, height: 30, borderRadius: 8,
    alignItems: "center", justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.04)",
  },
  stepBar: {
    flexDirection: "row", alignItems: "center", justifyContent: "center",
    paddingHorizontal: 16, paddingVertical: 10, gap: 14,
    borderBottomWidth: 1, borderBottomColor: "rgba(124,58,237,0.10)",
  },
  stepItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  stepDot: {
    width: 20, height: 20, borderRadius: 10,
    backgroundColor: "rgba(255,255,255,0.05)",
    alignItems: "center", justifyContent: "center",
  },
  stepDotActive: { backgroundColor: Colors.violet },
  stepDotDone: { backgroundColor: "#34d399" },
  stepDotTxt: { fontSize: 10, fontWeight: "700", color: Colors.ink3 },
  stepLabel: { fontSize: 10, fontWeight: "600", color: Colors.ink3, letterSpacing: 0.3 },

  body: { flexShrink: 1, flexGrow: 0 },
  bodyContent: { padding: 16, paddingBottom: 18, gap: 8 },

  // Footer sticky com borda superior — separa visualmente do body scrollável
  stickyFooter: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    paddingHorizontal: 16, paddingVertical: 12,
    borderTopWidth: 1, borderTopColor: "rgba(124,58,237,0.12)",
    backgroundColor: "rgba(124,58,237,0.04)",
  },

  sectionTitle: {
    fontSize: 11, fontWeight: "700", color: Colors.ink3,
    textTransform: "uppercase", letterSpacing: 1.1, marginBottom: 4,
  },
  helpTxt: { fontSize: 11, color: Colors.ink3, lineHeight: 15, marginTop: 4 },
  centered: { alignItems: "center", padding: 20 },
  emptyTxt: { fontSize: 12, color: Colors.ink3, textAlign: "center", paddingVertical: 14 },
  pickerItem: {
    flexDirection: "row", alignItems: "center", gap: 10,
    padding: 10, borderRadius: 10,
    backgroundColor: "rgba(255,255,255,0.04)",
    borderWidth: 1, borderColor: "rgba(255,255,255,0.07)",
  },
  pickerItemSelected: {
    backgroundColor: "rgba(124,58,237,0.10)",
    borderColor: Colors.violet, borderLeftWidth: 3,
  },
  avatar: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center", backgroundColor: Colors.violet },
  avatarTxt: { fontSize: 11, fontWeight: "700", color: "#fff" },
  pickerName: { fontSize: 13, fontWeight: "600", color: Colors.ink },
  pickerRole: { fontSize: 11, color: Colors.ink3, marginTop: 2 },
  permTag: {
    paddingHorizontal: 8, paddingVertical: 3, borderRadius: 4,
    backgroundColor: "rgba(124,58,237,0.10)",
    borderWidth: 1, borderColor: "rgba(124,58,237,0.25)",
  },
  permTagTxt: { fontSize: 9, color: "#a78bfa", fontWeight: "700", letterSpacing: 0.4 },
  moneyInput: {
    flexDirection: "row", alignItems: "center", gap: 10,
    backgroundColor: Colors.bg2,
    borderWidth: 1, borderColor: Colors.border2,
    borderRadius: 12, paddingHorizontal: 16, paddingVertical: 10,
  },
  moneyPrefix: { fontSize: 16, color: Colors.ink3, fontWeight: "500" },
  moneyField: { flex: 1, color: Colors.ink, fontSize: 22, fontWeight: "700", letterSpacing: -0.3, outlineStyle: "none" } as any,
  textArea: {
    backgroundColor: Colors.bg2,
    borderWidth: 1, borderColor: Colors.border2,
    borderRadius: 9, paddingHorizontal: 12, paddingVertical: 10,
    color: Colors.ink, fontSize: 13, minHeight: 56, outlineStyle: "none",
  } as any,
  infoStrip: {
    padding: 10, borderRadius: 8,
    backgroundColor: "rgba(124,58,237,0.08)",
    borderLeftWidth: 3, borderLeftColor: Colors.violet,
  },
  infoStripTitle: { fontSize: 12, fontWeight: "600", color: Colors.ink },
  infoStripSub: { fontSize: 11, color: Colors.ink3, marginTop: 2 },
  summaryBox: {
    backgroundColor: "rgba(255,255,255,0.04)", borderRadius: 10, padding: 10,
    borderWidth: 1, borderColor: "rgba(255,255,255,0.07)",
  },
  summaryRow: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    paddingVertical: 5, borderBottomWidth: 1, borderBottomColor: "rgba(124,58,237,0.08)",
  },
  summaryLab: { fontSize: 12, color: Colors.ink3 },
  summaryVal: { fontSize: 12, color: Colors.ink, fontWeight: "600" },
  summaryValBold: { fontWeight: "700", color: "#a78bfa", fontSize: 13 },
  // 30/10/2026 — retirada/reforço (mockup docs/mockups/sangria-no-caixa.html)
  movAcoes: { flexDirection: "row", gap: 8, marginTop: 8 },
  movBtn: {
    flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6,
    height: 36, borderRadius: 10,
    backgroundColor: "rgba(255,255,255,0.03)", borderWidth: 1, borderColor: "rgba(124,58,237,0.22)",
  },
  movBtnTxt: { fontSize: 12, fontWeight: "600", color: Colors.ink },
  movLista: { gap: 4, marginTop: 6 },
  movItem: {
    flexDirection: "row", alignItems: "center", gap: 8,
    paddingVertical: 6, paddingHorizontal: 10, borderRadius: 8,
    backgroundColor: "rgba(255,255,255,0.03)",
  },
  movItemTxt: { flex: 1, fontSize: 11.5, color: Colors.ink2 },
  movItemVal: { fontSize: 11.5, fontWeight: "600" },
  movDesfazer: { fontSize: 10, color: Colors.ink3, textTransform: "uppercase", letterSpacing: 0.4, fontWeight: "700" },
  movAviso: { fontSize: 11, color: Colors.red, marginTop: 6 },
  netBox: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    padding: 12, borderRadius: 10,
    backgroundColor: "rgba(124,58,237,0.07)", borderWidth: 1, borderColor: "rgba(124,58,237,0.20)",
  },
  netLab: { fontSize: 13, fontWeight: "600", color: Colors.ink },
  netVal: { fontSize: 17, fontWeight: "800" },
  diff: {
    flexDirection: "row", alignItems: "center", gap: 8,
    paddingHorizontal: 12, paddingVertical: 8, borderRadius: 9, borderWidth: 1,
  },
  diffOk: { backgroundColor: "rgba(52,211,153,0.10)", borderColor: "rgba(52,211,153,0.25)" },
  diffUp: { backgroundColor: "rgba(124,58,237,0.10)", borderColor: "rgba(124,58,237,0.25)" },
  diffDown: { backgroundColor: "rgba(248,113,113,0.10)", borderColor: "rgba(248,113,113,0.25)" },
  diffTxt: { fontSize: 12, fontWeight: "600" },

  footerTxt: { fontSize: 11, fontWeight: "600", color: Colors.ink3, letterSpacing: 0.3 },
  btnSec: {
    paddingHorizontal: 14, paddingVertical: 9, borderRadius: 8,
    backgroundColor: "rgba(255,255,255,0.04)",
    borderWidth: 1, borderColor: "rgba(255,255,255,0.07)",
  },
  btnSecTxt: { fontSize: 12, fontWeight: "600", color: Colors.ink },
  btnPri: {
    paddingHorizontal: 18, paddingVertical: 9, borderRadius: 8,
    backgroundColor: Colors.violet,
    flexDirection: "row", alignItems: "center", justifyContent: "center", minWidth: 110,
  },
  btnPriTxt: { fontSize: 12, fontWeight: "700", color: "#fff" },
  btnDanger: {
    paddingHorizontal: 18, paddingVertical: 9, borderRadius: 8,
    backgroundColor: Colors.red || "#ef4444",
    flexDirection: "row", alignItems: "center", justifyContent: "center", minWidth: 110,
  },
  successHero: {
    alignItems: "center", paddingVertical: 16, borderRadius: 12,
    backgroundColor: "rgba(52,211,153,0.06)", borderWidth: 1, borderColor: "rgba(52,211,153,0.18)",
  },
  successCheck: {
    width: 52, height: 52, borderRadius: 26,
    backgroundColor: "rgba(52,211,153,0.14)",
    borderWidth: 2, borderColor: Colors.green,
    alignItems: "center", justifyContent: "center", marginBottom: 10,
  },
  successTitle: { fontSize: 16, fontWeight: "700", color: Colors.ink },
  successSub: { fontSize: 11, color: Colors.ink3, marginTop: 4 },
  kpiGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  kpi: {
    flexBasis: "48%" as any, flexGrow: 1,
    backgroundColor: "rgba(255,255,255,0.04)",
    borderWidth: 1, borderColor: "rgba(255,255,255,0.07)",
    borderRadius: 10, padding: 10,
  },
  kpiL: { fontSize: 10, color: Colors.ink3, fontWeight: "600", textTransform: "uppercase", letterSpacing: 0.5 },
  kpiV: { fontSize: 17, fontWeight: "700", color: Colors.ink, marginTop: 4, letterSpacing: -0.3 },
  // 16/11/2026 — conta Vendas → Entradas e trocas da sessão
  contaBox: {
    backgroundColor: "rgba(124,58,237,0.07)", borderRadius: 10, paddingHorizontal: 12, paddingVertical: 6,
    borderWidth: 1, borderColor: "rgba(124,58,237,0.22)",
  },
  contaRow: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 10,
    paddingVertical: 5, borderBottomWidth: 1, borderBottomColor: "rgba(124,58,237,0.12)", borderStyle: "dashed",
  },
  contaTot: { borderBottomWidth: 0, borderTopWidth: 1, borderTopColor: "rgba(124,58,237,0.35)", borderStyle: "solid", marginTop: 2, paddingTop: 7 },
  contaLab: { flex: 1, fontSize: 12, color: Colors.ink2 },
  contaObs: { fontSize: 11, color: Colors.ink3 },
  contaVal: { fontSize: 12, color: Colors.ink, fontWeight: "600" },
  contaTotTxt: { fontWeight: "700", color: "#a78bfa" },
  trocaCard: {
    backgroundColor: "rgba(255,255,255,0.04)", borderRadius: 10, padding: 10, gap: 6,
    borderWidth: 1, borderColor: "rgba(124,58,237,0.16)",
  },
  trocaHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" },
  trocaTipo: { fontSize: 12, fontWeight: "700", color: "#a78bfa" },
  trocaHora: { fontSize: 11, color: Colors.ink3 },
  trocaCols: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  trocaCol: { flexBasis: 200, flexGrow: 1, minWidth: 0 },
  trocaColTit: { fontSize: 10, fontWeight: "700", color: Colors.ink3, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 2 },
  trocaItem: { flexDirection: "row", justifyContent: "space-between", gap: 8, paddingVertical: 1 },
  trocaItemNome: { flex: 1, fontSize: 12, color: Colors.ink2 },
  trocaItemVal: { fontSize: 12, color: Colors.ink, fontWeight: "600" },
  trocaDif: {
    flexDirection: "row", justifyContent: "space-between", flexWrap: "wrap", gap: 8,
    paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, backgroundColor: "rgba(124,58,237,0.06)",
  },
  trocaDifTxt: { flex: 1, fontSize: 12, color: Colors.ink2 },
  trocaDifVal: { fontSize: 12, fontWeight: "700" },
  trocaTotV: { fontSize: 14, fontWeight: "700", color: Colors.ink, marginTop: 4 },
});

export default OpenCloseCashModal;
