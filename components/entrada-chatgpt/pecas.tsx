// Peças das telas do ChatGPT e da Ajuda que o Manda foto não tem (30/12/2026).
import { Pressable, Text, View } from "react-native";
import { C, WEB, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { Traco } from "@/components/painel-vidro/pecas";
import { GRAD_BTN } from "@/components/whatsapp/waVisual";

export const DESENHO = {
  livro: "M4 19.5A2.5 2.5 0 016.5 17H20 M6.5 2H20v20H6.5A2.5 2.5 0 014 19.5v-15A2.5 2.5 0 016.5 2z",
  copiar: "M20 9h-9a2 2 0 00-2 2v9a2 2 0 002 2h9a2 2 0 002-2v-9a2 2 0 00-2-2z M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1",
  conversa: "M21 11.5a8.38 8.38 0 01-.9 3.8 8.5 8.5 0 01-7.6 4.7 8.38 8.38 0 01-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 01-.9-3.8 8.5 8.5 0 014.7-7.6 8.38 8.38 0 013.8-.9h.5a8.48 8.48 0 018 8v.5z",
  segue: "M5 12h14 M13 6l6 6-6 6",
  pessoas: "M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2 M9 11a4 4 0 100-8 4 4 0 000 8z M23 21v-2a4 4 0 00-3-3.87 M16 3.13a4 4 0 010 7.75",
  abre: "M6 9l6 6 6-6",
  fecha: "M18 15l-6-6-6 6",
} as const;

/** Endereço de fora, em aba nova. É um link de verdade: no celular, o sistema abre o aplicativo. */
const paraFora = (href: string): any => (WEB ? { href, hrefAttrs: { target: "_blank", rel: "noopener noreferrer" } } : {});

/** O botão cheio do Manda foto, para um endereço de fora. */
export function BotaoCheioLink({ children, d, href, onPress, testID }: { children: string; d: string; href: string; onPress?: () => void; testID?: string }) {
  return (
    <Pressable {...paraFora(href)} onPress={onPress} accessibilityRole="link" testID={testID}
      style={[{
        flexDirection: "row", alignItems: "center", justifyContent: "space-between", alignSelf: "stretch", flexShrink: 0, gap: 12, minHeight: 54,
        paddingLeft: 22, paddingRight: 9, paddingVertical: 9, borderRadius: 999, backgroundColor: "#7c3aed",
      }, WEB ? ({
        backgroundImage: GRAD_BTN, textDecorationLine: "none",
        boxShadow: "0 0 0 1.5px rgba(236,228,255,.8), inset 0 1px 0 rgba(255,255,255,.45), inset 0 -1px 0 rgba(0,0,0,.25), 0 12px 28px rgba(60,20,140,.45)",
      } as any) : null]}>
      <Text style={tx(16, "#fff", "700", { flexShrink: 1 })}>{children}</Text>
      <View style={{ width: 36, height: 36, borderRadius: 18, flexShrink: 0, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(9,9,11,.28)" }}>
        <Traco d={d} tam={17} cor="#fff" traco={2.2} />
      </View>
    </Pressable>
  );
}

export function LinkParaFora({ children, d, href, testID }: { children: string; d: string; href: string; testID?: string }) {
  return (
    <Pressable {...paraFora(href)} accessibilityRole="link" testID={testID}
      style={{ flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: 8, minHeight: 44, ...(WEB ? ({ textDecorationLine: "none" } as any) : {}) }}>
      <Traco d={d} tam={17} cor={C.acc} />
      <Text style={tx(14, C.acc, "600", { flexShrink: 1 })}>{children}</Text>
    </Pressable>
  );
}
