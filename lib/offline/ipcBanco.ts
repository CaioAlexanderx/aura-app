// ============================================================
// AURA. — Banco local pela ponte IPC do desktop (card ap-17, 12/12/2026)
//
// No app de PC o arquivo SQLite mora no processo principal do Electron (é lá
// que o better-sqlite3 roda). A tela (renderer) não abre o arquivo: manda cada
// chamada pela ponte do preload (window.auraDesktop.banco) e o principal
// responde. Este arquivo é o contrato dos dois lados:
//
//   - CANAL_BANCO, PedidoDoBanco, RespostaDoBanco: o formato da conversa.
//   - tratarPedidoDoBanco(): o que o principal faz com cada pedido. É puro
//     (recebe o adaptador), então o handler do Electron é uma linha:
//       ipcMain.handle(CANAL_BANCO, (_e, p) => tratarPedidoDoBanco(adaptador, p))
//   - criarAdaptadorIpc(): o AdaptadorDoBanco do lado da tela.
//
// POR QUE A TRANSAÇÃO PELA PONTE É SÓ EM LOTE
//   Uma transacao(fn) com await no meio, pela ponte, deixaria um BEGIN aberto
//   no principal entre várias idas e voltas. Se a tela recarrega, trava ou
//   fecha nesse meio, a transação fica pendurada segurando a trava de escrita
//   e todo o resto do app (inclusive a fila de vendas) para de gravar.
//   Recolher os comandos de fn e mandar no fim também não serve: leitura no
//   meio não teria resposta e executar() teria que devolver número inventado,
//   ou seja, algo que parece atômico sem ser. Então: pela ponte, o que precisa
//   ser tudo-ou-nada vai em lote([...]), que o principal roda de uma vez só
//   dentro de BEGIN/COMMIT, sem ceder a vez. transacao(fn) na ponte recusa com
//   erro claro (TRANSACAO_IPC_SO_LOTE). O código offline compartilhado usa
//   lote(); leitura que decide a escrita (saldo, por exemplo) é feita antes,
//   e o estoque anda por delta (contrato, seção 4), que não depende dela.
//
// A RESPOSTA É UM ENVELOPE, NÃO UM throw
//   ipcRenderer.invoke perde code e outros campos do erro lançado no
//   principal (só chega a mensagem). Por isso o principal devolve
//   { ok: false, erro } e a tela recria o erro com code/mensagem.
//
// Este arquivo NÃO importa nada do Electron nem módulo nativo.
// ============================================================

import {
  AdaptadorDoBanco,
  Comando,
  ErroDoBanco,
  ErroSerializado,
  ParametroSql,
  ResultadoDaExecucao,
  desserializarErro,
  serializarErro,
} from './adaptador';

/** Canal do ipcMain.handle / ipcRenderer.invoke. */
export const CANAL_BANCO = 'aura:banco';

/** Operações que a tela pode pedir. Fora desta lista, o principal recusa. */
export const OPERACOES_PERMITIDAS = ['executar', 'um', 'todos', 'lote'] as const;
export type OperacaoDoBanco = (typeof OPERACOES_PERMITIDAS)[number];

export type PedidoDoBanco =
  | { op: 'executar'; sql: string; params?: ParametroSql[] }
  | { op: 'um'; sql: string; params?: ParametroSql[] }
  | { op: 'todos'; sql: string; params?: ParametroSql[] }
  | { op: 'lote'; comandos: Comando[] };

export type RespostaDoBanco =
  | { ok: true; valor: unknown }
  | { ok: false; erro: ErroSerializado };

/** O que o preload expõe (window.auraDesktop.banco). */
export interface PonteDoBanco {
  pedir(pedido: PedidoDoBanco): Promise<RespostaDoBanco>;
}

// Códigos dos nossos erros (os do SQLite vêm do driver).
export const ERRO_PEDIDO_INVALIDO = 'PEDIDO_INVALIDO';
export const ERRO_OPERACAO_RECUSADA = 'OPERACAO_RECUSADA';
export const ERRO_SQL_RECUSADO = 'SQL_RECUSADO';
export const ERRO_TRANSACAO_IPC = 'TRANSACAO_IPC_SO_LOTE';

// Controle de transação e acesso a outro arquivo ficam com o principal:
// BEGIN solto pela ponte é exatamente a transação pendurada descrita acima, e
// ATTACH/DETACH/VACUUM INTO abririam ou criariam arquivos fora do banco.
const SQL_PROIBIDO = /^(BEGIN|COMMIT|END|ROLLBACK|SAVEPOINT|RELEASE|ATTACH|DETACH|VACUUM)\b/i;

function semComentarioNoInicio(sql: string): string {
  let s = sql.trimStart();
  for (;;) {
    if (s.startsWith('--')) {
      const fim = s.indexOf('\n');
      s = fim < 0 ? '' : s.slice(fim + 1).trimStart();
    } else if (s.startsWith('/*')) {
      const fim = s.indexOf('*/');
      s = fim < 0 ? '' : s.slice(fim + 2).trimStart();
    } else return s;
  }
}

const recusa = (mensagem: string, codigo: string): RespostaDoBanco => ({
  ok: false,
  erro: { nome: 'ErroDoBanco', mensagem, codigo },
});

function parametroValido(p: unknown): boolean {
  return (
    p === null ||
    p === undefined ||
    typeof p === 'string' ||
    typeof p === 'number' ||
    typeof p === 'bigint' ||
    typeof p === 'boolean' ||
    p instanceof Uint8Array
  );
}

/** Valida um comando que veio da tela. Devolve a mensagem do problema, ou null. */
function problemaNoComando(sql: unknown, params: unknown): { mensagem: string; codigo: string } | null {
  if (typeof sql !== 'string' || !sql.trim()) return { mensagem: 'Pedido sem SQL.', codigo: ERRO_PEDIDO_INVALIDO };
  if (params !== undefined && (!Array.isArray(params) || !params.every(parametroValido))) {
    return { mensagem: 'Parâmetros do pedido inválidos.', codigo: ERRO_PEDIDO_INVALIDO };
  }
  if (SQL_PROIBIDO.test(semComentarioNoInicio(sql))) {
    return { mensagem: 'Controle de transação e outros arquivos ficam com o processo principal; use lote().', codigo: ERRO_SQL_RECUSADO };
  }
  return null;
}

/**
 * Lado do processo principal: atende um pedido da tela com o adaptador local.
 * Nunca lança: todo erro volta no envelope.
 */
export async function tratarPedidoDoBanco(adaptador: AdaptadorDoBanco, pedido: unknown): Promise<RespostaDoBanco> {
  if (!pedido || typeof pedido !== 'object') return recusa('Pedido inválido.', ERRO_PEDIDO_INVALIDO);
  const p = pedido as Record<string, unknown>;
  const op = p.op;
  if (typeof op !== 'string' || !(OPERACOES_PERMITIDAS as readonly string[]).includes(op)) {
    return recusa(`Operação não permitida pela ponte: ${String(op)}`, ERRO_OPERACAO_RECUSADA);
  }

  try {
    if (op === 'lote') {
      if (!Array.isArray(p.comandos)) return recusa('Lote sem lista de comandos.', ERRO_PEDIDO_INVALIDO);
      const comandos: Comando[] = [];
      for (const c of p.comandos as unknown[]) {
        const cc = (c && typeof c === 'object' ? c : {}) as Record<string, unknown>;
        const problema = problemaNoComando(cc.sql, cc.params);
        if (problema) return recusa(problema.mensagem, problema.codigo);
        comandos.push({ sql: cc.sql as string, params: cc.params as ParametroSql[] | undefined });
      }
      return { ok: true, valor: await adaptador.lote(comandos) };
    }

    const problema = problemaNoComando(p.sql, p.params);
    if (problema) return recusa(problema.mensagem, problema.codigo);
    const sql = p.sql as string;
    const params = p.params as ParametroSql[] | undefined;
    if (op === 'executar') return { ok: true, valor: await adaptador.executar(sql, params) };
    if (op === 'um') return { ok: true, valor: await adaptador.um(sql, params) };
    return { ok: true, valor: await adaptador.todos(sql, params) };
  } catch (e) {
    return { ok: false, erro: serializarErro(e) };
  }
}

/**
 * Lado da tela: AdaptadorDoBanco que fala com o principal pela ponte.
 * fechar() só desliga este lado; quem fecha o arquivo é o principal.
 */
export function criarAdaptadorIpc(ponte: PonteDoBanco): AdaptadorDoBanco {
  let fechado = false;

  async function pedir<T>(pedido: PedidoDoBanco): Promise<T> {
    if (fechado) throw new ErroDoBanco('O banco local já foi fechado.', 'BANCO_FECHADO');
    let r: RespostaDoBanco;
    try {
      r = await ponte.pedir(pedido);
    } catch (e) {
      // Falha da própria ponte (principal caiu, canal sem handler).
      throw desserializarErro(serializarErro(e));
    }
    if (!r || typeof r !== 'object') throw new ErroDoBanco('Resposta inválida do processo principal.', 'RESPOSTA_INVALIDA');
    if (!r.ok) throw desserializarErro(r.erro);
    return r.valor as T;
  }

  return {
    executar: (sql, params) => pedir<ResultadoDaExecucao>({ op: 'executar', sql, params }),
    um: (sql, params) => pedir<any>({ op: 'um', sql, params }).then((v) => (v === null ? undefined : v)),
    todos: (sql, params) => pedir<any[]>({ op: 'todos', sql, params }),
    lote: (comandos) => pedir<ResultadoDaExecucao[]>({ op: 'lote', comandos }),
    transacao: () =>
      Promise.reject(
        new ErroDoBanco('Pela ponte do desktop a transação é só em lote: use lote([...]).', ERRO_TRANSACAO_IPC),
      ),
    fechar: async () => {
      fechado = true;
    },
  };
}
