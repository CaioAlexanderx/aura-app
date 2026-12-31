// ============================================================
// AURA. — Caixa finaliza a venda pela fila quando a internet cai (ap-30, 14/12/2026)
//
// Plano Apps Aura, Caixa offline. O Caixa do app para PC tenta a venda
// online como sempre (POST /pdv/sale com Idempotency-Key = chave do
// carrinho). Se o servidor não respondeu (sem internet ou 5xx), a mesma
// venda vai para a fila (venda.criar) com sale_id = a MESMA chave. Assim, se
// a tentativa online chegou a gravar e só a resposta se perdeu, o servidor
// reconhece a venda pela chave e não duplica (Aura-backend#1241).
//
// O QUE VAI PELA FILA (fase 1)
//   Só a venda "de balcão": itens do cadastro, desconto manual, dinheiro /
//   pix / cartão / débito (dividido também), cliente (também a criada no
//   PC sem internet, que vai como customer_local_id: ap-13a), vendedora e,
//   desde o ap-30b, crediário (parcelas e 1º vencimento; o limite é conferido
//   com o dado do PC em crediarioLocal.ts). Qualquer
//   outra coisa no corpo (cupom, carnê escolhido para juntar, crédito da cliente, frete,
//   entrega, comanda, orçamento, condicional, lote, data retroativa, NFS-e)
//   NÃO vai: o Caixa mostra o erro de conexão de sempre. A regra é por lista
//   de campos PERMITIDOS: campo novo no POST fica fora até alguém liberar.
//
//   A conta é refeita com o dado local (vendaLocal.calcularVenda, a mesma do
//   servidor) e precisa bater com o total que a tela mostrou. Não bateu: não
//   vai pela fila (melhor o erro de conexão do que cobrar um valor e gravar
//   outro).
// ============================================================

import type { AdaptadorDoBanco } from './adaptador';
import { produtoPorId, variantesDoProduto, VarianteLocal } from './buscaLocal';
import { clienteDaVenda } from './clienteLocal';
import { conferirCrediarioNoPC, creditoDaClienteNoPC } from './crediarioLocal';
import { META_EMPRESA, META_LICENCA_EXPIRA } from './motor';
import {
  calcularVenda, CondicaoDoCrediario, dataQueExiste, METODOS_OFFLINE, MetodoOffline, PagamentoDaVenda, registrarVendaLocal,
  VendaDoCaixa, VendaGravada, ItemDaVenda,
} from './vendaLocal';

/** Campos do POST /pdv/sale que a venda pela fila sabe levar. */
const CAMPOS_DA_VENDA = new Set([
  'items', 'payment_method', 'payments', 'customer_id', 'employee_id', 'seller_name',
  'discount_type', 'discount_value',
  // ap-30b: condição do crediário (o useCart só manda com mais de 1 parcela).
  // credit_account_id (juntar a um carnê aberto) continua só online.
  'installments', 'first_due_date',
  // Quero essa: a reserva não segura a venda sem internet; vai junto na operação.
  'reserva_id',
]);
/** Campos de cada item que a venda pela fila sabe levar. */
const CAMPOS_DO_ITEM = new Set(['product_id', 'variant_id', 'quantity', 'unit_price', 'item_discount', 'product_name_snapshot']);

/** 548: o que a linha da venda sem cadastro leva (nada de produto). */
const CAMPOS_DO_SEM_CADASTRO = new Set(['sem_cadastro', 'name', 'quantity', 'unit_price', 'item_discount']);

const temValor = (v: unknown) => v !== undefined && v !== null && !(Array.isArray(v) && v.length === 0);
const centavos = (n: number) => Math.round(n * 100);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class ForaDaFila extends Error {
  constructor(public motivo: string, mensagem: string) {
    super(mensagem);
    this.name = 'ForaDaFila';
  }
}

/**
 * Por que esta venda NÃO pode ir pela fila (null = pode). Só olha o corpo do
 * POST; o banco local é conferido em `vendaDoCaixaPelaFila`.
 */
export function motivoParaNaoIrPelaFila(body: any): string | null {
  if (!body || typeof body !== 'object') return 'CORPO';
  for (const [k, v] of Object.entries(body)) {
    if (!CAMPOS_DA_VENDA.has(k) && temValor(v)) return 'CAMPO:' + k;
  }
  const itens = body.items;
  if (!Array.isArray(itens) || itens.length === 0) return 'SEM_ITENS';
  for (const it of itens) {
    if (!it || typeof it !== 'object') return 'ITEM';
    const semCadastro = it.sem_cadastro === true;
    for (const [k, v] of Object.entries(it)) {
      if (!(semCadastro ? CAMPOS_DO_SEM_CADASTRO : CAMPOS_DO_ITEM).has(k) && temValor(v)) return 'ITEM:' + k;
    }
    if (semCadastro) continue;
    // Linha sem produto do cadastro (frete, avulso): não existe offline.
    if (!it.product_id || !UUID.test(String(it.product_id))) return 'ITEM_SEM_PRODUTO';
    if (it.variant_id != null && !UUID.test(String(it.variant_id))) return 'ITEM_VARIANTE';
  }
  const metodos: string[] = Array.isArray(body.payments) && body.payments.length
    ? body.payments.map((p: any) => String(p && p.method))
    : [String(body.payment_method)];
  if (metodos.some((m) => !METODOS_OFFLINE.includes(m as MetodoOffline))) return 'METODO';
  if (temValor(body.discount_type) && !['fixed', 'percent'].includes(body.discount_type)) return 'DESCONTO';
  // ap-30b: parcelas só com crediário na venda, e no formato do contrato.
  if (temValor(body.installments) || temValor(body.first_due_date)) {
    if (!metodos.includes('crediario')) return 'CAMPO:installments';
    const n = Number(body.installments ?? 1);
    if (!Number.isInteger(n) || n < 1 || n > 500) return 'PARCELAS';
    if (temValor(body.first_due_date) && !dataQueExiste(body.first_due_date)) return 'VENCIMENTO';
  }
  return null;
}

/** Preço unitário da linha com o desconto do item (lápis) já dentro, se fechar no centavo. */
function precoDaLinha(it: any): number | null {
  const q = Number(it.quantity);
  const unit = Number(it.unit_price);
  const desc = Number(it.item_discount) || 0;
  if (!(q > 0) || !Number.isFinite(unit) || unit < 0 || desc < 0) return null;
  const totalDaLinha = centavos(q * unit) - centavos(desc);
  if (totalDaLinha < 0) return null;
  if (desc === 0) return unit;
  const preco = Math.round(totalDaLinha / q) / 100;
  // O servidor faz quantidade × preço; com o desconto rateado, a linha tem
  // que dar o mesmo total no centavo.
  return centavos(q * preco) === totalDaLinha ? preco : null;
}

export interface VendaPelaFila {
  saleId: string;
  gravada: VendaGravada;
  /** ap-30b: o que a lojista precisa saber (ex.: passou do limite do crediário). */
  avisos: string[];
}

/**
 * Monta a venda da fila a partir do corpo do POST /pdv/sale e grava. Lança
 * ForaDaFila quando a venda não pode ir (o Caixa mostra o erro de sempre).
 *
 * @param totalDaTela o total que o Caixa mostrou ao cliente.
 */
export async function vendaDoCaixaPelaFila(
  db: AdaptadorDoBanco,
  body: any,
  opts: { chave: string; companyId: string; totalDaTela: number; userId?: string | null; sessaoLocalId?: string | null; agora?: Date },
): Promise<VendaPelaFila> {
  const agora = opts.agora ?? new Date();
  const motivo = motivoParaNaoIrPelaFila(body);
  if (motivo) throw new ForaDaFila(motivo, 'Esta venda precisa de internet.');
  if (!UUID.test(String(opts.chave))) throw new ForaDaFila('CHAVE', 'Chave da venda inválida.');

  // A cópia local é desta loja? (PC que trocou de loja: o motor para.)
  const meta = async (chave: string) => {
    const r = await db.um<{ valor: string | null }>('SELECT valor FROM meta WHERE chave = ?', [chave]);
    return r ? r.valor : null;
  };
  const empresa = await meta(META_EMPRESA);
  if (empresa && empresa !== opts.companyId) throw new ForaDaFila('OUTRA_LOJA', 'Os dados deste computador são de outra loja.');
  // Licença vencida (D4: 7 dias sem falar com o servidor): não vende offline.
  const expira = await meta(META_LICENCA_EXPIRA);
  if (expira && Date.parse(expira) < agora.getTime()) throw new ForaDaFila('LICENCA_VENCIDA', 'O modo sem internet venceu. Conecte o computador para renovar.');

  const itens: ItemDaVenda[] = [];
  const cacheDeVariantes = new Map<string, VarianteLocal[]>();
  for (const it of body.items) {
    if (it.sem_cadastro === true) {
      const valor = precoDaLinha(it);
      if (valor === null) throw new ForaDaFila('PRECO_DA_LINHA', 'Desconto do item que não fecha no centavo.');
      itens.push({ produto: null, semCadastro: true, quantidade: Number(it.quantity), precoUnit: valor, nome: it.name || null });
      continue;
    }
    const produto = await produtoPorId(db, String(it.product_id));
    if (!produto) throw new ForaDaFila('PRODUTO_FORA_DA_COPIA', 'Produto que não está no computador.');
    let variante: VarianteLocal | null = null;
    if (it.variant_id) {
      let vs = cacheDeVariantes.get(produto.id);
      if (!vs) { vs = await variantesDoProduto(db, produto.id); cacheDeVariantes.set(produto.id, vs); }
      variante = vs.find((v) => v.id === String(it.variant_id)) || null;
      if (!variante) throw new ForaDaFila('VARIANTE_FORA_DA_COPIA', 'Variação que não está no computador.');
    }
    const preco = precoDaLinha(it);
    if (preco === null) throw new ForaDaFila('PRECO_DA_LINHA', 'Desconto do item que não fecha no centavo.');
    itens.push({ produto, variante, quantidade: Number(it.quantity), precoUnit: preco, nome: it.product_name_snapshot || null });
  }

  const desconto = temValor(body.discount_type) && Number(body.discount_value) > 0
    ? { tipo: body.discount_type as 'fixed' | 'percent', valor: Number(body.discount_value) }
    : null;
  // ap-13a: cliente criada aqui sem internet vai como customer_local_id.
  const cliente = await clienteDaVenda(db, body.customer_id || null);
  const base: VendaDoCaixa = {
    saleId: String(opts.chave).toLowerCase(),
    itens,
    desconto,
    pagamentos: [],
    customerId: cliente.customerId,
    customerLocalId: cliente.customerLocalId,
    employeeId: body.employee_id || null,
    sellerName: body.seller_name || null,
    userId: opts.userId ?? null,
    // Caixa aberto online antes de a internet cair: a venda entra nessa
    // sessão no servidor (contrato §3) e conta no fechamento.
    sessaoLocalId: opts.sessaoLocalId ?? null,
    reservaId: temValor(body.reserva_id) ? String(body.reserva_id) : null,
  };
  const conta = calcularVenda(base, agora);
  // Igual ao centavo: o que foi cobrado é o que vai para o caixa.
  if (centavos(conta.total) !== centavos(Number(opts.totalDaTela))) {
    throw new ForaDaFila('CONTA_DIFERENTE', `A conta do computador (R$ ${conta.total.toFixed(2)}) não bate com a da tela (R$ ${Number(opts.totalDaTela).toFixed(2)}).`);
  }
  // ap-30b: a condição do crediário, como a venda online manda (só com mais
  // de 1 parcela; 1x vai sem data, e o servidor não agenda parcela).
  const parcelas = temValor(body.installments) ? Number(body.installments) : 1;
  const condicao: CondicaoDoCrediario = {
    parcelas,
    ...(parcelas > 1 && temValor(body.first_due_date) ? { primeiro_vencimento: String(body.first_due_date) } : {}),
  };
  const comCondicao = (method: MetodoOffline) => (method === 'crediario' ? { crediario: condicao } : {});
  let pagamentos: PagamentoDaVenda[];
  if (Array.isArray(body.payments) && body.payments.length) {
    pagamentos = body.payments.map((p: any) => ({
      method: p.method as MetodoOffline,
      value: Number(p.value) || 0,
      ...(Number(p.change) > 0 ? { troco: Number(p.change) } : {}),
      ...comCondicao(p.method as MetodoOffline),
    }));
    // Dividido com 1 centavo de arredondamento a mais/menos: o último ajusta.
    const soma = pagamentos.reduce((s, p) => s + centavos(p.value), 0);
    const dif = centavos(conta.total) - soma;
    if (dif !== 0 && Math.abs(dif) <= 1) pagamentos[pagamentos.length - 1].value = (centavos(pagamentos[pagamentos.length - 1].value) + dif) / 100;
  } else {
    pagamentos = [{ method: body.payment_method as MetodoOffline, value: conta.total, ...comCondicao(body.payment_method as MetodoOffline) }];
  }

  // ap-30b: o crédito da cliente com o dado do PC (e as vendas dela na fila).
  // Bloqueio e parcelas acima do máximo: não vende, como o Caixa online.
  // Passou do limite: vende e avisa (o servidor marca LIMITE_CREDIARIO).
  const avisos: string[] = [];
  const aPrazo = pagamentos.filter((p) => p.method === 'crediario').reduce((s, p) => s + centavos(p.value), 0) / 100;
  if (aPrazo > 0) {
    if (!cliente.customerId && !cliente.customerLocalId) {
      throw new ForaDaFila('CREDIARIO_SEM_CLIENTE', 'Selecione um cliente antes de finalizar no crediário.');
    }
    // A mesma venda de novo (mesma chave, já na fila) não conta duas vezes.
    const jaNaFila = await db.um<{ op_id: string }>(
      `SELECT op_id FROM fila WHERE tipo = 'venda.criar' AND json_extract(payload, '$.sale_id') = ? LIMIT 1`, [base.saleId],
    );
    if (!jaNaFila) {
      const credito = await creditoDaClienteNoPC(db, body.customer_id);
      const conf = conferirCrediarioNoPC(credito, { valor: aPrazo, parcelas, primeiroVencimento: condicao.primeiro_vencimento });
      if (conf.recusa) throw new ForaDaFila(conf.recusa.motivo, conf.recusa.mensagem);
      if (conf.aviso) avisos.push(conf.aviso);
    }
  }

  const gravada = await registrarVendaLocal(db, { ...base, pagamentos }, agora);
  return { saleId: gravada.saleId, gravada, avisos };
}
