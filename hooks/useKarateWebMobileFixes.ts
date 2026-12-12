// ============================================================
// useKarateWebMobileFixes — ajustes de navegador de celular que valem
// enquanto um shell do Karatê (dojô ou federação) estiver montado.
// #1520, 09/12/2026.
//
// 1. Campos com letra de 16px no celular. Com menos que isso o Safari do
//    iPhone dá ZOOM sozinho ao tocar no campo, e a tela fica "torta" até a
//    pessoa beliscar de volta. Os campos do Karatê usam 13–14px. Em vez de
//    caçar ~60 arquivos, uma regra só, restrita ao celular (< 600px, a
//    mesma régua de useDojoLayout). O computador não muda.
// 2. Sem o atraso/zoom de toque duplo em botões (touch-action) e sem o
//    clarão cinza do toque no Android.
// 3. Sem o iPhone aumentar a letra sozinho ao girar a tela.
//
// Fica num <style> próprio, colocado no mount do shell e retirado quando
// nenhum shell do Karatê está montado: o varejo não é afetado.
// ============================================================
import { useEffect } from "react";
import { Platform } from "react-native";
import { DOJO_BREAKPOINTS } from "@/hooks/useDojoLayout";

export const KARATE_MOBILE_STYLE_ID = "karate-mobile-fixes";

export const KARATE_MOBILE_CSS = [
  "html{-webkit-text-size-adjust:100%;text-size-adjust:100%}",
  "[role=button],[role=tab],[role=link],a,button{touch-action:manipulation;-webkit-tap-highlight-color:transparent}",
  `@media (max-width:${DOJO_BREAKPOINTS.phone - 1}px){input,textarea,select{font-size:16px!important}}`,
].join("\n");

let montados = 0;

export function useKarateWebMobileFixes() {
  useEffect(() => {
    if (Platform.OS !== "web" || typeof document === "undefined") return;
    montados += 1;
    if (!document.getElementById(KARATE_MOBILE_STYLE_ID)) {
      const el = document.createElement("style");
      el.id = KARATE_MOBILE_STYLE_ID;
      el.textContent = KARATE_MOBILE_CSS;
      document.head.appendChild(el);
    }
    return () => {
      montados -= 1;
      if (montados <= 0) {
        montados = 0;
        document.getElementById(KARATE_MOBILE_STYLE_ID)?.remove();
      }
    };
  }, []);
}
