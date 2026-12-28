// ============================================================
// AURA. — Repor estoque: um produto no pedido (28/12/2026)
// ============================================================
import { memo } from "react";
import { Pressable, Text, View } from "react-native";
import type { ItemDoRepor } from "@/services/reporApi";
import { fmtQty } from "@/utils/matconUnits";
import { C, MONO, t } from "../chegou/modelos/visualModelos";
import { Campo, Traco } from "../chegou/modelos/pecas";
import { TR } from "./textosRepor";
import { aceitaVirgula, legendaDaCompra, lerQuantidade, nomeCompleto, quantidadePorExtenso, situacaoDoItem, variacaoDoItem } from "./reporRegras";

const passo: any = {
  width: 44, height: 44, borderRadius: 11, borderWidth: 1, borderColor: C.line2, backgroundColor: C.bg3, alignItems: "center", justifyContent: "center",
};

type Props = {
  item: ItemDoRepor;
  quantidade: number;
  /** null = só leitura (já pedido, ou quem não mexe no estoque). */
  aoMudar: ((item: ItemDoRepor, n: number) => void) | null;
  jaPedido?: boolean;
  /** Mais de um produto sem fornecedor: dá para marcar. */
  marcado?: boolean;
  aoMarcar?: ((productId: string) => void) | null;
};

export const LinhaDoRepor = memo(function LinhaDoRepor({ item, quantidade, aoMudar, jaPedido, marcado, aoMarcar }: Props) {
  const nome = nomeCompleto(item);
  const virgula = aceitaVirgula(item);
  const legenda = legendaDaCompra(item, quantidade);
  const pedida = item.quantidade_pedida == null ? null : Number(item.quantidade_pedida);
  const dizeres = (
    <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
      <Text style={t(14, C.ink, "600", { lineHeight: 19 })}>{item.nome}</Text>
      <Text style={t(12.5, C.ink2)}>{variacaoDoItem(item)}</Text>
      <Text style={t(12, item.estoque > 0 ? C.amberT : C.redT, "700")}>{situacaoDoItem(item)}</Text>
    </View>
  );
  return (
    <View
      testID={"repor-item-" + item.chave}
      style={{ flexDirection: "row", alignItems: "center", gap: 10, flexWrap: "wrap", paddingVertical: 10, paddingHorizontal: 14, borderTopWidth: 1, borderTopColor: C.cel } as any}
    >
      {aoMarcar ? (
        <Pressable
          onPress={() => aoMarcar(item.product_id)} accessibilityRole="checkbox" accessibilityLabel={TR.marcar(nome)}
          accessibilityState={{ checked: !!marcado }} {...({ "aria-checked": !!marcado } as any)} testID={"repor-marcar-" + item.chave}
          style={{ flexGrow: 1, flexShrink: 1, flexBasis: 140, minWidth: 0, minHeight: 44, flexDirection: "row", alignItems: "center", gap: 10 } as any}
        >
          <View style={{ width: 22, height: 22, borderRadius: 7, borderWidth: 1.5, borderColor: marcado ? C.violet : C.line2, backgroundColor: marcado ? C.violet : C.bg3, alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
            {marcado ? <Traco nome="check" tam={13} cor="#fff" grosso={3} /> : null}
          </View>
          {dizeres}
        </Pressable>
      ) : <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 140, minWidth: 0, flexDirection: "row" } as any}>{dizeres}</View>}
      {aoMudar ? (
        <View style={{ flexShrink: 0, marginLeft: "auto", alignItems: "flex-end", gap: 4 } as any}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <Pressable onPress={() => aoMudar(item, Math.max(0, quantidade - 1))} accessibilityRole="button" accessibilityLabel={TR.menosDe(nome)} style={passo}>
              <Text style={t(18, C.ink, "600")}>−</Text>
            </Pressable>
            <Campo
              rotulo={TR.quantidadeDe(nome)} testID={"repor-qtd-" + item.chave} numerico={!virgula}
              valor={fmtQty(quantidade)} limpar={(x) => (virgula ? x.replace(/[^\d.,]/g, "").slice(0, 8) : x.replace(/\D/g, "").slice(0, 5))}
              ao={(x) => aoMudar(item, lerQuantidade(x, virgula))}
              estilo={[{ width: quantidade >= 1000 || virgula ? 68 : 52, height: 44, borderRadius: 11, borderWidth: 1, borderColor: C.line2, backgroundColor: C.bg3, textAlign: "center", fontSize: 15 }, MONO]}
            />
            <Pressable onPress={() => aoMudar(item, quantidade + 1)} accessibilityRole="button" accessibilityLabel={TR.maisDe(nome)} style={passo}>
              <Text style={t(18, C.ink, "600")}>+</Text>
            </Pressable>
          </View>
          {legenda ? <Text testID={"repor-legenda-" + item.chave} style={t(12, C.ink2, "600")}>{legenda}</Text> : null}
        </View>
      ) : (
        <Text style={t(12.5, C.ink2, "700", { flexShrink: 0, marginLeft: "auto" })}>
          {jaPedido ? (pedida === null ? "" : TR.pedida(quantidadePorExtenso(item, pedida))) : TR.sugerida(quantidadePorExtenso(item, quantidade))}
        </Text>
      )}
    </View>
  );
});
