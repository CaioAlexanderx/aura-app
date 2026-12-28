// ============================================================
// ParcelaAlvo — Aura · Crediário (28/12/2026, Calendário do Financeiro)
//
// O link da parcela (/crediario?cliente=<id>&parcela=<iid>) abre a ficha
// NAQUELA parcela: a linha ganha a moldura violeta e a rolagem vai até ela,
// uma vez só. Quem chega pelo teclado ou leitor de tela cai nela também
// (o foco vai para a linha).
//
// A rolagem é do navegador (web e PWA). No nativo fica só a moldura.
// ============================================================
import React, { useEffect, useRef } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { Colors } from "@/constants/colors";

/** Espera a ficha terminar de entrar (Modal e FadeInUp) antes de rolar. */
const ESPERA_MS = 350;

export function ParcelaAlvo({ id, children }: { id: string; children: React.ReactNode }) {
  const ref = useRef<any>(null);
  useEffect(() => {
    if (Platform.OS !== "web") return;
    const t = setTimeout(() => {
      const el = ref.current;
      if (!el || typeof el.scrollIntoView !== "function") return;
      try {
        el.scrollIntoView({ block: "center", inline: "nearest" });
        el.focus?.({ preventScroll: true });
      } catch { /* navegador sem as opções: a moldura já mostra a parcela */ }
    }, ESPERA_MS);
    return () => clearTimeout(t);
  }, [id]);
  return (
    <View
      ref={ref}
      style={s.moldura}
      testID="parcela-alvo"
      {...(Platform.OS === "web" ? ({ tabIndex: -1, role: "group" } as any) : null)}
    >
      {children}
    </View>
  );
}

const s = StyleSheet.create({
  moldura: { borderWidth: 2, borderColor: Colors.violet, borderRadius: 10, outlineStyle: "none" } as any,
});

export default ParcelaAlvo;
