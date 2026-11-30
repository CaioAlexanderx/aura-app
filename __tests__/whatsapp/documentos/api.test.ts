// ============================================================
// E6 — a API dos documentos e dos atendentes (contrato com o backend):
//   - comprovante, carnê e vale-troca passam por /send e contam 1 resposta do mês (o contador atualiza na hora);
//   - o limite (409 LIMITE_RESPOSTAS) trava o campo, como nos outros envios;
//   - GET /documentos 404 (backend antigo) é um erro que a tela trata como "sem as três ações";
//   - ?dono= e passar-para-mim com os caminhos do contrato.
// ============================================================
const mockRequest = jest.fn();
jest.mock("@/services/api", () => ({ request: (...a: any[]) => mockRequest(...a), ApiError: class extends Error {} }));

import { hubApi } from "@/services/hubApi";
import { useWaRespostasStore } from "@/stores/waRespostas";
import { normalizarDocumentos, diaMesBR, prazoPassou, motivoDoVale } from "@/components/screens/hub/documentos/useDocumentos";

const C = "loja-1";
const resp = (usadas: number) => ({ conta: true, mes: "2026-11-01", mes_nome: "novembro", usadas, limite: 1000, freio: 980, restantes: 980 - usadas, nivel: "normal", volta_em: "2026-12-01" });

beforeEach(() => {
  mockRequest.mockReset();
  while (useWaRespostasStore.getState().usos > 0) useWaRespostasStore.getState().desativar();
  useWaRespostasStore.getState().ativar(C);
});
afterEach(() => { while (useWaRespostasStore.getState().usos > 0) useWaRespostasStore.getState().desativar(); });

describe("envio dos documentos", () => {
  it.each([
    [{ type: "comprovante", sale_id: "s1" }],
    [{ type: "carne" }],
    [{ type: "vale_troca", sale_id: "s1" }],
  ])("%j vai por /send e atualiza o contador", async (body) => {
    mockRequest.mockResolvedValue({ ok: true, wamid: "w", respostas: resp(313) });
    await hubApi.send(C, "cv", body as any);
    expect(mockRequest).toHaveBeenCalledWith(`/companies/${C}/hub/conversations/cv/send`, { method: "POST", body, retry: 0, timeout: 30000 }); // envio nunca se repete sozinho
    expect(useWaRespostasStore.getState().dados?.usadas).toBe(313);
  });

  it("no limite (409), o campo trava na hora", async () => {
    mockRequest.mockRejectedValue({ status: 409, data: { code: "LIMITE_RESPOSTAS", respostas: { ...resp(980), nivel: "limite", restantes: 0 } } });
    await expect(hubApi.send(C, "cv", { type: "carne" })).rejects.toBeTruthy();
    expect(useWaRespostasStore.getState().dados?.nivel).toBe("limite");
  });
});

describe("rotas", () => {
  it("documentos, passar-para-mim e ?dono=", async () => {
    mockRequest.mockResolvedValue({});
    await hubApi.documentos(C, "cv");
    expect(mockRequest).toHaveBeenLastCalledWith(`/companies/${C}/hub/conversations/cv/documentos`, { retry: 0 });
    await hubApi.passarParaMim(C, "cv");
    expect(mockRequest).toHaveBeenLastCalledWith(`/companies/${C}/hub/conversations/cv/passar-para-mim`, { method: "POST", retry: 0 });
    await hubApi.conversations(C, { dono: "minhas" });
    expect(mockRequest).toHaveBeenLastCalledWith(`/companies/${C}/hub/conversations?dono=minhas`);
    await hubApi.conversations(C, { dono: "sem_ninguem", status: "precisa_humano" });
    expect(mockRequest.mock.calls.at(-1)![0]).toContain("dono=sem_ninguem");
  });
});

describe("normalizar e dizer o porquê", () => {
  it("só o contrato vale", () => {
    expect(normalizarDocumentos(null)).toBeNull();
    expect(normalizarDocumentos({ ok: true })).toBeNull();
    expect(normalizarDocumentos({ cliente: false })).toEqual({ cliente: false, vendas: [], carne: null });
    const dez = Array.from({ length: 14 }, (_, i) => ({ id: "s" + i, quando: "2026-11-01", total: 1, resumo: "x" }));
    expect(normalizarDocumentos({ cliente: true, vendas: dez })!.vendas).toHaveLength(10);
  });

  it("data só não anda de dia por causa do fuso; o prazo vale até o fim do dia", () => {
    expect(diaMesBR("2026-01-31")).toBe("31/01");
    const dia31 = new Date(2026, 0, 31, 22, 0, 0);
    expect(prazoPassou("2026-01-31", dia31)).toBe(false);
    expect(prazoPassou("2026-01-31", new Date(2026, 1, 1, 0, 1, 0))).toBe(true);
  });

  it("vale vencido, com frase do servidor e desligado", () => {
    const agora = new Date(2026, 10, 29);
    expect(motivoDoVale({ disponivel: false, ate: "2026-01-31" }, agora)).toBe("O prazo de troca acabou em 31/01");
    expect(motivoDoVale({ disponivel: false, motivo: "Compra feita antes do vale-troca." }, agora)).toBe("Compra feita antes do vale-troca.");
    expect(motivoDoVale({ disponivel: false, motivo: "desligado" }, agora)).toBe("O vale-troca está desligado nesta loja");
    expect(motivoDoVale({ disponivel: true, ate: "2027-01-31" }, agora)).toBeNull();
  });
});
