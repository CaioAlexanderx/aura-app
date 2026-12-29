// Os produtos cuja conta do estoque não fecha, fora da tela do histórico:
// Estoque › Alertas e "Precisa de você", no Painel. Só texto e endereço.
import type { NaoFecham, ProdutoQueNaoFecha } from "@/services/historicoProdutoApi";
import { rotaDoHistorico } from "../links";
import { seloDaConta } from "./conta";
import { diaCurto } from "./textos";

/** O grupo dos Alertas, com vários; com um só, o histórico dele. */
export const ROTA_DOS_ALERTAS = "/estoque?aba=alertas";
/** Quantos cabem na lista dos Alertas; o título diz o total. */
export const QUANTOS_NOS_ALERTAS = 50;

/** "Mudado à mão em 19/12, sem motivo" ou "Contagem de 22/12". */
export function comoFoi(u: ProdutoQueNaoFecha["ultima"]): string {
  if (!u) return "";
  const dia = diaCurto(u.quando);
  if (u.tipo === "contagem") return "Contagem de " + dia;
  if (u.tipo === "saida_registrada") return "Saída registrada em " + dia + ", sem motivo";
  if (u.tipo === "grade") return "Cores e tamanhos mudados em " + dia + ", sem motivo";
  return "Mudado à mão em " + dia + ", sem motivo";
}

/** Cada diferença se resolve na loja dela: o endereço diz a loja quando não é a aberta. */
export function rotaDeQuemNaoFecha(i: Pick<ProdutoQueNaoFecha, "produto" | "loja">, lojaAberta: string | null): string {
  return rotaDoHistorico({ produto: i.produto, loja: i.loja === lojaAberta ? null : i.loja });
}

export const contaProdutos = (n: number): string => n + (n === 1 ? " produto" : " produtos");

/** A linha de "Precisa de você": com um só, o histórico dele; com vários, os Alertas. */
export function pendenciaDeQuemNaoFecha(d: NaoFecham | null | undefined, lojaAberta: string | null): { titulo: string; sub: string; rota: string } | null {
  if (!d || d.total < 1 || !d.itens.length) return null;
  const titulo = contaProdutos(d.total) + " com estoque que não fecha";
  if (d.total > 1) return { titulo, sub: "", rota: ROTA_DOS_ALERTAS };
  const i = d.itens[0];
  const selo = seloDaConta(i.diferenca).texto;
  return {
    titulo, rota: rotaDeQuemNaoFecha(i, lojaAberta),
    sub: i.nome + ", " + selo.charAt(0).toLowerCase() + selo.slice(1) + (!lojaAberta && i.nomeDaLoja ? " · " + i.nomeDaLoja : ""),
  };
}
