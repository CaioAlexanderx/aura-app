// Painel de estreia (30/12/2026): as regras puras. Quem pode ver, o que conta
// como venda, a decisão, a faixa do alto e os textos com número e data.
import {
  TEXTOS_ESTREIA, decidirFase, faixaDaEstreia, jaVendeu, metaDaEstreia, podeEstrear,
} from "@/components/estreia/regras";

const LOJA: any = { id: "A", plan: "essencial", billing_status: "trial", trial: { mode: "fixo", dias_restantes: 15, started_by_sale_at: null } };
const PODE = {
  podeVer: true, isDemo: false, consolidado: false, isStaff: false, trialActive: true, company: LOJA,
  visiveis: new Set(["painel", "estoque", "pdv", "vendas"]), soConsulta: false,
};

describe("quem pode ver", () => {
  it("a loja no teste grátis e a que já assina", () => {
    expect(podeEstrear(PODE)).toBe(true);
    expect(podeEstrear({ ...PODE, trialActive: false, company: { ...LOJA, billing_status: "active" } })).toBe(true);
  });
  it.each([
    ["sem acesso ao Painel", { podeVer: false }],
    ["demonstração", { isDemo: true }],
    ["Todas as lojas", { consolidado: true }],
    ["sem empresa", { company: null }],
    ["sem o Estoque", { visiveis: new Set(["painel", "pdv"]) }],
    ["Estoque só para consultar", { soConsulta: true }],
  ])("%s: não", (_n, muda: any) => { expect(podeEstrear({ ...PODE, ...muda })).toBe(false); });
  it.each(["studio", "food", "odonto", "karate_dojo", "karate_federation"])("%s: não", (vertical) => {
    expect(podeEstrear({ ...PODE, company: { ...LOJA, vertical_active: vertical } })).toBe(false);
  });
  it("acesso pausado: não", () => {
    expect(podeEstrear({ ...PODE, trialActive: false, company: { ...LOJA, billing_status: "trial" } })).toBe(false);
    expect(podeEstrear({ ...PODE, trialActive: false, company: { ...LOJA, billing_status: "canceled" } })).toBe(false);
  });
});

describe("a loja já vendeu?", () => {
  const zero = { salesCountMonth: 0, salesCountToday: 0, salesToday: 0, revenue: 0, recentSales: [] };
  it("não, com tudo zerado", () => { expect(jaVendeu({ trial: LOJA.trial, numeros: zero, totalDeVendas: 0 })).toBe(false); });
  it("sem o acesso a Vendas, vale o que o Painel mostra", () => { expect(jaVendeu({ trial: null, numeros: zero, totalDeVendas: null })).toBe(false); });
  it("ainda não se sabe", () => {
    expect(jaVendeu({ trial: null, numeros: undefined, totalDeVendas: 0 })).toBeNull();
    expect(jaVendeu({ trial: null, numeros: zero, totalDeVendas: undefined })).toBeNull();
  });
  it("venda antiga, venda do mês, receita lançada ou primeira venda no teste: sim", () => {
    expect(jaVendeu({ trial: null, numeros: undefined, totalDeVendas: 3 })).toBe(true);
    expect(jaVendeu({ trial: null, numeros: { ...zero, salesCountMonth: 1 }, totalDeVendas: undefined })).toBe(true);
    expect(jaVendeu({ trial: null, numeros: { ...zero, revenue: 80 }, totalDeVendas: 0 })).toBe(true);
    expect(jaVendeu({ trial: { mode: "fixo", started_by_sale_at: "2026-12-30T10:00:00Z" }, numeros: undefined, totalDeVendas: undefined })).toBe(true);
  });
  it("despesa lançada não é venda", () => { expect(jaVendeu({ trial: null, numeros: { ...zero, expenses: 900 }, totalDeVendas: 0 })).toBe(false); });
});

describe("a decisão", () => {
  const NOVA = {
    pode: true, viuCompleto: false, passou: false, desistiu: false, online: true, falhou: false,
    vendeu: false as boolean | null, temProduto: false as boolean | null | undefined, fotoSabida: true, entradaCarregando: false,
  };
  it("sem produto e sem venda: estreia", () => { expect(decidirFase(NOVA)).toBe("estreia"); });
  it.each([
    ["não pode ver", { pode: false }],
    ["pediu o Painel completo", { viuCompleto: true }],
    ["já passou da estreia neste aparelho", { passou: true }],
    ["já vendeu", { vendeu: true }],
    ["já vendeu, sem saber do produto", { vendeu: true, temProduto: undefined }],
    ["tem produto", { temProduto: true }],
    ["tem produto, sem saber das vendas", { temProduto: true, vendeu: null }],
    ["erro ao ler o produto", { temProduto: null }],
    ["erro ao ler os números", { falhou: true, vendeu: null }],
    ["sem internet", { online: false }],
    ["demorou demais", { desistiu: true, temProduto: undefined }],
  ])("%s: Painel de sempre", (_n, muda: any) => { expect(decidirFase({ ...NOVA, ...muda })).toBe("painel"); });
  it.each([
    ["não se sabe das vendas", { vendeu: null }],
    ["não se sabe do produto", { temProduto: undefined }],
    ["não se sabe do envio de fotos", { fotoSabida: false }],
    ["as perguntas de entrada carregando", { entradaCarregando: true }],
  ])("%s: espera", (_n, muda: any) => { expect(decidirFase({ ...NOVA, ...muda })).toBe("espera"); });
});

describe("a faixa do alto", () => {
  const faixa = (dias: number | null, muda: any = {}) =>
    faixaDaEstreia({ company: { ...LOJA, trial: { mode: "fixo", dias_restantes: dias, ends_at: "2027-01-14T13:00:00Z" } }, trialActive: true, isStaff: false, temCaixa: true, hoje: "2026-12-30", ...muda });
  it("no teste: o Caixa sem prazo, com os dias do servidor", () => {
    expect(faixa(15)).toEqual({ tipo: "caixa", apoio: "O restante da Aura você testa grátis até 14 de janeiro." });
    expect(faixa(9)).toEqual({ tipo: "caixa", apoio: "O restante da Aura você testa grátis até 14 de janeiro." });
    // 1h da manhã em Londres ainda é a véspera em São Paulo.
    const noite = { company: { ...LOJA, trial: { mode: "fixo", dias_restantes: 9, ends_at: "2027-02-01T01:00:00Z" } } };
    expect(faixa(9, noite)).toEqual({ tipo: "caixa", apoio: "O restante da Aura você testa grátis até 31 de janeiro." });
  });
  it("no último dia, termina hoje", () => {
    expect(faixa(1, { hoje: "2027-01-13" })).toEqual({ tipo: "teste", texto: "Teste grátis · 1 dia restante" });
    expect(faixa(1, { hoje: "2027-01-14" })).toEqual({ tipo: "teste", texto: "Teste grátis · termina hoje" });
    expect(faixa(0, { hoje: "2027-01-14" })).toEqual({ tipo: "teste", texto: "Teste grátis · termina hoje" });
  });
  it("servidor sem a data do fim: só a frase do Caixa", () => { expect(faixa(null, { company: { ...LOJA, trial: { mode: "fixo" } } })).toEqual({ tipo: "caixa", apoio: "" }); });
  it("nos últimos dias ou sem o Caixa: a contagem", () => {
    expect(faixa(2)).toEqual({ tipo: "teste", texto: "Teste grátis · 2 dias restantes" });
    expect(faixa(15, { temCaixa: false })).toEqual({ tipo: "teste", texto: "Teste grátis · 15 dias restantes" });
  });
  it("quem assina, quem saiu do teste e a conta da equipe não veem", () => {
    expect(faixa(15, { trialActive: false })).toBeNull();
    expect(faixa(15, { isStaff: true })).toBeNull();
    expect(faixaDaEstreia({ company: { ...LOJA, billing_status: "active" }, trialActive: true, isStaff: false, temCaixa: true, hoje: "2026-12-30" })).toBeNull();
  });
});

describe("textos com data", () => {
  it("dia curto no celular, por extenso no computador", () => {
    expect(metaDaEstreia({ loja: "Loja Centro", hoje: "2027-01-06", celular: true })).toBe("Qua, 6 de jan · Loja Centro");
    expect(metaDaEstreia({ loja: "Loja Centro", hoje: "2027-01-06", celular: false })).toBe("Qua, 6 de janeiro · Loja Centro");
    expect(metaDaEstreia({ loja: "", hoje: "2027-03-13", celular: true })).toBe("Sáb, 13 de mar · Sua loja");
  });
  it("nenhum texto marca gênero nem usa travessão", () => {
    for (const t of Object.values(TEXTOS_ESTREIA)) expect(t).not.toMatch(/bem-vind|obrigad|—/i);
  });
});
