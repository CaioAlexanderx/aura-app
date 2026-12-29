// A conta do estoque: tinha + entrou − vendeu + voltou − outras = era para ter,
// contra o que tem hoje. Uma peça que sumiu sem motivo aparece aqui.
import type { ContaDoEstoque, LinhaDoHistorico } from "../tipos";
import { contaPorPeca, diaCurto, horaCurta, num, pecas } from "./textos";

export type CelulaDaConta = { chave: string; rotulo: string; valor: string; sinal: string; destaque: boolean };
export type Selo = { texto: string; fecha: boolean };

export function celulasDaConta(c: ContaDoEstoque): CelulaDaConta[] {
  const cel = (chave: string, rotulo: string, valor: number, sinal: string, destaque = false): CelulaDaConta =>
    ({ chave, rotulo, valor: num(valor), sinal, destaque });
  return [
    cel("tinha", (c.doCadastro ? "Cadastrado em " + diaCurto(c.tinhaEm) + " com" : "Tinha em " + diaCurto(c.tinhaEm)), c.tinha, ""),
    cel("entrou", "Entrou", c.entrou, "+"),
    cel("vendeu", "Vendeu", c.vendeu, "−"),
    cel("voltou", "Voltou", c.voltou, "+"),
    cel("outras", "Outras saídas", c.outras, "−"),
    cel("esperado", "Era para ter", c.esperado, "=", true),
  ];
}

/** "A conta fecha", "Falta 1", "Faltam 2", "Sobra 1", "Sobram 3". */
export function seloDaConta(diferenca: number): Selo {
  if (diferenca === 0) return { texto: "A conta fecha", fecha: true };
  const n = Math.abs(diferenca);
  const verbo = diferenca < 0 ? (n === 1 ? "Falta " : "Faltam ") : (n === 1 ? "Sobra " : "Sobram ");
  return { texto: verbo + num(n), fecha: false };
}

export function fraseDaConta(diferenca: number, unidade?: string | null): string {
  if (diferenca === 0) return "Tudo o que entrou e saiu neste período tem registro.";
  const n = Math.abs(diferenca);
  const um = n === 1;
  const quanto = um && contaPorPeca(unidade) ? "Uma peça" : pecas(n, unidade);
  return diferenca < 0
    ? quanto + (um ? " saiu" : " saíram") + " do estoque sem venda e sem motivo."
    : quanto + (um ? " apareceu" : " apareceram") + " no estoque sem entrada e sem motivo.";
}

/** A frase âmbar de cada mudança sem motivo. */
export function fraseSemMotivo(l: LinhaDoHistorico): string {
  const v = l.variacoes.length === 1 ? l.variacoes[0].rotulo : "";
  const temSaldo = l.de != null && l.para != null;
  if (l.tipo === "contagem" && temSaldo) {
    return "Em " + diaCurto(l.quando) + (l.quem ? ", " + l.quem + " contou " : ", a contagem deu ") + num(l.para as number) + (v ? " no " + v : "") + " e a Aura tinha " + num(l.de as number) + ".";
  }
  if (l.tipo === "saida_registrada") {
    return "Em " + diaCurto(l.quando) + (l.quem ? ", " + l.quem + " registrou" : ", foi registrada") + " a saída de " + pecas(Math.abs(l.pecas)) + (v ? " do " + v : "") + ", sem dizer o motivo.";
  }
  const quando = "Em " + diaCurto(l.quando) + ", às " + horaCurta(l.quando) + ", o estoque" + (v ? " do " + v : "");
  const mudou = temSaldo ? " foi mudado à mão de " + num(l.de as number) + " para " + num(l.para as number) : " foi mudado à mão";
  return quando + mudou + (l.quem ? " por " + l.quem : "") + ", sem dizer o motivo.";
}

/** O período começa antes de a Aura guardar cada mudança: a conta vale dali para a frente. */
export const fraseLimitada = (desde: string): string =>
  "A Aura guarda cada mudança do estoque desde " + diaCurto(desde) + ". A conta começa nesse dia.";
export function fraseSemConta(motivo: string | null): string {
  if (motivo === "servico") return "Serviço não tem estoque.";
  if (motivo === "antes_do_registro") return "Neste período a Aura ainda não guardava cada mudança do estoque, então não dá para fazer a conta.";
  return "Este kit é montado na hora da venda: quem tem estoque são as peças dele.";
}
/** Produto dividido entre as lojas, visto de uma delas: a conta é de todas, o Resultado é só dela. */
export const fraseCompartilhado = (loja?: string | null): string =>
  "As suas lojas dividem o estoque deste produto. Por isso a conta soma todas as lojas. O resultado, logo abaixo, é só " + (loja ? "da " + loja : "desta loja") + ".";
/** Quantas mudanças sem motivo cabem no cartão; o resto está na lista. */
export const MAX_SEM_MOTIVO = 5;
