// ============================================================
// Lucro por venda (09/12/2026): textos e contas puras da tela de Vendas.
// Dados fictícios.
// ============================================================
import {
  brl, margemTexto, itensTexto, situacaoDaVenda, faturamentoDaVenda, contaNoLucro, notaDaLinha,
  avisoSemCusto, avisoSemCustoNoDetalhe, textoDoDesconto, linhaDoValor, linhaDoItem,
  partesDoSubtitulo, rotuloDoPeriodo, periodoNaFrase, destinoDosCustos,
  lerMostrarLucro, gravarMostrarLucro, CHAVE_MOSTRAR_LUCRO,
} from "@/utils/lucroDaVenda";
import { paramsDoLucro } from "@/services/salesApi";

const OK = { situacao: "ok" as const, faturamento: 287.82, custo: 168, lucro: 119.82, margem_pct: 41.6, receita_com_custo: 287.82, receita_sem_custo: 0, itens_sem_custo: 0 };
const PARCIAL = { situacao: "parcial" as const, faturamento: 459.7, custo: 172.3, lucro: 137.5, margem_pct: 44.4, receita_com_custo: 309.8, receita_sem_custo: 149.9, itens_sem_custo: 1 };

describe("formatação", () => {
  it("brl com milhar, centavos e negativo", () => {
    expect(brl(6418.3)).toBe("R$ 6.418,30");
    expect(brl(0)).toBe("R$ 0,00");
    expect(brl(-12.5)).toBe("-R$ 12,50");
    expect(brl(null)).toBe("R$ 0,00");
  });
  it("margem com uma casa e vírgula", () => {
    expect(margemTexto(41.6)).toBe("41,6%");
    expect(margemTexto(45)).toBe("45,0%");
    expect(margemTexto(-3.25)).toBe("-3,2%");
    expect(margemTexto(null)).toBe("");
  });
  it("item no singular e no plural", () => {
    expect(itensTexto(1)).toBe("1 item");
    expect(itensTexto(3)).toBe("3 itens");
  });
});

describe("situação da linha", () => {
  it("usa a do backend quando vem", () => {
    expect(situacaoDaVenda({ lucro: PARCIAL })).toBe("parcial");
  });
  it("sem lucro: cancelada e troca pelo status/type; venda comum é null", () => {
    expect(situacaoDaVenda({ status: "cancelled", type: "sale" })).toBe("cancelada");
    expect(situacaoDaVenda({ status: "completed", type: "troca" })).toBe("troca");
    expect(situacaoDaVenda({ status: "completed", type: "devolucao" })).toBe("troca");
    expect(situacaoDaVenda({ status: "completed", type: "sale" })).toBeNull();
  });
  it("faturamento: o do backend; sem ele, o líquido da troca", () => {
    expect(faturamentoDaVenda({ lucro: OK, total_amount: 999 })).toBe(287.82);
    expect(faturamentoDaVenda({ type: "troca", total_amount: 180, net_amount: 20 })).toBe(20);
    expect(faturamentoDaVenda({ type: "sale", total_amount: 129.9 })).toBe(129.9);
  });
  it("cancelada e troca ficam fora da soma", () => {
    expect(contaNoLucro({ status: "cancelled" })).toBe(false);
    expect(contaNoLucro({ type: "troca" })).toBe(false);
    expect(contaNoLucro({ lucro: { ...OK, situacao: "sem_custo" } })).toBe(true);
  });
  it("nota da parcial", () => {
    expect(notaDaLinha(PARCIAL)).toBe("1 item sem custo fora do lucro");
    expect(notaDaLinha({ ...PARCIAL, itens_sem_custo: 2 })).toBe("2 itens sem custo fora do lucro");
    expect(notaDaLinha(OK)).toBeNull();
  });
});

describe("avisos", () => {
  it("placa: longo no computador, curto no celular, nada sem item sem custo", () => {
    const l = { receita_sem_custo: 294, itens_sem_custo: 3 };
    expect(avisoSemCusto(l)).toBe("R$ 294,00 em 3 itens sem custo ficaram fora do lucro. Com o custo cadastrado, eles entram na conta.");
    expect(avisoSemCusto(l, true)).toBe("R$ 294,00 em 3 itens sem custo ficaram fora.");
    expect(avisoSemCusto({ receita_sem_custo: 0, itens_sem_custo: 0 })).toBeNull();
    expect(avisoSemCusto(undefined)).toBeNull();
  });
  it("detalhe: diz sobre o que a margem foi calculada", () => {
    expect(avisoSemCustoNoDetalhe(PARCIAL)).toBe("R$ 149,90 de 1 item sem custo ficaram fora do lucro. A margem de 44,4% é sobre os R$ 309,80 dos itens com custo.");
    expect(avisoSemCustoNoDetalhe(OK)).toBeNull();
  });
  it("desconto dividido e linha do valor", () => {
    expect(textoDoDesconto(31.98)).toBe("O desconto de R$ 31,98 foi dividido entre os produtos pelo valor de cada um.");
    expect(textoDoDesconto(0)).toBeNull();
    expect(linhaDoValor("Crédito", 287.82, 31.98)).toBe("Crédito · subtotal R$ 319,80 · desconto de R$ 31,98 (10%)");
    expect(linhaDoValor("PIX", 100, 0)).toBe("PIX");
  });
  it("linha do item mostra a receita com o desconto só quando muda", () => {
    expect(linhaDoItem(1, 179.9, 179.9, 161.91)).toBe("1 × R$ 179,90 · com o desconto, R$ 161,91");
    expect(linhaDoItem(1, 119.9, 119.9, 119.9)).toBe("1 × R$ 119,90");
    expect(linhaDoItem(2, 10, 20, null)).toBe("2 × R$ 10,00");
  });
});

describe("cabeçalho", () => {
  const dez = { y: 2026, m: 11 };
  it("subtítulo em partes", () => {
    const p = partesDoSubtitulo({ total_sales: 42, revenue: 6438.3, avg_ticket: 152.82 }, "month", dez);
    expect(p.vendas).toBe("42 vendas em dezembro de 2026");
    expect(p.receita).toBe("R$ 6.438,30");
    expect(p.ticket).toBe("ticket médio de R$ 152,82");
    expect(partesDoSubtitulo({ total_sales: 1, revenue: 10, avg_ticket: 10 }, "today", dez).vendas).toBe("1 venda hoje");
  });
  it("rótulo do período e frase", () => {
    expect(rotuloDoPeriodo("month", dez)).toBe("Dezembro de 2026");
    expect(rotuloDoPeriodo("month", { y: 2026, m: 2 })).toBe("Março de 2026");
    expect(rotuloDoPeriodo("all", dez)).toBe("Todo o histórico");
    expect(periodoNaFrase("week", dez)).toBe("nesta semana");
  });
});

describe("Cadastrar custos: o mesmo destino do Financeiro", () => {
  it("conferência de custos > estoque > sem link; embutido sem link", () => {
    expect(destinoDosCustos(new Set(["conferencia_estoque", "estoque"]))).toBe("/conferencia-estoque/custos");
    expect(destinoDosCustos(new Set(["estoque"]))).toBe("/(tabs)/estoque");
    expect(destinoDosCustos(new Set(["vendas"]))).toBeNull();
    expect(destinoDosCustos(new Set(["estoque"]), true)).toBeNull();
  });
});

describe("Mostrar lucro, lembrado no aparelho", () => {
  it("ligado por padrão; desligar grava 0 e é lembrado", () => {
    const mem: Record<string, string> = {};
    const g = { getItem: (k: string) => (k in mem ? mem[k] : null), setItem: (k: string, v: string) => { mem[k] = v; } };
    expect(lerMostrarLucro(g)).toBe(true);
    gravarMostrarLucro(false, g);
    expect(mem[CHAVE_MOSTRAR_LUCRO]).toBe("0");
    expect(lerMostrarLucro(g)).toBe(false);
    gravarMostrarLucro(true, g);
    expect(lerMostrarLucro(g)).toBe(true);
    expect(CHAVE_MOSTRAR_LUCRO).toBe("aura_vendas_mostrar_lucro");
  });
  it("sem storage: ligado", () => {
    expect(lerMostrarLucro(null)).toBe(true);
  });
});

describe("parâmetros da rota", () => {
  it("lucro, todas e itens; itens só com lucro", () => {
    expect(paramsDoLucro({ lucro: true, todas: true, itens: true })).toEqual(["lucro=1", "todas=1", "itens=1"]);
    expect(paramsDoLucro({ todas: true, itens: true })).toEqual(["todas=1"]);
    expect(paramsDoLucro(undefined)).toEqual([]);
  });
});
