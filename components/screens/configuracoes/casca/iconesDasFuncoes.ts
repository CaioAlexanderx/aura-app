// Ícones dos cartões de Funções da loja: os desenhos do quadro (viewBox 24, traço).
import type { PrimitivaDeIcone } from "./grupos";

export const ICONES_DAS_FUNCOES = {
  crediario: [{ t: "rect", x: 3, y: 5, w: 18, h: 14, rx: 2 }, { t: "path", d: "M3 10h18M7 15h4" }] as PrimitivaDeIcone[],
  condicional: [{ t: "path", d: "M6 7h12l-1 13H7L6 7z" }, { t: "path", d: "M9 7a3 3 0 0 1 6 0" }] as PrimitivaDeIcone[],
  frete: [{ t: "path", d: "M3 7h11v9H3zM14 10h4l3 3v3h-7" }, { t: "circle", cx: 7, cy: 18, r: 1.8 }, { t: "circle", cx: 17, cy: 18, r: 1.8 }] as PrimitivaDeIcone[],
  comandas: [{ t: "path", d: "M6 3h12v18l-3-2-3 2-3-2-3 2V3z" }, { t: "path", d: "M9 8h6M9 12h6" }] as PrimitivaDeIcone[],
  os: [{ t: "path", d: "M14.7 6.3a4 4 0 0 0-5.4 5.4L4 17l3 3 5.3-5.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.5-.5-.5-2.5 2.5-2.5z" }] as PrimitivaDeIcone[],
  otica: [{ t: "circle", cx: 6.5, cy: 14, r: 3.5 }, { t: "circle", cx: 17.5, cy: 14, r: 3.5 }, { t: "path", d: "M10 14h4M3 14l1.5-6M21 14l-1.5-6" }] as PrimitivaDeIcone[],
  matcon: [{ t: "path", d: "M3 21h18M5 21V9l7-5 7 5v12M9 21v-6h6v6" }] as PrimitivaDeIcone[],
  // 18/12/2026 (perfumaria, fase 1): calendário da validade.
  validade: [{ t: "rect", x: 3, y: 5, w: 18, h: 16, rx: 2 }, { t: "path", d: "M3 10h18M8 3v4M16 3v4M9 15l2 2 4-4" }] as PrimitivaDeIcone[],
  // 18/12/2026 (Perfumaria, fase 2): caixa de presente.
  kits: [{ t: "rect", x: 3, y: 8, w: 18, h: 5, rx: 1 }, { t: "path", d: "M5 13v8h14v-8M12 8v13M12 8C10 4 7 4 7 6.5S10 8 12 8zM12 8c2-4 5-4 5-1.5S14 8 12 8z" }] as PrimitivaDeIcone[],
  // 18/12/2026 (Perfumaria, fase 3): gota do decant.
  decants: [{ t: "path", d: "M12 2.7l5.7 5.6a8 8 0 1 1-11.3 0z" }] as PrimitivaDeIcone[],
};
