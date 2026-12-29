// ============================================================
// AURA. — "Lançar a venda" no lugar de uma mudança à mão (28/12/2026)
//
// O histórico do produto acha a peça que saiu sem registro. Se foi uma venda
// que ninguém lançou, "Lançar a venda" abre o Caixa com a peça já posta:
//   /pdv?mudanca=<historico_id>&produto=<id>&variacao=<id>&pecas=2&loja=<company_id>
// e a venda leva `no_lugar_da_mudanca`: o estoque daquelas peças não baixa de
// novo. O campo só existe na venda que nasceu desse botão e só com internet
// (CONTRATO-HISTORICO-3.md, "Lançar a venda").
//
// Só regra e texto, sem React.
// ============================================================
import { fmtQty } from "@/utils/matconUnits";
import type { ItemVendido } from "@/utils/estoqueAposVenda";

export type PedidoDaMudanca = { mudanca: string; produto: string; variacao: string | null; pecas: number; loja: string };
/** O que o servidor diz da venda que ficou no lugar da mudança. */
export type NoLugar = { pecas: number; resto: number; estoque: number | null };

export const PARAMETROS_DA_MUDANCA = ["mudanca", "produto", "variacao", "pecas", "loja"] as const;

export const TEXTOS_DA_MUDANCA = {
  titulo: "Lançando uma venda que não foi registrada",
  corpo: (nome: string) => "O estoque não baixa de novo: a venda fica no lugar da mudança" + (nome ? " de " + nome : "") + ". Confira o preço e escolha o pagamento.",
  semOProduto: (nome: string) => "Você tirou " + (nome || "o produto") + " do carrinho. Assim, a mudança continua sem motivo e esta vira uma venda comum.",
  carregando: "Abrindo a venda…",
  desistir: "Desistir",
  tentar: "Tentar de novo",
  trocarDeLoja: "Trocar para a loja do produto",
  outraLoja: "Este produto é de outra loja. Troque para ela para lançar a venda.",
  erroAoAbrir: "Não deu para abrir a venda. Tente de novo.",
  semProduto: "Não encontramos este produto no Caixa. Confira se ele está ativo no Estoque.",
  semVariacao: "Não encontramos esta cor e tamanho no Caixa. Confira se ela está ativa no Estoque.",
  semInternet: "Sem internet agora. Para lançar esta venda, espere a conexão voltar.",
  semInternetNaVenda: "Sem internet agora. Esta venda ainda não foi registrada e o carrinho continua aqui. Tente de novo quando a conexão voltar.",
  semMistura: "Termine esta venda ou desista dela antes de lançar uma ordem de serviço.",
  naoPronta: "Espere o produto entrar no carrinho.",
  perguntaTitulo: "Já existe uma venda começada",
  perguntaCorpo: "O Caixa tem uma venda começada. Se você lançar esta agora, a outra fica guardada e volta quando você terminar.",
  lancarEsta: "Lançar esta agora",
  continuarAOutra: "Continuar a que estava",
  naoGuardou: "Não deu para guardar a venda que estava começada. Termine ela primeiro e depois lance esta.",
  recusada: "Não deu para registrar a venda. Tente de novo.",
  voltarAoHistorico: "Voltar ao histórico",
} as const;

const texto = (v: unknown): string => {
  const x = Array.isArray(v) ? v[0] : v;
  const s = typeof x === "string" ? x.trim() : "";
  return s === "undefined" || s === "null" ? "" : s;
};

export function rotaDaVendaNoLugar(p: PedidoDaMudanca): string {
  const partes: Array<[string, string]> = [["mudanca", p.mudanca], ["produto", p.produto], ["variacao", p.variacao || ""], ["pecas", String(p.pecas)], ["loja", p.loja]];
  return "/pdv?" + partes.filter((x) => x[1]).map((x) => x[0] + "=" + encodeURIComponent(x[1])).join("&");
}

/** O pedido escrito no endereço do Caixa; faltando qualquer parte, null (Caixa de sempre). */
export function mudancaDaUrl(params: Record<string, unknown> | null | undefined): PedidoDaMudanca | null {
  if (!params) return null;
  const mudanca = texto(params.mudanca), produto = texto(params.produto), loja = texto(params.loja);
  const pecas = Number(texto(params.pecas));
  if (!mudanca || !produto || !loja || !(pecas > 0) || !isFinite(pecas)) return null;
  return { mudanca, produto, variacao: texto(params.variacao) || null, pecas: Math.round(pecas * 1000) / 1000, loja };
}

/** O campo a mais no corpo da venda. Venda comum: objeto vazio, corpo idêntico ao de sempre. */
export function camposDaMudancaNaVenda(mudanca: string | null | undefined): { no_lugar_da_mudanca?: string } {
  return mudanca ? { no_lugar_da_mudanca: mudanca } : {};
}
/** Esta venda não pode ir para a fila sem internet: a fila não leva o campo e o estoque baixaria de novo. */
export const ehVendaNoLugar = (corpo: any): boolean => !!(corpo && corpo.no_lugar_da_mudanca);

export function lerNoLugar(resposta: any): NoLugar | null {
  const x = resposta && resposta.no_lugar;
  if (!x || !x.historico_id) return null;
  const n = (v: any) => { const k = Number(v); return isFinite(k) ? k : 0; };
  return { pecas: n(x.pecas), resto: n(x.resto), estoque: x.estoque === null || x.estoque === undefined ? null : n(x.estoque) };
}

/** Quanto a venda levou do produto da mudança (o mesmo produto pode ter mais de uma cor). */
export function levouDoProduto(itens: ItemVendido[], produto: string): number {
  return (itens || []).filter((i) => i && i.product_id === produto).reduce((s, i) => s + (Number(i.quantity) || 0), 0);
}

/**
 * "Venda nº 1341 lançada. Ela ficou no lugar da mudança à mão e o estoque continua em 6."
 * O fim só vale quando nenhuma peça daquele produto baixou de verdade. Nenhuma
 * peça no lugar (ela tirou o produto): venda comum, sem este aviso (null).
 */
export function avisoDaVendaNoLugar(numero: string | number | null | undefined, l: NoLugar | null, levou: number): string | null {
  if (!l || !(l.pecas > 0)) return null;
  const venda = "Venda" + (numero ? " nº " + numero : "") + " lançada.";
  if (l.resto > 0) {
    return venda + " Ela ficou no lugar de " + fmtQty(l.pecas) + " das " + fmtQty(l.pecas + l.resto) + " peças. " + (l.resto === 1 ? "Falta" : "Faltam") + " " + fmtQty(l.resto) + " sem motivo.";
  }
  const inteira = l.estoque !== null && Math.abs(levou - l.pecas) < 0.0005;
  return venda + " Ela ficou no lugar da mudança à mão" + (inteira ? " e o estoque continua em " + fmtQty(l.estoque as number) : "") + ".";
}

/**
 * O que a venda baixou de verdade: as peças que tomaram o lugar da mudança já
 * tinham saído do estoque. Sem `no_lugar`, devolve a mesma lista.
 */
export function itensQueBaixam(itens: ItemVendido[], l: NoLugar | null, p: { produto: string; variacao: string | null } | null): ItemVendido[] {
  if (!l || !p || !(l.pecas > 0)) return itens;
  let falta = l.pecas;
  return itens.map((i) => {
    if (falta <= 0 || !i || i.product_id !== p.produto || (i.variant_id || null) !== p.variacao) return i;
    const q = Number(i.quantity) || 0;
    const tira = Math.min(q, falta);
    falta -= tira;
    return { ...i, quantity: Math.round((q - tira) * 1000) / 1000 };
  });
}

/** O que o Caixa entrega ao carrinho (hooks/useCart): um ref lido na hora de vender. */
export type ControleDaMudanca = {
  /** Vai em `no_lugar_da_mudanca`; null = o produto não está no carrinho, a venda sai sem o campo. */
  naVenda: string | null;
  produto: string;
  variacao: string | null;
  aoErro: (err: any) => void;
  aoVender: () => void;
};

const RECUSAS = ["LINHA_NAO_ENCONTRADA", "MUDANCA_COM_VENDA", "MUDANCA_SEM_VENDA", "SEM_ACESSO_AO_ESTOQUE", "VENDA_NO_LUGAR_NAO_ACEITA", "SCHEMA_PENDENTE"];
/** O servidor recusou ESTA venda por causa da mudança (nada foi gravado). */
export const ehRecusaDaMudanca = (err: any): boolean => RECUSAS.includes(err?.data?.code || err?.code);
