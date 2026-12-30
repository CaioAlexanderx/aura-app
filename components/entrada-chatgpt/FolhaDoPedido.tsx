// ============================================================
// AURA. — Pedido copiado (1.6, 30/12/2026)
//
// Folha que sobe do pé da tela (no computador, no meio). "Abrir o ChatGPT" é
// um link de verdade; a tela de trás vira "Cole a lista aqui", para onde a
// pessoa volta. Sem cópia, o texto já vem selecionado.
// Esc fecha, Tab fica dentro e o foco volta para o botão de onde saiu.
// ============================================================
import { useEffect, useRef } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { Meta } from "@/components/screens/configuracoes/casca/cfgUi";
import { ANIMA, C, ESCURO, WEB, superficie, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { D, IconeQuadrado, LinkVioleta, ehToque, useTela } from "@/components/manda-foto/pecas";
import { WebPortal } from "@/components/WebPortal";
import { CHATGPT_URL, PEDIDO_AO_CHATGPT, TEXTOS_PEDIDO as T } from "@/constants/entradaChatgpt";
import { BotaoCheioLink, DESENHO } from "./pecas";

const FOCAVEIS = 'button, [href], input, textarea, [tabindex]:not([tabindex="-1"])';

function useFocoNaFolha(caixa: { current: any }, fechar: () => void) {
  const aoFechar = useRef(fechar);
  aoFechar.current = fechar;
  useEffect(() => {
    if (!WEB || typeof document === "undefined") return undefined;
    const antes = document.activeElement as HTMLElement | null;
    const t = setTimeout(() => { (caixa.current?.querySelector?.(FOCAVEIS) || caixa.current)?.focus?.({ preventScroll: true }); }, 30);
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); aoFechar.current(); return; }
      if (e.key !== "Tab" || !caixa.current?.querySelectorAll) return;
      const itens = Array.from(caixa.current.querySelectorAll(FOCAVEIS) as NodeListOf<HTMLElement>);
      if (!itens.length) return;
      const i = itens.indexOf(document.activeElement as HTMLElement);
      if (i > 0 && i < itens.length - 1) return;
      if (e.shiftKey ? i <= 0 : i === itens.length - 1 || i < 0) {
        e.preventDefault();
        itens[e.shiftKey ? itens.length - 1 : 0].focus();
      }
    };
    document.addEventListener("keydown", tecla, true);
    return () => {
      clearTimeout(t);
      document.removeEventListener("keydown", tecla, true);
      try { antes?.focus?.({ preventScroll: true }); } catch { /* o botão saiu da tela */ }
    };
  }, [caixa]);
}

export function FolhaDoPedido({ copiou, onFechar, onAbriuChatgpt }: { copiou: boolean; onFechar: () => void; onAbriuChatgpt: () => void }) {
  const { celular, altura } = useTela();
  const caixa = useRef<any>(null);
  const texto = useRef<any>(null);
  useFocoNaFolha(caixa, onFechar);

  useEffect(() => {
    if (copiou || !WEB || typeof window === "undefined") return undefined;
    const t = setTimeout(() => {
      try {
        const faixa = document.createRange();
        faixa.selectNodeContents(texto.current);
        const s = window.getSelection();
        s?.removeAllRanges();
        s?.addRange(faixa);
      } catch { /* continua selecionável à mão */ }
    }, 60);
    return () => clearTimeout(t);
  }, [copiou]);

  const titulo = copiou ? T.copiado : T.naoCopiou;
  const fixo: any = WEB ? { position: "fixed" } : { position: "absolute" };
  return (
    <WebPortal active>
      <View style={{ ...fixo, left: 0, top: 0, right: 0, bottom: 0, justifyContent: celular ? "flex-end" : "center", alignItems: "center", padding: 8 }} {...(WEB ? ({ dataSet: { cfgRoot: "1" } } as any) : null)}>
        <Pressable onPress={onFechar} accessible={false} focusable={false} testID="pedido-fundo" {...(WEB ? ({ tabIndex: -1, "aria-hidden": true } as any) : null)}
          style={{ position: "absolute", left: 0, top: 0, right: 0, bottom: 0, backgroundColor: ESCURO ? "rgba(4,2,15,.66)" : "rgba(23,19,43,.44)", ...(WEB ? ({ cursor: "default" } as any) : {}) }} />
        <View ref={caixa} testID="pedido-folha" {...({ role: "dialog", "aria-modal": true, "aria-label": titulo, tabIndex: -1 } as any)}
          style={[superficie("solid", 24), { backgroundColor: ESCURO ? "#120c2e" : "#ffffff", width: "100%", maxWidth: 520, maxHeight: altura - 16, overflow: "hidden" },
            ANIMA ? ({ animation: "cfg-rise .32s cubic-bezier(.2,.8,.2,1) backwards" } as any) : null]}>
          <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ gap: 12, paddingTop: celular ? 10 : 18, paddingHorizontal: 18, paddingBottom: 18 }}>
            {celular ? <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: C.line2, alignSelf: "center", marginBottom: 4 }} /> : null}
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <IconeQuadrado d={copiou ? D.certo : DESENHO.copiar} tom={copiou ? "bom" : "neutro"} />
              <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={tx(18, C.ink, "800", { lineHeight: 23, letterSpacing: -0.36, flex: 1, minWidth: 0 })}>{titulo}</Text>
            </View>
            <Text style={tx(14.5, C.ink2, "400", { lineHeight: 21 })}>{copiou ? T.apoio : T.apoioNaoCopiou(ehToque())}</Text>
            <View style={[superficie("dry", 20), { padding: 14, gap: 6 }]}>
              <Meta tamanho={11}>{T.rotulo}</Meta>
              <Text ref={texto} selectable testID="pedido-texto" style={tx(13.5, C.ink, "400", { lineHeight: 20 })}>{PEDIDO_AO_CHATGPT}</Text>
            </View>
            <View style={{ padding: 2 }}>
              <BotaoCheioLink d={DESENHO.segue} href={CHATGPT_URL} onPress={onAbriuChatgpt} testID="pedido-abrir">{T.abrir}</BotaoCheioLink>
            </View>
            <View style={{ alignSelf: "center" }}><LinkVioleta onPress={onFechar} testID="pedido-agora-nao">{T.agoraNao}</LinkVioleta></View>
          </ScrollView>
        </View>
      </View>
    </WebPortal>
  );
}
