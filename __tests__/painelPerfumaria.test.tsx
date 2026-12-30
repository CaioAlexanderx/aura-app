// ============================================================
// Perfumaria, fase 6 (18/12/2026): o painel ("Como vai a perfumaria").
//   1. contas de exibição (%, reais, "em N dias", fragrâncias, sem vender);
//   2. quem vê: frente perfumaria ou override; plano Negócio; permissão Painel;
//   3. NAV e rota (mod própria, refetch do /auth/me, loja no consolidado);
//   4. a tela: os seis painéis, "Ver a lista", sem custo, período, grupo,
//      vazio, erro, celular, nenhuma ação de preço.
// ============================================================
const mockDoPainel = jest.fn();
jest.mock("@/services/painelPerfumariaApi", () => ({
  painelPerfumariaApi: { doPainel: (...a: any[]) => mockDoPainel(...a) },
}));
let mockAuth: any = {};
jest.mock("@/stores/auth", () => {
  const useAuthStore: any = (sel?: any) => (typeof sel === "function" ? sel(mockAuth) : mockAuth);
  useAuthStore.getState = () => mockAuth;
  return { useAuthStore };
});
let mockModulos = new Set<string>(["painel", "painel_perfumaria", "validades", "kits"]);
jest.mock("@/hooks/useVisibleModules", () => {
  const real = jest.requireActual("@/hooks/useVisibleModules");
  return { ...real, useVisibleModules: () => mockModulos, useVisibleModulesProntos: () => true };
});
let mockSettings: any = {};
jest.mock("@/hooks/usePdvSettings", () => ({ usePdvSettings: () => ({ settings: mockSettings, isLoading: false }) }));
const mockPush = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush }), router: { push: (...a: any[]) => mockPush(...a) }, Redirect: () => null }));
jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
let mockLargura = 1400;
jest.mock("react-native", () => {
  const RN = jest.requireActual("react-native");
  return { ...RN, useWindowDimensions: () => ({ width: mockLargura, height: 900, scale: 1, fontScale: 1 }) };
});

import fs from "fs";
import path from "path";
import React from "react";
import renderer, { act } from "react-test-renderer";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TelaPainelPerfumaria } from "@/components/screens/painelPerfumaria/TelaPainelPerfumaria";
import { MODULE_PLAN_MAP, PERM_TO_MODULES, computeVisibleModules } from "@/hooks/useVisibleModules";
import {
  aCusto, comSemCusto, emDias, etiquetaDoPeriodo, fragrancias, mostrandoDe, nomeDaMarca, painelNaFrente, pctDoServidor, reais,
  repetirPainel, semVender,
} from "@/utils/painelPerfumaria";

jest.setTimeout(40000);

const RESPOSTA = {
  periodo: { chave: "90", de: "2026-09-20", ate: "2026-12-18", dias: 90 },
  escopo: "loja",
  pode_ver_custo: true,
  marcas_vendas: [
    { marca: "Casa Lume", faturamento: 3400, parte: 34 },
    { marca: "Oud Al Noor", faturamento: 2700, parte: 27 },
    { marca: null, outras: true, faturamento: 900, parte: 9 },
    { marca: null, faturamento: 300, parte: 3 },
  ],
  marcas_margem: [{ marca: "Casa Lume", margem: 58, faturamento: 3400 }, { marca: "Oud Al Noor", margem: 49, faturamento: 2700 }],
  mais_vendidos: [{ nome: "Noite de Âmbar · EDP 100 ml", vendidos: 32, faturamento: 6400 }],
  vai_faltar: [{ nome: "Noite de Âmbar · EDP 100 ml", dias: 6, estoque: 4 }],
  parados: {
    dias: 90, produtos: 17, itens: 19, valor_custo: 4960, sem_custo: 0,
    lista: [{ nome: "Cedro & Sal · 50 ml", estoque: 6, dias_sem_vender: 120, valor_custo: 540 }, { nome: "Colônia Antiga", estoque: 2, dias_sem_vender: null, valor_custo: 80 }],
  },
  validade: { controle: true, vencidos: { unidades: 3, valor_custo: 210, sem_custo: 0 }, ate_60: { unidades: 12, valor_custo: 1380.5, sem_custo: 1 } },
  testers: { unidades: 2, valor_custo: 190, sem_custo: 0 },
  kits: { vendidos: 9, faturamento: 1521, margem: 44.7, top: [{ nome: "Kit Dia das Mães", vendidos: 6, faturamento: 1014 }] },
};

async function flush(n = 6) { for (let i = 0; i < n; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); }
const idDe = (n: any) => n.props && n.props.testID;
const tem = (t: renderer.ReactTestRenderer, id: string) => t.root.findAll((n: any) => idDe(n) === id).length > 0;
const porId = (t: renderer.ReactTestRenderer, id: string) => t.root.findAll((n: any) => idDe(n) === id)[0];
function textos(no: any, out: string[] = []): string[] {
  if (no == null) return out;
  if (typeof no === "string") { out.push(no); return out; }
  if (Array.isArray(no)) { no.forEach((n) => textos(n, out)); return out; }
  textos(no.children, out);
  return out;
}
const todoTexto = (t: renderer.ReactTestRenderer) => textos(t.toJSON()).join(" | ");

function auth(o: { lojas?: number; segment?: string } = {}) {
  const lojas = Array.from({ length: o.lojas || 1 }, (_, i) => ({ id: "c" + (i + 1), trade_name: "Loja " + (i + 1) }));
  mockAuth = { token: "t", company: { id: "c1", trade_name: "Loja 1", segment: o.segment || "perfumaria" }, availableCompanies: lojas };
}

async function montar() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  let tree!: renderer.ReactTestRenderer;
  await act(async () => { tree = renderer.create(<QueryClientProvider client={qc}><TelaPainelPerfumaria /></QueryClientProvider>); });
  await flush();
  return tree;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockLargura = 1400;
  mockModulos = new Set(["painel", "painel_perfumaria", "validades", "kits"]);
  mockSettings = {};
  auth();
  mockDoPainel.mockResolvedValue(RESPOSTA);
});

// ── 1. contas de exibição ───────────────────────────────────────────
describe("contas de exibição", () => {
  test("% do servidor, reais como no mockup, dias, fragrâncias, sem vender", () => {
    expect(pctDoServidor(34)).toBe("34%");
    expect(pctDoServidor(50.6)).toBe("50,6%");
    expect(pctDoServidor(null)).toBe("—");
    expect(reais(4960)).toBe("R$ 4.960");
    expect(reais(1380.5)).toBe("R$ 1.380,50");
    expect(reais(null)).toBeNull();
    expect(aCusto(4960)).toBe("R$ 4.960 a custo");
    expect(aCusto(null)).toBeNull();
    expect(emDias(6)).toBe("em 6 dias");
    expect(emDias(1)).toBe("em 1 dia");
    expect(emDias(0)).toBe("hoje");
    expect(fragrancias(17)).toBe("17 fragrâncias");
    expect(fragrancias(1)).toBe("1 fragrância");
    expect(semVender(120)).toBe("há 120 dias sem vender");
    expect(semVender(null)).toBe("sem venda em 12 meses");
    expect(nomeDaMarca({ marca: null })).toBe("Sem marca");
    expect(nomeDaMarca({ marca: null, outras: true })).toBe("Outras marcas");
    expect(etiquetaDoPeriodo("90")).toBe("Últimos 90 dias");
    expect(etiquetaDoPeriodo("mes")).toBe("Este mês");
  });

  test("sem custo: tudo sem custo nunca vira R$ 0; parcial avisa quantos", () => {
    expect(comSemCusto(0, 19, 19, aCusto)).toBe("sem custo cadastrado");
    expect(comSemCusto(null, 2, 2, reais)).toBe("sem custo cadastrado");
    expect(comSemCusto(4960, 2, 19, aCusto)).toBe("R$ 4.960 a custo + 2 sem custo");
    expect(comSemCusto(210, 0, 3, reais)).toBe("R$ 210");
    expect(comSemCusto(null, null, 3, reais)).toBeNull();
    expect(mostrandoDe(30, 45)).toBe("Mostrando 30 de 45");
    expect(mostrandoDe(12, 12)).toBeNull();
  });

  test("retry: 4xx volta na hora; resto tenta 1 vez a mais", () => {
    expect(repetirPainel(0, { status: 403 })).toBe(false);
    expect(repetirPainel(0, { status: 400 })).toBe(false);
    expect(repetirPainel(0, { status: 500 })).toBe(true);
    expect(repetirPainel(0, new Error("rede"))).toBe(true);
    expect(repetirPainel(1, new Error("rede"))).toBe(false);
  });
});

// ── 2. quem vê ──────────────────────────────────────────────────────
describe("quem vê", () => {
  test("frente perfumaria, ou override true; override false esconde", () => {
    expect(painelNaFrente({ segment: "perfumaria" })).toBe(true);
    expect(painelNaFrente({ segment: "varejo" })).toBe(false);
    expect(painelNaFrente({ segment: "varejo", module_overrides: { painel_perfumaria: true } })).toBe(true);
    expect(painelNaFrente({ segment: "perfumaria", module_overrides: { painel_perfumaria: false } })).toBe(false);
    expect(painelNaFrente(null)).toBe(false);
  });

  test("módulo próprio no Negócio, junto da permissão Painel; some sem o Painel", () => {
    expect(MODULE_PLAN_MAP.painel_perfumaria).toBe("negocio");
    // 30/12/2026: e o mês da loja (/mes-da-loja, sem item no menu).
    expect(PERM_TO_MODULES.painel).toEqual(["painel", "painel_perfumaria", "painel.mes_da_loja"]);
    expect(computeVisibleModules("essencial", {}, null).has("painel_perfumaria")).toBe(false);
    expect(computeVisibleModules("negocio", {}, null).has("painel_perfumaria")).toBe(true);
    expect(computeVisibleModules("essencial", { painel_perfumaria: true }, null).has("painel_perfumaria")).toBe(true);
    // Membro: Painel ausente conta como ligado (como o Painel); desligado, some.
    expect(computeVisibleModules("negocio", {}, { is_owner: false, permissions: { pdv: true } }).has("painel_perfumaria")).toBe(true);
    expect(computeVisibleModules("negocio", {}, { is_owner: false, permissions: { painel: false, pdv: true } }).has("painel_perfumaria")).toBe(false);
    expect(computeVisibleModules("negocio", {}, { is_owner: false, permissions: { painel: false, pdv: true } }).has("painel")).toBe(false);
    expect(computeVisibleModules("negocio", { painel: false }, null).has("painel_perfumaria")).toBe(false);
    // "Estoque só consulta": o Painel fica, o da perfumaria não (o servidor nega).
    const consulta = computeVisibleModules("negocio", {}, { is_owner: false, permissions: { estoque: true, estoque_consulta: true } });
    expect(consulta.has("painel")).toBe(true);
    expect(consulta.has("painel_perfumaria")).toBe(false);
  });
});

// ── 3. NAV e rota ───────────────────────────────────────────────────
describe("NAV e rota", () => {
  const layout = fs.readFileSync(path.join(__dirname, "..", "app/(tabs)/_layout.tsx"), "utf8");
  test("item na seção Principal, depois de Painel e da Black Friday, com mod própria e o filtro da frente (nos dois menus)", () => {
    expect(layout).toContain('{ r: "/", l: "Painel", ic: "dashboard", mod: "painel" },{ r: "/black-friday", l: "Black Friday", ic: "tag", mod: "black_friday", temporada: true },{ r: "/painel-perfumaria", l: "Painel da perfumaria", ic: "bar_chart", mod: "painel_perfumaria", perfumariaToggle: true }');
    expect(layout).toContain("if (item.perfumariaToggle && painelPerfumariaOn !== true) return false;");
    expect(layout.split("const painelPerfumariaNav = painelNaFrente(co as any);").length - 1).toBe(2);
    expect(Array.from(layout.matchAll(/mod: "painel_perfumaria"/g))).toHaveLength(1);
  });

  test("a rota refaz o /auth/me, pede a loja no consolidado e confere a chave e a frente", () => {
    const rota = fs.readFileSync(path.join(__dirname, "..", "app/(tabs)/painel-perfumaria.tsx"), "utf8");
    expect(rota).toContain("useMeAtualizado()");
    expect(rota).toContain("<RequireCompanyScope context={MOD_PAINEL_PERFUMARIA}");
    expect(rota).toContain("visiveis.has(MOD_PAINEL_PERFUMARIA)");
    expect(rota).toContain("painelNaFrente(company)");
  });
});

// ── 4. a tela ───────────────────────────────────────────────────────
describe("tela Como vai a perfumaria", () => {
  it("título, período, os seis painéis e o rodapé", async () => {
    const tree = await montar();
    expect(mockDoPainel).toHaveBeenCalledWith("c1", "90", false);
    const t = todoTexto(tree);
    for (const s of [
      "Como vai a perfumaria", "Últimos 90 dias", "Mudar período",
      "Marcas que mais vendem", "Casa Lume", "34%", "Outras marcas", "9%", "Sem marca", "3%",
      "Marcas com maior margem", "58%", "49%",
      "Mais vendidos", "Noite de Âmbar · EDP 100 ml", "32 vendidos", "Vai faltar, pelo ritmo de venda", "em 6 dias",
      "Parados há mais de 90 dias", "17 fragrâncias", "R$ 4.960 a custo", "Ver a lista",
      "Validade e testers", "Vencidos na prateleira", "R$ 210", "Vencem em 60 dias", "R$ 1.380,50", "Testers abertos no período", "R$ 190", "Abrir Validades",
      "Kits vendidos", "9 vendidos", "R$ 1.521", "Margem dos kits", "44,7%", "Kit Dia das Mães", "6 vendidos",
      "Preço e promoção são sempre decisão da loja.",
    ]) expect(t).toContain(s);
    // Nenhuma ação de preço, promoção ou desconto no painel.
    expect(t).not.toMatch(/Fazer promoção|Sugerir|Baixar o preço|desconto de/i);
    // Uma loja só: sem a escolha de loja; Kits fora porque "Vender kits" vem da frente.
    expect(tem(tree, "painel-escopo")).toBe(false);
    expect(tem(tree, "painel-abrir-kits")).toBe(true);
    tree.unmount();
  });

  it("Ver a lista abre os parados com estoque, dias sem vender e valor; Abrir Validades navega", async () => {
    const tree = await montar();
    expect(tem(tree, "painel-lista-parados")).toBe(false);
    await act(async () => { porId(tree, "painel-ver-parados").props.onPress(); });
    const t = todoTexto(tree);
    expect(t).toContain("Cedro & Sal · 50 ml");
    expect(t).toContain("6 un. · há 120 dias sem vender");
    expect(t).toContain("R$ 540");
    expect(t).toContain("2 un. · sem venda em 12 meses");
    expect(t).toContain("Esconder a lista");
    await act(async () => { porId(tree, "painel-abrir-validades").props.onPress(); });
    expect(mockPush).toHaveBeenCalledWith("/validades");
    tree.unmount();
  });

  it("Mudar período: as quatro opções; escolher refaz a consulta e troca a etiqueta", async () => {
    const tree = await montar();
    expect(tem(tree, "painel-periodos")).toBe(false);
    await act(async () => { porId(tree, "painel-mudar-periodo").props.onPress(); });
    const t = todoTexto(tree);
    for (const s of ["Este mês", "30 dias", "90 dias", "12 meses"]) expect(t).toContain(s);
    await act(async () => { porId(tree, "painel-periodo-365").props.onPress(); });
    await flush();
    expect(mockDoPainel).toHaveBeenLastCalledWith("c1", "365", false);
    expect(todoTexto(tree)).toContain("Últimos 12 meses");
    expect(tem(tree, "painel-periodos")).toBe(false);
    tree.unmount();
  });

  it("sem custo: some o painel de margem e os reais a custo; contagens e vendas ficam", async () => {
    mockDoPainel.mockResolvedValue({
      ...RESPOSTA, pode_ver_custo: false, marcas_margem: [],
      parados: { ...RESPOSTA.parados, valor_custo: null, sem_custo: null, lista: RESPOSTA.parados.lista.map((x) => ({ ...x, valor_custo: null })) },
      validade: { controle: true, vencidos: { unidades: 3, valor_custo: null, sem_custo: null }, ate_60: { unidades: 12, valor_custo: null, sem_custo: null } },
      testers: { unidades: 2, valor_custo: null, sem_custo: null },
      kits: { ...RESPOSTA.kits, margem: null },
    });
    const tree = await montar();
    expect(tem(tree, "painel-marcas-margem")).toBe(false);
    const t = todoTexto(tree);
    expect(t).not.toContain("a custo");
    expect(t).not.toContain("Margem dos kits");
    expect(t).not.toContain("R$ 210");
    expect(t).toContain("17 fragrâncias");
    expect(t).toContain("3 un.");
    expect(t).toContain("R$ 1.521");
    tree.unmount();
  });

  it("sem custo cadastrado: nunca R$ 0; parcial avisa quantos; lista cortada diz quantos mostra", async () => {
    mockDoPainel.mockResolvedValue({
      ...RESPOSTA,
      parados: { ...RESPOSTA.parados, valor_custo: 4960, sem_custo: 2, itens: 45 },
      validade: { controle: true, vencidos: { unidades: 3, valor_custo: null, sem_custo: 3 }, ate_60: { unidades: 12, valor_custo: 1380.5, sem_custo: 1 } },
      testers: { unidades: 2, valor_custo: null, sem_custo: 2 },
    });
    const tree = await montar();
    let t = todoTexto(tree);
    expect(t).not.toContain("R$ 0");
    expect(t).toContain("R$ 4.960 a custo + 2 sem custo");
    expect(t).toContain("R$ 1.380,50 + 1 sem custo");
    expect(t.split("sem custo cadastrado").length - 1).toBe(2); // vencidos e testers
    await act(async () => { porId(tree, "painel-ver-parados").props.onPress(); });
    t = todoTexto(tree);
    expect(t).toContain("Mostrando 2 de 45");
    tree.unmount();
  });

  it("parados todos sem custo: \"sem custo cadastrado\" no lugar de R$ 0 a custo", async () => {
    mockDoPainel.mockResolvedValue({
      ...RESPOSTA,
      parados: { ...RESPOSTA.parados, valor_custo: 0, sem_custo: 19, lista: RESPOSTA.parados.lista.map((x) => ({ ...x, valor_custo: null })) },
    });
    const tree = await montar();
    const t = todoTexto(tree);
    expect(t).not.toContain("R$ 0 a custo");
    expect(t).toContain("sem custo cadastrado");
    tree.unmount();
  });

  it("grupo: [loja] / Todas as lojas; Todas pede escopo=grupo e mostra a loja", async () => {
    auth({ lojas: 2 });
    const tree = await montar();
    expect(tem(tree, "painel-escopo")).toBe(true);
    mockDoPainel.mockResolvedValue({ ...RESPOSTA, escopo: "grupo", mais_vendidos: [{ nome: "Brisa", vendidos: 3, faturamento: 300, loja: "Loja 2" }] });
    await act(async () => { porId(tree, "painel-todas").props.onPress(); });
    await flush();
    expect(mockDoPainel).toHaveBeenLastCalledWith("c1", "90", true);
    expect(todoTexto(tree)).toContain("Loja 2");
    tree.unmount();
  });

  it("vazio: frases curtas; lote desligado avisa; sem Abrir Validades", async () => {
    mockDoPainel.mockResolvedValue({
      ...RESPOSTA, marcas_vendas: [], marcas_margem: [], mais_vendidos: [], vai_faltar: [],
      parados: { dias: 90, produtos: 0, itens: 0, valor_custo: 0, sem_custo: 0, lista: [] },
      validade: { controle: false, vencidos: { unidades: 0, valor_custo: 0 }, ate_60: { unidades: 0, valor_custo: 0 } },
      testers: { unidades: 0, valor_custo: 0 }, kits: { vendidos: 0, faturamento: 0, margem: null, top: [] },
    });
    mockSettings = { kits: false };
    const tree = await montar();
    const t = todoTexto(tree);
    for (const s of ["Nenhuma venda no período.", "Nada acaba nos próximos 15 dias.", "Nenhum produto parado há mais de 90 dias.",
      "Nenhum kit vendido no período.", "Ligue \"Controlar lote e validade\" em Configurações para ver aqui."]) expect(t).toContain(s);
    expect(tem(tree, "painel-abrir-validades")).toBe(false);
    expect(tem(tree, "painel-abrir-kits")).toBe(false);
    tree.unmount();
  });

  it("403: a mensagem do servidor na hora, sem ficar repetindo", async () => {
    mockDoPainel.mockRejectedValue(Object.assign(new Error("Você não tem acesso ao Painel desta loja."), { status: 403 }));
    const tree = await montar();
    expect(todoTexto(tree)).toContain("Você não tem acesso ao Painel desta loja.");
    expect(mockDoPainel).toHaveBeenCalledTimes(1);
    tree.unmount();
  });

  it("erro: mensagem e Tentar de novo", async () => {
    // 4xx sem repetir (a query tem retry próprio; um 5xx tentaria mais 1 vez).
    mockDoPainel.mockRejectedValue(Object.assign(new Error("x"), { status: 400 }));
    const tree = await montar();
    expect(tem(tree, "painel-perfumaria-erro")).toBe(true);
    expect(todoTexto(tree)).toContain("Não conseguimos montar o painel agora.");
    mockDoPainel.mockResolvedValue(RESPOSTA);
    await act(async () => { porId(tree, "painel-perfumaria-tentar").props.onPress(); });
    await flush();
    expect(todoTexto(tree)).toContain("Marcas que mais vendem");
    tree.unmount();
  });

  it("celular: uma coluna (painéis com base 100%)", async () => {
    mockLargura = 390;
    const tree = await montar();
    const p = tree.root.findAll((n: any) => idDe(n) === "painel-marcas-vendas" && n.props.style)[0];
    const estilo = [].concat(p.props.style).reduce((a: any, s: any) => ({ ...a, ...(s || {}) }), {});
    expect(estilo.flexBasis).toBe("100%");
    tree.unmount();
  });
});
