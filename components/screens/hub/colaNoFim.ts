// ============================================================
// Hub — a conversa fica na última mensagem.
// Ao abrir, a cada mensagem nova e quando a faixa, a barra ou o painel mudam a altura, a lista rola até o fim.
// Quem rolou para cima para ler não é puxado de volta (só acompanha enquanto está a menos de 80 px do fim).
// ============================================================
import { useRef } from "react";

export const FOLGA_DO_FIM = 80;

export function useColaNoFim() {
  const ref = useRef<any>(null);
  const colado = useRef(true);
  const aoRolar = (e: any) => {
    const { contentOffset, contentSize, layoutMeasurement } = e?.nativeEvent || {};
    if (!contentSize || !layoutMeasurement || !contentOffset) return;
    colado.current = contentSize.height - (contentOffset.y + layoutMeasurement.height) < FOLGA_DO_FIM;
  };
  const descer = () => { if (colado.current) ref.current?.scrollToEnd?.({ animated: false }); };
  return { ref, aoRolar, descer };
}
