// ============================================================
// Hub — orçamentos na conversa (E10, 30/11/2026): regras puras da lista,
// da prévia e da conversa fechada. O texto vem pronto do servidor
// (Aura-backend: hubOrcamentos.js); aqui só se encaixa o que a lojista
// escreve junto, na mesma posição em que o servidor põe.
// ============================================================
import type { HubQuote } from "@/services/hubApi";

export const TITULO_PREVIA = (nome: string) => `É isto que ${nome} recebe`;
export const TEXTO_SEM_CADASTRO_ORC = "Ligue a conversa a uma cliente para ver os orçamentos dela.";
/** O contador aparece quando faltam poucas letras. */
export const PERTO_DO_LIMITE = 60;
/** "Enviado agora" vale por este tempo depois do envio. */
const AGORA_MS = 10 * 60 * 1000;

export function diaMes(iso?: string | null): string {
  const d = iso ? new Date(iso) : null;
  return d && !isNaN(d.getTime())
    ? d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" })
    : "";
}

/** A mesma montagem do servidor: antes, o que ela escreveu, fecho. */
export function juntar(antes?: string, complemento?: string, fecho?: string): string {
  return [antes, (complemento || "").trim(), fecho].filter(Boolean).join("\n\n");
}

/** "Orçamento 0012 · Camiseta (30) e mais 1" */
export function nomeDoOrcamento(q: HubQuote): string {
  const num = q.numero != null ? `Orçamento ${String(q.numero).padStart(4, "0")}` : "Orçamento";
  return [num, q.versao ? `versão ${q.versao}` : null, q.resumo || null].filter(Boolean).join(" · ");
}

/** Depois do ponto, em minúscula: "Enviado agora · vence em 07/12". */
const minusculo = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

export function situacao(q: HubQuote, agora = Date.now()): string {
  if (q.rascunho && q.origem !== "matcon") return "Rascunho · ainda não enviado";
  const vence = q.expires_at ? `Vence em ${diaMes(q.expires_at)}` : "Sem validade";
  if (q.rascunho) return `Ainda não enviado · ${minusculo(vence)}`;
  const enviado = q.sent_at ? new Date(q.sent_at).getTime() : NaN;
  if (Number.isFinite(enviado) && agora - enviado >= -60000 && agora - enviado < AGORA_MS) return `Enviado agora · ${minusculo(vence)}`;
  return vence;
}

/** Trechos em *negrito*, como o WhatsApp mostra. */
export function negritos(linha: string): { t: string; b: boolean }[] {
  return linha.split(/(\*[^*\n]+\*)/g).filter(Boolean).map((p) => (
    /^\*[^*\n]+\*$/.test(p) ? { t: p.slice(1, -1), b: true } : { t: p, b: false }
  ));
}

export function contador(texto: string, limite: number): { mostra: boolean; passou: boolean; frase: string } {
  const n = texto.trim().length;
  return { mostra: n > 0 && limite - n <= PERTO_DO_LIMITE, passou: n > limite, frase: `${n} de ${limite}` };
}
