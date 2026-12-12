/**
 * @jest-environment node
 */
// ap-28 (12/12/2026): a tela pega o banco local do app para PC pela ponte
// window.auraDesktop.banco; fora do app para PC, null.
import { abrirBancoDoDesktop, estadoDoBancoDoDesktop } from '@/lib/offline/bancoDoDesktop';
import { PedidoDoBanco } from '@/lib/offline/ipcBanco';

function janela(banco?: unknown) {
  return { auraDesktop: { ehDesktop: true, plataforma: 'win32', versao: '0.1.0', banco } };
}

test('fora do app para PC: null', async () => {
  expect(abrirBancoDoDesktop({})).toBeNull();
  expect(await estadoDoBancoDoDesktop({})).toBeNull();
});

test('app para PC sem banco (versão velha da casca): null', () => {
  expect(abrirBancoDoDesktop(janela())).toBeNull();
});

test('pede pela ponte e devolve o valor', async () => {
  const pedidos: PedidoDoBanco[] = [];
  const banco = abrirBancoDoDesktop(
    janela({ pedir: async (p: PedidoDoBanco) => { pedidos.push(p); return { ok: true, valor: [{ n: 1 }] }; } }),
  );
  expect(banco).not.toBeNull();
  expect(await banco!.todos('SELECT 1 AS n')).toEqual([{ n: 1 }]);
  expect(pedidos).toEqual([{ op: 'todos', sql: 'SELECT 1 AS n', params: undefined }]);
});

test('erro do principal chega com o código', async () => {
  const banco = abrirBancoDoDesktop(
    janela({ pedir: async () => ({ ok: false, erro: { nome: 'ErroDoBanco', mensagem: 'não abriu', codigo: 'COFRE_INDISPONIVEL' } }) }),
  );
  await expect(banco!.um('SELECT 1')).rejects.toMatchObject({ code: 'COFRE_INDISPONIVEL' });
});

test('estado do banco', async () => {
  const estado = { pronto: true, recriado: true, motivo: 'CHAVE_PERDIDA', filaPodeTerSidoPerdida: true };
  expect(await estadoDoBancoDoDesktop(janela({ pedir: jest.fn(), estado: async () => estado }))).toEqual(estado);
  expect(await estadoDoBancoDoDesktop(janela({ pedir: jest.fn(), estado: async () => { throw new Error('x'); } }))).toBeNull();
});
