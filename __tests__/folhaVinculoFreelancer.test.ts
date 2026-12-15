// 14/12/2026 — vínculo CLT x freelancer na Folha: freelancer fica fora do
// cálculo CLT (INSS/IRRF/FGTS) e o card diz como ele recebe.
import { isClt, rotuloDoPagamentoFreelancer } from "@/components/screens/folha/types";

test("sem campo = CLT (cadastros antigos não mudam)", () => {
  expect(isClt({})).toBe(true);
  expect(isClt({ employment_type: "clt" })).toBe(true);
  expect(isClt({ employment_type: "freelancer" })).toBe(false);
});

test("rótulo de como o freelancer recebe", () => {
  expect(rotuloDoPagamentoFreelancer({ freelancer_pay_unit: "diaria", freelancer_rate: 150 })).toMatch(/^Diária de R\$ 150,00$/);
  expect(rotuloDoPagamentoFreelancer({ freelancer_pay_unit: "servico", freelancer_rate: null })).toBe("Por serviço");
  expect(rotuloDoPagamentoFreelancer({ freelancer_pay_unit: null, freelancer_rate: null })).toBe("Só comissão");
});
