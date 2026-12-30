import { request } from "./api";

// ============================================================
// O mês da loja (Aura-backend: routes/mesDaLoja.js). Sempre de uma loja só.
// Nenhum valor em reais vem na resposta. Servidor antigo responde 404, e quem
// não vê a análise de vendas, 403: nos dois casos nada aparece.
// ============================================================
export type ProdutoDoMes = { product_id: string; nome: string };
export type MesDaLoja = {
  mes: string;
  mostrar: true;
  vendas: number;
  hora_cheia: { hora: number; por_hora: { hora: number; vendas: number }[] } | null;
  novidade: (ProdutoDoMes & { imagem: string | null }) | null;
  mais_vendidas: ProdutoDoMes[];
};
/** Menos de dez vendas, ou mês que ainda não fechou. */
export type MesSemNada = { mes: string; mostrar: false };

export const mesDaLojaApi = {
  ler: (companyId: string, mes: string) => request<MesDaLoja | MesSemNada>(`/companies/${companyId}/mes-da-loja?mes=${mes}`, { retry: 0 }),
};
