// ============================================================
// Vendas › "Baixar planilha" (lucro por venda, 09/12/2026): as linhas das
// abas Vendas e Itens, os totais, o aviso dos 5.000 e o nome do arquivo.
// Dados fictícios.
// ============================================================
import * as XLSX from "xlsx";
import {
  colunasDaAbaVendas, linhasDaAbaVendas, linhasDaAbaItens, totaisDaPlanilha, observacaoDaVenda,
  avisoDoLimite, nomeDaPlanilha, montarPlanilhaDeVendas, dataHoraSP, type VendaDaPlanilha,
} from "@/utils/planilhaDeVendas";

function venda(id: string, extra: Partial<VendaDaPlanilha>): VendaDaPlanilha {
  return {
    id, sale_number: Number(id), created_at: "2026-12-09T19:42:00Z", status: "completed", type: "sale",
    total_amount: 100, payment_method: "pix", customer: { name: "Cliente " + id }, seller: { name: "Vendedora A" },
    company_name: "Loja Um", ...extra,
  };
}

const VENDAS: VendaDaPlanilha[] = [
  venda("142", {
    total_amount: 389.7,
    lucro: { situacao: "ok", faturamento: 389.7, custo: 214.5, lucro: 175.2, margem_pct: 45, receita_com_custo: 389.7, receita_sem_custo: 0, itens_sem_custo: 0 },
    itens: [
      { nome: "Camiseta Básica", variacao: "P", quantidade: 2, receita: 200, custo_unitario: 55, custo: 110, lucro: 90, margem_pct: 45, sem_custo: false },
      { nome: "Bermuda", variacao: null, quantidade: 1, receita: 189.7, custo_unitario: 104.5, custo: 104.5, lucro: 85.2, margem_pct: 44.9, sem_custo: false },
    ],
  }),
  venda("139", {
    total_amount: 459.7, payment_method: "crediario", company_name: "Loja Dois",
    lucro: { situacao: "parcial", faturamento: 459.7, custo: 172.3, lucro: 137.5, margem_pct: 44.4, receita_com_custo: 309.8, receita_sem_custo: 149.9, itens_sem_custo: 1 },
    itens: [
      { nome: "Conjunto", variacao: "M", quantidade: 1, receita: 309.8, custo_unitario: 172.3, custo: 172.3, lucro: 137.5, margem_pct: 44.4, sem_custo: false },
      { nome: "Macaquinho", variacao: "G", quantidade: 1, receita: 149.9, custo_unitario: null, custo: null, lucro: null, margem_pct: null, sem_custo: true },
    ],
  }),
  venda("138", {
    total_amount: 144.1, seller: { name: null },
    lucro: { situacao: "sem_custo", faturamento: 144.1, custo: null, lucro: null, margem_pct: null, receita_com_custo: 0, receita_sem_custo: 144.1, itens_sem_custo: 1 },
    itens: [{ nome: "Bolsa", variacao: null, quantidade: 1, receita: 144.1, custo_unitario: null, custo: null, lucro: null, margem_pct: null, sem_custo: true }],
  }),
  venda("137", {
    type: "troca", total_amount: 180, net_amount: 20,
    lucro: { situacao: "troca", faturamento: 20, custo: null, lucro: null, margem_pct: null, receita_com_custo: 0, receita_sem_custo: 0, itens_sem_custo: 0 },
    itens: [],
  }),
  venda("136", {
    status: "cancelled", total_amount: 199.8,
    lucro: { situacao: "cancelada", faturamento: 199.8, custo: null, lucro: null, margem_pct: null, receita_com_custo: 0, receita_sem_custo: 0, itens_sem_custo: 0 },
    itens: [],
  }),
];

const valores = (l: any[]) => l.map((c) => (c ? c.v : undefined));

describe("aba Vendas", () => {
  it("colunas: Loja só no consolidado; sem custo, sem Custo/Lucro/Margem", () => {
    expect(colunasDaAbaVendas({ consolidado: true, podeVerCusto: true })).toEqual(
      ["Data", "Nº", "Loja", "Cliente", "Vendedor(a)", "Pagamento", "Faturamento", "Custo", "Lucro", "Margem", "Observação"]);
    expect(colunasDaAbaVendas({ consolidado: false, podeVerCusto: false })).toEqual(
      ["Data", "Nº", "Cliente", "Vendedor(a)", "Pagamento", "Faturamento", "Observação"]);
  });

  it("linhas com números como número e a observação de cada caso", () => {
    const l = linhasDaAbaVendas(VENDAS, { consolidado: true, podeVerCusto: true });
    expect(valores(l[1])).toEqual(["09/12/2026 16:42", 142, "Loja Um", "Cliente 142", "Vendedora A", "PIX", 389.7, 214.5, 175.2, 0.45, ""]);
    expect(l[1][6]).toMatchObject({ t: "n", z: "#,##0.00" });
    expect(l[1][9]).toMatchObject({ t: "n", z: "0.0%" });
    expect(valores(l[2]).slice(5)).toEqual(["Crediário", 459.7, 172.3, 137.5, 0.444, "1 item sem custo (R$ 149,90)"]);
    expect(valores(l[3]).slice(6)).toEqual([144.1, "", "", "", "Sem custo"]);
    expect(valores(l[4]).slice(6)).toEqual([20, "", "", "", "Troca (líquido), fora do lucro"]);
    expect(valores(l[5]).slice(6)).toEqual([199.8, "", "", "", "Cancelada, fora dos totais"]);
  });

  it("linha de totais: sem canceladas e trocas, margem sobre a receita com custo", () => {
    const l = linhasDaAbaVendas(VENDAS, { consolidado: false, podeVerCusto: true });
    const total = valores(l[l.length - 1]);
    expect(total[0]).toBe("Total: 3 vendas (canceladas e trocas fora do lucro)");
    expect(total.slice(5)).toEqual([993.5, 386.8, 312.7, 0.447, "R$ 294,00 sem custo"]);
    const t = totaisDaPlanilha(VENDAS);
    expect(t).toMatchObject({ vendas: 3, faturamento: 993.5, custo: 386.8, lucro: 312.7, receita_com_custo: 699.5, receita_sem_custo: 294, itens_sem_custo: 2, margem_pct: 44.7 });
  });

  it("quem não vê custo: nenhuma coluna ou texto de custo", () => {
    const semCusto = VENDAS.map((v) => ({ ...v, lucro: undefined, itens: undefined }));
    const l = linhasDaAbaVendas(semCusto, { consolidado: false, podeVerCusto: false });
    expect(l[0].length).toBe(7);
    expect(valores(l[1])).toEqual(["09/12/2026 16:42", 142, "Cliente 142", "Vendedora A", "PIX", 389.7, ""]);
    expect(valores(l[4]).slice(5)).toEqual([20, "Troca (líquido), fora dos totais"]);
    const total = valores(l[l.length - 1]);
    expect(total[0]).toBe("Total: 3 vendas (canceladas e trocas fora do total)");
    expect(total[5]).toBe(993.5);
    expect(JSON.stringify(l)).not.toMatch(/custo/i);
    expect(observacaoDaVenda(semCusto[2], false)).toBe("");
  });
});

describe("aba Itens", () => {
  it("só itens de venda que conta; sem custo marcado; totais", () => {
    const l = linhasDaAbaItens(VENDAS, false);
    expect(valores(l[0])).toEqual(["Data", "Nº", "Produto", "Variação", "Qtd", "Receita", "Custo unitário", "Custo", "Lucro", "Margem", "Observação"]);
    expect(l.length).toBe(1 + 5 + 1);
    expect(valores(l[1])).toEqual(["09/12/2026 16:42", 142, "Camiseta Básica", "P", 2, 200, 55, 110, 90, 0.45, ""]);
    expect(valores(l[4])).toEqual(["09/12/2026 16:42", 139, "Macaquinho", "G", 1, 149.9, "", "", "", "", "Sem custo"]);
    const total = valores(l[l.length - 1]);
    expect(total[0]).toBe("Total: 5 itens");
    expect(total.slice(4)).toEqual([6, 993.5, "", 386.8, 312.7, 0.447, "R$ 294,00 sem custo"]);
  });
  it("Loja no consolidado", () => {
    const l = linhasDaAbaItens(VENDAS, true);
    expect(l[0][2].v).toBe("Loja");
    expect(l[3][2].v).toBe("Loja Dois");
  });
});

describe("limite, nome e livro", () => {
  it("aviso só quando o filtro passa do que veio", () => {
    expect(avisoDoLimite(4200, 4200)).toBeNull();
    expect(avisoDoLimite(6100, 5000)).toBe("A planilha traz as primeiras 5.000 de 6.100 vendas. Para ver todas, aperte o filtro (um período menor, por exemplo).");
  });

  it("nome pelo filtro", () => {
    const base = { mes: { y: 2026, m: 11 }, hoje: "2026-12-09", podeVerCusto: true };
    expect(nomeDaPlanilha({ ...base, period: "month", faixa: {} })).toBe("vendas-lucro-2026-12.xlsx");
    expect(nomeDaPlanilha({ ...base, period: "today", faixa: { from: "2026-12-09T03:00:00.000Z" } })).toBe("vendas-lucro-2026-12-09.xlsx");
    expect(nomeDaPlanilha({ ...base, period: "custom", faixa: { from: "2026-12-01T03:00:00.000Z", to: "2026-12-06T02:59:59.999Z" } })).toBe("vendas-lucro-2026-12-01-a-2026-12-05.xlsx");
    expect(nomeDaPlanilha({ ...base, period: "all", faixa: {} })).toBe("vendas-lucro-ate-2026-12-09.xlsx");
    expect(nomeDaPlanilha({ ...base, podeVerCusto: false, period: "month", faixa: {} })).toBe("vendas-2026-12.xlsx");
  });

  it("dataHoraSP no fuso de São Paulo", () => {
    expect(dataHoraSP("2026-12-10T02:30:00Z")).toBe("09/12/2026 23:30");
  });

  it("livro com as abas Vendas e Itens (e só Vendas para quem não vê custo)", () => {
    const wb = montarPlanilhaDeVendas(XLSX, { vendas: VENDAS, consolidado: false, podeVerCusto: true, aviso: "Aviso de teste." });
    expect(wb.SheetNames).toEqual(["Vendas", "Itens"]);
    const ws = wb.Sheets.Vendas;
    expect(ws.F2).toMatchObject({ t: "n", v: 389.7 });
    expect(ws["!autofilter"].ref).toBe("A1:J6");
    const linhas: any[][] = XLSX.utils.sheet_to_json(ws, { header: 1 });
    expect(linhas[linhas.length - 1][0]).toBe("Atenção: Aviso de teste.");
    const so = montarPlanilhaDeVendas(XLSX, { vendas: VENDAS, consolidado: true, podeVerCusto: false });
    expect(so.SheetNames).toEqual(["Vendas"]);
  });
});
