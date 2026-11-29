// ============================================================
// Hub — mais de uma pessoa atendendo (E6).
// Regras puras, sem tela: quando os atendentes aparecem, de quem é a conversa,
// o que a linha da lista e o cabeçalho dizem, e o nome em cada mensagem.
//
// Nome sem gênero suposto: nunca "com a" nem "com o"; sempre "com Júlia".
// Loja com menos de duas pessoas com acesso (ou servidor que não manda `atendentes`):
// nada daqui aparece e a tela fica como sempre foi.
// ============================================================
import type { HubConversation, HubMessage } from "@/services/hubApi";

/** O servidor manda `atendentes: n`; só com n >= 2 a tela mostra dono, filtros e nome em mensagem. */
export function temAtendentes(n: unknown): boolean {
  return typeof n === "number" && isFinite(n) && n >= 2;
}

export function primeiroNome(nome: string | null | undefined): string {
  return String(nome || "").trim().split(/\s+/)[0] || "";
}

const semAcento = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export type DonoDaConversa =
  | { tipo: "eu" }
  | { tipo: "outro"; nome: string }
  | { tipo: "ninguem" };

/** De quem é a conversa. A Aurinha (status "ia") não é pessoa: fica "ninguém" e a tela diz "Aurinha atendendo" como antes. */
export function donoDaConversa(conv: Pick<HubConversation, "assigned_user_id" | "assigned_user_name">, meuId: string | null | undefined): DonoDaConversa {
  const id = conv.assigned_user_id;
  if (!id) return { tipo: "ninguem" };
  if (meuId && id === meuId) return { tipo: "eu" };
  return { tipo: "outro", nome: primeiroNome(conv.assigned_user_name) };
}

/** "12 min", "2 h", "3 d": há quanto tempo a cliente espera. Menos de um minuto: "agora". */
export function tempoDeEspera(desde: string | null | undefined, agora: number = Date.now()): string {
  if (!desde) return "";
  const t = new Date(desde).getTime();
  if (isNaN(t)) return "";
  const min = Math.floor(Math.max(0, agora - t) / 60000);
  if (min < 1) return "agora";
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} h`;
  return `${Math.floor(h / 24)} d`;
}

/** "09:58". */
export function horaCurta(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

export type TomDaLinha = "eu" | "outro" | "espera";

/** A linha da lista: "com você", "com Júlia" ou "sem ninguém · 12 min". Conversa resolvida ou com a Aurinha: sem linha. */
export function linhaDoDono(
  conv: Pick<HubConversation, "status" | "assigned_user_id" | "assigned_user_name" | "aguardando_resposta_desde">,
  meuId: string | null | undefined,
  aurinhaLigada: boolean,
  agora: number = Date.now(),
): { rotulo: string; tom: TomDaLinha } | null {
  if (conv.status === "resolvida") return null;
  if (conv.status === "ia" && aurinhaLigada) return null;
  const dono = donoDaConversa(conv, meuId);
  if (dono.tipo === "eu") return { rotulo: "com você", tom: "eu" };
  if (dono.tipo === "outro") return { rotulo: dono.nome ? `com ${dono.nome}` : "com outra pessoa", tom: "outro" };
  const espera = tempoDeEspera(conv.aguardando_resposta_desde, agora);
  return { rotulo: espera ? `sem ninguém · ${espera}` : "sem ninguém", tom: "espera" };
}

/** Cabeçalho da conversa de outra pessoa: "Com Júlia desde 09:58" (sem a hora, se o servidor não mandar). */
export function cabecalhoDoDono(dono: DonoDaConversa, assignedEm: string | null | undefined): string | null {
  if (dono.tipo !== "outro") return null;
  const quem = dono.nome || "outra pessoa";
  const hora = horaCurta(assignedEm);
  return hora ? `Com ${quem} desde ${hora}` : `Com ${quem}`;
}

/** A faixa antes de responder. Sem o nome (servidor antigo), "outra pessoa". */
export function textoDaFaixa(nome: string): string {
  return nome
    ? `${nome} está com esta conversa. Se você responder, a conversa passa para você e ${nome} fica sabendo.`
    : "Outra pessoa está com esta conversa. Se você responder, a conversa passa para você e ela fica sabendo.";
}

/**
 * O nome na mensagem de saída: "Você", "Júlia" ou "Celular da loja".
 * null = a bolha fica como sempre foi (mensagem antiga sem dado, resposta da Aura, Aurinha).
 */
export function autorDaMensagem(m: Pick<HubMessage, "direction" | "autor_nome" | "autor_origem" | "autor_voce">, meuNome: string | null | undefined): string | null {
  if (m.direction !== "outbound") return null;
  if (m.autor_origem === "celular") return "Celular da loja";
  if (m.autor_origem !== "painel") return null;
  if (m.autor_voce === true) return "Você";
  const nome = primeiroNome(m.autor_nome);
  if (!nome) return null;
  if (m.autor_voce !== false && meuNome && semAcento(nome) === semAcento(primeiroNome(meuNome))) return "Você";
  return nome;
}
