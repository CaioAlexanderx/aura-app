// As conversas da Ajuda com a equipe (rotas de sempre: /companies/:id/support).
import { request } from "@/services/api";

export type Conversa = { id: string; subject: string; status: string; last_message?: string | null; new_replies?: number };
export type MensagemDaConversa = { id: string; sender_role: string; message: string; created_at: string };

const base = (companyId: string) => "/companies/" + companyId + "/support/tickets";
export const ajudaApi = {
  lista: (companyId: string) => request<{ tickets: Conversa[] }>(base(companyId), { retry: 1 }),
  abrir: (companyId: string, id: string) => request<{ ticket: Conversa; messages: MensagemDaConversa[] }>(base(companyId) + "/" + id, { retry: 1 }),
  criar: (companyId: string, corpo: { subject: string; message: string; category: string; metadata: Record<string, unknown> }) =>
    request<{ ticket: Conversa }>(base(companyId), { method: "POST", body: corpo, retry: 0 }),
  responder: (companyId: string, id: string, message: string) =>
    request<unknown>(base(companyId) + "/" + id + "/messages", { method: "POST", body: { message }, retry: 0 }),
};
