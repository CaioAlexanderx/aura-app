// ============================================================
// AURA. — Leitor da lista colada do ChatGPT (1.6b, 30/12/2026)
//
// Lê no aparelho o que o ChatGPT costuma devolver: tabela com barras, CSV,
// lista com traço, "Nome - P M G - 189,90" e o bloco com um campo por linha.
// Serve para a prévia; quem monta o rascunho é a equipe, com o texto inteiro.
//
// Regras:
//   · nenhuma linha some: ou vira peça, ou título, ou aparece para corrigir;
//   · nada é inventado: número que pode ser duas coisas vira dúvida, e preço
//     que não está escrito fica em branco (null). Zero escrito é preço.
//   · escreverPeca() devolve a linha no formato da tela, e ler essa linha dá a
//     mesma peça: é assim que a edição da prévia volta para o texto.
// Puro: sem React, sem rede.
// ============================================================

/** Quantidade null = não estava escrita. */
export type TamanhoLido = { tamanho: string; quantidade: number | null };

export type PecaLida = {
  nome: string;
  tamanhos: TamanhoLido[];
  cor: string | null;
  /** O total escrito. Com quantidade por tamanho, fica null. */
  quantidade: number | null;
  preco: number | null;
  /** O que veio a mais (colunas que a prévia não mostra): nunca se perde ao editar. */
  obs: string | null;
};

export type Duvida = "nao_parece" | "sem_nome" | "preco" | "dois_precos" | "preco_ou_quantidade" | "tamanho_ou_quantidade" | "colunas";

export type ItemDaLista = {
  /** Linhas do texto que formam o item (a primeira e a última, contando de 0). */
  de: number;
  ate: number;
  texto: string;
} & (
  | { tipo: "peca"; peca: PecaLida }
  | { tipo: "titulo" }
  /** `peca` traz o que deu para ler, para a pessoa só completar. */
  | { tipo: "duvida"; motivo: Duvida; trecho?: string; peca: PecaLida }
);

export type ListaLida = { itens: ItemDaLista[]; pecas: number; duvidas: number };

const vazia = (): PecaLida => ({ nome: "", tamanhos: [], cor: null, quantidade: null, preco: null, obs: null });

export const semAcento = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const junta = (s: string) => s.replace(/\s+/g, " ").trim();

// ─── Limpeza ──────────────────────────────────────────────

const EMOJI = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{2190}-\u{21FF}\u{E0020}-\u{E007F}\u{FE0F}\u{200D}\u{20E3}]/gu;

/** Emoji, negrito do markdown e espaços especiais. */
function limpar(s: string): string {
  return s
    .replace(/[\u200b\u200c\u2060\ufeff]/g, "")
    .replace(/[\u00a0\u202f\u2007]/g, " ")
    .replace(/<br\s*\/?>/gi, " / ")
    .replace(EMOJI, " ")
    .replace(/\*\*|__|`/g, "")
    .replace(/(^|\s)\*(\S[^*]*)\*(?=\s|$|[.,;:])/g, "$1$2")
    .trimEnd();
}

/** "- ", "• ", "1. ", "1) ", "[ ] ". O número só sai com ponto ou parêntese. */
function semMarcador(s: string): string {
  return s.replace(/^\s*(?:[-*•●▪◦‣·–—+]\s+)?(?:\[[ xX]?\]\s+)?(?:\d{1,3}\s*[.)ºª]\s+)?(?:[-*•–—]\s+)?/, "").trim();
}

// ─── Preço ────────────────────────────────────────────────

const SEM_VALOR = /^(?:[-–—_.\s]*|\?+|n\/?[acdi]|nd|null|vazio|em branco|sem (?:preco|valor|informacao|info)|nao (?:informad[oa]|tem|consta|disponivel|legivel|identificad[oa]|especificad[oa])|(?:preco )?(?:em branco|ausente|ilegivel)|sem)$/;
/** Célula em branco, traço, "sem preço", "não informado". */
export const ehSemValor = (s: string) => SEM_VALOR.test(semAcento(s).replace(/^[([]|[)\]]$/g, "").trim());

const NUMERO = String.raw`\d{1,3}(?:[.\s]\d{3})+(?:,\d{1,2})?|\d{1,3}(?:,\d{3})+\.\d{1,2}|\d+(?:[.,]\d{1,2})?`;

/** "1.299,90", "1,299.90", "1 299,90", "189.90", "1.299" (mil). null = não é um número só. */
export function lerNumeroDePreco(s: string): number | null {
  const t = s.trim();
  if (!new RegExp("^(?:" + NUMERO + ")$").test(t)) return null;
  let n = t.replace(/\s/g, "");
  const v = n.lastIndexOf(",");
  const p = n.lastIndexOf(".");
  if (v >= 0 && p >= 0) n = v > p ? n.replace(/\./g, "").replace(",", ".") : n.replace(/,/g, "");
  else if (v >= 0) n = n.replace(",", ".");
  else if (/^\d{1,3}(?:\.\d{3})+$/.test(n)) n = n.replace(/\./g, "");
  const x = Number(n);
  return Number.isFinite(x) ? Math.round(x * 100) / 100 : null;
}

/** O campo Preço: undefined = não deu para ler (nunca vira outro número). */
export function lerPrecoDoCampo(s: string): number | null | undefined {
  if (ehSemValor(s)) return null;
  const n = lerNumeroDePreco(junta(s.replace(/r\$/gi, " ").replace(/\b(?:reais|real|cada|a unidade|un\.?|à vista|a vista)\b\.?|\/\s*un\.?/gi, " ")));
  return n === null ? undefined : n;
}

export function precoEmTexto(n: number): string {
  const [i, c] = n.toFixed(2).split(".");
  return i.replace(/\B(?=(\d{3})+$)/g, ".") + "," + c;
}

// ─── Tamanho ──────────────────────────────────────────────

const ORDEM = ["PP", "P", "M", "G", "GG", "XG", "XGG"];
const LETRA = "(?:PP|P|M|GG|G[1-6]?|XGG|XG|EGG|EG|EXG|XS|S|L|XXL|XL|[2-6]XL|RN|U|UN|TU)";
const EH_LETRA = new RegExp("^" + LETRA + "$", "i");
const UNICO = /^(?:tamanho )?unico$|^tam\.? unico$/;
const IDADE = /^\d{1,2}(?:\s*(?:a|ao|-|\/)\s*\d{1,2})?\s*(?:anos?|meses|m[eê]s)$/i;
const ehNumeroDeTamanho = (s: string) => /^\d{1,2}$/.test(s) && Number(s) >= 1 && Number(s) <= 60;

/** "P ao GG". Só com letras: em número, o passo (36, 38 ou 36, 37) não está escrito. */
function faixa(s: string): string[] | null {
  const m = semAcento(s).match(/^([a-z]{1,3})\s*(?:ao?|ate)\s*(?:o\s+)?([a-z]{1,3})$/);
  if (!m) return null;
  const a = ORDEM.indexOf(m[1].toUpperCase());
  const b = ORDEM.indexOf(m[2].toUpperCase());
  return a >= 0 && b > a ? ORDEM.slice(a, b + 1) : null;
}

const sozinhos = (l: string[]): TamanhoLido[] => l.map((t) => ({ tamanho: t, quantidade: null }));
const semRepetir = (l: TamanhoLido[]): TamanhoLido[] | null => (new Set(l.map((t) => t.tamanho)).size === l.length ? l : null);

/** "P (2) M (3)", "P: 2, M: 3", "2P 3M", "36 (1) 37 (2)". */
function comQuantidade(s: string): TamanhoLido[] | null {
  const partes = s.trim();
  const depois = new RegExp("^(" + LETRA + "|\\d{1,2})\\s*(?:\\(\\s*(\\d{1,4})\\s*(?:un\\.?|unid\\.?|p[çc]s?\\.?)?\\s*\\)|[:=x]\\s*(\\d{1,4})(?:\\s*un\\.?)?)(?:\\s*[,;/|+]?\\s*(?:e\\s+)?|$)", "i");
  const letraEspaco = new RegExp("^(" + LETRA + ")\\s*-?\\s*(\\d{1,4})(?:\\s*(?:un\\.?|[,;/|+]|e\\s)\\s*|\\s+|$)", "i");
  const antes = new RegExp("^(\\d{1,4})\\s*x?\\s*(" + LETRA + ")(?:\\s*(?:[,;/|+]|e\\s)\\s*|\\s+|$)", "i");
  for (const [re, t, q, q2] of [[depois, 1, 2, 3], [letraEspaco, 1, 2, 2], [antes, 2, 1, 1]] as [RegExp, number, number, number][]) {
    let resto = partes;
    const lidos: TamanhoLido[] = [];
    while (resto) {
      const m = resto.match(re);
      if (!m || !m[0]) break;
      lidos.push({ tamanho: m[t].toUpperCase(), quantidade: Number(m[q] ?? m[q2]) });
      resto = resto.slice(m[0].length);
    }
    if (!resto && lidos.length) return semRepetir(lidos);
  }
  return null;
}

/**
 * Tamanhos de um pedaço de texto; null = não é uma lista de tamanhos.
 * `certeza`: o texto estava num campo de tamanho, e um número sozinho vale.
 */
export function lerTamanhos(bruto: string, certeza = false): TamanhoLido[] | null {
  const s = junta(bruto).replace(/^[([]([^()[\]]*)[)\]]$/, "$1").replace(/\.$/, "").trim();
  if (!s) return null;
  if (UNICO.test(semAcento(s))) return sozinhos(["Único"]);
  const f = faixa(s);
  if (f) return sozinhos(f);
  const q = comQuantidade(s);
  if (q) return q;
  if (IDADE.test(s) || /^\d{1,2}\s*(?:ao?|até)\s*\d{1,2}$/i.test(s)) return sozinhos([s]);
  // 35/36 é um tamanho só (chinelo); 35/36/37 são três.
  const dupla = s.match(/^(\d{1,2})\/(\d{1,2})$/);
  if (dupla && Number(dupla[2]) === Number(dupla[1]) + 1) return sozinhos([s]);
  const comIdade = s.split(/\s*[,;/|]\s*|\s+e\s+/);
  if (comIdade.length > 1 && comIdade.every((x) => IDADE.test(x) || /^RN$/i.test(x))) return semRepetir(sozinhos(comIdade));
  const semTraco = /^[a-z]{1,3}(?:-[a-z]{1,3})+$/i.test(s) ? s.replace(/-/g, " ") : s;
  const pedacos = semTraco.split(/\s*[,;/|+]\s*|\s+e\s+|\s+-\s+|\s+/).filter(Boolean);
  if (pedacos.length && pedacos.every((p) => EH_LETRA.test(p))) return semRepetir(sozinhos(pedacos.map((p) => p.toUpperCase())));
  if (pedacos.length > 1 && pedacos.every((p) => ehNumeroDeTamanho(p) || EH_LETRA.test(p))) return semRepetir(sozinhos(pedacos.map((p) => p.toUpperCase())));
  if (certeza) return semRepetir(sozinhos(s.split(/\s*[,;/|]\s*/).filter(Boolean)));
  return null;
}

/** O campo Tamanhos da prévia: vazio = sem tamanho. */
export const lerTamanhosDoCampo = (s: string): TamanhoLido[] => (ehSemValor(s) ? [] : lerTamanhos(s, true) || [{ tamanho: junta(s), quantidade: null }]);

export function tamanhosEmTexto(l: TamanhoLido[]): string {
  if (!l.length) return "";
  if (l.some((t) => t.quantidade !== null)) return l.map((t) => t.tamanho + (t.quantidade === null ? "" : " (" + t.quantidade + ")")).join(" ");
  return l.map((t) => t.tamanho).join(l.some((t) => /[\s/]/.test(t.tamanho)) ? ", " : " ");
}

// ─── Cor ──────────────────────────────────────────────────

const CORES = new Set(("preto preta branco branca azul verde vermelho vermelha amarelo amarela rosa roxo roxa lilas laranja marrom bege cinza nude vinho bordo caramelo "
  + "creme cru off white offwhite dourado dourada prata prateado prateada rose pink coral salmao terracota mostarda caqui kaki khaki oliva musgo militar menta agua turquesa "
  + "marinho royal bebe claro clara escuro escura petroleo celeste indigo jeans grafite chumbo gelo areia palha camel cafe chocolate cobre bronze magenta fucsia "
  + "violeta lavanda uva marsala goiaba pessego telha ferrugem tabaco cinzento onca floral xadrez listrado listrada estampado estampada poa colorido colorida "
  + "sortido sortida sortidas sortidos multicolorido neon black natural transparente mescla cereja limao esmeralda tiffany").split(" "));
const LIGA = new Set(["e", "com", "ou"]);

function ehCor(s: string): boolean {
  const p = semAcento(s).split(/[\s/,-]+/).filter(Boolean);
  return p.length > 0 && p.length <= 6 && p.some((x) => CORES.has(x)) && p.every((x) => CORES.has(x) || LIGA.has(x));
}

// ─── Colunas e rótulos ────────────────────────────────────

type Campo = "nome" | "tamanho" | "cor" | "quantidade" | "preco" | "obs";
const NOMES: Record<Exclude<Campo, "obs">, RegExp> = {
  nome: /^(?:nome(?: d[aoe] (?:peca|produto|item))?|produtos?|pecas?|ite(?:m|ns)|descricao(?: d[aoe] (?:peca|produto|item))?|modelo|artigo|mercadoria)$/,
  tamanho: /^(?:tamanhos?|tam|numeracao|numeros?|grade)$/,
  cor: /^cor(?:es)?$/,
  quantidade: /^(?:quantidades?(?: total)?|qtde?s?|quant|qnt|estoque|unidades?|un|pecas em estoque)$/,
  preco: /^(?:precos?(?: (?:de )?venda| unitario| final)?|valor(?:es)?(?: (?:de )?venda| unitario)?|venda|r\$)$/,
};
function qualCampo(s: string): Exclude<Campo, "obs"> | null {
  const t = semAcento(s).replace(/\((?:r\$|un\.?|reais)\)/g, "").replace(/[:.]+$/, "").replace(/\br\$$/, "").trim() || semAcento(s).trim();
  return (Object.keys(NOMES) as (keyof typeof NOMES)[]).find((k) => NOMES[k].test(t)) || null;
}

const ROTULO = /(?:^|[,;|/(\s–—-])\s*(nome(?: d[aoe] (?:peça|peca|produto))?|produto|peça|peca|tamanhos?|tam\.?|numeração|numeracao|cor(?:es)?|quantidade(?: total)?|qtde?\.?|quant\.?|preço(?: de venda)?|preco(?: de venda)?|valor)\s*[:=]\s*/gi;

// ─── Linha solta ──────────────────────────────────────────

type Leitura = { peca: PecaLida; duvida?: { motivo: Duvida; trecho?: string } };

const UNIDADE = String.raw`(?:un(?:id(?:ades?)?|s)?|unidades?|pe[çc]as?|p[çc]s?|pares|par|itens)\b\.?`;

function somaPreco(e: Estado, valor: number) {
  if (e.precos.every((p) => p !== valor)) e.precos.push(valor);
}
type Estado = {
  precos: number[];
  semPreco: boolean;
  /** Tinha preço, e não deu para ler: aparece para a pessoa. */
  precoRuim: string | null;
  /** "3x de", "de 200 por 150": mais de um preço na mesma peça. */
  varios?: boolean;
};

/** Lê o valor de um rótulo ("Tamanhos: P, M") dentro da peça. */
function porCampo(campo: Exclude<Campo, "obs">, valor: string, peca: PecaLida, e: Estado): { motivo: Duvida; trecho?: string } | null {
  const v = junta(valor).replace(/^[,;|–—-]+\s*|\s*[,;|(–—-]+$/g, "").trim();
  if (campo === "nome") { if (!ehSemValor(v)) peca.nome = v; return null; }
  if (ehSemValor(v)) { if (campo === "preco") e.semPreco = true; return null; }
  if (campo === "cor") { peca.cor = v; return null; }
  if (campo === "tamanho") { peca.tamanhos = lerTamanhosDoCampo(v); return null; }
  if (campo === "preco") {
    const p = lerPrecoDoCampo(v);
    if (typeof p === "number") somaPreco(e, p);
    else e.precoRuim = v;
    return null;
  }
  const q = v.match(new RegExp("^(\\d{1,5})\\s*(?:" + UNIDADE + ")?$", "i"));
  if (q) { peca.quantidade = Number(q[1]); return null; }
  const porTamanho = lerTamanhos(v);
  if (porTamanho && porTamanho.every((t) => t.quantidade !== null)) { peca.tamanhos = porTamanho; return null; }
  return { motivo: "colunas", trecho: v };
}

function fecharPreco(peca: PecaLida, e: Estado): Leitura["duvida"] {
  if (e.precoRuim) return { motivo: "preco", trecho: e.precoRuim };
  if (e.varios || e.precos.length > 1) return { motivo: "dois_precos" };
  if (e.precos.length === 1) peca.preco = e.precos[0];
  return undefined;
}

/** Uma peça numa linha, sem colunas. */
function lerSolta(bruta: string): Leitura {
  const peca = vazia();
  const e: Estado = { precos: [], semPreco: false, precoRuim: null };
  let s = " " + semMarcador(bruta).replace(/^\||\|$/g, "").trim() + " ";
  let duvida: Leitura["duvida"];

  const obs = s.match(/[,;|–—-]\s*obs(?:erva[çc][ãa]o|\.)?\s*:?\s+(.+)$/i);
  if (obs) { peca.obs = junta(obs[1]); s = s.slice(0, obs.index) + " "; }

  // 1. "Tamanhos: P, M, G": o valor vai até o próximo rótulo ou separador forte.
  const rotulos = [...s.matchAll(ROTULO)];
  if (rotulos.length) {
    let livre = s.slice(0, rotulos[0].index) + " | ";
    rotulos.forEach((m, i) => {
      const campo = qualCampo(m[1])!;
      const fim = i + 1 < rotulos.length ? rotulos[i + 1].index! : s.length;
      let valor = s.slice(m.index! + m[0].length, fim);
      const corte = valor.search(campo === "tamanho" ? /\s[–—|;]\s|\s-\s(?!\s*(?:PP|P|M|G|GG|XG|\d{1,2})\b)|;/i : campo === "nome" ? /\s[–—|-]\s|[;|]/ : /\s[–—|-]\s|[;|]|,\s/);
      if (corte >= 0) { livre += valor.slice(corte) + " | "; valor = valor.slice(0, corte); }
      duvida = porCampo(campo, valor, peca, e) || duvida;
    });
    s = livre;
  }

  // 2. Preço marcado: "R$ 189,90", "189,90 reais", "sem preço".
  s = s.replace(/(?:pre[çc]o|valor)?\s*(?:sem pre[çc]o|sem valor|pre[çc]o em branco|pre[çc]o n[ãa]o informado|pre[çc]o ausente)/gi, () => { e.semPreco = true; return " | "; });
  s = s.replace(new RegExp("r\\$\\s*[-–—_]+(?=\\s)", "gi"), () => { e.semPreco = true; return " | "; });
  const parcelado = /\b\d{1,2}\s*x\s*(?:de\s*)?r?\$?\s*\d+[.,]\d{2}/i.test(s) || /\b\d+\s*(?:por|x)\s*r\$/i.test(s) || /\bde\s+r?\$?\s*\d+(?:[.,]\d{2})?\s+por\s+r?\$?\s*\d/i.test(s);
  if (parcelado) e.varios = true;
  s = s.replace(new RegExp("(?:pre[çc]o\\s*)?r\\$\\s*(" + NUMERO + ")(?!\\d)(\\s*\\(?\\?\\)?)?(?:\\s*(?:reais|cada|a unidade|\\/\\s*un\\.?|(?:à|a) vista)(?=[\\s,;.)]|$))?", "gi"), (tudo, n: string, incerto?: string) => {
    const v = lerNumeroDePreco(n);
    if (v === null || incerto) e.precoRuim = junta(tudo); else somaPreco(e, v);
    return " | ";
  });
  s = s.replace(new RegExp("(^|[\\s,;|–—-])(" + NUMERO + ")\\s*(?:reais|real)(?=[\\s,;.|)]|$)(?:\\s*cada)?", "gi"), (_t, a: string, n: string) => {
    const v = lerNumeroDePreco(n);
    if (v !== null) somaPreco(e, v);
    return a + " | ";
  });

  // 3. Quantidade marcada: "6 un.", "x6", "qtd 6".
  const quantidades: number[] = [];
  s = s.replace(new RegExp("(^|[\\s,;|(–—-])(\\d{1,5})\\s*" + UNIDADE + "(?=[\\s,;|)–—-]|$)\\)?", "gi"), (_t, a: string, n: string) => { quantidades.push(Number(n)); return a.replace("(", "") + " | "; });
  s = s.replace(/(^|[\s,;|(–—-])(?:qtde?\.?|quant\.?|quantidade)\s+(\d{1,5})(?=[\s,;|)]|$)/gi, (_t, a: string, n: string) => { quantidades.push(Number(n)); return a + " | "; });
  s = s.replace(/(^|[\s,;|(–—-])(?:x\s?(\d{1,4})|(\d{1,4})\s?x)(?=[\s,;|)]|$)\)?/gi, (_t, a: string, n1?: string, n2?: string) => { quantidades.push(Number(n1 ?? n2)); return a.replace("(", "") + " | "; });

  // Grade entre parênteses: "Vestido (P, M, G)".
  s = s.replace(/\(([^()]+)\)/g, (tudo, dentro: string) => {
    const l = peca.tamanhos.length ? null : lerTamanhos(dentro);
    if (l) peca.tamanhos = l;
    return l ? " | " : tudo;
  });

  // 4. O resto, em pedaços. A vírgula entre dois números ("189,90") não separa.
  const tam = s.match(/(?:^|[\s,;|(–—-])tam(?:anhos?)?\.?\s+([^,;|–—]+?)(?=\s*(?:[,;|–—]|\s-\s|$))/i);
  if (tam) {
    const lidos = lerTamanhos(tam[1], true);
    if (lidos && !peca.tamanhos.length) { peca.tamanhos = lidos; s = s.slice(0, tam.index) + " | " + s.slice(tam.index! + tam[0].length); }
  }
  const pedacos = s.replace(/(\d),(?=\d)/g, "$1\u0001").split(/\s*[|;,\t•·]\s*|\s+[-–—]+\s+|\s+\/\s+|:\s+/).map((x) => junta(x.replace(/\u0001/g, ","))).map((x) => x.replace(/^[-–—,.]+\s*|\s*[-–—,]+$/g, "").trim()).filter(Boolean);
  const inteiros: { valor: number; texto: string }[] = [];
  const nomes: string[] = [];
  const juntarTamanhos = (l: TamanhoLido[]) => { peca.tamanhos = [...peca.tamanhos, ...l.filter((t) => !peca.tamanhos.some((x) => x.tamanho === t.tamanho))]; };

  pedacos.forEach((p, i) => {
    const primeiro = !nomes.length && !peca.nome;
    if (!primeiro && ehSemValor(p)) return;
    const incerto = p.match(new RegExp("^(" + NUMERO + ")\\s*\\(?\\?\\)?$"));
    if (incerto) { e.precoRuim = p; return; }
    // "35,36,37" colado é grade; "35,36" sozinho é preço.
    if (/^\d{1,2}(?:,\d{1,2}){2,}$/.test(p)) { juntarTamanhos(sozinhos(p.split(","))); return; }
    // "6,189,90" sem espaço: a quantidade e o preço de um CSV sem título.
    const colado = p.match(/^(\d{1,5}),(\d{1,4},\d{2})$/);
    if (colado) { inteiros.push({ valor: Number(colado[1]), texto: colado[1] }); somaPreco(e, lerNumeroDePreco(colado[2])!); return; }
    if (/^\d{1,3},\d{3}\.\d{2}$/.test(p)) { e.precoRuim = p; return; }
    if (/^\d{1,4},\d{2}$|^\d+\.\d{2}$|^\d+[.,]\d$|^\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?$|^\d{1,3}(?:,\d{3})+\.\d{2}$/.test(p)) { somaPreco(e, lerNumeroDePreco(p)!); return; }
    if (/^\d{1,5}$/.test(p)) { inteiros.push({ valor: Number(p), texto: p }); return; }
    const cor = p.match(/^cor(?:es)?\s+(.+)$/i);
    if (cor && !primeiro) { peca.cor = cor[1]; return; }
    const t = lerTamanhos(p);
    if (t && !(primeiro && i === 0 && pedacos.length > 1 && !/[\s,/]/.test(p))) { juntarTamanhos(t); return; }
    if (!primeiro && ehCor(p)) { peca.cor = peca.cor ? peca.cor + " e " + p : p; return; }
    nomes.push(p);
  });

  if (!peca.nome) peca.nome = junta(nomes.join(" "));
  else if (nomes.length) peca.nome = junta(peca.nome + " " + nomes.join(" "));

  // 5. Rabo do nome sem separador: "Vestido midi P M G 189,90".
  let m = peca.nome.match(new RegExp("^(.*\\S)\\s+(\\d{1,3}(?:\\.\\d{3})*,\\d{2}|\\d+\\.\\d{2})$"));
  if (m) { peca.nome = m[1]; somaPreco(e, lerNumeroDePreco(m[2])!); }
  const parenteses = peca.nome.match(/^(.*?)\s*\(([^()]+)\)\s*$/);
  if (parenteses && parenteses[1]) {
    const t = lerTamanhos(parenteses[2]);
    if (t && !peca.tamanhos.length) { peca.nome = parenteses[1]; peca.tamanhos = t; }
    else if (!peca.cor && ehCor(parenteses[2])) { peca.nome = parenteses[1]; peca.cor = parenteses[2]; }
  }
  if (!peca.tamanhos.length) {
    m = peca.nome.match(new RegExp("^(.*?\\S)\\s+((?:(?:PP|P|M|GG|G[1-6]?|XGG|XG|EGG|EG)(?:\\s*[/,]\\s*|\\s+ao?\\s+|\\s+e\\s+|\\s+|$))+)$"));
    const t = m && lerTamanhos(m[2]);
    if (m && t) { peca.nome = m[1]; peca.tamanhos = t; }
    else {
      m = peca.nome.match(/^(.*?\S)\s+(\d{2}(?:(?:\s*\/\s*|\s+)\d{2})+)$/);
      const n = m && lerTamanhos(m[2]);
      if (m && n) { peca.nome = m[1]; peca.tamanhos = n; }
    }
  }

  // 6. Números sem marca: só ficam onde não há outra leitura possível.
  if (quantidades.length === 1 && peca.quantidade === null) peca.quantidade = quantidades[0];
  else if (quantidades.length > 1) duvida = duvida || { motivo: "colunas", trecho: quantidades.join(" e ") };
  const temPreco = e.precos.length > 0 || e.semPreco;
  const temQtd = peca.quantidade !== null || peca.tamanhos.some((t) => t.quantidade !== null);
  if (inteiros.length) {
    const nums = inteiros.map((x) => x.valor);
    const grade = nums.length > 1 && nums.every((n, i) => n >= 14 && n <= 60 && (i === 0 || n > nums[i - 1]));
    if (!temPreco) duvida = duvida || { motivo: "preco_ou_quantidade", trecho: inteiros[inteiros.length - 1].texto };
    else if (!peca.tamanhos.length && grade) peca.tamanhos = sozinhos(inteiros.map((x) => x.texto));
    else if (!peca.tamanhos.length && !temQtd && nums.length > 2 && nums.slice(0, -1).every((n, i) => n >= 14 && n <= 60 && (i === 0 || n > nums[i - 1]))) {
      peca.tamanhos = sozinhos(inteiros.slice(0, -1).map((x) => x.texto));
      peca.quantidade = nums[nums.length - 1];
    } else if (nums.length === 1 && !temQtd && (peca.tamanhos.length || nums[0] < 14 || nums[0] > 60)) peca.quantidade = nums[0];
    else if (nums.length === 1 && temQtd && !peca.tamanhos.length && ehNumeroDeTamanho(inteiros[0].texto)) peca.tamanhos = sozinhos([inteiros[0].texto]);
    else duvida = duvida || { motivo: "tamanho_ou_quantidade", trecho: inteiros.map((x) => x.texto).join(" e ") };
  }

  duvida = fecharPreco(peca, e) || duvida;
  peca.nome = junta(peca.nome.replace(/[\s:;,.–—-]+$/, ""));
  if (!/[\p{L}]/u.test(peca.nome)) return { peca, duvida: { motivo: "sem_nome" } };
  return duvida ? { peca, duvida } : { peca };
}

const temDado = (p: PecaLida) => p.tamanhos.length > 0 || p.cor !== null || p.quantidade !== null || p.preco !== null;

const CONVERSA = /^(?:aqui (?:esta|estao|vai|segue)|segue|claro|perfeito|pronto|certo|ok|se (?:quiser|preferir|precisar)|posso|quer que|observac|obs\b|nota\b|importante|atencao|total|resumo|legenda|vou te mandar|passe a limpo|onde nao tiver|lista (?:de produtos|passada|organizada|completa|limpa)|deixei|mantive|alguns|algumas|nao consegui|itens? sem|pecas? sem|os precos|as quantidades|qualquer|espero|caso)/;

/** Frase do ChatGPT, e não peça: comprida, com ponto no fim ou começo de conversa, e sem dado nenhum. */
function ehConversa(texto: string, peca: PecaLida): boolean {
  const t = semAcento(semMarcador(texto));
  if (CONVERSA.test(t) && (/^(?:total|resumo)\b/.test(t) || !temDado(peca) || t.length > 90)) return true;
  if (temDado(peca)) return false;
  return t.split(/\s+/).length > 9 || /[!?]$/.test(t) || (/\.$/.test(t) && t.split(/\s+/).length > 4);
}

// ─── Colunas ──────────────────────────────────────────────

type Separador = "|" | "\t" | ";" | ",";
type Coluna = { campo: Campo; titulo: string; tamanho?: string };
/** `borda`: a tabela abre a linha com a barra; sem ela, a primeira célula pode estar em branco. */
type Tabela = { sep: Separador; colunas: Coluna[]; borda: boolean };

/** Corta a linha, com as aspas do CSV. */
function cortar(linha: string, sep: Separador, borda: boolean): string[] {
  let s = sep === "\t" ? linha : linha.trim();
  if (borda) s = s.replace(/^\|/, "");
  if (sep === "|") s = s.replace(/\|$/, "");
  const celulas: string[] = [];
  let atual = "";
  let aspas = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '"' && (aspas || !atual.trim())) {
      if (aspas && s[i + 1] === '"') { atual += '"'; i++; } else aspas = !aspas;
    } else if (c === sep && !aspas) { celulas.push(atual); atual = ""; } else atual += c;
  }
  celulas.push(atual);
  return celulas.map(junta);
}

const REGUA = /^[\s|:+=_-]*-[\s|:+=_-]*$/;

function lerCabecalho(linha: string): Tabela | null {
  for (const sep of ["|", "\t", ";", ","] as Separador[]) {
    if (!linha.includes(sep)) continue;
    const borda = /^\s*\|/.test(linha);
    const celulas = cortar(linha, sep, borda);
    const colunas = celulas.map((c): Coluna => {
      const campo = qualCampo(c);
      if (campo) return { campo, titulo: c };
      return EH_LETRA.test(c) || ehNumeroDeTamanho(c) ? { campo: "tamanho", titulo: c, tamanho: c.toUpperCase() } : { campo: "obs", titulo: c };
    });
    const conhecidas = new Set(colunas.filter((c) => c.campo !== "obs" && !c.tamanho).map((c) => c.campo));
    if (conhecidas.has("nome") && (conhecidas.size > 1 || colunas.some((c) => c.tamanho))) return { sep, colunas, borda };
  }
  return null;
}

/** A linha no formato da tela, que vale por si mesma no meio de um CSV. */
const DA_TELA = /, (?:R\$ [\d.]+,\d{2}|sem preço)(?:, obs\. .+)?$/;

function lerDaTabela(linha: string, t: Tabela): Leitura {
  let c = cortar(linha, t.sep, t.borda);
  const n = t.colunas.length;
  // CSV com o preço sem aspas: "...,189,90" vira um campo a mais.
  for (let i = 0; t.sep === "," && c.length > n && i < c.length - 1; i++) {
    if (t.colunas[i]?.campo === "preco" && /^(?:r\$\s*)?[\d.]+$/i.test(c[i]) && /^\d{2}$/.test(c[i + 1])) c = [...c.slice(0, i), c[i] + "," + c[i + 1], ...c.slice(i + 2)];
  }
  if (c.length > n && c.slice(n).some(Boolean)) {
    const solta = lerSolta(linha);
    if (t.sep === "," && !solta.duvida && temDado(solta.peca)) return solta;
    return { peca: solta.peca, duvida: { motivo: "colunas" } };
  }
  const peca = vazia();
  const e: Estado = { precos: [], semPreco: false, precoRuim: null };
  const obs: string[] = [];
  let duvida: Leitura["duvida"];
  t.colunas.forEach((col, i) => {
    const v = c[i] || "";
    if (col.tamanho) {
      if (ehSemValor(v) || v === "0") return;
      const q = v.match(/^\d{1,5}$/);
      if (q) peca.tamanhos.push({ tamanho: col.tamanho, quantidade: Number(v) });
      else if (/^(?:x|sim|ok|✓|✔)$/i.test(v)) peca.tamanhos.push({ tamanho: col.tamanho, quantidade: null });
      else duvida = duvida || { motivo: "colunas", trecho: v };
    } else if (col.campo === "obs") {
      if (!ehSemValor(v)) obs.push(col.titulo ? col.titulo + " " + v : v);
    } else if (col.campo === "nome" && peca.nome) {
      if (!ehSemValor(v)) peca.nome += " " + v;
    } else duvida = porCampo(col.campo, v, peca, e) || duvida;
  });
  if (obs.length) peca.obs = obs.join(", ");
  duvida = fecharPreco(peca, e) || duvida;
  if (!/[\p{L}\d]/u.test(peca.nome)) return { peca, duvida: { motivo: "sem_nome" } };
  return duvida ? { peca, duvida } : { peca };
}

// ─── A lista inteira ──────────────────────────────────────

/** "Tamanhos: P, M" sozinho na linha: continua a peça de cima. */
function soRotulo(linha: string): boolean {
  const s = semMarcador(linha);
  const m = s.match(/^([\p{L}. ]{2,24}?)\s*[:=]/u);
  const campo = m && qualCampo(m[1]);
  return !!campo && campo !== "nome";
}
const ehNome = (linha: string) => /^(?:nome|produto|pe[çc]a)(?: d[aoe] \S+)?\s*[:=]\s*\S/i.test(semMarcador(linha));

export function lerLista(texto: string): ListaLida {
  const linhas = String(texto || "").split(/\r\n|\r|\n/);
  const itens: ItemDaLista[] = [];
  let tabela: Tabela | null = null;
  // A peça que ainda aceita linhas de rótulo, com o texto que já juntou.
  let aberta: { indice: number; texto: string } | null = null;

  const por = (de: number, ate: number, bruta: string, l: Leitura, conversa = false) => {
    const base = { de, ate, texto: linhas.slice(de, ate + 1).join("\n").trim() };
    if (conversa) return { ...base, tipo: "duvida" as const, motivo: "nao_parece" as const, peca: vazia() };
    if (l.duvida) return { ...base, tipo: "duvida" as const, ...l.duvida, peca: l.peca };
    return { ...base, tipo: "peca" as const, peca: l.peca };
  };

  linhas.forEach((bruta, i) => {
    const s = limpar(bruta);
    if (!s.trim()) return;
    // Só desenho: régua da tabela, cerca de código, traço de separação.
    if (REGUA.test(s) || /^\s*(?:~{3,}|[-*_=]{3,}|(?:```)?\s*(?:csv|markdown|text|txt|plaintext)?)\s*$/i.test(bruta) || !/[\p{L}\d]/u.test(s)) {
      if (/[^\s|:+=_\-*`~#•.]/.test(s) && !/[\p{L}\d]/u.test(s) && s.trim()) itens.push(por(i, i, s, { peca: vazia() }, true));
      return;
    }
    const cab = lerCabecalho(s);
    if (cab) { tabela = cab; aberta = null; return; }

    if (soRotulo(s) && aberta) {
      const anterior = itens[aberta.indice];
      aberta.texto += " | " + semMarcador(s);
      itens[aberta.indice] = por(anterior.de, i, aberta.texto, lerSolta(aberta.texto));
      return;
    }
    if (tabela && s.includes(tabela.sep) && !DA_TELA.test(s.trim())) {
      aberta = null;
      const l = lerDaTabela(s, tabela);
      itens.push(por(i, i, s, l, /^total\b/.test(semAcento(l.peca.nome))));
      return;
    }

    const titulo = /^\s*#{1,6}\s+/.test(s);
    const limpa = s.replace(/^\s*#{1,6}\s+/, "");
    const l = lerSolta(limpa);
    const conversa = ehConversa(limpa, l.peca);
    // "Vestido midi:" ou "### Vestido midi" com os campos embaixo é peça; sem eles, é título.
    const proxima = linhas.slice(i + 1).map(limpar).find((x) => x.trim());
    const temCampos = !!proxima && soRotulo(proxima);
    if (!temCampos && !conversa && !temDado(l.peca) && (titulo || /:$/.test(limpa.trim()))) {
      itens.push({ de: i, ate: i, texto: limpa.trim(), tipo: "titulo" });
      aberta = null;
      return;
    }
    itens.push(por(i, i, limpa, l, conversa && !temCampos));
    aberta = conversa && !temCampos ? null : { indice: itens.length - 1, texto: semMarcador(limpa).replace(/:$/, "") };
    if (ehNome(limpa)) aberta = { indice: itens.length - 1, texto: semMarcador(limpa) };
  });

  return {
    itens,
    pecas: itens.filter((x) => x.tipo === "peca").length,
    duvidas: itens.filter((x) => x.tipo === "duvida").length,
  };
}

// ─── De volta ao texto ────────────────────────────────────

const semSeparador = (s: string) => junta(s.replace(/[|;\t\n]/g, " ").replace(/\s*,\s*/g, " ").replace(/\s+[-–—]+\s+/g, " "));

/** "Vestido midi linho, P M G, 6 un., R$ 189,90": a linha como a tela escreve. */
export function escreverPeca(p: PecaLida): string {
  const partes = [semSeparador(p.nome)];
  if (p.tamanhos.length) {
    const t = tamanhosEmTexto(p.tamanhos).replace(/, /g, " / ");
    const lido = lerTamanhos(t);
    const claro = lido && !/^\d+$/.test(t) && JSON.stringify(lido) === JSON.stringify(p.tamanhos);
    partes.push(claro ? t : "tam. " + t);
  }
  if (p.cor) { const c = semSeparador(p.cor); partes.push(ehCor(c) ? c : "cor " + c); }
  if (p.quantidade !== null) partes.push(p.quantidade + " un.");
  partes.push(p.preco === null ? "sem preço" : "R$ " + precoEmTexto(p.preco));
  if (p.obs) partes.push("obs. " + junta(p.obs));
  return partes.join(", ");
}

/** Troca um item no texto pela linha nova (null tira). O resto do texto não muda. */
export function trocarItem(texto: string, item: Pick<ItemDaLista, "de" | "ate">, nova: string | null): string {
  const linhas = texto.split(/\r\n|\r|\n/);
  linhas.splice(item.de, item.ate - item.de + 1, ...(nova === null ? [] : [nova]));
  return linhas.join("\n");
}
