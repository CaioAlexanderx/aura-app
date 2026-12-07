// ============================================================
// AURA. — Ícones da conexão com o ChatGPT (07/12/2026)
//
// Os <symbol> do mockup aprovado (docs/mockups/chatgpt-conexao-aura.html),
// em traço, viewBox 24. Um só desenho para a página /conectar e para o bloco
// "Conexões com IA" de Configurações. react-native-svg: vale no web e no app.
// ============================================================
import React from "react";
import Svg, { Path, Rect, Circle } from "react-native-svg";

type Prim =
  | { t: "path"; d: string; w?: number }
  | { t: "rect"; x: number; y: number; w: number; h: number; rx?: number }
  | { t: "circle"; cx: number; cy: number; r: number; cheio?: boolean };

export const ICONES_IA: Record<string, Prim[]> = {
  ok: [{ t: "path", d: "m5 12.5 4.5 4.5L19 7.5", w: 2.6 }],
  okc: [{ t: "circle", cx: 12, cy: 12, r: 9.5 }, { t: "path", d: "m7.5 12.5 3 3 6-6.5", w: 2.2 }],
  warn: [{ t: "path", d: "M12 3 2.5 20h19L12 3Z" }, { t: "path", d: "M12 9.5v4.5M12 17.2h.01", w: 2.2 }],
  chat: [{ t: "path", d: "M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H11l-5 4v-4.2A2.5 2.5 0 0 1 4 13.5v-8Z" }, { t: "path", d: "M8.5 8h7M8.5 11.5h4.5" }],
  eye: [{ t: "path", d: "M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" }, { t: "circle", cx: 12, cy: 12, r: 3 }],
  lock: [{ t: "rect", x: 4.5, y: 10.5, w: 15, h: 10, rx: 2.5 }, { t: "path", d: "M8 10.5V7.5a4 4 0 0 1 8 0v3" }],
  vendas: [{ t: "path", d: "M6 3h12v18l-3-2-3 2-3-2-3 2V3ZM9 8h6M9 12h6" }],
  produtos: [{ t: "path", d: "M3 12V4h8l10 10-8 8L3 12Z" }, { t: "circle", cx: 8, cy: 9, r: 1.4, cheio: true }],
  clientes: [{ t: "circle", cx: 9, cy: 8, r: 3.5 }, { t: "path", d: "M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14.8c1.8.7 3 2.4 3.5 5.2" }],
  estoque: [{ t: "path", d: "M3.5 8 12 3.5 20.5 8v8L12 20.5 3.5 16V8ZM3.5 8l8.5 4.5L20.5 8M12 12.5v8" }],
  notas: [{ t: "path", d: "M6 3h8l4 4v14H6V3ZM14 3v4h4M9 12h6M9 16h4" }],
  financeiro: [{ t: "rect", x: 3, y: 6, w: 18, h: 13, rx: 2.5 }, { t: "path", d: "M3 10h18M15.5 14.5h2" }],
  receber: [{ t: "rect", x: 3.5, y: 5, w: 17, h: 15.5, rx: 2.5 }, { t: "path", d: "M3.5 9.5h17M8 3v4M16 3v4M8.5 14l2.2 2.2L15.5 12" }],
  relatorio: [{ t: "path", d: "M4 20V4M4 20h16M8.5 16v-5M13 16V7.5M17.5 16v-3" }],
  loja: [{ t: "path", d: "M4 9l1.5-5h13L20 9M4 9v11h16V9M4 9h16M9 20v-6h6v6" }],
  pause: [{ t: "path", d: "M9 6.5v11M15 6.5v11", w: 2.6 }],
  star: [{ t: "path", d: "m12 3.5 2.5 5.4 5.9.7-4.4 4 1.2 5.9L12 16.6l-5.2 2.9L8 13.6l-4.4-4 5.9-.7L12 3.5Z" }],
  x: [{ t: "path", d: "M7 7l10 10M17 7 7 17", w: 2.4 }],
  mail: [{ t: "rect", x: 3, y: 5, w: 18, h: 14, rx: 3 }, { t: "path", d: "m3 7 9 6 9-6" }],
  senha: [{ t: "rect", x: 4, y: 10, w: 16, h: 11, rx: 3 }, { t: "path", d: "M8 10V7a4 4 0 0 1 8 0v3" }],
};

export function IconeIa({ nome, size = 18, cor = "currentColor", espessura = 1.8 }: { nome: string; size?: number; cor?: string; espessura?: number }) {
  const prim = ICONES_IA[nome] || ICONES_IA.chat;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={cor} strokeWidth={espessura} strokeLinecap="round" strokeLinejoin="round">
      {prim.map((p, i) => p.t === "path"
        ? <Path key={i} d={p.d} strokeWidth={p.w || espessura} />
        : p.t === "rect"
          ? <Rect key={i} x={p.x} y={p.y} width={p.w} height={p.h} rx={p.rx} />
          : <Circle key={i} cx={p.cx} cy={p.cy} r={p.r} fill={p.cheio ? cor : "none"} stroke={p.cheio ? "none" : cor} />)}
    </Svg>
  );
}
