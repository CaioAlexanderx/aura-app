// ============================================================
// AURA. — Descida do cadastro para o banco local (card ap-19, 14/12/2026)
//
// Plano Apps Aura, núcleo offline. Traz do servidor a cópia do cadastro
// (produtos, variantes, categorias, clientes, vendedores) e o saldo, e depois
// só o que mudou. Contrato: Aura-backend/docs/CONTRACT_SYNC_OFFLINE.md, seção 4
// (rotas GET /sync/snapshot e GET /sync/pull, Aura-backend#1239).
//
// COMO FUNCIONA
//   1. Sem cursor guardado (primeira vez, ou carga que caiu no meio): CARGA.
//      Marca "carga em andamento", apaga a cópia do cadastro e dos saldos (a
//      fila de saída NUNCA), baixa página por página cada entidade e grava.
//      O cursor da 1ª página da 1ª entidade só é guardado no fim, junto com
//      o fim da marca: carga pela metade nunca vira "pronta".
//   2. Com cursor: PULL. Cada resposta é gravada num lote só (mudanças +
//      cursor novo), tudo ou nada. Repete enquanto tem_mais.
//   3. Cursor recusado (400 CURSOR_INVALIDO, 410 CURSOR_EXPIRED): carga de novo.
//
// REGRAS
//   - Só escreve pelo lote() do adaptador: funciona igual pela ponte IPC do
//     PC (ipcBanco.ts) e ao lado do banco.
//   - "remover" de produto remove as variantes e os saldos dele.
//   - Entidade que o app ainda não conhece (promocao, forma_pagamento...)
//     é ignorada: o servidor pode ganhar entidade antes do app.
//   - O saldo gravado é o do servidor. O saldo que a tela mostra (servidor +
//     fila ainda não confirmada) é do ap-20.
//   - Crediário (ap-30b): a cliente desce com `crediario` (limite, saldo
//     devedor, bloqueio) e o fim do pull traz `crediario_loja`, guardado em
//     meta. Banco que já tinha a cópia antes do ap-30b (migração 4 do
//     esquema) relê só os clientes depois do próximo pull, sem apagar nada:
//     a cópia continua valendo para vender sem internet enquanto isso.
// ============================================================

import type { AdaptadorDoBanco, Comando } from './adaptador';
import { textoDeBusca } from './buscaLocal';
import { comandosDosIdsLocais } from './clienteLocal';
import { comandosDaLicencaNova, META_LICENCA_TEXTO } from './licencaLocal';
import { lerCrediarioDaLoja, META_CREDIARIO_LOJA } from './crediarioLocal';

// ------------------------------------------------------------
// O que vem do servidor
// ------------------------------------------------------------

export type EntidadeDaCarga = 'produtos' | 'variantes' | 'categorias' | 'clientes' | 'vendedores';

/** Ordem da carga: pai antes do filho. */
export const ENTIDADES_DA_CARGA: EntidadeDaCarga[] = ['categorias', 'produtos', 'variantes', 'clientes', 'vendedores'];

export interface ItemDaCarga {
  id: string;
  dados: Record<string, any>;
  atualizado_em?: string | null;
}

export interface PaginaDaCarga {
  entidade: EntidadeDaCarga;
  itens: ItemDaCarga[];
  proxima_pagina: string | null;
  cursor?: string;
}

export interface Mudanca {
  entidade: string;
  acao: 'upsert' | 'remover';
  id: string;
  dados?: Record<string, any>;
}

export interface RespostaDoPull {
  mudancas: Mudanca[];
  cursor: string;
  tem_mais: boolean;
  licenca?: string | null;
  /** ap-30b: condições do crediário da loja (fim do pull). */
  crediario_loja?: unknown;
}

/**
 * Quem fala com o servidor. O app real usa criarServidorDaDescida (abaixo,
 * com services/api); os testes passam um falso. Erro do servidor: lançar um
 * objeto com `status` e `data.code` (o ApiError do app já é assim).
 */
export interface ServidorDaDescida {
  snapshot(entidade: EntidadeDaCarga, pagina: string | null, limite: number): Promise<PaginaDaCarga>;
  pull(cursor: string, limite: number): Promise<RespostaDoPull>;
}

// ------------------------------------------------------------
// meta
// ------------------------------------------------------------

export const META_CURSOR = 'descida.cursor';
export const META_CARGA_EM_ANDAMENTO = 'descida.carga_em_andamento';
export const META_ULTIMA_DESCIDA = 'descida.ultima_em';
export const META_LICENCA = META_LICENCA_TEXTO;
/** ap-30b: reler os clientes (com o crediário) depois do próximo pull. Gravada pela migração 4 do esquema. */
export const META_RECARREGAR_CLIENTES = 'descida.recarregar_clientes';

const gravarMeta = (chave: string, valor: string | null): Comando => ({
  sql: 'INSERT INTO meta (chave, valor) VALUES (?, ?) ON CONFLICT (chave) DO UPDATE SET valor = excluded.valor',
  params: [chave, valor],
});
const apagarMeta = (chave: string): Comando => ({ sql: 'DELETE FROM meta WHERE chave = ?', params: [chave] });

async function lerMeta(db: AdaptadorDoBanco, chave: string): Promise<string | null> {
  const r = await db.um<{ valor: string | null }>('SELECT valor FROM meta WHERE chave = ?', [chave]);
  return r ? r.valor : null;
}

/** A cópia local está pronta para vender offline (carga completa ao menos uma vez e nenhuma pela metade). */
export async function descidaPronta(db: AdaptadorDoBanco): Promise<boolean> {
  const [cursor, emAndamento] = await Promise.all([lerMeta(db, META_CURSOR), lerMeta(db, META_CARGA_EM_ANDAMENTO)]);
  return !!cursor && !emAndamento;
}

// ------------------------------------------------------------
// Dado do servidor → linha do banco local
// ------------------------------------------------------------

const texto = (v: unknown): string | null => (v === null || v === undefined || v === '' ? null : String(v));
const numero = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const quando = (dados: Record<string, any> | undefined, atualizadoEm?: string | null, agora = new Date().toISOString()) =>
  texto(atualizadoEm) || texto(dados && dados.updated_at) || agora;

/** Separa o id de saldo do contrato: "product:<p>|variant:<v|null>". */
export function lerIdDoSaldo(id: string): { produto: string; variante: string } | null {
  const m = /^product:([^|]+)\|variant:(.+)$/.exec(String(id || ''));
  if (!m) return null;
  return { produto: m[1], variante: m[2] === 'null' ? '' : m[2] };
}

function gravarSaldo(produto: string, variante: string, qtd: unknown, em: string): Comando | null {
  const n = numero(qtd);
  if (n === null) return null;
  return {
    sql: `INSERT INTO saldos (produto_id, variante_id, stock_qty, atualizado_em) VALUES (?, ?, ?, ?)
          ON CONFLICT (produto_id, variante_id) DO UPDATE SET stock_qty = excluded.stock_qty, atualizado_em = excluded.atualizado_em`,
    params: [produto, variante, n, em],
  };
}

function comandosDoUpsert(entidade: string, id: string, dados: Record<string, any>, atualizadoEm?: string | null): Comando[] {
  const em = quando(dados, atualizadoEm);
  const json = JSON.stringify(dados);
  const out: (Comando | null)[] = [];
  switch (entidade) {
    case 'produto':
    case 'produtos':
      out.push({
        sql: `INSERT INTO produtos (id, company_id, nome, codigo_barras, sku, preco, categoria_id, ativo, dados, atualizado_em, busca)
              VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
              ON CONFLICT (id) DO UPDATE SET company_id = excluded.company_id, nome = excluded.nome,
                codigo_barras = excluded.codigo_barras, sku = excluded.sku, preco = excluded.preco,
                categoria_id = excluded.categoria_id, ativo = 1, dados = excluded.dados,
                atualizado_em = excluded.atualizado_em, busca = excluded.busca`,
        params: [
          id, texto(dados.company_id) ?? '', texto(dados.name) ?? '', texto(dados.barcode), texto(dados.sku),
          numero(dados.price), texto(dados.category), json, em,
          textoDeBusca(dados.name, dados.sku, dados.brand, dados.category),
        ],
      });
      out.push(gravarSaldo(id, '', dados.stock_qty, em));
      break;
    case 'variante':
    case 'variantes': {
      const produto = texto(dados.product_id);
      if (!produto) return [];
      out.push({
        sql: `INSERT INTO variantes (id, produto_id, codigo_barras, sku, ativo, dados, atualizado_em)
              VALUES (?, ?, ?, ?, 1, ?, ?)
              ON CONFLICT (id) DO UPDATE SET produto_id = excluded.produto_id, codigo_barras = excluded.codigo_barras,
                sku = excluded.sku, ativo = 1, dados = excluded.dados, atualizado_em = excluded.atualizado_em`,
        params: [id, produto, texto(dados.barcode), texto(dados.sku_suffix), json, em],
      });
      out.push(gravarSaldo(produto, id, dados.stock_qty, em));
      break;
    }
    case 'categoria':
    case 'categorias':
    case 'vendedor':
    case 'vendedores': {
      const tabela = entidade.startsWith('categoria') ? 'categorias' : 'vendedores';
      out.push({
        sql: `INSERT INTO ${tabela} (id, dados, atualizado_em) VALUES (?, ?, ?)
              ON CONFLICT (id) DO UPDATE SET dados = excluded.dados, atualizado_em = excluded.atualizado_em`,
        params: [id, json, em],
      });
      break;
    }
    case 'cliente':
    case 'clientes':
      // ap-13a: a cliente criada neste aparelho sem internet (local = 1) que
      // virou esta (dados.ids_locais) sai; o servidor é a verdade. Cliente
      // nova fica com o mesmo id e o upsert abaixo a marca local = 0.
      out.push(...comandosDosIdsLocais(id, dados));
      out.push({
        sql: `INSERT INTO clientes (id, company_id, nome, telefone, cpf, local, dados, atualizado_em)
              VALUES (?, ?, ?, ?, ?, 0, ?, ?)
              ON CONFLICT (id) DO UPDATE SET company_id = excluded.company_id, nome = excluded.nome,
                telefone = excluded.telefone, cpf = excluded.cpf, local = 0, dados = excluded.dados,
                atualizado_em = excluded.atualizado_em`,
        params: [id, texto(dados.company_id), texto(dados.name) ?? '', texto(dados.phone), texto(dados.cpf_cnpj), json, em],
      });
      break;
    case 'saldo': {
      const s = lerIdDoSaldo(id);
      if (s) out.push(gravarSaldo(s.produto, s.variante, dados.stock_qty, em));
      break;
    }
    default:
      // Entidade nova no servidor que este app ainda não usa.
      break;
  }
  return out.filter((c): c is Comando => c !== null);
}

function comandosDoRemover(entidade: string, id: string): Comando[] {
  switch (entidade) {
    case 'produto':
      return [
        { sql: 'DELETE FROM saldos WHERE produto_id = ?', params: [id] },
        { sql: 'DELETE FROM variantes WHERE produto_id = ?', params: [id] },
        { sql: 'DELETE FROM produtos WHERE id = ?', params: [id] },
      ];
    case 'variante':
      return [
        { sql: 'DELETE FROM saldos WHERE variante_id = ?', params: [id] },
        { sql: 'DELETE FROM variantes WHERE id = ?', params: [id] },
      ];
    case 'categoria':
      return [{ sql: 'DELETE FROM categorias WHERE id = ?', params: [id] }];
    case 'cliente':
      // Cliente criado no aparelho (local = 1) nunca é apagado pela descida.
      return [{ sql: 'DELETE FROM clientes WHERE id = ? AND local = 0', params: [id] }];
    case 'vendedor':
      return [{ sql: 'DELETE FROM vendedores WHERE id = ?', params: [id] }];
    case 'saldo': {
      const s = lerIdDoSaldo(id);
      return s ? [{ sql: 'DELETE FROM saldos WHERE produto_id = ? AND variante_id = ?', params: [s.produto, s.variante] }] : [];
    }
    default:
      return [];
  }
}

/** Comandos de uma mudança do pull (exportado para os testes). */
export function comandosDaMudanca(m: Mudanca): Comando[] {
  if (!m || typeof m.id !== 'string' || !m.id) return [];
  if (m.acao === 'remover') return comandosDoRemover(m.entidade, m.id);
  if (m.acao === 'upsert' && m.dados && typeof m.dados === 'object') return comandosDoUpsert(m.entidade, m.id, m.dados);
  return [];
}

// ------------------------------------------------------------
// Carga e pull
// ------------------------------------------------------------

export interface OpcoesDaDescida {
  /** Itens por página da carga (1 a 1000). Padrão 500. */
  limiteDaCarga?: number;
  /** Mudanças por pull (1 a 1000). Padrão 500. */
  limiteDoPull?: number;
  /** Teto de voltas de pull numa chamada (segurança contra laço). Padrão 200. */
  maxVoltas?: number;
  /** Progresso da carga, para a tela ("Baixando produtos: 1.500"). */
  aoProgredir?: (p: { entidade: EntidadeDaCarga; baixados: number }) => void;
  agora?: () => Date;
}

export interface ResultadoDaDescida {
  carga: boolean;
  /** Itens da carga ou mudanças do pull gravados. */
  gravados: number;
  voltas: number;
  licencaNova: boolean;
}

const LIMPAR_CADASTRO: Comando[] = [
  { sql: 'DELETE FROM saldos' },
  { sql: 'DELETE FROM variantes' },
  { sql: 'DELETE FROM produtos' },
  { sql: 'DELETE FROM categorias' },
  // Cliente criada no aparelho (local = 1) fica: a que já virou cliente do
  // servidor sai quando ela descer com ids_locais (ap-13a); a que foi
  // juntada com cliente de outra loja nunca desce e continua aqui.
  { sql: 'DELETE FROM clientes WHERE local = 0' },
  { sql: 'DELETE FROM vendedores' },
];

function codigoDoErro(e: any): string | null {
  return (e && e.data && typeof e.data.code === 'string' && e.data.code) || null;
}

/** O servidor recusou o cursor: só uma carga nova resolve. */
export function cursorRecusado(e: any): boolean {
  const codigo = codigoDoErro(e);
  return (e && e.status === 410) || codigo === 'CURSOR_EXPIRED' || codigo === 'CURSOR_INVALIDO';
}

/** Carga completa. Apaga a cópia do cadastro antes (nunca a fila). */
export async function carregarTudo(db: AdaptadorDoBanco, servidor: ServidorDaDescida, opts: OpcoesDaDescida = {}): Promise<ResultadoDaDescida> {
  const limite = Math.min(1000, Math.max(1, Math.trunc(opts.limiteDaCarga ?? 500)));
  const agora = opts.agora ?? (() => new Date());
  await db.lote([gravarMeta(META_CARGA_EM_ANDAMENTO, agora().toISOString()), ...LIMPAR_CADASTRO]);

  let cursor: string | null = null;
  let gravados = 0;
  let voltas = 0;
  for (const entidade of ENTIDADES_DA_CARGA) {
    let pagina: string | null = null;
    let baixados = 0;
    const vistas = new Set<string>();
    for (;;) {
      const r = await servidor.snapshot(entidade, pagina, limite);
      voltas++;
      if (!cursor) {
        if (!r.cursor) throw new Error('A carga do servidor veio sem cursor na primeira página.');
        cursor = r.cursor;
      }
      const itens = Array.isArray(r.itens) ? r.itens : [];
      const comandos = itens.flatMap((i) => (i && typeof i.id === 'string' && i.dados ? comandosDoUpsert(entidade, i.id, i.dados, i.atualizado_em) : []));
      if (comandos.length) await db.lote(comandos);
      baixados += itens.length;
      gravados += itens.length;
      if (opts.aoProgredir) opts.aoProgredir({ entidade, baixados });
      pagina = r.proxima_pagina || null;
      if (!pagina) break;
      if (vistas.has(pagina)) throw new Error(`A carga de ${entidade} repetiu a mesma página.`);
      vistas.add(pagina);
    }
  }
  await db.lote([
    gravarMeta(META_CURSOR, cursor),
    gravarMeta(META_ULTIMA_DESCIDA, agora().toISOString()),
    apagarMeta(META_CARGA_EM_ANDAMENTO),
    // A carga já trouxe os clientes com o crediário.
    apagarMeta(META_RECARREGAR_CLIENTES),
  ]);
  return { carga: true, gravados, voltas, licencaNova: false };
}

/** Pull a partir do cursor guardado, até o servidor dizer que acabou. */
export async function puxarMudancas(db: AdaptadorDoBanco, servidor: ServidorDaDescida, opts: OpcoesDaDescida = {}): Promise<ResultadoDaDescida> {
  const limite = Math.min(1000, Math.max(1, Math.trunc(opts.limiteDoPull ?? 500)));
  const maxVoltas = Math.max(1, Math.trunc(opts.maxVoltas ?? 200));
  const agora = opts.agora ?? (() => new Date());
  let cursor = await lerMeta(db, META_CURSOR);
  if (!cursor) throw new Error('Sem cursor: a carga inicial ainda não foi feita.');

  let gravados = 0;
  let voltas = 0;
  let licencaNova = false;
  for (;;) {
    const r = await servidor.pull(cursor, limite);
    voltas++;
    if (!r || typeof r.cursor !== 'string' || !r.cursor) throw new Error('O pull do servidor veio sem cursor.');
    const mudancas = Array.isArray(r.mudancas) ? r.mudancas : [];
    const comandos = mudancas.flatMap(comandosDaMudanca);
    comandos.push(gravarMeta(META_CURSOR, r.cursor), gravarMeta(META_ULTIMA_DESCIDA, agora().toISOString()));
    if (typeof r.licenca === 'string' && r.licenca) {
      // ap-33: o texto e a validade nova juntos (antes só o texto).
      comandos.push(...comandosDaLicencaNova(r.licenca));
      licencaNova = true;
    }
    // ap-30b: servidor antigo não manda; fica a última recebida.
    const loja = lerCrediarioDaLoja(r.crediario_loja);
    if (loja) comandos.push(gravarMeta(META_CREDIARIO_LOJA, JSON.stringify(loja)));
    // Mudanças e cursor no mesmo lote: ou grava tudo, ou o próximo pull repete.
    await db.lote(comandos);
    gravados += mudancas.length;
    cursor = r.cursor;
    if (!r.tem_mais || voltas >= maxVoltas) break;
  }
  const marca = await lerMeta(db, META_RECARREGAR_CLIENTES);
  if (marca && !(Date.parse(marca) > agora().getTime())) {
    // Falhou (rede caiu no meio): a marca fica e a próxima rodada repete; o
    // pull já gravado vale.
    try {
      gravados += await recarregarClientes(db, servidor, opts);
      voltas++;
    } catch (e) {
      console.warn('[descida] releitura dos clientes ficou para a próxima rodada:', (e as any)?.message || e);
    }
  }
  return { carga: false, gravados, voltas, licencaNova };
}

/**
 * ap-30b: relê os clientes (snapshot da entidade) e grava por cima, sem
 * apagar a cópia nem mexer no cursor: o que mudar durante a leitura vem no
 * pull (upsert repetido é inofensivo). Só tira a marca no fim; caiu no meio,
 * a próxima rodada repete.
 */
async function recarregarClientes(db: AdaptadorDoBanco, servidor: ServidorDaDescida, opts: OpcoesDaDescida): Promise<number> {
  const limite = Math.min(1000, Math.max(1, Math.trunc(opts.limiteDaCarga ?? 500)));
  const agora = opts.agora ?? (() => new Date());
  let pagina: string | null = null;
  let gravados = 0;
  let vistos = 0;
  let comCrediario = 0;
  const vistas = new Set<string>();
  for (;;) {
    const r = await servidor.snapshot('clientes', pagina, limite);
    const itens = Array.isArray(r.itens) ? r.itens : [];
    const comandos = itens.flatMap((i) => (i && typeof i.id === 'string' && i.dados ? comandosDoUpsert('clientes', i.id, i.dados, i.atualizado_em) : []));
    if (comandos.length) await db.lote(comandos);
    vistos += itens.length;
    comCrediario += itens.filter((i) => i && i.dados && 'crediario' in i.dados).length;
    gravados += itens.length;
    pagina = r.proxima_pagina || null;
    if (!pagina) break;
    if (vistas.has(pagina)) throw new Error('A releitura dos clientes repetiu a mesma página.');
    vistas.add(pagina);
  }
  // Servidor ainda sem o ap-30b (nenhuma cliente com `crediario`): tenta de
  // novo daqui a 6 horas, em vez de reler a cada rodada.
  const semCrediario = vistos > 0 && comCrediario === 0;
  await db.lote([semCrediario
    ? gravarMeta(META_RECARREGAR_CLIENTES, new Date(agora().getTime() + 6 * 3600 * 1000).toISOString())
    : apagarMeta(META_RECARREGAR_CLIENTES)]);
  return gravados;
}

/**
 * Uma rodada de descida: carga se não há cópia pronta, senão pull; cursor
 * recusado pelo servidor vira carga nova. Erro de rede ou do freio (426/423)
 * sobe para quem chamou: a cópia local continua como estava.
 */
export async function sincronizarDescida(db: AdaptadorDoBanco, servidor: ServidorDaDescida, opts: OpcoesDaDescida = {}): Promise<ResultadoDaDescida> {
  if (!(await descidaPronta(db))) return carregarTudo(db, servidor, opts);
  try {
    return await puxarMudancas(db, servidor, opts);
  } catch (e) {
    if (cursorRecusado(e)) return carregarTudo(db, servidor, opts);
    throw e;
  }
}

/** Evita duas descidas ao mesmo tempo no mesmo banco (tela e timer, por exemplo). */
export function descidaUmaPorVez() {
  let atual: Promise<ResultadoDaDescida> | null = null;
  return (db: AdaptadorDoBanco, servidor: ServidorDaDescida, opts?: OpcoesDaDescida): Promise<ResultadoDaDescida> => {
    if (atual) return atual;
    atual = sincronizarDescida(db, servidor, opts).finally(() => { atual = null; });
    return atual;
  };
}

// ------------------------------------------------------------
// Servidor de verdade (services/api)
// ------------------------------------------------------------

type Pedir = <T>(path: string, opts?: { headers?: Record<string, string>; retry?: number; timeout?: number }) => Promise<T>;

/** ap-15: a fila deste aparelho, para o painel de saúde do servidor (opcional). */
export type ContagemDaFila = { fila?: number; fila_desde?: string | null };

/** "&fila=3&fila_desde=..." (ap-15); vazio sem contagem. */
export function parametrosDaFila(c?: ContagemDaFila | null): string {
  if (!c || !Number.isSafeInteger(c.fila) || (c.fila as number) < 0) return '';
  return `&fila=${c.fila}` + (c.fila_desde ? `&fila_desde=${encodeURIComponent(c.fila_desde)}` : '');
}

/**
 * As duas rotas, com o X-Aura-Device do aparelho. `pedir` é o request() de services/api.
 * `contagem` (ap-15, opcional) vai junto como ?fila=&fila_desde= para o painel de saúde.
 */
export function criarServidorDaDescida(pedir: Pedir, companyId: string, deviceId: string, contagem?: ContagemDaFila | null): ServidorDaDescida {
  const base = '/companies/' + encodeURIComponent(companyId) + '/sync';
  const headers = { 'X-Aura-Device': deviceId };
  const extra = parametrosDaFila(contagem);
  return {
    snapshot: (entidade, pagina, limite) =>
      pedir<PaginaDaCarga>(
        `${base}/snapshot?entidade=${encodeURIComponent(entidade)}&limite=${limite}` + (pagina ? `&pagina=${encodeURIComponent(pagina)}` : '') + extra,
        { headers, retry: 1, timeout: 60000 },
      ),
    pull: (cursor, limite) =>
      pedir<RespostaDoPull>(`${base}/pull?cursor=${encodeURIComponent(cursor)}&limite=${limite}` + extra, { headers, retry: 1, timeout: 30000 }),
  };
}
