// ============================================================
// Couvert tirado pela lixeira do carrinho (29/12/2026).
//
// Com a comanda sendo cobrada, a lixeira na linha do couvert faz o mesmo que
// zerar no "Ajustar" da conta da mesa. O que estes testes seguram:
//  1. Comanda inteira e "Alguns itens" que virou a comanda inteira: o servidor
//     tira o couvert, a linha sai e não volta; a taxa de 10% não muda.
//  2. Falhou, sem internet, sem permissão, já pago, comanda de outra pessoa:
//     a linha e o aviso certos.
//  3. Toque duplo, finalizar no meio, cancelar, limpar e recarregar a página.
//  4. Outra pessoa tirou o couvert: a recusa da venda acerta o carrinho.
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";

jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: () => null, default: () => null }));

const mockToast = { success: jest.fn(), error: jest.fn(), info: jest.fn(), warning: jest.fn() };
jest.mock("@/components/Toast", () => ({ get toast() { return mockToast; } }));
let mockDemo = false;
jest.mock("@/stores/auth", () => ({
  useAuthStore: () => ({ company: { id: "empresa-1" }, user: { id: "user-1" }, isDemo: mockDemo }),
}));

// O servidor de mentira: cada teste diz como ele responde.
const mockRequest = jest.fn();
jest.mock("@/services/api", () => ({ pdvApi: { createSale: jest.fn() }, request: (...a: any[]) => mockRequest(...a) }));

const mockQc = { invalidateQueries: jest.fn(), setQueryData: jest.fn() };
const mockBodies: any[] = [];
let mockVenda: any = null; // o erro da venda; null = vendeu
jest.mock("@tanstack/react-query", () => ({
  useQuery: () => ({ data: undefined, isLoading: false, isError: false, refetch: jest.fn() }),
  useQueryClient: () => mockQc,
  useMutation: () => ({
    mutate: (body: any, cb: any) => {
      mockBodies.push(body);
      if (mockVenda) cb.onError(mockVenda);
      else cb.onSuccess({ sale: { id: "venda-1", sale_number: 9 } });
    },
  }),
}));

import { useCart } from "@/hooks/useCart";
import { useComandaNoCaixa } from "@/hooks/useComandaNoCaixa";
import { __zerarParaTestes } from "@/utils/vendaGuardada";
import { linhaDoCouvert, type Comanda } from "@/utils/comanda";

const COUVERT = { unit: 15, pessoas: 2, total: 30, pago: false };
const MESA: Comanda = {
  id: "c-7", number: 7, status: "open", opened_at: "2026-12-29T20:00:00Z", items_count: 1, subtotal: 40,
  parcial: false, paid_subtotal: 0, couvert: COUVERT,
  items: [{ id: "i1", product_id: "p1", variant_id: null, name: "Chope", unit: null, quantity: 4, unit_price: 10, total: 40 }],
};
const SEM: Comanda = { ...MESA, couvert: null };
const LINHA = "comanda-couvert-c-7";
const ROTA = "/companies/empresa-1/comandas/7/couvert";

let cart: ReturnType<typeof useCart>;
let comandas: ReturnType<typeof useComandaNoCaixa>;
function Harness() {
  cart = useCart();
  comandas = useComandaNoCaixa({
    companyId: "empresa-1", enabled: true, isDemo: mockDemo,
    cart: cart.cart, comanda: cart.comanda, setComanda: cart.setComanda,
    limpar: cart.newSale, addToCart: cart.addToCart, setQty: cart.setQty,
    products: [], dividir: cart.dividirPagamento,
  });
  return null;
}
let tree: renderer.ReactTestRenderer | null = null;
function montar() { act(() => { tree = renderer.create(<Harness />); }); }
function sair() { act(() => { tree?.unmount(); }); tree = null; }
async function esperar() { await act(async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); }); }
const linhas = () => cart.cart.map((i) => [i.name, i.qty, i.price]);
const couverts = () => mockRequest.mock.calls.filter((c) => c[0] === ROTA);
/** Uma resposta que o teste solta quando quiser. */
function presa() {
  let ok!: (v: any) => void; let ruim!: (e: any) => void;
  mockRequest.mockImplementationOnce(() => new Promise((a, b) => { ok = a; ruim = b; }));
  return { ok: async (v: any) => { ok(v); await esperar(); }, ruim: async (e: any) => { ruim(e); await esperar(); } };
}
const erro = (status: number, code: string, error: string) => ({ status, message: error, data: { code, error } });

function cobrarInteira(taxa = 10) { act(() => { comandas.cobrar(MESA, taxa); }); }
function cobrarParteQueVirouTudo(taxa = 10) {
  act(() => { comandas.cobrar(MESA, taxa, { itens: { i1: 1 } }); });
  act(() => { cart.setQty("p1", 4); });
}
async function lixeira() { act(() => { cart.removeItem(LINHA); }); await esperar(); }

beforeEach(() => {
  jest.clearAllMocks();
  mockRequest.mockReset();
  mockRequest.mockResolvedValue({ comanda: SEM });
  mockBodies.length = 0;
  mockVenda = null;
  mockDemo = false;
  window.localStorage.clear();
  window.sessionStorage.clear();
  __zerarParaTestes();
});
afterEach(sair);

describe.each([
  ["comanda inteira", cobrarInteira],
  ["alguns itens que viraram a comanda inteira", cobrarParteQueVirouTudo],
])("%s", (_nome, cobrar) => {
  const TUDO = [["Chope", 4, 10], ["Taxa de serviço (10%)", 1, 4], ["Couvert artístico (2 × R$ 15,00)", 1, 30]];
  const SO_CONSUMO = TUDO.slice(0, 2);

  it("a lixeira tira o couvert da comanda, a linha não volta e a venda sai sem ele", async () => {
    montar(); cobrar();
    expect(linhas()).toEqual(TUDO);
    await lixeira();
    expect(couverts()).toEqual([[ROTA, { method: "PUT", body: { unit: 0, motivo: "Tirado no Caixa", comanda_id: "c-7" }, retry: 0 }]]);
    expect(mockToast.success).toHaveBeenLastCalledWith("Couvert tirado desta comanda.");
    // A taxa é a mesma de antes: os 10% nunca incidiram sobre o couvert.
    expect(linhas()).toEqual(SO_CONSUMO);
    // A conta da mesa, o Salão e a lista das comandas ficam com o novo estado.
    expect(mockQc.setQueryData).toHaveBeenCalledWith(["salao-comanda", "empresa-1", 7], { comanda: SEM });
    expect(mockQc.invalidateQueries).toHaveBeenCalledWith({ queryKey: ["salao", "empresa-1"] });
    expect(mockQc.invalidateQueries).toHaveBeenCalledWith({ queryKey: ["comandas-abertas", "empresa-1"] });
    // Diminuiu e aumentou de novo até a comanda inteira: ele não volta.
    act(() => { cart.setQty("p1", 3); });
    act(() => { cart.setQty("p1", 4); });
    expect(linhas()).toEqual(SO_CONSUMO);
    act(() => { cart.finalizeSale(); });
    expect(mockBodies[0].items.map((i: any) => i.product_name_snapshot || i.product_id)).toHaveLength(2);
    expect(JSON.stringify(mockBodies[0])).not.toContain("Couvert");
    expect(mockBodies[0].comanda_item_ids).toEqual(["i1"]);
  });

  it("falhou no servidor ou demorou demais: a linha fica e o aviso é claro", async () => {
    montar(); cobrar();
    for (const e of [{ status: 500, message: "Internal server error" }, { isNetworkError: true, code: "timeout", message: "timeout" }]) {
      mockRequest.mockRejectedValueOnce(e);
      await lixeira();
      expect(mockToast.error).toHaveBeenLastCalledWith("Não deu para tirar o couvert. Tente de novo.");
      expect(linhas()).toEqual(TUDO);
      expect(cart.linhaSaindo).toBeNull();
    }
    // Tentou de novo: sai.
    await lixeira();
    expect(linhas()).toEqual(SO_CONSUMO);
  });

  it("sem internet: o aviso de sempre e a linha fica", async () => {
    montar(); cobrar();
    mockRequest.mockRejectedValueOnce({ isNetworkError: true, code: "network", message: "Failed to fetch" });
    await lixeira();
    expect(mockToast.warning).toHaveBeenCalledWith("O couvert entra quando a comanda inteira é cobrada. Para tirar ou mudar, use \"Ajustar\" na conta da mesa.");
    expect(mockToast.error).not.toHaveBeenCalled();
    expect(linhas()).toEqual(TUDO);
  });

  it("quem não pode ajustar o couvert não tira pela lixeira; vale a frase do servidor", async () => {
    montar(); cobrar();
    mockRequest.mockRejectedValueOnce(erro(403, "PLANO_SEM_SALAO", "O Salão faz parte do plano Negócio."));
    await lixeira();
    expect(mockToast.error).toHaveBeenCalledWith("O Salão faz parte do plano Negócio.");
    expect(linhas()).toEqual(TUDO);
  });

  it("já pago em outra venda: a linha sai para não cobrar de novo", async () => {
    montar(); cobrar();
    mockRequest.mockRejectedValueOnce(erro(409, "COUVERT_JA_COBRADO", "O couvert desta comanda já foi cobrado."));
    await lixeira();
    expect(mockToast.error).toHaveBeenCalledWith("O couvert desta comanda já foi cobrado.");
    expect(mockToast.success).not.toHaveBeenCalledWith("Couvert tirado desta comanda.");
    expect(linhas()).toEqual(SO_CONSUMO);
  });

  it("a comanda fechou ou o número é de outra: não tira de ninguém e avisa", async () => {
    montar(); cobrar();
    mockRequest.mockRejectedValueOnce(erro(404, "COMANDA_NOT_FOUND", "Não há comanda 7 aberta."));
    await lixeira();
    expect(mockToast.error).toHaveBeenLastCalledWith("Não há comanda 7 aberta.");
    mockRequest.mockRejectedValueOnce(erro(409, "COMANDA_MUDOU", "A comanda 7 mudou."));
    await lixeira();
    expect(mockToast.error).toHaveBeenLastCalledWith("A comanda 7 mudou.");
    expect(linhas()).toEqual(TUDO);
  });

  it("toque duplo manda uma vez só; finalizar espera a resposta", async () => {
    montar(); cobrar();
    const r = presa();
    act(() => { cart.removeItem(LINHA); cart.removeItem(LINHA); });
    act(() => { cart.removeItem(LINHA); });
    expect(couverts()).toHaveLength(1);
    expect(cart.linhaSaindo).toBe(LINHA);
    expect(linhas()).toEqual(TUDO);
    act(() => { cart.finalizeSale(); });
    expect(mockBodies).toHaveLength(0);
    expect(mockToast.info).toHaveBeenLastCalledWith("O couvert está sendo tirado. Espere um instante e finalize de novo.");
    await r.ok({ comanda: SEM });
    expect(cart.linhaSaindo).toBeNull();
    act(() => { cart.finalizeSale(); });
    expect(mockBodies).toHaveLength(1);
    expect(JSON.stringify(mockBodies[0])).not.toContain("Couvert");
  });

  it("cancelar a cobrança depois de tirar: a mesa cobrada de novo vem sem couvert", async () => {
    montar(); cobrar();
    await lixeira();
    act(() => { comandas.cancelarCobranca(); });
    expect(cart.cart).toEqual([]);
    // Nada desfaz o ajuste: só houve o pedido de tirar.
    expect(couverts()).toHaveLength(1);
    act(() => { comandas.cobrar(SEM, 10); });
    expect(linhas()).toEqual(SO_CONSUMO);
  });

  it("limpar o carrinho não mexe na comanda", async () => {
    montar(); cobrar();
    act(() => { cart.cart.forEach((i) => cart.tirarDoCarrinho(i.productId)); });
    await esperar();
    expect(cart.cart).toEqual([]);
    expect(cart.comanda).toBeNull();
    expect(couverts()).toHaveLength(0);
  });

  it("recarregou a página no meio: o carrinho volta e se acerta com o servidor", async () => {
    montar(); cobrar();
    presa();
    act(() => { cart.removeItem(LINHA); });
    sair();
    // O servidor tirou; a resposta se perdeu com a página.
    mockRequest.mockResolvedValue({ comanda: SEM });
    montar();
    expect(linhas()).toEqual(TUDO);
    await esperar();
    expect(mockRequest).toHaveBeenLastCalledWith("/companies/empresa-1/comandas/7");
    expect(linhas()).toEqual(SO_CONSUMO);
    act(() => { cart.setQty("p1", 3); });
    act(() => { cart.setQty("p1", 4); });
    expect(linhas()).toEqual(SO_CONSUMO);
  });

  it("recarregou e o servidor não tirou, ou o valor mudou: a linha é a do servidor, uma vez só", async () => {
    montar(); cobrar(); sair();
    mockRequest.mockResolvedValue({ comanda: MESA });
    montar(); await esperar();
    expect(linhas()).toEqual(TUDO);
    sair();
    mockRequest.mockResolvedValue({ comanda: { ...MESA, couvert: { unit: 15, pessoas: 1, total: 15 } } });
    montar(); await esperar();
    expect(linhas()).toEqual([...SO_CONSUMO, ["Couvert artístico (1 × R$ 15,00)", 1, 15]]);
    // Lançaram o couvert enquanto a página estava fechada: ele entra.
    act(() => { cart.newSale(); });
    if (_nome === "comanda inteira") {
      act(() => { comandas.cobrar(SEM, 10); });
      sair();
      mockRequest.mockResolvedValue({ comanda: MESA });
      montar(); await esperar();
      expect(linhas()).toEqual(TUDO);
    } else cobrar();
    // Sem resposta, ou servidor antigo sem o campo: fica como estava.
    sair();
    mockRequest.mockRejectedValue({ isNetworkError: true });
    montar(); await esperar();
    const { couvert: _c, ...antiga } = MESA;
    mockRequest.mockResolvedValue({ comanda: antiga });
    sair(); montar(); await esperar();
    expect(linhas()).toHaveLength(3);
  });

  it("outra pessoa tirou o couvert: a venda é recusada, a linha sai e a próxima vai certa", async () => {
    montar(); cobrar();
    mockVenda = erro(409, "COUVERT_TIRADO", "O couvert foi tirado desta comanda. Cancele a cobrança e cobre a comanda de novo.");
    act(() => { cart.finalizeSale(); });
    expect(mockToast.error).toHaveBeenLastCalledWith("O couvert foi tirado desta comanda. Confira o total e finalize de novo.");
    expect(linhas()).toEqual(SO_CONSUMO);
    expect(cart.isProcessing).toBe(false);
    mockVenda = null;
    act(() => { cart.finalizeSale(); });
    expect(JSON.stringify(mockBodies[1])).not.toContain("Couvert");
    expect(mockBodies[1].comanda_id).toBe("c-7");
  });
});

describe("os outros casos", () => {
  it("cobrança cancelada com o pedido no ar: outra comanda no carrinho não perde o couvert dela", async () => {
    montar(); cobrarInteira(0);
    const r = presa();
    act(() => { cart.removeItem(LINHA); });
    const outra = { ...MESA, id: "c-8", number: 8 };
    act(() => { comandas.cancelarCobranca(); });
    act(() => { comandas.cobrar(outra, 0); });
    await r.ok({ comanda: SEM });
    expect(linhas()).toEqual([["Chope", 4, 10], ["Couvert artístico (2 × R$ 15,00)", 1, 30]]);
  });

  it("só o couvert na conta: tirar esvazia o carrinho e solta a comanda", async () => {
    montar();
    act(() => { comandas.cobrar({ ...MESA, items: [], items_count: 0, subtotal: 0 }, 0); });
    expect(linhas()).toHaveLength(1);
    await lixeira();
    expect(cart.cart).toEqual([]);
    expect(cart.comanda).toBeNull();
  });

  it("conta de demonstração: sai só do carrinho, sem servidor", async () => {
    mockDemo = true;
    montar(); cobrarParteQueVirouTudo(0);
    await lixeira();
    expect(mockRequest).not.toHaveBeenCalled();
    expect(linhas()).toEqual([["Chope", 4, 10]]);
  });

  it("a linha do couvert pelo servidor: por cobrar, pago, sem couvert e servidor antigo", () => {
    expect(linhaDoCouvert(MESA)).toEqual({ key: LINHA, name: "Couvert artístico (2 × R$ 15,00)", price: 30 });
    expect(linhaDoCouvert({ ...MESA, couvert: { ...COUVERT, pago: true } })).toBeNull();
    expect(linhaDoCouvert(SEM)).toBeNull();
    const { couvert: _c, ...antiga } = MESA;
    expect(linhaDoCouvert(antiga)).toBeUndefined();
  });
});
