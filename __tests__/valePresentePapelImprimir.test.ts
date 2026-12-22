// 22/12/2026 — textos da validade e o que aparece quando o papel não sai.
jest.mock("@/components/Toast", () => ({ toast: { error: jest.fn(), info: jest.fn(), success: jest.fn() } }));
jest.mock("@/services/printWindow", () => ({ openPrintWindow: jest.fn() }));
jest.mock("@/services/api", () => ({ BASE_URL: "http://api.test", request: jest.fn() }));
import { imprimirPapelDoVale } from "@/services/imprimirVale";
import { openPrintWindow } from "@/services/printWindow";
import { textoDaValidade } from "@/utils/valePresentePapel";

const abre = openPrintWindow as unknown as jest.Mock;
let saiu: any;
beforeEach(() => { saiu = null; abre.mockImplementation(async (f: any) => { saiu = await f(); return saiu.ok ? "ok" : "error"; }); });

test("validade no singular e no plural", () => {
  expect(textoDaValidade(1)).toBe("O vale-presente pode ser usado por 1 mês depois da venda. Salva sozinho.");
  expect(textoDaValidade(12)).toBe("O vale-presente pode ser usado por 12 meses depois da venda. Salva sozinho.");
});

test.each([
  ["servidor falhou", () => Promise.resolve({ ok: false, status: 500 }), "Não deu para imprimir o vale-presente. A venda está salva. Tente de novo."],
  ["sem internet", () => Promise.reject(new Error("rede")), "Não deu para imprimir o vale-presente. A venda está salva. Tente de novo."],
  ["venda sem vale", () => Promise.resolve({ ok: false, status: 404 }), "Esta venda não tem vale-presente."],
])("%s: diz o que houve", async (_n, resposta, texto) => {
  (global as any).fetch = jest.fn(resposta as any);
  await imprimirPapelDoVale("loja-1", "v1", "t");
  expect(saiu).toEqual({ ok: false, error: texto });
});
