import { useEffect, useState } from "react";
import { View, Text, ScrollView, StyleSheet, Pressable, TextInput, Platform, ActivityIndicator } from "react-native";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Colors } from "@/constants/colors";
import { IS_WIDE } from "@/constants/helpers";
import { useAuthStore } from "@/stores/auth";
import { nfceApi, type NfceEmission, type NfceStatus } from "@/services/nfceApi";
import { ScreenHero, ScreenTabs } from "@/components/ScreenHero";
import { EmptyState } from "@/components/EmptyState";
import { toast } from "@/components/Toast";
import { ListSkeleton } from "@/components/ListSkeleton";
import { pluralize } from "@/utils/plural";
import { Icon } from "@/components/Icon";
import { TABS, TAB_CERTIFICADO, TAB_NFCE, STATUS_MAP, EmissionRow, fmt, ns, openDanfeTermica, isFailedStatus } from "@/components/screens/nfe/shared";
import { TabCertificado, useFiscalCertificate } from "@/components/screens/nfe/TabCertificado";
import { estadoDoCertificado, pontoDaAba } from "@/utils/certificadoA1";
import { SaleDetailModal } from "@/components/screens/vendas/SaleDetailModal";
import { corpoDaPendente, esperaNcm, semNcmDoErro } from "@/utils/notaSemNcm";
import { NotaPendente, type PreenchidoAgora } from "@/components/nfe55/NotaPendente";
import { salesApi } from "@/services/salesApi";
import { AbaEmitirNfse } from "@/components/screens/nfe/AbaEmitirNfse";
import { useNfseConfig } from "@/hooks/useNfseConfig";
import { pontoDaAbaNfse, situacaoDe } from "@/utils/nfseProntoParaEmitir";
import { EmitNfceForm, type NfcePrefill } from "@/components/screens/nfe/EmitNfceForm";
import { RegimeFiscal } from "@/components/screens/nfe/TabConfig";
import { RequireCompanyScope } from "@/components/RequireCompanyScope";
import { usePdvSettings } from "@/hooks/usePdvSettings";
import { readMatconSettings, type MatconSettings } from "@/constants/matcon";
import { router, useLocalSearchParams } from "expo-router";
import { querAbaCertificado, querAbaNfce } from "@/utils/checkinDestino";
import { useCompanyProfile } from "@/hooks/useCompanyProfile";
import { AbaEmitirNfce } from "@/components/screens/nfe/AbaEmitirNfce";
import { CupomNasEmpresas } from "@/components/nfce/ativacao/CupomNasEmpresas";
import { useNfceAtivacao } from "@/hooks/useNfceAtivacao";
import { pontoDaAbaNfce } from "@/utils/nfceAtivacao";
import { contaSemCnpj, MSG_NOTA_PRECISA_CNPJ } from "@/utils/documentoEmpresa";
import { RelatorioNotasModal } from "@/components/screens/nfe/RelatorioNotasModal";
import { LimiteDeNotasDaLoja, LimiteDasLojas } from "@/components/screens/nfe/LimiteDeNotas";

// IS_NARROW: breakpoint para KPI cards compactos em telas estreitas (<500px)
const IS_NARROW = typeof window !== "undefined" ? window.innerWidth < 500 : false;

// Mai/2026 audit: refetch dinâmico quando há nota em status='processando' +
// botão de refresh manual + ESC fecha modal de cancel.
// Mai/2026 reemissão: card rejeitado ganha ação "Reemitir" — busca detalhe
// da nota (sale_id+items), hidrata EmitNfceForm via prop `prefill`, troca
// pra aba "Emitir NFC-e". Backend mantém idempotência só pra autorizada/processando.
// Jun/2026: "Visualizar" gera a 2ª via térmica (danfe-termica) quando autorizada;
// "Reemitir" passa a cobrir qualquer status de falha (rejeitada/erro/falha).
//
// 19/08/2026 (QA — dedup de header): prop `embedded?: boolean` (default
// false, varejo não muda) suprime o <PageHeader> interno quando a tela é
// embutida em app/studio/(estudio)/gestao/nfe.tsx, que já renderiza seu
// próprio título "Notas fiscais do estúdio" + subtítulo. Sem isso, o Studio
// mostrava título+subtítulo do wrapper E título+subtítulo do PageHeader —
// 2 blocos redundantes. O botão de refresh continua visível (é funcional,
// não decorativo).
function NfeScreenInner({ embedded }: { embedded?: boolean }) {
  const { company, isDemo } = useAuthStore();
  const qc = useQueryClient();
  // 20/10/2026: conta sem CNPJ (cadastro com CPF). A tela abre normalmente;
  // um aviso curto diz que nota fiscal precisa de CNPJ e onde informar.
  // O backend recusa a emissao com o mesmo texto (CNPJ_REQUIRED).
  const { profile: perfilDaEmpresa } = useCompanyProfile();
  const semCnpj = contaSemCnpj(perfilDaEmpresa);
  // 19/10/2026 (tq-31): quem escolheu "Emitir nota fiscal" no check-in chega
  // com ?tab=certificado e abre direto na aba "Certificado A1".
  const params = useLocalSearchParams<{ tab?: string; nota?: string }>();
  // 20/12/2026 (F1-8): ?tab=nfce abre direto no "Pronto para emitir?".
  const [tab, setTab] = useState(() => (querAbaNfce(params.tab) ? TAB_NFCE : querAbaCertificado(params.tab) ? TAB_CERTIFICADO : 0));
  useEffect(() => {
    if (querAbaCertificado(params.tab)) setTab(TAB_CERTIFICADO);
    else if (querAbaNfce(params.tab)) setTab(TAB_NFCE);
  }, [params.tab]);

  // 22/09/2026 (Matcon M2 — fiscal do Simples, docs/CONTRACT_MATCON.md
  // §M2): a config da NF-e (nfce_config) não tem tela própria hoje — só
  // a frase do regime fiscal entra aqui, num card no topo de "Emitir
  // NF-e", e só pra quem tem o módulo Matcon ligado (é essa loja que
  // precisa decidir o regime pra ver a pergunta do CEST no cadastro).
  const { settings: pdvSettings } = usePdvSettings();
  const matconEnabled = readMatconSettings(pdvSettings as Partial<MatconSettings>).matcon_enabled;
  const [cancelTarget, setCancelTarget] = useState<NfceEmission | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [tipoFilter, setTipoFilter] = useState<"all" | "nfce" | "nfe">("all");
  const [statusFilter, setStatusFilter] = useState<"all" | NfceStatus>("all");
  // 18/12/2026: relatório de notas (PDF ou .zip de XML) da loja ativa.
  const [relatorioAberto, setRelatorioAberto] = useState(false);

  // Estado anterior pra calcular refetchInterval com base nos dados
  const [hasProcessing, setHasProcessing] = useState(false);

  // Prefill da reemissão (set pelo handleReemit, lido pelo EmitNfceForm).
  // Sobrevive a troca de aba — usuário pode ir ver outros cards e voltar.
  const [reemitPrefill, setReemitPrefill] = useState<NfcePrefill | null>(null);
  const [reemitLoadingId, setReemitLoadingId] = useState<string | null>(null);
  const [vendaDaPendente, setVendaDaPendente] = useState<string | null>(null);
  const [ncmAberto, setNcmAberto] = useState<string | null>(null);

  // 28/12/2026: ?nota=<id> ("Precisa de você", no Painel) abre a lista nas
  // pendentes, com o NCM daquela nota aberto. O endereço é limpo um instante
  // depois (a tela pode montar duas vezes na troca de rota) e devolve "undefined".
  const notaDoLink = typeof params.nota === "string" && params.nota && params.nota !== "undefined" ? params.nota : null;
  useEffect(() => {
    if (!notaDoLink) return;
    setTab(0);
    setTipoFilter("all");
    setStatusFilter("pendente");
    setNcmAberto(notaDoLink);
    const t = setTimeout(() => { try { router.setParams({ nota: undefined } as any); } catch { /* fica no endereço */ } }, 500);
    return () => clearTimeout(t);
  }, [notaDoLink]);

  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: ["nfce-emissions", company?.id],
    queryFn: () => nfceApi.list(company!.id),
    enabled: !!company?.id && !isDemo,
    staleTime: 5000,
    // Auto-refetch a cada 4s quando há nota processando (espera SEFAZ
    // confirmar). Para de pollar assim que todas viram terminal.
    refetchInterval: hasProcessing ? 4000 : false,
  });
  const emissions: NfceEmission[] = data?.emissions || [];
  const stats = data?.stats;

  // 14/10/2026: ponto colorido da aba "Certificado A1" (mesma query da aba, então
  // abrir a aba não repete a chamada). Falha ao carregar = sem ponto, nada quebra.
  const certQuery = useFiscalCertificate(!isDemo ? company?.id : null);
  const certDot = certQuery.data
    ? { ok: Colors.green, aviso: Colors.amber, erro: Colors.red }[pontoDaAba(estadoDoCertificado(certQuery.data.cert))]
    : undefined;

  // 10/11/2026: ponto da aba "Emitir NFS-e" (verde emitindo, vermelho com
  // problema, âmbar faltando passo). Mesma chave de cache da aba.
  const nfseCfg = useNfseConfig(!isDemo ? company?.id : null);
  const pontoNfse = pontoDaAbaNfse(situacaoDe(nfseCfg.config.data || null));
  const nfseDot = pontoNfse ? { ok: Colors.green, aviso: Colors.amber, erro: Colors.red }[pontoNfse] : undefined;
  const TAB_NFSE = TABS.indexOf("Emitir NFS-e");

  // 20/12/2026 (F1-8): ponto da aba "Emitir NFC-e" (verde emitindo, âmbar
  // faltando passo). Servidor sem a rota = sem ponto, nada quebra.
  const ativacaoNfce = useNfceAtivacao(!isDemo ? company?.id : null);
  const pontoNfce = pontoDaAbaNfce(ativacaoNfce.consulta.data);
  const nfceDot = pontoNfce ? { ok: Colors.green, aviso: Colors.amber }[pontoNfce] : undefined;

  // Atualiza flag hasProcessing quando emissions mudam
  useEffect(() => {
    const hp = emissions.some(e => e.status === "processando");
    if (hp !== hasProcessing) setHasProcessing(hp);
  }, [emissions, hasProcessing]);

  // ESC fecha modal de cancel (só web)
  useEffect(() => {
    if (Platform.OS !== "web" || typeof window === "undefined") return;
    if (!cancelTarget) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") { setCancelTarget(null); setCancelReason(""); }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [cancelTarget]);

  const cancelMut = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      nfceApi.cancel(company!.id, id, reason),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["nfce-emissions", company?.id] });
      toast.success("Nota cancelada");
      setCancelTarget(null);
      setCancelReason("");
    },
    onError: (e: any) => toast.error(e?.message || "Erro ao cancelar"),
  });

  const totalEmitted    = stats?.total ?? emissions.length;
  const totalProcessing = emissions.filter(e => e.status === "processando").length;
  const totalRevenue    = stats?.total_value ?? emissions
    .filter(e => e.status === "autorizada")
    .reduce((s, e) => s + Number(e.total_nfce || 0), 0);

  const filtered = emissions.filter(e => {
    if (tipoFilter !== "all" && e.tipo !== tipoFilter) return false;
    if (statusFilter !== "all" && e.status !== statusFilter) return false;
    return true;
  });

  // "Visualizar" = 2ª via térmica (DANFE 80mm) quando autorizada. Para notas
  // não autorizadas, mostra o status/motivo (não há o que reimprimir ainda).
  async function handleViewEmission(emission: NfceEmission) {
    if (!company?.id) return;
    if (emission.status === "autorizada") {
      try {
        await openDanfeTermica(company.id, emission.id);
      } catch (e: any) {
        toast.error(e?.message || "Não foi possível gerar a 2ª via");
      }
      return;
    }
    if (emission.error_message) {
      toast.error(emission.error_message);
      return;
    }
    const label = STATUS_MAP[emission.status]?.label || emission.status;
    toast.info(`${label}${emission.protocolo ? " · Protocolo " + emission.protocolo : ""}`);
  }

  // "Folha A4" = a mesma nota em folha A4, ao lado da 2ª via (o cupom não muda).
  async function handleViewA4(emission: NfceEmission) {
    if (!company?.id) return;
    try {
      await openDanfeTermica(company.id, emission.id, "a4");
    } catch (e: any) {
      toast.error(e?.message || "Não foi possível gerar a folha A4");
    }
  }

  function handleConfirmCancel() {
    if (!cancelTarget) return;
    if (cancelReason.trim().length < 15) {
      toast.error("O motivo precisa ter ao menos 15 caracteres (regra SEFAZ)");
      return;
    }
    cancelMut.mutate({ id: cancelTarget.id, reason: cancelReason.trim() });
  }

  function handleManualRefresh() {
    refetch();
    toast.info("Atualizando...");
  }

  // Reemitir: busca o detalhe da nota com falha (LIST não traz sale_id/items),
  // monta o prefill e troca pra aba "Emitir NFC-e". O backend já entende que
  // sale_id com nota anterior rejeitada/erro libera nova emissão (reusa número).
  async function handleReemit(emission: NfceEmission) {
    if (!company?.id) return;
    if (!isFailedStatus(emission.status)) {
      toast.error("Reemissão só é permitida para notas com falha (rejeitada/erro)");
      return;
    }
    setReemitLoadingId(emission.id);
    try {
      const { emission: full } = await nfceApi.get(company.id, emission.id);
      const rawItems = (full as any).items;
      const items = Array.isArray(rawItems)
        ? rawItems
        : typeof rawItems === "string"
          ? (() => { try { return JSON.parse(rawItems); } catch { return []; } })()
          : [];

      setReemitPrefill({
        rejectedFromId:     full.id,
        rejectedFromNumero: full.numero,
        rejectedFromTipo:   full.tipo,
        rejectedAt:         full.created_at,
        rejectedReason:     full.error_message,
        sale_id:            (full as any).sale_id ?? null,
        items,
        customer_cpf:       full.customer_cpf,
        customer_name:      full.customer_name,
        payment_method:     full.payment_method,
      });
      setTab(2);
      toast.info(`Nota #${full.numero} carregada. Revise NCM antes de emitir.`);
    } catch (e: any) {
      toast.error(e?.message || "Erro ao carregar dados da nota");
    } finally {
      setReemitLoadingId(null);
    }
  }

  // 22/12/2026: a nota que espera o NCM abre na própria linha e sai dali, com
  // os itens e as formas que ela já guardou. A da troca reemite pela troca.
  async function emitirNaLinha(emission: NfceEmission, p: PreenchidoAgora): Promise<number | null> {
    if (!company?.id) return null;
    try {
      const { emission: full } = await nfceApi.get(company.id, emission.id);
      if ((full.tipo as string) === "nfe_devolucao" && full.sale_id) {
        const r = await salesApi.reemitTrocaFiscal(company.id, full.sale_id, p.avulsos);
        const po: any[] = r?.fiscal?.per_origin || [];
        const ruim = po.find((x) => x.status !== "autorizada");
        if (ruim) toast.info(ruim.error || "A nota ainda não saiu.");
        else toast.success("NF-e de devolução reprocessada com sucesso.");
        if (!ruim || !esperaNcm({ status: ruim.status, error_message: ruim.error })) setNcmAberto(null);
        return null;
      }
      const r = await nfceApi.emit(company.id, { ...corpoDaPendente(full), ...(p.avulsos.length ? { ncm_avulsos: p.avulsos } : {}) });
      if (r?.nfce?.status === "autorizada") return r.nfce.numero ?? null;
      // Recusada ou ainda no governo: quem conta é a linha, já atualizada.
      if (r?.nfce?.status === "rejeitada") toast.error(r.nfce.error_message || "Nota rejeitada pela SEFAZ");
      setNcmAberto(null);
      return null;
    } catch (e: any) {
      if (semNcmDoErro(e)) toast.info(e.message);
      else {
        toast.error(e?.message || "Erro ao emitir a nota");
        // Sem resposta do servidor (rede), o bloco fica: nada se perde.
        if (e?.data?.code || e?.data?.nfce) setNcmAberto(null);
      }
      return null;
    } finally {
      qc.invalidateQueries({ queryKey: ["nfce-emissions", company?.id] });
    }
  }

  // Pendente por outro motivo: com venda, abre a venda.
  async function emitirPendente(emission: NfceEmission) {
    if (!company?.id || reemitLoadingId) return;
    if (esperaNcm(emission)) { setNcmAberto(emission.id); return; }
    setReemitLoadingId(emission.id);
    try {
      const { emission: full } = await nfceApi.get(company.id, emission.id);
      if (full.sale_id) { setVendaDaPendente(full.sale_id); return; }
      const r = await nfceApi.emit(company.id, corpoDaPendente(full));
      if (r?.nfce?.status === "rejeitada") toast.error(r.nfce.error_message || "Nota rejeitada pela SEFAZ");
      else toast.success(`Nota fiscal #${r.nfce.numero} emitida.`);
    } catch (e: any) {
      if (semNcmDoErro(e)) toast.info(e.message);
      else toast.error(e?.message || "Erro ao emitir a nota");
    } finally {
      setReemitLoadingId(null);
      qc.invalidateQueries({ queryKey: ["nfce-emissions", company?.id] });
    }
  }

  // Filtros aplicados — quando 0 resultados mas há emissions, mostra dica
  const filtersActive = tipoFilter !== "all" || statusFilter !== "all";

  // Botao de refresh — em cabecalho normal vira acao do ScreenHero; embutida
  // no Studio continua sozinho, alinhado a direita (o wrapper de la ja tem
  // titulo). E funcional, nao decorativo: nao some em nenhum dos dois casos.
  var refreshBtn = (
    <Pressable
      onPress={handleManualRefresh}
      disabled={isFetching}
      style={[s.refreshBtn, isFetching && { opacity: 0.5 }]}
      accessibilityLabel="Atualizar lista de notas"
    >
      {isFetching
        ? <ActivityIndicator size="small" color={Colors.violet3} />
        : <Icon name="refresh" size={16} color={Colors.violet3} />}
    </Pressable>
  );

  // 18/12/2026: "Relatório" no fim da linha de filtros da aba Documentos.
  // Sempre à mão na aba: sem NFC-e/NF-e emitida a lista fica vazia, mas o
  // relatório cobre NFS-e também, então o botão aparece acima do vazio.
  const relatorioBtn = company?.id && !isDemo ? (
    <Pressable
      onPress={() => setRelatorioAberto(true)}
      style={[ns.chip, s.relatorioBtn]}
      accessibilityRole="button"
      accessibilityLabel="Gerar relatório de notas fiscais"
      testID="nfe-relatorio-btn"
    >
      <Icon name="download" size={13} color={Colors.violet3} />
      <Text style={[ns.chipText, s.relatorioBtnText]}>Relatório</Text>
    </Pressable>
  ) : null;

  return (
    <ScrollView style={s.scr} contentContainerStyle={s.cnt}>
      {/* 01/09/2026 (QA onda 2 — cabeçalho unificado): o "Notas fiscais" plano
          virou o mesmo ScreenHero das outras onze abas. Métricas do subtítulo:
          quantas notas saíram, quanto isso faturou e quantas ainda esperam a
          SEFAZ — a terceira é a única que pede ação, então é ela que carrega a
          cor. */}
      {embedded ? (
        <View style={[s.headerRow, s.headerRowEmbedded]}>{refreshBtn}</View>
      ) : (
        <ScreenHero
          eyebrow="Documentos fiscais"
          title="Notas fiscais"
          live
          subtitle={
            emissions.length === 0 && !isLoading
              ? "NFC-e (consumidor) e NF-e (B2B) via Nuvem Fiscal. Nenhuma nota emitida ainda."
              : (
                <>
                  {pluralize(totalEmitted, "nota emitida", "notas emitidas")} · {fmt(totalRevenue)} faturados ·{" "}
                  {totalProcessing > 0 ? (
                    <Text style={{ color: Colors.amber, fontWeight: "600" }}>
                      {pluralize(totalProcessing, "nota esperando a SEFAZ", "notas esperando a SEFAZ")}
                    </Text>
                  ) : (
                    <Text style={{ color: Colors.green, fontWeight: "600" }}>nenhuma esperando a SEFAZ</Text>
                  )}
                </>
              )
          }
          actions={
            <>
              {refreshBtn}
              {company?.id ? (
                <Pressable onPress={() => setTab(2)} style={s.emitBtn}>
                  <Icon name="plus" size={14} color="#fff" />
                  <Text style={s.emitBtnText}>Emitir NFC-e</Text>
                </Pressable>
              ) : null}
            </>
          }
        />
      )}

      {/* 21/12/2026 (F1-4): contador das notas do mês na loja do Essencial,
          sempre no alto; a faixa (passou) ou o convite (dois meses) logo
          abaixo. O servidor decide quem vê (limite null = nada). Nunca trava. */}
      {company?.id && !isDemo ? <LimiteDeNotasDaLoja key={company.id} companyId={company.id} /> : null}

      {semCnpj && (
        <View style={s.reemitPendingBanner} testID="nfe-precisa-cnpj">
          <Icon name="info" size={14} color={Colors.violet3} />
          <Text style={s.reemitPendingText}>{MSG_NOTA_PRECISA_CNPJ}</Text>
        </View>
      )}

      <View style={s.kpis}>
        <View style={s.kpi}>
          <Text style={s.kv}>{totalEmitted}</Text>
          <Text style={s.kl}>Emitidas</Text>
        </View>
        <View style={s.kpi}>
          <Text style={[s.kv, { color: Colors.green }]}>{fmt(totalRevenue)}</Text>
          <Text style={s.kl}>Faturado</Text>
        </View>
        <View style={s.kpi}>
          <Text style={[s.kv, { color: totalProcessing > 0 ? Colors.amber : Colors.green }]}>
            {totalProcessing}
          </Text>
          <Text style={s.kl}>Processando</Text>
        </View>
      </View>

      {hasProcessing && (
        <View style={s.processingBanner}>
          <ActivityIndicator size="small" color={Colors.amber} />
          <Text style={s.processingText}>
            Há {totalProcessing} nota{totalProcessing > 1 ? "s" : ""} aguardando confirmação da SEFAZ. Atualizando automaticamente...
          </Text>
        </View>
      )}

      {reemitPrefill && tab !== 2 && (
        <Pressable onPress={() => setTab(2)} style={s.reemitPendingBanner} accessibilityLabel="Voltar para reemissão em andamento">
          <Icon name="refresh" size={14} color={Colors.violet3} />
          <Text style={s.reemitPendingText}>
            Reemissão da nota #{reemitPrefill.rejectedFromNumero} em andamento. Toque para retomar.
          </Text>
        </Pressable>
      )}

      <ScreenTabs
        tabs={TABS.map((t, i) => ({ key: t, label: t, dot: i === TAB_CERTIFICADO ? certDot : i === TAB_NFSE ? nfseDot : i === TAB_NFCE ? nfceDot : undefined }))}
        active={TABS[tab]}
        onSelect={(k) => setTab(TABS.indexOf(k))}
      />

      {isLoading && tab === 0 && <ListSkeleton rows={4} />}

      {tab === 0 && !isLoading && (
        <View>
          {emissions.length === 0 && relatorioBtn ? (
            <View style={s.relatorioSozinho}>{relatorioBtn}</View>
          ) : null}
          {emissions.length === 0 ? (
            /* 01/09/2026 (QA onda 2): o texto apontava pra cima ("use as abas
               acima") em vez de levar. Agora o estado vazio tem a saída dentro
               dele: botão primário abre a emissão de NFC-e (o caso do balcão) e
               o secundário, a de NFS-e (serviço). */
            <EmptyState
              icon="file_text"
              iconColor={Colors.violet3}
              title="Nenhuma nota fiscal emitida"
              subtitle="Emita a primeira daqui mesmo: NFC-e para venda no balcão, NFS-e para serviço prestado."
              actionLabel="Emitir NFC-e"
              onAction={() => setTab(2)}
              secondaryLabel="Emitir NFS-e"
              onSecondary={() => setTab(1)}
            />
          ) : (
            <>
              <View style={{ flexDirection: "row", gap: 6, marginBottom: 12, flexWrap: "wrap" }}>
                {(["all", "nfce", "nfe"] as const).map(t => (
                  <Pressable key={t} onPress={() => setTipoFilter(t)} style={[ns.chip, tipoFilter === t && ns.chipActive]}>
                    <Text style={[ns.chipText, tipoFilter === t && ns.chipTextActive]}>
                      {t === "all" ? "Todas" : t.toUpperCase()}
                    </Text>
                  </Pressable>
                ))}
                {(["all", "autorizada", "processando", "pendente", "cancelada", "rejeitada", "erro"] as const).map(st => (
                  <Pressable key={st} onPress={() => setStatusFilter(st)} style={[ns.chip, statusFilter === st && ns.chipActive]}>
                    <Text style={[ns.chipText, statusFilter === st && ns.chipTextActive]}>
                      {st === "all" ? "Todos" : STATUS_MAP[st]?.label || st}
                    </Text>
                  </Pressable>
                ))}
                {relatorioBtn}
              </View>
              <View style={ns.listCard}>
                {filtered.map(e => (
                  <EmissionRow
                    key={e.id}
                    emission={e}
                    onCancel={() => { setCancelTarget(e); setCancelReason(""); }}
                    onView={() => handleViewEmission(e)}
                    onViewA4={() => handleViewA4(e)}
                    onChanged={() => qc.invalidateQueries({ queryKey: ["nfce-emissions", company?.id] })}
                    bloco={ncmAberto === e.id && company?.id ? (
                      <NotaPendente semMoldura companyId={company.id} nfceId={e.id} onEmitir={(p) => emitirNaLinha(e, p)} />
                    ) : undefined}
                    onFechar={() => setNcmAberto(null)}
                    onReemit={
                      e.status === "pendente"
                        ? () => emitirPendente(e)
                        : isFailedStatus(e.status)
                        ? () => { if (reemitLoadingId !== e.id) handleReemit(e); }
                        : undefined
                    }
                  />
                ))}
                {filtered.length === 0 && (
                  <View style={{ alignItems: "center", paddingVertical: 30, gap: 8 }}>
                    <Text style={{ fontSize: 12, color: Colors.ink3 }}>Nenhuma nota com este filtro</Text>
                    {filtersActive && (
                      <Pressable
                        onPress={() => { setTipoFilter("all"); setStatusFilter("all"); }}
                        style={s.clearFilterBtn}>
                        <Text style={s.clearFilterText}>Limpar filtros</Text>
                      </Pressable>
                    )}
                  </View>
                )}
              </View>
            </>
          )}
        </View>
      )}

      {/* 10/11/2026: "Pronto para emitir NFS-e?" (mockup nfse-configuracao-loja.html)
          em cima; a emissão avulsa de hoje fica embaixo, travada até a loja emitir. */}
      {tab === 1 && company?.id && (
        <AbaEmitirNfse key={company.id} companyId={company.id} onIrParaCertificado={() => setTab(TAB_CERTIFICADO)} />
      )}
      {tab === 2 && company?.id && matconEnabled && (
        <View style={s.regimeCard} testID="nfe-regime-card">
          <RegimeFiscal companyId={company.id} />
        </View>
      )}
      {/* 20/12/2026 (F1-8): "Pronto para emitir?" em cima; a emissão avulsa
          de hoje fica embaixo, travada até a loja ligar a própria NFC-e. */}
      {tab === TAB_NFCE && company?.id && (
        <AbaEmitirNfce key={company.id} companyId={company.id} semCnpj={semCnpj} onIrParaCertificado={() => setTab(TAB_CERTIFICADO)} onSair={() => setTab(0)}>
          <EmitNfceForm
            // key força remount quando o usuário inicia outra reemissão,
            // garantindo que o useState do form re-leia o prefill novo.
            key={reemitPrefill?.rejectedFromId || "fresh"}
            companyId={company.id}
            prefill={reemitPrefill}
            onClearPrefill={() => setReemitPrefill(null)}
          />
        </AbaEmitirNfce>
      )}

      {/* 14/10/2026: o dono cadastra o próprio certificado A1 (ou pede ajuda da
          Aura). `key` por empresa: trocar de empresa remonta e descarta senha
          e arquivo digitados. Não é módulo novo: herda o gate do NF-e. */}
      {tab === TAB_CERTIFICADO && company?.id && (
        <TabCertificado key={company.id} companyId={company.id} onEmitir={() => setTab(TAB_NFCE)} />
      )}

      {relatorioAberto && company?.id ? (
        <RelatorioNotasModal key={company.id} companyId={company.id} onFechar={() => setRelatorioAberto(false)} />
      ) : null}

      {/* Modal inline de cancelamento (com input para motivo, regra SEFAZ ≥ 15 chars) */}
      {cancelTarget && (
        <View style={s.modalOverlay}>
          <Pressable style={s.modalBackdrop} onPress={() => { setCancelTarget(null); setCancelReason(""); }} />
          <View style={s.modalCard}>
            <Text style={s.modalTitle}>Cancelar nota fiscal?</Text>
            <Text style={s.modalDesc}>
              {cancelTarget.tipo === "nfe" ? "NF-e" : "NFC-e"} #{cancelTarget.numero} · {fmt(cancelTarget.total_nfce)}.
              A SEFAZ exige um motivo (mín. 15 caracteres). Esta ação não pode ser desfeita.
            </Text>
            <TextInput
              style={[ns.fInput, { minHeight: 80, marginTop: 4 }]}
              value={cancelReason}
              onChangeText={setCancelReason}
              placeholder="Ex: Erro de digitação no valor / produto trocado..."
              placeholderTextColor={Colors.ink3}
              multiline
              autoFocus
            />
            <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 6 }}>
              <Text style={{ fontSize: 10, color: Colors.ink3 }}>{cancelReason.trim().length} / 15</Text>
              <Text style={{ fontSize: 10, color: cancelReason.trim().length >= 15 ? Colors.green : Colors.amber }}>
                {cancelReason.trim().length >= 15 ? "OK" : "Faltam " + Math.max(0, 15 - cancelReason.trim().length) + " caracteres"}
              </Text>
            </View>
            <View style={s.modalActions}>
              <Pressable style={s.modalCancelBtn}
                onPress={() => { setCancelTarget(null); setCancelReason(""); }}>
                <Text style={s.modalCancelText}>Voltar (Esc)</Text>
              </Pressable>
              <Pressable
                style={[s.modalConfirmBtn, (cancelReason.trim().length < 15 || cancelMut.isPending) && { opacity: 0.5 }]}
                disabled={cancelReason.trim().length < 15 || cancelMut.isPending}
                onPress={handleConfirmCancel}>
                <Text style={s.modalConfirmText}>{cancelMut.isPending ? "Cancelando..." : "Cancelar nota"}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      )}
      <SaleDetailModal
        visible={!!vendaDaPendente}
        saleId={vendaDaPendente}
        companyId={company?.id}
        onClose={() => { setVendaDaPendente(null); qc.invalidateQueries({ queryKey: ["nfce-emissions", company?.id] }); }}
      />
    </ScrollView>
  );
}

export default function NfeScreen({ embedded }: { embedded?: boolean } = {}) {
  return (
    <RequireCompanyScope
      context="nfe"
      actionLabel="emitir nota fiscal"
      // F1-4: em "Todas as lojas", uma linha por CNPJ do Essencial (nada se soma).
      abaixo={<><CupomNasEmpresas /><LimiteDasLojas /></>}
    >
      <NfeScreenInner embedded={embedded} />
    </RequireCompanyScope>
  );
}

const s = StyleSheet.create({
  scr: { flex: 1 },
  cnt: { padding: IS_WIDE ? 32 : 20, paddingBottom: 48, maxWidth: 960, alignSelf: "center", width: "100%" },
  // Matcon M2: card pequeno da frase de regime fiscal, no topo de "Emitir
  // NF-e" — mesmo cartão visual do resto da tela (bg3/border), só menor
  // que ns.formCard pra não competir com o form logo abaixo.
  regimeCard: {
    backgroundColor: Colors.bg3, borderRadius: 16, padding: 16,
    borderWidth: 1, borderColor: Colors.border, marginBottom: 16,
  },
  headerRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  // Quando embutida (Studio), o título some e só sobra o botão de refresh —
  // alinha ele à direita como já era visualmente antes.
  headerRowEmbedded: { justifyContent: "flex-end" },
  refreshBtn: {
    width: 38, height: 38, borderRadius: 10,
    backgroundColor: Colors.violetD, borderWidth: 1, borderColor: Colors.border2,
    alignItems: "center", justifyContent: "center",
  },
  // Mobile fix: flexWrap pra quando o 4º card (crítico) aparece;
  // minWidth "30%" garante 3 cards por linha em mobile sem espremer.
  kpis: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 16 },
  kpi: { flex: 1, minWidth: IS_WIDE ? 140 : "30%", backgroundColor: Colors.bg3, borderRadius: 14, padding: 14, borderWidth: 1, borderColor: Colors.border, alignItems: "center", gap: 4 },
  // Mobile fix: fontSize reduzido em telas estreitas pra valores monetários
  // não transbordar os ~86px de largura interna disponível por card.
  kv: { fontSize: IS_NARROW ? 13 : 20, fontWeight: "800", color: Colors.ink },
  kl: { fontSize: 9, color: Colors.ink3, textTransform: "uppercase", letterSpacing: 0.5 },
  processingBanner: {
    flexDirection: "row", alignItems: "center", gap: 10,
    backgroundColor: Colors.amberD, borderRadius: 10, padding: 12,
    marginBottom: 12, borderWidth: 1, borderColor: "rgba(251,191,36,0.25)",
  },
  processingText: { flex: 1, fontSize: 12, color: Colors.amber, fontWeight: "600" },
  reemitPendingBanner: {
    flexDirection: "row", alignItems: "center", gap: 10,
    backgroundColor: Colors.violetD, borderRadius: 10, padding: 12,
    marginBottom: 12, borderWidth: 1, borderColor: Colors.violet3 + "44",
  },
  reemitPendingText: { flex: 1, fontSize: 12, color: Colors.violet3, fontWeight: "600" },
  emitBtn: {
    flexDirection: "row", alignItems: "center", gap: 6,
    backgroundColor: Colors.violet, borderRadius: 10,
    paddingHorizontal: 16, paddingVertical: 10,
  },
  emitBtnText: { fontSize: 13, color: "#fff", fontWeight: "700" },
  clearFilterBtn: {
    paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8,
    backgroundColor: Colors.violetD, borderWidth: 1, borderColor: Colors.border2,
  },
  clearFilterText: { fontSize: 11, color: Colors.violet3, fontWeight: "600" },
  relatorioBtn: { flexDirection: "row", alignItems: "center", gap: 6, borderColor: Colors.border2 },
  relatorioBtnText: { color: Colors.violet3, fontWeight: "700" },
  relatorioSozinho: { flexDirection: "row", justifyContent: "flex-end", marginBottom: 12 },

  modalOverlay: {
    position: (Platform.OS === "web" ? "fixed" : "absolute") as any,
    top: 0, left: 0, right: 0, bottom: 0,
    justifyContent: "center", alignItems: "center",
    zIndex: 9999,
  },
  modalBackdrop: {
    position: "absolute" as any,
    top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: "rgba(0,0,0,0.6)",
  },
  modalCard: {
    backgroundColor: Colors.bg3,
    borderRadius: 20,
    padding: 24,
    maxWidth: 460,
    width: "92%",
    borderWidth: 1,
    borderColor: Colors.border2,
    zIndex: 10000,
  },
  modalTitle: { fontSize: 18, fontWeight: "700", color: Colors.ink, marginBottom: 8 },
  modalDesc: { fontSize: 13, color: Colors.ink3, lineHeight: 20, marginBottom: 12 },
  modalActions: { flexDirection: "row", gap: 10, marginTop: 18 },
  modalCancelBtn: {
    flex: 1, paddingVertical: 13, borderRadius: 12,
    borderWidth: 1, borderColor: Colors.border, alignItems: "center",
  },
  modalCancelText: { fontSize: 14, color: Colors.ink3, fontWeight: "600" },
  modalConfirmBtn: {
    flex: 1, paddingVertical: 13, borderRadius: 12,
    backgroundColor: Colors.red, alignItems: "center",
  },
  modalConfirmText: { fontSize: 14, color: "#fff", fontWeight: "700" },
});
