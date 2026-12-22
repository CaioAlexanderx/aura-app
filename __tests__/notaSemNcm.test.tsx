// ============================================================
// Nota pendente por falta de NCM (22/12/2026): a venda está registrada e a
// nota espera o cadastro. Âmbar, com o produto pelo nome, nunca "Falha".
//   1. venda concluída (NfceActions) e faixa da venda anterior;
//   2. "Abrir o cadastro": leva ao produto, e só para quem edita o estoque;
//   3. regras de utils/notaSemNcm e o link do Estoque.
// ============================================================
jest.mock("@/components/Icon", () => ({ Icon: () => null }));
jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: () => null, default: () => null }));
const mockPush = jest.fn();
jest.mock("expo-router", () => ({ router: { push: (...a: any[]) => mockPush(...a) } }));
jest.mock("@/components/QrCode", () => ({ QrCode: () => null }));
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() } }));
jest.mock("@/stores/auth", () => ({ useAuthStore: () => ({ token: "t", company: { id: "loja-a" } }) }));
jest.mock("@/services/printWindow", () => ({ openPrintWindow: jest.fn() }));
jest.mock("@/services/api", () => ({ BASE_URL: "http://api.test" }));
const mockEmit = jest.fn();
jest.mock("@/services/nfceApi", () => ({ nfceApi: { emit: (...a: any[]) => mockEmit(...a), get: jest.fn() } }));
let mockConsulta = false; let mockModulos = new Set(["estoque", "pdv"]);
jest.mock("@/hooks/useEstoqueConsulta", () => ({ useEstoqueConsulta: () => ({ consulta: mockConsulta, carregando: false, semCusto: false }) }));
jest.mock("@/hooks/useVisibleModules", () => ({ useVisibleModules: () => mockModulos }));

import React from "react";
import renderer, { act } from "react-test-renderer";
import { NfceActions } from "@/components/screens/pdv/NfceActions";
import { FaixaDaVendaAnterior } from "@/components/screens/pdv/FaixaDaVendaAnterior";
import { EmissionRow } from "@/components/screens/nfe/shared";
import { chaveDaNotaDaVenda, estadoDaNota, __zerarNotasParaTestes } from "@/services/emissaoDaNfce";
import { notaPrendeAFaixa, podeDispensar } from "@/utils/faixaDaVendaAnterior";
import { corpoDaPendente, esperaNcm, idDoCadastro, produtosCitados, semNcmDoErro } from "@/utils/notaSemNcm";
import { produtoPedido } from "@/utils/checkinDestino";
import { toast } from "@/components/Toast";

const SALE = "0f6c1d2e-aaaa-4bbb-8ccc-000000001048"; const TENIS = "11111111-2222-4333-8444-555555555555";
const FRASE = 'A nota ficou pendente: falta o NCM de "Tênis". Preencha no cadastro do produto e emita de novo.';
const MOTIVO = 'Falta o NCM de "Tênis". Preencha no cadastro do produto e emita de novo.';
const erro = () => Object.assign(new Error(FRASE), { data: { error: FRASE, code: "NFCE_PRODUTO_SEM_NCM", produtos: [{ product_id: TENIS, nome: "Tênis" }] } });
const BASE = { companyId: "loja-a", saleId: SALE, items: [{ product_id: TENIS, product_name: "Tênis", quantity: 1, unit_price: 80 }], total: 80, chave: chaveDaNotaDaVenda(SALE) };
const porId = (t: renderer.ReactTestRenderer, id: string) => t.root.findAllByProps({ testID: id }, { deep: false });
const micro = async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); };
function texto(n: any): string {
  if (n == null || n === false) return "";
  if (typeof n !== "object") return String(n);
  return Array.isArray(n) ? n.map(texto).join("") : texto(n.children);
}
async function vendaConcluida() {
  let t!: renderer.ReactTestRenderer;
  await act(async () => { t = renderer.create(<NfceActions {...BASE} autoEmit />); await micro(); });
  return t;
}

beforeEach(() => {
  jest.clearAllMocks(); __zerarNotasParaTestes(); mockConsulta = false; mockModulos = new Set(["estoque", "pdv"]);
  mockEmit.mockReset().mockImplementation(() => Promise.reject(erro()));
});

it("venda concluída: diz o produto, sem 'Falha', e o cadastro abre e volta ao Caixa", async () => {
  const t = await vendaConcluida();
  const tela = texto(t.toJSON());
  expect(tela).toContain("Nota fiscal pendente");
  expect(tela).toContain(MOTIVO);
  expect(tela).not.toMatch(/Falha|Rejeitada/);
  act(() => porId(t, "nota-pendente-cadastro")[0].props.onPress());
  expect(mockPush).toHaveBeenCalledWith(`/estoque?produto=${TENIS}&depois=pdv`);
});

it("com o NCM preenchido, 'Emitir de novo' tira a nota", async () => {
  const t = await vendaConcluida();
  mockEmit.mockImplementation(() => Promise.resolve({ nfce: { id: "n1", numero: 900, status: "autorizada", pdf_url: "x" }, pdf_url: "x" }));
  await act(async () => { porId(t, "nota-pendente-emitir")[0].props.onPress(); await micro(); });
  expect(porId(t, "nota-pendente")).toHaveLength(0);
  expect(texto(t.toJSON())).toContain("NFC-e #900 autorizada");
});

it.each([["só consulta o estoque", true, ["estoque"]], ["não tem o Estoque", false, ["pdv"]]])(
  "quem %s vê a frase, sem o botão do cadastro", async (_n, consulta, modulos) => {
    mockConsulta = consulta as boolean; mockModulos = new Set(modulos as string[]);
    const t = await vendaConcluida();
    expect(texto(t.toJSON())).toContain(MOTIVO);
    expect(porId(t, "nota-pendente-cadastro")).toHaveLength(0);
    expect(porId(t, "nota-pendente-emitir")).toHaveLength(1);
  });

it("faixa da venda anterior: fica até ver o motivo, com o caminho do cadastro", async () => {
  await vendaConcluida();
  expect(notaPrendeAFaixa(estadoDaNota(BASE.chave))).toBe(true);
  expect(podeDispensar(estadoDaNota(BASE.chave))).toBe(false);
  let t!: renderer.ReactTestRenderer;
  act(() => { t = renderer.create(<FaixaDaVendaAnterior token="t" faixa={{ companyId: "loja-a", saleId: SALE, rotulo: "#1048", total: 80, vendaEm: 1 }} />); });
  expect(porId(t, "faixa-nota-pendente")).toHaveLength(1);
  expect(porId(t, "faixa-nota-recusada")).toHaveLength(0);
  expect(porId(t, "faixa-dispensar")).toHaveLength(0);
  act(() => porId(t, "faixa-ver-motivo")[0].props.onPress());
  expect(texto(t.toJSON())).toContain(MOTIVO);
  expect(texto(t.toJSON())).not.toContain("não foi aceita");
  expect(porId(t, "nota-pendente-cadastro")).toHaveLength(1);
  expect(porId(t, "faixa-dispensar")).toHaveLength(1);
});

it("lista de notas: 'Pendente' sem número nem 2ª via, com 'Emitir de novo'", () => {
  const onReemit = jest.fn();
  let t!: renderer.ReactTestRenderer;
  act(() => { t = renderer.create(<EmissionRow emission={{ id: "n1", numero: null, serie: null, tipo: "nfce", status: "pendente", total_nfce: 80, error_message: FRASE, created_at: "2026-12-22T12:00:00Z" } as any} onCancel={jest.fn()} onView={jest.fn()} onReemit={onReemit} />); });
  const tela = texto(t.toJSON());
  expect(tela).toContain("Sem número · NFC-e");
  expect(tela).toContain("Pendente");
  expect(tela).not.toMatch(/Processando|null|2ª via|Ver/);
  act(() => porId(t, "nota-pendente-reemitir")[0].props.onPress());
  expect(onReemit).toHaveBeenCalled();
});

it("regras: erro, nota gravada, produto citado, id do cadastro, link do Estoque e pedido online", () => {
  expect(semNcmDoErro(erro())).toEqual([{ product_id: TENIS, nome: "Tênis" }]);
  expect(semNcmDoErro(new Error("x"))).toBeNull();
  expect(esperaNcm({ status: "pendente", error_message: FRASE })).toBe(true);
  expect(esperaNcm({ status: "pendente", error_message: null })).toBe(false);
  expect(esperaNcm({ status: "erro", error_message: FRASE })).toBe(false);
  expect(produtosCitados(FRASE, [{ product_id: "a", product_name: "Tênis azul" }, { product_id: TENIS, product_name: "Tênis" }])).toEqual([{ product_id: TENIS, nome: "Tênis" }]);
  expect(idDoCadastro(TENIS + "__v1")).toBe(TENIS);
  expect(idDoCadastro("avulso-1")).toBeNull();
  expect(produtoPedido(TENIS)).toBe(TENIS);
  expect(produtoPedido("undefined")).toBeNull();
  expect(corpoDaPendente({ id: "n1", items: '[{"product_id":"p"}]', payment_method: "pix" })).toMatchObject({ nota_pendente_id: "n1", items: [{ product_id: "p" }], payment_method: "pix" });
  expect(corpoDaPendente({ id: "n1", items: [], payment_method: '[{"method":"pix","value":8}]' }).payments).toEqual([{ method: "pix", value: 8 }]);
  expect(toast.error).not.toHaveBeenCalled();
});
