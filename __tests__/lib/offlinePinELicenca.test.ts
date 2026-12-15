/**
 * @jest-environment node
 */
// ap-33, 14/12/2026: PIN do operador do Caixa e licença offline no computador.
// SQLite de verdade (node:sqlite) e o verificador do PIN calculado como o
// servidor calcula (Aura-backend src/services/sync/pinOperador.js), com o
// crypto do Node: o app confere pelo WebCrypto e tem de bater.
import { criarAdaptadorSincrono, abrirBancoLocal, AdaptadorLocal } from '@/lib/offline/adaptador';
import {
  conferirPin, operadoresDoComputador, entrarComPin, criarTravaDoPin, lerOperadorAtual, definirOperadorAtual,
  iniciais, ERROS_ATE_TRAVAR, TRAVA_MS, PinDescido,
} from '@/lib/offline/pinLocal';
import {
  expiraDaLicenca, comandosDaLicencaNova, situacaoDaLicencaLocal, textoDaLicenca, lerExpiraDaLicenca, META_LICENCA_EXPIRA,
} from '@/lib/offline/licencaLocal';
import { puxarMudancas, sincronizarDescida, ServidorDaDescida } from '@/lib/offline/descida';
import { vendedoresNoFormatoDaApi } from '@/lib/offline/respostasLocais';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { DatabaseSync } = require('node:sqlite');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const nodeCrypto = require('crypto');
const subtle: SubtleCrypto = nodeCrypto.webcrypto.subtle;

const abertos: AdaptadorLocal[] = [];
async function banco() {
  const a = criarAdaptadorSincrono(new DatabaseSync(':memory:'));
  abertos.push(a);
  return abrirBancoLocal(a);
}
afterEach(async () => {
  for (const a of abertos.splice(0)) await a.fechar().catch(() => undefined);
});

const DEVICE = 'dev_01JPPPPPPPPPPPPPPPPPPPPPPP';
const ANA = '11111111-1111-4111-8111-111111111111';
const BIA = '22222222-2222-4222-8222-222222222222';
const ITER = 1000; // o servidor usa 600.000; aqui baixo para o teste ser rápido

/** O que o servidor manda no `pin` do vendedor (mesma conta do backend). */
function pinDoServidor(pin: string, deviceId: string, employeeId: string, iteracoes = ITER): PinDescido {
  const sal = nodeCrypto.randomBytes(16);
  const hash = nodeCrypto.pbkdf2Sync(pin, sal, iteracoes, 32, 'sha256');
  const verificador = nodeCrypto.createHmac('sha256', hash).update(`aura-pin-v1|${deviceId}|${employeeId}`).digest('base64url');
  return { v: 1, algoritmo: 'pbkdf2-sha256', iteracoes, sal: sal.toString('base64url'), verificador };
}

async function comVendedoras(db: AdaptadorLocal) {
  await db.lote([
    { sql: `INSERT INTO meta (chave, valor) VALUES ('device_id', ?)`, params: [DEVICE] },
    { sql: 'INSERT INTO vendedores (id, dados, atualizado_em) VALUES (?, ?, ?)', params: [ANA, JSON.stringify({ name: 'Ana Souza', pin: pinDoServidor('2580', DEVICE, ANA) }), 'x'] },
    { sql: 'INSERT INTO vendedores (id, dados, atualizado_em) VALUES (?, ?, ?)', params: [BIA, JSON.stringify({ name: 'Bia', social_name: 'Beatriz', pin: null }), 'x'] },
  ]);
}

describe('PIN do operador', () => {
  test('confere o PIN certo e recusa o errado, outro aparelho e outra vendedora', async () => {
    const p = pinDoServidor('2580', DEVICE, ANA);
    expect(await conferirPin('2580', p, DEVICE, ANA, subtle)).toBe(true);
    expect(await conferirPin('2581', p, DEVICE, ANA, subtle)).toBe(false);
    expect(await conferirPin('2580', p, 'dev_01JQQQQQQQQQQQQQQQQQQQQQQQ', ANA, subtle)).toBe(false);
    expect(await conferirPin('2580', p, DEVICE, BIA, subtle)).toBe(false);
    // Formato torto nunca lança.
    expect(await conferirPin('258', p, DEVICE, ANA, subtle)).toBe(false);
    expect(await conferirPin('2580', null, DEVICE, ANA, subtle)).toBe(false);
    expect(await conferirPin('2580', { ...p, algoritmo: 'md5' }, DEVICE, ANA, subtle)).toBe(false);
    expect(await conferirPin('2580', { ...p, sal: '%%%' }, DEVICE, ANA, subtle)).toBe(false);
    expect(await conferirPin('2580', p, DEVICE, ANA, null)).toBe(false);
  });

  test('confere com as 600.000 iterações do servidor', async () => {
    const p = pinDoServidor('7319', DEVICE, ANA, 600000);
    expect(await conferirPin('7319', p, DEVICE, ANA, subtle)).toBe(true);
  });

  test('operadores do computador: nome social, quem tem PIN; a tela não recebe o verificador', async () => {
    const db = await banco();
    await comVendedoras(db);
    const ops = await operadoresDoComputador(db);
    expect(ops.map((o) => [o.nome, o.temPin])).toEqual([['Ana Souza', true], ['Beatriz', false]]);
    const api = await vendedoresNoFormatoDaApi(db);
    expect(api.employees.map((e: any) => Object.prototype.hasOwnProperty.call(e, 'pin'))).toEqual([false, false]);
    expect(iniciais('Ana Souza')).toBe('AS');
    expect(iniciais('Bruno')).toBe('BR');
  });

  test('entrar: PIN certo grava a operadora; errado conta; 5 erros travam 30 s', async () => {
    const db = await banco();
    await comVendedoras(db);
    let agora = 1_000_000;
    const trava = criarTravaDoPin(() => agora);
    const [ana, bia] = await operadoresDoComputador(db);

    expect(await entrarComPin(db, bia, '1357', trava, { subtle })).toEqual({ ok: false, motivo: 'SEM_PIN' });
    for (let i = 1; i < ERROS_ATE_TRAVAR; i++) {
      expect(await entrarComPin(db, ana, '0000', trava, { subtle })).toEqual({ ok: false, motivo: 'PIN_ERRADO', restam: ERROS_ATE_TRAVAR - i });
    }
    const travou = await entrarComPin(db, ana, '0000', trava, { subtle });
    expect(travou).toEqual({ ok: false, motivo: 'TRAVADO', liberaEm: agora + TRAVA_MS });
    // Travada, nem o certo passa.
    expect((await entrarComPin(db, ana, '2580', trava, { subtle })).ok).toBe(false);
    expect(await lerOperadorAtual(db)).toBeNull();

    agora += TRAVA_MS + 1;
    const r = await entrarComPin(db, ana, '2580', trava, { subtle, agora: new Date('2026-12-14T15:00:00Z') });
    expect(r).toEqual({ ok: true, operador: { id: ANA, nome: 'Ana Souza' } });
    expect(await lerOperadorAtual(db)).toEqual({ id: ANA, nome: 'Ana Souza', desde: '2026-12-14T15:00:00.000Z' });

    // A vendedora sumiu da cópia (saiu da loja): ninguém opera.
    await db.lote([{ sql: 'DELETE FROM vendedores WHERE id = ?', params: [ANA] }]);
    expect(await lerOperadorAtual(db)).toBeNull();
    await definirOperadorAtual(db, null);
    expect(await db.um(`SELECT 1 FROM meta WHERE chave LIKE 'operador.%'`)).toBeUndefined();
  });

  test('computador sem device_id não entra', async () => {
    const db = await banco();
    await db.lote([{ sql: 'INSERT INTO vendedores (id, dados, atualizado_em) VALUES (?, ?, ?)', params: [ANA, JSON.stringify({ name: 'Ana', pin: pinDoServidor('2580', DEVICE, ANA) }), 'x'] }]);
    const [ana] = await operadoresDoComputador(db);
    expect(await entrarComPin(db, ana, '2580', criarTravaDoPin(), { subtle })).toEqual({ ok: false, motivo: 'SEM_APARELHO' });
  });
});

/** Licença no formato do servidor (payload base64url + assinatura qualquer). */
function licenca(expira: string) {
  const corpo = Buffer.from(JSON.stringify({ v: 1, company_id: 'c', device_id: DEVICE, emitida_em: 'x', expira_em: expira, nome: 'Ação' })).toString('base64url');
  return corpo + '.assinatura';
}

describe('licença offline no computador', () => {
  const EXPIRA = '2026-12-21T12:00:00-03:00';

  test('lê a validade do payload; texto torto → null', () => {
    expect(expiraDaLicenca(licenca(EXPIRA))).toBe(EXPIRA);
    expect(expiraDaLicenca('lixo')).toBeNull();
    expect(expiraDaLicenca('%%%.x')).toBeNull();
    expect(expiraDaLicenca(null)).toBeNull();
    expect(comandosDaLicencaNova('lixo.x')).toHaveLength(1); // só o texto
  });

  test('pull com licença renovada grava a validade nova (antes ficava a do cadastro)', async () => {
    const db = await banco();
    await db.lote([
      { sql: `INSERT INTO meta (chave, valor) VALUES ('descida.cursor', 'c0')` },
      { sql: `INSERT INTO meta (chave, valor) VALUES (?, '2026-12-10T10:00:00-03:00')`, params: [META_LICENCA_EXPIRA] },
    ]);
    const srv: ServidorDaDescida = {
      snapshot: async () => { throw new Error('sem carga'); },
      pull: async () => ({ mudancas: [], cursor: 'c1', tem_mais: false, licenca: licenca(EXPIRA) }),
    };
    const r = await puxarMudancas(db, srv);
    expect(r.licencaNova).toBe(true);
    expect(await lerExpiraDaLicenca(db)).toBe(EXPIRA);
    // E a validade velha fica se a resposta não traz licença.
    const srv2: ServidorDaDescida = { ...srv, pull: async () => ({ mudancas: [], cursor: 'c2', tem_mais: false, licenca: null }) };
    await sincronizarDescida(db, srv2);
    expect(await lerExpiraDaLicenca(db)).toBe(EXPIRA);
  });

  test('situação: ok até o 3º dia, aviso do 3º ao 7º, vencida depois', () => {
    const fim = Date.parse(EXPIRA);
    const DIA = 86400000;
    expect(situacaoDaLicencaLocal(null).tipo).toBe('sem');
    expect(situacaoDaLicencaLocal(EXPIRA, fim - 7 * DIA)).toMatchObject({ tipo: 'ok', diasSemRenovar: 0, diasRestantes: 7 });
    expect(situacaoDaLicencaLocal(EXPIRA, fim - 4 * DIA - 1)).toMatchObject({ tipo: 'ok', diasSemRenovar: 2 });
    const aviso = situacaoDaLicencaLocal(EXPIRA, fim - 4 * DIA);
    expect(aviso).toMatchObject({ tipo: 'aviso', diasSemRenovar: 3, diasRestantes: 4 });
    expect(textoDaLicenca(aviso)).toEqual({ titulo: '3 dias sem internet.', detalhe: 'Conecte em até 4 dias para continuar vendendo sem internet.' });
    expect(textoDaLicenca(situacaoDaLicencaLocal(EXPIRA, fim - 3600000))!.detalhe).toContain('1 dia ');
    const vencida = situacaoDaLicencaLocal(EXPIRA, fim + 1);
    expect(vencida).toMatchObject({ tipo: 'vencida', diasRestantes: 0 });
    expect(textoDaLicenca(vencida)!.titulo).toBe('O modo sem internet venceu em 21/12.');
    expect(textoDaLicenca(situacaoDaLicencaLocal(EXPIRA, fim - 6 * DIA))).toBeNull();
  });
});
