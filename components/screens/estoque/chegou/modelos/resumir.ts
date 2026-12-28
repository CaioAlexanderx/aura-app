// ============================================================
// AURA. — Nota com cores e tamanhos: a situação de cada modelo e os números
// do topo (28/12/2026). Funções puras; agrupar e editar passam sempre por aqui.
// ============================================================
import type { Celula, ConferenciaPorModelo, FonteDaConferencia, Historico, Modelo, ResumoDosModelos, SituacaoDoModelo } from "./tipos";

export const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
export const r3 = (n: number) => Math.round(n * 1000) / 1000;

/** O valor da célula: o da nota enquanto ninguém mudou, senão quantidade × custo. */
export function totalDaCelula(c: Celula): number {
  if (c.quantidade === c.quantidadeDaNota && c.custo === c.custoDaNota) return c.totalDaNota;
  return r2(c.quantidade * (c.custo || 0));
}

const vaiComoProdutosSoltos = (m: Modelo, semAgrupar: boolean) =>
  m.tipo === "unico" || (m.tipo === "novo" && (m.naoAgrupado || semAgrupar));

export function situacaoDoModelo(m: Modelo, semAgrupar = false): SituacaoDoModelo {
  if (m.foraDaEntrada) return "fora";
  // Sem agrupar, a pergunta sobre cor e tamanho não muda nada: não trava.
  const livre = m.tipo === "novo" && (m.naoAgrupado || semAgrupar);
  if (!livre && m.perguntas.some((p) => p.resposta === null)) return "pergunta";
  if ((m.tipo === "novo" || (m.tipo === "unico" && !m.produtoId)) && !(Number(m.preco) > 0)) return "falta_preco";
  return "pronto";
}

/** Situação de cada modelo e resumo, do zero. Mantém o objeto do modelo que não mudou. */
export function montarConferencia(
  modelos: Modelo[],
  fonte: FonteDaConferencia,
  semAgrupar: boolean,
  historico: Historico,
): ConferenciaPorModelo {
  const prontos = modelos.map((m) => {
    const s = situacaoDoModelo(m, semAgrupar);
    return s === m.situacao ? m : { ...m, situacao: s };
  });
  return { modelos: prontos, resumo: resumir(prontos, fonte, semAgrupar), historico, semAgrupar, fonte };
}

export function resumir(modelos: Modelo[], fonte: FonteDaConferencia, semAgrupar: boolean): ResumoDosModelos {
  let itensAgrupados = 0, nModelos = 0, semCor = 0, respostas = 0, precos = 0, prontos = 0;
  let fora = 0, entram = 0, pecas = 0, total = 0, totalQueEntra = 0, mudou = false;
  for (const m of modelos) {
    const solto = vaiComoProdutosSoltos(m, semAgrupar);
    let linhas = 0, comPeca = 0, qtd = 0, valor = 0;
    for (const c of m.celulas) {
      linhas += c.linhasDaNota.length;
      if (c.quantidade > 0) comPeca += Math.max(1, c.linhasDaNota.length);
      qtd += c.quantidade;
      valor += totalDaCelula(c);
      if (c.quantidade !== c.quantidadeDaNota || c.custo !== c.custoDaNota) mudou = true;
    }
    total += valor;
    if (m.situacao === "pergunta") respostas++;
    if (m.situacao === "falta_preco") precos++;
    if (m.situacao === "pronto") prontos++;
    if (m.foraDaEntrada) { fora += linhas; continue; }
    entram += comPeca;
    pecas += qtd;
    totalQueEntra += valor;
    if (solto) semCor += m.celulas.filter((c) => c.quantidade > 0).length;
    else { nModelos++; itensAgrupados += linhas; }
  }
  let somaDaNota = 0, pecasDaNota = 0;
  for (const i of fonte.itens) { somaDaNota += Number(i.total) || 0; pecasDaNota += Number(i.quantidade) || 0; }
  const escrito = fonte.opcoes.totalDosProdutos;
  const totalDaNota = r2(escrito === null || escrito === undefined ? somaDaNota : Number(escrito));
  total = r2(total);
  const diferenca = r2(total - totalDaNota);
  const faltaDecidir = respostas + precos;
  return {
    itens: fonte.itens.length, itensAgrupados, modelos: nModelos, semCorETamanho: semCor,
    faltamRespostas: respostas, faltamPrecos: precos, faltaDecidir, prontos,
    itensFora: fora, itensQueEntram: entram, pecas: r3(pecas), pecasDaNota: r3(pecasDaNota),
    total, totalQueEntra: r2(totalQueEntra), totalDaNota, diferenca, bate: Math.abs(diferenca) < 0.011,
    mudouQuantidadeOuCusto: mudou, podeDarEntrada: faltaDecidir === 0 && entram > 0,
  };
}
