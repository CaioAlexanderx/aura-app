// ============================================================
// 16/12/2026 — "Finalizando a venda…" para sempre sem internet.
//
// O Caio desligou a internet, finalizou uma venda (10 itens, PIX) e o Caixa
// ficou preso em "Finalizando a venda…" (o aviso em cima dos itens e o botão
// girando), no navegador ou no app para PC.
//
// Causa: o React Query (v5) PAUSA a mutation quando o navegador avisa que
// ficou offline (evento "offline" → onlineManager). Com networkMode padrão
// ("online") o POST da venda nem saía: nenhum erro, nenhum onError, nenhuma
// fila do PC — o Caixa esperava a internet voltar. Aqui é o React Query de
// verdade (os outros testes do useCart simulam o useMutation e não pegavam isto).
//
// O que este arquivo trava:
//   1. offline no navegador: o POST é tentado, falha, o botão volta e a
//      frase diz que a venda não foi concluída; o carrinho fica
//   2. offline no PC com a cópia local pronta: a venda vai para a fila
//   3. offline no PC sem a cópia da loja: frase própria, botão volta
//   4. offline no PC com produto fora da cópia: frase própria, botão volta
//   5. a fila do PC que não responde não prende o Caixa
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";
import { QueryClient, QueryClientProvider, onlineManager } from "@tanstack/react-query";

jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: () => null, default: () => null }));
jest.mock("@/components/Toast", () => ({
  toast: { success: jest.fn(), error: jest.fn(), info: jest.fn(), warning: jest.fn() },
}));
jest.mock("@/stores/auth", () => ({
  useAuthStore: () => ({ company: { id: "empresa-1" }, user: { id: "user-1" }, isDemo: false }),
}));
const SEM_REDE = { status: 0, isNetworkError: true, code: "network", message: "Sem conexão." };
const mockCreateSale = jest.fn();
jest.mock("@/services/api", () => ({
  pdvApi: { createSale: (...a: any[]) => mockCreateSale(...a) },
}));
const mockPelaFila = jest.fn();
let mockNoPc = false;
jest.mock("@/lib/desktop", () => ({ ...jest.requireActual("@/lib/desktop"), ehDesktop: () => mockNoPc }));
jest.mock("@/lib/offline/caixaPelaFila", () => ({ finalizarPelaFila: (...a: any[]) => mockPelaFila(...a) }));

import { useCart } from "@/hooks/useCart";
import { toast } from "@/components/Toast";
import { __zerarParaTestes } from "@/utils/vendaGuardada";

let api: ReturnType<typeof useCart>;
function Harness() {
  api = useCart();
  return null;
}
let qc: QueryClient;
function montar() {
  qc = new QueryClient();
  let tree!: renderer.ReactTestRenderer;
  act(() => {
    tree = renderer.create(<QueryClientProvider client={qc}><Harness /></QueryClientProvider>);
  });
  return tree;
}
async function esperar(ms = 0) {
  await act(async () => {
    for (let i = 0; i < 10; i++) await Promise.resolve();
    if (ms) jest.advanceTimersByTime(ms);
    for (let i = 0; i < 10; i++) await Promise.resolve();
  });
}
async function finalizar() {
  await act(async () => { api.finalizeSale(); });
  await esperar();
}
function textoDoErro() {
  return String((toast.error as jest.Mock).mock.calls[0]?.[0] || "");
}

beforeEach(() => {
  jest.useFakeTimers();
  __zerarParaTestes();
  window.localStorage.clear();
  mockCreateSale.mockReset();
  mockPelaFila.mockReset();
  mockNoPc = false;
  (toast.success as jest.Mock).mockClear();
  (toast.error as jest.Mock).mockClear();
  jest.spyOn(console, "warn").mockImplementation(() => undefined);
  // O navegador avisou que caiu a internet (o que o Caio fez).
  onlineManager.setOnline(false);
});
afterEach(() => {
  onlineManager.setOnline(true);
  jest.useRealTimers();
  (console.warn as jest.Mock).mockRestore?.();
});

describe("venda sem internet nunca prende o Caixa", () => {
  test("navegador: o POST é tentado, a venda não sai, o botão volta com a frase certa", async () => {
    const t = montar();
    act(() => { api.addToCart({ id: "piso", name: "Porcelanato", price: 64.8 }); });
    mockCreateSale.mockRejectedValue(SEM_REDE);
    await finalizar();
    expect(mockCreateSale).toHaveBeenCalledTimes(1);
    expect(api.isProcessing).toBe(false);
    expect(api.cart).toHaveLength(1);
    expect(api.lastSale).toBeNull();
    expect(textoDoErro()).toMatch(/^Sem internet: a venda não foi concluída/);
    act(() => { t.unmount(); });
  });

  test("PC com a cópia local pronta: a venda vai para a fila", async () => {
    mockNoPc = true;
    const t = montar();
    act(() => { api.addToCart({ id: "piso", name: "Porcelanato", price: 64.8 }); });
    mockCreateSale.mockRejectedValue(SEM_REDE);
    mockPelaFila.mockImplementation(async (_b: any, o: any) => ({ saleId: o.chave }));
    await finalizar();
    expect(mockPelaFila).toHaveBeenCalledTimes(1);
    expect(api.isProcessing).toBe(false);
    expect(api.lastSale).toMatchObject({ offline: true });
    expect(api.cart).toHaveLength(0);
    act(() => { t.unmount(); });
  });

  test("PC sem a cópia da loja: frase própria, carrinho fica, botão volta", async () => {
    mockNoPc = true;
    const t = montar();
    act(() => { api.addToCart({ id: "piso", name: "Porcelanato", price: 64.8 }); });
    mockCreateSale.mockRejectedValue(SEM_REDE);
    mockPelaFila.mockImplementation(async (_b: any, o: any) => { o.aoRecusar("SEM_COPIA", ""); return null; });
    await finalizar();
    expect(api.isProcessing).toBe(false);
    expect(api.cart).toHaveLength(1);
    expect(textoDoErro()).toMatch(/ainda não tem a cópia da loja/);
    act(() => { t.unmount(); });
  });

  test("PC com produto fora da cópia: frase própria, carrinho fica, botão volta", async () => {
    mockNoPc = true;
    const t = montar();
    act(() => { api.addToCart({ id: "piso", name: "Porcelanato", price: 64.8 }); });
    mockCreateSale.mockRejectedValue(SEM_REDE);
    mockPelaFila.mockImplementation(async (_b: any, o: any) => { o.aoRecusar("PRODUTO_FORA_DA_COPIA", ""); return null; });
    await finalizar();
    expect(api.isProcessing).toBe(false);
    expect(api.cart).toHaveLength(1);
    expect(textoDoErro()).toMatch(/produto que ainda não está na cópia/);
    act(() => { t.unmount(); });
  });

  test("PC: a fila que não responde não prende o Caixa", async () => {
    mockNoPc = true;
    const t = montar();
    act(() => { api.addToCart({ id: "piso", name: "Porcelanato", price: 64.8 }); });
    mockCreateSale.mockRejectedValue(SEM_REDE);
    mockPelaFila.mockImplementation(() => new Promise(() => undefined));
    await finalizar();
    expect(api.isProcessing).toBe(true);
    await esperar(60000);
    expect(api.isProcessing).toBe(false);
    expect(api.cart).toHaveLength(1);
    expect(toast.error).toHaveBeenCalled();
    act(() => { t.unmount(); });
  });
  // Revisão do PR: a fila que responde DEPOIS do prazo gravou a venda (ela
  // sobe sozinha). A tela não pode seguir dizendo que a venda não saiu.
  test("PC: a fila que grava depois do prazo conclui a venda na tela", async () => {
    mockNoPc = true;
    const t = montar();
    act(() => { api.addToCart({ id: "piso", name: "Porcelanato", price: 64.8 }); });
    mockCreateSale.mockRejectedValue(SEM_REDE);
    let gravar!: (v: any) => void;
    let chave = "";
    mockPelaFila.mockImplementation((_b: any, o: any) => { chave = o.chave; return new Promise((r) => { gravar = r; }); });
    await finalizar();
    await esperar(15000);
    expect(api.isProcessing).toBe(false);
    expect(api.cart).toHaveLength(1);
    expect(toast.error).toHaveBeenCalledTimes(1);
    await act(async () => { gravar({ saleId: chave }); });
    await esperar();
    expect(api.lastSale).toMatchObject({ offline: true, id: chave });
    expect(api.cart).toHaveLength(0);
    expect(api.isProcessing).toBe(false);
    expect(toast.success).toHaveBeenCalledTimes(1);
    act(() => { t.unmount(); });
  });

  test("PC: fila atrasada com nova tentativa em andamento não conclui duas vezes", async () => {
    mockNoPc = true;
    const t = montar();
    act(() => { api.addToCart({ id: "piso", name: "Porcelanato", price: 64.8 }); });
    mockCreateSale.mockRejectedValue(SEM_REDE);
    const gravar: Array<(v: any) => void> = [];
    const chaves: string[] = [];
    mockPelaFila.mockImplementation((_b: any, o: any) => { chaves.push(o.chave); return new Promise((r) => { gravar.push(r); }); });
    await finalizar();
    await esperar(15000);
    expect(api.isProcessing).toBe(false);
    await finalizar();
    expect(api.isProcessing).toBe(true);
    // A segunda tentativa usa a MESMA chave (a fila do PC não duplica).
    expect(chaves).toHaveLength(2);
    expect(chaves[1]).toBe(chaves[0]);
    await act(async () => { gravar[0]({ saleId: chaves[0] }); });
    await esperar();
    expect(toast.success).not.toHaveBeenCalled();
    await act(async () => { gravar[1]({ saleId: chaves[1] }); });
    await esperar();
    expect(toast.success).toHaveBeenCalledTimes(1);
    expect(api.lastSale).toMatchObject({ offline: true, id: chaves[0] });
    expect(api.cart).toHaveLength(0);
    expect(api.isProcessing).toBe(false);
    act(() => { t.unmount(); });
  });
});
