import { View, Text, StyleSheet, Pressable, Platform, Linking } from "react-native";
import { Colors } from "@/constants/colors";
import { IS_WIDE } from "@/constants/helpers";
import { Icon } from "@/components/Icon";
import { BASE_URL } from "@/services/api";
import { useAuthStore } from "@/stores/auth";
import type { NfceEmission, NfceStatus } from "@/services/nfceApi";
import { useState } from "react";
import { nfe55Api } from "@/services/nfe55Api";
import { abrirDanfe, baixarXml } from "@/components/nfe55/nfe55Acoes";
import { AcoesDeEventosNfe } from "@/components/nfe55/EventosNfe";
import { toast } from "@/components/Toast";
import { soOQueFalta, TEXTOS_NOTA_PENDENTE } from "@/utils/notaSemNcm";
import { podeImprimirDireto, tentarImprimirDireto } from "@/lib/impressaoDesktop";

// Tipo legado mantido por componentes que ainda chamam nfeApi (a aba NFS-e vai
// ser repointada num PR separado). Para a aba Documentos usamos NfceEmission.
export type NfeDoc = {
  id: string; ref: string; type: string; status: string;
  number: string | null; recipient_name: string; description: string;
  value: number; issued_at: string | null; cancelled_at: string | null; created_at: string;
};

// Aba Configuração some — certificado A1 era cadastrado direto via console
// da Nuvem Fiscal (decisão registrada no plano). 14/10/2026: o dono passa a
// cadastrar o próprio certificado A1 na aba "Certificado A1" (TabCertificado),
// com o mesmo formato da Gestão Aura. Fica por último: os índices das outras
// abas (setTab(1), setTab(2) em app/(tabs)/nfe.tsx) não mudam.
export const TABS = ["Documentos", "Emitir NFS-e", "Emitir NFC-e", "Certificado A1"];
export const TAB_CERTIFICADO = TABS.indexOf("Certificado A1");
export const TAB_NFCE = TABS.indexOf("Emitir NFC-e");

export const fmt = (n: number) => `R$ ${Number(n || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`;

// Status do nfce_emissions (autorizada/processando/etc.) — fonte de verdade
// agora que a aba Documentos consome o /nfce do backend.
export const STATUS_MAP: Record<string, { label: string; color: string }> = {
  autorizada:  { label: "Autorizada",  color: Colors.green },
  cancelada:   { label: "Cancelada",   color: Colors.red },
  rejeitada:   { label: "Rejeitada",   color: Colors.red },
  processando: { label: "Processando", color: Colors.violet3 },
  erro:        { label: "Erro",        color: Colors.red },
  pendente:    { label: "Pendente",    color: Colors.amber },
  // Legado nfe_documents — mantido pra retrocompat enquanto NFS-e ainda usa
  authorized:  { label: "Autorizada",  color: Colors.green },
  cancelled:   { label: "Cancelada",   color: Colors.red },
  pending:     { label: "Pendente",    color: Colors.amber },
  processing:  { label: "Processando", color: Colors.violet3 },
  error:       { label: "Erro",        color: Colors.red },
};

// Status terminais de FALHA — habilitam o botão "Reemitir". O backend reaproveita
// o número reservado quando reemite (re-POST /nfce/emit com o mesmo sale_id).
export function isFailedStatus(status: string): boolean {
  return status === "rejeitada" || status === "erro" || status === "falha";
}

export function StatusBadge({ status }: { status: string }) {
  const st = STATUS_MAP[status] || STATUS_MAP.processando;
  return <View style={[ns.badge, { backgroundColor: st.color + "18" }]}><Text style={[ns.badgeText, { color: st.color }]}>{st.label}</Text></View>;
}

// A folha A4 da NFC-e sai nas mesmas notas em que o cupom sai: autorizada, ou
// em contingência ainda pendente (o backend aceita as duas, e só as duas).
export function podeFolhaA4(e: { tipo?: string | null; status?: string | null; tp_emis?: number | null }): boolean {
  if (!e || e.tipo === "nfe") return false;
  return e.status === "autorizada" || (Number(e.tp_emis) === 9 && e.status === "processando");
}

// ── EmissionRow: novo formato consumindo /nfce do backend ──────
// onReemit é opcional — usado quando a nota está em status de falha.
// onView abre a 2ª via (DANFE térmica) quando autorizada.
// Mantemos o mesmo padrão visual de Ver/Cancelar (miniBtn) pra reduzir
// peso visual e deixar claro que é uma ação no nível do card.
export function EmissionRow({
  emission,
  onCancel,
  onView,
  onViewA4,
  onReemit,
  onChanged,
  bloco,
  onFechar,
}: {
  emission: NfceEmission;
  onCancel: () => void;
  onView: () => void;
  /** Folha A4 da NFC-e, ao lado da 2ª via. Sem isto o botão não aparece. */
  onViewA4?: () => void;
  /** O NCM que falta, aberto na própria linha. */
  bloco?: React.ReactNode;
  /** Tocar na linha aberta fecha o bloco. */
  onFechar?: () => void;
  onReemit?: () => void;
  /** CP5: NF-e cancelada ou corrigida — quem lista recarrega. */
  onChanged?: () => void;
}) {
  const typeLabel = emission.tipo === "nfe" ? "NF-e" : "NFC-e";
  const dateStr = emission.authorized_at || emission.created_at;
  const recipient = emission.customer_name || (emission.customer_cpf ? "CPF " + emission.customer_cpf : "Consumidor");
  const isAuthorized = emission.status === "autorizada";
  const viewLabel = isAuthorized ? "2ª via" : "Ver";
  // 14/11/2026 (NF-e 55, CP4/CP5): a NF-e tem DANFE A4, XML, e-mail e, no
  // CP5, "Corrigir texto" (carta de correção) e "Cancelar" com o prazo de
  // 24 h à vista (evento da 55, não o da NFC-e). A NF-e que falhou se emite
  // de novo pela venda (Vendas › detalhe).
  const ehNfe = emission.tipo === "nfe";
  // 22/12/2026: a nota que espera o NCM não tem número nem 2ª via.
  const pendente = emission.status === "pendente";
  if (ehNfe) return <NfeRow emission={emission} recipient={recipient} dateStr={dateStr} onChanged={onChanged} />;

  const linha = (
    <View style={[ns.docRow, !!bloco && { borderBottomWidth: 0, paddingBottom: 6 }]}>
      <View style={ns.docIcon}><Icon name="file_text" size={16} color={Colors.violet3} /></View>
      <View style={ns.docInfo}>
        <Text style={ns.docNumber}>{pendente ? "Sem número" : "#" + (emission.numero || "—")} · {typeLabel}{pendente ? "" : " · S" + emission.serie}</Text>
        <Text style={ns.docRecipient} numberOfLines={1}>{recipient}</Text>
        <Text style={ns.docDate}>{new Date(dateStr).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</Text>
        {emission.error_message && !bloco && (
          <Text style={[ns.docDate, { color: pendente ? Colors.ink2 : Colors.red }]} numberOfLines={pendente ? 4 : 2}>
            {pendente ? soOQueFalta(emission.error_message) : emission.error_message}
          </Text>
        )}
      </View>
      <View style={ns.docRight}>
        <Text style={ns.docAmount}>{fmt(emission.total_nfce)}</Text>
        <StatusBadge status={emission.status} />
        <View style={{ flexDirection: "row", gap: 4, marginTop: 4, flexWrap: "wrap", justifyContent: "flex-end" }}>
          {pendente ? null : (
          <Pressable onPress={onView} style={ns.miniBtn} accessibilityLabel={isAuthorized ? `2ª via da nota ${emission.numero}` : "Ver detalhe da nota"}>
            <Text style={ns.miniBtnText}>{viewLabel}</Text>
          </Pressable>
          )}
          {onViewA4 && podeFolhaA4(emission) && (
            <Pressable onPress={onViewA4} style={ns.miniBtn} accessibilityLabel={`Folha A4 da nota ${emission.numero}`} testID="nfce-folha-a4">
              <Text style={ns.miniBtnText}>Folha A4</Text>
            </Pressable>
          )}
          {isAuthorized && (
            <Pressable onPress={onCancel} style={[ns.miniBtn, { borderColor: Colors.red + "33" }]}>
              <Text style={[ns.miniBtnText, { color: Colors.red }]}>Cancelar</Text>
            </Pressable>
          )}
          {pendente && onReemit && !bloco && (
            <Pressable
              onPress={onReemit}
              style={[ns.miniBtn, { borderColor: Colors.violet3 + "55", backgroundColor: Colors.violetD, minHeight: 44, paddingHorizontal: 12, justifyContent: "center" }]}
              accessibilityLabel="Emitir a nota pendente"
              testID="nota-pendente-reemitir"
            >
              <Text style={[ns.miniBtnText, { color: Colors.violet3 }]}>{TEXTOS_NOTA_PENDENTE.emitir}</Text>
            </Pressable>
          )}
          {isFailedStatus(emission.status) && onReemit && (
            <Pressable
              onPress={onReemit}
              style={[ns.miniBtn, { borderColor: Colors.violet3 + "55", backgroundColor: Colors.violetD }]}
              accessibilityLabel={`Reemitir nota ${emission.numero}`}
            >
              <Text style={[ns.miniBtnText, { color: Colors.violet3 }]}>Reemitir</Text>
            </Pressable>
          )}
        </View>
      </View>
    </View>
  );
  if (!bloco) return linha;
  return (
    <View style={{ borderBottomWidth: 1, borderBottomColor: Colors.border, paddingBottom: 12 }}>
      <Pressable onPress={onFechar} accessibilityRole="button" accessibilityState={{ expanded: true }} testID="nota-pendente-fechar">{linha}</Pressable>
      <View style={{ paddingHorizontal: 8 }}>{bloco}</View>
    </View>
  );
}

function NfeRow({ emission, recipient, dateStr, onChanged }: { emission: NfceEmission; recipient: string; dateStr: string; onChanged?: () => void }) {
  const companyId = useAuthStore((st: any) => st.company && st.company.id);
  const [enviando, setEnviando] = useState(false);
  const autorizada = emission.status === "autorizada";
  async function enviar() {
    if (!companyId || enviando) return;
    setEnviando(true);
    try {
      const r = await nfe55Api.enviarEmail(companyId, emission.id);
      toast.success("NF-e enviada para " + r.para);
    } catch (e: any) {
      toast.error((e && e.data && e.data.error) || (e && e.message) || "Não deu para enviar agora.");
    } finally {
      setEnviando(false);
    }
  }
  return (
    <View style={ns.docRow} testID={"nota-nfe-" + emission.id}>
      <View style={ns.docIcon}><Text style={{ fontSize: 11, fontWeight: "800", color: Colors.violet3 }}>55</Text></View>
      <View style={ns.docInfo}>
        <Text style={ns.docNumber}>#{emission.numero || "—"} · NF-e · S{emission.serie}</Text>
        <Text style={ns.docRecipient} numberOfLines={1}>{recipient}</Text>
        <Text style={ns.docDate}>{new Date(dateStr).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</Text>
        {emission.error_message && !autorizada ? (
          <Text style={[ns.docDate, { color: Colors.red }]} numberOfLines={2}>{emission.error_message}</Text>
        ) : null}
        {isFailedStatus(emission.status) ? (
          <Text style={ns.docDate}>Para emitir de novo, abra a venda em Vendas › Nota fiscal.</Text>
        ) : null}
      </View>
      <View style={ns.docRight}>
        <Text style={ns.docAmount}>{fmt(emission.total_nfce)}</Text>
        <StatusBadge status={emission.status} />
        {autorizada && companyId ? (
          <View style={{ flexDirection: "row", gap: 4, marginTop: 4, flexWrap: "wrap", justifyContent: "flex-end" }}>
            <Pressable onPress={() => abrirDanfe(companyId, emission.id)} style={ns.miniBtn} accessibilityLabel={`DANFE da NF-e ${emission.numero}`} testID="nota-nfe-danfe">
              <Text style={ns.miniBtnText}>DANFE</Text>
            </Pressable>
            <Pressable onPress={() => baixarXml(companyId, emission.id, emission.chave_acesso)} style={ns.miniBtn} accessibilityLabel={`XML da NF-e ${emission.numero}`} testID="nota-nfe-xml">
              <Text style={ns.miniBtnText}>XML</Text>
            </Pressable>
            <Pressable onPress={enviar} style={ns.miniBtn} accessibilityLabel={`Enviar a NF-e ${emission.numero} por e-mail`} testID="nota-nfe-email">
              <Text style={ns.miniBtnText}>{enviando ? "Enviando…" : "E-mail"}</Text>
            </Pressable>
          </View>
        ) : null}
        {/* CP5 (14/11/2026): prazo à vista, "Corrigir texto" e "Cancelar". */}
        {autorizada && companyId ? (
          <View style={{ marginTop: 4, alignItems: "flex-end" }}>
            <AcoesDeEventosNfe companyId={companyId} nota={emission} onMudou={onChanged} compacto />
          </View>
        ) : null}
      </View>
    </View>
  );
}

// Helper: abre PDF do DANFE em nova aba (web) ou via Linking (mobile)
export function openDanfe(url: string | null) {
  if (!url) return;
  if (Platform.OS === "web" && typeof window !== "undefined") window.open(url, "_blank");
  else Linking.openURL(url);
}

// Helper: abre a 2ª via (DANFE térmica 80mm) de uma NFC-e autorizada.
// A rota GET /nfce/:id/danfe-termica exige auth (Bearer) e devolve HTML — por
// isso buscamos via fetch e escrevemos numa nova aba; window.open(url) direto
// daria "Token não fornecido" (mesmo padrão dos /print/*). No mobile cai no
// Linking como melhor esforço. Lança em falha pra o caller mostrar toast.
//
// `formato: "a4"` abre a mesma nota em folha A4 (retrato) — uma ação a mais ao
// lado do cupom, nunca no lugar dele. Sem o parâmetro o cupom de 80 mm é o de sempre.
export async function openDanfeTermica(companyId: string, nfceId: string, formato?: "a4"): Promise<void> {
  const url = `${BASE_URL}/companies/${companyId}/nfce/${nfceId}/danfe-termica${formato === "a4" ? "?formato=a4" : ""}`;
  const nome = formato === "a4" ? "a folha A4" : "a 2ª via";
  if (Platform.OS !== "web" || typeof window === "undefined" || typeof document === "undefined") {
    try { await Linking.openURL(url); } catch (_) {}
    return;
  }
  const token = useAuthStore.getState().token;
  // ap-24c: no app para PC, direto na impressora do papel (bobina ou A4).
  // Sem impressora escolhida neste computador, a janela de sempre (abaixo).
  let pronto: string | null = null;
  if (podeImprimirDireto()) {
    const resp = await fetch(url, { headers: token ? { Authorization: "Bearer " + token } : {} });
    if (!resp.ok) throw new Error("Não foi possível gerar " + nome + " (" + resp.status + "). A nota precisa estar autorizada.");
    pronto = await resp.text();
    const desfecho = await tentarImprimirDireto({ tipo: formato === "a4" ? "a4" : "cupom", html: pronto });
    if (desfecho !== "navegador") return;
  }
  const win = window.open("", "_blank");
  if (!win) throw new Error("Permita pop-ups para imprimir " + nome + ".");
  if (pronto !== null) { win.document.open(); win.document.write(pronto); win.document.close(); return; }
  win.document.write("<html><body style='font-family:sans-serif;padding:24px'>Gerando " + nome + "...</body></html>");
  try {
    const resp = await fetch(url, { headers: token ? { Authorization: "Bearer " + token } : {} });
    if (!resp.ok) {
      win.document.open();
      win.document.write("<html><body style='font-family:sans-serif;padding:24px'>Não foi possível gerar " + nome + " (" + resp.status + "). A nota precisa estar autorizada.</body></html>");
      win.document.close();
      throw new Error("Falha ao gerar " + nome + " (" + resp.status + ")");
    }
    const html = await resp.text();
    win.document.open(); win.document.write(html); win.document.close();
  } catch (e) {
    try {
      win.document.open();
      win.document.write("<html><body style='font-family:sans-serif;padding:24px'>Erro de conexão ao gerar " + nome + ".</body></html>");
      win.document.close();
    } catch (_) {}
    throw e;
  }
}

// ── DocRow legado — usado pela aba NFS-e enquanto não migra ────
export function DocRow({ doc, onCancel, onView }: { doc: NfeDoc; onCancel: () => void; onView: () => void }) {
  const typeLabel = doc.type === "nfse" ? "NFS-e" : doc.type === "nfce" ? "NFC-e" : "NF-e";
  return (
    <View style={ns.docRow}>
      <View style={ns.docIcon}><Icon name="file_text" size={16} color={Colors.violet3} /></View>
      <View style={ns.docInfo}>
        <Text style={ns.docNumber}>#{doc.number || "---"} - {typeLabel}</Text>
        <Text style={ns.docRecipient}>{doc.recipient_name || "Consumidor"}</Text>
        <Text style={ns.docDate}>{doc.issued_at ? new Date(doc.issued_at).toLocaleDateString("pt-BR") : new Date(doc.created_at).toLocaleDateString("pt-BR")}</Text>
      </View>
      <View style={ns.docRight}>
        <Text style={ns.docAmount}>{fmt(doc.value)}</Text>
        <StatusBadge status={doc.status} />
        <View style={{ flexDirection: "row", gap: 4, marginTop: 4 }}>
          <Pressable onPress={onView} style={ns.miniBtn}><Text style={ns.miniBtnText}>Ver</Text></Pressable>
          {doc.status === "authorized" && <Pressable onPress={onCancel} style={[ns.miniBtn, { borderColor: Colors.red + "33" }]}><Text style={[ns.miniBtnText, { color: Colors.red }]}>Cancelar</Text></Pressable>}
        </View>
      </View>
    </View>
  );
}

export const ns = StyleSheet.create({
  badge: { borderRadius: 6, paddingHorizontal: 8, paddingVertical: 2 }, badgeText: { fontSize: 9, fontWeight: "700" },
  docRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, paddingHorizontal: 8, borderBottomWidth: 1, borderBottomColor: Colors.border },
  docIcon: { width: 36, height: 36, borderRadius: 10, backgroundColor: Colors.violetD, alignItems: "center", justifyContent: "center" },
  docInfo: { flex: 1, gap: 2 },
  docNumber: { fontSize: 13, color: Colors.ink, fontWeight: "700" },
  docRecipient: { fontSize: 11, color: Colors.ink3 }, docDate: { fontSize: 10, color: Colors.ink3 },
  docRight: { alignItems: "flex-end", gap: 4 },
  docAmount: { fontSize: 14, color: Colors.ink, fontWeight: "600" },
  miniBtn: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, borderWidth: 1, borderColor: Colors.border },
  miniBtnText: { fontSize: 10, color: Colors.violet3, fontWeight: "600" },
  formCard: { backgroundColor: Colors.bg3, borderRadius: 20, padding: 24, borderWidth: 1, borderColor: Colors.border, marginBottom: 16 },
  formTitle: { fontSize: 18, fontWeight: "700", color: Colors.ink, marginBottom: 4 },
  formHint: { fontSize: 12, color: Colors.ink3, marginBottom: 16 },
  formRow: { flexDirection: IS_WIDE ? "row" : "column", gap: IS_WIDE ? 12 : 0, marginBottom: 4 },
  fLabel: { fontSize: 11, color: Colors.ink3, fontWeight: "600", marginBottom: 6, marginTop: 10 },
  fInput: { backgroundColor: Colors.bg4, borderRadius: 10, borderWidth: 1, borderColor: Colors.border, paddingHorizontal: 14, paddingVertical: 11, fontSize: 13, color: Colors.ink },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 8, backgroundColor: Colors.bg3, borderWidth: 1, borderColor: Colors.border },
  chipActive: { backgroundColor: Colors.violetD, borderColor: Colors.border2 },
  chipText: { fontSize: 12, color: Colors.ink3, fontWeight: "500" }, chipTextActive: { color: Colors.violet3, fontWeight: "600" },
  emitBtn: { backgroundColor: Colors.violet, borderRadius: 12, paddingVertical: 14, alignItems: "center", marginTop: 16 },
  emitBtnText: { color: "#fff", fontSize: 14, fontWeight: "700" },
  listCard: { backgroundColor: Colors.bg3, borderRadius: 16, padding: 8, borderWidth: 1, borderColor: Colors.border, marginBottom: 16 },
  configItem: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10 },
  configLabel: { flex: 1, fontSize: 13, color: Colors.ink, fontWeight: "600" },
  configValue: { fontSize: 12, fontWeight: "600" },
  configBtn: { backgroundColor: Colors.violetD, borderRadius: 10, paddingHorizontal: 16, paddingVertical: 10, borderWidth: 1, borderColor: Colors.border2, alignSelf: "flex-start" },
  configBtnText: { fontSize: 12, color: Colors.violet3, fontWeight: "600" },
  divider: { height: 1, backgroundColor: Colors.border, marginVertical: 12 },
  infoCard: { flexDirection: "row", gap: 8, backgroundColor: Colors.bg4, borderRadius: 12, padding: 14, marginBottom: 16, borderWidth: 1, borderColor: Colors.border },
  infoText: { fontSize: 11, color: Colors.ink3, flex: 1, lineHeight: 16 },
});
