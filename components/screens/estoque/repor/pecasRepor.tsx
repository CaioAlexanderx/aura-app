// ============================================================
// AURA. — Repor estoque: botões do mockup (28/12/2026)
// Alvo de 44 em tudo; nada só com hover.
// ============================================================
import type { ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import { C, t } from "../chegou/modelos/visualModelos";

/** O botão violeta. `apagado` = ainda toca (explica o que falta). */
export function BotaoCheio({ texto, ao, altura = 44, tam = 13.5, apagado, ocupado, estilo, testID }: {
  texto: string; ao: () => void; altura?: number; tam?: number; apagado?: boolean; ocupado?: boolean; estilo?: any; testID?: string;
}) {
  return (
    <Pressable
      onPress={() => { if (!ocupado) ao(); }} accessibilityRole="button" testID={testID}
      accessibilityState={ocupado ? { busy: true } : undefined}
      style={[{
        minHeight: altura, paddingHorizontal: 16, borderRadius: altura > 44 ? 12 : 11, alignItems: "center", justifyContent: "center",
        backgroundColor: apagado ? C.bg4 : C.violet, opacity: ocupado ? 0.6 : 1,
      }, estilo] as any}
    >
      <Text style={t(tam, apagado ? C.ink3 : "#fff", "700", { textAlign: "center" })}>{texto}</Text>
    </Pressable>
  );
}

export function BotaoLinha({ texto, ao, altura = 44, tam = 13.5, cor = C.ink, peso = "600", fundo = "transparent", borda = C.line2, grossa, ocupado, estilo, rotulo, testID }: {
  texto: string; ao: () => void; altura?: number; tam?: number; cor?: string; peso?: string; fundo?: string; borda?: string; grossa?: boolean;
  ocupado?: boolean; estilo?: any; rotulo?: string; testID?: string;
}) {
  return (
    <Pressable
      onPress={() => { if (!ocupado) ao(); }} accessibilityRole="button" accessibilityLabel={rotulo} testID={testID}
      accessibilityState={ocupado ? { busy: true } : undefined}
      style={[{
        minHeight: altura, paddingHorizontal: 14, borderRadius: altura > 44 ? 12 : 11, alignItems: "center", justifyContent: "center",
        borderWidth: grossa ? 1.5 : 1, borderColor: borda, backgroundColor: fundo, opacity: ocupado ? 0.6 : 1,
      }, estilo] as any}
    >
      <Text style={t(tam, cor, peso, { textAlign: "center" })}>{texto}</Text>
    </Pressable>
  );
}

/** Aba, loja, quem recebe: fica marcado. */
export function Chip({ texto, ligado, ao, estilo, tam = 13, testID }: { texto: string; ligado: boolean; ao: () => void; estilo?: any; tam?: number; testID?: string }) {
  return (
    <Pressable
      onPress={ao} accessibilityRole="button" testID={testID} {...({ "aria-pressed": ligado } as any)}
      style={[{
        minHeight: 44, paddingHorizontal: 14, borderRadius: 11, borderWidth: 1.5, alignItems: "center", justifyContent: "center",
        borderColor: ligado ? C.violet : C.line2, backgroundColor: ligado ? C.violet : C.bg3,
      }, estilo] as any}
    >
      <Text numberOfLines={1} style={t(tam, ligado ? "#fff" : C.ink, "700")}>{texto}</Text>
    </Pressable>
  );
}

export function Chave({ rotulo, ligada, travada, ao, testID }: { rotulo: string; ligada: boolean; travada?: boolean; ao: () => void; testID?: string }) {
  return (
    <Pressable
      onPress={() => { if (!travada) ao(); }} accessibilityRole="switch" accessibilityLabel={rotulo} testID={testID}
      accessibilityState={{ checked: ligada, disabled: !!travada }} {...({ "aria-checked": ligada } as any)}
      style={{ width: 52, height: 44, justifyContent: "center", flexShrink: 0, opacity: travada ? 0.5 : 1 }}
    >
      <View style={{ width: 52, height: 30, borderRadius: 15, padding: 3, backgroundColor: ligada ? C.violet : C.bg4, alignItems: ligada ? "flex-end" : "flex-start" }}>
        <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: "#fff" }} />
      </View>
    </Pressable>
  );
}

export function Apoio({ children, estilo, testID }: { children: ReactNode; estilo?: any; testID?: string }) {
  return <Text testID={testID} style={[t(12.5, C.ink2, "400", { lineHeight: 18 }), estilo]}>{children}</Text>;
}
