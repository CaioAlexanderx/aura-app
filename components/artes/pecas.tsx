// Peças pequenas das telas de arte. Medidas dos mockups F4-Chegou-novidade e
// F4-Grade-no-fim; cores do Painel no Vidro. Nada depende do mouse em cima.
import type { ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import { C, WEB, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { GRAD_BTN } from "@/components/whatsapp/waVisual";
import { Traco } from "@/components/painel-vidro/pecas";

export const D = {
  certo: "M20 6L9 17l-5-5",
  postar: "M4 12v8a2 2 0 002 2h12a2 2 0 002-2v-8 M16 6l-4-4-4 4 M12 2v13",
  baixar: "M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4 M7 10l5 5 5-5 M12 15V3",
  copiar: "M20 9h-9a2 2 0 00-2 2v9a2 2 0 002 2h9a2 2 0 002-2v-9a2 2 0 00-2-2z M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1",
  cabide: "M12 7a2 2 0 112-2c0 1.2-2 1.6-2 3.2 M12 8.2L3.5 14.5a1.5 1.5 0 00.9 2.7h15.2a1.5 1.5 0 00.9-2.7z",
  volta: "M19 12H5 M11 18l-6-6 6-6",
  fechar: "M18 6L6 18 M6 6l12 12",
} as const;

const LINHA = { flexDirection: "row" as const, alignItems: "center" as const };

/** O botão cheio, com o ícone na bola da ponta. */
export function BotaoCheio({ children, d, onPress, desligado, testID }: { children: string; d: string; onPress: () => void; desligado?: boolean; testID?: string }) {
  return (
    <Pressable onPress={onPress} disabled={desligado} accessibilityRole="button" accessibilityState={{ disabled: !!desligado }} testID={testID}
      style={[LINHA, { gap: 12, minHeight: 54, paddingLeft: 22, paddingRight: 9, borderRadius: 999, backgroundColor: "#7c3aed", opacity: desligado ? 0.6 : 1, justifyContent: "space-between" },
        WEB ? ({ backgroundImage: GRAD_BTN, cursor: desligado ? "default" : "pointer", boxShadow: "0 0 0 1.5px rgba(236,228,255,.8), inset 0 1px 0 rgba(255,255,255,.45), inset 0 -1px 0 rgba(0,0,0,.25), 0 12px 28px rgba(60,20,140,.45)" } as any) : null]}>
      <Text style={tx(16, "#fff", "700")}>{children}</Text>
      <View style={{ width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(9,9,11,.28)" }}>
        <Traco d={d} tam={17} cor="#fff" traco={2.2} />
      </View>
    </Pressable>
  );
}

export function Link({ children, d, onPress, desligado, testID, rotulo, peq }: { children: string; d?: string; onPress: () => void; desligado?: boolean; testID?: string; rotulo?: string; peq?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={desligado} accessibilityRole="button" accessibilityLabel={rotulo} testID={testID} hitSlop={peq ? 8 : undefined}
      style={[LINHA, { gap: 7, minHeight: 44, minWidth: 44, opacity: desligado ? 0.55 : 1 }]}>
      {d ? <Traco d={d} tam={16} cor={C.acc} /> : null}
      <Text style={tx(peq ? 13.5 : 14, C.acc, "600")}>{children}</Text>
    </Pressable>
  );
}

/** Só o desenho do interruptor: quem usa dá o toque e o nome. */
export function Trilho({ ligada }: { ligada: boolean }) {
  return (
    <View style={{ width: 50, height: 30, borderRadius: 15, borderWidth: 1, borderColor: ligada ? "transparent" : C.line2, backgroundColor: ligada ? "#7c3aed" : C.line, justifyContent: "center" }}>
      <View style={{ width: 22, height: 22, borderRadius: 11, marginLeft: 3, backgroundColor: ligada ? "#fff" : C.ink3, transform: [{ translateX: ligada ? 20 : 0 }] }} />
    </View>
  );
}

/** Interruptor de 50 x 30, com 44 de alvo. */
export function Chave({ ligada, onMudar, rotulo, testID, desligada }: { ligada: boolean; onMudar: (v: boolean) => void; rotulo: string; testID?: string; /** Aparece, mas não muda (sem permissão, ou gravando). */ desligada?: boolean }) {
  return (
    <Pressable onPress={() => onMudar(!ligada)} disabled={desligada} accessibilityRole="switch" accessibilityLabel={rotulo} accessibilityState={{ checked: ligada, disabled: !!desligada }} aria-checked={ligada} testID={testID}
      style={{ minHeight: 44, justifyContent: "center", flexShrink: 0, opacity: desligada ? 0.55 : 1 }}>
      <Trilho ligada={ligada} />
    </Pressable>
  );
}

export function BotaoRedondo({ d, rotulo, onPress, testID }: { d: string; rotulo: string; onPress: () => void; testID?: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={rotulo} testID={testID}
      style={{ width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: C.line2, backgroundColor: C.d2, alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
      <Traco d={d} tam={18} cor={C.ink2} />
    </Pressable>
  );
}

export const Fileira = ({ children, style }: { children: ReactNode; style?: any }) => <View style={[LINHA, { gap: 12 }, style]}>{children}</View>;
