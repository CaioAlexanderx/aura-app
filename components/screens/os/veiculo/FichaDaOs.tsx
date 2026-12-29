// ============================================================
// AURA. — A ordem de serviço do carro (Mecânica e Autopeças, fase 1, 19/12/2026)
//
// Mockup index.html, tela 2, sem o elevador (fase 4) e sem os selos por
// item (fase 3). Topo "Entrou às 9h10 · ordem de serviço 214" com o carro e
// a placa; as seis etapas (Aguardando peças é o selo âmbar sobre Execução);
// o cliente, o km e "Ver a ficha do veículo"; "Contou: “…”"; um cartão por
// serviço; o total e a aprovação; um botão principal pela etapa.
//
// "Começar o serviço" fica travado até o cliente aprovar (o servidor também
// recusa: 409 ORCAMENTO_NAO_APROVADO). A peça que vai deixar a nota fiscal
// pendente aparece aqui, com o atalho do cadastro, antes de chegar ao Caixa.
//
// 29/12/2026 (QA): "Mandar orçamento" abre o WhatsApp com o texto pronto, quem
// envia é a pessoa; no celular a barra mostra o nome só da etapa de agora.
//
// Sem RENAVAM e chassi (só na ficha do veículo).
// ============================================================
import { useState } from "react";
import { View, Text, ScrollView, StyleSheet, Pressable, ActivityIndicator, TextInput, Platform } from "react-native";
import { router } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Colors } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import { toast } from "@/components/Toast";
import { useProducts } from "@/hooks/useProducts";
import { employeesApi } from "@/services/api";
import { serviceOrdersApi, printOs, type RespostaDaOs, type ServiceOrderItem } from "@/services/serviceOrdersApi";
import { useAuthStore } from "@/stores/auth";
import { useViewport } from "@/hooks/useViewport";
import { openWhatsApp } from "@/utils/whatsapp";
import { Placa } from "@/components/screens/veiculos/Placa";
import {
  botoesDaEtapa, contaDoServico, erroDosServicos, estadoDosPassos, fmtKm, fmtReais, nomeComAno,
  PASSOS_DA_BARRA, rascunhoDaOs, rotuloDoPasso, saidaDaOrdem, servicosDoCorpo, textoDoOrcamento, TEXTOS_DA_RETIRADA, totalDaOrdem, type EtapaVeiculo, type ServicoRascunho,
} from "@/utils/veiculos";
import { AvisosDaPeca } from "./AvisosDaPeca";
import { ServicosDaOs } from "./ServicosDaOs";

function partesDaHora(iso: string | null | undefined): { dia: string; hora: string } | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (isNaN(d.getTime())) return null;
  const txt = d.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  const m = /(\d{2})\/(\d{2}).*?(\d{2}):(\d{2})/.exec(txt);
  if (!m) return null;
  return { dia: m[1] + "/" + m[2], hora: Number(m[3]) + "h" + m[4] };
}

/** "Entrou às 9h10 · ordem de serviço 214" */
export function cabecalhoDaOs(createdAt: string | null | undefined, osNumber: number | null | undefined): string {
  const h = partesDaHora(createdAt);
  return [h ? "Entrou às " + h.hora : null, osNumber != null ? "ordem de serviço " + osNumber : null].filter(Boolean).join(" · ");
}

/** "Aprovado pelo cliente em 19/12 às 9h58" */
export function textoDaAprovacao(approvedAt: string | null | undefined): string | null {
  const h = partesDaHora(approvedAt);
  return h ? "Aprovado pelo cliente em " + h.dia + " às " + h.hora : null;
}

/** "Peças R$ 585,00 · mão de obra R$ 260,00 · mecânico Beto" (com peça do cliente e feito fora). */
export function linhaDoServico(linhas: ServiceOrderItem[], mecanico: string | null | undefined): string {
  const partes: string[] = [];
  for (const l of linhas) if (l.kind === "peca_do_cliente") partes.push(l.description + ", peça trazida pelo cliente");
  for (const l of linhas) if (l.kind === "feito_fora") partes.push(l.terceiro ? "Feito fora, na " + l.terceiro : "Feito fora");
  const c = contaDoServico(linhas as any);
  const nPecas = linhas.filter((l) => l.kind === "peca").length;
  if (c.pecas > 0) partes.push((nPecas === 1 ? "Peça " : "Peças ") + fmtReais(c.pecas));
  if (c.maoDeObra > 0) partes.push("mão de obra " + fmtReais(c.maoDeObra));
  if (mecanico) partes.push("mecânico " + mecanico);
  const t = partes.join(" · ");
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : "";
}

type Props = { data: RespostaDaOs; companyId: string };

// O catálogo e a equipe só são lidos quando alguém abre a edição.
function EditorDosServicos({ companyId, servicos, onChange, carro }: {
  companyId: string; servicos: ServicoRascunho[]; onChange: (s: ServicoRascunho[]) => void; carro: RespostaDaOs["veiculo"];
}) {
  const { products } = useProducts();
  const { data: empData } = useQuery({
    queryKey: ["employees", companyId],
    queryFn: () => employeesApi.list(companyId),
    enabled: !!companyId,
    staleTime: 300_000,
  });
  return <ServicosDaOs servicos={servicos} onChange={onChange} mecanicos={empData?.employees || []} produtos={products as any} carro={carro || null} />;
}

export function FichaDaOs({ data, companyId }: Props) {
  const qc = useQueryClient();
  const { width } = useViewport();
  const estreita = width < 600;
  const { company } = useAuthStore();
  const [busy, setBusy] = useState(false);
  const [cancelando, setCancelando] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [editando, setEditando] = useState<ServicoRascunho[] | null>(null);
  const os = data.order;
  const v = data.veiculo || null;
  const items = data.items || [];
  const jobs = data.jobs || [];
  const etapa = (os.etapa_veiculo || null) as EtapaVeiculo | null;
  const fechada = os.status === "entregue" || os.status === "cancelada";
  const aprovado = !!os.approved_at;
  const passos = estadoDosPassos(etapa, os.status === "entregue", os.diagnostico_em);
  // No celular só um passo leva o nome: o de agora ou, com o carro entregue,
  // o último, que diz "Entregue" (29/12/2026).
  const carroSaiu = (i: number) => estreita && os.status === "entregue" && i === PASSOS_DA_BARRA.length - 1;
  const comNome = (i: number) => estreita && (passos[i] === "agora" || carroSaiu(i));
  const nomes = PASSOS_DA_BARRA.map((p, i) => (carroSaiu(i) ? "Entregue" : p.label));
  // Editando os serviços, nada de aprovar nem mudar de etapa: aprovaria o
  // orçamento antigo, ainda sem as mudanças.
  const botoes = fechada || editando ? [] : botoesDaEtapa(etapa, aprovado);
  const principal = botoes.find((b) => !b.secundario) || null;
  const secundarios = botoes.filter((b) => b !== principal);
  const total = totalDaOrdem(items as any);
  const saida = fechada || editando ? null : saidaDaOrdem(os, total);

  function invalidar(r?: RespostaDaOs) {
    if (r) qc.setQueryData(["service-order", companyId, os.id], r);
    qc.invalidateQueries({ queryKey: ["service-order", companyId, os.id] });
    qc.invalidateQueries({ queryKey: ["service-orders"] });
  }

  async function run(fn: () => Promise<RespostaDaOs | any>, ok?: string) {
    if (busy) return false;
    setBusy(true);
    try {
      const r = await fn();
      invalidar(r && r.order ? r : undefined);
      if (ok) toast.success(ok);
      return true;
    } catch (err: any) {
      toast.error(err?.data?.error || "Erro ao atualizar a ordem de serviço");
      // 409: a ordem mudou por outra tela (etapa, fechada, serviços). Relê
      // para os botões mostrarem o estado de agora.
      const code = err?.data?.code;
      if (err?.status === 409 || code === "OS_MUDOU" || code === "ETAPA_INVALIDA" || code === "OS_FECHADA") {
        qc.invalidateQueries({ queryKey: ["service-order", companyId, os.id] });
      }
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function salvarServicos() {
    if (!editando) return;
    const erro = erroDosServicos(editando);
    if (erro) { toast.error(erro); return; }
    const ok = await run(() => serviceOrdersApi.putServicos(companyId, os.id, servicosDoCorpo(editando)), "Serviços salvos");
    if (ok) setEditando(null);
  }

  function sair() {
    if (!saida) return;
    if (saida.fazer === "cobrar") { router.push(("/pdv?ordem=" + os.id) as any); return; }
    // A resposta do status não traz os serviços: relê a ordem inteira.
    void run(() => serviceOrdersApi.setStatus(companyId, os.id, "entregue").then(() => undefined), TEXTOS_DA_RETIRADA.entregue);
  }

  function mandarOrcamento() {
    const loja = company?.id === companyId ? company?.trade_name || company?.name : null;
    const texto = textoDoOrcamento({ cliente: os.customer_name, loja, veiculo: v, jobs, items: items as any });
    if (!openWhatsApp(os.customer_phone, texto)) toast.error("Este cliente está sem telefone. Coloque o telefone no cadastro dele e tente de novo.");
  }

  function imprimir() {
    if (Platform.OS !== "web") { toast.info("Impressão disponível apenas na versão web"); return; }
    printOs(companyId, os.id);
  }

  const linhasDoJob = (jobId: string | undefined) => items.filter((it) => it.job_id && String(it.job_id) === String(jobId));
  const soltas = items.filter((it) => !it.job_id || !jobs.some((j) => String(j.id) === String(it.job_id)));

  return (
    <ScrollView style={st.screen} contentContainerStyle={st.content}>
      <Pressable onPress={() => router.back()} style={st.back}>
        <Icon name="chevron_left" size={16} color={Colors.violet3} />
        <Text style={st.backT}>Ordens de Serviço</Text>
      </Pressable>

      <View style={st.drawer} testID="ficha-da-os">
        <View style={st.dh}>
          <Text style={st.hd}>{cabecalhoDaOs(os.created_at, os.os_number)}</Text>
          <View style={st.h4}>
            <Text style={st.h4T}>{nomeComAno(v)}</Text>
            <Placa placa={v?.placa} />
          </View>
          {os.status === "cancelada" ? (
            <Text style={[st.tg, { marginTop: 10, alignSelf: "flex-start" }]}>Cancelada</Text>
          ) : (
            <View role="list" style={st.steps} testID="os-etapas">
              {PASSOS_DA_BARRA.map((p, i) => (
                <View key={p.label} role="listitem" accessibilityLabel={rotuloDoPasso(i, nomes[i], passos[i])} style={[st.step, comNome(i) && st.stepNome, passos[i] === "feito" && st.stepDn, passos[i] === "agora" && st.stepNw]} testID={"os-etapa-" + i + "-" + passos[i]}>
                  <Text style={[st.stepT, passos[i] === "feito" && st.stepTDn, passos[i] === "agora" && st.stepTNw]} numberOfLines={1}>{estreita && !comNome(i) ? i + 1 : nomes[i]}</Text>
                  {p.label === "Execução" && etapa === "aguardando_pecas" && (
                    <Text style={st.selo} testID="os-selo-aguardando-pecas">Aguardando peças</Text>
                  )}
                </View>
              ))}
            </View>
          )}
        </View>

        <View style={st.db}>
          <View style={st.box}>
            <View style={st.row}>
              <Text style={st.rowT}>{[os.customer_name, os.km_entrada != null ? fmtKm(os.km_entrada) + " km" : null].filter(Boolean).join(" · ")}</Text>
              {!!os.vehicle_id && (
                <Pressable onPress={() => router.push(("/veiculos/" + os.vehicle_id) as any)} style={{ marginLeft: "auto" }} testID="os-ver-ficha-veiculo">
                  <Text style={st.tg}>Ver a ficha do veículo</Text>
                </Pressable>
              )}
            </View>
            {!!os.reported_issue && <Text style={st.small}>Contou: “{os.reported_issue}”</Text>}
          </View>

          {!fechada && <AvisosDaPeca caixa={data.caixa} testID="os-aviso-nota" />}

          {editando ? (
            <View style={{ gap: 10 }}>
              <EditorDosServicos companyId={companyId} servicos={editando} onChange={setEditando} carro={v} />
              <View style={st.acoes}>
                <Pressable onPress={() => setEditando(null)} style={st.gh} disabled={busy}><Text style={st.ghT}>Cancelar</Text></Pressable>
                <Pressable onPress={salvarServicos} style={st.go} disabled={busy} testID="os-salvar-servicos"><Text style={st.goT}>Salvar serviços</Text></Pressable>
              </View>
            </View>
          ) : (
            <>
              {jobs.map((j) => {
                const ls = linhasDoJob(j.id);
                const c = contaDoServico(ls as any);
                return (
                  <View key={j.id || j.titulo} style={st.job} testID={"os-servico-" + j.id}>
                    <View style={st.row}><Text style={st.jobT}>{j.titulo}</Text></View>
                    <View style={st.row}>
                      <Text style={[st.small, { flex: 1 }]}>{linhaDoServico(ls, j.mechanic_name)}</Text>
                      <Text style={st.p}>{fmtReais(c.total)}</Text>
                    </View>
                  </View>
                );
              })}
              {soltas.length > 0 && (
                <View style={st.job}>
                  <View style={st.row}><Text style={st.jobT}>Outros itens</Text></View>
                  <View style={st.row}>
                    <Text style={[st.small, { flex: 1 }]}>{linhaDoServico(soltas, null)}</Text>
                    <Text style={st.p}>{fmtReais(contaDoServico(soltas as any).total)}</Text>
                  </View>
                </View>
              )}
              {jobs.length === 0 && soltas.length === 0 && <Text style={st.small}>Nenhum serviço ainda. Depois do diagnóstico, adicione os serviços.</Text>}
              {!fechada && !aprovado && (
                <Pressable onPress={() => setEditando(rascunhoDaOs(jobs, items))} style={[st.gh, { alignSelf: "flex-start" }]} testID="os-editar-servicos">
                  <Text style={st.ghT}>Editar serviços</Text>
                </Pressable>
              )}
            </>
          )}

          <View style={[st.box, { marginTop: 4 }]}>
            <View style={[st.row, st.T]}>
              <Text style={st.TT}>Total</Text>
              <Text style={st.TV} testID="os-total">{fmtReais(total)}</Text>
            </View>
            {aprovado ? (
              <Text style={st.small} testID="os-aprovado-em">{textoDaAprovacao(os.approved_at)}</Text>
            ) : !fechada && !editando ? (
              <View style={st.orcamento}>
                {total > 0 && (
                  <Pressable onPress={mandarOrcamento} style={st.gh} testID="os-mandar-orcamento">
                    <Text style={st.ghT}>Mandar orçamento</Text>
                  </Pressable>
                )}
                <Pressable onPress={() => run(() => serviceOrdersApi.approve(companyId, os.id), "Orçamento aprovado")} style={st.gh} disabled={busy} testID="os-aprovar">
                  <Text style={st.ghT}>Cliente aprovou o orçamento</Text>
                </Pressable>
              </View>
            ) : null}
          </View>
        </View>

        {!fechada && botoes.some((b) => b.travado) && (
          <Text style={st.trava} testID="os-trava-aprovacao">{botoes.find((b) => b.travado)!.motivo}</Text>
        )}
        {!!saida?.texto && <Text style={st.saida} testID="os-saida-texto">{saida.texto}</Text>}
        {cancelando && (
          <View style={{ paddingHorizontal: 24, paddingBottom: 8, gap: 8 }}>
            <Text style={st.small}>Motivo do cancelamento</Text>
            <TextInput style={st.input} value={motivo} onChangeText={setMotivo} placeholder="Cliente desistiu, peça sem previsão…" placeholderTextColor={Colors.ink3} multiline />
            <Pressable
              onPress={() => run(() => serviceOrdersApi.setStatus(companyId, os.id, "cancelada", { cancel_reason: motivo.trim() || undefined }), "Ordem cancelada").then((ok) => ok && setCancelando(false))}
              style={[st.gh, { borderColor: Colors.red, alignSelf: "flex-start" }]}
              disabled={busy}
              testID="os-confirmar-cancelamento"
            >
              <Text style={[st.ghT, { color: Colors.red }]}>Confirmar cancelamento</Text>
            </Pressable>
          </View>
        )}
        <View style={st.df}>
          <Pressable onPress={imprimir} style={st.gh} testID="os-imprimir"><Text style={st.ghT}>Imprimir A4</Text></Pressable>
          {!fechada && !cancelando && (
            <Pressable onPress={() => setCancelando(true)} style={st.gh} testID="os-cancelar"><Text style={st.ghT}>Cancelar ordem</Text></Pressable>
          )}
          {secundarios.map((b) => (
            <Pressable key={b.para} onPress={() => !b.travado && run(() => serviceOrdersApi.etapa(companyId, os.id, b.para))} style={[st.gh, b.travado && st.off]} disabled={busy || !!b.travado} testID={"os-etapa-" + b.para}>
              <Text style={st.ghT}>{b.label}</Text>
            </Pressable>
          ))}
          {principal && (
            <Pressable
              onPress={() => !principal.travado && run(() => serviceOrdersApi.etapa(companyId, os.id, principal.para))}
              style={[st.go, { flex: 1 }, (busy || principal.travado) && st.off]}
              disabled={busy || !!principal.travado}
              testID={"os-etapa-principal"}
            >
              {busy ? <ActivityIndicator color="#fff" size="small" /> : <Text style={st.goT}>{principal.label}</Text>}
            </Pressable>
          )}
          {saida && (
            <Pressable onPress={sair} style={[st.go, { flex: 1 }, busy && st.off]} disabled={busy} testID={"os-" + saida.fazer}>
              {busy ? <ActivityIndicator color="#fff" size="small" /> : <Text style={st.goT}>{saida.label}</Text>}
            </Pressable>
          )}
        </View>
      </View>
    </ScrollView>
  );
}

const st = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.bg },
  content: { padding: 20, paddingBottom: 56, maxWidth: 640, alignSelf: "center", width: "100%" },
  back: { flexDirection: "row", alignItems: "center", gap: 4, marginBottom: 14 },
  backT: { fontSize: 13, color: Colors.violet3, fontWeight: "600" },
  drawer: { backgroundColor: Colors.bg3, borderRadius: 18, borderWidth: 1, borderColor: Colors.border2, overflow: "hidden" },
  dh: { paddingHorizontal: 24, paddingTop: 18, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: Colors.border },
  hd: { color: Colors.ink3, fontSize: 12, fontWeight: "700", letterSpacing: 1, textTransform: "uppercase" },
  h4: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 4, flexWrap: "wrap" },
  h4T: { fontSize: 27, fontWeight: "800", color: Colors.ink, letterSpacing: -0.9 },
  steps: { flexDirection: "row", gap: 6, marginTop: 10 },
  step: { flex: 1, height: 28, borderRadius: 8, alignItems: "center", justifyContent: "center", backgroundColor: Colors.bg4, borderWidth: 1, borderColor: Colors.border, position: "relative" },
  stepNome: { flexGrow: 0, flexShrink: 0, flexBasis: "auto", paddingHorizontal: 12 },
  orcamento: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 6 },
  stepDn: { borderColor: "rgba(110,231,168,0.5)" },
  stepNw: { backgroundColor: Colors.violet, borderColor: "transparent" },
  stepT: { fontSize: 11.5, fontWeight: "700", color: Colors.ink3 },
  stepTDn: { color: Colors.green },
  stepTNw: { color: "#fff" },
  selo: { position: "absolute", top: -11, backgroundColor: Colors.amber, color: "#2a1a00", fontSize: 9, fontWeight: "800", paddingHorizontal: 6, paddingVertical: 1, borderRadius: 999, overflow: "hidden", letterSpacing: 0.3 },
  db: { paddingHorizontal: 24, paddingVertical: 12, gap: 9 },
  box: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 14, backgroundColor: Colors.bg4, borderWidth: 1, borderColor: Colors.border },
  job: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 14, backgroundColor: Colors.bg4, borderWidth: 1, borderColor: Colors.border },
  row: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 27 },
  rowT: { fontSize: 14, color: Colors.ink, fontWeight: "600" },
  jobT: { fontSize: 14, color: Colors.ink, fontWeight: "800" },
  small: { fontSize: 12.5, color: Colors.ink3, lineHeight: 17 },
  p: { fontSize: 14, fontWeight: "700", color: Colors.ink },
  tg: { fontSize: 11, fontWeight: "700", letterSpacing: 0.7, textTransform: "uppercase", color: Colors.ink2, borderWidth: 1.5, borderColor: Colors.border2, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 2, overflow: "hidden" },
  T: { borderTopWidth: 0, marginTop: 2 },
  TT: { fontSize: 16, fontWeight: "800", color: Colors.ink },
  TV: { marginLeft: "auto", fontSize: 27, fontWeight: "800", color: Colors.amber, letterSpacing: -0.5 },
  trava: { paddingHorizontal: 24, paddingBottom: 6, fontSize: 12.5, color: Colors.amber, lineHeight: 17 },
  saida: { paddingHorizontal: 24, paddingBottom: 6, fontSize: 12.5, color: Colors.ink2, lineHeight: 17 },
  df: { flexDirection: "row", gap: 10, paddingHorizontal: 24, paddingTop: 12, paddingBottom: 16, borderTopWidth: 1, borderTopColor: Colors.border, flexWrap: "wrap" },
  acoes: { flexDirection: "row", gap: 10, justifyContent: "flex-end" },
  go: { backgroundColor: Colors.violet, borderRadius: 999, height: 44, paddingHorizontal: 20, alignItems: "center", justifyContent: "center", minWidth: 180 },
  goT: { color: "#fff", fontWeight: "700", fontSize: 15 },
  gh: { borderRadius: 999, borderWidth: 1.5, borderColor: Colors.border2, height: 44, paddingHorizontal: 18, alignItems: "center", justifyContent: "center" },
  ghT: { color: Colors.ink, fontWeight: "700", fontSize: 14 },
  off: { opacity: 0.45 },
  input: { backgroundColor: Colors.bg2, borderWidth: 1, borderColor: Colors.border2, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, color: Colors.ink, minHeight: 56 },
});
