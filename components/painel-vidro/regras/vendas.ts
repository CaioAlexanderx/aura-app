// ============================================================
// AURA. — Vendas no Painel: a linha de cada venda e as barras por hora
//
// As barras somam a mesma coisa que "Vendas de hoje" (/dashboard): só venda,
// sem troca, sem cancelada, pelo total. Lista cortada não vira gráfico.
// ============================================================
import { dataHoraSP, diaSP } from "@/utils/planilhaDeVendas";
import { normalizarMetodo, rotuloDaForma } from "@/components/screens/vendas/editarVendaUtils";

/** O que o Painel lê de /sales e de /me/sales. */
export type VendaDoPainel = {
  id: string;
  created_at: string;
  total_amount: number | string;
  net_amount?: number | string | null;
  type?: string | null;
  status?: string | null;
  payment_method?: string | null;
  customer?: { name?: string | null } | null;
  company_id?: string | null;
  company_name?: string | null;
};

export type LinhaDeVenda = {
  id: string;
  /** "14:32"; de outro dia, "11/01". */
  hora: string;
  quem: string;
  meio: string;
  valor: number;
  rota: string | null;
  aria: string;
  /** O jeito da venda: na hora, a prazo ou troca (cor e ícone). */
  jeito: "paga" | "prazo" | "troca";
};

const num = (v: unknown): number => Number(v) || 0;
export const horaSP = (iso: string): string => dataHoraSP(iso).slice(11, 16);
const ehVenda = (v: VendaDoPainel): boolean => (v.type || "sale") === "sale" && v.status !== "cancelled";

function valorDaVenda(v: VendaDoPainel): number {
  const trocou = v.type === "troca" || v.type === "devolucao";
  return trocou && v.net_amount != null ? num(v.net_amount) : num(v.total_amount);
}

export function linhaDeVenda(v: VendaDoPainel, hoje: string, consolidado: boolean): LinhaDeVenda {
  const dia = diaSP(v.created_at);
  const deHoje = dia === hoje;
  const hora = deHoje ? horaSP(v.created_at) : dia.slice(8, 10) + "/" + dia.slice(5, 7);
  const nome = (v.customer?.name || "").trim();
  const valor = valorDaVenda(v);
  const troca = v.type === "troca" || v.type === "devolucao";
  // "Misto" é a palavra que a lista de Vendas já usa.
  const prefixo = v.type === "devolucao" ? "Devolução" : "Troca";
  const quem = troca ? prefixo + (nome ? " · " + nome : "") : nome || "Venda no balcão";
  let meio = troca && valor === 0 ? "Sem diferença" : v.payment_method === "misto" ? "Misto" : v.payment_method ? rotuloDaForma(v.payment_method) : "";
  const jeito = troca ? "troca" as const : v.payment_method && normalizarMetodo(v.payment_method) === "crediario" ? "prazo" as const : "paga" as const;
  if (jeito === "prazo") meio += " · a receber";
  if (consolidado && v.company_name) meio = meio ? meio + " · " + v.company_name : v.company_name;
  const loja = consolidado && v.company_id ? "&loja=" + encodeURIComponent(v.company_id) : "";
  return {
    id: v.id, hora, quem, meio, valor, jeito,
    rota: "/vendas?venda=" + encodeURIComponent(v.id) + loja,
    aria: "Abrir a venda " + (deHoje ? "das " : "de ") + hora + ", " + quem,
  };
}

export type Barra = { rotulo: string; valor: number; atual: boolean; melhor?: boolean };

/** Marca a melhor barra. Quando a melhor é a de agora, ela já está em destaque. */
export function comMelhor(barras: Barra[]): Barra[] {
  const maior = Math.max(0, ...barras.map((b) => b.valor));
  const i = barras.findIndex((b) => b.valor === maior);
  return maior > 0 && !barras[i].atual ? barras.map((b, j) => (j === i ? { ...b, melhor: true } : b)) : barras;
}

/** Uma barra por hora, da primeira venda até agora. null com a lista cortada. */
export function barrasPorHora(vendas: VendaDoPainel[], total: number, agora: Date): { barras: Barra[]; pico: string | null } | null {
  if (total > vendas.length) return null;
  const agoraIso = agora.toISOString();
  const hoje = diaSP(agoraIso);
  const soma: Record<number, number> = {};
  for (const v of vendas) {
    if (!ehVenda(v) || diaSP(v.created_at) !== hoje) continue;
    const h = Number(horaSP(v.created_at).slice(0, 2));
    soma[h] = (soma[h] || 0) + num(v.total_amount);
  }
  const horas = Object.keys(soma).map(Number);
  if (horas.length === 0) return null;
  const horaAgora = Number(horaSP(agoraIso).slice(0, 2));
  const de = Math.min(...horas), ate = Math.max(horaAgora, ...horas);
  const barras: Barra[] = [];
  for (let h = de; h <= ate; h++) barras.push({ rotulo: String(h), valor: soma[h] || 0, atual: h === horaAgora });
  const pico = horas.reduce((a, b) => (soma[b] > soma[a] ? b : a));
  return { barras, pico: pico + " horas" };
}

/** As vendas que apareceram no alto da lista desde a última leitura. Lista que estava vazia é abertura, não venda nova. */
export function vendasQueChegaram(antes: string[], agora: string[]): string[] {
  if (!antes.length) return [];
  const conhecida = agora.findIndex((id) => antes.includes(id));
  return conhecida < 0 ? agora : agora.slice(0, conhecida);
}
