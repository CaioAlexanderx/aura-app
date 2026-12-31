// ============================================================
// AURA. — Venda calculada no aparelho (card ap-20, 14/12/2026)
//
// Plano Apps Aura, núcleo offline. Sem servidor, o próprio PC decide o
// preço de cada item (com a promoção que vale AGORA), soma a venda igual ao
// servidor soma, mostra o saldo já descontando as vendas que ainda estão na
// fila e grava a venda na fila (operação venda.criar do contrato,
// Aura-backend docs/CONTRACT_SYNC_OFFLINE.md §3).
//
// REGRAS
//   - Preço: a mesma regra do servidor (Aura-backend
//     src/services/precoEfetivo.js), com o relógio do aparelho. Promoção só
//     vale se promo_price > 0, menor que o preço normal e agora dentro de
//     [promo_starts_at, promo_ends_at). Variante com preço próprio é item
//     próprio; sem preço próprio segue o produto.
//   - Total: igual ao handleSale do servidor. Linha = qtd × preço ao
//     centavo; subtotal = soma; desconto manual (R$ ou %) ao centavo e nunca
//     acima do subtotal. Pagamento diferente do total → o servidor marca
//     PAGAMENTO_DIVERGENTE, então a venda só sai daqui fechando o total.
//   - Saldo (D5): o do servidor menos as vendas ainda na fila (e, desde o
//     ap-36, mais as entradas e os ajustes de estoque ainda na fila). Pode
//     ficar negativo; nunca trava a venda.
//   - A venda é gravada na fila num lote só; a baixa não toca na tabela
//     saldos (ela é a cópia do servidor e a descida reescreve).
//   - Cupom não existe offline (D6). Crediário (ap-30b): a linha
//     `crediario` leva as parcelas e o 1º vencimento; o limite é conferido
//     antes, em crediarioLocal.ts. Cliente criada offline: ap-13a.
//   - Kit montado na hora (Perfumaria fase 2, 517): não tem saldo próprio.
//     Desce com `kit_componentes`; o "dá para montar" sai dos saldos dos
//     componentes (com a fila) e a venda na fila baixa os componentes, nunca
//     o kit. O kit pronto é produto comum.
//   - Venda sem cadastro (548): só o valor e o nome digitado, se houver. Não
//     tem produto nem saldo; o servidor aceita com a chave ligada ou não.
// ============================================================

import type { AdaptadorDoBanco } from './adaptador';
import type { ProdutoLocal, VarianteLocal } from './buscaLocal';
import { comandoDeEnfileirar, operacoesNaoConfirmadas, uuidV7 } from './fila';
import { descontoEmReais, descontoPercentual, paraCentavos } from '../../utils/descontoManual';

// ------------------------------------------------------------
// Preço que vale agora (porte de precoEfetivo.js do servidor)
// ------------------------------------------------------------

function numero(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'number' ? v : parseFloat(String(v));
  return Number.isFinite(n) ? n : null;
}

function instante(v: unknown): Date | null {
  if (v === null || v === undefined || v === '') return null;
  const d = v instanceof Date ? v : new Date(String(v));
  return Number.isNaN(d.getTime()) ? null : d;
}

const centavos = (n: number) => Math.round(n * 100);

interface Promo {
  promo_price: number | null;
  promo_starts_at: string | null;
  promo_ends_at: string | null;
}

export interface PrecoDeAgora extends Promo {
  em_promocao: boolean;
  /** O preço que a venda usa agora. */
  preco_efetivo: number;
  /** O preço normal (o "De"). */
  preco_normal: number;
}

function promoDe(row: any): Promo {
  return {
    promo_price: numero(row && row.promo_price),
    promo_starts_at: (row && row.promo_starts_at) || null,
    promo_ends_at: (row && row.promo_ends_at) || null,
  };
}

/** A promoção vale agora para este preço base? */
export function emPromocao(base: unknown, promo: Partial<Promo> | null, agora: Date): boolean {
  const b = numero(base);
  const p = numero(promo && promo.promo_price);
  const ini = instante(promo && promo.promo_starts_at);
  const fim = instante(promo && promo.promo_ends_at);
  if (b === null || p === null || !ini || !fim) return false;
  if (p <= 0 || centavos(p) >= centavos(b)) return false;
  const t = agora.getTime();
  return ini.getTime() <= t && fim.getTime() > t;
}

/** Preço de agora de um produto (dados como desceram do servidor). */
export function precoDoProduto(dados: any, agora: Date): PrecoDeAgora {
  const base = numero(dados && dados.price) || 0;
  const promo = promoDe(dados);
  const ativa = emPromocao(base, promo, agora);
  return { ...promo, em_promocao: ativa, preco_efetivo: ativa ? (promo.promo_price as number) : base, preco_normal: base };
}

/** Preço de agora de uma variante, com o produto dela como referência. */
export function precoDaVariante(variante: any, produto: any, agora: Date): PrecoDeAgora {
  const override = numero(variante && variante.price_override);
  const precoProduto = numero(produto && produto.price) || 0;
  const base = override !== null ? override : precoProduto;
  const propria = promoDe(variante);
  if (emPromocao(base, propria, agora)) {
    return { ...propria, em_promocao: true, preco_efetivo: propria.promo_price as number, preco_normal: base };
  }
  if (override === null) {
    const doProduto = precoDoProduto(produto, agora);
    if (doProduto.em_promocao || propria.promo_price === null) return doProduto;
  }
  return { ...propria, em_promocao: false, preco_efetivo: base, preco_normal: base };
}

/** Preço de agora do item (produto ou variante). */
export function precoDoItem(produto: ProdutoLocal, variante: VarianteLocal | null | undefined, agora: Date): PrecoDeAgora {
  return variante ? precoDaVariante(variante.dados, produto.dados, agora) : precoDoProduto(produto.dados, agora);
}

// ------------------------------------------------------------
// Saldo com a fila
// ------------------------------------------------------------

/** Chave do saldo no aparelho: "<produto>|<variante ou vazio>". */
export const chaveDoSaldo = (produtoId: string, varianteId?: string | null) => `${produtoId}|${varianteId || ''}`;

/** Unidade de serviço não mexe em estoque (mesma regra do servidor, notaDoItem.ehUnidadeServico). */
export const ehServico = (unit: unknown) => String(unit == null ? '' : unit).trim().toLowerCase() === 'srv';

// ------------------------------------------------------------
// Kit montado na hora (517)
// ------------------------------------------------------------

export interface ComponenteDoKit {
  product_id: string;
  variant_id: string | null;
  /** Quanto vai em UM kit. */
  quantidade: number;
}

/** Componentes do kit montado na hora, como desceram (dados.kit_componentes). Outro produto: null. */
export function componentesDoKitNaHora(dados: any): ComponenteDoKit[] | null {
  if (!dados || dados.kit_modo !== 'na_hora' || !Array.isArray(dados.kit_componentes)) return null;
  const out: ComponenteDoKit[] = [];
  for (const c of dados.kit_componentes) {
    const q = numero(c && c.quantidade);
    if (!c || !c.product_id || q === null || q <= 0) continue;
    out.push({ product_id: String(c.product_id), variant_id: c.variant_id ? String(c.variant_id) : null, quantidade: q });
  }
  return out.length ? out : null;
}

/**
 * "Dá para montar" (a mesma conta do servidor, services/kits.js): o menor
 * (saldo do componente ÷ quantidade no kit), para baixo, nunca negativo.
 * Componente sem saldo no aparelho (arquivado, de outra loja) conta 0.
 */
export function daParaMontarLocal(comps: ComponenteDoKit[], saldoDe: (produtoId: string, varianteId: string | null) => number | null): number {
  let menor = Infinity;
  for (const c of comps) {
    if (!(c.quantidade > 0)) continue;
    const s = saldoDe(c.product_id, c.variant_id) ?? 0;
    // 1e-9: 0,3 / 0,1 = 2,9999999999999996 em ponto flutuante.
    const n = Math.floor(s / c.quantidade + 1e-9);
    if (n < menor) menor = n;
  }
  return menor === Infinity ? 0 : Math.max(0, menor);
}

/**
 * Quanto as operações ainda na fila tiram de cada saldo (positivo = tira).
 * Venda: a quantidade (kit na hora: dos componentes). ap-36: a entrada e o
 * ajuste de estoque feitos sem internet entram com o sinal trocado (entrada
 * de 12 = -12 aqui), para a tela mostrar o saldo já com eles. Assim o saldo
 * "otimista" sai da própria linha da fila: nada é gravado em `saldos` (a
 * cópia do servidor) e, quando a operação sai da fila, o saldo que desce já
 * traz o que ela fez (ou não fez: SEM_PERMISSAO_ESTOQUE não mexe no estoque).
 */
export async function baixasNaFila(db: AdaptadorDoBanco): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  const somar = (k: string, q: number) => out.set(k, Math.round(((out.get(k) ?? 0) + q) * 1000) / 1000);
  for (const op of await operacoesNaoConfirmadas(db)) {
    if (op.tipo === 'estoque.entrada' || op.tipo === 'estoque.ajuste') {
      const d = deltaDoEstoqueNaFila(op.tipo, op.payload);
      if (d) somar(chaveDoSaldo(d.product_id, d.variant_id), -d.delta);
      continue;
    }
    if (op.tipo !== 'venda.criar') continue;
    let p: any;
    try { p = JSON.parse(op.payload); } catch { continue; }
    for (const it of Array.isArray(p && p.itens) ? p.itens : []) {
      if (!it || !it.product_id || it.sem_estoque) continue;
      const q = numero(it.quantidade);
      if (q === null) continue;
      if (Array.isArray(it.kit_componentes) && it.kit_componentes.length) {
        for (const c of it.kit_componentes) {
          const qc = numero(c && c.quantidade);
          if (!c || !c.product_id || qc === null) continue;
          somar(chaveDoSaldo(c.product_id, c.variant_id), q * qc);
        }
        continue;
      }
      somar(chaveDoSaldo(it.product_id, it.variant_id), q);
    }
  }
  return out;
}

/**
 * O que uma operação de estoque da fila faz no saldo (contrato §3,
 * estoque.*): entrada soma `delta` (ou `quantidade`); ajuste soma `delta`, ou
 * `contado - saldo_visto` (conferência). Payload torto: null.
 */
export function deltaDoEstoqueNaFila(tipo: string, payloadJson: string): { product_id: string; variant_id: string | null; delta: number } | null {
  let p: any;
  try { p = JSON.parse(payloadJson); } catch { return null; }
  if (!p || !p.product_id) return null;
  let delta: number | null;
  if (tipo === 'estoque.entrada') {
    delta = numero(p.delta !== undefined ? p.delta : p.quantidade);
    if (delta === null || delta <= 0) return null;
  } else if (tipo === 'estoque.ajuste') {
    if (p.delta !== undefined && p.delta !== null) delta = numero(p.delta);
    else {
      const contado = numero(p.contado);
      const visto = numero(p.saldo_visto);
      delta = contado === null || visto === null ? null : contado - visto;
    }
    if (delta === null) return null;
  } else return null;
  return { product_id: String(p.product_id), variant_id: p.variant_id ? String(p.variant_id) : null, delta: Math.round(delta * 1000) / 1000 };
}

/** Saldo que a tela mostra: o do servidor menos as vendas na fila. null = sem saldo conhecido. */
export function saldoComFila(saldoDoServidor: number | null, baixas: Map<string, number>, produtoId: string, varianteId?: string | null): number | null {
  if (saldoDoServidor === null || saldoDoServidor === undefined) return null;
  const b = baixas.get(chaveDoSaldo(produtoId, varianteId)) ?? 0;
  return Math.round((saldoDoServidor - b) * 1000) / 1000;
}

// ------------------------------------------------------------
// A venda
// ------------------------------------------------------------

export type MetodoOffline = 'dinheiro' | 'pix' | 'cartao' | 'debito' | 'crediario';
// ap-30b: crediário entra (contrato §3, ap-12c); exige cliente.
export const METODOS_OFFLINE: MetodoOffline[] = ['dinheiro', 'pix', 'cartao', 'debito', 'crediario'];

/** Condição do crediário da venda (contrato §3, "Crediário offline"). */
export interface CondicaoDoCrediario {
  /** 1 a 500; ausente = 1. */
  parcelas: number;
  /** AAAA-MM-DD; só com mais de 1 parcela (como a venda online). */
  primeiro_vencimento?: string | null;
}

export interface ItemDaVenda {
  /** null só na venda sem cadastro. */
  produto: ProdutoLocal | null;
  variante?: VarianteLocal | null;
  quantidade: number;
  /** Preço que o Caixa decidiu (lápis, preço no cartão). Sem ele: o preço de agora. */
  precoUnit?: number | null;
  /** Nome como a tela mostrou (vai no item, para o caso de o produto sumir no servidor). */
  nome?: string | null;
  /** 548: vendido só pelo valor. `nome` é o que foi digitado (vazio = null) e `precoUnit` é obrigatório. */
  semCadastro?: boolean;
}

export interface PagamentoDaVenda {
  method: MetodoOffline;
  value: number;
  troco?: number;
  /** Só na linha `crediario`. */
  crediario?: CondicaoDoCrediario;
}

export interface VendaDoCaixa {
  /** Id da venda (vira sales.id). Padrão: UUID v7 novo. */
  saleId?: string;
  itens: ItemDaVenda[];
  desconto?: { tipo: 'fixed' | 'percent'; valor: number } | null;
  pagamentos: PagamentoDaVenda[];
  customerId?: string | null;
  /** ap-13a: cliente criada neste aparelho sem internet (o servidor troca pelo cadastro dele). */
  customerLocalId?: string | null;
  sellerId?: string | null;
  employeeId?: string | null;
  /** Nome de quem vendeu digitado no Caixa (seller_name, como na venda online). */
  sellerName?: string | null;
  notes?: string | null;
  sessaoLocalId?: string | null;
  userId?: string | null;
  /** Quero essa: a reserva que esta venda atende. */
  reservaId?: string | null;
}

export interface LinhaCalculada {
  product_id: string | null;
  sem_cadastro?: true;
  variant_id: string | null;
  quantidade: number;
  preco_unit: number;
  preco_lista: number | null;
  promocao: { id: null; valida_ate: string | null } | null;
  nome: string | null;
  total: number;
  sem_estoque: boolean;
  /** Kit montado na hora: o que sai de cada componente por kit (só o aparelho usa). */
  kit_componentes?: ComponenteDoKit[];
}

export interface ContaDaVenda {
  linhas: LinhaCalculada[];
  subtotal: number;
  desconto: number;
  total: number;
  pago: number;
  /** pago − total (positivo = sobra; o troco do dinheiro já fica fora de `value`). */
  diferenca: number;
}

export class VendaInvalida extends Error {
  constructor(public codigo: string, mensagem: string) {
    super(mensagem);
    this.name = 'VendaInvalida';
  }
}

const ao2 = (n: number) => paraCentavos(n) / 100;

function nomeDoItem(it: ItemDaVenda, produto: ProdutoLocal): string {
  if (it.nome) return String(it.nome).slice(0, 200);
  const base = String((produto.dados && produto.dados.name) || 'Produto');
  if (!it.variante) return base;
  const v = it.variante.dados || {};
  const rotulo = [v.color_name, v.sku_suffix].filter(Boolean).join(' ');
  return (rotulo ? `${base} (${rotulo})` : base).slice(0, 200);
}

/** A conta da venda, como o servidor vai fazer. */
export function calcularVenda(venda: VendaDoCaixa, agora: Date): ContaDaVenda {
  if (!Array.isArray(venda.itens) || !venda.itens.length) throw new VendaInvalida('SEM_ITENS', 'A venda precisa de ao menos um item.');
  if (venda.itens.length > 500) throw new VendaInvalida('ITENS_DEMAIS', 'Até 500 itens por venda.');
  const linhas: LinhaCalculada[] = venda.itens.map((it) => {
    const q = Number(it.quantidade);
    if (!Number.isFinite(q) || q <= 0) throw new VendaInvalida('QUANTIDADE', 'Quantidade deve ser maior que zero.');
    const { produto } = it;
    if (it.semCadastro) {
      const valor = ao2(Number(it.precoUnit));
      if (!Number.isFinite(valor) || valor <= 0) throw new VendaInvalida('PRECO', 'Preço inválido.');
      return {
        product_id: null, sem_cadastro: true, variant_id: null, quantidade: q, preco_unit: valor, preco_lista: null, promocao: null,
        nome: it.nome || null, total: parseFloat((q * valor).toFixed(2)), sem_estoque: true,
      };
    }
    if (!produto) throw new VendaInvalida('ID_INVALIDO', 'Id de produto, cliente ou vendedor inválido.');
    const preco = precoDoItem(produto, it.variante, agora);
    const kit = componentesDoKitNaHora(produto.dados);
    const unit = it.precoUnit != null ? Number(it.precoUnit) : preco.preco_efetivo;
    if (!Number.isFinite(unit) || unit < 0) throw new VendaInvalida('PRECO', 'Preço inválido.');
    const precoUnit = ao2(unit);
    // Promoção vale para a linha se o preço cobrado é o da promoção.
    const naPromo = preco.em_promocao && centavos(precoUnit) === centavos(preco.preco_efetivo);
    // O servidor só aceita a validade em ISO com fuso.
    const fim = naPromo ? instante(preco.promo_ends_at) : null;
    return {
      product_id: produto.id,
      variant_id: it.variante ? it.variante.id : null,
      quantidade: q,
      preco_unit: precoUnit,
      preco_lista: naPromo ? preco.preco_normal : null,
      promocao: naPromo ? { id: null, valida_ate: fim ? fim.toISOString() : null } : null,
      nome: nomeDoItem(it, produto),
      // handleSale: parseFloat((qty * unitPrice).toFixed(2)).
      total: parseFloat((q * precoUnit).toFixed(2)),
      sem_estoque: ehServico(produto.dados && produto.dados.unit),
      ...(kit && !it.variante ? { kit_componentes: kit } : {}),
    };
  });
  let subtotal = 0;
  for (const l of linhas) subtotal += l.total;
  let manual = 0;
  const d = venda.desconto;
  if (d && Number(d.valor) > 0) {
    if (d.tipo === 'percent') {
      if (Number(d.valor) > 100) throw new VendaInvalida('DESCONTO', 'O desconto percentual não pode passar de 100%.');
      manual = descontoPercentual(subtotal, Number(d.valor));
    } else if (d.tipo === 'fixed') {
      manual = descontoEmReais(subtotal, Number(d.valor));
    } else {
      throw new VendaInvalida('DESCONTO', 'Tipo de desconto inválido.');
    }
  }
  const desconto = Math.min(parseFloat(manual.toFixed(2)), subtotal);
  const total = Math.max(0, parseFloat((subtotal - desconto).toFixed(2)));
  let pagoC = 0;
  for (const p of venda.pagamentos || []) pagoC += paraCentavos(Number(p.value) || 0);
  const pago = pagoC / 100;
  return { linhas, subtotal: ao2(subtotal), desconto, total, pago, diferenca: (pagoC - paraCentavos(total)) / 100 };
}

/** O payload de venda.criar (contrato §3). */
export function payloadDaVenda(venda: VendaDoCaixa, conta: ContaDaVenda, saleId: string): Record<string, unknown> {
  return {
    sale_id: saleId,
    itens: conta.linhas.map((l) => (l.sem_cadastro ? {
      sem_cadastro: true, nome: l.nome, quantidade: l.quantidade, preco_unit: l.preco_unit,
    } : {
      product_id: l.product_id,
      variant_id: l.variant_id,
      quantidade: l.quantidade,
      preco_unit: l.preco_unit,
      preco_lista: l.preco_lista,
      nome: l.nome,
      ...(l.promocao ? { promocao: l.promocao } : {}),
      // Só para o aparelho (o servidor ignora): serviço não baixa saldo local.
      ...(l.sem_estoque ? { sem_estoque: true } : {}),
      // Só para o aparelho (o servidor lê os componentes do kit): o kit na
      // hora baixa os componentes no saldo local, não o kit.
      ...(l.kit_componentes ? { kit_componentes: l.kit_componentes } : {}),
    })),
    desconto_manual: venda.desconto && Number(venda.desconto.valor) > 0
      ? { discount_type: venda.desconto.tipo, discount_value: Number(venda.desconto.valor) }
      : null,
    pagamentos: venda.pagamentos.map((p) => ({
      method: p.method,
      value: ao2(Number(p.value)),
      ...(p.troco ? { troco: ao2(Number(p.troco)) } : {}),
      // Sem juros_pct: o servidor usa a taxa da loja, como na venda online.
      ...(p.method === 'crediario'
        ? { crediario: {
          parcelas: Math.max(1, Math.trunc(Number(p.crediario && p.crediario.parcelas) || 1)),
          ...(p.crediario && p.crediario.primeiro_vencimento ? { primeiro_vencimento: p.crediario.primeiro_vencimento } : {}),
        } }
        : {}),
    })),
    customer_id: venda.customerId ?? null,
    // Só quando há: a venda sem cliente local fica com o mesmo payload de antes.
    ...(venda.customerLocalId ? { customer_local_id: String(venda.customerLocalId).toLowerCase() } : {}),
    seller_id: venda.sellerId ?? null,
    employee_id: venda.employeeId ?? null,
    ...(venda.sellerName && venda.sellerName.trim() ? { seller_name: venda.sellerName.trim().slice(0, 120) } : {}),
    notes: venda.notes ?? null,
    ...(venda.reservaId ? { reserva_id: venda.reservaId } : {}),
  };
}

export interface VendaGravada {
  saleId: string;
  opId: string;
  deviceSeq: number;
  conta: ContaDaVenda;
  /** A venda já estava na fila (mesmo saleId): nada novo foi gravado. */
  jaEstavaNaFila: boolean;
}

/** AAAA-MM-DD de um dia que existe (31/02 não). */
export function dataQueExiste(d: unknown): boolean {
  if (typeof d !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
  const t = new Date(d + 'T12:00:00Z');
  return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === d;
}

/**
 * Confere e grava a venda na fila. Recusa (VendaInvalida) o que o servidor
 * rejeitaria ou deixaria preso: sem item, forma de pagamento que não existe
 * offline, pagamento que não fecha o total, UUID torto.
 */
export async function registrarVendaLocal(db: AdaptadorDoBanco, venda: VendaDoCaixa, agora: Date = new Date()): Promise<VendaGravada> {
  if (!Array.isArray(venda.pagamentos) || !venda.pagamentos.length) throw new VendaInvalida('SEM_PAGAMENTO', 'Informe ao menos um pagamento.');
  for (const p of venda.pagamentos) {
    if (!METODOS_OFFLINE.includes(p.method)) throw new VendaInvalida('METODO_OFFLINE', `Forma de pagamento indisponível sem internet: ${String(p.method)}.`);
    if (!(Number(p.value) >= 0)) throw new VendaInvalida('PAGAMENTO', 'Valor de pagamento inválido.');
  }
  const conta = calcularVenda(venda, agora);
  if (Math.abs(conta.diferenca) > 0.001) {
    throw new VendaInvalida('PAGAMENTO_NAO_FECHA', `Os pagamentos (R$ ${conta.pago.toFixed(2)}) não fecham o total (R$ ${conta.total.toFixed(2)}).`);
  }
  // ap-30b: crediário sem cliente o servidor aceita, mas sem lançar na
  // ficha (CREDIARIO_SEM_CLIENTE). Online o Caixa exige a cliente: aqui também.
  if (venda.pagamentos.some((p) => p.method === 'crediario' && Number(p.value) > 0) && !venda.customerId && !venda.customerLocalId) {
    throw new VendaInvalida('CREDIARIO_SEM_CLIENTE', 'Selecione um cliente antes de finalizar no crediário.');
  }
  for (const p of venda.pagamentos) {
    const n = p.crediario ? Number(p.crediario.parcelas) : 1;
    if (!Number.isInteger(n) || n < 1 || n > 500) throw new VendaInvalida('PARCELAS', 'Número de parcelas inválido.');
    const d = p.crediario && p.crediario.primeiro_vencimento;
    // Data que não existe (31/02) o servidor rejeita a venda inteira: barra aqui.
    if (d && !dataQueExiste(d)) throw new VendaInvalida('VENCIMENTO', 'Vencimento da 1ª parcela inválido.');
  }
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const ids = [venda.customerId, venda.customerLocalId, venda.sellerId, venda.employeeId, ...conta.linhas.flatMap((l) => [l.product_id, l.variant_id])];
  if (ids.some((x) => x != null && !UUID.test(String(x)))) throw new VendaInvalida('ID_INVALIDO', 'Id de produto, cliente ou vendedor inválido.');

  const saleId = (venda.saleId || uuidV7(agora.getTime())).toLowerCase();
  if (!UUID.test(saleId)) throw new VendaInvalida('ID_INVALIDO', 'sale_id inválido.');
  const { comando, opId } = comandoDeEnfileirar({
    tipo: 'venda.criar',
    payload: payloadDaVenda(venda, conta, saleId),
    sessaoLocalId: venda.sessaoLocalId ?? null,
    userId: venda.userId ?? null,
    feitoEm: agora,
  }, agora);
  // Mesma venda gravada de novo (duplo clique, tela que repetiu com o mesmo
  // saleId): o INSERT só acontece se o sale_id ainda não está na fila, na
  // mesma instrução (atômico; o adaptador roda um lote por vez).
  const sql = comando.sql.replace(/VALUES\s*\(([^)]*)\)\s*$/, (_m, v) =>
    `SELECT ${v} WHERE NOT EXISTS (SELECT 1 FROM fila WHERE tipo = 'venda.criar' AND json_extract(payload, '$.sale_id') = ?)`);
  if (sql === comando.sql) throw new Error('comandoDeEnfileirar mudou de formato.');
  const [r] = await db.lote([{ sql, params: [...(comando.params || []), saleId] }]);
  if (r.alteradas === 0) {
    const ja = await db.um<{ op_id: string; device_seq: number }>(
      `SELECT op_id, device_seq FROM fila WHERE tipo = 'venda.criar' AND json_extract(payload, '$.sale_id') = ? LIMIT 1`,
      [saleId],
    );
    if (!ja) throw new Error('Venda não gravada na fila.');
    return { saleId, opId: ja.op_id, deviceSeq: Number(ja.device_seq), conta, jaEstavaNaFila: true };
  }
  return { saleId, opId, deviceSeq: Number(r.ultimoId), conta, jaEstavaNaFila: false };
}
