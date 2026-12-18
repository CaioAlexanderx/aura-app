// 18/12/2026 (Perfumaria, fase 5): request() com `signal` de quem chamou.
//   1. cancelar no meio: sai AbortError (não é timeout nem ApiError de rede)
//      e não há nova tentativa
//   2. signal já cancelado: nem chama o fetch
//   3. sem signal: segue como antes
//   4. cancelar não anota falha de conexão (não é rede nem timeout)
const mockAnotar = jest.fn();
jest.mock("@/services/falhasDeConexao", () => ({
  ...jest.requireActual("@/services/falhasDeConexao"),
  anotarFalhaDeConexao: (...a: any[]) => mockAnotar(...a),
}));
import { request, ApiError } from "@/services/api";

const originalFetch = global.fetch;
afterEach(() => { global.fetch = originalFetch; mockAnotar.mockReset(); });

function fetchQueRespeitaOAbort() {
  return jest.fn((_url: string, init: any) => new Promise((_resolve, reject) => {
    init.signal.addEventListener("abort", () => { const e: any = new Error("aborted"); e.name = "AbortError"; reject(e); });
  }));
}

describe("request() cancelável", () => {
  it("cancelar no meio: AbortError, sem nova tentativa", async () => {
    const f = fetchQueRespeitaOAbort();
    global.fetch = f as any;
    const ctl = new AbortController();
    const p = request("/x", { token: "t", retry: 2, signal: ctl.signal }).catch((e) => e);
    await Promise.resolve();
    ctl.abort();
    const err: any = await p;
    expect(err).not.toBeInstanceOf(ApiError);
    expect(err.name).toBe("AbortError");
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("signal já cancelado: nem chama o fetch", async () => {
    const f = jest.fn();
    global.fetch = f as any;
    const ctl = new AbortController();
    ctl.abort();
    const err: any = await request("/x", { token: "t", signal: ctl.signal }).catch((e) => e);
    expect(err.name).toBe("AbortError");
    expect(f).not.toHaveBeenCalled();
  });

  it("sem signal: responde como sempre", async () => {
    global.fetch = jest.fn(async () => ({ status: 200, ok: true, json: async () => ({ ok: 1 }) })) as any;
    await expect(request("/x", { token: "t" })).resolves.toEqual({ ok: 1 });
  });

  it("cancelar não anota falha de conexão", async () => {
    global.fetch = fetchQueRespeitaOAbort() as any;
    const ctl = new AbortController();
    const p = request("/x", { token: "t", retry: 2, signal: ctl.signal }).catch((e) => e);
    await Promise.resolve();
    ctl.abort();
    await p;
    const ctl2 = new AbortController();
    ctl2.abort();
    await request("/x", { token: "t", signal: ctl2.signal }).catch((e) => e);
    expect(mockAnotar).not.toHaveBeenCalled();
  });

  it("o timeout continua anotando (controle: o mock pega a chamada)", async () => {
    jest.useFakeTimers();
    try {
      global.fetch = fetchQueRespeitaOAbort() as any;
      const p = request("/x", { token: "t", retry: 0, timeout: 1000 }).catch((e) => e);
      await jest.advanceTimersByTimeAsync(1000);
      const err: any = await p;
      expect(err.code).toBe("timeout");
      expect(mockAnotar).toHaveBeenCalledWith(expect.objectContaining({ code: "timeout" }));
    } finally {
      jest.useRealTimers();
    }
  });
});
