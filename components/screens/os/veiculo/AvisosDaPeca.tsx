// ============================================================
// AURA. — Peça sem cadastro completo (29/12/2026, QA qa-me-07)
//
// Na ordem de serviço e no Caixa: diz qual peça deixa a nota fiscal pendente
// e abre o cadastro dela. É aviso, nunca trava a ordem nem a venda.
// ============================================================
import { View, Text, StyleSheet, Pressable } from "react-native";
import { router } from "expo-router";
import { Colors } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import { avisosDaOrdem, BOTAO_COMPLETAR_CADASTRO, type CaixaComAvisos } from "@/utils/veiculos";

export function AvisosDaPeca({ caixa, testID }: { caixa: CaixaComAvisos; testID: string }) {
  return (
    <>
      {avisosDaOrdem(caixa).map((a) => (
        <View key={(a.produtoId || "") + a.texto} style={st.aviso} testID={testID}>
          <Icon name="alert" size={13} color={Colors.amber} />
          <View style={{ flex: 1, gap: 6 }}>
            <Text style={st.texto}>{a.texto}</Text>
            {!!a.produtoId && (
              <Pressable onPress={() => router.push(("/estoque?editar=" + a.produtoId) as any)} style={st.btn} testID={testID + "-cadastro-" + a.produtoId}>
                <Text style={st.btnT}>{BOTAO_COMPLETAR_CADASTRO}</Text>
              </Pressable>
            )}
          </View>
        </View>
      ))}
    </>
  );
}

const st = StyleSheet.create({
  aviso: { flexDirection: "row", gap: 6, alignItems: "flex-start", backgroundColor: Colors.amber + "18", borderRadius: 10, borderWidth: 1, borderColor: Colors.amber + "55", padding: 10 },
  texto: { fontSize: 12, color: Colors.amber, lineHeight: 17, fontWeight: "600" },
  btn: { alignSelf: "flex-start", borderRadius: 999, borderWidth: 1, borderColor: Colors.amber, paddingHorizontal: 12, minHeight: 32, justifyContent: "center" },
  btnT: { fontSize: 12, color: Colors.amber, fontWeight: "700" },
});
