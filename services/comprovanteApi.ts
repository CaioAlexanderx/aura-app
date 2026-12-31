import { request } from "./api";

// ============================================================
// Comprovante de compra (Aura-backend: routes/comprovantes.js, migration 552).
// Pedir de novo devolve o mesmo endereço. O nome e o WhatsApp são opcionais;
// com os dois, o servidor salva a cliente (mesmo WhatsApp não duplica) e liga
// a venda a ela. Quem envia é a pessoa, do WhatsApp da loja.
// ============================================================

export type ClienteDoComprovante = {
  /** `salva`: ficha nova. `ja_existia`: o WhatsApp já era de alguém. `ja_na_venda`: a venda já tinha cliente. */
  situacao: "salva" | "ja_existia" | "ja_na_venda";
  primeiro_nome: string | null;
};
export type Comprovante = { url: string; cliente: ClienteDoComprovante | null };

export const comprovanteApi = {
  pedir: (companyId: string, saleId: string, pessoa?: { nome: string; whatsapp: string }) =>
    request<Comprovante>("/companies/" + companyId + "/comprovantes", {
      method: "POST", body: { sale_id: saleId, ...(pessoa || {}) }, retry: 0, timeout: 15000,
    }),
};
