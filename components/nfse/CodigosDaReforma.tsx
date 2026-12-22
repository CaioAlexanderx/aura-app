// ============================================================
// AURA. — Os três códigos da reforma (CST, cClassTrib e indicador de
// operação) em LEITURA, só para a equipe Aura (F2-1 entrega B, 22/12/2026).
//
// Condição 3 da Nina: a lojista não vê código fiscal novo. A trava fica em
// quem traz os códigos: o Aura Notas é tela só da equipe, e no cadastro do
// serviço o hook useCodigosDaEquipe só busca com isStaff (e o servidor
// responde 404 para quem não é da equipe). Sem códigos, nada aparece.
// Sem import do store de login: o Aura Notas é testado sem ele.
// ============================================================
import { View, Text, StyleSheet } from "react-native";
import { Colors } from "@/constants/colors";
import type { CodigosIbsCbs } from "@/services/auraNotasApi";

const ORIGEM: Record<string, string> = {
  servico: "do cadastro do serviço",
  padrao: "padrão",
  balcao: "balcão",
  anexo_viii: "Anexo VIII",
};

export function CodigosDaReforma({ codigos, titulo = "Reforma (equipe) · só leitura", testID = "codigos-reforma" }: {
  codigos: CodigosIbsCbs | null | undefined;
  titulo?: string;
  testID?: string;
}) {
  if (!codigos) return null;
  const o = codigos.origem || ({} as CodigosIbsCbs["origem"]);
  const linhas: Array<[string, string]> = [
    ["CST", `${codigos.CST} (${ORIGEM[o.CST] || o.CST || "-"})`],
    ["cClassTrib", `${codigos.cClassTrib}${codigos.nome_cclasstrib ? " · " + codigos.nome_cclasstrib : ""}`],
    ["cIndOp", `${codigos.cIndOp || "-"} (${ORIGEM[o.cIndOp] || o.cIndOp || "-"})`],
    ["cIndOp entregue fora", codigos.cIndOp_entregue_fora || "-"],
  ];
  return (
    <View style={s.box} testID={testID}>
      <Text style={s.tit}>{titulo}</Text>
      {linhas.map(([k, v]) => (
        <View key={k} style={s.linha} testID={`${testID}-${k.replace(/\s+/g, "-")}`}>
          <Text style={s.k}>{k}</Text>
          <Text style={s.v} selectable>{v}</Text>
        </View>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  box: { width: "100%", gap: 4, padding: 10, borderRadius: 10, borderWidth: 1, borderColor: Colors.border2, backgroundColor: Colors.bg3, marginTop: 10 },
  tit: { fontSize: 11, fontWeight: "800", color: Colors.ink3, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 2 },
  linha: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  k: { width: 140, fontSize: 12, color: Colors.ink3, fontWeight: "700" },
  v: { flex: 1, minWidth: 160, fontSize: 12, color: Colors.ink, fontFamily: "monospace" as any },
});

export default CodigosDaReforma;
