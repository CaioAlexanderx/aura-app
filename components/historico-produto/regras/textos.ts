// Números, datas e quantidades do histórico, escritos como no mockup.
import { reais } from "@/components/calendario-financeiro/regras";
import { dataHoraSP, diaSP } from "@/utils/planilhaDeVendas";
import { fmtQty, normalizeUnit, qtdComUnidade } from "@/utils/matconUnits";

export { diaSP };

/** "R$ 189,90"; negativo, "− R$ 189,90". */
export const brl = (n: number): string => (n < 0 ? "− " : "") + reais(Math.abs(n));
export const num = (n: number): string => fmtQty(n);
/** "2,3" */
export const umaCasa = (n: number): string => (Math.round(n * 10) / 10).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Quem conta por unidade fala em peças; o resto usa a própria medida ("12,5 m²"). */
export function contaPorPeca(unidade: string | null | undefined): boolean {
  const u = normalizeUnit(unidade);
  return !u || u === "un" || u === "pç" || u === "pc";
}
/** "1 peça", "3 peças", "12,5 m²". */
export function pecas(n: number, unidade?: string | null): string {
  if (!contaPorPeca(unidade)) return qtdComUnidade(n, unidade);
  return num(n) + (n === 1 ? " peça" : " peças");
}

/** "13/12" */
export function diaCurto(iso: string): string {
  const d = iso.length === 10 ? iso : diaSP(iso);
  return d.slice(8, 10) + "/" + d.slice(5, 7);
}
/** "15h02" */
export const horaCurta = (iso: string): string => dataHoraSP(iso).slice(11, 16).replace(":", "h");
/** "29/11 a 28/12"; anos diferentes, "29/11/2025 a 28/12/2026". */
export function faixaCurta(de: string, ate: string): string {
  const ano = de.slice(0, 4) !== ate.slice(0, 4);
  const um = (d: string) => diaCurto(d) + (ano ? "/" + d.slice(0, 4) : "");
  return um(de) + " a " + um(ate);
}
/** "+2", "−1", "0" */
export const comSinal = (n: number): string => (n > 0 ? "+" + num(n) : n < 0 ? "−" + num(-n) : "0");
