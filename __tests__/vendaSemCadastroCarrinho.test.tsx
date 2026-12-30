// ============================================================
// Vender sem cadastrar (30/12/2026): o carrinho e o que vai para o servidor.
//   1. a linha vai com sem_cadastro, sem product_id, e o nome digitado (ou null)
//   2. desconto, dividido e lápis do preço funcionam com ela
//   3. venda guardada ao sair da tela volta com a marca
//   4. sem internet: a mesma chave, e a linha sem produto na fila
//   5. venda só de produtos: o corpo é o de sempre
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";

jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: () => null, default: () => null }));
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn(), warning: jest.fn() } }));
jest.mock("@/stores/auth", () => ({
  useAuthStore: () => ({ company: { id: "empresa-1" }, user: { id: "user-1" }, isDemo: false }),
}));
let mockResposta: any;
let mockErro: any = null;
const mockChamadas: { body: any; opts: any }[] = [];
jest.mock("@/services/api", () => ({
  pdvApi: {
    createSale: (_cid: string, body: any, opts: any) => {
      mockChamadas.push({ body, opts });
      return mockErro ? Promise.reject(mockErro) : Promise.resolve(mockResposta);
    },
  },
}));
jest.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({ invalidateQueries: jest.fn(), setQueriesData: jest.fn(), getQueryData: () => undefined }),
  useMutation: (cfg: any) => ({
    mutate: (body: any, cbs: any) => {
      Promise.resolve().then(() => cfg.mutationFn(body))
        .then((r: any) => { cfg.onSuccess?.(r); cbs?.onSuccess?.(r); }, (e: any) => { cbs?.onError?.(e); });
    },
  }),
}));
const mockPelaFila = jest.fn();
let mockNoPc = false;
jest.mock("@/lib/desktop", () => ({ ...jest.requireActual("@/lib/desktop"), ehDesktop: () => mockNoPc }));
jest.mock("@/lib/offline/caixaPelaFila", () => ({ finalizarPelaFila: (...a: any[]) => mockPelaFila(...a) }));

import { useCart } from "@/hooks/useCart";
import { __zerarParaTestes } from "@/utils/vendaGuardada";
import {
  comIdDaVenda, nomeDigitado, nomeEPreco, valorDaVenda, vendaSemCadastroLigada,
} from "@/utils/vendaSemCadastro";

let api: ReturnType<typeof useCart>;
function Harness() { api = useCart(undefined, {}); return null; }
function montar() {
  let t!: renderer.ReactTestRenderer;
  act(() => { t = renderer.create(<Harness />); });
  return t;
}
async function finalizar() {
  await act(async () => { api.finalizeSale(); });
  await act(async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); });
}
const enviado = () => JSON.parse(JSON.stringify(mockChamadas[mockChamadas.length - 1].body));

beforeEach(() => {
  jest.useFakeTimers();
  __zerarParaTestes();
  window.localStorage.clear();
  mockResposta = { sale: { id: "venda-1" } };
  mockErro = null;
  mockNoPc = false;
  mockChamadas.length = 0;
  mockPelaFila.mockReset();
});
afterEach(() => { jest.useRealTimers(); });

describe("regras", () => {
  test("só `true` liga a venda sem cadastro", () => {
    expect(vendaSemCadastroLigada({ venda_sem_cadastro: true })).toBe(true);
    for (const v of [undefined, null, {}, { venda_sem_cadastro: false }, { venda_sem_cadastro: "true" }, { venda_sem_cadastro: 1 }]) {
      expect(vendaSemCadastroLigada(v as any)).toBe(false);
    }
  });
  test("valor digitado de todo jeito; zero e vazio não valem", () => {
    expect([valorDaVenda("129"), valorDaVenda("129,9"), valorDaVenda("1.290,00"), valorDaVenda("129,")]).toEqual([129, 129.9, 1290, 129]);
    expect([valorDaVenda("78912345"), valorDaVenda("45789123456789"), valorDaVenda("1234567,89"), valorDaVenda("1.234.567,00")]).toEqual([null, null, 1234567.89, 1234567]);
    expect([valorDaVenda(""), valorDaVenda("0"), valorDaVenda("0,00"), valorDaVenda(",")]).toEqual([null, null, null, null]);
  });
  test("nome: sem espaço sobrando, até 120 letras, vazio = null", () => {
    expect(nomeDigitado("  vestido   azul ")).toBe("vestido azul");
    expect(nomeDigitado("   ")).toBeNull();
    expect(nomeDigitado("a".repeat(200))).toHaveLength(120);
    expect(nomeEPreco("vestido", 129)).toBe("vestido, R$ 129,00");
    expect(nomeEPreco(null, 45)).toBe("R$ 45,00");
  });
  test("a linha da tela acha a gravada, mesmo com duas iguais", () => {
    const linha = (nome: string | null, price: number) => ({ semCadastro: { nome }, price, qty: 1 });
    const g = (id: string, nome: string | null, preco: number) => ({ id, sem_cadastro: true, product_name_snapshot: nome, quantity: 1, unit_price: String(preco) });
    const r = comIdDaVenda([linha(null, 45), linha("blusa", 59), linha("blusa", 59)] as any[], [g("a", "blusa", 59), g("b", null, 45), g("c", "blusa", 59)]);
    expect(r.map((i: any) => i.itemId)).toEqual(["b", "a", "c"]);
    expect(comIdDaVenda([linha("blusa", 59)] as any[], undefined)[0].itemId).toBeUndefined();
  });
});

describe("o que vai para o servidor", () => {
  test("com nome e sem nome: marca, sem produto, e nunca \"sem descrição\"", async () => {
    const t = montar();
    act(() => { api.adicionarSemCadastro({ nome: "vestido azul", valor: 129 }); });
    act(() => { api.adicionarSemCadastro({ nome: null, valor: 45 }); });
    expect(api.cart.map((i) => i.name)).toEqual(["vestido azul", "sem descrição"]);
    expect(api.total).toBe(174);
    mockResposta = { sale: { id: "venda-1", items: [
      { id: "it-1", sem_cadastro: true, product_name_snapshot: "vestido azul", quantity: 1, unit_price: 129 },
      { id: "it-2", sem_cadastro: true, product_name_snapshot: null, quantity: 1, unit_price: 45 },
    ] } };
    await finalizar();
    expect(enviado().items).toEqual([
      { sem_cadastro: true, name: "vestido azul", quantity: 1, unit_price: 129 },
      { sem_cadastro: true, name: null, quantity: 1, unit_price: 45 },
    ]);
    expect(api.lastSale!.items.map((i: any) => i.itemId)).toEqual(["it-1", "it-2"]);
    act(() => { t.unmount(); });
  });

  test("com desconto na venda e duas formas de pagamento", async () => {
    const t = montar();
    act(() => { api.adicionarSemCadastro({ nome: "vestido", valor: 100 }); });
    act(() => { api.setDiscountType("%"); });
    act(() => { api.setDiscountValue("10"); });
    act(() => { api.toggleSplitMode(); });
    act(() => { api.clearSplitPayments(); });
    act(() => { api.addSplitPayment({ method: "pix", value: 40 }); });
    act(() => { api.addSplitPayment({ method: "dinheiro", value: 50 }); });
    await finalizar();
    const b = enviado();
    expect(b.items).toEqual([{ sem_cadastro: true, name: "vestido", quantity: 1, unit_price: 100 }]);
    expect(b).toMatchObject({ discount_type: "percent", discount_value: 10 });
    expect(b.payments.reduce((s: number, p: any) => s + p.value, 0)).toBe(90);
    act(() => { t.unmount(); });
  });

  test("lápis no preço corrige o valor (não vira desconto); a quantidade muda", async () => {
    const t = montar();
    act(() => { api.adicionarSemCadastro({ nome: "vestido", valor: 129 }); });
    const id = api.cart[0].productId;
    act(() => { api.setUnitPrice(id, 119.9); });
    act(() => { api.setQty(id, 2); });
    await finalizar();
    expect(enviado().items).toEqual([{ sem_cadastro: true, name: "vestido", quantity: 2, unit_price: 119.9 }]);
    act(() => { t.unmount(); });
  });

  test("junto de um produto, a linha do produto é a de sempre", async () => {
    const t = montar();
    act(() => { api.addToCart({ id: "piso", name: "Porcelanato", price: 64.8 }); });
    await finalizar();
    const soProduto = enviado().items[0];
    act(() => { api.newSale(); });
    act(() => { api.addToCart({ id: "piso", name: "Porcelanato", price: 64.8 }); });
    act(() => { api.adicionarSemCadastro({ nome: null, valor: 10 }); });
    await finalizar();
    expect(enviado().items[0]).toEqual(soProduto);
    expect(soProduto).not.toHaveProperty("sem_cadastro");
    act(() => { t.unmount(); });
  });

  test("venda em andamento: sair e voltar mantém a marca e o nome", async () => {
    let t = montar();
    act(() => { api.adicionarSemCadastro({ nome: null, valor: 45 }); });
    act(() => { jest.advanceTimersByTime(2000); });
    act(() => { t.unmount(); });
    t = montar();
    act(() => { jest.advanceTimersByTime(2000); });
    expect(api.cart).toHaveLength(1);
    await finalizar();
    expect(enviado().items).toEqual([{ sem_cadastro: true, name: null, quantity: 1, unit_price: 45 }]);
    act(() => { t.unmount(); });
  });

  test("sem internet: a fila recebe o mesmo corpo e a mesma chave", async () => {
    mockNoPc = true;
    mockErro = { status: 0, isNetworkError: true, code: "network", message: "Sem conexão." };
    mockPelaFila.mockImplementation(async (_b: any, o: any) => ({ saleId: o.chave }));
    const t = montar();
    act(() => { api.adicionarSemCadastro({ nome: "vestido", valor: 129 }); });
    await finalizar();
    const [body, o] = mockPelaFila.mock.calls[0];
    expect(body).toBe(mockChamadas[0].body);
    expect(o.chave).toBe(mockChamadas[0].opts.idempotencyKey);
    expect(o.totalDaTela).toBe(129);
    expect(api.lastSale).toMatchObject({ id: o.chave, offline: true });
    expect(api.cart).toHaveLength(0);
    act(() => { t.unmount(); });
  });
});
