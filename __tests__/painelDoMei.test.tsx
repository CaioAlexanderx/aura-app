// ============================================================
// F1-3 — Painel do MEI (aprovado pelo Caio em 21/12/2026)
//
// Segura o que tem que ser verdade:
//  · só a loja MEI em tela troca a linha de 7 dias pelo ano; loja fora do
//    MEI, consolidado (limite é por CNPJ) e demonstração ficam como hoje;
//  · o acumulado sai dos 12 meses do servidor e fecha com o faturamento; o
//    rótulo é "MEI 2026 · R$ 52.900 de R$ 81.000 · 65%" (percentual para
//    baixo, sem casa); limite e percentual vêm do servidor;
//  · a cor vem do alert_level: branco, creme, âmbar, laranja; sem vermelho;
//  · com o olho fechado somem valor, percentual e curva; ficam teto e limite;
//  · o toque abre o Financeiro em Retirada só com acesso ao Financeiro;
//  · a faixa da nota fiscal liga em 28/12 (Brasília) e "Agora não" esconde
//    por 7 dias, por empresa; estados a, b, c e d;
//  · o quadro do MEI na Retirada aparece mesmo sem receita no mês.
// Valores de exemplo; nenhuma loja real.
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("@/components/OlhoValores", () => ({ OlhoValores: () => null }));
const mockPush = jest.fn();
jest.mock("expo-router", () => ({
  router: { push: (...a: any[]) => mockPush(...a) },
  useRouter: () => ({ push: mockPush }),
  useLocalSearchParams: () => ({}),
}));
const mockToast = { success: jest.fn(), error: jest.fn(), info: jest.fn() };
jest.mock("@/components/Toast", () => ({ toast: { success: (...a: any[]) => mockToast.success(...a), error: (...a: any[]) => mockToast.error(...a), info: (...a: any[]) => mockToast.info(...a) } }));
const mockAbrirLink = jest.fn();
jest.mock("@/components/nfse/nfseAcoes", () => ({ abrirLink: (...a: any[]) => mockAbrirLink(...a) }));

// Servidor de mentira: perfil, números do MEI, prontidão da NFC-e e config.
let mockPerfil: any = { tax_regime: "mei" };
let mockMei: any = null;
let mockProntidao: any = null;
const mockRequest = jest.fn(async (rota: string, _o?: any): Promise<any> => {
  if (rota.endsWith("/profile")) return mockPerfil;
  if (rota.endsWith("/obligations/mei")) return mockMei;
  if (rota.endsWith("/nfce/ativacao")) {
    if (mockProntidao instanceof Error) throw mockProntidao;
    return mockProntidao;
  }
  if (rota.endsWith("/nfce/config")) return { config: {} };
  return null;
});
jest.mock("@/services/api", () => ({
  request: (...a: any[]) => (mockRequest as any)(...a),
  companiesApi: { getProfile: (id: string) => (mockRequest as any)("/companies/" + id + "/profile") },
}));

const mockRefreshMe = jest.fn(async () => { });
let mockAuth: any;
jest.mock("@/stores/auth", () => ({
  useAuthStore: Object.assign(
    function (selector: any) { return typeof selector === "function" ? selector(mockAuth) : mockAuth; },
    { getState: () => mockAuth },
  ),
}));

import { HeroCard } from "@/components/screens/dashboard/HeroCard";
import { FaixaNotaFiscalMei } from "@/components/screens/dashboard/FaixaNotaFiscalMei";
import { TabRetirada } from "@/components/screens/financeiro/TabRetirada";
import { usePainelMei, type PainelMei } from "@/hooks/usePainelMei";
import { useValoresOcultosStore } from "@/stores/valoresOcultos";
import { meiDoServidor } from "@/utils/meiNumeros";
import {
  COR_DO_ALERTA, FAIXA_DA_NOTA_DESDE, ROTA_DO_QUADRO_MEI, acumuladoDoAno, adiarFaixa, chaveDoAgoraNao, corDoAlerta,
  desenhoDoMei, estadoDaFaixa, faixaAdiada, faixaDaNotaLigada, graficoDoMei, rotaDoGraficoMei, rotuloDoMei, type GraficoMei,
  REGRA_DA_NOTA_DESDE, tituloDaRegraDaNota,
} from "@/utils/painelMei";

// ── dados ─────────────────────────────────────────────────────
// Dezembro de 2026: R$ 52.900 de R$ 81.000 (65,3%), nível "info" (creme).
const MESES_2026 = [3100, 3300, 4200, 3900, 5100, 4100, 3800, 5000, 4400, 5600, 4600, 5800];
function respostaMei(over: any = {}) {
  return {
    company_id: "loja-1", regime: "mei", e_mei: true, ano: 2026, hoje: "2026-12-21",
    numeros: { ano: 2026, limite: 81000, inss: 81.05, cbs_ibs: 0 },
    atividade: "comercio",
    boleto: { ano: 2026, atividade: "comercio", inss: 81.05, icms: 1, iss: 0, cbs_ibs: 0, parte_conhecida: 1, total: 82.05, boleto_confirmado: true },
    limite: { valor: 81000, anual: 81000, proporcional: false, meses_de_atividade: 12, alertas_pct: [60, 80, 100] },
    faturamento_do_ano: 52900,
    faturamento_por_mes: MESES_2026,
    situacao: { used_pct: 65.3, alert_level: "info", faixa: "dentro_do_limite", mensagem: "Você já usou 65% do limite do MEI deste ano." },
    ...over,
  };
}
const grafico = (over: any = {}) => graficoDoMei(meiDoServidor(respostaMei(over))) as GraficoMei;

const CHAVES = ["cnpj", "certificado", "ie", "endereco", "csc", "numeracao", "teste"];
function prontidao(over: any = {}, ie: any = { pronto: true, motivo: null }) {
  return {
    empresa: { id: "loja-1", nome: "Loja de Exemplo", cnpj: null, uf: "SP", estado: "São Paulo", mei: true },
    situacao: "em_preparo", caminho: "propria", pode_configurar: true,
    itens: CHAVES.map((chave) => (chave === "ie" ? { chave, bloqueado: false, ...ie } : { chave, pronto: false, bloqueado: false, motivo: null })),
    prontos: 0, total: 7, dados: {}, certificado: null, csc: null, producao_liberada: false, numeracao: null,
    teste: null, pede_teste_novo: false, ambiente: null, emissao_automatica: false, ativada_em: null, pedido: null,
    ...over,
  };
}

// ── ajudantes de tela ─────────────────────────────────────────
function texto(n: any): string {
  if (n == null || n === false) return "";
  if (typeof n === "string" || typeof n === "number") return String(n);
  if (Array.isArray(n)) return n.map(texto).join("");
  return texto(n.children);
}
const tela = (t: renderer.ReactTestRenderer) => texto(t.toJSON());
const porId = (t: renderer.ReactTestRenderer, id: string) => t.root.findAll((n) => n.props?.testID === id && typeof n.type !== "string")[0];
const tem = (t: renderer.ReactTestRenderer, id: string) => !!porId(t, id);
const respira = () => new Promise((r) => setTimeout(r, 0));
async function tocar(t: renderer.ReactTestRenderer, id: string) {
  const alvo = t.root.findAll((n) => n.props?.testID === id && typeof n.props.onPress === "function")[0];
  if (!alvo) throw new Error("sem botão " + id);
  await act(async () => { alvo.props.onPress(); });
  await act(async () => { await respira(); });
}
function svgDe(t: renderer.ReactTestRenderer, id: string) {
  return t.root.findAll((n) => n.type === "path" || n.type === "circle" || n.type === "line").filter((n) => n.props["data-testid"] === id);
}

async function montar(el: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  let t!: renderer.ReactTestRenderer;
  await act(async () => { t = renderer.create(<QueryClientProvider client={qc}>{el}</QueryClientProvider>); });
  for (let i = 0; i < 4; i++) await act(async () => { await respira(); });
  return t;
}

beforeEach(() => {
  mockPush.mockReset();
  mockAbrirLink.mockReset();
  mockRequest.mockClear();
  mockRefreshMe.mockClear();
  mockToast.error.mockReset();
  mockPerfil = { tax_regime: "mei" };
  mockMei = respostaMei();
  mockProntidao = prontidao();
  mockAuth = { company: { id: "loja-1", name: "Loja de Exemplo" }, token: "t", isDemo: false, consolidatedView: false, refreshMe: mockRefreshMe, updateCompany: jest.fn() };
  useValoresOcultosStore.setState({ ocultos: false });
  try { localStorage.clear(); } catch { /* sem storage */ }
});

// ── 1. quem vê: MEI x não MEI x consolidado ────────────────────
function Sonda({ onValor }: { onValor: (v: PainelMei) => void }) {
  onValor(usePainelMei());
  return null;
}
async function painel(): Promise<PainelMei> {
  let ultimo: PainelMei | null = null;
  await montar(<Sonda onValor={(v) => { ultimo = v; }} />);
  return ultimo as unknown as PainelMei;
}

describe("quem vê o ano (usePainelMei)", () => {
  test("loja MEI: o ano do servidor, depois de revalidar o /auth/me", async () => {
    const r = await painel();
    expect(mockRefreshMe).toHaveBeenCalled();
    expect(r.ehMei).toBe(true);
    expect(r.grafico).toMatchObject({ ano: 2026, faturamento: 52900, limite: 81000, mesAtual: 11, mesInicio: 0 });
    expect(mockRequest.mock.calls.some(([rota]) => String(rota).endsWith("/obligations/mei"))).toBe(true);
  });

  test("loja fora do MEI: a linha de hoje, sem buscar os números do MEI", async () => {
    mockPerfil = { tax_regime: "simples_nacional" };
    const r = await painel();
    expect(r).toMatchObject({ ehMei: false, grafico: null });
    expect(mockRequest.mock.calls.some(([rota]) => String(rota).endsWith("/obligations/mei"))).toBe(false);
  });

  test("todas as lojas (consolidado): não soma, fica a linha de hoje", async () => {
    mockAuth = { ...mockAuth, consolidatedView: true, company: null };
    const r = await painel();
    expect(r).toMatchObject({ ehMei: false, grafico: null });
    expect(mockRequest.mock.calls.some(([rota]) => String(rota).endsWith("/obligations/mei"))).toBe(false);
  });

  test("demonstração: a linha de hoje", async () => {
    mockAuth = { ...mockAuth, isDemo: true };
    expect(await painel()).toMatchObject({ ehMei: false, grafico: null });
  });

  test("o servidor diz que não é MEI: vale o servidor", async () => {
    mockMei = respostaMei({ e_mei: false, faturamento_do_ano: null, faturamento_por_mes: null, situacao: null });
    expect(await painel()).toMatchObject({ ehMei: false, grafico: null });
  });

  test("servidor sem os 12 meses (backend antigo): MEI, mas a linha de hoje", async () => {
    mockMei = respostaMei({ faturamento_por_mes: undefined });
    expect(await painel()).toMatchObject({ ehMei: true, grafico: null });
    // Nunca zero no lugar de número que não chegou.
    expect(graficoDoMei(meiDoServidor(respostaMei({ faturamento_por_mes: [1, 2, 3] })))).toBeNull();
  });
});

// ── 2. acumulado e rótulo ─────────────────────────────────────
describe("acumulado do ano e rótulo", () => {
  test("acumulado mês a mês fecha com o faturamento do ano", () => {
    const g = grafico();
    const ac = acumuladoDoAno(g);
    expect(ac).toHaveLength(12);
    expect(ac[0]).toEqual([0, 3100]);
    expect(ac[1]).toEqual([1, 6400]);
    expect(ac[11]).toEqual([11, 52900]);
  });

  test("rótulo: MEI 2026 · R$ 52.900 de R$ 81.000 · 65% (percentual para baixo)", () => {
    expect(rotuloDoMei(grafico())).toEqual({ titulo: "MEI 2026", valor: "R$ 52.900", limite: "de R$ 81.000", pct: "65%" });
    // 99,9% fica 99%, nunca 100%.
    expect(rotuloDoMei({ ano: 2027, faturamento: 109890.5, limite: 110000, usadoPct: 99.9 }).pct).toBe("99%");
  });

  test("meses que não chegaram ficam fora da curva; janeiro é só o ponto", () => {
    const jun = grafico({ hoje: "2026-06-10", faturamento_do_ano: 23700, faturamento_por_mes: [3100, 3300, 4200, 3900, 5100, 4100, 0, 0, 0, 0, 0, 0] });
    expect(acumuladoDoAno(jun).map((p) => p[0])).toEqual([0, 1, 2, 3, 4, 5]);
    const jan = grafico({ ano: 2027, hoje: "2027-01-01", faturamento_do_ano: 0, faturamento_por_mes: Array(12).fill(0), situacao: { used_pct: 0, alert_level: null } });
    const d = desenhoDoMei(jan);
    expect(d.linha).toBeNull();
    expect(d.ponto.x).toBe(4);
  });

  test("loja aberta em julho: começa no mês da abertura, limite proporcional do servidor", () => {
    const g = grafico({
      ano: 2027, hoje: "2027-10-05", faturamento_do_ano: 23100,
      faturamento_por_mes: [0, 0, 0, 0, 0, 0, 4000, 6000, 6100, 7000, 0, 0],
      limite: { valor: 55000.02, anual: 110000, proporcional: true, meses_de_atividade: 6 },
      situacao: { used_pct: 42, alert_level: null },
    });
    expect(g.mesInicio).toBe(6);
    expect(acumuladoDoAno(g)[0]).toEqual([6, 4000]);
    expect(rotuloDoMei(g)).toMatchObject({ valor: "R$ 23.100", limite: "de R$ 55.000", pct: "42%" });
  });

  test("acima do limite a escala acompanha o valor; o teto fica abaixo do ponto", () => {
    const g = grafico({ faturamento_do_ano: 97200, faturamento_por_mes: [8100, 8100, 8100, 8100, 8100, 8100, 8100, 8100, 8100, 8100, 8100, 8100], situacao: { used_pct: 120, alert_level: "critical" } });
    const d = desenhoDoMei(g);
    expect(d.ponto.y).toBeLessThan(d.yLimite);
    expect(d.ponto.y).toBeGreaterThan(0);
  });
});

// ── 3. cor pelo alert_level ───────────────────────────────────
describe("cor pelo alert_level do servidor", () => {
  test("branco, creme, âmbar, laranja; sem vermelho", () => {
    expect(corDoAlerta(null)).toBe("#ffffff");
    expect(corDoAlerta("info")).toBe("#fde68a");
    expect(corDoAlerta("warning")).toBe("#fbbf24");
    expect(corDoAlerta("critical")).toBe("#fb923c");
    expect(Object.values(COR_DO_ALERTA)).not.toContain("#ef4444");
  });

  test.each([
    [null, "#ffffff"],
    ["info", "#fde68a"],
    ["warning", "#fbbf24"],
    ["critical", "#fb923c"],
  ])("no cartão: %s pinta a curva e o percentual de %s", async (nivel, cor) => {
    const g = grafico({ situacao: { used_pct: 65.3, alert_level: nivel } });
    const t = await montar(<HeroCard net={3180} sparkNet={[1, 2, 3]} revenue={9740} expenses={6560} mei={g} />);
    expect(svgDe(t, "grafico-mei-curva")[0].props.stroke).toBe(cor);
    const pct = t.root.findAll((n) => n.props?.testID === "grafico-mei-pct")[0];
    expect(JSON.stringify(pct.props.style)).toContain(cor);
  });
});

// ── 4. cartão principal ───────────────────────────────────────
describe("HeroCard", () => {
  test("MEI: o ano no lugar da linha de 7 dias, só números", async () => {
    const t = await montar(<HeroCard net={3180} sparkNet={[1, 2, 3, 4, 5, 6, 7]} revenue={9740} expenses={6560} mei={grafico()} onAbrirMei={() => { }} />);
    expect(tem(t, "hero-mei")).toBe(true);
    expect(t.root.findAll((n) => n.type === "path").length).toBeGreaterThan(0);
    const g = tela(t);
    expect(g).toContain("MEI 2026");
    expect(g).toContain("R$ 52.900 de R$ 81.000");
    expect(g).toContain("65%");
    expect(g).toContain("jan");
    expect(g).toContain("dez");
    // Nenhuma frase: a mensagem do limite fica no Financeiro.
    expect(g).not.toContain("Você já usou");
  });

  test("sem MEI: a linha de hoje", async () => {
    const t = await montar(<HeroCard net={3180} sparkNet={[1, 2, 3]} revenue={9740} expenses={6560} />);
    expect(tem(t, "hero-mei")).toBe(false);
    expect(tela(t)).not.toContain("MEI");
  });

  test("olho fechado: somem valor, percentual e curva; ficam o teto e o limite", async () => {
    useValoresOcultosStore.setState({ ocultos: true });
    const t = await montar(<HeroCard net={3180} revenue={9740} expenses={6560} mei={grafico()} />);
    const g = tela(t);
    expect(g).not.toContain("52.900");
    expect(g).not.toContain("65%");
    expect(g).toContain("R$ •••• de R$ 81.000");
    expect(svgDe(t, "grafico-mei-curva")).toHaveLength(0);
    expect(svgDe(t, "grafico-mei-ponto")).toHaveLength(0);
    expect(svgDe(t, "grafico-mei-teto")).toHaveLength(1);
  });
});

// ── 5. toque leva ao Financeiro só com acesso ─────────────────
describe("toque no gráfico", () => {
  test("com o Financeiro: abre Retirada no quadro do MEI, com a setinha", async () => {
    expect(rotaDoGraficoMei(new Set(["painel", "financeiro"]))).toBe(ROTA_DO_QUADRO_MEI);
    expect(ROTA_DO_QUADRO_MEI).toBe("/financeiro/retirada?quadro=mei");
    const abrir = jest.fn();
    const t = await montar(<HeroCard net={1} mei={grafico()} onAbrirMei={abrir} />);
    expect(t.root.findAll((n) => (n.type as any) === "Icon" && n.props.name === "chevron_right")).toHaveLength(1);
    await tocar(t, "grafico-mei");
    expect(abrir).toHaveBeenCalledTimes(1);
  });

  test("sem o Financeiro: não clicável e sem a setinha", async () => {
    expect(rotaDoGraficoMei(new Set(["painel", "pdv"]))).toBeNull();
    const t = await montar(<HeroCard net={1} mei={grafico()} />);
    const alvo = t.root.findAll((n) => n.props?.testID === "grafico-mei" && typeof n.props.onPress === "function");
    expect(alvo).toHaveLength(0);
    expect(t.root.findAll((n) => (n.type as any) === "Icon" && n.props.name === "chevron_right")).toHaveLength(0);
  });

  test("o Painel liga o toque pela regra do acesso e mostra o cartão do MEI com o mês zerado", () => {
    const fs = require("fs");
    const path = require("path");
    const src = fs.readFileSync(path.join(__dirname, "..", "app", "(tabs)", "index.tsx"), "utf8");
    expect(src).toContain("rotaDoGraficoMei(visibleMods)");
    expect(src).toContain("mei={painelMei.grafico}");
    expect(src).toContain("{isEmpty && painelMei.grafico && cartaoPrincipal}");
  });
});

// ── 6. faixa da nota fiscal ───────────────────────────────────
const ANTES = new Date("2026-12-27T23:59:00-03:00");
const DEPOIS = new Date("2026-12-28T00:00:00-03:00");

describe("faixa da nota fiscal: data e Agora não", () => {
  test("liga em 28/12/2026 à meia-noite de Brasília", () => {
    expect(FAIXA_DA_NOTA_DESDE).toBe(new Date("2026-12-28T00:00:00-03:00").getTime());
    expect(faixaDaNotaLigada(ANTES)).toBe(false);
    expect(faixaDaNotaLigada(DEPOIS)).toBe(true);
    // 27/12 às 22h em Brasília já é 28/12 em UTC: ainda não.
    expect(faixaDaNotaLigada(new Date("2026-12-28T01:00:00Z"))).toBe(false);
  });

  test("título: \"A partir de\" até 31/12/2026 23h59 e \"Desde\" de 01/01/2027 00h, horário de Brasília", async () => {
    expect(REGRA_DA_NOTA_DESDE).toBe(new Date("2027-01-01T00:00:00-03:00").getTime());
    const A_PARTIR = "A partir de 1º de janeiro de 2027, toda venda do MEI precisa de nota fiscal";
    const DESDE = "Desde 1º de janeiro de 2027, toda venda do MEI precisa de nota fiscal";
    expect(tituloDaRegraDaNota(new Date("2026-12-31T23:59:59-03:00"))).toBe(A_PARTIR);
    // 31/12 às 22h em Brasília já é 01/01 em UTC: ainda "A partir de".
    expect(tituloDaRegraDaNota(new Date("2027-01-01T01:00:00Z"))).toBe(A_PARTIR);
    expect(tituloDaRegraDaNota(new Date("2027-01-01T00:00:00-03:00"))).toBe(DESDE);
    const antes = await montar(<FaixaNotaFiscalMei companyId="loja-1" agora={new Date("2026-12-31T23:59:00-03:00")} />);
    expect(tela(antes)).toContain(A_PARTIR);
    expect(tela(antes)).not.toContain(DESDE);
    const depois = await montar(<FaixaNotaFiscalMei companyId="loja-2" agora={new Date("2027-01-01T00:00:00-03:00")} />);
    expect(tela(depois)).toContain(DESDE);
    expect(tela(depois)).not.toContain(A_PARTIR);
  });

  test("antes de 28/12: nada na tela, nem consulta", async () => {
    const t = await montar(<FaixaNotaFiscalMei companyId="loja-1" agora={ANTES} />);
    expect(t.toJSON()).toBeNull();
    expect(mockRequest.mock.calls.some(([rota]) => String(rota).endsWith("/nfce/ativacao"))).toBe(false);
  });

  test("Agora não: some por 7 dias, só nesta empresa", async () => {
    const t = await montar(<FaixaNotaFiscalMei companyId="loja-1" agora={DEPOIS} />);
    expect(tela(t)).toContain("A partir de 1º de janeiro de 2027, toda venda do MEI precisa de nota fiscal");
    await tocar(t, "faixa-nota-mei-agora-nao");
    expect(t.toJSON()).toBeNull();
    expect(localStorage.getItem(chaveDoAgoraNao("loja-1"))).toBeTruthy();
    expect(faixaAdiada("loja-1", new Date(DEPOIS.getTime() + 6.9 * 86400000))).toBe(true);
    expect(faixaAdiada("loja-1", new Date(DEPOIS.getTime() + 7.1 * 86400000))).toBe(false);
    expect(faixaAdiada("loja-2", DEPOIS)).toBe(false);

    const seisDias = await montar(<FaixaNotaFiscalMei companyId="loja-1" agora={new Date(DEPOIS.getTime() + 6 * 86400000)} />);
    expect(seisDias.toJSON()).toBeNull();
    const oitoDias = await montar(<FaixaNotaFiscalMei companyId="loja-1" agora={new Date(DEPOIS.getTime() + 8 * 86400000)} />);
    expect(tem(oitoDias, "faixa-nota-mei")).toBe(true);
    const outra = await montar(<FaixaNotaFiscalMei companyId="loja-2" agora={DEPOIS} />);
    expect(tem(outra, "faixa-nota-mei")).toBe(true);
  });

  test("adiarFaixa guarda 7 dias a partir de agora", () => {
    adiarFaixa("loja-9", DEPOIS);
    expect(Number(localStorage.getItem(chaveDoAgoraNao("loja-9")))).toBe(DEPOIS.getTime() + 7 * 86400000);
  });
});

describe("faixa da nota fiscal: estados a, b, c e d", () => {
  test("estado pela prontidão da nota", () => {
    expect(estadoDaFaixa(null)).toBe("a");
    expect(estadoDaFaixa(prontidao())).toBe("a");
    expect(estadoDaFaixa(prontidao({}, { pronto: false, motivo: "falta_ie" }))).toBe("b");
    expect(estadoDaFaixa(prontidao({}, { pronto: false, motivo: "ie_invalida" }))).toBe("b");
    expect(estadoDaFaixa(prontidao({}, { pronto: false, motivo: "conferir" }))).toBe("a");
    expect(estadoDaFaixa(prontidao({ situacao: "com_a_equipe" }))).toBe("c");
    expect(estadoDaFaixa(prontidao({ situacao: "ativa", emissao_automatica: false }))).toBe("d");
    expect(estadoDaFaixa(prontidao({ situacao: "ativa", emissao_automatica: true }))).toBeNull();
  });

  test("a · Ligar a nota fiscal abre o convite que já existe; Começar leva a Notas", async () => {
    const t = await montar(<FaixaNotaFiscalMei companyId="loja-1" agora={DEPOIS} />);
    expect(tela(t)).toContain("A Aura nunca trava uma venda por falta de nota.");
    await tocar(t, "faixa-nota-mei-ligar");
    expect(tem(t, "faixa-nota-mei-convite")).toBe(true);
    expect(tela(t)).toContain("1 · Certificado digital");
    expect(tela(t)).toContain("2 · Código da Sefaz (CSC)");
    await tocar(t, "faixa-nota-mei-comecar");
    expect(mockPush).toHaveBeenCalledWith("/nfe?tab=nfce");
  });

  test("a · servidor sem a rota da prontidão: a faixa de sempre", async () => {
    mockProntidao = Object.assign(new Error("404"), { status: 404 });
    const t = await montar(<FaixaNotaFiscalMei companyId="loja-1" agora={DEPOIS} />);
    expect(tem(t, "faixa-nota-mei-ligar")).toBe(true);
  });

  test("b · sem inscrição estadual: informar, suporte ou agora não", async () => {
    mockProntidao = prontidao({}, { pronto: false, motivo: "falta_ie" });
    const t = await montar(<FaixaNotaFiscalMei companyId="loja-1" agora={DEPOIS} />);
    const g = tela(t);
    expect(g).toContain("Falta um passo antes de ligar a nota: a inscrição estadual");
    expect(g).toContain("Vende só serviço?");
    expect(g).toContain("nenhum estado autoriza a nota de venda.");
    expect(g).toContain("A nota de serviço não precisa de inscrição estadual");
    expect(g).not.toMatch(/NFC-e|NFS-e/);
    expect(g).not.toMatch(/pendente/i);
    await tocar(t, "faixa-nota-mei-ie");
    expect(mockPush).toHaveBeenCalledWith("/nfe?tab=nfce");
    await tocar(t, "faixa-nota-mei-suporte");
    expect(mockAbrirLink).toHaveBeenCalledWith(expect.stringContaining("wa.me/"));
    expect(tem(t, "faixa-nota-mei-agora-nao")).toBe(true);
  });

  test("c · com a equipe: só ver o andamento, sem Agora não", async () => {
    mockProntidao = prontidao({ situacao: "com_a_equipe" });
    const t = await montar(<FaixaNotaFiscalMei companyId="loja-1" agora={DEPOIS} />);
    expect(tela(t)).toContain("Estamos ligando a nota fiscal da loja");
    expect(tem(t, "faixa-nota-mei-agora-nao")).toBe(false);
    await tocar(t, "faixa-nota-mei-andamento");
    expect(mockPush).toHaveBeenCalledWith("/nfe?tab=nfce");
  });

  test("d · nota ligada: oferece a automática, que só liga no toque", async () => {
    mockProntidao = prontidao({ situacao: "ativa", emissao_automatica: false });
    const t = await montar(<FaixaNotaFiscalMei companyId="loja-1" agora={DEPOIS} />);
    expect(tela(t)).toContain("A nota fiscal da loja está ligada");
    expect(mockRequest.mock.calls.some(([rota]) => String(rota).endsWith("/nfce/config"))).toBe(false);
    await tocar(t, "faixa-nota-mei-automatica");
    const config = mockRequest.mock.calls.find(([rota]) => String(rota).endsWith("/nfce/config"));
    expect(config![1]).toMatchObject({ method: "POST", body: { auto_emit_nfce: true } });
    // Ligou: nota e automática ligadas, sem faixa.
    expect(tem(t, "faixa-nota-mei")).toBe(false);
  });

  test("nota e automática ligadas: sem faixa", async () => {
    mockProntidao = prontidao({ situacao: "ativa", emissao_automatica: true });
    const t = await montar(<FaixaNotaFiscalMei companyId="loja-1" agora={DEPOIS} />);
    expect(t.toJSON()).toBeNull();
  });
});

// ── 7. quadro do MEI na Retirada sem receita no mês ───────────
describe("Retirada: quadro do MEI", () => {
  test("aparece sem receita no mês (regime pelo cadastro do banco)", async () => {
    mockAuth = { ...mockAuth, company: { id: "loja-1" } }; // o login não traz tax_regime
    const t = await montar(<TabRetirada transactions={[]} hideHeading />);
    expect(tem(t, "quadro-mei")).toBe(true);
    const g = tela(t);
    expect(g).toContain("MEI - Informações importantes");
    expect(g).toContain("Limite de 2026");
    expect(g).toContain("Você já usou 65% do limite do MEI deste ano.");
    // Sem receita no mês, nada de estimativa anual sobre zero.
    expect(g).not.toContain("Receita anual estimada");
  });

  test("quem chega pelo gráfico desce até o quadro", async () => {
    jest.useFakeTimers();
    const rolar = jest.fn();
    const orig = document.getElementById.bind(document);
    const spy = jest.spyOn(document, "getElementById").mockImplementation((id: string) => (id === "quadro-mei" ? ({ scrollIntoView: rolar } as any) : orig(id)));
    try {
      const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      await act(async () => { renderer.create(<QueryClientProvider client={qc}><TabRetirada transactions={[]} hideHeading focoNoQuadroMei /></QueryClientProvider>); });
      for (let i = 0; i < 6; i++) await act(async () => { jest.advanceTimersByTime(100); await Promise.resolve(); });
      expect(rolar).toHaveBeenCalledWith({ behavior: "smooth", block: "start" });
    } finally {
      spy.mockRestore();
      jest.useRealTimers();
    }
  });

  test("loja fora do MEI: sem o quadro", async () => {
    mockPerfil = { tax_regime: "simples_nacional" };
    const t = await montar(<TabRetirada transactions={[]} hideHeading />);
    expect(tem(t, "quadro-mei")).toBe(false);
  });
});
