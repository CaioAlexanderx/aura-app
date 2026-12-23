// ============================================================
// AURA. — Caixa do app para PC sem internet: abrir, sangria e suprimento
// (card ap-37, 22/12/2026; decisão D7)
//
// Plano Apps Aura, Caixa offline. Sem internet, o Caixa do PC abre o caixa,
// tira dinheiro (sangria) e reforça o troco (suprimento) pela fila:
// caixa.abrir, caixa.sangria e caixa.suprimento (contrato do Aura-backend,
// docs/CONTRACT_SYNC_OFFLINE.md, seção 3). Fechar o caixa é só online (D7):
// não existe caixa.fechar na fila.
//
// A SESSÃO LOCAL
//   - Abrir offline: nasce um sessao_local_id (UUID v7), a linha em
//     sessoes_caixa e o caixa.abrir na fila, num lote só (como a cliente do
//     ap-13a). O meta `caixa_sessao_local` aponta para a sessão aberta
//     (uma por computador; o banco local é de uma loja só, então a sessão é
//     por empresa, como no servidor).
//   - Venda, sangria e suprimento levam o sessao_local_id da sessão aberta
//     aqui; sem ela, o id da sessão aberta online que o Caixa leu por último
//     (o servidor aceita os dois: mapa sync_sessoes_caixa ou caixa_sessoes).
//   - Resposta do push (fila.ts, comandosDoCaixaAberto): a sessão ganha o id
//     do servidor (nova, ou a que já estava aberta: "juntada").
//   - A sessão local acaba quando o caixa fecha online (encerrarCaixaLocal) ou
//     quando o status do servidor mostra que a sessão dela fechou em outro
//     lugar (conciliarCaixaLocal).
//
// REGRA DO CAIO (20/12/2026)
//   Venda feita com o caixa offline ABERTO entra normal, mesmo se subir
//   depois do fechamento online (o servidor põe na sessão dela). O bloqueio
//   é vender com o caixa FECHADO, e ele vale sem internet também
//   (sessaoParaAFila null = caixa fechado).
// ============================================================

import type { AdaptadorDoBanco, Comando } from './adaptador';
import { comandoDeEnfileirar, META_CAIXA_RESPONDIDO_EM, uuidV7 } from './fila';
import { META_LICENCA_EXPIRA } from './licencaLocal';

/** Mesma chave do motor (motor.ts, META_EMPRESA); repetida para não importar o motor. */
const META_EMPRESA = 'company_id';
/** sessao_local_id da sessão aberta neste computador (vazio = nenhuma). */
export const META_CAIXA_ABERTO = 'caixa_sessao_local';
/** Nome de quem ficou responsável pelo caixa aberto aqui (para a tela). */
export const META_CAIXA_OPERADOR = 'caixa_sessao_operador';
export { META_CAIXA_RESPONDIDO_EM };

/** Teto do servidor para troco e movimento (caixaOffline.js). */
export const VALOR_MAXIMO = 1_000_000;
const MOTIVO_MAXIMO = 200;

export type TipoDeMovimentoLocal = 'sangria' | 'suprimento';

export class CaixaForaDaFila extends Error {
  constructor(public motivo: string, mensagem: string) {
    super(mensagem);
    this.name = 'CaixaForaDaFila';
  }
}

export interface SessaoLocal {
  sessaoLocalId: string;
  operadorId: string | null;
  operadorNome: string | null;
  valorInicial: number;
  /** Hora da abertura (ISO). */
  abertaEm: string;
  /** Id da sessão no servidor, depois que o caixa.abrir subiu. */
  serverId: string | null;
  /** Caiu numa sessão que já estava aberta na empresa. */
  juntada: boolean;
  /** O caixa.abrir já teve resposta do servidor (saiu da fila). */
  enviada: boolean;
  /** O servidor recusou o caixa.abrir. */
  recusada: boolean;
}

/** Venda, sangria ou suprimento deste caixa que ainda não subiu. */
export interface MovimentoGuardado {
  /** "fila:<op_id>" (não se confunde com o id do servidor). */
  id: string;
  tipo: TipoDeMovimentoLocal;
  valor: number;
  motivo: string | null;
  created_at: string;
  guardado: true;
}

/** Totais por forma no formato do status do caixa (services/caixaApi, CaixaTotais). */
export interface TotaisDoCaixa {
  pix: number;
  cartao_debito: number;
  cartao_credito: number;
  dinheiro: number;
  fiado: number;
  outros: number;
  geral: number;
}

export interface GuardadosDoCaixa {
  movimentos: MovimentoGuardado[];
  sangrias: number;
  suprimentos: number;
  /** Vendas ainda na fila, por forma (o que fica no caixa). */
  vendas: TotaisDoCaixa;
  quantasVendas: number;
}

export interface CaixaDoComputador {
  sessao: SessaoLocal | null;
  guardados: GuardadosDoCaixa;
}

const r2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;

export const TOTAIS_ZERADOS: TotaisDoCaixa = { pix: 0, cartao_debito: 0, cartao_credito: 0, dinheiro: 0, fiado: 0, outros: 0, geral: 0 };
export const GUARDADOS_VAZIOS: GuardadosDoCaixa = { movimentos: [], sangrias: 0, suprimentos: 0, vendas: TOTAIS_ZERADOS, quantasVendas: 0 };

const texto = (v: unknown): string | null => {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  return s ? s : null;
};

async function lerMeta(db: AdaptadorDoBanco, chave: string): Promise<string | null> {
  const r = await db.um<{ valor: string | null }>('SELECT valor FROM meta WHERE chave = ?', [chave]);
  return r ? r.valor : null;
}

const gravarMeta = (chave: string, valor: string | null): Comando => ({
  sql: 'INSERT INTO meta (chave, valor) VALUES (?, ?) ON CONFLICT (chave) DO UPDATE SET valor = excluded.valor',
  params: [chave, valor],
});

/** A cópia é desta loja e a licença offline está em dia (D4). Lança CaixaForaDaFila. */
async function conferirLoja(db: AdaptadorDoBanco, companyId: string, agora: Date): Promise<void> {
  const empresa = await lerMeta(db, META_EMPRESA);
  if (empresa && empresa !== companyId) throw new CaixaForaDaFila('OUTRA_LOJA', 'Os dados deste computador são de outra loja.');
  const expira = await lerMeta(db, META_LICENCA_EXPIRA);
  if (expira && Date.parse(expira) < agora.getTime()) {
    throw new CaixaForaDaFila('LICENCA_VENCIDA', 'O modo sem internet venceu. Conecte o computador para renovar.');
  }
}

// ------------------------------------------------------------
// Leitura
// ------------------------------------------------------------

/** A sessão aberta neste computador para esta loja, ou null. */
export async function sessaoLocalAberta(db: AdaptadorDoBanco, companyId: string): Promise<SessaoLocal | null> {
  const empresa = await lerMeta(db, META_EMPRESA);
  if (empresa && empresa !== companyId) return null;
  const id = texto(await lerMeta(db, META_CAIXA_ABERTO));
  if (!id) return null;
  const linha = await db.um<{ sessao_local_id: string; operador_id: string | null; valor_inicial: number; aberta_em: string; server_id: string | null }>(
    'SELECT sessao_local_id, operador_id, valor_inicial, aberta_em, server_id FROM sessoes_caixa WHERE sessao_local_id = ?', [id],
  );
  if (!linha) return null;
  const op = await db.um<{ status: string }>(
    `SELECT status FROM fila WHERE tipo = 'caixa.abrir' AND sessao_local_id = ? ORDER BY device_seq DESC LIMIT 1`, [id],
  );
  const mapa = await db.um<{ juntado: number }>(
    `SELECT juntado FROM mapa_ids WHERE entidade = 'sessao_caixa' AND local_id = ?`, [id],
  );
  const status = op ? op.status : null;
  return {
    sessaoLocalId: linha.sessao_local_id,
    operadorId: linha.operador_id,
    operadorNome: texto(await lerMeta(db, META_CAIXA_OPERADOR)),
    valorInicial: r2(linha.valor_inicial),
    abertaEm: linha.aberta_em,
    serverId: texto(linha.server_id),
    juntada: !!mapa && Number(mapa.juntado) === 1,
    enviada: !!status && status !== 'pendente' && status !== 'adiar',
    recusada: status === 'rejeitada',
  };
}

/**
 * A sessão que a venda, a sangria e o suprimento feitos agora levam: a
 * aberta neste computador; senão a aberta online que o Caixa leu por último;
 * senão null (caixa fechado).
 */
export async function sessaoParaAFila(db: AdaptadorDoBanco, companyId: string, idOnline: string | null | undefined): Promise<string | null> {
  const local = await sessaoLocalAberta(db, companyId);
  if (local) return local.sessaoLocalId;
  return texto(idOnline);
}

const METODO_PARA_TOTAL: Record<string, keyof TotaisDoCaixa> = {
  dinheiro: 'dinheiro', pix: 'pix', cartao: 'cartao_credito', credito: 'cartao_credito', debito: 'cartao_debito', crediario: 'fiado',
};

/** O que ainda não subiu das sessões `ids` (a local e a do servidor). */
export async function guardadosDoCaixa(db: AdaptadorDoBanco, ids: (string | null | undefined)[]): Promise<GuardadosDoCaixa> {
  const lista = Array.from(new Set(ids.map(texto).filter((x): x is string => !!x)));
  if (!lista.length) return GUARDADOS_VAZIOS;
  const linhas = await db.todos<{ op_id: string; tipo: string; feito_em: string; payload: string }>(
    `SELECT op_id, tipo, feito_em, payload FROM fila
      WHERE status IN ('pendente', 'adiar') AND tipo IN ('venda.criar', 'caixa.sangria', 'caixa.suprimento')
        AND sessao_local_id IN (${lista.map(() => '?').join(', ')})
      ORDER BY device_seq`,
    lista,
  );
  const out: GuardadosDoCaixa = { movimentos: [], sangrias: 0, suprimentos: 0, vendas: { ...TOTAIS_ZERADOS }, quantasVendas: 0 };
  for (const l of linhas) {
    let p: any = {};
    try { p = JSON.parse(l.payload); } catch { p = {}; }
    if (l.tipo === 'venda.criar') {
      out.quantasVendas++;
      for (const pg of Array.isArray(p.pagamentos) ? p.pagamentos : []) {
        const v = Number(pg && pg.value) || 0;
        const chave = METODO_PARA_TOTAL[String(pg && pg.method)] || 'outros';
        out.vendas[chave] = r2(out.vendas[chave] + v);
        out.vendas.geral = r2(out.vendas.geral + v);
      }
      continue;
    }
    const tipo: TipoDeMovimentoLocal = l.tipo === 'caixa.sangria' ? 'sangria' : 'suprimento';
    const valor = r2(Number(p.valor) || 0);
    out.movimentos.push({ id: 'fila:' + l.op_id, tipo, valor, motivo: texto(p.motivo), created_at: l.feito_em, guardado: true });
    if (tipo === 'sangria') out.sangrias = r2(out.sangrias + valor);
    else out.suprimentos = r2(out.suprimentos + valor);
  }
  return out;
}

/** A sessão aberta aqui e o que ainda não subiu dela (e da sessão online). */
export async function caixaDoComputador(db: AdaptadorDoBanco, companyId: string, idOnline: string | null | undefined): Promise<CaixaDoComputador> {
  const sessao = await sessaoLocalAberta(db, companyId);
  const guardados = await guardadosDoCaixa(db, [sessao && sessao.sessaoLocalId, sessao && sessao.serverId, idOnline]);
  return { sessao, guardados };
}

// ------------------------------------------------------------
// Abrir, sangria, suprimento
// ------------------------------------------------------------

/**
 * Abre o caixa neste computador: sessoes_caixa + meta + caixa.abrir na fila,
 * tudo num lote. `operadorId`: a funcionária responsável, ou o usuário
 * logado ("Você"); o servidor liga ao cadastro dela.
 */
export async function abrirCaixaLocal(
  db: AdaptadorDoBanco,
  dados: { valorInicial: number; operadorId?: string | null; operadorNome?: string | null },
  opts: { companyId: string; userId?: string | null; agora?: Date },
): Promise<SessaoLocal & { opId: string; deviceSeq: number }> {
  const agora = opts.agora ?? new Date();
  await conferirLoja(db, opts.companyId, agora);
  const valor = Number(dados.valorInicial);
  if (!Number.isFinite(valor) || valor < 0 || valor > VALOR_MAXIMO) throw new CaixaForaDaFila('VALOR_INVALIDO', 'Troco inválido');
  if (await sessaoLocalAberta(db, opts.companyId)) throw new CaixaForaDaFila('JA_ABERTO', 'O caixa já está aberto neste computador.');

  const id = uuidV7(agora.getTime()).toLowerCase();
  const operadorId = texto(dados.operadorId);
  const operadorNome = texto(dados.operadorNome);
  const payload: Record<string, unknown> = { sessao_local_id: id, valor_inicial: r2(valor) };
  if (operadorId) payload.operador_id = operadorId;
  const { comando, opId } = comandoDeEnfileirar({
    tipo: 'caixa.abrir', payload, sessaoLocalId: id, userId: opts.userId ?? null, feitoEm: agora,
  }, agora);
  const r = await db.lote([
    {
      sql: 'INSERT INTO sessoes_caixa (sessao_local_id, operador_id, valor_inicial, aberta_em, server_id) VALUES (?, ?, ?, ?, NULL)',
      params: [id, operadorId, r2(valor), agora.toISOString()],
    },
    gravarMeta(META_CAIXA_ABERTO, id),
    gravarMeta(META_CAIXA_OPERADOR, operadorNome),
    gravarMeta(META_CAIXA_RESPONDIDO_EM, null),
    comando,
  ]);
  return {
    sessaoLocalId: id, operadorId, operadorNome, valorInicial: r2(valor), abertaEm: agora.toISOString(),
    serverId: null, juntada: false, enviada: false, recusada: false,
    opId, deviceSeq: Number(r[4] && r[4].ultimoId),
  };
}

/**
 * Sangria ou suprimento pela fila, na sessão de agora (a aberta aqui ou a
 * online). Sem sessão: CaixaForaDaFila SEM_CAIXA_ABERTO (caixa fechado).
 * O servidor nunca recusa por regra de caixa (vira pendência).
 */
export async function registrarMovimentoLocal(
  db: AdaptadorDoBanco,
  mov: { tipo: TipoDeMovimentoLocal; valor: number; motivo?: string | null; chaveOnline?: string | null },
  opts: { companyId: string; sessaoOnlineId?: string | null; userId?: string | null; agora?: Date },
): Promise<MovimentoGuardado & { opId: string; sessaoLocalId: string }> {
  const agora = opts.agora ?? new Date();
  await conferirLoja(db, opts.companyId, agora);
  if (mov.tipo !== 'sangria' && mov.tipo !== 'suprimento') throw new CaixaForaDaFila('TIPO', 'Movimento inválido');
  const valor = r2(Number(mov.valor));
  if (!Number.isFinite(valor) || valor <= 0 || valor > VALOR_MAXIMO) throw new CaixaForaDaFila('VALOR_INVALIDO', 'Digite o valor');
  const sessao = await sessaoParaAFila(db, opts.companyId, opts.sessaoOnlineId);
  if (!sessao) throw new CaixaForaDaFila('SEM_CAIXA_ABERTO', 'Abra o caixa antes.');
  const motivo = texto(mov.motivo);
  const payload: Record<string, unknown> & { motivo: string | null } = { sessao_local_id: sessao, valor, motivo: motivo ? motivo.slice(0, MOTIVO_MAXIMO) : null };
  // ap-36b: a chave da tentativa online que ficou sem resposta. Se ela
  // gravou, o servidor reconhece e não conta a sangria duas vezes.
  if (mov.chaveOnline && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(mov.chaveOnline)) {
    payload.chave_online = mov.chaveOnline.toLowerCase();
  }
  const { comando, opId } = comandoDeEnfileirar({
    tipo: mov.tipo === 'sangria' ? 'caixa.sangria' : 'caixa.suprimento',
    payload, sessaoLocalId: sessao, userId: opts.userId ?? null, feitoEm: agora,
  }, agora);
  await db.lote([comando]);
  return {
    id: 'fila:' + opId, tipo: mov.tipo, valor, motivo: payload.motivo, created_at: comando.params![2] as string,
    guardado: true, opId, sessaoLocalId: sessao,
  };
}

// ------------------------------------------------------------
// Fim da sessão local
// ------------------------------------------------------------

/** O caixa fechou (online, D7): este computador não tem mais sessão aberta. */
export async function encerrarCaixaLocal(db: AdaptadorDoBanco): Promise<void> {
  await db.lote([gravarMeta(META_CAIXA_ABERTO, null), gravarMeta(META_CAIXA_OPERADOR, null)]);
}

/**
 * O Caixa leu o status do servidor (pedido em `pedidoEm`). Se a sessão aberta
 * aqui já subiu e a dela não está mais aberta (outro PC ou o navegador fechou
 * o caixa), a sessão local acaba: dali em diante vale o que o servidor diz.
 * Enquanto o caixa.abrir não subiu, a sessão local fica (o servidor ainda
 * não a conhece). Status pedido antes da resposta do caixa.abrir não conta.
 * Devolve true se encerrou.
 */
export async function conciliarCaixaLocal(
  db: AdaptadorDoBanco,
  companyId: string,
  sessaoOnline: { id: string } | null | undefined,
  pedidoEm: Date,
): Promise<boolean> {
  const local = await sessaoLocalAberta(db, companyId);
  if (!local || !local.enviada) return false;
  const respondida = await lerMeta(db, META_CAIXA_RESPONDIDO_EM);
  if (respondida && Date.parse(respondida) > pedidoEm.getTime()) return false;
  if (!local.recusada && local.serverId && sessaoOnline && String(sessaoOnline.id) === local.serverId) return false;
  await encerrarCaixaLocal(db);
  return true;
}

// ------------------------------------------------------------
// Para a tela: o status do servidor com o que está no computador
// ------------------------------------------------------------

/** O mínimo do status do caixa que a junção usa (services/caixaApi, CaixaSessaoAtiva). */
export interface SessaoDoStatus {
  id: string;
  opened_at: string;
  troco_inicial: number;
  opened_by: { id: string; name: string };
  totais_ao_vivo: TotaisDoCaixa;
  [campo: string]: any;
}

function somarTotais(a: Partial<TotaisDoCaixa> | null | undefined, b: TotaisDoCaixa): TotaisDoCaixa {
  const out = { ...TOTAIS_ZERADOS };
  (Object.keys(out) as (keyof TotaisDoCaixa)[]).forEach((k) => { out[k] = r2((Number(a && a[k]) || 0) + (Number(b[k]) || 0)); });
  return out;
}

/**
 * A sessão que o Caixa mostra no app para PC:
 *   - aberta online: a do servidor, com as vendas que ainda não subiram
 *     somadas aos totais;
 *   - aberta só aqui (o servidor ainda não sabe): montada com a sessão local,
 *     `guardada_no_computador: true`;
 *   - nenhuma: null (caixa fechado; a venda fica bloqueada).
 * Sangrias e suprimentos guardados NÃO entram aqui: a tela soma
 * `guardados.sangrias`/`suprimentos` aos do servidor (não conta duas vezes).
 */
export function sessaoComOComputador<T extends SessaoDoStatus>(online: T | null | undefined, local: CaixaDoComputador | null | undefined): T | SessaoDoStatus | null {
  if (!local) return online || null;
  const vendas = local.guardados.vendas;
  if (online) {
    if (!local.guardados.quantasVendas) return online;
    return { ...online, totais_ao_vivo: somarTotais(online.totais_ao_vivo, vendas) };
  }
  const s = local.sessao;
  if (!s) return null;
  return {
    id: s.sessaoLocalId,
    opened_at: s.abertaEm,
    troco_inicial: s.valorInicial,
    opened_by: { id: s.operadorId || '', name: s.operadorNome || 'Operador' },
    totais_ao_vivo: somarTotais(null, vendas),
    guardada_no_computador: true,
  };
}
