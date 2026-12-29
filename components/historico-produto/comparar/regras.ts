// "Comparar": as medidas, a fila e as frases, escritas como no mockup da Nina
// (aprovado em 29/12/2026).
import { PERIODO_MAX_DIAS, diasEntre, somaDias, type OrdemApi } from "@/utils/relatorioProdutos";
import { rotaDoRelatorioDeProdutos } from "@/utils/relatorioPeloLink";
import { brl, contaPorPeca, faixaCurta, num, pecas, umaCasa } from "../regras/textos";
import type { Comparacao, LinhaDaFila, Medida, MedidaComparada } from "./tipos";

/** `soma`: em todas as lojas, é a soma delas. `ordem`: a mesma fila no Relatório de produtos. */
type Definicao = { rotulo: string; fila: string; soma?: boolean; ordem: OrdemApi };
export const MEDIDAS: Record<Medida, Definicao> = {
  pecas: { rotulo: "Peças vendidas", fila: "Quem mais vendeu", soma: true, ordem: "vendidos" },
  faturamento: { rotulo: "Faturamento", fila: "Quem mais faturou", soma: true, ordem: "faturamento" },
  lucro: { rotulo: "Lucro", fila: "Quem mais deu lucro", soma: true, ordem: "lucro" },
  margem: { rotulo: "Margem", fila: "Quem tem a maior margem", ordem: "margem" },
  ultima_venda: { rotulo: "Última venda", fila: "Quem vendeu há menos tempo", ordem: "ultima_venda" },
  // O Relatório não tem esta medida: abre por peças vendidas.
  sem_venda: { rotulo: "Saiu sem venda", fila: "Quem teve menos saída sem venda", soma: true, ordem: "vendidos" },
};

/** Esconde o dinheiro quando a pessoa fechou o olho. */
export type Mascara = (texto: string) => string;
const igual: Mascara = (t) => t;

/** "7", "4,3"; o que não se conta por peça leva a medida ("12,5 m²"). */
export function quantidade(n: number, unidade?: string | null): string {
  if (!contaPorPeca(unidade)) return pecas(Math.round(n * 100) / 100, unidade);
  return Number.isInteger(n) ? num(n) : umaCasa(n);
}
/** "hoje", "há 1 dia", "há 15 dias"; sem venda em um ano, "sem venda". */
export function haDias(n: number | null): string {
  if (n === null) return "sem venda";
  const d = Math.round(n);
  return d <= 0 ? "hoje" : "há " + d + (d === 1 ? " dia" : " dias");
}
export const NENHUMA = "nenhuma";
/** "nenhuma", "1 peça", "1,1 peças". */
export function saiuSemVenda(n: number, unidade?: string | null): string {
  if (n === 0) return NENHUMA;
  return contaPorPeca(unidade) ? quantidade(n) + (n === 1 ? " peça" : " peças") : pecas(Math.round(n * 100) / 100, unidade);
}
export function valorDaMedida(chave: Medida, n: number | null, o: { unidade?: string | null; m?: Mascara } = {}): string {
  const m = o.m || igual;
  if (chave === "ultima_venda") return haDias(n);
  if (n === null) return "—";
  if (chave === "pecas") return quantidade(n, o.unidade);
  if (chave === "sem_venda") return saiuSemVenda(n, o.unidade);
  return m(chave === "margem" ? umaCasa(n) + "%" : brl(n));
}

// ── Onde: a categoria, a loja ou todas as lojas ─────────────
export function lugar(c: Pick<Comparacao, "ambito" | "categoria" | "todas">): { da: string; na: string; semVenda: string; verTudo: string } {
  if (c.ambito === "categoria" && c.categoria) {
    const nome = c.categoria.nome;
    return { da: "de " + nome, na: "em " + nome, semVenda: nome + " não teve venda neste período.", verTudo: "Ver a categoria toda" };
  }
  return c.todas
    ? { da: "das lojas", na: "nas lojas", semVenda: "As lojas não tiveram venda neste período.", verTudo: "Ver a fila de todas as lojas" }
    : { da: "da loja", na: "na loja", semVenda: "A loja não teve venda neste período.", verTudo: "Ver a loja toda" };
}
export const nomeDoAmbitoLoja = (todas: boolean): string => (todas ? "Em todas as lojas" : "Na loja inteira");
export const fraseDoTopo = (p: Comparacao["periodo"]): string => "Como este produto se sai perto dos outros, de " + faixaCurta(p.de, p.ate) + ".";
export const quantosProdutos = (c: Comparacao): string =>
  num(c.produtos) + (c.produtos === 1 ? " produto " : " produtos ") + lugar(c).na + ". Toque numa medida para ver a fila dela.";
/** A categoria só tem este produto: não há com quem medir. */
export const soEleNaCategoria = (c: Comparacao): boolean => c.ambito === "categoria" && c.produtos <= 1;

// ── Medidas ─────────────────────────────────────────────────
/** Quem nunca vendeu conta 120 dias, para a barra não achatar as outras. */
const TETO_DIAS = 120;
const naBarra = (chave: Medida, n: number | null): number => (chave === "ultima_venda" ? Math.min(n ?? TETO_DIAS, TETO_DIAS) : n ?? 0);
const largura = (n: number, maior: number): number => Math.max(Math.round((n / maior) * 100), 2);

/** O que é peça num produto e metro no outro não entra em média nem em fila. */
const semComparar = (chave: Medida, misturadas?: boolean): boolean => !!misturadas && (chave === "pecas" || chave === "sem_venda");
/** O cartão marcado: o que a pessoa tocou, se ele tem fila aqui; senão, o da fila que veio. */
export const medidaMarcada = (c: Comparacao, tocada: Medida): Medida =>
  c.medidas.some((x) => x.chave === tocada) && !semComparar(tocada, c.unidadesMisturadas) ? tocada : c.medida;

export type MedidaPronta = { chave: Medida; rotulo: string; posicao: string | null; este: string; /** null = só o valor deste produto, sem fila. */ media: string | null; larguraEste: number; larguraMedia: number; aviso: boolean };
export function medidaPronta(x: MedidaComparada, o: { unidade?: string | null; m?: Mascara; misturadas?: boolean } = {}): MedidaPronta {
  const sozinha = semComparar(x.chave, o.misturadas);
  const este = naBarra(x.chave, x.este);
  const media = naBarra(x.chave, x.media);
  const maior = Math.max(este, media, 0.01) * 1.08;
  return {
    chave: x.chave, rotulo: x.chave === "pecas" && (sozinha || !contaPorPeca(o.unidade)) ? "Quantidade vendida" : MEDIDAS[x.chave].rotulo,
    posicao: x.posicao && !sozinha ? num(x.posicao) + "º de " + num(x.de) : null,
    este: x.chave === "pecas" && x.este === 0 ? NENHUMA : valorDaMedida(x.chave, x.este, o),
    // Média sem ninguém na fila: não há número, nem "sem venda".
    media: sozinha ? null : x.media === null ? "—" : valorDaMedida(x.chave, x.media, o),
    larguraEste: x.este === null && x.chave !== "ultima_venda" ? 0 : largura(este, maior),
    larguraMedia: x.media === null ? 0 : largura(media, maior),
    aviso: !sozinha && x.chave === "sem_venda" && (x.este || 0) > (x.media || 0),
  };
}

/** As letras miúdas embaixo das medidas: o que a média não conta. */
export function notasDasMedidas(c: Comparacao): string[] {
  const notas: string[] = [];
  if (c.unidadesMisturadas) {
    const quem = c.ambito === "categoria" && c.categoria ? c.categoria.nome + " tem produtos" : c.todas ? "As lojas vendem" : "A loja vende";
    notas.push(quem + " em unidades diferentes. Aqui a comparação vale pelo faturamento.");
  }
  const lucro = c.medidas.find((x) => x.chave === "lucro");
  if (lucro && lucro.de > 0 && lucro.de < c.produtos) {
    notas.push("Lucro e margem contam só " + (lucro.de === 1 ? "o produto que vendeu e tem" : "os " + num(lucro.de) + " produtos que venderam e têm") + " custo cadastrado.");
  }
  return notas;
}

export function fatiaPronta(c: Comparacao): { texto: string; largura: number | null } {
  const onde = lugar(c);
  if (c.fatia === null || !(c.faturamentoTotal > 0)) return { texto: onde.semVenda, largura: null };
  if ((c.medidas.find((x) => x.chave === "pecas")?.este || 0) <= 0) return { texto: "Nenhuma venda deste produto neste período.", largura: null };
  const quanto = c.fatia < 10 ? umaCasa(c.fatia) : num(Math.round(c.fatia));
  return { texto: "Este produto fez " + quanto + "% do faturamento " + onde.da + " neste período.", largura: Math.min(Math.max(Math.round(c.fatia), 1), 100) };
}

// ── Fila ────────────────────────────────────────────────────
export const tituloDaFila = (c: Comparacao): string => MEDIDAS[c.medida].fila + " " + lugar(c).na;
export const NOTA_SEM_VENDA = "Conta tudo o que saiu do estoque sem uma venda: perda, defeito, brinde, uso da loja, furto e o que ficou sem motivo.";

export type FilaPronta = { linha: LinhaDaFila; posicao: string; valor: string; detalhe: string | null; largura: number; salto: boolean };
export function filaPronta(c: Comparacao, o: { m?: Mascara; lojaDe: (id: string | null) => string | null }): FilaPronta[] {
  const maior = Math.max(0.01, ...c.fila.map((l) => naBarra(c.medida, l.valor)));
  return c.fila.map((l, i) => {
    const como = { m: o.m, unidade: l.unidade };
    // Em todas as lojas: de onde veio a soma, ou a única loja que tem o produto.
    const loja = c.todas && MEDIDAS[c.medida].soma && !l.porLoja ? o.lojaDe(l.loja) : null;
    const lojas = l.porLoja ? l.porLoja.map((x) => x.nome + " " + valorDaMedida(c.medida, x.valor, como)).join(" · ") : loja ? "só na " + loja : null;
    return {
      linha: l, posicao: num(l.posicao) + "º", valor: c.medida === "pecas" && l.valor === 0 ? NENHUMA : valorDaMedida(c.medida, l.valor, como),
      detalhe: [c.ambito === "loja" && !l.este ? l.categoria : null, lojas].filter(Boolean).join(" · ") || null,
      largura: largura(naBarra(c.medida, l.valor), maior),
      salto: i > 0 && l.lugar > c.fila[i - 1].lugar + 1,
    };
  });
}

/** O Relatório de produtos na mesma categoria, período e ordem. Ele aceita até um ano: acima disso, os últimos 366 dias. */
export function rotaDaFilaToda(c: Comparacao): string {
  const { de, ate } = c.periodo;
  const longo = diasEntre(de, ate) + 1 > PERIODO_MAX_DIAS;
  return rotaDoRelatorioDeProdutos({
    categoria: c.ambito === "categoria" && c.categoria ? c.categoria.filtro : null,
    de: longo ? somaDias(ate, 1 - PERIODO_MAX_DIAS) : de, ate, ordem: MEDIDAS[c.medida].ordem,
  });
}
