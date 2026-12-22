// ============================================================
// Vale-presente no Caixa (22/12/2026): vender, usar e os dois juntos.
// O POST do useCart, o que fica fora do vale (desconto, cupom, preço no
// cartão), a venda guardada, a falta de internet e as recusas.
// Códigos inventados.
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";

jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: () => null, default: () => null }));
jest.mock("@/components/Toast", () => ({
  toast: { success: jest.fn(), error: jest.fn(), info: jest.fn(), warning: jest.fn() },
}));
jest.mock("@/stores/auth", () => ({
  useAuthStore: () => ({ company: { id: "empresa-1" }, isDemo: false, user: { id: "pessoa-1" } }),
}));
jest.mock("@/services/api", () => ({ pdvApi: { createSale: jest.fn() }, request: jest.fn(), BASE_URL: "" }));
const mockFila = jest.fn();
jest.mock("@/lib/offline/caixaPelaFila", () => ({ finalizarPelaFila: (...a: any[]) => mockFila(...a) }));
jest.mock("@/lib/desktop", () => ({ ehDesktop: () => true }));

const mockBodies: any[] = [];
let mockErro: any = null;
let mockResposta: any = null;
jest.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({ invalidateQueries: jest.fn() }),
  useMutation: () => ({
    mutate: (body: any, cb: any) => {
      mockBodies.push(body);
      if (mockErro) cb?.onError?.(mockErro);
      else cb?.onSuccess?.(mockResposta || { sale: { id: "venda-1", sale_number: 7 } });
    },
  }),
}));

import { useCart } from "@/hooks/useCart";
import { toast } from "@/components/Toast";
import { recuperarVenda } from "@/utils/vendaGuardada";
import { TEXTOS_DO_VALE, type ValePresente } from "@/utils/valePresente";

const VALE: ValePresente = {
  codigo: "VP-ABCD-2345", qr: "AURA-VALE:ABCD2345", valor_inicial: 100, saldo: 100, para_quem: "Marina", valido_ate: "2027-12-22", vencido: false,
};
const CARTAO = { enabled: true, pct: 10, rounding: "none" } as any;

let api: ReturnType<typeof useCart>;
let tree: renderer.ReactTestRenderer | null = null;
const aoRecusarVale = jest.fn();
function Harness({ cfg }: { cfg?: any }) { api = useCart(cfg, { aoRecusarVale }); return null; }
function montar(cfg?: any) { act(() => { tree = renderer.create(<Harness cfg={cfg} />); }); }
const produto = (price: number, extra: any = {}) => act(() => { api.addToCart({ id: "p" + price, name: "Vestido", price, ...extra }); });
const vender = (valor: number, paraQuem: string | null = null) => act(() => { api.adicionarVale({ valor, paraQuem }); });
const ler = (vale = VALE, extra: any = {}) => act(() => { api.setValesLidos((p) => [...p, { vale, pedido: null, aceitarVencido: false, ...extra }]); });
const finalizar = () => act(() => { api.finalizeSale(); });
const soma = (l: any[]) => Math.round(l.reduce((t, p) => t + p.value, 0) * 100) / 100;

beforeEach(() => {
  mockBodies.length = 0; mockErro = null; mockResposta = null; mockFila.mockReset(); aoRecusarVale.mockReset();
  (toast.error as jest.Mock).mockClear();
  try { localStorage.clear(); } catch { /* sem storage */ }
});
afterEach(() => { act(() => { tree?.unmount(); }); tree = null; });

describe("vender", () => {
  test("carrinho só com vale: vai em vales_presente, sem item", () => {
    montar();
    vender(100, "Marina");
    expect(api.cart).toHaveLength(0);
    expect(api.nadaNaVenda).toBe(false);
    expect(api.totalAfterCoupon).toBe(100);
    mockResposta = { sale: { id: "v1", total_amount: "0.00", discount_amount: "0.00", type: "vale_presente" }, vale_presente: { vendidos: [VALE], usados: [] } };
    finalizar();
    expect(mockBodies[0].items).toEqual([]);
    expect(mockBodies[0].vales_presente).toEqual([{ valor: 100, para_quem: "Marina" }]);
    expect(mockBodies[0].payment_method).toBe("pix");
    expect(api.lastSale!.total).toBe(0);
    expect(api.lastSale!.totalPago).toBe(100);
    expect(api.lastSale!.valePresente!.vendidos[0].codigo).toBe("VP-ABCD-2345");
    // A próxima venda começa limpa.
    expect(api.nadaNaVenda).toBe(true);
  });

  test("com produto: o desconto e o cupom não tocam o vale", () => {
    montar();
    produto(100); vender(50);
    act(() => { api.setDiscountType("%"); api.setDiscountValue("10"); });
    expect(api.total).toBe(100);
    expect(api.manualDiscountAmount).toBe(10);
    expect(api.totalAfterCoupon).toBe(140);
    act(() => { api.clearDiscount(); api.setCouponApplied({ code: "DEZ", discount: 10 }); });
    expect(api.totalAfterCoupon).toBe(140);
    finalizar();
    expect(mockBodies[0].items).toHaveLength(1);
    expect(mockBodies[0].coupon_code).toBe("DEZ");
    expect(mockBodies[0].vales_presente).toEqual([{ valor: 50 }]);
  });

  test("preço no cartão: o acréscimo é só dos produtos", () => {
    montar(CARTAO);
    produto(100, { cardPrice: 110 }); vender(50);
    act(() => { api.setPayment("cartao"); });
    expect(api.totalAfterCoupon).toBe(160);
    act(() => { api.setPayment("pix"); });
    expect(api.totalAfterCoupon).toBe(150);
  });

  test("preço no cartão no dividido: as linhas dos produtos fecham sem o vale", () => {
    montar(CARTAO);
    produto(100, { cardPrice: 110 }); vender(50);
    act(() => { api.toggleSplitMode(); });
    act(() => { api.updateSplitPayment(0, { value: 60 }); });
    act(() => { api.addSplitPayment({ method: "cartao" }); });
    expect(api.splitIsBalanced).toBe(true);
    finalizar();
    const b = mockBodies[0];
    const dosItens = b.items.reduce((t: number, i: any) => t + i.unit_price * i.quantity - (i.item_discount || 0), 0);
    expect(Math.abs(soma(b.payments) - 50 - dosItens)).toBeLessThan(0.011);
  });

  test("só vale, dividido com preço no cartão: não quebra", () => {
    montar(CARTAO);
    vender(100);
    act(() => { api.toggleSplitMode(); });
    act(() => { api.updateSplitPayment(0, { value: 40 }); });
    act(() => { api.addSplitPayment({ method: "cartao" }); });
    finalizar();
    expect(mockBodies[0].items).toEqual([]);
    expect(soma(mockBodies[0].payments)).toBe(100);
  });

  test("o crediário não paga o vale", () => {
    montar();
    act(() => { api.setPayment("crediario"); });
    vender(100);
    expect(api.payment).toBe("pix");
    produto(50);
    act(() => { api.toggleSplitMode(); });
    act(() => { api.updateSplitPayment(0, { method: "crediario", value: 100 }); });
    act(() => { api.addSplitPayment({ method: "pix", value: 50 }); });
    expect(api.splitIsBalanced).toBe(true);
    expect(api.valeSemPagamento).toBe(true);
    finalizar();
    expect(mockBodies).toHaveLength(0);
    expect(toast.error).toHaveBeenCalledWith(TEXTOS_DO_VALE.pagoEmDinheiro);
    // R$ 50 no crediário (os produtos) e R$ 100 no Pix (o vale): pode.
    act(() => { api.updateSplitPayment(0, { value: 50 }); api.updateSplitPayment(1, { value: 100 }); });
    finalizar();
    expect(mockBodies).toHaveLength(1);
  });

  test("tirar o vale e o frete não cobrado sem produto", () => {
    montar();
    act(() => { api.setFreteValor("15"); });
    vender(100);
    expect(api.totalAfterCoupon).toBe(100);
    act(() => { api.removerVale(api.vales[0].id); });
    expect(api.nadaNaVenda).toBe(true);
    finalizar();
    expect(mockBodies).toHaveLength(0);
  });
});

describe("usar", () => {
  test("lido com o carrinho vazio, aplica sozinho no primeiro item", () => {
    montar();
    ler();
    expect(api.valeUsado).toBe(0);
    expect(api.nadaNaVenda).toBe(true);
    produto(91.9);
    expect(api.valeUsado).toBe(91.9);
    expect(api.aPagar).toBe(0);
    mockResposta = { sale: { id: "v1", total_amount: "91.90", discount_amount: "0" }, vale_presente: { vendidos: [], usados: [{ ...VALE, saldo: 8.1, usado: 91.9 }] } };
    finalizar();
    expect(mockBodies[0].payment_method).toBe("vale_presente");
    expect(mockBodies[0].payments).toEqual([{ method: "vale_presente", value: 91.9, codigo: "VP-ABCD-2345", aceitar_vencido: false }]);
    expect(api.lastSale!.valePresente!.usados[0].saldo).toBe(8.1);
    expect(api.lastSale!.totalPago).toBeUndefined();
    expect(api.valesLidos).toHaveLength(0);
  });

  test("não cobre: o resto vai na forma escolhida", () => {
    montar();
    produto(149.9); ler();
    expect(api.aPagar).toBe(49.9);
    act(() => { api.setPayment("dinheiro"); });
    finalizar();
    expect(mockBodies[0].payment_method).toBe("dinheiro");
    expect(mockBodies[0].payments).toEqual([
      { method: "vale_presente", value: 100, codigo: "VP-ABCD-2345", aceitar_vencido: false },
      { method: "dinheiro", value: 49.9 },
    ]);
  });

  test("quanto usar editado, vencido aceito e o dividido", () => {
    montar();
    produto(100);
    ler(VALE, { pedido: 40, aceitarVencido: true });
    expect(api.aPagar).toBe(60);
    act(() => { api.toggleSplitMode(); });
    expect(api.splitPayments[0].value).toBe(60);
    act(() => { api.updateSplitPayment(0, { value: 20 }); });
    act(() => { api.addSplitPayment({ method: "dinheiro" }); });
    finalizar();
    expect(mockBodies[0].payments.map((p: any) => [p.method, p.value])).toEqual([["vale_presente", 40], ["pix", 20], ["dinheiro", 40]]);
    expect(mockBodies[0].payments[0].aceitar_vencido).toBe(true);
  });

  test("com crédito da cliente: a soma fecha", () => {
    montar();
    produto(200); ler();
    act(() => { api.selectCustomer("c1", "Cliente", null); api.setCreditoPedido(30); });
    finalizar();
    expect(mockBodies[0].payments.map((p: any) => [p.method, p.value])).toEqual([["vale_presente", 100], ["credito_cliente", 30], ["pix", 70]]);
  });

  test("um vale não paga outro vale", () => {
    montar();
    vender(50); ler();
    expect(api.valeUsado).toBe(0);
    produto(30);
    expect(api.valeUsado).toBe(30);
    expect(api.aPagar).toBe(50);
    finalizar();
    expect(soma(mockBodies[0].payments)).toBe(80);
    expect(mockBodies[0].payments[1]).toMatchObject({ method: "pix", value: 50 });
  });

  test("a venda toda no vale usa o preço do dinheiro", () => {
    montar(CARTAO);
    produto(50, { cardPrice: 55 });
    act(() => { api.setPayment("cartao"); });
    ler();
    expect(api.payment).toBe("pix");
    expect(api.valeUsado).toBe(50);
  });
});

describe("sem internet, recusas e venda guardada", () => {
  test("venda com vale nunca vai para a fila do computador", () => {
    mockErro = { isNetworkError: true, code: "network", status: 0, data: null };
    montar();
    produto(100); ler();
    finalizar();
    expect(mockFila).not.toHaveBeenCalled();
    expect((toast.error as jest.Mock).mock.calls[0][0]).toContain(TEXTOS_DO_VALE.precisaDeInternet);
    expect(api.cart).toHaveLength(1);
    expect(api.valesLidos).toHaveLength(1);
    act(() => { api.setValesLidos(() => []); });
    vender(50);
    finalizar();
    expect(mockFila).not.toHaveBeenCalled();
    expect(api.vales).toHaveLength(1);
  });

  test("o saldo acabou em outra venda: a frase do servidor e o carrinho como estava", () => {
    mockErro = { status: 422, data: { code: "VALE_SALDO_INSUFICIENTE", error: "Este vale-presente tem R$ 10,00 de saldo.", saldo: 10 } };
    montar();
    produto(100); ler();
    finalizar();
    expect(toast.error).toHaveBeenCalledWith("Este vale-presente tem R$ 10,00 de saldo.");
    expect(aoRecusarVale).toHaveBeenCalledTimes(1);
    expect(api.cart).toHaveLength(1);
    expect(api.isProcessing).toBe(false);
  });

  test("a venda guardada leva os vales e volta com eles", () => {
    jest.useFakeTimers();
    try {
      montar();
      vender(100, "Marina"); ler();
      act(() => { jest.advanceTimersByTime(500); });
      act(() => { tree!.unmount(); });
      expect((recuperarVenda("empresa-1", "pessoa-1") as any).vales).toHaveLength(1);
      montar();
      expect(api.vales).toMatchObject([{ valor: 100, paraQuem: "Marina" }]);
      expect(api.valesLidos).toHaveLength(1);
      expect(api.vendaRecuperada).toBeNull();
      // Valor mudado na linha: vale para o total, para o rascunho e para o POST.
      act(() => { api.mudarValorDoVale(api.vales[0].id, 150.5); });
      expect(api.valesVendidos).toBe(150.5);
      act(() => { jest.advanceTimersByTime(500); });
      act(() => { tree!.unmount(); });
      montar();
      expect(api.vales).toMatchObject([{ valor: 150.5, paraQuem: "Marina" }]);
      finalizar();
      expect(mockBodies[0].vales_presente).toEqual([{ valor: 150.5, para_quem: "Marina" }]);
    } finally { jest.useRealTimers(); }
  });

  test("produtos viraram pedido ou comanda: o vale à venda fica", () => {
    montar();
    produto(100); vender(50);
    act(() => { api.newSale({ manterVales: true }); });
    expect(api.cart).toHaveLength(0);
    expect(api.vales).toHaveLength(1);
    act(() => { api.newSale(); });
    expect(api.nadaNaVenda).toBe(true);
  });

  test("venda sem vale: nenhum campo novo no POST", () => {
    montar();
    produto(100);
    finalizar();
    expect(mockBodies[0]).not.toHaveProperty("vales_presente");
    expect(mockBodies[0]).not.toHaveProperty("payments");
    expect(api.lastSale).not.toHaveProperty("valePresente");
    expect(api.lastSale).not.toHaveProperty("totalPago");
  });
});
