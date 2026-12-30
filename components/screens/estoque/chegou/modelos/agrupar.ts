// ============================================================
// AURA. — Nota com cores e tamanhos: juntar as linhas em modelos (28/12/2026)
//
// Regras:
//   - na dúvida, não junta: a mesma cor e tamanho com dois códigos de barras
//     diferentes segue como produto único, igual a hoje;
//   - linha sem par, com cor e tamanho lidos, numa nota que tem grade: entra
//     como produto com uma cor e um tamanho (30/12/2026), para a próxima nota
//     juntar a ela; sem cor ou sem tamanho, ou em nota sem grade, segue única;
//   - nenhuma linha se perde: a soma das células é a da nota;
//   - produto que a loja já tem com cores e tamanhos recebe a entrada na grade;
//     produtos soltos (um por tamanho) continuam soltos e recebem cada um o seu;
//   - "2" e "2T" nunca se juntam sozinhos: vira pergunta;
//   - o NCM é o da nota, por tamanho; tamanho sem NCM herda do mesmo lado
//     (bebê ou infantil) e, sem ninguém do mesmo lado, fica pendente.
// ============================================================
import { acharProduto, indexarProdutos, loteDaLinha, normalizarBarras, normalizarNome, type ComoAchou, type ParDaLinha } from "../chegouRegras";
import { nameToHex } from "@/utils/colorNames";
import { nomeDaCorPelosAtributos } from "@/utils/nomeDaCor";
import { chaveDoNome, corPeloNome } from "@/utils/paletaDeCores";
import type {
  Celula, ConferenciaPorModelo, CorDoModelo, FonteDaConferencia, ItemDoModeloNaNota, Modelo, OpcoesDeAgrupar, OrigemDoNcm, Papel, Pergunta,
  ProdutoComGrade, RegrasDoFornecedor, VarianteDaLoja,
} from "./tipos";
import { lerComLugar, outrasLeituras, type LinhaLida } from "./lerLinha";
import { OPCAO_NOVA, OPCAO_VARIOS } from "./tipos";
import { emFrase } from "./palavras";
import { chaveDoTamanho, ladoDoTamanho, ordenarGrade, tamanhosParecidos } from "./tamanhos";
import { montarConferencia, r2, r3 } from "./resumir";

export const MAX_CORES = 30;
export const MAX_TAMANHOS = 30;

/** A nota em modelos. `regras` é o que o servidor devolveu (null = nenhuma). */
export function agruparNota(
  itens: ItemDoModeloNaNota[],
  produtosDaLoja: ProdutoComGrade[] | null | undefined,
  regras: RegrasDoFornecedor | Record<string, unknown> | null | undefined,
  opcoes: OpcoesDeAgrupar = {},
): ConferenciaPorModelo {
  const fonte: FonteDaConferencia = { itens, indice: indexarProdutos(produtosDaLoja), regras: regrasLidas(regras), opcoes };
  return montarConferencia(montarModelos(fonte), fonte, false, { passos: [] });
}

/** Produtos com cores e tamanhos que a nota achou e cuja grade ainda não veio: buscar e agrupar de novo. */
export function produtosSemGradeLida(c: ConferenciaPorModelo): string[] {
  return Array.from(new Set(c.modelos.filter((m) => m.tipo === "grade" && m.produtoId && !m.grade).map((m) => m.produtoId!)));
}

/** Os produtos com as grades buscadas (id do produto → grade). */
export function comAsGrades(produtos: ProdutoComGrade[], grades: Record<string, VarianteDaLoja[]>): ProdutoComGrade[] {
  return produtos.map((p) => (grades[p.id] ? { ...p, grade: grades[p.id] } : p));
}

const ATRIBUTO_DE_TAMANHO = /^(tamanho|size|tam\.?|numero|num|numeracao|medida|variacao|n)$/;
const HEX = /^#[0-9a-f]{6}$/i;

/** As variantes de um produto (GET /products/variants ou /:pid/variants) no formato da grade. */
export function gradeDaResposta(variants: any[] | null | undefined): VarianteDaLoja[] {
  const num = (v: any): number | null => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));
  const txt = (v: any): string | null => { const t = v === null || v === undefined ? "" : String(v).trim(); return t || null; };
  return (variants || []).filter((v) => v && v.id && v.is_active !== false).map((v): VarianteDaLoja => {
    const atributos: any[] = Array.isArray(v.attributes) ? v.attributes : [];
    const valor = (a: any) => txt(a && (a.value ?? a.v));
    const tam = txt(v.size) || valor(atributos.find((a) => ATRIBUTO_DE_TAMANHO.test(chaveDoNome(a && (a.attribute ?? a.attribute_name ?? a.name)))));
    const doHex = [txt(v.color), ...atributos.map(valor)].find((x) => !!x && HEX.test(x)) || null;
    return {
      id: String(v.id), cor: txt(nomeDaCorPelosAtributos(v)), hex: doHex, tamanho: tam, estoque: num(v.stock_qty) || 0, barras: txt(v.barcode),
      preco: num(v.price_override), minimo: num(v.stock_min), ncm: ncmValido(v.ncm), cest: txt(v.cest),
      ncmOrigem: ["nota", "herdado", "manual"].includes(v.ncm_origem) ? v.ncm_origem : null,
    };
  });
}

// ── Regras do fornecedor ─────────────────────────────────────

const PAPEIS = new Set<Papel>(["nome", "cor", "tamanho", "codigo", "ignorar"]);
const LUGARES = new Set(["comeco", "fim", "antes_codigo", "depois_codigo", "meio"]);

function textos(x: unknown): Record<string, string> | undefined {
  if (!x || typeof x !== "object" || Array.isArray(x)) return undefined;
  const o: Record<string, string> = {};
  for (const [k, v] of Object.entries(x as object)) if (typeof v === "string" && v.trim() && k) o[k] = v.trim().slice(0, 200);
  return Object.keys(o).length ? o : undefined;
}

/** O servidor guarda sem interpretar: aqui entra só o que tem a forma certa. */
export function regrasLidas(x: unknown): RegrasDoFornecedor {
  const r: RegrasDoFornecedor = { versao: 1 };
  if (!x || typeof x !== "object" || Array.isArray(x)) return r;
  const e = x as Record<string, any>;
  if (e.versao !== undefined && e.versao !== 1) return r;
  const palavras = textos(e.palavras);
  if (palavras) {
    const p: Record<string, Papel> = {};
    for (const k of Object.keys(palavras)) if (PAPEIS.has(palavras[k] as Papel)) p[k] = palavras[k] as Papel;
    if (Object.keys(p).length) r.palavras = p;
  }
  if (Array.isArray(e.formas)) {
    const f = e.formas.filter((y: any) => y && typeof y.forma === "string" && LUGARES.has(y.lugar) && PAPEIS.has(y.papel))
      .map((y: any) => ({ forma: y.forma, lugar: y.lugar, papel: y.papel }));
    if (f.length) r.formas = f;
  }
  if (LUGARES.has(e.lugarDoTamanho)) r.lugarDoTamanho = e.lugarDoTamanho;
  if (e.numeroNaEstampa === "sim" || e.numeroNaEstampa === "nao") r.numeroNaEstampa = e.numeroNaEstampa;
  for (const k of ["tamanhos", "cores", "nomes"] as const) { const t = textos(e[k]); if (t) r[k] = t; }
  return r;
}

/** O que mais modelos responderam sobre o número da estampa: um modelo diferente não muda a regra do fornecedor. */
export function respostaDaEstampa(modelos: Modelo[]): "sim" | "nao" | null {
  let sim = 0, nao = 0;
  for (const m of modelos) for (const p of m.perguntas) if (p.tipo === "estampa") { if (p.resposta === "sim") sim++; if (p.resposta === "nao") nao++; }
  return sim || nao ? (sim >= nao ? "sim" : "nao") : null;
}

const TETO_DAS_REGRAS = 19000; // o servidor aceita até 20 KB

/** O jeito deste fornecedor, para o PUT /products/supplier-reading. */
export function regrasParaGuardar(c: ConferenciaPorModelo): RegrasDoFornecedor {
  const r: RegrasDoFornecedor = { ...c.fonte.regras, versao: 1 };
  const tamanhos = { ...(r.tamanhos || {}) }, cores = { ...(r.cores || {}) }, nomes = { ...(r.nomes || {}) };
  const juntar = (o: Record<string, string>, k: string, v: string) => { delete o[k]; o[k] = v; }; // o mais novo por último
  for (const m of c.modelos) {
    const comNumero = new Set<string>();
    for (const p of m.perguntas) {
      const g = p.guardado || {};
      if (p.tipo === "estampa") {
        for (const x of Object.values(g.cores || {})) { comNumero.add(x.com); comNumero.add(x.sem); }
      }
      if ((p.tipo === "tamanho" || (p.tipo === "tamanho_nota" && m.produtoId)) && g.de && g.para && p.resposta) juntar(tamanhos, chaveDoTamanho(g.de), p.resposta === "mesmo" ? g.para : g.de);
    }
    if (m.tipo === "unico" || m.foraDaEntrada) continue;
    for (const cor of m.cores) {
      // "BRANCO" que virou "Off white" vale só neste modelo; "AZ MAR" ou "SELVA" vale para o fornecedor.
      if (!cor.lida || comNumero.has(cor.nome) || corPeloNome(cor.lida)) continue;
      const deAntes = c.fonte.regras.cores?.[cor.lida];
      if (cor.nome !== (deAntes || cor.nomeLido)) juntar(cores, cor.lida, cor.nome);
    }
    const lido = m.chaveDoNome;
    if (lido && m.tipo !== "soltos" && normalizarNome(m.nome) && normalizarNome(m.nome) !== normalizarNome(lido)) juntar(nomes, lido, m.nome.trim());
  }
  const estampa = respostaDaEstampa(c.modelos);
  if (estampa) r.numeroNaEstampa = estampa;
  if (!r.lugarDoTamanho) {
    const { lugarDoTamanho } = lerComLugar(c.fonte.itens, c.fonte.regras);
    if (lugarDoTamanho) r.lugarDoTamanho = lugarDoTamanho;
  }
  const guardar = { tamanhos, cores, nomes };
  for (const k of ["tamanhos", "cores", "nomes"] as const) if (Object.keys(guardar[k]).length) r[k] = guardar[k]; else delete r[k];
  // Passou do teto: saem os mais antigos, primeiro os nomes.
  for (const k of ["nomes", "cores", "palavras"] as const) {
    while (r[k] && tamanhoEmBytes(r) > TETO_DAS_REGRAS) {
      const ks = Object.keys(r[k]!);
      const fica = ks.slice(Math.max(1, Math.ceil(ks.length / 4)));
      if (!fica.length) { delete r[k]; break; }
      (r as any)[k] = Object.fromEntries(fica.map((x) => [x, (r as any)[k][x]]));
    }
  }
  return r;
}
function tamanhoEmBytes(x: unknown): number {
  return encodeURIComponent(JSON.stringify(x)).replace(/%[0-9A-F]{2}/g, "_").length;
}

// ── Peças de apoio ───────────────────────────────────────────

export function ncmValido(v: unknown): string | null {
  const d = String(v === null || v === undefined ? "" : v).replace(/\D/g, "");
  return d.length === 8 && !/^0+$/.test(d) ? d : null;
}

/** A mesma cor? "Azul-marinho" e "AZUL MARINHO"; "Branca" e "Branco" (apelido da paleta). */
function chaveDaCor(nome: string | null | undefined): string {
  const p = corPeloNome(nome);
  return p ? chaveDoNome(p.nome) : chaveDoNome(nome);
}

export function hexDaCor(nome: string): string | null {
  const h = nameToHex(nome);
  return h ? h.toUpperCase() : null;
}

/** Duas cores do modelo nunca têm o mesmo hex: a segunda fica sem (o servidor escolhe pelo nome). */
export function hexSemRepetir(cores: CorDoModelo[]): CorDoModelo[] {
  const usados = new Set<string>();
  let mudou = false;
  const out = cores.map((c) => {
    if (!c.hex) return c;
    const h = c.hex.toUpperCase();
    if (!usados.has(h)) { usados.add(h); return c; }
    mudou = true;
    return { ...c, hex: null };
  });
  return mudou ? out : cores;
}

/** O CEST vem de onde veio o NCM; o do outro só serve quando os dois NCMs são iguais. */
const cestDoNcm = (dono: { ncm: string | null; cest: string | null }, outro: { ncm: string | null; cest: string | null }): string | null =>
  !dono.ncm ? null : dono.cest || (outro.ncm === dono.ncm ? outro.cest : null);

/** Duas linhas na mesma célula: vale o NCM da lojista, depois o da nota, depois o herdado. */
function fiscalJunto(a: Celula, b: Celula): Pick<Celula, "ncm" | "cest" | "ncmOrigem"> {
  const peso = (c: Celula) => (!c.ncm ? 0 : c.ncmOrigem === "manual" ? 3 : c.ncmOrigem === "herdado" ? 1 : 2);
  const [dono, outro] = peso(b) > peso(a) ? [b, a] : [a, b];
  return { ncm: dono.ncm, cest: cestDoNcm(dono, outro), ncmOrigem: dono.ncmOrigem };
}

/** Soma várias linhas na mesma célula. */
export function somarCelulas(a: Celula, b: Celula): Celula {
  const quantidadeDaNota = r3(a.quantidadeDaNota + b.quantidadeDaNota);
  const medio = (qa: number, ca: number | null, qb: number, cb: number | null): number | null => {
    if (ca === null || cb === null) return ca === null ? cb : ca;
    if (ca === cb || !(qa + qb > 0)) return ca;
    return Math.round(((qa * ca + qb * cb) / (qa + qb)) * 10000) / 10000;
  };
  return {
    ...a,
    quantidade: r3(a.quantidade + b.quantidade), quantidadeDaNota,
    custo: medio(a.quantidade, a.custo, b.quantidade, b.custo),
    custoDaNota: a.linhasDaNota.length && b.linhasDaNota.length
      ? medio(a.quantidadeDaNota, a.custoDaNota, b.quantidadeDaNota, b.custoDaNota)
      : a.linhasDaNota.length ? a.custoDaNota : b.custoDaNota,
    barras: a.barras || b.barras, codigoFornecedor: a.codigoFornecedor || b.codigoFornecedor,
    ...fiscalJunto(a, b),
    preco: a.preco ?? b.preco, minimo: a.minimo ?? b.minimo,
    variantId: a.variantId || b.variantId, estoqueAtual: a.variantId || !b.variantId ? a.estoqueAtual : b.estoqueAtual,
    linhasDaNota: Array.from(new Set(a.linhasDaNota.concat(b.linhasDaNota))), descricao: a.descricao || b.descricao,
    totalDaNota: r2(a.totalDaNota + b.totalDaNota), lote: a.lote || b.lote, ...(a.antesDaLoja || b.antesDaLoja ? { antesDaLoja: a.antesDaLoja || b.antesDaLoja } : {}),
  };
}

/** Células na mesma cor e tamanho viram uma. */
export function somarIguais(celulas: Celula[]): Celula[] {
  const por = new Map<string, Celula>();
  for (const c of celulas) {
    const k = (c.corId || "") + "|" + (c.tamanho || "");
    const ja = por.get(k);
    por.set(k, !ja ? c : ja.variantId || !c.variantId ? somarCelulas(ja, c) : somarCelulas(c, ja));
  }
  return Array.from(por.values());
}

/** Quem ainda não tem NCM herda do mesmo lado; o herdado se refaz quando os outros mudam. */
export function herdarNcm(celulas: Celula[], daLoja?: VarianteDaLoja[] | null): Celula[] {
  if (celulas.every((c) => c.ncm && c.ncmOrigem !== "herdado")) return celulas;
  const tams = Array.from(new Set(celulas.map((c) => c.tamanho).concat((daLoja || []).map((v) => v.tamanho))));
  const contas = new Map<string, Map<string, { n: number; cest: string | null }>>();
  const naNota = new Set(celulas.map((c) => c.variantId).filter(Boolean));
  const outros = (daLoja || []).filter((v) => !naNota.has(v.id));
  for (const c of [...celulas, ...outros]) {
    if (!c.ncm || c.ncmOrigem === "herdado") continue;
    const lado = ladoDoTamanho(c.tamanho, tams);
    const m = contas.get(lado) || new Map();
    const x = m.get(c.ncm) || { n: 0, cest: c.cest };
    x.n++;
    x.cest = x.cest || c.cest; // o mesmo NCM em outro tamanho
    m.set(c.ncm, x);
    contas.set(lado, m);
  }
  return celulas.map((c) => {
    if (c.ncm && c.ncmOrigem !== "herdado") return c;
    if (c.ncmOrigem === "manual") return c; // a lojista limpou
    let melhor: string | null = null, n = 0, cest: string | null = null;
    for (const [k, v] of contas.get(ladoDoTamanho(c.tamanho, tams)) || []) if (v.n > n) { melhor = k; n = v.n; cest = v.cest; }
    if (c.ncm === melhor && (melhor ? c.ncmOrigem === "herdado" : !c.ncmOrigem)) return c;
    return { ...c, ncm: melhor, cest: melhor ? cest : null, ncmOrigem: melhor ? "herdado" as const : null };
  });
}

/** Tamanhos em ordem, novos e só as cores e tamanhos que têm célula. */
export function arrumarModelo(m: Modelo): Modelo {
  const corComCelula = new Set(m.celulas.map((c) => c.corId));
  const tams = ordenarGrade(Array.from(new Set(m.celulas.map((c) => c.tamanho).filter((t): t is string => t !== null))));
  const igual = tams.length === m.tamanhos.length && tams.every((t, i) => t === m.tamanhos[i]);
  const cores = m.cores.every((c) => corComCelula.has(c.id)) ? m.cores : m.cores.filter((c) => corComCelula.has(c.id));
  const emDuvida = new Set(m.perguntas.filter((p) => (p.tipo === "tamanho" || p.tipo === "tamanho_nota") && p.resposta === null).map((p) => chaveDoTamanho(p.guardado?.de)));
  const daLoja = m.grade ? new Set(m.grade.map((v) => chaveDoTamanho(v.tamanho))) : null;
  const novos = daLoja ? tams.filter((t) => !daLoja.has(chaveDoTamanho(t)) && !emDuvida.has(chaveDoTamanho(t))) : [];
  return { ...m, tamanhos: igual ? m.tamanhos : tams, cores: hexSemRepetir(cores), tamanhosNovos: novos };
}

export function modeloVazio(id: string, nome: string, m: Partial<Modelo>): Modelo {
  return {
    id, nome, produtoId: null, categoria: null, preco: null, minimo: null, cores: [], tamanhos: [], celulas: [], perguntas: [], leitura: [],
    foraDaEntrada: false, situacao: "pronto", tipo: "novo", achadoPor: null, tamanhosNovos: [], grade: null, naoAgrupado: false,
    separado: null, juntado: null, nomeOriginal: nome, original: null, ...m,
  };
}

const positivo = (v: unknown): number | null => (Number(v) > 0 ? Number(v) : null);
export const doProduto = (p: ProdutoComGrade) => ({
  produtoId: p.id, preco: positivo(p.price), minimo: positivo(p.minStock), categoria: p.category || null,
  original: { nome: p.name, preco: positivo(p.price), minimo: positivo(p.minStock) },
});
const temGrade = (p: ProdutoComGrade) => !!p.has_variants || !!(p.grade && p.grade.length);

/** A célula com o que a loja já tem naquela cor e tamanho. */
export function ligarNaVariante(c: Celula, v: VarianteDaLoja): Celula {
  const daNota = c.ncmOrigem === "nota" && c.ncm;
  // A nota troca o herdado e o vazio; o resto a loja já tinha e fica (igual ao servidor).
  const fica = !!v.ncm && (v.ncmOrigem !== "herdado" || !daNota);
  return {
    ...c, variantId: v.id, estoqueAtual: v.estoque, barras: v.barras || c.barras, preco: v.preco, minimo: v.minimo,
    ncm: fica ? v.ncm : c.ncm, cest: fica ? cestDoNcm(v, c) : cestDoNcm(c, v), ncmOrigem: fica ? v.ncmOrigem || "nota" : c.ncmOrigem,
    antesDaLoja: { barras: c.barras, ncm: c.ncm, cest: c.cest, ncmOrigem: c.ncmOrigem },
  };
}

/** A célula sem a ligação com a grade: volta o que era da nota, fica o que a lojista digitou. */
export function desligar(m: Pick<Modelo, "grade">, c: Celula): Celula {
  if (!c.variantId) return c;
  const v = (m.grade || []).find((x) => x.id === c.variantId);
  const era = c.antesDaLoja || { barras: null, ncm: null, cest: null, ncmOrigem: null };
  const { antesDaLoja: _a, ...resto } = c;
  const ncmDaLoja = !!v && c.ncm === v.ncm && c.ncmOrigem === (v.ncmOrigem || "nota");
  return {
    ...resto, variantId: null, estoqueAtual: 0, barras: v && c.barras === v.barras ? era.barras : c.barras,
    preco: v && c.preco === v.preco ? null : c.preco, minimo: v && c.minimo === v.minimo ? null : c.minimo,
    ...(ncmDaLoja ? { ncm: era.ncm, cest: era.cest, ncmOrigem: era.ncmOrigem } : {}),
  };
}

/** "Qual cor e tamanho chegou?" */
export function perguntaDaVariante(grade: VarianteDaLoja[], descricao: string | null, quantidade: number): Pergunta {
  // Grade vazia: não se sabe, valem os dois.
  const cor = !grade.length || grade.some((v) => v.cor), tamanho = !grade.length || grade.some((v) => v.tamanho);
  const os = grade.map((v) => ({ id: v.id, rotulo: rotuloDaVariante(v) }));
  return {
    id: "variante", tipo: "variante", texto: cor === tamanho ? "Qual cor e tamanho chegou?" : cor ? "Qual cor chegou?" : "Qual tamanho chegou?",
    apoio: descricao ? 'A nota só diz "' + descricao.trim() + '".' : null,
    opcoes: comOpcaoVarios([...os, { id: OPCAO_NOVA, rotulo: "Outra cor ou tamanho" }], quantidade), resposta: null,
    dito: { ...Object.fromEntries(os.map((o) => [o.id, "Chegou " + o.rotulo + "."])), [OPCAO_NOVA]: "Chegou outra cor ou tamanho.", [OPCAO_VARIOS]: "Chegou mais de um." },
    eixos: { cor, tamanho }, falta: null,
  };
}

/** "Chegou mais de um" só existe quando há o que dividir. As mesmas opções quando nada muda. */
export function comOpcaoVarios(opcoes: Pergunta["opcoes"], quantidade: number): Pergunta["opcoes"] {
  const cabe = quantidade > 1 && opcoes.some((o) => o.id !== OPCAO_NOVA && o.id !== OPCAO_VARIOS);
  if (cabe === opcoes.some((o) => o.id === OPCAO_VARIOS)) return opcoes;
  return cabe ? opcoes.concat({ id: OPCAO_VARIOS, rotulo: "Chegou mais de um" }) : opcoes.filter((o) => o.id !== OPCAO_VARIOS);
}

// ── Montagem ─────────────────────────────────────────────────

type Contexto = {
  fonte: FonteDaConferencia;
  linhas: LinhaLida[];
  pares: Array<ParDaLinha | null>;
  barras: Array<string | null>;
  ids: Set<string>;
  saida: Array<{ n: number; m: Modelo }>;
  /** Peça de uma cor e um tamanho, esperando para saber se a nota é de grade. */
  umaPeca: number[][];
};

function idNovo(ctx: Contexto, base: string): string {
  let id = base.replace(/\s+/g, "-").slice(0, 90), k = 2;
  while (ctx.ids.has(id)) id = base.replace(/\s+/g, "-").slice(0, 90) + "." + k++;
  ctx.ids.add(id);
  return id;
}

function celulaDaLinha(ctx: Contexto, i: number, corId: string | null, tamanho: string | null): Celula {
  const it = ctx.linhas[i].item;
  const custo = Number.isFinite(Number(it.custoUnitario)) ? Number(it.custoUnitario) : null;
  const ncm = ncmValido(it.ncm);
  const qtd = Number(it.quantidade) || 0;
  return {
    corId, tamanho, quantidade: qtd, quantidadeDaNota: qtd, custo, custoDaNota: custo, barras: ctx.barras[i],
    codigoFornecedor: it.codigoFornecedor ? it.codigoFornecedor.trim() || null : null,
    ncm, cest: (ncm && it.cest) || null, ncmOrigem: ncm ? "nota" as OrigemDoNcm : null, preco: null, minimo: null, variantId: null, estoqueAtual: null,
    linhasDaNota: [it.n], produtoId: null, descricao: it.descricao, totalDaNota: Number(it.total) || 0, lote: loteDaLinha(it),
  };
}

const chaveDoLote = (c: Celula) => (c.lote ? c.lote.lote + "|" + c.lote.validade : "");

/** Duas linhas na mesma cor e tamanho são a mesma peça? Código de barras ou do fornecedor diferente = não dá para saber. */
function mesmaPeca(a: Celula, b: Celula): boolean {
  if (chaveDoLote(a) !== chaveDoLote(b)) return false;
  const ba = normalizarBarras(a.barras), bb = normalizarBarras(b.barras);
  if (ba && bb) return ba === bb;
  return !a.codigoFornecedor || !b.codigoFornecedor || a.codigoFornecedor === b.codigoFornecedor;
}

/** Junta as células iguais; devolve também as linhas (índices) que não dá para somar. */
function juntarCelulas(cels: Array<{ i: number; c: Celula }>): { celulas: Celula[]; soltas: number[] } {
  const por = new Map<string, Array<{ i: number; c: Celula }>>();
  for (const x of cels) {
    const k = (x.c.corId || "") + "|" + chaveDoTamanho(x.c.tamanho);
    const g = por.get(k);
    if (g) g.push(x); else por.set(k, [x]);
  }
  const celulas: Celula[] = [], soltas: number[] = [];
  for (const g of por.values()) {
    if (g.every((x) => mesmaPeca(g[0].c, x.c))) { celulas.push(g.map((x) => x.c).reduce(somarCelulas)); continue; }
    // A que já está na grade da loja fica; as outras seguem sozinhas.
    const daLoja = g.filter((x) => x.c.variantId);
    const fica = daLoja.length ? daLoja.filter((x) => mesmaPeca(daLoja[0].c, x.c)) : [];
    if (fica.length) celulas.push(fica.map((x) => x.c).reduce(somarCelulas));
    soltas.push(...g.filter((x) => !fica.includes(x)).map((x) => x.i));
  }
  return { celulas, soltas };
}

function maisComum(comos: Array<ComoAchou | undefined>): ComoAchou {
  for (const k of ["codigo_fornecedor", "codigo_barras"] as const) if (comos.includes(k)) return k;
  return "nome";
}

/** Os modelos da nota, com as perguntas e o que a loja já tem. */
export function montarModelos(fonte: FonteDaConferencia): Modelo[] {
  const { itens, indice, regras, opcoes } = fonte;
  const { linhas } = lerComLugar(itens, regras);

  // Código de barras repetido em peças diferentes não identifica nenhuma delas.
  const quemUsa = new Map<string, Set<string>>();
  const chaves = itens.map((it) => normalizarBarras(it.codigoBarras));
  linhas.forEach((l, i) => {
    const b = chaves[i];
    if (!b) return;
    const s = quemUsa.get(b) || new Set<string>();
    s.add(l.cor || l.tamanho ? [l.chave, l.corEscrita, l.numeroDaCor, l.tamanho].join("|") : normalizarNome(l.item.descricao));
    quemUsa.set(b, s);
  });
  const barras: Array<string | null> = [];
  const pares = itens.map((it, i): ParDaLinha | null => {
    const repetido = !!chaves[i] && quemUsa.get(chaves[i]!)!.size > 1;
    let par = acharProduto(it, indice, opcoes.codigos);
    if (par && repetido && par.como === "codigo_barras" && !temGrade(par.produto)) par = acharProduto({ ...it, codigoBarras: null }, indice, opcoes.codigos);
    if (par && repetido && par.daVariante) par = { ...par, daVariante: false };
    // O código que outro produto da loja já usa travaria a gravação: não vai.
    const donos = chaves[i] ? indice.porBarras.get(chaves[i]!) || [] : [];
    const deOutro = donos.some((d) => !par || d.produto.id !== par.produto.id);
    barras.push(repetido || deOutro ? null : it.codigoBarras ? it.codigoBarras.trim() || null : null);
    return par;
  });

  const ctx: Contexto = { fonte, linhas, pares, barras, ids: new Set(), saida: [], umaPeca: [] };

  // Linha que ficou sem tamanho e sem par: tenta achar o modelo na loja.
  linhas.forEach((l, i) => {
    if (l.tamanho || pares[i]) return;
    for (const outra of outrasLeituras(l.item, regras)) {
      const p = produtoPeloNome(ctx, outra);
      if (p) { linhas[i] = outra; pares[i] = { produto: p, como: "nome", daVariante: false }; return; }
    }
  });

  const daGrade = new Map<string, number[]>();
  const grupos = new Map<string, number[]>();
  linhas.forEach((l, i) => {
    const par = pares[i];
    if (par && temGrade(par.produto)) { empurrar(daGrade, par.produto.id, i); return; }
    if (l.cor || l.tamanho) { empurrar(grupos, l.chave, i); return; }
    unico(ctx, i);
  });

  const irmaosNaLoja = new Map<string, Set<string>>();
  for (const [pid, idx] of daGrade) for (const i of idx) {
    const s = irmaosNaLoja.get(linhas[i].chave) || new Set<string>();
    s.add(pid);
    irmaosNaLoja.set(linhas[i].chave, s);
  }
  for (const [chave, idx] of grupos) {
    const soltos = idx.filter((i) => pares[i]);
    let livres = idx.filter((i) => !pares[i]);
    if (livres.length) {
      // Tamanho ou cor que a loja ainda não tem, de um modelo que ela já tem.
      const irmaos = irmaosNaLoja.get(chave) || new Set<string>();
      const alvo = irmaos.size === 1 ? Array.from(irmaos)[0] : irmaos.size === 0 ? produtoPeloNome(ctx, linhas[livres[0]])?.id : undefined;
      if (alvo) { for (const i of livres) empurrar(daGrade, alvo, i); livres = []; }
    }
    if (soltos.length) modeloDosSoltos(ctx, soltos);
    if (livres.length) modeloNovo(ctx, livres);
  }
  for (const [pid, idx] of daGrade) modeloDaLoja(ctx, pid, idx);
  // Nota de grade (algum modelo com cores e tamanhos): a peça que veio numa cor
  // e num tamanho só já entra com os dois, para a próxima nota juntar a ela.
  // Nota sem grade nenhuma (cosmético, alimento): a linha segue como hoje.
  const deGrade = ctx.saida.some((x) => x.m.tipo !== "unico");
  for (const idx of ctx.umaPeca) if (deGrade) modeloNovo(ctx, idx, true); else for (const i of idx) unico(ctx, i);

  return ctx.saida.sort((a, b) => a.n - b.n).map((x) => x.m);
}

function empurrar(m: Map<string, number[]>, k: string, i: number) {
  const g = m.get(k);
  if (g) g.push(i); else m.set(k, [i]);
}

/** O produto da loja, com cores e tamanhos, que tem este nome (ou o nome que a lojista deu a ele). */
function produtoPeloNome(ctx: Contexto, l: LinhaLida): ProdutoComGrade | null {
  if (!l.chave) return null;
  const chave = normalizarNome(l.chave);
  const dado = ctx.fonte.regras.nomes?.[chave];
  for (const n of [dado ? normalizarNome(dado) : "", chave]) {
    if (!n) continue;
    const ps = (ctx.fonte.indice.porNome.get(n) || []).filter(temGrade);
    if (ps.length === 1) return ps[0];
  }
  return null;
}

function guardar(ctx: Contexto, idx: number[], m: Modelo) {
  const p = m.tipo === "unico" ? m : arrumarModelo({ ...m, celulas: herdarNcm(m.celulas, m.grade) });
  ctx.saida.push({ n: Math.min(...idx), m: p });
}

/** Um produto só, como hoje. */
function unico(ctx: Contexto, i: number) {
  const l = ctx.linhas[i], par = ctx.pares[i];
  const c = celulaDaLinha(ctx, i, null, null);
  const base: Partial<Modelo> = { tipo: "unico", leitura: l.leitura, celulas: [c] };
  if (par) {
    c.estoqueAtual = Number(par.produto.stock) || 0;
    if (par.produto.barcode) c.barras = par.produto.barcode;
    guardar(ctx, [i], modeloVazio(idNovo(ctx, "u:" + l.item.n), par.produto.name, { ...base, ...doProduto(par.produto), achadoPor: par.como }));
    return;
  }
  guardar(ctx, [i], modeloVazio(idNovo(ctx, "u:" + l.item.n), l.item.descricao.replace(/\s+/g, " ").trim(), base));
}

const nomeLido = (ctx: Contexto, l: LinhaLida) => ctx.fonte.regras.nomes?.[normalizarNome(l.chave)] || emFrase(l.nome);

/** As cores das linhas, com o número da estampa; o mesmo nome em dois códigos que se chocam vira duas cores. */
function coresDasLinhas(ctx: Contexto, idx: number[]): { corDe: Map<number, string | null>; cores: CorDoModelo[]; numeros: Record<string, { com: string; sem: string }> } {
  const corDe = new Map<number, string | null>();
  const cores = new Map<string, CorDoModelo>();
  const numeros: Record<string, { com: string; sem: string }> = {};
  // Mesma cor e tamanho com códigos de cor diferentes: são duas cores.
  const codigos = new Map<string, Set<string>>();
  for (const i of idx) {
    const l = ctx.linhas[i];
    if (!l.cor || !l.codigoDaCor) continue;
    const k = l.corEscrita + "|" + (l.numeroDaCor || "") + "|" + chaveDoTamanho(l.tamanho);
    const s = codigos.get(k) || new Set<string>();
    s.add(l.codigoDaCor);
    codigos.set(k, s);
  }
  const chocam = new Set<string>();
  for (const [k, s] of codigos) if (s.size > 1) chocam.add(k.split("|").slice(0, 2).join("|"));
  for (const i of idx) {
    const l = ctx.linhas[i];
    if (!l.cor) { corDe.set(i, null); continue; }
    const escolhida = l.corEscrita ? ctx.fonte.regras.cores?.[l.corEscrita] : undefined;
    const separa = l.codigoDaCor && chocam.has(l.corEscrita + "|" + (l.numeroDaCor || ""));
    const sem = (escolhida || l.cor) + (separa ? " " + l.codigoDaCor : "");
    const com = l.numeroDaCor ? sem + " " + l.numeroDaCor : sem;
    const id = "c:" + chaveDoNome(com).replace(/\s+/g, "-");
    corDe.set(i, id);
    if (cores.has(id)) continue;
    cores.set(id, { id, nome: com, hex: hexDaCor(com), lida: l.corEscrita || undefined, nomeLido: l.cor });
    if (l.numeroDaCor) numeros[id] = { com, sem };
  }
  return { corDe, cores: Array.from(cores.values()), numeros };
}

const listaEscrita = (xs: string[]) => (xs.length < 2 ? xs.join("") : xs.slice(0, -1).join(", ") + " e " + xs[xs.length - 1]);

/** "O número faz parte do nome da estampa?" Só quando tirar o número não mistura duas estampas. */
function perguntaDaEstampa(ctx: Contexto, idx: number[], numeros: Record<string, { com: string; sem: string }>, cores: CorDoModelo[]): Pergunta | null {
  const quantas = new Map<string, number>();
  for (const c of cores) { const s = chaveDoNome(numeros[c.id] ? numeros[c.id].sem : c.nome); quantas.set(s, (quantas.get(s) || 0) + 1); }
  const uteis = Object.fromEntries(Object.entries(numeros).filter(([, x]) => quantas.get(chaveDoNome(x.sem)) === 1));
  const ids = Object.keys(uteis);
  if (!ids.length) return null;
  const exemplos: string[] = [];
  for (const i of idx) {
    const l = ctx.linhas[i];
    const t = l.leitura.filter((p) => p.papel === "cor").map((p) => p.texto).join(" ");
    if (l.numeroDaCor && !exemplos.includes(t)) exemplos.push(t);
  }
  const um = uteis[ids[0]];
  return {
    id: "estampa", tipo: "estampa", texto: "O número faz parte do nome da estampa?",
    apoio: "A nota traz " + listaEscrita(exemplos.slice(0, 2).map((t) => '"' + t + '"')) + ".",
    opcoes: [{ id: "sim", rotulo: "Sim: " + um.com }, { id: "nao", rotulo: "Não: só " + um.sem }],
    resposta: null, dito: { sim: "O número faz parte do nome da estampa.", nao: "O número ficou de fora do nome da estampa." },
    guardado: { cores: uteis },
  };
}

/** Responde com o que a lojista já disse antes para este fornecedor. */
function comRespostaGuardada(m: Modelo, regras: RegrasDoFornecedor): Modelo {
  let out = m;
  for (const p of m.perguntas) {
    if (p.tipo === "estampa" && regras.numeroNaEstampa) out = responderPergunta(out, p.id, regras.numeroNaEstampa);
    if ((p.tipo === "tamanho" || (p.tipo === "tamanho_nota" && m.produtoId)) && p.guardado?.de) {
      const dito = regras.tamanhos?.[chaveDoTamanho(p.guardado.de)];
      if (!dito) continue;
      if (chaveDoTamanho(dito) === chaveDoTamanho(p.guardado.de)) out = responderPergunta(out, p.id, "outro");
      else if (chaveDoTamanho(dito) === chaveDoTamanho(p.guardado.para)) out = responderPergunta(out, p.id, "mesmo");
    }
  }
  return out;
}

function modeloNovo(ctx: Contexto, idx: number[], umaPecaVale = false) {
  const { corDe, cores, numeros } = coresDasLinhas(ctx, idx);
  const { celulas, soltas } = juntarCelulas(idx.map((i) => ({ i, c: celulaDaLinha(ctx, i, corDe.get(i) || null, ctx.linhas[i].tamanho) })));
  for (const i of soltas) unico(ctx, i);
  const dentro = idx.filter((i) => !soltas.includes(i));
  if (!dentro.length) return;
  // Uma grade não mistura linha com cor e linha sem cor (nem com e sem tamanho).
  const jeitos = new Map<string, number[]>();
  for (const i of dentro) empurrar(jeitos, (corDe.get(i) ? "c" : "") + (ctx.linhas[i].tamanho ? "t" : ""), i);
  if (jeitos.size > 1) { for (const j of jeitos.values()) modeloNovo(ctx, j, umaPecaVale); return; }
  // Uma cor e um tamanho só: com os dois lidos, decide no fim (a nota é de grade?);
  // com um só deles, a linha segue como hoje.
  if (celulas.length < 2 && !umaPecaVale) {
    if (celulas[0] && celulas[0].corId && celulas[0].tamanho) ctx.umaPeca.push(dentro);
    else for (const i of dentro) unico(ctx, i);
    return;
  }
  const usadas = cores.filter((c) => celulas.some((x) => x.corId === c.id));
  if (usadas.length > MAX_CORES) {
    // O servidor aceita 30 cores por produto: o resto vira outro modelo.
    const primeiras = new Set(usadas.slice(0, MAX_CORES).map((c) => c.id));
    modeloNovo(ctx, dentro.filter((i) => primeiras.has(corDe.get(i) || "")), true);
    modeloNovo(ctx, dentro.filter((i) => !primeiras.has(corDe.get(i) || "")), true);
    return;
  }
  const l = ctx.linhas[dentro[0]];
  const nome = nomeLido(ctx, l);
  const perguntas: Pergunta[] = [];
  const est = perguntaDaEstampa(ctx, dentro, numeros, usadas);
  if (est) perguntas.push(est);
  perguntas.push(...perguntasDaNota(celulas));
  guardar(ctx, dentro, comRespostaGuardada(modeloVazio(idNovo(ctx, "n:" + l.chave), nome, {
    tipo: "novo", cores: usadas, celulas, perguntas, leitura: l.leitura, chaveDoNome: normalizarNome(l.chave), categoria: null,
  }), ctx.fonte.regras));
}

/** "2" e "2T" na mesma nota. `para` é o nome que fica. */
export function perguntaDosDois(de: string, para: string): Pergunta {
  const [a, b] = ordenarGrade([de, para]);
  return {
    id: "tamanho_nota:" + a + ":" + b, tipo: "tamanho_nota", texto: "O tamanho " + a + " e o " + b + " da nota são o mesmo tamanho?",
    apoio: "Cada um veio em cores diferentes deste modelo.",
    opcoes: [{ id: "mesmo", rotulo: "É o mesmo: usar " + para }, { id: "outro", rotulo: "São dois tamanhos" }],
    resposta: null, dito: { mesmo: "O " + de + " da nota entra como " + para + ".", outro: "O " + a + " e o " + b + " são tamanhos diferentes." },
    guardado: { de, para },
  };
}

/** As dúvidas de tamanho de um modelo que a loja já tem. */
export function perguntasDeTamanho(celulas: Celula[], grade: VarianteDaLoja[] | null): Pergunta[] {
  const daLoja = Array.from(new Set((grade || []).map((v) => v.tamanho).filter((t): t is string => !!t)));
  const conhecidos = new Set(daLoja.map(chaveDoTamanho));
  const coresDe = (t: string) => new Set(celulas.filter((c) => chaveDoTamanho(c.tamanho) === chaveDoTamanho(t)).map((c) => c.corId));
  const out: Pergunta[] = [], semPar: Celula[] = [];
  for (const t of ordenarGrade(Array.from(new Set(celulas.map((c) => c.tamanho).filter((x): x is string => !!x && !conhecidos.has(chaveDoTamanho(x))))))) {
    const para = daLoja.find((x) => tamanhosParecidos(x, t));
    if (!para) { semPar.push(...celulas.filter((c) => c.tamanho === t)); continue; }
    // Os dois vieram na nota, em cores diferentes: fica o nome que a loja usa.
    const a = coresDe(t), b = coresDe(para);
    out.push(b.size && !Array.from(a).some((x) => b.has(x)) ? perguntaDosDois(t, para) : perguntaDoTamanho(t, para, daLoja));
  }
  return out.concat(perguntasDaNota(semPar));
}

/** "2" numa cor e "2T" em outra, no mesmo modelo novo: podem ser o mesmo tamanho. */
function perguntasDaNota(celulas: Celula[]): Pergunta[] {
  const tams = ordenarGrade(Array.from(new Set(celulas.map((c) => c.tamanho).filter((t): t is string => !!t))));
  const out: Pergunta[] = [];
  for (let a = 0; a < tams.length; a++) for (let b = a + 1; b < tams.length; b++) {
    if (!tamanhosParecidos(tams[a], tams[b])) continue;
    const coresA = new Set(celulas.filter((c) => c.tamanho === tams[a]).map((c) => c.corId));
    // Na mesma cor vieram os dois: são dois tamanhos, sem dúvida.
    if (celulas.some((c) => c.tamanho === tams[b] && coresA.has(c.corId))) continue;
    // Sem nenhum dos dois na loja, fica o que diz mais: o 2T.
    out.push(/T$/.test(tams[a]) && !/T$/.test(tams[b]) ? perguntaDosDois(tams[b], tams[a]) : perguntaDosDois(tams[a], tams[b]));
  }
  return out;
}

/** Cada linha é um produto da loja: um quadro só, e cada um recebe o seu. */
function modeloDosSoltos(ctx: Contexto, idx: number[]) {
  const { corDe, cores } = coresDasLinhas(ctx, idx);
  const por = new Map<string, { i: number[]; c: Celula }>();
  const sobra: number[] = [];
  for (const i of idx) {
    const p = ctx.pares[i]!.produto;
    const c: Celula = { ...celulaDaLinha(ctx, i, corDe.get(i) || null, ctx.linhas[i].tamanho), produtoId: p.id, estoqueAtual: Number(p.stock) || 0 };
    if (p.barcode) c.barras = p.barcode;
    const k = (c.corId || "") + "|" + chaveDoTamanho(c.tamanho);
    const ja = por.get(k);
    if (!ja) { por.set(k, { i: [i], c }); continue; }
    if (ja.c.produtoId === p.id && chaveDoLote(ja.c) === chaveDoLote(c)) { ja.c = somarCelulas(ja.c, c); ja.i.push(i); } else sobra.push(i);
  }
  for (const i of sobra) unico(ctx, i);
  const dentro = Array.from(por.values());
  if (dentro.length < 2) { for (const x of dentro) for (const i of x.i) unico(ctx, i); return; }
  const l = ctx.linhas[dentro[0].i[0]];
  guardar(ctx, dentro.flatMap((x) => x.i), modeloVazio(idNovo(ctx, "s:" + l.chave), nomeLido(ctx, l), {
    tipo: "soltos", cores, celulas: dentro.map((x) => x.c), leitura: l.leitura, chaveDoNome: normalizarNome(l.chave),
    achadoPor: maisComum(idx.map((i) => ctx.pares[i]?.como)),
  }));
}

const rotuloDaVariante = (v: VarianteDaLoja) => [v.cor, v.tamanho].filter(Boolean).join(" · ") || "Sem cor e tamanho";

/** Produto que a loja já tem com cores e tamanhos. */
function modeloDaLoja(ctx: Contexto, pid: string, idx: number[]) {
  const p = ctx.fonte.indice.porId.get(pid) as ProdutoComGrade;
  const grade = p.grade || null;
  const { corDe, cores, numeros } = coresDasLinhas(ctx, idx);
  const semCorNaLoja = !!grade && grade.length > 0 && grade.every((v) => !v.cor);
  const semTamNaLoja = !!grade && grade.length > 0 && grade.every((v) => !v.tamanho);
  const umaCorNaNota = new Set(idx.map((i) => corDe.get(i))).size <= 1;
  const umTamNaNota = new Set(idx.map((i) => chaveDoTamanho(ctx.linhas[i].tamanho))).size <= 1;
  const coresDaLoja = new Map<string, CorDoModelo>();
  for (const v of grade || []) if (v.cor && !coresDaLoja.has(chaveDaCor(v.cor))) coresDaLoja.set(chaveDaCor(v.cor), { id: "c:" + chaveDoNome(v.cor).replace(/\s+/g, "-"), nome: v.cor, hex: v.hex });

  const usadas = new Map<string, CorDoModelo>();
  const cels: Array<{ i: number; c: Celula }> = [];
  const semLeitura: number[] = [];
  const daVariante = (i: number, v: VarianteDaLoja) => {
    const cor = v.cor ? coresDaLoja.get(chaveDaCor(v.cor))! : null;
    if (cor && !usadas.has(cor.id)) usadas.set(cor.id, cor);
    cels.push({ i, c: ligarNaVariante(celulaDaLinha(ctx, i, cor ? cor.id : null, v.tamanho), v) });
  };
  for (const i of idx) {
    const l = ctx.linhas[i];
    const b = normalizarBarras(l.item.codigoBarras);
    const pelaBarra = grade && b && ctx.pares[i]?.daVariante ? grade.find((v) => normalizarBarras(v.barras) === b) : undefined;
    if (pelaBarra) { daVariante(i, pelaBarra); continue; }

    let corNota = cores.find((c) => c.id === corDe.get(i)) || null;
    let tam = l.tamanho;
    if (semCorNaLoja && umaCorNaNota) corNota = null;
    if (semTamNaLoja && umTamNaNota) tam = null;
    // O número da estampa pode não estar no nome que a loja usa.
    const naLoja = corNota ? coresDaLoja.get(chaveDaCor(corNota.nome)) || (numeros[corNota.id] ? coresDaLoja.get(chaveDaCor(numeros[corNota.id].sem)) : undefined) : undefined;
    const candidatas = (grade || []).filter((v) =>
      (corNota ? !!naLoja && !!v.cor && chaveDaCor(v.cor) === chaveDaCor(naLoja.nome) : !v.cor || coresDaLoja.size === 1)
      && (tam ? chaveDoTamanho(v.tamanho) === chaveDoTamanho(tam) : !v.tamanho || new Set(grade!.map((x) => chaveDoTamanho(x.tamanho))).size === 1));
    if (candidatas.length === 1) { daVariante(i, candidatas[0]); continue; }
    if (grade && grade.length && ((!corNota && !semCorNaLoja && coresDaLoja.size > 1) || (!tam && !semTamNaLoja))) { semLeitura.push(i); continue; }
    if (!corNota && !tam && (!grade || !grade.length)) { semLeitura.push(i); continue; }
    if (!corNota && coresDaLoja.size === 1 && !semCorNaLoja) corNota = Array.from(coresDaLoja.values())[0];
    const cor = naLoja ? { ...naLoja, lida: corNota?.lida, nomeLido: corNota?.nomeLido } : corNota;
    if (cor && !usadas.has(cor.id)) usadas.set(cor.id, cor);
    cels.push({ i, c: { ...celulaDaLinha(ctx, i, cor ? cor.id : null, tam), estoqueAtual: 0 } });
  }

  const comum = { ...doProduto(p), tipo: "grade" as const, grade, chaveDoNome: normalizarNome(ctx.linhas[idx[0]].chave) };
  for (const i of semLeitura) {
    // A linha diz só o tamanho (ou só a cor): as que servem vêm primeiro.
    const t = chaveDoTamanho(ctx.linhas[i].tamanho), cor = cores.find((c) => c.id === corDe.get(i));
    const serve = (v: VarianteDaLoja) => (!ctx.linhas[i].tamanho || chaveDoTamanho(v.tamanho) === t) && (!cor || chaveDaCor(v.cor) === chaveDaCor(cor.nome));
    const opcoes = (grade || []).filter(serve).concat((grade || []).filter((v) => !serve(v)));
    guardar(ctx, [i], modeloVazio(idNovo(ctx, "g:" + pid), p.name, {
      ...comum, leitura: ctx.linhas[i].leitura, achadoPor: ctx.pares[i]?.como || "nome", celulas: [{ ...celulaDaLinha(ctx, i, null, null), estoqueAtual: null }],
      perguntas: grade ? [perguntaDaVariante(opcoes, ctx.linhas[i].item.descricao, Number(ctx.linhas[i].item.quantidade) || 0)] : [],
    }));
  }
  if (!cels.length) return;

  const { celulas, soltas } = juntarCelulas(cels);
  // Mesma cor e tamanho em lotes diferentes: outra linha do mesmo produto. Peça diferente: produto único.
  const outroLote = soltas.filter((i) => chaveDoLote(cels.find((x) => x.i === i)!.c) && ctx.pares[i]);
  for (const i of soltas) if (!outroLote.includes(i)) { if (ctx.pares[i]?.produto.id === pid) ctx.pares[i] = null; unico(ctx, i); }
  if (outroLote.length && outroLote.length < idx.length) for (const i of outroLote) modeloDaLoja(ctx, pid, [i]);
  if (!celulas.length) { if (outroLote.length === idx.length) for (const i of outroLote) modeloDaLoja(ctx, pid, [i]); return; }

  const dentro = idx.filter((i) => !soltas.includes(i) && !semLeitura.includes(i));
  const perguntas = perguntasDeTamanho(celulas, grade);
  const novasCores = Object.fromEntries(Object.entries(numeros).filter(([id]) => usadas.has(id) && !Array.from(coresDaLoja.values()).some((c) => c.id === id)));
  const est = perguntaDaEstampa(ctx, dentro, novasCores, Array.from(usadas.values()));
  if (est) perguntas.push(est);
  guardar(ctx, dentro, comRespostaGuardada(modeloVazio(idNovo(ctx, "g:" + pid), p.name, {
    ...comum, cores: Array.from(usadas.values()), celulas, perguntas, leitura: ctx.linhas[dentro[0]].leitura,
    achadoPor: maisComum(dentro.map((i) => ctx.pares[i]?.como)),
  }), ctx.fonte.regras));
}

function perguntaDoTamanho(de: string, para: string, daLoja: string[]): Pergunta {
  const T = /T$/.test(para);
  // "Este modelo já tem 1T, 2T e 3T na sua loja." Só os do mesmo jeito.
  const irmaos = ordenarGrade(daLoja.filter((t) => (T ? /^\d+T$/.test(t) : true))).slice(0, 6);
  return {
    id: "tamanho:" + de, tipo: "tamanho", texto: "O tamanho " + de + " da nota é o " + para + " da sua loja?",
    apoio: "Este modelo já tem " + listaEscrita(irmaos) + " na sua loja. Na nota veio " + de + ".",
    opcoes: [{ id: "mesmo", rotulo: "É o mesmo: somar no " + para }, { id: "outro", rotulo: "É outro: criar o tamanho " + de }],
    resposta: null, dito: { mesmo: "O " + de + " da nota soma no " + para + ".", outro: "O " + de + " entra como tamanho novo." },
    guardado: { de, para },
  };
}

// ── Responder ────────────────────────────────────────────────

/** Troca o tamanho de células do modelo; o que cair na mesma cor e tamanho se soma. */
export function trocarTamanho(m: Modelo, celulas: Celula[], de: string, para: string): Celula[] {
  const out: Celula[] = [];
  const k = chaveDoTamanho(para);
  const jaTem = celulas.find((c) => c.tamanho !== de && chaveDoTamanho(c.tamanho) === k)?.tamanho || (m.grade || []).find((v) => chaveDoTamanho(v.tamanho) === k)?.tamanho || para;
  const fica = { ...m, celulas: celulas.filter((c) => c.tamanho !== de) };
  for (const c of celulas) por(c.tamanho === de ? naGrade(fica, { ...desligar(m, c), tamanho: jaTem }) : c);
  return out;
  function por(c: Celula) {
    const i = out.findIndex((x) => x.corId === c.corId && x.tamanho === c.tamanho);
    if (i < 0) out.push(c); else out[i] = out[i].variantId || !c.variantId ? somarCelulas(out[i], c) : somarCelulas(c, out[i]);
  }
}

/** O nome que a loja já usa para esta cor ("Branca" vira "Branco" se é assim que está lá). */
export function corNaLoja(m: Pick<Modelo, "grade">, nome: string): { nome: string; hex: string | null } | null {
  const v = (m.grade || []).find((x) => !!x.cor && chaveDaCor(x.cor) === chaveDaCor(nome));
  return v ? { nome: v.cor!, hex: v.hex } : null;
}
export function tamanhoNaLoja(m: Pick<Modelo, "grade">, t: string): string {
  return (m.grade || []).find((x) => !!x.tamanho && chaveDoTamanho(x.tamanho) === chaveDoTamanho(t))?.tamanho || t;
}

/** A célula sem variante procura a dela na grade da loja. */
export function naGrade(m: Modelo, c: Celula): Celula {
  if (c.variantId || !m.grade || m.tipo !== "grade") return c;
  const cor = c.corId ? m.cores.find((x) => x.id === c.corId) : null;
  const v = m.grade.find((x) => chaveDoTamanho(x.tamanho) === chaveDoTamanho(c.tamanho) && (cor ? !!x.cor && chaveDaCor(x.cor) === chaveDaCor(cor.nome) : !x.cor));
  // Já é de outra célula, que mudou de nome aqui: esta fica como nova.
  if (!v || m.celulas.some((x) => x.variantId === v.id && (x.corId !== c.corId || x.tamanho !== c.tamanho))) return c;
  return ligarNaVariante(c, v);
}

/** A resposta (ou null, para a pergunta voltar) aplicada ao modelo. "Qual chegou?" é em qualChegou.ts. O mesmo objeto quando nada muda. */
export function responderPergunta(m: Modelo, perguntaId: string, resposta: string | null): Modelo {
  const p = m.perguntas.find((x) => x.id === perguntaId);
  if (!p || p.resposta === resposta || p.tipo === "variante") return m;
  if (resposta !== null && !p.opcoes.some((o) => o.id === resposta)) return m;
  let { cores, celulas } = m;
  const g = { ...(p.guardado || {}) };
  if (p.tipo === "estampa") {
    cores = cores.map((c) => {
      const x = g.cores?.[c.id];
      if (!x) return c;
      const de = resposta === "nao" ? x.com : x.sem, para = resposta === "nao" ? x.sem : x.com;
      // A lojista já tem outra cor com esse nome: as duas ficam como estão.
      if (cores.some((y) => y !== c && chaveDoNome(y.nome) === chaveDoNome(para))) return c;
      return c.nome === de ? { ...c, nome: para, hex: c.hex || hexDaCor(para) } : c;
    });
  }
  if (g.antes) {
    // Volta as células de antes da resposta. A quantidade que a lojista mudou
    // depois dela fica: a diferença vai para a célula que tinha vindo da nota.
    const { antes: eram, depois = [] } = g;
    const nelas = (c: Celula) => depois.includes((c.corId || "") + "|" + (c.tamanho || ""));
    const agora = celulas.filter(nelas);
    // As células já foram juntadas ou separadas depois da resposta: não dá para voltar sem perder peça.
    const linhas = (cs: Celula[]) => cs.flatMap((c) => c.linhasDaNota).sort((x, y) => x - y).join();
    if (linhas(agora) !== linhas(eram)) return m;
    const volta = eram.map((a) => {
      const irmas = eram.filter((x) => x.corId === a.corId);
      const atual = agora.find((x) => x.corId === a.corId);
      if (!atual || (irmas.length > 1 && a.tamanho !== g.de)) return a;
      const quantidade = Math.max(0, r3(a.quantidade + atual.quantidade - irmas.reduce((s, x) => s + x.quantidade, 0)));
      return quantidade === a.quantidade ? a : { ...a, quantidade };
    });
    celulas = somarIguais(celulas.filter((c) => !nelas(c)).concat(volta));
    delete g.antes; delete g.depois;
  }
  if (resposta === "mesmo" && g.de && g.para) {
    const base = { ...m, cores, celulas };
    const depois = trocarTamanho(base, celulas, g.de, g.para);
    const quem = new Set(celulas.filter((c) => c.tamanho === g.de).map((c) => c.corId));
    const para = depois.find((c) => quem.has(c.corId) && chaveDoTamanho(c.tamanho) === chaveDoTamanho(g.para))?.tamanho || g.para;
    g.antes = celulas.filter((c) => quem.has(c.corId) && (c.tamanho === g.de || c.tamanho === para));
    g.depois = Array.from(quem).map((id) => (id || "") + "|" + para);
    celulas = depois;
  }
  const perguntas = m.perguntas.map((x) => (x === p ? { ...p, resposta, guardado: g } : x));
  return arrumarModelo({ ...m, cores, celulas: herdarNcm(celulas, m.grade), perguntas });
}
