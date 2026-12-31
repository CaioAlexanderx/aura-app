// Peças das telas de fiado. Medidas dos mockups F5-Anotar-fiado e
// F5-Amanha-vencem; cores do Painel no Vidro. Nada depende do mouse em cima.
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Pressable, ScrollView, Text, TextInput, View, useWindowDimensions } from "react-native";
import { useRouter } from "expo-router";
import { C, ESCURO, SANS, WEB, tx, useCfgBase } from "@/components/screens/configuracoes/casca/cfgVisual";
import { GRAD_BTN } from "@/components/whatsapp/waVisual";
import { FundoDoPainel } from "@/components/painel-vidro/FundoDoPainel";
import { Traco } from "@/components/painel-vidro/pecas";
import { Pilula } from "@/components/screens/vendas/vendasVidro";
import { LARGURA_CELULAR } from "@/components/painel-vidro/useAvisosDaConta";

export const D = {
  volta: "M19 12H5 M11 18l-6-6 6-6",
  certo: "M20 6L9 17l-5-5",
  agenda: "M19 4H5a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2V6a2 2 0 00-2-2z M16 2v4 M8 2v4 M3 10h18",
  conversa: "M21 11.5a8.38 8.38 0 01-.9 3.8 8.5 8.5 0 01-7.6 4.7 8.38 8.38 0 01-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 01-.9-3.8 8.5 8.5 0 014.7-7.6 8.38 8.38 0 013.8-.9h.5a8.48 8.48 0 018 8v.5z",
} as const;

/**
 * O AppShell põe a tela dentro de uma área que rola e cresce com o conteúdo:
 * sem uma altura, o fundo pararia onde o texto acaba. Aqui a tela mede a área.
 */
function useAlturaDaArea() {
  const raiz = useRef<any>(null);
  const [altura, setAltura] = useState<number | undefined>(undefined);
  useLayoutEffect(() => {
    if (!WEB || typeof ResizeObserver === "undefined") return undefined;
    let area: HTMLElement | null = raiz.current?.parentElement || null;
    while (area && !/auto|scroll/.test(getComputedStyle(area).overflowY)) area = area.parentElement;
    if (!area || area === document.body) return undefined;
    const medir = () => setAltura(area!.clientHeight || undefined);
    medir();
    const olho = new ResizeObserver(medir);
    olho.observe(area);
    return () => olho.disconnect();
  }, []);
  return { raiz, altura };
}

/** Fundo, topo com o voltar e a coluna que rola. */
export function TelaDeFiado({ topo, gap, testID, largura = 640, children }: { topo: ReactNode; gap: number; testID: string; largura?: number; children: (celular: boolean) => ReactNode }) {
  useCfgBase();
  const router = useRouter();
  const celular = useWindowDimensions().width <= LARGURA_CELULAR;
  const { raiz, altura } = useAlturaDaArea();
  const voltar = () => (router.canGoBack() ? router.back() : router.replace("/crediario" as any));
  return (
    <View ref={raiz} style={[{ flex: 1, position: "relative", minHeight: 0 }, altura ? { flexGrow: 0, flexShrink: 0, flexBasis: altura, height: altura } : null]} {...(WEB ? ({ dataSet: { cfgRoot: "1" } } as any) : null)}>
      <FundoDoPainel celular={celular} />
      <ScrollView testID={testID} keyboardShouldPersistTaps="handled" style={{ flex: 1, position: "relative", zIndex: 1 }}
        contentContainerStyle={{ width: "100%", maxWidth: largura, alignSelf: "center", paddingTop: 8, paddingHorizontal: 16, paddingBottom: 32, gap }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 52 }}>
          <Pressable onPress={voltar} accessibilityRole="button" accessibilityLabel="Voltar" testID="fiado-voltar"
            style={{ width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: C.line2, backgroundColor: C.d2, alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
            <Traco d={D.volta} tam={18} cor={C.ink2} />
          </Pressable>
          <View style={{ flex: 1, minWidth: 0 }}>{topo}</View>
        </View>
        {children(celular)}
      </ScrollView>
    </View>
  );
}

const CAMPO = ESCURO ? "rgba(0,0,0,.28)" : "#ffffff";

export function Campo({ rotulo, grande, erro, testID, refDoCampo, ...resto }: {
  rotulo: string; grande?: boolean; erro?: boolean; testID: string; refDoCampo?: any;
  value: string; onChangeText: (t: string) => void; placeholder: string; keyboardType?: "decimal-pad" | "number-pad"; onSubmitEditing?: () => void; maxLength?: number;
}) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={tx(13, C.ink2, "700", { lineHeight: 18 })}>{rotulo}</Text>
      <TextInput ref={refDoCampo} testID={testID} accessibilityLabel={rotulo} placeholderTextColor={C.ink3} autoComplete="off" autoCorrect={false} {...resto}
        {...(WEB ? ({ "aria-invalid": !!erro } as any) : null)}
        style={{
          width: "100%", minHeight: grande ? 68 : 52, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1, borderColor: erro ? C.erro : C.line2, backgroundColor: CAMPO,
          fontFamily: SANS, color: C.ink, fontSize: grande ? 30 : 16, fontWeight: grande ? "800" : "600", letterSpacing: grande ? -0.9 : 0,
        }} />
    </View>
  );
}

/** O botão cheio, com o ícone na bola da ponta. */
export function BotaoCheio({ children, d, onPress, desligado, testID }: { children: string; d: string; onPress: () => void; desligado?: boolean; testID: string }) {
  return (
    <Pressable onPress={onPress} disabled={desligado} accessibilityRole="button" accessibilityState={{ disabled: !!desligado }} testID={testID}
      style={[{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, minHeight: 54, paddingLeft: 22, paddingRight: 9, borderRadius: 999, backgroundColor: "#7c3aed", opacity: desligado ? 0.6 : 1 },
        WEB ? ({ backgroundImage: GRAD_BTN, cursor: desligado ? "default" : "pointer", boxShadow: "0 0 0 1.5px rgba(236,228,255,.8), inset 0 1px 0 rgba(255,255,255,.45), inset 0 -1px 0 rgba(0,0,0,.25), 0 12px 28px rgba(60,20,140,.45)" } as any) : null]}>
      <Text style={tx(16, "#fff", "700")}>{children}</Text>
      <View style={{ width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(9,9,11,.28)" }}>
        <Traco d={d} tam={17} cor="#fff" traco={2.2} />
      </View>
    </Pressable>
  );
}

/** O nome já existe: diz que é quem está no cadastro. Anotar fiado e o caderno por foto. */
export function MesmaPessoa({ nome, detalhe, onPress, testID }: { nome: string; detalhe: string; onPress: () => void; testID: string }) {
  return <Pilula onPress={onPress} label={"É a mesma pessoa: " + nome + ", " + detalhe} testID={testID}>É a mesma pessoa</Pilula>;
}

export function LinkDeFiado({ children, onPress, testID }: { children: string; onPress: () => void; testID: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" testID={testID} style={{ minHeight: 44, justifyContent: "center", alignSelf: "flex-start" }}>
      <Text style={tx(14, C.acc, "600")}>{children}</Text>
    </Pressable>
  );
}
