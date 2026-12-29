// "Por cor e tamanho": o que vendeu e o que tem hoje, em cada variação.
import { Text, View } from "react-native";
import { C, WEB, estiloMeta, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { numero } from "@/components/painel-vidro/pecas";
import type { CelulaDaGrade } from "./tipos";
import { gradePronta } from "./regras/pessoasEGrade";
import { num } from "./regras/textos";
import { CartaoHist, SEM_QUEBRA, Titulo, mini } from "./pecas";

const NOME = 78;

export function PorCorETamanho({ grade, semVariacao, celular }: { grade: CelulaDaGrade[]; semVariacao: number; celular: boolean }) {
  const g = gradePronta(grade);
  if (!g) return null;
  const cruza = g.colunas.length > 0;
  // Muitos tamanhos (34 a 46): cada casa fica estreita, e o texto acompanha.
  const apertada = g.colunas.length > 5;
  const papel = (role: string) => (WEB ? ({ role } as any) : null);
  return (
    <CartaoHist rotulo="Por cor e tamanho" celular={celular} base={340} cresce={1.2} testID="historico-grade">
      <Titulo>Por cor e tamanho</Titulo>
      <View {...papel("table")} accessibilityLabel="Vendas e estoque por cor e tamanho" style={{ gap: 6 }}>
        {cruza ? (
          <View {...papel("row")} style={{ flexDirection: "row", gap: apertada ? 4 : 6, alignItems: "center" }}>
            <View style={{ width: NOME }} />
            {g.colunas.map((t) => <Text key={t} {...papel("columnheader")} numberOfLines={1} style={[estiloMeta(11), { flex: 1, textAlign: "center", letterSpacing: apertada ? 0 : 1.2 }]}>{t}</Text>)}
          </View>
        ) : null}
        {g.linhas.map((l, i) => (
          <View key={l.nome + i} {...papel("row")} style={{ flexDirection: "row", gap: apertada ? 4 : 6, alignItems: "stretch" }}>
            <View {...papel("rowheader")} style={{ ...(cruza ? { width: NOME } : { flex: 1.4, minWidth: 0 }), flexDirection: "row", alignItems: "center", gap: 7 }}>
              {l.hex ? <View style={{ width: 12, height: 12, borderRadius: 6, borderWidth: 1, borderColor: C.line2, backgroundColor: l.hex }} /> : null}
              <Text numberOfLines={2} style={tx(13.5, C.ink, "700", { flex: 1, minWidth: 0 })}>{l.nome}</Text>
            </View>
            {l.casas.map((c, j) => c ? (
              <View key={j} {...papel("cell")} accessibilityLabel={c.aria} style={{ flex: 1, minWidth: 0, paddingVertical: 9, paddingHorizontal: apertada ? 2 : 6, borderRadius: 12, borderWidth: 1, borderColor: C.line2, overflow: "hidden", alignItems: "center" }}>
                <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: C.acc2, opacity: c.forca }} />
                <Text style={numero(apertada ? 15 : 18, 23)}>{c.vendidas}</Text>
                <Text numberOfLines={1} style={mini(c.zerou ? C.warn : C.ink3, "600", { fontSize: apertada ? 10 : 11.5, ...SEM_QUEBRA })}>{c.tem}</Text>
              </View>
            ) : <View key={j} style={{ flex: 1, minWidth: 0 }} />)}
          </View>
        ))}
        <Text style={mini()}>Número grande: peças vendidas no período. Embaixo: o que tem hoje.</Text>
        {semVariacao > 0 ? <Text testID="grade-sem-variacao" style={mini()}>{num(semVariacao) + (semVariacao === 1 ? " peça vendida" : " peças vendidas") + " sem dizer a cor e o tamanho."}</Text> : null}
      </View>
    </CartaoHist>
  );
}
