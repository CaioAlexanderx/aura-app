// A barra de baixo da loja MEI com o menu curto: Vender, Minhas notas e Meu ano.
// Medidas do mockup F5-Sou-MEI (30/12/2026). Só no celular.
import { Platform, Pressable, Text, View } from "react-native";
import { Colors } from "@/constants/colors";
import { C, ESCURO, WEB, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { Traco } from "@/components/painel-vidro/pecas";
import type { ItemCurto } from "@/utils/meuAno";

export function BarraCurta({ itens, atual, onAbrir }: { itens: ItemCurto[]; atual: (rota: string) => boolean; onAbrir: (rota: string) => void }) {
  return (
    <View testID="menu-curto" accessibilityLabel="Menu" {...(WEB ? ({ role: "navigation" } as any) : null)}
      style={{
        flexDirection: "row", flexShrink: 0, height: Platform.OS === "ios" ? 80 : 64, paddingBottom: Platform.OS === "ios" ? 16 : 0,
        borderTopWidth: 1, borderTopColor: C.line, backgroundColor: ESCURO ? "#0a0816" : "#ffffff",
      }}>
      {itens.map((i) => {
        const on = atual(i.r);
        const cor = on ? Colors.violet3 : C.ink3;
        return (
          <Pressable key={i.r} onPress={() => onAbrir(i.r)} accessibilityRole="link" testID={"menu-curto" + i.r.replace("/", "-")}
            {...(WEB && on ? ({ "aria-current": "page" } as any) : null)}
            style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 4 }}>
            <Traco d={i.traco} tam={20} cor={cor} />
            <Text style={tx(10.5, cor, on ? "700" : "500", { lineHeight: 14 })}>{i.l}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
