// O carrinho do ensaio: as medidas e as cores do carrinho do Caixa
// (CartPanel), só com o que o ensaio usa. Recebe tudo por props.
import { Pressable, ScrollView, Text, View } from "react-native";
import { Icon } from "@/components/Icon";
import { Colors, Glass, IS_DARK_MODE } from "@/constants/colors";
import { MONO, WEB, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { accentForProduct, fmtCurrency, fmtInt, productLetter, webOnly } from "@/components/screens/pdv/types";
import { BotaoDoCaixa } from "./BotaoDoCaixa";
import { FORMAS, PRECO_DO_EXEMPLO, nomeDaForma, type FormaDoEnsaio, type textosDoEnsaio } from "./regras";

const CLARO = "#ffffff";
/** Sobre o bloco violeta. */
const CLARO_2 = "rgba(255,255,255,.86)";
const ENTRE = { flexDirection: "row" as const, justifyContent: "space-between" as const };
const valor = (tamanho: number, cor: string): any => tx(tamanho, cor, "700", { fontFamily: MONO });

export function CarrinhoDoEnsaio({ T, idDaPeca, naVenda, forma, onForma, onFinalizar, cheio }: {
  T: ReturnType<typeof textosDoEnsaio>;
  idDaPeca: string;
  naVenda: boolean;
  forma: FormaDoEnsaio | null;
  onForma: (f: FormaDoEnsaio) => void;
  onFinalizar: () => void;
  /** Computador: ocupa a altura e só o miolo rola. */
  cheio: boolean;
}) {
  const total = naVenda ? PRECO_DO_EXEMPLO : 0;
  const cor = accentForProduct(idDaPeca);
  const miolo = (
    <>
      {naVenda ? (
        <View testID="ensaio-item" style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 8 }}>
          <View style={[{ width: 32, height: 32, borderRadius: 8, flexShrink: 0, alignItems: "center", justifyContent: "center", backgroundColor: cor }]}>
            <Text style={tx(12, "#12102a", "800")}>{productLetter(T.item)}</Text>
          </View>
          <Text style={tx(14, Colors.ink, "600", { flex: 1, minWidth: 0 })}>{T.item}</Text>
          <Text style={valor(14, Colors.violet3)}>{fmtCurrency(PRECO_DO_EXEMPLO)}</Text>
        </View>
      ) : (
        <View testID="ensaio-vazio" style={{ alignItems: "center", paddingVertical: 28, paddingHorizontal: 20, gap: 4 }}>
          <Text style={tx(14, Colors.ink2, "700")}>{T.vazio}</Text>
          <Text style={tx(13, Colors.ink2, "400", { textAlign: "center" })}>{T.vazioApoio}</Text>
        </View>
      )}
      {cheio ? <View style={{ flex: 1, minHeight: 14 }} /> : null}
      {naVenda ? (
        <View style={{ marginTop: 8, paddingTop: 12, borderTopWidth: 1, borderTopColor: Glass.lineSoft }}>
          <View accessibilityRole="radiogroup" testID="ensaio-formas" style={{ flexDirection: "row", gap: 6, marginBottom: 10 }}>
            {FORMAS.map((f) => {
              const ativa = forma === f.chave;
              const tinta = ativa ? (IS_DARK_MODE ? "#fff" : Colors.ink) : Colors.ink2;
              return (
                <Pressable key={f.chave} onPress={() => onForma(f.chave)} accessibilityRole="radio" accessibilityState={{ checked: ativa }} aria-checked={ativa} testID={"ensaio-" + f.chave}
                  style={[{ flex: 1, minWidth: 0, minHeight: 56, alignItems: "center", justifyContent: "center", gap: 4, paddingVertical: 9, borderRadius: 9, borderWidth: 1, borderColor: ativa ? "rgba(124,58,237,.5)" : Glass.lineBorderCard, backgroundColor: ativa ? "rgba(124,58,237,.22)" : Glass.lineFaint },
                    webOnly({ cursor: "pointer", boxShadow: ativa ? "0 4px 12px rgba(124,58,237,.3)" : "none" })]}>
                  <Icon name={f.icone as any} size={16} color={ativa ? (IS_DARK_MODE ? "#fff" : Colors.violet) : Colors.ink2} />
                  <Text style={tx(12, tinta, "600")}>{f.nome}</Text>
                </Pressable>
              );
            })}
          </View>
          <View style={[ENTRE, { paddingVertical: 4 }]}>
            <Text style={tx(13, Colors.ink2, "500")}>Subtotal</Text>
            <Text style={valor(13, Colors.ink)}>{fmtCurrency(total)}</Text>
          </View>
          <View style={[ENTRE, { paddingTop: 10, marginTop: 6, borderTopWidth: 1, borderTopColor: Glass.lineSoft }]}>
            <Text style={tx(14, Colors.ink, "700")}>Total</Text>
            <Text style={valor(16, Colors.violet3)}>{fmtCurrency(total)}</Text>
          </View>
        </View>
      ) : null}
    </>
  );
  const [reais, centavos] = [Math.floor(total), Math.round((total % 1) * 100)];
  return (
    <View testID="ensaio-carrinho" style={[{ overflow: "hidden" }, cheio ? { flex: 1 } : { borderRadius: 16 }, WEB
      ? ({ backgroundColor: Glass.cardMid, backdropFilter: "blur(20px) saturate(150%)", WebkitBackdropFilter: "blur(20px) saturate(150%)", ...(cheio ? { borderLeft: "1px solid " + Glass.lineBorderCard } : { border: "1px solid " + Glass.lineBorderCard }) } as any)
      : { backgroundColor: Colors.bg2 }]}>
      <View style={[{ flexShrink: 0, paddingVertical: 18, paddingHorizontal: 20, backgroundColor: Colors.violet }, webOnly({ backgroundColor: "transparent", backgroundImage: Glass.cartHeadGrad })]}>
        <Text style={tx(12, CLARO_2, "700", { letterSpacing: 1, textTransform: "uppercase" })}>Total da venda</Text>
        <View testID="ensaio-total" style={{ flexDirection: "row", alignItems: "baseline", marginTop: 8, marginBottom: 6 }}>
          <Text style={tx(20, CLARO_2, "400", { marginRight: 6 })}>R$ </Text>
          <Text style={tx(40, CLARO, "700", { letterSpacing: -1, lineHeight: 42 })}>{fmtInt(reais)}</Text>
          <Text style={tx(20, CLARO_2, "500")}>,{String(centavos).padStart(2, "0")}</Text>
        </View>
        <View style={[ENTRE, { paddingTop: 12, marginTop: 4, borderTopWidth: 1, borderTopColor: "rgba(255,255,255,.22)" }]}>
          {[["Produtos", naVenda ? "1" : "0"], ["Pagamento", forma ? nomeDaForma(forma) : "—"]].map(([k, v]) => (
            <View key={k}>
              <Text style={tx(12, CLARO_2, "600")}>{k}</Text>
              <Text style={valor(13, CLARO)}>{v}</Text>
            </View>
          ))}
        </View>
      </View>
      {cheio
        ? <ScrollView style={{ flex: 1, minHeight: 0 }} contentContainerStyle={{ flexGrow: 1, paddingVertical: 14, paddingHorizontal: 16 }}>{miolo}</ScrollView>
        : <View style={{ paddingVertical: 14, paddingHorizontal: 16 }}>{miolo}</View>}
      <View style={[{ flexShrink: 0, padding: 12, paddingHorizontal: 16, paddingBottom: 16 }, cheio ? { borderTopWidth: 1, borderTopColor: Glass.lineSoft } : null]}>
        <BotaoDoCaixa onPress={onFinalizar} desligado={!naVenda || !forma} testID="ensaio-finalizar">{T.finalizar}</BotaoDoCaixa>
      </View>
    </View>
  );
}
