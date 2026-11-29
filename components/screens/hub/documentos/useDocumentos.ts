// ============================================================
// Hub — o que a gaveta pode mandar da cliente ligada à conversa (E6).
// GET /hub/conversations/:id/documentos. Servidor antigo (404) ou resposta fora do contrato:
// o retorno é null e as três ações (Comprovante, Carnê, Vale-troca) nem aparecem.
// ============================================================
import { useQuery } from "@tanstack/react-query";
import { hubApi, type HubDocumentos, type HubDocVenda } from "@/services/hubApi";

/** Aceita só o que o contrato descreve; o resto vira null. */
export function normalizarDocumentos(raw: any): HubDocumentos | null {
  if (!raw || typeof raw !== "object" || typeof raw.cliente !== "boolean") return null;
  const vendas: HubDocVenda[] = Array.isArray(raw.vendas)
    ? raw.vendas.filter((v: any) => v && typeof v.id === "string").slice(0, 10)
    : [];
  return { cliente: raw.cliente, vendas, carne: raw.carne && typeof raw.carne === "object" ? raw.carne : null };
}

export function useDocumentos(companyId: string, convId: string, ativo: boolean): HubDocumentos | null {
  const { data } = useQuery({
    queryKey: ["hub-documentos", companyId, convId],
    queryFn: () => hubApi.documentos(companyId, convId),
    enabled: ativo,
    staleTime: 30000,
    retry: false,
  });
  return ativo ? normalizarDocumentos(data) : null;
}

/** "30/11" de um ISO (data só ou data e hora). Data só não passa por fuso: "2026-11-30" é dia 30 em qualquer lugar. */
export function diaMesBR(iso: string | null | undefined): string {
  if (!iso) return "";
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso).trim());
  if (m) return `${m[3]}/${m[2]}`;
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
}

/** O prazo já passou? Data só vale até o fim do dia. */
export function prazoPassou(iso: string | null | undefined, agora: Date = new Date()): boolean {
  if (!iso) return false;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso).trim());
  const fim = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 23, 59, 59, 999) : new Date(iso);
  return !isNaN(fim.getTime()) && fim.getTime() < agora.getTime();
}

export const TEXTO_SEM_CADASTRO = "Ligue a conversa a uma cliente para mandar comprovante, carnê ou vale-troca.";
export const TEXTO_SEM_PARCELA = "Nenhuma parcela em aberto";

/** Por que o vale-troca de uma venda não sai (texto do contrato e dos ajustes), ou null se sai. */
export function motivoDoVale(v: HubDocVenda["vale"], agora: Date = new Date()): string | null {
  if (!v || v.disponivel) return null;
  if (v.ate && prazoPassou(v.ate, agora)) return `O prazo de troca acabou em ${diaMesBR(v.ate)}`;
  const m = String(v.motivo || "").trim();
  // O servidor pode mandar um código ("desligado") em vez de frase: só vale o que tem cara de frase.
  if (m && /\s/.test(m)) return m;
  return "O vale-troca está desligado nesta loja";
}

/** O Carnê está disponível? Sem a informação do servidor, não. */
export function carneDisponivel(d: HubDocumentos | null): boolean {
  return !!d?.cliente && !!d.carne && d.carne.disponivel === true;
}

/** O Vale-troca tem alguma compra que pode mandar? */
export function valeDisponivel(d: HubDocumentos | null): boolean {
  return !!d?.cliente && d.vendas.some((v) => v.vale?.disponivel === true);
}
