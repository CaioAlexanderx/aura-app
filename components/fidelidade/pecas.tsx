// Peças do cartão fidelidade: o presente, as marcas e o número com menos e mais.
import { useEffect, useState } from "react";
import { Text, TextInput, View } from "react-native";
import { BotaoRedondo } from "@/components/artes/pecas";
import { Traco } from "@/components/painel-vidro/pecas";
import { ICONE, cheia } from "@/components/painel-vidro/tons";
import { C, WEB, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { MAX_COMPRAS, MIN_COMPRAS, TEXTOS_DA_FIDELIDADE as T, comprasQueValem } from "@/utils/fidelidade";

export const PRESENTE = "M20 12v9H4v-9 M2 7h20v5H2z M12 21V7 M12 7H7.5a2.5 2.5 0 110-5C11 2 12 7 12 7z M12 7h4.5a2.5 2.5 0 100-5C13 2 12 7 12 7z";
const MENOS = "M5 12h14";
const MAIS = "M12 5v14 M5 12h14";

/** Acima disto as marcas viram um borrão: fica só a frase. */
export const MAX_MARCAS = 20;

/** Uma marca por compra, cheias primeiro. */
export function Marcas({ de, compras }: { de: number; compras: number }) {
  const lado = de <= 12 ? 34 : 24;
  return (
    <View testID="cartao-marcas" {...(WEB ? ({ "aria-hidden": true } as any) : null)} style={{ flexDirection: "row", flexWrap: "wrap", gap: lado > 30 ? 8 : 6 }}>
      {Array.from({ length: de }, (_, i) => {
        const feita = i < compras;
        return (
          <View key={i} testID={feita ? "marca-cheia" : "marca-vazia"}
            style={[{ width: lado, height: lado, borderRadius: lado / 2, alignItems: "center", justifyContent: "center" }, feita ? cheia("acao") : { borderWidth: 1.5, borderColor: C.line2, backgroundColor: C.d2 }]}>
            {feita ? <Traco d={ICONE.certo} tam={lado * 0.48} cor="#fff" traco={2.8} /> : null}
          </View>
        );
      })}
    </View>
  );
}

/** Menos, número, mais. O número também se digita: chegar a 30 não pede 24 toques. */
export function NumeroDeCompras({ valor, onMudar }: { valor: number; onMudar: (n: number) => void }) {
  const [texto, setTexto] = useState(String(valor));
  useEffect(() => { setTexto(String(valor)); }, [valor]);
  const digitar = (t: string) => {
    const limpo = t.replace(/\D/g, "").slice(0, 3);
    setTexto(limpo);
    const n = Number(limpo);
    if (n >= MIN_COMPRAS && n <= MAX_COMPRAS) onMudar(n);
  };
  const sair = () => { const n = texto ? comprasQueValem(Number(texto)) : valor; setTexto(String(n)); onMudar(n); };
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
      <View style={{ opacity: valor <= MIN_COMPRAS ? 0.45 : 1 }}><BotaoRedondo d={MENOS} rotulo={T.menos} testID="compras-menos" onPress={() => onMudar(comprasQueValem(valor - 1))} /></View>
      <TextInput value={texto} onChangeText={digitar} onBlur={sair} keyboardType="number-pad" selectTextOnFocus maxLength={3} accessibilityLabel={T.numero} testID="compras-numero"
        style={[tx(26, C.ink, "800", { lineHeight: 32, textAlign: "center", ...(WEB ? { fontVariant: ["tabular-nums"] } : {}) }), { width: 72, minHeight: 52, paddingHorizontal: 6, borderRadius: 14, borderWidth: 1, borderColor: C.fldb, backgroundColor: C.fld }]} />
      <View style={{ opacity: valor >= MAX_COMPRAS ? 0.45 : 1 }}><BotaoRedondo d={MAIS} rotulo={T.mais} testID="compras-mais" onPress={() => onMudar(comprasQueValem(valor + 1))} /></View>
    </View>
  );
}

export const Rotulo = ({ children }: { children: string }) => <Text style={tx(14, C.ink2, "600", { lineHeight: 20 })}>{children}</Text>;
