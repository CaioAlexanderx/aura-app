// Peças pequenas de "Comparar".
import type { ReactNode } from "react";
import { ScrollView, Text, View } from "react-native";
import { C, WEB, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { Pilula } from "@/components/screens/vendas/vendasVidro";
import { mini, sub } from "../pecas";

/** Atributos que só existem no web. */
export const web = (p: any): any => (WEB ? p : null);
export const apagado = (atualizando: boolean): any => (atualizando ? { opacity: 0.55 } : null);

export function Subtitulo({ children, nota, celular, testID }: { children: string; nota?: string | null; celular: boolean; testID?: string }) {
  return (
    <View style={{ gap: 2, paddingBottom: 4 }}>
      <Text testID={testID} accessibilityRole="header" {...web({ "aria-level": 3 })} style={tx(celular ? 15 : 16, C.ink, "800")}>{children}</Text>
      {nota ? <Text style={mini()}>{nota}</Text> : null}
    </View>
  );
}

/** As pílulas de uma escolha: quebram de linha no computador, rolam de lado no celular. */
export function Faixa({ rotulo, celular, children }: { rotulo: string; celular: boolean; children: ReactNode }) {
  const papel = { accessibilityLabel: rotulo, ...web({ role: "group" }) };
  if (!celular) return <View {...papel} style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{children}</View>;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} {...papel} {...web({ dataSet: { cfgChips: "1" } })}
      style={{ marginHorizontal: -18, flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 18 }}>{children}</ScrollView>
  );
}

export function Barra({ largura, altura, cor = C.acc2, opacidade = 1, cresce }: { largura: number; altura: number; cor?: string; opacidade?: number; cresce?: boolean }) {
  return (
    <View {...web({ "aria-hidden": true })} style={[{ height: altura, borderRadius: altura / 2, backgroundColor: C.line }, cresce ? { flex: 1, minWidth: 0 } : null]}>
      <View style={{ width: (largura + "%") as any, height: "100%", borderRadius: altura / 2, backgroundColor: cor, opacity: opacidade }} />
    </View>
  );
}

export const Divisa = () => <View {...web({ "aria-hidden": true })} style={{ height: 1, backgroundColor: C.line2 }} />;

export function NaoAbriu({ onTentar, testID }: { onTentar: () => void; testID: string }) {
  return (
    <View testID={testID} accessibilityRole="alert" style={{ gap: 8, alignItems: "flex-start" }}>
      <Text style={sub()}>A comparação não abriu agora.</Text>
      <Pilula onPress={onTentar} testID={testID + "-tentar"}>Tentar de novo</Pilula>
    </View>
  );
}
