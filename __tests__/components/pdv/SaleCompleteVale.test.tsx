// ============================================================
// Venda concluída com vale-presente (22/12/2026). Mockup v3, telas 1d e 4a;
// critérios 3, 4 e 7 da especificação. Dados de exemplo.
// ============================================================
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: () => null, default: () => null }));
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn(), warning: jest.fn() } }));
jest.mock("@/stores/auth", () => ({
  useAuthStore: () => ({ company: { id: "loja-1", trade_name: "Ateliê da Bia" }, token: "t", isDemo: false, companyCount: 1 }),
}));
jest.mock("@/services/api", () => ({ BASE_URL: "http://api.test", request: jest.fn() }));
jest.mock("@/services/instalarApp", () => ({ ehIphoneInstalado: () => false }));
const mockNota = jest.fn((_p: any) => null);
jest.mock("@/components/nfe55/NotaDeProdutosDaVenda", () => ({ NotaDeProdutosDaVenda: (p: any) => mockNota(p) }));
jest.mock("@/components/screens/pdv/OsActions", () => ({ OsActions: () => null }));
jest.mock("@/components/screens/pdv/WarrantySaleActions", () => ({ WarrantySaleActions: () => null }));
jest.mock("@/services/printWindow", () => ({ openPrintWindow: jest.fn() }));
jest.mock("@/services/impressaoNoQuadro", () => ({
  ...jest.requireActual("@/services/impressaoNoQuadro"), imprimirNoQuadro: jest.fn(() => "ok"),
}));
jest.mock("@/utils/clipboard", () => ({ copyText: jest.fn() }));
jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));

import React from "react";
import renderer, { act } from "react-test-renderer";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SaleComplete, imprimirCupomDaVenda } from "@/components/screens/pdv/SaleComplete";
import { openPrintWindow } from "@/services/printWindow";
import { imprimirNoQuadro } from "@/services/impressaoNoQuadro";
import type { SaleResult } from "@/hooks/useCart";

const VALE = { codigo: "VP-7K4M-92QX", qr: "AURA-VALE:7K4M92QX", valor_inicial: 100, saldo: 100, para_quem: "Marina", valido_ate: "2027-12-22", vencido: false };
const ID = (n: number) => "3f2b9c1e-0a4d-4c7e-9b1a-2d5e8f7a6b0" + n;
const BLUSA = { productId: "p1", name: "Blusa", price: 91.9, qty: 1 };
const soVale = (n: number): SaleResult => ({
  id: ID(n), saleNumber: 12, total: 0, totalPago: 100, payment: "pix", items: [], date: "", subtotal: 0, discount: 0,
  valePresente: { vendidos: [VALE], usados: [] },
});
const LIGADO: any = { vale_troca_enabled: true, vale_troca_prazo_dias: 30 };
const CUPOM = '<html><body><div class="footer">fim</div></body></html>';

const mockFetch = jest.fn();
const abre = openPrintWindow as unknown as jest.Mock;
let entregue: any = null;
beforeEach(() => {
  jest.clearAllMocks();
  entregue = null;
  try { localStorage.clear(); } catch {}
  mockFetch.mockResolvedValue({ ok: true, status: 200, text: () => Promise.resolve(CUPOM) });
  (global as any).fetch = mockFetch;
  abre.mockImplementation(async (f: any) => { entregue = await f(); return "ok"; });
});

const flat = (n: any): string => n == null || n === false ? "" : typeof n === "string" || typeof n === "number" ? String(n) : Array.isArray(n) ? n.map(flat).join("") : flat(n.children);
const por = (t: renderer.ReactTestRenderer, id: string) => t.root.findAll((n) => !!n.props && n.props.testID === id, { deep: false });
const texto = (t: renderer.ReactTestRenderer, id: string) => { const a = por(t, id); return a.length ? flat((t.toJSON && acharJson(t.toJSON(), id)) || null) : ""; };
function acharJson(n: any, id: string): any {
  if (!n || typeof n !== "object") return null;
  if (Array.isArray(n)) { for (const x of n) { const r = acharJson(x, id); if (r) return r; } return null; }
  if (n.props && (n.props.testID === id || n.props["data-testid"] === id)) return n;
  return acharJson(n.children, id);
}
async function montar(sale: SaleResult, extra: any = {}) {
  let t!: renderer.ReactTestRenderer;
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await act(async () => { t = renderer.create(<QueryClientProvider client={qc}><SaleComplete sale={sale} onNewSale={() => {}} {...extra} /></QueryClientProvider>); });
  await act(async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); });
  return t;
}
const urls = () => mockFetch.mock.calls.map((c) => String(c[0]));

describe("vendeu um vale-presente", () => {
  test("ganha o bloco e mantém Imprimir cupom e Nova venda; o total é o que a cliente pagou", async () => {
    const t = await montar(soVale(1), { pdvSettings: LIGADO });
    const tudo = flat(t.toJSON());
    expect(tudo).toContain("Vale-presente criado");
    expect(tudo).toContain("R$ 100,00 · código VP-7K4M-92QX");
    expect(tudo).toContain("Imprimir cupom");
    expect(tudo).toContain("Nova venda");
    expect(texto(t, "venda-total")).toBe("R$ 100,00");
    expect(por(t, "venda-produtos")).toHaveLength(0);
    t.unmount();
  });

  test("só de vale: sem nota fiscal; no carrinho misto a nota é só dos produtos", async () => {
    const t = await montar(soVale(2));
    expect(mockNota).not.toHaveBeenCalled();
    t.unmount();
    const misto = await montar({ ...soVale(3), total: 91.9, totalPago: 191.9, subtotal: 91.9, items: [BLUSA],
      payments: [{ method: "cartao", value: 80 }, { method: "dinheiro", value: 111.9 }] });
    const p = mockNota.mock.calls[0][0];
    expect(p.total).toBe(91.9);
    expect(p.items).toHaveLength(1);
    // O dinheiro paga o vale primeiro, como no servidor.
    expect(p.payments).toEqual([{ method: "cartao", value: 80, change: undefined }, { method: "dinheiro", value: 11.9, change: undefined }]);
    expect(texto(misto, "venda-total")).toBe("R$ 191,90");
    expect(texto(misto, "venda-vale-vendido")).toBe("R$ 100,00");
    misto.unmount();
  });

  test("Imprimir vale-presente busca só o papel do vale", async () => {
    const t = await montar(soVale(4));
    await act(async () => { por(t, "vale-imprimir")[0].props.onPress(); });
    expect(urls()).toEqual([`http://api.test/companies/loja-1/print/vale-presente/${ID(4)}?format=80&autoprint=1`]);
    expect(entregue).toEqual({ ok: true, html: CUPOM });
    t.unmount();
  });

  test("Enviar por WhatsApp abre a conversa com o texto pronto, na hora do toque", async () => {
    const abrir = jest.spyOn(window, "open").mockReturnValue(null as any);
    const t = await montar(soVale(5));
    act(() => { por(t, "vale-whatsapp-VP-7K4M-92QX")[0].props.onPress(); });
    const url = String(abrir.mock.calls[0][0]);
    expect(url.startsWith("https://wa.me/?text=")).toBe(true);
    expect(decodeURIComponent(url.split("text=")[1])).toBe(
      "Oi, Marina! Você ganhou um vale-presente de R$ 100,00 da Ateliê da Bia. Código VP-7K4M-92QX, válido até 22/12/2027.",
    );
    abrir.mockRestore();
    t.unmount();
  });

  test("critério 4: o cupom da venda só de vale não leva o QR de vale-troca (botão e faixa da venda anterior)", async () => {
    const t = await montar(soVale(6), { pdvSettings: LIGADO });
    await act(async () => { por(t, "venda-imprimir")[0].props.onPress(); });
    expect(entregue.html).toBe(CUPOM);
    await act(async () => { await imprimirCupomDaVenda("loja-1", ID(6), "t", new Date(), LIGADO); });
    expect(entregue.html).toBe(CUPOM);
    t.unmount();
    // Venda comum da mesma loja: o vale-troca continua no cupom.
    const comum = await montar({ ...soVale(7), total: 91.9, totalPago: undefined, items: [BLUSA], valePresente: undefined }, { pdvSettings: LIGADO });
    await act(async () => { por(comum, "venda-imprimir")[0].props.onPress(); });
    expect(entregue.html).toContain("data-vale-troca");
    comum.unmount();
  });

  test("impressão automática: o vale sai junto do cupom; venda sem vale usa a rota de sempre", async () => {
    const t = await montar(soVale(8), { pdvSettings: { ...LIGADO, auto_print_receipt: true } });
    expect(urls()).toEqual([`http://api.test/companies/loja-1/print/receipt/${ID(8)}/preview?vale=1`]);
    expect((imprimirNoQuadro as jest.Mock).mock.calls[0][0]).toBe(CUPOM);
    t.unmount();
    mockFetch.mockClear();
    const comum = await montar({ ...soVale(9), total: 91.9, totalPago: undefined, items: [BLUSA], valePresente: undefined }, { pdvSettings: { auto_print_receipt: true } });
    expect(urls()).toEqual([`http://api.test/companies/loja-1/print/receipt/${ID(9)}/preview`]);
    comum.unmount();
  });
});

describe("usou um vale-presente", () => {
  test("mostra quanto saiu, o saldo que sobra e a validade; a forma tem nome", async () => {
    const t = await montar({
      id: ID(1), saleNumber: 13, total: 91.9, payment: "vale_presente", payments: [{ method: "vale_presente", value: 91.9 }], items: [BLUSA], date: "",
      valePresente: { vendidos: [], usados: [{ ...VALE, saldo: 8.1, usado: 91.9 }] },
    });
    const bloco = texto(t, "vale-usado-VP-7K4M-92QX");
    expect(bloco).toBe("Vale-presente VP-7K4M-92QXUsado agoraR$ 91,90Saldo que sobraR$ 8,10Válido até 22/12/2027");
    expect(por(t, "vale-criado")).toHaveLength(0);
    expect(flat(t.toJSON())).not.toContain("vale_presente");
    // A nota desta compra sai inteira, com a forma vale-presente.
    expect(mockNota.mock.calls[0][0]).toMatchObject({ total: 91.9, payments: [{ method: "vale_presente", value: 91.9 }] });
    t.unmount();
  });

  test("venda sem vale: nenhum bloco", async () => {
    const t = await montar({ id: ID(2), total: 91.9, payment: "pix", items: [BLUSA], date: "" });
    expect(flat(t.toJSON())).not.toContain("ale-presente");
    t.unmount();
  });
});
