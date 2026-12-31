import { Pressable, Text } from "react-native";
import { WEB, tx } from "@/components/screens/configuracoes/casca/cfgVisual";

/** O botão de baixo, igual ao do Caixa. */
export function BotaoDoCaixa({ children, onPress, desligado, testID }: { children: string; onPress: () => void; desligado: boolean; testID: string }) {
  return (
    <Pressable onPress={onPress} disabled={desligado} accessibilityRole="button" accessibilityState={{ disabled: desligado }} testID={testID}
      style={[{ minHeight: 48, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: "#7c3aed", opacity: desligado ? 0.5 : 1 },
        WEB ? ({ backgroundImage: "linear-gradient(135deg,#7c3aed,#6d28d9)", boxShadow: desligado ? "none" : "0 10px 24px rgba(124,58,237,.35)", cursor: desligado ? "not-allowed" : "pointer" } as any) : null]}>
      <Text style={tx(14, "#fff", "700", { letterSpacing: 0.3 })}>{children}</Text>
    </Pressable>
  );
}
