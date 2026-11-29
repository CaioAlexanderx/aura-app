// ============================================================
// JanelaVidro — o modal da fila (padrão TrocaModal, na linguagem de vidro)
//
// Sobre a tela escurecida, uma folha sólida de vidro com o título e o "Fechar" de 44 px. Teclado completo:
//   - Esc fecha e o foco volta ao botão que abriu;
//   - Tab e Shift+Tab ficam presos dentro da janela (o foco não escapa para a tela de trás);
//   - ao abrir, o foco entra no primeiro item da janela.
// No navegador a janela vai para o <body> (WebPortal): dentro do shell o z-index:0 do react-native-web prenderia
// o overlay atrás da página. No jest (sem portal no test renderer) ela fica no fluxo, o que basta para os testes.
// ============================================================
import React, { useEffect, useRef } from "react";
import { View, Text, ScrollView, Pressable } from "react-native";
import { WebPortal } from "@/components/WebPortal";
import { Superficie, V, t } from "@/components/whatsapp/waVidro";
import { WEB } from "@/components/whatsapp/waVisual";
import { EM_TESTE, K } from "../conversasUi";

const FOCAVEIS = 'button, [href], input, textarea, select, [contenteditable="true"], [tabindex]:not([tabindex="-1"])';

export function JanelaVidro({ titulo, onFechar, children, testID = "fila-janela", largura = 600, rotuloFechar = "Fechar" }: {
  titulo: string; onFechar: () => void; children: React.ReactNode; testID?: string; largura?: number; rotuloFechar?: string;
}) {
  const caixa = useRef<any>(null);
  const abriuDe = useRef<any>(null);
  const aoFechar = useRef(onFechar);
  aoFechar.current = onFechar;

  useEffect(() => {
    if (!WEB || typeof document === "undefined") return;
    abriuDe.current = document.activeElement;
    const foca = setTimeout(() => {
      try {
        const el: HTMLElement | null = caixa.current;
        const alvo = el?.querySelector?.<HTMLElement>('[data-janela-foco="1"]') || el?.querySelector?.<HTMLElement>(FOCAVEIS);
        (alvo || el)?.focus?.({ preventScroll: true } as any);
      } catch { /* sem foco */ }
    }, 30);
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); aoFechar.current(); return; }
      if (e.key !== "Tab") return;
      const el: HTMLElement | null = caixa.current;
      if (!el?.querySelectorAll) return;
      const itens = Array.from(el.querySelectorAll<HTMLElement>(FOCAVEIS)).filter((x) => x.offsetParent !== null || x === document.activeElement);
      if (!itens.length) { e.preventDefault(); return; }
      const atual = itens.indexOf(document.activeElement as HTMLElement);
      const fora = atual < 0;
      e.preventDefault();
      const prox = e.shiftKey ? (fora || atual === 0 ? itens.length - 1 : atual - 1) : (fora || atual === itens.length - 1 ? 0 : atual + 1);
      itens[prox].focus();
    };
    document.addEventListener("keydown", tecla, true);
    return () => {
      clearTimeout(foca);
      document.removeEventListener("keydown", tecla, true);
      try { (abriuDe.current as HTMLElement | null)?.focus?.({ preventScroll: true } as any); } catch { /* ok */ }
    };
  }, []);

  const corpo = (
    <View
      testID={testID}
      {...({ role: "dialog", "aria-modal": "true", "aria-label": titulo, dataSet: { waFoco: "1" } } as any)}
      style={[
        { width: "100%", alignItems: "center", justifyContent: "center" },
        WEB && !EM_TESTE ? ({ position: "fixed", left: 0, top: 0, right: 0, bottom: 0, padding: 16, zIndex: 9999 } as any) : { paddingVertical: 8 },
      ]}
    >
      {!EM_TESTE && (
        <Pressable
          accessible={false} focusable={false} onPress={onFechar} testID={`${testID}-fundo`}
          style={[{ position: "absolute", left: 0, top: 0, right: 0, bottom: 0, backgroundColor: K.scrim }, WEB ? ({ cursor: "default", backdropFilter: "blur(4px)", WebkitBackdropFilter: "blur(4px)" } as any) : null]}
        />
      )}
      <View
        ref={caixa}
        style={[{ width: "100%", maxWidth: largura, flexShrink: 1 }, WEB && !EM_TESTE ? ({ maxHeight: "calc(100vh - 32px)", paddingBottom: "env(safe-area-inset-bottom)" } as any) : null]}
      >
        <Superficie variante="solid" raio={28} padding={0} gap={0} style={{ flexShrink: 1, overflow: "hidden" }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, paddingTop: 18, paddingBottom: 14, paddingLeft: 24, paddingRight: 14, borderBottomWidth: 1, borderBottomColor: V.rule }}>
            <Text accessibilityRole="header" style={t(20, V.ink, "800", { letterSpacing: -0.5, lineHeight: 26, flex: 1, minWidth: 0 })}>{titulo}</Text>
            <Pressable
              onPress={onFechar} accessibilityRole="button" accessibilityLabel={rotuloFechar} testID={`${testID}-fechar`}
              style={{ minHeight: 44, minWidth: 44, paddingHorizontal: 14, borderRadius: 999, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: V.line, backgroundColor: V.fill }}
            >
              <Text style={t(14, V.ink, "600")}>{rotuloFechar}</Text>
            </Pressable>
          </View>
          <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ padding: 24, gap: 16 }} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
        </Superficie>
      </View>
    </View>
  );
  if (EM_TESTE) return corpo;
  return <WebPortal active>{corpo}</WebPortal>;
}
