// ============================================================
// AURA. — Nota com cores e tamanhos: tudo que a lojista muda (28/12/2026)
//
// "Deixa 100% editável pelo lojista" (Caio, 28/12). Toda ação cria um passo no
// histórico, e "Desfazer" volta um passo. Mudanças seguidas no mesmo campo
// contam como um passo só. Os passos dividem os pedaços que não mudaram, então
// guardar 60 deles não pesa.
// ============================================================
import { chaveDoNome } from "@/utils/paletaDeCores";
import type {
  AcaoDoModelo, Celula, ConferenciaPorModelo, FonteDaConferencia, Modelo, Papel, Pergunta, ProdutoComGrade, VarianteDaLoja,
} from "./tipos";
import { indexarProdutos } from "../chegouRegras";
import { regrasDoAjuste, separarPalavras } from "./lerLinha";
import { emFrase, nomeDaCorLida } from "./palavras";
import {
  MAX_CORES, MAX_TAMANHOS, arrumarModelo, comAsGrades, desligar, doProduto, perguntaDaVariante, herdarNcm, hexDaCor, modeloVazio, montarModelos, naGrade, ncmValido, responderPergunta, respostaDaEstampa,
  corNaLoja, somarCelulas, tamanhoNaLoja, trocarTamanho,
} from "./agrupar";
import { chaveDoTamanho, maiuscula, ordenarGrade, tamanhoPossivel } from "./tamanhos";
import { montarConferencia } from "./resumir";

export const MAX_PASSOS = 60;

type Estado = { modelos: Modelo[]; semAgrupar: boolean; fonte: FonteDaConferencia };

/** Uma mudança, sempre com volta (`{ tipo: "desfazer" }`). O mesmo objeto quando nada mudou. */
export function editar(c: ConferenciaPorModelo, acao: AcaoDoModelo): ConferenciaPorModelo {
  const passos = c.historico.passos;
  if (acao.tipo === "desfazer") {
    if (!passos.length) return c;
    const { antes } = passos[passos.length - 1];
    return montarConferencia(antes.modelos, antes.fonte, antes.semAgrupar, { passos: passos.slice(0, -1) });
  }
  const antes: Estado = { modelos: c.modelos, semAgrupar: c.semAgrupar, fonte: c.fonte };
  const depois = aplicar(antes, acao);
  if (depois === antes || (depois.modelos === antes.modelos && depois.semAgrupar === antes.semAgrupar && depois.fonte === antes.fonte)) return c;
  const chave = chaveDoCampo(acao);
  const ultimo = passos[passos.length - 1];
  const mesmo = !!chave && !!ultimo && ultimo.chave === chave;
  const novos = mesmo ? passos : passos.concat({ acao: acao.tipo, modeloId: "modeloId" in acao ? acao.modeloId : null, chave, antes }).slice(-MAX_PASSOS);
  return montarConferencia(depois.modelos, depois.fonte, depois.semAgrupar, { passos: novos });
}

/** Digitar no mesmo campo de novo não cria outro passo. null = sempre cria. */
function chaveDoCampo(a: AcaoDoModelo): string | null {
  switch (a.tipo) {
    case "mudarNome": case "mudarCategoria": case "mudarPreco": case "mudarMinimo":
      return a.tipo + "|" + a.modeloId;
    case "mudarQuantidade": case "mudarBarras": case "mudarLote": case "mudarCusto":
      return [a.tipo, a.modeloId, String(a.corId), String(a.tamanho)].join("|");
    case "mudarNcm": case "mudarPrecoDosTamanhos": case "mudarMinimoDosTamanhos":
      return [a.tipo, a.modeloId, (a.tamanhos || ["*"]).join(",")].join("|");
    case "minimoParaTodos": case "aplicarMargem":
      return a.tipo;
    default:
      return null;
  }
}

const valor = (v: number | null | undefined, casas: number): number | null => {
  const n = Number(v);
  if (v === null || v === undefined || !Number.isFinite(n) || n < 0) return null;
  const f = Math.pow(10, casas);
  return Math.round(n * f) / f;
};
const preco = (v: number | null | undefined) => { const n = valor(v, 2); return n ? n : null; };

function aplicar(e: Estado, a: AcaoDoModelo): Estado {
  /** Troca um modelo pelo que a função devolver (um, vários ou nenhum). */
  const no = (id: string, f: (m: Modelo) => Modelo | Modelo[]): Estado => {
    const i = e.modelos.findIndex((m) => m.id === id);
    if (i < 0) return e;
    const r = f(e.modelos[i]);
    if (r === e.modelos[i]) return e;
    return { ...e, modelos: e.modelos.slice(0, i).concat(r, e.modelos.slice(i + 1)) };
  };
  const nasCelulas = (id: string, quais: (c: Celula) => boolean, f: (c: Celula) => Celula, ncm = false) => no(id, (m) => {
    let mudou = false;
    const celulas = m.celulas.map((c) => {
      if (!quais(c)) return c;
      const n = f(c);
      if (n === c || (Object.keys(n) as Array<keyof Celula>).every((k) => n[k] === c[k])) return c;
      mudou = true;
      return n;
    });
    if (!mudou) return m;
    return { ...m, celulas: ncm ? herdarNcm(celulas, m.grade) : celulas };
  });
  const naLista = (ts: Array<string | null> | undefined) => (c: Celula) => !ts || ts.includes(c.tamanho);

  switch (a.tipo) {
    case "mudarNome": return no(a.modeloId, (m) => (a.nome === m.nome ? m : { ...m, nome: a.nome }));
    case "mudarCategoria": return no(a.modeloId, (m) => ((a.categoria || null) === m.categoria ? m : { ...m, categoria: a.categoria || null }));
    case "mudarPreco": return no(a.modeloId, (m) => (preco(a.preco) === m.preco ? m : { ...m, preco: preco(a.preco) }));
    case "mudarMinimo": return no(a.modeloId, (m) => (valor(a.minimo, 3) === m.minimo ? m : { ...m, minimo: valor(a.minimo, 3) }));

    case "mudarQuantidade": {
      const q = valor(a.quantidade, 3) || 0;
      return no(a.modeloId, (m) => {
        const c = m.celulas.find((x) => x.corId === a.corId && x.tamanho === a.tamanho);
        if (c) return c.quantidade === q ? m : { ...m, celulas: m.celulas.map((x) => (x === c ? { ...x, quantidade: q } : x)) };
        if (!q || !podeTerCelula(m, a.corId, a.tamanho)) return m;
        return arrumarModelo({ ...m, celulas: herdarNcm(m.celulas.concat({ ...celulaNova(m, a.corId, a.tamanho), quantidade: q }), m.grade) });
      });
    }
    case "mudarCusto":
      return nasCelulas(a.modeloId, (c) => (a.corId === undefined || c.corId === a.corId) && (a.tamanho === undefined || c.tamanho === a.tamanho),
        (c) => ({ ...c, custo: valor(a.custo, 4) }));
    case "mudarNcm": {
      const ncm = ncmValido(a.ncm);
      if (a.ncm && !ncm) return e; // incompleto: a tela segura o texto até ter 8 números
      return nasCelulas(a.modeloId, naLista(a.tamanhos), (c) => ({ ...c, ncm, cest: a.cest === undefined ? (ncm === c.ncm ? c.cest : null) : a.cest || null, ncmOrigem: "manual" }), true);
    }
    case "mudarBarras":
      return nasCelulas(a.modeloId, (c) => c.corId === a.corId && c.tamanho === a.tamanho, (c) => ({ ...c, barras: String(a.barras || "").trim() || null }));
    case "mudarLote":
      return nasCelulas(a.modeloId, (c) => c.corId === a.corId && c.tamanho === a.tamanho, (c) => ({ ...c, lote: a.lote && (a.lote.lote || a.lote.validade) ? a.lote : null }));
    case "mudarPrecoDosTamanhos": return nasCelulas(a.modeloId, naLista(a.tamanhos), (c) => ({ ...c, preco: preco(a.preco) }));
    case "mudarMinimoDosTamanhos": return nasCelulas(a.modeloId, naLista(a.tamanhos), (c) => ({ ...c, minimo: valor(a.minimo, 3) }));

    case "aplicarMargem": {
      if (!(Number(a.margem) > 0)) return e;
      let mudou = false;
      const modelos = e.modelos.map((m) => {
        if (m.foraDaEntrada || m.produtoId || m.tipo === "soltos" || m.preco) return m;
        const p = preco(maiorCusto(m) * (1 + a.margem / 100));
        if (!p) return m;
        mudou = true;
        return { ...m, preco: p };
      });
      return mudou ? { ...e, modelos } : e;
    }
    case "minimoParaTodos": {
      const v = valor(a.minimo, 3);
      if (e.modelos.every((m) => m.foraDaEntrada || m.minimo === v)) return e;
      return { ...e, modelos: e.modelos.map((m) => (m.foraDaEntrada || m.minimo === v ? m : { ...m, minimo: v })) };
    }

    case "mudarCor": return no(a.modeloId, (m) => naGradeDele(m, (x) => mudarCor(x, a.corId, a.nome, a.hex)));
    case "mudarTamanho": return no(a.modeloId, (m) => naGradeDele(m, (x) => mudarTamanho(x, a.tamanho, a.para)));
    case "acrescentarCor": return no(a.modeloId, (m) => naGradeDele(m, (x) => acrescentarCor(x, a.nome, a.hex)));
    case "acrescentarTamanho": return no(a.modeloId, (m) => naGradeDele(m, (x) => acrescentarTamanho(x, a.tamanho)));

    case "deixarDeFora": return no(a.modeloId, (m) => (m.foraDaEntrada ? m : { ...m, foraDaEntrada: true }));
    case "trazerDeVolta": return no(a.modeloId, (m) => (m.foraDaEntrada ? { ...m, foraDaEntrada: false } : m));
    case "naoAgrupar": return no(a.modeloId, (m) => (m.tipo !== "novo" || m.naoAgrupado ? m : { ...m, naoAgrupado: true }));
    case "agruparDeNovo": return no(a.modeloId, (m) => (m.naoAgrupado ? { ...m, naoAgrupado: false } : m));
    case "naoAgruparNada": return e.semAgrupar ? e : { ...e, semAgrupar: true };
    case "agruparTudo": return e.semAgrupar ? { ...e, semAgrupar: false } : e;

    case "responder": {
      const feito = no(a.modeloId, (m) => responderPergunta(m, a.perguntaId, a.resposta));
      if (feito === e || a.resposta === null || a.perguntaId !== "estampa") return feito;
      // O jeito é do fornecedor: vale também nos modelos ainda sem resposta. O já respondido fica como está.
      return { ...feito, modelos: feito.modelos.map((m) => estampaSemResposta(m, a.resposta)) };
    }
    case "separar": return no(a.modeloId, (m) => separar(m, a.tamanhos, a.cores, e.modelos));
    case "juntarDeVolta": {
      const m = e.modelos.find((x) => x.id === a.modeloId);
      if (!m || !m.separado) return e;
      const filho = e.modelos.find((x) => x.id === m.separado!.filhoId);
      const limpo = { ...m, separado: null };
      if (!filho) return { ...e, modelos: e.modelos.map((x) => (x === m ? limpo : x)) };
      const junto = juntarModelos(limpo, filho);
      if (!junto) return e;
      return { ...e, modelos: e.modelos.filter((x) => x !== filho).map((x) => (x === m ? { ...junto, juntado: m.juntado, partes: m.partes } : x)) };
    }
    case "juntar": {
      const m = e.modelos.find((x) => x.id === a.modeloId), o = e.modelos.find((x) => x.id === a.comModeloId);
      if (!m || !o || m === o) return e;
      const junto = juntarModelos(m, o);
      if (!junto) return e;
      return { ...e, modelos: e.modelos.filter((x) => x !== o).map((x) => (x === m ? { ...junto, juntado: { nome: o.nome }, partes: [m, o] } : x)) };
    }
    case "separarDeNovo": return no(a.modeloId, (m) => (m.juntado && m.partes ? m.partes : m));
    case "ligarAoProduto": return no(a.modeloId, (m) => ligarAoProduto(m, a.produtoId ? e.fonte.indice.porId.get(a.produtoId) as ProdutoComGrade | undefined : null));
    case "ajustarLeitura": return ajustarLeitura(e, a.modeloId, a.leitura);
    default: return e;
  }
}

/** Responde a pergunta da estampa se o modelo ainda não tem resposta. */
function estampaSemResposta(m: Modelo, resposta: string | null): Modelo {
  const p = resposta === null ? undefined : m.perguntas.find((x) => x.tipo === "estampa" && x.resposta === null);
  return p ? responderPergunta(m, p.id, resposta) : m;
}

const maiorCusto = (m: Modelo) => m.celulas.reduce((v, c) => Math.max(v, c.quantidade > 0 || m.celulas.length === 1 ? c.custo || 0 : 0), 0);

function naGradeDele(m: Modelo, f: (m: Modelo) => Modelo): Modelo {
  if (esperaVariante(m)) return m;
  const n = f(m);
  return n === m ? m : semVariantes(n);
}

// ── Cor e tamanho ────────────────────────────────────────────

function podeTerCelula(m: Modelo, corId: string | null, tamanho: string | null): boolean {
  if (m.tipo === "unico" || m.tipo === "soltos") return false;
  return (corId === null ? !m.cores.length : m.cores.some((c) => c.id === corId)) && (tamanho === null ? !m.tamanhos.length : m.tamanhos.includes(tamanho));
}

/** Célula sem linha da nota: custo do mesmo tamanho; sem ele, o do modelo. */
function celulaNova(m: Modelo, corId: string | null, tamanho: string | null): Celula {
  const irma = m.celulas.find((c) => c.tamanho === tamanho && c.custo !== null) || m.celulas.find((c) => c.custo !== null);
  const doTam = m.celulas.find((c) => c.tamanho === tamanho);
  return naGrade(m, {
    corId, tamanho, quantidade: 0, quantidadeDaNota: 0, custo: irma ? irma.custo : null, custoDaNota: irma ? irma.custo : null,
    barras: null, codigoFornecedor: null, ncm: null, cest: null, ncmOrigem: null,
    preco: doTam ? doTam.preco : null, minimo: doTam ? doTam.minimo : null, variantId: null, estoqueAtual: m.produtoId ? 0 : null,
    linhasDaNota: [], produtoId: null, descricao: null, totalDaNota: 0, lote: null,
  });
}

/** "Qual cor e tamanho chegou?" sem resposta: primeiro responde, depois muda a grade. */
const esperaVariante = (m: Modelo) => m.perguntas.some((p) => p.tipo === "variante" && p.resposta === null);
/** Mudou a cor ou o tamanho à mão: vale a edição, e a pergunta respondida sai. */
const semVariantes = (m: Modelo): Modelo => (m.perguntas.some((p) => p.tipo === "variante") ? { ...m, perguntas: m.perguntas.filter((p) => p.tipo !== "variante") } : m);

const limpo = (s: string) => String(s || "").replace(/\s+/g, " ").trim().slice(0, 60);

function acrescentarTamanho(m: Modelo, tamanho: string): Modelo {
  const t = tamanhoNaLoja(m, limpo(tamanho));
  if (!t || m.tipo === "soltos" || m.tamanhos.length >= MAX_TAMANHOS || m.tamanhos.some((x) => chaveDoTamanho(x) === chaveDoTamanho(t))) return m;
  const base = m.tipo === "unico" ? comoGrade(m) : m;
  if (!base) return m;
  // Modelo que ainda não tinha tamanho: o que veio na nota passa a ser deste.
  if (!base.tamanhos.length) return arrumarModelo({ ...base, celulas: herdarNcm(base.celulas.map((c) => naGrade(base, { ...c, tamanho: t })), base.grade) });
  const cores = base.cores.length ? base.cores.map((c) => c.id) : [null];
  return arrumarModelo({ ...base, celulas: herdarNcm(base.celulas.concat(cores.map((c) => celulaNova(base, c, t))), base.grade) });
}

function acrescentarCor(m: Modelo, nome: string, hex?: string | null): Modelo {
  const daLoja = corNaLoja(m, limpo(nome));
  const n = daLoja ? daLoja.nome : limpo(nome);
  if (!n || m.tipo === "soltos" || m.cores.length >= MAX_CORES || m.cores.some((c) => chaveDoNome(c.nome) === chaveDoNome(n))) return m;
  const base = m.tipo === "unico" ? comoGrade(m) : m;
  if (!base) return m;
  const cor = { id: idDaCor(base, n), nome: n, hex: daLoja ? daLoja.hex : hex || hexDaCor(n) };
  const com = { ...base, cores: base.cores.concat(cor) };
  if (!base.cores.length) return arrumarModelo({ ...com, celulas: herdarNcm(base.celulas.map((c) => naGrade(com, { ...c, corId: cor.id })), base.grade) });
  const tams = base.tamanhos.length ? base.tamanhos : [null];
  return arrumarModelo({ ...com, celulas: herdarNcm(base.celulas.concat(tams.map((t) => celulaNova(com, cor.id, t))), base.grade) });
}

/** Linha sem cor e tamanho que ganhou um dos dois: vira modelo. Produto da loja sem grade não vira. */
function comoGrade(m: Modelo): Modelo | null {
  return m.produtoId ? null : { ...m, tipo: "novo" };
}

function idDaCor(m: Modelo, nome: string): string {
  const base = "c:" + chaveDoNome(nome).replace(/\s+/g, "-");
  let id = base, k = 2;
  while (m.cores.some((c) => c.id === id)) id = base + "." + k++;
  return id;
}

function mudarTamanho(m: Modelo, de: string, para: string): Modelo {
  // Só mudou o jeito de escrever: vale o que a lojista digitou. Um tamanho que
  // a loja já tem: as peças da nota passam para ele.
  const mesmo = chaveDoTamanho(para) === chaveDoTamanho(de);
  const t = mesmo ? limpo(para) : tamanhoNaLoja(m, limpo(para));
  const naLoja = !mesmo && (m.grade || []).some((v) => v.tamanho === t);
  if (!t || t === de || !m.tamanhos.includes(de)) return m;
  const outro = m.tamanhos.find((x) => x !== de && chaveDoTamanho(x) === chaveDoTamanho(t));
  if (m.tipo === "soltos") {
    // Cada célula é um produto da loja: o nome muda aqui, mas dois produtos não viram um.
    if (outro) return m;
    return arrumarModelo({ ...m, celulas: m.celulas.map((c) => (c.tamanho === de ? { ...c, tamanho: t } : c)) });
  }
  // "Mudar" numa resposta antiga não pode mais desfazer: a edição da lojista vale.
  const perguntas = m.perguntas.filter((p) => !(p.guardado && (p.guardado.de === de || p.guardado.para === de)));
  const base = { ...m, perguntas };
  const celulas = outro || naLoja ? trocarTamanho(base, m.celulas, de, outro || t) : m.celulas.map((c) => (c.tamanho === de ? (c.variantId ? { ...c, tamanho: t } : naGrade(base, { ...c, tamanho: t })) : c));
  return arrumarModelo({ ...base, celulas: herdarNcm(celulas, m.grade) });
}

function mudarCor(m: Modelo, corId: string, nome: string, hex?: string | null): Modelo {
  const cor = m.cores.find((c) => c.id === corId);
  if (!cor || !limpo(nome)) return m;
  const daLoja = m.celulas.some((c) => c.corId === corId && c.variantId);
  // Uma cor que a loja já tem (e não é esta): as peças da nota passam para ela.
  const achada = corNaLoja(m, nome);
  const ligadas = new Set(m.celulas.filter((c) => c.corId === corId && c.variantId).map((c) => (m.grade || []).find((v) => v.id === c.variantId)?.cor));
  const outraDaLoja = achada && !ligadas.has(achada.nome) ? achada : null;
  const n = outraDaLoja ? outraDaLoja.nome : limpo(nome);
  const outra = m.cores.find((c) => c !== cor && chaveDoNome(c.nome) === chaveDoNome(n));
  if (outra) {
    if (m.tipo === "soltos") return m;
    const perguntas = m.perguntas.filter((p) => !p.guardado?.antes?.some((c) => c.corId === corId || c.corId === outra.id));
    return arrumarModelo({ ...m, perguntas, celulas: herdarNcm(somarIguais(m.celulas.map((c) => (c.corId === corId ? naGrade(m, { ...desligar(m, c), corId: outra.id }) : c))), m.grade) });
  }
  if (n === cor.nome && (hex === undefined || (hex || null) === cor.hex)) return m;
  // Cor que já está na loja mantém a amostra: só o nome muda.
  const novoHex = outraDaLoja ? outraDaLoja.hex : hex !== undefined ? hex || null : daLoja ? cor.hex : hexDaCor(n);
  const cores = m.cores.map((c) => (c === cor ? { ...c, nome: n, hex: novoHex } : c));
  const com = { ...m, cores };
  return arrumarModelo({ ...com, celulas: herdarNcm(m.celulas.map((c) => (c.corId === corId ? naGrade(com, outraDaLoja ? desligar(m, c) : c) : c)), m.grade) });
}

function somarIguais(celulas: Celula[]): Celula[] {
  const por = new Map<string, Celula>();
  for (const c of celulas) {
    const k = (c.corId || "") + "|" + (c.tamanho || "");
    const ja = por.get(k);
    por.set(k, !ja ? c : ja.variantId || !c.variantId ? somarCelulas(ja, c) : somarCelulas(c, ja));
  }
  return Array.from(por.values());
}

// ── Separar e juntar ─────────────────────────────────────────

function separar(m: Modelo, tamanhos: string[] | undefined, cores: string[] | undefined, todos: Modelo[]): Modelo | Modelo[] {
  if (m.tipo === "unico" || m.tipo === "soltos") return m;
  const vaiTam = new Set(tamanhos || []), vaiCor = new Set(cores || []);
  if (!!vaiTam.size === !!vaiCor.size) return m;
  const sai = (c: Celula) => (vaiTam.size ? c.tamanho !== null && vaiTam.has(c.tamanho) : c.corId !== null && vaiCor.has(c.corId));
  const fora = m.celulas.filter(sai), fica = m.celulas.filter((c) => !sai(c));
  if (!fora.length || !fica.length) return m;
  const valores = vaiTam.size ? ordenarGrade(m.tamanhos.filter((t) => vaiTam.has(t))) : m.cores.filter((c) => vaiCor.has(c.id)).map((c) => c.nome);
  let id = m.id + "~", k = 2;
  while (todos.some((x) => x.id === id)) id = m.id + "~" + k++;
  const nome = m.nome + " " + (valores.length < 2 ? valores.join("") : valores.slice(0, -1).join(", ") + " e " + valores[valores.length - 1]);
  const semLoja = (c: Celula): Celula => ({ ...desligar(m, c), estoqueAtual: null });
  const filho = arrumarModelo(modeloVazio(id, nome, {
    categoria: m.categoria, preco: m.produtoId ? null : m.preco, minimo: m.minimo, cores: m.cores, celulas: fora.map(semLoja), leitura: m.leitura,
    perguntas: perguntasQueValem(m.perguntas, fora), chaveDoNome: undefined,
  }));
  const pai = arrumarModelo({ ...m, celulas: fica, perguntas: perguntasQueValem(m.perguntas, fica), separado: { valores, filhoId: id } });
  return [pai, filho];
}

/** A pergunta acompanha as células de que ela fala. */
function perguntasQueValem(ps: Pergunta[], cs: Celula[]): Pergunta[] {
  return ps.filter((p) => {
    const g = p.guardado;
    if (!g) return true;
    if (p.tipo === "estampa") return cs.some((c) => c.corId !== null && !!g.cores?.[c.corId]);
    if (p.tipo === "tamanho" || p.tipo === "tamanho_nota") {
      if (g.antes) return cs.some((c) => (g.depois || []).includes((c.corId || "") + "|" + (c.tamanho || "")));
      return cs.some((c) => c.tamanho === g.de);
    }
    return true;
  });
}

/** Dá para juntar `o` em `m`? A tela usa para montar a lista de "Juntar com outro modelo". */
export function podeJuntar(m: Modelo, o: Modelo): boolean {
  return m !== o && !!juntarModelos(m, o);
}

/** A linha única volta a ter a cor e o tamanho que a Aura leu nela. */
function comLeitura(m: Modelo): Modelo {
  if (m.tipo !== "unico" || m.produtoId || m.celulas.length !== 1) return m;
  const de = (papel: Papel) => m.leitura.filter((p) => p.papel === papel).map((p) => p.texto).join(" ");
  const cor = nomeDaCorLida(separarPalavras(de("cor"))), tam = de("tamanho");
  if (!cor && !tam) return m;
  const cores = cor ? [{ id: "c:" + chaveDoNome(cor).replace(/\s+/g, "-"), nome: cor, hex: hexDaCor(cor) }] : [];
  const tamanho = tam ? tamanhoPossivel(maiuscula(tam).replace(/\s+(MES|ANO)/, "$1"))?.texto || tam : null;
  return {
    ...m, tipo: "novo", cores, tamanhos: tamanho ? [tamanho] : [], celulas: [{ ...m.celulas[0], corId: cores.length ? cores[0].id : null, tamanho }],
    nome: m.nome === m.nomeOriginal && de("nome") ? emFrase(de("nome")) : m.nome,
  };
}

/**
 * `o` entra em `m`. null = não dá: dois produtos da loja, limite de cores ou
 * tamanhos, ou um tem cor (ou tamanho) e o outro não.
 */
function juntarModelos(m0: Modelo, o0: Modelo): Modelo | null {
  if (m0.tipo === "soltos" || o0.tipo === "soltos" || o0.produtoId) return null;
  if (m0.tipo === "unico" && m0.produtoId) return null;
  if (esperaVariante(m0)) return null;
  const m = semVariantes(comLeitura(m0)), o = comLeitura(o0);
  if (!m.cores.length && !m.tamanhos.length && !o.cores.length && !o.tamanhos.length) return null;
  if (!!m.cores.length !== !!o.cores.length || !!m.tamanhos.length !== !!o.tamanhos.length) return null;
  const cores = [...m.cores];
  const de = new Map<string, string>();
  for (const c of o.cores) {
    const igual = cores.find((x) => chaveDoNome(x.nome) === chaveDoNome(c.nome));
    if (igual) { de.set(c.id, igual.id); continue; }
    const id = cores.some((x) => x.id === c.id) ? idDaCor({ ...m, cores }, c.nome + " 2") : c.id;
    de.set(c.id, id);
    cores.push(id === c.id ? c : { ...c, id });
  }
  const tams = [...m.tamanhos];
  const tamDe = (t: string | null) => {
    if (t === null) return null;
    const igual = tams.find((x) => chaveDoTamanho(x) === chaveDoTamanho(t));
    if (igual) return igual;
    tams.push(t);
    return t;
  };
  const base: Modelo = { ...m, tipo: m.tipo === "unico" ? "novo" : m.tipo, cores };
  const chegam = o.celulas.map((c) => {
    const nova: Celula = { ...c, corId: c.corId ? de.get(c.corId)! : null, tamanho: tamDe(c.tamanho) };
    return m.tipo === "grade" ? naGrade(base, { ...nova, estoqueAtual: 0 }) : nova;
  });
  if (cores.length > MAX_CORES || tams.length > MAX_TAMANHOS) return null;
  const celulas = somarIguais(m.celulas.concat(chegam));
  const ids = new Set(m.perguntas.map((p) => p.id));
  const perguntas = m.perguntas.concat(o.perguntas.filter((p) => !ids.has(p.id) && Array.from(de).every(([x, y]) => x === y)));
  return arrumarModelo({ ...base, celulas: herdarNcm(celulas, m.grade), perguntas, preco: m.preco ?? o.preco, minimo: m.minimo ?? o.minimo });
}

// ── Produto da loja ──────────────────────────────────────────

const comCorETamanho = (p: ProdutoComGrade) => !!p.has_variants || !!(p.grade && p.grade.length);

/** Dá para ligar este modelo a este produto da loja? A tela usa ao mostrar a busca. */
export function podeLigar(m: Modelo, p: ProdutoComGrade): boolean {
  if (p.id === m.produtoId) return false;
  const uma = m.celulas.length === 1 && !m.cores.length && !m.tamanhos.length;
  // Produto sem cor e tamanho só recebe linha sem cor e tamanho.
  if (!comCorETamanho(p)) return uma;
  if (uma || !p.grade || !p.grade.length) return true;
  // Ou os dois têm cor, ou nenhum; o mesmo com o tamanho.
  return !!m.cores.length === p.grade.some((v) => v.cor) && !!m.tamanhos.length === p.grade.some((v) => v.tamanho);
}

function ligarAoProduto(m: Modelo, p: ProdutoComGrade | null | undefined, jaEste = false): Modelo {
  if (p === undefined) return m; // produto que não está na lista
  if (p === null) {
    if (!m.produtoId && m.tipo !== "soltos") return m;
    const celulas = m.celulas.map((c): Celula => ({
      ...desligar(m, c), estoqueAtual: null, produtoId: null, preco: null, minimo: null, ...(c.produtoId || m.tipo === "unico" ? { barras: null } : {}),
    }));
    return arrumarModelo({
      ...m, tipo: m.tipo === "unico" || (!m.cores.length && !m.tamanhos.length) ? "unico" : "novo", produtoId: null, original: null, achadoPor: null, grade: null,
      preco: null, minimo: null, celulas, perguntas: m.perguntas.filter((x) => x.tipo === "estampa" || x.tipo === "tamanho_nota"),
      nome: m.tipo === "unico" && m.celulas[0]?.descricao ? m.celulas[0].descricao! : m.nome,
    });
  }
  if (!jaEste && !podeLigar(m, p)) return m;
  const semVariante = m.celulas.map((c): Celula => ({
    ...desligar(m, c), estoqueAtual: 0, produtoId: null, preco: null, minimo: null, ...(c.produtoId ? { barras: null } : {}),
  }));
  if (!comCorETamanho(p)) {
    return { ...m, ...doProduto(p), nome: p.name, tipo: "unico", grade: null, achadoPor: null, celulas: [{ ...semVariante[0], estoqueAtual: Number(p.stock) || 0, barras: p.barcode || semVariante[0].barras }], perguntas: [] };
  }
  const grade = p.grade || null;
  // As cores e os tamanhos passam a ter o nome que a loja usa.
  const cores: Modelo["cores"] = [];
  const de = new Map<string, string>();
  for (const c of m.cores) {
    const l = corNaLoja({ grade }, c.nome);
    const igual = cores.find((x) => chaveDoNome(x.nome) === chaveDoNome(l ? l.nome : c.nome));
    if (igual) { de.set(c.id, igual.id); continue; }
    de.set(c.id, c.id);
    cores.push(l ? { ...c, ...l } : c);
  }
  const base: Modelo = {
    ...m, ...doProduto(p), nome: p.name, tipo: "grade", grade, achadoPor: null, naoAgrupado: false, celulas: [], cores,
    perguntas: m.perguntas.filter((x) => x.tipo === "estampa"),
  };
  // A linha não diz a cor nem o tamanho: pergunta qual chegou.
  if (grade && grade.length && !m.cores.length && !m.tamanhos.length && semVariante.length === 1) {
    return { ...base, tamanhos: [], tamanhosNovos: [], celulas: [{ ...semVariante[0], estoqueAtual: null }], perguntas: [perguntaDaVariante(grade, semVariante[0].descricao)] };
  }
  const celulas: Celula[] = [];
  const nossas = somarIguais(semVariante.map((c) => ({ ...c, corId: c.corId ? de.get(c.corId)! : null, tamanho: c.tamanho ? tamanhoNaLoja(base, c.tamanho) : null })));
  for (const c of nossas) celulas.push(naGrade({ ...base, celulas }, c));
  return arrumarModelo({ ...base, celulas: herdarNcm(celulas, grade) });
}

/**
 * As grades que faltavam (produtosSemGradeLida), depois que a lojista já mexeu:
 * liga as células sem refazer o agrupamento. Não cria passo no histórico.
 */
export function receberGrades(c: ConferenciaPorModelo, grades: Record<string, VarianteDaLoja[]>): ConferenciaPorModelo {
  const faltam = (m: Modelo) => m.tipo === "grade" && !m.grade && !!m.produtoId && !!grades[m.produtoId];
  if (!c.modelos.some(faltam)) return c;
  const indice = indexarProdutos(comAsGrades(Array.from(c.fonte.indice.porId.values()) as ProdutoComGrade[], grades));
  const modelos = c.modelos.map((m) => {
    const p = faltam(m) ? indice.porId.get(m.produtoId!) as ProdutoComGrade | undefined : undefined;
    if (!p) return m;
    const l = ligarAoProduto(m, p, true);
    return { ...l, nome: m.nome, preco: m.preco, minimo: m.minimo, categoria: m.categoria, achadoPor: m.achadoPor };
  });
  return montarConferencia(modelos, { ...c.fonte, indice }, c.semAgrupar, c.historico);
}

// ── Ajustar a leitura ────────────────────────────────────────

/**
 * A regra nova vale para a nota inteira: relê tudo e troca só os modelos que
 * mudaram. Os outros ficam com o que a lojista já tinha mexido; nos que
 * mudaram, o preço, o mínimo e "fica de fora" vão junto.
 */
function ajustarLeitura(e: Estado, modeloId: string, leitura: Modelo["leitura"]): Estado {
  const m = e.modelos.find((x) => x.id === modeloId);
  if (!m) return e;
  const regras = regrasDoAjuste(m.leitura, leitura, e.fonte.regras);
  if (regras === e.fonte.regras) return e;
  const fonte = { ...e.fonte, regras };
  const semPalavra = montarModelos(e.fonte), novos = montarModelos(fonte);

  // Linhas cuja leitura mudou: a célula, o nome ou a companhia delas é outra.
  const retrato = (ms: Modelo[]) => {
    const r = new Map<number, string>();
    for (const x of ms) {
      const linhas = x.celulas.flatMap((c) => c.linhasDaNota).sort((p, q) => p - q).join(",");
      for (const c of x.celulas) {
        const cor = x.cores.find((k) => k.id === c.corId);
        for (const n of c.linhasDaNota) r.set(n, [x.tipo, x.nome, linhas, cor ? cor.nome : "", c.tamanho].join("|"));
      }
    }
    return r;
  };
  const era = retrato(semPalavra), ficou = retrato(novos);
  const mexidas = new Set<number>(m.celulas.flatMap((c) => c.linhasDaNota));
  for (const [n, v] of ficou) if (era.get(n) !== v) mexidas.add(n);

  // Fecha o conjunto: modelo novo ou antigo que toca numa linha mexida entra inteiro.
  const linhasDe = (x: Modelo) => x.celulas.flatMap((c) => c.linhasDaNota);
  for (let cresceu = true; cresceu;) {
    cresceu = false;
    for (const x of [...e.modelos, ...novos]) {
      const ls = linhasDe(x);
      if (ls.some((n) => mexidas.has(n)) && ls.some((n) => !mexidas.has(n))) { ls.forEach((n) => mexidas.add(n)); cresceu = true; }
    }
  }
  const ficam = e.modelos.filter((x) => { const ls = linhasDe(x); return !ls.some((n) => mexidas.has(n)); });
  const saem = e.modelos.filter((x) => !ficam.includes(x));
  const ids = new Set(ficam.map((x) => x.id));
  const entram = novos.filter((x) => linhasDe(x).some((n) => mexidas.has(n))).map((x) => {
    const ls = new Set(linhasDe(x));
    let dono: Modelo | null = null, melhor = 0;
    for (const s of saem) {
      const q = linhasDe(s).filter((n) => ls.has(n)).length;
      if (q > melhor) { dono = s; melhor = q; }
    }
    let id = x.id, k = 2;
    while (ids.has(id)) id = x.id + "." + k++;
    ids.add(id);
    const dita = dono?.perguntas.find((p) => p.tipo === "estampa")?.resposta ?? respostaDaEstampa(e.modelos);
    const y = estampaSemResposta(x, dita);
    if (!dono) return { ...y, id };
    return {
      ...y, id, foraDaEntrada: dono.foraDaEntrada, naoAgrupado: x.tipo === "novo" && dono.naoAgrupado, categoria: x.categoria || dono.categoria,
      preco: x.produtoId ? x.preco : dono.produtoId ? null : dono.preco, minimo: x.minimo ?? (dono.produtoId ? null : dono.minimo),
    };
  });
  const primeira = (x: Modelo) => { const ls = linhasDe(x); return ls.length ? Math.min(...ls) : Infinity; };
  const modelos = ficam.concat(entram).map((x, i) => ({ x, i, n: primeira(x) })).sort((p, q) => p.n - q.n || p.i - q.i).map((y) => y.x);
  return { ...e, fonte, modelos };
}
