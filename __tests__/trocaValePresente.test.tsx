// 22/12/2026 — vale-presente na Troca (mockup v3, tela 3a; critério 8).
//
//   - o campo do vale só aparece no Finalizar e com diferença a pagar;
//   - o vale paga primeiro, as formas o resto, e tudo vai no contrato v2;
//   - vencido pede a resposta da loja; recusado no servidor é lido de novo;
//   - a devolução cobre tudo: "O vale-presente não foi usado";
//   - compra paga com vale: volta para o mesmo vale, sem Dinheiro nem Pix;
//   - sem vale: a tela e o pedido são os de antes.
import React from "react";
import renderer, { act } from "react-test-renderer";
import { Pressable } from "react-native";

jest.mock("@/components/WebPortal", () => ({ WebPortal: ({ active, children }: any) => (active ? children : null) }));
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("expo-secure-store", () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));
jest.mock("@/stores/auth", () => ({
  useAuthStore: Object.assign(() => ({ company: { id: "loja-1" }, token: "t" }), { getState: () => ({ token: "t", company: { id: "loja-1" } }) }),
}));
jest.mock("@/hooks/usePdvSettings", () => ({ usePdvSettings: () => ({ settings: {}, isLoading: false, invalidate: jest.fn() }) }));
jest.mock("@/components/Toast", () => ({ toast: { error: jest.fn(), success: jest.fn(), info: jest.fn() } }));
jest.mock("@/components/VariantPickerModal", () => ({ VariantPickerModal: () => null }));
const mockFim = jest.fn();
jest.mock("@/components/screens/pdv/troca/Step5Success", () => ({ Step5Success: (p: any) => { mockFim(p); return null; } }));
jest.mock("@/services/trocaApi", () => ({
  trocaApi: { searchSalesForTroca: jest.fn(), searchSalesByProductBarcode: jest.fn(), create: jest.fn(), createV2: jest.fn() },
}));
const mockConsultar = jest.fn();
jest.mock("@/services/valePresenteApi", () => ({
  ...jest.requireActual("@/services/valePresenteApi"),
  valePresenteApi: { consultar: (...a: any[]) => mockConsultar(...a) },
}));

import { TrocaModal } from "@/components/screens/pdv/TrocaModal";
import { trocaApi } from "@/services/trocaApi";
import { toast } from "@/components/Toast";

const VENDA_ID = "3f2a9c1e-7b44-4d0a-9e5f-0a1b2c3d4e5f";
const venda = (extra: any = {}) => ({
  id: VENDA_ID, total_amount: 80, payment_method: "pix", status: "completed",
  created_at: "2026-12-20T18:42:10Z", company_id: "loja-1", company_name: "Loja Teste",
  customer_id: null, customer_name: null, cpf_cnpj: null, seller_id: null, seller_name: "Vendedora",
  is_cross_filial: false, has_nfce: false, item_count: 1,
  items: [{ id: "item-1", product_id: "p1", variant_id: null, product_name_snapshot: "Blusa Antiga", quantity: 1, unit_price: 80, total_price: 80, original_sale_item_id: "item-1" }],
  ...extra,
});
const VALE = { codigo: "VP-7K4M-92QX", valor_inicial: 100, saldo: 100, valido_ate: "2099-12-22", para_quem: null, vencido: false };
const erroDoVale = (code: string, error: string, status = 409) => Object.assign(new Error(error), { status, data: { code, error } });

function textoDoNo(n: any): string {
  if (n == null || n === false) return "";
  if (typeof n === "string" || typeof n === "number") return String(n);
  if (Array.isArray(n)) return n.map(textoDoNo).join("");
  return textoDoNo(n.children);
}
const tudo = (t: renderer.ReactTestRenderer) => textoDoNo(t.toJSON());
const achar = (t: renderer.ReactTestRenderer, id: string) => t.root.findAll((n) => n.props && n.props.testID === id, { deep: false });
const botoes = (t: renderer.ReactTestRenderer, texto: string) => t.root.findAllByType(Pressable).filter((n) => textoDoNo(n).includes(texto));
async function apertar(p: any) { if (!p) throw new Error("botão não encontrado"); await act(async () => { p.props.onPress?.({ stopPropagation() {} }); }); }
const comDigitacao = (t: renderer.ReactTestRenderer, id: string) =>
  t.root.findAll((n) => n.props && n.props.testID === id && typeof n.props.onChangeText === "function")[0];

/** Abre pela venda, devolve a blusa e (com preço) leva o produto novo. */
async function finalizar(preco: number | null, v: any = venda()) {
  (trocaApi.searchSalesForTroca as jest.Mock).mockResolvedValue([v]);
  let t!: renderer.ReactTestRenderer;
  await act(async () => {
    t = renderer.create(
      <TrocaModal visible companyId="loja-1" products={[{ id: "p9", name: "Vestido Novo", price: preco || 10, stock_qty: 5 }]} onClose={() => {}} vale={{ saleId: VENDA_ID }} />,
    );
  });
  await act(async () => {});
  await apertar(achar(t, "troca-dev-inc-p1")[0]);
  await apertar(botoes(t, "Continuar")[0]);
  if (preco) await apertar(botoes(t, "Vestido Novo")[0]);
  await apertar(botoes(t, "Continuar")[0]);
  return t;
}
async function lerVale(t: renderer.ReactTestRenderer, codigo = "7k4m92qx") {
  await act(async () => { comDigitacao(t, "troca-vale-codigo").props.onChangeText(codigo); });
  await act(async () => { comDigitacao(t, "troca-vale-codigo").props.onSubmitEditing(); });
}
const corpo = () => (trocaApi.createV2 as jest.Mock).mock.calls[0][1];

beforeEach(() => {
  jest.clearAllMocks();
  mockConsultar.mockReset().mockResolvedValue(VALE);
  (trocaApi.create as jest.Mock).mockReset().mockResolvedValue({ sale: { id: "troca-1" } });
  (trocaApi.createV2 as jest.Mock).mockReset().mockResolvedValue({ sale: { id: "troca-1" } });
});

describe("pagar a diferença com o vale", () => {
  it("o exemplo do mockup: 220 − 80 − vale de 100 = 40 no Pix, em um pedido v2", async () => {
    const t = await finalizar(220);
    expect(tudo(t)).toContain("Tem vale-presente? Bipe ou digite o código");
    await lerVale(t);
    expect(mockConsultar).toHaveBeenCalledWith("loja-1", "7k4m92qx");
    expect(comDigitacao(t, "troca-vale-codigo")).toBeUndefined();
    expect(textoDoNo(achar(t, "troca-cliente-paga")[0])).toContain("R$ 40,00");
    expect(textoDoNo(achar(t, "troca-resumo-vale")[0])).toContain("100,00");
    await apertar(botoes(t, "Pix")[0]);
    await apertar(botoes(t, "Confirmar troca")[0]);
    expect(trocaApi.create).not.toHaveBeenCalled();
    expect(corpo().payment_splits).toEqual([
      { method: "vale_presente", amount: 100, codigo: "VP-7K4M-92QX", aceitar_vencido: false },
      { method: "pix", amount: 40 },
    ]);
    expect(corpo().original_sale_ids).toEqual([VENDA_ID]);
  });

  it("escolheu o Pix antes de ler o vale: o Pix acompanha o que falta", async () => {
    const t = await finalizar(220);
    await apertar(botoes(t, "Pix")[0]);
    await lerVale(t);
    await apertar(botoes(t, "Confirmar troca")[0]);
    expect(corpo().payment_splits[1]).toEqual({ method: "pix", amount: 40 });
  });

  it("o vale cobre tudo: sem forma de pagamento e o saldo que fica à vista", async () => {
    const t = await finalizar(150);
    await lerVale(t);
    expect(tudo(t)).not.toContain("Como o cliente vai pagar?");
    expect(tudo(t)).toMatch(/Fica R\$\s30,00 no vale-presente/);
    await apertar(botoes(t, "Confirmar troca")[0]);
    expect(corpo().payment_splits).toEqual([{ method: "vale_presente", amount: 70, codigo: "VP-7K4M-92QX", aceitar_vencido: false }]);
  });

  it("'Não usar' devolve a diferença inteira às formas e ao pedido de sempre", async () => {
    const t = await finalizar(220);
    await lerVale(t);
    await apertar(achar(t, "vale-presente-tirar")[0]);
    expect(textoDoNo(achar(t, "troca-cliente-paga")[0])).toContain("R$ 140,00");
    await apertar(botoes(t, "Pix")[0]);
    await apertar(botoes(t, "Confirmar troca")[0]);
    expect(trocaApi.createV2).not.toHaveBeenCalled();
    expect(trocaApi.create).toHaveBeenCalledTimes(1);
  });

  it("vencido: só entra com 'Aceitar mesmo assim'", async () => {
    mockConsultar.mockResolvedValue({ ...VALE, valido_ate: "2026-01-10", vencido: true });
    const t = await finalizar(220);
    await lerVale(t);
    expect(achar(t, "vale-presente-aviso-vencido").length).toBeGreaterThan(0);
    expect(textoDoNo(achar(t, "troca-cliente-paga")[0])).toContain("R$ 140,00");
    await apertar(achar(t, "vale-presente-aceitar")[0]);
    await apertar(botoes(t, "Pix")[0]);
    await apertar(botoes(t, "Confirmar troca")[0]);
    expect(corpo().payment_splits[0].aceitar_vencido).toBe(true);
  });

  it("de outra loja: não entra e diz de quem é", async () => {
    mockConsultar.mockRejectedValue(Object.assign(erroDoVale("VALE_DE_OUTRA_LOJA", "x"), { data: { code: "VALE_DE_OUTRA_LOJA", loja: "Loja Dois" } }));
    const t = await finalizar(220);
    await lerVale(t);
    expect(achar(t, "vale-presente-aviso-outra_loja").length).toBeGreaterThan(0);
    expect(textoDoNo(achar(t, "troca-cliente-paga")[0])).toContain("R$ 140,00");
  });

  it("recusado no confirmar: a troca fica como está e o saldo é lido de novo", async () => {
    const t = await finalizar(220);
    await lerVale(t);
    await apertar(botoes(t, "Pix")[0]);
    (trocaApi.createV2 as jest.Mock).mockRejectedValueOnce(erroDoVale("VALE_SALDO_INSUFICIENTE", "O vale-presente só tem R$ 60,00.", 422));
    mockConsultar.mockResolvedValue({ ...VALE, saldo: 60 });
    await apertar(botoes(t, "Confirmar troca")[0]);
    await act(async () => {});
    expect(toast.error).toHaveBeenCalledWith("O vale-presente só tem R$ 60,00.");
    expect(textoDoNo(achar(t, "troca-cliente-paga")[0])).toContain("R$ 80,00");
    await apertar(botoes(t, "Confirmar troca")[0]);
    expect((trocaApi.createV2 as jest.Mock).mock.calls[1][1].payment_splits).toEqual([
      { method: "vale_presente", amount: 60, codigo: "VP-7K4M-92QX", aceitar_vencido: false },
      { method: "pix", amount: 80 },
    ]);
  });
});

describe("sem diferença a pagar", () => {
  it("a devolução cobre tudo: nem campo nem vale", async () => {
    const t = await finalizar(80);
    expect(achar(t, "troca-vale-presente")).toHaveLength(0);
  });

  it("leu o vale e depois a diferença sumiu: 'O vale-presente não foi usado'", async () => {
    const t = await finalizar(220);
    await lerVale(t);
    await apertar(botoes(t, "Voltar")[0]);
    await apertar(botoes(t, "Devolver em dinheiro")[0]); // tira o que ia levar
    await apertar(botoes(t, "Continuar")[0]);
    expect(tudo(t)).toContain("O vale-presente não foi usado");
    await apertar(botoes(t, "Dinheiro")[0]);
    await apertar(botoes(t, "Confirmar devolução")[0]);
    const enviado = (trocaApi.create as jest.Mock).mock.calls[0][1];
    expect(JSON.stringify(enviado)).not.toContain("vale_presente");
    expect(mockFim.mock.calls[0][0].valeNaoUsado).toBe(true);
  });
});

describe("devolver compra paga com vale", () => {
  it("toda no vale: volta para o mesmo vale, sem escolher forma", async () => {
    const t = await finalizar(null, venda({ vale_presente_devolve: { valor: 80, codigo: "VP-7K4M-92QX" } }));
    expect(textoDoNo(achar(t, "troca-volta-para-o-vale")[0])).toContain("VP-7K4M-92QX");
    expect(botoes(t, "Dinheiro")).toHaveLength(0);
    expect(botoes(t, "Pix")).toHaveLength(0);
    await apertar(botoes(t, "Confirmar devolução")[0]);
    expect(trocaApi.create).not.toHaveBeenCalled();
    expect(corpo().refund_splits).toEqual([]);
    expect(corpo().payment_splits).toBeUndefined();
    expect(corpo().settlement).toBeUndefined();
  });

  it("parte no vale: só o resto pede a forma", async () => {
    const t = await finalizar(null, venda({ vale_presente_devolve: { valor: 50, codigo: "VP-7K4M-92QX" } }));
    expect(textoDoNo(achar(t, "troca-volta-para-o-vale")[0])).toMatch(/50,00/);
    await apertar(botoes(t, "Pix")[0]);
    await apertar(botoes(t, "Confirmar devolução")[0]);
    expect(corpo().refund_splits).toEqual([{ method: "pix", amount: 30 }]);
  });

  it("no passo Levar, também não oferece dinheiro nem crédito para essa parte", async () => {
    const t = await finalizar(null, venda({ vale_presente_devolve: { valor: 80, codigo: "VP-7K4M-92QX" } }));
    await apertar(botoes(t, "Voltar")[0]);
    expect(tudo(t)).toContain("De volta ao vale-presente");
    expect(tudo(t)).not.toContain("Devolver em dinheiro");
    expect(tudo(t)).not.toContain("Crédito na conta");
  });
});

it("sem vale: o pedido é o de antes, no contrato v1", async () => {
  const t = await finalizar(null);
  expect(achar(t, "troca-volta-para-o-vale")).toHaveLength(0);
  expect(tudo(t)).not.toContain("não foi usado");
  await apertar(botoes(t, "Pix")[0]);
  await apertar(botoes(t, "Confirmar devolução")[0]);
  expect(trocaApi.createV2).not.toHaveBeenCalled();
  expect((trocaApi.create as jest.Mock).mock.calls[0][1].payment_method).toBe("pix");
});
