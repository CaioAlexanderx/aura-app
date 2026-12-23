// ============================================================
// AURA. — Entrada e conferência de estoque sem internet (card ap-36, 22/12/2026)
//
// Plano Apps Aura, Estoque offline. No app para PC, sem servidor, a entrada
// de mercadoria e a conferência (ajuste) de um produto vão para a fila como
// estoque.entrada e estoque.ajuste. Contrato: Aura-backend
// docs/CONTRACT_SYNC_OFFLINE.md, seção 3 (estoque.*), Aura-backend#1275.
//
// O QUE VAI NA FILA
//   estoque.entrada { product_id, variant_id, delta, custo_unit?, atualizar_custo?,
//                     nota?, supplier_id?, lote?, validade?, nome }
//   estoque.ajuste  { product_id, variant_id, contado, saldo_visto, motivo?, nome }
//   Uma operação por item (produto, ou produto + variante). A entrada da
//   grade inteira (várias cores/tamanhos) vai num lote só: tudo ou nada.
//   O ajuste vai como conferência (contado + saldo_visto): o servidor aplica
//   contado - saldo_visto sobre o saldo de lá, e a venda que chegou no meio
//   fica mantida.
//
// SALDO NA TELA
//   Nada é gravado em `saldos` (a cópia do servidor). O saldo que a tela
//   mostra já soma a fila (vendaLocal.baixasNaFila): a própria linha da fila
//   é a mudança otimista, gravada de uma vez só.
//
// ACESSO (o servidor confere de novo; aqui só não oferece)
//   - Só quem mexe no estoque online (podeMexerNoEstoque, a regra do servidor):
//     "estoque só consulta", `estoque: false` e quem não é da loja ficam fora.
//     Sem saber a permissão (nunca abriu online neste PC), também fora.
//   - Custo só de quem vê custo (podeVerCusto). Quem não vê nunca manda custo.
//   - Só produto desta loja (multi-CNPJ: o compartilhado de outra loja do
//     grupo nem desce para o PC, e o ajuste é só da loja dona).
//   - Cópia desta loja (meta company_id) e licença offline em dia (D4).
//
// PERMISSÃO GUARDADA
//   A tela pede /auth/my-permissions ao servidor. No PC, a resposta é
//   guardada na tabela meta por loja e por login (comandoDasPermissoes), para
//   a tela saber o acesso quando o servidor não responde.
// ============================================================

import type { AdaptadorDoBanco, Comando } from './adaptador';
import { produtoPorId, variantesDoProduto, ProdutoLocal, VarianteLocal } from './buscaLocal';
import { comandoDeEnfileirar, TipoDeOperacao } from './fila';
import { META_LICENCA_EXPIRA } from './licencaLocal';
import { baixasNaFila, componentesDoKitNaHora, ehServico, saldoComFila } from './vendaLocal';
import { podeMexerNoEstoque } from '../../utils/estoqueConsulta';

/** Mesma chave do motor (motor.ts, META_EMPRESA); repetida para não importar o motor. */
const META_EMPRESA = 'company_id';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Teto do servidor (estoqueOffline.js, QTD_MAX). */
const QTD_MAX = 1e6;
const arred3 = (n: number) => Math.round(n * 1000) / 1000;

export class EstoqueForaDaFila extends Error {
  constructor(public motivo: string, mensagem: string) {
    super(mensagem);
    this.name = 'EstoqueForaDaFila';
  }
}

// ------------------------------------------------------------
// Permissão guardada no PC
// ------------------------------------------------------------

const chaveDasPermissoes = (companyId: string, userId: string) => `permissoes:${companyId}:${userId}`;

/** Guarda a resposta de /auth/my-permissions desta loja e deste login. */
export function comandoDasPermissoes(companyId: string, userId: string, permissoes: unknown): Comando {
  return {
    sql: 'INSERT INTO meta (chave, valor) VALUES (?, ?) ON CONFLICT (chave) DO UPDATE SET valor = excluded.valor',
    params: [chaveDasPermissoes(companyId, userId), JSON.stringify(permissoes ?? null)],
  };
}

/** A última resposta de /auth/my-permissions guardada para esta loja e este login, ou null. */
export async function permissoesGuardadas(db: AdaptadorDoBanco, companyId: string, userId: string): Promise<any | null> {
  const r = await db.um<{ valor: string | null }>('SELECT valor FROM meta WHERE chave = ?', [chaveDasPermissoes(companyId, userId)]);
  if (!r || !r.valor) return null;
  try {
    const p = JSON.parse(r.valor);
    return p && typeof p === 'object' ? p : null;
  } catch {
    return null;
  }
}

// ------------------------------------------------------------
// Conferências comuns
// ------------------------------------------------------------

async function lerMeta(db: AdaptadorDoBanco, chave: string): Promise<string | null> {
  const r = await db.um<{ valor: string | null }>('SELECT valor FROM meta WHERE chave = ?', [chave]);
  return r ? r.valor : null;
}

export interface QuemGrava {
  companyId: string;
  userId?: string | null;
  /** Resposta de /auth/my-permissions (do servidor ou guardada). null = não se sabe. */
  permissoes: any;
  agora?: Date;
}

async function conferirLojaEAcesso(db: AdaptadorDoBanco, q: QuemGrava, agora: Date) {
  if (!podeMexerNoEstoque(q.permissoes)) {
    throw new EstoqueForaDaFila('SEM_PERMISSAO', 'Seu acesso não grava estoque.');
  }
  const empresa = await lerMeta(db, META_EMPRESA);
  if (empresa && empresa !== q.companyId) throw new EstoqueForaDaFila('OUTRA_LOJA', 'Os dados deste computador são de outra loja.');
  const expira = await lerMeta(db, META_LICENCA_EXPIRA);
  if (expira && Date.parse(expira) < agora.getTime()) {
    throw new EstoqueForaDaFila('LICENCA_VENCIDA', 'O modo sem internet venceu. Conecte o computador para renovar.');
  }
}

interface ItemConferido {
  produto: ProdutoLocal;
  variante: VarianteLocal | null;
  nome: string;
}

function nomeDoItem(produto: ProdutoLocal, variante: VarianteLocal | null): string {
  const base = String((produto.dados && produto.dados.name) || 'Produto');
  if (!variante) return base.slice(0, 200);
  const v = variante.dados || {};
  const rotulo = [v.color_name, v.sku_suffix].filter(Boolean).join(' ');
  return (rotulo ? `${base} (${rotulo})` : base).slice(0, 200);
}

/** O item está na cópia, é desta loja, tem estoque próprio e bate com a grade? */
async function conferirItem(
  db: AdaptadorDoBanco,
  companyId: string,
  produtoId: string,
  varianteId: string | null | undefined,
  cache: Map<string, VarianteLocal[]>,
): Promise<ItemConferido> {
  if (!UUID.test(String(produtoId)) || (varianteId != null && !UUID.test(String(varianteId)))) {
    throw new EstoqueForaDaFila('ID_INVALIDO', 'Produto inválido.');
  }
  const produto = await produtoPorId(db, String(produtoId));
  if (!produto) throw new EstoqueForaDaFila('PRODUTO_FORA_DA_COPIA', 'Produto que não está no computador.');
  const dono = produto.dados && produto.dados.company_id ? String(produto.dados.company_id) : null;
  if (dono && dono !== companyId) {
    throw new EstoqueForaDaFila('PRODUTO_DE_OUTRA_LOJA', 'O estoque deste produto é de outra loja do grupo.');
  }
  if (ehServico(produto.dados && produto.dados.unit)) throw new EstoqueForaDaFila('SERVICO', 'Serviço não tem estoque.');
  if (componentesDoKitNaHora(produto.dados)) {
    throw new EstoqueForaDaFila('KIT', 'Kit montado na hora não tem estoque próprio: o estoque é dos itens dele.');
  }
  let vs = cache.get(produto.id);
  if (!vs) { vs = await variantesDoProduto(db, produto.id); cache.set(produto.id, vs); }
  let variante: VarianteLocal | null = null;
  if (varianteId) {
    variante = vs.find((v) => v.id === String(varianteId)) || null;
    if (!variante) throw new EstoqueForaDaFila('VARIANTE_FORA_DA_COPIA', 'Variação que não está no computador.');
  } else if (vs.length) {
    throw new EstoqueForaDaFila('GRADE', 'Diga a cor ou o tamanho.');
  }
  return { produto, variante, nome: nomeDoItem(produto, variante) };
}

export interface OperacaoGuardada {
  opId: string;
  deviceSeq: number;
  productId: string;
  variantId: string | null;
  /** O que a operação muda no saldo da tela. */
  delta: number;
}

async function gravarNaFila(
  db: AdaptadorDoBanco,
  tipo: TipoDeOperacao,
  ops: Array<{ payload: Record<string, unknown>; delta: number }>,
  q: QuemGrava,
  agora: Date,
): Promise<OperacaoGuardada[]> {
  const comandos: Comando[] = [];
  const ids: string[] = [];
  for (const o of ops) {
    const { comando, opId } = comandoDeEnfileirar({ tipo, payload: o.payload, userId: q.userId ?? null, feitoEm: agora }, agora);
    comandos.push(comando);
    ids.push(opId);
  }
  // Tudo ou nada: a grade inteira entra, ou nada entra.
  const r = await db.lote(comandos);
  return ops.map((o, i) => ({
    opId: ids[i],
    deviceSeq: Number(r[i] && r[i].ultimoId),
    productId: String(o.payload.product_id),
    variantId: (o.payload.variant_id as string | null) ?? null,
    delta: o.delta,
  }));
}

// ------------------------------------------------------------
// Entrada
// ------------------------------------------------------------

export interface LinhaDaEntrada {
  produtoId: string;
  varianteId?: string | null;
  quantidade: number;
  lote?: string | null;
  validade?: string | null;
}

export interface EntradaOffline extends QuemGrava {
  linhas: LinhaDaEntrada[];
  /** Custo de cada unidade. Só vai se `permissoes` vê custo. */
  custoUnit?: number | null;
  /** false = não mexe no custo do produto (o "usar o custo médio" desmarcado). */
  atualizarCusto?: boolean;
  nota?: string | null;
  supplierId?: string | null;
  /** Quem não vê custo: o custo nunca vai (o servidor tiraria e marcaria CUSTO_NAO_APLICADO). */
  veCusto: boolean;
  /**
   * ap-36b: a chave (Idempotency-Key) da tentativa online que ficou sem
   * resposta. Vai em todas as linhas; se a online gravou, o servidor não soma.
   */
  chaveOnline?: string | null;
}

/** Grava a entrada (uma operação por item) na fila, num lote só. */
export async function entradaLocal(db: AdaptadorDoBanco, e: EntradaOffline): Promise<OperacaoGuardada[]> {
  const agora = e.agora ?? new Date();
  await conferirLojaEAcesso(db, e, agora);
  const linhas = (e.linhas || []).filter((l) => l && Number(l.quantidade) !== 0);
  if (!linhas.length) throw new EstoqueForaDaFila('SEM_QUANTIDADE', 'Diga quantas chegaram.');
  if (e.supplierId != null && !UUID.test(String(e.supplierId))) throw new EstoqueForaDaFila('ID_INVALIDO', 'Fornecedor inválido.');
  const custo = e.veCusto && Number(e.custoUnit) > 0 ? Math.round(Number(e.custoUnit) * 100) / 100 : null;
  const nota = e.nota && String(e.nota).trim() ? String(e.nota).trim().slice(0, 40) : null;
  const cache = new Map<string, VarianteLocal[]>();
  const vistos = new Set<string>();
  const ops: Array<{ payload: Record<string, unknown>; delta: number }> = [];
  for (const l of linhas) {
    const q = Number(l.quantidade);
    if (!Number.isFinite(q) || q <= 0 || q > QTD_MAX) throw new EstoqueForaDaFila('QUANTIDADE', 'Quantidade inválida.');
    const it = await conferirItem(db, e.companyId, l.produtoId, l.varianteId, cache);
    const chave = `${it.produto.id}|${it.variante ? it.variante.id : ''}`;
    if (vistos.has(chave)) throw new EstoqueForaDaFila('ITEM_REPETIDO', 'O mesmo item duas vezes na entrada.');
    vistos.add(chave);
    const payload: Record<string, unknown> = {
      product_id: it.produto.id.toLowerCase(),
      variant_id: it.variante ? it.variante.id.toLowerCase() : null,
      delta: arred3(q),
      nome: it.nome,
    };
    if (custo !== null) {
      payload.custo_unit = custo;
      if (e.atualizarCusto === false) payload.atualizar_custo = false;
    }
    if (nota) payload.nota = nota;
    if (e.supplierId) payload.supplier_id = String(e.supplierId).toLowerCase();
    if (l.lote && String(l.lote).trim()) payload.lote = String(l.lote).trim();
    if (l.validade && String(l.validade).trim()) payload.validade = String(l.validade).trim();
    if (e.chaveOnline && UUID.test(String(e.chaveOnline))) payload.chave_online = String(e.chaveOnline).toLowerCase();
    ops.push({ payload, delta: arred3(q) });
  }
  return gravarNaFila(db, 'estoque.entrada', ops, e, agora);
}

// ------------------------------------------------------------
// Conferência (ajuste)
// ------------------------------------------------------------

export interface LinhaDaConferencia {
  produtoId: string;
  varianteId?: string | null;
  /** Quantas a pessoa contou na prateleira. */
  contado: number;
  /** O saldo que a tela mostrava ao contar. Sem ele: o saldo do PC agora (com a fila). */
  saldoVisto?: number | null;
}

export interface ConferenciaOffline extends QuemGrava {
  linhas: LinhaDaConferencia[];
  motivo?: string | null;
}

/** Saldo que a tela mostra agora (servidor + fila) de um item. null = sem saldo conhecido. */
export async function saldoNoPc(db: AdaptadorDoBanco, produtoId: string, varianteId?: string | null): Promise<number | null> {
  const r = await db.um<{ stock_qty: number | null }>(
    'SELECT stock_qty FROM saldos WHERE produto_id = ? AND variante_id = ?',
    [produtoId, varianteId || ''],
  );
  return saldoComFila(r ? r.stock_qty : null, await baixasNaFila(db), produtoId, varianteId);
}

/**
 * Grava a conferência na fila (estoque.ajuste com contado + saldo_visto), um
 * item por operação, num lote só. Linha em que a contagem bate com o saldo
 * não vai (o servidor nada faria). Nada a ajustar: devolve [].
 */
export async function conferenciaLocal(db: AdaptadorDoBanco, c: ConferenciaOffline): Promise<OperacaoGuardada[]> {
  const agora = c.agora ?? new Date();
  await conferirLojaEAcesso(db, c, agora);
  const motivo = c.motivo && String(c.motivo).trim() ? String(c.motivo).trim().slice(0, 200) : 'conferência';
  const cache = new Map<string, VarianteLocal[]>();
  const vistos = new Set<string>();
  const ops: Array<{ payload: Record<string, unknown>; delta: number }> = [];
  for (const l of c.linhas || []) {
    if (!l) continue;
    const contado = Number(l.contado);
    if (!Number.isFinite(contado) || contado < 0 || contado > QTD_MAX) {
      throw new EstoqueForaDaFila('QUANTIDADE', 'A contagem precisa ser zero ou mais.');
    }
    const it = await conferirItem(db, c.companyId, l.produtoId, l.varianteId, cache);
    const chave = `${it.produto.id}|${it.variante ? it.variante.id : ''}`;
    if (vistos.has(chave)) throw new EstoqueForaDaFila('ITEM_REPETIDO', 'O mesmo item duas vezes na conferência.');
    vistos.add(chave);
    const visto = l.saldoVisto != null && Number.isFinite(Number(l.saldoVisto))
      ? Number(l.saldoVisto)
      : ((await saldoNoPc(db, it.produto.id, it.variante ? it.variante.id : null)) ?? 0);
    const delta = arred3(contado - visto);
    if (delta === 0) continue;
    ops.push({
      payload: {
        product_id: it.produto.id.toLowerCase(),
        variant_id: it.variante ? it.variante.id.toLowerCase() : null,
        contado: arred3(contado),
        saldo_visto: arred3(visto),
        motivo,
        nome: it.nome,
      },
      delta,
    });
  }
  if (!ops.length) return [];
  return gravarNaFila(db, 'estoque.ajuste', ops, c, agora);
}

// ------------------------------------------------------------
// Para a tela
// ------------------------------------------------------------

/** Entradas e ajustes de estoque guardados no PC, esperando subir. */
export async function estoqueGuardado(db: AdaptadorDoBanco): Promise<number> {
  const r = await db.um<{ n: number }>(
    `SELECT COUNT(*) AS n FROM fila WHERE status IN ('pendente', 'adiar') AND tipo IN ('estoque.entrada', 'estoque.ajuste')`,
  );
  return Number(r?.n ?? 0);
}
