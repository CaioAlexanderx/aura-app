// ============================================================
// AURA. — Nota com cores e tamanhos: ler a descrição do item (28/12/2026)
//
// A nota não tem coluna de cor nem de tamanho: os dois vêm dentro do texto, e
// cada fornecedor escreve de um jeito. Jeitos cobertos (exemplos inventados):
//   MACAQUINHO SUEDINE RN 112511 ROSA BEBE    tamanho, código da cor, cor
//   CONJUNTO MASCULINO 31476 BC BRANCO 1T     referência, sigla, cor, tamanho
//   BLUSA CANELADA AZUL MARINHO P             cor e tamanho no fim
//   P BLUSA CANELADA AZUL                     tamanho no começo
//   BODY LISO (e o código 1020-RN)            tamanho só no código do item
//
// Quem decide é o conjunto da nota, não a palavra sozinha: o tamanho é o
// pedaço que varia entre linhas iguais no resto; a cor é o que varia entre
// linhas do mesmo nome. "2611" vira tamanho, cor ou referência conforme o que
// as outras linhas mostram. Sem prova, o pedaço fica no nome.
// ============================================================
import type { ItemDoModeloNaNota, LugarNaLinha, Papel, Pedaco, RegrasDoFornecedor } from "./tipos";
import { chaveDoTamanho, maiuscula, tamanhoPossivel, type TamanhoPossivel } from "./tamanhos";
import {
  corAbreviada, ehAbreviada, ehCodigo, ehComplemento, ehCor, ehCorDoFimDaRoupa, ehCorNoLugar, ehDoProduto, ehEstampa, ehFeitio, ehMedida, ehRoupa, ehUnidade, naoEhTamanhoDepoisDe, nomeDaCorLida,
} from "./palavras";

export type LinhaLida = {
  item: ItemDoModeloNaNota;
  /** Em ordem, com o papel de cada pedaço. */
  leitura: Pedaco[];
  /** Nome do modelo, como veio (só as palavras do nome). */
  nome: string;
  /** Pronta para a tela, sem o número: "Azul cabana", "Abstrato". */
  cor: string | null;
  /** O número escrito junto da estampa ("2611" em "ABSTRATO 2611"). */
  numeroDaCor: string | null;
  codigoDaCor: string | null;
  tamanho: string | null;

  /** Nome sem acento e sem diferença de maiúscula: linhas com a mesma chave são parecidas. */
  chave: string;
  /** A cor como o fornecedor escreveu ("AZ MAR"), para guardar o nome escolhido. */
  corEscrita: string | null;
};

// ── Pedaços ──────────────────────────────────────────────────

type Palavra = {
  /** Como veio. */
  t: string;
  /** Maiúscula, sem acento. */
  k: string;
  tam: TamanhoPossivel | null;
  codigo: boolean;
  medida: boolean;
  /** Veio do código do item no fornecedor, não da descrição. */
  doCodigo: boolean;
  /** Papel dito pela lojista (regra do fornecedor). */
  dito: Papel | null;
  papel: Papel;
  /** Logo depois de "TAM" ou de "COR". */
  rotulo: "tamanho" | "cor" | null;
};

const ROTULO_TAM = /^(TAM|TAMANHO|TM|NUM|NUMERO|N|NR)[.:º°]*$/;
const ROTULO_COR = /^(COR|CORES)[.:]*$/;

function palavra(t: string, doCodigo = false): Palavra {
  const k = maiuscula(t);
  const medida = ehMedida(k);
  return {
    t, k, doCodigo, medida, codigo: !medida && ehCodigo(k), tam: medida ? null : tamanhoPossivel(k),
    dito: null, papel: "nome", rotulo: null,
  };
}

/** Quebra o texto em palavras; "3 MESES", "6 A 9 MESES" e "TAM UNICO" viram uma só. */
export function separarPalavras(texto: string): Palavra[] {
  const brutas = String(texto || "")
    .replace(/[|;]+/g, " ")
    .replace(/,(?!\d)/g, " ")
    .replace(/\s[-–—:*/]+\s/g, " ")
    .replace(/[()[\]{}]/g, " ")
    .replace(/\b(TAM|TAMANHO|COR)\s*[.:]+\s*(?=\S)/gi, "$1 ")
    .replace(/\bN[º°.]\s*(?=\d)/gi, "TAM ")
    .split(/\s+/)
    .map((t) => t.replace(/^[-–—.:*'"]+|[-–—.:*']+$/g, ""))
    .filter(Boolean)
    // "47635-3 MESES": o 3 é do tamanho, não da referência.
    .flatMap((t, i, todas) => {
      const m = i + 1 < todas.length && /^(MES|MESES|ANO|ANOS)$/i.test(todas[i + 1]) ? /^(.*[A-Z0-9]{3,})-(\d{1,2})$/i.exec(t) : null;
      return m ? [m[1], m[2]] : [t];
    });
  const out: Palavra[] = [];
  let rotulo: Palavra["rotulo"] = null;
  const por = (t: string) => {
    const p = palavra(t);
    p.rotulo = rotulo;
    if (rotulo === "tamanho" && !p.tam) p.rotulo = null;
    rotulo = null;
    out.push(p);
    return p;
  };
  for (let i = 0; i < brutas.length; i++) {
    const t = brutas[i], k = maiuscula(t);
    const k1 = i + 1 < brutas.length ? maiuscula(brutas[i + 1]) : "";
    // "TAM P", "COR AZUL": o rótulo não aparece e diz o que vem depois.
    if (k1 && ROTULO_TAM.test(k) && (tamanhoPossivel(k1) || k1 === "UN") && (k.length > 2 || /^\d/.test(k1))) {
      const r = palavra(t); r.papel = "ignorar"; r.dito = "ignorar"; r.tam = null; out.push(r);
      rotulo = "tamanho";
      if (k1 === "UN") { const u = por(brutas[++i]); u.tam = tamanhoPossivel("UNICO"); u.rotulo = "tamanho"; }
      continue;
    }
    if (k1 && ROTULO_COR.test(k) && k !== "CORES") {
      const r = palavra(t); r.papel = "ignorar"; r.dito = "ignorar"; r.tam = null; out.push(r);
      rotulo = "cor";
      continue;
    }
    if (k === "OFF" && /^WHIT/.test(k1)) { const p = por(t + " " + brutas[++i]); p.k = "OFF-WHITE"; continue; }
    if (k === "TIE" && k1 === "DYE") { const p = por(t + " " + brutas[++i]); p.k = "TIE-DYE"; continue; }
    // "TERRA COTA" é uma cor só (a paleta escreve "Terracota").
    if (k === "TERRA" && k1 === "COTA") { const p = por(t + " " + brutas[++i]); p.k = "TERRACOTA"; continue; }
    if (k === "RECEM" && /^NASCID[OA]$/.test(k1)) { const p = por(t + " " + brutas[++i]); p.tam = tamanhoPossivel("RN"); continue; }
    // "6 A 9 MESES", "3 MESES", "2 ANOS", "6-9 MESES".
    if (/^\d{1,2}([-/]\d{1,2})?$/.test(k)) {
      const k2 = i + 2 < brutas.length ? maiuscula(brutas[i + 2]) : "";
      const k3 = i + 3 < brutas.length ? maiuscula(brutas[i + 3]) : "";
      if (k1 === "A" && /^\d{1,2}$/.test(k2) && /^(MESES|ANOS)$/.test(k3)) {
        const tam = tamanhoPossivel(k + "-" + k2 + k3);
        if (tam) { const p = por([t, brutas[i + 1], brutas[i + 2], brutas[i + 3]].join(" ")); p.tam = tam; p.codigo = false; i += 3; continue; }
      }
      if (/^(MESES|MES|ANOS|ANO)$/.test(k1)) {
        const tam = tamanhoPossivel(k + k1);
        if (tam) { const p = por(t + " " + brutas[i + 1]); p.tam = tam; p.codigo = false; i += 1; continue; }
      }
    }
    // Tamanho colado na referência ou na cor: "1020-P", "31476/04", "BRANCO-G".
    const m = /^(.*[A-Z0-9]{3,})[-/]([A-Z0-9]{1,4})$/.exec(k);
    if (m && !tamanhoPossivel(k) && !ehCor(k)) {
      const tam = tamanhoPossivel(m[2]);
      if (tam && (ehCodigo(m[1]) || ehCor(m[1]) || ehEstampa(m[1]) || tam.forca >= 45)) {
        por(t.slice(0, m[1].length));
        por(t.slice(m[1].length + 1));
        continue;
      }
      // Tudo colado com hífen: "CANELADA-AZUL-P" é nome, cor e tamanho.
      const h = tam ? /^([A-Z]{2,}(?:-[A-Z]{2,})*)-([A-Z]+(?:-[A-Z]+)?)$/.exec(m[1]) : null;
      if (h && ehCor(h[2]) && !ehCor(h[1]) && !ehCodigo(h[1])) {
        por(t.slice(0, h[1].length));
        por(t.slice(h[1].length + 1, m[1].length));
        por(t.slice(m[1].length + 1));
        continue;
      }
    }
    por(t);
  }
  return out;
}

/** "AA9999", "999999", "#letra": para a regra valer em pedaços do mesmo tipo. */
function formaDe(p: Palavra): string {
  if (p.tam) return "#" + (p.tam.familia === "rn" || p.tam.familia === "bebe" ? "letra" : p.tam.familia);
  return p.k.replace(/\d/g, "9").replace(/[A-Z]/g, "A");
}
const temNumeroOuEhTamanho = (p: Palavra) => !!p.tam || /\d/.test(p.k);

function lugarDe(ps: Palavra[], i: number): LugarNaLinha {
  const da = ps.filter((p) => !p.doCodigo && !(p.dito === "ignorar" && p.papel === "ignorar"));
  const j = da.indexOf(ps[i]);
  if (j < 0) return "meio";
  if (j === da.length - 1) return "fim";
  if (j === 0) return "comeco";
  if (da[j + 1].codigo) return "antes_codigo";
  if (da[j - 1].codigo) return "depois_codigo";
  return "meio";
}

// ── Leitura da nota ──────────────────────────────────────────

type Linha = {
  item: ItemDoModeloNaNota;
  ps: Palavra[];
  roupa: boolean;
  /** NCM de alimento, químico ou cosmético: "ESMALTE ROSA" não é um modelo com cores. */
  quimico: boolean;
  /** Índice do tamanho em ps, ou −1. */
  tam: number;
  /** Índices das palavras do nome e da cor. */
  nome: number[];
  cor: number[];
  /** Número no fim da estampa. */
  numero: number;
  /** Código da cor (e outros códigos que não aparecem). */
  escondidos: number[];
  /** A cor foi achada com certeza (lugar próprio dela). */
  certa: boolean;
};

// 6812.91: "vestuário de amianto" no nome, mas há fornecedor de roupa que usa (30/12/2026).
const CAPITULO_DE_ROUPA = /^(61|62|64|65|4203|681291|7113|7117|9619)/;

function deRoupa(item: ItemDoModeloNaNota, ps: Palavra[]): boolean {
  const ncm = String(item.ncm || "").replace(/\D/g, "");
  if (ncm.length === 8 && !/^0+$/.test(ncm)) return CAPITULO_DE_ROUPA.test(ncm);
  return ps.some((p) => ehRoupa(p.k));
}

function prepararLinhas(itens: ItemDoModeloNaNota[], regras: RegrasDoFornecedor): Linha[] {
  // Descrição repetida com códigos diferentes: a cor e o tamanho podem estar no código.
  const porTexto = new Map<string, Set<string>>();
  const textos = itens.map((i) => maiuscula(i.descricao).replace(/\s+/g, " ").trim());
  itens.forEach((i, n) => {
    const s = porTexto.get(textos[n]) || new Set<string>();
    s.add(String(i.codigoFornecedor || "").trim());
    porTexto.set(textos[n], s);
  });
  const palavrasDitas = regras.palavras || {};
  const formasDitas = regras.formas || [];
  return itens.map((item, n) => {
    const ps = separarPalavras(item.descricao);
    if (porTexto.get(textos[n])!.size > 1 && item.codigoFornecedor) {
      const m = /^(\d{3,})([A-Z]{1,3})$/i.exec(item.codigoFornecedor.trim());
      const pedacos = m ? [m[1], m[2]] : item.codigoFornecedor.trim().split(/[-._/\s]+/).filter(Boolean);
      if (pedacos.length > 1) for (const t of pedacos) { const p = palavra(t, true); p.papel = "ignorar"; ps.push(p); }
    }
    ps.forEach((p, i) => {
      if (p.dito) return;
      let dito: Papel | null = Object.prototype.hasOwnProperty.call(palavrasDitas, p.k) ? palavrasDitas[p.k] : null;
      if (!dito && formasDitas.length && !p.doCodigo && temNumeroOuEhTamanho(p)) {
        const forma = formaDe(p), lugar = lugarDe(ps, i);
        const f = formasDitas.find((x) => x.forma === forma && x.lugar === lugar);
        if (f) dito = f.papel;
      }
      p.dito = dito;
      if (dito === "tamanho" && !p.tam) p.tam = { texto: p.t, familia: "outro", forca: 60 };
    });
    return { item, ps, roupa: deRoupa(item, ps), quimico: /^([0-2]\d|3[0-8])\d{6}$/.test(String(item.ncm || "")), tam: -1, nome: [], cor: [], numero: -1, escondidos: [], certa: false };
  });
}

/** Pode ser tamanho? Quantidade, medida e número depois de "KIT" ou "COR" não. */
function candidato(l: Linha, i: number): boolean {
  const p = l.ps[i];
  if (!p.tam || p.medida) return false;
  if (p.dito) return p.dito === "tamanho";
  if (p.rotulo === "tamanho") return true;
  if (p.rotulo === "cor") return false;
  const f = p.tam.familia;
  if (f === "numero" || f === "par" || (f === "meses" && p.tam.forca < 50)) {
    if (!l.roupa) return false;
    const antes = i > 0 ? l.ps[i - 1].k : "", depois = i + 1 < l.ps.length ? l.ps[i + 1].k : "";
    if (naoEhTamanhoDepoisDe(antes) || (!p.doCodigo && depois && ehUnidade(depois))) return false;
  }
  return true;
}

function acharTamanhos(linhas: Linha[], regras: RegrasDoFornecedor): LugarNaLinha | null {
  const provas = new Map<string, Set<string>>();
  const provasSemCor = new Map<string, Set<string>>();
  const chaves: Array<Array<{ i: number; a: string; b: string }>> = linhas.map((l) => {
    const cs: Array<{ i: number; a: string; b: string }> = [];
    for (let i = 0; i < l.ps.length; i++) {
      if (!candidato(l, i)) continue;
      let a = "", b = "", depoisDoCodigo = false;
      for (let j = 0; j < l.ps.length; j++) {
        const p = l.ps[j];
        if (j === i) { a += "|#"; b += "|#"; continue; }
        a += "|" + p.k;
        if (p.codigo) { depoisDoCodigo = true; continue; }
        // Depois do código vem a cor, mesmo a que não está em lista ("PLANETA").
        if (!ehCorNoLugar(p.k) && !ehComplemento(p.k) && (!depoisDoCodigo || ehDoProduto(p.k))) b += "|" + p.k;
      }
      const t = chaveDoTamanho(l.ps[i].tam!.texto);
      for (const [mapa, k] of [[provas, a], [provasSemCor, b]] as const) {
        const s = mapa.get(k);
        if (s) s.add(t); else mapa.set(k, new Set([t]));
      }
      cs.push({ i, a, b });
    }
    return cs;
  });

  const nota = (l: Linha, c: { i: number; a: string; b: string }) => {
    const p = l.ps[c.i];
    const n1 = provas.get(c.a)!.size, n2 = provasSemCor.get(c.b)!.size;
    const uteis = l.ps.filter((x) => !x.doCodigo).length;
    return p.tam!.forca
      + (p.dito === "tamanho" ? 200 : 0) + (p.rotulo === "tamanho" ? 100 : 0)
      + (n1 >= 2 ? 8 + Math.min(4, n1 - 2) * 4 : n2 >= 2 ? 8 : 0)
      + (!p.doCodigo && c.i === uteis - 1 ? 5 : c.i === 0 ? 2 : 0);
  };

  // O lugar do tamanho neste fornecedor: o guardado, ou o que a maioria das linhas certas mostra.
  const lugares = new Map<LugarNaLinha, number>();
  let certas = 0;
  const notas = linhas.map((l, n) => chaves[n].map((c) => {
    const v = nota(l, c);
    return { c, v, lugar: lugarDe(l.ps, c.i) };
  }));
  linhas.forEach((l, n) => {
    let melhor: { c: { i: number; a: string }; v: number; lugar: LugarNaLinha } | null = null;
    for (const x of notas[n]) if (!melhor || x.v > melhor.v) melhor = x;
    if (!melhor || l.ps[melhor.c.i].doCodigo) return;
    if (melhor.v >= 34 || provas.get(melhor.c.a)!.size >= 2) { certas++; lugares.set(melhor.lugar, (lugares.get(melhor.lugar) || 0) + 1); }
  });
  let dominante: LugarNaLinha | null = null;
  for (const [lugar, q] of lugares) if (certas >= 2 && q / certas >= 0.6) dominante = lugar;
  const doLugar = regras.lugarDoTamanho || dominante;

  linhas.forEach((l, n) => {
    let melhor = -1, valor = 0;
    for (const x of notas[n]) {
      const v = x.v + (doLugar && x.lugar === doLugar ? 10 : 0);
      if (v >= 18 && v >= valor) { melhor = x.c.i; valor = v; }
    }
    l.tam = melhor;
    if (melhor >= 0) l.ps[melhor].papel = "tamanho";
  });
  return dominante;
}

const chaveDas = (ps: Palavra[], idx: number[]) => idx.map((i) => ps[i].k).join(" ");
const corDas = (ps: Palavra[], idx: number[]) => idx.map((i) => ps[i].k).join(" ");
const LIGA = /^(E|\/|C\/|COM|\+)$/;

/** Uma cor escrita ali, com os complementos: "AZUL MARINHO", "PRETO E BRANCO". Devolve o fim (exclusive). */
function fimDaCor(ps: Palavra[], idx: number[], de: number): number {
  let j = de + 1;
  while (j < idx.length) {
    const k = ps[idx[j]].k;
    if (ps[idx[j]].dito === "nome") break;
    if (ehComplemento(k) || ehCor(k)) { j++; continue; }
    if (LIGA.test(k) && j + 1 < idx.length && ehCor(ps[idx[j + 1]].k)) { j += 2; continue; }
    break;
  }
  return j;
}

/** Só palavras que podem ser nome de cor (nada de MANGA, COM, código ou medida). */
function podeSerNomeDeCor(ps: Palavra[], idx: number[], max: number): boolean {
  return idx.length > 0 && idx.length <= max && idx.every((i) => {
    const p = ps[i];
    return !p.codigo && !p.medida && !p.tam && !/^\d/.test(p.k) && !ehDoProduto(p.k) && p.dito !== "nome";
  });
}

/** "BC" antes de "BRANCO" é sigla; "AZ" antes de "MARINHO" é azul marinho. */
function ehSigla(k: string, proxima: string): boolean {
  if (!/^[A-Z]{1,3}$/.test(k) || LIGA.test(k) || /^(DE|DA|DO|SEM)$/.test(k) || ehCor(k) || ehComplemento(k)) return false;
  if (!ehAbreviada(k)) return !ehCorNoLugar(k);
  return ehCor(proxima) && maiuscula(corAbreviada(k)!).slice(0, 4) === proxima.slice(0, 4);
}

/** Separa sigla ("BC BRANCO") e número da estampa ("ABSTRATO 2611") do lugar da cor. */
function marcarCor(l: Linha, zona: number[]) {
  let z = zona.filter((i) => l.ps[i].dito !== "nome");
  l.nome = l.nome.filter((i) => !z.includes(i)).concat(zona.filter((i) => l.ps[i].dito === "nome"));
  l.nome = Array.from(new Set(l.nome)).sort((a, b) => a - b);
  if (z.length >= 2 && l.ps[z[0]].dito !== "cor" && ehSigla(l.ps[z[0]].k, l.ps[z[1]].k)) {
    l.escondidos.push(z[0]);
    z = z.slice(1);
  }
  const ultimo = z[z.length - 1];
  if (z.length >= 2 && /^\d{2,}[A-Z]?$/.test(l.ps[ultimo].k) && l.ps[ultimo].dito !== "cor") {
    l.numero = ultimo;
    z = z.slice(0, -1);
  }
  l.cor = z;
}

/** O lugar da sigla da cor: duas ou três letras logo depois da referência, com algo em seguida. */
function lugarDaSigla(ps: Palavra[], uteis: number[]): number {
  for (let j = uteis.length - 2; j >= 2; j--) {
    const p = ps[uteis[j]];
    if (ps[uteis[j - 1]].codigo && /^[A-Z]{2,3}$/.test(p.k) && !p.tam && !p.dito && !ehDoProduto(p.k) && !ehCor(p.k)) return j;
  }
  return -1;
}

/**
 * A nota prova que ali fica a sigla da cor? Prova: "PT PRETO" (a sigla e a cor
 * dela), ou duas linhas como "CM OFF WHITE". Devolve as siglas que valem na
 * nota: as conhecidas e as que apareceram sempre com a mesma cor. Sigla que
 * acompanha cores diferentes ("ML AZUL", "ML PRETO") não é de cor.
 */
function siglasDaNota(linhas: Linha[]): (k: string) => boolean {
  const cores = new Map<string, Set<string>>();
  let provas = 0;
  for (const { ps, tam } of linhas) {
    const uteis = ps.map((_, i) => i).filter((i) => i !== tam && !ps[i].doCodigo && !ps[i].dito);
    const j = lugarDaSigla(ps, uteis);
    if (j < 0) continue;
    const k = ps[uteis[j]].k, cor = ps[uteis[j + 1]].k;
    if (!ehCorNoLugar(cor) || ehAbreviada(cor)) continue;
    if (ehAbreviada(k)) { if (ehSigla(k, cor)) provas += 2; continue; }
    const s = cores.get(k);
    if (s) s.add(cor); else cores.set(k, new Set([cor]));
    provas++;
  }
  return (k) => provas >= 2 && (ehAbreviada(k) || cores.get(k)?.size === 1);
}

function acharCores(linhas: Linha[]) {
  const valeDeSigla = siglasDaNota(linhas);
  // 1. A cor tem lugar próprio: depois do código (com o tamanho antes) ou depois da referência.
  const soltas: Linha[] = [];
  for (const l of linhas) {
    const { ps } = l;
    const uteis: number[] = [];
    ps.forEach((p, i) => {
      if (i === l.tam || p.doCodigo) return;
      if (p.dito === "ignorar") { p.papel = "ignorar"; return; }
      if (p.dito === "codigo") { l.escondidos.push(i); return; }
      uteis.push(i);
    });
    l.nome = uteis;

    const comRotulo = uteis.findIndex((i) => ps[i].rotulo === "cor");
    if (comRotulo >= 0) {
      let fim = fimDaCor(ps, uteis, comRotulo);
      if (podeSerNomeDeCor(ps, uteis.slice(fim), 2)) fim = uteis.length;
      l.certa = true;
      l.cor = uteis.slice(comRotulo, fim);
      l.nome = uteis.filter((i) => !l.cor.includes(i));
      continue;
    }

    const antes = uteis.filter((i) => i < l.tam), depois = uteis.filter((i) => i > l.tam);
    if (l.tam > 0 && antes.length && depois.length && !ps[l.tam].doCodigo) {
      let c = 0;
      while (c < depois.length && ps[depois[c]].codigo && ps[depois[c]].dito !== "nome" && ps[depois[c]].dito !== "cor") c++;
      const resto = depois.slice(c);
      if (c > 0 && resto.length > 0 && resto.length <= 5 && !resto.every((i) => ps[i].codigo) && !resto.some((i) => ps[i].medida || naoCabeNaCor(ps[i].k))) {
        l.escondidos.push(...depois.slice(0, c));
        l.nome = antes;
        l.certa = true;
        marcarCor(l, resto);
        continue;
      }
      if (c === 0 && ehCorNoLugar(ps[depois[0]].k) && ps[depois[0]].dito !== "nome" && podeTudoSerCor(ps, depois)) {
        l.nome = antes;
        l.certa = true;
        marcarCor(l, depois);
        continue;
      }
    }

    let r = -1;
    for (let j = uteis.length - 2; j >= 1; j--) if (ps[uteis[j]].codigo && !/^\d{2,}$/.test(ps[uteis[j + 1]].k)) { r = j; break; }
    if (r >= 1) {
      const resto = uteis.slice(r + 1);
      const p0 = ps[resto[0]];
      const sigla = resto.length > 1 && /^[A-Z]{2,3}$/.test(p0.k) && !ehDoProduto(p0.k) && ehCorNoLugar(ps[resto[1]].k);
      // Referência e código da cor, um depois do outro: o que vem em seguida é a cor, mesmo fora da lista.
      const doisCodigos = r >= 2 && ps[uteis[r - 1]].codigo && podeSerNomeDeCor(ps, resto, 3);
      if (p0.dito !== "nome" && (doisCodigos || ((ehCorNoLugar(p0.k) || sigla) && podeTudoSerCor(ps, sigla ? resto.slice(1) : resto)))) {
        l.certa = true;
        l.nome = uteis.slice(0, r + 1);
        // Dois códigos seguidos: o primeiro é a referência, o segundo é o da cor.
        if (r >= 2 && ps[uteis[r - 1]].codigo) { l.escondidos.push(uteis[r]); l.nome = uteis.slice(0, r); }
        marcarCor(l, resto);
        continue;
      }
    }

    // A nota mostra que ali fica a sigla da cor: o que vem depois dela é a cor,
    // mesmo desconhecido ou nome de tecido ("RS ALGODAO").
    const s = l.tam >= 0 ? lugarDaSigla(ps, uteis) : -1;
    if (s >= 0 && valeDeSigla(ps[uteis[s]].k)) {
      const resto = uteis.slice(s + 1);
      if (resto.length <= 4 && resto.every((i) => !ps[i].codigo && !ps[i].medida && !ps[i].tam && ps[i].dito !== "nome" && !ehFeitio(ps[i].k))) {
        l.certa = true;
        l.nome = uteis.slice(0, s);
        marcarCor(l, uteis.slice(s));
        continue;
      }
    }
    soltas.push(l);
  }

  // 2. Cor pelo nome, em qualquer lugar. Se há mais de uma, é a que varia entre linhas parecidas.
  type Trecho = { l: Linha; de: number; ate: number; chave: string };
  const vistas = new Map<string, Set<string>>();
  const anotar = (chave: string, cor: string) => { const s = vistas.get(chave); if (s) s.add(cor); else vistas.set(chave, new Set([cor])); };
  for (const l of linhas) if (l.certa && l.cor.length) anotar(chaveDas(l.ps, l.nome), corDas(l.ps, l.cor));
  const trechos: Trecho[][] = soltas.map((l) => {
    const ts: Trecho[] = [];
    const { ps, nome } = l;
    for (let j = 0; j < nome.length; j++) {
      const p = ps[nome[j]];
      if (p.dito === "nome" || p.tam || !ehCor(p.k)) continue;
      const ate = fimDaCor(ps, nome, j);
      if (ate - j < nome.length) {
        const chave = chaveDas(ps, nome.slice(0, j).concat(nome.slice(ate)));
        ts.push({ l, de: j, ate, chave });
        anotar(chave, corDas(ps, nome.slice(j, ate)));
      }
      j = ate - 1;
    }
    return ts;
  });
  const abertas: Linha[] = [];
  soltas.forEach((l, n) => {
    let t: Trecho | null = null;
    for (const x of trechos[n]) if (!t || vistas.get(x.chave)!.size >= vistas.get(t.chave)!.size) t = x;
    if (!t) { abertas.push(l); return; }
    // Sem tamanho, só separa a cor quando outra linha igual tem outra cor (e nunca em cosmético ou alimento).
    if (l.tam < 0 && (l.quimico || vistas.get(t.chave)!.size < 2)) { abertas.push(l); return; }
    const { ps, nome } = l;
    let ate = t.ate;
    const sobra = nome.slice(ate);
    if (vistas.get(t.chave)!.size < 2 && t.de > 0 && podeSerNomeDeCor(ps, sobra, 2)) ate = nome.length;
    l.cor = nome.slice(t.de, ate);
    l.nome = nome.slice(0, t.de).concat(nome.slice(ate));
  });

  // 2b. Peça de roupa com tamanho que termina numa cor que só vale no lugar dela
  //     ("REGATA PONTO TRANÇADO ROSE P"): a última palavra é a cor.
  for (let n = abertas.length - 1; n >= 0; n--) {
    const l = abertas[n], { ps, nome } = l;
    const ultima = nome.length >= 2 ? ps[nome[nome.length - 1]] : null;
    if (!l.roupa || l.tam < 0 || !ultima || ultima.dito === "nome" || !ehCorDoFimDaRoupa(ultima.k)) continue;
    l.cor = [nome[nome.length - 1]];
    l.nome = nome.slice(0, -1);
    abertas.splice(n, 1);
  }

  // 3. Cor que não está em lista nenhuma ("CANDY", "FLORAL"): o que sobra depois
  //    de um nome que outras linhas já mostraram, com outra cor no lugar.
  const nomes = new Set<string>();
  for (const l of linhas) if (l.cor.length) nomes.add(chaveDas(l.ps, l.nome));
  const finais = new Map<string, Set<string>>();
  const cortes: Array<Array<{ j: number; prefixo: string }>> = abertas.map((l) => {
    const cs: Array<{ j: number; prefixo: string }> = [];
    if (l.tam < 0) return cs;
    const { ps, nome } = l;
    for (let j = nome.length - 1; j >= 1 && nome.length - j <= 4; j--) {
      const fim = nome.slice(j);
      const semNumero = fim.length > 1 && /^\d{2,}$/.test(ps[fim[fim.length - 1]].k) ? fim.slice(0, -1) : fim;
      if (!podeSerNomeDeCor(ps, semNumero, 3)) continue;
      const prefixo = chaveDas(ps, nome.slice(0, j));
      cs.push({ j, prefixo });
      // Estampa conhecida, ou qualquer nome logo depois da referência.
      if (ehEstampa(ps[fim[0]].k) || ps[nome[j - 1]].codigo) {
        const s = finais.get(prefixo) || new Set<string>();
        s.add(chaveDas(ps, fim));
        finais.set(prefixo, s);
      }
    }
    return cs;
  });
  abertas.forEach((l, n) => {
    const { nome } = l;
    // O corte mais curto que serve: o nome fica o maior possível.
    const c = cortes[n].find((x) => nomes.has(x.prefixo) || (finais.get(x.prefixo)?.size || 0) >= 2);
    if (!c) return;
    const zona = nome.slice(c.j);
    l.nome = nome.slice(0, c.j);
    marcarCor(l, zona);
  });

  // 4. O que a lojista disse que é cor entra na cor, onde estiver.
  for (const l of linhas) {
    const ditas = l.nome.filter((i) => l.ps[i].dito === "cor");
    if (!ditas.length || ditas.length === l.nome.length) continue;
    l.cor = l.cor.concat(ditas).sort((a, b) => a - b);
    l.nome = l.nome.filter((i) => !ditas.includes(i));
  }

  // 5. Descrição repetida: a cor pode estar no código do item ("1020-AZ-P").
  for (const l of linhas) {
    if (l.cor.length) continue;
    const i = l.ps.findIndex((p, j) => p.doCodigo && j !== l.tam && ehCorNoLugar(p.k) && !p.tam);
    if (i >= 0) l.cor = [i];
  }
}

/** Depois do código da cor cabe quase tudo ("LISO", "ESTAMPADO", "SELVA"), menos MANGA, GOLA, COM BOLSO… */
function naoCabeNaCor(k: string): boolean {
  return ehDoProduto(k) && !/^(LIS[OA]|ESTAMPAD[OA]|BASIC[OA]|BEBE|BABY|DE|DA|DO|E|COM|C\/)$/.test(k);
}

/** O lugar da cor: até 5 palavras, sem palavra de produto. */
function podeTudoSerCor(ps: Palavra[], idx: number[]): boolean {
  if (idx.length > 5) return false;
  return idx.every((i, n) => {
    const p = ps[i], k = p.k;
    if (p.dito === "cor") return true;
    if (p.medida || p.tam && p.tam.familia !== "numero") return false;
    if (LIGA.test(k)) return n > 0 && n < idx.length - 1;
    return ehComplemento(k) || !ehDoProduto(k);
  });
}

/** Código ou número que se repete em cores diferentes é referência do modelo, não da cor. */
function devolverReferencias(linhas: Linha[]) {
  const porNome = new Map<string, Linha[]>();
  for (const l of linhas) {
    if (!l.cor.length || (l.numero < 0 && !l.escondidos.length)) continue;
    const k = chaveDas(l.ps, l.nome);
    const g = porNome.get(k);
    if (g) g.push(l); else porNome.set(k, [l]);
  }
  for (const grupo of porNome.values()) {
    const cores = new Map<string, Set<string>>();
    const cada = (l: Linha) => l.escondidos.filter((i) => l.ps[i].codigo && l.ps[i].dito !== "codigo").concat(l.numero >= 0 ? [l.numero] : []);
    for (const l of grupo) for (const i of cada(l)) {
      const s = cores.get(l.ps[i].k) || new Set<string>();
      s.add(corDas(l.ps, l.cor));
      cores.set(l.ps[i].k, s);
    }
    for (const l of grupo) {
      const refs = cada(l).filter((i) => cores.get(l.ps[i].k)!.size >= 2);
      if (!refs.length) continue;
      l.nome = l.nome.concat(refs).sort((a, b) => a - b);
      l.escondidos = l.escondidos.filter((i) => !refs.includes(i));
      if (refs.includes(l.numero)) l.numero = -1;
    }
  }
}

function pronta(l: Linha): LinhaLida {
  const { ps, item } = l;
  if (l.numero >= 0 && !l.cor.length) { l.nome.push(l.numero); l.numero = -1; }
  for (const i of l.nome) ps[i].papel = "nome";
  for (const i of l.cor) ps[i].papel = "cor";
  for (const i of l.escondidos) ps[i].papel = "codigo";
  if (l.numero >= 0) ps[l.numero].papel = "cor";
  if (l.tam >= 0) ps[l.tam].papel = "tamanho";
  const leitura: Pedaco[] = [];
  let anterior: Papel | null = null;
  for (const p of ps) {
    if (p.doCodigo && p.papel === "ignorar") { anterior = null; continue; }
    if (p.papel === anterior && (p.papel === "nome" || p.papel === "cor")) leitura[leitura.length - 1].texto += " " + p.t;
    else leitura.push({ texto: p.t, papel: p.papel });
    anterior = p.papel;
  }
  const codigos = l.escondidos.filter((i) => ps[i].codigo);
  const nome = l.nome.sort((a, b) => a - b);
  return {
    item, leitura,
    nome: nome.map((i) => ps[i].t).join(" ") || item.descricao,
    chave: chaveDas(ps, nome),
    cor: l.cor.length ? nomeDaCorLida(l.cor.map((i) => ps[i])) : null,
    corEscrita: l.cor.length ? corDas(ps, l.cor) : null,
    numeroDaCor: l.numero >= 0 ? ps[l.numero].t : null,
    codigoDaCor: codigos.length ? ps[codigos[codigos.length - 1]].k : null,
    tamanho: l.tam >= 0 ? ps[l.tam].tam!.texto : null,
  };
}

/** Lê a nota inteira: o que é cor e tamanho sai do que varia entre linhas parecidas. */
export function lerLinhas(itens: ItemDoModeloNaNota[], regras?: RegrasDoFornecedor | null): LinhaLida[] {
  return lerComLugar(itens, regras).linhas;
}

/** Também diz onde este fornecedor escreve o tamanho (para guardar). */
export function lerComLugar(itens: ItemDoModeloNaNota[], regras?: RegrasDoFornecedor | null): { linhas: LinhaLida[]; lugarDoTamanho: LugarNaLinha | null } {
  const r = regras || { versao: 1 as const };
  const linhas = prepararLinhas(itens, r);
  const lugarDoTamanho = acharTamanhos(linhas, r);
  acharCores(linhas);
  devolverReferencias(linhas);
  return { linhas: linhas.map(pronta), lugarDoTamanho };
}

/**
 * Leituras possíveis de uma linha que ficou sem tamanho: uma por pedaço que
 * poderia ser. Serve para procurar o modelo na loja ("CONJUNTO 31476 BRANCO 8"
 * sozinho na nota, com o modelo já cadastrado).
 */
export function outrasLeituras(item: ItemDoModeloNaNota, regras?: RegrasDoFornecedor | null): LinhaLida[] {
  const r = regras || { versao: 1 as const };
  const [base] = prepararLinhas([item], r);
  const out: LinhaLida[] = [];
  for (let i = base.ps.length - 1; i >= 0; i--) {
    if (!candidato(base, i)) continue;
    const [l] = prepararLinhas([item], r);
    l.tam = i;
    acharCores([l]);
    out.push(pronta(l));
  }
  return out;
}

// ── Ajustar a leitura ────────────────────────────────────────

/** As regras com o que a lojista mudou entre as duas leituras da mesma linha. */
export function regrasDoAjuste(antes: Pedaco[], depois: Pedaco[], regras: RegrasDoFornecedor): RegrasDoFornecedor {
  const abrir = (ps: Pedaco[]) => ps.flatMap((x) => separarPalavras(x.texto).map((p) => ({ p, papel: x.papel })));
  const a = abrir(antes), d = abrir(depois);
  const todas = d.map((x) => x.p);
  const palavras = { ...(regras.palavras || {}) };
  let formas = [...(regras.formas || [])];
  let lugarDoTamanho = regras.lugarDoTamanho;
  let mudou = false;
  d.forEach((x, i) => {
    const era = a[i] && a[i].p.k === x.p.k ? a[i].papel : null;
    if (era === x.papel) return;
    mudou = true;
    if (temNumeroOuEhTamanho(x.p)) {
      const forma = formaDe(x.p), lugar = lugarDe(todas, i);
      formas = formas.filter((f) => !(f.forma === forma && f.lugar === lugar)).concat({ forma, lugar, papel: x.papel });
      if (x.papel === "tamanho") lugarDoTamanho = lugar;
      else if (era === "tamanho" && lugarDoTamanho === lugar) lugarDoTamanho = undefined;
    } else {
      palavras[x.p.k] = x.papel;
    }
  });
  if (!mudou) return regras;
  const r: RegrasDoFornecedor = { ...regras, palavras, formas };
  if (lugarDoTamanho) r.lugarDoTamanho = lugarDoTamanho; else delete r.lugarDoTamanho;
  return r;
}
