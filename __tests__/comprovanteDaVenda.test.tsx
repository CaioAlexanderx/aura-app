// ============================================================
// Comprovante no WhatsApp na venda concluída (plano 2027, 4B, 30/12/2026).
//   1. com a chave desligada a tela é a de antes
//   2. o WhatsApp abre dentro do toque, com o texto pronto
//   3. rede lenta ou erro não seguram "Agora não" nem "Nova venda"
//   4. a cliente: o que vai para o servidor e o que a folha diz
// ============================================================
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: () => null, default: () => null }));
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn(), warning: jest.fn() } }));
let mockLoja: any = { id: "loja-1", trade_name: "Ateliê da Bia" };
jest.mock("@/stores/auth", () => ({ useAuthStore: () => ({ company: mockLoja, token: "t", isDemo: false, companyCount: 1 }) }));
const mockRequest = jest.fn();
jest.mock("@/services/api", () => ({ BASE_URL: "http://api.test", request: (...a: any[]) => mockRequest(...a) }));
jest.mock("@/services/instalarApp", () => ({ ehIphoneInstalado: () => false }));
jest.mock("@/components/nfe55/NotaDeProdutosDaVenda", () => ({ NotaDeProdutosDaVenda: () => null }));
jest.mock("@/components/screens/pdv/OsActions", () => ({ OsActions: () => null }));
jest.mock("@/components/screens/pdv/WarrantySaleActions", () => ({ WarrantySaleActions: () => null }));
jest.mock("@/services/printWindow", () => ({ openPrintWindow: jest.fn() }));
const mockCopiar = jest.fn();
jest.mock("@/utils/clipboard", () => ({ copyText: (...a: any[]) => mockCopiar(...a) }));
jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
jest.mock("@/components/ResponsiveSheet", () => ({ ResponsiveSheet: ({ children }: any) => children }));

import React from "react";
import renderer, { act } from "react-test-renderer";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SaleComplete } from "@/components/screens/pdv/SaleComplete";
import * as Convite from "@/components/comprovante/MandarComprovante";
import {
  TEXTOS_COMPROVANTE as T, comprovanteLigado, enderecoDoWhatsapp, erroDoWhatsapp, mensagemDoComprovante, primeiroNomeDe,
} from "@/utils/comprovanteDaVenda";
import type { SaleResult } from "@/hooks/useCart";

const ID = "3f2b9c1e-0a4d-4c7e-9b1a-2d5e8f7a6b01";
const URL_DELA = "https://loja.getaura.com.br/c/" + "Ab3".repeat(10) + "Zz";
const venda = (extra: Partial<SaleResult> = {}): SaleResult => ({
  id: ID, saleNumber: 12, total: 189.9, payment: "pix", date: "", subtotal: 189.9, discount: 0,
  items: [{ productId: "p1", name: "Vestido", price: 189.9, qty: 1 }] as any, ...extra,
});
const LIGADA: any = { comprovante: true, vale_troca_enabled: true };

const abriu = jest.fn();
let abrirDeVerdade: any;
beforeEach(() => {
  jest.clearAllMocks();
  mockRequest.mockReset();
  mockLoja = { id: "loja-1", trade_name: "Ateliê da Bia" };
  mockRequest.mockResolvedValue({ url: URL_DELA, cliente: null });
  (global as any).fetch = jest.fn().mockResolvedValue({ ok: true, status: 200, text: async () => "", json: async () => ({}) });
  abrirDeVerdade = window.open;
  window.open = abriu as any;
});
afterEach(() => { window.open = abrirDeVerdade; });

const flat = (n: any): string => n == null || n === false ? "" : typeof n === "string" || typeof n === "number" ? String(n) : Array.isArray(n) ? n.map(flat).join("") : flat(n.children);
const por = (t: renderer.ReactTestRenderer, id: string) => t.root.findAll((n) => !!n.props && n.props.testID === id, { deep: false })[0];
const passo = async () => { await act(async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); }); };
const toca = (t: renderer.ReactTestRenderer, id: string) => act(() => { por(t, id).props.onPress(); });
const campo = (t: renderer.ReactTestRenderer, id: string) => t.root.findAll((n) => !!n.props && n.props.testID === id && typeof n.props.onChangeText === "function")[0];
const escreve = (t: renderer.ReactTestRenderer, id: string, v: string) => act(() => { campo(t, id).props.onChangeText(v); });
const textos = (t: renderer.ReactTestRenderer) => flat(t.toJSON());
async function montar(sale: SaleResult, extra: any = {}) {
  let t!: renderer.ReactTestRenderer;
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await act(async () => { t = renderer.create(<QueryClientProvider client={qc}><SaleComplete sale={sale} onNewSale={() => {}} {...extra} /></QueryClientProvider>); });
  await passo();
  return t;
}
/** Uma promessa que só termina quando o teste manda. */
function presa() { let soltar!: (v: any) => void, quebrar!: (e: any) => void; const p = new Promise((a, b) => { soltar = a; quebrar = b; }); return { p, soltar, quebrar }; }
const pedidos = () => mockRequest.mock.calls.filter((c) => String(c[0]).endsWith("/comprovantes"));

describe("quando não aparece", () => {
  test("com a chave desligada a tela é a mesma, sem pedir nada ao servidor", async () => {
    const jeitos: [string, SaleResult, any][] = [
      ["simples", venda(), {}],
      ["com cliente", venda({ customerId: "c1", customerName: "Rita Teste", customerPhone: "11900000000" }), {}],
      ["dois pagamentos e desconto", venda({ payments: [{ method: "pix", value: 100 }, { method: "dinheiro", value: 79.9 }] as any, manualDiscount: 10, discount: 10, total: 179.9 }), {}],
      ["guardada no computador", venda({ offline: true, saleNumber: null }), {}],
      ["com entrega", venda({ frete: 12 }), {}],
    ];
    for (const [nome, v, extra] of jeitos) {
      const semNada = jest.spyOn(Convite, "MandarComprovante").mockImplementation(() => null as any);
      const antes = await montar(v, { pdvSettings: { vale_troca_enabled: true }, ...extra });
      const retrato = JSON.stringify(antes.toJSON());
      antes.unmount(); semNada.mockRestore();
      for (const settings of [undefined, null, { vale_troca_enabled: true }, { vale_troca_enabled: true, comprovante: false }, { vale_troca_enabled: true, comprovante: "true" }]) {
        const t = await montar(v, { pdvSettings: settings, ...extra });
        expect([nome, JSON.stringify(t.toJSON())]).toEqual([nome, retrato]);
        t.unmount();
      }
    }
    expect(pedidos()).toHaveLength(0);
  });

  test("venda guardada no computador e venda sem id do servidor não oferecem", async () => {
    for (const v of [venda({ offline: true }), venda({ id: "local-123" })]) {
      const t = await montar(v, { pdvSettings: LIGADA });
      expect(por(t, "venda-mandar-comprovante")).toBeUndefined();
      t.unmount();
    }
  });

  test("ligada, nada é pedido ao servidor antes do toque", async () => {
    const t = await montar(venda(), { pdvSettings: LIGADA });
    expect(flat(t.toJSON())).toContain("Mandar comprovante");
    expect(pedidos()).toHaveLength(0);
    t.unmount();
  });
});

describe("mandar", () => {
  test("o WhatsApp abre no próprio toque, com o texto pronto, e a cliente é salva depois", async () => {
    const t = await montar(venda(), { pdvSettings: LIGADA });
    toca(t, "venda-mandar-comprovante");
    for (const s of [T.titulo, T.campoNome, T.campoWhatsapp, T.mandar, T.agoraNao]) expect(textos(t)).toContain(s);
    expect(por(t, "comprovante-fica")).toBeUndefined();
    escreve(t, "comprovante-nome", "lívia");
    escreve(t, "comprovante-whatsapp", "(11) 90000-0000");
    expect(textos(t)).toContain("Lívia fica nos seus clientes.");
    await passo();
    expect(pedidos()).toEqual([["/companies/loja-1/comprovantes", expect.objectContaining({ method: "POST", retry: 0, body: { sale_id: ID } })]]);
    mockRequest.mockResolvedValue({ url: URL_DELA, cliente: { situacao: "salva", primeiro_nome: "Lívia" } });
    // Sem esperar nada: o window.open tem de ter acontecido quando o toque termina.
    toca(t, "comprovante-mandar");
    expect(abriu).toHaveBeenCalledTimes(1);
    const [url, alvo, jeito] = abriu.mock.calls[0];
    expect([alvo, jeito]).toEqual(["_blank", "noopener"]);
    expect(url.startsWith("https://wa.me/5511900000000?text=")).toBe(true);
    expect(decodeURIComponent(url.split("text=")[1])).toBe("Oi, Lívia! Aqui é Ateliê da Bia. Este é o comprovante da sua compra: " + URL_DELA);
    await passo();
    expect(pedidos()[1][1].body).toEqual({ sale_id: ID, nome: "lívia", whatsapp: "(11) 90000-0000" });
    const tudo = textos(t);
    expect(tudo).toContain("Pronto para enviar");
    expect(tudo).toContain("Lívia está nos seus clientes.");
    expect(tudo).not.toMatch(/enviado|enviamos|automátic/i);
    toca(t, "comprovante-copiar");
    expect(mockCopiar).toHaveBeenCalledWith(URL_DELA, T.copiado);
    toca(t, "comprovante-abrir-de-novo");
    expect(abriu).toHaveBeenCalledTimes(2);
    t.unmount();
  });

  test("rede lenta: não abre janela depois da espera; pede outro toque", async () => {
    const lenta = presa();
    mockRequest.mockReturnValue(lenta.p);
    const t = await montar(venda({ customerId: "c1", customerName: "Rita Teste", customerPhone: "11900000000" }), { pdvSettings: LIGADA });
    toca(t, "venda-mandar-comprovante");
    toca(t, "comprovante-mandar");
    expect(abriu).not.toHaveBeenCalled();
    expect(textos(t)).toContain(T.preparando);
    expect(por(t, "comprovante-agora-nao")).toBeTruthy();
    await act(async () => { lenta.soltar({ url: URL_DELA, cliente: null }); }); await passo();
    expect(abriu).not.toHaveBeenCalled();
    expect(textos(t)).toContain(T.falta);
    toca(t, "comprovante-abrir");
    expect(abriu).toHaveBeenCalledTimes(1);
    expect(textos(t)).toContain(T.confira);
    t.unmount();
  });

  test("sem WhatsApp, a pessoa escolhe a conversa; número incompleto é avisado", async () => {
    const t = await montar(venda(), { pdvSettings: LIGADA });
    toca(t, "venda-mandar-comprovante"); await passo();
    escreve(t, "comprovante-whatsapp", "1190");
    toca(t, "comprovante-mandar");
    expect(textos(t)).toContain(T.faltaNumero);
    expect(abriu).not.toHaveBeenCalled();
    escreve(t, "comprovante-whatsapp", "");
    toca(t, "comprovante-mandar"); await passo();
    expect(abriu.mock.calls[0][0].startsWith("https://wa.me/?text=")).toBe(true);
    // Só o endereço foi pedido: sem nome e número não há ficha para salvar.
    expect(pedidos()).toHaveLength(1);
    t.unmount();
  });

  test("digitado tecla por tecla, o número vai para o servidor como aparece na tela", async () => {
    const t = await montar(venda(), { pdvSettings: LIGADA });
    toca(t, "venda-mandar-comprovante"); await passo();
    escreve(t, "comprovante-nome", "Lívia");
    for (const k of "11900000000") escreve(t, "comprovante-whatsapp", campo(t, "comprovante-whatsapp").props.value + k);
    toca(t, "comprovante-mandar"); await passo();
    expect(pedidos()[1][1].body.whatsapp).toBe("(11) 90000-0000");
    t.unmount();
  });

  test("a venda já tem cliente: vem preenchida, nada é salvo por cima", async () => {
    const t = await montar(venda({ customerId: "c1", customerName: "Rita Teste", customerPhone: "11900000000" }), { pdvSettings: LIGADA });
    toca(t, "venda-mandar-comprovante"); await passo();
    expect(campo(t, "comprovante-nome").props.value).toBe("Rita");
    expect(campo(t, "comprovante-whatsapp").props.value).toBe("(11) 90000-0000");
    expect(por(t, "comprovante-fica")).toBeUndefined();
    toca(t, "comprovante-mandar"); await passo();
    expect(pedidos()).toHaveLength(1);
    t.unmount();
  });
});

describe("nada segura o Caixa", () => {
  test("erro de rede: diz que a venda está registrada, deixa tentar de novo e vender", async () => {
    const nova = jest.fn();
    mockRequest.mockRejectedValue(Object.assign(new Error("Network"), { status: 0, isNetworkError: true }));
    const t = await montar(venda(), { pdvSettings: LIGADA, onNewSale: nova });
    toca(t, "venda-mandar-comprovante"); await passo();
    toca(t, "comprovante-mandar"); await passo();
    expect(textos(t)).toContain(T.erroTitulo); expect(textos(t)).toContain(T.erroRede);
    expect(textos(t)).not.toContain("Network");
    expect(abriu).not.toHaveBeenCalled();
    mockRequest.mockResolvedValue({ url: URL_DELA, cliente: null });
    toca(t, "comprovante-tentar"); await passo();
    expect(textos(t)).toContain(T.falta);
    toca(t, "comprovante-nova-venda");
    expect(nova).toHaveBeenCalledTimes(1);
    expect(por(t, "folha-comprovante")).toBeUndefined();
    t.unmount();
  });

  test("a recusa do servidor aparece com o texto dele", async () => {
    mockRequest.mockRejectedValue(Object.assign(new Error("x"), { status: 409, data: { error: "Esta venda foi cancelada, então não tem comprovante para mandar." } }));
    const t = await montar(venda(), { pdvSettings: LIGADA });
    toca(t, "venda-mandar-comprovante"); await passo();
    toca(t, "comprovante-mandar"); await passo();
    expect(textos(t)).toContain("Esta venda foi cancelada, então não tem comprovante para mandar.");
    t.unmount();
  });

  test("'Agora não' e a próxima venda não esperam o servidor, nem reclamam depois", async () => {
    const lenta = presa(); mockRequest.mockReturnValue(lenta.p);
    const erros = jest.spyOn(console, "error").mockImplementation(() => {});
    const t = await montar(venda(), { pdvSettings: LIGADA });
    toca(t, "venda-mandar-comprovante");
    toca(t, "comprovante-agora-nao");
    expect(por(t, "folha-comprovante")).toBeUndefined();
    act(() => { t.unmount(); });
    await act(async () => { lenta.quebrar(new Error("caiu")); }); await passo();
    expect(erros.mock.calls.filter((c) => /unmounted|not wrapped/.test(String(c[0])))).toHaveLength(0);
    erros.mockRestore();
  });

  test("a cliente não salvou: o comprovante segue pronto e dá para tentar de novo", async () => {
    const t = await montar(venda(), { pdvSettings: LIGADA });
    toca(t, "venda-mandar-comprovante"); await passo();
    escreve(t, "comprovante-nome", "Lívia"); escreve(t, "comprovante-whatsapp", "11900000000");
    mockRequest.mockRejectedValueOnce(new Error("caiu"));
    toca(t, "comprovante-mandar"); await passo();
    expect(abriu).toHaveBeenCalledTimes(1);
    expect(textos(t)).toContain("Pronto para enviar"); expect(textos(t)).toContain("Não deu para salvar Lívia nos clientes.");
    mockRequest.mockResolvedValue({ url: URL_DELA, cliente: { situacao: "ja_existia", primeiro_nome: "Ana" } });
    toca(t, "comprovante-cliente-tentar"); await passo();
    expect(textos(t)).toContain("Este WhatsApp já estava nos seus clientes, com o nome Ana. A compra entrou nessa ficha.");
    t.unmount();
  });
});

describe("a regra", () => {
  test("só true liga", () => {
    expect(comprovanteLigado({ comprovante: true })).toBe(true);
    for (const v of [undefined, null, {}, { comprovante: false }, { comprovante: "true" }, { comprovante: 1 }]) expect(comprovanteLigado(v as any)).toBe(false);
  });
  test("nome, número e mensagem", () => {
    expect([primeiroNomeDe("  livia souza"), primeiroNomeDe(""), primeiroNomeDe(null)]).toEqual(["Livia", "", ""]);
    for (const v of ["", "(11) 90000-0000", "1130000000", "+55 11 90000-0000"]) expect(erroDoWhatsapp(v)).toBeNull();
    for (const v of ["119", "0190000000", "119000000001234"]) expect(erroDoWhatsapp(v)).toBeTruthy();
    expect(mensagemDoComprovante({ loja: "Loja X.", url: "u" })).toBe("Oi! Aqui é Loja X. Este é o comprovante da sua compra: u");
    expect(mensagemDoComprovante({ nome: "Ana", loja: "", url: "u" })).toBe("Oi, Ana! Este é o comprovante da sua compra: u");
    expect(mensagemDoComprovante({ loja: "LOJA TESTE 11144477735", url: "u" })).not.toContain("111444");
    expect(enderecoDoWhatsapp("", "a & b")).toBe("https://wa.me/?text=a%20%26%20b");
  });
});
