// ============================================================
// AURA. — Relatório de notas fiscais (18/12/2026)
//
// Aberto pelo botão "Relatório" da aba Documentos (app/(tabs)/nfe.tsx).
// A lojista escolhe período, tipo de nota, status e formato; o resumo ao
// vivo (/notas/relatorio/resumo) diz quantas notas entram antes de baixar.
// O arquivo sai do backend: PDF com a logo e os dados da loja, ou um .zip
// com o XML autorizado de cada nota (as sem XML vão no LEIA-ME do pacote).
//
// Por empresa: a tela já fica dentro do RequireCompanyScope (CNPJ ativo),
// então não há modo consolidado aqui.
//
// Janela numa JanelaEmpilhada (Modal transparente): Esc fecha no web, e o
// foco dos campos de data não escapa. Sem hover: tudo é toque/clique, com
// alvos de 36–44 px.
// ============================================================
import React, { useMemo, useState } from "react";
import { View, Text, Pressable, StyleSheet, ScrollView, ActivityIndicator, Platform } from "react-native";
import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { Colors } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import { toast } from "@/components/Toast";
import { JanelaEmpilhada } from "@/components/JanelaEmpilhada";
import { DateInput, parseBrDate, formatIsoToBr } from "@/components/inputs/DateInput";
import { useAuthStore } from "@/stores/auth";
import { pluralize } from "@/utils/plural";
import { salvarBlob } from "@/utils/salvarArquivo";
import { fmt, ns } from "@/components/screens/nfe/shared";
import { notasRelatorioApi } from "@/services/notasRelatorioApi";
import {
  TIPOS, STATUS, PRESETS, FORMATOS, TIPOS_PADRAO, STATUS_PADRAO, FORMATO_PADRAO, PRESET_PADRAO, MSG_ZERO_NOTAS,
  periodoDoPreset, validarPeriodo, alternar, normalizarFiltros, avisoSemXml, avisoAcimaDoLimite,
  type TipoNota, type StatusNota, type FormatoRelatorio, type PresetPeriodo, type FiltrosRelatorio,
} from "@/utils/relatorioNotas";

export const MSG_SO_NA_WEB = "Disponível na versão web da Aura.";

export function RelatorioNotasModal({ companyId, onFechar, hoje }: {
  companyId: string;
  onFechar: () => void;
  /** Só para teste: "hoje" fixo. */
  hoje?: Date;
}) {
  const userId = useAuthStore((st: any) => st?.user?.id ?? null);
  const agora = useMemo(() => hoje || new Date(), [hoje]);

  const [preset, setPreset] = useState<PresetPeriodo>(PRESET_PADRAO);
  const inicial = periodoDoPreset(PRESET_PADRAO, agora);
  const [deBr, setDeBr] = useState(formatIsoToBr(inicial.de));
  const [ateBr, setAteBr] = useState(formatIsoToBr(inicial.ate));
  const [tipos, setTipos] = useState<TipoNota[]>(TIPOS_PADRAO);
  const [status, setStatus] = useState<StatusNota[]>(STATUS_PADRAO);
  const [formato, setFormato] = useState<FormatoRelatorio>(FORMATO_PADRAO);
  const [baixando, setBaixando] = useState(false);

  // Período efetivo: preset calculado, ou as duas datas digitadas.
  const periodo = preset === "personalizado"
    ? { de: parseBrDate(deBr), ate: parseBrDate(ateBr) }
    : periodoDoPreset(preset, agora);
  const erroPeriodo = preset === "personalizado" ? validarPeriodo(periodo.de, periodo.ate) : null;
  const filtros: FiltrosRelatorio | null = erroPeriodo
    ? null
    : normalizarFiltros({ de: periodo.de as string, ate: periodo.ate as string, tipos, status });

  const resumoQ = useQuery({
    queryKey: ["notas-relatorio-resumo", companyId, userId, filtros?.de, filtros?.ate, filtros?.tipos.join(","), filtros?.status.join(",")],
    queryFn: ({ signal }) => notasRelatorioApi.resumo(companyId, filtros as FiltrosRelatorio, signal),
    enabled: !!companyId && !!filtros,
    placeholderData: keepPreviousData,
    refetchOnWindowFocus: false,
    staleTime: 30_000,
    retry: false,
  });
  const resumo = resumoQ.data;
  const quantidade = resumo?.total.quantidade ?? 0;
  const carregando = !!filtros && (resumoQ.isLoading || resumoQ.isFetching);
  const semNotas = !!resumo && !resumoQ.isFetching && quantidade === 0;
  // PDF até limite_pdf notas, .zip até LIMITE_ZIP: acima disso o backend
  // recusa (422 RELATORIO_GRANDE), então o botão trava antes.
  const acimaDoLimite = resumo && !semNotas ? avisoAcimaDoLimite(quantidade, formato, resumo.limite_pdf) : null;
  const podeBaixar = !!filtros && !!resumo && !carregando && !resumoQ.isError && quantidade > 0 && !acimaDoLimite && !baixando;

  function escolherPreset(p: PresetPeriodo) {
    if (p === "personalizado" && preset !== "personalizado") {
      // Parte do período que estava na tela.
      const atual = periodoDoPreset(preset, agora);
      setDeBr(formatIsoToBr(atual.de));
      setAteBr(formatIsoToBr(atual.ate));
    }
    setPreset(p);
  }

  async function baixar() {
    if (!podeBaixar || !filtros) return;
    if (Platform.OS !== "web" || typeof window === "undefined") {
      toast.info(MSG_SO_NA_WEB);
      return;
    }
    setBaixando(true);
    try {
      const { blob, nome } = await notasRelatorioApi.baixar(companyId, filtros, formato, useAuthStore.getState().token || null);
      const r = await salvarBlob(blob, nome);
      if (r === "baixado" || r === "compartilhado") toast.success("Relatório pronto: " + nome);
    } catch (e: any) {
      toast.error((e && e.message) || "Não deu para gerar o relatório agora. Tente de novo em instantes.");
    } finally {
      setBaixando(false);
    }
  }

  return (
    <JanelaEmpilhada onRequestClose={onFechar}>
      <View style={m.overlay} testID="relatorio-notas-modal">
        <Pressable style={m.backdrop} onPress={onFechar} accessibilityLabel="Fechar" />
        <View style={m.card}>
          <View style={m.topo}>
            <View style={m.topoIcone}><Icon name="file_text" size={16} color={Colors.violet3} /></View>
            <Text style={m.titulo}>Relatório de notas fiscais</Text>
            <Pressable onPress={onFechar} style={m.fechar} accessibilityLabel="Fechar" testID="relatorio-fechar-x" hitSlop={8}>
              <Icon name="x" size={16} color={Colors.ink3} />
            </Pressable>
          </View>

          <ScrollView style={m.corpo} contentContainerStyle={{ paddingBottom: 4 }} keyboardShouldPersistTaps="handled">
            <Text style={m.rotulo}>Período</Text>
            <View style={m.linhaChips}>
              {PRESETS.map((p) => {
                const ativo = preset === p.key;
                return (
                  <Pressable key={p.key} onPress={() => escolherPreset(p.key)} testID={"relatorio-preset-" + p.key}
                    accessibilityRole="radio" accessibilityState={{ checked: ativo }}
                    style={[ns.chip, m.chip, ativo && ns.chipActive]}>
                    <Text style={[ns.chipText, ativo && ns.chipTextActive]}>{p.label}</Text>
                  </Pressable>
                );
              })}
            </View>
            {preset === "personalizado" ? (
              <View style={m.datas}>
                <View style={m.data}>
                  <Text style={m.rotuloData}>De</Text>
                  <DateInput value={deBr} onChangeText={setDeBr} testID="relatorio-de" accessibilityLabel="Data inicial" />
                </View>
                <View style={m.data}>
                  <Text style={m.rotuloData}>Até</Text>
                  <DateInput value={ateBr} onChangeText={setAteBr} testID="relatorio-ate" accessibilityLabel="Data final" />
                </View>
              </View>
            ) : (
              <Text style={m.dica}>{formatIsoToBr(periodo.de as string)} a {formatIsoToBr(periodo.ate as string)}</Text>
            )}
            {erroPeriodo ? <Text style={m.erro} testID="relatorio-erro-periodo">{erroPeriodo}</Text> : null}

            <Text style={m.rotulo}>Tipo de nota</Text>
            <View style={m.linhaChips}>
              {TIPOS.map((t) => {
                const ativo = tipos.includes(t.key);
                return (
                  <Pressable key={t.key} onPress={() => setTipos((l) => alternar(l, t.key))} testID={"relatorio-tipo-" + t.key}
                    accessibilityRole="checkbox" accessibilityState={{ checked: ativo }}
                    style={[ns.chip, m.chip, ativo && ns.chipActive]}>
                    {ativo ? <Icon name="check" size={12} color={Colors.violet3} /> : null}
                    <Text style={[ns.chipText, ativo && ns.chipTextActive]}>{t.label}</Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={m.rotulo}>Status</Text>
            <View style={m.linhaChips}>
              {STATUS.map((st) => {
                const ativo = status.includes(st.key);
                return (
                  <Pressable key={st.key} onPress={() => setStatus((l) => alternar(l, st.key))} testID={"relatorio-status-" + st.key}
                    accessibilityRole="checkbox" accessibilityState={{ checked: ativo }}
                    style={[ns.chip, m.chip, ativo && ns.chipActive]}>
                    {ativo ? <Icon name="check" size={12} color={Colors.violet3} /> : null}
                    <Text style={[ns.chipText, ativo && ns.chipTextActive]}>{st.label}</Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={m.rotulo}>Formato</Text>
            <View style={m.segmento} accessibilityRole="radiogroup">
              {FORMATOS.map((f) => {
                const ativo = formato === f.key;
                return (
                  <Pressable key={f.key} onPress={() => setFormato(f.key)} testID={"relatorio-formato-" + f.key}
                    accessibilityRole="radio" accessibilityState={{ checked: ativo }}
                    style={[m.segItem, ativo && m.segItemAtivo]}>
                    <Text style={[m.segTexto, ativo && m.segTextoAtivo]}>{f.label}</Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Resumo ao vivo */}
            {filtros ? (
              <View style={m.resumo} testID="relatorio-resumo">
                {resumoQ.isError && !resumoQ.isFetching ? (
                  <View style={{ gap: 8 }}>
                    <Text style={m.resumoErro}>
                      {(resumoQ.error as any)?.message || "Não deu para contar as notas agora."}
                    </Text>
                    <Pressable onPress={() => resumoQ.refetch()} style={m.tentar} testID="relatorio-tentar-de-novo">
                      <Icon name="refresh" size={13} color={Colors.violet3} />
                      <Text style={m.tentarTexto}>Tentar de novo</Text>
                    </Pressable>
                  </View>
                ) : !resumo ? (
                  <View style={m.resumoLinha}>
                    <ActivityIndicator size="small" color={Colors.violet3} />
                    <Text style={m.resumoSub}>Contando as notas…</Text>
                  </View>
                ) : (
                  <View style={{ gap: 4, opacity: resumoQ.isFetching ? 0.55 : 1 }}>
                    <View style={m.resumoLinha}>
                      {semNotas ? (
                        <Text style={m.resumoVazio} testID="relatorio-zero">{MSG_ZERO_NOTAS}</Text>
                      ) : (
                        <Text style={m.resumoTotal} testID="relatorio-total">
                          {pluralize(quantidade, "nota", "notas")} · {fmt(resumo.por_status.autorizada.valor)} autorizados
                        </Text>
                      )}
                      {resumoQ.isFetching ? <ActivityIndicator size="small" color={Colors.violet3} /> : null}
                    </View>
                    {acimaDoLimite ? (
                      <Text style={m.erro} testID="relatorio-acima-do-limite">{acimaDoLimite}</Text>
                    ) : null}
                    {!semNotas && formato === "xml" && avisoSemXml(resumo.sem_xml) ? (
                      <Text style={m.avisoXml} testID="relatorio-sem-xml">{avisoSemXml(resumo.sem_xml)}</Text>
                    ) : null}
                    {!semNotas ? (
                      <Text style={m.resumoSub} testID="relatorio-por-tipo">
                        {TIPOS.filter((t) => tipos.includes(t.key))
                          .map((t) => t.label + " " + resumo.por_tipo[t.key].quantidade)
                          .join(" · ")}
                      </Text>
                    ) : null}
                  </View>
                )}
              </View>
            ) : null}
          </ScrollView>

          <View style={m.acoes}>
            <Pressable onPress={onFechar} style={m.btnSec} testID="relatorio-fechar">
              <Text style={m.btnSecT}>Fechar</Text>
            </Pressable>
            <Pressable
              onPress={baixar}
              disabled={!podeBaixar}
              accessibilityState={{ disabled: !podeBaixar }}
              style={[m.btnPri, !podeBaixar && { opacity: 0.5 }]}
              testID="relatorio-baixar"
            >
              {baixando
                ? <ActivityIndicator size="small" color="#fff" />
                : <Icon name="download" size={14} color="#fff" />}
              <Text style={m.btnPriT}>{baixando ? "Gerando…" : "Baixar relatório"}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </JanelaEmpilhada>
  );
}

export default RelatorioNotasModal;

const m = StyleSheet.create({
  overlay: {
    position: "absolute" as any, top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: "rgba(0,0,0,0.55)", alignItems: "center", justifyContent: "center", padding: 16,
  },
  backdrop: { position: "absolute" as any, top: 0, left: 0, right: 0, bottom: 0 },
  card: {
    width: "100%", maxWidth: 480, maxHeight: "92%" as any,
    backgroundColor: Colors.bg3, borderRadius: 20, borderWidth: 1, borderColor: Colors.border2,
    padding: 20,
  },
  topo: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 6 },
  topoIcone: {
    width: 32, height: 32, borderRadius: 9, backgroundColor: Colors.violetD,
    alignItems: "center", justifyContent: "center",
  },
  titulo: { flex: 1, fontSize: 17, fontWeight: "700", color: Colors.ink },
  fechar: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  corpo: { flexGrow: 0 },
  rotulo: {
    fontSize: 11, fontWeight: "700", letterSpacing: 0.4, textTransform: "uppercase",
    color: Colors.ink3, marginTop: 14, marginBottom: 7,
  },
  linhaChips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: { minHeight: 36, flexDirection: "row", alignItems: "center", gap: 5, justifyContent: "center" },
  dica: { fontSize: 12, color: Colors.ink3, marginTop: 7 },
  datas: { flexDirection: "row", gap: 10, marginTop: 10 },
  data: { flex: 1, minWidth: 0 },
  rotuloData: { fontSize: 11, color: Colors.ink3, fontWeight: "600", marginBottom: 5 },
  erro: { fontSize: 12, color: Colors.red, fontWeight: "600", marginTop: 8 },
  segmento: {
    flexDirection: "row", alignSelf: "flex-start", borderRadius: 10, borderWidth: 1,
    borderColor: Colors.border, backgroundColor: Colors.bg4, padding: 3, gap: 3,
  },
  segItem: { minHeight: 34, minWidth: 72, paddingHorizontal: 16, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  segItemAtivo: { backgroundColor: Colors.violet },
  segTexto: { fontSize: 12, fontWeight: "700", color: Colors.ink3, letterSpacing: 0.4 },
  segTextoAtivo: { color: "#fff" },
  resumo: {
    marginTop: 18, borderRadius: 12, borderWidth: 1, borderColor: Colors.border2,
    backgroundColor: Colors.violetD, padding: 14, minHeight: 58, justifyContent: "center",
  },
  resumoLinha: { flexDirection: "row", alignItems: "center", gap: 8 },
  resumoTotal: { flexShrink: 1, fontSize: 15, fontWeight: "800", color: Colors.ink },
  resumoVazio: { flexShrink: 1, fontSize: 14, fontWeight: "700", color: Colors.ink3 },
  resumoSub: { fontSize: 12, color: Colors.ink3 },
  avisoXml: { fontSize: 12, color: Colors.amber, fontWeight: "600", lineHeight: 17 },
  resumoErro: { fontSize: 13, color: Colors.red, fontWeight: "600" },
  tentar: {
    flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start",
    minHeight: 36, paddingHorizontal: 12, borderRadius: 8,
    backgroundColor: Colors.bg3, borderWidth: 1, borderColor: Colors.border2,
  },
  tentarTexto: { fontSize: 12, color: Colors.violet3, fontWeight: "700" },
  acoes: { flexDirection: "row", gap: 10, marginTop: 16 },
  btnSec: {
    minHeight: 44, paddingHorizontal: 16, borderRadius: 12, borderWidth: 1, borderColor: Colors.border,
    alignItems: "center", justifyContent: "center",
  },
  btnSecT: { fontSize: 14, color: Colors.ink3, fontWeight: "600" },
  btnPri: {
    flex: 1, minHeight: 44, flexDirection: "row", gap: 8, borderRadius: 12,
    backgroundColor: Colors.violet, alignItems: "center", justifyContent: "center", paddingHorizontal: 16,
  },
  btnPriT: { fontSize: 14, color: "#fff", fontWeight: "700" },
});
