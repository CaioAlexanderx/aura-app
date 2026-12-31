// ============================================================
// AURA. — Caixa: a quantidade antes do produto, no campo da busca (31/12/2026)
//
// Uma loja lançou um produto, quis três do seguinte, apertou * e 3, e as três
// foram para o que já tinha entrado. Agora a quantidade digitada no campo é
// sempre a do PRÓXIMO produto:
//
//   3*          três do próximo (vira o selo "3 ×" no campo)
//   *3 + Enter  o mesmo
//   3*4681      três do 4681, direto (código ou nome)
//   4681*3      três do 4681: só quando a esquerda é um código exato da loja
//               com 4 dígitos ou mais e a direita não é um código
//   4681*       falta dizer quantas
//
// Aqui só a leitura e a conferência, sem tela: o que o texto quer dizer e se
// a quantidade serve para o produto. Quem lança é o caminho de sempre
// (hooks/usePdvState). O que o leitor de código manda não passa por aqui: a
// rajada é o código inteiro, mesmo com * no meio (utils/leituraRapida).
// ============================================================
import { isFractionalUnit } from "@/utils/matconUnits";
import { usaCampoDecimal, usaPecasNoMilheiro, unidadesParaMilheiro } from "@/components/screens/pdv/matconQty";

/** Acima disto o número costuma ser um código digitado no lugar errado. */
export const QUANTIDADE_MAXIMA = 999;
/** Peças no milheiro: o mesmo limite do campo do carrinho (7 algarismos). */
export const PECAS_MAXIMAS = 9999999;
/** Para "4681*3": a esquerda só é código com este tamanho ou mais. */
export const DIGITOS_DO_CODIGO = 4;

export const TEXTOS_DA_QUANTIDADE = {
  rotulo: "Próximo produto",
  vazio: "Código, nome ou 3* para três",
  vazioComSelo: "Código ou nome",
  rotuloDoItem: (produto: string) => "Mudando a quantidade de " + produto,
  vazioDoItem: (n: string) => "Agora " + n + ". Digite a nova.",
  quantasDe: (produto: string) => "Quantas unidades de " + produto + "? Digite e aperte Enter.",
  quantasDoProximo: "Quantas unidades do próximo? Digite o número e aperte Enter.",
  confira: (n: string) => "Confira a quantidade: " + n + ". Ela vem antes do asterisco.",
  porUnidade: (produto: string) => produto + " é vendido por unidade.",
  semVirgula: "Digite a quantidade sem vírgula.",
  maiorQueZero: "A quantidade precisa ser maior que zero.",
  faltaProduto: "Falta o produto. Digite o código ou o nome.",
  numeroDoItem: "Digite a quantidade em número, de 1 a 999.",
  delDeNovo: (produto: string) => "Aperte Del de novo para tirar " + produto + ".",
  enterColoca: "Enter coloca",
  enterEscolhe: "Enter abre a escolha",
  enterConfirma: "Enter confirma",
  doProximo: (n: string) => n + " do próximo produto",
  ficaCom: (n: string) => "fica com " + n,
};

export type LeituraDaBusca =
  | { tipo: "vazio" }
  /** "3*" ou "*3": só a quantidade. `pronta` = o asterisco fechou o número ("3*"). */
  | { tipo: "quantidade"; n: number; pronta: boolean }
  /** Procurar `texto`; `n` = a quantidade escrita antes dele ("3*nome"), ou null. */
  | { tipo: "produto"; texto: string; n: number | null; porCodigo?: boolean }
  /** Falta o número: "4681*" (com o código) ou só "*" (null). */
  | { tipo: "faltaNumero"; codigo: string | null };

const NUMERO = "(?:\\d{1,3}(?:\\.\\d{3})+|\\d+(?:[.,]\\d{1,3})?)";
const SO_NUMERO = new RegExp("^" + NUMERO + "$");
const NUMERO_DEPOIS = new RegExp("^\\*\\s*(" + NUMERO + ")$");
const NUMERO_ANTES = new RegExp("^(" + NUMERO + ")\\s*\\*\\s*(.*)$");

/** "3" → 3, "2,5" ou "2.5" → 2,5, "1.500" → 1500. Outra coisa → null. */
export function lerNumero(texto: string): number | null {
  const t = (texto || "").trim();
  if (!SO_NUMERO.test(t)) return null;
  const n = /^\d{1,3}(\.\d{3})+$/.test(t) ? Number(t.replace(/\./g, "")) : Number(t.replace(",", "."));
  return isFinite(n) ? n : null;
}

/** 2.5 → "2,5"; 1500 → "1500" (como a pessoa digitou, sem ponto de milhar). */
export function escreverNumero(n: number): string {
  return String(Math.round(n * 1000) / 1000).replace(".", ",");
}

/**
 * O que o texto do campo quer dizer. `temCodigo` responde se a loja tem um
 * produto com exatamente aquele código.
 */
export function lerBusca(texto: string, temCodigo: (codigo: string) => boolean): LeituraDaBusca {
  const t = (texto || "").trim();
  if (!t) return { tipo: "vazio" };
  // Sem asterisco, ou um código da loja que tem asterisco: a busca de sempre.
  if (t.indexOf("*") < 0 || (t.length > 1 && temCodigo(t))) return { tipo: "produto", texto: t, n: null };
  if (t === "*") return { tipo: "faltaNumero", codigo: null };
  const depois = NUMERO_DEPOIS.exec(t);
  if (depois) return { tipo: "quantidade", n: lerNumero(depois[1]) as number, pronta: false };
  const antes = NUMERO_ANTES.exec(t);
  if (!antes) return { tipo: "produto", texto: t, n: null };
  const esquerda = antes[1];
  const direita = antes[2].trim();
  if (/^\d+$/.test(esquerda) && esquerda.length >= DIGITOS_DO_CODIGO && temCodigo(esquerda)) {
    if (!direita) return { tipo: "faltaNumero", codigo: esquerda };
    const n = lerNumero(direita);
    if (n !== null && !temCodigo(direita)) return { tipo: "produto", texto: esquerda, n, porCodigo: true };
  }
  const n = lerNumero(esquerda) as number;
  return direita ? { tipo: "produto", texto: direita, n } : { tipo: "quantidade", n, pronta: true };
}

/** O que a grade procura enquanto se digita: só a parte do produto. */
export function termoDaBusca(texto: string, leitura: LeituraDaBusca): string {
  if (leitura.tipo === "produto") return leitura.n === null ? texto : leitura.texto;
  return leitura.tipo === "faltaNumero" ? leitura.codigo || "" : "";
}

type ProdutoDaConferencia = { name?: string | null; unit?: string | null };
export type Conferencia = { ok: true; qty: number } | { ok: false; erro: string };

/** Só o número, antes de saber o produto. `vendeMilheiro` = a loja tem produto em milheiro. */
export function conferirNumero(n: number, vendeMilheiro: boolean): string | null {
  if (!(n > 0)) return TEXTOS_DA_QUANTIDADE.maiorQueZero;
  return n > (vendeMilheiro ? PECAS_MAXIMAS : QUANTIDADE_MAXIMA) ? TEXTOS_DA_QUANTIDADE.confira(escreverNumero(n)) : null;
}

/**
 * A quantidade serve para este produto? `qty` é o que vai para o carrinho
 * (no milheiro as peças viram fração: 500 → 0,5).
 */
export function conferirQuantidade(n: number, produto: ProdutoDaConferencia, matcon: boolean): Conferencia {
  const pecas = usaPecasNoMilheiro(matcon, produto.unit);
  const erro = conferirNumero(n, pecas);
  if (erro) return { ok: false, erro };
  if (!usaCampoDecimal(matcon, produto.unit) && n % 1 !== 0) {
    // Metro, quilo e outras medidas em loja que só vende inteiro: "por unidade"
    // não seria verdade.
    return { ok: false, erro: isFractionalUnit(produto.unit) ? TEXTOS_DA_QUANTIDADE.semVirgula : TEXTOS_DA_QUANTIDADE.porUnidade(produto.name || "Este produto") };
  }
  return { ok: true, qty: pecas ? unidadesParaMilheiro(n) : Math.round(n * 1000) / 1000 };
}

/** O número digitado para um item que já entrou (↑, número, Enter). */
export function conferirDoItem(texto: string, produto: ProdutoDaConferencia, matcon: boolean): Conferencia {
  const n = lerNumero(texto);
  const pecas = usaPecasNoMilheiro(matcon, produto.unit);
  if (n === null || conferirNumero(n, pecas)) return { ok: false, erro: TEXTOS_DA_QUANTIDADE.numeroDoItem };
  return conferirQuantidade(n, produto, matcon);
}

/** "3 × Interruptor", "2,5 m × Fio". */
export function tituloDaPrevia(n: number, produto: ProdutoDaConferencia, matcon: boolean): string {
  const unidade = usaCampoDecimal(matcon, produto.unit) ? " " + String(produto.unit).trim() : "";
  return escreverNumero(n) + unidade + " × " + (produto.name || "");
}

/** Soma no carrinho sem sobra de ponto flutuante (0,1 + 0,2). */
export function somarQuantidade(atual: number, mais: number): number {
  return Math.round(((Number(atual) || 0) + mais) * 1000) / 1000;
}
