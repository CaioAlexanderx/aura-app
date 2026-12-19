// ============================================================
// AURA. — A ficha do veículo: o prontuário (Mecânica e Autopeças, fase 1, 19/12/2026)
//
// Mockup index.html, tela 3, sem "Próximas manutenções" (fase 8). Topo com
// o modelo e a placa, "Editar" e "Abrir ordem de serviço"; à esquerda "O
// veículo" (com RENAVAM e chassi: esta ficha e o formulário são os únicos
// lugares deles), o dono e a garagem; à direita o histórico, uma ordem por
// cartão, a mais nova em cima, e no fim a primeira vez na oficina.
//
// A ordem de serviço abre pelo id do veículo (`/os/nova?vehicle_id=`):
// a placa nunca vai na URL. Na visão "Todas as lojas", "Abrir ordem de
// serviço" pede a loja (a ordem é de uma loja).
// ============================================================
import { useState } from "react";
import { View, Text, StyleSheet, Pressable, ScrollView, ActivityIndicator } from "react-native";
import { router } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Colors } from "@/constants/colors";
import { useAuthStore } from "@/stores/auth";
import { useViewport } from "@/hooks/useViewport";
import { veiculosApi, type FichaDoVeiculo as Ficha, type OrdemNoHistorico } from "@/services/veiculosApi";
import { ETAPA_LABEL, fmtData, fmtKm, fmtReais, fmtReaisCurto, nomeDoVeiculo, chipDaGaragem, rotuloDoCombustivel, type EtapaVeiculo } from "@/utils/veiculos";
import { Placa } from "./Placa";
import { FormularioDoVeiculo } from "./FormularioDoVeiculo";

const LILAS = "#c4b5fd";

function hojeISO(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
}

/** "Hoje · ordem 214 · 62.480 km" / "12/03/2026 · ordem 131 · 54.900 km" */
export function tituloDaOrdem(o: OrdemNoHistorico, hoje = hojeISO()): string {
  const dia = String(o.criado_em || "").slice(0, 10);
  const quando = dia === hoje ? "Hoje" : fmtData(o.criado_em);
  return [quando, o.os_number != null ? "ordem " + o.os_number : null, o.km_entrada != null ? fmtKm(o.km_entrada) + " km" : null]
    .filter(Boolean).join(" · ");
}

const ABERTA = (o: OrdemNoHistorico) => o.status !== "entregue" && o.status !== "cancelada";

function CartaoDaOrdem({ o, agora }: { o: OrdemNoHistorico; agora: boolean }) {
  const mecanicos = Array.from(new Set(o.servicos.map((s) => s.mecanico).filter(Boolean))) as string[];
  const quem = mecanicos.length ? "mecânico " + mecanicos.join(", ") : o.tecnico ? "mecânico " + o.tecnico : null;
  const linha2 = [o.loja, quem, !agora && Number(o.total) > 0 ? fmtReais(o.total) : null].filter(Boolean).join(" · ");
  const servicos = o.servicos.map((s) => s.titulo).filter(Boolean).join(", ");
  const etapa = o.etapa_veiculo ? ETAPA_LABEL[o.etapa_veiculo as EtapaVeiculo] : null;
  return (
    <Pressable onPress={() => router.push(("/os/" + o.id) as any)} style={st.e} testID={"historico-" + o.id}>
      <View style={[st.ponto, agora && st.pontoAgora]} />
      <View style={st.eTopo}>
        <Text style={st.eT}>{tituloDaOrdem(o)}</Text>
        {agora && !!etapa && <Text style={st.tgOn}>{etapa}</Text>}
        {o.status === "cancelada" && <Text style={st.tg}>Cancelada</Text>}
      </View>
      {!!linha2 && <Text style={st.eSmall}>{capitalizar(linha2)}</Text>}
      {!!servicos && <Text style={st.eP}>{servicos}.</Text>}
      {o.pecas.length > 0 && <Text style={st.eP}>Peças trocadas: {o.pecas.join(", ")}.</Text>}
      {o.pecas_do_cliente.length > 0 && <Text style={st.eP}>Peças trazidas pelo cliente: {o.pecas_do_cliente.join(", ")}.</Text>}
      {o.feito_fora.length > 0 && <Text style={st.eP}>Feito fora: {o.feito_fora.map((f) => f.terceiro ? f.descricao + " (" + f.terceiro + ")" : f.descricao).join(", ")}.</Text>}
      {!!o.diagnosis && <Text style={st.eP}>Diagnóstico: {o.diagnosis}</Text>}
      {!!o.garantia_ate && <Text style={st.eP}>Garantia do serviço até {fmtData(o.garantia_ate)}.</Text>}
      {!!o.dono_na_epoca && <Text style={st.eSmall}>Dono na época: {o.dono_na_epoca.nome}</Text>}
    </Pressable>
  );
}

function capitalizar(s: string): string {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}

export function FichaDoVeiculo({ veiculoId, lojaId }: { veiculoId: string; lojaId?: string | null }) {
  const { company, consolidatedView } = useAuthStore();
  // Na visão "Todas as lojas" não há loja ativa: lê pela loja do cadastro.
  const cid = company?.id || lojaId || null;
  const qc = useQueryClient();
  const { wide } = useViewport();
  const [editar, setEditar] = useState(false);
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["veiculo", cid, veiculoId],
    queryFn: () => veiculosApi.ficha(cid!, veiculoId),
    enabled: !!cid && !!veiculoId,
  });

  if (isLoading) return <View style={[st.screen, st.centro]}><ActivityIndicator color={Colors.violet3} /></View>;
  if (isError || !data) {
    return (
      <View style={[st.screen, st.centro]}>
        <Text style={st.eP}>Não foi possível carregar o veículo agora. <Text style={st.link} onPress={() => refetch()}>Tentar de novo</Text></Text>
      </View>
    );
  }
  const f: Ficha = data;
  const v = f.veiculo;
  const anos = [v.ano_fabricacao, v.ano_modelo].filter((x) => x != null).join(" / ");
  const campos: [string, string][] = [
    ["Montadora", v.montadora || "—"],
    ["Modelo e versão", nomeDoVeiculo({ modelo: v.modelo, versao: v.versao }) || "—"],
    ["Ano fab. / modelo", anos || "—"],
    ["Motor", v.motor || "—"],
    ["Combustível", rotuloDoCombustivel(v.combustivel) || "—"],
    ["Km atual", v.km_atual != null ? fmtKm(v.km_atual) : "—"],
    ["RENAVAM", v.renavam || "—"],
  ];
  const outros = f.garagem;
  const desde = f.cliente.desde ? String(f.cliente.desde).slice(0, 4) : null;
  const historico = f.historico;
  const primeira = f.resumo.primeira_visita;

  function salvo(nova: Ficha) {
    setEditar(false);
    qc.setQueryData(["veiculo", cid, veiculoId], nova);
    qc.invalidateQueries({ queryKey: ["veiculos"] });
  }

  return (
    <ScrollView style={st.screen} contentContainerStyle={st.content}>
      <View style={st.top}>
        <Text style={st.h} testID="ficha-veiculo-titulo">{nomeDoVeiculo(v)}</Text>
        <Placa placa={v.placa} grande />
        <View style={{ flex: 1, minWidth: 8 }} />
        <Pressable onPress={() => setEditar(true)} style={st.gh} testID="ficha-veiculo-editar">
          <Text style={st.ghT}>Editar</Text>
        </Pressable>
        <Pressable
          onPress={() => router.push(("/os/nova?vehicle_id=" + v.id) as any)}
          style={st.go}
          testID="ficha-veiculo-abrir-os"
        >
          <Text style={st.goT}>Abrir ordem de serviço</Text>
        </Pressable>
      </View>

      <View style={[st.pront, !wide && { flexDirection: "column" }]}>
        <View style={[st.pane, wide && { width: 300 }]} testID="ficha-veiculo-dados">
          <Text style={st.hd}>O veículo</Text>
          <View style={st.kv}>
            {campos.map(([k, val]) => (
              <View key={k} style={st.kvItem}>
                <Text style={st.kvK}>{k}</Text>
                <Text style={st.kvV}>{val}</Text>
              </View>
            ))}
            <View style={[st.kvItem, { width: "100%" }]}>
              <Text style={st.kvK}>Chassi</Text>
              <Text style={st.kvV}>{v.chassi || "—"}</Text>
            </View>
          </View>
          <Text style={[st.kvK, { marginTop: 10 }]}>Observações</Text>
          <Text style={st.obs}>{v.observacoes || "—"}</Text>

          <Text style={[st.hd, { marginTop: 16 }]}>O cliente</Text>
          <Text style={st.dono}>{f.cliente.nome}</Text>
          <Text style={st.eSmall}>{[f.cliente.telefone, desde ? "cliente desde " + desde : null].filter(Boolean).join(" · ")}</Text>

          <Text style={[st.hd, { marginTop: 14 }]}>Garagem · {outros.length + 1} {outros.length + 1 === 1 ? "veículo" : "veículos"}</Text>
          <View style={st.chips}>
            <Text style={[st.chip, st.chipOn]}>{chipDaGaragem(v)}</Text>
            {outros.map((g) => (
              <Pressable key={g.id} onPress={() => router.push(("/veiculos/" + g.id + (consolidatedView && cid ? "?loja=" + encodeURIComponent(cid) : "")) as any)} testID={"garagem-" + g.id}>
                <Text style={st.chip}>{chipDaGaragem(g)}</Text>
              </Pressable>
            ))}
          </View>
        </View>

        <View style={[st.pane, { flex: 1 }]} testID="ficha-veiculo-historico">
          <Text style={st.hd}>
            Histórico · {f.resumo.visitas} {f.resumo.visitas === 1 ? "visita" : "visitas"} · {fmtReaisCurto(f.resumo.total)} no total
          </Text>
          <View style={st.tl}>
            {historico.map((o, i) => <CartaoDaOrdem key={o.id} o={o} agora={i === 0 && ABERTA(o)} />)}
            {!!primeira && (
              <View style={[st.e, { paddingBottom: 0 }]}>
                <View style={st.ponto} />
                <Text style={[st.eT, { color: Colors.ink2 }]}>{fmtData(primeira.em)} · primeira vez na oficina</Text>
                {primeira.km != null && <Text style={st.eSmall}>Entrada com {fmtKm(primeira.km)} km</Text>}
              </View>
            )}
            {historico.length === 0 && !primeira && <Text style={st.eSmall}>Nenhuma ordem de serviço ainda.</Text>}
          </View>
        </View>
      </View>

      {!!cid && (
        <FormularioDoVeiculo
          visible={editar}
          companyId={cid}
          veiculo={v}
          onClose={() => setEditar(false)}
          onSaved={salvo}
          onArchived={() => {
            setEditar(false);
            qc.invalidateQueries({ queryKey: ["veiculos"] });
            router.replace("/veiculos" as any);
          }}
        />
      )}
    </ScrollView>
  );
}

const st = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.bg },
  centro: { alignItems: "center", justifyContent: "center", padding: 24 },
  content: { padding: 24, paddingBottom: 56, gap: 16, maxWidth: 1180, width: "100%", alignSelf: "center" },
  top: { flexDirection: "row", alignItems: "center", gap: 14, flexWrap: "wrap" },
  h: { fontSize: 30, fontWeight: "800", color: Colors.ink, letterSpacing: -1 },
  go: { backgroundColor: Colors.violet, borderRadius: 999, paddingHorizontal: 20, height: 44, justifyContent: "center" },
  goT: { color: "#fff", fontWeight: "700", fontSize: 15 },
  gh: { borderRadius: 999, borderWidth: 1.5, borderColor: Colors.border2, paddingHorizontal: 20, height: 44, justifyContent: "center" },
  ghT: { color: Colors.ink, fontWeight: "700", fontSize: 15 },
  pront: { flexDirection: "row", gap: 12, alignItems: "flex-start" },
  pane: { borderRadius: 18, backgroundColor: Colors.bg3, borderWidth: 1, borderColor: Colors.border, padding: 16 },
  hd: { color: Colors.ink3, fontSize: 12, fontWeight: "700", letterSpacing: 1, textTransform: "uppercase" },
  kv: { flexDirection: "row", flexWrap: "wrap", rowGap: 8, marginTop: 10 },
  kvItem: { width: "50%", paddingRight: 10 },
  kvK: { color: Colors.ink3, fontSize: 11, letterSpacing: 0.6, textTransform: "uppercase" },
  kvV: { color: Colors.ink, fontSize: 13.5, fontWeight: "600" },
  obs: { color: Colors.ink2, fontSize: 13.5, marginTop: 2, lineHeight: 19 },
  dono: { color: Colors.ink, fontSize: 14.5, fontWeight: "800", marginTop: 6 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 6 },
  chip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: Colors.border2, color: Colors.ink2, fontSize: 12.5, fontWeight: "600", overflow: "hidden" },
  chipOn: { borderColor: Colors.violet, color: Colors.ink },
  tl: { borderLeftWidth: 2, borderLeftColor: Colors.border2, marginTop: 10, marginLeft: 8, paddingLeft: 16 },
  e: { position: "relative", paddingBottom: 14 },
  ponto: { position: "absolute", left: -23, top: 5, width: 12, height: 12, borderRadius: 6, backgroundColor: LILAS },
  pontoAgora: { backgroundColor: Colors.amber },
  eTopo: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  eT: { color: Colors.ink, fontSize: 15, fontWeight: "800" },
  eSmall: { color: Colors.ink3, fontSize: 12.5, marginTop: 2 },
  eP: { color: Colors.ink2, fontSize: 13.5, marginTop: 3, lineHeight: 19 },
  tgOn: { backgroundColor: Colors.violet, color: "#fff", fontSize: 10.5, fontWeight: "700", letterSpacing: 0.7, textTransform: "uppercase", borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3, overflow: "hidden" },
  tg: { borderWidth: 1.5, borderColor: Colors.border2, color: Colors.ink2, fontSize: 10.5, fontWeight: "700", letterSpacing: 0.7, textTransform: "uppercase", borderRadius: 999, paddingHorizontal: 9, paddingVertical: 2, overflow: "hidden" },
  link: { color: Colors.violet3, fontWeight: "700" },
});
