// ============================================================
// AURA. — Nota com cores e tamanhos: o que a tela diz de cada modelo
//
// Só leitura da conferência (tipos.ts), sem React e sem conta de estoque: as
// contas são de agrupar/editar/resumir. Testado em chegouModelosVista.test.ts.
// ============================================================
import { fmtQty } from "@/utils/matconUnits";
import { loteComErro } from "@/utils/loteValidade";
import { custoMuitoAcima } from "@/utils/entradaDeMercadoria";
import type { ProdutoDaLoja } from "../chegouRegras";
import { TM, lista } from "./textosModelos";
import { esperaResposta } from "./resumir";
import { OPCAO_NOVA, OPCAO_VARIOS, perguntaAberta, precoDigitado, recebeMarkup, type AcaoDoModelo, type Celula, type ConferenciaPorModelo, type ErroNoModelo, type Modelo, type Pergunta } from "./tipos";

export const brl = (n: number | null | undefined) =>
  Number(n || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Preço ou custo no campo: vazio quando não há. */
export const dinheiroNoCampo = (n: number | null | undefined) => (Number(n) > 0 ? brl(n) : "");

/** "23,50" digitado só com números ("2350"); vazio = null. */
export function dinheiroDoTexto(txt: string): number | null {
  const d = String(txt || "").replace(/\D/g, "").slice(0, 9);
  const n = d ? parseInt(d, 10) / 100 : 0;
  return n > 0 ? n : null;
}

export const quantidadeNoCampo = (n: number | null | undefined) => (Number(n) > 0 ? fmtQty(Number(n)).replace(/\./g, "") : "");

/** "12" ou "1,5"; vazio = 0. */
export function quantidadeDoTexto(txt: string): number {
  const v = Number(String(txt || "").replace(/[^\d,]/g, "").replace(",", "."));
  return Number.isFinite(v) && v > 0 ? Math.min(Math.round(v * 1000) / 1000, 999999) : 0;
}

/** Só número e uma vírgula, até 3 casas. */
export function limparQuantidade(txt: string): string {
  const s = String(txt || "").replace(/\./g, ",").replace(/[^\d,]/g, "");
  const [a, ...resto] = s.split(",");
  return resto.length ? a.slice(0, 6) + "," + resto.join("").slice(0, 3) : a.slice(0, 6);
}

export function ncmComPontos(v: string | null | undefined): string {
  const d = String(v || "").replace(/\D/g, "");
  return d.length === 8 ? d.slice(0, 4) + "." + d.slice(4, 6) + "." + d.slice(6) : d;
}

// ── Do modelo ────────────────────────────────────────────────
export const daLoja = (m: Modelo) => m.tipo === "grade" || m.tipo === "soltos" || !!m.produtoId;

/** "Qual cor e tamanho chegou?" ainda sem resposta, ou com a cor ou o tamanho novo por dizer. */
export const perguntaQual = (m: Modelo): Pergunta | null => m.perguntas.find((p) => p.tipo === "variante" && perguntaAberta(p)) || null;
/** As cores e os tamanhos da loja entre as opções (sem "Outra" e "Mais de um"). */
export const variantesDaPergunta = (q: Pergunta) => q.opcoes.filter((o) => o.id !== OPCAO_NOVA && o.id !== OPCAO_VARIOS);
/** O que a grade do modelo mostra: ela mesma, ou o jeito de responder "qual chegou?". */
export function vistaDaGrade(m: Modelo): "grade" | "escolher" | "outra" {
  const q = perguntaQual(m);
  return !q || q.resposta === OPCAO_VARIOS ? "grade" : q.resposta === OPCAO_NOVA ? "outra" : "escolher";
}
/**
 * O que a entrada grava em cada modelo. O que ela não grava aparece só para
 * ler, nunca como campo:
 *   - produtos soltos da loja: nome, cor, tamanho e código são do cadastro deles;
 *   - sem agrupar: o produto entra com a descrição da nota, não com cor e tamanho.
 */
export function oQueGrava(m: Modelo, semAgrupar: boolean): { nome: boolean; corETamanho: boolean; barras: boolean } {
  const soltos = m.tipo === "soltos";
  return {
    nome: !soltos,
    corETamanho: !soltos && m.tipo !== "unico" && !semAgruparEste(m, semAgrupar),
    barras: !soltos && !(m.tipo === "unico" && m.produtoId),
  };
}
/** Cada célula entra como um produto ("Não agrupar", no modelo ou na nota). */
export const semAgruparEste = (m: Modelo, semAgrupar: boolean) => m.tipo === "novo" && (m.naoAgrupado || semAgrupar);

/** Vai para o estoque? Fora da entrada, sem peça ou sem saber qual chegou, não vai. */
export const entraNoEstoque = (m: Modelo) => !m.foraDaEntrada && !esperaResposta(m) && celulasComPeca(m).length > 0;

/** Os itens do modelo: linhas da nota e o que a lojista acrescentou. */
export const celulasComPeca = (m: Modelo) => m.celulas.filter((c) => c.quantidade > 0);

export const pecasDe = (cs: Celula[]) => Math.round(cs.reduce((s, c) => s + c.quantidade, 0) * 1000) / 1000;

export function subtitulo(m: Modelo, semAgrupar: boolean): string {
  // Dividindo a linha: as peças são as que ela trouxe.
  const q = m.distribuicao ? m.distribuicao.total : pecasDe(m.celulas);
  const pecas = TM.nPecas(q, fmtQty(q));
  if (semAgruparEste(m, semAgrupar)) return TM.nProdutos(celulasComPeca(m).length) + " · " + pecas;
  return [m.cores.length ? TM.cores(m.cores.length) : null, m.tamanhos.length ? TM.tamanhos(m.tamanhos.length) : null, pecas]
    .filter(Boolean).join(" · ");
}

export function textoAchado(m: Modelo): string | null {
  const partes: string[] = [];
  if (m.achadoPor) partes.push(TM.achado[m.achadoPor][m.tipo === "soltos" && m.celulas.length > 1 ? 1 : 0]);
  if (daLoja(m) && m.tamanhosNovos.length) partes.push(TM.tamanhosNovos(m.tamanhosNovos));
  return partes.length ? partes.join(" · ") : null;
}

export type TomDoSelo = "verde" | "ambar" | "apagado" | "vermelho";
export function seloDaSituacao(m: Modelo, comErro: boolean): { texto: string; tom: TomDoSelo; icone: "check" | "alert_circle" | "minus" } {
  if (m.situacao === "fora") return { texto: TM.ficaDeFora, tom: "apagado", icone: "minus" };
  if (comErro) return { texto: TM.conferir, tom: "vermelho", icone: "alert_circle" };
  if (m.situacao === "pergunta") return { texto: TM.perguntas(Math.max(1, m.perguntas.filter(perguntaAberta).length)), tom: "ambar", icone: "alert_circle" };
  if (m.situacao === "falta_preco") return { texto: TM.faltaPreco, tom: "ambar", icone: "alert_circle" };
  return { texto: TM.pronto, tom: "verde", icone: "check" };
}

export type AvisoDoCartao = { texto: string; botao: string; acao: AcaoDoModelo } | null;
export function avisoDoCartao(m: Modelo, semAgrupar: boolean): AvisoDoCartao {
  if (m.foraDaEntrada) return { texto: TM.avisoFora, botao: TM.trazerDeVolta, acao: { tipo: "trazerDeVolta", modeloId: m.id } };
  if (m.naoAgrupado && !semAgrupar) return { texto: TM.avisoSolto(celulasComPeca(m).length), botao: TM.agruparDeNovo, acao: { tipo: "agruparDeNovo", modeloId: m.id } };
  if (m.separado) return { texto: TM.avisoSeparado(m.separado.valores), botao: TM.juntarDeVolta, acao: { tipo: "juntarDeVolta", modeloId: m.id } };
  if (m.juntado) return { texto: TM.avisoJuntado(m.juntado.nome), botao: TM.separarDeNovo, acao: { tipo: "separarDeNovo", modeloId: m.id } };
  return null;
}

/** Tamanhos da grade; [null] quando o modelo só tem cor. */
export const colunas = (m: Modelo): Array<string | null> => (m.tamanhos.length ? m.tamanhos : [null]);
/** Cores da grade; [null] quando o modelo só tem tamanho. */
export const linhasDeCor = (m: Modelo): Array<{ id: string | null; nome: string }> => (m.cores.length ? m.cores : [{ id: null, nome: "" }]);

export function quem(m: Modelo, corId: string | null | undefined, tamanho: string | null | undefined): string {
  const cor = corId ? m.cores.find((c) => c.id === corId) : null;
  return [cor ? cor.nome : null, tamanho || null].filter(Boolean).join(" · ") || m.nome;
}

/** "3 → 5", só em produto que já está na loja e com peça chegando. */
export function estoqueDaCelula(m: Modelo, c: Celula | null): string | null {
  if (!c || !daLoja(m) || !(c.quantidade > 0)) return null;
  const antes = Number(c.estoqueAtual) || 0;
  return fmtQty(antes) + " → " + fmtQty(Math.round((antes + c.quantidade) * 1000) / 1000);
}

/** O custo do tamanho; `varia` quando as cores dele têm custos diferentes. */
export function custoDoTamanho(m: Modelo, tamanho: string | null): { custo: number | null; varia: boolean } {
  const cs = m.celulas.filter((c) => c.tamanho === tamanho && c.custo !== null);
  if (!cs.length) return { custo: null, varia: false };
  const varia = cs.some((c) => Math.abs(Number(c.custo) - Number(cs[0].custo)) > 0.0001);
  return { custo: varia ? null : cs[0].custo, varia };
}

export function faixaDeCusto(cs: Celula[]): { min: number; max: number } | null {
  const v = cs.map((c) => Number(c.custo) || 0).filter((x) => x > 0);
  return v.length ? { min: Math.min(...v), max: Math.max(...v) } : null;
}

export function textoDoCusto(m: Modelo): string | null {
  const f = faixaDeCusto(m.celulas);
  if (!f) return null;
  return brl(f.min) === brl(f.max) ? TM.custoUm(brl(f.min)) : TM.custoFaixa(brl(f.min), brl(f.max));
}

export function textoDaMargem(preco: number | null, cs: Celula[]): string | null {
  const f = faixaDeCusto(cs);
  if (!f || !(Number(preco) > 0)) return null;
  const mg = (c: number) => Math.round((Number(preco) / c - 1) * 100);
  return mg(f.max) === mg(f.min) ? TM.margemUma(mg(f.min)) : TM.margemFaixa(mg(f.max), mg(f.min));
}

/** "do RN ao 1", "do 8", "do P e do GG", na ordem da grade. */
export function faixaDeTamanhos(ts: string[], ordem: string[]): string {
  const xs = ordem.filter((x) => ts.includes(x));
  if (xs.length <= 1) return xs.length ? "do " + xs[0] : "";
  const i = ordem.indexOf(xs[0]);
  const seguidos = xs.every((x, k) => ordem[i + k] === x);
  if (seguidos && xs.length > 2) return "do " + xs[0] + " ao " + xs[xs.length - 1];
  return "do " + lista(xs);
}

export type GrupoDeNcm = { ncm: string | null; tamanhos: Array<string | null>; rotulo: string };
/** Um campo por NCM diferente, com os tamanhos dele. */
export function gruposDeNcm(m: Modelo): GrupoDeNcm[] {
  const grupos: Array<{ ncm: string | null; tamanhos: Array<string | null> }> = [];
  for (const tam of colunas(m)) {
    const cs = m.celulas.filter((c) => c.tamanho === tam);
    const com = cs.find((c) => c.ncm);
    const ncm = com ? com.ncm : null;
    const g = grupos.find((x) => x.ncm === ncm);
    if (g) g.tamanhos.push(tam);
    else grupos.push({ ncm, tamanhos: [tam] });
  }
  return grupos.map((g) => ({
    ...g,
    rotulo: grupos.length > 1 ? TM.ncmDo(faixaDeTamanhos(g.tamanhos.filter((x): x is string => !!x), m.tamanhos)) : TM.ncm,
  }));
}
export function notaDoNcm(m: Modelo): string | null {
  if (gruposDeNcm(m).length > 1) return TM.ncmPorTamanho;
  return m.celulas.some((c) => c.ncmOrigem === "nota") && m.celulas.every((c) => c.ncmOrigem !== "manual") ? TM.ncmDaNota : null;
}

/** Os tamanhos com outro valor (preço ou mínimo), agrupados pelo valor. */
export function valoresPorTamanho(m: Modelo, campo: "preco" | "minimo"): Array<{ valor: number; tamanhos: Array<string | null> }> {
  const out: Array<{ valor: number; tamanhos: Array<string | null> }> = [];
  for (const tam of colunas(m)) {
    const c = m.celulas.find((x) => x.tamanho === tam && x[campo] !== null);
    if (!c) continue;
    const v = Number(c[campo]);
    const g = out.find((x) => x.valor === v);
    if (g) g.tamanhos.push(tam);
    else out.push({ valor: v, tamanhos: [tam] });
  }
  return out;
}

export const temLoteComErro = (m: Modelo) => !m.foraDaEntrada && m.celulas.some((c) => c.quantidade > 0 && !!c.lote && loteComErro(c.lote));

/** "Confere?": o custo da nota está bem acima do de costume (não trava). */
export function custoForaDoComum(m: Modelo, produto: Pick<ProdutoDaLoja, "cost"> | null | undefined): { custo: number; costuma: number } | null {
  if (!produto || m.foraDaEntrada || !m.produtoId) return null;
  const f = faixaDeCusto(m.celulas);
  const costuma = Number(produto.cost) || 0;
  return f && custoMuitoAcima(costuma, f.max) ? { custo: f.max, costuma } : null;
}

// ── Lista ────────────────────────────────────────────────────
export type Filtro = "tudo" | "falta" | "prontos";
export const pendente = (m: Modelo) => m.situacao === "pergunta" || m.situacao === "falta_preco";
export function passaNoFiltro(m: Modelo, f: Filtro): boolean {
  return f === "falta" ? pendente(m) : f === "prontos" ? m.situacao === "pronto" : true;
}

/** Nota grande: a partir de quantos cartões os prontos se recolhem, e quantos prontos ficam. */
export const NOTA_GRANDE = 10;
export const PRONTOS_A_VISTA = 3;

/** Os que já nasceram prontos numa nota grande: ficam atrás de "Mostrar os outros". */
export function recolhidos(modelos: Modelo[]): Set<string> {
  if (modelos.length <= NOTA_GRANDE) return new Set();
  const prontos = modelos.filter((m) => m.situacao === "pronto");
  return new Set(prontos.length > PRONTOS_A_VISTA + 1 ? prontos.slice(PRONTOS_A_VISTA).map((m) => m.id) : []);
}

// ── Erros do servidor ────────────────────────────────────────
const mesmaCelula = (e: ErroNoModelo, corId: string | null, tamanho: string | null) =>
  (e.corId !== undefined || e.tamanho !== undefined) && (e.corId ?? null) === corId && (e.tamanho ?? null) === tamanho;

export const erroDaCelula = (erros: ErroNoModelo[], corId: string | null, tamanho: string | null): ErroNoModelo | null =>
  erros.find((e) => mesmaCelula(e, corId, tamanho)) || null;

/** Mexeu no lugar do erro: ele some. Mexeu no modelo inteiro: somem os dele. */
export function semOsErrosDaAcao(erros: ErroNoModelo[], acao: AcaoDoModelo): ErroNoModelo[] {
  if (!erros.length) return erros;
  if (acao.tipo === "desfazer" || !("modeloId" in acao)) return [];
  if ((acao.tipo === "mudarQuantidade" || acao.tipo === "mudarBarras" || acao.tipo === "mudarLote" || (acao.tipo === "mudarCodigoInterno" && (acao.corId !== undefined || acao.tamanho !== undefined)))) {
    const fica = erros.filter((e) => !(e.modeloId === acao.modeloId && mesmaCelula(e, acao.corId ?? null, acao.tamanho ?? null)));
    return fica.length === erros.length ? erros : fica;
  }
  return erros.filter((e) => e.modeloId !== acao.modeloId);
}

/** Um toque que não muda nada também responde. null = não há o que dizer. */
export function textoSemEfeito(acao: AcaoDoModelo, c: ConferenciaPorModelo): string | null {
  const m = "modeloId" in acao ? c.modelos.find((x) => x.id === acao.modeloId) : null;
  if (!m) return null;
  const igual = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
  if (acao.tipo === "acrescentarCor") return m.cores.some((x) => igual(x.nome, acao.nome)) ? TM.jaTemEste(acao.nome) : TM.naoAcrescentou;
  if (acao.tipo === "acrescentarTamanho") return m.tamanhos.some((x) => igual(x, acao.tamanho)) ? TM.jaTemEste(acao.tamanho) : TM.naoAcrescentou;
  if (acao.tipo === "mudarQuantidade" && m.distribuicao) return TM.soTrouxe(m.distribuicao.total, fmtQty(m.distribuicao.total));
  if (acao.tipo === "ligarAoProduto" && acao.produtoId) return TM.ligarNaoServe;
  if (acao.tipo === "juntar") return TM.juntarNaoServe;
  return null;
}

// ── O que o rodapé diz depois de cada mudança ────────────────
export function textoDaAcao(acao: AcaoDoModelo, antes: ConferenciaPorModelo, depois: ConferenciaPorModelo, fornecedor: string): string {
  const D = TM.mudou;
  const m = "modeloId" in acao ? antes.modelos.find((x) => x.id === acao.modeloId) : null;
  const d = "modeloId" in acao ? depois.modelos.find((x) => x.id === acao.modeloId) : null;
  const nome = m ? m.nome : "";
  switch (acao.tipo) {
    case "mudarNome": return D.nome;
    case "mudarCategoria": return D.categoria;
    case "mudarCor": return m && d && d.cores.length < m.cores.length ? D.corJuntou : D.cor;
    case "mudarTamanho": return m && d && d.tamanhos.length < m.tamanhos.length ? D.tamanhoJuntou : D.tamanho;
    case "mudarQuantidade": {
      // "Chegou mais de um": nunca passa do que a linha trouxe.
      const c = d && d.distribuicao ? d.celulas.find((x) => x.corId === acao.corId && x.tamanho === acao.tamanho) : null;
      return d && d.distribuicao && acao.quantidade > (c ? c.quantidade : 0) ? TM.soTrouxe(d.distribuicao.total, fmtQty(d.distribuicao.total)) : D.quantidade;
    }
    case "mudarCusto": return D.custo;
    case "mudarNcm": return D.ncm;
    case "mudarBarras": return D.barras;
    case "mudarCodigoInterno": return D.codigoInterno;
    case "mudarLote": return D.lote;
    case "mudarPreco":
    case "mudarPrecoDosTamanhos": return D.preco;
    case "mudarMinimo":
    case "mudarMinimoDosTamanhos": return D.minimo;
    case "aplicarMargem": {
      const novos = depois.modelos.filter(recebeMarkup);
      const mudou = (x: Modelo) => { const a = antes.modelos.find((y) => y.id === x.id); return !!a && a.preco !== x.preco; };
      return TM.margemAplicada({
        calculados: novos.filter(mudou).length,
        jaEstavam: novos.filter((x) => !mudou(x) && !!x.preco && x.markup === Number(acao.margem)).length,
        digitados: novos.filter(precoDigitado).length,
        semCusto: novos.filter((x) => !x.preco).length,
        pct: fmtQty(acao.margem),
      });
    }
    case "minimoParaTodos": {
      const entram = depois.modelos.filter((x) => !x.foraDaEntrada);
      const n = entram.filter((x) => x.tipo !== "unico").length;
      return n ? TM.minimoAplicado(fmtQty(acao.minimo || 0), n) : TM.minimoAplicadoProdutos(fmtQty(acao.minimo || 0), entram.length);
    }
    case "acrescentarCor": return D.maisCor(acao.nome.trim());
    case "acrescentarTamanho": return D.maisTamanho(acao.tamanho.trim());
    case "ajustarLeitura": return TM.leituraAjustada(fornecedor);
    case "separar": {
      const vals = acao.tamanhos && acao.tamanhos.length ? acao.tamanhos
        : (acao.cores || []).map((id) => { const c = m && m.cores.find((x) => x.id === id); return c ? c.nome : ""; }).filter(Boolean);
      return TM.separou(vals);
    }
    case "juntarDeVolta": return D.juntouDeVolta;
    case "juntar": return TM.juntou;
    case "darCorETamanho": return d && d.tipo === "novo" ? TM.deuCorETamanho(d.nome) : D.nadaMudou;
    case "separarDeNovo": return D.separouDeNovo;
    case "naoAgrupar": return TM.soltou;
    case "naoAgruparNada": return TM.geralSolto;
    case "agruparDeNovo":
    case "agruparTudo": return D.agrupou;
    case "deixarDeFora": return TM.deixou(nome);
    case "trazerDeVolta": return D.voltou(nome);
    case "responderNova":
    case "responder": return acao.tipo === "responder" && acao.resposta === null ? D.perguntaVoltou : D.respondeu;
    case "ligarAoProduto": return acao.produtoId ? D.ligou(d ? d.nome : nome) : D.virouNovo;
    case "desfazer": return D.desfez;
    default: return "";
  }
}

// ── Pronto ───────────────────────────────────────────────────
export function linhasDoPronto(c: ConferenciaPorModelo): Array<{ texto: string; fora: boolean }> {
  const entram = c.modelos.filter(entraNoEstoque);
  const solto = (m: Modelo) => semAgruparEste(m, c.semAgrupar);
  const novos = entram.filter((m) => m.tipo === "novo" && !solto(m)).length;
  const grade = entram.filter((m) => m.tipo === "grade");
  const soltosDaLoja = entram.filter((m) => m.tipo === "soltos").reduce((s, m) => s + celulasComPeca(m).length, 0)
    + entram.filter((m) => m.tipo === "unico" && !!m.produtoId).length;
  const semGrade = entram.filter(solto).reduce((s, m) => s + celulasComPeca(m).length, 0)
    + entram.filter((m) => m.tipo === "unico" && !m.produtoId).length;
  const comMinimo = entram.filter((m) => m.tipo !== "unico" && !solto(m) && (Number(m.minimo) > 0 || m.celulas.some((x) => Number(x.minimo) > 0))
    && !(m.original && m.original.minimo === m.minimo)).length;
  const out: string[] = [];
  if (novos) out.push(TM.prontoNovos(novos));
  if (grade.length === 1) out.push(TM.prontoUm(grade[0].nome, grade[0].tamanhosNovos));
  if (grade.length > 1) out.push(TM.prontoVarios(grade.length));
  if (soltosDaLoja) out.push(TM.prontoSoltos(soltosDaLoja));
  if (comMinimo) out.push(TM.prontoMinimo(comMinimo));
  if (semGrade) out.push(TM.prontoSemGrade(semGrade));
  const linhas = out.map((texto) => ({ texto, fora: false }));
  if (c.resumo.itensQueNaoEntram) linhas.push({ texto: TM.prontoFora(c.resumo.itensQueNaoEntram), fora: true });
  return linhas;
}

/** Quantos produtos novos a entrada cadastra (para "Cadastrar também em…"). */
export function quantosNovos(c: ConferenciaPorModelo): number {
  return c.modelos.reduce((s, m) => {
    if (!entraNoEstoque(m)) return s;
    if (semAgruparEste(m, c.semAgrupar)) return s + celulasComPeca(m).length;
    return s + (m.tipo === "novo" || (m.tipo === "unico" && !m.produtoId) ? 1 : 0);
  }, 0);
}
/** Algum produto da loja recebe entrada? (o custo médio só muda nele) */
export const mexeNaLoja = (c: ConferenciaPorModelo) => c.modelos.some((m) => daLoja(m) && entraNoEstoque(m));
