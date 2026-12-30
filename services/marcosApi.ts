import { request } from "./api";

// ============================================================
// Marcos da loja (Aura-backend: routes/marcos.js, migration 549). Por loja:
// em "Todas as lojas" ninguém pergunta. Servidor antigo responde 404 e nada
// aparece.
// ============================================================

export type Marco = "primeira_venda" | "terceiro_dia" | "dez_produtos" | "centesima_venda" | "um_ano_de_loja";
/** Artes de marco que a loja também pode postar hoje. "loja_online" não é marco: só arte. */
export type OutraArteDeMarco = "centesima_venda" | "um_ano_de_loja" | "loja_online";

export type DadosDaPrimeiraVenda = {
  sale_id: string;
  origem: "caixa" | "online";
  valor: number;
  /** Como foi paga, quando foi de um jeito só. */
  forma: string | null;
  em: string;
  /** Venda lançada com outra data: a hora gravada não é a dela. */
  sem_hora: boolean;
};
export type DadosDoTerceiroDia = {
  mais_vendida: { nome: string; quantidade: number; unidade: string | null } | null;
  hora_cheia: number | null;
  resumo_semanal: boolean;
};
export type DadosDosDezProdutos = { loja_online: "nenhuma" | "rascunho" | "publicada" };

export type MarcosDaLoja = {
  ligados: boolean;
  pode_mudar?: boolean;
  /** Os três primeiros já passaram. */
  completo?: boolean;
  /** Ainda pode vir "Cem vendas" ou "Um ano de loja". Servidor antigo não manda. */
  tem_mais?: boolean;
  outras?: OutraArteDeMarco[];
} & (
  | { mostrar: null; dados: null }
  | { mostrar: "primeira_venda"; dados: DadosDaPrimeiraVenda }
  | { mostrar: "terceiro_dia"; dados: DadosDoTerceiroDia }
  | { mostrar: "dez_produtos"; dados: DadosDosDezProdutos }
  | { mostrar: "centesima_venda" | "um_ano_de_loja"; dados: Record<string, never> }
);

const base = (companyId: string) => "/companies/" + companyId + "/marcos";

export const marcosApi = {
  ler: (companyId: string) => request<MarcosDaLoja>(base(companyId), { retry: 0 }),
  visto: (companyId: string, marco: Marco, guardar?: boolean) =>
    request<{ visto: boolean }>(base(companyId) + "/" + marco + "/visto", { method: "POST", body: guardar ? { guardar: true } : {}, retry: 0 }),
  ligar: (companyId: string, ligados: boolean) =>
    request<{ ligados: boolean }>(base(companyId), { method: "PATCH", body: { ligados }, retry: 0 }),
};
