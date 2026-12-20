// Números do MEI por ano (reforma 2027, F1-1, 19/12/2026)
//
// O limite e o boleto do MEI vêm do servidor (GET /obligations/mei). Sem
// resposta (backend antigo, erro): R$ 81.000 e o boleto de 2026 do serviço,
// R$ 86,05 (INSS 81,05 = 5% de R$ 1.621, Decreto 12.797/2025). INSS do ano ainda sem valor (2027): "a confirmar", nunca um
// número inventado; o boleto ganha a linha "CBS + IBS".

import React from "react";
import renderer, { act } from "react-test-renderer";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

var mockResposta: any = null;
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("@/stores/auth", () => ({
  useAuthStore: function (selector: any) {
    var state = { company: { id: "empresa-1", tax_regime: "mei" }, token: "t", isDemo: false };
    return typeof selector === "function" ? selector(state) : state;
  },
}));
jest.mock("@/services/api", () => ({
  request: jest.fn(async () => {
    if (mockResposta instanceof Error) throw mockResposta;
    return mockResposta;
  }),
}));

import { meiDoServidor, MEI_PADRAO, dasParaConta, partesDoBoleto, textoMonitorMei } from "@/utils/meiNumeros";
import { linhasDoDasMei } from "@/components/screens/contabilidade/StepAutoData";
import { getMEIObligations, autoFeaturesDoRegime } from "@/components/screens/contabilidade/types";
import { TabRetirada } from "@/components/screens/financeiro/TabRetirada";
import { DasPreviewCard } from "@/components/screens/contabilidade/DasPreviewCard";

function resposta(ano: number, over: any = {}) {
  var r2027 = ano >= 2027;
  return {
    company_id: "empresa-1", e_mei: true, ano: ano, hoje: ano + "-01-10",
    numeros: { ano: ano, limite: r2027 ? 110000 : 81000, inss: r2027 ? null : 81.05, cbs_ibs: r2027 ? 1 : 0 },
    atividade: "comercio", atividade_origem: "cnae",
    boleto: r2027
      ? { ano: ano, atividade: "comercio", inss: null, icms: 1, iss: 0, cbs_ibs: 1, parte_conhecida: 2, total: null, boleto_confirmado: false }
      : { ano: ano, atividade: "comercio", inss: 81.05, icms: 1, iss: 0, cbs_ibs: 0, parte_conhecida: 1, total: 82.05, boleto_confirmado: true },
    limite: { valor: r2027 ? 110000 : 81000, anual: r2027 ? 110000 : 81000, proporcional: false, meses_de_atividade: 12, alertas_pct: [60, 80, 100] },
    faturamento_do_ano: 66000,
    situacao: { used_pct: r2027 ? 60 : 81.5, faixa: "dentro_do_limite", mensagem: r2027 ? "Você já usou 60% do limite do MEI deste ano." : null },
    ...over,
  };
}

describe("meiDoServidor", () => {
  test("sem resposta (backend antigo): o comportamento de antes", () => {
    expect(meiDoServidor(undefined)).toBe(MEI_PADRAO);
    expect(meiDoServidor({ regime: "mei" })).toBe(MEI_PADRAO);
    expect(MEI_PADRAO).toMatchObject({ limite: 81000, inss: 81.05, boletoTotal: 86.05, boletoConfirmado: true });
    expect(dasParaConta(MEI_PADRAO)).toBe(86.05);
    expect(partesDoBoleto(MEI_PADRAO)).toBe("INSS + ISS/ICMS");
  });

  test("2026 pelo servidor: boleto do comércio e limite de R$ 81 mil", () => {
    var m = meiDoServidor(resposta(2026));
    expect(m).toMatchObject({ doServidor: true, ano: 2026, limite: 81000, boletoTotal: 82.05, boletoConfirmado: true, atividade: "comercio" });
    expect(partesDoBoleto(m)).toBe("INSS + ICMS");
  });

  test("2027: INSS null, sem total; nas contas só a parte conhecida", () => {
    var m = meiDoServidor(resposta(2027));
    expect(m).toMatchObject({ limite: 110000, inss: null, boletoTotal: null, boletoConfirmado: false, parteConhecida: 2, cbsIbs: 1 });
    expect(dasParaConta(m)).toBe(2);
    expect(partesDoBoleto(m, { comInss: false })).toBe("ICMS + CBS + IBS");
    expect(textoMonitorMei(m)).toBe("Acompanha as vendas do ano e compara com o limite de 2027 (R$ 110 mil).");
  });
});

describe("boleto no passo da Contabilidade (StepAutoData)", () => {
  test("backend antigo: as quatro linhas de antes", () => {
    var r = linhasDoDasMei({ das: { inss: 81.05, icms: 0, iss: 5, total: 86.05 } });
    expect(r.lines.map(function (l) { return l.label; })).toEqual(["INSS", "ICMS", "ISS", "Total DAS-MEI"]);
    expect(r.lines[3].value).toBe("R$ 86,05");
    expect(r.note).toBeUndefined();
  });

  test("2027: INSS e total a confirmar, linha de CBS + IBS e aviso gentil", () => {
    var r = linhasDoDasMei({ das: { ano: 2027, inss: null, icms: 0, iss: 5, cbs_ibs: 1, total: null, boleto_confirmado: false } });
    expect(r.lines).toEqual([
      { label: "INSS", value: "a confirmar" },
      { label: "ICMS", value: "R$ 0,00" },
      { label: "ISS", value: "R$ 5,00" },
      { label: "CBS + IBS", value: "R$ 1,00" },
      { label: "Total DAS-MEI", value: "a confirmar" },
    ]);
    expect(r.note).toBe("O INSS de 2027 depende do novo salário mínimo. Confira o valor no portal do MEI antes de pagar.");
  });

  test("ano com o INSS conhecido e CBS + IBS: total cheio", () => {
    var r = linhasDoDasMei({ das: { inss: 80, icms: 1, iss: 0, cbs_ibs: 1, total: 82, boleto_confirmado: true } });
    expect(r.lines.map(function (l) { return l.value; })).toEqual(["R$ 80,00", "R$ 1,00", "R$ 0,00", "R$ 1,00", "R$ 82,00"]);
  });
});

describe("Contabilidade (reserva do calendário e monitor)", () => {
  test("DAS do calendário: 86,05 sem servidor; sem valor quando o INSS não saiu", () => {
    expect(getMEIObligations()[0].estimated_amount).toBe(86.05);
    expect(getMEIObligations(meiDoServidor(resposta(2027)))[0].estimated_amount).toBeNull();
    expect(getMEIObligations(meiDoServidor(resposta(2026)))[0].estimated_amount).toBe(82.05);
  });

  test("monitor do MEI com o limite do ano; Simples sem mudança", () => {
    expect(autoFeaturesDoRegime("mei", meiDoServidor(resposta(2027)))[0].desc).toBe("Acompanha as vendas do ano e compara com o limite de 2027 (R$ 110 mil).");
    expect(autoFeaturesDoRegime("mei")[0].desc).toBe("Acompanha seu faturamento vs limite de R$ 81 mil/ano e alerta se ultrapassar 80%.");
    expect(autoFeaturesDoRegime("simples")[2].name).toBe("Monitor Fator R");
  });
});

function flattenText(node: any): string {
  if (node == null || node === false) return "";
  if (typeof node === "string") return node;
  if (typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(flattenText).join("");
  return flattenText(node.children);
}

async function montarTexto(el: React.ReactElement) {
  var qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  var tree: any;
  await act(async function () {
    tree = renderer.create(<QueryClientProvider client={qc}>{el}</QueryClientProvider>);
  });
  await act(async function () { await new Promise(function (r) { setTimeout(r, 0); }); });
  return flattenText(tree.toJSON());
}

describe("cartão do DAS na Contabilidade (DasPreviewCard)", () => {
  var limite = { annual_revenue: 66000, annual_limit: 110000, used_pct: 60, remaining: 44000, alert_level: "info", alert_message: null };

  test("2027 sem INSS: 'a confirmar', nunca R$ 0,00", async () => {
    mockResposta = { regime: "mei", das: { ano: 2027, inss: null, total: null, boleto_confirmado: false, cbs_ibs: 1 }, limit_check: limite };
    var t = await montarTexto(<DasPreviewCard />);
    expect(t).toContain("a confirmar");
    expect(t).toContain("O INSS de 2027 depende do novo salário mínimo.");
    expect(t).not.toContain("R$ 0,00");
  });

  test("backend antigo: o total como antes", async () => {
    mockResposta = { regime: "mei", das: { inss: 81.05, icms: 0, iss: 5, total: 86.05 }, limit_check: limite };
    var t = await montarTexto(<DasPreviewCard />);
    expect(t).toContain("R$ 86,05");
    expect(t).not.toContain("a confirmar");
  });
});

async function montarRetirada() {
  var qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  var tree: any;
  var tx = [{ id: "t1", type: "income", status: "confirmed", amount: 5000 } as any];
  await act(async function () {
    tree = renderer.create(<QueryClientProvider client={qc}><TabRetirada transactions={tx} /></QueryClientProvider>);
  });
  await act(async function () { await new Promise(function (r) { setTimeout(r, 0); }); });
  return flattenText(tree.toJSON());
}

describe("Quanto posso retirar (TabRetirada)", () => {
  test("servidor fora: os números de antes", async () => {
    mockResposta = new Error("404");
    var t = await montarRetirada();
    expect(t).toContain("DAS fixo de R$ 86,05 por mês.");
    expect(t).not.toContain("75,90");
    expect(t).toContain("R$ 81.000,00/ano");
  });

  test("2027: limite de R$ 110 mil e o INSS a confirmar, sem valor inventado", async () => {
    mockResposta = resposta(2027);
    var t = await montarRetirada();
    expect(t).toContain("DAS de 2027: o INSS sai com o novo salário mínimo.");
    expect(t).toContain("(-) DAS sem o INSS (a confirmar)");
    expect(t).toContain("Limite de 2027: R$ 110.000,00/ano");
    expect(t).toContain("Vendas de 2027 até hoje: R$ 66.000,00 (60% do limite)");
    expect(t).not.toContain("75,90");
  });
});

describe("atividade não confirmada (CNAE de indústria, 45, 49, 56 ou sem CNAE)", () => {
  var AVISO = "O valor de ICMS ou ISS depende da atividade da loja. Confira no portal do MEI antes de pagar.";

  test("resumo do servidor leva o sinal; backend antigo sem o campo conta como confirmada", () => {
    expect(meiDoServidor(resposta(2026, { atividade_confirmada: false })).atividadeConfirmada).toBe(false);
    expect(meiDoServidor(resposta(2026)).atividadeConfirmada).toBe(true);
    expect(MEI_PADRAO.atividadeConfirmada).toBe(true);
  });

  test("passo do DAS: aviso da atividade; com o INSS também sem valor, uma frase só", () => {
    var r = linhasDoDasMei({ das: { inss: 81.05, icms: 0, iss: 5, total: 86.05, boleto_confirmado: true, atividade_confirmada: false } });
    expect(r.lines[3].value).toBe("R$ 86,05");
    expect(r.note).toBe(AVISO);
    var r27 = linhasDoDasMei({ das: { ano: 2027, inss: null, icms: 0, iss: 5, cbs_ibs: 1, total: null, boleto_confirmado: false, atividade_confirmada: false } });
    expect(r27.note).toBe("O INSS de 2027 depende do novo salário mínimo, e o ICMS ou ISS, da atividade da loja. Confira o valor no portal do MEI antes de pagar.");
  });

  test("cartão do DAS mostra o aviso", async () => {
    mockResposta = { regime: "mei", das: { inss: 81.05, icms: 0, iss: 5, total: 86.05, boleto_confirmado: true, atividade_confirmada: false }, limit_check: { annual_revenue: 1000, annual_limit: 81000, used_pct: 1, remaining: 80000, alert_level: null, alert_message: null } };
    var t = await montarTexto(<DasPreviewCard />);
    expect(t).toContain("R$ 86,05");
    expect(t).toContain(AVISO);
  });

  test("Quanto posso retirar mostra o aviso", async () => {
    mockResposta = resposta(2026, { atividade_confirmada: false });
    var t = await montarRetirada();
    expect(t).toContain(AVISO);
    mockResposta = resposta(2026);
    expect(await montarRetirada()).not.toContain(AVISO);
  });
});

describe("ano do boleto pela competência (Célia, D1)", () => {
  test("jan/2028: limite de 2028, boleto da competência dez/2027 sem INSS — o texto fala de 2027", async () => {
    mockResposta = resposta(2028, {
      numeros: { ano: 2028, limite: 140000, inss: null, cbs_ibs: 1 },
      limite: { valor: 140000, anual: 140000, proporcional: false, meses_de_atividade: 12, alertas_pct: [60, 80, 100] },
      competencia: { ano: 2027, mes: 12, vencimento: "2028-01-20" },
      boleto: { ano: 2027, atividade: "comercio", inss: null, icms: 1, iss: 0, cbs_ibs: 1, parte_conhecida: 2, total: null, boleto_confirmado: false },
    });
    expect(meiDoServidor(mockResposta).boletoAno).toBe(2027);
    var t = await montarRetirada();
    expect(t).toContain("DAS de 2027: o INSS sai com o novo salário mínimo.");
    expect(t).toContain("Limite de 2028: R$ 140.000,00/ano");
  });
});

describe("percentual do limite truncado, como no servidor (revisão M3)", () => {
  test("99,9% aparece como 99%, nunca 100%", async () => {
    mockResposta = resposta(2027, { situacao: { used_pct: 99.9, faixa: "dentro_do_limite", mensagem: null } });
    var t = await montarRetirada();
    expect(t).toContain("(99% do limite)");
  });
});

describe("MEI aberto no ano: a estimativa de 12 meses compara com o limite cheio", () => {
  async function comLimite(valor: number, anual: number) {
    mockResposta = resposta(2027, {
      limite: { valor: valor, anual: anual, proporcional: valor !== anual, meses_de_atividade: 3, alertas_pct: [60, 80, 100] },
    });
    return montarRetirada();
  }

  test("aberto em out/2027 (limite de R$ 27.500), R$ 5.000 no mês: dentro do limite", async () => {
    var t = await comLimite(27500, 110000);
    expect(t).toContain("Limite de 2027: R$ 27.500,00/ano");
    expect(t).toContain("Receita anual estimada: R$ 60.000,00 (dentro do limite)");
  });

  test("12 meses acima do limite cheio: avisa", async () => {
    var t = await comLimite(15000, 50000);
    expect(t).toContain("(ACIMA DO LIMITE!)");
  });
});
