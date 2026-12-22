/**
 * @jest-environment node
 */
// ap-54b (22/12/2026): o passo do cofre fiscal no motor do app para PC
// (lib/offline/cofreFiscal.ts). Ponte e servidor falsos: aqui só passa o
// selo (texto cifrado) e o estado; o segredo nunca.
import { criarAdaptadorSincrono, abrirBancoLocal, AdaptadorLocal } from '@/lib/offline/adaptador';
import { sincronizarCofreFiscal, ponteDoCofre, estadoDoCofreLocal, criarServidorDoCofre, PonteDoCofre, ServidorDoCofre, EstadoDoCofreLocal, EstadoDoCofreNoServidor } from '@/lib/offline/cofreFiscal';
import { rodadaDeSync, ServidorDoMotor, INTERVALO_DO_COFRE_MS, _zerarCofreDoMotor } from '@/lib/offline/motor';
import { situacaoDaContingencia, situacaoDoCertificado, situacaoDoCofreLocal, mensagemDaContingencia, dataCompleta } from '@/utils/aparelhos';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { DatabaseSync } = require('node:sqlite');

const EMP = 'emp-1';
const DEV = 'dev_01JDDDDDDDDDDDDDDDDDDDDDDD';
const erro = (status: number, code?: string, extra: any = {}) => Object.assign(new Error(code || String(status)), { status, data: code ? { code, ...extra } : {} });

function estadoLocal(over: Partial<EstadoDoCofreLocal> = {}): EstadoDoCofreLocal {
  return { disponivel: true, chaveCriada: true, temCertificado: false, validoAte: null, vencido: false, cscPresente: false, versao: null, companyId: null, deviceId: null, ambiente: null, uf: null, guardadoEm: null, ...over };
}

function ponteFalsa(inicial: Partial<EstadoDoCofreLocal> = {}) {
  let e = estadoLocal(inicial);
  const chamadas: string[] = [];
  const p: PonteDoCofre & { chamadas: string[]; estadoAtual: () => EstadoDoCofreLocal } = {
    chamadas,
    estadoAtual: () => e,
    chavePublica: async () => (e.disponivel
      ? { ok: true as const, chavePublica: 'x25519:AAAA', impressao: 'imp-deste-pc' }
      : { ok: false as const, erro: { codigo: 'COFRE_INDISPONIVEL', mensagem: '' } }),
    estado: async () => ({ ok: true as const, estado: e }),
    guardar: async (selo: any, esperado) => {
      chamadas.push('guardar ' + selo.ct + ' ' + esperado.company_id + ' ' + esperado.device_id);
      e = { ...e, temCertificado: true, cscPresente: true, versao: selo.versao, companyId: esperado.company_id, deviceId: esperado.device_id };
      return { ok: true as const, estado: e };
    },
    apagar: async (o) => {
      chamadas.push(o && o.tambemChave ? 'apagar tudo' : 'apagar');
      e = estadoLocal({ chaveCriada: !(o && o.tambemChave) });
      return { ok: true as const, estado: e };
    },
  };
  return p;
}

function estadoServidor(over: Partial<EstadoDoCofreNoServidor> = {}): EstadoDoCofreNoServidor {
  return {
    device_id: DEV, permitido: true, chave_registrada: true, chave_impressao: 'imp-deste-pc', emite_nfce: true,
    certificado: { presente: true, not_after: '2027-08-01T00:00:00.000Z', vencido: false }, csc_presente: true,
    pendencias: [], pronto: true, apagar: false, versao: 'v1', ...over,
  };
}

function servidorFalso(st: () => EstadoDoCofreNoServidor | Error, over: Partial<ServidorDoCofre> = {}) {
  const chamadas: string[] = [];
  const s: ServidorDoCofre & { chamadas: string[] } = {
    chamadas,
    estado: async () => { chamadas.push('estado'); const r = st(); if (r instanceof Error) throw r; return r; },
    registrarChave: over.registrarChave ?? (async (_d, k) => { chamadas.push('chave ' + k); }),
    material: over.material ?? (async () => { chamadas.push('material'); return { versao: (st() as any).versao, selo: { ct: 'CIFRADO', versao: (st() as any).versao } }; }),
  };
  return s;
}

describe('sincronizarCofreFiscal', () => {
  test('sem ponte (casca antiga) ou sem cofre do sistema: nada', async () => {
    expect(await sincronizarCofreFiscal(null, servidorFalso(() => estadoServidor()), EMP, DEV)).toBe('sem_ponte');
    const p = ponteFalsa({ disponivel: false });
    const s = servidorFalso(() => estadoServidor());
    expect(await sincronizarCofreFiscal(p, s, EMP, DEV)).toBe('sem_cofre');
    expect(s.chamadas).toEqual([]);
  });

  test('primeira vez: busca e entrega o selo ao principal; depois, em dia', async () => {
    const p = ponteFalsa();
    const s = servidorFalso(() => estadoServidor());
    expect(await sincronizarCofreFiscal(p, s, EMP, DEV)).toBe('atualizado');
    expect(p.chamadas).toEqual(['guardar CIFRADO emp-1 ' + DEV]);
    expect(await sincronizarCofreFiscal(p, s, EMP, DEV)).toBe('em_dia');
    expect(s.chamadas).toEqual(['estado', 'material', 'estado']);
  });

  test('versão nova (A1 trocado): busca de novo', async () => {
    const p = ponteFalsa({ temCertificado: true, versao: 'v1', companyId: EMP, deviceId: DEV });
    expect(await sincronizarCofreFiscal(p, servidorFalso(() => estadoServidor({ versao: 'v2' })), EMP, DEV)).toBe('atualizado');
    expect(p.estadoAtual().versao).toBe('v2');
  });

  test('chave não cadastrada: cadastra e segue', async () => {
    let registrada = false;
    const p = ponteFalsa();
    const s = servidorFalso(() => (registrada ? estadoServidor({ permitido: false, pronto: false, apagar: true, versao: null }) : estadoServidor({ chave_registrada: false, chave_impressao: null, permitido: false, pronto: false, apagar: true, versao: null })), {
      registrarChave: async () => { registrada = true; },
    });
    expect(await sincronizarCofreFiscal(p, s, EMP, DEV)).toBe('aguardando');
    expect(registrada).toBe(true);
    expect(p.chamadas).toEqual([]);
  });

  test('servidor manda apagar (permissão desligada, A1 vencido...)', async () => {
    const p = ponteFalsa({ temCertificado: true, versao: 'v1', companyId: EMP, deviceId: DEV });
    expect(await sincronizarCofreFiscal(p, servidorFalso(() => estadoServidor({ apagar: true, pronto: false, versao: null })), EMP, DEV)).toBe('apagado');
    expect(p.chamadas).toEqual(['apagar']);
  });

  test('bloqueado: apaga material e chave', async () => {
    const p = ponteFalsa({ temCertificado: true, versao: 'v1', companyId: EMP, deviceId: DEV });
    expect(await sincronizarCofreFiscal(p, servidorFalso(() => erro(403, 'DEVICE_REVOKED')), EMP, DEV)).toBe('apagado');
    expect(p.chamadas).toEqual(['apagar tudo']);
  });

  test('o dono aprovou outra chave: apaga e avisa', async () => {
    const p = ponteFalsa({ temCertificado: true, versao: 'v1', companyId: EMP, deviceId: DEV });
    const s = servidorFalso(() => estadoServidor({ chave_impressao: 'outra' }), { registrarChave: async () => { throw erro(409, 'CHAVE_TRAVADA'); } });
    expect(await sincronizarCofreFiscal(p, s, EMP, DEV)).toBe('chave_divergente');
    expect(p.chamadas).toEqual(['apagar']);
  });

  test('erro do servidor (rede, 503) nunca apaga', async () => {
    const p = ponteFalsa({ temCertificado: true, versao: 'v1', companyId: EMP, deviceId: DEV });
    expect(await sincronizarCofreFiscal(p, servidorFalso(() => erro(503, 'MIGRATION_PENDENTE')), EMP, DEV)).toBe('erro');
    const s = servidorFalso(() => estadoServidor({ versao: 'v2' }), { material: async () => { throw erro(503, 'COFRE_INDISPONIVEL'); } });
    expect(await sincronizarCofreFiscal(p, s, EMP, DEV)).toBe('erro');
    expect(p.chamadas).toEqual([]);
  });

  test('entrega recusada com apagar: apaga', async () => {
    const p = ponteFalsa({ temCertificado: true, versao: 'v1', companyId: EMP, deviceId: DEV });
    const s = servidorFalso(() => estadoServidor({ versao: 'v2' }), { material: async () => { throw erro(409, 'CERTIFICADO_VENCIDO', { apagar: true }); } });
    expect(await sincronizarCofreFiscal(p, s, EMP, DEV)).toBe('apagado');
  });

  test('material de outra loja no PC: sai antes de tudo', async () => {
    const p = ponteFalsa({ temCertificado: true, versao: 'v1', companyId: 'emp-velha', deviceId: 'dev_velho' });
    expect(await sincronizarCofreFiscal(p, servidorFalso(() => estadoServidor()), EMP, DEV)).toBe('atualizado');
    expect(p.chamadas[0]).toBe('apagar');
  });
});

describe('ponte e servidor', () => {
  test('ponteDoCofre e estadoDoCofreLocal', async () => {
    expect(ponteDoCofre({})).toBeNull();
    expect(ponteDoCofre({ auraDesktop: { ehDesktop: true } })).toBeNull();
    const p = ponteFalsa();
    expect(ponteDoCofre({ auraDesktop: { cofreFiscal: p } })).toBe(p);
    expect(await estadoDoCofreLocal(p)).toMatchObject({ disponivel: true });
    expect(await estadoDoCofreLocal(null)).toBeNull();
  });

  test('rotas com X-Aura-Device', async () => {
    const pedidos: any[] = [];
    const pedir: any = async (path: string, opts: any) => { pedidos.push([path, opts && opts.method, opts && opts.headers, opts && opts.body]); return {}; };
    const s = criarServidorDoCofre(pedir, EMP);
    await s.estado(DEV); await s.registrarChave(DEV, 'x25519:k'); await s.material(DEV);
    const base = '/companies/emp-1/sync/devices/' + DEV + '/cofre-fiscal';
    expect(pedidos).toEqual([
      [base, undefined, { 'X-Aura-Device': DEV }, undefined],
      [base + '/chave', 'PUT', { 'X-Aura-Device': DEV }, { chave_publica: 'x25519:k' }],
      [base + '/material', 'POST', { 'X-Aura-Device': DEV }, {}],
    ]);
  });
});

describe('no motor', () => {
  const abertos: AdaptadorLocal[] = [];
  afterEach(async () => { for (const a of abertos.splice(0)) await a.fechar().catch(() => undefined); _zerarCofreDoMotor(); });
  async function banco() {
    const a = criarAdaptadorSincrono(new DatabaseSync(':memory:'));
    abertos.push(a);
    return abrirBancoLocal(a);
  }
  const INFO = { nome: 'PC', plataforma: 'windows', appVersion: '0.1.0' };
  function motorFalso(cofre: ServidorDoMotor['cofre'], over: { snapshot?: any } = {}): ServidorDoMotor {
    return {
      cadastrar: async () => ({ device_id: DEV, licenca: 'L', licenca_expira_em: null, chave_publica_servidor: null }),
      descida: () => ({
        snapshot: over.snapshot ?? (async (entidade: any) => ({ entidade, itens: [], proxima_pagina: null, cursor: 'c0' })),
        pull: async (cursor: string) => ({ mudancas: [], cursor, tem_mais: false }),
      }) as any,
      fila: () => ({ push: async () => ({ resultados: [] }) }) as any,
      cofre,
    };
  }

  test('rodada boa roda o cofre, no máximo a cada 10 min', async () => {
    const db = await banco();
    const p = ponteFalsa();
    const s = servidorFalso(() => estadoServidor());
    let t = Date.parse('2026-12-22T12:00:00Z');
    const agora = () => new Date(t);
    const r1 = await rodadaDeSync(db, motorFalso({ servidor: s, ponte: p }), EMP, INFO, agora);
    expect(r1).toMatchObject({ estado: 'pronto', cofre: 'atualizado' });
    t += 60_000;
    const r2 = await rodadaDeSync(db, motorFalso({ servidor: s, ponte: p }), EMP, INFO, agora);
    expect(r2.cofre).toBeUndefined();
    t += INTERVALO_DO_COFRE_MS;
    expect((await rodadaDeSync(db, motorFalso({ servidor: s, ponte: p }), EMP, INFO, agora)).cofre).toBe('em_dia');
  });

  test('bloqueado na descida: apaga o cofre inteiro', async () => {
    const db = await banco();
    const p = ponteFalsa({ temCertificado: true, versao: 'v1', companyId: EMP, deviceId: DEV });
    const r = await rodadaDeSync(db, motorFalso({ servidor: servidorFalso(() => estadoServidor()), ponte: p }, { snapshot: async () => { throw erro(403, 'DEVICE_REVOKED'); } }), EMP, INFO);
    expect(r.estado).toBe('bloqueado');
    expect(p.chamadas).toEqual(['apagar tudo']);
  });

  test('sem cofre no servidor do motor (navegador, casca antiga): rodada de sempre', async () => {
    const db = await banco();
    const r = await rodadaDeSync(db, motorFalso(undefined), EMP, INFO);
    expect(r.estado).toBe('pronto');
    expect(r.cofre).toBeUndefined();
  });
});

describe('textos da tela', () => {
  const agora = Date.parse('2026-12-22T12:00:00Z');
  test('permissão', () => {
    expect(situacaoDaContingencia(null).texto).toBe('—');
    expect(situacaoDaContingencia({ permitido: true, permitido_em: 'x', chave_registrada: true, ultima_entrega_em: 'y' })).toEqual({ tipo: 'ok', texto: 'Permitida' });
    expect(situacaoDaContingencia({ permitido: true, permitido_em: 'x', chave_registrada: true, ultima_entrega_em: null }).tipo).toBe('aviso');
    expect(situacaoDaContingencia({ permitido: false, permitido_em: null, chave_registrada: false, ultima_entrega_em: null }).texto).toBe('Não permitida · abra o app nele');
    expect(situacaoDaContingencia({ permitido: false, permitido_em: null, chave_registrada: true, ultima_entrega_em: null }).texto).toBe('Não permitida');
  });
  test('certificado', () => {
    expect(dataCompleta('2027-08-01T12:00:00Z')).toBe('01/08/2027');
    expect(situacaoDoCertificado({ presente: false, not_before: null, not_after: null, vencido: false }, agora)).toEqual({ tipo: 'alerta', texto: 'Não enviado' });
    expect(situacaoDoCertificado({ presente: true, not_before: null, not_after: '2027-08-01T12:00:00Z', vencido: false }, agora)).toEqual({ tipo: 'ok', texto: 'Válido até 01/08/2027' });
    expect(situacaoDoCertificado({ presente: true, not_before: null, not_after: '2027-01-10T12:00:00Z', vencido: false }, agora).tipo).toBe('aviso');
    expect(situacaoDoCertificado({ presente: true, not_before: null, not_after: '2026-12-01T12:00:00Z', vencido: true }, agora)).toEqual({ tipo: 'alerta', texto: 'Vencido em 01/12/2026' });
  });
  test('neste computador', () => {
    expect(situacaoDoCofreLocal(null).texto).toBe('—');
    expect(situacaoDoCofreLocal(estadoLocal({ disponivel: false })).texto).toBe('Sem cofre do sistema');
    expect(situacaoDoCofreLocal(estadoLocal()).texto).toBe('Nada guardado');
    expect(situacaoDoCofreLocal(estadoLocal({ temCertificado: true, cscPresente: true, validoAte: '2027-08-01T00:00:00Z' }), agora)).toEqual({ tipo: 'ok', texto: 'No cofre · CSC ok' });
    expect(situacaoDoCofreLocal(estadoLocal({ temCertificado: true, validoAte: '2026-12-01T00:00:00Z' }), agora).texto).toBe('Certificado vencido');
  });
  test('mensagens de erro', () => {
    expect(mensagemDaContingencia(erro(403, 'SOMENTE_DONO'))).toMatch(/dono/);
    expect(mensagemDaContingencia(erro(409, 'SEM_CHAVE_DO_APARELHO'))).toMatch(/Abra o app/);
    expect(mensagemDaContingencia(erro(409, 'SEM_CSC', { error: 'Falta o CSC da loja.' }))).toBe('Falta o CSC da loja.');
    expect(mensagemDaContingencia({ isNetworkError: true })).toMatch(/Sem conexão/);
  });
});
