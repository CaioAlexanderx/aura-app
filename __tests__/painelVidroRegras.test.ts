// ============================================================
// Painel no Vidro (28/12/2026): as regras, sem tela.
//   1. atalhos: os 8 de fábrica, módulo, permissão, estoque só consulta;
//   2. projeção do fim do mês e o Resultado dos três períodos;
//   3. "Precisa de você": destino de cada linha, lojas, vazio;
//   4. últimas vendas, barras por hora, frase do dia, lojas, data do comércio.
// ============================================================
jest.mock("@/stores/auth", () => ({ useAuthStore: () => ({}) }));

import { computeVisibleModules } from "@/hooks/useVisibleModules";
import { CATALOGO_DE_ATALHOS, atalhosDoPainel } from "@/components/painel-vidro/regras/atalhos";
import { fraseDoDia, metaDoPainel } from "@/components/painel-vidro/regras/cabecalho";
import { comArtigo, proximaData, textoDaData, tituloDaData } from "@/components/painel-vidro/regras/dataDoComercio";
import { pilulasDeLoja } from "@/components/painel-vidro/regras/lojas";
import { juntarNomes, pendenciasDoDia, parcelasDeHoje, tomMaisGrave } from "@/components/painel-vidro/regras/precisaDeVoce";
import { barrasDoMes, projecaoDoMes, resultadoDoPeriodo } from "@/components/painel-vidro/regras/resultado";
import { barrasPorHora, linhaDeVenda, vendasQueChegaram, comMelhor, type VendaDoPainel } from "@/components/painel-vidro/regras/vendas";
import { mensagemDeParabens, quandoFazAniversario } from "@/components/painel-vidro/regras/aniversarios";
import { faltaNoCadastro, textoDoCadastro } from "@/components/painel-vidro/regras/cadastro";
import { primeiraTelaLiberada } from "@/components/painel-vidro/portas";

import { comparar, contraQuem, periodoDeAntes } from "@/components/painel-vidro/regras/comparacao";
import { passoDaContagem } from "@/components/painel-vidro/movimento";

const HOJE = "2026-01-12";
const chaves = (v: Set<string>, extra: any = {}) => atalhosDoPainel({ visiveis: v, ...extra }).map((a) => a.chave);
const negocio = computeVisibleModules("negocio", null, null);
const essencial = computeVisibleModules("essencial", null, null);

describe("atalhos", () => {
  test("no Negócio, os 8 de fábrica na ordem do mockup", () => {
    expect(chaves(negocio)).toEqual(["produto", "chegou", "etiquetas", "importar", "receber", "troca", "cliente", "despesa"]);
  });
  test("sem crediário, os dois dele somem e entram os próximos", () => {
    const semCrediario = new Set([...negocio].filter((m) => m !== "crediario"));
    expect(chaves(semCrediario)).toEqual(["produto", "chegou", "etiquetas", "importar", "troca", "cliente", "despesa", "nota"]);
    expect(chaves(essencial)).not.toContain("receber");
    expect(chaves(essencial)).not.toContain("fiado");
  });
  test("a funcionária só vê os atalhos do que ela pode", () => {
    const soCaixa = computeVisibleModules("negocio", null, { is_owner: false, permissions: { painel: true, pdv: true, estoque: false, clientes: false, financeiro: false, vendas: false, nfe: false } });
    expect(chaves(soCaixa)).toEqual(["troca"]);
  });
  test("estoque só consulta (ou permissão carregando): nada que mude o estoque", () => {
    expect(chaves(negocio, { semMexerNoEstoque: true })).toEqual(["receber", "troca", "cliente", "despesa", "fiado", "nota"].filter((c) => c !== "nota" || negocio.has("nfe")));
  });
  test("cada um abre a janela da ação, nunca a tela geral", () => {
    CATALOGO_DE_ATALHOS.forEach((a) => expect(a.link).toMatch(/^\/\w+\?\w+=\w+$/));
    expect(new Set(CATALOGO_DE_ATALHOS.map((a) => a.link)).size).toBe(CATALOGO_DE_ATALHOS.length);
  });
  test("pronto para a escolha por pessoa: ordem dela, no máximo 8, sem furar permissão", () => {
    expect(chaves(negocio, { escolha: ["despesa", "produto"] })).toEqual(["despesa", "produto"]);
    expect(chaves(new Set(["pdv"]), { escolha: ["despesa", "troca"] })).toEqual(["troca"]);
    expect(chaves(new Set(CATALOGO_DE_ATALHOS.map((a) => a.mod)), { escolha: CATALOGO_DE_ATALHOS.map((a) => a.chave) })).toHaveLength(8);
  });
});

describe("Resultado", () => {
  const d = { net: 2652.2, revenue: 5171.8, expenses: 2519.6, salesToday: 742.6, salesCountToday: 6 };
  const analise = {
    summary: { total_sales: 41, total_revenue: 5171.8, avg_ticket: 126.14 },
    series: [{ period: "2026-01-10", total_sales: 4, total_revenue: 912 }, { period: "2026-01-12T00:00:00.000Z", total_sales: 6, total_revenue: 742.6 }],
    by_payment: [
      { method: "pix", total_sales: 3, total_revenue: 419.9 }, { method: "credito", total_sales: 1, total_revenue: 100 },
      { method: "debito", total_sales: 1, total_revenue: 44.9 }, { method: "crediario", total_sales: 1, total_revenue: 180 },
    ],
  };
  const r = (periodo: any, extra: any = {}) => resultadoDoPeriodo({ periodo, d, analise, hoje: HOJE, temCrediario: true, ...extra });

  test("a projeção aparece: saldo no ritmo dos dias que passaram", () => {
    expect(projecaoDoMes(d, HOJE)).toBe(Math.round(2652.2 * (31 / 12)));
    expect(r("mes").apoios.map((a) => a.rotulo)).toEqual(["Vendido no mês", "Ticket médio", "Saldo previsto no dia 31"]);
    expect(projecaoDoMes({ ...d, projection: 9000 }, HOJE)).toBe(9000);
  });
  test("o saldo previsto diz o último dia do mês corrente", () => {
    const ultimo = (hoje: string) => r("mes", { hoje }).apoios[2].rotulo;
    expect(["2027-02-10", "2028-02-10", "2027-04-10", "2026-12-29"].map(ultimo)).toEqual([28, 29, 30, 31].map((n) => "Saldo previsto no dia " + n));
  });
  test("o vendido avisa que inclui o que falta receber; Hoje e 7 dias ficam como estavam", () => {
    const ajuda = (n: number) => r("mes", { analise: { ...analise, summary: { ...analise.summary, total_sales: n } } }).apoios[0].ajuda;
    expect(ajuda(85)).toBe("85 vendas, recebidas ou a receber");
    expect(ajuda(1)).toBe("1 venda, recebida ou a receber");
    expect(ajuda(0)).toBe("0 vendas");
    expect(JSON.stringify([r("hoje"), r("semana")])).not.toMatch(/a receber|Vendido no mês|previsto/);
  });
  test("sem entrada, ou no vermelho, não há projeção", () => {
    expect(projecaoDoMes({ ...d, revenue: 0 }, HOJE)).toBeNull();
    expect(projecaoDoMes({ ...d, net: -100 }, HOJE)).toBeNull();
    expect(r("mes", { d: { ...d, net: -100 } }).apoios.map((a: any) => a.rotulo)).toEqual(["Vendido no mês", "Ticket médio"]);
  });
  test("Mês: saldo, entradas e saídas do /dashboard; barras do dia 1 até hoje", () => {
    const m = r("mes");
    expect(m.valor).toBe(2652.2);
    expect(m).toMatchObject({ rotulo: "Saldo do mês", sub: [], entrouSaiu: { entrou: 5171.8, saiu: 2519.6 }, selo: { tom: "bom", seta: null, texto: "No azul" } });
    expect(r("mes", { d: { ...d, net: -5 } }).selo).toEqual({ tom: "ruim", seta: null, texto: "No vermelho" });
    expect(r("mes", { d: { ...d, net: 0, revenue: 0, expenses: 0 } })).toMatchObject({ selo: null, entrouSaiu: null });
    expect(m.barras).toHaveLength(12);
    expect(m.barras[9]).toEqual({ rotulo: "10", valor: 912, atual: false, melhor: true });
    expect(m.legenda).toEqual({ atual: "hoje", melhor: "melhor dia" });
    expect(m.barras[11]).toEqual({ rotulo: "12", valor: 742.6, atual: true });
    expect(m.aria).toBe("Vendas de janeiro por dia, do dia 1 ao dia 12.");
    expect(m.link).toBe("Ver as vendas de janeiro");
  });
  test("mês adiantado: um rótulo a cada 5 dias, sem encostar no de hoje", () => {
    const rot = barrasDoMes(analise, "2026-01-31").map((b) => b.rotulo).filter(Boolean);
    expect(rot).toEqual(["1", "5", "10", "15", "20", "25", "31"]);
  });
  test("Hoje: o número do /dashboard, a forma de pagamento da análise", () => {
    const h = r("hoje");
    expect(h.meta).toBe("Hoje, 12 de janeiro");
    expect(h.valor).toBe(742.6);
    expect(h.sub).toEqual(["6 vendas"]);
    expect(h.apoios).toEqual([
      { rotulo: "Ticket médio", valor: 123.77, ajuda: "por venda" },
      { rotulo: "No Pix", valor: 419.9, ajuda: "3 vendas" },
      { rotulo: "No crediário", valor: 180, ajuda: "1 venda" },
    ]);
    expect(r("hoje", { temCrediario: false }).apoios[2]).toEqual({ rotulo: "No cartão", valor: 144.9, ajuda: "2 vendas" });
  });
  test("7 dias: termina hoje e diz o melhor dia; sem inventar clientes novos", () => {
    const s = r("semana");
    expect(s.barras.map((b) => b.rotulo)).toEqual(["ter", "qua", "qui", "sex", "sáb", "dom", "seg"]);
    expect(s.apoios.map((a) => a.rotulo)).toEqual(["Ticket médio", "Melhor dia"]);
    expect(s.apoios[1]).toEqual({ rotulo: "Melhor dia", valor: 912, ajuda: "sábado", ponto: true });
  });
  test("análise que não chegou é traço, não zero; consolidado diz quantas lojas", () => {
    expect(r("mes", { analise: undefined }).apoios[0].valor).toBeNull();
    expect(r("semana", { analise: undefined })).toMatchObject({ valor: null, barras: [], sub: [] });
    expect(r("mes", { lojas: 2 }).meta).toBe("Resultado de janeiro · 2 lojas");
  });
});

describe("Precisa de você", () => {
  const conta = (over: any) => ({
    id: "c1", company_id: "A", company_name: null, type: "expense", description: "Malhas Sul", category: null, amount: 300,
    due_date: "2026-01-08", status: "pending", paid_at: null, payment_method: null, atrasada: true, recurrence_type: null, recurrence_group_id: null, editavel: true, ...over,
  });
  const parcela = (over: any) => ({ id: "p1", company_id: "A", company_name: null, customer_id: "x", customer_name: "Ana", numero: 1, de: 3, valor: 50, restante: 50, due_date: HOJE, situacao: "aberta", ...over });
  const calendario = (over: any = {}): any => ({
    periodo: { start: "2026-01-11", end: "2026-01-17" }, hoje: HOJE, contas: [],
    crediario: { dias: [] }, atrasadas: { contas: [], parcelas: [], n_contas: 0, n_parcelas: 0, total: 0 }, ...over,
  });
  const ver = (p: any) => pendenciasDoDia({ consolidado: false, podeCrediario: true, hoje: HOJE, m: (t) => t, ...p });

  test("conta atrasada abre aquela conta; várias abrem as atrasadas", () => {
    const uma = ver({ calendario: calendario({ atrasadas: { contas: [conta({})], parcelas: [], n_contas: 1, n_parcelas: 0, total: 300 } }) });
    expect(uma).toEqual([{ chave: "atrasadas", tom: "ruim", icone: "alerta", titulo: "1 conta atrasada", sub: "Malhas Sul, venceu em 08/01", valor: 300, rota: "/financeiro?tab=calendario&dia=2026-01-08&conta=c1" }]);
    const duas = ver({ calendario: calendario({ atrasadas: { contas: [conta({}), conta({ id: "c2", description: "Internet", amount: 100 })], parcelas: [], n_contas: 2, n_parcelas: 0, total: 400 } }) });
    expect(duas[0]).toMatchObject({ titulo: "2 contas atrasadas", valor: 400, rota: "/financeiro?tab=calendario&ver=atrasadas" });
  });
  test("contas de hoje: só as que se pagam e ainda não foram pagas", () => {
    const l = ver({ calendario: calendario({ contas: [
      conta({ id: "a", due_date: HOJE, description: "Internet", amount: 100 }), conta({ id: "b", due_date: HOJE, description: "Bella Jeans", amount: 200 }),
      conta({ id: "p", due_date: HOJE, status: "confirmed" }), conta({ id: "r", due_date: HOJE, type: "income" }), conta({ id: "o", due_date: "2026-01-13" }),
    ] }) });
    expect(l).toHaveLength(1);
    expect(l[0]).toMatchObject({ titulo: "2 contas vencem hoje", sub: "Internet e Bella Jeans", valor: 300, rota: "/financeiro?tab=calendario&dia=2026-01-12" });
  });
  test("parcelas de hoje: só as abertas, e só para quem vê o crediário", () => {
    const cal = calendario({ crediario: { dias: [{ data: HOJE, n: 1, total: 50, n_atrasadas: 0, total_atrasado: 0, n_pagas: 1, parcelas: [parcela({}), parcela({ id: "p2", situacao: "paga", restante: 0 })] }] } });
    expect(ver({ calendario: cal })[0]).toMatchObject({ titulo: "1 parcela do crediário vence hoje", sub: "Ana", valor: 50, rota: "/crediario?parcelas=hoje" });
    expect(ver({ calendario: cal, podeCrediario: false })).toEqual([]);
    expect(ver({ calendario: calendario({ crediario: null }) })).toEqual([]);
  });
  test("nota sem NCM abre aquela nota; o valor some com o olho fechado", () => {
    const notas = [{ id: "n1", total_nfce: 189.9, created_at: "2026-01-11T18:00:00-03:00" }];
    expect(ver({ notas })[0]).toMatchObject({ titulo: "1 nota esperando o NCM", sub: "Venda de ontem, R$ 189,90", rota: "/nfe?nota=n1" });
    expect(ver({ notas, m: () => "R$ ••••" })[0].sub).toBe("Venda de ontem, R$ ••••");
    expect(ver({ notas: [...notas, { id: "n2", total_nfce: 10, created_at: "2026-01-12T09:00:00-03:00" }] })[0]).toMatchObject({ titulo: "2 notas esperando o NCM", rota: "/nfe?nota=n2" });
  });
  test("em Todas as lojas, uma linha por loja, com o nome dela", () => {
    const l = ver({ consolidado: true, calendario: calendario({ contas: [
      conta({ id: "a", due_date: HOJE, company_id: "A", company_name: "Loja Centro", description: "Internet" }),
      conta({ id: "b", due_date: HOJE, company_id: "B", company_name: "Loja Norte", description: "Aluguel" }),
    ] }) });
    expect(l.map((x) => x.sub)).toEqual(["Internet · Loja Centro", "Aluguel · Loja Norte"]);
    expect(new Set(l.map((x) => x.chave)).size).toBe(2);
  });
  describe("itens no mínimo", () => {
    const item = (loja: string) => ({ loja: { company_id: loja, nome: "Loja " + loja } });
    const lista = (a_pedir: number, grupos: any[]): any => ({ totais: { a_pedir }, grupos });
    const FORN = { id: "f1", nome: "Malharia" };
    test("conta só o que falta pedir e abre o Repor estoque", () => {
      const l = ver({ minimo: lista(4, [{ fornecedor: FORN, pedido: null, itens: [item("A"), item("A"), item("A"), item("A")] }, { fornecedor: FORN, pedido: { id: "p" }, itens: [item("A")] }]) });
      expect(l).toHaveLength(1);
      expect(l[0]).toMatchObject({ titulo: "4 itens no mínimo", sub: "O pedido para o fornecedor está pronto", valor: null, rota: "/estoque?repor=1" });
    });
    test("sem fornecedor ligado, não promete pedido pronto", () => {
      expect(ver({ minimo: lista(1, [{ fornecedor: null, pedido: null, itens: [item("A")] }]) })[0]).toMatchObject({ titulo: "1 item no mínimo", sub: "Falta dizer de quem você compra" });
    });
    test("tudo já pedido, ou sem acesso: sem linha", () => {
      expect(ver({ minimo: lista(0, [{ fornecedor: FORN, pedido: { id: "p" }, itens: [item("A")] }]) })).toEqual([]);
      expect(ver({ minimo: null })).toEqual([]);
    });
    test("em Todas as lojas, uma linha por loja", () => {
      const l = ver({ consolidado: true, minimo: lista(3, [{ fornecedor: FORN, pedido: null, itens: [item("A"), item("B"), item("B")] }]) });
      expect(l.map((x) => [x.titulo, x.sub])).toEqual([["1 item no mínimo", "O pedido para o fornecedor está pronto · Loja A"], ["2 itens no mínimo", "O pedido para o fornecedor está pronto · Loja B"]]);
    });
  });
  test("muitos nomes não viram uma lista sem fim", () => {
    expect(juntarNomes(["Ana", "Bia", "Ana", "Caio", "Duda", "Edu"])).toBe("Ana, Bia e mais 3");
  });
});

describe("vendas", () => {
  const venda = (over: any): VendaDoPainel => ({ id: "v1", created_at: "2026-01-12T14:32:00-03:00", total_amount: 156.8, type: "sale", status: "completed", payment_method: "pix", customer: null, ...over });
  test("a linha abre aquela venda", () => {
    expect(linhaDeVenda(venda({}), HOJE, false)).toEqual({ id: "v1", hora: "14:32", quem: "Venda no balcão", meio: "Pix", valor: 156.8, jeito: "paga", rota: "/vendas?venda=v1", aria: "Abrir a venda das 14:32, Venda no balcão" });
    expect(linhaDeVenda(venda({ customer: { name: "Marcela" }, type: "troca", net_amount: 0 }), HOJE, false)).toMatchObject({ quem: "Troca · Marcela", meio: "Sem diferença", valor: 0 });
    expect(linhaDeVenda(venda({ created_at: "2026-01-11T23:30:00-03:00" }), HOJE, false).hora).toBe("11/01");
  });
  test("em Todas as lojas leva a loja no endereço e no texto", () => {
    expect(linhaDeVenda(venda({ company_id: "B", company_name: "Loja Norte" }), HOJE, true)).toMatchObject({ meio: "Pix · Loja Norte", rota: "/vendas?venda=v1&loja=B" });
  });
  test("crediário diz que ainda vai entrar; troca é neutra", () => {
    expect(linhaDeVenda(venda({ payment_method: "crediario" }), HOJE, false)).toMatchObject({ jeito: "prazo", meio: "Crediário · a receber" });
    expect(linhaDeVenda(venda({ payment_method: "crediario", company_id: "B", company_name: "Loja Norte" }), HOJE, true).meio).toBe("Crediário · a receber · Loja Norte");
    expect(linhaDeVenda(venda({ type: "troca", payment_method: "crediario" }), HOJE, false).jeito).toBe("troca");
  });
  test("venda nova é só a que entra por cima", () => {
    expect(vendasQueChegaram(["a", "b"], ["n2", "n1", "a", "b"])).toEqual(["n2", "n1"]);
    expect(vendasQueChegaram(["a", "b", "c"], ["a", "c", "antiga"])).toEqual([]);
    expect(vendasQueChegaram([], ["a"])).toEqual([]);
    expect(vendasQueChegaram(["a"], ["x", "y"])).toEqual(["x", "y"]);
  });
  test("barras por hora somam o mesmo que Vendas de hoje; lista cortada não vira gráfico", () => {
    const l = [venda({ created_at: "2026-01-12T09:10:00-03:00", total_amount: "100" }), venda({ created_at: "2026-01-12T11:00:00-03:00", total_amount: 50 }), venda({ type: "troca", created_at: "2026-01-12T10:00:00-03:00", total_amount: 999 })];
    const b = barrasPorHora(l, 3, new Date("2026-01-12T12:15:00-03:00"))!;
    expect(b.barras).toEqual([{ rotulo: "9", valor: 100, atual: false }, { rotulo: "10", valor: 0, atual: false }, { rotulo: "11", valor: 50, atual: false }, { rotulo: "12", valor: 0, atual: true }]);
    expect(b.pico).toBe("9 horas");
    expect(barrasPorHora(l, 250, new Date("2026-01-12T12:15:00-03:00"))).toBeNull();
    expect(barrasPorHora([], 0, new Date("2026-01-12T12:15:00-03:00"))).toBeNull();
  });
});

describe("cabeçalho", () => {
  test("loja e dia", () => {
    expect(metaDoPainel({ loja: "Loja Aurora", consolidado: false, nLojas: 1, hoje: HOJE })).toBe("Loja Aurora · segunda, 12 de janeiro");
    expect(metaDoPainel({ loja: "", consolidado: true, nLojas: 2, hoje: HOJE })).toBe("2 lojas · segunda, 12 de janeiro");
  });
  test("a frase do dia", () => {
    const base = { valor: "R$ 742,60", n: 6, consolidado: false, nLojas: 1 };
    expect(fraseDoDia(base)).toBe("R$ 742,60 em 6 vendas hoje.");
    expect(fraseDoDia({ ...base, n: 1 })).toBe("R$ 742,60 em 1 venda hoje.");
    expect(fraseDoDia({ ...base, n: 0 })).toBe("Ainda sem vendas hoje.");
    expect(fraseDoDia({ ...base, consolidado: true, nLojas: 2 })).toBe("R$ 742,60 em 6 vendas hoje, somando as 2 lojas.");
  });
  test("pílulas de loja: só com mais de uma", () => {
    const lojas = [{ id: "A", trade_name: "Loja Centro" }, { id: "B", trade_name: "Loja Norte", is_primary: true }];
    expect(pilulasDeLoja({ consolidado: false, atual: lojas[0], nomeAtual: "Loja Centro", lojas: [lojas[0]] })).toEqual([]);
    expect(pilulasDeLoja({ consolidado: false, atual: lojas[0], nomeAtual: "Loja Centro", lojas })).toEqual([{ id: "A", nome: "Loja Centro", ativa: true }, { id: "all", nome: "Todas as lojas", ativa: false }]);
    expect(pilulasDeLoja({ consolidado: true, atual: null, nomeAtual: "", lojas })[0]).toEqual({ id: "B", nome: "Loja Norte", ativa: false });
  });
});

describe("data do comércio", () => {
  const data = (over: any): any => ({ slug: "carnaval", name: "Carnaval", description: null, intensity: 2, date: "2026-02-09", days_until: 28, is_period: false, window_before_days: 30, window_start: "", in_window: true, is_custom: false, ...over });
  test("só perto da data, e a que não foi adiada", () => {
    expect(proximaData([data({ days_until: 31 })], () => false)).toBeNull();
    expect(proximaData([data({}), data({ slug: "x", name: "Volta às aulas", days_until: 5, date: "2026-01-17" })], (c) => c.startsWith("data.x"))?.slug).toBe("carnaval");
  });
  test("textos, com artigo certo; sem a ferramenta, sem a pergunta", () => {
    expect(tituloDaData(data({}))).toBe("O Carnaval é em 28 dias");
    expect(tituloDaData(data({ name: "Páscoa", days_until: 1 }))).toBe("A Páscoa é amanhã");
    expect(tituloDaData(data({ name: "Festas Juninas", days_until: 10 }))).toBe("As Festas Juninas são em 10 dias");
    expect(comArtigo({ name: "Aniversário da loja", is_custom: true }).nome).toBe("Aniversário da loja");
    expect(textoDaData(data({}), true)).toBe("Cai em 9 de fevereiro. Quer preparar uma promoção? Você escolhe os produtos e os preços.");
    expect(textoDaData(data({}), false)).toBe("Cai em 9 de fevereiro.");
  });
});

describe("o resto", () => {
  test("aniversário e a mensagem", () => {
    expect(quandoFazAniversario(0, HOJE)).toBe("Faz aniversário hoje");
    expect(quandoFazAniversario(3, HOJE)).toBe("Faz aniversário quinta, 15/01");
    expect(mensagemDeParabens("Ana de Exemplo", "")).toBe("Oi, Ana! Feliz aniversário! Que seu novo ano seja cheio de saúde e alegria.");
  });
  test("cadastro: conta com CPF não deve CNPJ", () => {
    const perfil = { trade_name: "Loja", cpf: "1", email: "a@b.c", phone: "1", address: "x", logo_url: "y" };
    expect(faltaNoCadastro({ perfil, company: null })).toEqual([]);
    expect(textoDoCadastro(faltaNoCadastro({ perfil: { ...perfil, phone: "", address: "" }, company: null }))).toBe("Complete seu cadastro. Falta: Telefone, Endereço.");
  });
  test("sem o Painel, a primeira tela liberada", () => {
    expect(primeiraTelaLiberada(new Set(["estoque", "pdv"]))).toBe("/pdv");
    expect(primeiraTelaLiberada(new Set(["configuracoes"]))).toBe("/configuracoes");
    expect(primeiraTelaLiberada(new Set())).toBeNull();
  });
});

describe("comparação com o período de antes", () => {
  test("sobe, desce e empata; sem o número, sem selo", () => {
    expect(comparar(118, 100)).toEqual({ tom: "bom", seta: "sobe", texto: "18%" });
    expect(comparar(82, 100)).toEqual({ tom: "ruim", seta: "desce", texto: "18%" });
    expect(comparar(100.2, 100)).toEqual({ tom: "neutro", seta: null, texto: "Igual" });
    [[0, 100], [100, 0], [100, null], [100, undefined], [null, 100], [2000, 1]].forEach(([a, b]) => expect(comparar(a as any, b as any)).toBeNull());
  });
  test("contra quem, no gênero certo", () => {
    expect(periodoDeAntes("hoje", "2026-01-13")).toBe("a terça passada");
    expect(periodoDeAntes("hoje", "2026-01-10")).toBe("o sábado passado");
    expect(periodoDeAntes("hoje", "2026-01-11")).toBe("o domingo passado");
    expect(periodoDeAntes("mes", "2026-01-12")).toBe("dezembro até o dia 12");
    // 31 de dezembro contra novembro (30 dias), 30 de março contra fevereiro: o mês todo.
    expect(periodoDeAntes("mes", "2026-12-31")).toBe("novembro");
    expect(periodoDeAntes("mes", "2026-03-30")).toBe("fevereiro");
    const igual = comparar(1, 1)!; const sobe = comparar(2, 1)!;
    expect(contraQuem(sobe, "a terça passada")).toBe("contra a terça passada");
    expect(contraQuem(igual, "a terça passada")).toBe("à terça passada");
    expect(contraQuem(igual, "o sábado passado")).toBe("ao sábado passado");
    expect(contraQuem(igual, "os 7 dias antes")).toBe("aos 7 dias antes");
    expect(contraQuem(igual, "dezembro até o dia 12")).toBe("a dezembro até o dia 12");
  });
});

describe("cor do que pede atenção", () => {
  const p = (tom: any, over: any = {}): any => ({ chave: "x", tom, icone: "alerta", titulo: "", sub: "", valor: null, rota: "", ...over });
  test("o contador segue o mais grave", () => {
    expect(tomMaisGrave([p("bom"), p("atenc"), p("ruim")])).toBe("ruim");
    expect(tomMaisGrave([p("bom"), p("atenc")])).toBe("atenc");
    expect(tomMaisGrave([p("acao"), p("bom")])).toBe("acao");
  });
  test("o atalho conta as parcelas de hoje, somando as lojas", () => {
    expect(parcelasDeHoje([p("bom", { chave: "parcelas-A", n: 2 }), p("bom", { chave: "parcelas-B", n: 1 }), p("atenc", { chave: "hoje", n: 9 })])).toBe("3 vencem hoje");
    expect(parcelasDeHoje([p("bom", { chave: "parcelas", n: 1 })])).toBe("1 vence hoje");
    expect(parcelasDeHoje([p("atenc", { chave: "hoje" })])).toBeNull();
    expect(parcelasDeHoje(null)).toBeNull();
  });
  test("a melhor barra é marcada, menos quando já é a de agora", () => {
    const b = (valor: number, atual = false) => ({ rotulo: "", valor, atual });
    expect(comMelhor([b(1), b(3), b(2, true)]).map((x) => !!x.melhor)).toEqual([false, true, false]);
    expect(comMelhor([b(1), b(3, true)]).some((x) => x.melhor)).toBe(false);
    expect(comMelhor([b(0), b(0, true)]).some((x) => x.melhor)).toBe(false);
    expect(comMelhor([])).toEqual([]);
  });
  test("a contagem termina no valor certo e não passa dele", () => {
    expect(passoDaContagem(0, 742.6, 1)).toBe(742.6);
    expect(passoDaContagem(100, 200, 0)).toBe(100);
    expect(passoDaContagem(0, -50, 0.5)).toBeGreaterThan(-50);
    // Sempre centavos inteiros no meio do caminho.
    expect(String(passoDaContagem(0, 742.6, 0.33))).toMatch(/^\d+(\.\d{1,2})?$/);
  });
});
