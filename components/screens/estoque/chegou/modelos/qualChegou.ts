// ============================================================
// AURA. — Nota com cores e tamanhos: "Qual cor e tamanho chegou?" (28/12/2026)
//
// A linha da nota é de um produto da loja que tem grade, mas não diz a cor nem
// o tamanho. A lojista diz de três jeitos:
//   - uma das que a loja tem;
//   - "Outra cor ou tamanho": uma que a loja ainda não tem;
//   - "Chegou mais de um": divide a quantidade da linha pela grade.
// Enquanto falta alguma coisa, a linha inteira espera (esperaResposta) e o
// resto da nota entra. Mudar a resposta devolve a linha como estava.
// ============================================================
import { chaveDoNome } from "@/utils/paletaDeCores";
import type { Celula, CorDoModelo, Distribuicao, Modelo, Pergunta, VarianteDaLoja } from "./tipos";
import { OPCAO_NOVA, OPCAO_VARIOS, maximoNaCelula } from "./tipos";
import { arrumarModelo, comOpcaoVarios, desligar, herdarNcm, ligarNaVariante } from "./agrupar";
import { chaveDoTamanho } from "./tamanhos";
import { r3, totalDaCelula } from "./resumir";

export const perguntaQualChegou = (m: Modelo): Pergunta | undefined => m.perguntas.find((p) => p.tipo === "variante");
const comPergunta = (m: Modelo, p: Pergunta): Modelo => ({ ...m, perguntas: m.perguntas.map((x) => (x.tipo === "variante" ? p : x)) });
const numero = (n: number) => String(r3(n)).replace(".", ",");
const idDaCor = (nome: string) => "c:" + chaveDoNome(nome).replace(/\s+/g, "-");

/** De volta à linha como a nota trouxe, com a pergunta aberta. */
export function soltarLinha(m: Modelo): Modelo {
  const p = perguntaQualChegou(m);
  const era = p?.guardado?.antes?.[0];
  if (!p || !era) return m;
  let linha = m.distribuicao ? m.distribuicao.linha : era;
  if (!m.distribuicao) {
    const c = m.celulas[0];
    linha = { ...era, quantidade: c.quantidade, custo: c.custo, lote: c.lote };
    const solta = desligar(m, c); // sem o que veio da grade: sobra o que a lojista digitou
    if (solta.ncmOrigem === "manual") linha = { ...linha, ncm: solta.ncm, cest: solta.cest, ncmOrigem: "manual" };
  }
  const { guardado: _g, ...resto } = p;
  const { distribuicao: _d, ...modelo } = m;
  return comPergunta({ ...modelo, cores: [], tamanhos: [], tamanhosNovos: [], celulas: [linha] }, {
    ...resto, resposta: null, falta: null, opcoes: comOpcaoVarios(p.opcoes, linha.quantidade),
  });
}

/** A resposta (id da variante, OPCAO_NOVA, OPCAO_VARIOS, ou null para a pergunta voltar). */
export function responderQualChegou(m: Modelo, resposta: string | null): Modelo {
  const p = perguntaQualChegou(m);
  if (!p || p.resposta === resposta || (resposta !== null && !p.opcoes.some((o) => o.id === resposta))) return m;
  const base = soltarLinha(m);
  if (resposta === null) return base;
  const linha = base.celulas[0];
  const respondida: Pergunta = { ...perguntaQualChegou(base)!, resposta, guardado: { antes: [linha] } };
  if (resposta === OPCAO_NOVA) return revisar(comPergunta(base, respondida));
  if (resposta === OPCAO_VARIOS) return linha.quantidade > 1 ? revisar(comPergunta(abrirGrade(base, linha), respondida)) : m;
  const v = (m.grade || []).find((x) => x.id === resposta);
  if (!v) return m;
  const cores: CorDoModelo[] = v.cor ? [{ id: idDaCor(v.cor), nome: v.cor, hex: v.hex }] : [];
  const celulas = [ligarNaVariante({ ...linha, corId: cores.length ? cores[0].id : null, tamanho: v.tamanho }, v)];
  return revisar(comPergunta(arrumarModelo({ ...base, cores, celulas: herdarNcm(celulas, m.grade) }), respondida));
}

/** A grade inteira da loja, com 0 em cada lugar, para distribuir. */
function abrirGrade(m: Modelo, linha: Celula): Modelo {
  const cores = new Map<string, CorDoModelo>(), tamanhos = new Map<string, string>(), celulas = new Map<string, Celula>();
  for (const v of m.grade || []) {
    const corId = v.cor ? idDaCor(v.cor) : null;
    if (corId && !cores.has(corId)) cores.set(corId, { id: corId, nome: v.cor!, hex: v.hex });
    const k = chaveDoTamanho(v.tamanho);
    if (v.tamanho && !tamanhos.has(k)) tamanhos.set(k, v.tamanho);
    const lugar = corId + "|" + k;
    if (!celulas.has(lugar)) celulas.set(lugar, ligarNaVariante(vazia(linha, corId, v.tamanho ? tamanhos.get(k)! : null), v));
  }
  return arrumarModelo({
    ...m, cores: Array.from(cores.values()), celulas: Array.from(celulas.values()),
    distribuicao: { total: linha.quantidade, distribuido: 0, faltam: linha.quantidade, texto: null, linha },
  });
}

function vazia(linha: Celula, corId: string | null, tamanho: string | null): Celula {
  return {
    corId, tamanho, quantidade: 0, quantidadeDaNota: 0, custo: linha.custo, custoDaNota: linha.custo, barras: null, codigoFornecedor: null,
    ncm: null, cest: null, ncmOrigem: null, preco: null, minimo: null, variantId: null, estoqueAtual: 0, linhasDaNota: [], produtoId: null,
    descricao: null, totalDaNota: 0, lote: null,
  };
}

/** Quantas peças da linha vão para esta célula: nunca mais do que ainda cabe. */
export function distribuir(m: Modelo, c: Celula, quantidade: number): Modelo {
  const d = m.distribuicao;
  if (!d) return m;
  const existe = m.celulas.includes(c);
  const q = Math.min(quantidade, maximoNaCelula(m, c.corId, c.tamanho)!);
  if (q === c.quantidade) return m;
  const v = (m.grade || []).find((x) => x.id === c.variantId);
  let n: Celula = { ...c, quantidade: q };
  if (!c.quantidade) n = comODaLinha(n, d.linha);
  else if (!q) n = semODaLinha(n, d.linha, v);
  const celulas = existe ? m.celulas.map((x) => (x === c ? n : x)) : m.celulas.concat(n);
  return revisar(arrumarModelo({ ...m, celulas: herdarNcm(celulas, m.grade) }));
}

/** Chegou peça aqui: vêm junto o custo, o lote, o código e o NCM da linha (o que a loja digitou fica). */
function comODaLinha(c: Celula, linha: Celula): Celula {
  const troca = !!linha.ncm && (!c.ncm || c.ncmOrigem === "herdado");
  return {
    ...c, custo: linha.custo, lote: linha.lote, descricao: linha.descricao, codigoFornecedor: linha.codigoFornecedor,
    ...(troca ? { ncm: linha.ncm, cest: linha.cest || (c.ncm === linha.ncm ? c.cest : null), ncmOrigem: linha.ncmOrigem }
      : { cest: c.cest || (c.ncm && c.ncm === linha.ncm ? linha.cest : null) }),
  };
}
function semODaLinha(c: Celula, linha: Celula, v: VarianteDaLoja | undefined): Celula {
  return {
    ...c, custo: linha.custo, lote: null, descricao: null, codigoFornecedor: null,
    ncm: v ? v.ncm : null, cest: v ? v.cest : null, ncmOrigem: v && v.ncm ? v.ncmOrigem || "nota" : null,
  };
}

/** O total da linha repartido pelas peças: a soma das partes é o total, sem perder centavo. */
function repartir(m: Modelo): Modelo {
  const d = m.distribuicao;
  if (!d) return m;
  const total = d.linha.quantidade, centavos = Math.round(totalDaCelula(d.linha) * 100);
  let ate = 0;
  const celulas = m.celulas.map((c): Celula => {
    if (!(c.quantidade > 0)) return { ...c, quantidadeDaNota: 0, custoDaNota: d.linha.custo, totalDaNota: 0, linhasDaNota: [] };
    const antes = Math.round((centavos * ate) / total);
    ate = r3(ate + c.quantidade);
    return {
      ...c, quantidadeDaNota: c.quantidade, custoDaNota: d.linha.custo, linhasDaNota: d.linha.linhasDaNota,
      totalDaNota: (Math.round((centavos * ate) / total) - antes) / 100,
    };
  });
  const faltam = r3(total - ate);
  const distribuicao: Distribuicao = {
    total, distribuido: ate, faltam, linha: d.linha,
    texto: faltam > 0 ? (faltam === 1 ? "Falta 1" : "Faltam " + numero(faltam)) + " de " + numero(total) : null,
  };
  return { ...m, celulas, distribuicao };
}

/** Refaz as contas e o que falta, depois de qualquer mudança na grade. */
export function revisar(m0: Modelo): Modelo {
  const m = repartir(m0);
  const p = perguntaQualChegou(m);
  if (!p) return m;
  const c = m.celulas[0];
  const quantidade = m.distribuicao ? m.distribuicao.total : c.quantidade;
  const rotulo = [m.cores.find((x) => x.id === c.corId)?.nome, c.tamanho].filter(Boolean).join(" · ");
  let falta: string | null = null;
  if (p.resposta === OPCAO_VARIOS) falta = m.distribuicao ? m.distribuicao.texto : null;
  if (p.resposta === OPCAO_NOVA) falta = faltaNaNova(m, c);
  const dito = p.resposta === null || p.resposta === OPCAO_VARIOS || !rotulo ? p.dito : { ...p.dito, [p.resposta]: "Chegou " + rotulo + "." };
  return comPergunta(m, { ...p, falta, dito, opcoes: comOpcaoVarios(p.opcoes, quantidade) });
}

function faltaNaNova(m: Modelo, c: Celula): string | null {
  const grade = m.grade || [];
  const pede = [
    grade.length && grade.every((v) => v.cor) && !c.corId ? "a cor" : "", grade.length && grade.every((v) => v.tamanho) && !c.tamanho ? "o tamanho" : "",
  ].filter(Boolean);
  if (pede.length) return "Falta " + pede.join(" e ");
  return !c.corId && !c.tamanho ? "Falta a cor ou o tamanho" : null;
}

/** A grade vira uma comum (juntar, separar): sai a pergunta e o que ficou com 0 na distribuição. */
export function semPerguntaQualChegou(m: Modelo): Modelo {
  if (!perguntaQualChegou(m)) return m;
  const { distribuicao, ...resto } = m;
  const perguntas = m.perguntas.filter((p) => p.tipo !== "variante");
  return distribuicao ? arrumarModelo({ ...resto, perguntas, celulas: m.celulas.filter((c) => c.quantidade > 0) }) : { ...resto, perguntas };
}
