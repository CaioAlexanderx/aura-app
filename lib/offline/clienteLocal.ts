// ============================================================
// AURA. — Cliente nova cadastrada no Caixa sem internet (card ap-13a, 19/12/2026)
//
// Plano Apps Aura, Caixa offline. No app para PC, sem internet, o cadastro
// rápido de cliente do Caixa grava a cliente no banco local (clientes,
// local = 1, id = customer_local_id, um UUID nascido no aparelho) e põe na
// fila a operação cliente.criar, no MESMO lote: a operação ganha device_seq
// antes de qualquer venda que use a cliente. Contrato:
// Aura-backend/docs/CONTRACT_SYNC_OFFLINE.md, seções 3 (cliente.criar e
// venda com customer_local_id) e 4 (dados.ids_locais na descida).
//
// O CAMINHO DA CLIENTE LOCAL
//   1. Cadastro offline: linha local = 1 + cliente.criar na fila.
//   2. Venda dela pela fila: leva customer_local_id (sem customer_id). O
//      servidor troca pelo cadastro dele pelo mapa do cliente.criar. Venda
//      que já está na fila NUNCA é reescrita (o hash mudaria: OP_ID_REUSED).
//   3. Resposta do push (fila.ts): mapa_ids local → server_id e o server_id
//      dentro de clientes.dados. server_id = o próprio id local quando a
//      cliente é nova; outro id quando foi juntada com uma que já existia.
//   4. Descida (descida.ts): a cliente do servidor desce com
//      dados.ids_locais; a cópia local com um desses ids é apagada. Juntada
//      com cliente de OUTRA loja do mesmo dono nunca desce: a cópia local
//      fica (com o server_id) e continua no Caixa.
//
// REGRAS
//   - Só a cópia desta loja (meta company_id, como o OUTRA_LOJA da venda) e
//     com a licença offline em dia (D4).
//   - Nunca recusa por dado no servidor (D5); aqui só o nome é exigido, como
//     no cadastro rápido online. CPF/telefone tortos o servidor aceita e
//     marca CLIENTE_DADO_INVALIDO.
// ============================================================

import type { AdaptadorDoBanco, Comando } from './adaptador';
import { comandoDeEnfileirar, uuidV7 } from './fila';
import { META_LICENCA_EXPIRA } from './licencaLocal';

/** Mesma chave do motor (motor.ts, META_EMPRESA); repetida para não importar o motor. */
const META_EMPRESA = 'company_id';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface ClienteNovaOffline {
  nome: string;
  telefone?: string | null;
  cpf?: string | null;
  email?: string | null;
  /** AAAA-MM-DD. */
  nascimento?: string | null;
}

export interface ClienteLocalCriada {
  /** customer_local_id: o id da cliente no Caixa até o servidor devolver o dele. */
  id: string;
  opId: string;
  deviceSeq: number;
  /** A cliente no formato do GET /customers (para a tela selecionar na hora). */
  cliente: Record<string, any>;
}

export class ClienteForaDaFila extends Error {
  constructor(public motivo: string, mensagem: string) {
    super(mensagem);
    this.name = 'ClienteForaDaFila';
  }
}

const texto = (v: unknown): string | null => {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  return s ? s : null;
};

async function lerMeta(db: AdaptadorDoBanco, chave: string): Promise<string | null> {
  const r = await db.um<{ valor: string | null }>('SELECT valor FROM meta WHERE chave = ?', [chave]);
  return r ? r.valor : null;
}

/** Payload de cliente.criar (contrato §3). Campo vazio não vai. */
export function payloadDoClienteCriar(id: string, c: ClienteNovaOffline): Record<string, unknown> {
  const p: Record<string, unknown> = { customer_local_id: id, nome: texto(c.nome) ?? '' };
  const tel = texto(c.telefone);
  const cpf = texto(c.cpf);
  const email = texto(c.email);
  const nasc = texto(c.nascimento);
  if (tel) p.telefone = tel;
  if (cpf) p.cpf = cpf;
  if (email) p.email = email;
  if (nasc) p.nascimento = nasc;
  return p;
}

/**
 * Grava a cliente no banco local (local = 1) e enfileira cliente.criar, tudo
 * num lote só. Lança ClienteForaDaFila quando não dá (outra loja, licença
 * vencida, sem nome).
 */
export async function criarClienteLocal(
  db: AdaptadorDoBanco,
  c: ClienteNovaOffline,
  opts: { companyId: string; userId?: string | null; sessaoLocalId?: string | null; agora?: Date },
): Promise<ClienteLocalCriada> {
  const agora = opts.agora ?? new Date();
  const nome = texto(c.nome);
  if (!nome || nome.length < 2) throw new ClienteForaDaFila('SEM_NOME', 'Informe o nome do cliente');
  // A cópia local é desta loja? (multi-CNPJ: PC que trocou de loja não grava na outra.)
  const empresa = await lerMeta(db, META_EMPRESA);
  if (empresa && empresa !== opts.companyId) throw new ClienteForaDaFila('OUTRA_LOJA', 'Os dados deste computador são de outra loja.');
  const expira = await lerMeta(db, META_LICENCA_EXPIRA);
  if (expira && Date.parse(expira) < agora.getTime()) {
    throw new ClienteForaDaFila('LICENCA_VENCIDA', 'O modo sem internet venceu. Conecte o computador para renovar.');
  }

  const id = uuidV7(agora.getTime()).toLowerCase();
  const payload = payloadDoClienteCriar(id, { ...c, nome });
  const cliente: Record<string, any> = {
    id,
    name: nome,
    phone: payload.telefone ?? null,
    cpf_cnpj: payload.cpf ?? null,
    email: payload.email ?? null,
    birth_date: payload.nascimento ?? null,
    company_id: opts.companyId,
    criado_offline: true,
  };
  const { comando, opId } = comandoDeEnfileirar({
    tipo: 'cliente.criar',
    payload,
    sessaoLocalId: opts.sessaoLocalId ?? null,
    userId: opts.userId ?? null,
    feitoEm: agora,
  }, agora);
  const gravarCliente: Comando = {
    sql: `INSERT INTO clientes (id, company_id, nome, telefone, cpf, local, dados, atualizado_em)
          VALUES (?, ?, ?, ?, ?, 1, ?, ?)`,
    params: [id, opts.companyId, nome, cliente.phone, cliente.cpf_cnpj, JSON.stringify(cliente), agora.toISOString()],
  };
  const r = await db.lote([gravarCliente, comando]);
  return { id, opId, deviceSeq: Number(r[1] && r[1].ultimoId), cliente };
}

/**
 * Como a venda pela fila leva a cliente escolhida no Caixa (contrato §3):
 *   - cliente que desceu do servidor (local = 0): customer_id;
 *   - cliente criada aqui (local = 1): customer_local_id (o servidor resolve);
 *   - id que não está mais no banco porque a descida trocou a cópia local
 *     pela do servidor (ids_locais): customer_id da que desceu;
 *   - id de um cliente.criar ainda na fila sem linha local: customer_local_id;
 *   - senão, customer_id como veio (o servidor confere).
 */
export async function clienteDaVenda(
  db: AdaptadorDoBanco,
  id: string | null | undefined,
): Promise<{ customerId: string | null; customerLocalId: string | null }> {
  const s = texto(id);
  if (!s) return { customerId: null, customerLocalId: null };
  const linha = await db.um<{ id: string; local: number }>('SELECT id, local FROM clientes WHERE id = ?', [s]);
  if (linha) return Number(linha.local) === 1 ? { customerId: null, customerLocalId: s } : { customerId: s, customerLocalId: null };
  if (UUID.test(s)) {
    const s2 = s.toLowerCase();
    const desceu = await db.um<{ id: string }>(
      `SELECT c.id FROM clientes c WHERE c.local = 0
         AND EXISTS (SELECT 1 FROM json_each(c.dados, '$.ids_locais') j WHERE lower(j.value) = ?) LIMIT 1`,
      [s2],
    );
    if (desceu) return { customerId: desceu.id, customerLocalId: null };
    const naFila = await db.um<{ op_id: string }>(
      `SELECT op_id FROM fila WHERE tipo = 'cliente.criar' AND lower(json_extract(payload, '$.customer_local_id')) = ? LIMIT 1`,
      [s2],
    );
    if (naFila) return { customerId: null, customerLocalId: s2 };
  }
  return { customerId: s, customerLocalId: null };
}

/**
 * Para a venda ONLINE (POST /pdv/sale): o carrinho pode estar com o id local
 * de uma cliente criada aqui sem internet. O servidor só conhece esse id se
 * a cliente entrou como nova; juntada com uma que já existia (ou ainda na
 * fila), o POST daria 404 CUSTOMER_NOT_FOUND e a venda travaria no balcão.
 *   - serverId: o id que o servidor conhece (mapa_ids da resposta do push, ou
 *     a cliente que desceu com este id em ids_locais);
 *   - pendente: o cliente.criar ainda não subiu (o servidor não a conhece);
 *   - os dois vazios: não é cliente criada aqui (o id vai como está).
 * Nunca lança.
 */
export async function clienteLocalNoServidor(
  db: AdaptadorDoBanco,
  id: string | null | undefined,
): Promise<{ serverId: string | null; pendente: boolean }> {
  const nada = { serverId: null, pendente: false };
  const s = texto(id);
  if (!s || !UUID.test(s)) return nada;
  const s2 = s.toLowerCase();
  try {
    const linha = await db.um<{ local: number }>('SELECT local FROM clientes WHERE id = ?', [s]);
    // Cliente do servidor (inclusive a criada aqui que entrou como nova e já desceu).
    if (linha && Number(linha.local) !== 1) return nada;
    const mapa = await db.um<{ server_id: string }>(
      `SELECT server_id FROM mapa_ids WHERE entidade = 'cliente' AND lower(local_id) = ? LIMIT 1`, [s2],
    );
    if (mapa && texto(mapa.server_id)) return { serverId: String(mapa.server_id), pendente: false };
    if (!linha) {
      const desceu = await db.um<{ id: string }>(
        `SELECT c.id FROM clientes c WHERE c.local = 0
           AND EXISTS (SELECT 1 FROM json_each(c.dados, '$.ids_locais') j WHERE lower(j.value) = ?) LIMIT 1`,
        [s2],
      );
      if (desceu) return { serverId: desceu.id, pendente: false };
    }
    const naFila = await db.um<{ op_id: string }>(
      `SELECT op_id FROM fila WHERE tipo = 'cliente.criar' AND status IN ('pendente', 'adiar')
          AND lower(json_extract(payload, '$.customer_local_id')) = ? LIMIT 1`,
      [s2],
    );
    return { serverId: null, pendente: !!naFila };
  } catch {
    return nada;
  }
}

// A resposta do push (local → server_id) é gravada em fila.ts
// (comandosDoClienteCriado), no mesmo lote da resposta.

/**
 * Descida de uma cliente com dados.ids_locais: apaga as cópias locais
 * (local = 1) que viraram ela. A linha com o mesmo id da que desce (cliente
 * nova, server_id = id local) é trocada pelo upsert logo depois.
 */
export function comandosDosIdsLocais(id: string, dados: Record<string, any>): Comando[] {
  const ids: string[] = [];
  if (Array.isArray(dados && dados.ids_locais)) {
    for (const x of dados.ids_locais as unknown[]) {
      const t = texto(x);
      if (t && t !== id && !ids.includes(t)) ids.push(t);
    }
  }
  if (!ids.length) return [];
  return [{
    sql: `DELETE FROM clientes WHERE local = 1 AND lower(id) IN (${ids.map(() => '?').join(', ')})`,
    params: ids.map((x) => x.toLowerCase()),
  }];
}
