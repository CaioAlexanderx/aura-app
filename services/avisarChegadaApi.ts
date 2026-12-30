// ============================================================
// AURA. — Avisar quando chegar (Aura-backend, routes/avisarChegada.js, 555)
//
// Quem pediu uma peça que acabou, e quem esperava quando ela chega. A Aura não
// envia nada: a loja chama pelo próprio WhatsApp e o POST /avisado grava isso.
// Servidor antigo ou com a chave desligada responde 404: nada aparece.
//
// Multi-CNPJ: `grupo` lê todas as lojas em que a pessoa pode ver; gravar é
// sempre na rota da loja do pedido (grupo.loja.id).
// ============================================================
import { request } from "@/services/api";

export type TamanhoDaFolha = { variant_id: string | null; tamanho: string | null; cor: string | null; rotulo: string | null; tem_peca: boolean };
export type FolhaDoProduto = {
  produto: { id: string; nome: string; foto: string | null };
  tamanhos: TamanhoDaFolha[];
  esperando: Array<{ id: string; variant_id: string | null; customer_id: string }>;
};

export type Contato = "ok" | "sem_telefone" | "sem_ddd" | "telefone_incompleto" | "excluido";
export type QuemPediu = {
  id: string;
  customer_id: string | null;
  nome: string | null;
  pediu_em: string;
  avisado_em: string | null;
  contato: Contato;
  telefone: string | null;
};
export type PecaEsperada = {
  chave: string;
  loja: { id: string; nome: string };
  produto: { id: string | null; nome: string; foto: string | null };
  tamanho: string | null;
  cor: string | null;
  rotulo: string | null;
  tem_peca: boolean;
  /** Produto do grupo no estoque de outra loja: o nome dela. */
  peca_em: string | null;
  entraram: { pecas: number; tamanhos: Array<{ nome: string; qtd: number }> } | null;
  pessoas: QuemPediu[];
};
export type QuemEsperavaLista = {
  aviso: { id: string; entrada_em: string; pecas: number } | null;
  grupos: PecaEsperada[];
};

const base = (cid: string) => "/companies/" + cid + "/avisar-chegada";

export const avisarChegadaApi = {
  situacao: (cid: string) => request<{ ligado: boolean; ver: boolean; anotar: boolean }>(base(cid) + "/situacao", { retry: 0 }),
  produto: (cid: string, produtoId: string) => request<FolhaDoProduto>(base(cid) + "/produto/" + encodeURIComponent(produtoId)),
  anotar: (cid: string, corpo: { product_id: string; variant_id: string | null; customer_id: string }) =>
    request<{ id: string; repetido: boolean }>(base(cid), { method: "POST", body: corpo }),
  tirar: (cid: string, pedidoId: string) => request<{ id: string }>(base(cid) + "/" + pedidoId, { method: "DELETE" }),
  lista: (cid: string, o: { aviso?: string | null; grupo?: boolean } = {}) => {
    const q = [o.aviso ? "aviso=" + encodeURIComponent(o.aviso) : "", o.grupo ? "escopo=grupo" : ""].filter(Boolean).join("&");
    return request<QuemEsperavaLista>(base(cid) + (q ? "?" + q : ""));
  },
  avisado: (cid: string, pedidoId: string) => request<{ id: string; avisado_em: string }>(base(cid) + "/" + pedidoId + "/avisado", { method: "POST", body: {} }),
};
