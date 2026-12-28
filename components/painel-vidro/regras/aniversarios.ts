// ============================================================
// AURA. — Aniversários da semana (saiu do antigo BirthdaysCard, 28/12/2026)
//
// Em "Todas as lojas" não há rota de aniversariantes: a lista sai de
// /me/customers, que já traz a data de cada cliente e a loja dela.
// ============================================================
import type { BirthdayCustomer } from "@/services/api";
import type { ConsolidatedCustomer } from "@/services/meAggregates";
import { DIAS_DA_SEMANA, ddmm, diaDaSemana, somarDias } from "@/components/calendario-financeiro/regras";

export type ConsolidatedBirthdayCustomer = BirthdayCustomer & { company_id: string | null; company_name: string | null };

/** Próximo aniversário, ignorando o ano. null sem data válida. */
export function proximoAniversario(birthDate: string | null | undefined, agora: number = Date.now()): { diasAte: number; isToday: boolean } | null {
  if (!birthDate) return null;
  const partes = String(birthDate).split("T")[0].split("-").map(Number);
  if (partes.length !== 3) return null;
  const [, mes, dia] = partes;
  if (!Number.isFinite(mes) || !Number.isFinite(dia) || mes < 1 || mes > 12 || dia < 1 || dia > 31) return null;
  const hoje = new Date(agora);
  const hojeZero = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate()).getTime();
  let proximo = new Date(hoje.getFullYear(), mes - 1, dia).getTime();
  if (proximo < hojeZero) proximo = new Date(hoje.getFullYear() + 1, mes - 1, dia).getTime();
  const diasAte = Math.round((proximo - hojeZero) / 864e5);
  return { diasAte, isToday: diasAte === 0 };
}

/** Quem faz aniversário nos próximos `days` dias, do mais perto ao mais longe. */
export function birthdaysFromConsolidatedCustomers(customers: ConsolidatedCustomer[], days: number, agora: number = Date.now()): ConsolidatedBirthdayCustomer[] {
  const out: ConsolidatedBirthdayCustomer[] = [];
  for (const c of customers || []) {
    const info = proximoAniversario(c.birth_date, agora);
    if (!info || info.diasAte > days) continue;
    out.push({
      id: c.id, name: c.name || "Cliente", phone: c.phone || null, email: c.email || null, birth_date: c.birth_date,
      total_purchases: c.visits ?? c.visit_count ?? 0, total_spent: c.total_spent ?? c.totalSpent ?? 0,
      days_until: info.diasAte, is_today: info.isToday,
      // Esta lista não diz quem pediu para não receber mensagem: a conversa só
      // abre dentro da loja da cliente, onde o dado vem certo.
      marketing_opt_out: undefined,
      company_id: c.company_id || null, company_name: c.company_name || null,
    });
  }
  return out.sort((a, b) => a.days_until - b.days_until);
}

/** Mesma régua de sempre: liberação da loja vence o plano; no consolidado, alguma loja com o plano. */
export function veAniversarios(p: { consolidado: boolean; company: any; lojas: { plan?: string | null }[] }): boolean {
  const doPlano = (plano: unknown) => plano === "negocio" || plano === "expansao";
  if (p.consolidado) return p.lojas.some((l) => doPlano(l.plan));
  if (!p.company) return false;
  const liberacao = (p.company.module_overrides || {}).clientes;
  return typeof liberacao === "boolean" ? liberacao : doPlano(p.company.plan);
}

/** "Faz aniversário hoje", "Faz aniversário quinta, 14/01". */
export function quandoFazAniversario(diasAte: number, hoje: string): string {
  if (diasAte <= 0) return "Faz aniversário hoje";
  const dia = somarDias(hoje, diasAte);
  return "Faz aniversário " + DIAS_DA_SEMANA[diaDaSemana(dia)] + ", " + ddmm(dia);
}

/** NOVO (fora do mockup): o texto que já vem escrito na conversa; a lojista muda antes de enviar. */
export function mensagemDeParabens(nome: string, loja: string): string {
  const primeiro = nome.trim().split(/\s+/)[0] || "";
  return "Oi" + (primeiro ? ", " + primeiro : "") + "! Feliz aniversário! Que seu novo ano seja cheio de saúde e alegria." + (loja ? " Um abraço de todos da " + loja + "." : "");
}
