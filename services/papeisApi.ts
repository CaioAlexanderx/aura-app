// ============================================================
// papeisApi — "Papéis da loja" do WhatsApp (contrato E5)
//
// GET/PUT /companies/:id/whatsapp/papeis:
//   { cupom: {ligado, sai, motivo}, carne: {ligado, sai, motivo}, cartaz: {disponivel, url, telefone, loja} }
// PUT { cupom?: bool, carne?: bool }. `sai=false` com o papel ligado traz o `motivo` ("Sai quando a resposta de
// comprovante estiver ligada." / "...de Pix da parcela..." / "Conecte o número da loja."). 404 = servidor sem a rota
// (a seção não aparece). 403 = dojô ou sem WhatsApp; 409 = schema ainda não aplicado.
// ============================================================
import { request } from "@/services/api";

export type ChavePapel = "cupom" | "carne";
export const CHAVES_PAPEL: readonly ChavePapel[] = ["cupom", "carne"];

export interface Papel {
  ligado: boolean;
  /** O QR está saindo de fato (papel ligado E resposta ligada E número conectado). */
  sai: boolean;
  /** Por que não sai, quando `ligado` e não `sai`. */
  motivo?: string | null;
}

export interface CartazDaLoja {
  disponivel: boolean;
  url?: string | null;
  telefone?: string | null;
  loja?: string | null;
  /** Cor da loja (#rrggbb), se o servidor mandar. */
  cor?: string | null;
  /** Por que não há cartaz (sem número). */
  motivo?: string | null;
  /** A loja usa crediário (muda a frase do cartaz). Ausente = quem chama decide. */
  crediario?: boolean | null;
}

export interface Papeis {
  cupom: Papel;
  carne: Papel;
  cartaz: CartazDaLoja;
}

const base = (id: string) => `/companies/${id}/whatsapp/papeis`;

export const papeisApi = {
  ler: (companyId: string) => request<Papeis>(base(companyId), { retry: 0 }),
  salvar: (companyId: string, body: Partial<Record<ChavePapel, boolean>>) =>
    request<Papeis>(base(companyId), { method: "PUT", body, retry: 0 }),
};
