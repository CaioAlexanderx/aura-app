// ============================================================
// AURA. — Cadastro de item · APRESENTAÇÃO (perfumaria, fase 0, 17/12/2026)
//
// Mockup perfumaria.html, tela 1. Na frente perfumaria o produto é a linha
// da fragrância ("Noite de Âmbar") e cada tamanho ou versão é uma
// apresentação: "Eau de Parfum · 100 ml". Por baixo é a grade de sempre,
// só com o eixo de tamanho (chave "|<rótulo>", matrixKey(null, rótulo)).
//
// Cada apresentação tem custo, preço e "Não vende" (tester), gravados no
// PUT /variations nos mapas `costs`, `prices` e `nao_vende` (mesma chave do
// `matrix`). Regras:
//   · preço vazio usa o preço do produto. A Aura NUNCA preenche preço.
//   · custo vazio usa o custo do produto.
//   · margem = (preço − custo) / preço, com o que vale de cada um.
// Funções puras: sem React.
// ============================================================
import { maskCurrency } from "@/utils/masks";
import { mascaraDeValor, valorDaMascara } from "./types";

// Textos da grade de Apresentação (mockup perfumaria.html, tela 1). Na
// perfumaria, a grade de "Cor e tamanho" usa os textos de sempre do perfil.
export const ROTULO_APRESENTACOES = "Apresentações";
export const BOTAO_NOVA_APRESENTACAO = "Nova apresentação";
export const EXEMPLO_DO_ML = "Ex.: 100";

export const CONCENTRACOES = [
  "Eau de Cologne",
  "Eau de Toilette",
  "Eau de Parfum",
  "Parfum",
  "Extrait",
  "Body splash",
  "Outro",
] as const;

export type Concentracao = (typeof CONCENTRACOES)[number];

/** "100", "100 ml", "7,5ml" → "100" / "7,5". Sem número (ou zero), null. */
export function mlDoTexto(txt: string | null | undefined): string | null {
  const limpo = String(txt == null ? "" : txt).trim().replace(/\s*ml$/i, "").replace(".", ",");
  if (!/^\d+(,\d+)?$/.test(limpo)) return null;
  const n = parseFloat(limpo.replace(",", "."));
  if (!(n > 0)) return null;
  // Tira o zero da frente ("050" → "50") e o ",0" do fim ("100,0" → "100").
  const [int, dec] = limpo.split(",");
  const inteiro = String(parseInt(int, 10));
  const decimal = dec ? dec.replace(/0+$/, "") : "";
  return decimal ? inteiro + "," + decimal : inteiro;
}

/**
 * O rótulo da apresentação, como no mockup:
 *   "Eau de Parfum · 100 ml"; tester: "Tester · Eau de Parfum 100 ml".
 * "Outro" usa o nome que a lojista escreveu; sem nome, só "100 ml".
 * Sem tamanho válido, null (nada a criar).
 */
export function rotuloDaApresentacao(o: {
  concentracao: Concentracao | string | null | undefined;
  ml: string | null | undefined;
  outro?: string | null;
  tester?: boolean;
}): string | null {
  const ml = mlDoTexto(o.ml);
  if (!ml) return null;
  const nome = o.concentracao === "Outro"
    ? String(o.outro || "").trim().replace(/\s+/g, " ")
    : String(o.concentracao || "").trim();
  if (o.tester) return "Tester · " + (nome ? nome + " " : "") + ml + " ml";
  return (nome ? nome + " · " : "") + ml + " ml";
}

/** O que falta para o "+" adicionar (29/12/2026, qa-pf-06). */
export function faltaNaApresentacao(concentracao: string | null | undefined, ml: string | null | undefined): string {
  if (!concentracao) return mlDoTexto(ml) ? "Escolha a concentração para adicionar." : "Escolha a concentração e digite o tamanho em ml.";
  return "Digite o tamanho em ml para adicionar.";
}

/** Valor digitado: só dígitos, em reais. Apagar tudo (ou zerar) deixa vazio,
 *  e vazio quer dizer "usa o do produto". */
export function mascaraDaApresentacao(v: string): string {
  const digitos = String(v || "").replace(/\D/g, "");
  if (!digitos || !(parseInt(digitos, 10) > 0)) return "";
  return maskCurrency(digitos);
}

/** Texto do campo a partir do que veio do servidor (null/0 = vazio). */
export function textoDoValor(n: number | string | null | undefined): string {
  const v = typeof n === "number" ? n : parseFloat(String(n == null ? "" : n));
  return v > 0 ? mascaraDeValor(v) : "";
}

/** O que vai no mapa do PUT: vazio = null (usa o do produto). */
export function valorParaGravar(txt: string | null | undefined): number | null {
  const t = String(txt || "").trim();
  if (!t) return null;
  const v = valorDaMascara(t);
  return v > 0 ? v : null;
}

/**
 * Margem da apresentação, em % (uma casa), ou null quando não dá para
 * calcular (sem preço, ou sem custo nem na apresentação nem no produto).
 * Preço e custo da apresentação vencem; vazios, valem os do produto.
 */
export function margemDaApresentacao(o: {
  preco: number | null | undefined;
  custo: number | null | undefined;
  precoDoProduto: number | null | undefined;
  custoDoProduto: number | null | undefined;
}): number | null {
  const p = Number(o.preco) > 0 ? Number(o.preco) : Number(o.precoDoProduto) || 0;
  const c = Number(o.custo) > 0 ? Number(o.custo) : Number(o.custoDoProduto) || 0;
  if (!(p > 0) || !(c > 0)) return null;
  return Math.round(((p - c) / p) * 1000) / 10;
}

/** "45,3%". null vira "—". */
export function fmtMargem(pct: number | null): string {
  if (pct == null || !isFinite(pct)) return "—";
  return pct.toFixed(1).replace(".", ",") + "%";
}

export type MapasDaApresentacao = {
  prices: Record<string, number | null>;
  costs?: Record<string, number | null>;
  nao_vende: Record<string, boolean>;
};

/**
 * Os mapas que vão no PUT /variations, só para as chaves da grade. Quem
 * não vê o custo (custo oculto) não manda `costs`: o servidor mantém o que
 * está gravado.
 */
export function mapasDaApresentacao(
  chaves: string[],
  precos: Record<string, string>,
  custos: Record<string, string>,
  naoVende: Record<string, boolean>,
  opts: { semCusto?: boolean } = {},
): MapasDaApresentacao {
  const prices: Record<string, number | null> = {};
  const costs: Record<string, number | null> = {};
  const nv: Record<string, boolean> = {};
  chaves.forEach((k) => {
    prices[k] = valorParaGravar(precos[k]);
    costs[k] = valorParaGravar(custos[k]);
    nv[k] = naoVende[k] === true;
  });
  return opts.semCusto ? { prices, nao_vende: nv } : { prices, costs, nao_vende: nv };
}

/** Lê os mapas do GET para o estado da tela (texto de campo e booleano). */
export function apresentacoesDoServidor(
  resp: { prices?: Record<string, number | null> | null; costs?: Record<string, number | null> | null; nao_vende?: Record<string, boolean> | null } | null | undefined,
  normalizar: <T>(m: Record<string, T> | null | undefined) => Record<string, T>,
): { precos: Record<string, string>; custos: Record<string, string>; naoVende: Record<string, boolean> } {
  const precos: Record<string, string> = {};
  const custos: Record<string, string> = {};
  const naoVende: Record<string, boolean> = {};
  const p = normalizar<number | null>(resp?.prices);
  const c = normalizar<number | null>(resp?.costs);
  const n = normalizar<boolean>(resp?.nao_vende);
  Object.keys(p).forEach((k) => { const t = textoDoValor(p[k]); if (t) precos[k] = t; });
  Object.keys(c).forEach((k) => { const t = textoDoValor(c[k]); if (t) custos[k] = t; });
  Object.keys(n).forEach((k) => { if (n[k] === true) naoVende[k] = true; });
  return { precos, custos, naoVende };
}

/** Selo da seção Estoque na grade de apresentação. */
export function seloDasApresentacoes(n: number): { tom: "ok" | "rec"; texto: string } {
  if (n <= 0) return { tom: "rec", texto: "adicione apresentações" };
  return { tom: "ok", texto: n + (n === 1 ? " apresentação" : " apresentações") };
}
