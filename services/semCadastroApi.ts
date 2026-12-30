// ============================================================
// AURA. — O que foi vendido sem cadastro e ainda não virou produto (30/12/2026)
//
//   GET  /companies/:id/vendas-sem-cadastro           agrupado por nome e preço
//   POST /companies/:id/vendas-sem-cadastro/guardar   cria o produto e liga as vendas
//
// O produto nasce com estoque zero; a venda não muda. Repetir não cria outro.
// ============================================================
import { request } from "@/services/api";

export type VendaDoGrupo = { sale_id: string; item_id: string; em: string };
export type GrupoVendido = { chave: string; nome: string | null; preco: number; vezes: number; vendas: VendaDoGrupo[] };
export type VendidosSemCadastro = { total_vendas: number; grupos: GrupoVendido[] };
export type ParaGuardar = { item_ids: string[]; nome?: string; preco?: number };

const base = (companyId: string) => "/companies/" + companyId + "/vendas-sem-cadastro";

export const semCadastroApi = {
  listar: (companyId: string): Promise<VendidosSemCadastro> =>
    request<any>(base(companyId), { retry: 1 }).then((r) => ({
      total_vendas: Number(r && r.total_vendas) || 0,
      grupos: (Array.isArray(r && r.grupos) ? r.grupos : []).map((g: any) => ({
        chave: String(g.chave), nome: g.nome || null, preco: Number(g.preco) || 0, vezes: Number(g.vezes) || 0,
        vendas: Array.isArray(g.vendas) ? g.vendas : [],
      })),
    })),
  guardar: (companyId: string, body: ParaGuardar) =>
    request<{ product_id: string; ligadas: number }>(base(companyId) + "/guardar", { method: "POST", body, retry: 0 }),
};
