// ============================================================
// Trocar de loja espera os campos que salvam sozinhos (PR C, 29/11/2026).
//
// Com algo digitado e ainda não gravado (ou um save no ar), a troca faz o flush e espera o save terminar
// ANTES de chamar switchCompany: senão o PUT sairia com a loja nova. Sem pendência, a troca é imediata.
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";

jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() } }));

import { useCampoQueSalva, type CampoQueSalva, type Resultado } from "@/hooks/useCampoQueSalva";
import { trocarDeLoja, CHAVE_DO_REDIRECT } from "@/components/screens/configuracoes/casca/trocarDeLoja";
import { zerarSalvamentosPendentes } from "@/utils/salvamentosPendentes";

function Campo({ salvar, saida }: { salvar: (v: string) => Promise<Resultado>; saida: { c?: CampoQueSalva } }) {
  saida.c = useCampoQueSalva({ valorSalvo: "Lume", salvar });
  return null;
}
const miudos = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };

beforeEach(() => { zerarSalvamentosPendentes(); try { window.sessionStorage.clear(); } catch { /* ok */ } });

it("sem pendência, a troca é imediata e guarda a rota de volta", () => {
  const trocar = jest.fn();
  trocarDeLoja(trocar, "c2", "/configuracoes/caixa");
  expect(trocar).toHaveBeenCalledWith("c2");
  expect(window.sessionStorage.getItem(CHAVE_DO_REDIRECT)).toBe("/configuracoes/caixa");
});

it("com texto pendente: grava primeiro e só troca quando o save volta", async () => {
  const chamadas: Array<(r: Resultado) => void> = [];
  const salvar = jest.fn((_v: string) => new Promise<Resultado>((resolve) => { chamadas.push(resolve); }));
  const saida: { c?: CampoQueSalva } = {};
  let tree!: renderer.ReactTestRenderer;
  act(() => { tree = renderer.create(<Campo salvar={salvar} saida={saida} />); });
  act(() => { saida.c!.aoEntrar(); saida.c!.aoDigitar("Lume Moda"); });

  const trocar = jest.fn();
  let promessa: Promise<void> | void;
  await act(async () => { promessa = trocarDeLoja(trocar, "c2", "/configuracoes/loja"); await miudos(); });
  expect(salvar).toHaveBeenCalledWith("Lume Moda"); // grava na hora, sem esperar o 1 s
  expect(trocar).not.toHaveBeenCalled();
  expect(window.sessionStorage.getItem(CHAVE_DO_REDIRECT)).toBeNull();

  await act(async () => { chamadas[0]({ ok: true }); await miudos(); await promessa; });
  expect(trocar).toHaveBeenCalledWith("c2");
  expect(window.sessionStorage.getItem(CHAVE_DO_REDIRECT)).toBe("/configuracoes/loja");
  act(() => { tree.unmount(); });
});

it("se o save falha, a troca segue mesmo assim (não prende a pessoa)", async () => {
  const salvar = jest.fn(async (_v: string): Promise<Resultado> => ({ ok: false, tipo: "rede", mensagem: "sem rede" }));
  const saida: { c?: CampoQueSalva } = {};
  let tree!: renderer.ReactTestRenderer;
  act(() => { tree = renderer.create(<Campo salvar={salvar} saida={saida} />); });
  act(() => { saida.c!.aoEntrar(); saida.c!.aoDigitar("Lume Moda"); });
  const trocar = jest.fn();
  await act(async () => { await trocarDeLoja(trocar, "c2", "/configuracoes"); });
  expect(trocar).toHaveBeenCalledWith("c2");
  act(() => { tree.unmount(); });
});
