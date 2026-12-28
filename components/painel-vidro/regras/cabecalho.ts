// O cabeçalho do Painel: a loja e o dia, e a frase de como vai o dia.
import { dataLonga, plural } from "@/components/calendario-financeiro/regras";

export function metaDoPainel(p: { loja: string; consolidado: boolean; nLojas: number; hoje: string }): string {
  return (p.consolidado ? plural(p.nLojas, "loja", "lojas") : p.loja || "Sua loja") + " · " + dataLonga(p.hoje);
}

/** "há 12 minutos", "há 1 hora", "agora mesmo". null sem horário que valha. */
export function haQuanto(iso: string | null | undefined, agora: number): string | null {
  const t = iso ? new Date(iso).getTime() : NaN;
  if (!Number.isFinite(t)) return null;
  const min = Math.floor((agora - t) / 60000);
  if (min < 1) return "agora mesmo"; // NOVO (fora do mockup)
  if (min < 60) return "há " + plural(min, "minuto", "minutos");
  return "há " + plural(Math.floor(min / 60), "hora", "horas"); // NOVO (fora do mockup)
}

export function fraseDoDia(p: {
  valor: string; n: number; ultimaEm?: string | null; agora: number; consolidado: boolean; nLojas: number;
}): string {
  if (p.n <= 0) return "Ainda sem vendas hoje.";
  const base = p.valor + " em " + plural(p.n, "venda", "vendas") + " hoje";
  if (p.consolidado) return base + ", somando as " + p.nLojas + " lojas.";
  const ha = haQuanto(p.ultimaEm, p.agora);
  return base + "." + (ha ? " A última saiu " + ha + "." : "");
}
