// /gestao-aura-fotos?lote=<id> — a equipe monta as peças que as lojas mandaram
// por foto ou lista (30/12/2026). Só a equipe da Aura.
import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { Colors } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import { ListSkeleton } from "@/components/ListSkeleton";
import { FilaDeLotes } from "@/components/admin/fotos/FilaDeLotes";
import { MontagemDoCaderno } from "@/components/admin/fotos/MontagemDoCaderno";
import { MontagemDoLote } from "@/components/admin/fotos/MontagemDoLote";
import { useToque } from "@/components/admin/fotos/toque";
import { IS_WIDE } from "@/constants/helpers";
import { valorDoLink } from "@/hooks/useLimparEndereco";
import { mandaFotoEquipeApi } from "@/services/mandaFotoApi";
import { useAuthStore } from "@/stores/auth";

const COR = "#a855f7";

export default function GestaoAuraFotosScreen() {
  const { isStaff } = useAuthStore();
  if (!isStaff) return null;
  return <Fotos />;
}

function Fotos() {
  const router = useRouter();
  const { toque } = useToque();
  const lote = valorDoLink(useLocalSearchParams<{ lote?: string }>().lote) || null;
  const [agora, setAgora] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setAgora(new Date()), 30_000); return () => clearInterval(t); }, []);
  const fila = useQuery({ queryKey: ["manda-foto-fila"], queryFn: mandaFotoEquipeApi.fila, refetchInterval: 60_000, refetchIntervalInBackground: false, retry: false });
  // Sem busca automática: cada leitura das fotos fica registrada.
  const aberto = useQuery({
    queryKey: ["manda-foto-montagem", lote], queryFn: () => mandaFotoEquipeApi.lote(lote!), enabled: !!lote,
    retry: false, staleTime: Infinity, gcTime: 0, refetchOnWindowFocus: false, refetchOnReconnect: false,
  });
  const abrir = (id: string | null) => router.replace((id ? "/gestao-aura-fotos?lote=" + id : "/gestao-aura-fotos") as any);
  const q = lote ? aberto : fila;
  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={[s.cnt, { maxWidth: lote ? 1500 : 1100 }]} keyboardShouldPersistTaps="handled">
      <View style={s.header}>
        <Pressable onPress={() => { if (lote) abrir(null); else router.push("/gestao-aura" as any); }} style={[s.backBtn, { minHeight: toque(32) }]} accessibilityRole="button" testID="fotos-voltar">
          <Icon name="chevron_left" size={16} color={Colors.violet3} />
          <Text style={s.backText}>{lote ? "Fotos das lojas" : "Central de Comando"}</Text>
        </Pressable>
        {lote ? null : (
          <View style={s.titleRow}>
            <View style={[s.titleIcon, { backgroundColor: COR + "22", borderColor: COR + "44" }]}><Icon name="image" size={18} color={COR} /></View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={s.title}>Fotos das lojas</Text>
              <Text style={s.subtitle}>Monte as peças e libere para a loja conferir</Text>
            </View>
          </View>
        )}
      </View>
      {q.isLoading ? <ListSkeleton rows={4} /> : q.isError ? (
        <View testID="fotos-erro" style={{ gap: 6 }}>
          <Text style={{ fontSize: 14, fontWeight: "700", color: Colors.ink }}>{(q.error as any)?.status === 404 ? "Este envio não existe mais." : "Não deu para carregar agora."}</Text>
          <Pressable onPress={() => { q.refetch(); }} accessibilityRole="button" style={{ minHeight: 44, justifyContent: "center" }}><Text style={s.backText}>Tentar de novo</Text></Pressable>
        </View>
      ) : lote && aberto.data?.lote.origem === "caderno" ? (
        <MontagemDoCaderno key={lote} dados={aberto.data} agora={agora} fotosNaFila={fila.data?.lotes.find((l) => l.id === lote)?.fotos ?? null} onFechar={() => { fila.refetch(); abrir(null); }} />
      ) : lote && aberto.data ? (
        <MontagemDoLote key={lote} dados={aberto.data} agora={agora} fotosNaFila={fila.data?.lotes.find((l) => l.id === lote)?.fotos ?? null} onFechar={() => { fila.refetch(); abrir(null); }} />
      ) : <FilaDeLotes lotes={fila.data?.lotes || []} agora={agora} onAbrir={abrir} />}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  cnt: { padding: IS_WIDE ? 32 : 20, paddingBottom: 48, alignSelf: "center", width: "100%" },
  header: { marginBottom: 18 },
  backBtn: { flexDirection: "row", alignItems: "center", gap: 4, marginBottom: 10, minHeight: 32, alignSelf: "flex-start" },
  backText: { fontSize: 13, color: Colors.violet3, fontWeight: "600" },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 14 },
  titleIcon: { width: 44, height: 44, borderRadius: 14, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 24, fontWeight: "800", color: Colors.ink, letterSpacing: -0.5 },
  subtitle: { fontSize: 13, color: Colors.ink3, marginTop: 2 },
});
