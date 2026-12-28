// ============================================================
// AURA. — Nota com cores e tamanhos: o que é um tamanho (28/12/2026)
//
// Adulto (PP ao EXGG, 34 ao 60), infantil (RN aos 8 anos, 1T a 8T, meses e
// anos), calçado (33/34) e tamanho único. Aqui só se diz o que um pedaço
// PODE ser; quem decide é o lerLinha, pelo conjunto da nota.
// ============================================================
import { compararTextoPtBr } from "@/utils/ordemDeTamanhos";

export type FamiliaDoTamanho = "rn" | "letra" | "bebe" | "numero" | "t" | "meses" | "anos" | "par" | "unico" | "outro";

export type TamanhoPossivel = {
  /** Como a grade mostra: "04" → "4", "3 MESES" → "3 meses". */
  texto: string;
  familia: FamiliaDoTamanho;
  /** Quanto o pedaço, sozinho, parece tamanho (0 a 60). */
  forca: number;
};

export function maiuscula(s: string): string {
  return String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase();
}

const LETRAS: Record<string, number> = {
  PP: 55, GG: 55, XG: 55, XXG: 55, XGG: 55, EG: 55, EGG: 55, EXG: 55, EXGG: 55, GGG: 55, XP: 45,
  XS: 50, XL: 50, XXL: 50, XXXL: 50, "2XL": 50, "3XL": 50, "4XL": 50,
  P: 30, M: 30, G: 30, S: 12, L: 12,
};
const BEBE: Record<string, true> = { PB: true, MB: true, GB: true, GGB: true };
const UNICO: Record<string, number> = { UNICO: 45, UNICA: 45, UNI: 25, TU: 40, U: 20 };

const numero = (s: string) => String(parseInt(s, 10));
const inteiro = (s: string) => parseInt(s, 10);

/** O tamanho que este pedaço (maiúsculo, sem acento) pode ser, ou null. */
export function tamanhoPossivel(k: string): TamanhoPossivel | null {
  if (!k || k.length > 14) return null;
  if (k === "RN") return { texto: "RN", familia: "rn", forca: 60 };
  if (LETRAS[k]) return { texto: k, familia: "letra", forca: LETRAS[k] };
  if (BEBE[k]) return { texto: k, familia: "bebe", forca: 14 };
  if (UNICO[k]) return { texto: "Único", familia: "unico", forca: UNICO[k] };
  if (/^G[1-6]$/.test(k)) return { texto: k, familia: "letra", forca: 20 };
  let m = /^0?(\d{1,2})T$/.exec(k);
  if (m && inteiro(m[1]) >= 1 && inteiro(m[1]) <= 12) return { texto: numero(m[1]) + "T", familia: "t", forca: 60 };
  m = /^(\d{1,2})[-/A](\d{1,2})\s?(M|MESES|MES)$/.exec(k);
  if (m && inteiro(m[1]) < inteiro(m[2]) && inteiro(m[2]) <= 36) return { texto: numero(m[1]) + "-" + numero(m[2]) + "M", familia: "meses", forca: 60 };
  m = /^(\d{1,2})\s?(MESES|MES)$/.exec(k);
  if (m && inteiro(m[1]) <= 36) return { texto: numero(m[1]) + (inteiro(m[1]) === 1 ? " mês" : " meses"), familia: "meses", forca: 60 };
  m = /^(\d{1,2})M$/.exec(k);
  if (m && [1, 2, 3, 6, 9, 12, 15, 18, 24, 36].includes(inteiro(m[1]))) return { texto: numero(m[1]) + (m[1] === "1" ? " mês" : " meses"), familia: "meses", forca: 16 };
  m = /^(\d{1,2})[-/A](\d{1,2})\s?(ANOS|A)$/.exec(k);
  if (m && inteiro(m[1]) < inteiro(m[2]) && inteiro(m[2]) <= 18) return { texto: numero(m[1]) + "-" + numero(m[2]) + " anos", familia: "anos", forca: 60 };
  m = /^(\d{1,2})\s?(ANOS|ANO)$/.exec(k);
  if (m && inteiro(m[1]) >= 1 && inteiro(m[1]) <= 18) return { texto: numero(m[1]) + (inteiro(m[1]) === 1 ? " ano" : " anos"), familia: "anos", forca: 60 };
  if (/^(PP|P|M|G|GG)[-/](P|M|G|GG|XG)$/.test(k)) return { texto: k, familia: "par", forca: 45 };
  m = /^(\d{1,2})([-/])(\d{1,2})$/.exec(k);
  if (m && k !== "3/4" && k !== "1/2" && k !== "1/4" && inteiro(m[1]) < inteiro(m[3]) && inteiro(m[3]) <= 60 && inteiro(m[3]) - inteiro(m[1]) <= 6) {
    return { texto: numero(m[1]) + m[2] + numero(m[3]), familia: "par", forca: 22 };
  }
  if (/^\d{1,2}$/.test(k) && inteiro(k) <= 60) return { texto: numero(k), familia: "numero", forca: k.length === 2 && k[0] === "0" ? 15 : 10 };
  return null;
}

/** O mesmo tamanho escrito de dois jeitos dá a mesma chave ("04" e "4", "0/3" e "0-3"). "2" e "2T" não. */
export function chaveDoTamanho(t: string | null | undefined): string {
  const k = maiuscula(String(t || "")).trim().replace(/\s+/g, "").replace(/\//g, "-").replace(/MESES$|MES$/, "M").replace(/ANOS$|ANO$/, "A").replace(/\b0+(?=\d)/g, "");
  return k === "UNICO" || k === "UNICA" || k === "TU" || k === "TAMANHOUNICO" ? "U" : k;
}

/** O número ou a letra por trás do tamanho ("2T", "2" e "2 anos" → "2"; "PB" → "P"; "0-3M" → "0-3"). */
function nucleo(chave: string): string {
  let m = /^(\d{1,2})[TA]?$/.exec(chave);
  if (m) return m[1];
  m = /^(\d{1,2}-\d{1,2})[MA]?$/.exec(chave);
  if (m) return m[1];
  m = /^(P|M|G|GG)B?$/.exec(chave);
  return m ? m[1] : "";
}

/** Dois tamanhos diferentes que podem ser o mesmo: só a lojista sabe. */
export function tamanhosParecidos(a: string, b: string): boolean {
  const ka = chaveDoTamanho(a), kb = chaveDoTamanho(b);
  if (ka === kb) return false;
  const n = nucleo(ka);
  return !!n && n === nucleo(kb);
}

const PESO_DA_LETRA: Record<string, number> = {
  XP: 49, PP: 50, XS: 50, P: 51, S: 51, PB: 51.2, M: 52, MB: 52.2, G: 53, L: 53, GB: 53.2, GG: 54, XL: 54, GGB: 54.2, XG: 55, GGG: 55.5,
  EG: 56, XXG: 56, XGG: 56, XXL: 56, "2XL": 56, EGG: 57, EXG: 57, XXXL: 57, "3XL": 57, EXGG: 58, "4XL": 58,
};

function peso(t: string): number {
  const k = chaveDoTamanho(t);
  if (k === "RN") return 0;
  if (k === "U") return 900;
  if (PESO_DA_LETRA[k] !== undefined) return PESO_DA_LETRA[k];
  if (/^G\d$/.test(k)) return 60 + Number(k[1]);
  let m = /^(\d+)(?:-\d+)?M$/.exec(k);
  if (m) return 5 + Number(m[1]) + (k.includes("-") ? 0.5 : 0);
  m = /^(PP|P|M|G|GG)-/.exec(k);
  if (m) return PESO_DA_LETRA[m[1]] + 0.5;
  m = /^(\d+(?:[.,]\d+)?)(T|A)?$/.exec(k);
  if (m) return 100 + parseFloat(m[1].replace(",", ".")) + (m[2] === "T" ? 0.3 : m[2] === "A" ? 0.6 : 0);
  m = /^(\d+)-\d+A?$/.exec(k);
  if (m) return 100 + Number(m[1]) + 0.1;
  return 500;
}

/** RN · meses · PP, P, M, G, GG… · 1, 1T, 2, 2T, 3… · o resto · único. */
export function compararNaGrade(a: string, b: string): number {
  return peso(a) - peso(b) || compararTextoPtBr(a, b);
}
export function ordenarGrade(ts: string[]): string[] {
  return [...ts].sort(compararNaGrade);
}

export type LadoDoTamanho = "bebe" | "infantil" | "unico";

/**
 * De que lado da fronteira fiscal o tamanho fica, dentro do modelo (parecer da
 * Célia, 28/12): bebê até o GG e o 1; do 2 em diante, infantil. Modelo sem
 * sinal de criança (P ao GG, 38 ao 46) não tem fronteira.
 */
export function ladoDoTamanho(t: string | null, doModelo: Array<string | null>): LadoDoTamanho {
  const deCrianca = doModelo.some((x) => {
    const k = chaveDoTamanho(x);
    if (k === "RN" || /^(P|M|G|GG)B$/.test(k) || /^\d+(-\d+)?[MTA]$/.test(k)) return true;
    const m = /^(\d+)(-\d+)?$/.exec(k);
    return !!m && Number(m[1]) <= 12;
  });
  if (!deCrianca || !t) return "unico";
  const k = chaveDoTamanho(t);
  if (k === "RN" || PESO_DA_LETRA[k] !== undefined || /^\d+(-\d+)?M$/.test(k)) return "bebe";
  const m = /^(\d+)(-\d+)?[TA]?$/.exec(k);
  if (!m) return "unico";
  return Number(m[1]) <= 1 ? "bebe" : "infantil";
}
