// Peças do Caixa de uma mão. Tudo que se toca tem 48 px ou mais.
import { createElement, useState, type ReactNode } from "react";
import { Image, Pressable, Text, View } from "react-native";
import { ResponsiveSheet } from "@/components/ResponsiveSheet";
import { Icon } from "@/components/Icon";
import { Traco } from "@/components/painel-vidro/pecas";
import { segundoNivel } from "@/components/painel-vidro/tons";
import { C, ESCURO, WEB, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { TEXTOS_DE_UMA_MAO as T } from "@/utils/caixaDeUmaMao";

const cursor = (desligado?: boolean) => (WEB ? ({ cursor: desligado ? "default" : "pointer" } as any) : null);

/** O botão grande: formas de pagamento, débito e crédito. */
export function Grande({ children, icone, onPress, desligado, testID, alto = 68 }: { children: string; /** O mesmo ícone do Caixa (PAY_METHODS). */ icone?: string; onPress: () => void; desligado?: boolean; testID: string; alto?: number }) {
  return (
    <Pressable onPress={onPress} disabled={desligado} accessibilityRole="button" accessibilityState={{ disabled: !!desligado }} testID={testID}
      style={({ pressed }: any) => [{ flex: 1, flexBasis: 0, minWidth: 0, minHeight: alto, borderRadius: 20, borderWidth: 1.5, borderColor: C.selb, backgroundColor: pressed ? C.sel : ESCURO ? "rgba(124,58,237,.3)" : "#ffffff", alignItems: "center", justifyContent: "center", gap: 4, paddingHorizontal: 6, opacity: desligado ? 0.45 : 1 }, cursor(desligado)]}>
      {icone ? <Icon name={icone as any} size={20} color={C.acc} /> : null}
      <Text style={tx(17, C.ink, "800", { letterSpacing: -0.2, textAlign: "center" })}>{children}</Text>
    </Pressable>
  );
}

/** Os dois de baixo: mais uma peça e digitar o valor. */
export function Medio({ children, d, onPress, desligado, testID }: { children: string; d?: string; onPress: () => void; desligado?: boolean; testID: string }) {
  return (
    <Pressable onPress={onPress} disabled={desligado} accessibilityRole="button" accessibilityState={{ disabled: !!desligado }} testID={testID}
      style={({ pressed }: any) => [{ flex: 1, flexBasis: 0, minWidth: 0, minHeight: 52, borderRadius: 999, borderWidth: 1, borderColor: C.line2, backgroundColor: pressed ? C.sel : C.d1, flexDirection: "row", gap: 6, alignItems: "center", justifyContent: "center", paddingHorizontal: 6, opacity: desligado ? 0.45 : 1 }, cursor(desligado)]}>
      {d ? <Traco d={d} tam={17} cor={C.acc} traco={2.2} /> : null}
      <Text style={tx(15, C.ink, "700", { flexShrink: 1, textAlign: "center", lineHeight: 19 })}>{children}</Text>
    </Pressable>
  );
}

export function Texto48({ children, onPress, testID, rotulo, desligado, aDireita }: { children: string; onPress: () => void; testID: string; rotulo?: string; desligado?: boolean; aDireita?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={desligado} accessibilityRole="button" accessibilityLabel={rotulo} testID={testID} style={[{ minHeight: 48, minWidth: 48, justifyContent: "center", alignItems: aDireita ? "flex-end" : "flex-start", flexShrink: 0, opacity: desligado ? 0.5 : 1 }, cursor(desligado)]}>
      <Text style={tx(14.5, C.acc, "700")}>{children}</Text>
    </Pressable>
  );
}

/** A foto da peça, pequena. Que não carrega, some. */
export function Foto({ url, tam }: { url: string | null; tam: number }) {
  const [quebrada, setQuebrada] = useState<string | null>(null);
  if (!url || quebrada === url) return null;
  if (!WEB) return <Image source={{ uri: url }} onError={() => setQuebrada(url)} style={{ width: tam, height: tam, borderRadius: 14 }} />;
  return createElement("img", {
    key: url, src: url, alt: "", "data-testid": "uma-mao-foto", onError: () => setQuebrada(url),
    style: { width: tam, height: tam, borderRadius: 14, objectFit: "cover", flexShrink: 0, background: C.d1 },
  });
}

/** Uma folha por cima do Caixa, com o título e o que ela pede. */
export function Folha({ titulo, onFechar, testID, children }: { titulo: string; onFechar: () => void; testID: string; children: ReactNode }) {
  return (
    <ResponsiveSheet visible onClose={onFechar} maxWidth={440} dataSet={{ cfgRoot: "1" }}
      sheetStyle={{ backgroundColor: ESCURO ? "#120c2b" : "#ffffff", borderColor: C.gb, borderTopLeftRadius: 24, borderTopRightRadius: 24 }}>
      <View testID={testID} accessibilityLabel={titulo} {...(WEB ? ({ role: "dialog", "aria-modal": true } as any) : null)} style={{ padding: 20, paddingTop: 14, gap: 14, flexShrink: 1, minHeight: 0 }}>
        <Text accessibilityRole="header" style={tx(19, C.ink, "800", { lineHeight: 24, letterSpacing: -0.38 })}>{titulo}</Text>
        {children}
      </View>
    </ResponsiveSheet>
  );
}

/** Um recado curto, com o botão que resolve. */
export function Recado({ texto, testID, children }: { texto: string; testID: string; children: ReactNode }) {
  return (
    <View testID={testID} style={[segundoNivel(18), { paddingHorizontal: 14, paddingTop: 12, paddingBottom: 4, gap: 2 }]}>
      <Text accessibilityRole="alert" style={tx(14.5, C.ink, "600", { lineHeight: 21 })}>{texto}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 20 }}>{children}</View>
    </View>
  );
}
