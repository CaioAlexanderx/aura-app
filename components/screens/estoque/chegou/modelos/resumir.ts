// ============================================================
// AURA. — Nota com cores e tamanhos: a situação de cada modelo e os números
// do topo (28/12/2026). Funções puras; agrupar e editar passam sempre por aqui.
// ============================================================
import { perguntaAberta } from "./tipos";
import type { Celula, ConferenciaPorModelo, FonteDaConferencia, Historico, Modelo, ResumoDosModelos, SituacaoDoModelo } from "./tipos";

/** As linhas da nota que estão no modelo, cada uma uma vez (também a que ainda não foi distribuída). */
export const linhasDoModelo = (m: Pick<Modelo, "celulas" | "distribuicao">): number[] =>
  Array.from(new Set(m.distribuicao ? m.distribuicao.linha.linhasDaNota : m.celulas.flatMap((c) => c.linhasDaNota))).sort((a, b) => a - b);

export const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
export const r3 = (n: number) => Math.round(n * 1000) / 1000;

/** O valor da célula: o da nota enquanto ninguém mudou, senão quantidade × custo. */
export function totalDaCelula(c: Celula): number {
  if (c.quantidade === c.quantidadeDaNota && c.custo === c.custoDaNota) return c.totalDaNota;
  return r2(c.quantidade * (c.custo || 0));
}

const vaiComoProdutosSoltos = (m: Modelo, semAgrupar: boolean) =>
  m.tipo === "unico" || (m.tipo === "novo" && (m.naoAgrupado || semAgrupar));

/**
 * A linha não diz a cor nem o tamanho e a lojista ainda não disse (ou só
 * distribuiu uma parte): fica fora do estoque até lá, sem travar o resto.
 */
export function esperaResposta(m: Modelo): boolean {
  if (m.tipo !== "grade") return false;
  if (m.distribuicao && m.distribuicao.faltam > 0) return true;
  if (m.perguntas.some((p) => p.tipo === "variante" && perguntaAberta(p))) return true;
  // A grade ainda não veio: nem dá para perguntar qual chegou.
  return m.celulas.some((c) => c.corId === null && c.tamanho === null);
}

export function situacaoDoModelo(m: Modelo, semAgrupar = false): SituacaoDoModelo {
  if (m.foraDaEntrada) return "fora";
  // Sem agrupar, a pergunta sobre cor e tamanho não muda nada: não trava.
  const livre = m.tipo === "novo" && (m.naoAgrupado || semAgrupar);
  if (!livre && (m.perguntas.some(perguntaAberta) || esperaResposta(m))) return "pergunta";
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
  let nModelos = 0, semCor = 0, respostas = 0, precos = 0, prontos = 0, esperam = 0, mudou = false;
  let pecas = 0, total = 0, totalQueEntra = 0, pecasEsperando = 0, totalEsperando = 0, pecasFora = 0, totalFora = 0, semLinha = 0;
  // Uma linha pode estar em várias células ("Chegou mais de um"): conta uma vez.
  const agrupadas = new Set<number>(), entram = new Set<number>(), fora = new Set<number>(), esperando = new Set<number>();
  for (const m of modelos) {
    const solto = vaiComoProdutosSoltos(m, semAgrupar);
    const espera = esperaResposta(m);
    // Enquanto falta distribuir, vale a linha inteira, como veio.
    const linha = m.distribuicao ? m.distribuicao.linha : null;
    const cels = linha && m.distribuicao!.faltam > 0 ? [linha] : m.celulas;
    let qtd = 0, valor = 0;
    for (const c of cels) {
      qtd += c.quantidade;
      valor += totalDaCelula(c);
      if (c.quantidade !== c.quantidadeDaNota || c.custo !== c.custoDaNota) mudou = true;
    }
    if (linha && (linha.quantidade !== linha.quantidadeDaNota || linha.custo !== linha.custoDaNota)) mudou = true;
    total += valor;
    if (m.situacao === "pergunta") respostas++;
    if (m.situacao === "falta_preco") precos++;
    if (m.situacao === "pronto") prontos++;
    const guardar = (s: Set<number>) => { for (const c of cels) for (const n of c.linhasDaNota) s.add(n); };
    if (m.foraDaEntrada) { guardar(fora); pecasFora += qtd; totalFora += valor; continue; }
    if (espera) {
      guardar(esperando);
      pecasEsperando += qtd;
      totalEsperando += valor;
      // Só a pergunta aberta deixa a nota seguir; a grade que ainda não chegou da loja, não.
      if (m.perguntas.some((p) => p.tipo === "variante")) esperam++;
      continue;
    }
    for (const c of cels) if (c.quantidade > 0) { if (c.linhasDaNota.length) for (const n of c.linhasDaNota) entram.add(n); else semLinha++; }
    pecas += qtd;
    totalQueEntra += valor;
    if (solto) semCor += m.celulas.filter((c) => c.quantidade > 0).length;
    else { nModelos++; guardar(agrupadas); }
  }
  let somaDaNota = 0, pecasDaNota = 0;
  for (const i of fonte.itens) { somaDaNota += Number(i.total) || 0; pecasDaNota += Number(i.quantidade) || 0; }
  const escrito = fonte.opcoes.totalDosProdutos;
  const totalDaNota = r2(escrito === null || escrito === undefined ? somaDaNota : Number(escrito));
  total = r2(total);
  const diferenca = r2(total - totalDaNota);
  const faltaDecidir = respostas + precos;
  const itensQueEntram = entram.size + semLinha;
  return {
    itens: fonte.itens.length, itensAgrupados: agrupadas.size, modelos: nModelos, semCorETamanho: semCor,
    faltamRespostas: respostas, faltamPrecos: precos, faltaDecidir, prontos,
    itensFora: fora.size, itensEsperando: esperando.size, pecasEsperando: r3(pecasEsperando), totalEsperando: r2(totalEsperando),
    itensQueNaoEntram: fora.size + esperando.size, pecasQueNaoEntram: r3(pecasFora + pecasEsperando), totalQueNaoEntra: r2(totalFora + totalEsperando),
    itensQueEntram, pecas: r3(pecas), pecasDaNota: r3(pecasDaNota),
    total, totalQueEntra: r2(totalQueEntra), totalDaNota, diferenca, bate: Math.abs(diferenca) < 0.011,
    mudouQuantidadeOuCusto: mudou, podeDarEntrada: faltaDecidir - esperam === 0 && itensQueEntram > 0,
  };
}
