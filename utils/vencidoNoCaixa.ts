// ============================================================
// AURA. — Caixa: produto vencido (perfumaria, fase 1, 18/12/2026)
//
// Com o controle de lote e validade ligado, o Caixa lê
// GET /companies/:id/validades/caixa ao abrir e depois de cada venda. Para
// cada produto (ou tamanho) com lote vencido no estoque vem
// `antes_do_vencido`: quantas unidades saem antes de chegar nele (o Caixa
// tira primeiro o que está sem lote e depois o lote que vence primeiro). Se o carrinho passa disso, o
// item que entra é vencido:
//   - "avisa": "Confira a validade", com o lote e a validade, e "A embalagem
//     está no prazo" (segue a venda) / "Não vender";
//   - "trava": "Produto vencido", só com "Entendi".
// O servidor confere de novo na venda: 409 PRODUTO_VENCIDO, com a frase em
// `message` (já com "Pelo controle de lotes," na frente; se faltar, o app
// põe), que o Caixa mostra.
// ============================================================
import type { ItemVencidoNoCaixa, RespostaDoCaixa } from "@/services/validadesApi";
import type { ItensDosKits } from "@/services/kitsApi";
import { textoDaValidade, type ModoVencidoNoCaixa } from "@/utils/loteValidade";

export const CODIGO_PRODUTO_VENCIDO = "PRODUTO_VENCIDO";

// 18/12/2026 — parecer fiscal da Célia: o lote de cada venda é só ESTIMADO
// (sai primeiro o que vence primeiro) e vender sabendo que está vencido a lei
// não permite. Por isso o "Só avisar" pede para olhar a embalagem e não tem
// "Vender assim mesmo"; quem confirma diz que a embalagem está no prazo.
const PREFIXO = "Pelo controle de lotes, ";

export const TEXTOS_DO_VENCIDO = {
  /** Modo "Só avisar". */
  tituloAvisa: "Confira a validade",
  /** Modo "Não deixar vender". */
  tituloTrava: "Produto vencido",
  /** O que o controle de lotes diz (sem o fecho). */
  doLote: (lote: string | null, validade: string | null): string => {
    const v = textoDaValidade(validade);
    if (lote && v) return PREFIXO + "este produto pode ser do lote " + lote + ", que venceu em " + v + ".";
    if (v) return PREFIXO + "este produto pode estar vencido desde " + v + ".";
    if (lote) return PREFIXO + "este produto pode ser do lote " + lote + ", que já venceu.";
    return PREFIXO + "este produto pode estar vencido.";
  },
  avisa: (lote: string | null, validade: string | null): string =>
    TEXTOS_DO_VENCIDO.doLote(lote, validade) + " Olhe a data na embalagem. Produto vencido não pode ser vendido.",
  /** "Não deixar vender": a mesma frase que o servidor manda no 409
   *  (contrato: "Este produto está vencido (lote X, venceu em DD/MM/AAAA).
   *  Tire do estoque em Validades."), com "Pelo controle de lotes," na frente. */
  trava: (lote: string | null, validade: string | null): string => {
    const v = textoDaValidade(validade);
    const dentro = [lote ? "lote " + lote : "", v ? "venceu em " + v : ""].filter(Boolean).join(", ");
    return PREFIXO + "este produto está vencido" + (dentro ? " (" + dentro + ")" : "") + ". Tire do estoque em Validades.";
  },
  noPrazo: "A embalagem está no prazo",
  naoVender: "Não vender",
  entendi: "Entendi",
  padrao409: PREFIXO + "este produto está vencido. Produto vencido não pode ser vendido.",
};

/** A frase do servidor com "Pelo controle de lotes," na frente (se faltar). */
export function comPrefixoDoLote(frase: string): string {
  const t = String(frase || "").trim();
  if (!t) return TEXTOS_DO_VENCIDO.padrao409;
  if (/^pelo controle de lotes/i.test(t)) return t;
  return PREFIXO + t.charAt(0).toLowerCase() + t.slice(1);
}

export type AvisoDeVencidoDados = {
  nome: string;
  lote: string | null;
  validade: string | null;
  modo: ModoVencidoNoCaixa;
};

/** Chave do carrinho: `produto` ou `produto__variante` (a mesma do useCart). */
export function chaveDoVencido(productId: string, variantId?: string | null): string {
  return variantId ? productId + "__" + variantId : productId;
}

/** Mapa chave → item, a partir da resposta da rota do Caixa. Controle
 *  desligado no servidor ou resposta vazia: mapa vazio (nada avisa). */
export function mapaDoVencido(resp: RespostaDoCaixa | null | undefined): Map<string, ItemVencidoNoCaixa> {
  const m = new Map<string, ItemVencidoNoCaixa>();
  if (!resp || resp.controle === false || !Array.isArray(resp.itens)) return m;
  for (const it of resp.itens) {
    if (!it || !it.product_id) continue;
    if (!(Number(it.vencidas) > 0)) continue;
    m.set(chaveDoVencido(String(it.product_id), it.variant_id ? String(it.variant_id) : null), it);
  }
  return m;
}

/** Os kits montados na hora que têm item com lote vencido (o servidor marca). */
export function kitsComVencido(mapa: Map<string, ItemVencidoNoCaixa>): string[] {
  return Array.from(mapa.values()).filter((i) => i.kit === true).map((i) => String(i.product_id)).sort();
}

/**
 * O kit montado na hora está zerado, mas tem item com lote vencido? Desde
 * 29/12/2026 o "Dá para montar" que vem como estoque do kit não conta a
 * unidade vencida. No Caixa o vencido avisa e a pessoa decide: o kit continua
 * na lista, como o produto vencido, em vez de ir para o "Mostrar zerados".
 */
export function kitZeradoPorVencido(
  p: { id?: unknown; kitModo?: string | null; stock?: number | null }, mapa: Map<string, ItemVencidoNoCaixa>,
): boolean {
  if (!p || p.kitModo !== "na_hora" || (Number(p.stock) || 0) > 0) return false;
  return mapa.get(chaveDoVencido(String(p.id)))?.kit === true;
}

/**
 * Quanto do item sai do estoque por este carrinho: as linhas dele (as `~cN`
 * contam) e, desde 29/12/2026, o que os kits montados na hora levam dele.
 */
export function noCarrinhoDe(
  cart: Array<{ productId: string; qty: number | string }>, chave: string, kits?: ItensDosKits | null,
): number {
  let total = 0;
  for (const linha of cart || []) {
    const qtd = Number(linha.qty) || 0;
    const daLinha = chaveDaLinha(linha.productId);
    if (daLinha === chave) total += qtd;
    for (const i of (kits && kits[daLinha]) || []) {
      if (chaveDoVencido(i.product_id, i.variant_id) === chave) total += qtd * i.quantidade;
    }
  }
  return total;
}

/** Mais uma unidade no carrinho passa do que sai antes do lote vencido? */
export function entraVencido(item: ItemVencidoNoCaixa | null | undefined, noCarrinho: number, entra = 1): boolean {
  if (!item || !(Number(item.vencidas) > 0)) return false;
  const antes = Math.max(0, Number(item.antes_do_vencido) || 0);
  return (Number(noCarrinho) || 0) + entra > antes + 1e-9;
}

/**
 * Abre o aviso? "Só avisar" pergunta UMA vez por produto (ou apresentação)
 * por carrinho: depois de "A embalagem está no prazo" (`conferidos`), as
 * unidades seguintes entram sem perguntar. "Não deixar vender" pergunta
 * sempre.
 */
export function precisaPerguntar(a: {
  modo: ModoVencidoNoCaixa;
  conferidos: Set<string>;
  chave: string;
  item: ItemVencidoNoCaixa | null | undefined;
  noCarrinho: number;
  /** 21/12/2026 (qa-pf-01): quantas unidades entram agora (o "+" é 1; a
   *  quantidade digitada é a diferença para o que já estava). Ausente = 1. */
  entra?: number;
}): boolean {
  if (a.modo !== "trava" && a.conferidos.has(a.chave)) return false;
  return entraVencido(a.item, a.noCarrinho, a.entra == null ? 1 : a.entra);
}

/** A chave do vencido de uma linha do carrinho (as linhas `~cN` do mesmo
 *  item são o mesmo produto). */
export function chaveDaLinha(id: string): string {
  return String(id || "").replace(/~c[0-9]+$/, "");
}

/** O que uma unidade da linha tira do estoque: ela mesma ou, no kit montado
 *  na hora com os itens já lidos, cada item dele. */
function saidasDaLinha(chave: string, kits?: ItensDosKits | null): Array<{ chave: string; quantidade: number; nome: string }> {
  const doKit = kits && kits[chave];
  if (!doKit || !doKit.length) return [{ chave, quantidade: 1, nome: "" }];
  return doKit.map((i) => ({ chave: chaveDoVencido(i.product_id, i.variant_id), quantidade: i.quantidade, nome: i.nome }));
}

/** O nome no aviso. No kit, também o item que pode estar vencido. */
function nomeNoAviso(daLinha: string, doItem: string): string {
  return [daLinha, doItem].filter(Boolean).join(" · ");
}

/** O vencido que a mudança alcança: a chave que foi conferida e o que mostrar. */
export type VencidoEncontrado = { chave: string; item: ItemVencidoNoCaixa; nome: string };

/**
 * Lançar `entra` unidades de `chave` alcança um lote vencido sem conferir?
 * Soma o que o mesmo item já sai por todas as linhas, avulsas e em kits.
 */
export function vencidoAoLancar(a: {
  modo: ModoVencidoNoCaixa;
  conferidos: Set<string>;
  chave: string;
  nome: string;
  entra: number;
  cart: Array<{ productId: string; qty: number | string }>;
  mapa: Map<string, ItemVencidoNoCaixa>;
  kits?: ItensDosKits | null;
}): VencidoEncontrado | null {
  if (a.mapa.size === 0 || !(a.entra > 0)) return null;
  for (const s of saidasDaLinha(a.chave, a.kits)) {
    const item = a.mapa.get(s.chave);
    const noCarrinho = noCarrinhoDe(a.cart, s.chave, a.kits);
    if (item && precisaPerguntar({ modo: a.modo, conferidos: a.conferidos, chave: s.chave, item, noCarrinho, entra: a.entra * s.quantidade })) {
      return { chave: s.chave, item, nome: nomeNoAviso(a.nome, s.nome) };
    }
  }
  return null;
}

/**
 * 29/12/2026 (qa-pf-01): o que chegou ao carrinho sem passar pelo toque,
 * pelo bipe ou pelo "+" (comanda, orçamento, ordem de serviço, venda
 * recuperada). O primeiro item que alcança o lote vencido e que ninguém
 * conferiu ainda, ou null.
 */
export function primeiroVencidoSemConferir(
  cart: Array<{ productId: string; qty: number | string; name?: string | null }>,
  mapa: Map<string, ItemVencidoNoCaixa>, conferidos: Set<string>, kits?: ItensDosKits | null,
): VencidoEncontrado | null {
  if (mapa.size === 0) return null;
  for (const linha of cart || []) {
    for (const s of saidasDaLinha(chaveDaLinha(linha.productId), kits)) {
      const item = mapa.get(s.chave);
      if (item && !conferidos.has(s.chave) && entraVencido(item, noCarrinhoDe(cart, s.chave, kits), 0)) {
        return { chave: s.chave, item, nome: nomeNoAviso(linha.name || "", s.nome) };
      }
    }
  }
  return null;
}

/** Tira dos conferidos o que saiu do carrinho (carrinho vazio limpa tudo). */
export function limparConferidos(conferidos: Set<string>, cart: Array<{ productId: string }>, kits?: ItensDosKits | null): void {
  if (conferidos.size === 0) return;
  const noCarrinho = new Set<string>();
  for (const linha of cart || []) {
    const daLinha = chaveDaLinha(linha.productId);
    noCarrinho.add(daLinha);
    saidasDaLinha(daLinha, kits).forEach((s) => noCarrinho.add(s.chave));
  }
  Array.from(conferidos).forEach((chave) => { if (!noCarrinho.has(chave)) conferidos.delete(chave); });
}

/** 409 PRODUTO_VENCIDO: a frase do servidor (ou a padrão). Outro erro: null. */
export function mensagemDoVencido(err: any): string | null {
  const data = err && err.data;
  const code = (data && data.code) || (err && err.code);
  if (code !== CODIGO_PRODUTO_VENCIDO) return null;
  const doServidor = String((data && (data.message || data.error)) || "").trim();
  return comPrefixoDoLote(doServidor);
}
