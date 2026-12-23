// ============================================================
// AURA. — PDV · Troca v3 · Step 5 — SUCESSO
//
// 24/05/2026 — Novo na v3.
// 25/05/2026 — NfceActions integrado.
// 26/05/2026 (fixes B3 + A3 da auditoria):
//   B3 — cross-filial: usa result.origin_company_id como companyId
//   fiscal (sale gravada na origem).
//   A3 — split: monta payments[] array a partir de paymentSplits
//   prop (em vez de paymentMethod singular).
// 29/05/2026 (fase2):
//   - Status fiscal usa result.fiscal.per_origin[] (resposta real
//     do backend fase1). Substitui strings fixas por status dinamico.
// 29/05/2026 (C5+C6.2):
//   - fiscalOriginStatus cobre pendente + none + falha honestamente.
//   - Botao Reemitir nota quando ha falha ou pendente.
//   - handleReemitir usa salesApi.reemitTrocaFiscal (22/12/2026)
//     (mesmo padrao de openReceipt/openDanfe — sem fetch cru/URL relativa).
// 29/05/2026 (fix 404 DANFE/Reemitir):
//   - getApiBase() ganhou fallback de producao (Railway), igual ao
//     BASE_URL de services/api.ts. Antes retornava "" quando
//     EXPO_PUBLIC_API_URL nao estava no bundle web, gerando URL relativa
//     que o Expo Router tratava como rota interna -> "Unmatched Route".
// 29/05/2026 (DANFE autenticado):
//   - openDanfe agora baixa o PDF via fetch com Authorization + blob e
//     abre em nova aba. A rota /print/danfe/devolucao/:saleId exige auth;
//     window.open direto nao manda o Bearer -> 401. Mesmo padrao do
//     NfceActions (openPrintNfceTermica).
// 02/06/2026 (fix cupom da troca):
//   - openReceipt ficou de fora da correcao de auth de 29/05 e ainda fazia
//     window.open(url) direto -> a rota /print/receipt exige auth e devolvia
//     {"error":"Token não fornecido"}. Agora busca o HTML via fetch com
//     Authorization (rota /preview, autoprint) e escreve numa nova janela,
//     mesmo padrao do SaleComplete (venda normal).
// 29/10/2026 (tq-39 — NFC-e da troca com valor a pagar recusada com 400):
//   - itens somavam o valor cheio e pagamentos so o liquido; o backend
//     (validatePayments) recusava. Agora (troca/notaDaTroca.ts): itens com o
//     desconto real no vDesc (lapis + desconto da troca rateado) e o credito
//     da devolucao entra como forma de pagamento "credito_troca" (tPag 05),
//     fechando a soma. total da nota = soma dos itens.
//   - fiscalCompanyId: `(Array.isArray(x) && x[0]) ?? companyId` devolvia
//     false sem origin_company_ids e nao caia em companyId. Corrigido.
// ============================================================
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { View, Text, Pressable, StyleSheet, Linking, Platform } from "react-native";
import { Colors } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import { openPrintWindow } from "@/services/printWindow";
import { toast } from "@/components/Toast";
import { imprimirNoQuadro, jaImprimiuSozinho, marcarImpressaSozinha, ehVendaDoServidor } from "@/services/impressaoNoQuadro";
import { imprimeNesteAparelho } from "@/utils/impressaoAutomatica";
import { ehIphoneInstalado } from "@/services/instalarApp";
import { useAuthStore } from "@/stores/auth";
import { NotaPendente, type PreenchidoAgora } from "@/components/nfe55/NotaPendente";
import { esperaNcm, TEXTOS_NOTA_PENDENTE, type NcmAvulso } from "@/utils/notaSemNcm";
import { salesApi } from "@/services/salesApi";
import { NfceActions, type NfceActionsItem } from "../NfceActions";
import type { SelectedSaleRow, PaymentSplit } from "./types";
import { fmtBRL } from "./types";
import { resumoSucesso } from "./devolucaoUtil";
import { nfceApi } from "@/services/nfceApi";
import { ValeUsadoBox, ValeDevolvidoBox } from "../ValeNaTelaFinal";
import { ValeNaoUsado } from "./ValeNaTroca";
import { METODO_VALE } from "@/utils/valePresente";
import { TEXTOS_DO_VALE_DEPOIS, valesDevolvidos, valesUsados } from "@/utils/valePresentePapel";
import { itensDaNotaDaTroca, pagamentosDaNotaDaTroca, totalDaNota } from "./notaDaTroca";

type Props = {
  companyId: string;
  result: any;
  selectedSales: SelectedSaleRow[];
  returnedValue: number;
  newValue: number;
  netAmount: number;
  /** 26/05/2026: splits do TrocaModal pra montar payments[] correto em NFC-e */
  paymentSplits?: PaymentSplit[];
  /** 22/12/2026: um vale-presente foi lido, mas a devolução cobriu tudo. */
  valeNaoUsado?: boolean;
  onClose: () => void;
  onNew: () => void;
  /** 17/11/2026 (p-164): pdv_settings da loja — auto_print_receipt liga o
   *  cupom da troca saindo sozinho, como o da venda (p-160). */
  pdvSettings?: { auto_print_receipt?: boolean | null } | null;
};

// Retorna label + cor para cada item de fiscal.per_origin.
// Helper no escopo do modulo — nunca injetar dentro de .map().
function fiscalOriginStatus(item: any): { label: string; color: string } {
  if (!item) return { label: "Processando...", color: "#fbbf24" };
  if (item.status === "autorizada") {
    const stratLabel =
      item.strategy === "cancel_reissue" ? "NFC-e cancelada" : "NF-e emitida";
    return { label: stratLabel, color: "#4ade80" };
  }
  if (item.status === "falha") {
    return { label: "Falhou — emitir manualmente", color: "#f87171" };
  }
  if (item.status === "pendente") {
    return { label: "Pendente de emissão", color: Colors.ink };
  }
  if (item.status === "none") {
    return { label: "Sem nota fiscal", color: "#94a3b8" };
  }
  return { label: "Processando...", color: "#fbbf24" };
}

export function Step5Success({
  companyId, result, selectedSales,
  returnedValue, newValue, netAmount,
  paymentSplits, valeNaoUsado,
  onClose, onNew, pdvSettings,
}: Props) {
  const { token, isDemo } = useAuthStore();

  const trocaSaleId = result?.sale?.id || result?.original_sale_ids?.[0] || "";
  const isCrossFilial = Boolean(result?.cross_filial);
  const originName = selectedSales[0]?.company_name || "—";
  const nfceStrategy = result?.nfce?.strategy || result?.fiscal?.strategy || "none";
  const receiptUrl = result?.receipt_url || (trocaSaleId ? `/companies/${companyId}/print/receipt/${trocaSaleId}` : "");

  // fiscal.per_origin[] — resposta real do backend (fase1).
  // Fallback para array vazio caso backend mais antigo nao retorne o campo.
  const perOriginInit: any[] = Array.isArray(result?.fiscal?.per_origin)
    ? result.fiscal.per_origin
    : [];

  // State local para refletir reemissao sem recarregar o modal inteiro.
  const [perOriginLocal, setPerOriginLocal] = useState<any[]>(perOriginInit);
  const [reemitindo, setReemitindo] = useState(false);

  // 26/05/2026 (B3): companyId fiscal = origem da sale.
  // 29/10/2026 (tq-39): `false ?? companyId` e false — o fallback nunca caia.
  const fiscalCompanyId: string =
    result?.fiscal_company_id ||
    result?.origin_company_id ||
    (Array.isArray(result?.origin_company_ids) ? result.origin_company_ids[0] : null) ||
    companyId;

  // 29/10/2026 (tq-39): itens com o desconto real da troca (vDesc).
  const newItemsRaw: any[] = Array.isArray(result?.new_items) ? result.new_items : [];
  const descontoDaTroca = Number(result?.discount_amount ?? result?.sale?.discount_amount ?? 0) || 0;
  const nfceItems: NfceActionsItem[] = itensDaNotaDaTroca(newItemsRaw, descontoDaTroca);

  // 22/09/2026 (M4 — docs/CONTRACT_MATCON.md §"Devolução de sobra de obra",
  // docs/mockups/matcon-m4-profundidade.html §"Confirmação e sucesso"):
  // "estoque +2 cx no lote 27B · vale de R$ 254,74". Leitura tolerante de
  // result.returns.items[] — backend antigo/sem Matcon não manda o campo
  // e nenhuma linha nova aparece (mesmo comportamento de hoje).
  const restockItemsRaw: any[] = Array.isArray(result?.returns?.items) ? result.returns.items : [];
  const restockResumo = resumoSucesso(restockItemsRaw.map((it: any) => {
    const factor = Number(it?.purchase_factor);
    const restockQty = Number(it?.restock_qty);
    const caixasFechadas = factor > 0 && Number.isFinite(restockQty) ? Math.round(restockQty / factor) : null;
    const credito = Number(
      it?.restock_credit ?? it?.credit_amount ??
      (Number.isFinite(restockQty) ? restockQty * Number(it?.unit_price || 0) : 0)
    ) || 0;
    return { caixasFechadas, lotCode: it?.lot_code || null, credito };
  }));

  const customerName = result?.sale?.customer_name || null;
  const customerPhone = result?.sale?.customer_phone || null;

  const paymentMethodFallback = (result?.sale?.payment_method || "dinheiro").toLowerCase()
    .replace("cartao_credito", "cartao")
    .replace("cartao_debito", "debito");

  // 29/10/2026 (tq-39): o que o cliente pagou (splits, ou a forma da venda de
  // troca) + o credito da devolucao (credito_troca) = valor da nota.
  // 22/12/2026: o vale-presente é uma forma própria na nota, e o que volta para
  // ele não é dinheiro devolvido na mão.
  const usadosAqui = valesUsados(result?.vale_presente);
  const devolvidosAqui = valesDevolvidos(result?.vale_presente);
  const pagoComVale = usadosAqui.reduce((t, v) => t + v.usado, 0);
  const deVolta = devolvidosAqui.reduce((t, v) => t + v.devolvido, 0);
  const daMao = parseFloat((netAmount - pagoComVale + deVolta).toFixed(2));
  const formas: Array<{ method: string; value: number }> = paymentSplits && paymentSplits.length > 0
    ? paymentSplits.map((p) => ({ method: p.method, value: p.amount }))
    : [{ method: paymentMethodFallback, value: daMao }];
  const pagos = pagoComVale > 0 ? [{ method: METODO_VALE as string, value: pagoComVale }, ...formas] : formas;
  const nfcePayments = pagamentosDaNotaDaTroca(nfceItems, pagos);
  const totalNota = totalDaNota(nfceItems);

  const showNfce = netAmount > 0 && nfceItems.length > 0 && !!trocaSaleId && !!fiscalCompanyId;

  // tq-25: mesma fonte e mesma regra do Caixa (usePdvState.autoEmitNfce).
  // Só consulta quando a nota vai aparecer (showNfce); sem config / erro /
  // carregando => false (segue sem emitir sozinho, como antes).
  const { data: nfceConfigData } = useQuery({
    queryKey:  ["nfce-config", fiscalCompanyId],
    queryFn:   () => nfceApi.getConfig(fiscalCompanyId),
    enabled:   showNfce && !isDemo,
    staleTime: 5 * 60_000,
  });
  const autoEmit =
    !!nfceConfigData?.config?.auto_emit_nfce && !!nfceConfigData?.config?.is_active;

  // C6.2 — reemissao fiscal. 22/12/2026: pelo salesApi. O endereco escrito aqui
  // nao tinha o /pdv, nao existia no servidor e o botao nao fazia nada.
  const avulsosRef = useRef<NcmAvulso[]>([]);
  const handleReemitir = async (preenchido?: PreenchidoAgora) => {
    if (preenchido) avulsosRef.current = avulsosRef.current.concat(preenchido.avulsos);
    setReemitindo(true);
    try {
      const data = await salesApi.reemitTrocaFiscal(fiscalCompanyId, result?.troca?.id ?? trocaSaleId, avulsosRef.current);
      const novas: any[] = data?.fiscal?.per_origin || [];
      if (novas.length) {
        // A resposta so traz as que esperavam: as outras origens ficam como estavam.
        setPerOriginLocal((atuais) => atuais.map((a) => novas.find((n) => n.origin_sale_id && n.origin_sale_id === a.origin_sale_id) || a));
      }
      if (preenchido?.salvos && novas.some((n) => n.status === "autorizada")) toast.success(TEXTOS_NOTA_PENDENTE.salvo(preenchido.salvos));
    } catch (e: any) {
      toast.error(e?.message || "Erro ao emitir a nota");
    } finally {
      setReemitindo(false);
    }
  };

  // 02/06/2026: cupom da troca. A rota /print/receipt exige auth — window.open
  // direto devolvia {"error":"Token não fornecido"}. Busca o HTML via fetch com
  // Authorization (variante /preview, autoprint) e escreve numa nova janela
  // (mesmo padrao de SaleComplete/openDanfe). Sem token na URL.
  async function openReceipt() {
    if (!receiptUrl) return;
    const baseFull = receiptUrl.startsWith("http") ? receiptUrl : `${getApiBase()}${receiptUrl}`;
    const previewUrl = baseFull.includes("/preview")
      ? baseFull
      : `${baseFull.replace(/\/$/, "")}/preview`;
    if (Platform.OS !== "web" || typeof window === "undefined") {
      Linking.openURL(previewUrl).catch(() => {});
      return;
    }
    // Fix 10/07 (relato Davi): janela sincrona no clique (printWindow).
    openPrintWindow(async () => {
      const resp = await fetch(previewUrl, { headers: { Authorization: `Bearer ${token}` } });
      if (!resp.ok) {
        let msg = "Não foi possível gerar o cupom da troca.";
        try { const j = await resp.json(); if (j?.error) msg = j.error; } catch {}
        return { ok: false as const, error: msg };
      }
      return { ok: true as const, html: await resp.text() };
    }, undefined, { tipoNoDesktop: "cupom" }).then((r) => { // ap-24a: direto no app para PC
      if (r === "blocked") window.alert("Pop-up bloqueado. Permita pop-ups para imprimir o cupom.");
    });
  }

  // 17/11/2026 (p-164): o cupom da troca sai sozinho com a mesma opção da
  // venda ("Imprimir o cupom ao finalizar a venda", por loja, e "Neste
  // aparelho não" por aparelho). Uma vez por troca, por quadro oculto
  // (services/impressaoNoQuadro), mesmo HTML do botão. A nota fiscal nunca
  // sai sozinha. O botão "Imprimir cupom" continua de reserva.
  useEffect(() => {
    if (Platform.OS !== "web" || typeof window === "undefined") return;
    if (isDemo || !token || !companyId || !receiptUrl || !ehVendaDoServidor(trocaSaleId)) return;
    if (jaImprimiuSozinho(trocaSaleId)) return;
    if (!imprimeNesteAparelho(pdvSettings as any, companyId)) return;
    if (ehIphoneInstalado()) return;
    marcarImpressaSozinha(trocaSaleId);
    const baseFull = receiptUrl.startsWith("http") ? receiptUrl : `${getApiBase()}${receiptUrl}`;
    const previewUrl = baseFull.includes("/preview") ? baseFull : `${baseFull.replace(/\/$/, "")}/preview`;
    let vivo = true;
    (async () => {
      try {
        const resp = await fetch(previewUrl, { headers: { Authorization: `Bearer ${token}` } });
        if (!vivo) return;
        if (!resp.ok) { toast.error("O cupom da troca não saiu sozinho. Toque em Imprimir cupom."); return; }
        const html = await resp.text();
        if (!vivo) return;
        if (imprimirNoQuadro(html) !== "ok") toast.error("O cupom da troca não saiu sozinho. Toque em Imprimir cupom.");
      } catch {
        if (vivo) toast.error("O cupom da troca não saiu sozinho. Toque em Imprimir cupom.");
      }
    })();
    return () => { vivo = false; };
  // Só na chegada ao passo final de cada troca.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trocaSaleId]);

  // 29/05/2026: DANFE da NF-e 55 de devolucao. A rota exige auth, entao
  // baixamos via fetch com Authorization + blob e abrimos em nova aba
  // (mesmo padrao do NfceActions). window.open direto -> 401.
  async function openDanfe() {
    if (!trocaSaleId) return;
    const url = `${getApiBase()}/companies/${fiscalCompanyId}/print/danfe/devolucao/${trocaSaleId}`;
    if (Platform.OS !== "web" || typeof window === "undefined") {
      // nativo: comportamento anterior (download + Linking)
      try {
        const resp = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
        if (!resp.ok) return;
        const blobUrl = URL.createObjectURL(await resp.blob());
        Linking.openURL(blobUrl).catch(() => {});
      } catch {}
      return;
    }
    // Fix 10/07 (relato Davi): janela sincrona no clique; blob navega a janela.
    openPrintWindow(async () => {
      const resp = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
      if (!resp.ok) {
        let msg = "Não foi possível gerar o DANFE da devolução.";
        try {
          const j = await resp.json();
          if (j?.error) msg = j.error;
        } catch {}
        return { ok: false as const, error: msg };
      }
      return { ok: true as const, url: URL.createObjectURL(await resp.blob()) };
    }).then((r) => {
      if (r === "blocked") window.alert("Pop-up bloqueado. Permita pop-ups para abrir o DANFE.");
    });
  }

  // Texto do subtitulo baseado no resultado fiscal real.
  // Prefere perOriginLocal quando disponivel; cai em nfceStrategy como fallback.
  const subTitle = buildSubTitle(perOriginLocal, nfceStrategy);
  const faltaNcm = (i: any) => esperaNcm({ status: i?.status, error_message: i?.error });
  const semNcm = perOriginLocal.filter(faltaNcm);
  const outraNotaEspera = perOriginLocal.some((i) => (i?.status === "falha" || i?.status === "pendente") && !faltaNcm(i));

  return (
    <View style={s.wrap}>
      <View style={s.checkOuter}>
        <View style={s.check}>
          <Icon name="check" size={40} color="#fff" />
        </View>
      </View>

      <Text style={s.title}>Troca concluída!</Text>
      <Text style={s.sub}>{subTitle}</Text>

      <View style={s.card}>
        <View style={s.cardHead}>
          <Text style={s.cardId}>
            {trocaSaleId ? `Troca #${String(trocaSaleId).slice(0, 8).toUpperCase()}` : "Nova troca"}
          </Text>
          <Text style={s.cardDate}>{fmtNow()}</Text>
        </View>

        <SummaryRow label="Venda original" value={originName} mono />
        <SummaryRow label="Devolvido" value={`${fmtBRL(returnedValue)}`} valueColor="#fb923c" />
        <SummaryRow label="Levado" value={`${fmtBRL(newValue)}`} valueColor="#6ee7b7" />

        {/* Status fiscal real por origem — usa perOriginLocal para refletir reemissao */}
        {perOriginLocal.length > 0
          ? perOriginLocal.map((item: any, idx: number) => {
              const st = fiscalOriginStatus(item);
              return (
                <SummaryRow
                  key={item?.origin_sale_id || idx}
                  label={perOriginLocal.length > 1 ? `Fiscal origem ${idx + 1}` : "Fiscal"}
                  value={st.label}
                  valueColor={st.color}
                />
              );
            })
          : (
            // Fallback para backend sem per_origin (versao anterior)
            <>
              {nfceStrategy === "devolucao_55" && (
                <SummaryRow label="NF-e devolução" value="Emitida" valueColor="#6ee7b7" />
              )}
              {nfceStrategy === "cancel_reissue" && (
                <SummaryRow label="NFC-e original" value="Cancelada" valueColor="#6ee7b7" />
              )}
            </>
          )
        }

        <View style={s.divider} />

        {pagoComVale > 0 ? <SummaryRow label="Vale-presente" value={fmtBRL(pagoComVale)} /> : null}
        {deVolta > 0 ? <SummaryRow label={TEXTOS_DO_VALE_DEPOIS.deVolta} value={fmtBRL(deVolta)} /> : null}
        {(pagoComVale > 0 || deVolta > 0) && Math.abs(daMao) < 0.01 ? null : netAmount > 0 ? (
          <SummaryRow label="Recebido do cliente" value={fmtBRL(daMao)} valueColor="#10b981" big />
        ) : netAmount < 0 ? (
          <SummaryRow label="Devolvido ao cliente" value={fmtBRL(-daMao)} valueColor="#60a5fa" big />
        ) : (
          <SummaryRow label="Troca par-a-par" value="Sem diferenca" big />
        )}
      </View>

      {usadosAqui.length > 0 || devolvidosAqui.length > 0 || valeNaoUsado ? (
        <View style={s.vales}>
          {usadosAqui.map((v) => <ValeUsadoBox key={v.codigo} vale={v} />)}
          {devolvidosAqui.map((v) => <ValeDevolvidoBox key={v.codigo} vale={v} soSaldo={devolvidosAqui.length === 1} />)}
          {valeNaoUsado && !usadosAqui.length ? <ValeNaoUsado /> : null}
        </View>
      ) : null}

      {restockResumo ? (
        <View style={s.restockLine}>
          <Icon name="check" size={13} color="#34d399" />
          <Text style={s.restockLineTxt}>{restockResumo}</Text>
        </View>
      ) : null}

      {/* 22/12/2026: a NF-e de devolução espera o NCM de um produto. */}
      {semNcm.map((i, idx) => (
        <View key={i.origin_sale_id || idx} style={{ width: "100%", maxWidth: 520, marginTop: 12 }}>
        <NotaPendente companyId={fiscalCompanyId} nfceId={i.nfce_id} saleId={trocaSaleId}
          produtos={i.produtos || []} emitindo={reemitindo} onEmitir={handleReemitir} />
        </View>
      ))}

      {/* C6.2 — botao Reemitir nota quando ha falha ou pendente (só NCM: o do bloco acima) */}
      {outraNotaEspera && (
        <Pressable
          style={[s.reemitirBtn, reemitindo && { opacity: 0.6 }]}
          onPress={reemitindo ? undefined : () => { void handleReemitir(); }}
          disabled={reemitindo}
        >
          <Text style={s.reemitirTxt}>
            {reemitindo ? "Reemitindo..." : "Reemitir nota"}
          </Text>
        </Pressable>
      )}

      {isCrossFilial && (
        <View style={s.xfilial}>
          <Icon name="repeat" size={14} color="#60a5fa" />
          <Text style={s.xfilialTxt}>
            Estoque devolvido para <Text style={{ fontWeight: "700", color: "#bfdbfe" }}>{originName}</Text>. Tudo sincronizado.
          </Text>
        </View>
      )}

      {showNfce && (
        <View style={s.nfceWrap}>
          <NfceActions
            companyId={fiscalCompanyId}
            saleId={trocaSaleId}
            items={nfceItems}
            total={totalNota}
            customerName={customerName}
            customerPhone={customerPhone}
            payments={nfcePayments}
            autoEmit={autoEmit}
          />
        </View>
      )}

      <View style={s.actionsRow}>
        <Pressable style={[s.btn, s.btnPri]} onPress={openReceipt}>
          <Icon name="printer" size={16} color="#fff" />
          <Text style={s.btnPriTxt}>Imprimir cupom</Text>
        </Pressable>
        {(nfceStrategy === "devolucao_55") && (
          <Pressable style={[s.btn, s.btnSec]} onPress={openDanfe}>
            <Icon name="file-text" size={16} color={Colors.ink} />
            <Text style={s.btnSecTxt}>Imprimir DANFE</Text>
          </Pressable>
        )}
      </View>

      <View style={s.bottomRow}>
        <Pressable onPress={onNew} style={s.btnGhost}>
          <Text style={s.btnGhostTxt}>Fazer nova troca →</Text>
        </Pressable>
        <Pressable onPress={onClose} style={s.btnGhost}>
          <Text style={s.btnGhostTxt}>Voltar ao PDV</Text>
        </Pressable>
      </View>
    </View>
  );
}

// Monta subtitulo a partir do resultado fiscal real.
// Helper no escopo do modulo — nao injetar dentro de render.
function buildSubTitle(perOrigin: any[], nfceStrategy: string): string {
  if (perOrigin.length > 0) {
    const allOk = perOrigin.every((i) => i?.status === "autorizada");
    const anyFail = perOrigin.some((i) => i?.status === "falha");
    if (allOk) return "Fiscal processado · Estoque atualizado · Caixa registrado";
    if (perOrigin.some((i) => i?.status === "pendente") && !anyFail) return "Nota fiscal pendente · Estoque atualizado · Caixa registrado";
    if (anyFail) return "Fiscal com erro em uma origem · Estoque atualizado · Caixa registrado";
    return "Processando fiscal · Estoque atualizado · Caixa registrado";
  }
  // Fallback
  if (nfceStrategy === "cancel_reissue") return "NFC-e original cancelada e estoque atualizado";
  if (nfceStrategy === "devolucao_55") return "NF-e de devolução emitida e estoque atualizado";
  return "Estoque atualizado e caixa registrado";
}

function SummaryRow({
  label, value, valueColor, big, mono,
}: { label: string; value: string; valueColor?: string; big?: boolean; mono?: boolean }) {
  return (
    <View style={s.row}>
      <Text style={s.rowLabel}>{label}</Text>
      <Text
        style={[
          s.rowValue,
          big && { fontSize: 17, fontWeight: "800", letterSpacing: -0.2 },
          mono && { fontFamily: Platform.select({ ios: "Menlo", android: "monospace", default: "monospace" }), fontSize: 13 },
          valueColor ? { color: valueColor } : null,
        ]}
        numberOfLines={1}
      >
        {value}
      </Text>
    </View>
  );
}

function fmtNow(): string {
  const d = new Date();
  return d.toLocaleDateString("pt-BR") + " · " + d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

// 29/05/2026 (fix 404): fallback de producao igual ao BASE_URL de
// services/api.ts. Sem ele, quando EXPO_PUBLIC_API_URL nao esta no bundle
// web getApiBase() devolvia "" -> URL relativa -> "Unmatched Route".
const API_FALLBACK = "https://aura-backend-production-f805.up.railway.app/api/v1";
function getApiBase(): string {
  try {
    // @ts-ignore
    const env = (process.env.EXPO_PUBLIC_API_URL || "").replace(/\/$/, "");
    return env || API_FALLBACK;
  } catch { return API_FALLBACK; }
}

const s = StyleSheet.create({
  vales: { width: "100%", maxWidth: 520, gap: 10, marginTop: 12, marginBottom: 12 },
  wrap: { alignItems: "center", paddingVertical: 20 },
  checkOuter: { marginBottom: 18 },
  check: {
    width: 88, height: 88, borderRadius: 999,
    backgroundColor: "#10b981",
    alignItems: "center", justifyContent: "center",
    shadowColor: "#10b981", shadowOpacity: 0.6, shadowRadius: 24,
  },
  title: { fontSize: 26, fontWeight: "800", color: Colors.ink, letterSpacing: -0.4, marginBottom: 4 },
  sub: { fontSize: 13.5, color: Colors.ink2, textAlign: "center", marginBottom: 22, maxWidth: 460 },
  card: {
    width: "100%", maxWidth: 520,
    backgroundColor: "rgba(255,255,255,0.04)",
    borderWidth: 1, borderColor: "rgba(124,58,237,0.18)",
    borderRadius: 14, padding: 18, gap: 6,
  },
  cardHead: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    paddingBottom: 12, marginBottom: 6,
    borderBottomWidth: 1, borderBottomColor: "rgba(255,255,255,0.06)",
  },
  cardId: { color: Colors.ink, fontSize: 13.5, fontWeight: "700" },
  cardDate: { color: Colors.ink3, fontSize: 12 },
  row: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    paddingVertical: 7,
  },
  rowLabel: { color: Colors.ink3, fontSize: 13 },
  rowValue: { color: Colors.ink, fontSize: 13, fontWeight: "600", maxWidth: 280, textAlign: "right" },
  divider: { height: 1, backgroundColor: "rgba(255,255,255,0.08)", marginVertical: 6 },
  reemitirBtn: {
    marginTop: 12, paddingVertical: 10, paddingHorizontal: 20,
    borderRadius: 10, backgroundColor: "rgba(124,58,237,0.15)",
    borderWidth: 1, borderColor: "rgba(124,58,237,0.4)",
    alignSelf: "center",
  },
  reemitirTxt: { color: "#a78bfa", fontSize: 13, fontWeight: "700" },
  // 22/09/2026 (M4)
  restockLine: {
    flexDirection: "row", alignItems: "center", gap: 8,
    backgroundColor: "rgba(16,185,129,0.10)",
    borderWidth: 1, borderColor: "rgba(16,185,129,0.3)",
    borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9,
    marginTop: 14, maxWidth: 520, width: "100%",
  },
  restockLineTxt: { color: "#6ee7b7", fontSize: 12.5, flex: 1 },
  xfilial: {
    flexDirection: "row", alignItems: "center", gap: 8,
    backgroundColor: "rgba(37,99,235,0.12)",
    borderWidth: 1, borderColor: "rgba(96,165,250,0.25)",
    borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9,
    marginTop: 14, maxWidth: 520,
  },
  xfilialTxt: { color: "#93c5fd", fontSize: 12.5, flex: 1 },
  nfceWrap: { width: "100%", maxWidth: 520, marginTop: 18 },
  actionsRow: {
    flexDirection: "row", gap: 10, marginTop: 22, flexWrap: "wrap",
    justifyContent: "center", width: "100%", maxWidth: 520,
  },
  btn: {
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8,
    paddingVertical: 12, paddingHorizontal: 18, borderRadius: 11,
    minWidth: 180,
  },
  btnPri: { backgroundColor: Colors.violet },
  btnPriTxt: { color: "#fff", fontSize: 14, fontWeight: "700" },
  btnSec: {
    backgroundColor: "rgba(255,255,255,0.06)",
    borderWidth: 1, borderColor: "rgba(255,255,255,0.12)",
  },
  btnSecTxt: { color: Colors.ink, fontSize: 14, fontWeight: "600" },
  bottomRow: { flexDirection: "row", gap: 18, marginTop: 14 },
  btnGhost: { paddingVertical: 8, paddingHorizontal: 10 },
  btnGhostTxt: { color: "#a78bfa", fontSize: 13, fontWeight: "600" },
});

export default Step5Success;
