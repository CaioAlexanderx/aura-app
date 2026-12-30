/**
 * @jest-environment node
 */
// ap-29b (14/12/2026): motor da sincronização do app para PC e as respostas
// locais de vendedoras e clientes.
import { criarAdaptadorSincrono, abrirBancoLocal, AdaptadorLocal } from '@/lib/offline/adaptador';
import { ServidorDaDescida } from '@/lib/offline/descida';
import { enfileirar, ServidorDaFila } from '@/lib/offline/fila';
import {
  garantirAparelho, rodadaDeSync, iniciarMotor, esperaDoMotor, plataformaDoPc, criarServidorDoMotor, ServidorDoMotor,
  INTERVALO_MS, TETO_MS, META_DEVICE_ID, META_EMPRESA,
} from '@/lib/offline/motor';
import { vendedoresNoFormatoDaApi, clientesNoFormatoDaApi } from '@/lib/offline/respostasLocais';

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

const EMP = 'emp-1';
const DEV = 'dev_01JDDDDDDDDDDDDDDDDDDDDDDD';
const INFO = { nome: 'Computador (Windows)', plataforma: 'windows', appVersion: '0.1.0' };
const meta = async (db: AdaptadorLocal, k: string) => (await db.um<{ valor: string }>('SELECT valor FROM meta WHERE chave = ?', [k]))?.valor ?? null;
const erro = (status: number, code?: string) => Object.assign(new Error(code || String(status)), { status, data: code ? { code } : {} });

function servidorFalso(over: Partial<{ cadastrar: any; snapshot: any; pull: any; push: any }> = {}) {
  const chamadas: string[] = [];
  const contagens: any[] = [];
  const descida: ServidorDaDescida = {
    snapshot: over.snapshot ?? (async (entidade: any) => {
      chamadas.push('snapshot ' + entidade);
      const itens = entidade === 'vendedores' ? [{ id: 'e1', dados: { name: 'Bia', role_title: 'Vendedora' } }, { id: 'e2', dados: { name: 'Ana' } }]
        : entidade === 'clientes' ? [{ id: 'c1', dados: { name: 'Zeca', phone: '1199' } }] : [];
      return { entidade, itens, proxima_pagina: null, cursor: 'c0' };
    }),
    pull: over.pull ?? (async (cursor: string) => { chamadas.push('pull'); return { mudancas: [], cursor, tem_mais: false }; }),
  };
  const fila: ServidorDaFila = {
    push: over.push ?? (async (l) => { chamadas.push('push ' + l.ops.length); return { resultados: l.ops.map((o) => ({ op_id: o.op_id, status: 'aplicada', server_id: 's' })) }; }),
  };
  const s: ServidorDoMotor & { chamadas: string[] } = {
    chamadas,
    cadastrar: over.cadastrar ?? (async () => { chamadas.push('cadastrar'); return { device_id: DEV, licenca: 'LIC', licenca_expira_em: '2026-12-21T12:00:00-03:00', chave_publica_servidor: 'ed25519:x' }; }),
    descida: (_d: string, contagem?: any) => { contagens.push(contagem); return descida; },
    fila: () => fila,
  };
  return Object.assign(s, { contagens });
}

describe('cadastro do PC', () => {
  test('cadastra uma vez e guarda device_id, loja e licença', async () => {
    const db = await banco();
    const srv = servidorFalso();
    expect(await garantirAparelho(db, srv, EMP, INFO)).toEqual({ deviceId: DEV });
    expect(await garantirAparelho(db, srv, EMP, INFO)).toEqual({ deviceId: DEV });
    expect(srv.chamadas).toEqual(['cadastrar']);
    expect([await meta(db, META_DEVICE_ID), await meta(db, META_EMPRESA), await meta(db, 'licenca')]).toEqual([DEV, EMP, 'LIC']);
  });

  test('banco de outra loja: não mexe em nada', async () => {
    const db = await banco();
    await garantirAparelho(db, servidorFalso(), EMP, INFO);
    const srv = servidorFalso();
    expect(await garantirAparelho(db, srv, 'emp-2', INFO)).toEqual({ deviceId: null, estado: 'outra_loja' });
    expect(srv.chamadas).toEqual([]);
  });

  test('erros do cadastro viram estado', async () => {
    const caso = async (e: any) => (await garantirAparelho(await banco(), servidorFalso({ cadastrar: async () => { throw e; } }), EMP, INFO)).estado;
    expect(await caso(erro(403, 'PLAN_WITHOUT_CAIXA'))).toBe('sem_plano');
    expect(await caso(erro(423, 'SYNC_DISABLED'))).toBe('desligada');
    expect(await caso(Object.assign(new Error('x'), { status: 0, isNetworkError: true }))).toBe('sem_conexao');
    expect(await caso(erro(400, 'NOME_INVALIDO'))).toBe('erro');
  });

  test('plataforma do PC', () => {
    expect(['win32', 'darwin', 'linux', ''].map(plataformaDoPc)).toEqual(['windows', 'mac', 'linux', 'linux']);
  });
});

describe('rodada', () => {
  test('sobe a fila antes de baixar; primeira vez faz a carga; depois só pull', async () => {
    const db = await banco();
    await enfileirar(db, { tipo: 'venda.criar', payload: {} });
    const srv = servidorFalso();
    const r1 = await rodadaDeSync(db, srv, EMP, INFO);
    expect(r1).toMatchObject({ estado: 'pronto', deviceId: DEV, copiaPronta: true, fila: { aEnviar: 0 } });
    expect(srv.chamadas.slice(0, 3)).toEqual(['cadastrar', 'push 1', 'snapshot categorias']);
    srv.chamadas.length = 0;
    expect((await rodadaDeSync(db, srv, EMP, INFO)).estado).toBe('pronto');
    expect(srv.chamadas).toEqual(['pull']);
    // ap-15: a descida leva a fila que sobrou depois da subida.
    expect(srv.contagens.slice(-1)[0]).toEqual({ fila: 0, fila_desde: null });
  });

  test('vendedoras e clientes saem no formato da API', async () => {
    const db = await banco();
    await rodadaDeSync(db, servidorFalso(), EMP, INFO);
    const v = await vendedoresNoFormatoDaApi(db);
    expect(v.employees.map((e: any) => [e.id, e.name, e.role])).toEqual([['e2', 'Ana', null], ['e1', 'Bia', 'Vendedora']]);
    expect(v.total).toBe(2);
    expect((await clientesNoFormatoDaApi(db)).customers).toEqual([{ id: 'c1', name: 'Zeca', phone: '1199' }]);
  });

  test('bloqueado, sync desligada e sem rede', async () => {
    const db = await banco();
    expect((await rodadaDeSync(db, servidorFalso({ push: async () => { throw erro(403, 'DEVICE_REVOKED'); } }), EMP, INFO)).estado).toBe('pronto'); // fila vazia: nem chama o push
    await enfileirar(db, { tipo: 'venda.criar', payload: {} });
    expect((await rodadaDeSync(db, servidorFalso({ push: async () => { throw erro(403, 'DEVICE_REVOKED'); } }), EMP, INFO)).estado).toBe('bloqueado');
    expect((await rodadaDeSync(db, servidorFalso({ push: async () => { throw erro(423, 'SYNC_DISABLED'); } }), EMP, INFO)).estado).toBe('desligada');
    expect((await rodadaDeSync(db, servidorFalso({ push: async () => { throw Object.assign(new Error('x'), { status: 0, isNetworkError: true }); } }), EMP, INFO))).toMatchObject({ estado: 'sem_conexao', fila: { aEnviar: 1 } });
    const r = await rodadaDeSync(db, servidorFalso({ pull: async () => { throw erro(403, 'DEVICE_REVOKED'); } }), EMP, INFO);
    expect(r.estado).toBe('bloqueado');
  });

  test('espera até a próxima rodada', () => {
    const r = (estado: any) => ({ estado, deviceId: null, fila: {} as any, copiaPronta: false });
    expect(esperaDoMotor(r('pronto'), 0)).toBe(INTERVALO_MS);
    expect(esperaDoMotor(r('desligada'), 3)).toBe(TETO_MS);
    expect(esperaDoMotor(r('bloqueado'), 1)).toBeNull();
    expect(esperaDoMotor(r('outra_loja'), 1)).toBeNull();
    expect([1, 2, 10].map((n) => esperaDoMotor(r('sem_conexao'), n))).toEqual([5000, 10000, TETO_MS]);
  });
});

describe('motor', () => {
  function relogioFalso() {
    const agendados: { ms: number; f: () => void; id: number }[] = [];
    let id = 0;
    return {
      agendados,
      relogio: {
        setTimeout: ((f: () => void, ms: number) => { agendados.push({ f, ms, id: ++id }); return id; }) as any,
        clearTimeout: ((x: number) => { const i = agendados.findIndex((a) => a.id === x); if (i >= 0) agendados.splice(i, 1); }) as any,
      },
    };
  }
  const esperar = () => new Promise((r) => setTimeout(r, 20));

  test('roda ao ligar, agenda a próxima, volta na hora quando a rede volta e para', async () => {
    const db = await banco();
    const ouvintes: Record<string, () => void> = {};
    const janela = { addEventListener: (n: string, f: () => void) => { ouvintes[n] = f; }, removeEventListener: (n: string) => { delete ouvintes[n]; } };
    const rf = relogioFalso();
    const rodadas: string[] = [];
    let falhar = true;
    const srv = servidorFalso({ snapshot: async (entidade: any) => { if (falhar) throw Object.assign(new Error('x'), { status: 0, isNetworkError: true }); return { entidade, itens: [], proxima_pagina: null, cursor: 'c' }; } });
    const motor = iniciarMotor(db, srv, EMP, INFO, { aoRodar: (r) => rodadas.push(r.estado), janela, relogio: rf.relogio });
    await esperar();
    expect(rodadas).toEqual(['sem_conexao']);
    expect(rf.agendados.map((a) => a.ms)).toEqual([5000]);
    falhar = false;
    ouvintes.online();
    await esperar();
    expect(rodadas).toEqual(['sem_conexao', 'pronto']);
    expect(rf.agendados.map((a) => a.ms)).toEqual([INTERVALO_MS]);
    // "agora" enquanto uma rodada roda devolve a mesma.
    const [a, b] = [motor.agora(), motor.agora()];
    expect(a).toBe(b);
    await a;
    motor.parar();
    expect(rf.agendados).toEqual([]);
    expect(ouvintes.online).toBeUndefined();
  });
});

test('sem relógio de teste, a próxima rodada é marcada como o navegador exige (setTimeout solto)', async () => {
  const db = await banco();
  const real = global.setTimeout;
  const marcados: any[] = [];
  // O navegador lança "Illegal invocation" quando `this` é um objeto qualquer.
  (global as any).setTimeout = function (this: any, f: any, ms: number) {
    if (this !== undefined && this !== globalThis) throw new TypeError('Illegal invocation');
    if (ms === INTERVALO_MS) { marcados.push(ms); return real(() => undefined, 0); }
    return real(f, ms);
  };
  try {
    const motor = iniciarMotor(db, servidorFalso(), EMP, INFO, { janela: null });
    await expect(motor.agora()).resolves.toMatchObject({ estado: 'pronto' });
    expect(marcados).toEqual([INTERVALO_MS]);
    motor.parar();
  } finally { global.setTimeout = real; }
});

test('servidor de verdade: cadastro em POST /sync/devices sem repetição', async () => {
  const pedidos: any[] = [];
  const pedir: any = async (path: string, opts: any) => { pedidos.push([path, opts.method, opts.retry]); return { device_id: DEV }; };
  await criarServidorDoMotor(pedir, 'emp 1').cadastrar({ nome: 'x', plataforma: 'windows', app_version: null, public_key_cliente: null });
  expect(pedidos).toEqual([['/companies/emp%201/sync/devices', 'POST', 0]]);
});
