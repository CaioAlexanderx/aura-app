// E3 — o checkout conclui "pago" pelo pagamento da troca pendente, nao por
// billing_status === 'active' (a loja em dia ja e 'active' antes de pagar).
import { lerTrocaPendente, decidirPolling, jaEstavaPaga } from "@/utils/trocaPendente";

const pc = (extra: any = {}) => ({ plan: "negocio", cycle: "monthly", payment_id: "pay_1", expires_at: "2026-12-01T02:59:59.000Z", ...extra });
const troca = { plano: "negocio", paymentId: "pay_1" };

describe("lerTrocaPendente", () => {
  test("resposta do /subscribe com pending_change", () => {
    expect(lerTrocaPendente({ pending: true, pending_change: pc() }, { plano: "Essencial", ciclo: "monthly" })).toEqual({ plano: "negocio", ciclo: "monthly", paymentId: "pay_1", antes: { plano: "essencial", ciclo: "monthly" } });
  });
  test("backend anterior (sem o campo) ou resposta estranha: null", () => {
    expect(lerTrocaPendente({ plan: "negocio" })).toBeNull();
    expect(lerTrocaPendente(null)).toBeNull();
    expect(lerTrocaPendente({ pending_change: null })).toBeNull();
    expect(lerTrocaPendente({ pending_change: { plan: 3 } })).toBeNull();
  });
});

describe("decidirPolling", () => {
  const st = (extra: any = {}) => ({ billing_status: "active", plan: "negocio", billing_cycle: "monthly", pending_change: null, ...extra });
  const t = (extra: any = {}) => ({ plano: "negocio", ciclo: "monthly", paymentId: "pay_1", antes: { plano: "essencial", ciclo: "monthly" }, ...extra });

  test("loja em dia (active) com a pendencia viva: espera, NAO conclui", () => {
    expect(decidirPolling(st({ plan: "essencial", pending_change: pc() }), t())).toBe("esperar");
  });
  test("pendencia sumiu e plano E ciclo da troca gravados: concluido", () => {
    expect(decidirPolling(st(), t())).toBe("concluido");
  });
  test("pendencia sumiu, plano gravado mas ciclo ainda nao: espera (nao conclui pela metade)", () => {
    const anual = t({ ciclo: "annual", antes: { plano: "negocio", ciclo: "monthly" } });
    expect(decidirPolling(st({ billing_cycle: "monthly" }), anual)).toBe("esperar");
    expect(decidirPolling(st({ billing_cycle: "annual" }), anual)).toBe("concluido");
  });
  test("pendencia sumiu mas o status ainda nao ficou active (janela do webhook): espera", () => {
    expect(decidirPolling(st({ billing_status: "trial" }), t())).toBe("esperar");
  });
  test("pendencia sumiu, plano de antes e cobranca NAO paga: o Pix morreu", () => {
    expect(decidirPolling(st({ plan: "essencial" }), t(), { status: "OVERDUE" })).toBe("encerrada");
  });
  test("pendencia sumiu, plano de antes e SEM fatura (sumiu da lista ou /invoices deu erro): nao conclui nem encerra", () => {
    expect(decidirPolling(st({ plan: "essencial" }), t(), null)).toBe("esperar");
  });
  test("plano e ciclo gravados decidem antes de a cobranca parecer morta", () => {
    expect(decidirPolling(st(), t(), { status: "OVERDUE" })).toBe("concluido");
    expect(decidirPolling(st(), t(), null, true)).toBe("concluido");
    // gravado, status ainda nao active (janela do webhook): espera, nunca encerra
    expect(decidirPolling(st({ billing_status: "trial" }), t(), { status: "OVERDUE" })).toBe("esperar");
    expect(decidirPolling(st({ billing_status: "trial" }), t(), null, true)).toBe("esperar");
  });
  test("Pix apagado da lista (lista lida, cobranca ausente): encerrada, sem concluir; leitura que falhou: espera", () => {
    expect(decidirPolling(st({ plan: "essencial" }), t(), null, true)).toBe("encerrada");
    expect(decidirPolling(st({ plan: "essencial" }), t(), null, false)).toBe("esperar");
    // troca igual ao que a loja ja tinha: sem cobranca paga, o Pix apagado nao conclui
    expect(decidirPolling(st(), t({ antes: { plano: "negocio", ciclo: "monthly" } }), null, true)).toBe("encerrada");
    // a pendencia ainda viva nunca encerra
    expect(decidirPolling(st({ plan: "essencial", pending_change: pc() }), t(), null, true)).toBe("esperar");
  });
  test("outra pendencia no lugar e o Pix desta tela fora da lista: encerrada", () => {
    expect(decidirPolling(st({ plan: "essencial", pending_change: pc({ payment_id: "pay_2" }) }), t(), null, true)).toBe("encerrada");
  });
  test("fatura paga mas o plano ainda nao foi gravado: espera", () => {
    expect(decidirPolling(st({ plan: "essencial" }), t(), { status: "RECEIVED" })).toBe("esperar");
  });
  test("Pix substituido por outro (outra cobranca pendente): a tela que gerou o primeiro nao conclui", () => {
    expect(decidirPolling(st({ plan: "essencial", pending_change: pc({ payment_id: "pay_2" }) }), t())).not.toBe("concluido");
  });
  test("troca igual ao que a loja ja tinha: so a cobranca paga prova", () => {
    const igual = t({ antes: { plano: "negocio", ciclo: "monthly" } });
    expect(decidirPolling(st(), igual, null)).toBe("esperar");
    expect(decidirPolling(st(), igual, { status: "RECEIVED" })).toBe("concluido");
    expect(decidirPolling(st(), igual, { status: "OVERDUE" })).toBe("encerrada");
  });
  test("backend anterior (status sem pending_change): a regra de sempre", () => {
    expect(decidirPolling({ billing_status: "active", plan: "negocio" }, t())).toBe("concluido");
    expect(decidirPolling({ billing_status: "pending", plan: "negocio" }, t())).toBe("esperar");
  });
  test("sem troca pendente desta tela (mensalidade em aberto): billing_status", () => {
    expect(decidirPolling({ billing_status: "active", pending_change: null }, null)).toBe("concluido");
    expect(decidirPolling({ billing_status: "overdue", pending_change: null }, null)).toBe("esperar");
  });
  test("sem resposta: espera", () => {
    expect(decidirPolling(undefined, t())).toBe("esperar");
  });
});

describe("jaEstavaPaga", () => {
  test("so com already_paid e confirmed", () => {
    expect(jaEstavaPaga({ already_paid: true, confirmed: true, plan: "negocio" })).toBe(true);
    expect(jaEstavaPaga({ already_paid: true, confirmed: false, pending: true })).toBe(false);
    expect(jaEstavaPaga({ confirmed: true })).toBe(false);
    expect(jaEstavaPaga(null)).toBe(false);
  });
});
