// ============================================================
// Caixa novo, etapa 3 (31/12/2026): a venda registrada na placa.
// O que trava: NADA do que a tela de antes mostra some. A mesma venda é
// montada nos dois arranjos e cada texto do de antes tem de estar na placa
// (as exceções estão em MUDOU, uma a uma). Tudo aqui é inventado.
// ============================================================
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: () => null, default: () => null }));
jest.mock("@/stores/auth", () => ({ useAuthStore: () => ({ company: { id: "loja-1", name: "Loja Exemplo" }, token: null, isDemo: false }) }));
jest.mock("@/services/api", () => ({ BASE_URL: "http://api.test", request: jest.fn(async () => ({})) }));
jest.mock("@/components/Toast", () => ({ toast: { error: jest.fn(), success: jest.fn(), info: jest.fn(), warning: jest.fn() } }));
jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
const mockCopiar = jest.fn(); const mockImprimir = jest.fn(async (..._a: any[]) => "ok");
jest.mock("@/utils/clipboard", () => ({ copyText: (...a: any[]) => mockCopiar(...a) }));
jest.mock("@/services/printWindow", () => ({ openPrintWindow: (...a: any[]) => mockImprimir(...a) }));
let mockNfse = { ativa: false, emite: false };
jest.mock("@/hooks/useNfseAutomatica", () => ({ useNfseAutomaticaConfig: () => mockNfse, useSituacaoNfse: () => ({ situacao: null }) }));
// Cada bloco de caso vira um carimbo com o que recebeu: interessa se ele está na tela, e com os mesmos dados.
const mockCarimbo = (nome: string) => (p: any) => jest.requireActual("react").createElement("bloco", { testID: "bloco-" + nome }, nome + " " + JSON.stringify(p, (k, v) => (typeof v === "function" ? "fn" : k === "settings" ? undefined : v)));
jest.mock("@/components/nfe55/NotaDeProdutosDaVenda", () => ({ NotaDeProdutosDaVenda: (p: any) => mockCarimbo("nota")(p) }));
jest.mock("@/components/nfse/NfseVendaCard", () => ({ NfseVendaCard: (p: any) => mockCarimbo("nfse")(p) }));
jest.mock("@/components/screens/pdv/OsActions", () => ({ OsActions: (p: any) => mockCarimbo("os")(p) }));
jest.mock("@/components/screens/pdv/WarrantySaleActions", () => ({ WarrantySaleActions: (p: any) => mockCarimbo("garantia")(p) }));
jest.mock("@/components/comprovante/MandarComprovante", () => ({ MandarComprovante: (p: any) => mockCarimbo("comprovante")(p) }));
jest.mock("@/components/volta/ConviteDaVolta", () => ({ ConviteDaVolta: (p: any) => mockCarimbo("volta")(p) }));

import React from "react";
import renderer, { act } from "react-test-renderer";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Text } from "react-native";
import { SaleComplete } from "@/components/screens/pdv/SaleComplete";
import { corpoDoValor } from "@/components/screens/pdv/novo/Registrada";
import type { SaleResult } from "@/hooks/useCart";

const ENDERECO = { zip: "01000000", street: "Rua Um", number: "100", complement: "", neighborhood: "Centro", city: "São Paulo", state: "SP", reference: "", ibge: "" };
const COMUM: SaleResult = {
  id: "0f6c1d2e-aaaa-4bbb-8ccc-000000000041", saleNumber: 41, total: 100, payment: "pix", date: "31/12/2026",
  items: [{ productId: "p1", name: "Tomada dupla", price: 50, qty: 2 }],
};
const TUDO: SaleResult = {
  ...COMUM, total: 195, subtotal: 215, discount: 20, couponCode: "DEZ", couponDiscount: 12, manualDiscount: 8, frete: 15, entrega: ENDERECO as any,
  payment: "pix", payments: [{ method: "pix", value: 100 }, { method: "dinheiro", value: 95, change: 5 }] as any,
  items: [{ productId: "p1", name: "Tomada dupla", price: 50, qty: 2 }, { productId: "p2", name: "Instalação", price: 100, qty: 1, unit: "srv" }] as any,
  customerId: "c-1", customerName: "Ana Exemplo", employeeName: "Lia Exemplo", tomador: { doc: "52998224725" } as any, totalPago: 245,
  matcon: { delivery_id: "d1", referral: { credited: true, points: 20 } } as any,
  valePresente: { vendidos: [{ codigo: "ABCD1234", valor_inicial: 50, saldo: 50 }], usados: [{ codigo: "EFGH5678", valor: 20, saldo: 30 }] } as any,
};
// O que mudou de forma, e só isso: o título perdeu a exclamação, o número ganhou "Venda" na
// frente, o dividido virou selos, o valor grande dispensa a palavra "Total" e a frase do bipe é a do desenho.
const MUDOU = [/^Total$/, /^Venda registrada!$/, /^Número da venda$/, /^Nº 41$/, /^Pagamentos \(\d\)$/, /^Pagamento$/, /^Itens$/, /^Cliente$/, /^Cupom$/, /^Pode bipar o próximo produto: a venda nova começa sozinha\.$/, /^Nova venda$/];

const textos = (t: renderer.ReactTestRenderer) => t.root.findAllByType(Text).map((n) => juntar(n).trim()).filter(Boolean);
const juntar = (n: any): string => (typeof n === "string" ? n : (n.children || []).map(juntar).join(""));
const ids = (t: renderer.ReactTestRenderer) => new Set(t.root.findAll((n) => typeof n.type === "string" && !!(n.props["data-testid"] || n.props.testID)).map((n) => (n.props["data-testid"] || n.props.testID) as string));
const blocos = (t: renderer.ReactTestRenderer) => t.root.findAll((n) => (n.type as any) === "bloco").map(juntar).sort();
const nova = jest.fn();
function montar(sale: SaleResult, placa: boolean, extra: any = {}) {
  let t!: renderer.ReactTestRenderer;
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  act(() => { t = renderer.create(<QueryClientProvider client={qc}><SaleComplete sale={sale} onNewSale={nova} placa={placa} matconEnabled referralName="Davi Exemplo" cartaoFidelidade={<Text>3 de 10 compras</Text>} {...extra} /></QueryClientProvider>); });
  return t;
}
const um = (t: renderer.ReactTestRenderer, id: string) => t.root.findAll((n) => n.props.testID === id, { deep: false })[0];

beforeEach(() => { mockNfse = { ativa: false, emite: false }; jest.clearAllMocks(); });

describe("nada do que a tela de antes mostra some", () => {
  const casos: [string, SaleResult, any][] = [
    ["comum", COMUM, {}],
    ["todos os blocos", TUDO, { nfse: true }],
    ["sem internet", { ...TUDO, offline: true, saleNumber: null, valePresente: null, matcon: null } as any, {}],
    ["só vale-presente", { ...COMUM, items: [], totalPago: 50, total: 0, valePresente: TUDO.valePresente } as any, {}],
    ["crediário, com CPF na nota", { ...COMUM, payment: "crediario", cpfNaNota: "529.982.247-25", customerName: "Ana Exemplo", customerId: "c-1" } as any, {}],
    ["cupom e frete", { ...COMUM, total: 105, subtotal: 115, discount: 10, couponCode: "DEZ", couponDiscount: 10, frete: 15, entrega: ENDERECO } as any, {}],
  ];
  test.each(casos)("%s", (_n, sale, { nfse, ...extra }) => {
    if (nfse) mockNfse = { ativa: true, emite: true };
    const a = montar(sale, false, extra), b = montar(sale, true, extra);
    // Os blocos de caso: os mesmos, com os mesmos dados (a nota e a emissão recebem igual).
    expect(blocos(b)).toEqual(blocos(a));
    const daPlaca = juntar({ children: b.root.findAll(() => true, { deep: false }) }).replace(/\u00a0/g, " ");
    const faltam = textos(a).map((x) => x.replace(/\u00a0/g, " ")).filter((x) => !MUDOU.some((r) => r.test(x)) && !daPlaca.includes(x));
    expect(faltam).toEqual([]);
    const idsDaPlaca = ids(b);
    expect([...ids(a)].filter((i) => !idsDaPlaca.has(i))).toEqual([]);
    act(() => { a.unmount(); b.unmount(); });
  });
});

describe("a placa", () => {
  test("número copia o código inteiro; Imprimir e Nova venda fazem o de sempre; um botão cheio", () => {
    const t = montar(COMUM, true);
    act(() => { um(t, "venda-numero").props.onPress(); });
    expect(mockCopiar).toHaveBeenCalledWith(COMUM.id, "Código completo copiado");
    expect(juntar(um(t, "venda-numero"))).toBe("Venda nº 41");
    act(() => { um(t, "venda-nova").props.onPress(); });
    expect(nova).toHaveBeenCalledTimes(1);
    expect(ids(t).has("venda-imprimir")).toBe(true); expect(ids(t).has("venda-conta")).toBe(false);
    act(() => { t.unmount(); });
  });
  test("sem número, o código; produto esperando troca a frase do bipe", () => {
    const t = montar({ ...COMUM, saleNumber: null }, true, { itensEsperando: 2 });
    expect(juntar(um(t, "venda-numero"))).toBe("Código da venda #0F6C1D2E");
    expect(juntar(um(t, "venda-pode-bipar"))).not.toContain("começa sozinha");
    act(() => { t.unmount(); });
  });
  test("o que é de caso rola por dentro; Nova venda e a frase ficam fora do que rola", () => {
    mockNfse = { ativa: true, emite: true };
    const t = montar(TUDO, true); const rola = um(t, "venda-placa-rola");
    const dentro = (id: string) => rola.findAll((n) => n.props.testID === id).length > 0;
    for (const id of ["venda-total", "venda-conta", "venda-duas-notas", "venda-papel-entrega", "venda-matcon-entrega", "bloco-os", "bloco-volta"]) expect([id, dentro(id)]).toEqual([id, true]);
    expect(dentro("venda-nova")).toBe(false); expect(dentro("venda-pode-bipar")).toBe(false);
    expect(juntar(um(t, "venda-selos"))).toMatch(/PIX R\$.100,00.*Dinheiro R\$.95,00/);
    act(() => { t.unmount(); });
  });
  test("o valor diminui para caber numa linha", () => {
    expect(corpoDoValor("R$ 129,00", false)).toBe(60); expect(corpoDoValor("R$ 129,00", true)).toBe(48);
    expect(corpoDoValor("R$ 12.129,00", false)).toBeLessThan(50); expect(corpoDoValor("R$ 1.212.129,00", false)).toBe(32);
  });
});
