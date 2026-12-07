// ============================================================
// AURA. — Conexão com o ChatGPT (MCP, v1 só leitura, 07/12/2026)
//
// As cinco rotas do app no contrato "Aura no ChatGPT (MCP) — regra fechada
// da v1". Todas em /api/v1, com o JWT normal de quem está logado:
//
//   GET    /oauth/pedidos/:id           o pedido de conexão que o ChatGPT abriu
//                                        (410 { expirado: true } se venceu; 404 se não existe)
//   POST   /oauth/pedidos/:id/aprovar   { escopo } → { redirect }
//   POST   /oauth/pedidos/:id/negar     → { redirect }
//   GET    /conexoes-ia                 { conexoes }: as minhas; o dono vê também as da equipe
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

/** Quem conectou: nome e o rótulo na loja (owner/admin/role_label), ou null. */
export type QuemConectou = { nome: string; papel: string | null };

/** A loja da conexão; id null = "Todas as lojas". */
export type EscopoDeConexao = { id: string | null; nome: string };

export type ConexaoIa = {
  id: string;
  cliente: string;
  quem: QuemConectou;
  /** A conexão é de quem está logado. */
  eu: boolean;
  /** Conexão de outra pessoa da equipe (só o dono recebe). */
  da_equipe: boolean;
  escopo: EscopoDeConexao;
  criada_em: string;
  /** null = "Ainda não usou". */
  ultimo_uso_em: string | null;
  /** Chaves do que ficou de fora (ex.: ["financeiro"]). */
  itens_fora: string[];
};

const caminhoDoPedido = (id: string) => "/oauth/pedidos/" + encodeURIComponent(id);

/** Contrato: { conexoes: [...] }. Aceita também a lista solta. */
export function listaDeConexoes(res: unknown): ConexaoIa[] {
  const r = (res || {}) as Record<string, unknown>;
  const bruta = Array.isArray(res) ? res : Array.isArray(r.conexoes) ? r.conexoes : [];
  return (bruta as any[]).filter((c) => c && c.id != null).map(normalizarConexao);
}

function normalizarConexao(c: any): ConexaoIa {
  const quem = c.quem && typeof c.quem === "object"
    ? { nome: String(c.quem.nome || ""), papel: c.quem.papel ? String(c.quem.papel) : null }
    : { nome: String(c.quem || ""), papel: null };
  const escopo = c.escopo && typeof c.escopo === "object"
    ? { id: c.escopo.id == null ? null : String(c.escopo.id), nome: String(c.escopo.nome || "") }
    : { id: null, nome: String(c.escopo || "") };
  const daEquipe = !!c.da_equipe;
  return {
    id: String(c.id),
    cliente: String(c.cliente || "ChatGPT"),
    quem,
    eu: typeof c.eu === "boolean" ? c.eu : !daEquipe,
    da_equipe: daEquipe,
    escopo,
    criada_em: String(c.criada_em || ""),
    ultimo_uso_em: c.ultimo_uso_em ? String(c.ultimo_uso_em) : null,
    itens_fora: Array.isArray(c.itens_fora) ? c.itens_fora.map(String) : [],
  };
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
