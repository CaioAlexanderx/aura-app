// Peças pequenas do Painel no Vidro: ícone, título de cartão, link e a linha
// que abre alguma coisa. Medidas do mockup aprovado em 28/12/2026.
import type { ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { Colors } from "@/constants/colors";
import { C, WEB, animaRise, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import type { SeloDoPainel } from "./regras/comparacao";
import { SETA_DESCE, SETA_SOBE, TOM, cabecaDoCartao, cartaoPrincipal, segundoNivel, type Tom } from "./tons";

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

/** O quadradinho do ícone, na cor do assunto. */
export function IconeNoTom({ d, tom, lado, raio, tam, traco = 2, marca }: { d: string; tom: Tom; lado: number; raio: number; tam: number; traco?: number; marca?: any }) {
  const c = TOM[tom];
  return (
    <View {...marca} style={{ width: lado, height: lado, borderRadius: raio, flexShrink: 0, alignItems: "center", justifyContent: "center", backgroundColor: c.fundo, borderWidth: 1, borderColor: c.linha }}>
      <Traco d={d} tam={tam} cor={c.texto} traco={traco} />
    </View>
  );
}

/** Selo de cor: a palavra (e a seta) dizem o mesmo que a cor. */
export function Selo({ tom, seta, children, peq, testID, style }: { tom: Tom; seta?: SeloDoPainel["seta"]; children: string; peq?: boolean; testID?: string; style?: any }) {
  const c = TOM[tom];
  return (
    <View testID={testID} style={[{
      flexDirection: "row", alignItems: "center", gap: 5, flexShrink: 0, alignSelf: "flex-start", minHeight: peq ? 20 : 24,
      paddingHorizontal: peq ? 7 : 9, borderRadius: 12, backgroundColor: c.fundo, borderWidth: 1, borderColor: c.linha,
    }, style]}>
      {seta ? <Traco d={seta === "sobe" ? SETA_SOBE : SETA_DESCE} tam={12} cor={c.texto} traco={2.8} /> : null}
      <Text style={tx(peq ? 11.5 : 12, c.texto, "700", { lineHeight: 16, ...(WEB ? { fontVariant: ["tabular-nums"], whiteSpace: "nowrap" } : {}) })}>{children}</Text>
    </View>
  );
}

const dentro = (celular: boolean, principal: boolean) => (celular ? 16 : principal ? 22 : 20);

/** Cartão principal (sólido) ou de segundo nível, com o espaço de dentro de cada um. `entra`: a vez dele na cascata (s). */
export function Cartao({ nivel, celular, rotulo, testID, gap = 2, entra, style, children }: {
  nivel: "principal" | "segundo"; celular: boolean; rotulo?: string; testID?: string; gap?: number; entra?: number; style?: any; children: ReactNode;
}) {
  const principal = nivel === "principal";
  return (
    <View testID={testID} accessibilityLabel={rotulo} {...(rotulo && WEB ? ({ role: "region" } as any) : null)}
      style={[principal ? cartaoPrincipal(28) : segundoNivel(20), { padding: dentro(celular, principal), gap, minWidth: 0 }, entra == null ? null : animaRise(entra), style]}>
      {children}
    </View>
  );
}

/** O cabeçalho do cartão principal: o título e os controles dele, de borda a borda. `mb` soma com o `gap` do cartão. */
export function CabecaDoCartao({ celular, mb = 0, children }: { celular: boolean; mb?: number; children: ReactNode }) {
  return <View style={[cabecaDoCartao(28, dentro(celular, true), celular), { justifyContent: "center", marginBottom: mb }]}>{children}</View>;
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
export function Linha({ onPress, altura, rotulo, testID, marca, children }: {
  onPress?: () => void; altura: number; rotulo?: string; testID?: string; marca?: any; children: ReactNode;
}) {
  const base = { flexDirection: "row" as const, alignItems: "center" as const, gap: 12, minHeight: altura, paddingVertical: altura > 56 ? 8 : 6, paddingHorizontal: 10, marginHorizontal: -10, borderRadius: 14 };
  if (!onPress) return <View testID={testID} {...marca} style={base}>{children}</View>;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={rotulo} testID={testID} {...marca}
      style={({ hovered, pressed }: any) => [base, (hovered || pressed) && { backgroundColor: C.sel }]}>
      {children}
      <View style={{ flexShrink: 0 }}><Traco d={SETA} tam={16} cor={C.ink3} /></View>
    </Pressable>
  );
}
