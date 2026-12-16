/**
 * @jest-environment node
 */
// ap-18 (14/12/2026): fila de saída num SQLite de verdade (node:sqlite) e um
// servidor falso no contrato do POST /sync/push (Aura-backend
// docs/CONTRACT_SYNC_OFFLINE.md §2 e src/services/sync/push.js).
import { criarAdaptadorSincrono, abrirBancoLocal, AdaptadorLocal } from '@/lib/offline/adaptador';
import {
  enfileirar, comandoDeEnfileirar, enviarFila, envioUmPorVez, resumoDaFila, operacoesNaoConfirmadas, uuidV7, horaComFuso,
  classificarErroDoLote, esperaDepoisDeFalhas, criarServidorDaFila, EnvioParado, LoteDoPush, RespostaDoPush, ServidorDaFila,
  contagemParaOServidor,
  OperacaoNaFila, MAX_OPS_POR_LOTE,
} from '@/lib/offline/fila';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { DatabaseSync } = require('node:sqlite');

const abertos: AdaptadorLocal[] = [];
async function banco() {
  const a = criarAdaptadorSincrono(new DatabaseSync(':memory:'));
  abertos.push(a);
  return abrirBancoLocal(a);
}
afterEach(async () => {
  for (const a of abertos.splice(0)) await a.fechar().catch(() => undefined);
});

const DEV = 'dev_01JDDDDDDDDDDDDDDDDDDDDDDD';
const T0 = new Date('2026-12-14T15:00:00Z');
const relogio = (d = T0) => { let agora = d; return { agora: () => agora, andar: (s: number) => { agora = new Date(agora.getTime() + s * 1000); } }; };

const linhas = (db: AdaptadorLocal) => db.todos<OperacaoNaFila>('SELECT * FROM fila ORDER BY device_seq');
const venda = (n: number) => ({ tipo: 'venda.criar' as const, payload: { n }, sessaoLocalId: 's1', userId: 'u1' });

/**
 * Servidor falso com a regra do push.js: lote contíguo, SEQ_GAP pelo
 * ultimo_seq, idempotência por op_id, depois de um adiar as seguintes voltam
 * AGUARDA_ANTERIOR. `decidir` escolhe o resultado de cada operação nova.
 */
function servidorFalso(decidir: (op: any) => any = () => ({ status: 'aplicada' })) {
  const gravadas = new Map<string, any>();
  const lotes: LoteDoPush[] = [];
  let ultimo: number | null = null;
  const s: ServidorDaFila & { lotes: LoteDoPush[]; gravadas: Map<string, any>; falhar: any; ultimo: () => number | null; setUltimo: (n: number | null) => void } = {
    lotes, gravadas, falhar: null,
    ultimo: () => ultimo,
    setUltimo: (n) => { ultimo = n; },
    async push(lote) {
      lotes.push(JSON.parse(JSON.stringify(lote)));
      if (s.falhar) { const e = s.falhar; s.falhar = null; throw e; }
      if (ultimo !== null && lote.ops[0].device_seq > ultimo + 1) {
        throw Object.assign(new Error('gap'), { status: 409, data: { code: 'SEQ_GAP', esperado_seq: ultimo + 1 } });
      }
      lote.ops.forEach((o, i) => { if (i && o.device_seq !== lote.ops[i - 1].device_seq + 1) throw new Error('lote não contíguo'); });
      const resultados: any[] = [];
      let parou = false;
      for (const op of lote.ops) {
        if (parou) { resultados.push({ op_id: op.op_id, status: 'adiar', erro: { code: 'AGUARDA_ANTERIOR', retry_after: 30 } }); continue; }
        const ja = gravadas.get(op.op_id);
        let r: any;
        if (ja) r = { status: ja.status === 'rejeitada' ? 'rejeitada' : 'repetida', server_id: ja.server_id };
        else {
          r = decidir(op);
          if (r.status !== 'adiar') gravadas.set(op.op_id, { ...r, server_id: r.server_id ?? `srv-${op.device_seq}` });
          if (r.status !== 'adiar' && r.status !== 'rejeitada') r = { ...r, server_id: r.server_id ?? `srv-${op.device_seq}` };
        }
        resultados.push({ op_id: op.op_id, ...r });
        ultimo = Math.max(ultimo ?? 0, op.device_seq);
        if (r.status === 'adiar') parou = true;
      }
      return { resultados, licenca: 'LIC', pull_sugerido: resultados.some((r) => r.status === 'aplicada') } as RespostaDoPush;
    },
  };
  return s;
}

describe('enfileirar', () => {
  test('op_id v7, device_seq em ordem, hora com fuso e payload em JSON', async () => {
    const db = await banco();
    const a = await enfileirar(db, venda(1), T0);
    const b = await enfileirar(db, venda(2), T0);
    expect([a.deviceSeq, b.deviceSeq]).toEqual([1, 2]);
    expect(a.opId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    const [l] = await linhas(db);
    expect(l).toMatchObject({ tipo: 'venda.criar', status: 'pendente', sessao_local_id: 's1', user_id: 'u1', payload: '{"n":1}', tentativas: 0 });
    expect(l.feito_em).toMatch(/^2026-12-14T\d{2}:00:00\.000[+-]\d{2}:\d{2}$/);
  });

  test('uuidV7 ordena pela hora e não repete', () => {
    const ids = Array.from({ length: 1000 }, (_, i) => uuidV7(T0.getTime() + i));
    expect(new Set(ids).size).toBe(1000);
    expect([...ids].sort()).toEqual(ids);
    expect(uuidV7(0).startsWith('00000000-0000-7')).toBe(true);
  });

  test('horaComFuso volta para o mesmo instante', () => {
    const d = new Date('2026-12-05T17:32:10.512Z');
    expect(new Date(horaComFuso(d)).getTime()).toBe(d.getTime());
  });

  test('comandoDeEnfileirar vai junto de outra gravação: tudo ou nada', async () => {
    const db = await banco();
    const { comando } = comandoDeEnfileirar(venda(1), T0);
    await expect(db.lote([comando, { sql: 'INSERT INTO tabela_que_nao_existe VALUES (1)' }])).rejects.toThrow();
    expect(await linhas(db)).toHaveLength(0);
  });
});

describe('contagem para o servidor (ap-15)', () => {
  test('fila vazia: 0 e sem data; com fila: a mais velha; banco com erro: nada', async () => {
    const db = await banco();
    expect(await contagemParaOServidor(db)).toEqual({ fila: 0, fila_desde: null });
    await enfileirar(db, venda(1), T0);
    await enfileirar(db, venda(2), new Date(T0.getTime() + 60000));
    expect(await contagemParaOServidor(db)).toEqual({ fila: 2, fila_desde: T0.toISOString() });
    const quebrado: any = { um: async () => { throw new Error('banco fechado'); } };
    expect(await contagemParaOServidor(quebrado)).toEqual({});
  });
});

describe('envio', () => {
  test('tudo aplicado sai da fila; licença guardada; pull sugerido', async () => {
    const db = await banco();
    for (let i = 1; i <= 3; i++) await enfileirar(db, venda(i), T0);
    const srv = servidorFalso();
    const r = await enviarFila(db, srv, DEV, relogio());
    expect(r).toMatchObject({ enviadas: 3, porStatus: { aplicada: 3 }, lotes: 1, licencaNova: true, pullSugerido: true, proximaEm: null });
    expect(srv.lotes[0]).toMatchObject({ device_id: DEV, ops: [{ device_seq: 1, payload: { n: 1 } }, { device_seq: 2 }, { device_seq: 3 }] });
    // ap-15: a fila antes do lote vai junto, para o painel de saúde do servidor.
    expect(srv.lotes[0]).toMatchObject({ fila: 3, fila_desde: T0.toISOString() });
    expect((await linhas(db)).map((l) => [l.status, l.server_id])).toEqual([['aplicada', 'srv-1'], ['aplicada', 'srv-2'], ['aplicada', 'srv-3']]);
    expect((await db.um<any>(`SELECT valor FROM meta WHERE chave = 'licenca'`)).valor).toBe('LIC');
    expect(await enviarFila(db, srv, DEV, relogio())).toMatchObject({ enviadas: 0, lotes: 0 });
  });

  test('pendente vira pendencia, rejeitada fica na lista; resposta guardada', async () => {
    const db = await banco();
    for (let i = 1; i <= 3; i++) await enfileirar(db, venda(i), T0);
    const srv = servidorFalso((op) => (op.payload.n === 2
      ? { status: 'pendente', pendencias: [{ tipo: 'ESTOQUE_NEGATIVO' }] }
      : op.payload.n === 3 ? { status: 'rejeitada', erro: { code: 'PAYLOAD_INVALIDO' } } : { status: 'aplicada' }));
    const r = await enviarFila(db, srv, DEV, relogio());
    expect(r.porStatus).toEqual({ aplicada: 1, pendencia: 1, rejeitada: 1 });
    const ls = await linhas(db);
    expect(ls.map((l) => l.status)).toEqual(['aplicada', 'pendencia', 'rejeitada']);
    expect(JSON.parse(ls[1].resposta!).pendencias).toEqual([{ tipo: 'ESTOQUE_NEGATIVO' }]);
    expect(JSON.parse(ls[2].resposta!).erro.code).toBe('PAYLOAD_INVALIDO');
    expect(await resumoDaFila(db)).toEqual({ aEnviar: 0, vendasAEnviar: 0, comPendencia: 1, rejeitadas: 1, maisAntiga: null });
  });

  test('adiar segura as seguintes até a hora; depois sobe em ordem', async () => {
    const db = await banco();
    for (let i = 1; i <= 3; i++) await enfileirar(db, venda(i), T0);
    let vezes = 0;
    const srv = servidorFalso((op) => (op.payload.n === 2 && vezes++ === 0 ? { status: 'adiar', erro: { code: 'TEMPORARIO', retry_after: 30 } } : { status: 'aplicada' }));
    const rel = relogio();
    const r1 = await enviarFila(db, srv, DEV, rel);
    expect(r1.porStatus).toEqual({ aplicada: 1 });
    expect(r1.proximaEm).toBe('2026-12-14T15:00:30.000Z');
    expect((await linhas(db)).map((l) => [l.status, l.tentativas])).toEqual([['aplicada', 0], ['adiar', 1], ['adiar', 1]]);

    rel.andar(10);
    expect(await enviarFila(db, srv, DEV, rel)).toMatchObject({ lotes: 0, proximaEm: '2026-12-14T15:00:30.000Z' });
    expect(srv.lotes).toHaveLength(1);

    rel.andar(25);
    const r3 = await enviarFila(db, srv, DEV, rel);
    expect(r3.porStatus).toEqual({ aplicada: 2 });
    expect(srv.lotes[1].ops.map((o) => o.device_seq)).toEqual([2, 3]);
    expect((await linhas(db)).every((l) => l.status === 'aplicada')).toBe(true);
  });

  test('erro do lote inteiro: nada sai da fila e vira EnvioParado', async () => {
    const casos: [any, string, boolean][] = [
      [Object.assign(new Error('x'), { status: 0, isNetworkError: true }), 'SEM_CONEXAO', true],
      [Object.assign(new Error('x'), { status: 401, data: {} }), 'SESSAO', true],
      [Object.assign(new Error('x'), { status: 403, data: { code: 'DEVICE_REVOKED' } }), 'DEVICE_REVOKED', false],
      [Object.assign(new Error('x'), { status: 423, data: { code: 'SYNC_DISABLED' } }), 'SYNC_DISABLED', true],
      [Object.assign(new Error('x'), { status: 426, data: { code: 'CLIENT_TOO_OLD' } }), 'CLIENT_TOO_OLD', false],
      [Object.assign(new Error('x'), { status: 503, data: { code: 'SYNC_NAO_PRONTO' } }), 'SYNC_NAO_PRONTO', true],
      [Object.assign(new Error('x'), { status: 502, data: {} }), 'ERRO_DO_SERVIDOR', true],
    ];
    for (const [erro, codigo, deNovo] of casos) {
      const db = await banco();
      await enfileirar(db, venda(1), T0);
      const srv = servidorFalso();
      srv.falhar = erro;
      const e = await enviarFila(db, srv, DEV, relogio()).catch((x) => x);
      expect(e).toBeInstanceOf(EnvioParado);
      expect([e.codigo, e.tentarDeNovo]).toEqual([codigo, deNovo]);
      expect((await linhas(db)).map((l) => [l.status, l.tentativas])).toEqual([['pendente', 0]]);
    }
  });

  test('resposta perdida (rede caiu depois de gravar): o reenvio volta "repetida" e não duplica', async () => {
    const db = await banco();
    await enfileirar(db, venda(1), T0);
    const srv = servidorFalso();
    const push = srv.push.bind(srv);
    srv.push = async (l) => { await push(l); throw Object.assign(new Error('timeout'), { status: 0, isNetworkError: true }); };
    await expect(enviarFila(db, srv, DEV, relogio())).rejects.toBeInstanceOf(EnvioParado);
    srv.push = push;
    const r = await enviarFila(db, srv, DEV, relogio());
    expect(r.porStatus).toEqual({ repetida: 1 });
    expect(srv.gravadas.size).toBe(1);
    expect((await linhas(db))[0]).toMatchObject({ status: 'repetida', server_id: 'srv-1' });
  });

  test('SEQ_GAP: reenvia desde o esperado_seq; o que já tinha saído volta "repetida" e não muda', async () => {
    const db = await banco();
    for (let i = 1; i <= 3; i++) await enfileirar(db, venda(i), T0);
    const srv = servidorFalso();
    await enviarFila(db, srv, DEV, relogio());
    await enfileirar(db, venda(4), T0);
    // O servidor perdeu as duas últimas (restaurado de um backup, por exemplo).
    srv.setUltimo(1);
    srv.gravadas.delete((await linhas(db))[2].op_id);
    const r = await enviarFila(db, srv, DEV, relogio());
    expect(srv.lotes.slice(-1)[0].ops.map((o) => o.device_seq)).toEqual([2, 3, 4]);
    expect(r.porStatus).toEqual({ aplicada: 1 });
    expect((await linhas(db)).map((l) => l.status)).toEqual(['aplicada', 'aplicada', 'aplicada', 'aplicada']);
  });

  test('SEQ_GAP sem o começo na fila local para e pede suporte', async () => {
    const db = await banco();
    await enfileirar(db, venda(1), T0);
    const srv = servidorFalso();
    await enfileirar(db, venda(2), T0);
    // Linha 1 sumiu da fila local (o que a regra proíbe); o servidor quer desde a 1.
    await db.executar('DELETE FROM fila WHERE device_seq = 1');
    srv.setUltimo(0);
    await expect(enviarFila(db, srv, DEV, relogio())).rejects.toMatchObject({ codigo: 'SEQ_GAP', tentarDeNovo: false });
    expect(srv.lotes).toHaveLength(1);
  });

  test('lote de até 100; 250 operações sobem em 3 lotes contíguos', async () => {
    const db = await banco();
    for (let i = 1; i <= 250; i++) await enfileirar(db, venda(i), T0);
    const srv = servidorFalso();
    const r = await enviarFila(db, srv, DEV, relogio());
    expect(r).toMatchObject({ enviadas: 250, lotes: 3 });
    expect(srv.lotes.map((l) => l.ops.length)).toEqual([MAX_OPS_POR_LOTE, MAX_OPS_POR_LOTE, 50]);
  });

  test('lote respeita 1 MB', async () => {
    const db = await banco();
    const grande = 'x'.repeat(300 * 1024);
    for (let i = 1; i <= 5; i++) await enfileirar(db, { ...venda(i), payload: { grande } }, T0);
    const srv = servidorFalso();
    await enviarFila(db, srv, DEV, relogio());
    expect(srv.lotes.map((l) => l.ops.length)).toEqual([3, 2]);
  });

  test('operação do lote sem resposta fica e segura as seguintes', async () => {
    const db = await banco();
    for (let i = 1; i <= 2; i++) await enfileirar(db, venda(i), T0);
    const srv: ServidorDaFila = { push: async (l) => ({ resultados: [{ op_id: l.ops[0].op_id, status: 'aplicada', server_id: 'a' }] }) };
    const r = await enviarFila(db, srv, DEV, relogio());
    expect(r).toMatchObject({ enviadas: 1, lotes: 1 });
    expect((await linhas(db)).map((l) => l.status)).toEqual(['aplicada', 'pendente']);
  });

  test('dois envios ao mesmo tempo viram um', async () => {
    const db = await banco();
    await enfileirar(db, venda(1), T0);
    const srv = servidorFalso();
    const enviar = envioUmPorVez();
    const [a, b] = await Promise.all([enviar(db, srv, DEV, relogio()), enviar(db, srv, DEV, relogio())]);
    expect(a).toBe(b);
    expect(srv.lotes).toHaveLength(1);
  });
});

describe('travas', () => {
  test('hora de adiar marcada com o relógio adiantado não segura a fila para sempre', async () => {
    const db = await banco();
    await enfileirar(db, venda(1), T0);
    // Marcada com o relógio um ano à frente.
    await db.executar(`UPDATE fila SET status = 'adiar', proxima_em = '2027-12-14T15:00:00.000Z'`);
    const r = await enviarFila(db, servidorFalso(), DEV, relogio());
    expect(r.porStatus).toEqual({ aplicada: 1 });
  });

  test('resposta 200 sem resultados não tira nada da fila', async () => {
    const db = await banco();
    await enfileirar(db, venda(1), T0);
    const srv: ServidorDaFila = { push: async () => (null as any) };
    await expect(enviarFila(db, srv, DEV, relogio())).rejects.toMatchObject({ codigo: 'ERRO_DO_SERVIDOR', tentarDeNovo: true });
    expect((await linhas(db))[0].status).toBe('pendente');
  });
});

describe('apoio', () => {
  test('operacoesNaoConfirmadas e resumo', async () => {
    const db = await banco();
    await enfileirar(db, venda(1), T0);
    await enfileirar(db, { tipo: 'caixa.abrir', payload: {} }, T0);
    expect((await operacoesNaoConfirmadas(db, 'venda.criar')).map((o) => o.tipo)).toEqual(['venda.criar']);
    expect(await resumoDaFila(db)).toMatchObject({ aEnviar: 2, maisAntiga: T0.toISOString() });
  });

  test('espera exponencial com teto de 5 minutos', () => {
    expect([1, 2, 3, 10, 100].map(esperaDepoisDeFalhas)).toEqual([5000, 10000, 20000, 300000, 300000]);
  });

  test('classificarErroDoLote mantém EnvioParado', () => {
    const e = new EnvioParado('SEQ_GAP', false);
    expect(classificarErroDoLote(e)).toBe(e);
  });

  test('servidor de verdade: POST com X-Aura-Device e sem repetição automática', async () => {
    const pedidos: any[] = [];
    const pedir: any = async (path: string, opts: any) => { pedidos.push([path, opts]); return { resultados: [] }; };
    await criarServidorDaFila(pedir, 'emp 1').push({ device_id: DEV, ops: [] });
    expect(pedidos[0][0]).toBe('/companies/emp%201/sync/push');
    expect(pedidos[0][1]).toMatchObject({ method: 'POST', headers: { 'X-Aura-Device': DEV }, retry: 0, body: { device_id: DEV } });
  });
});
