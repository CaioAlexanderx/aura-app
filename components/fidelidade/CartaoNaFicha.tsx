// O cartão fidelidade na ficha aberta: a mesma linha do Caixa e a última entrega.
// O cartão é da loja aberta, mesmo com o cadastro feito em outra do mesmo grupo.
import { StyleSheet, Text, View } from "react-native";
import { Colors } from "@/constants/colors";
import { Traco } from "@/components/painel-vidro/pecas";
import { primeiroNome } from "@/components/reservas/textos";
import { useCartaoDoCliente, useFidelidadeNaLoja } from "@/hooks/useFidelidade";
import { useVisibleModules } from "@/hooks/useVisibleModules";
import { TEXTOS_DA_FIDELIDADE as T, diaDaEntrega, fraseDoCartao } from "@/utils/fidelidade";
import { PRESENTE } from "./pecas";

export function CartaoNaFicha({ cliente, nome }: { cliente: string; nome: string }) {
  const { loja } = useFidelidadeNaLoja();
  const modulos = useVisibleModules();
  // O servidor responde a quem tem Vendas ou o Caixa.
  if (!loja || !(modulos.has("vendas") || modulos.has("pdv"))) return null;
  return <Linha loja={loja} cliente={cliente} nome={nome} />;
}

function Linha({ loja, cliente, nome }: { loja: string; cliente: string; nome: string }) {
  const dados = useCartaoDoCliente(loja, cliente);
  if (!dados) return null;
  const u = dados.ultima_entrega;
  return (
    <View style={s.caixa} testID={`cliente-cartao-${cliente}`}>
      <View style={{ marginTop: 2 }}><Traco d={PRESENTE} tam={14} cor={Colors.violet3} /></View>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text style={s.txt}>{fraseDoCartao(primeiroNome(nome), dados.cartao)}{dados.cartao.completou && dados.premio ? ` ${dados.premio}` : ""}</Text>
        {u ? <Text style={s.sub} testID={`cliente-ultima-entrega-${cliente}`}>{T.ultima(u.premio, diaDaEntrega(u.entregue_em))}</Text> : null}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  caixa: { flexDirection: "row", alignItems: "flex-start", gap: 8, marginTop: 10 },
  txt: { fontSize: 13, color: Colors.ink, fontWeight: "600", lineHeight: 18 },
  sub: { fontSize: 12, color: Colors.ink3, lineHeight: 17 },
});
