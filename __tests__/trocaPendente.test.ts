// E3 — o checkout conclui "pago" pelo pagamento da troca pendente, nao por
// billing_status === 'active' (a loja em dia ja e 'active' antes de pagar).
import { lerTrocaPendente, decidirPolling } from "@/utils/trocaPendente";

const pc = (extra: any = {}) => ({ plan: "negocio", cycle: "monthly", payment_id: "pay_1", expires_at: "2026-12-01T02:59:59.000Z", ...extra });
const troca = { plano: "negocio", paymentId: "pay_1" };

describe("lerTrocaPendente", () => {
  test("resposta do /subscribe com pending_change", () => {
    expect(lerTrocaPendente({ pending: true, pending_change: pc() })).toEqual({ plano: "negocio", paymentId: "pay_1" });
  });
  test("backend anterior (sem o campo) ou resposta estranha: null", () => {
    expect(lerTrocaPendente({ plan: "negocio" })).toBeNull();
    expect(lerTrocaPendente(null)).toBeNull();
    expect(lerTrocaPendente({ pending_change: null })).toBeNull();
    expect(lerTrocaPendente({ pending_change: { plan: 3 } })).toBeNull();
  });
});

describe("decidirPolling", () => {
  test("loja em dia (active) com a pendencia viva: espera, NAO conclui", () => {
    expect(decidirPolling({ billing_status: "active", plan: "essencial", pending_change: pc() }, troca)).toBe("esperar");
  });
  test("pendencia sumiu e o plano virou o novo: concluido", () => {
    expect(decidirPolling({ billing_status: "active", plan: "negocio", pending_change: null }, troca)).toBe("concluido");
  });
  test("pendencia sumiu mas o status ainda nao ficou active (janela do webhook): espera", () => {
    expect(decidirPolling({ billing_status: "trial", plan: "negocio", pending_change: null }, troca)).toBe("esperar");
  });
  test("pendencia sumiu e o plano e o de antes: o Pix morreu", () => {
    expect(decidirPolling({ billing_status: "active", plan: "essencial", pending_change: null }, troca)).toBe("encerrada");
  });
  test("Pix substituido por outro (outra cobranca pendente): a tela que gerou o primeiro encerra", () => {
    expect(decidirPolling({ billing_status: "active", plan: "essencial", pending_change: pc({ payment_id: "pay_2" }) }, troca)).toBe("encerrada");
  });
  test("mesmo plano e ciclo trocado: a cobranca paga decide (plano igual nao basta)", () => {
    const t = { plano: "negocio", paymentId: "pay_1" };
    const st = { billing_status: "active", plan: "negocio", pending_change: null };
    expect(decidirPolling(st, t, { status: "RECEIVED" })).toBe("concluido");
    expect(decidirPolling(st, t, { status: "OVERDUE" })).toBe("encerrada");
  });
  test("backend anterior (status sem pending_change): a regra de sempre", () => {
    expect(decidirPolling({ billing_status: "active", plan: "negocio" }, troca)).toBe("concluido");
    expect(decidirPolling({ billing_status: "pending", plan: "negocio" }, troca)).toBe("esperar");
  });
  test("sem troca pendente desta tela (mensalidade em aberto): billing_status", () => {
    expect(decidirPolling({ billing_status: "active", pending_change: null }, null)).toBe("concluido");
    expect(decidirPolling({ billing_status: "overdue", pending_change: null }, null)).toBe("esperar");
  });
  test("sem resposta: espera", () => {
    expect(decidirPolling(undefined, troca)).toBe("esperar");
  });
});
