// ============================================================
// AURA. — Mapa olfativo e preferências (Perfumaria, fase 4, 18/12/2026)
//
// Contrato perfumaria-fase4-contrato.md; mockup perfumaria.html, tela 1
// (painel "Acordes") e cabeçalho da tela 5 ("já levou 3 amadeirados").
//
// Só contas puras, sem tela:
//   · as listas fixas (iguais às do servidor, services/olfativo.js) e os
//     rótulos que a tela mostra;
//   · normalização de nota (a mesma regra do servidor: sem repetir, sem
//     diferenciar maiúscula e acento);
//   · o que vai no PUT (ficha do produto e preferências do cliente) e se
//     algo mudou;
//   · o texto "já levou N amadeirados" e o texto da busca do Caixa.
//
// Liga só na frente perfumaria (company.segment), como a ficha da fase 0.
// Sem plano: é do Essencial.
// ============================================================
import { normalizeText } from "@/utils/productSearch";

export type Familia = "amadeirado" | "floral" | "oriental" | "citrico" | "frutado" | "aromatico" | "chipre" | "aquatico" | "gourmand" | "verde";
export type Fixacao = "curta" | "media" | "longa";
export type Projecao = "leve" | "media" | "forte";
export type Ocasiao = "dia" | "noite" | "calor" | "frio" | "trabalho" | "festa";
export type Classificacao = "masculino" | "feminino" | "unissex";

type Opcao<T extends string> = { id: T; rotulo: string };

export const FAMILIAS: Opcao<Familia>[] = [
  { id: "amadeirado", rotulo: "Amadeirado" },
  { id: "floral", rotulo: "Floral" },
  { id: "oriental", rotulo: "Oriental" },
  { id: "citrico", rotulo: "Cítrico" },
  { id: "frutado", rotulo: "Frutado" },
  { id: "aromatico", rotulo: "Aromático" },
  { id: "chipre", rotulo: "Chipre" },
  { id: "aquatico", rotulo: "Aquático" },
  { id: "gourmand", rotulo: "Gourmand" },
  { id: "verde", rotulo: "Verde" },
];

/** Plural minúsculo para "já levou 3 amadeirados". */
const PLURAL: Record<Familia, [string, string]> = {
  amadeirado: ["amadeirado", "amadeirados"],
  floral: ["floral", "florais"],
  oriental: ["oriental", "orientais"],
  citrico: ["cítrico", "cítricos"],
  frutado: ["frutado", "frutados"],
  aromatico: ["aromático", "aromáticos"],
  chipre: ["chipre", "chipres"],
  aquatico: ["aquático", "aquáticos"],
  gourmand: ["gourmand", "gourmands"],
  verde: ["verde", "verdes"],
};

export const FIXACOES: Opcao<Fixacao>[] = [
  { id: "curta", rotulo: "Curta · até 4 h" },
  { id: "media", rotulo: "Média · 4 a 8 h" },
  { id: "longa", rotulo: "Longa · 8 h ou mais" },
];

export const PROJECOES: Opcao<Projecao>[] = [
  { id: "leve", rotulo: "Leve" },
  { id: "media", rotulo: "Média" },
  { id: "forte", rotulo: "Forte" },
];

export const OCASIOES: Opcao<Ocasiao>[] = [
  { id: "dia", rotulo: "Dia" },
  { id: "noite", rotulo: "Noite" },
  { id: "calor", rotulo: "Calor" },
  { id: "frio", rotulo: "Frio" },
  { id: "trabalho", rotulo: "Trabalho" },
  { id: "festa", rotulo: "Festa" },
];

export const CLASSIFICACOES: Opcao<Classificacao>[] = [
  { id: "masculino", rotulo: "Masculino" },
  { id: "feminino", rotulo: "Feminino" },
  { id: "unissex", rotulo: "Unissex" },
];

/** Botões prontos de nota (decisão 4 do mockup: lista nossa, nada copiado). */
export const NOTAS_SUGERIDAS: readonly string[] = [
  "Bergamota", "Limão", "Laranja", "Pimenta", "Gengibre", "Cardamomo", "Lavanda", "Gerânio",
  "Rosa", "Jasmim", "Flor de laranjeira", "Íris", "Violeta", "Canela", "Baunilha", "Âmbar",
  "Cedro", "Sândalo", "Vetiver", "Patchouli", "Almíscar", "Couro", "Oud", "Fava tonka",
  "Musgo de carvalho", "Maçã", "Pera", "Frutas vermelhas", "Coco", "Chá verde", "Menta", "Notas aquáticas",
];

export const TAMANHOS_SUGERIDOS: readonly number[] = [10, 30, 50, 75, 100, 200];

export const MAX_NOTA = 30;
export const MAX_NOTAS_POR_CAMADA = 10;
export const MAX_NOTAS_DO_CLIENTE = 15;
export const MAX_OBSERVACAO = 200;

export const FRASE_DA_FICHA = "Preenchido uma vez na linha. Vale para todos os tamanhos e versões.";

/** A loja usa o mapa olfativo? Só a frente perfumaria. */
export function mapaOlfativoLigado(segment: string | null | undefined): boolean {
  return segment === "perfumaria";
}

function rotuloDe<T extends string>(lista: Opcao<T>[], id: string | null | undefined): string {
  if (!id) return "";
  const o = lista.find((x) => x.id === id);
  return o ? o.rotulo : "";
}
export const rotuloDaFamilia = (id?: string | null) => rotuloDe(FAMILIAS, id);
export const rotuloDaFixacao = (id?: string | null) => rotuloDe(FIXACOES, id);
export const rotuloDaProjecao = (id?: string | null) => rotuloDe(PROJECOES, id);
export const rotuloDaClassificacao = (id?: string | null) => rotuloDe(CLASSIFICACOES, id);
export const rotuloDaOcasiao = (id?: string | null) => rotuloDe(OCASIOES, id);

// ── notas ───────────────────────────────────────────────────
/** Chave de comparação: sem acento, sem diferença de maiúscula. */
export function chaveDaNota(s: string): string {
  return normalizeText(s);
}

/** "  cedro   do atlas " -> "Cedro do atlas"; vazio -> null. */
export function normalizarNota(raw: string): string | null {
  const s = String(raw ?? "").replace(/\s+/g, " ").trim();
  if (!s) return null;
  return s.charAt(0).toLocaleUpperCase("pt-BR") + s.slice(1);
}

export function temNota(lista: readonly string[], nota: string): boolean {
  const k = chaveDaNota(nota);
  return lista.some((n) => chaveDaNota(n) === k);
}

/** Liga/desliga uma nota (botão pronto ou digitada). Respeita o teto. */
export function alternarNota(lista: readonly string[], nota: string, max: number): string[] {
  const n = normalizarNota(nota);
  if (!n) return [...lista];
  if (temNota(lista, n)) return lista.filter((x) => chaveDaNota(x) !== chaveDaNota(n));
  if (lista.length >= max || n.length > MAX_NOTA) return [...lista];
  return [...lista, n];
}

export function alternarNaLista<T extends string>(lista: readonly T[], id: T): T[] {
  return lista.includes(id) ? lista.filter((x) => x !== id) : [...lista, id];
}

/** Na ordem da lista fixa (a mesma do servidor). */
export function naOrdem<T extends string>(opcoes: Opcao<T>[], marcadas: readonly string[]): T[] {
  return opcoes.filter((o) => marcadas.includes(o.id)).map((o) => o.id);
}

// ── ficha do produto ────────────────────────────────────────
export type FichaOlfativa = {
  familia: Familia | null;
  notas_saida: string[];
  notas_coracao: string[];
  notas_fundo: string[];
  fixacao: Fixacao | null;
  projecao: Projecao | null;
  ocasioes: Ocasiao[];
  classificacao: Classificacao | null;
};

export type FichaDoProduto = FichaOlfativa & { product_id: string };

export const FICHA_VAZIA: FichaOlfativa = {
  familia: null, notas_saida: [], notas_coracao: [], notas_fundo: [],
  fixacao: null, projecao: null, ocasioes: [], classificacao: null,
};

/** O que veio do servidor (ou null) vira uma ficha completa para a tela. */
export function fichaDoServidor(f: Partial<FichaOlfativa> | null | undefined): FichaOlfativa {
  if (!f) return { ...FICHA_VAZIA };
  return {
    familia: (f.familia as Familia) || null,
    notas_saida: Array.isArray(f.notas_saida) ? [...f.notas_saida] : [],
    notas_coracao: Array.isArray(f.notas_coracao) ? [...f.notas_coracao] : [],
    notas_fundo: Array.isArray(f.notas_fundo) ? [...f.notas_fundo] : [],
    fixacao: (f.fixacao as Fixacao) || null,
    projecao: (f.projecao as Projecao) || null,
    ocasioes: naOrdem(OCASIOES, Array.isArray(f.ocasioes) ? f.ocasioes : []),
    classificacao: (f.classificacao as Classificacao) || null,
  };
}

export function fichaVazia(f: FichaOlfativa): boolean {
  return !f.familia && !f.fixacao && !f.projecao && !f.classificacao
    && f.notas_saida.length === 0 && f.notas_coracao.length === 0 && f.notas_fundo.length === 0
    && f.ocasioes.length === 0;
}

export function mesmaFicha(a: FichaOlfativa, b: FichaOlfativa): boolean {
  return JSON.stringify(fichaDoServidor(a)) === JSON.stringify(fichaDoServidor(b));
}

// ── preferências do cliente ─────────────────────────────────
export type PreferenciasOlfativas = {
  gosta_familias: Familia[];
  evita_familias: Familia[];
  gosta_notas: string[];
  evita_notas: string[];
  tamanho_ml: number | null;
  observacao: string | null;
};

export type LevouPorFamilia = { familia: Familia; quantidade: number };

export const PREFERENCIAS_VAZIAS: PreferenciasOlfativas = {
  gosta_familias: [], evita_familias: [], gosta_notas: [], evita_notas: [], tamanho_ml: null, observacao: null,
};

export function preferenciasDoServidor(p: Partial<PreferenciasOlfativas> | null | undefined): PreferenciasOlfativas {
  if (!p) return { ...PREFERENCIAS_VAZIAS };
  return {
    gosta_familias: naOrdem(FAMILIAS, Array.isArray(p.gosta_familias) ? p.gosta_familias : []),
    evita_familias: naOrdem(FAMILIAS, Array.isArray(p.evita_familias) ? p.evita_familias : []),
    gosta_notas: Array.isArray(p.gosta_notas) ? [...p.gosta_notas] : [],
    evita_notas: Array.isArray(p.evita_notas) ? [...p.evita_notas] : [],
    tamanho_ml: typeof p.tamanho_ml === "number" ? p.tamanho_ml : null,
    observacao: p.observacao ? String(p.observacao) : null,
  };
}

export function preferenciasVazias(p: PreferenciasOlfativas): boolean {
  return p.gosta_familias.length === 0 && p.evita_familias.length === 0
    && p.gosta_notas.length === 0 && p.evita_notas.length === 0
    && p.tamanho_ml == null && !(p.observacao && p.observacao.trim());
}

/** O corpo do PUT: a observação vai sem espaço sobrando (vazia = null). */
export function corpoDasPreferencias(p: PreferenciasOlfativas): PreferenciasOlfativas {
  const obs = (p.observacao || "").replace(/\s+/g, " ").trim();
  return { ...preferenciasDoServidor(p), observacao: obs || null };
}

export function mesmasPreferencias(a: PreferenciasOlfativas, b: PreferenciasOlfativas): boolean {
  return JSON.stringify(corpoDasPreferencias(a)) === JSON.stringify(corpoDasPreferencias(b));
}

// ── corpo dos PUTs ─────────────────────────────────────────
// O servidor não apaga com corpo vazio nem com tudo em branco (400): apagar
// tudo é só com { limpar: true }. Tirar tudo na tela e salvar manda isso.
export type PedidoDeLimpar = { limpar: true };

export function corpoDoPutDaFicha(f: FichaOlfativa): FichaOlfativa | PedidoDeLimpar {
  const ficha = fichaDoServidor(f);
  return fichaVazia(ficha) ? { limpar: true } : ficha;
}

export function corpoDoPutDasPreferencias(p: PreferenciasOlfativas): PreferenciasOlfativas | PedidoDeLimpar {
  const corpo = corpoDasPreferencias(p);
  return preferenciasVazias(corpo) ? { limpar: true } : corpo;
}

/** Gostar e não gostar da mesma família não combina: marcar um lado tira do outro. */
export function marcarFamilia(p: PreferenciasOlfativas, lado: "gosta" | "evita", f: Familia): PreferenciasOlfativas {
  if (lado === "gosta") {
    return {
      ...p,
      gosta_familias: naOrdem(FAMILIAS, alternarNaLista(p.gosta_familias, f)),
      evita_familias: p.evita_familias.filter((x) => x !== f),
    };
  }
  return {
    ...p,
    evita_familias: naOrdem(FAMILIAS, alternarNaLista(p.evita_familias, f)),
    gosta_familias: p.gosta_familias.filter((x) => x !== f),
  };
}

/** A mesma regra para as notas. */
export function marcarNota(p: PreferenciasOlfativas, lado: "gosta" | "evita", nota: string): PreferenciasOlfativas {
  const chave = chaveDaNota(nota);
  if (lado === "gosta") {
    return {
      ...p,
      gosta_notas: alternarNota(p.gosta_notas, nota, MAX_NOTAS_DO_CLIENTE),
      evita_notas: p.evita_notas.filter((n) => chaveDaNota(n) !== chave),
    };
  }
  return {
    ...p,
    evita_notas: alternarNota(p.evita_notas, nota, MAX_NOTAS_DO_CLIENTE),
    gosta_notas: p.gosta_notas.filter((n) => chaveDaNota(n) !== chave),
  };
}

// ── textos ──────────────────────────────────────────────────
/** "3 amadeirados", "1 floral". Quantidade quebrada sai com vírgula. */
export function quantasDaFamilia(f: LevouPorFamilia): string {
  const par = PLURAL[f.familia];
  if (!par) return "";
  const q = Number(f.quantidade) || 0;
  const n = Number.isInteger(q) ? String(q) : q.toLocaleString("pt-BR", { maximumFractionDigits: 3 });
  return n + " " + (q === 1 ? par[0] : par[1]);
}

/** "já levou 3 amadeirados e 1 floral" (no máximo duas famílias); "" sem compra com família. */
export function textoDoLevou(levou: LevouPorFamilia[] | null | undefined): string {
  const lista = (levou || []).filter((l) => PLURAL[l.familia] && Number(l.quantidade) > 0).slice(0, 2);
  if (lista.length === 0) return "";
  return "já levou " + lista.map(quantasDaFamilia).join(" e ");
}

/** Texto extra da busca do Caixa: família e notas ("cedro" acha o Noite de Âmbar). */
export function textoDaBusca(f: FichaOlfativa | null | undefined): string {
  if (!f) return "";
  return normalizeText([
    rotuloDaFamilia(f.familia),
    ...f.notas_saida, ...f.notas_coracao, ...f.notas_fundo,
  ].filter(Boolean).join(" "));
}

/** Chips de família do Caixa: só as famílias com produto, na ordem da lista. */
export function familiasComProduto(
  fichas: Record<string, FichaOlfativa>,
  idsDosProdutos: readonly string[],
): Array<{ id: Familia; label: string; count: number }> {
  const conta: Partial<Record<Familia, number>> = {};
  for (const id of idsDosProdutos) {
    const f = fichas[id];
    if (f && f.familia) conta[f.familia] = (conta[f.familia] || 0) + 1;
  }
  return FAMILIAS.filter((o) => conta[o.id]).map((o) => ({ id: o.id, label: o.rotulo, count: conta[o.id] as number }));
}

/** A lista do servidor vira um mapa product_id -> ficha. */
export function mapaDasFichas(lista: FichaDoProduto[] | null | undefined): Record<string, FichaOlfativa> {
  const out: Record<string, FichaOlfativa> = {};
  for (const f of lista || []) {
    if (f && f.product_id) out[String(f.product_id)] = fichaDoServidor(f);
  }
  return out;
}
