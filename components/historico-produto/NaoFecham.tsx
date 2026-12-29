// Estoque › Alertas, grupo "Estoque que não fecha" (mockup, encaixe 2). Cada
// linha abre o histórico daquele produto. Sem nenhum, o grupo não existe.
import { StyleSheet, Text, View } from "react-native";
import { Colors } from "@/constants/colors";
import type { NaoFecham } from "@/services/historicoProdutoApi";
import { LinkDoHistorico } from "./Encaixes";
import { seloDaConta } from "./regras/conta";
import { comoFoi, contaProdutos, rotaDeQuemNaoFecha } from "./regras/naoFecham";

export function EstoqueQueNaoFecha({ dados, lojaAberta }: { dados: NaoFecham | null; /** Em "Todas as lojas", null: cada linha diz a loja. */ lojaAberta: string | null }) {
  if (!dados || !dados.itens.length) return null;
  return (
    <View style={s.cartao} testID="alertas-nao-fecham">
      <View style={s.topo}>
        <Text style={s.titulo} accessibilityRole="header">Estoque que não fecha</Text>
        <Text style={s.mini}>{contaProdutos(dados.total)}</Text>
      </View>
      {dados.itens.map((i, n) => {
        const selo = seloDaConta(i.diferenca).texto;
        const sub = [comoFoi(i.ultima), lojaAberta ? null : i.nomeDaLoja].filter(Boolean).join(" · ");
        return (
          <LinkDoHistorico key={i.loja + "-" + i.produto} href={rotaDeQuemNaoFecha(i, lojaAberta)} testID={"alertas-nao-fecha-" + i.produto}
            label={i.nome + ". " + selo + (sub ? ". " + sub : "") + ". Abrir o histórico"} css={{ display: "flex", width: "100%" }}
            estilo={[s.linha, n === dados.itens.length - 1 ? s.ultima : null]}>
            <View style={s.meio}>
              <Text style={s.nome} numberOfLines={1}>{i.nome}</Text>
              {sub ? <Text style={s.mini}>{sub}</Text> : null}
            </View>
            <Text style={s.selo}>{selo}</Text>
          </LinkDoHistorico>
        );
      })}
      {dados.total > dados.itens.length ? <Text style={[s.mini, { paddingTop: 8 }]}>{"Aqui estão os " + dados.itens.length + " mais recentes."}</Text> : null}
    </View>
  );
}

const s = StyleSheet.create({
  cartao: { backgroundColor: Colors.bg3, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: Colors.border, marginBottom: 16 },
  topo: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: 6 },
  titulo: { fontSize: 15, fontWeight: "800", color: Colors.ink },
  mini: { fontSize: 12.5, lineHeight: 17, color: Colors.ink3 },
  linha: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10, minHeight: 52, paddingHorizontal: 4, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: Colors.border },
  ultima: { borderBottomWidth: 0 },
  meio: { flex: 1, minWidth: 0 },
  nome: { fontSize: 14, fontWeight: "700", color: Colors.ink },
  selo: {
    flexShrink: 0, fontSize: 12, fontWeight: "700", color: Colors.amber, paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999, overflow: "hidden",
    borderWidth: 1, borderColor: "rgba(251,191,36,0.35)", backgroundColor: Colors.amberD,
  },
});
