/**
 * @jest-environment node
 */
// ap-32 (16/12/2026): estado da faixa de conexão do Caixa do app para PC
// (online / sem internet / enviando, contagem das vendas guardadas) e o que
// o motor conta no meio da rodada.
import { criarAdaptadorSincrono, abrirBancoLocal, AdaptadorLocal } from '@/lib/offline/adaptador';
import { enfileirar, resumoDaFila, ResumoDaFila, ServidorDaFila } from '@/lib/offline/fila';
import { rodadaDeSync, ServidorDoMotor } from '@/lib/offline/motor';
import {
  estadoDaConexao, precisaDeInternet, textoDaFaixa, textoDasGuardadas, horaCurta, conexaoDoCaixa,
  SINAIS_INICIAIS, SinaisDaConexao,
} from '@/lib/offline/conexaoDoCaixa';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { DatabaseSync } = require('node:sqlite');

const fila = (aEnviar: number, vendasAEnviar = aEnviar, maisAntiga: string | null = aEnviar ? '2026-12-16T14:32:00' : null): ResumoDaFila =>
  ({ aEnviar, vendasAEnviar, comPendencia: 0, rejeitadas: 0, maisAntiga });
const sinais = (s: Partial<SinaisDaConexao>): SinaisDaConexao => ({ ...SINAIS_INICIAIS, ativo: true, ...s });

describe('estadoDaConexao', () => {
  test('fora do app para PC (motor desligado) não mostra nada', () => {
    expect(estadoDaConexao({ ...SINAIS_INICIAIS, ultimoEstado: 'sem_conexao', fila: fila(3) })).toBeNull();
  });

  test('antes da primeira notícia do motor não afirma nada; navegador sem rede já é offline', () => {
    expect(estadoDaConexao(sinais({}))).toBeNull();
    expect(estadoDaConexao(sinais({ navegadorOnline: false }))).toMatchObject({ tipo: 'offline', vendasGuardadas: 0 });
  });

  test('online: rodada boa, fila vazia', () => {
    expect(estadoDaConexao(sinais({ ultimoEstado: 'pronto', fila: fila(0) }))).toMatchObject({ tipo: 'online', vendasGuardadas: 0 });
  });

  test('sem conexão conta as vendas guardadas e desde quando', () => {
    const e = estadoDaConexao(sinais({ ultimoEstado: 'sem_conexao', fila: fila(9, 7) }))!;
    expect(e).toMatchObject({ tipo: 'offline', vendasGuardadas: 7, operacoesGuardadas: 9, desde: '2026-12-16T14:32:00' });
    expect(textoDaFaixa(e)).toEqual({ titulo: 'Sem internet.', detalhe: 'Pode continuar vendendo.', direita: ['7 vendas guardadas', 'desde 14:32'] });
  });

  test('navegador sem rede ganha de uma rodada em curso', () => {
    const e = estadoDaConexao(sinais({ navegadorOnline: false, ultimoEstado: 'pronto', fila: fila(2), rodada: { total: 2, enviadas: 1, depoisDaQueda: false } }));
    expect(e!.tipo).toBe('offline');
  });

  test('tentativa sem internet não pisca "enviando"; o primeiro lote que sobe vira enviando', () => {
    const r0 = { total: 7, enviadas: 0, depoisDaQueda: true };
    expect(estadoDaConexao(sinais({ ultimoEstado: 'sem_conexao', fila: fila(7), rodada: r0 }))!.tipo).toBe('offline');
    const e = estadoDaConexao(sinais({ ultimoEstado: 'sem_conexao', fila: fila(7), rodada: { ...r0, enviadas: 3 } }))!;
    expect(e).toMatchObject({ tipo: 'enviando', enviadas: 3, total: 7, voltou: true });
    expect(textoDaFaixa(e)).toEqual({ titulo: 'Internet voltou.', detalhe: 'Enviando vendas', direita: ['3 de 7'] });
  });

  test('online com algo na fila: enviando já no começo da rodada; fila vazia não', () => {
    expect(estadoDaConexao(sinais({ ultimoEstado: 'pronto', fila: fila(2), rodada: { total: 2, enviadas: 0, depoisDaQueda: false } })))
      .toMatchObject({ tipo: 'enviando', enviadas: 0, total: 2, voltou: false });
    expect(estadoDaConexao(sinais({ ultimoEstado: 'pronto', fila: fila(0), rodada: { total: 0, enviadas: 0, depoisDaQueda: false } }))!.tipo).toBe('online');
  });

  test('cópia de outra loja: a faixa não fala por esta loja', () => {
    expect(estadoDaConexao(sinais({ ultimoEstado: 'outra_loja', fila: fila(3) }))).toBeNull();
  });

  test('outros estados do motor (desligada, erro) seguem online com o que falta', () => {
    const e = estadoDaConexao(sinais({ ultimoEstado: 'desligada', fila: fila(2, 1) }))!;
    expect(e.tipo).toBe('online');
    expect(textoDaFaixa(e).detalhe).toBe('· 1 venda para enviar');
    expect(textoDaFaixa(estadoDaConexao(sinais({ ultimoEstado: 'pronto', fila: fila(0) }))!).detalhe).toBe('· tudo enviado');
  });

  test('só "sem internet" desliga as funções que precisam do servidor', () => {
    expect(precisaDeInternet(null)).toBe(false);
    expect(precisaDeInternet(estadoDaConexao(sinais({ ultimoEstado: 'pronto', fila: fila(0) })))).toBe(false);
    expect(precisaDeInternet(estadoDaConexao(sinais({ ultimoEstado: 'pronto', fila: fila(2), rodada: { total: 2, enviadas: 0, depoisDaQueda: false } })))).toBe(false);
    expect(precisaDeInternet(estadoDaConexao(sinais({ ultimoEstado: 'sem_conexao', fila: fila(0) })))).toBe(true);
  });
});

describe('textos', () => {
  test('guardadas: singular, plural e só outros registros', () => {
    expect(textoDasGuardadas({ vendasGuardadas: 1, operacoesGuardadas: 1 })).toBe('1 venda guardada');
    expect(textoDasGuardadas({ vendasGuardadas: 0, operacoesGuardadas: 2 })).toBe('2 registros guardados');
    expect(textoDasGuardadas({ vendasGuardadas: 0, operacoesGuardadas: 0 })).toBe('Nenhuma venda guardada');
  });
  test('hora curta no relógio do computador', () => {
    const d = new Date(2026, 11, 16, 9, 5);
    expect(horaCurta(d.toISOString())).toBe('09:05');
    expect(horaCurta(null)).toBeNull();
    expect(horaCurta('lixo')).toBeNull();
  });
  test('sem nada guardado, não diz "desde"', () => {
    const e = estadoDaConexao(sinais({ ultimoEstado: 'sem_conexao', fila: fila(0) }))!;
    expect(textoDaFaixa(e).direita).toEqual(['Nenhuma venda guardada']);
  });
});

describe('loja dos sinais (o que o motor e a venda pela fila contam)', () => {
  afterEach(() => conexaoDoCaixa.desligar());

  test('sequência: online → venda vai para a fila → tentativas → internet volta → enviando → online', () => {
    const avisos = jest.fn();
    const sair = conexaoDoCaixa.assinar(avisos);
    conexaoDoCaixa.semConexao(); // motor desligado: ignora
    expect(conexaoDoCaixa.ler()).toBeNull();

    conexaoDoCaixa.ligar(true);
    conexaoDoCaixa.comecou(fila(0));
    conexaoDoCaixa.terminou({ estado: 'pronto', fila: fila(0) });
    expect(conexaoDoCaixa.ler()!.tipo).toBe('online');

    conexaoDoCaixa.semConexao(); // ap-30: a venda foi para a fila
    expect(conexaoDoCaixa.ler()!.tipo).toBe('offline');
    conexaoDoCaixa.comecou(fila(1)); // rodada pedida pela venda
    expect(conexaoDoCaixa.ler()).toMatchObject({ tipo: 'offline', vendasGuardadas: 1 });
    conexaoDoCaixa.terminou({ estado: 'sem_conexao', fila: fila(1) });

    conexaoDoCaixa.comecou(fila(7));
    expect(conexaoDoCaixa.ler()!.tipo).toBe('offline');
    conexaoDoCaixa.lote(3);
    expect(conexaoDoCaixa.ler()).toMatchObject({ tipo: 'enviando', enviadas: 3, total: 7, voltou: true });
    conexaoDoCaixa.terminou({ estado: 'pronto', fila: fila(0) });
    expect(conexaoDoCaixa.ler()).toMatchObject({ tipo: 'online', vendasGuardadas: 0 });

    const n = avisos.mock.calls.length;
    conexaoDoCaixa.terminou({ estado: 'pronto', fila: fila(0) }); // nada mudou: não avisa
    expect(avisos.mock.calls.length).toBe(n);
    sair();
  });

  test('navegador cai e volta; desligar some com a faixa', () => {
    conexaoDoCaixa.ligar(false);
    expect(conexaoDoCaixa.ler()!.tipo).toBe('offline');
    conexaoDoCaixa.navegador(true);
    expect(conexaoDoCaixa.ler()).toBeNull(); // ainda sem notícia do motor
    conexaoDoCaixa.terminou({ estado: 'pronto', fila: fila(0) });
    expect(conexaoDoCaixa.ler()!.tipo).toBe('online');
    conexaoDoCaixa.desligar();
    expect(conexaoDoCaixa.ler()).toBeNull();
  });
});

describe('motor conta o começo e cada lote (banco local de verdade)', () => {
  const abertos: AdaptadorLocal[] = [];
  afterEach(async () => { for (const a of abertos.splice(0)) await a.fechar().catch(() => undefined); });

  test('aoComecar traz a fila; aoLote soma as que subiram; vendas separadas dos outros registros', async () => {
    const a = criarAdaptadorSincrono(new DatabaseSync(':memory:'));
    abertos.push(a);
    const db = await abrirBancoLocal(a);
    const T0 = new Date('2026-12-16T17:32:00Z');
    for (let i = 1; i <= 3; i++) await enfileirar(db, { tipo: 'venda.criar', payload: { n: i }, sessaoLocalId: 's1', userId: 'u1' }, T0);
    await enfileirar(db, { tipo: 'cliente.criar', payload: { n: 9 }, userId: 'u1' } as any, T0);
    expect(await resumoDaFila(db)).toMatchObject({ aEnviar: 4, vendasAEnviar: 3 });

    const push: ServidorDaFila['push'] = async (l) => ({ resultados: l.ops.map((o) => ({ op_id: o.op_id, status: 'aplicada', server_id: 's' })) }) as any;
    const servidor: ServidorDoMotor = {
      cadastrar: async () => ({ device_id: 'dev_01JDDDDDDDDDDDDDDDDDDDDDDD' }),
      descida: () => ({
        snapshot: async (entidade: any) => ({ entidade, itens: [], proxima_pagina: null, cursor: 'c0' }),
        pull: async (cursor: string) => ({ mudancas: [], cursor, tem_mais: false }),
      }) as any,
      fila: () => ({ push }),
    };
    const comecos: ResumoDaFila[] = [];
    const lotes: number[] = [];
    const r = await rodadaDeSync(db, servidor, 'emp-1', { nome: 'PC', plataforma: 'windows', appVersion: null }, undefined, {
      aoComecar: (f) => comecos.push(f),
      aoLote: (n) => lotes.push(n),
    });
    expect(r.estado).toBe('pronto');
    expect(comecos).toEqual([expect.objectContaining({ aEnviar: 4, vendasAEnviar: 3 })]);
    expect(lotes).toEqual([4]);
    expect(r.fila).toMatchObject({ aEnviar: 0, vendasAEnviar: 0 });
  });
});
