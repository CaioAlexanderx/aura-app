// ============================================================
// AURA. — A peça reservada pelo link "Quero essa", no Caixa e no Estoque
// (31/12/2026)
//
// GET /products e o bipe mandam estas reservas em campos à parte de
// `reserved_qty` (o pedido): link_reserved_qty, link_reserved_by_variant e, na
// etiqueta da variação, variant_link_reserved_qty. Não dependem da trava do
// Pedido, e a condicional não conta com elas. Sem os campos (função desligada),
// tudo aqui é 0 e nada muda na tela.
//
// O aviso nunca trava a venda, e não pergunta pela reserva que está sendo
// vendida: as que já estão no carrinho saem da conta.
// ============================================================
import { primeiroNome } from "@/components/reservas/textos";
import type { Reserva } from "@/services/reservasApi";
import { reservadoDoProduto } from "@/utils/reservaDoPedido";
import type { ReservasNoCarrinho } from "@/utils/reservasNoCarrinho";

export type ComLink = { linkReservedQty?: number; linkReservedByVariant?: Record<string, number> };

const quantas = (v: unknown) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : 0; };

/** Lê os campos do GET /products e do bipe. Ausentes = objeto vazio (nada muda). */
export function camposDoLink(p: any): ComLink {
  if (!p || p.link_reserved_qty === undefined) return {};
  const porVariante = Object.entries(p.link_reserved_by_variant || {}).map(([k, v]) => [k, quantas(v)] as const).filter(([, n]) => n > 0);
  return { linkReservedQty: quantas(p.link_reserved_qty), linkReservedByVariant: Object.fromEntries(porVariante) };
}

/** Reservas do link no produto (ou só na variação). */
export const reservadoPeloLink = (p: ComLink | null | undefined, variantId?: string | null) =>
  quantas(variantId ? p?.linkReservedByVariant?.[variantId] : p?.linkReservedQty);

/** O número do selo "N reservado": o do pedido (com a trava dele) e o do link. */
export const reservadoNoSelo = (p: (ComLink & { reservedQty?: number }) | null | undefined, pedidoLiberado: boolean) =>
  reservadoDoProduto(p, pedidoLiberado) + reservadoPeloLink(p);

/**
 * As reservas do link que são de outra venda: as da peça, menos as que já estão
 * nesta linha do carrinho e a que está virando venda agora (`propria`). `nome` só
 * quando é uma e ela está na lista desta loja (a de outra loja do grupo não está).
 */
export function outrasDoLink({ produto, variantId, linha, noCarrinho, propria, lista, agora }: {
  produto: ComLink & { id: string };
  variantId: string | null;
  linha: string;
  noCarrinho: ReservasNoCarrinho;
  propria?: string;
  lista: Reserva[];
  agora: number;
}): { total: number; nome: string | null } {
  const daVenda = new Set(Object.keys(noCarrinho).filter((id) => noCarrinho[id] === linha));
  if (propria) daVenda.add(propria);
  const conhecidas = lista.filter((r) => r.produto?.id === String(produto.id) && (r.variant_id || null) === variantId && Date.parse(r.vence_em) > agora && !daVenda.has(r.id));
  // A lista confere de minuto em minuto: pode saber de uma que a grade ainda não sabe.
  const total = Math.max(reservadoPeloLink(produto, variantId) - daVenda.size, conhecidas.length);
  return { total, nome: total === 1 && conhecidas.length === 1 ? primeiroNome(conhecidas[0].nome) : null };
}

/** As duas partes do aviso: quem reservou e o que há no estoque. */
export function avisoDoLink(outras: { total: number; nome: string | null }, estoque: number, moda: boolean): { quem: string; estoque: string } {
  const esta = moda ? "esta peça" : "este produto";
  const quem = outras.total > 1 ? `${outras.total} pessoas reservaram ${esta} pelo link.`
    : outras.nome ? `${outras.nome} reservou ${esta} pelo link.`
    : moda ? "Esta peça está reservada pelo link." : "Este produto está reservado pelo link.";
  return { quem, estoque: estoque > 0 ? `Só tem ${estoque} no estoque.` : "Não tem mais no estoque." };
}
