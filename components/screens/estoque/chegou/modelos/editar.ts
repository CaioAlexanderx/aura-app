// ============================================================
// AURA. — Nota com cores e tamanhos: tudo que a lojista muda (28/12/2026)
//
// "Deixa 100% editável pelo lojista" (Caio, 28/12). Toda ação cria um passo no
// histórico, e "Desfazer" volta um passo. Mudanças seguidas no mesmo campo
// contam como um passo só. Os passos dividem os pedaços que não mudaram, então
// guardar 60 deles não pesa.
// ============================================================
import { chaveDoNome } from "@/utils/paletaDeCores";
import { limparCodigoInterno } from "@/utils/codigoInterno";
import type {
  AcaoDoModelo, Celula, ConferenciaPorModelo, FonteDaConferencia, Modelo, Papel, Pergunta, ProdutoComGrade, VarianteDaLoja,
} from "./tipos";
import { indexarProdutos } from "../chegouRegras";
import { regrasDoAjuste, separarPalavras } from "./lerLinha";
import { emFrase, nomeDaCorLida } from "./palavras";
import {
  MAX_CORES, MAX_TAMANHOS, arrumarModelo, comAsGrades, desligar, doProduto, perguntaDaVariante, perguntaDosDois, perguntasDeTamanho, herdarNcm, hexDaCor, modeloVazio, montarModelos, naGrade, ncmValido, responderPergunta, respostaDaEstampa, somarIguais,
  corNaLoja, tamanhoNaLoja, trocarTamanho,
} from "./agrupar";
import { chaveDoTamanho, maiuscula, ordenarGrade, tamanhoPossivel } from "./tamanhos";
import { OPCAO_NOVA, precoDigitado, recebeMarkup } from "./tipos";
import { distribuir, perguntaQualChegou, responderQualChegou, revisar, semPerguntaQualChegou, soltarLinha } from "./qualChegou";
import { esperaResposta, linhasDoModelo, montarConferencia } from "./resumir";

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
  const depois = seguirOMarkup(aplicar(antes, acao));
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
    case "mudarCodigoInterno":
      return [a.tipo, a.modeloId, String(a.corId), String(a.tamanho)].join("|");
    case "mudarQuantidade": case "mudarBarras": case "mudarLote": case "mudarCusto":
      return [a.tipo, a.modeloId, String(a.corId), String(a.tamanho)].join("|");
    case "mudarNcm": case "mudarPrecoDosTamanhos": case "mudarMinimoDosTamanhos":
      return [a.tipo, a.modeloId, (a.tamanhos || ["*"]).join(",")].join("|");
    case "minimoParaTodos":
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
  const nasCelulas = (id: string, quais: (c: Celula) => boolean, f: (c: Celula) => Celula, ncm = false, naLinha?: Partial<Celula>) => no(id, (m) => {
    let mudou = false;
    const celulas = m.celulas.map((c) => {
      if (!quais(c)) return c;
      const n = f(c);
      if (n === c || (Object.keys(n) as Array<keyof Celula>).every((k) => n[k] === c[k])) return c;
      mudou = true;
      return n;
    });
    if (!mudou) return m;
    // "Chegou mais de um" com o custo de todos: a linha que se reparte muda junto.
    if (naLinha && m.distribuicao) return revisar({ ...m, celulas, distribuicao: { ...m.distribuicao, linha: { ...m.distribuicao.linha, ...naLinha } } });
    return { ...m, celulas: ncm ? herdarNcm(celulas, m.grade) : celulas };
  });
  const naLista = (ts: Array<string | null> | undefined) => (c: Celula) => !ts || ts.includes(c.tamanho);

  switch (a.tipo) {
    case "mudarNome": return no(a.modeloId, (m) => (a.nome === m.nome ? m : { ...m, nome: a.nome }));
    case "mudarCategoria": return no(a.modeloId, (m) => ((a.categoria || null) === m.categoria ? m : { ...m, categoria: a.categoria || null }));
    // Preço digitado (ou apagado) deixa de seguir o markup.
    case "mudarPreco": return no(a.modeloId, (m) => (preco(a.preco) === m.preco ? m : { ...m, preco: preco(a.preco), markup: null }));
    case "mudarMinimo": return no(a.modeloId, (m) => (valor(a.minimo, 3) === m.minimo ? m : { ...m, minimo: valor(a.minimo, 3) }));

    case "mudarQuantidade": {
      const q = valor(a.quantidade, 3) || 0;
      return no(a.modeloId, (m) => {
        const c = m.celulas.find((x) => x.corId === a.corId && x.tamanho === a.tamanho);
        if (m.distribuicao) return c || podeTerCelula(m, a.corId, a.tamanho) ? distribuir(m, c || { ...celulaNova(m, a.corId, a.tamanho), preco: null, minimo: null }, q) : m;
        if (c && perguntaQualChegou(m)) return c.quantidade === q ? m : revisar({ ...m, celulas: m.celulas.map((x) => (x === c ? { ...x, quantidade: q } : x)) });
        if (c) return c.quantidade === q ? m : { ...m, celulas: m.celulas.map((x) => (x === c ? { ...x, quantidade: q } : x)) };
        if (!q || !podeTerCelula(m, a.corId, a.tamanho)) return m;
        return arrumarModelo({ ...m, celulas: herdarNcm(m.celulas.concat({ ...celulaNova(m, a.corId, a.tamanho), quantidade: q }), m.grade) });
      });
    }
    case "mudarCusto":
      return nasCelulas(a.modeloId, (c) => (a.corId === undefined || c.corId === a.corId) && (a.tamanho === undefined || c.tamanho === a.tamanho),
        (c) => ({ ...c, custo: valor(a.custo, 4) }), false, a.corId === undefined && a.tamanho === undefined ? { custo: valor(a.custo, 4) } : undefined);
    case "mudarNcm": {
      const ncm = ncmValido(a.ncm);
      if (a.ncm && !ncm) return e; // incompleto: a tela segura o texto até ter 8 números
      return nasCelulas(a.modeloId, naLista(a.tamanhos), (c) => ({ ...c, ncm, cest: a.cest === undefined ? (ncm === c.ncm ? c.cest : null) : a.cest || null, ncmOrigem: "manual" }), true);
    }
    case "mudarCodigoInterno": {
      // 30/12/2026: sem corId e tamanho é o do produto novo; com eles, o da
      // célula que vira produto sozinha ("Não agrupar").
      const codigo = limparCodigoInterno(a.codigo);
      if (a.corId === undefined && a.tamanho === undefined) {
        return no(a.modeloId, (m) => ((m.codigoInterno ?? null) === codigo ? m : { ...m, codigoInterno: codigo }));
      }
      return nasCelulas(a.modeloId, (c) => c.corId === (a.corId ?? null) && c.tamanho === (a.tamanho ?? null), (c) => ((c.codigoInterno ?? null) === codigo ? c : { ...c, codigoInterno: codigo }));
    }
    case "mudarBarras":
      return nasCelulas(a.modeloId, (c) => c.corId === a.corId && c.tamanho === a.tamanho, (c) => ({ ...c, barras: String(a.barras || "").trim() || null }));
    case "mudarLote":
      return nasCelulas(a.modeloId, (c) => c.corId === a.corId && c.tamanho === a.tamanho, (c) => ({ ...c, lote: a.lote && (a.lote.lote || a.lote.validade) ? a.lote : null }));
    case "mudarPrecoDosTamanhos": return nasCelulas(a.modeloId, naLista(a.tamanhos), (c) => ({ ...c, preco: preco(a.preco) }));
    case "mudarMinimoDosTamanhos": return nasCelulas(a.modeloId, naLista(a.tamanhos), (c) => ({ ...c, minimo: valor(a.minimo, 3) }));

    case "aplicarMargem": {
      // 30/12/2026: refaz também o que veio de um markup antes; o digitado fica.
      const pct = Number(a.margem);
      if (!(pct > 0)) return e;
      let mudou = false;
      const modelos = e.modelos.map((m) => {
        if (!recebeMarkup(m) || precoDigitado(m)) return m;
        const p = preco(maiorCusto(m) * (1 + pct / 100));
        if (!p || (p === m.preco && m.markup === pct)) return m;
        mudou = true;
        return { ...m, preco: p, markup: pct };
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
    case "acrescentarCor": return no(a.modeloId, (m) => naGradeDele(m, (x) => novaCor(x, a.nome, a.hex), "cor"));
    case "acrescentarTamanho": return no(a.modeloId, (m) => naGradeDele(m, (x) => novoTamanho(x, a.tamanho), "tamanho"));

    case "responderNova": return no(a.modeloId, (m) => {
      if (!perguntaQualChegou(m)) return m;
      let x = responderQualChegou(m, OPCAO_NOVA);
      if (a.cor) x = naGradeDele(x, (y) => novaCor(y, a.cor!, a.hex), "cor");
      if (a.tamanho) x = naGradeDele(x, (y) => novoTamanho(y, a.tamanho!), "tamanho");
      return x;
    });

    case "deixarDeFora": return no(a.modeloId, (m) => (m.foraDaEntrada ? m : { ...m, foraDaEntrada: true }));
    case "trazerDeVolta": return no(a.modeloId, (m) => (m.foraDaEntrada ? { ...m, foraDaEntrada: false } : m));
    case "naoAgrupar": return no(a.modeloId, (m) => (m.tipo !== "novo" || m.naoAgrupado ? m : { ...m, naoAgrupado: true }));
    case "agruparDeNovo": return no(a.modeloId, (m) => (m.naoAgrupado ? { ...m, naoAgrupado: false } : m));
    case "naoAgruparNada": return e.semAgrupar ? e : { ...e, semAgrupar: true };
    case "agruparTudo": return e.semAgrupar ? { ...e, semAgrupar: false } : e;

    case "responder": {
      const feito = no(a.modeloId, (m) => (perguntaQualChegou(m)?.id === a.perguntaId ? responderQualChegou(m, a.resposta) : responderPergunta(m, a.perguntaId, a.resposta)));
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
      const modelos = e.modelos.filter((x) => x !== filho).map((x) => (x === m ? { ...junto, partes: m.partes } : x));
      return { ...e, modelos: modelos.map((x) => (x.id === m.id ? { ...x, juntado: podeSepararDeNovo(x, modelos) ? { nome: x.partes![1].nome } : null } : x)) };
    }
    case "juntar": {
      const m = e.modelos.find((x) => x.id === a.modeloId), o = e.modelos.find((x) => x.id === a.comModeloId);
      if (!m || !o || m === o) return e;
      const junto = juntarModelos(m, o);
      if (!junto) return e;
      return { ...e, modelos: e.modelos.filter((x) => x !== o).map((x) => (x === m ? { ...junto, juntado: { nome: o.nome }, partes: [m, o] } : x)) };
    }
    case "separarDeNovo": return no(a.modeloId, (m) => (m.juntado && podeSepararDeNovo(m, e.modelos) ? m.partes! : m));
    case "ligarAoProduto": return no(a.modeloId, (m) => ligarAoProduto(m, a.produtoId ? e.fonte.indice.porId.get(a.produtoId) as ProdutoComGrade | undefined : null));
    case "ajustarLeitura": return ajustarLeitura(e, a.modeloId, a.leitura);
    case "darCorETamanho": return no(a.modeloId, (m) => darCorETamanho(m, a.cor, a.tamanho));
    default: return e;
  }
}

/** Responde a pergunta da estampa se o modelo ainda não tem resposta. */
function estampaSemResposta(m: Modelo, resposta: string | null): Modelo {
  const p = resposta === null ? undefined : m.perguntas.find((x) => x.tipo === "estampa" && x.resposta === null);
  return p ? responderPergunta(m, p.id, resposta) : m;
}

const maiorCusto = (m: Modelo) => m.celulas.reduce((v, c) => Math.max(v, c.quantidade > 0 || m.celulas.length === 1 ? c.custo || 0 : 0), 0);

/**
 * O preço que veio do markup acompanha o custo: corrigir o custo (ou a
 * quantidade, que muda qual é o maior) refaz o preço com o mesmo markup.
 * Devolve o mesmo estado quando nada muda.
 */
function seguirOMarkup(e: Estado): Estado {
  let mudou = false;
  const modelos = e.modelos.map((m) => {
    const pct = m.markup ?? null;
    if (pct === null || !m.preco || !recebeMarkup(m)) return m;
    const p = preco(maiorCusto(m) * (1 + pct / 100));
    if (!p || p === m.preco) return m;
    mudou = true;
    return { ...m, preco: p };
  });
  return mudou ? { ...e, modelos } : e;
}

/**
 * Mudar cor e tamanho num modelo com "Qual chegou?". Sem resposta, primeiro ela.
 * Em "Outra cor ou tamanho" e "Chegou mais de um", a pergunta acompanha a grade.
 */
function naGradeDele(m: Modelo, f: (m: Modelo) => Modelo, eixo?: "cor" | "tamanho"): Modelo {
  const p = perguntaQualChegou(m);
  if (!p) return f(m);
  // O produto da loja não tem cor (ou tamanho): não dá para criar uma.
  if (p.resposta === null || (eixo && p.eixos && !p.eixos[eixo])) return m;
  const n = f(m);
  if (n === m) return m;
  return m.distribuicao || n.celulas.length === 1 ? revisar(n) : semPerguntaQualChegou(n);
}

/** Na linha que ainda procura o lugar dela, a cor escolhida troca a anterior em vez de abrir outra. */
const procurando = (m: Modelo) => { const p = perguntaQualChegou(m); return !!p && p.resposta === OPCAO_NOVA; };
const novaCor = (m: Modelo, nome: string, hex?: string | null) => (procurando(m) && m.cores.length === 1 ? mudarCor(m, m.cores[0].id, nome, hex) : acrescentarCor(m, nome, hex));
const novoTamanho = (m: Modelo, t: string) => (procurando(m) && m.tamanhos.length === 1 ? mudarTamanho(m, m.tamanhos[0], t) : acrescentarTamanho(m, t));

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
  const perguntas = m.perguntas.flatMap((p) => perguntaComOutroNome(p, m.celulas, de, t, !outro && !naLoja));
  const base = { ...m, perguntas };
  const celulas = outro || naLoja ? trocarTamanho(base, m.celulas, de, outro || t) : m.celulas.map((c) => (c.tamanho === de ? (c.variantId ? { ...c, tamanho: t } : naGrade(base, { ...c, tamanho: t })) : c));
  return arrumarModelo({ ...base, celulas: herdarNcm(celulas, m.grade) });
}

/**
 * O tamanho da pergunta mudou de nome. Já respondida com "é o mesmo", ela segue
 * valendo com o nome novo e ainda dá para mudar a resposta; senão, a edição da
 * lojista já resolveu a dúvida.
 */
function perguntaComOutroNome(p: Pergunta, celulas: Celula[], de: string, t: string, soNome: boolean): Pergunta[] {
  const g = p.guardado;
  if (!g || !g.de || !g.para) return [p];
  const juntou = p.resposta === "mesmo" && !!g.antes && (g.depois || []).some((k) => k.endsWith("|" + de));
  if (!juntou) return g.de === de || g.para === de ? [] : [p];
  if (!soNome) return [];
  const volta = chaveDoTamanho(t) === chaveDoTamanho(g.de);
  if (volta && p.tipo !== "tamanho_nota") return [];
  const nome = (c: Celula) => (c.corId || "") + "|" + t;
  // De "2T" para "2" os dois trocam de papel: agora quem mudou de nome foi a cor que veio como 2T.
  const eram = volta ? celulas.filter((c) => c.tamanho === de && !g.depois!.includes((c.corId || "") + "|" + de)) : g.antes!;
  if (!eram.length) return [];
  const guardado = volta ? { ...g, de, para: t, antes: eram, depois: eram.map(nome) } : {
    ...g, para: t, antes: eram.map((c) => (c.tamanho === de ? { ...c, tamanho: t } : c)), depois: g.depois!.map((k) => k.slice(0, k.length - de.length) + t),
  };
  if (p.tipo !== "tamanho_nota") return [{ ...p, guardado }];
  const { opcoes, dito } = perguntaDosDois(volta ? de : g.de, t);
  return [{ ...p, opcoes, dito: { ...p.dito, mesmo: dito.mesmo }, guardado }];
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
  const ficam = m.celulas.filter((c) => c.corId !== corId);
  const outra = m.cores.find((c) => c !== cor && chaveDoNome(c.nome) === chaveDoNome(n));
  if (outra) {
    if (m.tipo === "soltos") return m;
    const perguntas = m.perguntas.filter((p) => !p.guardado?.antes?.some((c) => c.corId === corId || c.corId === outra.id));
    return arrumarModelo({ ...m, perguntas, celulas: herdarNcm(somarIguais(m.celulas.map((c) => (c.corId === corId ? naGrade({ ...m, celulas: ficam }, { ...desligar(m, c), corId: outra.id }) : c))), m.grade) });
  }
  if (n === cor.nome && (hex === undefined || (hex || null) === cor.hex)) return m;
  // Cor que já está na loja mantém a amostra: só o nome muda.
  const novoHex = outraDaLoja ? outraDaLoja.hex : hex !== undefined ? hex || null : daLoja ? cor.hex : hexDaCor(n);
  const cores = m.cores.map((c) => (c === cor ? { ...c, nome: n, hex: novoHex } : c));
  const com = { ...m, cores };
  return arrumarModelo({ ...com, celulas: herdarNcm(m.celulas.map((c) => (c.corId === corId ? naGrade({ ...com, celulas: ficam }, outraDaLoja ? desligar(m, c) : c) : c)), m.grade) });
}

// ── Separar e juntar ─────────────────────────────────────────

const idsDe = (ms: Modelo[]): string[] => ms.flatMap((m) => [m.id, ...idsDe(m.partes || [])]);

/**
 * As partes guardadas ainda são o que está no modelo? Se um tamanho saiu dele
 * (ou voltou para ele) depois de juntar, trazer as partes repetiria ou perderia peças.
 */
function podeSepararDeNovo(m: Modelo, todos: Modelo[]): boolean {
  if (!m.partes) return false;
  const nas = m.partes.flatMap(linhasDoModelo), outros = new Set(todos.filter((x) => x !== m).flatMap(linhasDoModelo));
  return Array.from(new Set(nas)).sort((a, b) => a - b).join() === linhasDoModelo(m).join() && !nas.some((n) => outros.has(n));
}

function separar(m0: Modelo, tamanhos: string[] | undefined, cores: string[] | undefined, todos: Modelo[]): Modelo | Modelo[] {
  if (m0.tipo === "unico" || m0.tipo === "soltos" || esperaResposta(m0)) return m0;
  const m = semPerguntaQualChegou(m0);
  const vaiTam = new Set(tamanhos || []), vaiCor = new Set(cores || []);
  if (!!vaiTam.size === !!vaiCor.size) return m0;
  const sai = (c: Celula) => (vaiTam.size ? c.tamanho !== null && vaiTam.has(c.tamanho) : c.corId !== null && vaiCor.has(c.corId));
  const fora = m.celulas.filter(sai), fica = m.celulas.filter((c) => !sai(c));
  if (!fora.length || !fica.length) return m0;
  const valores = vaiTam.size ? ordenarGrade(m.tamanhos.filter((t) => vaiTam.has(t))) : m.cores.filter((c) => vaiCor.has(c.id)).map((c) => c.nome);
  let id = m.id + "~", k = 2;
  const usados = new Set(idsDe(todos));
  while (usados.has(id)) id = m.id + "~" + k++;
  const nome = m.nome + " " + (valores.length < 2 ? valores.join("") : valores.slice(0, -1).join(", ") + " e " + valores[valores.length - 1]);
  const semLoja = (c: Celula): Celula => ({ ...desligar(m, c), estoqueAtual: null });
  const filho = arrumarModelo(modeloVazio(id, nome, {
    categoria: m.categoria, preco: m.produtoId ? null : m.preco, markup: m.produtoId ? null : m.markup ?? null, minimo: m.minimo, cores: m.cores, celulas: fora.map(semLoja), leitura: m.leitura,
    perguntas: perguntasQueValem(m.perguntas, fora), chaveDoNome: undefined,
  }));
  const pai = arrumarModelo({ ...m, celulas: fica, perguntas: perguntasQueValem(m.perguntas, fica), separado: { valores, filhoId: id }, juntado: null });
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

/** A cor e o tamanho que a Aura leu numa linha única (para começar o "Dar cor e tamanho"). */
export function corETamanhoLidos(m: Modelo): { cor: string; tamanho: string } {
  const de = (papel: Papel) => m.leitura.filter((p) => p.papel === papel).map((p) => p.texto).join(" ");
  return { cor: de("cor") ? nomeDaCorLida(separarPalavras(de("cor"))) : "", tamanho: de("tamanho") };
}

/** Tira do fim do nome as palavras da cor e do tamanho: "JAQUETA SARJA CINZA 42" → "Jaqueta sarja". */
function semCorETamanhoNoNome(nome: string, cor: string | null, tamanho: string | null): string {
  let ps = nome.replace(/\s+/g, " ").trim().split(" ");
  const tira = (texto: string | null) => {
    const alvo = chaveDoNome(texto).split(" ").filter(Boolean);
    if (!alvo.length || alvo.length >= ps.length) return;
    for (let i = ps.length - alvo.length; i >= 1; i--) {
      if (alvo.every((w, j) => chaveDoNome(ps[i + j]) === w)) { ps = ps.slice(0, i).concat(ps.slice(i + alvo.length)); return; }
    }
  };
  tira(tamanho);
  tira(cor);
  return emFrase(ps.join(" "));
}

/** "Dar cor e tamanho": a linha única vira um modelo de uma peça. */
function darCorETamanho(m: Modelo, cor0: string | null, tam0: string | null): Modelo {
  if (m.tipo !== "unico" || m.produtoId || m.celulas.length !== 1 || esperaResposta(m)) return m;
  const cor = (cor0 || "").replace(/\s+/g, " ").trim(), tam = (tam0 || "").replace(/\s+/g, " ").trim();
  if (!cor && !tam) return m;
  const emFraseCor = cor ? emFrase(cor) : "";
  const nomeDaCor = emFraseCor.charAt(0).toLocaleUpperCase("pt-BR") + emFraseCor.slice(1);
  const cores = nomeDaCor ? [{ id: "c:" + chaveDoNome(nomeDaCor).replace(/\s+/g, "-"), nome: nomeDaCor, hex: hexDaCor(nomeDaCor) }] : [];
  const tamanho = tam ? tamanhoPossivel(maiuscula(tam).replace(/\s+(MES|ANO)/, "$1"))?.texto || tam.toUpperCase() : null;
  const nome = m.nome === m.nomeOriginal ? semCorETamanhoNoNome(m.nome, cor, tam) || m.nome : m.nome;
  return arrumarModelo({
    ...m, tipo: "novo", nome, cores, tamanhos: tamanho ? [tamanho] : [],
    celulas: [{ ...m.celulas[0], corId: cores.length ? cores[0].id : null, tamanho }],
  });
}

/**
 * `o` entra em `m`. null = não dá: dois produtos da loja, limite de cores ou
 * tamanhos, ou um tem cor (ou tamanho) e o outro não.
 */
function juntarModelos(m0: Modelo, o0: Modelo): Modelo | null {
  if (m0.tipo === "soltos" || o0.tipo === "soltos" || o0.produtoId) return null;
  if (m0.tipo === "unico" && m0.produtoId) return null;
  if (esperaResposta(m0)) return null;
  const m = semPerguntaQualChegou(comLeitura(m0)), o = comLeitura(o0);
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
  return arrumarModelo({ ...base, celulas: herdarNcm(celulas, m.grade), perguntas, preco: m.preco ?? o.preco, markup: m.preco !== null ? m.markup ?? null : o.markup ?? null, minimo: m.minimo ?? o.minimo });
}

// ── Produto da loja ──────────────────────────────────────────

const comCorETamanho = (p: ProdutoComGrade) => !!p.has_variants || !!(p.grade && p.grade.length);

/** Dá para ligar este modelo a este produto da loja? A tela usa ao mostrar a busca. */
export function podeLigar(m: Modelo, p: ProdutoComGrade): boolean {
  if (p.id === m.produtoId) return false;
  const uma = !!m.distribuicao || (perguntaQualChegou(m) && esperaResposta(m)) || (m.celulas.length === 1 && !m.cores.length && !m.tamanhos.length);
  // Produto sem cor e tamanho só recebe linha sem cor e tamanho.
  if (!comCorETamanho(p)) return uma;
  if (uma || !p.grade || !p.grade.length) return true;
  // Ou os dois têm cor, ou nenhum; o mesmo com o tamanho.
  return !!m.cores.length === p.grade.some((v) => v.cor) && !!m.tamanhos.length === p.grade.some((v) => v.tamanho);
}

function ligarAoProduto(m: Modelo, p: ProdutoComGrade | null | undefined, jaEste = false): Modelo {
  if (p === undefined) return m; // produto que não está na lista
  if (p !== null && !jaEste && !podeLigar(m, p)) return m;
  if (m.distribuicao || (perguntaQualChegou(m) && esperaResposta(m))) m = soltarLinha(m);
  if (p === null) {
    if (!m.produtoId && m.tipo !== "soltos") return m;
    const celulas = m.celulas.map((c): Celula => ({
      ...desligar(m, c), estoqueAtual: null, produtoId: null, preco: null, minimo: null, ...(c.produtoId || m.tipo === "unico" ? { barras: null } : {}),
    }));
    return arrumarModelo({
      ...m, tipo: m.tipo === "unico" || (!m.cores.length && !m.tamanhos.length) ? "unico" : "novo", produtoId: null, original: null, achadoPor: null, grade: null,
      preco: null, markup: null, minimo: null, celulas, perguntas: m.perguntas.filter((x) => x.tipo === "estampa" || x.tipo === "tamanho_nota"),
      nome: (m.tipo === "unico" || (!m.cores.length && !m.tamanhos.length)) && m.celulas[0]?.descricao ? m.celulas[0].descricao! : m.nome,
    });
  }
  const semVariante = m.celulas.map((c): Celula => ({
    ...desligar(m, c), estoqueAtual: 0, produtoId: null, preco: null, minimo: null, ...(c.produtoId ? { barras: null } : {}),
  }));
  if (!comCorETamanho(p)) {
    return { ...m, ...doProduto(p), markup: null, nome: p.name, tipo: "unico", grade: null, achadoPor: null, celulas: [{ ...semVariante[0], estoqueAtual: Number(p.stock) || 0, barras: p.barcode || semVariante[0].barras }], perguntas: [] };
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
    ...m, ...doProduto(p), markup: null, nome: p.name, tipo: "grade", grade, achadoPor: null, naoAgrupado: false, celulas: [], cores,
    perguntas: m.perguntas.filter((x) => x.tipo === "estampa"),
  };
  // A linha não diz a cor nem o tamanho: pergunta qual chegou.
  if (grade && !m.cores.length && !m.tamanhos.length && semVariante.length === 1) {
    return { ...base, tamanhos: [], tamanhosNovos: [], celulas: [{ ...semVariante[0], estoqueAtual: null }], perguntas: [perguntaDaVariante(grade, semVariante[0].descricao, semVariante[0].quantidade)] };
  }
  const celulas: Celula[] = [];
  const nossas = somarIguais(semVariante.map((c) => ({ ...c, corId: c.corId ? de.get(c.corId)! : null, tamanho: c.tamanho ? tamanhoNaLoja(base, c.tamanho) : null })));
  for (const c of nossas) celulas.push(naGrade({ ...base, celulas }, c));
  return arrumarModelo({ ...base, celulas: herdarNcm(celulas, grade), perguntas: base.perguntas.concat(perguntasDeTamanho(celulas, grade)) });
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
  const mexidas = new Set<number>(linhasDoModelo(m));
  for (const [n, v] of ficou) if (era.get(n) !== v) mexidas.add(n);

  // Fecha o conjunto: modelo novo ou antigo que toca numa linha mexida entra inteiro.
  const linhasDe = linhasDoModelo;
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
      preco: x.produtoId ? x.preco : dono.produtoId ? null : dono.preco, markup: x.produtoId || dono.produtoId ? null : dono.markup ?? null, minimo: x.minimo ?? (dono.produtoId ? null : dono.minimo),
    };
  });
  const primeira = (x: Modelo) => { const ls = linhasDe(x); return ls.length ? Math.min(...ls) : Infinity; };
  const modelos = ficam.concat(entram).map((x, i) => ({ x, i, n: primeira(x) })).sort((p, q) => p.n - q.n || p.i - q.i).map((y) => y.x);
  return { ...e, fonte, modelos };
}
