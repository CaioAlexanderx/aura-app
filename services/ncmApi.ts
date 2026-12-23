// ============================================================
// AURA. — NCM na tela da nota (22/12/2026)
//   o que falta agora na nota pendente, a tabela oficial e a gravação.
// ============================================================
import { request } from "./api";

export type ProdutoQueFalta = { product_id: string | null; nome: string; categoria?: string | null; material?: string | null };
export type NcmParaSalvar = { product_id: string; ncm: string; origem: "sugestao" | "digitado" };

export const ncmApi = {
  oQueFalta: (companyId: string, nfceId: string) =>
    request<{ nota: { id: string; status: string }; produtos: ProdutoQueFalta[] }>(
      `/companies/${companyId}/nfce/${nfceId}/falta-ncm`, { retry: 1 }),

  /** `existe` null: a tabela oficial não respondeu. */
  consultar: (ncm: string) =>
    request<{ ncm: string; existe: boolean | null; descricao: string | null }>(`/fiscal/ncm/${ncm}`, { retry: 1 }),

  /** Só preenche o que está vazio; nunca troca um NCM que já vale. */
  salvar: (companyId: string, body: { itens: NcmParaSalvar[]; sale_id?: string | null; nfce_id?: string | null }) =>
    request<{ salvos: { product_id: string }[]; ja_tinham: { product_id: string }[]; nao_achados: { product_id: string }[] }>(
      `/companies/${companyId}/nfce/ncm`, { method: "POST", body, retry: 0 }),
};
