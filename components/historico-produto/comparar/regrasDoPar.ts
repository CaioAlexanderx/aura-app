// "Lado a lado com outro produto": a frase, a tabela, as barras e a busca.
import { normalizeUnit } from "@/utils/matconUnits";
import { TITULO_DAS_BARRAS, barrasProntas, etiqueta } from "../regras/resultado";
import { contaPorPeca, pecas, umaCasa } from "../regras/textos";
import { NENHUMA, haDias, quantidade, saiuSemVenda, valorDaMedida, type Mascara } from "./regras";
import type { Achado, LadoDoPar, Par, ProdutoCurto } from "./tipos";

/** Peça com peça, metro com metro: só assim "a mais" quer dizer alguma coisa. */
export function mesmaMedida(p: Par): boolean {
  const a = p.este.unidade, b = p.outro.unidade;
  return contaPorPeca(a) ? contaPorPeca(b) : normalizeUnit(a) === normalizeUnit(b);
}

export function fraseDoPar(p: Par): string {
  const { este, outro } = p;
  const u = este.unidade;
  const mais = Math.round((este.pecas - outro.pecas) * 1000) / 1000;
  const vendas = este.pecas <= 0 && outro.pecas <= 0 ? "Nenhum dos dois vendeu neste período."
    : !mesmaMedida(p) ? "Este produto vendeu " + pecas(este.pecas, u) + " e " + outro.nome + " vendeu " + pecas(outro.pecas, outro.unidade) + " neste período."
    : mais === 0 ? "Os dois venderam " + pecas(este.pecas, u) + " neste período."
    : mais > 0 ? "Este produto vendeu " + pecas(mais, u) + " a mais que " + outro.nome + " neste período."
    : outro.nome + " vendeu " + pecas(-mais, u) + " a mais que este produto neste período.";
  return vendas + (este.semVenda !== outro.semVenda
    ? " Saíram sem venda: " + saiuSemVenda(este.semVenda, u) + " deste e " + saiuSemVenda(outro.semVenda, outro.unidade) + " do outro." : "");
}

/** "1 a cada 2 semanas", "1,6 por semana", "sem venda". */
export function ritmo(l: Pick<LadoDoPar, "porSemana" | "unidade">): string {
  const r = l.porSemana;
  if (!(r > 0)) return "sem venda";
  const cada = Math.round(1 / r);
  if (cada >= 2) return quantidade(1, l.unidade) + " a cada " + cada + " semanas";
  return (r < 1.05 ? quantidade(1, l.unidade) : contaPorPeca(l.unidade) ? umaCasa(r) : quantidade(r, l.unidade)) + " por semana";
}

export type LinhaDoPar = { rotulo: string; este: string; outro: string; melhor: "este" | "outro" | null };
export function linhasDoPar(p: Par, m: Mascara): LinhaDoPar[] {
  const comparavel = mesmaMedida(p);
  const linha = (rotulo: string, escreve: (l: LadoDoPar) => string, nota?: (l: LadoDoPar) => number | null): LinhaDoPar => {
    const a = nota ? nota(p.este) : null, b = nota ? nota(p.outro) : null;
    return { rotulo, este: escreve(p.este), outro: escreve(p.outro), melhor: a === null || b === null || a === b ? null : a > b ? "este" : "outro" };
  };
  const emPecas = (nota: (l: LadoDoPar) => number) => (comparavel ? nota : undefined);
  // "Nenhuma" ganha de qualquer quantidade, em peça ou em metro.
  const umNaoPerdeu = p.este.semVenda === 0 || p.outro.semVenda === 0;
  return [
    linha(comparavel ? "Peças vendidas" : "Quantidade vendida", (l) => (l.pecas === 0 ? NENHUMA : quantidade(l.pecas, l.unidade)), emPecas((l) => l.pecas)),
    linha("Faturamento", (l) => valorDaMedida("faturamento", l.faturamento, { m }), (l) => l.faturamento),
    ...(p.custo ? [
      linha("Lucro", (l) => valorDaMedida("lucro", l.lucro, { m }), (l) => l.lucro),
      linha("Margem", (l) => valorDaMedida("margem", l.margem, { m }), (l) => l.margem),
    ] : []),
    linha("Ritmo", ritmo, emPecas((l) => l.porSemana)),
    linha("Última venda", (l) => haDias(l.ultimaVenda), (l) => -(l.ultimaVenda ?? Infinity)),
    linha("Saiu sem venda", (l) => saiuSemVenda(l.semVenda, l.unidade), comparavel || umNaoPerdeu ? (l) => -l.semVenda : undefined),
    // Preço e estoque não têm melhor nem pior.
    linha("Preço na etiqueta", (l) => (l.preco === null ? "—" : m(etiqueta({ menor: l.preco, maior: l.precoMaior ?? l.preco })))),
    linha("No estoque hoje", (l) => (l.estoque === null ? "—" : quantidade(l.estoque, l.unidade))),
  ];
}

export type BarraDoPar = { rotulo: string; este: number; outro: number; vazioEste: boolean; vazioOutro: boolean };
/** Até 84 px, nunca menos de 3. */
export function barrasDoPar(p: Par): { titulo: string; aria: string; barras: BarraDoPar[] } {
  const maior = Math.max(1, ...p.barras.flatMap((b) => [b.este, b.outro]));
  const altura = (n: number) => Math.max(Math.round((n / maior) * 84), 3);
  const nomes = barrasProntas(p.barras.map((b) => ({ ...b, pecas: b.este })), p.barrasPor, p.este.unidade);
  const titulo = TITULO_DAS_BARRAS[p.barrasPor];
  return {
    titulo,
    aria: titulo + ". " + p.barras.map((b, i) => nomes[i].aria + ", " + p.outro.nome + " " + quantidade(b.outro, p.outro.unidade)).join("; "),
    barras: p.barras.map((b, i) => ({ rotulo: nomes[i].rotulo, este: altura(b.este), outro: altura(b.outro), vazioEste: !b.este, vazioOutro: !b.outro })),
  };
}

/** Quatro atalhos; o escolhido na busca ou na fila entra no lugar do último. */
export function atalhos(vizinhos: ProdutoCurto[], outro: ProdutoCurto | null): ProdutoCurto[] {
  const quatro = vizinhos.slice(0, 4);
  return !outro || quatro.some((v) => v.id === outro.id) ? quatro : [...quatro.slice(0, 3), outro];
}

/** "Calças · 22 vendidas", "Tecidos · 12,5 m vendidos", "sem venda". */
export function detalheDoAchado(a: Achado): string {
  const vendas = a.vendidas > 0 ? quantidade(a.vendidas, a.unidade) + (!contaPorPeca(a.unidade) ? " vendidos" : a.vendidas === 1 ? " vendida" : " vendidas") : "sem venda";
  return [a.categoria, vendas].filter(Boolean).join(" · ");
}
