// ============================================================
// "Meu ano" e o menu curto da loja MEI (tela 5.5, 30/12/2026)
//
//   · nenhuma conta no app: percentual, faixa, vendas e notas são do servidor;
//   · o ano escrito é o do servidor, antes e depois da virada em Brasília;
//   · selo e avisos sem vermelho nem âmbar;
//   · notas do mês só com número medido; pendentes aparecem; servidor de antes
//     deixa a linha sem número;
//   · menu curto só com loja MEI e escolha ligada; "Ver tudo" devolve o menu
//     inteiro na hora, grava, e não volta atrás se a gravação falhar;
//   · servidor de antes, "Todas as lojas", loja fora do MEI: tudo como hoje.
// Valores de exemplo; nenhuma loja real.
// ============================================================
import React from "react";
import fs from "fs";
import path from "path";
import renderer, { act } from "react-test-renderer";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("@/components/OlhoValores", () => ({ OlhoValores: "OlhoValores" }));
jest.mock("@/components/CompanySwitcher", () => ({ CompanySwitcher: "CompanySwitcher" }));
jest.mock("@/components/RequireCompanyScope", () => ({ RequireCompanyScope: "RequireCompanyScope" }));
const mockPush = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush }), router: { push: jest.fn() }, Redirect: "Redirect", useLocalSearchParams: () => ({}) }));
const mockErro = jest.fn();
jest.mock("@/components/Toast", () => ({ toast: { error: (...a: any[]) => mockErro(...a), success: jest.fn(), info: jest.fn() } }));

let mockMei: any;
const mockRequest = jest.fn(async (_rota: string): Promise<any> => { if (mockMei instanceof Error) throw mockMei; return mockMei; });
let mockLayout: any;
const mockSalvar = jest.fn();
jest.mock("@/services/api", () => ({
  request: (...a: any[]) => (mockRequest as any)(...a),
  sidebarLayoutApi: { get: async () => mockLayout, save: jest.fn(), saveMenuCurto: (...a: any[]) => mockSalvar(...a) },
}));
let mockAuth: any;
jest.mock("@/stores/auth", () => ({
  useAuthStore: Object.assign((sel: any) => (typeof sel === "function" ? sel(mockAuth) : mockAuth), { getState: () => mockAuth }),
}));
let mockVisiveis: Set<string>;
jest.mock("@/hooks/useVisibleModules", () => ({
  ...jest.requireActual("@/hooks/useVisibleModules"),
  useVisibleModules: () => mockVisiveis,
  useVisibleModulesProntos: () => true,
}));
jest.mock("@/components/screens/conferencia/PortaDaConferencia", () => ({ useMeAtualizado: () => true }));

import { BarraCurta } from "@/components/meu-ano/BarraCurta";
import { TelaMeuAno } from "@/components/meu-ano/TelaMeuAno";
import { TOM } from "@/components/painel-vidro/tons";
import MeuAnoScreen from "@/app/(tabs)/meu-ano";
import { useMenuCurto, type MenuCurto } from "@/hooks/useMenuCurto";
import { MODULE_PLAN_MAP, PERM_TO_MODULES } from "@/hooks/useVisibleModules";
import { useValoresOcultosStore } from "@/stores/valoresOcultos";
import { meiDoServidor } from "@/utils/meiNumeros";
import { ariaDasBarras, barrasDoAno, estadoDoAno, itensDoMenuCurto, nomesDoMenuCurto, soNaLojaMei, telaDoAno } from "@/utils/meuAno";

const LOJA = "11111111-1111-4111-8111-111111111111";
const OUTRA = "22222222-2222-4222-8222-222222222222";

function resposta(over: any = {}) {
  return {
    company_id: LOJA, regime: "mei", e_mei: true, ano: 2027, hoje: "2027-01-20", atividade: "comercio",
    numeros: { ano: 2027, limite: 110000, inss: null, cbs_ibs: 1 },
    boleto: { ano: 2027, atividade: "comercio", inss: null, icms: 1, iss: 0, cbs_ibs: 1, parte_conhecida: 2, total: null, boleto_confirmado: false },
    limite: { valor: 110000, anual: 110000, proporcional: false, meses_de_atividade: 12, alertas_pct: [60, 80, 100] },
    faturamento_do_ano: 4860, faturamento_por_mes: [4860, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    situacao: { used_pct: 4.4, alert_level: null, faixa: "dentro_do_limite", mensagem: null },
    mes_atual: { mes: "2027-01", faturamento: 4860, vendas: 41, notas_autorizadas: 41, notas_pendentes: 0 },
    ...over,
  };
}
const situacao = (used_pct: number, alert_level: string | null, faixa: string, mensagem: string | null) => ({ situacao: { used_pct, alert_level, faixa, mensagem } });
const tela = (over: any = {}, ocultos = false) => telaDoAno(meiDoServidor(resposta(over)), ocultos)!;

function texto(n: any): string {
  if (n == null || n === false) return "";
  if (typeof n === "string" || typeof n === "number") return String(n);
  if (Array.isArray(n)) return n.map(texto).join("");
  return texto(n.children);
}
const tudo = (t: renderer.ReactTestRenderer) => texto(t.toJSON());
const porId = (t: renderer.ReactTestRenderer, id: string) => t.root.findAll((n) => n.props?.testID === id)[0];
const respira = async () => { for (let i = 0; i < 4; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };
async function montar(el: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  let t!: renderer.ReactTestRenderer;
  await act(async () => { t = renderer.create(<QueryClientProvider client={qc}>{el}</QueryClientProvider>); });
  await respira();
  return { t, qc };
}
async function tocar(t: renderer.ReactTestRenderer, id: string) {
  const alvo = t.root.findAll((n) => n.props?.testID === id && typeof n.props.onPress === "function")[0];
  await act(async () => { alvo.props.onPress(); });
  await respira();
}

beforeEach(() => {
  jest.clearAllMocks();
  mockMei = resposta();
  mockLayout = { layout: null, menu_curto: { lojas_mei: [LOJA], ligado: [LOJA] } };
  mockSalvar.mockImplementation(async (id: string, on: boolean) => ({ menu_curto: { lojas_mei: [LOJA], ligado: on ? [id] : [] } }));
  mockAuth = { token: "t", company: { id: LOJA, plan: "essencial" }, consolidatedView: false, isDemo: false, availableCompanies: [{ id: LOJA }] };
  mockVisiveis = new Set(["pdv", "nfe", "meu_ano", "financeiro"]);
  useValoresOcultosStore.setState({ ocultos: false } as any);
});

describe("os textos da tela", () => {
  test("janeiro do mockup", () => {
    const t = tela();
    expect(t).toMatchObject({ meta: "2027 · MEI", pct: "4%", estado: "dentro", mensagem: null, frase: "Em janeiro: R$ 4.860,00 em 41 vendas." });
    expect(t.notas).toEqual({ titulo: "41 notas fiscais em janeiro", pendentes: null });
  });

  test("um só, nenhum e pendentes", () => {
    expect(tela({ mes_atual: { mes: "2027-01", faturamento: 50, vendas: 1, notas_autorizadas: 1, notas_pendentes: 0 } })).toMatchObject({
      frase: "Em janeiro: R$ 50,00 em 1 venda.", notas: { titulo: "1 nota fiscal em janeiro", pendentes: null } });
    expect(tela({ mes_atual: { mes: "2027-01", faturamento: 0, vendas: 0, notas_autorizadas: 0, notas_pendentes: 0 } })).toMatchObject({
      frase: "Em janeiro: nenhuma venda.", notas: { titulo: "Nenhuma nota fiscal em janeiro" } });
    expect(tela({ mes_atual: { mes: "2027-01", faturamento: 90, vendas: 4, notas_autorizadas: 1, notas_pendentes: 3 } }).notas).toEqual({ titulo: "1 nota fiscal em janeiro", pendentes: "3 pendentes" });
    expect(tela({ mes_atual: { mes: "2027-01", faturamento: 90, vendas: 4, notas_autorizadas: 3, notas_pendentes: 1 } }).notas.pendentes).toBe("1 pendente");
  });

  test("servidor de antes (sem mes_atual): o valor do mês continua, sem contagem inventada", () => {
    const { mes_atual: _fora, ...antiga } = resposta();
    const t = telaDoAno(meiDoServidor(antiga), false)!;
    expect(t.frase).toBe("Em janeiro: R$ 4.860,00.");
    expect(t.notas).toEqual({ titulo: "Minhas notas", pendentes: null });
    expect(meiDoServidor(resposta({ mes_atual: { mes: "2027-01", faturamento: 10, vendas: 1 } })).mesAtual).toBeNull();
  });

  test("a virada do ano é a do servidor: 31/12 ainda é 2026", () => {
    const meses = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 900];
    const antes = tela({ ano: 2026, hoje: "2026-12-31", faturamento_do_ano: 900, faturamento_por_mes: meses, mes_atual: { mes: "2026-12", faturamento: 900, vendas: 9, notas_autorizadas: 2, notas_pendentes: 0 } });
    expect(antes.meta).toBe("2026 · MEI");
    expect(antes.frase).toBe("Em dezembro: R$ 900,00 em 9 vendas.");
    expect(JSON.stringify(antes)).not.toContain("2027");
    expect(tela({ hoje: "2027-01-01", faturamento_do_ano: 0, faturamento_por_mes: Array(12).fill(0), mes_atual: { mes: "2027-01", faturamento: 0, vendas: 0, notas_autorizadas: 0, notas_pendentes: 0 } }).meta).toBe("2027 · MEI");
  });

  test("o estado é o do servidor", () => {
    const e = (faixa: any, alertLevel: any) => estadoDoAno({ faixa, alertLevel });
    expect(e("dentro_do_limite", null)).toBe("dentro");
    expect(e("dentro_do_limite", "info")).toBe("dentro");
    expect(e("dentro_do_limite", "warning")).toBe("perto");
    expect(e("dentro_do_limite", "critical")).toBe("chegou");
    expect(e("paga_diferenca_em_janeiro", "critical")).toBe("passou");
    expect(e("sai_do_mei", "critical")).toBe("passou_20");
    expect(e(null, "critical")).toBeNull();
  });

  test("olho fechado: nem valor, nem percentual, nem estado", () => {
    const t = tela(situacao(93, "warning", "dentro_do_limite", "Você já usou 93% do limite."), true);
    expect(t).toMatchObject({ pct: "••%", estado: null, mensagem: null, frase: "Em janeiro: R$ •••• em 41 vendas." });
  });

  test("loja fora do MEI: nenhuma tela", () => {
    expect(telaDoAno(meiDoServidor(resposta({ e_mei: false })), false)).toBeNull();
  });

  test("barras: mês sem venda baixinho, o maior enche; um mês sozinho não", () => {
    expect(barrasDoAno(resposta().faturamento_por_mes)[0]).toEqual({ letra: "J", vendeu: true, altura: 62 });
    const b = barrasDoAno([100, 50, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(b.map((x) => x.altura)).toEqual([100, 50, 12, 8, 8, 8, 8, 8, 8, 8, 8, 8]);
    expect(b.map((x) => x.letra).join("")).toBe("JFMAMJJASOND");
    expect(ariaDasBarras(2027, resposta().faturamento_por_mes)).toBe("Vendas de 2027 por mês: janeiro, R$ 4.860,00");
  });
});

describe("a tela", () => {
  test("pede o mês ao servidor e mostra o mockup", async () => {
    const { t } = await montar(<TelaMeuAno />);
    expect(mockRequest).toHaveBeenCalledWith("/companies/" + LOJA + "/obligations/mei?mes=atual");
    const s = tudo(t);
    for (const x of ["2027 · MEI", "Meu ano.", "4%", "do limite do ano", "dentro do limite", "Em janeiro: R$ 4.860,00 em 41 vendas.", "41 notas fiscais em janeiro", "A Aura completa continua disponível.", "Ver tudo"]) expect(s).toContain(x);
    expect(s).not.toMatch(/nota do mês|nota única/i);
    await tocar(t, "meu-ano-notas");
    expect(mockPush).toHaveBeenCalledWith("/nfe");
  });

  test.each([
    [85, "warning", "dentro_do_limite", "perto do limite"],
    [105, "critical", "paga_diferenca_em_janeiro", "passou do limite"],
    [125, "critical", "sai_do_mei", "passou mais de 20%"],
  ])("%s%%: selo e a frase do servidor, sem vermelho nem âmbar", async (pct, nivel, faixa, selo) => {
    mockMei = resposta(situacao(pct as number, nivel as string, faixa as string, "Frase do servidor."));
    const { t } = await montar(<TelaMeuAno />);
    expect(tudo(t)).toContain(selo);
    expect(tudo(t)).toContain("Frase do servidor.");
    const pintado = JSON.stringify(t.toJSON());
    for (const cor of [TOM.ruim.texto, TOM.ruim.cheio, TOM.atenc.texto, TOM.atenc.cheio]) expect(pintado).not.toContain(cor);
    const estilo = Object.assign({}, ...[porId(t, "meu-ano-barra").props.style].flat(9).filter(Boolean));
    expect(estilo.width).toBe(Math.min(100, pct as number) + "%");
  });

  test("sem acesso às notas a linha não abre nada", async () => {
    mockVisiveis = new Set(["meu_ano"]);
    const { t } = await montar(<TelaMeuAno />);
    expect(porId(t, "meu-ano-notas").props.onPress).toBeUndefined();
  });

  test("não carregou: diz e deixa tentar; o 'Ver tudo' continua", async () => {
    mockMei = new Error("caiu");
    const { t } = await montar(<TelaMeuAno />);
    await act(async () => { await new Promise((r) => setTimeout(r, 1300)); });
    expect(tudo(t)).toContain("Não deu para carregar o seu ano.");
    expect(tudo(t)).toContain("Ver tudo");
    mockMei = resposta();
    await tocar(t, "meu-ano-tentar");
    expect(tudo(t)).toContain("41 notas fiscais em janeiro");
  });

  test("mais de uma loja, no celular: dá para trocar de loja", async () => {
    mockAuth.availableCompanies = [{ id: LOJA }, { id: OUTRA }];
    const rn = require("react-native");
    const espia = jest.spyOn(rn, "useWindowDimensions").mockReturnValue({ width: 390, height: 844, scale: 1, fontScale: 1 });
    const { t } = await montar(<TelaMeuAno />);
    expect(t.root.findAll((n) => (n.type as any) === "CompanySwitcher").length).toBe(1);
    espia.mockRestore();
  });
});

describe("a escolha do menu", () => {
  let menu: MenuCurto;
  function Espiao() { menu = useMenuCurto(); return null; }

  test("'Ver tudo' muda na hora e grava", async () => {
    let solta!: (v: any) => void;
    mockSalvar.mockImplementation(() => new Promise((r) => { solta = r; }));
    await montar(<Espiao />);
    expect(menu.ligado).toBe(true);
    let fim: any;
    await act(async () => { fim = menu.mudar(false); });
    await respira();
    expect(menu.ligado).toBe(false); // o servidor ainda não respondeu
    expect(mockSalvar).toHaveBeenCalledWith(LOJA, false);
    await act(async () => { solta({ menu_curto: { lojas_mei: [LOJA], ligado: [] } }); await fim; });
    expect(menu.ligado).toBe(false);
  });

  test("não gravou: 'Ver tudo' fica com o menu inteiro; ligar volta atrás", async () => {
    mockSalvar.mockRejectedValue(new Error("sem rede"));
    await montar(<Espiao />);
    let ok: any;
    await act(async () => { ok = await menu.mudar(false); });
    await respira();
    expect([ok, menu.ligado]).toEqual([false, false]);
    await act(async () => { ok = await menu.mudar(true); });
    await respira();
    expect([ok, menu.ligado]).toEqual([false, false]);
  });

  test("pela tela: do curto para o inteiro e de volta", async () => {
    const { t } = await montar(<TelaMeuAno />);
    await tocar(t, "meu-ano-ver-tudo");
    expect(tudo(t)).toContain("O menu pode ficar só com Vender, Minhas notas e Meu ano.");
    await tocar(t, "meu-ano-menu-curto");
    expect(mockSalvar).toHaveBeenLastCalledWith(LOJA, true);
    expect(tudo(t)).toContain("A Aura completa continua disponível.");
    expect(mockErro).not.toHaveBeenCalled();
  });

  test("menu personalizado salvo no meio não apaga a escolha", async () => {
    const { useSidebarLayout } = require("@/hooks/useSidebarLayout");
    const { sidebarLayoutApi } = require("@/services/api");
    sidebarLayoutApi.save.mockResolvedValue({ layout: null });
    let menuDeSempre: any;
    const Dois = () => { menuDeSempre = useSidebarLayout(); return <Espiao />; };
    await montar(<Dois />);
    await act(async () => { await menuDeSempre.save(null); });
    await respira();
    expect(menu.ligado).toBe(true);
  });

  test.each([
    ["servidor de antes", () => { mockLayout = { layout: null }; }],
    ["loja fora do MEI", () => { mockAuth.company = { id: OUTRA }; }],
    ["Todas as lojas", () => { mockAuth.consolidatedView = true; mockAuth.company = null; }],
    ["demonstração", () => { mockAuth.isDemo = true; }],
  ])("%s: não existe menu curto", async (_nome, arruma) => {
    arruma();
    await montar(<Espiao />);
    expect(menu).toMatchObject({ lojaMei: false, ligado: false });
    expect(await menu.mudar(true)).toBe(false);
    expect(mockSalvar).not.toHaveBeenCalled();
  });
});

describe("a rota /meu-ano", () => {
  const redireciona = (t: renderer.ReactTestRenderer) => t.root.findAll((n) => (n.type as any) === "Redirect").map((n) => n.props.href);
  const pede = (t: renderer.ReactTestRenderer) => t.root.findAll((n) => (n.type as any) === "RequireCompanyScope")[0]?.props;

  test("loja MEI abre", async () => {
    const { t } = await montar(<MeuAnoScreen />);
    expect(redireciona(t)).toEqual([]);
    expect(tudo(t)).toContain("Meu ano");
  });

  test("com o menu inteiro o endereço também abre", async () => {
    mockLayout.menu_curto.ligado = [];
    const { t } = await montar(<MeuAnoScreen />);
    expect(redireciona(t)).toEqual([]);
  });

  test("Todas as lojas: pede a loja e só oferece as MEI", async () => {
    mockAuth.consolidatedView = true; mockAuth.company = null;
    const { t } = await montar(<MeuAnoScreen />);
    expect(pede(t)).toMatchObject({ context: "meu_ano", lojas: [LOJA], titulo: "Escolha a loja" });
  });

  test.each([
    ["loja fora do MEI", () => { mockAuth.company = { id: OUTRA }; }],
    ["grupo sem MEI", () => { mockAuth.consolidatedView = true; mockLayout.menu_curto = { lojas_mei: [], ligado: [] }; }],
    ["servidor de antes", () => { mockLayout = { layout: null }; }],
    ["sem a permissão do Financeiro", () => { mockVisiveis = new Set(["pdv"]); }],
  ])("%s: volta para o Painel", async (_nome, arruma) => {
    arruma();
    const { t } = await montar(<MeuAnoScreen />);
    expect(redireciona(t)).toEqual(["/"]);
  });
});

describe("o menu", () => {
  const LAYOUT = fs.readFileSync(path.join(__dirname, "..", "app/(tabs)/_layout.tsx"), "utf8").replace(/\r\n/g, "\n");
  const NAV = [
    { s: "Principal", i: [{ r: "/", l: "Painel", ic: "a" }, { r: "/nfe", l: "NF-e", ic: "b" }, { r: "/meu-ano", l: "Meu ano", ic: "c" }] },
    { s: "Vendas", i: [{ r: "/pdv", l: "Caixa", ic: "d" }] },
  ];

  test("chave própria no NAV e nos dois mapas", () => {
    expect(LAYOUT).toContain('{ r: "/meu-ano", l: "Meu ano", ic: "bar_chart", mod: "meu_ano" }');
    expect(LAYOUT.match(/mod: "meu_ano"/g)).toHaveLength(1);
    expect(MODULE_PLAN_MAP.meu_ano).toBe("essencial");
    expect(Object.keys(PERM_TO_MODULES).filter((k) => PERM_TO_MODULES[k].includes("meu_ano"))).toEqual(["financeiro"]);
  });

  test("fora da loja MEI o item some e o resto fica igual", () => {
    expect(soNaLojaMei(NAV, true)).toBe(NAV);
    const sem = soNaLojaMei(NAV, false);
    expect(sem[0].i.map((i) => i.r)).toEqual(["/", "/nfe"]);
    expect(sem[1]).toBe(NAV[1]);
  });

  test("os três, na ordem do mockup; só o que a pessoa já podia abrir; sem Meu ano, menu inteiro", () => {
    expect(itensDoMenuCurto(NAV)!.map((i) => i.r + " " + i.l)).toEqual(["/pdv Vender", "/nfe Minhas notas", "/meu-ano Meu ano"]);
    expect(itensDoMenuCurto([NAV[0]])!.map((i) => i.r)).toEqual(["/nfe", "/meu-ano"]);
    expect(itensDoMenuCurto(soNaLojaMei(NAV, false))).toBeNull();
    expect(nomesDoMenuCurto(new Set(["nfe", "meu_ano"]))).toBe("Minhas notas e Meu ano");
  });

  test("computador e celular passam pela mesma conta, e só com a escolha ligada", () => {
    expect(LAYOUT.match(/soNaLojaMei\(buildRawNav\(/g)).toHaveLength(2);
    expect(LAYOUT.match(/const curto = menuCurto\.ligado \? itensDoMenuCurto\(rawFilteredNav\) : null;/g)).toHaveLength(2);
    expect(LAYOUT).toContain("if (curto) return <BarraCurta");
    expect(LAYOUT).toContain('data-testid="menu-ver-tudo" onClick={verTudo}');
  });

  test("a barra do celular abre cada tela e marca a atual", async () => {
    const abrir = jest.fn();
    const { t } = await montar(<BarraCurta itens={itensDoMenuCurto(NAV)!} atual={(r) => r === "/meu-ano"} onAbrir={abrir} />);
    expect(tudo(t)).toBe("VenderMinhas notasMeu ano");
    await tocar(t, "menu-curto-pdv");
    expect(abrir).toHaveBeenCalledWith("/pdv");
  });
});
