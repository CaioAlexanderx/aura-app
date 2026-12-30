// Peças da tela de guardar os vendidos (mockup F2-Guardar-vendidos, 30/12/2026).
import type { ReactNode } from "react";
import { Pressable, Text } from "react-native";
import { C, WEB, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { Traco } from "@/components/painel-vidro/pecas";
import { Pilula } from "@/components/screens/vendas/vendasVidro";

export function PilulaGuardar({ children, onPress, disabled, testID, rotulo }: { children: string; onPress: () => void; disabled?: boolean; testID: string; rotulo: string }) {
  return (
    <Pilula onPress={onPress} disabled={disabled} testID={testID} label={rotulo} estilo={{ paddingHorizontal: 15, flexShrink: 0 }}>
      <Traco d="M12 5v14 M5 12h14" tam={16} cor={C.ink} />
      <Text style={tx(13.5, C.ink, "600", WEB ? { whiteSpace: "nowrap" } : undefined)}>{children}</Text>
    </Pilula>
  );
}

export function LinkCentral({ children, onPress, testID }: { children: ReactNode; onPress: () => void; testID: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" testID={testID} style={{ minHeight: 44, justifyContent: "center", alignSelf: "center" }}>
      <Text style={tx(14, C.acc, "600")}>{children}</Text>
    </Pressable>
  );
}
