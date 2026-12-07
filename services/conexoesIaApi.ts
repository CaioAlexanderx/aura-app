// ============================================================
// AURA. — Conexão com o ChatGPT (MCP, v1 só leitura, 07/12/2026)
//
// As cinco rotas do app no contrato "Aura no ChatGPT (MCP) — regra fechada
// da v1". Todas em /api/v1, com o JWT normal de quem está logado:
//
//   GET    /oauth/pedidos/:id           o pedido de conexão que o ChatGPT abriu
//   POST   /oauth/pedidos/:id/aprovar   { escopo } → { redirect }
//   POST   /oauth/pedidos/:id/negar     → { redirect }
//   GET    /conexoes-ia                 as minhas; o dono vê também as da equipe
//   DELETE /conexoes-ia/:id             desconecta (mata access e refresh na hora)
//
// A página /conectar (app/conectar.tsx) usa as três primeiras; o bloco
// "Conexões com IA" de Configurações › Plano e conta, as duas últimas.
// Sem campo inventado: o que o contrato não diz fica de fora.
// ============================================================
import { request } from "./api";

/** Um item do que a IA poderá ler (vendas, produtos, estoque...). */
export type ItemDoPedido = {
  chave: string;
  liberado: boolean;
  /** Por que ficou de fora (a permissão que falta na equipe). */
  motivo?: string | null;
};

export type LojaDoPedido = { id: string; nome: string };

export type BloqueioDoPedido = {
  /** "teste": teste grátis, sem pagamento. "pausa": mensalidade em aberto depois da pausa das telas. */
  tipo: "teste" | "pausa";
  [extra: string]: unknown;
};

export type PedidoDeConexao = {
  /** Nome do cliente pelo host do redirect ("ChatGPT"), nunca o client_name enviado. */
  cliente: string;
  itens: ItemDoPedido[];
  lojas: LojaDoPedido[];
  /** Pode escolher "Todas as lojas" (acesso a 2+ empresas, regra do consolidado). */
  pode_consolidado: boolean;
  /** Vendedora/membro: escopo fixo na loja em que trabalha. */
  loja_fixa: LojaDoPedido | null;
  bloqueio: BloqueioDoPedido | null;
  expirado: boolean;
};

/** O id da empresa, ou "todas". */
export type EscopoDaConexao = string;

export type RespostaComRedirect = { redirect: string };

export type ConexaoIa = {
  id: string;
  cliente: string;
  /** Nome de quem conectou. */
  quem: string;
  /** Nome da loja ou "Todas as lojas". */
  escopo: string;
  criada_em: string;
  /** null = "Ainda não usou". */
  ultimo_uso_em: string | null;
  /** Chaves do que ficou de fora (ex.: ["financeiro"]). */
  itens_fora: string[];
  /** Conexão de outra pessoa da equipe (só o dono recebe). */
  da_equipe?: boolean;
};

const caminhoDoPedido = (id: string) => "/oauth/pedidos/" + encodeURIComponent(id);

/** A lista pode vir solta ou dentro de um objeto: aceita as duas formas. */
export function listaDeConexoes(res: unknown): ConexaoIa[] {
  if (Array.isArray(res)) return res as ConexaoIa[];
  const r = (res || {}) as Record<string, unknown>;
  const dentro = r.conexoes ?? r.items ?? r.data;
  return Array.isArray(dentro) ? (dentro as ConexaoIa[]) : [];
}

export const conexoesIaApi = {
  pedido: (id: string) => request<PedidoDeConexao>(caminhoDoPedido(id)),
  // Aprovar e negar não se repetem sozinhos: o pedido é de uso único.
  aprovar: (id: string, escopo: EscopoDaConexao) =>
    request<RespostaComRedirect>(caminhoDoPedido(id) + "/aprovar", { method: "POST", body: { escopo }, retry: 0 }),
  negar: (id: string) =>
    request<RespostaComRedirect>(caminhoDoPedido(id) + "/negar", { method: "POST", retry: 0 }),
  listar: async (): Promise<ConexaoIa[]> => listaDeConexoes(await request<unknown>("/conexoes-ia")),
  desconectar: (id: string) =>
    request<unknown>("/conexoes-ia/" + encodeURIComponent(id), { method: "DELETE", retry: 0 }),
};
