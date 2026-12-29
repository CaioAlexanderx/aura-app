// "Dizer o que houve" e "Registrar saída": motivos, textos e de que loja é cada
// ação. Os motivos e as frases são os do mockup.
import { novaChaveDaVenda } from "@/utils/chaveDaVenda";
import type { AntesEDepois, LojaEProduto } from "@/services/historicoProdutoAcoesApi";
import type { HistoricoDoProduto, LinhaDoHistorico } from "../tipos";
import { contaPorPeca, num, pecas } from "./textos";

export type Motivo = { chave: string; texto: string };
export const VENDA_NAO_LANCADA = "venda_nao_lancada";
const OUTRO: Motivo = { chave: "outro", texto: "Outro" };
const ERRO_DE_CONTAGEM: Motivo = { chave: "erro_de_contagem", texto: "Erro de contagem" };
const SAIU: Motivo[] = [
  { chave: "perda", texto: "Perda ou quebra" }, { chave: "defeito", texto: "Peça com defeito" }, { chave: "uso_da_loja", texto: "Uso da loja" },
  { chave: "brinde", texto: "Brinde ou doação" }, { chave: "furto", texto: "Furto" },
];
export const MOTIVOS_DE_FALTA: Motivo[] = [...SAIU, { chave: VENDA_NAO_LANCADA, texto: "Venda que não foi lançada" }, ERRO_DE_CONTAGEM, OUTRO];
export const MOTIVOS_DE_SOBRA: Motivo[] = [
  { chave: "entrada_nao_lancada", texto: "Entrada que não foi lançada" }, { chave: "devolucao_nao_lancada", texto: "Devolução que não foi lançada" }, ERRO_DE_CONTAGEM, OUTRO,
];
/** Na saída registrada agora não cabe venda nem erro de contagem. */
export const MOTIVOS_DE_SAIDA: Motivo[] = [...SAIU, OUTRO];
export const motivosDaMudanca = (quantas: number): Motivo[] => (quantas < 0 ? MOTIVOS_DE_FALTA : MOTIVOS_DE_SOBRA);
export const MAX_OBSERVACAO = 300;

export const botaoDoMotivo = (quantas: number): string => (quantas < 0 ? "Dizer o que houve" : "Dizer de onde veio");

export function tituloDoMotivo(quantas: number, unidade?: string | null): string {
  const n = Math.abs(quantas);
  const um = n === 1 && contaPorPeca(unidade);
  const que = um ? "a peça" : contaPorPeca(unidade) ? "as " + pecas(n, unidade) : "os " + pecas(n, unidade);
  if (quantas < 0) return "O que houve com " + que + "?";
  return "De onde " + (um ? "veio " : "vieram ") + que + "?";
}
export const textoDoMotivo = (tem: number): string => "O estoque já está em " + num(tem) + ". Isso só guarda o motivo, para a conta fechar.";
export function dicaDaVenda(quantas: number, unidade?: string | null): string {
  const n = Math.abs(quantas);
  const postas = n === 1 && contaPorPeca(unidade) ? "a peça já posta" : contaPorPeca(unidade) ? "as " + pecas(n, unidade) + " já postas" : pecas(n, unidade) + " já no carrinho";
  return "Abre o Caixa com " + postas + ". O estoque não baixa de novo: a venda fica no lugar da mudança.";
}

/** Esta linha aceita dizer o motivo agora? */
export function podeDizerMotivo(l: LinhaDoHistorico, d: Pick<HistoricoDoProduto, "acoes">): boolean {
  return !!d.acoes && d.acoes.dizerMotivo && l.semMotivo && !!l.historicoId && !l.restrita && l.pecas !== 0;
}

type ComLojas = Pick<HistoricoDoProduto, "lojas" | "loja" | "produto">;
/** A loja e o produto da linha: em "Todas as lojas", a linha pode ser de outra. */
export function lojaDaLinha(l: Pick<LinhaDoHistorico, "loja">, d: ComLojas): LojaEProduto | null {
  const id = l.loja || d.loja?.id || null;
  const loja = d.lojas.find((x) => x.id === id) || d.lojas.find((x) => x.id === d.loja?.id) || null;
  if (loja) return { companyId: loja.id, produto: loja.produto };
  return id && !l.loja ? { companyId: id, produto: d.produto.id } : null;
}
/** Quanto o produto tem na loja da linha. */
export function estoqueDaLoja(companyId: string, d: ComLojas & Pick<HistoricoDoProduto, "todas">): number {
  const loja = d.todas ? d.lojas.find((x) => x.id === companyId) : null;
  return loja && loja.estoque != null ? loja.estoque : d.produto.estoque;
}

// ── Registrar saída ─────────────────────────────────────────
/** De onde tirar: a cor e o tamanho, ou o produto simples (variante null, rótulo vazio). */
export type DeOnde = { variante: string | null; rotulo: string; tem: number };
export function deOndeTirar(d: Pick<HistoricoDoProduto, "grade" | "produto">): DeOnde[] {
  const todas = d.grade
    ? d.grade.filter((c) => c.ativa && c.variantes.length).map((c) => ({ variante: c.variantes[0], rotulo: c.rotulo, tem: c.tem }))
    : [{ variante: null, rotulo: "", tem: d.produto.estoque }];
  return todas.filter((x) => x.tem > 0);
}
export const limitar = (n: number, min: number, max: number): number => Math.round(Math.min(Math.max(n, min), Math.max(max, min)) * 1000) / 1000;
export const textoDeBaixar = (n: number, unidade?: string | null): string => "Baixar " + pecas(n, unidade) + " do estoque";
export const avisoDaSaida = (e: AntesEDepois | null): string =>
  "Saída registrada." + (e ? " O estoque foi de " + num(e.antes) + " para " + num(e.depois) + "." : "");

// ── Clique duplo e nova tentativa ───────────────────────────
/** O servidor respondeu que não gravou? Sem resposta (internet, demora, erro nosso) ele pode ter gravado. */
export const recusado = (e: any): boolean => !!e && Number(e.status) >= 400 && Number(e.status) < 500;
/**
 * A chave do próximo envio. Recusa: chave nova, porque o pedido vai mudar. Sem
 * resposta: a mesma, para o servidor devolver o que já gravou.
 */
export const chaveDepoisDoErro = (chave: string, e: any): string => (recusado(e) ? novaChaveDaVenda() : chave);
