// ============================================================
// AURA. — Repor estoque: as regras puras (28/12/2026)
//
// Sem React nem store: o que a linha diz, a legenda da unidade de compra, o
// texto do pedido, um cartão por fornecedor E por loja, e o link do aviso.
// ============================================================
import type { GrupoDoRepor, ItemDoRepor, ListaDoRepor, LojaDoItem } from "@/services/reporApi";
import { fmtQty, isFractionalUnit, parseQtyInput, qtdComUnidade, unidadeParaQuantidade } from "@/utils/matconUnits";
import { normalizeBrPhone } from "@/utils/whatsapp";
import { compararNaGrade } from "../chegou/modelos/tamanhos";
import { TR } from "./textosRepor";

const redondo = (n: number) => Math.round((Number(n) || 0) * 1000) / 1000;

// ── "Estoque baixo" no Estoque ───────────────────────────────
type ProdutoDaLista = { id?: string; stock: number; minStock: number; unit?: string | null };

/** Uma regra só para a tela inteira: sem mínimo não está baixo (zerado sem
 *  mínimo é outra coisa). `noMinimo` = os produtos que o servidor listou, que
 *  olha cada cor e tamanho; sem ele (servidor antigo), a conta do produto. */
export function estaNoMinimo(p: ProdutoDaLista, noMinimo?: ReadonlySet<string> | null): boolean {
  if (p.unit === "srv") return false;
  if (noMinimo && p.id) return noMinimo.has(String(p.id));
  return Number(p.minStock) > 0 && Number(p.stock) <= Number(p.minStock);
}

export function produtosNoMinimo(lista: ListaDoRepor | null | undefined): ReadonlySet<string> | null {
  if (!lista || lista.totais.no_minimo_cortado) return null;
  const ids = new Set<string>();
  lista.grupos.forEach((g) => g.itens.forEach((i) => ids.add(String(i.product_id))));
  return ids;
}

/** Quanto custa pedir o que falta (produtos sem custo ficam de fora). */
export function custoDeRepor(lista: ListaDoRepor, custos: Record<string, number>): number {
  let soma = 0;
  lista.grupos.forEach((g) => {
    if (g.pedido) return;
    g.itens.forEach((i) => { soma += (Number(i.quantidade_sugerida) || 0) * (i.compra ? i.compra.fator : 1) * (custos[i.product_id] || 0); });
  });
  return Math.round(soma * 100) / 100;
}

// ── A linha do produto ───────────────────────────────────────
export function comUnidade(n: number, unidade: string | null): string {
  return unidade ? qtdComUnidade(n, unidade) : fmtQty(n);
}

export function situacaoDoItem(i: Pick<ItemDoRepor, "estoque" | "minimo" | "unidade">): string {
  const minimo = " · mínimo " + comUnidade(i.minimo, i.unidade);
  if (!(Number(i.estoque) > 0)) return "Acabou" + minimo;
  return (Number(i.estoque) === 1 && !i.unidade ? "Resta 1" : "Restam " + comUnidade(i.estoque, i.unidade)) + minimo;
}

export function variacaoDoItem(i: Pick<ItemDoRepor, "variacao" | "compra" | "unidade">): string {
  if (i.compra) {
    const compra = TR.compraEm(unidadeParaQuantidade(1, i.compra.unidade), fmtQty(i.compra.fator) + " " + (i.unidade || "un"));
    return i.variacao ? i.variacao + " · " + compra : compra;
  }
  return i.variacao || TR.semCorETamanho;
}

/** O nome por extenso, para quem usa leitor de tela. */
export const nomeCompleto = (i: { nome: string; variacao: string | null }) => i.nome + (i.variacao ? ", " + i.variacao : "");

/** "rolos · 200 m" */
export function legendaDaCompra(i: Pick<ItemDoRepor, "compra" | "unidade">, q: number): string | null {
  if (!i.compra) return null;
  return unidadeDeCompra(q, i.compra.unidade) + " · " + fmtQty(redondo(q * i.compra.fator)) + " " + (i.unidade || "un");
}
// Só 1 é singular aqui ("0 rolos", "1 rolo", "2 rolos"): compra é sempre fechada.
function unidadeDeCompra(q: number, unidade: string): string {
  return unidadeParaQuantidade(q === 1 ? 1 : 2, unidade);
}

/** "6", "2 rolos · 200 m", "12 m" */
export function quantidadePorExtenso(i: Pick<ItemDoRepor, "compra" | "unidade">, q: number): string {
  if (i.compra) return fmtQty(q) + " " + legendaDaCompra(i, q);
  return comUnidade(q, i.unidade);
}

/** Vende por metro ou peso e compra igual: aceita vírgula. */
export const aceitaVirgula = (i: Pick<ItemDoRepor, "compra" | "unidade">) => !i.compra && isFractionalUnit(i.unidade);

export function lerQuantidade(texto: string, comVirgula: boolean): number {
  const n = comVirgula ? parseQtyInput(texto.replace(/[^\d.,]/g, "")) : parseInt(texto.replace(/\D/g, ""), 10);
  return n && Number.isFinite(n) ? Math.min(redondo(n), 999999) : 0;
}

// ── Um cartão por fornecedor e por loja ──────────────────────
export type Cartao = Omit<GrupoDoRepor, "id"> & {
  /** Único na tela: o mesmo fornecedor em duas lojas são dois pedidos. */
  id: string;
  /** A loja que grava e assina o pedido. */
  loja: LojaDoItem;
  itens: ItemDoRepor[];
};

/** Um modelo por vez, uma cor por vez, os tamanhos na ordem da grade (RN, P, M,
 *  G...). O modelo e a cor ficam na ordem em que o servidor mandou. */
export function emOrdemDeGrade<I extends { product_id: string; variacao: string | null }>(itens: I[]): I[] {
  const modelos = new Map<string, Map<string, I[]>>();
  const tamanhoDe = (i: I) => (i.variacao || "").split(" · ").pop() || "";
  itens.forEach((i) => {
    const partes = (i.variacao || "").split(" · ");
    const cor = partes.length > 1 ? partes.slice(0, -1).join(" · ") : "";
    const cores = modelos.get(i.product_id) || new Map<string, I[]>();
    modelos.set(i.product_id, cores);
    cores.set(cor, [...(cores.get(cor) || []), i]);
  });
  return [...modelos.values()].flatMap((cores) =>
    [...cores.values()].flatMap((linhas) => linhas.sort((a, b) => compararNaGrade(tamanhoDe(a), tamanhoDe(b)))));
}

/** Uma loja aberta: grava nela, mesmo o produto que o grupo divide. Todas as
 *  lojas: um cartão por loja dona do produto (um pedido é de uma loja só). */
export function cartoesDaLista(lista: ListaDoRepor, lojaAberta: LojaDoItem | null): Cartao[] {
  const out: Cartao[] = [];
  lista.grupos.forEach((g) => {
    if (lojaAberta) { if (g.itens.length) out.push({ ...g, loja: lojaAberta, itens: emOrdemDeGrade(g.itens) }); return; }
    const porLoja = new Map<string, Cartao>();
    g.itens.forEach((i) => {
      const id = i.loja.company_id;
      const c = porLoja.get(id);
      if (c) c.itens.push(i);
      else porLoja.set(id, { ...g, id: g.id + "@" + id, loja: i.loja, itens: [i] });
    });
    porLoja.forEach((c) => out.push({ ...c, itens: emOrdemDeGrade(c.itens) }));
  });
  return out;
}

export type Quantidades = Record<string, number>;
export const chaveDaQuantidade = (cartaoId: string, chave: string) => cartaoId + "#" + chave;
export function quantidadeDe(q: Quantidades, c: { id: string }, i: ItemDoRepor): number {
  const mudou = q[chaveDaQuantidade(c.id, i.chave)];
  return mudou === undefined ? Number(i.quantidade_sugerida) || 0 : mudou;
}
/** Item com 0 não entra no pedido. */
export function itensDoPedido(c: Cartao, q: Quantidades): Array<{ item: ItemDoRepor; quantidade: number }> {
  return c.itens.map((item) => ({ item, quantidade: quantidadeDe(q, c, item) })).filter((x) => x.quantidade > 0);
}

// ── O texto do pedido ────────────────────────────────────────
function valorNoTexto(i: ItemDoRepor, q: number): string {
  if (i.compra) return fmtQty(q) + " " + unidadeDeCompra(q, i.compra.unidade) + " de " + fmtQty(i.compra.fator) + " " + (i.unidade || "un");
  return comUnidade(q, i.unidade);
}

export function textoDoPedido(loja: string, itens: Array<{ item: ItemDoRepor; quantidade: number }>, matcon: boolean): string {
  // Dois produtos com o mesmo nome continuam dois blocos.
  const produtos = new Map<string, Array<{ item: ItemDoRepor; quantidade: number }>>();
  itens.forEach((x) => {
    const l = produtos.get(x.item.product_id);
    if (l) l.push(x); else produtos.set(x.item.product_id, [x]);
  });
  const blocos = [...produtos.values()].map((linhas) => {
    const { nome, variacao } = linhas[0].item;
    if (linhas.length === 1 && !variacao) return (matcon ? "- " : "") + nome + ": " + valorNoTexto(linhas[0].item, linhas[0].quantidade);
    return nome + "\n" + linhas.map((x) => "- " + (x.item.variacao || TR.semCorETamanho).split(" · ").join(", ") + ": " + valorNoTexto(x.item, x.quantidade)).join("\n");
  });
  return TR.ola(loja) + "\n" + TR.queroPedir + "\n\n" + blocos.join(matcon ? "\n" : "\n\n") + "\n\n" + TR.confirmar + "\n" + TR.aguardo;
}

// ── Telefone e e-mail ────────────────────────────────────────
export const foneValido = (fone: string | null | undefined) => !!normalizeBrPhone(fone);

/** Endereço que o navegador ou o WhatsApp abrem inteiro. */
export const cabeNoWhatsApp = (texto: string) => encodeURIComponent(texto).length <= 6000;
/** O Windows corta o mailto perto de 2.000 letras. */
export const cabeNoEmail = (texto: string) => encodeURIComponent(texto).length <= 1800;
export function enderecoDoEmail(para: string | null | undefined, assunto: string, texto: string): string {
  const corpo = cabeNoEmail(texto) ? "&body=" + encodeURIComponent(texto.replace(/\r?\n/g, "\r\n")) : "";
  return "mailto:" + encodeURIComponent(para || "").replace("%40", "@") + "?subject=" + encodeURIComponent(assunto) + corpo;
}

// ── Rodapé, datas ────────────────────────────────────────────
/** Só o que falta pedir: o que já foi pedido sai da conta. */
export function resumoDoRodape(aPedir: number, todos: Cartao[]): string {
  if (todos.length && todos.every((c) => c.pedido)) return TR.tudoPedido;
  const cartoes = todos.filter((c) => !c.pedido);
  const fornecedores = new Set(cartoes.filter((c) => c.fornecedor).map((c) => c.fornecedor!.id || c.fornecedor!.nome)).size;
  const sem = cartoes.filter((c) => !c.fornecedor).length;
  return [TR.paraRepor(aPedir), fornecedores ? TR.fornecedores(fornecedores) : "", sem ? TR.gruposSemFornecedor(sem) : ""].filter(Boolean).join(" · ");
}

const doisDigitos = (n: number) => String(n).padStart(2, "0");
/** "2026-12-20" → "20/12", sem passar por fuso. */
export function diaMes(data: string | null | undefined): string {
  const m = /^\d{4}-(\d{2})-(\d{2})/.exec(String(data || ""));
  return m ? m[2] + "/" + m[1] : "";
}
/** "" quando foi hoje, no relógio de quem olha. */
export function diaDoEnvio(iso: string | null | undefined, agora: Date = new Date()): string {
  const d = new Date(String(iso || ""));
  if (isNaN(d.getTime()) || d.toDateString() === agora.toDateString()) return "";
  return doisDigitos(d.getDate()) + "/" + doisDigitos(d.getMonth() + 1);
}

// ── O link do aviso ──────────────────────────────────────────
const umTexto = (v: unknown) => {
  const x = Array.isArray(v) ? v[0] : v;
  // setParams com undefined vira o texto "undefined" (expo-router).
  return typeof x === "string" && x && x !== "undefined" && x !== "null" ? x : null;
};
/** /estoque?repor=1&aviso=81273 → { aviso: "81273" }; sem repor=1, null. */
export function lerLinkDoRepor(p: { repor?: unknown; aviso?: unknown }): { aviso: string | null } | null {
  if (umTexto(p.repor) !== "1") return null;
  const aviso = umTexto(p.aviso);
  return { aviso: aviso && /^[\w-]{1,64}$/.test(aviso) ? aviso : null };
}
/** O endereço sem o pedido de abrir: o resto fica como estava. */
export function enderecoSemRepor(caminho: string, busca: string, ancora = ""): string {
  const q = new URLSearchParams(busca);
  q.delete("repor");
  q.delete("aviso");
  const resto = q.toString();
  return caminho + (resto ? "?" + resto : "") + ancora;
}
