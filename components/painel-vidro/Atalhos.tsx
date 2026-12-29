// Os atalhos do Painel: ladrilhos em grade no computador, faixa que rola de
// lado no celular. Quem decide quais aparecem é regras/atalhos.ts; aqui só se
// desenha a lista, para a personalização (entrega 3) reaproveitar.
import { Pressable, ScrollView, Text, View } from "react-native";
import { Meta } from "@/components/screens/configuracoes/casca/cfgUi";
import { C, SEM_MOVIMENTO_CFG, WEB, animaRise, superficie, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { Traco } from "./pecas";
import type { AtalhoDoPainel } from "./regras/atalhos";

function Ladrilho({ a, celular, onPress }: { a: AtalhoDoPainel; celular: boolean; onPress: () => void }) {
  const lado = celular ? 36 : 40;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={a.nome + ": " + a.abre} testID={"atalho-" + a.chave}
      style={({ hovered }: any) => [
        superficie("dry", 20),
        { minWidth: 0, minHeight: celular ? 108 : 122, padding: celular ? 12 : 16, gap: celular ? 8 : 10, alignItems: "flex-start" },
        celular ? { width: 138 } : null,
        WEB && !SEM_MOVIMENTO_CFG ? ({ transition: "transform .16s ease", transform: hovered ? "translateY(-2px)" : "none" } as any) : null,
      ]}>
      <View style={{ width: lado, height: lado, borderRadius: 13, backgroundColor: C.chip, alignItems: "center", justifyContent: "center" }}>
        <Traco d={a.icone} tam={celular ? 17 : 19} cor={C.chipt} />
      </View>
      <Text style={tx(celular ? 14 : 15, C.ink, "700", { lineHeight: celular ? 18 : 19 })}>{a.nome}</Text>
      <Text style={tx(celular ? 12 : 12.5, C.ink3, "400", { lineHeight: 16 })}>{a.abre}</Text>
    </Pressable>
  );
}

export function Atalhos({ lista, celular, onAbrir }: { lista: AtalhoDoPainel[]; celular: boolean; onAbrir: (a: AtalhoDoPainel) => void }) {
  if (lista.length === 0) return null;
  const itens = lista.map((a) => <Ladrilho key={a.chave} a={a} celular={celular} onPress={() => onAbrir(a)} />);
  return (
    <View testID="painel-atalhos" accessibilityLabel="Atalhos" {...(WEB ? ({ role: "region" } as any) : null)} style={[{ gap: celular ? 10 : 12 }, animaRise(0.05)]}>
      <Meta tamanho={celular ? 11 : 12}>Atalhos</Meta>
      {celular ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16, flexGrow: 0 }}
          contentContainerStyle={{ gap: 10, paddingHorizontal: 16 }} {...(WEB ? ({ dataSet: { cfgChips: "1" } } as any) : null)}>
          {itens}
        </ScrollView>
      ) : (
        <View style={WEB
          ? ({ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(240px, 100%), 1fr))", gap: 12 } as any)
          : { flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
          {itens}
        </View>
      )}
    </View>
  );
}
