// ============================================================
// AURA. — "Compro por rolo, vendo por metro": as regras (28/12/2026)
//
// Só lojas de material de construção, na nota e no cadastro de um produto.
// Funções puras, sem tela. A Aura sugere e a pessoa confirma: aqui nada é
// convertido sem resposta, a não ser a conversão já guardada no produto.
//
// A conta parte sempre do valor TOTAL da linha. O custo da medida de venda
// (R$ 1,40 o metro) é o total dividido pelo que entra, então arredondar o
// custo nunca muda o total da nota.
// ============================================================
import { fmtQty, normalizeUnit } from "@/utils/matconUnits";

// ── Unidades ─────────────────────────────────────────────────
type Unidade = {
  /** O que vai para o cadastro ("m", "cx", "rolo"). Até 6 letras: é também a unidade da nota fiscal. */
  sigla: string;
  um: string;
  varios: string;
  fem?: boolean;
  /** Medida (metro, quilo, unidade…), não embalagem. */
  medida?: boolean;
  /** Como a nota do fornecedor escreve. */
  naNota: string[];
};

const UNIDADES: Unidade[] = [
  { sigla: "m", um: "metro", varios: "metros", medida: true, naNota: ["M", "MT", "MTS", "MTR", "METRO", "METROS"] },
  { sigla: "un", um: "unidade", varios: "unidades", fem: true, medida: true, naNota: ["UN", "UND", "UNID", "UNI", "U", "UNIDADE", "UNIDADES"] },
  { sigla: "kg", um: "quilo", varios: "quilos", medida: true, naNota: ["KG", "KGS", "QUILO", "QUILOS", "KILO", "KILOS"] },
  { sigla: "m²", um: "metro quadrado", varios: "metros quadrados", medida: true, naNota: ["M2", "M²", "MT2", "MTS2"] },
  { sigla: "m³", um: "metro cúbico", varios: "metros cúbicos", medida: true, naNota: ["M3", "M³", "MT3", "MTS3"] },
  { sigla: "L", um: "litro", varios: "litros", medida: true, naNota: ["L", "LITRO", "LITROS"] },
  { sigla: "ml", um: "ml", varios: "ml", medida: true, naNota: ["ML"] },
  { sigla: "g", um: "grama", varios: "gramas", medida: true, naNota: ["G", "GR", "GRAMA", "GRAMAS"] },
  { sigla: "ton", um: "tonelada", varios: "toneladas", fem: true, medida: true, naNota: ["TON", "TN", "T", "TONELADA"] },
  { sigla: "pç", um: "peça", varios: "peças", fem: true, medida: true, naNota: ["PC", "PCA", "PCS", "PECA", "PECAS"] },
  { sigla: "par", um: "par", varios: "pares", medida: true, naNota: ["PAR", "PR", "PARES"] },
  { sigla: "kit", um: "kit", varios: "kits", medida: true, naNota: ["KIT", "KT"] },
  { sigla: "jg", um: "jogo", varios: "jogos", medida: true, naNota: ["JG", "JOGO", "JGO"] },
  { sigla: "mlh", um: "milheiro", varios: "milheiros", medida: true, naNota: ["MIL", "MLH", "MI", "MILHEIRO"] },
  { sigla: "rolo", um: "rolo", varios: "rolos", naNota: ["RL", "RLO", "ROL", "ROLO", "ROLOS"] },
  { sigla: "cx", um: "caixa", varios: "caixas", fem: true, naNota: ["CX", "CXA", "CXS", "CAIXA", "CAIXAS"] },
  { sigla: "pct", um: "pacote", varios: "pacotes", naNota: ["PCT", "PCTE", "PT", "PACOTE", "PACOTES"] },
  { sigla: "sc", um: "saco", varios: "sacos", naNota: ["SC", "SCO", "SACO", "SACOS"] },
  { sigla: "fardo", um: "fardo", varios: "fardos", naNota: ["FD", "FDO", "FRD", "FARDO", "FARDOS"] },
  { sigla: "lata", um: "lata", varios: "latas", fem: true, naNota: ["LT", "LTA", "LATA", "LATAS"] },
  { sigla: "balde", um: "balde", varios: "baldes", naNota: ["BD", "BLD", "BAL", "BALDE", "BALDES"] },
  { sigla: "galão", um: "galão", varios: "galões", naNota: ["GL", "GAL", "GALAO", "GALOES"] },
  { sigla: "bobina", um: "bobina", varios: "bobinas", fem: true, naNota: ["BOB", "BB", "BOBINA", "BOBINAS"] },
  { sigla: "cart", um: "cartela", varios: "cartelas", fem: true, naNota: ["CART", "CTL", "CARTELA", "CARTELAS"] },
  { sigla: "br", um: "barra", varios: "barras", fem: true, naNota: ["BR", "BAR", "BARRA", "BARRAS", "VR", "VARA"] },
];

/** Até onde a unidade de compra cabe no cadastro (products.purchase_unit). */
export const TAMANHO_DA_COMPRA = 10;

const semAcento = (v: string) => v.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const chave = (v: string) => semAcento(String(v || "").trim()).toUpperCase().replace(/\.$/, "");

const POR_NOTA = new Map<string, Unidade>();
UNIDADES.forEach((u) => u.naNota.forEach((x) => POR_NOTA.set(chave(x), u)));
const POR_PALAVRA = new Map<string, Unidade>();
UNIDADES.forEach((u) => [u.um, u.varios].forEach((x) => POR_PALAVRA.set(chave(x), u)));
const POR_SIGLA = new Map(UNIDADES.map((u) => [u.sigla.toLowerCase(), u] as const));

/** A unidade do cadastro ("m2", "cx", "L") na lista daqui; null quando é uma palavra solta. */
function doCadastro(sigla: string | null | undefined): Unidade | null {
  const s = normalizeUnit(sigla);
  return s ? POR_SIGLA.get(s) || POR_PALAVRA.get(chave(s)) || null : null;
}

function avulsa(palavra: string): Unidade {
  const p = String(palavra || "").trim().toLowerCase();
  return { sigla: p.slice(0, TAMANHO_DA_COMPRA), um: p, varios: /s$/.test(p) ? p : p + "s", naNota: [] };
}

/** "RL" → "rolo"; "CX" → "caixa"; o que a Aura não conhece fica como veio. */
export function compraDaNota(uCom: string | null | undefined): string {
  const k = chave(uCom || "");
  if (!k) return "unidade";
  const u = POR_NOTA.get(k) || POR_NOTA.get(k.replace(/[\s/.]*C?[\s/.]*\d+$/, ""));
  return u ? u.um : String(uCom).trim().toLowerCase().slice(0, TAMANHO_DA_COMPRA);
}

/** A palavra digitada em "Compro por" → o que vai para o cadastro. */
function daPalavra(palavra: string): Unidade {
  const k = chave(palavra);
  return POR_PALAVRA.get(k) || POR_NOTA.get(k) || avulsa(palavra);
}

export const siglaDaCompra = (palavra: string): string => daPalavra(palavra).sigla.slice(0, TAMANHO_DA_COMPRA);
/** "cx" → "caixa". O que foi escrito à mão volta como está. */
export const palavraDaSigla = (sigla: string | null | undefined): string => {
  const u = doCadastro(sigla);
  return u ? u.um : String(sigla || "").trim().toLowerCase() || "unidade";
};
/** A unidade de venda de quem vende a embalagem fechada (cabe também na nota fiscal: até 6 letras). */
export function unidadeFechada(palavra: string): string {
  const s = daPalavra(palavra).sigla;
  return s && s.length <= 6 ? s : "un";
}
export const mesmaUnidade = (a: string | null | undefined, b: string | null | undefined): boolean => {
  const x = doCadastro(a) || avulsa(a || ""), y = doCadastro(b) || avulsa(b || "");
  return x.sigla === y.sigla;
};

const unidadeDe = (sigla: string): Unidade => doCadastro(sigla) || avulsa(sigla);
const uma = (n: number) => n > 0 && n < 2;
/** Metro, quilo, unidade: "200 m". Embalagem: "20 sacos". */
export function qtdNaMedida(n: number, sigla: string): string {
  const u = unidadeDe(sigla);
  return fmtQty(n) + " " + (u.medida && u.sigla !== "pç" && u.sigla !== "mlh" ? u.sigla : uma(n) ? u.um : u.varios);
}
/** Sempre por extenso: "50 unidades", "1 rolo". */
export const qtdPorExtenso = (n: number, palavra: string): string => fmtQty(n) + " " + palavraPara(n, palavra);
export function palavraPara(n: number, palavra: string): string {
  const u = daPalavra(palavra);
  return uma(n) ? u.um : u.varios;
}
/** Só a unidade, para acompanhar um campo ("m", "sacos"). */
export function unidadeDoCampo(sigla: string): string {
  const u = unidadeDe(sigla);
  return u.medida && u.sigla !== "pç" && u.sigla !== "mlh" ? u.sigla : u.varios;
}
export const nomeDaMedida = (sigla: string) => unidadeDe(sigla).um;
export const nomesDaMedida = (sigla: string) => unidadeDe(sigla).varios;
/** "o metro", "a unidade", "o m²". */
export function comArtigo(sigla: string): string {
  const u = unidadeDe(sigla);
  return (u.fem ? "a " : "o ") + (u.sigla === "m²" || u.sigla === "m³" ? u.sigla : u.um);
}
/** "do metro", "da unidade". */
export const comDe = (sigla: string) => "d" + comArtigo(sigla);
export const ehFeminina = (palavra: string) => !!daPalavra(palavra).fem;
/** Rolo, caixa, saco… e a palavra que a pessoa escreveu. Metro e unidade não. */
export const ehEmbalagem = (palavra: string) => !!palavra.trim() && !daPalavra(palavra).medida;

/** As medidas que a troca no toque percorre. */
export function medidasParaVender(palavra: string, atual?: string | null): string[] {
  const s = daPalavra(palavra).sigla;
  const lista = ["m", "un", "kg", "m²"];
  if (s === "lata" || s === "balde" || s === "galão") lista.push("L");
  const a = atual ? unidadeDe(atual).sigla : null;
  if (a && lista.indexOf(a) < 0) lista.push(a);
  return lista;
}
export function proximaMedida(palavra: string, atual: string): string {
  const lista = medidasParaVender(palavra, atual);
  return lista[(lista.indexOf(unidadeDe(atual).sigla) + 1) % lista.length];
}
/** Sem nenhuma pista: rolo → metro, caixa → unidade, saco → quilo. */
export function medidaProvavel(palavra: string): string {
  const s = daPalavra(palavra).sigla;
  if (s === "rolo" || s === "bobina" || s === "br") return "m";
  if (s === "sc") return "kg";
  if (s === "lata" || s === "balde" || s === "galão") return "L";
  return "un";
}
/** O caminho contrário, para quem já disse que vende por metro. */
export function embalagemProvavel(sigla: string): string {
  const s = unidadeDe(sigla).sigla;
  return s === "m" ? "rolo" : s === "kg" ? "saco" : s === "L" ? "balde" : "caixa";
}

const NO_NOME = ["ROLO", "BOBINA", "CAIXA", "CX", "PACOTE", "PCT", "SACO", "FARDO", "LATA", "BALDE", "GALAO", "CARTELA", "BARRA"];
/** "Mangueira cristal rolo 50m" → "rolo". A primeira embalagem escrita no nome do produto. */
export function embalagemDoNome(nome: string): string | null {
  const palavra = chave(nome).split(/[^A-Z]+/).find((x) => NO_NOME.indexOf(x) >= 0);
  return palavra ? daPalavra(palavra).um : null;
}

// ── A conta ──────────────────────────────────────────────────
const casas = (n: number, c: number) => { const f = Math.pow(10, c); return Math.round((n + Number.EPSILON) * f) / f; };
export const dinheiro2 = (n: number) => casas(n, 2);

export type ContaDaCompra = {
  /** O que entra no estoque, na medida de venda. */
  entram: number | null;
  /** Custo de uma medida de venda, com até 4 casas. */
  custo: number | null;
  /** O valor da linha. Sem mudança da pessoa, é o da nota. */
  total: number | null;
};

/**
 * 2 rolos a R$ 189,00 com 100 em cada → 200, R$ 1,89 e R$ 378,00.
 * `total`: o valor da linha na nota, quando ninguém mudou quantidade nem valor.
 */
export function contaDaCompra({ quantidade, custo, fator, total }: {
  quantidade: number | null | undefined; custo: number | null | undefined; fator: number | null | undefined; total?: number | null;
}): ContaDaCompra {
  const q = Number(quantidade) > 0 ? Number(quantidade) : null;
  const c = Number(custo) > 0 ? Number(custo) : null;
  const f = Number(fator) > 0 ? Number(fator) : null;
  const doTotal = total !== null && total !== undefined && Number(total) > 0 ? Number(total) : null;
  const valor = doTotal !== null ? doTotal : q !== null && c !== null ? dinheiro2(q * c) : null;
  const entram = q !== null && f !== null ? casas(q * f, 3) : null;
  const custoDaMedida = f === null ? null
    : doTotal !== null && q !== null ? casas(doTotal / (q * f), 4)
      : c !== null ? casas(c / f, 4) : null;
  return { entram, custo: custoDaMedida, total: valor };
}

/** Três casas abaixo de R$ 1 ("0,084"); o resto com duas. */
export function textoDoCustoUnitario(n: number): string {
  const c = n >= 1 ? 2 : n >= 0.001 ? 3 : 4;
  // 0,9996 vira 1,00, e não "1,000".
  const v = casas(n, c);
  const mostra = v >= 1 ? 2 : c;
  return v.toLocaleString("pt-BR", { minimumFractionDigits: mostra, maximumFractionDigits: mostra });
}

// ── O número que vem no nome ─────────────────────────────────
export type NumeroDoNome = { numero: number; medida: "m" | "un" | "kg" | "m²"; trecho: string };

const N = "(\\d{1,3}(?:\\.\\d{3})+(?:,\\d+)?|\\d+(?:[.,]\\d+)?)";
const U_M2 = "M2|M²|MTS?2|METROS? QUADRADOS?";
const U_M = "METROS?|MTS?|MTRS?|M";
const U_KG = "KGS?|QUILOS?|KILOS?";
const U_UN = "UNIDADES?|UNIDS?|UNDS?|UN|PECAS?|PCS?";
const QUALQUER = "(" + [U_M2, U_KG, U_UN, U_M].join("|") + ")";
const FIM = "(?![A-Z0-9²³])";

function lerNumero(txt: string, medida: string): number {
  let s = txt;
  if (s.indexOf(",") >= 0) s = s.replace(/\./g, "").replace(",", ".");
  // "1.000" é mil. Em metro quadrado o ponto é a vírgula da nota ("2.320 M2").
  else if (medida !== "m²" && /^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : 0;
}

function medidaDoTexto(u: string): NumeroDoNome["medida"] {
  if (new RegExp("^(?:" + U_M2 + ")$").test(u)) return "m²";
  if (new RegExp("^(?:" + U_KG + ")$").test(u)) return "kg";
  if (new RegExp("^(?:" + U_UN + ")$").test(u)) return "un";
  return "m";
}

/** Peso pequeno (rejunte de 1 kg) é do produto, não da embalagem: nem pergunta. */
const PESO_MINIMO = 5;

/**
 * "FIO 2,5MM RL C/100M" + rolo → 100 m. "PARAFUSO CX C/500" + caixa → 500 un.
 * "CIMENTO 50KG" + saco → 50 kg (a pergunta é outra). "2,5MM", "1/2", "4,0X40"
 * e "220V" não são número de embalagem. Só lê quando se compra por embalagem.
 */
export function numeroDoNome(descricao: string | null | undefined, compra: string): NumeroDoNome | null {
  const emb = daPalavra(compra);
  if (!ehEmbalagem(compra)) return null;
  const original = String(descricao || "").normalize("NFC");
  const d = semAcento(original).toUpperCase();
  const conta = ["cx", "pct", "fardo", "cart"].indexOf(emb.sigla) >= 0;
  const deMetro = ["rolo", "bobina", "br"].indexOf(emb.sigla) >= 0;
  const pronto = (m: RegExpMatchArray, numero: number, medida: NumeroDoNome["medida"]): NumeroDoNome | null => {
    if (!(numero > 0) || (medida !== "m²" && numero === 1)) return null;
    if (medida === "kg" && numero < PESO_MINIMO) return null;
    return { numero, medida, trecho: original.slice(m.index || 0, (m.index || 0) + m[0].length).trim() };
  };

  // 1. "C/100M", "C/ 500", "COM 100 UN"
  let m = d.match(new RegExp("\\b(?:C\\s?/|COM\\s|CONTEM\\s)\\s*" + N + "\\s*" + QUALQUER + FIM));
  if (m) { const u = medidaDoTexto(m[2]); const r = pronto(m, lerNumero(m[1], u), u); if (r) return r; }
  m = d.match(new RegExp("\\b(?:C\\s?/|COM\\s|CONTEM\\s)\\s*" + N + "(?=\\s*$|\\s)(?!\\s*X\\s*\\d)"));
  if (m && !deMetro) {
    const n = lerNumero(m[1], "un");
    const acaba = /^\s*$/.test(d.slice((m.index || 0) + m[0].length));
    if (Number.isInteger(n) && (acaba || (conta && n >= 10))) { const r = pronto(m, n, "un"); if (r) return r; }
  }
  // 2. "FD 12X500ML": 12 em cada fardo
  if (conta) {
    m = d.match(new RegExp("\\b(\\d+)\\s*X\\s*" + N + "\\s*(?:ML|LTS?|L|GRS?|G|KGS?)" + FIM));
    if (m) { const r = pronto(m, parseInt(m[1], 10), "un"); if (r) return r; }
  }
  // 3. "RL 50M", "CX 100 UN", "CX 100"
  m = d.match(new RegExp("\\b(?:ROLOS?|RLO?|BOBINA|CXA?|CAIXA|PCTE?|PACOTE|FDO?|FARDO|SC|SACO|CART(?:ELA)?)\\s*(?:DE\\s+)?" + N + "\\s*" + QUALQUER + FIM));
  if (m) { const u = medidaDoTexto(m[2]); const r = pronto(m, lerNumero(m[1], u), u); if (r) return r; }
  if (conta) {
    m = d.match(/\b(?:CXA?|PCTE?|FDO?|FARDO|CART(?:ELA)?)\s*(\d+)\s*$/);
    if (m) { const r = pronto(m, parseInt(m[1], 10), "un"); if (r) return r; }
  }
  // 4. A medida solta no nome
  const todas = (u: string) => Array.from(d.matchAll(new RegExp("(?<![\\d.,/])" + N + "\\s*(?:" + u + ")" + FIM, "g")));
  const maior = (ms: RegExpMatchArray[], medida: NumeroDoNome["medida"]) =>
    ms.map((x) => ({ x, n: lerNumero(x[1], medida) })).sort((a, b) => b.n - a.n)[0];
  if (conta || emb.sigla === "rolo") {
    const q = maior(todas(U_M2), "m²");
    if (q) { const r = pronto(q.x, q.n, "m²"); if (r) return r; }
  }
  if (deMetro) {
    // "TELA 1,50X50M" e "TELA 50MX1,50M": o comprimento é o maior.
    const q = maior(Array.from(d.matchAll(new RegExp("(?<![\\d.,/])" + N + "\\s*(?:" + U_M + ")(?![A-WYZ0-9²³])", "g"))), "m");
    if (q) { const r = pronto(q.x, q.n, "m"); if (r) return r; }
  }
  if (conta || emb.sigla === "sc") {
    const q = maior(todas(U_UN), "un");
    if (q) { const r = pronto(q.x, q.n, "un"); if (r) return r; }
  }
  const p = maior(todas(U_KG), "kg");
  return p ? pronto(p.x, p.n, "kg") : null;
}

/**
 * Como se compra: a unidade da nota. Fornecedor que escreve "UN" para o rolo
 * ("MANGUEIRA 1/2 RL 50M") entrega a embalagem no nome.
 */
export function compraDaLinha(uCom: string | null | undefined, descricao: string): string {
  const daNota = compraDaNota(uCom);
  if (daNota !== "unidade" && daNota !== "peça") return daNota;
  const m = semAcento(descricao || "").toUpperCase().match(/\b(ROLO|RLO?|BOBINA|CXA?|PCTE?|FDO?|FARDO|SC|SACO)\s*(?:C\s?\/|DE\s|COM\s)?\s*\d/);
  if (!m) return daNota;
  const palavra = compraDaNota(m[1]);
  return numeroDoNome(descricao, palavra) ? palavra : daNota;
}

// ── A sugestão e a pergunta ──────────────────────────────────
export type Sugestao = {
  /** cadastro = a conversão guardada é de outra embalagem; nota = segunda medida da nota; nome = número no nome. */
  de: "cadastro" | "nota" | "nome";
  fator: number;
  /** Sigla da medida de venda. */
  medida: string;
  /** "Você vende o saco fechado?" em vez de "Cada saco tem 50 quilos?". */
  fechado: boolean;
  trecho?: string;
  /** A embalagem guardada no cadastro, quando é outra. */
  compraGuardada?: string;
};

export type LinhaParaSugerir = {
  descricao: string;
  compra: string;
  quantidade: number;
  /** uCom, para a caixa que já diz quantas traz ("CX12"). */
  unidadeDaNota?: string | null;
  /** uTrib e qTrib, quando a nota traz uma segunda medida. */
  unidadeTributavel?: string | null;
  quantidadeTributavel?: number | null;
};

const PESO_OU_VOLUME = ["kg", "g", "ton", "L", "ml", "m³"];

function sugestaoDaNota(l: LinhaParaSugerir): Sugestao | null {
  const junto = chave(l.unidadeDaNota || "").match(/^(CXA?|FDO?|PCTE?)[\s/.]*C?[\s/.]*(\d+)$/);
  if (junto && parseInt(junto[2], 10) > 1) return { de: "nota", fator: parseInt(junto[2], 10), medida: "un", fechado: false };
  const u = POR_NOTA.get(chave(l.unidadeTributavel || ""));
  const q = Number(l.quantidadeTributavel) || 0;
  if (!u || !u.medida || !(q > 0) || !(l.quantidade > 0) || u.um === l.compra) return null;
  const sigla = u.sigla === "pç" ? "un" : u.sigla;
  const fator = casas(q / l.quantidade, 4);
  if (!(fator > 0) || fator === 1) return null;
  // Fração de metro ou de unidade não é embalagem: só o metro quadrado quebra.
  if (fator < 1 && sigla !== "m²") return null;
  // Muita nota repete o peso aqui, por causa do imposto: vira a pergunta do saco fechado.
  if (PESO_OU_VOLUME.indexOf(sigla) >= 0) return sigla === "kg" && fator >= PESO_MINIMO ? { de: "nota", fator, medida: sigla, fechado: true } : null;
  return { de: "nota", fator, medida: sigla, fechado: daPalavra(l.compra).sigla === "br" };
}

/** Uma sugestão por linha: a medida da própria nota e, sem ela, o número do nome. */
export function sugerir(l: LinhaParaSugerir): Sugestao | null {
  if (!ehEmbalagem(l.compra)) return null;
  const nota = sugestaoDaNota(l);
  if (nota && !nota.fechado) return nota;
  const n = numeroDoNome(l.descricao, l.compra);
  if (n) {
    const barra = daPalavra(l.compra).sigla === "br" && n.medida === "m";
    return { de: "nome", fator: n.numero, medida: n.medida, fechado: n.medida === "kg" || barra, trecho: n.trecho };
  }
  return nota;
}

export type Conversao = {
  modo: "pergunta" | "convertida" | "fechada";
  fator: number | null;
  /** Sigla da medida de venda. */
  medida: string;
  /** Veio do cadastro do produto, já confirmada antes. */
  guardada?: boolean;
};

export type ProdutoDaConversao = { unidade: string; compraGuardada: string | null; fatorGuardado: number | null };

/**
 * Como a linha chega à tela. Só converte sozinha com a conversão guardada no
 * produto e na mesma embalagem; o resto é pergunta, falta um número ou entra
 * como está.
 */
export function conversaoInicial(l: LinhaParaSugerir, produto: ProdutoDaConversao | null): { conv: Conversao; sugestao: Sugestao | null } {
  const sug = sugerir(l);
  if (!produto) {
    if (sug) return { conv: { modo: "pergunta", fator: null, medida: sug.medida }, sugestao: sug };
    return { conv: { modo: "fechada", fator: null, medida: medidaProvavel(l.compra) }, sugestao: null };
  }
  // O produto já tem unidade de venda: a medida é a dele.
  const venda = unidadeDe(produto.unidade).sigla;
  const compra = siglaDaCompra(l.compra);
  const parada: Conversao = { modo: "fechada", fator: null, medida: venda };
  // Nota que já chega na medida de venda. Sem unidade escrita, vale o que está guardado.
  if (compra === venda && (l.unidadeDaNota || !produto.fatorGuardado)) return { conv: parada, sugestao: null };
  if (produto.fatorGuardado && produto.fatorGuardado > 0) {
    const generica = !l.unidadeDaNota || compra === "un" || compra === "pç";
    if (generica || !produto.compraGuardada || mesmaUnidade(compra, produto.compraGuardada)) {
      return { conv: { modo: "convertida", fator: produto.fatorGuardado, medida: venda, guardada: true }, sugestao: null };
    }
    const guardada: Sugestao = { de: "cadastro", fator: produto.fatorGuardado, medida: venda, fechado: false, compraGuardada: palavraDaSigla(produto.compraGuardada) };
    const s = sug && sug.medida === venda ? { ...sug, fechado: false } : guardada;
    return { conv: { modo: "pergunta", fator: null, medida: venda }, sugestao: s };
  }
  const pergunta = (sugestao: Sugestao) => ({ conv: { modo: "pergunta" as const, fator: null, medida: venda }, sugestao: { ...sugestao, medida: venda, fechado: false } });
  const embalagem = ehEmbalagem(l.compra), vendaFechada = ehEmbalagem(unidadeDe(produto.unidade).um);
  // "C/12" na caixa de um produto vendido por lata ou por peça: 12 latas, 12 peças.
  if (sug && (sug.medida === venda || (sug.medida === "un" && (vendaFechada || venda === "pç")))) return pergunta(sug);
  if (compra === "mlh" && (venda === "un" || venda === "pç")) return pergunta({ de: "nota", fator: 1000, medida: venda, fechado: false });
  // A nota está em rolo e a loja vende por metro, ou em quilo e a loja vende
  // por barra: somar um no outro estragaria o estoque. Falta o número.
  const continua = (x: string) => ["m", "m²", "m³", "kg", "g", "L", "ml", "ton"].indexOf(x) >= 0;
  if (l.unidadeDaNota && compra !== venda && (continua(venda) || continua(compra) || (embalagem && vendaFechada))) {
    return { conv: { modo: "convertida", fator: null, medida: venda }, sugestao: null };
  }
  return { conv: parada, sugestao: null };
}
