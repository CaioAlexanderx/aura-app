// ============================================================
// useVisualViewport — a parte da tela que a pessoa REALMENTE vê (web).
// #1520, 09/12/2026.
//
// No celular, quando o teclado abre, o navegador não encolhe a página:
// ele só encolhe a "janela visível" (visualViewport). Um rodapé preso no
// fim da página fica ATRÁS do teclado — é por isso que o "Salvar" dos
// formulários do Karatê sumia no iPhone. Quem quer ficar sempre visível
// (KarateSheet) usa a altura e o deslocamento daqui.
//
// Fora do web, ou em navegador sem visualViewport, devolve null e quem
// usa cai no layout normal (flex: 1).
// ============================================================
import { useEffect, useState } from "react";
import { Platform } from "react-native";

export type VisualViewportBox = { height: number; offsetTop: number };

function ler(): VisualViewportBox | null {
  if (Platform.OS !== "web" || typeof window === "undefined") return null;
  const vv = (window as any).visualViewport;
  if (!vv) return null;
  return { height: Math.round(vv.height), offsetTop: Math.round(vv.offsetTop || 0) };
}

export function useVisualViewport(enabled = true): VisualViewportBox | null {
  const [box, setBox] = useState<VisualViewportBox | null>(() => (enabled ? ler() : null));

  useEffect(() => {
    if (!enabled) { setBox(null); return; }
    const vv = Platform.OS === "web" && typeof window !== "undefined" ? (window as any).visualViewport : null;
    if (!vv) return;
    let raf = 0;
    const atualizar = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => setBox(ler()));
    };
    atualizar();
    vv.addEventListener("resize", atualizar);
    vv.addEventListener("scroll", atualizar);
    return () => {
      cancelAnimationFrame(raf);
      vv.removeEventListener("resize", atualizar);
      vv.removeEventListener("scroll", atualizar);
    };
  }, [enabled]);

  return box;
}
