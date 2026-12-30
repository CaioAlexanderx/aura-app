// ============================================================
// AURA. — NCM na tela da nota (22/12/2026)
//   o que falta agora na nota pendente, a tabela oficial e a gravação.
// ============================================================
import { request } from "./api";

import type { ProdutoSemNcm } from "@/utils/notaSemNcm";

export type ProdutoQueFalta = ProdutoSemNcm & { categoria?: string | null; material?: string | null };
/** Produto do cadastro, ou (30/12/2026) a linha vendida sem cadastro, que vai com o nome e vira produto. */
export type NcmParaSalvar = { ncm: string; origem: "sugestao" | "digitado" } & ({ product_id: string } | { item_id: string; nome: string });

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
