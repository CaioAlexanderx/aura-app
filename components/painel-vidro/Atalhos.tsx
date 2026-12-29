// Os atalhos do Painel: ladrilhos em grade no computador, faixa que rola de
// lado no celular. Quem decide quais aparecem é regras/atalhos.ts; aqui só se
// desenha a lista, para a personalização (entrega 3) reaproveitar.
import { Pressable, ScrollView, Text, View } from "react-native";
import { Meta } from "@/components/screens/configuracoes/casca/cfgUi";
import { C, WEB, animaRise, superficie, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { marca } from "./movimento";
import { IconeNoTom, Selo, Traco } from "./pecas";
import type { AtalhoDoPainel } from "./regras/atalhos";
import { ICONE } from "./tons";

function Ladrilho({ a, selo, celular, onPress }: { a: AtalhoDoPainel; selo?: string | null; celular: boolean; onPress: () => void }) {
  const lado = celular ? 36 : 40;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={a.nome + ": " + a.abre + (selo ? " " + selo + "." : "")} testID={"atalho-" + a.chave} {...marca("atalho")}
      style={[
        superficie("dry", 20),
        { minWidth: 0, minHeight: celular ? 108 : 122, padding: celular ? 12 : 16, gap: celular ? 8 : 10, alignItems: "flex-start" },
        // O selo pede mais largura; sem ele, o ladrilho do celular segue no tamanho de sempre.
        celular ? { width: selo ? 168 : 138 } : null,
      ]}>
      <View style={{ flexDirection: "row", width: "100%", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <IconeNoTom d={a.icone} tom={a.tom || "acao"} lado={lado} raio={13} tam={celular ? 17 : 19} marca={marca("atalho-icone")} />
        {selo ? <Selo tom="atenc" peq testID={"atalho-selo-" + a.chave} style={{ alignSelf: "center" }}>{selo}</Selo> : (
          <View {...marca("atalho-vai")}><Traco d={ICONE.sai} tam={16} cor={C.ink3} /></View>
        )}
      </View>
      <Text style={tx(celular ? 14 : 15, C.ink, "700", { lineHeight: celular ? 18 : 19 })}>{a.nome}</Text>
      <Text style={tx(celular ? 12 : 12.5, C.ink3, "400", { lineHeight: 16 })}>{a.abre}</Text>
    </Pressable>
  );
}

export function Atalhos({ lista, selos, celular, onAbrir }: {
  lista: AtalhoDoPainel[];
  /** O que pede atenção em cada um, pela chave: { receber: "3 vencem hoje" }. */
  selos?: Record<string, string | null>;
  celular: boolean;
  onAbrir: (a: AtalhoDoPainel) => void;
}) {
  if (lista.length === 0) return null;
  const itens = lista.map((a) => <Ladrilho key={a.chave} a={a} selo={selos?.[a.chave]} celular={celular} onPress={() => onAbrir(a)} />);
  return (
    <View testID="painel-atalhos" accessibilityLabel="Atalhos" {...(WEB ? ({ role: "region" } as any) : null)} style={[{ gap: celular ? 10 : 12 }, animaRise(0.05)]}>
      <Meta tamanho={celular ? 11 : 12}>Atalhos</Meta>
      {celular ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16, flexGrow: 0 }}
          contentContainerStyle={{ gap: 10, paddingHorizontal: 16, paddingVertical: 3 }} {...(WEB ? ({ dataSet: { cfgChips: "1" } } as any) : null)}>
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
