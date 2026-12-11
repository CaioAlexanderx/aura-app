// ============================================================
// RA-10 — Pix do Caixa pelo Recebe na Aura, a tela (11/12/2026).
//
// Seguram:
// 1. regras puras: parte em Pix da venda (simples e dividida), documento;
// 2. trava desligada (disponivel=false) ou venda sem Pix: o cartão não
//    aparece e nenhuma cobrança é pedida;
// 3. disponível: "Gerar QR" chama o servidor uma vez, mostra o QR, o
//    copia-e-cola e o "esperando"; o aviso confirmado vira "Pix recebido";
// 4. sem CPF/CNPJ (RECEBE_PIX_PEDE_CPF): a tela pede o documento e manda
//    só os números;
// 5. cancelar chama o DELETE e volta a oferecer gerar.
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

jest.mock("@/components/QrCode", () => ({ QrCode: () => null }));
jest.mock("@/utils/clipboard", () => ({ copyText: jest.fn() }));

var mockDisp = jest.fn();
var mockGerar = jest.fn();
var mockConsultar = jest.fn();
var mockCancelar = jest.fn();
jest.mock("@/services/recebeApi", () => ({
  recebeApi: {
    pixDisponivel: (...a: any[]) => mockDisp(...a),
    gerarPixDaVenda: (...a: any[]) => mockGerar(...a),
    pixDaVenda: (...a: any[]) => mockConsultar(...a),
    cancelarPixDaVenda: (...a: any[]) => mockCancelar(...a),
  },
}));

import { RecebePixDaVenda } from "@/components/recebe/RecebePixDaVenda";
import { valorPixDaVenda, documentoValido, textoDoErro, podeGerar, esperandoPagamento } from "@/utils/recebePixDaVenda";

const VENDA = "0f6c1d2e-aaaa-bbbb-cccc-000000000176";

function pix(status: string, extra: any = {}) {
  return {
    product_name: "Recebe na Aura", sale_id: VENDA, status, payment_id: "pay_1", value: 50, aura_fee: 0.5,
    pix: status === "aguardando" ? { payload: "000201PIX", encoded_image: null, expiration_date: null } : null,
    confirmed_at: null, cancelled_at: null, atencao: null, atencao_texto: null, created_at: null, ...extra,
  };
}

function montar(props: Partial<React.ComponentProps<typeof RecebePixDaVenda>> = {}) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  let tree!: renderer.ReactTestRenderer;
  act(() => {
    tree = renderer.create(
      <QueryClientProvider client={qc}>
        <RecebePixDaVenda companyId="loja-1" saleId={VENDA} valorPix={50} {...props} />
      </QueryClientProvider>
    );
  });
  return tree;
}
const achar = (t: renderer.ReactTestRenderer, id: string) => t.root.findAll((n) => n.props && n.props.testID === id, { deep: false });
function texto(node: any): string {
  if (node == null) return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(texto).join("");
  return texto(node.children);
}
const flush = async () => { await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };
/** Espera a resposta (falsa) do servidor chegar à tela, sem depender de quantos ticks leva. */
async function ate(cond: () => boolean) {
  for (let i = 0; i < 50 && !cond(); i++) await flush();
}

beforeEach(() => {
  jest.useRealTimers();
  mockDisp.mockReset(); mockGerar.mockReset(); mockConsultar.mockReset(); mockCancelar.mockReset();
});

describe("regras puras", () => {
  it("parte em Pix: venda simples e dividida", () => {
    expect(valorPixDaVenda({ total: 89.9, payment: "pix" })).toBe(89.9);
    expect(valorPixDaVenda({ total: 89.9, payment: "dinheiro" })).toBe(0);
    expect(valorPixDaVenda({ total: 1224.13, payment: "pix", payments: [{ method: "pix", value: 400 }, { method: "cartao", value: 824.13 }] })).toBe(400);
    expect(valorPixDaVenda({ total: 100, payment: "cartao", payments: [{ method: "cartao", value: 100 }] })).toBe(0);
  });
  it("documento: CPF ou CNPJ, com ou sem máscara", () => {
    expect(documentoValido("123.456.789-09")).toBe(true);
    expect(documentoValido("12.345.678/0001-90")).toBe(true);
    expect(documentoValido("1234")).toBe(false);
  });
  it("estados", () => {
    expect(esperandoPagamento("aguardando")).toBe(true);
    expect(esperandoPagamento("confirmado")).toBe(false);
    expect(podeGerar("expirado")).toBe(true);
    expect(podeGerar("aguardando")).toBe(false);
  });
  it("erro sem código conhecido cai no Pix de sempre", () => {
    expect(textoDoErro({ data: { code: "QUALQUER" } })).toMatch(/Pix de sempre/);
    expect(textoDoErro({ data: { code: "RECEBE_PIX_PEDE_CPF" } })).toMatch(/CPF ou CNPJ/);
  });
});

describe("cartão na tela final", () => {
  it("trava desligada: não aparece e não cobra nada", async () => {
    mockDisp.mockResolvedValue({ disponivel: false, motivo: "indisponivel" });
    const t = montar();
    await ate(() => mockDisp.mock.results.length > 0);
    await flush();
    expect(achar(t, "recebe-pix")).toHaveLength(0);
    expect(mockGerar).not.toHaveBeenCalled();
  });

  it("venda sem Pix: nem pergunta ao servidor", async () => {
    const t = montar({ valorPix: 0 });
    await flush();
    expect(mockDisp).not.toHaveBeenCalled();
    expect(achar(t, "recebe-pix")).toHaveLength(0);
  });

  it("gera o QR, espera e mostra o Pix recebido", async () => {
    mockDisp.mockResolvedValue({ disponivel: true, motivo: null });
    mockGerar.mockResolvedValue(pix("aguardando"));
    mockConsultar.mockResolvedValue(pix("confirmado", { confirmed_at: "2026-12-11T10:00:00Z" }));
    const t = montar({ documentoDaVenda: "123.456.789-09", customerName: "Ana" });
    await ate(() => achar(t, "recebe-pix").length > 0);
    expect(achar(t, "recebe-pix")).toHaveLength(1);
    await act(async () => { achar(t, "recebe-pix-gerar")[0].props.onPress(); });
    expect(mockGerar).toHaveBeenCalledTimes(1);
    expect(mockGerar).toHaveBeenCalledWith("loja-1", VENDA, { name: "Ana", cpf_cnpj: "12345678909" });
    // A primeira conferência roda logo que o Pix fica "aguardando".
    await ate(() => achar(t, "recebe-pix-confirmado").length > 0);
    expect(mockConsultar).toHaveBeenCalled();
    expect(texto(achar(t, "recebe-pix-confirmado")[0])).toMatch(/Pix recebido: R\$ 50,00/);
    t.unmount();
  });

  it("mostra o QR e o copia-e-cola enquanto espera", async () => {
    mockDisp.mockResolvedValue({ disponivel: true, motivo: null });
    mockGerar.mockResolvedValue(pix("aguardando"));
    mockConsultar.mockResolvedValue(pix("aguardando", { pix: { payload: "000201PIX", encoded_image: null, expiration_date: null } }));
    const t = montar();
    await ate(() => achar(t, "recebe-pix-gerar").length > 0);
    await act(async () => { achar(t, "recebe-pix-gerar")[0].props.onPress(); });
    expect(achar(t, "recebe-pix-aguardando")).toHaveLength(1);
    expect(achar(t, "recebe-pix-copiar")).toHaveLength(1);
    t.unmount();
  });

  it("sem documento: pede o CPF/CNPJ e reenvia só os números", async () => {
    mockDisp.mockResolvedValue({ disponivel: true, motivo: null });
    mockGerar
      .mockRejectedValueOnce({ status: 422, data: { code: "RECEBE_PIX_PEDE_CPF" } })
      .mockResolvedValueOnce(pix("aguardando"));
    mockConsultar.mockResolvedValue(pix("aguardando"));
    const t = montar();
    await ate(() => achar(t, "recebe-pix-gerar").length > 0);
    await act(async () => { achar(t, "recebe-pix-gerar")[0].props.onPress(); });
    expect(mockGerar).toHaveBeenLastCalledWith("loja-1", VENDA, null);
    expect(texto(achar(t, "recebe-pix-erro")[0])).toMatch(/CPF ou CNPJ/);
    act(() => { achar(t, "recebe-pix-documento")[0].props.onChangeText("987.654.321-00"); });
    await act(async () => { achar(t, "recebe-pix-gerar")[0].props.onPress(); });
    expect(mockGerar).toHaveBeenLastCalledWith("loja-1", VENDA, { name: undefined, cpf_cnpj: "98765432100" });
    t.unmount();
  });

  it("cancelar chama o servidor e volta a oferecer gerar", async () => {
    mockDisp.mockResolvedValue({ disponivel: true, motivo: null });
    mockGerar.mockResolvedValue(pix("aguardando"));
    mockConsultar.mockResolvedValue(pix("aguardando"));
    mockCancelar.mockResolvedValue(pix("cancelado"));
    const t = montar();
    await ate(() => achar(t, "recebe-pix-gerar").length > 0);
    await act(async () => { achar(t, "recebe-pix-gerar")[0].props.onPress(); });
    await act(async () => { achar(t, "recebe-pix-cancelar")[0].props.onPress(); });
    expect(mockCancelar).toHaveBeenCalledWith("loja-1", VENDA);
    expect(achar(t, "recebe-pix-gerar")).toHaveLength(1);
    t.unmount();
  });
});
