// ============================================================
// Emissão avulsa de NFS-e (02/12/2026, hotfix): o formulário vai pelo emissor
// nacional (POST /companies/:id/nfse), mostra o resultado na tela e oferece a
// folha A4. Recusa mostra o motivo; queda repete a mesma chave.
// ============================================================
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: () => null, default: () => null }));
jest.mock("expo-secure-store", () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));
jest.mock("@/stores/auth", () => {
  const estado = { company: { id: "co-1" }, token: "tk", user: { id: "u-1" } };
  const useAuthStore = Object.assign(
    (sel?: (s: any) => any) => (typeof sel === "function" ? sel(estado) : estado),
    { getState: () => estado, setState: () => {}, subscribe: () => () => {} },
  );
  return { useAuthStore };
});
jest.mock("@/components/Toast", () => ({ toast: { error: jest.fn(), success: jest.fn(), info: jest.fn(), warning: jest.fn() } }));
// a lista oficial carrega por import() dinâmico, que o jest não resolve: entrega a mesma lista
jest.mock("@/hooks/useListaServicosNfse", () => {
  const m = jest.requireActual("@/constants/nfseListaServicos");
  const lista = { linhas: m.LISTA_SERVICOS_NACIONAL, itens: m.ITENS_DA_LISTA };
  return { carregarListaServicosNfse: () => Promise.resolve(lista), useListaServicosNfse: () => ({ lista, erro: false }) };
});
const mockRequest = jest.fn();
jest.mock("@/services/api", () => ({ request: (...a: any[]) => mockRequest(...a), BASE_URL: "https://api.teste" }));
const mockAbrirPdf = jest.fn();
jest.mock("@/components/nfse/nfseAcoes", () => ({ abrirPdfDaNfseAvulsa: (p: any) => mockAbrirPdf(p) }));

import React from "react";
import TestRenderer, { act } from "react-test-renderer";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { EmitNfseForm, numeroOuNada, resultadoDe } from "@/components/screens/nfe/EmitNfseForm";
import { toast } from "@/components/Toast";

function montar() {
  const qc = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  let t: TestRenderer.ReactTestRenderer;
  act(() => { t = TestRenderer.create(<QueryClientProvider client={qc}><EmitNfseForm companyId="co-1" /></QueryClientProvider>); });
  return t!;
}
const porId = (t: TestRenderer.ReactTestRenderer, id: string) => t.root.findAll((n) => n.props.testID === id && typeof n.type !== "string");
function escrever(t: TestRenderer.ReactTestRenderer, id: string, v: string) { act(() => { porId(t, id)[0].props.onChangeText(v); }); }
async function emitir(t: TestRenderer.ReactTestRenderer) {
  await act(async () => { porId(t, "nfse-avulsa-emitir")[0].props.onPress(); });
  await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
}
function texto(t: TestRenderer.ReactTestRenderer): string {
  const out: string[] = [];
  const andar = (n: any) => { if (!n) return; if (typeof n === "string") { out.push(n); return; } (n.children || []).forEach(andar); if (Array.isArray(n)) n.forEach(andar); };
  andar(t.toJSON());
  return out.join(" ");
}

beforeEach(() => { mockRequest.mockReset(); mockAbrirPdf.mockReset(); (toast.error as jest.Mock).mockReset(); });

test("autorizada: vai pelo emissor nacional, mostra o número e abre a folha A4", async () => {
  mockRequest.mockResolvedValue({ nfse_id: "n-1", status: "autorizada", nfse_number: "42" });
  const t = montar();
  escrever(t, "nfse-avulsa-descricao", "Manutenção de computador");
  escrever(t, "nfse-avulsa-valor", "1.500,00");
  escrever(t, "nfse-avulsa-doc", "123.456.789-09");
  await emitir(t);
  expect(mockRequest).toHaveBeenCalledTimes(1);
  const [caminho, opts] = mockRequest.mock.calls[0];
  expect(caminho).toBe("/companies/co-1/nfse");
  expect(opts.method).toBe("POST");
  expect(opts.retry).toBe(0);
  expect(opts.body).toEqual(expect.objectContaining({
    service_description: "Manutenção de computador", service_amount: 1500, recipient_doc: "12345678909",
  }));
  expect(opts.body.idempotency_key).toMatch(/^avulsa-/);
  // Vazio = o da configuração: não vai no corpo.
  expect(opts.body.service_code).toBeUndefined();
  expect(opts.body.iss_rate).toBeUndefined();
  expect(texto(t)).toContain("NFS-e nº 42 autorizada");
  await act(async () => { porId(t, "nfse-avulsa-pdf")[0].props.onPress(); });
  expect(mockAbrirPdf).toHaveBeenCalledWith({ companyId: "co-1", nfseId: "n-1", token: "tk" });
});

test("recusada (422): mostra o motivo em português e mantém os dados; nova tentativa usa chave nova", async () => {
  mockRequest.mockRejectedValueOnce(Object.assign(new Error("x"), {
    status: 422, data: { nfse_id: "n-2", status: "rejeitada", rejection_reason: "E0312 - Código de tributação não administrado pelo município." },
  }));
  const t = montar();
  escrever(t, "nfse-avulsa-descricao", "Serviço");
  escrever(t, "nfse-avulsa-valor", "100");
  await emitir(t);
  expect(porId(t, "nfse-avulsa-resultado-recusada")).toHaveLength(1);
  expect(texto(t)).toContain("E0312 - Código de tributação não administrado pelo município.");
  expect(porId(t, "nfse-avulsa-pdf")).toHaveLength(0);
  expect(porId(t, "nfse-avulsa-descricao")[0].props.value).toBe("Serviço");
  const chave1 = mockRequest.mock.calls[0][1].body.idempotency_key;
  mockRequest.mockResolvedValueOnce({ nfse_id: "n-3", status: "autorizada", nfse_number: "43" });
  await emitir(t);
  expect(mockRequest.mock.calls[1][1].body.idempotency_key).not.toBe(chave1);
});

test("queda de rede: toast e a mesma chave na próxima tentativa (não emite duas)", async () => {
  mockRequest.mockRejectedValueOnce(Object.assign(new Error("Sem conexão"), { isNetworkError: true }));
  const t = montar();
  escrever(t, "nfse-avulsa-descricao", "Serviço");
  escrever(t, "nfse-avulsa-valor", "100");
  await emitir(t);
  expect(toast.error).toHaveBeenCalledWith("Sem conexão");
  mockRequest.mockResolvedValueOnce({ nfse_id: "n-4", status: "pendente", aguardando_confirmacao: true });
  await emitir(t);
  expect(mockRequest.mock.calls[1][1].body.idempotency_key).toBe(mockRequest.mock.calls[0][1].body.idempotency_key);
  expect(porId(t, "nfse-avulsa-resultado-aguardando")).toHaveLength(1);
});

test("validação: código do serviço com 6 números e documento com 11 ou 14; nada é enviado", async () => {
  const t = montar();
  escrever(t, "nfse-avulsa-descricao", "Serviço");
  escrever(t, "nfse-avulsa-valor", "100");
  escrever(t, "nfse-avulsa-codigo", "1.05");
  await emitir(t);
  escrever(t, "nfse-avulsa-codigo", "14.06.01");
  escrever(t, "nfse-avulsa-doc", "123");
  await emitir(t);
  expect(mockRequest).not.toHaveBeenCalled();
  expect(toast.error).toHaveBeenCalledTimes(2);
});

test("código fora da Lista de Serviços Nacional não vai para a Receita (E0310); código da lista vai", async () => {
  const t = montar();
  escrever(t, "nfse-avulsa-descricao", "Serviço");
  escrever(t, "nfse-avulsa-valor", "100");
  escrever(t, "nfse-avulsa-codigo", "000001");
  await emitir(t);
  expect(mockRequest).not.toHaveBeenCalled();
  expect((toast.error as jest.Mock).mock.calls[0][0]).toMatch(/não está na lista de serviços do governo/);

  mockRequest.mockResolvedValue({ nfse_id: "n-9", status: "autorizada", nfse_number: "9" });
  escrever(t, "nfse-avulsa-codigo", "14.06.01");
  await emitir(t);
  expect(mockRequest).toHaveBeenCalledTimes(1);
  expect(mockRequest.mock.calls[0][1].body.service_code).toBe("140601");
});

test("palavra no campo do código sem escolher na lista: não emite com o código da configuração escondido", async () => {
  const t = montar();
  escrever(t, "nfse-avulsa-descricao", "Serviço");
  escrever(t, "nfse-avulsa-valor", "100");
  escrever(t, "nfse-avulsa-codigo", "corte");
  await emitir(t);
  expect(mockRequest).not.toHaveBeenCalled();
  expect((toast.error as jest.Mock).mock.calls[0][0]).toBe("Escolha o serviço na lista ou apague o texto para usar o da configuração.");
});

test("código de 6 números fora da lista: o campo já avisa que não vai", () => {
  const t = montar();
  escrever(t, "nfse-avulsa-codigo", "000001");
  const aviso = porId(t, "nfse-avulsa-fora-da-lista");
  expect(aviso).toHaveLength(1);
  expect(JSON.stringify(aviso[0].props.children)).toContain("não está na lista de serviços do governo");
});

test("numeroOuNada e resultadoDe", () => {
  expect(numeroOuNada("1.500,00")).toBe(1500);
  expect(numeroOuNada("150.50")).toBe(150.5);
  expect(numeroOuNada("abc")).toBeNull();
  expect(resultadoDe({ nfse_id: "a", status: "erro", rejection_reason: null })).toEqual({ tipo: "recusada", motivo: "A Receita não aceitou a nota. Confira os dados e tente de novo." });
});
