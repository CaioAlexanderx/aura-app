// ============================================================
// Imprimir o pedido da loja online em 80 mm (tq-48, 29/12/2026)
// ============================================================
import React from "react";
import { render, screen, fireEvent, configure } from "@testing-library/react-native";

configure({
  hostComponentNames: {
    text: "div", textInput: "input", image: "img",
    switch: "input", scrollView: "div", modal: "div",
  },
} as any);

jest.mock("react-native", () => {
  const rn = jest.requireActual("react-native");
  return new Proxy(rn, { get: (alvo: any, k: string) => (k === "Modal" ? ({ visible, children }: any) => (visible ? children : null) : alvo[k]) });
});
jest.mock("@/components/Icon", () => ({ Icon: () => null }));
jest.mock("@/components/Toast", () => ({ toast: { error: jest.fn(), success: jest.fn(), info: jest.fn() } }));
jest.mock("@/utils/somDePedido", () => ({ tocarAvisoDePedido: jest.fn() }));
const mockAbrir = jest.fn();
jest.mock("@/services/printWindow", () => ({ openPrintWindow: (...a: any[]) => mockAbrir(...a) }));
const mockDetalhe: any = { data: null };
jest.mock("@/hooks/useDigitalOrders", () => ({
  useDigitalOrders: () => ({ orders: [], counts: {}, kpi: {}, isLoading: false, isFetching: false, refetch: jest.fn(), filaComAceite: true }),
  useDigitalOrderDetail: () => mockDetalhe,
}));

import { TabPedidos } from "@/components/screens/canal/TabPedidos";
import { htmlDoPedido, linhasDoEndereco, podeImprimirPedido, textoDoPagamento } from "@/utils/pedidoImpresso";

const PEDIDO = {
  id: "o1", order_number: "0412", status: "preparing", created_at: "2026-12-29T21:30:00.000Z", accepted_at: "2026-12-29T21:32:00.000Z",
  customer_name: "Cliente Teste", customer_phone: "(11) 99999-0000", delivery_type: "delivery",
  address_street: "Rua A", address_number: "10", address_complement: "casa 2", address_neighborhood: "São José",
  address_city: "Cidade", address_state: "SP", address_zip: "12300000", delivery_address: "Rua A, 10 (casa 2) - São José, Cidade/SP - CEP 12300000",
  payment_method: "on_delivery", pay_on_delivery_method: "cash", payment_status: "pending",
  pagamento_na_entrega: "Dinheiro. Paga com R$ 100,00: levar R$ 22,00 de troco.",
  subtotal: "72.00", delivery_fee: "6.00", discount_amount: "0.00", total: "78.00", notes: "Tocar a campainha",
  items: [
    { id: "i1", product_name: "Cerveja (cx)", product_name_display: "Cerveja (caixa)", quantity: 3, unit_price: "20.00", cost_price: "11.11", subtotal: "60.00" },
    { id: "i2", product_name: "Gelo", quantity: 1, subtotal: "12.00" },
  ],
};
const texto = (html: string) => html.replace(/<style>[\s\S]*?<\/style>|<script>[\s\S]*?<\/script>|<title>.*<\/title>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

describe("o papel", () => {
  test("entrega em dinheiro com troco: tudo o que quem entrega precisa", () => {
    expect(texto(htmlDoPedido(PEDIDO, "Loja Exemplo"))).toBe(
      "Loja Exemplo PEDIDO #0412 29/12/2026, 18:30 ENTREGA CLIENTE Cliente Teste (11) 99999-0000 "
      + "ENDEREÇO Rua A, 10 casa 2 Bairro: São José Cidade/SP CEP 12300-000 "
      + "ITENS 3x Cerveja (caixa) 1x Gelo OBSERVAÇÃO Tocar a campainha "
      + "Produtos R$ 72,00 Taxa de entrega R$ 6,00 TOTAL R$ 78,00 "
      + "PAGAMENTO Dinheiro. Paga com R$ 100,00: levar R$ 22,00 de troco. "
      + "Papel de controle do pedido. Não é documento fiscal. Imprimir",
    );
  });
  test("a mesma largura do cupom do Caixa, sem custo", () => {
    const html = htmlDoPedido(PEDIDO, "");
    expect(html).toContain("size: 80mm auto");
    expect(html).toContain("width:72mm");
    expect(html).toContain("window.print()");
    expect(html).not.toMatch(/11[.,]11|cupom|nota fiscal/i);
  });
  test("texto da cliente e da loja sai escapado em todos os campos", () => {
    const x = '<img src=x onerror="a()">\'';
    const html = htmlDoPedido({
      ...PEDIDO, order_number: x, customer_name: x, customer_phone: x, address_street: x, address_number: x, address_complement: x,
      address_neighborhood: x, address_city: x, address_state: x, notes: x, courier_name: x, courier_plate: x, pagamento_na_entrega: x,
      items: [{ product_name: x, quantity: x }],
    }, x);
    expect(html).not.toContain("<img");
    expect(html.split("&lt;img src=x onerror=&quot;a()&quot;&gt;&#39;").length - 1).toBe(17);
  });
  test("milhar com ponto", () => {
    expect(texto(htmlDoPedido({ ...PEDIDO, subtotal: "1086.80", total: "1092.80" }, ""))).toContain("Produtos R$ 1.086,80 Taxa de entrega R$ 6,00 TOTAL R$ 1.092,80");
  });
  test("retirada não mostra endereço; Pix pago com desconto fecha a conta", () => {
    const t = texto(htmlDoPedido({ ...PEDIDO, delivery_type: "pickup", payment_method: "pix", payment_status: "confirmed", pagamento_na_entrega: null, delivery_fee: "0", discount_amount: "7.20", total: "64.80", notes: null }, ""));
    expect(t).toContain("RETIRADA");
    expect(t).not.toMatch(/ENDEREÇO|OBSERVAÇÃO|Taxa/);
    expect(t).toContain("Produtos R$ 72,00 Desconto - R$ 7,20 TOTAL R$ 64,80 PAGAMENTO Pix, já pago.");
  });
  test("pedido antigo sem o endereço em partes, e pagar na entrega sem forma", () => {
    expect(linhasDoEndereco({ delivery_address: "Rua B, 5" })).toEqual(["Rua B, 5"]);
    expect(textoDoPagamento({ payment_method: "on_delivery", delivery_type: "delivery" })).toBe("Paga na entrega.");
    expect(textoDoPagamento({ payment_method: "on_delivery", delivery_type: "pickup" })).toBe("Paga na retirada.");
  });
  test("só depois do aceite", () => {
    expect(["confirmed", "preparing", "ready", "out_for_delivery", "delivered"].every((status) => podeImprimirPedido({ ...PEDIDO, status }))).toBe(true);
    expect(["aguardando_aceite", "pending_payment", "awaiting_approval", "cancelled"].some((status) => podeImprimirPedido({ ...PEDIDO, status }))).toBe(false);
    // Pix pago que ainda espera o aceite da loja.
    expect(podeImprimirPedido({ ...PEDIDO, status: "confirmed", accepted_at: null, aceite_na_fila: true }, true)).toBe(false);
  });
});

describe("o botão no pedido aberto", () => {
  beforeEach(() => { mockAbrir.mockReset().mockResolvedValue("ok"); });
  test("abre o papel pelo caminho do cupom, já no clique", async () => {
    mockDetalhe.data = PEDIDO;
    render(<TabPedidos companyId="c1" nomeDaLoja="Loja <b>Exemplo</b>" orderIdInicial="o1" />);
    fireEvent.press(screen.getByText("Imprimir pedido"));
    expect(mockAbrir).toHaveBeenCalledTimes(1);
    const [buscar, , opcoes] = mockAbrir.mock.calls[0];
    expect(opcoes).toEqual({ tipoNoDesktop: "cupom" });
    const { html } = await buscar();
    expect(html).toContain("Loja &lt;b&gt;Exemplo&lt;/b&gt;");
    expect(html).toContain("PEDIDO #0412");
  });
  test("pedido esperando o aceite não tem o botão", () => {
    mockDetalhe.data = { ...PEDIDO, status: "aguardando_aceite", accepted_at: null };
    render(<TabPedidos companyId="c1" orderIdInicial="o1" />);
    expect(screen.getByText("Pedido #0412")).toBeTruthy();
    expect(screen.queryByText("Imprimir pedido")).toBeNull();
  });
});
