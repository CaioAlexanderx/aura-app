// ============================================================
// AURA. — Mapa olfativo e preferências: API client (Perfumaria, fase 4, 18/12/2026)
//
// Rotas /companies/:id/olfativo/* (Aura-backend, migration 518; contrato
// perfumaria-fase4-contrato.md). A ficha do produto segue o Estoque (quem só
// consulta lê e não grava); as preferências do cliente seguem o cadastro de
// clientes (o Caixa grava no balcão). Erros: { error, code } e a tela mostra
// a frase do servidor. Tudo em branco vai como { limpar: true } (o servidor
// não apaga com corpo vazio).
// ============================================================
import { request } from "./api";
import { corpoDoPutDaFicha, corpoDoPutDasPreferencias, type FichaDoProduto, type FichaOlfativa, type LevouPorFamilia, type PreferenciasOlfativas } from "@/utils/olfativo";

const base = (companyId: string) => "/companies/" + companyId + "/olfativo";

/**
 * Perfumaria, fase 5: GET /olfativo/recomendar. Sem preço: o Caixa mostra o
 * preço do cadastro. 403 PLANO_SEM_RECOMENDADOR / RECOMENDADOR_SO_PERFUMARIA
 * = a loja não tem a função (o servidor lê plano e frente do banco).
 */
export type ItemRecomendado = { product_id: string; nome: string; pontos: number; motivo: string };
export type ItemJunto = { product_id: string; nome: string; vezes: number; motivo: string };
export type Recomendacao = { base: string | null; parecidos: ItemRecomendado[]; junto: ItemJunto[] };

export const olfativoApi = {
  /** Fichas dos produtos que a loja vê (filtro e busca do Caixa). */
  fichas: function (companyId: string) {
    return request<{ produtos: FichaDoProduto[] }>(base(companyId) + "/produtos", { retry: 1 });
  },
  ficha: function (companyId: string, productId: string) {
    return request<{ ficha: FichaOlfativa | null }>(base(companyId) + "/produtos/" + productId, { retry: 1 });
  },
  gravarFicha: function (companyId: string, productId: string, ficha: FichaOlfativa) {
    return request<{ ficha: FichaOlfativa | null }>(base(companyId) + "/produtos/" + productId, { method: "PUT", body: corpoDoPutDaFicha(ficha), retry: 0 });
  },
  cliente: function (companyId: string, customerId: string) {
    return request<{ preferencias: PreferenciasOlfativas | null; levou: LevouPorFamilia[] }>(base(companyId) + "/clientes/" + customerId, { retry: 1 });
  },
  /** `signal`: a leitura anterior é cancelada quando o carrinho muda. */
  recomendar: function (companyId: string, o: { produtos: string[]; cliente?: string | null; signal?: AbortSignal }) {
    const qs: string[] = [];
    if (o.produtos.length) qs.push("produtos=" + encodeURIComponent(o.produtos.join(",")));
    if (o.cliente) qs.push("cliente=" + encodeURIComponent(o.cliente));
    return request<Recomendacao>(base(companyId) + "/recomendar" + (qs.length ? "?" + qs.join("&") : ""), o.signal ? { retry: 0, signal: o.signal } : { retry: 0 });
  },
  gravarCliente: function (companyId: string, customerId: string, preferencias: PreferenciasOlfativas) {
    return request<{ preferencias: PreferenciasOlfativas | null }>(base(companyId) + "/clientes/" + customerId, { method: "PUT", body: corpoDoPutDasPreferencias(preferencias), retry: 0 });
  },
};
