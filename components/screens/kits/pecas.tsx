// ============================================================
// Kits (Perfumaria, fase 2): peças da tela na linguagem Vidro
//
// Botão em pílula (o primário com o gradiente violeta), rótulo em caixa alta
// (.hd do mockup) e o campo de texto. Hover só realça: toda ação fica à
// vista, porque o toque não tem hover.
// ============================================================
import React from "react";
import { Pressable, Text, TextInput } from "react-native";
import { C, ESCURO, WEB, alvo, tx } from "@/components/screens/configuracoes/casca/cfgVisual";

const GRADIENTE = "linear-gradient(135deg,#8b5cf6,#7c3aed 45%,#6d28d9)";
/** Âmbar do mockup (--amber), para o preço do kit, e o equivalente legível no claro. */
export const AMBAR = ESCURO ? "#ffc36b" : "#b45309";

export function Botao({ children, onPress, primario, testID, desligado, perigo, pequeno, label }: {
  children: string; onPress: () => void; primario?: boolean; testID?: string; desligado?: boolean; perigo?: boolean; pequeno?: boolean; label?: string;
}) {
  return (
    <Pressable
      onPress={desligado ? undefined : onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!desligado }}
      testID={testID}
      style={({ hovered }: any) => ({
        minHeight: alvo(pequeno ? 36 : 44), paddingHorizontal: pequeno ? 14 : 20, borderRadius: 999, alignItems: "center", justifyContent: "center", flexDirection: "row",
        ...(primario
          ? { backgroundColor: "#7c3aed", ...(WEB ? { backgroundImage: GRADIENTE, boxShadow: "inset 0 1px 0 rgba(255,255,255,.3)" } : null) }
          : { borderWidth: 1.5, borderColor: perigo ? C.erro : C.line2, backgroundColor: hovered ? C.sel : "transparent" }),
        ...(desligado ? { opacity: 0.6 } : null),
      })}
    >
      <Text style={tx(pequeno ? 14 : 15, primario ? "#fff" : perigo ? C.erro : C.ink, "700", { whiteSpace: "nowrap" })}>{children}</Text>
    </Pressable>
  );
}

export function Rotulo({ children, style }: { children: React.ReactNode; style?: any }) {
  return <Text style={[tx(12, C.ink3, "700", { letterSpacing: 0.96, textTransform: "uppercase" }), style]}>{children}</Text>;
}

export function Entrada({ value, onChangeText, placeholder, testID, label, teclado, estilo, maximo, aoEnviar }: {
  value: string; onChangeText: (t: string) => void; placeholder?: string; testID: string; label: string;
  teclado?: "default" | "decimal-pad" | "number-pad"; estilo?: any; maximo?: number; aoEnviar?: () => void;
}) {
  return (
    <TextInput
      testID={testID}
      accessibilityLabel={label}
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor={C.ink3}
      keyboardType={teclado || "default"}
      maxLength={maximo}
      onSubmitEditing={aoEnviar}
      style={[{
        minHeight: alvo(44), paddingHorizontal: 14, borderRadius: 14, borderWidth: 1,
        borderColor: C.fldb, backgroundColor: C.fld, color: C.ink, fontSize: 15,
      } as any, WEB ? ({ fontFamily: tx(15).fontFamily, boxSizing: "border-box", minWidth: 0 } as any) : null, estilo]}
    />
  );
}
