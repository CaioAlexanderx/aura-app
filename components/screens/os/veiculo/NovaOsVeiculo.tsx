// ============================================================
// AURA. — Nova OS do carro (Mecânica e Autopeças, fase 1, 19/12/2026)
//
// A variante de os/nova.tsx na frente mecanica com a Ordem de Serviço
// ligada: o bloco "Equipamento" vira "Veículo" (BlocoVeiculo) e o orçamento
// vira serviços (ServicosDaOs). `?vehicle_id=` (vindo da ficha do veículo)
// abre com o cliente e o carro escolhidos; a placa nunca vai na URL.
//
// 409 KM_MENOR: "O km é menor que o da última visita ({km} km). O painel foi
// trocado?" com "Sim, gravar {km} km" (manda confirmar_km_menor).
//
// 29/12/2026 (qa-me-03): o que falta aparece no próprio campo, e a tela rola
// até o primeiro. Antes era só um aviso que sumia no topo.
// ============================================================
import { useEffect, useMemo, useRef, useState } from "react";
import { View, Text, ScrollView, StyleSheet, Pressable, ActivityIndicator, TextInput } from "react-native";
import { router } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { tourTarget } from "@/utils/tourTarget";
import { Colors } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import { toast } from "@/components/Toast";
import { useAuthStore } from "@/stores/auth";
import { useCustomers } from "@/hooks/useCustomers";
import { useProducts } from "@/hooks/useProducts";
import { employeesApi } from "@/services/api";
import { serviceOrdersApi } from "@/services/serviceOrdersApi";
import { veiculosApi, type VeiculoDaLista } from "@/services/veiculosApi";
import { erroDosServicos, fmtKm, fmtReais, servicosDoCorpo, totalDaOrdem, type ServicoRascunho } from "@/utils/veiculos";
import { rolarAte } from "@/utils/rolarAte";
import { BlocoVeiculo } from "./BlocoVeiculo";
import { ServicosDaOs } from "./ServicosDaOs";

function parsePrazo(s: string): string | null {
  const m = String(s).trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return null;
  const d = new Date(`${m[3]}-${m[2]}-${m[1]}T12:00:00`);
  return isNaN(d.getTime()) ? null : d.toISOString();
}

// Na ordem da tela: a rolagem vai ao primeiro que falta.
const CAMPOS = ["cliente", "veiculo", "contou", "servicos", "prazo"] as const;
type Campo = (typeof CAMPOS)[number];

export function textoKmMenor(kmAtual: number | string): string {
  return "O km é menor que o da última visita (" + fmtKm(kmAtual) + " km). O painel foi trocado?";
}

export function NovaOsVeiculo({ vehicleId, customerIdInicial }: { vehicleId?: string | null; customerIdInicial?: string | null }) {
  const { company } = useAuthStore();
  const qc = useQueryClient();
  const { customers } = useCustomers();
  const { products } = useProducts();
  const { data: empData } = useQuery({
    queryKey: ["employees", company?.id],
    queryFn: () => employeesApi.list(company!.id),
    enabled: !!company?.id,
    staleTime: 300_000,
  });
  const mecanicos: { id: string; name: string }[] = empData?.employees || [];

  const [customerId, setCustomerId] = useState<string | null>(customerIdInicial || null);
  const [customerName, setCustomerName] = useState("");
  const [customerQuery, setCustomerQuery] = useState("");
  const [veiculo, setVeiculo] = useState<VeiculoDaLista | null>(null);
  const [km, setKm] = useState("");
  const [contou, setContou] = useState("");
  const [servicos, setServicos] = useState<ServicoRascunho[]>([]);
  const [prazo, setPrazo] = useState("");
  const [garantia, setGarantia] = useState("90");
  const [notas, setNotas] = useState("");
  const [saving, setSaving] = useState(false);
  const [kmMenor, setKmMenor] = useState<number | null>(null);
  const [erros, setErros] = useState<Partial<Record<Campo, string>>>({});
  const refs = useRef<Partial<Record<Campo, View | null>>>({});
  const refDe = (c: Campo) => (el: View | null) => { refs.current[c] = el; };
  function corrigiu(...campos: Campo[]) {
    setErros((e) => (campos.some((c) => e[c]) ? { ...e, ...Object.fromEntries(campos.map((c) => [c, undefined])) } : e));
  }

  // Vindo da ficha do veículo: cliente e carro já escolhidos.
  const { data: ficha } = useQuery({
    queryKey: ["veiculo", company?.id, vehicleId],
    queryFn: () => veiculosApi.ficha(company!.id, vehicleId!),
    enabled: !!company?.id && !!vehicleId,
  });
  useEffect(() => {
    if (!ficha) return;
    setCustomerId(ficha.cliente.id);
    setCustomerName(ficha.cliente.nome);
    const v = ficha.veiculo;
    setVeiculo(v);
    setKm(v.km_atual != null ? String(v.km_atual) : "");
  }, [ficha]);
  useEffect(() => {
    if (customerIdInicial && !customerName) {
      const c = customers.find((x) => x.id === customerIdInicial);
      if (c) setCustomerName(c.name);
    }
  }, [customers, customerIdInicial]); // eslint-disable-line react-hooks/exhaustive-deps

  const customerMatches = useMemo(() => {
    const q = customerQuery.trim().toLowerCase();
    if (q.length < 2) return [];
    return customers.filter((c) => (c.name || "").toLowerCase().includes(q) || (c.phone || "").includes(q)).slice(0, 6);
  }, [customers, customerQuery]);

  const total = totalDaOrdem(servicos.flatMap((s) => s.linhas));

  async function salvar(confirmarKm = false) {
    if (!company?.id || saving) return;
    const faltas: Partial<Record<Campo, string>> = {
      cliente: !customerId ? "Escolha o cliente." : undefined,
      veiculo: customerId && !veiculo ? "Escolha o carro ou cadastre um novo." : undefined,
      contou: !contou.trim() ? "Anote o que o cliente contou." : undefined,
      servicos: erroDosServicos(servicos) || undefined,
      prazo: prazo.trim() && !parsePrazo(prazo) ? "Confira o prazo: use DD/MM/AAAA." : undefined,
    };
    setErros(faltas);
    const primeira = CAMPOS.find((c) => faltas[c]);
    if (primeira) { rolarAte(() => refs.current[primeira]); return; }
    if (!customerId || !veiculo) return;
    setSaving(true);
    try {
      const res = await serviceOrdersApi.create(company.id, {
        kind: "veiculo",
        customer_id: customerId,
        vehicle_id: veiculo.id,
        km_entrada: km.trim() ? Number(km) : null,
        ...(confirmarKm ? { confirmar_km_menor: true } : {}),
        reported_issue: contou.trim(),
        promised_at: parsePrazo(prazo) || undefined,
        warranty_days: parseInt(garantia, 10) || 0,
        notes: notas.trim() || undefined,
        jobs: servicosDoCorpo(servicos),
      });
      setKmMenor(null);
      qc.invalidateQueries({ queryKey: ["service-orders"] });
      qc.invalidateQueries({ queryKey: ["veiculos"] });
      qc.invalidateQueries({ queryKey: ["veiculo"] });
      toast.success(`Ordem de serviço ${res.order.os_number} aberta`);
      router.replace(("/os/" + res.order.id) as any);
    } catch (err: any) {
      const d = err?.data || {};
      if (d.code === "KM_MENOR") { setKmMenor(Number(d.km_atual) || 0); return; }
      toast.error(d.error || "Erro ao abrir a ordem de serviço");
    } finally {
      setSaving(false);
    }
  }

  return (
    <ScrollView style={st.screen} contentContainerStyle={st.content} keyboardShouldPersistTaps="handled">
      <Pressable onPress={() => router.back()} style={st.backBtn}>
        <Icon name="chevron_left" size={16} color={Colors.violet3} />
        <Text style={st.backText}>Ordens de Serviço</Text>
      </Pressable>
      <Text style={st.pageTitle} {...tourTarget("os.nova_titulo")}>Nova Ordem de Serviço</Text>

      <Text style={st.sectionTitle}>Cliente *</Text>
      <View style={[st.card, !!erros.cliente && st.comErro]} ref={refDe("cliente")}>
        {customerId ? (
          <View style={st.selectedRow}>
            <Icon name="check" size={14} color={Colors.green} />
            <Text style={st.selectedName}>{customerName}</Text>
            <Pressable onPress={() => { setCustomerId(null); setCustomerName(""); setVeiculo(null); setKm(""); }} testID="os-trocar-cliente">
              <Text style={st.changeLink}>trocar</Text>
            </Pressable>
          </View>
        ) : (
          <>
            <View style={st.searchBox}>
              <Icon name="search" size={14} color={Colors.ink3} />
              <TextInput style={st.searchInput} value={customerQuery} onChangeText={setCustomerQuery} placeholder="Nome ou telefone do cliente" placeholderTextColor={Colors.ink3} testID="os-busca-cliente" />
            </View>
            {customerMatches.map((c) => (
              <Pressable key={c.id} onPress={() => { corrigiu("cliente"); setCustomerId(c.id); setCustomerName(c.name); setCustomerQuery(""); setVeiculo(null); setKm(""); }} style={st.matchRow} testID={`os-cliente-${c.id}`}>
                <Text style={st.matchName}>{c.name}</Text>
                {!!c.phone && <Text style={st.matchMeta}>{c.phone}</Text>}
              </Pressable>
            ))}
            {customerQuery.trim().length >= 2 && customerMatches.length === 0 && (
              <Text style={st.hint}>Nenhum cliente encontrado. Cadastre na aba Clientes antes de abrir a ordem.</Text>
            )}
          </>
        )}
        {!!erros.cliente && <Text style={st.erro} testID="os-erro-cliente">{erros.cliente}</Text>}
      </View>

      <Text style={st.sectionTitle}>Veículo *</Text>
      <View style={[st.card, !!erros.veiculo && st.comErro]}>
        <BlocoVeiculo
          companyId={company?.id || ""}
          customerId={customerId}
          veiculo={veiculo}
          onVeiculo={(v) => { setVeiculo(v); if (v) corrigiu("veiculo"); }}
          km={km}
          onKm={(v) => { setKm(v); setKmMenor(null); }}
          contou={contou}
          onContou={(v) => { setContou(v); corrigiu("contou"); }}
          erros={erros}
          refVeiculo={refDe("veiculo")}
          refContou={refDe("contou")}
        />
      </View>

      <Text style={st.sectionTitle}>Serviços</Text>
      <View ref={refDe("servicos")}>
        <ServicosDaOs servicos={servicos} onChange={(s) => { setServicos(s); corrigiu("servicos"); }} mecanicos={mecanicos} produtos={products as any} carro={veiculo} />
        {!!erros.servicos && <Text style={st.erro} testID="os-erro-servicos">{erros.servicos}</Text>}
      </View>
      {servicos.length > 0 && (
        <View style={st.totalRow}>
          <Text style={st.totalLabel}>Total</Text>
          <Text style={st.totalValue} testID="os-veiculo-total">{fmtReais(total)}</Text>
        </View>
      )}

      <Text style={st.sectionTitle}>Prazo e garantia</Text>
      <View style={st.card}>
        <View style={st.row2}>
          <View style={{ flex: 1 }} ref={refDe("prazo")}>
            <Text style={st.lbl}>Prazo prometido</Text>
            <TextInput style={[st.input, !!erros.prazo && st.comErro]} value={prazo} onChangeText={(v) => { setPrazo(v); corrigiu("prazo"); }} placeholder="DD/MM/AAAA" placeholderTextColor={Colors.ink3} testID="os-prazo" />
            {!!erros.prazo && <Text style={st.erro} testID="os-erro-prazo">{erros.prazo}</Text>}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={st.lbl}>Garantia (dias)</Text>
            <TextInput style={st.input} value={garantia} keyboardType="numeric" onChangeText={(v) => setGarantia(v.replace(/\D/g, "").slice(0, 4))} />
          </View>
        </View>
        <View style={{ marginTop: 10 }}>
          <Text style={st.lbl}>Observações</Text>
          <TextInput style={[st.input, { minHeight: 60, textAlignVertical: "top" }]} value={notas} onChangeText={setNotas} multiline placeholder="Combinados com o cliente" placeholderTextColor={Colors.ink3} />
        </View>
      </View>

      {kmMenor != null && (
        <View style={st.kmBox} testID="os-km-menor">
          <Text style={st.kmT}>{textoKmMenor(kmMenor)}</Text>
          <Pressable onPress={() => salvar(true)} style={st.kmBtn} disabled={saving} testID="os-km-confirmar">
            <Text style={st.saveText}>Sim, gravar {fmtKm(km || 0)} km</Text>
          </Pressable>
        </View>
      )}

      <Pressable onPress={() => salvar(false)} style={[st.saveBtn, saving && { opacity: 0.6 }]} disabled={saving} testID="os-salvar">
        {saving ? <ActivityIndicator color="#fff" size="small" /> : <Text style={st.saveText}>Abrir ordem de serviço</Text>}
      </Pressable>
    </ScrollView>
  );
}

const st = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.bg },
  content: { padding: 20, paddingBottom: 56, maxWidth: 680, alignSelf: "center", width: "100%" },
  backBtn: { flexDirection: "row", alignItems: "center", gap: 4, marginBottom: 16 },
  backText: { fontSize: 13, color: Colors.violet3, fontWeight: "600" },
  pageTitle: { fontSize: 22, fontWeight: "800", color: Colors.ink, marginBottom: 6, letterSpacing: -0.4 },
  sectionTitle: { fontSize: 10, fontWeight: "800", letterSpacing: 1, color: Colors.ink3, textTransform: "uppercase", marginBottom: 10, marginTop: 18 },
  card: { backgroundColor: Colors.bg3, borderRadius: 14, padding: 16, borderWidth: 1, borderColor: Colors.border },
  comErro: { borderColor: Colors.red },
  erro: { fontSize: 12, color: Colors.red, marginTop: 8, lineHeight: 16 },
  row2: { flexDirection: "row", gap: 12 },
  lbl: { fontSize: 12, fontWeight: "600", color: Colors.ink2, marginBottom: 7 },
  input: { backgroundColor: Colors.bg2, borderWidth: 1, borderColor: Colors.border2, borderRadius: 10, paddingHorizontal: 13, paddingVertical: 11, fontSize: 14, color: Colors.ink },
  hint: { fontSize: 11, color: Colors.ink3, marginTop: 8, lineHeight: 16 },
  searchBox: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: Colors.bg2, borderWidth: 1, borderColor: Colors.border2, borderRadius: 10, paddingHorizontal: 12 },
  searchInput: { flex: 1, paddingVertical: 10, fontSize: 13, color: Colors.ink },
  matchRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 10, paddingHorizontal: 4, borderBottomWidth: 1, borderBottomColor: Colors.border },
  matchName: { fontSize: 13, color: Colors.ink, fontWeight: "600", flex: 1 },
  matchMeta: { fontSize: 11, color: Colors.ink3 },
  selectedRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  selectedName: { fontSize: 14, color: Colors.ink, fontWeight: "700", flex: 1 },
  changeLink: { fontSize: 12, color: Colors.violet3, fontWeight: "600" },
  totalRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 12, paddingHorizontal: 4 },
  totalLabel: { fontSize: 14, color: Colors.ink2, fontWeight: "700" },
  totalValue: { fontSize: 22, color: Colors.amber, fontWeight: "800" },
  kmBox: { marginTop: 18, borderRadius: 12, borderWidth: 1, borderColor: Colors.amber + "66", backgroundColor: Colors.amber + "18", padding: 12, gap: 10 },
  kmT: { fontSize: 13.5, color: Colors.ink, fontWeight: "600", lineHeight: 19 },
  kmBtn: { alignSelf: "flex-start", backgroundColor: Colors.violet, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 10 },
  saveBtn: { backgroundColor: Colors.violet, borderRadius: 999, paddingVertical: 15, alignItems: "center", marginTop: 24 },
  saveText: { fontSize: 15, color: "#fff", fontWeight: "700" },
});
