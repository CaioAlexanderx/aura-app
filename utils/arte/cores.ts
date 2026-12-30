// As cores da arte. Sem cor escolhida pela loja, as do mockup (linho, tinta e
// terra). Com cor, a mesma receita: fundo bem claro, letra escura e o selo na
// cor da loja, escurecida até a letra branca ficar legível.

export type CoresDaArte = { fundo: string; tinta: string; apoio: string; selo: string; noSelo: string; fio: string };

export const NEUTRAS: CoresDaArte = {
  fundo: "#f3ebe0", tinta: "#3a2a22", apoio: "#5d4a40", selo: "#b4543a", noSelo: "#ffffff", fio: "rgba(58,42,34,.14)",
};

/** A cor que o Canal Digital grava sozinho: é a da Aura, não uma escolha da loja. */
const PADRAO_DA_AURA = "#7c3aed";

type Rgb = [number, number, number];

export function lerHex(v: unknown): Rgb | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(typeof v === "string" ? v.trim() : "");
  if (!m) return null;
  const h = m[1].length === 3 ? m[1].replace(/./g, "$&$&") : m[1];
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as Rgb;
}
const hex = (c: Rgb) => "#" + c.map((n) => Math.round(n).toString(16).padStart(2, "0")).join("");
const misturar = (a: Rgb, b: Rgb, quanto: number): Rgb => a.map((n, i) => n + (b[i] - n) * quanto) as Rgb;

function luz([r, g, b]: Rgb): number {
  const f = (n: number) => { const s = n / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
/** Contraste entre duas cores (WCAG): 4,5 é o mínimo para texto. */
export function contraste(a: string, b: string): number {
  const [x, y] = [lerHex(a), lerHex(b)].map((c) => luz(c || [0, 0, 0]));
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

const BRANCO: Rgb = [255, 255, 255];
const PRETO: Rgb = [20, 16, 18];

function escurecerAte(cor: Rgb, contra: string, minimo: number): string {
  let q = 0;
  while (q < 1 && contraste(hex(misturar(cor, PRETO, q)), contra) < minimo) q += 0.05;
  return hex(misturar(cor, PRETO, Math.min(1, q)));
}

export function coresDaArte(corDaLoja?: string | null): CoresDaArte {
  const cor = lerHex(corDaLoja);
  if (!cor || hex(cor) === PADRAO_DA_AURA) return NEUTRAS;
  const fundo = hex(misturar(cor, BRANCO, 0.88));
  const tinta = escurecerAte(misturar(cor, PRETO, 0.7), fundo, 9);
  const [r, g, b] = lerHex(tinta) as Rgb;
  return {
    fundo, tinta,
    apoio: escurecerAte(misturar(lerHex(tinta) as Rgb, lerHex(fundo) as Rgb, 0.25), fundo, 5),
    selo: escurecerAte(cor, "#ffffff", 4.5),
    noSelo: "#ffffff",
    fio: `rgba(${r},${g},${b},.14)`,
  };
}
