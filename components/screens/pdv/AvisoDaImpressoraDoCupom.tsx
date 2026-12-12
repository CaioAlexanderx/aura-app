// ============================================================
// AURA. — aviso pequeno na tela final da venda, só no app para PC (ap-24,
// 12/12/2026): o cupom automático está ligado, mas ESTE computador ainda
// não escolheu a impressora do cupom. Então o cupom ainda abre a janela de
// impressão; o aviso leva para Configurações › Impressão e etiquetas ›
// Neste computador, onde ele passa a sair direto.
//
// Uma linha e um link, com o X para fechar (fica fechado neste computador).
// No navegador e no celular não aparece nunca.
// ============================================================
import React, { useEffect, useState } from "react";
import { View, Text, Pressable } from "react-native";
import { router } from "expo-router";
import { ponteDaImpressao } from "@/lib/impressaoDesktop";
import { ROTA_DAS_IMPRESSORAS, avisoDaImpressoraDispensado, dispensarAvisoDaImpressora } from "@/lib/impressorasDoComputador";
import { C, tx } from "@/components/screens/configuracoes/casca/cfgVisual";

type Props = {
  /** A loja ligou o cupom automático e este aparelho imprime (imprimeNesteAparelho). */
  imprimeSozinho: boolean;
};

export function AvisoDaImpressoraDoCupom({ imprimeSozinho }: Props) {
  const [mostra, setMostra] = useState(false);

  useEffect(() => {
    const ponte = ponteDaImpressao();
    if (!ponte || !imprimeSozinho || avisoDaImpressoraDispensado()) return;
    let vivo = true;
    (async () => {
      try {
        const r: any = await ponte.configuracao();
        if (vivo && r && r.ok && r.configuracao && !r.configuracao.impressoras.cupom) setMostra(true);
      } catch { /* sem aviso */ }
    })();
    return () => { vivo = false; };
  }, [imprimeSozinho]);

  if (!mostra) return null;
  return (
    <View
      testID="aviso-impressora-do-cupom"
      style={{ width: "100%", marginTop: 12, flexDirection: "row", alignItems: "center", gap: 8, paddingLeft: 14, borderRadius: 14, borderWidth: 1, borderColor: C.selb, backgroundColor: C.sel }}
    >
      <View style={{ flex: 1, minWidth: 0, paddingVertical: 10, gap: 2 }}>
        <Text style={tx(13, C.ink, "600", { lineHeight: 18 })}>Quer que o cupom saia direto, sem a janela de impressão?</Text>
        <Pressable
          testID="aviso-impressora-escolher"
          accessibilityRole="link"
          onPress={() => { (router as any).push(ROTA_DAS_IMPRESSORAS); }}
          style={{ minHeight: 32, justifyContent: "center", alignSelf: "flex-start" }}
        >
          <Text style={tx(13, C.acc, "700", { textDecorationLine: "underline" })}>Escolha a impressora do cupom deste computador</Text>
        </Pressable>
      </View>
      <Pressable
        testID="aviso-impressora-fechar"
        accessibilityRole="button"
        accessibilityLabel="Fechar o aviso da impressora"
        onPress={() => { dispensarAvisoDaImpressora(); setMostra(false); }}
        style={({ hovered }: any) => ({ width: 44, height: 44, borderRadius: 999, alignItems: "center", justifyContent: "center", backgroundColor: hovered ? C.sel : "transparent" })}
      >
        <Text style={tx(18, C.ink3, "600", { lineHeight: 20 })}>×</Text>
      </Pressable>
    </View>
  );
}
