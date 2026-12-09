// ============================================================
// useDojoLayout — régua ÚNICA de tamanho de tela do Aura Karatê
// (dojô e federação). #1520, 09/12/2026.
//
// Antes: cada tela/modal do Karatê chamava useWindowDimensions com a
// própria régua (700, 768, 820, 860, 880, 900…) — ~26 arquivos. Resultado:
// no mesmo celular, uma tela achava que era "larga" e a outra não.
//
// Agora todo mundo pergunta para cá:
//   • celular   (isPhone)   — largura < 600
//   • tablet    (isTablet)  — 600 a 1023
//   • computador(isDesktop) — 1024 em diante
//   • hasSidebar            — ≥ 768 no web: os shells trocam a barra de
//     baixo pela barra lateral (regra que já existia nos dois shells,
//     mantida para não mudar nada no computador).
//
// `gutter` é a margem lateral padrão das telas (16 no celular, 24 acima),
// e `cols(max)` diz quantas colunas uma grade de cartões deve ter.
// ============================================================
import { Platform, useWindowDimensions } from "react-native";

export const DOJO_BREAKPOINTS = {
  /** abaixo disso é celular */
  phone: 600,
  /** a partir disso os shells mostram a barra lateral (web) */
  sidebar: 768,
  /** a partir disso é computador */
  desktop: 1024,
} as const;

export type DojoLayout = {
  width: number;
  height: number;
  isPhone: boolean;
  isTablet: boolean;
  isDesktop: boolean;
  /** web ≥ 768: sidebar em vez de barra inferior */
  hasSidebar: boolean;
  /** margem lateral padrão das telas */
  gutter: number;
  /** colunas para grade de cartões, limitado a `max` */
  cols: (max?: number) => number;
};

/** Função pura (testável) por trás do hook. */
export function dojoLayoutFor(width: number, height = 0, os: string = Platform.OS): DojoLayout {
  const isPhone = width < DOJO_BREAKPOINTS.phone;
  const isDesktop = width >= DOJO_BREAKPOINTS.desktop;
  const isTablet = !isPhone && !isDesktop;
  const hasSidebar = os === "web" && width >= DOJO_BREAKPOINTS.sidebar;
  const base = isPhone ? 1 : isTablet ? 2 : 3;
  return {
    width,
    height,
    isPhone,
    isTablet,
    isDesktop,
    hasSidebar,
    gutter: isPhone ? 16 : 24,
    cols: (max = 3) => Math.max(1, Math.min(max, base)),
  };
}

export function useDojoLayout(): DojoLayout {
  const { width, height } = useWindowDimensions();
  return dojoLayoutFor(width, height);
}
