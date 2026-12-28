// ============================================================
// AURA. — Repor estoque (Aura-backend, routes/estoqueRepor.js, migration 535)
//
// A lista do que chegou ao mínimo, o pedido que a lojista marcou como
// enviado, o mínimo, o fornecedor e quem recebe os avisos. A Aura não envia
// pedido: o POST só acontece depois do "Sim, enviei".
//
// Multi-CNPJ: `escopo: "grupo"` lê todas as lojas que a pessoa alcança;
// gravar é sempre na rota da loja do item (item.loja.company_id).
// ============================================================
import { request } from "@/services/api";

export type LojaDoItem = { company_id: string; nome: string };

export type ItemDoRepor = {
  chave: string;
  product_id: string;
  variant_id: string | null;
  nome: string;
  variacao: string | null;
  imagem?: string | null;
  estoque: number;
  minimo: number;
  minimo_proprio?: boolean;
  situacao: "no_minimo" | "acabou";
  /** Só em material de construção ou medida fracionada; null = peças. */
  unidade: string | null;
  quantidade_sugerida: number;
  quantidade_pedida?: number | null;
  sugestao_por?: "ritmo" | "minimo";
  vendidos_30d?: number;
  /** Com ela, as quantidades são na unidade de COMPRA (2 rolos). */
  compra: { unidade: string; fator: number } | null;
  do_aviso?: boolean;
  loja: LojaDoItem;
  compartilhado?: boolean;
};

export type FornecedorDoGrupo = { id: string | null; nome: string; whatsapp: string | null; email: string | null };

export type PedidoDoGrupo = {
  id: string;
  /** matcon = pedido de Compras (C-0042): desfaz lá. */
  origem: "repor" | "matcon";
  numero: string | null;
  canal: string | null;
  enviado_em: string | null;
  pode_desfazer: boolean;
};

export type GrupoDoRepor = {
  id: string;
  fornecedor: FornecedorDoGrupo | null;
  pedido: PedidoDoGrupo | null;
  itens: ItemDoRepor[];
};

export type ItemZerado = {
  chave: string;
  product_id: string;
  variant_id: string | null;
  nome: string;
  variacao: string | null;
  imagem?: string | null;
  unidade: string | null;
  loja: LojaDoItem;
  compartilhado?: boolean;
  minimo: number | null;
  tem_minimo: boolean;
  ja_pedido: boolean;
  zerado_desde: string | null;
  minimo_sugerido: number;
};

export type ListaDoRepor = {
  escopo: "loja" | "grupo";
  matcon: boolean;
  pode_editar: boolean;
  loja: LojaDoItem | null;
  totais: {
    no_minimo: number; a_pedir: number; ja_pedidos: number; zerado: number;
    fornecedores: number; sem_fornecedor: number; no_minimo_cortado?: boolean;
  };
  aviso: { id: string; itens: number } | null;
  grupos: GrupoDoRepor[];
  zerados: { total: number; pagina: number; tem_mais: boolean; itens: ItemZerado[] };
};

export type CanalDoPedido = "whatsapp" | "copiar" | "email";

export type CorpoDoPedido = {
  /** uuid da tentativa: a mesma chave de novo devolve o mesmo pedido. */
  chave: string;
  supplier_id: string;
  canal: CanalDoPedido;
  itens: Array<{ product_id: string; variant_id: string | null; quantidade: number }>;
};

export type AvisosDoEstoque = {
  tipos: { minimo: boolean; zerado: boolean };
  quem: { dono: boolean; estoque: boolean; vendedores: boolean };
  pode_editar: boolean;
};
export type MudancaDosAvisos = { tipos?: Partial<AvisosDoEstoque["tipos"]>; quem?: Partial<AvisosDoEstoque["quem"]> };

const base = (cid: string) => "/companies/" + cid + "/estoque/repor";

export const reporApi = {
  lista: (cid: string, o: { grupo?: boolean; aviso?: string | null; busca?: string; pagina?: number } = {}) => {
    const q: string[] = [];
    if (o.grupo) q.push("escopo=grupo");
    if (o.aviso) q.push("aviso=" + encodeURIComponent(o.aviso));
    if (o.busca) q.push("busca=" + encodeURIComponent(o.busca));
    if (o.pagina && o.pagina > 1) q.push("pagina=" + o.pagina);
    return request<ListaDoRepor>(base(cid) + (q.length ? "?" + q.join("&") : ""), { retry: 0, timeout: 20000 });
  },
  enviarPedido: (cid: string, body: CorpoDoPedido) =>
    request<{ pedido: { id: string }; ja_pedidos: Array<{ product_id: string; variant_id: string | null }>; repeated?: boolean }>(
      base(cid) + "/pedidos", { method: "POST", body, retry: 0, timeout: 20000 }),
  desfazerPedido: (cid: string, pedidoId: string) =>
    request<{ ok: boolean }>(base(cid) + "/pedidos/" + pedidoId, { method: "DELETE", retry: 0 }),
  definirFornecedor: (cid: string, productIds: string[], supplierId: string) =>
    request<{ ok: boolean; atualizados: number }>(base(cid) + "/fornecedor", {
      method: "PUT", body: { product_ids: productIds, supplier_id: supplierId }, retry: 0,
    }),
  definirMinimo: (cid: string, itens: Array<{ product_id: string; variant_id: string | null; minimo: number | null }>) =>
    request<{ ok: boolean; atualizados: number }>(base(cid) + "/minimo", { method: "PUT", body: { itens }, retry: 0 }),
  avisos: (cid: string) => request<AvisosDoEstoque>(base(cid) + "/avisos", { retry: 0 }),
  mudarAvisos: (cid: string, body: MudancaDosAvisos) =>
    request<AvisosDoEstoque>(base(cid) + "/avisos", { method: "PUT", body, retry: 0 }),
};
