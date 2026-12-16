// 16/12/2026 — venda travada em "Finalizando a venda…" sem internet: as
// peças do request() e da fila do PC que não podem esperar sem fim.
//   1. fetch que nunca responde: o prazo aborta e sai ApiError de timeout
//      (de rede: no PC a venda vai para a fila)
//   2. conexão que cai no meio da resposta (res.json() parado): também é
//      timeout, nunca "resposta vazia" tratada como venda feita
//   3. aparelho sem rede (navigator.onLine false): não repete nem espera
//   4. fila do PC sem a cópia da loja: avisa o motivo SEM_COPIA
//   5. banco local que não responde: SEM_COPIA depois do prazo, sem travar
import { request, ApiError, PRAZO_DO_CORPO_DO_GET_MS } from "@/services/api";

jest.mock("@/lib/desktop", () => ({ ...jest.requireActual("@/lib/desktop"), ehDesktop: () => true }));
let mockBanco: () => Promise<any> = async () => null;
jest.mock("@/lib/offline/respostasLocais", () => ({ bancoLocalPronto: () => mockBanco() }));
jest.mock("@/lib/offline/motor", () => ({ pedirSincronizacao: jest.fn() }));
jest.mock("@/lib/offline/vendaPelaFila", () => ({ vendaDoCaixaPelaFila: jest.fn() }));
import { finalizarPelaFila, PRAZO_DO_BANCO_MS } from "@/lib/offline/caixaPelaFila";

const originalFetch = global.fetch;
afterEach(() => {
  global.fetch = originalFetch;
  jest.useRealTimers();
  jest.restoreAllMocks();
});

function fetchQueRespeitaOAbort(resposta?: () => any) {
  return jest.fn((_url: string, init: any) => new Promise((resolve, reject) => {
    const abortar = () => { const e: any = new Error("aborted"); e.name = "AbortError"; reject(e); };
    if (resposta) {
      resolve({
        status: 201, ok: true,
        json: () => new Promise((_r, rej) => init.signal.addEventListener("abort", () => { const e: any = new Error("aborted"); e.name = "AbortError"; rej(e); })),
      });
      return;
    }
    init.signal.addEventListener("abort", abortar);
  }));
}

describe("request() da venda sem internet", () => {
  it("fetch que nunca responde: timeout de rede no prazo", async () => {
    jest.useFakeTimers();
    global.fetch = fetchQueRespeitaOAbort() as any;
    const p = request("/companies/x/pdv/sale", { method: "POST", body: {}, timeout: 20000, token: "t" }).catch((e) => e);
    await jest.advanceTimersByTimeAsync(20000);
    const err: any = await p;
    expect(err).toBeInstanceOf(ApiError);
    expect(err.isNetworkError).toBe(true);
    expect(err.code).toBe("timeout");
  });

  it("resposta que para no meio do corpo: timeout, não venda vazia", async () => {
    jest.useFakeTimers();
    global.fetch = fetchQueRespeitaOAbort(() => true) as any;
    const p = request("/companies/x/pdv/sale", { method: "POST", body: {}, timeout: 20000, token: "t" }).then(() => "resolveu", (e) => e);
    await jest.advanceTimersByTimeAsync(20000);
    const err: any = await p;
    expect(err).toBeInstanceOf(ApiError);
    expect(err.code).toBe("timeout");
  });

  // Revisão do PR: o prazo único (cabeçalho + corpo) cortava o GET de corpo
  // grande em internet lenta — o catálogo inteiro (/products?limit=20000)
  // usa o prazo padrão de 10 s, que antes só contava até o servidor responder.
  function fetchComCorpoLento(msDoCorpo: number) {
    return jest.fn((_url: string, init: any) => Promise.resolve({
      status: 200, ok: true,
      json: () => new Promise((res, rej) => {
        const t = setTimeout(() => res({ products: [1, 2, 3] }), msDoCorpo);
        init.signal.addEventListener("abort", () => { clearTimeout(t); const e: any = new Error("aborted"); e.name = "AbortError"; rej(e); });
      }),
    }));
  }

  it("GET de corpo grande em internet lenta: baixar além do prazo não é timeout", async () => {
    jest.useFakeTimers();
    global.fetch = fetchComCorpoLento(25000) as any;
    const p = request("/companies/x/products?limit=20000", { token: "t" }).then((d) => d, (e) => e);
    await jest.advanceTimersByTimeAsync(25000);
    expect(await p).toEqual({ products: [1, 2, 3] });
  });

  it("GET cujo corpo para de vez: timeout no prazo do corpo, não espera sem fim", async () => {
    jest.useFakeTimers();
    global.fetch = fetchQueRespeitaOAbort(() => true) as any;
    const p = request("/companies/x/products?limit=20000", { token: "t" }).then(() => "resolveu", (e) => e);
    await jest.advanceTimersByTimeAsync(PRAZO_DO_CORPO_DO_GET_MS - 1);
    let saiu = false; p.then(() => { saiu = true; });
    await Promise.resolve();
    expect(saiu).toBe(false);
    await jest.advanceTimersByTimeAsync(1);
    const err: any = await p;
    expect(err).toBeInstanceOf(ApiError);
    expect(err.code).toBe("timeout");
  });

  it("ação (POST) com corpo lento segue no prazo único: a venda não espera além dele", async () => {
    jest.useFakeTimers();
    global.fetch = fetchComCorpoLento(25000) as any;
    const p = request("/companies/x/pdv/sale", { method: "POST", body: {}, timeout: 20000, token: "t" }).then(() => "resolveu", (e) => e);
    await jest.advanceTimersByTimeAsync(20000);
    const err: any = await p;
    expect(err).toBeInstanceOf(ApiError);
    expect(err.code).toBe("timeout");
  });

  it("aparelho sem rede: uma tentativa só, sem esperar", async () => {
    jest.spyOn(window.navigator, "onLine", "get").mockReturnValue(false);
    const fetchMock = jest.fn().mockRejectedValue(new TypeError("Failed to fetch"));
    global.fetch = fetchMock as any;
    const err: any = await request("/companies/x/pdv/sale", { method: "POST", body: {}, token: "t" }).catch((e) => e);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(err).toBeInstanceOf(ApiError);
    expect(err.code).toBe("network");
  });
});

describe("fila do PC sem a cópia da loja", () => {
  const OPTS = { chave: "0193a1b2-0000-7000-8000-000000000001", companyId: "empresa-1", totalDaTela: 10 };

  it("cópia não pronta: null com o motivo SEM_COPIA", async () => {
    mockBanco = async () => null;
    const aoRecusar = jest.fn();
    expect(await finalizarPelaFila({}, { ...OPTS, aoRecusar })).toBeNull();
    expect(aoRecusar).toHaveBeenCalledWith("SEM_COPIA", expect.any(String));
  });

  it("banco local que não responde: SEM_COPIA no prazo", async () => {
    jest.useFakeTimers();
    mockBanco = () => new Promise(() => undefined);
    const aoRecusar = jest.fn();
    const p = finalizarPelaFila({}, { ...OPTS, aoRecusar });
    await jest.advanceTimersByTimeAsync(PRAZO_DO_BANCO_MS);
    expect(await p).toBeNull();
    expect(aoRecusar).toHaveBeenCalledWith("SEM_COPIA", expect.any(String));
  });
});
