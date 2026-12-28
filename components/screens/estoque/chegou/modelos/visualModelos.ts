// ============================================================
// AURA. — Nota com cores e tamanhos: cores, fontes e estilo do mockup
//
// As variáveis do mockup aprovado em 28/12 (claro e escuro), com os mesmos
// nomes. O tema troca recarregando a página: escolher no carregamento do
// módulo é seguro (constants/colors).
//
// Fontes: vão em objeto simples, nunca em StyleSheet.create. A regra de fonte
// do painel vence a classe do react-native-web e perde para o estilo inline.
// ============================================================
import { useEffect } from "react";
import { Platform } from "react-native";
import { IS_DARK_MODE } from "@/constants/colors";
import { Fonts } from "@/constants/fonts";

export const WEB = Platform.OS === "web";

const CLARO = {
  bg2: "#fafbff", bg3: "#ffffff", bg4: "#e9e6f4",
  ink: "#18172b", ink2: "#3b3461", ink3: "#5f5683",
  line: "rgba(109,40,217,.22)", line2: "rgba(120,100,240,.34)", cel: "rgba(109,40,217,.13)",
  violet: "#7c3aed", violet3: "#6d28d9", violetD: "rgba(109,40,217,.07)",
  green: "#059669", greenT: "#047857", greenD: "rgba(5,150,105,.10)",
  red: "#dc2626", redT: "#b91c1c", redD: "rgba(220,38,38,.08)",
  amber: "#d97706", amberT: "#8a3c0b", amberD: "rgba(217,119,6,.13)",
  card: "#ffffff", vidro: "rgba(255,255,255,.96)", faixa: "rgba(109,40,217,.045)", pe: "rgba(243,240,251,.98)",
  brilho: "radial-gradient(ellipse at 0% 0%,rgba(124,58,237,.11),transparent 52%)",
  overlay: "rgba(24,16,60,.46)", folha: "#ffffff", folhaFundo: "rgba(24,16,60,.5)",
  sombra: "0 22px 54px -14px rgba(40,20,90,.34), 0 4px 14px rgba(40,20,90,.10)",
};
const ESCURO: typeof CLARO = {
  bg2: "#090c1a", bg3: "#0e1228", bg4: "#171b36",
  ink: "#f0edff", ink2: "rgba(226,221,255,.82)", ink3: "rgba(190,182,245,.74)",
  line: "rgba(255,255,255,.09)", line2: "rgba(120,100,240,.30)", cel: "rgba(255,255,255,.07)",
  violet: "#7c3aed", violet3: "#a78bfa", violetD: "rgba(124,58,237,.16)",
  green: "#34d399", greenT: "#34d399", greenD: "rgba(52,211,153,.12)",
  red: "#f87171", redT: "#f87171", redD: "rgba(248,113,113,.13)",
  amber: "#fbbf24", amberT: "#fbbf24", amberD: "rgba(251,191,36,.12)",
  card: "rgba(255,255,255,.035)", vidro: "rgba(14,18,40,.96)", faixa: "rgba(0,0,0,.2)", pe: "rgba(9,11,28,.98)",
  brilho: "radial-gradient(ellipse at 0% 0%,rgba(167,139,250,.17),transparent 52%)",
  overlay: "rgba(2,2,12,.64)", folha: "#0e1228", folhaFundo: "rgba(2,2,12,.62)",
  sombra: "0 24px 60px -10px rgba(0,0,0,.7)",
};

export const C = IS_DARK_MODE ? ESCURO : CLARO;

export const SERIFA: any = { fontFamily: Fonts.heading, fontWeight: "400" };
export const MONO: any = { fontFamily: Fonts.mono };

/** Texto comum: tamanho, cor, peso. */
export function t(tamanho: number, cor: string = C.ink, peso: string = "400", extra?: any): any {
  return { fontSize: tamanho, color: cor, fontWeight: peso, ...(extra || {}) };
}

/** Marca do contêiner: o anel de foco violeta e o campo que se edita no lugar. */
export const MARCA: any = { dataSet: { notaModelos: "1" } };
export const EDITA: any = { notaEdita: "1" };
/** Cartão fora da tela não custa pintura: nota de 300 itens rola solta. */
export const PINTA_SO_NA_TELA: any = WEB ? { contentVisibility: "auto", containIntrinsicSize: "auto 72px" } : null;

const ID = "aura-nota-modelos-css";

export function cssDosModelos(): string {
  return [
    "[data-nota-modelos] :focus { outline: none; }",
    "[data-nota-modelos] :focus-visible { outline: 2px solid " + C.violet + "; outline-offset: 1px; }",
    "[data-nota-modelos] input::placeholder { color: " + C.ink3 + "; opacity: .7; }",
    "[data-nota-edita]:hover, [data-nota-edita]:focus { background-color: " + C.bg4 + " !important; border-color: " + C.line + " !important; }",
    // No toque não há hover: o campo mostra que se edita com um traço embaixo.
    "@media (hover: none) { [data-nota-edita]:not(:focus) { border-bottom-color: " + C.line2 + " !important; } }",
  ].join("\n");
}

export function useEstiloDosModelos(): void {
  useEffect(() => {
    if (!WEB || typeof document === "undefined" || document.getElementById(ID)) return;
    const el = document.createElement("style");
    el.id = ID;
    el.textContent = cssDosModelos();
    document.head.appendChild(el);
  }, []);
}
