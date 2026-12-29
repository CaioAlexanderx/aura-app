// O cabeçalho do Painel: a loja e o dia, e a frase de como vai o dia.
import { dataLonga, plural } from "@/components/calendario-financeiro/regras";

export function metaDoPainel(p: { loja: string; consolidado: boolean; nLojas: number; hoje: string }): string {
  return (p.consolidado ? plural(p.nLojas, "loja", "lojas") : p.loja || "Sua loja") + " · " + dataLonga(p.hoje);
}

export function fraseDoDia(p: { valor: string; n: number; consolidado: boolean; nLojas: number }): string {
  if (p.n <= 0) return "Ainda sem vendas hoje.";
  const base = p.valor + " em " + plural(p.n, "venda", "vendas") + " hoje";
  return p.consolidado ? base + ", somando as " + p.nLojas + " lojas." : base + ".";
}
