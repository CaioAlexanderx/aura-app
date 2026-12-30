// Peças das duas telas de Avisar quando chegar, com as medidas do mockup.
import type { ReactNode } from "react";
import { Image, Pressable, Text, View } from "react-native";
import { C, ESCURO, WEB, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { ICONE } from "@/components/painel-vidro/tons";
import { Traco } from "@/components/painel-vidro/pecas";
import { GRAD_BTN } from "@/components/whatsapp/waVisual";

export const SINO = "M18 8a6 6 0 00-12 0c0 7-3 9-3 9h18s-3-2-3-9 M13.73 21a2 2 0 01-3.46 0";
export const CABIDE = "M12 7a2 2 0 112-2c0 1.2-2 1.6-2 3.2 M12 8.2L3.5 14.5a1.5 1.5 0 00.9 2.7h15.2a1.5 1.5 0 00.9-2.7z";
export const BALAO = "M21 11.5a8.38 8.38 0 01-.9 3.8 8.5 8.5 0 01-7.6 4.7 8.38 8.38 0 01-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 01-.9-3.8 8.5 8.5 0 014.7-7.6 8.38 8.38 0 013.8-.9h.5a8.48 8.48 0 018 8v.5z";
export const VOLTAR = "M19 12H5 M11 18l-6-6 6-6";

export function TituloH2({ children }: { children: string }) {
  return (
    <Text accessibilityRole="header" {...(WEB ? ({ "aria-level": 2 } as any) : null)}
      style={tx(18, C.ink, "800", { lineHeight: 23, letterSpacing: -0.36, flex: 1, minWidth: 0 })}>{children}</Text>
  );
}

/** O botão sólido da folha, de ponta a ponta. */
export function BotaoCheio({ children, onPress, desligado, ocupado, testID }: {
  children: string; onPress: () => void; desligado?: boolean; ocupado?: boolean; testID?: string;
}) {
  const parado = !!desligado || !!ocupado;
  return (
    <Pressable onPress={onPress} disabled={parado} testID={testID} accessibilityRole="button" accessibilityState={{ disabled: parado, busy: !!ocupado }}
      style={[{
        minHeight: 54, paddingLeft: 22, paddingRight: 9, borderRadius: 999, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12,
        backgroundColor: "#7c3aed", opacity: parado ? 0.5 : 1,
      }, WEB ? ({
        backgroundImage: GRAD_BTN, cursor: parado ? "default" : "pointer",
        boxShadow: "0 0 0 1.5px rgba(236,228,255,.8), inset 0 1px 0 rgba(255,255,255,.45), inset 0 -1px 0 rgba(0,0,0,.25), 0 12px 28px rgba(60,20,140,.45)",
      } as any) : null]}>
      <Text style={tx(16, "#fff", "700")}>{children}</Text>
      <View style={{ width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(9,9,11,.28)" }}>
        <Traco d={ICONE.certo} tam={17} cor="#fff" traco={2.2} />
      </View>
    </Pressable>
  );
}

export function FotoDaPeca({ uri, lado }: { uri: string | null; lado: number }) {
  return (
    <View style={[{ width: lado, height: lado, borderRadius: 12, overflow: "hidden", flexShrink: 0, alignItems: "center", justifyContent: "center", backgroundColor: ESCURO ? "#5a5560" : "#d9d4e4" },
      WEB && !uri ? ({ backgroundImage: ESCURO ? "linear-gradient(160deg,#8d8794,#5a5560)" : "linear-gradient(160deg,#e9e5f1,#cdc7da)" } as any) : null]}>
      {uri ? <Image source={{ uri }} style={{ width: lado, height: lado }} resizeMode="cover" /> : <Traco d={CABIDE} tam={20} cor="rgba(58,42,34,.5)" traco={1.6} />}
    </View>
  );
}

/** Um grupo de botões em que um só fica escolhido. */
export function Grupo({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={tx(13, C.ink2, "700", { lineHeight: 18 })}>{rotulo}</Text>
      <View accessibilityLabel={rotulo} {...(WEB ? ({ role: "group" } as any) : null)} style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{children}</View>
    </View>
  );
}
