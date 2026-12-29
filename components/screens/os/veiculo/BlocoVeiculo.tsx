// ============================================================
// AURA. — Nova OS: o bloco "Veículo" (Mecânica e Autopeças, fase 1, 19/12/2026)
//
// Depois do cliente: os carros da garagem dele em chips + "+ Veículo";
// "Km na entrada" (vem com o km atual do carro) e "O que o cliente contou".
// Sem RENAVAM e chassi aqui.
// ============================================================
import { useEffect, useState, type Ref } from "react";
import { View, Text, StyleSheet, Pressable, TextInput, ActivityIndicator } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Colors } from "@/constants/colors";
import { veiculosApi, type VeiculoDaLista } from "@/services/veiculosApi";
import { chipDaGaragem, fmtKm } from "@/utils/veiculos";
import { FormularioDoVeiculo } from "@/components/screens/veiculos/FormularioDoVeiculo";

type Props = {
  companyId: string;
  customerId: string | null;
  veiculo: VeiculoDaLista | null;
  onVeiculo: (v: VeiculoDaLista | null) => void;
  km: string;
  onKm: (v: string) => void;
  contou: string;
  onContou: (v: string) => void;
  /** qa-me-03: o erro no próprio campo, e as refs para a tela rolar até ele. */
  erros?: { veiculo?: string; contou?: string };
  refVeiculo?: Ref<View>;
  refContou?: Ref<View>;
};

export function BlocoVeiculo({ companyId, customerId, veiculo, onVeiculo, km, onKm, contou, onContou, erros, refVeiculo, refContou }: Props) {
  const qc = useQueryClient();
  const [novo, setNovo] = useState(false);
  const { data, isLoading } = useQuery({
    queryKey: ["veiculos", companyId, customerId, "garagem"],
    queryFn: () => veiculosApi.listar(companyId, { customer_id: customerId!, limit: 20 }),
    enabled: !!companyId && !!customerId,
    staleTime: 30_000,
  });
  const garagem: VeiculoDaLista[] = data?.veiculos || [];

  // Garagem com um carro só: já vem escolhido.
  useEffect(() => {
    if (!veiculo && garagem.length === 1) escolher(garagem[0]);
  }, [garagem.length]); // eslint-disable-line react-hooks/exhaustive-deps

  function escolher(v: VeiculoDaLista) {
    onVeiculo(v);
    onKm(v.km_atual != null ? String(v.km_atual) : "");
  }

  return (
    <View testID="bloco-veiculo">
      <View ref={refVeiculo}>
      {!customerId ? (
        <Text style={st.hint}>Escolha o cliente para ver os carros dele.</Text>
      ) : isLoading ? (
        <ActivityIndicator color={Colors.violet3} size="small" />
      ) : (
        <View style={st.chips}>
          {garagem.map((v) => (
            <Pressable key={v.id} onPress={() => escolher(v)} style={[st.chip, veiculo?.id === v.id && st.chipOn]} testID={"garagem-chip-" + v.id}>
              <Text style={[st.chipT, veiculo?.id === v.id && st.chipTOn]}>{chipDaGaragem(v)}</Text>
            </Pressable>
          ))}
          <Pressable onPress={() => setNovo(true)} style={[st.chip, st.chipNovo]} testID="bloco-veiculo-novo">
            <Text style={[st.chipT, { color: Colors.violet3 }]}>+ Veículo</Text>
          </Pressable>
        </View>
      )}
      {!!erros?.veiculo && <Text style={st.erro} testID="os-erro-veiculo">{erros.veiculo}</Text>}
      </View>

      <View style={[st.row, { marginTop: 12 }]}>
        <View style={{ flex: 1, maxWidth: 220 }}>
          <Text style={st.lbl}>Km na entrada</Text>
          <TextInput
            style={st.input}
            value={km}
            onChangeText={(v) => onKm(v.replace(/\D/g, "").slice(0, 7))}
            keyboardType="numeric"
            placeholder={veiculo?.km_atual != null ? fmtKm(veiculo.km_atual) : "0"}
            placeholderTextColor={Colors.ink3}
            testID="os-km-entrada"
          />
        </View>
      </View>
      <View style={{ marginTop: 12 }} ref={refContou}>
        <Text style={st.lbl}>O que o cliente contou *</Text>
        <TextInput
          style={[st.input, !!erros?.contou && st.inputErro, { minHeight: 72, textAlignVertical: "top" }]}
          value={contou}
          onChangeText={onContou}
          placeholder="Nas palavras do cliente (ex.: freio fazendo barulho e pedal baixo)"
          placeholderTextColor={Colors.ink3}
          multiline
          testID="os-contou"
        />
        {!!erros?.contou && <Text style={st.erro} testID="os-erro-contou">{erros.contou}</Text>}
      </View>

      {!!customerId && (
        <FormularioDoVeiculo
          visible={novo}
          companyId={companyId}
          customerId={customerId}
          onClose={() => setNovo(false)}
          onSaved={(ficha) => {
            setNovo(false);
            qc.invalidateQueries({ queryKey: ["veiculos"] });
            if (ficha.veiculo.customer_id === customerId) escolher(ficha.veiculo);
          }}
        />
      )}
    </View>
  );
}

const st = StyleSheet.create({
  row: { flexDirection: "row", gap: 12 },
  lbl: { fontSize: 12, fontWeight: "600", color: Colors.ink2, marginBottom: 7 },
  input: { backgroundColor: Colors.bg2, borderWidth: 1, borderColor: Colors.border2, borderRadius: 10, paddingHorizontal: 13, paddingVertical: 11, fontSize: 14, color: Colors.ink },
  inputErro: { borderColor: Colors.red },
  erro: { fontSize: 12, color: Colors.red, marginTop: 6, lineHeight: 16 },
  hint: { fontSize: 12, color: Colors.ink3 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: Colors.border2, backgroundColor: Colors.bg2 },
  chipOn: { backgroundColor: Colors.violet, borderColor: Colors.violet },
  chipNovo: { borderStyle: "dashed", borderColor: Colors.violet3 },
  chipT: { fontSize: 13, color: Colors.ink2, fontWeight: "600" },
  chipTOn: { color: "#fff" },
});
