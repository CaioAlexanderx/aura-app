// ============================================================
// AURA. — Cadastro de um produto · quadro de cores e tamanhos: as regras
//
// O quadro é o mesmo da importação da nota (chegou/modelos/GradeDoModelo). Aqui
// está a ponte: o estado do formulário vira o `Modelo` que a grade desenha, e
// cada mudança dela volta para o formulário. Sem React e sem rede.
//
// O QUE NÃO SE PERDE. Produto gravado: cada casa do quadro é uma linha do
// servidor (cor + tamanho), com código, foto, promoção e histórico. Mudar o
// nome de um tamanho troca a chave da casa; `mudancas` guarda "a linha X do
// servidor agora se chama Y" para o Salvar renomear a MESMA linha antes de
// gravar o quadro. O nome da cor não é chave (a chave é o hex), então cor
// gravada só muda o nome.
// ============================================================
import { matrixKey } from "@/services/productsVariationsApi";
import { nameToHex } from "@/utils/colorNames";
import { corDigitada } from "@/utils/corDigitada";
import { dividirTamanhos } from "@/utils/dividirTamanhos";
import { chaveDoNome } from "@/utils/paletaDeCores";
import { chaveDoTamanho, ordenarGrade } from "../chegou/modelos/tamanhos";
import type { AcaoDoModelo, Celula, Modelo } from "../chegou/modelos/tipos";
import { textoDoValor } from "./apresentacao";
import type { PerfilDoCadastro } from "./perfis";
import { hexValido, renomear } from "./regrasDaCor";
import { TQ } from "./textosDoQuadro";
import { normalizarChaveDaGrade, normalizarMapaDaGrade, valorDaMascara, type CorDoItem } from "./types";

export const MAX_CORES = 30;
export const MAX_TAMANHOS = 30;
export const ID_DO_QUADRO = "cadastro";

/** O PUT /variations grava o estoque mínimo de cada tamanho (`stock_min`, 28/12/2026). */
export const GRAVA_MINIMO_POR_TAMANHO: boolean = true;

type Textos = Record<string, string>;
/** A linha `de` do servidor aparece na tela como `para`. */
export type MudancaDeChave = { de: string; para: string };

export type EstadoDoQuadro = {
  cores: CorDoItem[];
  tamanhos: string[];
  /** Quantidades da loja ativa; `porLoja` tem as das outras (cadastro em várias lojas). */
  celulas: Textos;
  porLoja: Record<string, Textos>;
  barras: Textos;
  precos: Textos;
  custos: Textos;
  minimos: Textos;
  naoVende: Record<string, boolean>;
  testers: string[];
  mudancas: MudancaDeChave[];
  /** Mapas que o Salvar só manda quando foram mexidos. */
  sujos: { precos: boolean; custos: boolean; minimos: boolean; naoVende: boolean };
};

export type AcaoDoQuadro =
  | AcaoDoModelo
  | { tipo: "tirarCor"; hex: string }
  | { tipo: "tirarTamanho"; tamanho: string }
  /** Volta a última cor ou tamanho tirado, se nada mudou no quadro depois. */
  | { tipo: "desfazerTirar" }
  | { tipo: "escolherBolinha"; hex: string; para: string };

export type Contexto = {
  /** As chaves da grade como o servidor devolveu ao abrir. Vazio em produto novo. */
  doServidor: string[];
  /** Outra loja escolhida em "Quantidades de qual loja?": a quantidade é dela. */
  outraLoja?: string | null;
  /** Custo do produto, para o campo mostrar e para não gravar um igual a ele. */
  custoDoProduto?: number;
};

export type Resultado = {
  estado: EstadoDoQuadro;
  /** Por que não mudou, ou o que ela ainda pode escolher. */
  aviso?: string;
  /** A cor nova trocou de tom: as fotos que esperam na fila vão junto. */
  hexTrocado?: { de: string; para: string };
};

// ── Quem recebe o quadro ─────────────────────────────────────

/**
 * Só a loja comum. Material de construção, joias, perfumaria e mecânica têm a
 * seção delas; ótica, food e Studio seguem como estão, e kit também.
 */
export function usaQuadro(o: {
  perfil: PerfilDoCadastro;
  pdvSettings: Record<string, unknown> | null | undefined;
  company: { segment?: unknown; vertical_active?: unknown } | null | undefined;
  isProduto: boolean;
  ehKit: boolean;
}): boolean {
  const p = o.pdvSettings || {};
  if (!o.isProduto || o.ehKit || o.perfil.id !== "padrao") return false;
  if (p.otica_enabled === true || p.studio_enabled === true) return false;
  if (o.company?.vertical_active) return false;
  return !["otica", "food", "studio", "matcon"].includes(String(o.company?.segment || "").toLowerCase());
}

// ── O estado vira o modelo da grade ──────────────────────────

const doHex = (h: string) => String(h || "").toUpperCase();
const naTela = (k: string) => normalizarChaveDaGrade(k);
const valorOuNulo = (txt: string | undefined): number | null => { const v = valorDaMascara(txt || ""); return v > 0 ? v : null; };

export function modeloDoCadastro(e: EstadoDoQuadro, o: {
  nome: string;
  preco: number;
  custo: number;
  ncm: string;
  minimo: string;
  /** As quantidades que o Salvar vai mandar: a tela mostra o mesmo número. */
  matriz: Record<string, number>;
}): Modelo {
  const tamanhos = ordenarGrade(e.tamanhos);
  const cores = e.cores.map((c) => ({ id: doHex(c.hex), nome: c.name || c.hex, hex: c.hex }));
  const celulas: Celula[] = [];
  if (cores.length || tamanhos.length) {
    for (const cor of cores.length ? cores.map((c) => c.id) : [null]) {
      for (const tam of tamanhos.length ? tamanhos : [null]) {
        const k = matrixKey(cor, tam);
        const min = e.minimos[k];
        celulas.push({
          corId: cor, tamanho: tam, quantidade: o.matriz[k] || 0, quantidadeDaNota: 0,
          custo: valorOuNulo(e.custos[k]) ?? (o.custo > 0 ? o.custo : null), custoDaNota: null,
          barras: (e.barras[k] || "").trim() || null, codigoFornecedor: null,
          ncm: o.ncm || null, cest: null, ncmOrigem: null,
          preco: valorOuNulo(e.precos[k]), minimo: min ? Number(min) : null,
          variantId: null, estoqueAtual: null, linhasDaNota: [], produtoId: null, descricao: null, totalDaNota: 0, lote: null,
        });
      }
    }
  }
  return {
    id: ID_DO_QUADRO, nome: o.nome.trim() || "Produto", produtoId: null, categoria: null, preco: o.preco > 0 ? o.preco : null,
    minimo: Number(o.minimo) || null, cores, tamanhos, celulas, perguntas: [], leitura: [], foraDaEntrada: false, situacao: "pronto",
    tipo: "novo", achadoPor: null, tamanhosNovos: [], grade: null, naoAgrupado: false, separado: null, juntado: null,
    nomeOriginal: "", original: null,
  };
}

// ── Chaves ───────────────────────────────────────────────────

const partes = (k: string): { hex: string; tam: string } => {
  const i = k.indexOf("|");
  return i < 0 ? { hex: k, tam: "" } : { hex: k.slice(0, i), tam: k.slice(i + 1) };
};

export function chavesVivas(e: Pick<EstadoDoQuadro, "cores" | "tamanhos">): string[] {
  const cs = e.cores.length ? e.cores.map((c) => doHex(c.hex)) : [null];
  const ts = e.tamanhos.length ? e.tamanhos : [null];
  if (cs[0] === null && ts[0] === null) return [];
  return cs.flatMap((c) => ts.map((t) => matrixKey(c, t)));
}

/**
 * Troca as chaves de todos os mapas. `chega(k)`: a casa que as mudadas vão
 * ocupar; o que sobrou de um nome tirado antes sai do caminho.
 */
function comChaves(e: EstadoDoQuadro, f: (k: string) => string, chega: (k: string) => boolean, doServidor: string[]): EstadoDoQuadro {
  const mapa = <T,>(m: Record<string, T>): Record<string, T> => {
    const out: Record<string, T> = {};
    Object.keys(m).forEach((k0) => { const k = naTela(k0); if (f(k) === k && !chega(k)) out[k] = m[k0]; });
    Object.keys(m).forEach((k0) => { const k = naTela(k0); if (f(k) !== k) out[f(k)] = m[k0]; });
    return out;
  };
  const mudancas = e.mudancas.map((x) => ({ de: x.de, para: f(x.para) }));
  const jaMudou = new Set(e.mudancas.map((x) => x.de));
  doServidor.map(naTela).forEach((k) => { if (!jaMudou.has(k) && f(k) !== k) mudancas.push({ de: k, para: f(k) }); });
  return {
    ...e,
    celulas: mapa(e.celulas), barras: mapa(e.barras), precos: mapa(e.precos), custos: mapa(e.custos), minimos: mapa(e.minimos),
    naoVende: mapa(e.naoVende), testers: e.testers.map((k) => f(naTela(k))),
    porLoja: Object.fromEntries(Object.keys(e.porLoja).map((id) => [id, mapa(e.porLoja[id])])),
    mudancas: mudancas.filter((x) => x.de !== x.para),
  };
}

/**
 * Na ordem em que podem ser feitas uma a uma, sem duas linhas com o mesmo nome
 * no caminho (P→M só depois de M→G). null = não há ordem (P→M e M→P).
 */
export function emOrdem(mudancas: MudancaDeChave[]): MudancaDeChave[] | null {
  let faltam = mudancas.slice();
  const out: MudancaDeChave[] = [];
  while (faltam.length) {
    const livres = faltam.filter((x) => !faltam.some((y) => y !== x && y.de === x.para));
    if (!livres.length) return null;
    out.push(...livres);
    faltam = faltam.filter((x) => !livres.includes(x));
  }
  return out;
}

/** Duas linhas do servidor acabariam na mesma casa, ou não há ordem para renomear? */
function daParaGravar(e: EstadoDoQuadro, doServidor: string[]): boolean {
  const agora = new Map(e.mudancas.map((x) => [x.de, x.para]));
  const casas = doServidor.map((k) => agora.get(naTela(k)) || naTela(k));
  return new Set(casas).size === casas.length && emOrdem(e.mudancas) !== null;
}

/** O que o servidor tem, com os nomes de agora: é com isto que a tela se compara. */
export function comOsNomesDeAgora<T>(doServidor: Record<string, T> | null | undefined, mudancas: MudancaDeChave[]): Record<string, T> {
  const m = normalizarMapaDaGrade<T>(doServidor);
  if (!mudancas.length) return m;
  const agora = new Map(mudancas.map((x) => [x.de, x.para]));
  const out: Record<string, T> = {};
  Object.keys(m).forEach((k) => { out[agora.get(k) || k] = m[k]; });
  return out;
}

type VarianteDoServidor = { id: string; is_active?: boolean; attributes?: Array<{ attribute: string; value: string }> | null };

/**
 * Os PATCH que renomeiam as MESMAS linhas antes do PUT do quadro. Linha que já
 * foi renomeada numa tentativa anterior não aparece de novo.
 */
export function passosDeRenome(variantes: VarianteDoServidor[] | null | undefined, mudancas: MudancaDeChave[]): Array<{ id: string; attributes: Array<{ attribute: string; value: string }> }> {
  const ordem = emOrdem(mudancas) || [];
  const linhas = new Map<string, { id: string; cor: string; tam: string }>();
  (variantes || []).forEach((v) => {
    if (!v || !v.id || v.is_active === false) return;
    const acha = (nomes: string[]) => (v.attributes || []).find((a) => nomes.includes(String(a?.attribute || "").trim().toLowerCase()));
    const cor = acha(["cor", "color"]), tam = acha(["tamanho", "size"]);
    if (!cor && !tam) return;
    linhas.set(naTela(matrixKey(cor ? cor.value : null, tam ? tam.value : null)), { id: String(v.id), cor: cor ? cor.attribute : "Cor", tam: tam ? tam.attribute : "Tamanho" });
  });
  const out: Array<{ id: string; attributes: Array<{ attribute: string; value: string }> }> = [];
  ordem.forEach(({ de, para }) => {
    const linha = linhas.get(de);
    if (!linha) return;
    const a = partes(de), b = partes(para);
    const attributes: Array<{ attribute: string; value: string }> = [];
    if (a.hex !== b.hex && b.hex) attributes.push({ attribute: linha.cor, value: b.hex });
    if (a.tam !== b.tam && b.tam) attributes.push({ attribute: linha.tam, value: b.tam });
    if (attributes.length) out.push({ id: linha.id, attributes });
  });
  return out;
}

// ── Cores ────────────────────────────────────────────────────

/** Tom fixo para um nome que a paleta não conhece ("Passion"): nomes diferentes, tons diferentes. */
function hexDoNomeDesconhecido(nome: string): string {
  let h = 0x811c9dc5;
  const k = chaveDoNome(nome) || nome;
  for (let i = 0; i < k.length; i++) h = Math.imul(h ^ k.charCodeAt(i), 0x01000193) >>> 0;
  return "#" + (h & 0xffffff).toString(16).padStart(6, "0").toUpperCase();
}

/** O tom da cor nova. Duas cores do produto nunca dividem o mesmo (cairiam na mesma casa). */
export function hexParaCor(nome: string, usados: string[]): { hex: string; conhecido: boolean } {
  const daPaleta = hexValido(nameToHex(nome));
  const tem = new Set(usados.map(doHex));
  let hex = daPaleta || hexDoNomeDesconhecido(nome);
  for (let i = 0; tem.has(hex) && i < 1000; i++) {
    hex = "#" + ((parseInt(hex.slice(1), 16) + 1) & 0xffffff).toString(16).padStart(6, "0").toUpperCase();
  }
  return { hex, conhecido: !!daPaleta };
}

const hexesDoServidor = (doServidor: string[]) => new Set(doServidor.map((k) => partes(naTela(k)).hex).filter(Boolean));
/** Cor já gravada: o tom é a identidade dela no servidor e não muda por aqui. */
export const corGravada = (hex: string, ctx: Pick<Contexto, "doServidor">, mudancas: MudancaDeChave[] = []) =>
  hexesDoServidor(ctx.doServidor).has(doHex(hex)) && !mudancas.some((x) => partes(x.para).hex === doHex(hex) && partes(x.de).hex !== doHex(hex));

function trocarHex(e: EstadoDoQuadro, de: string, para: string, ctx: Contexto): EstadoDoQuadro {
  const a = doHex(de), b = doHex(para);
  const f = (k: string) => { const p = partes(k); return p.hex === a ? b + "|" + p.tam : k; };
  return { ...comChaves(e, f, (k) => partes(k).hex === b, ctx.doServidor), cores: e.cores.map((c) => (doHex(c.hex) === a ? { ...c, hex: b } : c)) };
}

/** Preço, custo e mínimo de um tamanho valem também na cor nova. */
function herdarDosTamanhos(e: EstadoDoQuadro, hexNovo: string): EstadoDoQuadro {
  const outras = e.cores.filter((c) => doHex(c.hex) !== hexNovo);
  if (!outras.length || !e.tamanhos.length) return e;
  const sujos = { ...e.sujos };
  const doMapa = (campo: "precos" | "custos" | "minimos"): Textos => {
    const m = e[campo];
    const novo = { ...m };
    e.tamanhos.forEach((t) => {
      const vs = outras.map((c) => m[matrixKey(doHex(c.hex), t)] || "");
      const k = matrixKey(hexNovo, t);
      if (vs[0] && vs.every((v) => v === vs[0])) { novo[k] = vs[0]; sujos[campo] = true; } else delete novo[k];
    });
    return novo;
  };
  return { ...e, precos: doMapa("precos"), custos: doMapa("custos"), minimos: doMapa("minimos"), sujos };
}

// ── As mudanças ──────────────────────────────────────────────

const texto = (n: number | null | undefined) => (Number(n) > 0 ? String(Math.round(Number(n))) : "");

export function aplicarNoQuadro(e: EstadoDoQuadro, a: AcaoDoQuadro, ctx: Contexto): Resultado {
  const nada = (aviso?: string): Resultado => ({ estado: e, aviso });
  /** Aplica um valor em todas as cores dos tamanhos dados. */
  const nosTamanhos = (campo: "precos" | "custos" | "minimos", tams: Array<string | null>, v: string): Resultado => {
    const m = { ...e[campo] };
    const alvo = new Set(tams.map((t) => t || ""));
    chavesVivas(e).forEach((k) => { if (alvo.has(partes(k).tam)) { if (v) m[k] = v; else delete m[k]; } });
    return { estado: { ...e, [campo]: m, sujos: { ...e.sujos, [campo]: true } } };
  };
  const todos = (): Array<string | null> => (e.tamanhos.length ? e.tamanhos : [null]);

  switch (a.tipo) {
    case "mudarQuantidade": {
      const k = matrixKey(a.corId, a.tamanho);
      const q = Math.max(0, Math.trunc(a.quantidade || 0));
      const aviso = q !== a.quantidade ? TQ.soInteiras : undefined;
      if (ctx.outraLoja) return { estado: { ...e, porLoja: { ...e.porLoja, [ctx.outraLoja]: { ...(e.porLoja[ctx.outraLoja] || {}), [k]: String(q) } } }, aviso };
      return { estado: { ...e, celulas: { ...e.celulas, [k]: String(q) } }, aviso };
    }
    case "mudarBarras":
      return { estado: { ...e, barras: { ...e.barras, [matrixKey(a.corId, a.tamanho)]: String(a.barras || "").trim() } } };
    case "mudarCusto": {
      const igualAoDoProduto = Math.abs(Number(a.custo || 0) - Number(ctx.custoDoProduto || 0)) < 0.005;
      return nosTamanhos("custos", a.tamanho === undefined ? todos() : [a.tamanho], igualAoDoProduto ? "" : textoDoValor(a.custo));
    }
    case "mudarPrecoDosTamanhos": return nosTamanhos("precos", a.tamanhos || todos(), textoDoValor(a.preco));
    case "mudarMinimoDosTamanhos": return nosTamanhos("minimos", a.tamanhos || todos(), a.minimo === 0 ? "0" : texto(a.minimo));

    case "acrescentarTamanho": {
      const tem = new Set(e.tamanhos.map(chaveDoTamanho));
      const novos: string[] = [];
      dividirTamanhos(a.tamanho).forEach((t) => { const k = chaveDoTamanho(t); if (k && !tem.has(k)) { tem.add(k); novos.push(t); } });
      if (!novos.length) return nada(a.tamanho.trim() ? TQ.jaTem(a.tamanho) : undefined);
      if (e.tamanhos.length + novos.length > MAX_TAMANHOS) return nada(TQ.limiteDeTamanhos(MAX_TAMANHOS));
      // O primeiro tamanho fica com o que a cor já tinha.
      const primeiro = ordenarGrade(novos)[0];
      const base = e.tamanhos.length || !e.cores.length ? e
        : comChaves(e, (k) => (partes(k).tam ? k : partes(k).hex + "|" + primeiro), (k) => partes(k).tam === primeiro, ctx.doServidor);
      if (!daParaGravar(base, ctx.doServidor)) return nada(TQ.salveAntes(primeiro));
      return { estado: { ...base, tamanhos: ordenarGrade(e.tamanhos.concat(novos)) } };
    }
    case "acrescentarCor": {
      const d = corDigitada(a.nome);
      const nome = d.nome.trim().slice(0, 60);
      if (!nome) return nada();
      if (e.cores.some((c) => chaveDoNome(c.name) === chaveDoNome(nome))) return nada(TQ.jaTem(nome));
      if (e.cores.length >= MAX_CORES) return nada(TQ.limiteDeCores(MAX_CORES));
      const { hex, conhecido } = hexParaCor(a.hex || d.hex || nome, e.cores.map((c) => c.hex));
      // A primeira cor fica com o que os tamanhos já tinham.
      const base = e.cores.length || !e.tamanhos.length ? e
        : comChaves(e, (k) => (partes(k).hex ? k : hex + "|" + partes(k).tam), (k) => partes(k).hex === hex, ctx.doServidor);
      if (!daParaGravar(base, ctx.doServidor)) return nada(TQ.salveAntes(nome));
      const cor: CorDoItem = { hex, name: nome, nomeConfirmado: true };
      return { estado: herdarDosTamanhos({ ...base, cores: e.cores.concat(cor) }, hex), aviso: conhecido ? undefined : TQ.semTom(nome) };
    }
    case "mudarTamanho": {
      const para = a.para.trim();
      if (!para || para === a.tamanho || !e.tamanhos.includes(a.tamanho)) return nada();
      if (e.tamanhos.some((t) => t !== a.tamanho && chaveDoTamanho(t) === chaveDoTamanho(para))) return nada(TQ.jaTem(para));
      const f = (k: string) => { const p = partes(k); return p.tam === a.tamanho ? p.hex + "|" + para : k; };
      const x = comChaves(e, f, (k) => partes(k).tam === para, ctx.doServidor);
      if (!daParaGravar(x, ctx.doServidor)) return nada(TQ.salveAntes(para));
      return { estado: { ...x, tamanhos: ordenarGrade(e.tamanhos.map((t) => (t === a.tamanho ? para : t))) } };
    }
    case "mudarCor": {
      const cor = e.cores.find((c) => doHex(c.hex) === doHex(a.corId));
      const nome = a.nome.trim().slice(0, 60);
      if (!cor || !nome || nome === String(cor.name || "").trim()) return nada();
      if (e.cores.some((c) => c !== cor && chaveDoNome(c.name) === chaveDoNome(nome))) return nada(TQ.jaTem(nome));
      const x: EstadoDoQuadro = { ...e, cores: renomear(e.cores, cor.hex, nome) };
      if (corGravada(cor.hex, ctx, e.mudancas) || cor.tomEscolhido) return { estado: x };
      // Cor nova: o tom acompanha o nome, até ela escolher um.
      const { hex, conhecido } = hexParaCor(nome, e.cores.filter((c) => c !== cor).map((c) => c.hex));
      const aviso = conhecido ? undefined : TQ.semTom(nome);
      if (hex === doHex(cor.hex)) return { estado: x, aviso };
      return { estado: trocarHex(x, cor.hex, hex, ctx), aviso, hexTrocado: { de: doHex(cor.hex), para: hex } };
    }
    case "escolherBolinha": {
      const cor = e.cores.find((c) => doHex(c.hex) === doHex(a.hex));
      const hex = hexValido(a.para);
      if (!cor || !hex || hex === doHex(cor.hex) || corGravada(cor.hex, ctx, e.mudancas)) return nada();
      const outra = e.cores.find((c) => c !== cor && doHex(c.hex) === hex);
      if (outra) return nada(TQ.jaTem(outra.name));
      const x = trocarHex(e, cor.hex, hex, ctx);
      return { estado: { ...x, cores: x.cores.map((c) => (doHex(c.hex) === hex ? { ...c, tomEscolhido: true } : c)) }, hexTrocado: { de: doHex(cor.hex), para: hex } };
    }
    case "tirarCor": {
      // A linha sem cor que tinha ganhado esta volta a ser "sem cor".
      const h = doHex(a.hex);
      return { estado: { ...e, cores: e.cores.filter((c) => doHex(c.hex) !== h), mudancas: e.mudancas.filter((x) => partes(x.para).hex !== h || partes(x.de).hex === h) } };
    }
    case "tirarTamanho":
      return { estado: { ...e, tamanhos: e.tamanhos.filter((t) => t !== a.tamanho), mudancas: e.mudancas.filter((x) => partes(x.para).tam !== a.tamanho) } };
    default: return nada();
  }
}

/**
 * "Desfazer": volta a lista de cores e tamanhos de antes de tirar. O que foi
 * preenchido nas casas nunca saiu do estado, então volta junto.
 */
export const voltarOTirado = (agora: EstadoDoQuadro, antes: EstadoDoQuadro | null): EstadoDoQuadro => (
  antes ? { ...agora, cores: antes.cores, tamanhos: antes.tamanhos, mudancas: antes.mudancas } : agora
);

/** Só as mudanças das casas que continuam no quadro (o resto o PUT tira). */
export const mudancasVivas = (mudancas: MudancaDeChave[], chaves: string[]) => {
  const vivas = new Set(chaves.map(naTela));
  return mudancas.filter((x) => vivas.has(x.para));
};

/** O que está gravado, para a tela: null fica de fora, 0 (tamanho sem mínimo) fica. */
export function minimosLidos(doServidor: Record<string, number | null>): Textos {
  return Object.fromEntries(Object.keys(doServidor)
    .filter((k) => doServidor[k] !== null && doServidor[k] !== undefined && Number(doServidor[k]) >= 0)
    .map((k) => [k, String(Number(doServidor[k]))]));
}

/** O mapa do PUT com o mínimo de cada casa: null = vale o do produto; 0 = sem mínimo. */
export function minimosParaGravar(chaves: string[], minimos: Textos): Record<string, number | null> {
  return Object.fromEntries(chaves.map((k) => [k, minimos[k] ? Number(minimos[k]) : null]));
}
