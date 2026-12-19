// ============================================================
// ap-13a (19/12/2026) — cadastro rápido de cliente no Caixa sem internet.
//
// Trava:
//   1. no app para PC, POST /customers sem resposta: a cliente nasce no
//      computador (cadastrarClientePelaFila), entra na lista do Caixa e já
//      fica escolhida na venda (onCustomerCreated com o id local);
//   2. recusada (outra loja, licença vencida...): a frase do motivo, nada escolhido;
//   3. no navegador: o erro de sempre, sem tentar a fila;
//   4. erro do servidor que não é de conexão (400): o erro de sempre.
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("@/components/endereco/SecaoEndereco", () => ({ SecaoEndereco: () => null }));
jest.mock("@/components/Toast", () => ({
  toast: { success: jest.fn(), error: jest.fn(), info: jest.fn(), warning: jest.fn() },
}));
jest.mock("@/stores/auth", () => ({
  useAuthStore: () => ({ company: { id: "empresa-1" }, user: { id: "user-1" } }),
}));
const mockCreate = jest.fn();
jest.mock("@/services/api", () => ({ companiesApi: { createCustomer: (...a: any[]) => mockCreate(...a) } }));
let mockNoPc = true;
jest.mock("@/lib/desktop", () => ({ ...jest.requireActual("@/lib/desktop"), ehDesktop: () => mockNoPc }));
const mockPelaFila = jest.fn();
jest.mock("@/lib/offline/caixaPelaFila", () => ({ cadastrarClientePelaFila: (...a: any[]) => mockPelaFila(...a) }));

import { QuickCustomerModal } from "@/components/QuickCustomerModal";
import { toast } from "@/components/Toast";

const SEM_REDE = { status: 0, isNetworkError: true, message: "Sem conexão." };
const LOCAL = "0193a6e9-0000-7000-8000-000000000001";

let qc: QueryClient;
const criada = jest.fn();
const fechar = jest.fn();

async function cadastrar(nome: string, telefone: string) {
  let t!: renderer.ReactTestRenderer;
  await act(async () => {
    t = renderer.create(<QueryClientProvider client={qc}><QuickCustomerModal visible onClose={fechar} onCustomerCreated={criada} /></QueryClientProvider>);
  });
  const inputs = t.root.findAll((n) => typeof (n.props as any).onChangeText === "function" && typeof n.type !== "string");
  await act(async () => { (inputs[0].props as any).onChangeText(nome); });
  await act(async () => { (inputs[2].props as any).onChangeText(telefone); });
  const botao = t.root.findAll((n) => typeof (n.props as any).onPress === "function")
    .find((n) => JSON.stringify(n.findAll((x) => typeof x.children?.[0] === "string").map((x) => x.children[0])).includes("Cadastrar"));
  if (!botao) throw new Error("sem botão Cadastrar");
  await act(async () => { await (botao.props as any).onPress(); });
  for (let i = 0; i < 5; i++) await act(async () => { await Promise.resolve(); });
  return t;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockNoPc = true;
  qc = new QueryClient();
  qc.setQueryData(["customers", "empresa-1", "nome"], { customers: [{ id: "c1", name: "Joana", phone: "11977776666" }], total: 1, offline: true });
});
afterEach(() => qc.clear());

test("PC sem internet: cliente guardada no computador, na lista e escolhida", async () => {
  mockCreate.mockRejectedValue(SEM_REDE);
  mockPelaFila.mockImplementation(async (c: any) => ({
    id: LOCAL, opId: "op", deviceSeq: 1,
    cliente: { id: LOCAL, name: c.nome, phone: c.telefone, criado_offline: true },
  }));
  await cadastrar("Maria Souza", "(11) 99999-0000");
  expect(mockPelaFila).toHaveBeenCalledWith(
    { nome: "Maria Souza", telefone: "11999990000", nascimento: null },
    expect.objectContaining({ companyId: "empresa-1", userId: "user-1" }),
  );
  expect(criada).toHaveBeenCalledWith({ id: LOCAL, name: "Maria Souza", phone: "11999990000" });
  expect(fechar).toHaveBeenCalled();
  expect((toast.success as jest.Mock).mock.calls[0][0]).toContain("Sem internet: Maria Souza guardado no computador");
  const lista: any = qc.getQueryData(["customers", "empresa-1", "nome"]);
  expect(lista.customers.map((c: any) => c.id)).toEqual([LOCAL, "c1"]);
  expect(lista.total).toBe(2);
});

test("PC sem internet, recusada (outra loja): a frase do motivo e nada escolhido", async () => {
  mockCreate.mockRejectedValue(SEM_REDE);
  mockPelaFila.mockImplementation(async (_c: any, o: any) => { o.aoRecusar("OUTRA_LOJA", "Os dados deste computador são de outra loja."); return null; });
  await cadastrar("Maria Souza", "");
  expect(criada).not.toHaveBeenCalled();
  expect(toast.error).toHaveBeenCalledWith("Os dados deste computador são de outra loja.");
});

test("navegador sem internet: o erro de sempre, sem fila", async () => {
  mockNoPc = false;
  mockCreate.mockRejectedValue(SEM_REDE);
  await cadastrar("Maria Souza", "");
  expect(mockPelaFila).not.toHaveBeenCalled();
  expect(toast.error).toHaveBeenCalledWith("Sem conexão.");
  expect(criada).not.toHaveBeenCalled();
});

test("PC com internet e erro do servidor (400): o erro de sempre, sem fila", async () => {
  mockCreate.mockRejectedValue({ status: 400, message: "Telefone já cadastrado" });
  await cadastrar("Maria Souza", "");
  expect(mockPelaFila).not.toHaveBeenCalled();
  expect(toast.error).toHaveBeenCalledWith("Telefone já cadastrado");
});
