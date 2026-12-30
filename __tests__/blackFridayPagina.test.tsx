// ============================================================
// Página "Black Friday" (13/10/2026) — menu, período, seções, Estoque
//
// Decisão do Caio (13/10): "O que vai faltar" NÃO é aba do Estoque. É a
// primeira seção de /black-friday, que fica no menu logo abaixo de Painel.
// O que estes testes seguram:
//
// 1. o item está no NAV logo abaixo de Painel, com chave própria
//    `black_friday` (NAV + MODULE_PLAN_MAP + PERM_TO_MODULES), no plano do
//    Estoque, e some fora do período (13/10/2026 a 02/02/2027);
// 2. cada seção renderiza, na ordem, com título e a linha "por que agora";
// 3. seção que a loja não tem SOME (consolidado, membro sem a permissão):
//    nada de cartão bloqueado;
// 4. o assento reaproveita o cartão de Configurações (sem moldura) e lá
//    fica só o atalho; o vale-troca é espelho do MESMO estado do toggle de
//    Políticas do Caixa;
// 5. o Estoque não ganhou aba nem item novo;
// 6. a página está OCULTA por enquanto: só staff e conta de teste (is_sandbox)
//    veem — menu e rota — até BLACK_FRIDAY_LIBERADA_PARA_TODOS virar true.
// ============================================================
import React from "react";
import fs from "fs";
import path from "path";
import renderer, { act } from "react-test-renderer";

jest.mock("expo-font", () => ({ useFonts: () => [true], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
const mockSalvar = jest.fn();
jest.mock("@/services/api", () => ({ request: jest.fn(), pdvSettingsApi: { save: (...a: any[]) => mockSalvar(...a) } }));
let mockPdv: any;
const mockInvalidate = jest.fn();
jest.mock("@/hooks/usePdvSettings", () => ({
  usePdvSettings: () => ({ settings: mockPdv, isLoading: false, invalidate: mockInvalidate }),
}));
const mockToastErro = jest.fn();
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: (...a: any[]) => mockToastErro(...a), info: jest.fn() } }));
const mockPush = jest.fn();
const mockReplace = jest.fn();
// A porta da rota manda embora com <Redirect> (seguro antes do layout raiz
// montar); aqui ele só anota o destino.
const mockRedirect = jest.fn();
jest.mock("expo-router", () => ({
  router: { push: (...a: any[]) => mockPush(...a), replace: (...a: any[]) => mockReplace(...a) },
  Redirect: (p: any) => { mockRedirect(p.href); return null; },
}));

let mockAuth: any;
jest.mock("@/stores/auth", () => ({ useAuthStore: () => mockAuth }));

let mockVisible: Set<string>;
let mockProntos: boolean;
jest.mock("@/hooks/useVisibleModules", () => {
  const actual = jest.requireActual("@/hooks/useVisibleModules");
  return { ...actual, useVisibleModules: () => mockVisible, useVisibleModulesProntos: () => mockProntos };
});

// De/Por (p-86): sem o backend novo a seção não existe; os testes dela
// estão em promocaoDePor.test.tsx.
jest.mock("@/hooks/useEstoqueConsulta", () => ({ useEstoqueConsulta: () => ({ consulta: false, carregando: false, semCusto: false }) }));
jest.mock("@/hooks/usePromocoesDePor", () => ({
  usePromocoesDePor: () => ({ disponivel: false, carregando: false, ativa: [], agendada: [], encerrada: [], recarregar: () => {} }),
}));
// Crediário para janeiro (p-91): testes em blackFridayCrediarioJaneiro.test.tsx.
jest.mock("@/hooks/useResumoVencimento", () => ({
  useResumoVencimento: () => ({ disponivel: false, carregando: false, dados: undefined, recarregar: () => {} }),
}));
// Black Friday na loja online (p-120): testes em blackFridayLojaOnline.test.tsx.
jest.mock("@/hooks/useCampanhaDaLoja", () => ({
  useCampanhaDaLoja: () => ({ disponivel: false, carregando: false, estado: undefined, salvar: async () => ({}), recarregar: () => {} }),
}));
jest.mock("@/components/CompanyPickerModal", () => ({ CompanyPickerModal: () => null }));

// Os filhos pesados viram casca: o que importa aqui é a MONTAGEM da página.
jest.mock("@/components/screens/blackfriday/OQueVaiFaltar", () => {
  const { View } = jest.requireActual("react-native");
  const R = jest.requireActual("react");
  return { OQueVaiFaltar: () => R.createElement(View, { testID: "ruptura-secao" }) };
});
const mockAssentoProps = jest.fn();
jest.mock("@/components/screens/configuracoes/AssentoTemporadaCard", () => {
  const { View } = jest.requireActual("react-native");
  const R = jest.requireActual("react");
  return {
    AssentoTemporadaCard: (p: any) => {
      mockAssentoProps(p);
      return R.createElement(View, { testID: "assento-temporada" });
    },
  };
});

import { computeVisibleModules, MODULE_PLAN_MAP, PERM_TO_MODULES } from "@/hooks/useVisibleModules";
import {
  BLACK_FRIDAY_ATE, BLACK_FRIDAY_DE, BLACK_FRIDAY_LIBERADA_PARA_TODOS, BLACK_FRIDAY_MOD,
  blackFridayAtivo, blackFridayLiberada, ehContaDeTeste,
} from "@/constants/blackFriday";
import BlackFridayRota from "@/app/(tabs)/black-friday";
import { secoesDaPagina } from "@/components/screens/blackfriday/secoes";
import { PaginaBlackFriday } from "@/components/screens/blackfriday/PaginaBlackFriday";
import { AtalhoAssento } from "@/components/screens/blackfriday/AtalhoAssento";
import { lerValeTrocaLigado, TEXTO_DO_VALE_TROCA } from "@/utils/valeTroca";
import { TABS } from "@/components/screens/estoque/types";

const RAIZ = path.join(__dirname, "..");
const LAYOUT = fs.readFileSync(path.join(RAIZ, "app/(tabs)/_layout.tsx"), "utf8");
const CID = "aaaaaaaa-0000-4000-8000-000000000001";

jest.setTimeout(30000);

function fixarHoje(iso: string) {
  jest.useFakeTimers({
    now: new Date(iso + "T15:00:00Z"),
    doNotFake: [
      "setTimeout", "clearTimeout", "setInterval", "clearInterval", "setImmediate", "clearImmediate",
      "nextTick", "queueMicrotask", "requestAnimationFrame", "cancelAnimationFrame",
      "requestIdleCallback", "cancelIdleCallback", "performance", "hrtime",
    ],
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  fixarHoje("2026-10-13");
  mockAuth = { company: { id: CID, plan: "negocio", member_role: "owner" }, consolidatedView: false, availableCompanies: [{ id: CID }], isStaff: false, isDemo: false, user: { is_staff: false } };
  mockVisible = new Set(["estoque", "configuracoes", BLACK_FRIDAY_MOD]);
  mockProntos = true;
  mockPdv = { cash_tender_modal_enabled: true };
  mockSalvar.mockResolvedValue({});
  try { localStorage.clear(); } catch {}
});
afterEach(() => jest.useRealTimers());

function montar(el: React.ReactElement) {
  let r: renderer.ReactTestRenderer;
  act(() => { r = renderer.create(el); });
  return r!;
}
function ids(r: renderer.ReactTestRenderer, prefixo: string): string[] {
  const out: string[] = [];
  r.root.findAll((n) => typeof n.props.testID === "string" && n.props.testID.startsWith(prefixo), { deep: false })
    .forEach((n) => { if (!out.includes(n.props.testID)) out.push(n.props.testID); });
  return out;
}
function textoDe(node: any): string {
  return (node.children as any[]).map((c) => (typeof c === "string" ? c : textoDe(c))).join("");
}

// ── 1. Menu, módulo e período ────────────────────────────────

describe("item do menu", () => {
  it("está na seção Principal, logo abaixo de Painel, com chave própria e a marca de temporada", () => {
    const linha = LAYOUT.split("\n").find((l) => l.includes('{ s: "Principal"'))!;
    const itens = Array.from(linha.matchAll(/\{ r: "([^"]+)"[^}]*?mod: "([^"]+)"[^}]*\}/g)).map((m) => [m[1], m[2]]);
    expect(itens.slice(0, 2)).toEqual([["/", "painel"], ["/black-friday", "black_friday"]]);
    expect(linha).toContain('{ r: "/black-friday", l: "Black Friday", ic: "tag", mod: "black_friday", temporada: true }');
  });

  it("é filtrado por período e por quem vê (hook), no Sidebar e no MBar", () => {
    expect(LAYOUT).toContain("if (item.temporada && blackFridayOn !== true) return false;");
    expect(Array.from(LAYOUT.matchAll(/const blackFridayOn = useBlackFridayLiberada\(\);/g))).toHaveLength(2);
    // 16/11/2026 (p-128): o buildRawNav ganhou um argumento depois deste
    // (personalizadosOn). O que se confere aqui é o mesmo: o filtro da
    // temporada chega ao buildRawNav nas duas chamadas.
    expect(Array.from(LAYOUT.matchAll(/buildRawNav\([^)]*matconEnabled, blackFridayOn\b/g))).toHaveLength(2);
  });

  it("nenhum outro item do NAV herda a chave", () => {
    expect(Array.from(LAYOUT.matchAll(/mod: "black_friday"/g))).toHaveLength(1);
  });

  it("a rota existe como arquivo", () => {
    expect(fs.existsSync(path.join(RAIZ, "app/(tabs)/black-friday.tsx"))).toBe(true);
  });
});

describe("módulo black_friday", () => {
  it("MODULE_PLAN_MAP: o mesmo plano do Estoque", () => {
    expect(MODULE_PLAN_MAP[BLACK_FRIDAY_MOD]).toBe("essencial");
    expect(MODULE_PLAN_MAP[BLACK_FRIDAY_MOD]).toBe(MODULE_PLAN_MAP["estoque"]);
  });

  it("PERM_TO_MODULES: quem tem estoque ou configurações", () => {
    expect(PERM_TO_MODULES["estoque"]).toContain(BLACK_FRIDAY_MOD);
    expect(PERM_TO_MODULES["configuracoes"]).toContain(BLACK_FRIDAY_MOD);
    Object.keys(PERM_TO_MODULES)
      .filter((k) => k !== "estoque" && k !== "configuracoes")
      .forEach((k) => expect(PERM_TO_MODULES[k]).not.toContain(BLACK_FRIDAY_MOD));
  });

  it("visibilidade: dono vê em qualquer plano; membro sem estoque nem configurações não vê", () => {
    ["essencial", "negocio", "expansao"].forEach((p) =>
      expect(computeVisibleModules(p, {}, null).has(BLACK_FRIDAY_MOD)).toBe(true)
    );
    const soEstoque = { is_owner: false, permissions: { estoque: true } };
    const soConfig = { is_owner: false, permissions: { configuracoes: true } };
    const nenhuma = { is_owner: false, permissions: { pdv: true, financeiro: true } };
    expect(computeVisibleModules("essencial", {}, soEstoque).has(BLACK_FRIDAY_MOD)).toBe(true);
    expect(computeVisibleModules("essencial", {}, soConfig).has(BLACK_FRIDAY_MOD)).toBe(true);
    expect(computeVisibleModules("essencial", {}, nenhuma).has(BLACK_FRIDAY_MOD)).toBe(false);
  });

  it("override false esconde a página", () => {
    expect(computeVisibleModules("negocio", { [BLACK_FRIDAY_MOD]: false }, null).has(BLACK_FRIDAY_MOD)).toBe(false);
  });
});

describe("período (constante única)", () => {
  it("vai de 13/10/2026 a 02/02/2027, extremos inclusos", () => {
    expect(BLACK_FRIDAY_DE).toBe("2026-10-13");
    expect(BLACK_FRIDAY_ATE).toBe("2027-02-02");
    expect(blackFridayAtivo("2026-10-12")).toBe(false);
    expect(blackFridayAtivo("2026-10-13")).toBe(true);
    expect(blackFridayAtivo("2026-11-30")).toBe(true);
    expect(blackFridayAtivo("2027-02-02")).toBe(true);
    expect(blackFridayAtivo("2027-02-03")).toBe(false);
  });

  it("sem argumento usa o dia de hoje em Brasília", () => {
    fixarHoje("2027-02-03");
    expect(blackFridayAtivo()).toBe(false);
    jest.useRealTimers();
    fixarHoje("2026-12-24");
    expect(blackFridayAtivo()).toBe(true);
  });
});

// ── 2. Quais seções ──────────────────────────────────────────

describe("secoesDaPagina", () => {
  const todos = new Set(["estoque", "configuracoes", BLACK_FRIDAY_MOD]);

  it("loja com tudo: ruptura, assento e vale-troca, nessa ordem", () => {
    expect(secoesDaPagina({ visible: todos, consolidatedView: false, hoje: "2026-10-13" }).map((s) => s.chave))
      .toEqual(["ruptura", "assento", "vale_troca"]);
  });

  it("consolidado: assento e vale-troca são por empresa e somem; a promoção pede a empresa", () => {
    const s = secoesDaPagina({ visible: todos, consolidatedView: true, hoje: "2026-10-13" });
    expect(s.map((x) => x.chave)).toEqual(["de_por", "ruptura"]);
    expect(s[0].variante).toBe("escolher_empresa");
  });

  it("sem o módulo da função a seção some", () => {
    expect(secoesDaPagina({ visible: new Set(["configuracoes"]), consolidatedView: false, hoje: "2026-10-13" }).map((s) => s.chave))
      .toEqual(["assento", "vale_troca"]);
    // o módulo do WhatsApp não decide nenhuma seção da página
    expect(secoesDaPagina({ visible: new Set(["whatsapp"]), consolidatedView: false, hoje: "2026-10-13" }).map((s) => s.chave))
      .toEqual([]);
    expect(secoesDaPagina({ visible: new Set(["estoque"]), consolidatedView: false, hoje: "2026-10-13" }).map((s) => s.chave))
      .toEqual(["ruptura"]);
  });

  it("depois do último dia de troca (31/01/2027) sobra a ruptura", () => {
    expect(secoesDaPagina({ visible: todos, consolidatedView: false, hoje: "2027-01-31" }).map((s) => s.chave))
      .toEqual(["ruptura", "assento", "vale_troca"]);
    expect(secoesDaPagina({ visible: todos, consolidatedView: false, hoje: "2027-02-01" }).map((s) => s.chave))
      .toEqual(["ruptura"]);
  });

  it("cada seção traz a linha de 'por que agora'", () => {
    secoesDaPagina({ visible: todos, consolidatedView: false, hoje: "2026-10-13" })
      .forEach((s) => expect(s.porQueAgora.length).toBeGreaterThan(20));
  });
});

// ── 3. A página ──────────────────────────────────────────────

describe("PaginaBlackFriday", () => {
  it("renderiza as três seções, numeradas, cada uma com título e 'por que agora'", () => {
    const r = montar(<PaginaBlackFriday />);
    expect(ids(r, "bf-secao-").filter((i) => !i.endsWith("-por-que"))).toEqual([
      "bf-secao-ruptura", "bf-secao-assento", "bf-secao-vale-troca",
    ]);
    const ruptura = textoDe(r.root.findAllByProps({ testID: "bf-secao-ruptura" }, { deep: false })[0]);
    expect(ruptura).toContain("1");
    expect(ruptura).toContain("O que vai faltar");
    expect(ruptura).toContain("Por que agora:");
    const vale = textoDe(r.root.findAllByProps({ testID: "bf-secao-vale-troca" }, { deep: false })[0]);
    expect(vale).toContain("3");
    expect(vale).toContain("Vale-troca no cupom");
    // o conteúdo de cada função está dentro do seu cartão
    expect(r.root.findAllByProps({ testID: "ruptura-secao" }, { deep: false })).toHaveLength(1);
    expect(r.root.findAllByProps({ testID: "assento-temporada" }, { deep: false })).toHaveLength(1);
  });

  it("reaproveita o cartão do assento, sem moldura, com a empresa e o dono", () => {
    montar(<PaginaBlackFriday />);
    expect(mockAssentoProps).toHaveBeenCalledWith(
      expect.objectContaining({ companyId: CID, isOwner: true, semMoldura: true, emAtraso: false })
    );
  });

  // p-105 (11/11/2026): /black-friday#assento rola até esta âncora.
  it("a seção do assento tem a âncora 'assento' (nativeID vira id na web)", () => {
    const r = montar(<PaginaBlackFriday />);
    const secao = r.root.findAllByProps({ testID: "bf-secao-assento" }, { deep: false })[0];
    expect(secao.props.nativeID).toBe("assento");
    // Só o assento tem âncora.
    expect(r.root.findAllByProps({ testID: "bf-secao-ruptura" }, { deep: false })[0].props.nativeID).toBeUndefined();
  });

  it("em atraso (cobrança vencida): o cartão do assento sabe e regulariza antes de contratar", () => {
    mockAuth = { ...mockAuth, trialActive: false, company: { ...mockAuth.company, billing_status: "overdue" } };
    montar(<PaginaBlackFriday />);
    expect(mockAssentoProps).toHaveBeenLastCalledWith(expect.objectContaining({ emAtraso: true }));
    mockAuth = { ...mockAuth, company: { ...mockAuth.company, billing_status: "active" } };
    montar(<PaginaBlackFriday />);
    expect(mockAssentoProps).toHaveBeenLastCalledWith(expect.objectContaining({ emAtraso: false }));
  });

  it("membro não-dono recebe isOwner=false; staff da Aura conta como dono", () => {
    mockAuth = { ...mockAuth, company: { ...mockAuth.company, member_role: "member" } };
    montar(<PaginaBlackFriday />);
    expect(mockAssentoProps).toHaveBeenLastCalledWith(expect.objectContaining({ isOwner: false }));
    mockAuth = { ...mockAuth, isStaff: true };
    montar(<PaginaBlackFriday />);
    expect(mockAssentoProps).toHaveBeenLastCalledWith(expect.objectContaining({ isOwner: true }));
  });

  it("consolidado: a promoção pede a empresa, a ruptura soma, e nenhum cartão bloqueado no lugar das outras", () => {
    mockAuth = { ...mockAuth, company: null, consolidatedView: true, availableCompanies: [{ id: CID }, { id: "x" }] };
    const r = montar(<PaginaBlackFriday />);
    expect(ids(r, "bf-secao-").filter((i) => !i.endsWith("-por-que"))).toEqual(["bf-secao-de-por", "bf-secao-ruptura"]);
    expect(r.root.findAllByProps({ testID: "promo-escolher-empresa" }, { deep: false })).toHaveLength(1);
    expect(textoDe(r.root)).toContain("Consolidado · 2 empresas");
    expect(textoDe(r.root)).not.toMatch(/bloquead|assine|upgrade/i);
  });

  it("membro só com a permissão de estoque: só a ruptura", () => {
    mockVisible = new Set(["estoque", BLACK_FRIDAY_MOD]);
    const r = montar(<PaginaBlackFriday />);
    expect(ids(r, "bf-secao-").filter((i) => !i.endsWith("-por-que"))).toEqual(["bf-secao-ruptura"]);
  });

  it("sem nenhuma função disponível, diz isso em vez de ficar em branco", () => {
    mockVisible = new Set([BLACK_FRIDAY_MOD]);
    const r = montar(<PaginaBlackFriday />);
    expect(r.root.findAllByProps({ testID: "black-friday-sem-secoes" }, { deep: false })).toHaveLength(1);
  });
});

describe("vale-troca: espelho do mesmo estado (pdv_settings)", () => {
  function chave(r: renderer.ReactTestRenderer) {
    return r.root.findAllByProps({ testID: "toggle-vale-troca-bf" }, { deep: false })[0];
  }
  const esperar = () => act(async () => { await Promise.resolve(); });

  it("lê o mesmo estado do bloco No fechamento (Caixa e vendas): desligado por padrão, ligado só se pdv_settings diz true", () => {
    expect(chave(montar(<PaginaBlackFriday />)).props.value).toBe(false);
    mockPdv = { vale_troca_enabled: true };
    expect(chave(montar(<PaginaBlackFriday />)).props.value).toBe(true);
  });

  it("desligar aqui grava pdv_settings.vale_troca_enabled com o objeto inteiro", async () => {
    mockPdv = { cash_tender_modal_enabled: true, vale_troca_enabled: true };
    const r = montar(<PaginaBlackFriday />);
    await act(async () => { await chave(r).props.onValueChange(false); });
    expect(mockSalvar).toHaveBeenCalledWith(CID, { cash_tender_modal_enabled: true, vale_troca_enabled: false });
    expect(mockInvalidate).toHaveBeenCalled();
  });

  it("falha ao salvar: avisa e volta ao valor do servidor", async () => {
    mockPdv = { vale_troca_enabled: true };
    mockSalvar.mockRejectedValueOnce({ data: { error: "Sem permissão" } });
    const r = montar(<PaginaBlackFriday />);
    await act(async () => { await chave(r).props.onValueChange(false); });
    await esperar();
    expect(mockToastErro).toHaveBeenCalledWith("Sem permissão");
    expect(chave(r).props.value).toBe(true);
  });

  it("a preferência antiga do navegador não conta mais (mesma regra do card)", () => {
    localStorage.setItem("aura:vale-troca-no-cupom:" + CID, "1");
    expect(lerValeTrocaLigado(CID, mockPdv)).toBe(false);
    expect(chave(montar(<PaginaBlackFriday />)).props.value).toBe(false);
  });

  it("o texto é o do bloco No fechamento, sem as datas da antiga campanha", () => {
    const r = montar(<PaginaBlackFriday />);
    const t = textoDe(r.root.findAllByProps({ testID: "vale-troca-texto" }, { deep: false })[0]);
    expect(t).toBe(TEXTO_DO_VALE_TROCA);
    expect(t).not.toContain("31/01/2027");
  });

  it("desligado: sem o campo de prazo; ligado: o mesmo campo de Caixa e vendas", () => {
    expect(montar(<PaginaBlackFriday />).root.findAllByProps({ testID: "vale-troca-prazo" }, { deep: false })).toHaveLength(0);
    mockPdv = { vale_troca_enabled: true, vale_troca_prazo_dias: 15 };
    const r = montar(<PaginaBlackFriday />);
    expect(r.root.findAllByProps({ testID: "vale-troca-prazo" }, { deep: false })).toHaveLength(1);
    const on = r.root.findAllByProps({ testID: "vale-troca-prazo-atalho-15" }, { deep: false })[0];
    expect(on.props.accessibilityState.selected).toBe(true);
  });

  it("escolher o prazo aqui grava vale_troca_prazo_dias com o objeto inteiro", async () => {
    mockPdv = { cash_tender_modal_enabled: true, vale_troca_enabled: true };
    const r = montar(<PaginaBlackFriday />);
    const atalho = r.root.findAllByProps({ testID: "vale-troca-prazo-atalho-60" }, { deep: false })[0];
    await act(async () => { await atalho.props.onPress(); });
    expect(mockSalvar).toHaveBeenCalledWith(CID, { cash_tender_modal_enabled: true, vale_troca_enabled: true, vale_troca_prazo_dias: 60 });
  });

  it("usa o mesmo hook e o mesmo serviço do bloco No fechamento", () => {
    // 29/11/2026 (PR B): o PdvSettingsCard foi dividido em blocos; o estado único mora em casca/pdv.tsx e o vale-troca em casca/caixa.tsx.
    const card = fs.readFileSync(path.join(RAIZ, "components/screens/configuracoes/casca/pdv.tsx"), "utf8")
      + fs.readFileSync(path.join(RAIZ, "components/screens/configuracoes/casca/caixa.tsx"), "utf8");
    const espelho = fs.readFileSync(path.join(RAIZ, "components/screens/blackfriday/ValeTrocaEspelho.tsx"), "utf8");
    // 10/11/2026: o card grava pela fila do useSalvarPdvSettings, que lê o
    // mesmo usePdvSettings e grava pelo mesmo pdvSettingsApi.save.
    const fila = fs.readFileSync(path.join(RAIZ, "hooks/useSalvarPdvSettings.ts"), "utf8");
    expect(card).toContain("useSalvarPdvSettings");
    [fila, espelho].forEach((f) => {
      expect(f).toContain("usePdvSettings");
      expect(f).toContain("pdvSettingsApi.save(");
    });
    [card, espelho].forEach((f) => {
      expect(f).toContain("lerValeTrocaLigado(");
    });
  });
});

// ── 4. Configurações: só o atalho ────────────────────────────

describe("quem vê a página (aberta para todos desde 09/11)", () => {
  const lojista = { isStaff: false, isDemo: false, user: { is_staff: false }, company: { is_sandbox: false } };
  const noPeriodo = "2026-11-30";

  it("abertura (09/11/2026): a constante de liberação geral está ligada", () => {
    expect(BLACK_FRIDAY_LIBERADA_PARA_TODOS).toBe(true);
    expect(blackFridayLiberada(lojista, noPeriodo)).toBe(true);
  });

  it("com a constante desligada, lojista comum NÃO vê, mesmo dentro do período", () => {
    expect(blackFridayAtivo(noPeriodo)).toBe(true);
    expect(blackFridayLiberada(lojista, noPeriodo, false)).toBe(false);
  });

  it("staff vê (isStaff do store ou is_staff do usuário)", () => {
    expect(blackFridayLiberada({ ...lojista, isStaff: true }, noPeriodo)).toBe(true);
    expect(blackFridayLiberada({ ...lojista, user: { is_staff: true } }, noPeriodo)).toBe(true);
  });

  it("conta de teste (empresa sandbox) vê", () => {
    expect(ehContaDeTeste({ ...lojista, company: { is_sandbox: true } })).toBe(true);
    expect(blackFridayLiberada({ ...lojista, company: { is_sandbox: true } }, noPeriodo)).toBe(true);
  });

  it("com a constante em true libera para todo mundo — dentro do período", () => {
    expect(blackFridayLiberada(lojista, noPeriodo, true)).toBe(true);
    expect(blackFridayLiberada(lojista, "2026-10-12", true)).toBe(false);
    expect(blackFridayLiberada(lojista, "2027-02-03", true)).toBe(false);
  });

  it("staff também respeita o período", () => {
    expect(blackFridayLiberada({ ...lojista, isStaff: true }, "2027-02-03")).toBe(false);
    expect(blackFridayLiberada({ ...lojista, isStaff: true }, "2026-10-12")).toBe(false);
  });

  it("acesso direto pela URL: sem o módulo da Black Friday cai no Painel e não renderiza a página", () => {
    mockVisible = new Set(["painel"]);
    const r = montar(<BlackFridayRota />);
    expect(r.toJSON()).toBeNull();
    expect(mockRedirect).toHaveBeenCalledWith("/");
    // Nunca o router.replace no efeito: na recarga ele rodava antes do
    // layout raiz montar e derrubava o app (QA 08/11/2026).
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("acesso direto pela URL: staff vê a página e nada redireciona", () => {
    mockAuth = { ...mockAuth, isStaff: true };
    const r = montar(<BlackFridayRota />);
    expect(r.root.findAllByProps({ testID: "pagina-black-friday" }, { deep: false })).toHaveLength(1);
    expect(mockRedirect).not.toHaveBeenCalled();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("recarga: antes da sessão e das permissões carregarem não decide nada (nem página, nem redirect)", () => {
    // Primeiro render de uma recarga: sem usuário nem empresa ainda.
    mockProntos = false;
    mockAuth = { company: null, consolidatedView: false, isStaff: false, isDemo: false, user: null, token: null, isHydrated: false };
    mockVisible = new Set(["painel"]);
    const r = montar(<BlackFridayRota />);
    expect(r.toJSON()).toBeNull();
    expect(mockRedirect).not.toHaveBeenCalled();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("recarga de quem tem acesso: quando a sessão chega, fica na página", () => {
    mockProntos = false;
    mockAuth = { ...mockAuth, isStaff: true };
    const r = montar(<BlackFridayRota />);
    expect(r.toJSON()).toBeNull();
    mockProntos = true;
    act(() => { r.update(<BlackFridayRota />); });
    expect(r.root.findAllByProps({ testID: "pagina-black-friday" }, { deep: false })).toHaveLength(1);
    expect(mockRedirect).not.toHaveBeenCalled();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("recarga sem sessão (deslogado): a tela fica vazia e o login fica com o AuthGuard", () => {
    // useVisibleModulesProntos é false sem token: a rota não disputa a navegação.
    mockProntos = false;
    mockAuth = { company: null, consolidatedView: false, isStaff: false, isDemo: false, user: null, token: null, isHydrated: true };
    const r = montar(<BlackFridayRota />);
    expect(r.toJSON()).toBeNull();
    expect(mockRedirect).not.toHaveBeenCalled();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("acesso direto pela URL: conta de teste vê a página", () => {
    mockAuth = { ...mockAuth, company: { ...mockAuth.company, is_sandbox: true } };
    const r = montar(<BlackFridayRota />);
    expect(r.root.findAllByProps({ testID: "pagina-black-friday" }, { deep: false })).toHaveLength(1);
  });

  it("staff sem o módulo (override/permissão) também cai no Painel", () => {
    mockAuth = { ...mockAuth, isStaff: true };
    mockVisible = new Set(["estoque"]);
    const r = montar(<BlackFridayRota />);
    expect(r.toJSON()).toBeNull();
    expect(mockRedirect).toHaveBeenCalledWith("/");
  });

  it("fora do período nem staff entra", () => {
    jest.useRealTimers();
    fixarHoje("2027-02-10");
    mockAuth = { ...mockAuth, isStaff: true };
    const r = montar(<BlackFridayRota />);
    expect(r.toJSON()).toBeNull();
    expect(mockRedirect).toHaveBeenCalledWith("/");
  });
});

describe("atalho em Configurações › Plano", () => {
  beforeEach(() => { mockAuth = { ...mockAuth, isStaff: true }; });

  it("leva direto ao cartão do assento na página Black Friday (p-105)", () => {
    const r = montar(<AtalhoAssento />);
    const atalho = r.root.findAllByProps({ testID: "atalho-assento-black-friday" }, { deep: false })[0];
    expect(textoDe(atalho)).toContain("Ver na página Black Friday");
    act(() => { atalho.props.onPress(); });
    expect(mockPush).toHaveBeenCalledWith("/black-friday#assento");
  });

  it("some junto com a página: sem o módulo, fora do período ou depois da janela do assento", () => {
    // Desde a abertura (09/11/2026) o lojista comum vê a página; sem o
    // módulo da Black Friday o atalho some.
    mockAuth = { ...mockAuth, isStaff: false };
    mockVisible = new Set(["estoque", "configuracoes"]);
    expect(montar(<AtalhoAssento />).toJSON()).toBeNull();

    mockAuth = { ...mockAuth, isStaff: true };
    mockVisible = new Set(["estoque", "configuracoes"]);
    expect(montar(<AtalhoAssento />).toJSON()).toBeNull();

    mockVisible = new Set([BLACK_FRIDAY_MOD]);
    jest.useRealTimers();
    fixarHoje("2027-02-01"); // página no ar, assento já encerrado (até 31/01)
    expect(montar(<AtalhoAssento />).toJSON()).toBeNull();

    jest.useRealTimers();
    fixarHoje("2027-02-10"); // página fora do ar
    expect(montar(<AtalhoAssento />).toJSON()).toBeNull();
  });

  it("Configurações não monta mais o cartão — só o atalho", () => {
    // 29/11/2026: Configurações virou casca + grupos; o atalho mora em Plano e conta.
    const fonte = fs.readFileSync(path.join(RAIZ, "components/screens/configuracoes/casca/conta.tsx"), "utf8");
    expect(fonte).toContain("<AtalhoAssento />");
    expect(fonte).not.toContain("<AssentoTemporadaCard");
  });
});

// ── 5. O Estoque não ganhou nada ─────────────────────────────

describe("Estoque", () => {
  it("as abas continuam Produtos, Alertas e Etiquetas", () => {
    expect(TABS).toEqual(["Produtos", "Alertas", "Etiquetas"]);
  });

  it("a tela de Estoque não conhece a ruptura nem a Black Friday", () => {
    const fonte = fs.readFileSync(path.join(RAIZ, "app/(tabs)/estoque.tsx"), "utf8");
    expect(fonte).not.toMatch(/ruptura|vai faltar|black-friday|blackfriday|black_friday/i);
  });

  it("não existe rota /estoque/ruptura nem módulo estoque.ruptura", () => {
    expect(fs.existsSync(path.join(RAIZ, "app/(tabs)/estoque/ruptura.tsx"))).toBe(false);
    expect(MODULE_PLAN_MAP["estoque.ruptura"]).toBeUndefined();
    expect(LAYOUT).not.toContain("estoque/ruptura");
    // 11/11/2026 (p-108): a conferência de estoque entrou na mesma permissão.
    // 16/12/2026 (ap-34): e o Para conferir (pendências da venda offline).
    // 18/12/2026 (perfumaria, fase 1): e a tela Validades; (fase 2) e os Kits.
    // 28/12/2026: e o Histórico do produto (/estoque/historico, sem item no menu).
    // 30/12/2026: e Avisar clientes (/estoque/avisar-clientes, sem item no menu).
    // 30/12/2026: e Guardar os vendidos (/estoque/vendidos-sem-cadastro, sem item no menu).
    // 30/12/2026: e a entrada do ChatGPT (/chatgpt e /chatgpt/lista, sem item no menu).
    // 30/12/2026: e a mudança (/mudanca e /mudanca/cadastros, sem item no menu).
    expect(PERM_TO_MODULES["estoque"]).toEqual(["estoque", BLACK_FRIDAY_MOD, "fornecedores", "conferencia_estoque", "para_conferir", "validades", "kits", "estoque.historico_produto", "onboarding.entrada_chatgpt", "estoque.colar_lista", "estoque.vendidos_sem_cadastro", "estoque.artes", "estoque.avisar_chegada", "mudanca", "mudanca.cadastros"]);
  });
});
