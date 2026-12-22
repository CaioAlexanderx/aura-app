// Lista de Vendas e regras puras do vale-presente depois da venda (22/12/2026).
import React from "react";
import renderer, { act } from "react-test-renderer";
import { ListaDeVendas } from "@/components/screens/vendas/ListaDeVendas";
import { linhasDaAbaVendas, totaisDaPlanilha, observacaoDaVenda, rotuloDoPagamento } from "@/utils/planilhaDeVendas";
import { mensagemCancelamento } from "@/utils/devolucaoOuTroca";
import { mensagemDoVale, linkDoWhatsAppDoVale, parteQueVoltaParaOVale, valeJaUsado, vendaSoDeVale } from "@/utils/valePresentePapel";

const base = { discount_amount: 0, payment_method: "pix", status: "completed", created_at: "2026-12-22T15:00:00Z", customer: null, seller: { id: null, name: null }, transaction_id: null };
const comum: any = { ...base, id: "v1", sale_number: 1, type: "sale", total_amount: 80, items_count: 2 };
const vale: any = { ...base, id: "v2", sale_number: 2, type: "vale_presente", total_amount: 0, items_count: 0, vale_presente_vendido: 100 };
const mista: any = { ...base, id: "v3", sale_number: 3, type: "sale", total_amount: 50, items_count: 1, vale_presente_vendido: 100 };
const VALE: any = { codigo: "VP-7K4M-92QX", valor_inicial: 100, saldo: 100, valido_ate: "2027-12-22", para_quem: null, vencido: false };

// O lucro como o servidor manda para a venda só de vale: a situação já veio
// como "troca" e escondeu o valor do vale na lista.
const comoServidor = (situacao: string, extra: any = {}): any => ({ ...vale, ...extra, lucro: { situacao, faturamento: 0, custo: null, lucro: null, margem_pct: null, receita_com_custo: 0, receita_sem_custo: 0, itens_sem_custo: 0 } });

function texto(n: any): string {
  if (n == null || n === false) return "";
  if (typeof n === "string") return n;
  if (Array.isArray(n)) return n.map(texto).join(" ");
  return texto(n.children);
}
function lista(vendas: any[], celular: boolean, comLucro = false) {
  let t!: renderer.ReactTestRenderer;
  act(() => { t = renderer.create(<ListaDeVendas vendas={vendas} comLucro={comLucro} comLoja={false} celular={celular} onAbrir={jest.fn()} onExcluir={jest.fn()} />); });
  return texto(t.toJSON());
}

describe.each([["computador", false], ["celular", true]])("lista no %s", (_n, celular) => {
  it.each([false, true])("venda só de vale mostra o valor do vale, nunca zero (lucro: %s)", (comLucro) => {
    const t = lista([vale], celular as boolean, comLucro);
    expect(t).toContain("100,00");
    expect(t).toMatch(/Vale-presente/);
    expect(t).not.toContain("R$ 0,00");
  });
  it.each(["troca", "vale_presente"])("situação do lucro %s: a venda só de vale não vira troca", (situacao) => {
    [false, true].forEach((comLucro) => {
      const t = lista([comoServidor(situacao)], celular as boolean, comLucro);
      expect(t).toContain("R$ 100,00");
      expect(t).not.toMatch(/troca|líquido|R\$ 0,00/i);
    });
  });
  it("coluna Faturamento: vale vendido não entra nela; o valor vai na linha da venda", () => {
    [false, true].forEach((comLucro) => {
      const t = lista([comoServidor("vale_presente")], celular as boolean, comLucro);
      if (celular) expect(t).not.toContain("—");
      else {
        expect(t).toContain("PIX · Vale-presente vendido R$ 100,00");
        expect(t.match(/R\$/g)).toHaveLength(1);
        expect(t).toContain("—");
      }
    });
  });
  it("venda de vale cancelada continua cancelada", () => {
    const t = lista([comoServidor("cancelada", { status: "cancelled" })], celular as boolean, true);
    expect(t).toContain("Cancelada");
    expect(t).toContain("R$ 100,00");
  });
  it("produtos e vale: total dos produtos com o vale à parte", () => {
    const t = lista([mista], celular as boolean);
    expect(t).toContain("50,00");
    expect(t).toMatch(/Vale-presente vendido R\$\s*100,00/);
  });
  it("venda comum não fala de vale", () => {
    expect(lista([comum], celular as boolean)).not.toMatch(/vale/i);
  });
});

it("planilha: o vale vendido fica fora dos totais e diz o que é", () => {
  const t = totaisDaPlanilha([comum, vale, mista]);
  expect(t.vendas).toBe(2);
  expect(t.faturamento).toBe(130);
  ["troca", "vale_presente"].forEach((situacao) => {
    expect(totaisDaPlanilha([comum, comoServidor(situacao)]).vendas).toBe(1);
    expect(observacaoDaVenda(comoServidor(situacao), true)).toBe("Vale-presente vendido: R$ 100,00");
    const [cab, linha] = linhasDaAbaVendas([comoServidor(situacao)], { consolidado: false, podeVerCusto: true } as any);
    expect(linha[cab.findIndex((c) => c.v === "Faturamento")].v).toBe(0);
  });
  expect(observacaoDaVenda(vale, false)).toContain("Vale-presente vendido");
  expect(rotuloDoPagamento("vale_presente")).toBe("Vale-presente");
});

it("cancelar: a compra paga com vale diz o que voltou; sem vale, o texto de sempre", () => {
  expect(mensagemCancelamento({ type: "vale_presente" })).toBe("Venda cancelada.");
  const de = { type: "sale", items_returned: 1, refunded_amount: 20 };
  expect(mensagemCancelamento(de)).toBe("Venda cancelada. 1 item(s) devolvido(s) ao estoque e R$ 20,00 removido(s) da receita.");
  expect(mensagemCancelamento({ ...de, vale_presente: { saldo_devolvido: 30 } })).toContain("R$ 30,00 de volta no vale-presente.");
});

describe("quanto volta para o vale", () => {
  const v = { valor: 60, codigo: "VP-A" };
  it("vale primeiro, no máximo o que ele pagou", () => {
    expect(parteQueVoltaParaOVale(100, [{ devolvido: 100, vale: v }])).toEqual({ total: 60, codigos: ["VP-A"] });
    expect(parteQueVoltaParaOVale(40, [{ devolvido: 100, vale: v }]).total).toBe(40);
  });
  it("só conta o que volta daquela compra", () => {
    expect(parteQueVoltaParaOVale(100, [{ devolvido: 30, vale: v }, { devolvido: 70 }]).total).toBe(30);
  });
  it("compra sem vale: nada volta para vale", () => {
    expect(parteQueVoltaParaOVale(100, [{ devolvido: 100 }])).toEqual({ total: 0, codigos: [] });
  });
});

it("WhatsApp: mensagem com valor, código e validade, sem telefone", () => {
  expect(mensagemDoVale({ ...VALE, para_quem: "Ana" }, "Loja Teste")).toMatch(/^Oi, Ana! Você ganhou um vale-presente de R\$\s100,00 da Loja Teste\. Código VP-7K4M-92QX, válido até 22\/12\/2027\.$/);
  expect(linkDoWhatsAppDoVale(VALE, "Loja Teste")).toMatch(/^https:\/\/wa\.me\/\?text=Oi/);
});

it("estorno e venda só de vale", () => {
  expect(valeJaUsado({ vendidos: [VALE] })).toBe(false);
  expect(valeJaUsado({ vendidos: [VALE, { ...VALE, saldo: 99.99 }] })).toBe(true);
  expect(vendaSoDeVale({ vales: { vendidos: [VALE] }, produtos: 1 })).toBe(false);
  expect(vendaSoDeVale({ vales: { vendidos: [VALE] }, produtos: 0 })).toBe(true);
});
