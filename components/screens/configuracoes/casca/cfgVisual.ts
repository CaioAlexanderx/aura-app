// ============================================================
// Configurações: tokens da linguagem de vidro (PR A, 29/11/2026)
//
// Os tokens EXATOS do cfg.css do canvas aprovado ("Configurações · organização
// nova"), escuro e claro. Tema por IS_DARK_MODE no carregamento do módulo (o
// app troca de tema recarregando a página). Reaproveita do WhatsApp o que serve
// (fontes, modo leve e movimento reduzido, em waVisual) sem alterar aquele
// arquivo. No web, gradiente, blur e sombra vão por estilo web (`as any`) com
// fundo sólido de reserva; fora do web só vale o que o RN entende.
// ============================================================
import { useEffect } from "react";
import { IS_DARK_MODE } from "@/constants/colors";
import { MONO, SANS, WEB, modoLeve, useWaFontes, useWaQuedas } from "@/components/whatsapp/waVisual";

export { MONO, SANS, WEB, modoLeve };
export const ESCURO = IS_DARK_MODE;

// cfg.css, ".app" e ".app.claro"
export const C = ESCURO
  ? {
      bg: "#04020f", ink: "#f3efff", ink2: "rgba(226,219,255,.82)", ink3: "rgba(184,172,223,.86)",
      acc: "#c4b5fd", acc2: "#9a6cf7", line: "rgba(255,255,255,.08)", line2: "rgba(255,255,255,.14)",
      g1: "rgba(255,255,255,.13)", g2: "rgba(255,255,255,.04)", gb: "rgba(255,255,255,.17)", hi: "rgba(255,255,255,.32)",
      gsh: "0 30px 80px rgba(3,0,20,.6)", d1: "rgba(255,255,255,.07)", d2: "rgba(255,255,255,.025)", db: "rgba(255,255,255,.12)",
      solid: "rgba(22,14,52,.94)", fld: "rgba(9,6,26,.55)", fldb: "rgba(255,255,255,.16)", ok: "#6ee7b7", warn: "#fcd34d", erro: "#fca5a5",
      sw: "rgba(255,255,255,.12)", swb: "rgba(255,255,255,.2)", swon: "rgba(167,139,250,.6)", knob: "#cfc7ef",
      sel: "rgba(167,139,250,.16)", selb: "rgba(196,181,253,.5)", chip: "rgba(167,139,250,.16)", chipt: "#e9e3ff",
      spot: "rgba(139,92,246,.42)", ring: "#c4b5fd",
      hgrad: "linear-gradient(172deg,#fff 0%,#f3efff 24%,#cbc1ea 46%,#efeafc 56%,#a898d3 72%,#f3efff 88%,#c4b5fd 100%)",
      // reserva sem gradiente (fora do web) e modo leve
      solidLeve: "#161324", solidLeveGrad: "linear-gradient(160deg,#1f1a30,#0d0b18)",
    }
  : {
      bg: "#f5f3fb", ink: "#17132b", ink2: "rgba(30,24,62,.8)", ink3: "rgba(52,45,92,.74)",
      acc: "#6d28d9", acc2: "#7c3aed", line: "rgba(23,19,43,.08)", line2: "rgba(23,19,43,.14)",
      g1: "rgba(255,255,255,.92)", g2: "rgba(255,255,255,.7)", gb: "rgba(124,58,237,.16)", hi: "rgba(255,255,255,1)",
      gsh: "0 24px 60px rgba(60,30,140,.12)", d1: "rgba(255,255,255,.8)", d2: "rgba(255,255,255,.55)", db: "rgba(23,19,43,.1)",
      solid: "#ffffff", fld: "#ffffff", fldb: "rgba(23,19,43,.18)", ok: "#047857", warn: "#a16207", erro: "#b91c1c",
      sw: "rgba(23,19,43,.12)", swb: "rgba(23,19,43,.18)", swon: "#7c3aed", knob: "#ffffff",
      sel: "rgba(124,58,237,.08)", selb: "rgba(124,58,237,.4)", chip: "rgba(124,58,237,.1)", chipt: "#5b21b6",
      spot: "rgba(167,139,250,.32)", ring: "#7c3aed",
      hgrad: "linear-gradient(172deg,#17132b 0%,#2e2457 40%,#5b4b9a 70%,#17132b 100%)",
      solidLeve: "#ffffff", solidLeveGrad: "",
    };

/**
 * Pêssego de aviso do mockup das Conexões com IA (escuro) e o equivalente
 * legível no claro. Mora aqui para servir também fora da casca (mensalidade
 * em aberto no checkout, em Planos, no Painel e em Plano e conta).
 */
export const AVISO_CFG = ESCURO
  ? { tinta: "#f6d9c2", forte: "#fff", linha: "rgba(240,191,154,.45)", borda: "rgba(240,191,154,.4)", fundo: "rgba(240,191,154,.10)", topo: "rgba(240,191,154,.28)" }
  : { tinta: "#9a3412", forte: "#7c2d12", linha: "rgba(194,65,12,.4)", borda: "rgba(194,65,12,.35)", fundo: "rgba(251,146,60,.10)", topo: "rgba(194,65,12,.22)" };

// ── Superfícies (.glass .bf / .dry / .solid) ─────────────────────────
export type Variante = "glass" | "dry" | "solid";

/** Placa de vidro, seca ou sólida. Modo leve: o vidro vira a superfície sólida equivalente, sem desfoque. */
export function superficie(v: Variante, raio: number): any {
  const base: any = { borderRadius: raio, borderWidth: 1 };
  const leve = modoLeve();
  if (v === "glass") {
    if (leve) {
      return { ...base, borderColor: C.gb, backgroundColor: C.solidLeve, ...(WEB ? { ...(C.solidLeveGrad ? { backgroundImage: C.solidLeveGrad } : {}), boxShadow: `${C.gsh}, inset 0 1px 0 ${C.hi}` } : {}) };
    }
    return {
      ...base, borderColor: C.gb, backgroundColor: ESCURO ? "rgba(10,6,28,.35)" : "rgba(255,255,255,.82)",
      ...(WEB ? {
        backgroundImage: `linear-gradient(160deg,${C.g1},${C.g2})`,
        backdropFilter: "blur(24px) saturate(165%)", WebkitBackdropFilter: "blur(24px) saturate(165%)",
        boxShadow: `${C.gsh}, inset 0 1px 0 ${C.hi}`,
      } : {}),
    };
  }
  if (v === "dry") {
    return {
      ...base, borderColor: C.db, backgroundColor: ESCURO ? "rgba(255,255,255,.05)" : "rgba(255,255,255,.55)",
      ...(WEB ? { backgroundImage: `linear-gradient(160deg,${C.d1},${C.d2})` } : {}),
    };
  }
  return {
    ...base, borderColor: C.gb, backgroundColor: leve ? C.solidLeve : C.solid,
    ...(WEB ? { ...(leve && C.solidLeveGrad ? { backgroundImage: C.solidLeveGrad } : {}), boxShadow: `${C.gsh}, inset 0 1px 0 ${C.hi}` } : {}),
  };
}

// ── Texto ────────────────────────────────────────────────────────────
export function tx(tamanho: number, cor: string = C.ink, peso: any = "400", extra?: any): any {
  return { fontFamily: SANS, fontSize: tamanho, color: cor, fontWeight: peso, lineHeight: Math.round(tamanho * 1.3), ...extra };
}

/** .meta: DM Mono, caixa alta, espaçada. */
export function estiloMeta(tamanho = 12): any {
  return { fontFamily: MONO, fontWeight: "500", fontSize: tamanho, letterSpacing: tamanho * 0.14, textTransform: "uppercase", color: C.ink3, lineHeight: Math.round(tamanho * 1.5) };
}

/** .ttl: título com o gradiente do tema e o ponto violeta (o ponto é um <Text> à parte). */
export function estiloTitulo(tamanho: number): any {
  return {
    fontFamily: SANS, fontWeight: "800", fontSize: tamanho, lineHeight: tamanho, letterSpacing: -tamanho * 0.045,
    // A perna do "j" e do "ç" fica fora da linha de altura 1: o recorte do gradiente precisa dela.
    paddingBottom: Math.round(tamanho * 0.14), marginBottom: -Math.round(tamanho * 0.14),
    ...(WEB
      ? { backgroundImage: C.hgrad, backgroundSize: "100% 220%", WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent", WebkitTextFillColor: "transparent", animation: SEM_ANIMACAO ? undefined : "cfg-brilho .6s .3s cubic-bezier(.4,0,.2,1) backwards" }
      : { color: C.ink }),
  };
}
export const ESTILO_PONTO: any = { color: C.acc2, ...(WEB ? { WebkitTextFillColor: C.acc2 } : {}) };

// ── Movimento e CSS da casca (um <style> só, enquanto a tela está aberta) ──
const SEM_ANIMACAO = WEB && (() => { try { return !!(typeof window !== "undefined" && window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches); } catch { return false; } })();
export const SEM_MOVIMENTO_CFG = SEM_ANIMACAO;
/** Aparelho de toque (ponteiro grosso): alvos de 44 px. No mouse, as medidas do quadro. */
export const TOQUE = WEB && (() => { try { return !!(typeof window !== "undefined" && window.matchMedia && window.matchMedia("(pointer: coarse)").matches); } catch { return false; } })();
export function alvo(medida: number): number { return TOQUE ? Math.max(44, medida) : medida; }
export const ANIMA = WEB && !SEM_ANIMACAO;
/** .rise: entra subindo; atraso opcional (s). */
export function animaRise(atraso = 0): any {
  return ANIMA ? { animation: `cfg-rise .45s cubic-bezier(.2,.7,.2,1) ${atraso}s backwards` } : {};
}

const CSS = `
@keyframes cfg-brilho{from{background-position:0 100%}to{background-position:0 0}}
@keyframes cfg-rise{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
[data-cfg-root] :focus{outline:none}
[data-cfg-root] :focus-visible{outline:2px solid ${C.ring}!important;outline-offset:2px}
[data-cfg-root] input[type=search]::-webkit-search-cancel-button{display:none}
[data-cfg-root] ::placeholder{color:${C.ink3}}
[data-cfg-chips]{scrollbar-width:none}
[data-cfg-chips]::-webkit-scrollbar{display:none}
@media (prefers-reduced-motion:reduce){[data-cfg-root] *{animation:none!important;transition:none!important}}
`;

/** Fontes, quedas (modo leve) e o CSS da casca. Uma vez, na casca. */
export function useCfgBase(): void {
  useWaFontes();
  useWaQuedas();
  useEffect(() => {
    if (!WEB || typeof document === "undefined") return;
    let el: HTMLStyleElement | null = null;
    try {
      if (!document.getElementById("cfg-css")) {
        el = document.createElement("style");
        el.id = "cfg-css";
        el.textContent = CSS;
        document.head.appendChild(el);
      }
    } catch { /* sem animação */ }
    return () => { try { el?.parentNode?.removeChild(el); } catch { /* ok */ } };
  }, []);
}

/** Fundo da casca: o --bg do tema e, no claro, o mesmo degradê do WhatsApp. */
export const FUNDO_DA_CASCA: any = {
  backgroundColor: C.bg,
};

/** Os dois brilhos violeta atrás da tela (.spot). */
export function estiloSpot(st: any): any {
  return WEB
    ? { position: "absolute", borderRadius: 9999, backgroundImage: `radial-gradient(closest-side,${C.spot},rgba(124,58,237,0))`, ...st }
    : { display: "none" };
}
