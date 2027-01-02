// Caixa novo no celular: o pé da tela, com o total e o Receber. Os dois sobem a venda.
import { useRef } from "react";
import { Pressable, Text, View } from "react-native";
import { C, WEB, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { SECAO } from "@/components/painel-vidro/tons";
import { TEXTOS_DO_CAIXA_NOVO as T } from "@/utils/caixaNovo";
import { contarProdutosDoCarrinho } from "@/utils/contarProdutosDoCarrinho";
import { fmtCurrency } from "../types";
import type { PropsDoCarrinho } from "../CartPanel";
import { useTotalQueConta } from "./movimento";
import { BotaoCheio } from "./pecas";
import { peca } from "./visual";

export function Resumo({ cart, tem, onVer, onReceber }: { cart: PropsDoCarrinho; tem: boolean; onVer: () => void; onReceber: () => void }) {
  const ref = useRef<any>(null);
  const total = fmtCurrency(cart.total);
  useTotalQueConta(ref, cart.total, fmtCurrency);
  const n = contarProdutosDoCarrinho(cart.items);
  const resto = !tem ? T.vazia : (cart.items.length ? T.itens(n) + " · " : "") + T.verAVenda;
  return (
    <View testID="caixa-novo-resumo" style={{
      flexShrink: 0, flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, paddingHorizontal: 14, zIndex: 40, backgroundColor: SECAO.cartaoChapado, borderTopWidth: 1, borderTopColor: SECAO.cartaoLinha,
    }}>
      <Pressable onPress={onVer} disabled={!tem} testID="caixa-novo-ver-venda" accessibilityRole="button" accessibilityLabel={total + ", " + resto.replace(" · ", ", ")} {...peca("pouso")}
        style={{ flex: 1, minWidth: 0, minHeight: 52, paddingLeft: 6, justifyContent: "center" }}>
        <Text ref={ref} aria-hidden numberOfLines={1} style={tx(total.length > 11 ? 21 : 26, tem ? C.ink : C.ink3, "800", { letterSpacing: -1, lineHeight: 30, ...(WEB ? { fontVariant: ["tabular-nums"], whiteSpace: "nowrap" } : null) })}>{total}</Text>
        <Text aria-hidden numberOfLines={1} style={tx(12.5, C.ink3, "400", { lineHeight: 17 })}>{resto}</Text>
      </Pressable>
      <View style={{ width: 150, flexDirection: "row", flexShrink: 0 }}><BotaoCheio testID="caixa-novo-receber" texto={T.receber} acao="finalizar" onPress={onReceber} desligado={!tem} estreito /></View>
    </View>
  );
}

export default Resumo;
