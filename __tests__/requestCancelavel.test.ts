// 18/12/2026 (Perfumaria, fase 5): request() com `signal` de quem chamou.
//   1. cancelar no meio: sai AbortError (não é timeout nem ApiError de rede)
//      e não há nova tentativa
//   2. signal já cancelado: nem chama o fetch
//   3. sem signal: segue como antes
import { request, ApiError } from "@/services/api";

const originalFetch = global.fetch;
afterEach(() => { global.fetch = originalFetch; });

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
});
