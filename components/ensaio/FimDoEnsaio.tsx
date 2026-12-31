// O fim do ensaio: o que teria acontecido, e o próximo passo de verdade.
import { Pressable, Text, View } from "react-native";
import { BotaoCheio } from "@/components/artes/pecas";
import { segundoNivel } from "@/components/painel-vidro/tons";
import { C, ESTILO_PONTO, WEB, estiloTitulo, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { fmtCurrency } from "@/components/screens/pdv/types";
import { PRECO_DO_EXEMPLO, type FormaDoEnsaio, type textosDoEnsaio } from "./regras";

const CAMERA = "M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h4l2-3h6l2 3h4a2 2 0 012 2z M12 17a4 4 0 100-8 4 4 0 000 8z";

export function FimDoEnsaio({ T, forma, largo, onCadastrar, onDeNovo }: {
  T: ReturnType<typeof textosDoEnsaio>;
  forma: FormaDoEnsaio;
  largo: boolean;
  /** Quem não pode cadastrar não vê o botão. */
  onCadastrar?: () => void;
  onDeNovo: () => void;
}) {
  return (
    <View testID="ensaio-fim" style={{ width: "100%", maxWidth: 560, alignSelf: "center", paddingTop: largo ? 32 : 12, gap: 18 }}>
      <View style={{ gap: 10 }}>
        <Text testID="ensaio-concluido" accessibilityRole="header" {...(WEB ? ({ "aria-level": 2 } as any) : null)} style={estiloTitulo(largo ? 52 : 38)}>
          {T.concluido}<Text style={ESTILO_PONTO}>.</Text>
        </Text>
        <Text style={tx(largo ? 18 : 16, C.ink2, "400", { lineHeight: 25 })}>{T.igual}</Text>
      </View>
      <View testID="ensaio-linha" style={[segundoNivel(20), { padding: 16, flexDirection: "row", alignItems: "center", gap: 12 }]}>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text style={tx(16, C.ink, "700")}>{T.item}</Text>
          <Text style={tx(13.5, C.ink2, "400")}>{T.linha(forma)}</Text>
        </View>
        <Text style={tx(18, C.ink, "800", WEB ? { whiteSpace: "nowrap", fontVariant: ["tabular-nums"] } : undefined)}>{fmtCurrency(PRECO_DO_EXEMPLO)}</Text>
      </View>
      <Text style={tx(14, C.ink2, "400", { lineHeight: 20 })}>{T.semNota}</Text>
      <View style={{ gap: 10 }}>
        {onCadastrar ? <BotaoCheio d={CAMERA} onPress={onCadastrar} testID="ensaio-cadastrar">{T.cadastrar}</BotaoCheio> : null}
        <Pressable onPress={onDeNovo} accessibilityRole="button" testID="ensaio-de-novo"
          style={{ minHeight: 50, borderRadius: 999, borderWidth: 1, borderColor: C.line2, backgroundColor: C.d1, alignItems: "center", justifyContent: "center", paddingHorizontal: 20 }}>
          <Text style={tx(15, C.ink, "600")}>{T.deNovo}</Text>
        </Pressable>
      </View>
    </View>
  );
}
