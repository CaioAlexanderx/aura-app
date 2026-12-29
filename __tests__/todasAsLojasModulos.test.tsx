// ============================================================
// pv-01 (28/12/2026): em "Todas as lojas" o app tratava a pessoa como plano
// Essencial (`company` null). O que este teste segura:
//   1. o menu mostra o que ALGUMA loja libera, sem passar da permissão;
//   2. enquanto os dados chegam, nunca mostra de mais nem decide cedo;
//   3. a linha do plano no rodapé não mente;
//   4. a tela de uma loja só pede a loja, e só oferece as que têm o módulo;
//   5. quem tem uma loja só não nota nada.
// Nomes inventados.
// ============================================================
import React from "react";
import fs from "fs";
import path from "path";
import renderer, { act } from "react-test-renderer";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

let mockAuth: any;
jest.mock("@/stores/auth", () => ({ useAuthStore: (sel?: any) => (sel ? sel(mockAuth) : mockAuth) }));
const mockRequest = jest.fn();
jest.mock("@/services/api", () => ({ request: (...a: any[]) => mockRequest(...a) }));
jest.mock("@/components/Icon", () => ({ Icon: () => null }));
// O Modal do react-native-web usa um portal do react-dom, que o test-renderer não conhece.
jest.mock("react-native", () => Object.assign({}, jest.requireActual("react-native"), { Modal: ({ visible, children }: any) => (visible === false ? null : children) }));

import { Text } from "react-native";
import { computeVisibleModules, useModulosPorLoja, useVisibleModules, useVisibleModulesProntos } from "@/hooks/useVisibleModules";
import { algumaLojaNoNegocio, linhaDoPlanoNoMenu, planoDoGrupo } from "@/utils/planoDoGrupo";
import { TelaDeUmaLoja } from "@/components/TelaDeUmaLoja";

const ESS = { id: "a", trade_name: "Loja Azul", plan: "essencial", is_primary: true };
const NEG = { id: "b", trade_name: "Loja Bela", plan: "negocio" };
const NEG2 = { id: "c", trade_name: "Loja Casa", plan: "negocio" };
const EXP = { id: "d", trade_name: "Loja Doce", plan: "expansao" };
const DONO = { is_owner: true };
const VENDEDORA = { is_owner: false, permissions: { painel: true, pdv: true, vendas: true } };
const CAIXA = { is_owner: false, permissions: { painel: true, pdv: true } };

const switchCompany = jest.fn(async (_id: string) => {});
const todas = (lojas: any[], extra: any = {}) => ({
  company: null, consolidatedView: true, availableCompanies: lojas, companiesLoading: false, switching: false,
  token: "t", isHydrated: true, user: { id: "u1" }, switchCompany, loadCompanies: jest.fn(async () => {}), ...extra,
});
const uma = (company: any, extra: any = {}) => ({ ...todas([company]), company, consolidatedView: false, ...extra });

let visto: { mods: Set<string>; prontos: boolean; porLoja: { id: string; modulos: Set<string> }[] };
function Sonda() {
  visto = { mods: useVisibleModules(), prontos: useVisibleModulesProntos(), porLoja: useModulosPorLoja() };
  return null;
}
const montadas: renderer.ReactTestRenderer[] = [];
async function montar(el: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  let t!: renderer.ReactTestRenderer;
  await act(async () => { t = renderer.create(<QueryClientProvider client={qc}>{el}</QueryClientProvider>); });
  for (let i = 0; i < 4; i++) await act(async () => { await new Promise((ok) => setTimeout(ok, 0)); });
  montadas.push(t);
  return t;
}
const textos = (t: renderer.ReactTestRenderer) => JSON.stringify(t.toJSON());
const ordenados = (s: Set<string>) => [...s].sort();

beforeEach(() => {
  jest.clearAllMocks();
  window.sessionStorage.clear();
  mockRequest.mockResolvedValue(DONO);
  mockAuth = todas([ESS, NEG]);
});
afterEach(() => { while (montadas.length) { const t = montadas.pop()!; act(() => t.unmount()); } });

describe("módulos em \"Todas as lojas\"", () => {
  test("lojas de planos diferentes: vale o que a do Negócio libera, e nada além", async () => {
    await montar(<Sonda />);
    for (const m of ["crediario", "agendamento", "canal", "whatsapp", "vendas", "painel"]) expect(visto.mods.has(m)).toBe(true);
    expect(visto.mods.has("agentes")).toBe(false);
    expect(ordenados(visto.mods)).toEqual(ordenados(computeVisibleModules("negocio", null, DONO)));
  });

  test("todas no Essencial: nada do Negócio aparece", async () => {
    mockAuth = todas([ESS, { ...ESS, id: "z" }]);
    await montar(<Sonda />);
    expect(ordenados(visto.mods)).toEqual(ordenados(computeVisibleModules("essencial", null, DONO)));
    expect(visto.mods.has("crediario")).toBe(false);
  });

  test("uma na Expansão: os Agentes entram", async () => {
    mockAuth = todas([ESS, EXP]);
    await montar(<Sonda />);
    expect(visto.mods.has("agentes")).toBe(true);
  });

  test("membro com permissão restrita: a permissão manda sobre o plano de qualquer loja", async () => {
    mockAuth = todas([ESS, NEG, EXP]);
    mockRequest.mockResolvedValue(VENDEDORA);
    await montar(<Sonda />);
    expect(visto.mods.has("crediario")).toBe(true); // vem com Vendas
    for (const m of ["canal", "whatsapp", "agentes", "financeiro", "configuracoes", "estoque"]) expect(visto.mods.has(m)).toBe(false);
  });

  test("quem só tem o Caixa não ganha o Crediário", async () => {
    mockRequest.mockResolvedValue(CAIXA);
    await montar(<Sonda />);
    expect(visto.mods.has("pdv")).toBe(true);
    expect(visto.mods.has("crediario")).toBe(false);
  });

  test("whatsapp_loja do seletor: o servidor fecha numa loja e abre na outra", async () => {
    mockAuth = todas([{ ...NEG, whatsapp_loja: { liberado: false } }]);
    await montar(<Sonda />);
    expect(visto.mods.has("whatsapp")).toBe(false);
    mockAuth = todas([{ ...ESS, whatsapp_loja: { liberado: true } }]);
    await montar(<Sonda />);
    expect(visto.mods.has("whatsapp")).toBe(true);
    expect(visto.mods.has("crediario")).toBe(false);
  });

  test("module_overrides, se o seletor passar a mandar, entram na conta da loja", async () => {
    mockAuth = todas([{ ...ESS, module_overrides: { crediario: true } }, { ...NEG, module_overrides: { canal: false } }]);
    await montar(<Sonda />);
    expect(visto.porLoja.find((l) => l.id === "a")!.modulos.has("crediario")).toBe(true);
    expect(visto.porLoja.find((l) => l.id === "b")!.modulos.has("canal")).toBe(false);
    expect(visto.mods.has("canal")).toBe(false);
  });
});

describe("enquanto carrega", () => {
  test("a lista de lojas a caminho: só o Essencial, e ainda não decide", async () => {
    mockAuth = todas([], { companiesLoading: true });
    await montar(<Sonda />);
    expect(visto.mods.has("crediario")).toBe(false);
    expect(visto.mods.has("painel")).toBe(true);
    expect(visto.prontos).toBe(false);
  });

  test("a lista falhou: decide sem ela, ninguém fica esperando", async () => {
    mockAuth = todas([], { companiesLoading: false });
    await montar(<Sonda />);
    expect(visto.prontos).toBe(true);
  });

  test("recarregar a lista com ela na tela não volta a esperar", async () => {
    mockAuth = todas([ESS, NEG], { companiesLoading: true });
    await montar(<Sonda />);
    expect(visto.prontos).toBe(true);
  });
});

describe("uma loja só: igual a antes", () => {
  test("Essencial e Negócio veem o do próprio plano, com a liberação avulsa da loja", async () => {
    for (const plan of ["essencial", "negocio", "expansao"]) {
      const module_overrides = { agendamento: true };
      mockAuth = uma({ id: "a", plan, module_overrides });
      await montar(<Sonda />);
      expect(ordenados(visto.mods)).toEqual(ordenados(computeVisibleModules(plan, module_overrides, DONO)));
    }
  });

  test("numa loja, o plano da outra não conta, mesmo com o seletor cheio", async () => {
    mockAuth = { ...uma(ESS), availableCompanies: [ESS, EXP] };
    await montar(<Sonda />);
    expect(visto.mods.has("crediario")).toBe(false);
    expect(visto.prontos).toBe(true);
  });
});

describe("a linha do plano no menu da conta", () => {
  const linha = (company: any, consolidado: boolean, lojas: any[]) => linhaDoPlanoNoMenu({ company, consolidado, lojas });
  test("numa loja, o plano dela", () => {
    expect(linha(ESS, false, [ESS, NEG])).toBe("Plano Essencial");
    expect(linha(NEG, false, [ESS, NEG])).toBe("Plano Negócio");
    expect(linha(EXP, false, [EXP])).toBe("Plano Expansão");
  });
  test("em Todas as lojas: o plano só se for o mesmo em todas", () => {
    expect(linha(null, true, [NEG, NEG2])).toBe("Plano Negócio");
    expect(linha(null, true, [ESS, NEG])).toBe("Todas as lojas");
  });
  test("carregando: não inventa plano", () => {
    expect(linha(null, true, [])).toBe("Todas as lojas");
    expect(linha(null, false, [])).toBe("");
  });
  test("planoDoGrupo e algumaLojaNoNegocio", () => {
    expect(planoDoGrupo([ESS, NEG])).toBeNull();
    expect(planoDoGrupo([NEG, NEG2])).toBe("negocio");
    expect(planoDoGrupo(undefined)).toBeNull();
    expect(algumaLojaNoNegocio([ESS])).toBe(false);
    expect(algumaLojaNoNegocio([ESS, NEG])).toBe(true);
  });
  test("o menu usa a linha e não põe selo de plano no consolidado", () => {
    const layout = fs.readFileSync(path.join(__dirname, "..", "app/(tabs)/_layout.tsx"), "utf8");
    expect(layout).toContain("linhaDoPlanoNoMenu({ company, consolidado: consolidatedView === true, lojas: availableCompanies })");
    expect(layout).toContain("const exigido = consolidatedView || ");
  });
});

describe("TelaDeUmaLoja", () => {
  const Tela = (p: any) => (
    <TelaDeUmaLoja mod="crediario" acao="abrir o Crediário" descricao="O Crediário mostra uma loja por vez." {...p}>
      <Text>a carteira</Text>
    </TelaDeUmaLoja>
  );
  const apertar = async (t: renderer.ReactTestRenderer, rotulo: string) => {
    const alvo = t.root.findAll((n: any) => typeof n.props?.onPress === "function" && n.findAll((x: any) => x.props?.children === rotulo).length > 0).pop()!;
    await act(async () => { alvo.props.onPress(); });
  };

  test("numa loja: a tela abre direto", async () => {
    mockAuth = uma(NEG);
    const t = await montar(<Tela />);
    expect(textos(t)).toContain("a carteira");
    expect(textos(t)).not.toContain("Escolha uma loja");
  });

  test("em Todas as lojas: pede a loja, só com as que têm o módulo, e troca para ela", async () => {
    mockAuth = todas([ESS, NEG, NEG2]);
    const t = await montar(<Tela />);
    expect(textos(t)).not.toContain("a carteira");
    expect(textos(t)).toContain("O Crediário mostra uma loja por vez.");
    expect(textos(t)).toContain("Loja Bela");
    expect(textos(t)).toContain("Loja Casa");
    expect(textos(t)).not.toContain("Loja Azul");
    await apertar(t, "Continuar");
    expect(switchCompany).toHaveBeenCalledWith("b");
  });

  test("a loja lembrada vale só se tiver o módulo", async () => {
    window.sessionStorage.setItem("aura_picker_last_u1_crediario", "a");
    let t = await montar(<Tela />);
    expect(switchCompany).not.toHaveBeenCalled();
    expect(textos(t)).toContain("Selecionar empresa");
    window.sessionStorage.setItem("aura_picker_last_u1_crediario", "b");
    t = await montar(<Tela />);
    expect(switchCompany).toHaveBeenCalledWith("b");
  });

  test("semPerguntar: a janela não abre sozinha, e o que é do grupo aparece junto", async () => {
    const t = await montar(<Tela semPerguntar junto={<Text>as parcelas de hoje</Text>} />);
    expect(textos(t)).toContain("as parcelas de hoje");
    expect(textos(t)).not.toContain("Selecionar empresa");
    await apertar(t, "Escolher loja");
    expect(textos(t)).toContain("Selecionar empresa");
  });

  test("nenhuma loja tem o módulo: a própria tela diz o que falta", async () => {
    mockAuth = todas([ESS]);
    const t = await montar(<Tela />);
    expect(textos(t)).toContain("a carteira");
  });

  test("lista vazia: pede de novo as lojas, sem mostrar a tela", async () => {
    mockAuth = todas([]);
    const t = await montar(<Tela />);
    expect(mockAuth.loadCompanies).toHaveBeenCalledTimes(1);
    expect(textos(t)).not.toContain("a carteira");
  });

  test("destino: a loja escolhida abre nele", async () => {
    const t = await montar(<Tela destino="/clientes?aba=avaliacoes" />);
    await apertar(t, "Continuar");
    expect(window.sessionStorage.getItem("aura_post_switch_redirect")).toBe("/clientes?aba=avaliacoes");
  });

  test("as telas do Negócio que leem uma loja por vez passam por ela, com o módulo do menu", () => {
    const ler = (p: string) => fs.readFileSync(path.join(__dirname, "..", "app/(tabs)", p), "utf8");
    expect(ler("crediario.tsx")).toMatch(/<TelaDeUmaLoja\s+mod="crediario"/);
    expect(ler("crediario/settings.tsx")).toContain('<TelaDeUmaLoja mod="crediario.config"');
    expect(ler("canal.tsx")).toContain('<TelaDeUmaLoja mod="canal"');
    expect(ler("agendamento.tsx")).toContain('<TelaDeUmaLoja mod="agendamento"');
    expect(ler("agentes.tsx")).toContain('<TelaDeUmaLoja mod="agentes"');
  });
});
