// ============================================================
// AURA. — Veículos: a lista (Mecânica e Autopeças, fase 1, 19/12/2026)
//
// Contrato mecanica-fase1-contrato.md. Busca "Buscar por placa, modelo ou
// cliente"; chips "Todos" · "Sem voltar há mais de 6 meses"; linhas com
// modelo e ano, placa, cliente, última visita e km. "+ Veículo" (só na
// garagem de um cliente) abre o formulário. Na visão "Todas as lojas", /me/veiculos com a coluna Loja.
// Celular: cartões.
//
// PRIVACIDADE: a lista não tem RENAVAM nem chassi (o servidor nem manda). A
// busca filtra a lista já carregada, então a placa digitada não vai para URL
// nenhuma; a ficha abre pelo id. `?customer_id=` (vindo da ficha do
// cliente) filtra a garagem de um cliente.
// ============================================================
import { useMemo, useState } from "react";
import { View, Text, StyleSheet, Pressable, TextInput, ScrollView, ActivityIndicator } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Colors } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import { useAuthStore } from "@/stores/auth";
import { useViewport } from "@/hooks/useViewport";
import { veiculosApi, type VeiculoDaLista } from "@/services/veiculosApi";
import { fmtData, fmtKm, nomeComAno, veiculoPassaNaBusca } from "@/utils/veiculos";
import { Placa } from "./Placa";
import { FormularioDoVeiculo } from "./FormularioDoVeiculo";

export const TEXTO_LISTA_VAZIA = "Nenhum veículo ainda. Cadastre pela ficha do cliente ou ao abrir uma ordem de serviço.";
export const LIMITE_DA_LISTA = 500;
const SEIS_MESES = 6;

export function ListaDeVeiculos() {
  const { company, consolidatedView } = useAuthStore();
  const params = useLocalSearchParams<{ customer_id?: string }>();
  const customerId = typeof params.customer_id === "string" && params.customer_id ? params.customer_id : undefined;
  const qc = useQueryClient();
  const { wide } = useViewport();
  const [busca, setBusca] = useState("");
  const [semVoltar, setSemVoltar] = useState(false);
  const [novo, setNovo] = useState(false);

  const filtros = { customer_id: customerId, sem_voltar_meses: semVoltar ? SEIS_MESES : undefined, limit: LIMITE_DA_LISTA };
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["veiculos", consolidatedView ? "me" : company?.id, customerId || null, semVoltar],
    queryFn: () => (consolidatedView ? veiculosApi.listarConsolidado(filtros) : veiculosApi.listar(company!.id, filtros)),
    enabled: consolidatedView || !!company?.id,
  });
  const todos: VeiculoDaLista[] = data?.veiculos || [];
  const lista = useMemo(() => todos.filter((v) => veiculoPassaNaBusca(v, busca)), [todos, busca]);
  const comLoja = consolidatedView;
  const dono = customerId ? todos[0]?.cliente : null;

  function abrir(v: VeiculoDaLista) {
    // "Todas as lojas": a ficha lê pela loja do cadastro (o id da loja, nunca a placa).
    router.push(("/veiculos/" + v.id + (consolidatedView ? "?loja=" + encodeURIComponent(v.company_id) : "")) as any);
  }

  return (
    <ScrollView style={st.screen} contentContainerStyle={st.content}>
      <View style={st.top}>
        <Text style={st.h}>Veículos</Text>
        <View style={{ flex: 1 }} />
        {/* Só na garagem de um cliente: o veículo sempre tem dono, e sem ele o
            servidor recusa depois de tudo preenchido. A lista vazia já
            aponta para a ficha do cliente. */}
        {!consolidatedView && !!customerId && (
          <Pressable onPress={() => setNovo(true)} style={st.go} testID="veiculos-novo">
            <Text style={st.goT}>+ Veículo</Text>
          </Pressable>
        )}
      </View>
      {!!dono && <Text style={st.sub}>Garagem de {dono}</Text>}

      <View style={st.busca}>
        <Icon name="search" size={15} color={Colors.ink3} />
        <TextInput
          style={st.buscaIn}
          value={busca}
          onChangeText={setBusca}
          placeholder="Buscar por placa, modelo ou cliente"
          placeholderTextColor={Colors.ink3}
          autoCapitalize="none"
          testID="veiculos-busca"
        />
      </View>
      <View style={st.chips}>
        <Pressable onPress={() => setSemVoltar(false)} style={[st.chip, !semVoltar && st.chipOn]} testID="veiculos-chip-todos">
          <Text style={[st.chipT, !semVoltar && st.chipTOn]}>Todos</Text>
        </Pressable>
        <Pressable onPress={() => setSemVoltar(true)} style={[st.chip, semVoltar && st.chipOn]} testID="veiculos-chip-sem-voltar">
          <Text style={[st.chipT, semVoltar && st.chipTOn]}>Sem voltar há mais de 6 meses</Text>
        </Pressable>
      </View>

      {isLoading ? (
        <ActivityIndicator color={Colors.violet3} style={{ marginTop: 24 }} />
      ) : isError ? (
        <Text style={st.vazio}>Não foi possível carregar os veículos agora. <Text style={st.link} onPress={() => refetch()}>Tentar de novo</Text></Text>
      ) : lista.length === 0 ? (
        <Text style={st.vazio} testID="veiculos-vazio">{todos.length === 0 && !semVoltar ? TEXTO_LISTA_VAZIA : "Nenhum veículo encontrado."}</Text>
      ) : wide ? (
        <View style={st.tabela} testID="veiculos-tabela">
          <View style={[st.linha, st.cab]}>
            <Text style={[st.c1, st.hd]}>Veículo</Text>
            <Text style={[st.c2, st.hd]}>Placa</Text>
            <Text style={[st.c3, st.hd]}>Cliente</Text>
            {comLoja && <Text style={[st.c3, st.hd]}>Loja</Text>}
            <Text style={[st.c4, st.hd]}>Última visita</Text>
            <Text style={[st.c4, st.hd, { textAlign: "right" }]}>Km</Text>
          </View>
          {lista.map((v) => (
            <Pressable key={v.id} onPress={() => abrir(v)} style={st.linha} testID={"veiculo-linha-" + v.id}>
              <Text style={[st.c1, st.nome]} numberOfLines={1}>{nomeComAno(v)}</Text>
              <View style={st.c2}><Placa placa={v.placa} /></View>
              <Text style={[st.c3, st.txt]} numberOfLines={1}>{v.cliente || ""}</Text>
              {comLoja && <Text style={[st.c3, st.txt]} numberOfLines={1}>{v.loja || ""}</Text>}
              <Text style={[st.c4, st.txt]}>{fmtData(v.ultima_visita) || "—"}</Text>
              <Text style={[st.c4, st.txt, { textAlign: "right" }]}>{v.km_atual != null ? fmtKm(v.km_atual) : "—"}</Text>
            </Pressable>
          ))}
        </View>
      ) : (
        <View style={{ gap: 10 }} testID="veiculos-cartoes">
          {lista.map((v) => (
            <Pressable key={v.id} onPress={() => abrir(v)} style={st.cartao} testID={"veiculo-cartao-" + v.id}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <Text style={[st.nome, { flex: 1 }]} numberOfLines={1}>{nomeComAno(v)}</Text>
                <Placa placa={v.placa} />
              </View>
              <Text style={st.txt} numberOfLines={1}>{[v.cliente, comLoja ? v.loja : null].filter(Boolean).join(" · ")}</Text>
              <Text style={st.meta}>
                {[v.ultima_visita ? "última visita " + fmtData(v.ultima_visita) : null, v.km_atual != null ? fmtKm(v.km_atual) + " km" : null].filter(Boolean).join(" · ") || " "}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
      {todos.length >= LIMITE_DA_LISTA && (
        <Text style={st.meta}>Mostrando os {LIMITE_DA_LISTA} veículos mais recentes.</Text>
      )}

      {!consolidatedView && !!company?.id && !!customerId && (
        <FormularioDoVeiculo
          visible={novo}
          companyId={company.id}
          customerId={customerId}
          onClose={() => setNovo(false)}
          onSaved={(ficha) => {
            setNovo(false);
            qc.invalidateQueries({ queryKey: ["veiculos"] });
            router.push(("/veiculos/" + ficha.veiculo.id) as any);
          }}
        />
      )}
    </ScrollView>
  );
}

const st = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.bg },
  content: { padding: 24, paddingBottom: 56, gap: 14, maxWidth: 1180, width: "100%", alignSelf: "center" },
  top: { flexDirection: "row", alignItems: "center", gap: 14 },
  h: { fontSize: 30, fontWeight: "800", color: Colors.ink, letterSpacing: -1 },
  sub: { fontSize: 13, color: Colors.ink2, marginTop: -6 },
  go: { backgroundColor: Colors.violet, borderRadius: 999, paddingHorizontal: 20, height: 44, justifyContent: "center" },
  goT: { color: "#fff", fontWeight: "700", fontSize: 15 },
  busca: { flexDirection: "row", alignItems: "center", gap: 10, height: 46, borderRadius: 999, borderWidth: 1, borderColor: Colors.border2, paddingHorizontal: 18 },
  buscaIn: { flex: 1, fontSize: 14, color: Colors.ink, paddingVertical: 10 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: Colors.border2 },
  chipOn: { backgroundColor: Colors.violet, borderColor: Colors.violet },
  chipT: { fontSize: 13, color: Colors.ink2, fontWeight: "700" },
  chipTOn: { color: "#fff" },
  tabela: { borderRadius: 18, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.bg3, paddingHorizontal: 14, paddingVertical: 4 },
  linha: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 52, borderTopWidth: 1, borderTopColor: Colors.border },
  cab: { borderTopWidth: 0, minHeight: 40 },
  hd: { color: Colors.ink3, fontSize: 11.5, fontWeight: "700", letterSpacing: 0.8, textTransform: "uppercase" },
  c1: { flex: 2.2 }, c2: { flex: 1.1 }, c3: { flex: 1.6 }, c4: { flex: 1 },
  nome: { fontSize: 14.5, fontWeight: "800", color: Colors.ink },
  txt: { fontSize: 13.5, color: Colors.ink2 },
  meta: { fontSize: 12, color: Colors.ink3 },
  cartao: { borderRadius: 16, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.bg3, padding: 14, gap: 6 },
  vazio: { fontSize: 13.5, color: Colors.ink3, marginTop: 16, lineHeight: 20 },
  link: { color: Colors.violet3, fontWeight: "700" },
});
