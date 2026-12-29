// ============================================================
// AURA. — "18% contra a terça passada" (29/12/2026)
//
// O servidor manda as vendas do período de antes ATÉ A MESMA HORA de agora
// (services/comparacaoDeVendas.js). Sem esse número, ou sem venda antes, não há
// o que comparar e o selo não existe.
// ============================================================
import { DIAS_DA_SEMANA, NOMES_DOS_MESES, diaDaSemana } from "@/components/calendario-financeiro/regras";
import { daysInMonth } from "@/components/screens/dashboard/types";
import type { Tom } from "../tons";

export type SeloDoPainel = { tom: Tom; seta: "sobe" | "desce" | null; texto: string };

/** Acima disto a porcentagem não diz nada (loja que estava quase parada). */
const MAIOR_QUE_CABE = 999;

export function comparar(agora: number | null | undefined, antes: number | null | undefined): SeloDoPainel | null {
  if (!agora || !antes || agora <= 0 || antes <= 0) return null;
  const p = Math.round(((agora - antes) / antes) * 100);
  if (p > MAIOR_QUE_CABE) return null;
  if (p === 0) return { tom: "neutro", seta: null, texto: "Igual" };
  return { tom: p > 0 ? "bom" : "ruim", seta: p > 0 ? "sobe" : "desce", texto: Math.abs(p) + "%" };
}

/** Contra o quê: "a terça passada", "o sábado passado", "os 7 dias antes", "dezembro até o dia 12". */
export function periodoDeAntes(periodo: "hoje" | "semana" | "mes", hoje: string): string {
  if (periodo === "semana") return "os 7 dias antes";
  if (periodo === "hoje") {
    const d = diaDaSemana(hoje);
    return (d === 0 || d === 6 ? "o " : "a ") + DIAS_DA_SEMANA[d] + (d === 0 || d === 6 ? " passado" : " passada");
  }
  const [ano, mes, dia] = hoje.split("-").map(Number);
  const antes = mes === 1 ? { ano: ano - 1, mes: 12 } : { ano, mes: mes - 1 };
  const nome = NOMES_DOS_MESES[antes.mes - 1];
  // Mês mais curto entra inteiro.
  return dia > daysInMonth(antes.ano, antes.mes) ? nome : nome + " até o dia " + dia;
}

/** O pedaço depois do selo: "contra a terça passada"; no empate, "à terça passada". */
export function contraQuem(selo: SeloDoPainel, antes: string): string {
  if (selo.seta) return "contra " + antes;
  if (antes.startsWith("a ")) return "à " + antes.slice(2);
  if (antes.startsWith("o ") || antes.startsWith("os ")) return "a" + antes;
  return "a " + antes;
}
