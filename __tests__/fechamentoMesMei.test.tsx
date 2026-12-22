// Fechamento do mês do MEI (reforma 2027, F1-5, 22/12/2026)
//
// Cartão em Financeiro › Retirada, abaixo do quadro do MEI. O servidor
// entrega os números em centavos (GET /companies/:id/mei/fechamento); o app
// só desenha. Dados fictícios.

import React from "react";
import renderer, { act } from "react-test-renderer";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

var mockEstado: any = null;
var mockFechamento: Record<string, any> = {};
var mockMei: any = null;
var mockChamadas: string[] = [];

jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
var mockLargura = 1280;
jest.mock("react-native", () => {
  var rn = jest.requireActual("react-native");
  return { ...rn, useWindowDimensions: function () { return { width: mockLargura, height: 800, scale: 1, fontScale: 1 }; } };
});
jest.mock("@/stores/auth", () => ({
  useAuthStore: function (selector: any) {
    return typeof selector === "function" ? selector(mockEstado) : mockEstado;
  },
}));
jest.mock("@/hooks/useCompanyProfile", () => ({
  useCompanyProfile: function () { return { profile: { legal_name: "Loja Fictícia ME", cnpj: "11222333000181" }, isLoading: false }; },
}));
jest.mock("@/services/api", () => ({
  request: jest.fn(async (url: string) => {
    mockChamadas.push(url);
    if (url.indexOf("/mei/fechamento") >= 0) {
      var m = url.match(/ano=(\d{4})/);
      var r = mockFechamento[m ? m[1] : "atual"];
      if (r instanceof Error) throw r;
      return r;
    }
    if (url.indexOf("/obligations/mei") >= 0) return mockMei;
    throw new Error("404");
  }),
}));

import { FechamentoMesMei } from "@/components/screens/financeiro/FechamentoMesMei";
import { TabRetirada } from "@/components/screens/financeiro/TabRetirada";
import { linhasDoMes, pct, reais, type MesDoFechamento } from "@/utils/fechamentoMei";
import { linhasDoPdf, nomeDoPdf } from "@/utils/fechamentoMeiPdf";

// ── fixtures (centavos) ─────────────────────────────────────────────────
function mesCheio(over: Partial<MesDoFechamento> = {}): MesDoFechamento {
  return {
    mes: "2027-01", fechado: true, ate: "2027-01-31",
    total: 748000, vendas: 47,
    com_nota: { total: 692000, vendas: 41, mercadoria: 587000, servico: 105000 },
    sem_nota: { total: 56000, vendas: 6, pf: { total: 48000, mercadoria: 35000, servico: 13000 }, empresa: 8000 },
    para_empresa: { total: 234000, vendas: 5, com_nota: 4 },
    ...over,
  };
}
var FEV: MesDoFechamento = mesCheio({
  mes: "2027-02", fechado: false, ate: "2027-02-22", total: 392000, vendas: 22,
  com_nota: { total: 361000, vendas: 20, mercadoria: 300000, servico: 61000 },
  sem_nota: { total: 31000, vendas: 2, pf: { total: 31000, mercadoria: 31000, servico: 0 }, empresa: 0 },
  para_empresa: { total: 0, vendas: 0, com_nota: 0 },
});
function vazio(mes: string, fechado = true, ate = "2027-01-31"): MesDoFechamento {
  return {
    mes, fechado, ate, total: 0, vendas: 0,
    com_nota: { total: 0, vendas: 0, mercadoria: 0, servico: 0 },
    sem_nota: { total: 0, vendas: 0, pf: { total: 0, mercadoria: 0, servico: 0 }, empresa: 0 },
    para_empresa: { total: 0, vendas: 0, com_nota: 0 },
  };
}
function ano2027(meses: MesDoFechamento[]) {
  var tot = meses.reduce(function (a, m) { return { total: a.total + m.total, vendas: a.vendas + m.vendas, com_nota: a.com_nota + m.com_nota.total, sem_nota: a.sem_nota + m.sem_nota.total }; }, { total: 0, vendas: 0, com_nota: 0, sem_nota: 0 });
  return { e_mei: true, company_id: "empresa-1", ano: 2027, hoje: "2027-02-22", unidade: "centavos", meses: meses, no_ano: tot };
}

// ── render ──────────────────────────────────────────────────────────────
function texto(node: any): string {
  if (node == null || node === false) return "";
  if (typeof node === "string") return node;
  if (typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(texto).join(" ");
  return texto(node.children);
}

async function esperar() {
  await act(async function () { await new Promise(function (r) { setTimeout(r, 0); }); });
  await act(async function () { await new Promise(function (r) { setTimeout(r, 0); }); });
}

async function montar(el: React.ReactElement) {
  var qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  var tree: any;
  await act(async function () {
    tree = renderer.create(<QueryClientProvider client={qc}>{el}</QueryClientProvider>);
  });
  await esperar();
  return tree;
}

function porId(tree: any, id: string) {
  return tree.root.findAll(function (n: any) { return n.props && n.props.testID === id && typeof n.type !== "string"; })[0]
    || tree.root.findAll(function (n: any) { return n.props && n.props.testID === id; })[0];
}
function temId(tree: any, id: string): boolean {
  return tree.root.findAll(function (n: any) { return n.props && n.props.testID === id; }).length > 0;
}
async function tocar(tree: any, id: string) {
  var n = porId(tree, id);
  await act(async function () { n.props.onPress(); });
  await esperar();
}

function larguraDaTela(w: number) { mockLargura = w; }
function achatar(style: any): any {
  var lista: any[] = ([] as any[]).concat(style).filter(Boolean);
  return lista.reduce(function (acc: any, x: any) { return Object.assign(acc, x); }, {});
}

beforeEach(function () {
  mockEstado = { company: { id: "empresa-1", tax_regime: "mei", trade_name: "Loja Fictícia" }, token: "t", isDemo: false, consolidatedView: false };
  mockFechamento = { atual: ano2027([mesCheio(), FEV]) };
  mockMei = null;
  mockChamadas = [];
  larguraDaTela(1280);
});

describe("FechamentoMesMei", () => {
  test("mês fechado: todos os grupos, a soma fecha e a lista do ano com 'No ano'", async () => {
    var tree = await montar(<FechamentoMesMei />);
    expect(temId(tree, "fechamento-mei")).toBe(true);
    var t = texto(tree.toJSON());
    expect(t).toContain("Fechamento do mês");
    expect(t).toContain("Quanto sua loja vendeu no mês, com nota fiscal e sem nota.");
    // abre no mês fechado mais recente
    expect(texto(porId(tree, "fechamento-mei-seletor"))).toContain("Janeiro de 2027");
    expect(t).toContain("Mês fechado");
    // total
    var total = texto(porId(tree, "fechamento-mei-grupo-total"));
    expect(total).toContain("Total vendido");
    expect(total).toContain("R$ 7.480,00");
    expect(total).toContain("47 vendas");
    expect(t).toContain("Com nota fiscal · 92,5%");
    expect(t).toContain("Sem nota · 7,5%");
    // com nota
    var com = texto(porId(tree, "fechamento-mei-grupo-com-nota"));
    expect(com).toContain("R$ 6.920,00");
    expect(com).toContain("Mercadoria");
    expect(com).toContain("R$ 5.870,00");
    expect(com).toContain("R$ 1.050,00");
    // sem nota: pessoa física (mercadoria e serviço) e empresa
    var sem = texto(porId(tree, "fechamento-mei-grupo-sem-nota"));
    ["R$ 560,00", "Para pessoa física", "R$ 480,00", "R$ 350,00", "R$ 130,00", "Para empresa", "R$ 80,00"].forEach(function (x) { expect(sem).toContain(x); });
    // recorte à parte
    var emp = texto(porId(tree, "fechamento-mei-grupo-empresa"));
    expect(emp).toContain("Vendas para empresa");
    expect(emp).toContain("Já contadas nas linhas acima.");
    expect(emp).toContain("R$ 2.340,00");
    expect(emp).toContain("5 vendas · 4 com nota");
    // PDF só no mês fechado
    expect(texto(porId(tree, "fechamento-mei-pdf"))).toContain("Gerar PDF de janeiro");
    // lista do ano
    var lista = texto(porId(tree, "fechamento-mei-ano"));
    expect(lista).toContain("Mês a mês · 2027");
    expect(lista).toContain("Janeiro");
    expect(lista).toContain("Fevereiro");
    expect(lista).toContain("até 22/02");
    expect(texto(porId(tree, "fechamento-mei-no-ano"))).toContain("11.400,00");
    expect(texto(porId(tree, "fechamento-mei-no-ano"))).toContain("10.530,00");
    expect(texto(porId(tree, "fechamento-mei-no-ano"))).toContain("870,00");
    expect(lista).not.toContain("Março");
    expect(lista).toContain("Valores em reais. Os meses que ainda não chegaram não aparecem.");
  });

  test("as somas do mês fecham (o que o cartão desenha)", () => {
    var m = mesCheio();
    expect(m.com_nota.total + m.sem_nota.total).toBe(m.total);
    expect(m.com_nota.mercadoria + m.com_nota.servico).toBe(m.com_nota.total);
    expect(m.sem_nota.pf.mercadoria + m.sem_nota.pf.servico + m.sem_nota.empresa).toBe(m.sem_nota.total);
    expect(pct(m.com_nota.total, m.total)).toBe("92,5%");
    expect(pct(21, 100)).toBe("21%");
    expect(reais(748000)).toBe("R$ 7.480,00");
    expect(linhasDoMes(m).map(function (l) { return l.rotulo; })).toEqual([
      "Total vendido", "Com nota fiscal", "Mercadoria", "Serviço", "Sem nota",
      "Para pessoa física", "Mercadoria", "Serviço", "Para empresa", "Vendas para empresa",
    ]);
  });

  test("mês corrente: 'Até 22/02', 'Total vendido até hoje' e sem botão de PDF", async () => {
    var tree = await montar(<FechamentoMesMei />);
    await tocar(tree, "fechamento-mei-proximo");
    expect(texto(porId(tree, "fechamento-mei-seletor"))).toContain("Fevereiro de 2027");
    expect(texto(porId(tree, "fechamento-mei-estado"))).toBe("Até 22/02");
    expect(texto(porId(tree, "fechamento-mei-grupo-total"))).toContain("Total vendido até hoje");
    expect(texto(porId(tree, "fechamento-mei-grupo-total"))).toContain("R$ 3.920,00");
    expect(temId(tree, "fechamento-mei-pdf")).toBe(false);
    // não passa do mês corrente
    expect(porId(tree, "fechamento-mei-proximo").props.disabled).toBe(true);
  });

  test("toque numa linha do ano troca o mês do resumo", async () => {
    var tree = await montar(<FechamentoMesMei />);
    await tocar(tree, "fechamento-mei-linha-2027-02");
    expect(texto(porId(tree, "fechamento-mei-seletor"))).toContain("Fevereiro de 2027");
  });

  test("mês sem vendas: 'Sem vendas em janeiro.', sem barra, grupos nem PDF; '—' na lista", async () => {
    mockFechamento = { atual: ano2027([vazio("2027-01"), FEV]) };
    var tree = await montar(<FechamentoMesMei />);
    expect(texto(porId(tree, "fechamento-mei-vazio"))).toBe("Sem vendas em janeiro.");
    expect(temId(tree, "fechamento-mei-grupo-total")).toBe(false);
    expect(temId(tree, "fechamento-mei-grupo-com-nota")).toBe(false);
    expect(temId(tree, "fechamento-mei-grupo-sem-nota")).toBe(false);
    expect(temId(tree, "fechamento-mei-pdf")).toBe(false);
    expect(texto(porId(tree, "fechamento-mei-linha-2027-01"))).toContain("—");
  });

  test("seta para trás vai ao ano anterior e busca aquele ano (mesma tela, mesma conta)", async () => {
    var dez = mesCheio({ mes: "2026-12", ate: "2026-12-31", total: 515000, vendas: 33,
      com_nota: { total: 108150, vendas: 7, mercadoria: 108150, servico: 0 },
      sem_nota: { total: 406850, vendas: 26, pf: { total: 406850, mercadoria: 406850, servico: 0 }, empresa: 0 },
      para_empresa: { total: 0, vendas: 0, com_nota: 0 } });
    var meses2026 = Array.from({ length: 11 }, function (_, i) { return vazio("2026-" + String(i + 1).padStart(2, "0")); }).concat([dez]);
    mockFechamento["2026"] = { ...ano2027(meses2026), ano: 2026 };
    var tree = await montar(<FechamentoMesMei />);
    await tocar(tree, "fechamento-mei-anterior");
    expect(mockChamadas.some(function (u) { return /mei\/fechamento\?ano=2026$/.test(u); })).toBe(true);
    expect(texto(porId(tree, "fechamento-mei-seletor"))).toContain("Dezembro de 2026");
    var t = texto(tree.toJSON());
    expect(t).toContain("Com nota fiscal · 21%");
    expect(t).toContain("Sem nota · 79%");
    expect(texto(porId(tree, "fechamento-mei-ano"))).toContain("Mês a mês · 2026");
  });

  test("trocas e devoluções: linha própria no mês, na lista e no PDF; a soma fecha à vista", async () => {
    // janeiro: vendas 7.480,00 e uma devolução de 50,00 (o total do Painel é 7.430,00)
    var jan = mesCheio({ total: 743000, trocas: -5000 });
    var r: any = ano2027([jan, FEV]);
    r.no_ano.total = 743000 + 392000;
    r.no_ano.trocas = -5000;
    mockFechamento = { atual: r };
    var tree = await montar(<FechamentoMesMei />);
    var grupo = porId(tree, "fechamento-mei-grupo-trocas");
    expect(texto(grupo)).toContain("Trocas e devoluções");
    expect(texto(grupo)).toContain("-R$ 50,00");
    expect(jan.com_nota.total + jan.sem_nota.total + (jan.trocas || 0)).toBe(jan.total);
    expect(texto(porId(tree, "fechamento-mei-linha-2027-01"))).toContain("-50,00");
    expect(texto(porId(tree, "fechamento-mei-linha-2027-02"))).toContain("—");
    expect(texto(porId(tree, "fechamento-mei-no-ano"))).toContain("-50,00");
    var ids = linhasDoMes(jan).map(function (l) { return l.id; });
    expect(ids.indexOf("trocas")).toBe(ids.indexOf("sem-empresa") + 1);
    // sem troca: nem grupo, nem linha, nem coluna
    expect(linhasDoMes(mesCheio()).some(function (l) { return l.id === "trocas"; })).toBe(false);
    larguraDaTela(375);
    var cel = await montar(<FechamentoMesMei />);
    expect(texto(porId(cel, "fechamento-mei-linha-2027-01"))).toContain("Trocas e devoluções -50,00");
  });

  test("sem trocas no ano: a lista não ganha a coluna", async () => {
    var tree = await montar(<FechamentoMesMei />);
    expect(texto(tree.toJSON())).not.toContain("Trocas");
  });

  test("'Como contamos' abre o texto P9", async () => {
    var tree = await montar(<FechamentoMesMei />);
    expect(temId(tree, "fechamento-mei-como-texto")).toBe(false);
    await tocar(tree, "fechamento-mei-como");
    var t = texto(porId(tree, "fechamento-mei-como-texto"));
    expect(t).toContain("Contamos as vendas concluídas no mês, pela data da venda. Venda a prazo entra no dia da venda. Venda cancelada fica de fora. Trocas e devoluções aparecem em uma linha à parte, porque não estão ligadas a uma venda.");
    expect(t).toContain("\"Com nota fiscal\" é a venda ligada a uma nota fiscal autorizada e não cancelada. Se a nota foi rejeitada ou cancelada, a venda fica em \"Sem nota\".");
    expect(t).toContain("\"Vendas para empresa\" são as que têm CNPJ na venda ou na nota.");
  });

  test("loja fora do MEI: nada é desenhado", async () => {
    mockFechamento = { atual: { e_mei: false, ano: 2027, hoje: "2027-02-22" } };
    var tree = await montar(<FechamentoMesMei />);
    expect(tree.toJSON()).toBeNull();
  });

  test("'Todas as lojas' (consolidado): nada é desenhado e nada é buscado", async () => {
    mockEstado = { company: null, token: "t", isDemo: false, consolidatedView: true };
    var tree = await montar(<FechamentoMesMei />);
    expect(tree.toJSON()).toBeNull();
    expect(mockChamadas.some(function (u) { return u.indexOf("/mei/fechamento") >= 0; })).toBe(false);
  });

  test("backend antigo (erro): nada é desenhado", async () => {
    mockFechamento = { atual: new Error("404") };
    var tree = await montar(<FechamentoMesMei />);
    expect(tree.toJSON()).toBeNull();
  });

  test("celular: uma coluna, lista de toques de 44 px, sem depender do mouse", async () => {
    larguraDaTela(375);
    var tree = await montar(<FechamentoMesMei />);
    var linha = porId(tree, "fechamento-mei-linha-2027-01");
    var estilo = achatar(linha.props.style);
    expect(estilo.minHeight).toBeGreaterThanOrEqual(44);
    expect(texto(linha)).toContain("Com nota 6.920,00 · Sem nota 560,00");
    var seta = porId(tree, "fechamento-mei-anterior");
    var est2 = achatar(seta.props.style);
    expect(est2.minHeight).toBeGreaterThanOrEqual(44);
    expect(est2.minWidth).toBeGreaterThanOrEqual(44);
    // seletor: mês fechado sem o rótulo (não cabe com as setas); em andamento, "Até dd/mm"
    expect(porId(tree, "fechamento-mei-estado")).toBeUndefined();
    await tocar(tree, "fechamento-mei-proximo");
    expect(texto(porId(tree, "fechamento-mei-estado"))).toBe("Até 22/02");
    // nada de onHover / onMouseEnter no cartão
    var comHover = tree.root.findAll(function (n: any) { return n.props && (n.props.onHoverIn || n.props.onMouseEnter); });
    expect(comHover).toHaveLength(0);
  });

  test("PDF de janeiro: repete as linhas do mês na mesma ordem, com a divisão de 'Sem nota'", async () => {
    var corpo: any[] = [];
    var salvo: string[] = [];
    function falso(): any {
      return new Proxy(function () {}, {
        get: function (_t, k) {
          if (k === "internal") return { pageSize: { getWidth: function () { return 210; }, getHeight: function () { return 297; } } };
          if (k === "getTextWidth") return function () { return 10; };
          if (k === "getNumberOfPages") return function () { return 1; };
          if (k === "save") return function (n: string) { salvo.push(n); };
          return function () { return undefined; };
        },
      });
    }
    var lib = async function () {
      return {
        jsPDF: function () { return falso(); } as any,
        autoTable: function (_doc: any, opts: any) { corpo = opts.body; },
      };
    };
    var tree = await montar(<FechamentoMesMei bibliotecaPdf={lib} />);
    await tocar(tree, "fechamento-mei-pdf");
    expect(salvo).toEqual(["fechamento-janeiro-2027.pdf"]);
    expect(corpo.map(function (l) { return l[0].trim(); })).toEqual([
      "Total vendido", "Com nota fiscal", "Mercadoria", "Servi\u00e7o", "Sem nota",
      "Para pessoa f\u00edsica", "Mercadoria", "Servi\u00e7o", "Para empresa", "Vendas para empresa",
    ]);
    expect(corpo[5][1]).toBe("R$ 480,00");
    expect(corpo[8][1]).toBe("R$ 80,00");
    expect(nomeDoPdf(FEV)).toBe("fechamento-fevereiro-2027.pdf");
  });

  test("nenhuma frase sobre a nota do mês: nem no cartão, nem no PDF", async () => {
    var tree = await montar(<FechamentoMesMei />);
    await tocar(tree, "fechamento-mei-como");
    var t = texto(tree.toJSON()).toLowerCase();
    await tocar(tree, "fechamento-mei-proximo");
    t += " " + texto(tree.toJSON()).toLowerCase();
    t += " " + linhasDoPdf(mesCheio()).map(function (l) { return l.join(" "); }).join(" ").toLowerCase();
    ["nota do mês", "uma nota só", "nota única", "imposto", "declaração anual"].forEach(function (x) {
      expect(t).not.toContain(x);
    });
  });
});

describe("Retirada: o cartão fica logo abaixo do quadro do MEI", () => {
  test("MEI com uma loja: quadro do MEI e, embaixo, o fechamento do mês", async () => {
    mockMei = { company_id: "empresa-1", e_mei: true, ano: 2027, hoje: "2027-02-22", numeros: { ano: 2027 }, limite: { valor: 110000, anual: 110000 }, boleto: { ano: 2027, inss: null, icms: 1, iss: 0, cbs_ibs: 1, parte_conhecida: 2, total: null, boleto_confirmado: false }, faturamento_do_ano: 11400, situacao: null };
    var tree = await montar(<TabRetirada transactions={[]} hideHeading />);
    var t = texto(tree.toJSON());
    var iQuadro = t.indexOf("MEI - Informações importantes");
    var iCartao = t.indexOf("Fechamento do mês");
    expect(iQuadro).toBeGreaterThanOrEqual(0);
    expect(iCartao).toBeGreaterThan(iQuadro);
  });

  test("'Todas as lojas': a Retirada não desenha o cartão", async () => {
    mockEstado = { company: null, token: "t", isDemo: false, consolidatedView: true };
    var tree = await montar(<TabRetirada transactions={[]} hideHeading />);
    expect(temId(tree, "fechamento-mei")).toBe(false);
  });
});
