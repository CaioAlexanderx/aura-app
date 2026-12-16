// 17/10/2026 (tq-15): pdvApi.createSale põe o Idempotency-Key só quando o
// Caixa manda a chave. Sem ela, a requisição é a de sempre (sem cabeçalho).
jest.mock("@/services/api", () => ({ request: jest.fn(() => Promise.resolve({})) }));

import { request } from "@/services/api";
import { pdvApi } from "@/services/pdvApi";

const req = request as unknown as jest.Mock;

beforeEach(() => req.mockClear());

test("com chave: cabeçalho Idempotency-Key, body intacto", async () => {
  await pdvApi.createSale("empresa-1", { items: [] }, { idempotencyKey: "5f0c1a2b-3c4d-4e5f-8a6b-7c8d9e0f1a2b" });
  const [path, opts] = req.mock.calls[0];
  expect(path).toBe("/companies/empresa-1/pdv/sale");
  expect(opts.method).toBe("POST");
  expect(opts.headers).toEqual({ "Idempotency-Key": "5f0c1a2b-3c4d-4e5f-8a6b-7c8d9e0f1a2b" });
  expect(opts.body).toEqual({ items: [] });
});

test("sem chave (Studio, Ótica, Financeiro): sem cabeçalho", async () => {
  await pdvApi.createSale("empresa-1", { items: [] });
  expect(req.mock.calls[0][1].headers).toBeUndefined();
  await pdvApi.createSale("empresa-1", { items: [] }, { idempotencyKey: null });
  expect(req.mock.calls[1][1].headers).toBeUndefined();
});

// 17/11/2026 (p-145): a venda espera mais que o padrão (30 s; 20 s desde 16/12/2026); as outras chamadas do Caixa não mudam.
test("a venda espera até 20 s pela resposta (16/12/2026: era 30 s)", async () => {
  await pdvApi.createSale("empresa-1", { items: [] });
  expect(req.mock.calls[0][1].timeout).toBe(20000);
});

test("só a venda: scan segue em 5 s e getSale no padrão", async () => {
  await pdvApi.scan("empresa-1", "789");
  expect(req.mock.calls[0][1].timeout).toBe(5000);
  await pdvApi.getSale("empresa-1", "venda-1");
  expect(req.mock.calls[1][1]).toBeUndefined();
  await pdvApi.createSaleComSinal("empresa-1", { items: [] });
  expect(req.mock.calls[2][1].timeout).toBeUndefined();
});
