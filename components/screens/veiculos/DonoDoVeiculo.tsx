// ============================================================
// AURA. — De quem é o carro (29/12/2026, QA qa-me-09)
//
// "+ Veículo" aberto pela lista, sem cliente escolhido: o veículo sempre tem
// dono, então o formulário pergunta aqui. Pela garagem de um cliente ou pela
// ordem de serviço o dono já vem, e isto não aparece.
// ============================================================
import { useMemo, useState } from "react";
import { View, Text, StyleSheet, Pressable, TextInput } from "react-native";
import { Colors } from "@/constants/colors";
import { useCustomers } from "@/hooks/useCustomers";

export type Dono = { id: string; nome: string };

export function DonoDoVeiculo({ dono, onDono, erro }: { dono: Dono | null; onDono: (d: Dono | null) => void; erro?: string | null }) {
  const { customers } = useCustomers();
  const [busca, setBusca] = useState("");
  const achados = useMemo(() => {
    const q = busca.trim().toLowerCase();
    if (q.length < 2) return [];
    return customers.filter((c) => (c.name || "").toLowerCase().includes(q) || (c.phone || "").includes(q)).slice(0, 6);
  }, [customers, busca]);

  return (
    <View testID="veiculo-dono">
      <Text style={st.lbl}>De quem é o carro? *</Text>
      {dono ? (
        <View style={st.escolhido}>
          <Text style={st.nome}>{dono.nome}</Text>
          <Pressable onPress={() => onDono(null)} testID="veiculo-trocar-dono"><Text style={st.link}>trocar</Text></Pressable>
        </View>
      ) : (
        <>
          <TextInput
            style={[st.input, !!erro && { borderColor: Colors.red }]}
            value={busca}
            onChangeText={setBusca}
            placeholder="Nome ou telefone do cliente"
            placeholderTextColor={Colors.ink3}
            testID="veiculo-busca-dono"
          />
          {achados.map((c) => (
            <Pressable key={c.id} onPress={() => { onDono({ id: c.id, nome: c.name }); setBusca(""); }} style={st.linha} testID={"veiculo-dono-" + c.id}>
              <Text style={st.nome}>{c.name}</Text>
              {!!c.phone && <Text style={st.meta}>{c.phone}</Text>}
            </Pressable>
          ))}
          {busca.trim().length >= 2 && achados.length === 0 && (
            <Text style={st.meta}>Nenhum cliente encontrado. Cadastre primeiro na aba Clientes.</Text>
          )}
        </>
      )}
      {!!erro && <Text style={st.erro} testID="veiculo-dono-erro">{erro}</Text>}
    </View>
  );
}

const st = StyleSheet.create({
  lbl: { fontSize: 12, fontWeight: "600", color: Colors.ink2, marginBottom: 6 },
  input: { backgroundColor: Colors.bg2, borderWidth: 1, borderColor: Colors.border2, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, color: Colors.ink },
  escolhido: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: Colors.bg2, borderRadius: 10, borderWidth: 1, borderColor: Colors.border2, paddingHorizontal: 12, paddingVertical: 10 },
  linha: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: Colors.border },
  nome: { flex: 1, fontSize: 14, color: Colors.ink, fontWeight: "700" },
  meta: { fontSize: 12, color: Colors.ink3, marginTop: 4 },
  link: { fontSize: 12, color: Colors.violet3, fontWeight: "600" },
  erro: { fontSize: 12, color: Colors.red, marginTop: 4, lineHeight: 16 },
});
