// ============================================================
// AURA. — Detalhe da venda: os vales-presente dela (22/12/2026)
//
// Vendidos (código, para quem e o saldo de hoje), usados (quanto pagou aqui)
// e devolvidos. Só leitura: a 2ª via do papel é o botão do rodapé.
// ============================================================
import { View, Text } from "react-native";
import { C, estiloMeta, superficie, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { fmtReais } from "@/utils/precoNoCartao";
import { NOME_DO_VALE, TEXTOS_DO_VALE, type ValePresente } from "@/utils/valePresente";
import {
  ROTULO_VALE_VENDIDO, TEXTOS_DO_VALE_DEPOIS, valesDevolvidos, valesUsados, valesVendidos, type ValesDeUmaVenda,
} from "@/utils/valePresentePapel";

function Linha({ rotulo, vale, valor, testID }: { rotulo: string; vale: ValePresente; valor: number; testID: string }) {
  return (
    <View testID={testID} style={[superficie("dry", 18) as any, { paddingVertical: 12, paddingHorizontal: 16, gap: 4 }]}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
        <Text style={estiloMeta(11)}>{rotulo}</Text>
        <Text style={tx(15, C.ink, "700")}>{fmtReais(valor)}</Text>
      </View>
      <Text style={tx(15, C.ink, "600")}>{vale.codigo + (vale.para_quem ? " · " + vale.para_quem : "")}</Text>
      <Text style={tx(12.5, C.ink3, "400", { lineHeight: 17 })}>{TEXTOS_DO_VALE.saldoEValidade(vale.saldo, vale.valido_ate)}</Text>
    </View>
  );
}

export function ValesDaVenda({ vales }: { vales: ValesDeUmaVenda }) {
  const vendidos = valesVendidos(vales);
  const usados = valesUsados(vales);
  const devolvidos = valesDevolvidos(vales);
  if (!vendidos.length && !usados.length && !devolvidos.length) return null;
  return (
    <View testID="venda-vales" style={{ gap: 8 }}>
      {vendidos.map((v) => <Linha key={"v" + v.codigo} testID={"venda-vale-" + v.codigo} rotulo={ROTULO_VALE_VENDIDO} vale={v} valor={v.valor_inicial} />)}
      {usados.map((v) => <Linha key={"u" + v.codigo} testID={"venda-vale-usado-" + v.codigo} rotulo={NOME_DO_VALE} vale={v} valor={v.usado} />)}
      {devolvidos.map((v) => <Linha key={"d" + v.codigo} testID={"venda-vale-devolvido-" + v.codigo} rotulo={TEXTOS_DO_VALE_DEPOIS.deVolta} vale={v} valor={v.devolvido} />)}
    </View>
  );
}
