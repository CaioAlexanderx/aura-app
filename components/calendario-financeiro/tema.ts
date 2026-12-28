// Cores e ícones do Calendário do Financeiro (mockup aprovado em 28/12/2026).
// O que já existe no tema do app sai de Colors; aqui ficam só os tons que o
// calendário precisa a mais: texto escuro o bastante sobre o fundo colorido.
import { Colors, IS_DARK_MODE } from "@/constants/colors";
import type { TomDoCalendario, TomDoSelo } from "./regras";

export const T = IS_DARK_MODE ? {
  linha: "rgba(255,255,255,0.09)", linhaForte: "rgba(120,100,240,0.30)", casa: "rgba(255,255,255,0.07)",
  violetaD: "rgba(124,58,237,0.16)", verde: "#34d399", verdeT: "#34d399", verdeD: "rgba(52,211,153,0.12)",
  vermelho: "#f87171", vermelhoT: "#f87171", vermelhoD: "rgba(248,113,113,0.13)",
  ambarT: "#fbbf24", ambarD: "rgba(251,191,36,0.12)", credT: "#c4b5fd", credD: "rgba(124,58,237,0.22)",
  fora: "rgba(255,255,255,0.02)", hoje: "rgba(124,58,237,0.16)", campo: "#171b36",
  tinta2: "rgba(226,221,255,0.82)", tinta3: "rgba(190,182,245,0.74)", apagado: "rgba(190,182,245,0.45)",
  sombra: "0 24px 60px -10px rgba(0,0,0,.7)",
} : {
  linha: "rgba(109,40,217,0.22)", linhaForte: "rgba(120,100,240,0.34)", casa: "rgba(109,40,217,0.13)",
  violetaD: "rgba(109,40,217,0.07)", verde: "#059669", verdeT: "#047857", verdeD: "rgba(5,150,105,0.10)",
  vermelho: "#dc2626", vermelhoT: "#b91c1c", vermelhoD: "rgba(220,38,38,0.08)",
  ambarT: "#8a3c0b", ambarD: "rgba(217,119,6,0.13)", credT: "#6d28d9", credD: "rgba(109,40,217,0.10)",
  fora: "rgba(109,40,217,0.035)", hoje: "rgba(124,58,237,0.08)", campo: "#e9e6f4",
  tinta2: "#3b3461", tinta3: "#5f5683", apagado: "rgba(95,86,131,0.45)",
  sombra: "0 22px 54px -14px rgba(40,20,90,.34),0 4px 14px rgba(40,20,90,.10)",
};

export const ICONES = {
  sai: "M7 17L17 7 M8 7h9v9",
  entra: "M17 7L7 17 M16 17H7V8",
  crediario: "M19 5L5 19 M6.5 9a2.5 2.5 0 100-5 2.5 2.5 0 000 5z M17.5 20a2.5 2.5 0 100-5 2.5 2.5 0 000 5z",
  ok: "M20 6L9 17l-5-5",
  alerta: "M12 3.5v11 M12 20.5h.01",
  sino: "M18 8a6 6 0 00-12 0c0 7-3 9-3 9h18s-3-2-3-9 M13.73 21a2 2 0 01-3.46 0",
  mais: "M12 5v14 M5 12h14",
  seta: "M9 18l6-6-6-6",
} as const;
export type NomeDoIcone = keyof typeof ICONES;

/** Cada situação tem cor E ícone: a cor sozinha não diz nada para todo mundo. */
export const TONS: Record<TomDoCalendario, { fundo: string; cor: string; nome: string; borda: string; icone: NomeDoIcone; ponto: string }> = {
  pagar: { fundo: T.ambarD, cor: T.ambarT, nome: Colors.ink, borda: "transparent", icone: "sai", ponto: Colors.amber },
  receber: { fundo: T.verdeD, cor: T.verdeT, nome: Colors.ink, borda: "transparent", icone: "entra", ponto: T.verde },
  crediario: { fundo: T.credD, cor: T.credT, nome: Colors.ink, borda: "transparent", icone: "crediario", ponto: T.credT },
  atraso: { fundo: T.vermelhoD, cor: T.vermelhoT, nome: T.vermelhoT, borda: T.vermelho, icone: "alerta", ponto: T.vermelho },
  feito: { fundo: "transparent", cor: T.tinta3, nome: T.tinta3, borda: T.casa, icone: "ok", ponto: T.apagado },
};

export const SELOS: Record<TomDoSelo, { fundo: string; cor: string }> = {
  atraso: { fundo: T.vermelhoD, cor: T.vermelhoT },
  breve: { fundo: T.ambarD, cor: T.ambarT },
  neutro: { fundo: T.campo, cor: T.tinta2 },
  feito: { fundo: T.verdeD, cor: T.verdeT },
};
