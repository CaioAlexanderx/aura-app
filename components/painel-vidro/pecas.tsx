// Peças pequenas do Painel no Vidro: ícone, título de cartão, link e a linha
// que abre alguma coisa. Medidas do mockup aprovado em 28/12/2026.
import type { ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { Colors } from "@/constants/colors";
import { C, WEB, superficie, tx, type Variante } from "@/components/screens/configuracoes/casca/cfgVisual";

export const SETA = "M9 18l6-6-6-6";

export function Traco({ d, tam, cor, traco = 2 }: { d: string; tam: number; cor: string; traco?: number }) {
  return (
    <Svg width={tam} height={tam} viewBox="0 0 24 24" fill="none" {...(WEB ? ({ "aria-hidden": true } as any) : null)}>
      <Path d={d} stroke={cor} strokeWidth={traco} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/** Número em destaque: 800, dígitos alinhados, sem quebrar. */
export function numero(tamanho: number, altura: number): any {
  return tx(tamanho, C.ink, "800", { lineHeight: altura, letterSpacing: -tamanho * 0.03, ...(WEB ? { fontVariant: ["tabular-nums"], whiteSpace: "nowrap" } : {}) });
}

/** Cartão de vidro (28) ou seco (20), com o espaço de dentro de cada um. */
export function Cartao({ variante, celular, rotulo, testID, gap = 2, style, children }: {
  variante: Variante; celular: boolean; rotulo?: string; testID?: string; gap?: number; style?: any; children: ReactNode;
}) {
  const vidro = variante === "glass";
  return (
    <View testID={testID} accessibilityLabel={rotulo} {...(rotulo && WEB ? ({ role: "region" } as any) : null)}
      style={[superficie(variante, vidro ? 28 : 20), { padding: celular ? 16 : vidro ? 22 : 20, gap, minWidth: 0 }, style]}>
      {children}
    </View>
  );
}

export function TituloDoCartao({ children, direita, mb = 4 }: { children: string; direita?: ReactNode; mb?: number }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginBottom: mb }}>
      <Text accessibilityRole="header" {...(WEB ? ({ "aria-level": 2 } as any) : null)}
        style={tx(18, C.ink, "800", { lineHeight: 23, letterSpacing: -0.36, flex: 1, minWidth: 0 })}>{children}</Text>
      {direita}
    </View>
  );
}

export function LinkTexto({ children, onPress, celular, testID }: { children: string; onPress: () => void; celular: boolean; testID?: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="link" testID={testID} style={{ minHeight: celular ? 44 : 32, justifyContent: "center", alignSelf: "flex-start" }}>
      <Text style={tx(13.5, Colors.violet3, "600")}>{children}</Text>
    </Pressable>
  );
}

/** Linha inteira clicável, com a seta. Sem `onPress`, é só leitura. */
export function Linha({ onPress, altura, rotulo, testID, children }: {
  onPress?: () => void; altura: number; rotulo?: string; testID?: string; children: ReactNode;
}) {
  const base = { flexDirection: "row" as const, alignItems: "center" as const, gap: 12, minHeight: altura, paddingVertical: altura > 56 ? 8 : 6, paddingHorizontal: 10, marginHorizontal: -10, borderRadius: 14 };
  if (!onPress) return <View testID={testID} style={base}>{children}</View>;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={rotulo} testID={testID}
      style={({ hovered, pressed }: any) => [base, (hovered || pressed) && { backgroundColor: C.sel }]}>
      {children}
      <View style={{ flexShrink: 0 }}><Traco d={SETA} tam={16} cor={C.ink3} /></View>
    </Pressable>
  );
}
