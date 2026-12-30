// O chamado da mudança no Painel de estreia (30/12/2026): a loja nova ainda não
// tem produto nem venda, e a importação pronta entra no lugar de "Mandar foto".
import { Text, View } from "react-native";
import { useRouter } from "expo-router";
import { BotaoCheio, CartaoLuz, D, IconeQuadrado } from "@/components/manda-foto/pecas";
import { C, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { ROTA_MUDANCA, TEXTOS_MUDANCA as T } from "@/utils/mudanca";
import { SETA_VAI } from "./pecas";

export function CartaoDaMudanca({ texto, estica }: { texto: string; estica: boolean }) {
  const router = useRouter();
  return (
    <CartaoLuz forte testID="estreia-mudanca">
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <IconeQuadrado d={D.nota} tom="acao" lado={44} raio={15} tam={20} />
        <Text accessibilityRole="header" style={tx(18, C.ink, "800", { lineHeight: 23, flex: 1, minWidth: 0 })}>{T.pronta}</Text>
      </View>
      <Text style={tx(15.5, C.ink, "400", { lineHeight: 22.5 })}>{texto.replace(T.pronta + ". ", "")}</Text>
      <BotaoCheio estica={estica} d={SETA_VAI} onPress={() => router.push(ROTA_MUDANCA as any)} testID="estreia-ver-mudanca">Conferir</BotaoCheio>
    </CartaoLuz>
  );
}
