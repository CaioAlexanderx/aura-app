// "Contar agora": o número da Aura à vista, o que a pessoa contou e a diferença
// antes de guardar. A conta é a do servidor: contado + com clientes − Aura.
import type { Contado, EstoqueQueMudou } from "@/services/historicoProdutoAcoesApi";
import type { HistoricoDoProduto } from "../tipos";
import { num, pecas } from "./textos";

export type LinhaDaContagem = {
  chave: string;
  variante: string | null;
  rotulo: string;
  /** O número da Aura quando o painel abriu, ou o novo, se mudou no meio. */
  aura: number;
  /** Peças em condicional: contam no estoque, mas não estão na loja. */
  clientes: number;
  contado: number;
  /** A pessoa mexeu neste número: ele não muda mais sozinho. */
  mexida: boolean;
};

const redondo = (n: number): number => Math.round(n * 1000) / 1000;
const naLoja = (aura: number, clientes: number): number => redondo(Math.max(aura - clientes, 0));

export function linhasDaContagem(d: Pick<HistoricoDoProduto, "grade" | "produto" | "acoes">): LinhaDaContagem[] {
  const fora = d.acoes ? d.acoes.comClientes : {};
  const uma = (variante: string | null, rotulo: string, aura: number): LinhaDaContagem => {
    const clientes = fora[variante || ""] || 0;
    return { chave: variante || "produto", variante, rotulo, aura, clientes, contado: naLoja(aura, clientes), mexida: false };
  };
  if (!d.grade) return [uma(null, "", d.produto.estoque)];
  return d.grade.filter((c) => c.ativa && c.variantes.length).map((c) => uma(c.variantes[0], c.rotulo, c.tem));
}

export const diferencaDe = (l: LinhaDaContagem): number => redondo(l.contado + l.clientes - l.aura);

/** "falta 1", "faltam 2", "sobra 1", "sobram 3"; nada quando bate. */
export function textoDaDiferenca(dif: number): string {
  if (dif === 0) return "";
  const n = Math.abs(dif);
  return (dif < 0 ? (n === 1 ? "falta " : "faltam ") : (n === 1 ? "sobra " : "sobram ")) + num(n);
}
export const textoDaAura = (l: LinhaDaContagem): string =>
  "a Aura tem " + num(l.aura) + (l.clientes ? ", " + num(l.clientes) + " com clientes" : "");

export function mudarContado(linhas: LinhaDaContagem[], chave: string, contado: number): LinhaDaContagem[] {
  return linhas.map((l) => (l.chave === chave ? { ...l, contado: redondo(Math.max(contado, 0)), mexida: true } : l));
}

export function resumoDaContagem(linhas: LinhaDaContagem[], unidade?: string | null): string {
  const soma = (f: (l: LinhaDaContagem) => number) => redondo(linhas.reduce((s, l) => s + f(l), 0));
  const contou = soma((l) => l.contado);
  const tem = soma((l) => l.aura);
  const fora = soma((l) => l.clientes);
  if (linhas.every((l) => diferencaDe(l) === 0)) {
    return "Bateu: " + pecas(tem, unidade) + ", igual à Aura." + (fora ? " " + num(fora) + (fora === 1 ? " está" : " estão") + " com clientes." : "");
  }
  const dif = redondo(contou + fora - tem);
  return "Você contou " + num(contou) + (fora ? " e " + num(fora) + (fora === 1 ? " está" : " estão") + " com clientes" : "") + ". A Aura tem " + num(tem)
    + (dif === 0 ? ", mas em cores e tamanhos diferentes." : ": " + textoDaDiferenca(dif) + ".");
}

export const corpoDaContagem = (linhas: LinhaDaContagem[]): Contado[] =>
  linhas.map((l) => ({ variant_id: l.variante, contado: l.contado, na_tela: l.aura }));

/**
 * O estoque mudou enquanto contava: entra o número novo da Aura. O que a pessoa
 * digitou fica; o que ela não tocou acompanha a Aura.
 */
export function comEstoqueNovo(linhas: LinhaDaContagem[], mudou: EstoqueQueMudou[]): LinhaDaContagem[] {
  return linhas.map((l) => {
    const novo = mudou.find((m) => m.variante === l.variante);
    if (!novo) return l;
    return { ...l, aura: novo.estoque, contado: l.mexida ? l.contado : naLoja(novo.estoque, l.clientes) };
  });
}
export const avisoDaContagem = (bateu: boolean): string =>
  bateu ? "Contagem guardada. Bateu com a Aura." : "Contagem guardada e estoque acertado. Diga o que houve para a conta fechar.";
