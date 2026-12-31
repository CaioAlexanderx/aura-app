// ============================================================
// AURA. — Nota com cores e tamanhos: o corpo da entrada (28/12/2026)
//
// POST /products/stock-receipts, itens com grade:
//   novo com grade     { new_product, new_variants[] }
//   já está na loja    { product_id, variants[], new_variants[], product_changes }
//   sem cor e tamanho  igual a hoje (quantity na própria linha)
// Só vai o que mudou: `changes` e `product_changes` comparam com o que a loja
// tem. As partes têm até 300 itens e 1.500 variações, um modelo nunca se
// divide, e cada parte tem a sua chave de repetição (como em gravarEntrada).
// ============================================================
import { camposDoLote, type LoteDigitado } from "@/utils/loteValidade";
import { limparCodigoInterno } from "@/utils/codigoInterno";
import { MAX_LINHAS_POR_PARTE, chaveDaParte, montarCorpos, type CabecalhoDaEntrada, type CamposDoLoteNoCorpo } from "../gravarEntrada";
import type { Celula, ConferenciaPorModelo, ErroNoModelo, ItemDosModelos, Modelo, ParteDosModelos, RefDaCelula, VarianteDaLoja } from "./tipos";
import { esperaResposta, r2, r3 } from "./resumir";
import { detalheDasLinhas } from "../custoReal";
import type { ItemDaNota } from "../lerNota";

export const MAX_VARIACOES_POR_PARTE = 1500;

type Corpo = Record<string, unknown>;
type Opcoes = { semCusto: boolean; comLote: boolean; linhasDaNota?: Map<number, ItemDaNota> };

function lido(l: LoteDigitado | null, comLote: boolean): CamposDoLoteNoCorpo {
  if (!comLote || !l) return {};
  const c = camposDoLote(l);
  return "erro" in c ? {} : c.campos;
}

const refDe = (m: Modelo, c: Celula): RefDaCelula => ({ modeloId: m.id, corId: c.corId, tamanho: c.tamanho });
const custoDe = (c: Celula, o: Opcoes) => (o.semCusto || !(Number(c.custo) > 0) ? null : c.custo);
const nomeDe = (m: Modelo) => m.nome.trim() || m.nomeOriginal;

/**
 * 30/12/2026 (custo real): o detalhe do custo das linhas da nota que formam
 * estas células, quando todas levam o mesmo custo e ele é o da nota.
 */
function detalheDe(cels: Celula[], o: Opcoes): Record<string, number> | null {
  if (o.semCusto || !o.linhasDaNota || !cels.length) return null;
  const custos = cels.map((c) => custoDe(c, o));
  if (custos.some((c) => c === null || Math.abs(Number(c) - Number(custos[0])) > 0.00005)) return null;
  const linhas = Array.from(new Set(cels.flatMap((c) => c.linhasDaNota))).map((n) => o.linhasDaNota!.get(n));
  if (!linhas.length || linhas.some((l) => !l)) return null;
  return detalheDasLinhas(linhas as ItemDaNota[], custos[0]);
}

/** Os itens da seção 2 do contrato. semCusto: `unit_cost` não vai em nenhum nível. */
export function itensDosModelos(c: ConferenciaPorModelo, semCusto: boolean, comLote = false, itensDaNota?: ItemDaNota[] | null): ItemDosModelos[] {
  const o: Opcoes = { semCusto, comLote, linhasDaNota: itensDaNota ? new Map(itensDaNota.map((i) => [i.n, i])) : undefined };
  const itens: ItemDosModelos[] = [];
  for (const m of c.modelos) {
    // A linha que ainda não diz qual chegou fica de fora até a resposta.
    if (m.foraDaEntrada || esperaResposta(m)) continue;
    const chegou = m.celulas.filter((x) => x.quantidade > 0);
    if (!chegou.length) continue;
    if (m.tipo === "soltos") for (const x of chegou) itens.push(itemSimples(m, x, o));
    else if (m.tipo === "unico") itens.push(itemSimples(m, chegou[0], o));
    else if (m.tipo === "novo" && (m.naoAgrupado || c.semAgrupar)) for (const x of chegou) itens.push(itemSimples(m, x, o));
    else itens.push(itemComGrade(m, o));
  }
  return itens;
}

function base(m: Modelo, cels: Celula[], o: Opcoes): Omit<ItemDosModelos, "corpo" | "refsDasVariantes" | "refsDasNovas" | "ref" | "produtoId" | "novo" | "variantes" | "codigoDaVariante"> {
  const quantidade = r3(cels.reduce((s, x) => s + x.quantidade, 0));
  let valor = 0, comCusto = 0;
  for (const x of cels) { const v = custoDe(x, o); if (v !== null) { valor += v * x.quantidade; comCusto += x.quantidade; } }
  const linhas = cels.flatMap((x) => x.linhasDaNota);
  return {
    modeloId: m.id, n: linhas.length ? Math.min(...linhas) : 0, descricao: nomeDe(m), quantidade,
    custo: comCusto > 0 ? r2(valor / comCusto) : null, codigoFornecedor: cels.find((x) => x.codigoFornecedor)?.codigoFornecedor || null,
  };
}

/** Uma célula = um produto: linha única, produto solto da loja ou "não agrupar". */
function itemSimples(m: Modelo, c: Celula, o: Opcoes): ItemDosModelos {
  const produtoId = m.tipo === "soltos" ? c.produtoId : m.produtoId;
  const custo = custoDe(c, o);
  const lote = lido(c.lote, o.comLote);
  const preco = c.preco ?? m.preco, minimo = c.minimo ?? m.minimo;
  const corpo: Corpo = {};
  let novo: ItemDosModelos["novo"] = null;
  if (produtoId) {
    corpo.product_id = produtoId;
    const muda: Corpo = {};
    if (m.tipo === "unico") {
      if (m.original && nomeDe(m) !== m.original.nome) muda.name = nomeDe(m);
      if (preco !== null && preco !== (m.original ? m.original.preco : null)) muda.price = preco;
      if (minimo !== (m.original ? m.original.minimo : null)) muda.stock_min = minimo;
    } else {
      if (preco !== null) muda.price = preco;
      if (minimo !== null) muda.stock_min = minimo;
    }
    if (c.ncmOrigem === "manual") { muda.ncm = c.ncm; muda.cest = c.cest; }
    if (Object.keys(muda).length) corpo.product_changes = muda;
  } else {
    const nome = m.tipo === "unico" ? nomeDe(m)
      : m.nome.trim() === m.nomeOriginal && c.descricao ? c.descricao.replace(/\s+/g, " ").trim()
        : [nomeDe(m), m.cores.find((x) => x.id === c.corId)?.nome, c.tamanho].filter(Boolean).join(" ");
    novo = { name: nome, price: Number(preco) || 0 };
    if (m.categoria && m.categoria.trim()) novo.category = m.categoria.trim();
    if (c.ncm) novo.ncm = c.ncm;
    if (c.barras) novo.barcode = c.barras;
    // Código interno da loja: o da linha única, ou o da peça que entra sozinha.
    const sku = limparCodigoInterno(m.tipo === "unico" ? m.codigoInterno : c.codigoInterno);
    if (sku) novo.sku = sku;
    corpo.new_product = { ...novo, ...(c.cest ? { cest: c.cest } : {}), ...(minimo ? { stock_min: minimo } : {}) };
  }
  corpo.quantity = r3(c.quantidade);
  Object.assign(corpo, lote);
  if (custo !== null) corpo.unit_cost = custo;
  const detalhe = custo !== null ? detalheDe([c], o) : null;
  if (detalhe) corpo.cost_detail = detalhe;
  if (c.codigoFornecedor) corpo.supplier_code = c.codigoFornecedor;
  return {
    ...base(m, [c], o), descricao: novo ? novo.name : c.descricao || nomeDe(m), custo, produtoId, novo, variantes: null, codigoDaVariante: null, ...lote,
    corpo, refsDasVariantes: [], refsDasNovas: [], ref: refDe(m, c),
  };
}

function itemComGrade(m: Modelo, o: Opcoes): ItemDosModelos {
  const daLoja = new Map((m.grade || []).map((v) => [v.id, v]));
  const corDe = new Map(m.cores.map((x) => [x.id, x]));
  const variants: Corpo[] = [], novas: Corpo[] = [];
  const refsDasVariantes: RefDaCelula[] = [], refsDasNovas: RefDaCelula[] = [];
  const entram: Celula[] = [];
  for (const c of m.celulas) {
    // "Chegou mais de um" mostra a grade inteira: a cor ou o tamanho novo que ficou com 0 não se cria.
    const semPeca = !!m.distribuicao && !(c.quantidade > 0);
    if (semPeca && !c.variantId) continue;
    const custo = custoDe(c, o);
    const comum: Corpo = { quantity: r3(c.quantidade), ...(c.quantidade > 0 ? lido(c.lote, o.comLote) : {}), ...(custo !== null ? { unit_cost: custo } : {}) };
    const cor = c.corId ? corDe.get(c.corId) : undefined;
    if (c.variantId) {
      const v = daLoja.get(c.variantId);
      // Sem peça, o NCM que só herdou dos vizinhos não vai para a loja.
      const changes = mudancasDaVariante(semPeca && v && c.ncmOrigem !== "manual" ? { ...c, ncm: v.ncm, cest: v.cest } : c, cor ? cor.nome : null, v);
      if (!(c.quantidade > 0) && !changes) continue;
      variants.push({ variant_id: c.variantId, ...comum, ...(changes ? { changes } : {}) });
      refsDasVariantes.push(refDe(m, c));
    } else {
      const v: Corpo = {};
      if (cor) { v.color_name = cor.nome.trim(); if (cor.hex) v.color_hex = cor.hex; }
      if (c.tamanho) v.size = c.tamanho;
      Object.assign(v, comum);
      if (c.barras) v.barcode = c.barras;
      // Um código para várias cores e tamanhos é do produto, não de um deles.
      if (c.codigoFornecedor && !m.distribuicao) v.supplier_code = c.codigoFornecedor;
      if (c.ncm) { v.ncm = c.ncm; if (c.cest) v.cest = c.cest; v.ncm_origem = c.ncmOrigem || "nota"; }
      if (c.preco !== null) v.price = c.preco;
      if (c.minimo !== null) v.stock_min = c.minimo;
      novas.push(v);
      refsDasNovas.push(refDe(m, c));
    }
    entram.push(c);
  }
  const b = base(m, entram, o);
  const corpo: Corpo = {};
  let novo: ItemDosModelos["novo"] = null;
  if (m.produtoId) {
    corpo.product_id = m.produtoId;
    if (variants.length) corpo.variants = variants;
    if (novas.length) corpo.new_variants = novas;
    const muda: Corpo = {};
    if (m.original) {
      if (nomeDe(m) !== m.original.nome) muda.name = nomeDe(m);
      if (m.preco !== null && m.preco !== m.original.preco) muda.price = m.preco;
      if (m.minimo !== m.original.minimo) muda.stock_min = m.minimo;
    }
    if (Object.keys(muda).length) corpo.product_changes = muda;
    if (b.codigoFornecedor) corpo.supplier_code = b.codigoFornecedor;
  } else {
    novo = { name: nomeDe(m), price: Number(m.preco) || 0 };
    if (m.categoria && m.categoria.trim()) novo.category = m.categoria.trim();
    const sku = limparCodigoInterno(m.codigoInterno);
    if (sku) novo.sku = sku;
    // O NCM do produto vale para o tamanho que não tem o seu. Com tamanho
    // pendente, o produto vai sem: senão o pendente usaria o NCM do outro lado.
    const pendente = m.celulas.some((c) => !c.ncm);
    const dono = pendente ? null : maisUsado(m.celulas);
    if (dono) novo.ncm = dono.ncm!;
    corpo.new_product = { ...novo, ...(dono && dono.cest ? { cest: dono.cest } : {}), ...(m.minimo ? { stock_min: m.minimo } : {}) };
    corpo.new_variants = novas;
  }
  const detalhe = detalheDe(entram.filter((c) => c.quantidade > 0), o);
  if (detalhe) corpo.cost_detail = detalhe;
  return {
    ...b, produtoId: m.produtoId, novo,
    variantes: variants.length ? variants.map((v) => ({ variant_id: String(v.variant_id), quantity: Number(v.quantity) })) : null,
    codigoDaVariante: null, corpo, refsDasVariantes, refsDasNovas, ref: null,
  };
}

function maisUsado(cs: Celula[]): Celula | null {
  const n = new Map<string, number>();
  let melhor: Celula | null = null;
  for (const c of cs) {
    if (!c.ncm) continue;
    n.set(c.ncm, (n.get(c.ncm) || 0) + 1);
    if (!melhor || n.get(c.ncm)! > n.get(melhor.ncm!)!) melhor = c;
  }
  if (!melhor || melhor.cest) return melhor;
  return cs.find((c) => c.ncm === melhor!.ncm && c.cest) || melhor;
}

/** Só o que ficou diferente do que a loja tem; null = nada. */
function mudancasDaVariante(c: Celula, cor: string | null, v: VarianteDaLoja | undefined): Corpo | null {
  if (!v) return null;
  const m: Corpo = {};
  if (cor && cor.trim() !== v.cor) m.color_name = cor.trim();
  if (c.tamanho && c.tamanho !== v.tamanho) m.size = c.tamanho;
  if (c.barras !== v.barras) m.barcode = c.barras;
  if (c.preco !== v.preco) m.price = c.preco;
  if (c.minimo !== v.minimo) m.stock_min = c.minimo;
  if (c.ncm !== v.ncm || c.cest !== v.cest) {
    // NCM novo leva sempre o CEST dele (null limpa o do NCM antigo).
    if (c.ncm !== v.ncm) m.ncm = c.ncm;
    m.cest = c.cest;
    m.ncm_origem = c.ncmOrigem || "manual";
  }
  return Object.keys(m).length ? m : null;
}

const variacoesDe = (i: ItemDosModelos) => i.refsDasVariantes.length + i.refsDasNovas.length;

/** Sem fornecedor não há de quem guardar o código. */
function semCodigo(corpo: Corpo): Corpo {
  const { supplier_code: _s, ...resto } = corpo;
  if (Array.isArray(resto.new_variants)) resto.new_variants = resto.new_variants.map(({ supplier_code: _c, ...v }: Corpo) => v);
  return resto;
}

/** Partes de até 300 itens e 1.500 variações, sem quebrar um modelo, cada uma com a sua chave. */
export function partesDosModelos(
  itens: ItemDosModelos[],
  cab: CabecalhoDaEntrada,
  maxItens = MAX_LINHAS_POR_PARTE,
  maxVariacoes = MAX_VARIACOES_POR_PARTE,
): ParteDosModelos[] {
  const partes: ItemDosModelos[][] = [];
  let variacoes = 0;
  for (const i of itens) {
    const n = variacoesDe(i);
    const atual = partes[partes.length - 1];
    if (!atual || atual.length >= maxItens || variacoes + n > maxVariacoes) { partes.push([i]); variacoes = n; } else { atual.push(i); variacoes += n; }
  }
  return partes.map((p, k) => {
    const [{ corpo }] = montarCorpos(p, { ...cab, chave: chaveDaParte(cab.chave, k, partes.length) }, p.length);
    return { itens: p, corpo: { ...corpo, items: p.map((x) => (cab.fornecedorId ? x.corpo : semCodigo(x.corpo))) } };
  });
}

/**
 * Os erros do 400 LINHAS_COM_ERRO, cada um na célula (ou no modelo) dele. O
 * servidor diz a variação por `variant_id` ou `new_variant` (posição em new_variants).
 */
export function errosDosModelos(erro: any, parte: ParteDosModelos): ErroNoModelo[] {
  const lines = erro && erro.data && Array.isArray(erro.data.lines) ? erro.data.lines : [];
  const out: ErroNoModelo[] = [];
  for (const l of lines) {
    const it = l && parte.itens[Number(l.index)];
    if (!it || !l.error) continue;
    let ref: RefDaCelula | null | undefined = it.ref;
    if (l.variant_id) {
      const k = ((it.corpo.variants as Corpo[] | undefined) || []).findIndex((v) => String(v.variant_id).toLowerCase() === String(l.variant_id).toLowerCase());
      ref = it.refsDasVariantes[k];
    } else if (Number.isInteger(l.new_variant)) ref = it.refsDasNovas[l.new_variant];
    out.push({ ...(ref || { modeloId: it.modeloId }), texto: String(l.error) });
  }
  return out;
}
