// ============================================================
// ap-30 (14/12/2026): no app para PC, sem internet, o Caixa guarda a venda
// na fila do computador (lib/offline/caixaPelaFila) com a MESMA chave da
// tentativa online. O que este arquivo trava:
//   1. erro de conexão + venda aceita pela fila: venda concluída "offline",
//      com o id = chave da tentativa; carrinho limpo; próxima venda com
//      outra chave
//   2. erro de conexão + fila recusou (fora do PC, cópia incompleta, venda
//      com cupom...): o erro de sempre, carrinho fica
//   3. erro do servidor que não é de conexão (4xx): nem tenta a fila
//   4. (ap-33) fila recusou por licença vencida: a frase própria
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";

jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: () => null, default: () => null }));
jest.mock("@/components/Toast", () => ({
  toast: { success: jest.fn(), error: jest.fn(), info: jest.fn(), warning: jest.fn() },
}));
jest.mock("@/stores/auth", () => ({
  useAuthStore: () => ({ company: { id: "empresa-1" }, user: { id: "user-1" }, isDemo: false }),
}));
// O POST: cada teste diz como o servidor responde; `mockChamadas` guarda o
// que o useCart mandou (body e opções, onde vai a chave).
type Resposta = { ok: any } | { erro: any };
let mockRespostas: Resposta[] = [];
const mockChamadas: { body: any; opts: any }[] = [];
jest.mock("@/services/api", () => ({
  pdvApi: {
    createSale: (_cid: string, body: any, opts: any) => {
      mockChamadas.push({ body, opts });
      const r = mockRespostas.shift() || { ok: { sale: { id: "venda-x" } } };
      return "ok" in r ? Promise.resolve(r.ok) : Promise.reject(r.erro);
    },
  },
}));
// useMutation de verdade o bastante: chama o mutationFn do hook (é ele que
// lê a chave) e devolve pelo onSuccess/onError do mutate.
jest.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({ invalidateQueries: jest.fn(), setQueriesData: jest.fn(), getQueryData: (k: any[]) => (k[0] === "caixa-status" ? { sessao_ativa: { id: "sessao-aberta" } } : undefined) }),
  useMutation: (cfg: any) => ({
    mutate: (body: any, cbs: any) => {
      Promise.resolve()
        .then(() => cfg.mutationFn(body))
        .then((r: any) => { cfg.onSuccess?.(r); cbs?.onSuccess?.(r); }, (e: any) => { cbs?.onError?.(e); });
    },
  }),
}));

const mockPelaFila = jest.fn();
let mockNoPc = true;
jest.mock("@/lib/desktop", () => ({ ...jest.requireActual("@/lib/desktop"), ehDesktop: () => mockNoPc }));
jest.mock("@/lib/offline/caixaPelaFila", () => ({ finalizarPelaFila: (...a: any[]) => mockPelaFila(...a) }));

import { useCart } from "@/hooks/useCart";
import { toast } from "@/components/Toast";
import { __zerarParaTestes } from "@/utils/vendaGuardada";

let api: ReturnType<typeof useCart>;
let mockCaixaObrigatorio: boolean | undefined;
function Harness() {
  api = useCart(undefined, { caixaObrigatorio: mockCaixaObrigatorio });
  return null;
}
function montar() {
  let tree!: renderer.ReactTestRenderer;
  act(() => { tree = renderer.create(<Harness />); });
  return tree;
}
async function finalizar() {
  await act(async () => { api.finalizeSale(); });
  await act(async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); });
}
const SEM_REDE = { status: 0, isNetworkError: true, code: "network", message: "Sem conexão." };

beforeEach(() => {
  jest.useFakeTimers();
  __zerarParaTestes();
  window.localStorage.clear();
  mockRespostas = [];
  mockChamadas.length = 0;
  mockPelaFila.mockReset();
  mockNoPc = true;
  mockCaixaObrigatorio = undefined;
  (toast.success as jest.Mock).mockClear();
  (toast.error as jest.Mock).mockClear();
});
afterEach(() => { jest.useRealTimers(); });

describe("Caixa do PC: venda pela fila quando a internet cai", () => {
  test("fila aceitou: venda concluída offline com a chave da tentativa; próxima venda com outra chave", async () => {
    const t = montar();
    act(() => { api.addToCart({ id: "piso", name: "Porcelanato", price: 64.8 }); });
    mockRespostas.push({ erro: SEM_REDE });
    mockPelaFila.mockImplementation(async (_body: any, o: any) => ({ saleId: o.chave }));
    await finalizar();

    const chave = mockChamadas[0].opts.idempotencyKey;
    expect(mockPelaFila).toHaveBeenCalledTimes(1);
    const [body, o] = mockPelaFila.mock.calls[0];
    expect(body).toBe(mockChamadas[0].body); // o mesmo corpo do POST
    expect(o).toMatchObject({ chave, companyId: "empresa-1", totalDaTela: 64.8, userId: "user-1", sessaoLocalId: "sessao-aberta" });
    expect(api.lastSale).toMatchObject({ id: chave, offline: true, saleNumber: null, total: 64.8 });
    expect(api.cart).toHaveLength(0);
    expect((toast.success as jest.Mock).mock.calls[0][0]).toMatch(/guardada no computador/);
    expect(toast.error).not.toHaveBeenCalled();

    act(() => { api.addToCart({ id: "cim", name: "Cimento", price: 38 }); });
    mockRespostas.push({ ok: { sale: { id: "venda-2" } } });
    await finalizar();
    expect(mockChamadas[1].opts.idempotencyKey).not.toBe(chave);
    expect(api.lastSale?.offline).toBeUndefined();
    act(() => { t.unmount(); });
  });

  test("se a gravação quebrar no meio, o Caixa não fica preso em processando", async () => {
    const t = montar();
    act(() => { api.addToCart({ id: "piso", name: "Porcelanato", price: 64.8 }); });
    mockRespostas.push({ erro: SEM_REDE });
    mockPelaFila.mockResolvedValue({ saleId: "x" });
    jest.spyOn(console, "warn").mockImplementation(() => undefined);
    // concluirVenda lança se o carrinho virou algo estranho: simula pelo toast.
    (toast.success as jest.Mock).mockImplementationOnce(() => { throw new Error("tela"); });
    await finalizar();
    expect(api.isProcessing).toBe(false);
    act(() => { t.unmount(); });
  });

  test("fila recusou: o erro de sempre e o carrinho fica", async () => {
    const t = montar();
    act(() => { api.addToCart({ id: "piso", name: "Porcelanato", price: 64.8 }); });
    mockRespostas.push({ erro: SEM_REDE });
    mockPelaFila.mockResolvedValue(null);
    await finalizar();
    expect(mockPelaFila).toHaveBeenCalledTimes(1);
    expect(api.cart).toHaveLength(1);
    expect(api.lastSale).toBeNull();
    expect(toast.error).toHaveBeenCalled();
    expect(api.isProcessing).toBe(false);
    act(() => { t.unmount(); });
  });

  test("ap-33: licença offline vencida: a frase própria, não o erro de conexão; carrinho fica", async () => {
    const t = montar();
    act(() => { api.addToCart({ id: "piso", name: "Porcelanato", price: 64.8 }); });
    mockRespostas.push({ erro: SEM_REDE });
    mockPelaFila.mockImplementation(async (_body: any, o: any) => { o.aoRecusar("LICENCA_VENCIDA", "venceu"); return null; });
    await finalizar();
    expect(api.cart).toHaveLength(1);
    expect(api.lastSale).toBeNull();
    expect((toast.error as jest.Mock).mock.calls[0][0]).toMatch(/modo sem internet deste computador venceu/);
    expect(api.isProcessing).toBe(false);
    act(() => { t.unmount(); });
  });

  test("ap-30b: crediário recusado no PC (cliente bloqueada): a frase do Caixa online; carrinho fica", async () => {
    const t = montar();
    act(() => { api.addToCart({ id: "piso", name: "Porcelanato", price: 64.8 }); });
    mockRespostas.push({ erro: SEM_REDE });
    mockPelaFila.mockImplementation(async (_body: any, o: any) => { o.aoRecusar("CLIENTE_BLOQUEADO", "Cliente com crédito bloqueado. Motivo: Atrasou."); return null; });
    await finalizar();
    expect(api.cart).toHaveLength(1);
    expect((toast.error as jest.Mock).mock.calls[0][0]).toBe("Cliente com crédito bloqueado. Motivo: Atrasou.");
    act(() => { t.unmount(); });
  });

  test("ap-30b: venda a prazo guardada acima do limite: conclui e avisa", async () => {
    const t = montar();
    act(() => { api.addToCart({ id: "piso", name: "Porcelanato", price: 64.8 }); });
    mockRespostas.push({ erro: SEM_REDE });
    (toast.warning as jest.Mock).mockClear();
    mockPelaFila.mockImplementation(async (_body: any, o: any) => ({ saleId: o.chave, avisos: ["Esta venda passa do limite da cliente em R$ 10,00."] }));
    await finalizar();
    expect(api.lastSale?.offline).toBe(true);
    expect(toast.warning).toHaveBeenCalledWith("Esta venda passa do limite da cliente em R$ 10,00.");
    act(() => { t.unmount(); });
  });

  test("fora do app para PC: nem tenta a fila (o erro sai na hora, como sempre)", async () => {
    mockNoPc = false;
    const t = montar();
    act(() => { api.addToCart({ id: "piso", name: "Porcelanato", price: 64.8 }); });
    mockRespostas.push({ erro: SEM_REDE });
    await finalizar();
    expect(mockPelaFila).not.toHaveBeenCalled();
    expect(api.cart).toHaveLength(1);
    expect(toast.error).toHaveBeenCalled();
    act(() => { t.unmount(); });
  });

  test("erro do servidor que não é de conexão: nem tenta a fila", async () => {
    const t = montar();
    act(() => { api.addToCart({ id: "piso", name: "Porcelanato", price: 64.8 }); });
    mockRespostas.push({ erro: { status: 422, data: { code: "QUALQUER" }, message: "Não deu." } });
    await finalizar();
    expect(mockPelaFila).not.toHaveBeenCalled();
    expect(api.cart).toHaveLength(1);
    act(() => { t.unmount(); });
  });
});

describe("ap-37: caixa fechado sem internet", () => {
  test("a loja que exige caixa manda caixaObrigatorio; a fila recusa CAIXA_FECHADO e a venda não sai", async () => {
    mockCaixaObrigatorio = true;
    const t = montar();
    act(() => { api.addToCart({ id: "piso", name: "Porcelanato", price: 64.8 }); });
    mockRespostas.push({ erro: SEM_REDE });
    mockPelaFila.mockImplementation(async (_b: any, o: any) => { o.aoRecusar("CAIXA_FECHADO", "x"); return null; });
    await finalizar();
    expect(mockPelaFila.mock.calls[0][1]).toMatchObject({ caixaObrigatorio: true });
    expect(api.cart).toHaveLength(1);
    expect(api.lastSale).toBeNull();
    expect((toast.error as jest.Mock).mock.calls[0][0]).toMatch(/^Abra o caixa antes de finalizar a venda/);
    act(() => { t.unmount(); });
  });

  test("sem a opção (loja sem trava de caixa): caixaObrigatorio false, como antes", async () => {
    const t = montar();
    act(() => { api.addToCart({ id: "piso", name: "Porcelanato", price: 64.8 }); });
    mockRespostas.push({ erro: SEM_REDE });
    mockPelaFila.mockImplementation(async (_b: any, o: any) => ({ saleId: o.chave }));
    await finalizar();
    expect(mockPelaFila.mock.calls[0][1]).toMatchObject({ caixaObrigatorio: false });
    expect(api.cart).toHaveLength(0);
    act(() => { t.unmount(); });
  });
});
