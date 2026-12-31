// ============================================================
// AURA. — Marcos da loja: os textos (30/12/2026)
//
// Mockups aprovados: F2-Primeira-venda, F2-Terceiro-dia e F2-Dez-produtos.
// Só fatos da loja, sem gênero e com o nome da loja sem artigo. Frase sem o
// dado que a sustenta não aparece.
// ============================================================
import { hojeEmSaoPaulo, reais } from "@/components/calendario-financeiro/regras";
import { qtdComUnidade } from "@/utils/matconUnits";
import type { DadosDaPrimeiraVenda, DadosDoTerceiroDia, DadosDosDezProdutos } from "@/services/marcosApi";

export const TEXTOS_MARCOS = {
  meta: "Marco da loja",
  primeiraVenda: "Primeira venda na Aura",
  terceiroDia: "Terceiro dia de vendas na Aura",
  resumo: "A partir de hoje, o resumo da loja chega uma vez por semana.",
  dezProdutos: "Dez produtos no estoque",
  montarLoja: "Já dá para montar a sua loja online com eles.",
  centesimaVenda: "Cem vendas na Aura",
  umAnoDeLoja: "Um ano de loja",
  arteDeAgradecer: "A arte para agradecer já está pronta.",
  outrasArtes: "Outras artes de marco",
  nuncaReais: "A arte nunca mostra valores em reais.",
  verArte: "Ver a arte",
  verRascunho: "Ver o rascunho da loja",
  etiquetas: "Folha de etiquetas",
  imprimirEtiquetas: "Dá para imprimir as etiquetas de todos numa folha.",
  chave: "Mostrar os marcos da loja",
  ondeFica: "Fica em Configurações",
} as const;

const FORMAS: Record<string, string> = {
  pix: " no Pix", dinheiro: " em dinheiro", debito: " no débito", cartao: " no crédito", credito: " no crédito", crediario: " no crediário",
};
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

/** "às 10h42", "às 10h", "à 1h05": 0h e 1h são uma hora só. */
function as(hora: number, minuto = 0): string {
  return (hora < 2 ? "à " : "às ") + hora + "h" + (minuto ? String(minuto).padStart(2, "0") : "");
}

/** "das 10h às 11h", "da 1h às 2h" */
export const faixaDaHora = (h: number): string => (h < 2 ? "da " : "das ") + h + "h " + as((h + 1) % 24);

/** "", "ontem" ou "em 4 de janeiro", no dia de Brasília. */
function diaDaVenda(em: Date, agora: Date): string {
  const dia = hojeEmSaoPaulo(em);
  if (dia === hojeEmSaoPaulo(agora)) return "";
  if (dia === hojeEmSaoPaulo(new Date(agora.getTime() - 24 * 3600 * 1000))) return "ontem";
  return "em " + Number(dia.slice(8, 10)) + " de " + MESES[Number(dia.slice(5, 7)) - 1];
}

/**
 * "Ateliê Marê fez a primeira venda na Aura: R$ 129,00 no Pix, às 10h42."
 * `valor` já vem escrito: no Painel o olho fechado o esconde.
 */
export function frasePrimeiraVenda(d: DadosDaPrimeiraVenda, loja: string, agora: Date, valor = reais(d.valor)): string {
  const em = new Date(d.em);
  const [h, min] = em.toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit", hour12: false }).split(":").map(Number);
  const quando = [diaDaVenda(em, agora), d.sem_hora ? "" : as(h % 24, min)].filter(Boolean).join(", ");
  const como = d.origem === "online" ? " na loja online" : FORMAS[d.forma || ""] || "";
  return (loja ? loja + " fez a primeira venda" : "Primeira venda") + " na Aura: " + valor + como + (quando ? ", " + quando : "") + ".";
}

/** "Mais vendida até aqui: rasteirinha caramelo, 4 pares. Hora mais cheia: das 10h às 11h." */
export function fraseTerceiroDia(d: DadosDoTerceiroDia): string | null {
  const frases: string[] = [];
  const mais = d.mais_vendida;
  if (mais) {
    const un = String(mais.unidade || "un").toLowerCase();
    frases.push("Mais vendida até aqui: " + mais.nome + ", " + (un === "un" ? qtdComUnidade(mais.quantidade, "") + " unidades" : qtdComUnidade(mais.quantidade, un)) + ".");
  }
  if (d.hora_cheia != null) frases.push("Hora mais cheia: " + faixaDaHora(d.hora_cheia) + ".");
  return frases.length ? frases.join(" ") : null;
}

/** O que dá para fazer com os dez produtos, de acordo com os botões do cartão. */
export const fraseDosDezProdutos = (loja: boolean, etiquetas: boolean): string | null =>
  loja ? TEXTOS_MARCOS.montarLoja : etiquetas ? TEXTOS_MARCOS.imprimirEtiquetas : null;

/** A loja online entra só para quem a tem no plano e ainda não a publicou. */
export const convidaParaLoja = (d: DadosDosDezProdutos, temCanal: boolean): boolean => temCanal && d.loja_online !== "publicada";
