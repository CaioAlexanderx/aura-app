// ============================================================
// AURA. — Crediário no Caixa offline: o limite com o dado do PC (card ap-30b, 22/12/2026)
//
// Plano Apps Aura, Caixa offline. A venda a prazo vai pela fila (venda.criar
// com `crediario` no pagamento, contrato §3 "Crediário offline (ap-12c)") e o
// Caixa confere o crédito da cliente com o que está no computador:
//   - `dados.crediario` da cliente que desceu (ap-30b): limite, saldo devedor
//     e bloqueio NESTA loja (o servidor usa a mesma loja na conferência);
//   - `crediario_loja` do fim do pull, guardado em meta: máximo de parcelas
//     e juros da loja;
//   - as vendas a prazo desta cliente ainda na fila: duas vendas sem
//     internet não usam o mesmo limite.
//
// O QUE O CAIXA FAZ (o mesmo que o Caixa online)
//   - Crédito bloqueado: não vende a prazo, com a frase do servidor.
//   - Mais parcelas que o máximo da loja: não vende (o servidor recusa).
//   - Passou do limite: vende. Online o limite é só informação (o servidor
//     não recusa); offline o Caixa avisa que a venda fica em Para conferir
//     (o servidor marca LIMITE_CREDIARIO na chegada).
//   - Sem o dado (cliente que desceu antes do ap-30b, cliente de outra loja
//     do dono que não desce, cliente criada sem internet): vende; o servidor
//     confere quando a venda chegar e marca a pendência se for o caso.
//   - Cliente criada sem internet (ap-13a): na Aura ela nasce sem limite e
//     sem bloqueio, como no cadastro rápido online. Se o servidor juntar com
//     uma cliente que já existia, a conferência dele vale (pendência).
// ============================================================

import type { AdaptadorDoBanco } from './adaptador';
import { clienteDaVenda } from './clienteLocal';
import { operacoesNaoConfirmadas } from './fila';

/** Condições do crediário da loja, como vieram no fim do pull. */
export const META_CREDIARIO_LOJA = 'crediario.loja';

export interface CrediarioDaLoja {
  /** Máximo de parcelas da loja (o servidor já limita ao teto geral). */
  max_parcelas: number | null;
  /** Juros da loja em pontos (2 = 2%), sobre o valor a prazo. */
  juros_pct: number;
}

/** Teto geral de parcelas (Aura-backend services/credit/terms.js). */
export const TETO_DE_PARCELAS = 500;

const ao2 = (n: number) => Math.round(n * 100) / 100;
const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'number' ? v : parseFloat(String(v));
  return Number.isFinite(n) ? n : null;
};
const lerJson = (s: string | null | undefined): any => {
  try { return s ? JSON.parse(s) : null; } catch { return null; }
};

/** O `crediario_loja` do pull, conferido. Torto: null (o app não grava). */
export function lerCrediarioDaLoja(v: unknown): CrediarioDaLoja | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  const max = num(o.max_parcelas);
  const juros = num(o.juros_pct);
  return {
    max_parcelas: max !== null && max >= 1 ? Math.min(Math.trunc(max), TETO_DE_PARCELAS) : null,
    juros_pct: juros !== null && juros >= 0 ? juros : 0,
  };
}

export async function crediarioDaLojaNoPC(db: AdaptadorDoBanco): Promise<CrediarioDaLoja | null> {
  const r = await db.um<{ valor: string | null }>('SELECT valor FROM meta WHERE chave = ?', [META_CREDIARIO_LOJA]);
  return r ? lerCrediarioDaLoja(lerJson(r.valor)) : null;
}

/**
 * O débito que a venda a prazo lança na ficha (createCreditSale): com mais de
 * 1 parcela ou com vencimento, valor × (1 + juros); senão, o valor.
 */
export function debitoDoCrediario(valor: number, parcelas: number, primeiroVencimento: string | null | undefined, jurosPct: number | null | undefined): number {
  const v = ao2(Number(valor) || 0);
  const taxa = (Number(jurosPct) || 0) / 100;
  if (!((Number(parcelas) || 1) > 1 || primeiroVencimento) || !(taxa > 0)) return v;
  return parseFloat((v * (1 + taxa)).toFixed(2));
}

/** Débito a prazo de UMA venda da fila (payload de venda.criar). 0 = sem crediário. */
export function debitoDaVendaNaFila(payload: any, loja: CrediarioDaLoja | null): number {
  const pags = Array.isArray(payload && payload.pagamentos) ? payload.pagamentos : [];
  let valor = 0;
  let cond: any = null;
  for (const p of pags) {
    if (!p || p.method !== 'crediario') continue;
    valor += Number(p.value) || 0;
    // Contrato: mais de uma linha soma; vale a condição da primeira.
    if (!cond) cond = p.crediario && typeof p.crediario === 'object' ? p.crediario : {};
  }
  if (!(valor > 0)) return 0;
  const juros = cond && cond.juros_pct != null ? Number(cond.juros_pct) : (loja ? loja.juros_pct : 0);
  return debitoDoCrediario(valor, Number(cond && cond.parcelas) || 1, cond && cond.primeiro_vencimento, juros);
}

/** Soma do crediário das vendas ainda na fila destas clientes (ids do servidor ou locais). */
export async function crediarioNaFila(db: AdaptadorDoBanco, ids: string[], loja: CrediarioDaLoja | null): Promise<number> {
  const alvo = new Set(ids.filter(Boolean).map((x) => String(x).toLowerCase()));
  if (!alvo.size) return 0;
  let soma = 0;
  for (const op of await operacoesNaoConfirmadas(db, 'venda.criar')) {
    const p = lerJson(op.payload);
    if (!p) continue;
    const dela = [p.customer_id, p.customer_local_id].some((x) => x && alvo.has(String(x).toLowerCase()));
    if (dela) soma += debitoDaVendaNaFila(p, loja);
  }
  return ao2(soma);
}

export interface CreditoNoPC {
  /** O computador tem o crédito desta cliente (desceu com `crediario`). */
  conhecido: boolean;
  /** Cliente criada neste computador sem internet (ainda sem ficha na Aura). */
  clienteLocal: boolean;
  /** 0 = sem limite. */
  limite: number;
  saldoDoServidor: number;
  /** Crediário das vendas desta cliente ainda na fila. */
  naFila: number;
  /** Servidor + fila. */
  saldoDevedor: number;
  bloqueado: boolean;
  motivoBloqueio: string | null;
  /** null = não sei (a loja ainda não mandou). */
  maxParcelas: number | null;
  jurosPct: number;
}

/** O crédito da cliente escolhida no Caixa, com a fila. Nunca lança por dado torto. */
export async function creditoDaClienteNoPC(db: AdaptadorDoBanco, id: string | null | undefined): Promise<CreditoNoPC> {
  const loja = await crediarioDaLojaNoPC(db);
  const base: CreditoNoPC = {
    conhecido: false, clienteLocal: false, limite: 0, saldoDoServidor: 0, naFila: 0, saldoDevedor: 0,
    bloqueado: false, motivoBloqueio: null, maxParcelas: loja ? loja.max_parcelas : null, jurosPct: loja ? loja.juros_pct : 0,
  };
  const { customerId, customerLocalId } = await clienteDaVenda(db, id);
  const ids = [String(id || ''), customerId || '', customerLocalId || ''];
  let doServidor = customerId;
  if (customerLocalId) {
    base.clienteLocal = true;
    // Criada aqui e já juntada no servidor (resposta do push): o crédito é o da cliente de lá.
    const mapa = await db.um<{ server_id: string }>(
      `SELECT server_id FROM mapa_ids WHERE entidade = 'cliente' AND lower(local_id) = ? LIMIT 1`, [customerLocalId.toLowerCase()],
    );
    if (mapa && mapa.server_id && mapa.server_id.toLowerCase() !== customerLocalId.toLowerCase()) {
      doServidor = mapa.server_id;
      ids.push(mapa.server_id);
    }
  }
  if (doServidor) {
    const linha = await db.um<{ dados: string }>('SELECT dados FROM clientes WHERE id = ? AND local = 0', [doServidor]);
    const c = linha ? lerJson(linha.dados) : null;
    const cr = c && c.crediario && typeof c.crediario === 'object' ? c.crediario : null;
    if (cr) {
      base.conhecido = true;
      base.clienteLocal = false;
      base.limite = Math.max(0, num(cr.limite) ?? 0);
      base.saldoDoServidor = num(cr.saldo_devedor) ?? 0;
      base.bloqueado = cr.bloqueado === true;
      base.motivoBloqueio = base.bloqueado ? (typeof cr.motivo_bloqueio === 'string' && cr.motivo_bloqueio.trim() ? cr.motivo_bloqueio.trim() : null) : null;
    }
  }
  base.naFila = await crediarioNaFila(db, ids, loja);
  base.saldoDevedor = ao2(base.saldoDoServidor + base.naFila);
  return base;
}

/** A frase do servidor para o crédito bloqueado (createCreditSale, 422 CUSTOMER_BLOCKED). */
export function mensagemDoBloqueio(motivo: string | null | undefined): string {
  return `Cliente com crédito bloqueado. Motivo: ${motivo && motivo.trim() ? motivo.trim() : 'Bloqueio manual'}.`;
}

/** A frase do servidor para parcelas acima do máximo (createCreditSale, 422 MAX_INSTALLMENTS_EXCEEDED). */
export function mensagemDoMaximo(max: number, pedido: number): string {
  return `Máximo de ${max} parcelas configurado para esta loja (pedido: ${pedido}x). Ajuste em Crediário > Configurações.`;
}

const reais = (n: number) => 'R$ ' + n.toFixed(2).replace('.', ',');

export interface ConferenciaDoCrediario {
  /** Não vende a prazo (o Caixa online também não venderia). */
  recusa: { motivo: 'CLIENTE_BLOQUEADO' | 'PARCELAS_ACIMA_DO_MAXIMO'; mensagem: string } | null;
  /** Vende, mas a venda fica em Para conferir. */
  aviso: string | null;
  /** O débito desta venda (com juros, se houver). */
  debito: number;
  /** Quanto passa do limite (0 = não passa ou sem limite). */
  excedente: number;
}

/** Confere a venda a prazo com o crédito que está no PC. */
export function conferirCrediarioNoPC(
  credito: CreditoNoPC,
  venda: { valor: number; parcelas: number; primeiroVencimento?: string | null },
): ConferenciaDoCrediario {
  const debito = debitoDoCrediario(venda.valor, venda.parcelas, venda.primeiroVencimento, credito.jurosPct);
  const out: ConferenciaDoCrediario = { recusa: null, aviso: null, debito, excedente: 0 };
  if (credito.bloqueado) {
    out.recusa = { motivo: 'CLIENTE_BLOQUEADO', mensagem: mensagemDoBloqueio(credito.motivoBloqueio) };
    return out;
  }
  if (credito.maxParcelas !== null && venda.parcelas > credito.maxParcelas) {
    out.recusa = { motivo: 'PARCELAS_ACIMA_DO_MAXIMO', mensagem: mensagemDoMaximo(credito.maxParcelas, venda.parcelas) };
    return out;
  }
  if (credito.conhecido && credito.limite > 0) {
    const exc = ao2(credito.saldoDevedor + debito - credito.limite);
    if (exc > 0.005) {
      out.excedente = exc;
      out.aviso = `Esta venda passa do limite da cliente em ${reais(exc)}. Sem internet ela entra mesmo assim e fica em Para conferir.`;
    }
  }
  return out;
}

/**
 * O GET /credit/customers/:id/profile respondido pelo PC (o modal do
 * crediário do Caixa lê este formato). Sem score: ele não desce.
 */
export async function perfilDeCreditoNoFormatoDaApi(db: AdaptadorDoBanco, customerId: string) {
  const c = await creditoDaClienteNoPC(db, customerId);
  return {
    id: '',
    customer_id: customerId,
    credit_limit: c.limite,
    credit_used: Math.max(0, c.saldoDevedor),
    status: c.bloqueado ? 'blocked' : 'active',
    blocked_reason: c.motivoBloqueio,
    open_installments: [],
    config: { max_installments: c.maxParcelas ?? TETO_DE_PARCELAS, interest_rate: c.jurosPct / 100 },
    offline: true,
    credito_no_pc: c,
  };
}
