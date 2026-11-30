// ============================================================
// Plano e conta no desenho novo (PR C, 29/11/2026): as variantes `novo` do ReferralCard e do cartão Aplicativo,
// e a linha dos avisos no celular. Mesmo comportamento, mesmos estados e textos de antes; só o desenho muda.
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";

jest.mock("expo-font", () => ({ useFonts: () => [true], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
const mockToast = { success: jest.fn(), error: jest.fn(), info: jest.fn() };
jest.mock("@/components/Toast", () => ({ toast: { success: (...a: any[]) => mockToast.success(...a), error: (...a: any[]) => mockToast.error(...a), info: jest.fn() } }));
let mockAuth: any;
jest.mock("@/stores/auth", () => ({ useAuthStore: () => mockAuth }));
const mockMine = jest.fn();
const mockGenerate = jest.fn();
jest.mock("@/services/api", () => ({ referralsApi: { mine: (...a: any[]) => mockMine(...a), generate: (...a: any[]) => mockGenerate(...a) } }));

let mockInstalado = false; let mockPodeInstalar = false; let mockIphone = false;
const mockInstalar = jest.fn();
jest.mock("@/hooks/useInstalarApp", () => ({
  useInstalarApp: () => ({ instalado: mockInstalado, podeInstalar: mockPodeInstalar, ehIphone: mockIphone, instalar: mockInstalar, enderecoDoPainel: "app.exemplo.com.br" }),
}));
const mockAtualizar = jest.fn();
jest.mock("@/hooks/useAtualizarApp", () => ({
  useAtualizarApp: () => ({ estado: "atualizado", atualizar: mockAtualizar, ocupado: false }),
  detalheDaAtualizacao: () => "Você está na versão mais nova.",
  rotuloDaAtualizacao: () => "Atualizado",
}));
jest.mock("@/hooks/useAvisoDeCongelamento", () => ({ useAvisoDeCongelamento: () => null }));
jest.mock("@/components/GuiaInstalarIphone", () => ({ GuiaInstalarIphone: ({ visible }: any) => require("react").createElement("View", { testID: "guia-iphone", "data-visivel": String(!!visible) }) }));
let mockEstado = "inativo";
const mockAtivar = jest.fn(async () => "ativo");
jest.mock("@/services/webPush", () => ({ estadoDoAviso: () => Promise.resolve(mockEstado), ativarAviso: (...a: any[]) => (mockAtivar as any)(...a), desativarAviso: jest.fn(async () => "inativo") }));

import { ReferralCard } from "@/components/ReferralCard";
import { AuraNoCelularCard, LinhaDoAviso } from "@/components/screens/configuracoes/AuraNoCelularCard";
import { ALVO_INDICACAO } from "@/utils/focoIndicacao";

const texto = (t: renderer.ReactTestRenderer) => JSON.stringify(t.toJSON());
async function montar(el: React.ReactElement) {
  let tree!: renderer.ReactTestRenderer;
  await act(async () => { tree = renderer.create(el); });
  for (let i = 0; i < 4; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
  return tree;
}
const marcado = (t: renderer.ReactTestRenderer) => t.root.findAll((n) => (n.props as any).dataSet && (n.props as any).dataSet.tour === ALVO_INDICACAO).length;
const porId = (t: renderer.ReactTestRenderer, id: string) => t.root.findAll((n) => (n.props as any).testID === id && typeof (n.props as any).onPress === "function")[0];

beforeEach(() => {
  jest.clearAllMocks();
  mockAuth = { user: { email_verified: true }, isDemo: false, token: "t" };
  mockMine.mockResolvedValue({ code: { code: "LUME-7K2Q" }, stats: { total: 3, completed: 2, pending: 1 } });
  mockInstalado = false; mockPodeInstalar = false; mockIphone = false; mockEstado = "inativo";
  (global as any).navigator.clipboard = { writeText: jest.fn() };
});

describe("Indique e ganhe (variante nova)", () => {
  it("com código: o código, Copiar, Mandar pelo WhatsApp, a contagem e a marca do foco", async () => {
    const tree = await montar(<ReferralCard novo />);
    const t = texto(tree);
    expect(t).toContain("Indique e ganhe");
    expect(t).toContain("LUME-7K2Q");
    expect(t).toContain("Copiar");
    expect(t).toContain("Mandar pelo WhatsApp");
    expect(t).toContain("3 cadastros · 1 pendente");
    expect(marcado(tree)).toBeGreaterThan(0);
    expect(tree.root.findAll((n) => (n.props as any).testID === "indicacao-descricao").length).toBeGreaterThan(0);
    await act(async () => { porId(tree, "indicacao-copiar").props.onPress(); });
    expect((navigator as any).clipboard.writeText).toHaveBeenCalledWith("LUME-7K2Q");
    expect(mockToast.success).toHaveBeenCalledWith("Código copiado!");
    tree.unmount();
  });

  it("'Como funciona' abre e fecha as regras", async () => {
    const tree = await montar(<ReferralCard novo />);
    expect(tree.root.findAll((n) => (n.props as any).testID === "indicacao-regras")).toHaveLength(0);
    await act(async () => { porId(tree, "indicacao-como-funciona").props.onPress(); });
    expect(tree.root.findAll((n) => (n.props as any).testID === "indicacao-regras").length).toBeGreaterThan(0);
    tree.unmount();
  });

  it("sem código: 'Gerar meu código' gera; e-mail sem verificar avisa e não gera", async () => {
    mockMine.mockResolvedValue({ code: null, stats: { total: 0, completed: 0, pending: 0 } });
    mockGenerate.mockResolvedValue({ code: "LUME-NOVO" });
    const tree = await montar(<ReferralCard novo />);
    expect(texto(tree)).toContain("Gerar meu código");
    await act(async () => { porId(tree, "indicacao-gerar").props.onPress(); });
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    expect(mockGenerate).toHaveBeenCalledTimes(1);
    expect(texto(tree)).toContain("LUME-NOVO");
    tree.unmount();

    mockAuth = { user: { email_verified: false }, isDemo: false, token: "t" };
    mockGenerate.mockClear();
    const sem = await montar(<ReferralCard novo />);
    expect(texto(sem)).toContain("Verifique seu e-mail para liberar as indicações.");
    await act(async () => { porId(sem, "indicacao-gerar").props.onPress(); });
    expect(mockGenerate).not.toHaveBeenCalled();
    expect(mockToast.error).toHaveBeenCalledWith("Verifique seu e-mail antes de gerar um código de indicação.");
    sem.unmount();
  });

  it("modo demonstrativo: REF-DEMO e 'Disponível com conta real', também com a marca do foco", async () => {
    mockAuth = { user: {}, isDemo: true, token: "t" };
    const tree = await montar(<ReferralCard novo />);
    expect(texto(tree)).toContain("REF-DEMO");
    expect(texto(tree)).toContain("Disponível com conta real");
    expect(marcado(tree)).toBeGreaterThan(0);
    tree.unmount();
  });

  it("sem a prop, o cartão é o de sempre (Copiar/WhatsApp dele)", async () => {
    const tree = await montar(<ReferralCard />);
    expect(texto(tree)).toContain("Seu código");
    expect(texto(tree)).not.toContain("Mandar pelo WhatsApp");
    tree.unmount();
  });
});

describe("Aplicativo (variante nova)", () => {
  it("instalado: Aplicativo, instalar em outro aparelho e a versão, sem avisos no celular", async () => {
    mockInstalado = true;
    const tree = await montar(<AuraNoCelularCard semAviso visual="novo" />);
    const t = texto(tree);
    expect(t).toContain("Instalada neste aparelho");
    expect(t).toContain("Instalar em outro aparelho");
    expect(t).toContain("app.exemplo.com.br");
    expect(t).toContain("Versão do app");
    expect(t).toContain("Atualizado");
    expect(t).not.toContain("Avisos no celular");
    await act(async () => { porId(tree, "app-atualizar").props.onPress(); });
    expect(mockAtualizar).toHaveBeenCalledTimes(1);
    tree.unmount();
  });

  it("com o convite do navegador: o botão Instalar chama o instalar", async () => {
    mockPodeInstalar = true;
    mockInstalar.mockResolvedValue("aceito");
    const tree = await montar(<AuraNoCelularCard semAviso visual="novo" />);
    expect(texto(tree)).toContain("Instalar a Aura neste aparelho");
    await act(async () => { porId(tree, "app-instalar").props.onPress(); });
    expect(mockInstalar).toHaveBeenCalledTimes(1);
    expect(mockToast.success).toHaveBeenCalled();
    tree.unmount();
  });

  it("no iPhone: 'Ver como instalar' abre o guia", async () => {
    mockIphone = true;
    const tree = await montar(<AuraNoCelularCard semAviso visual="novo" />);
    expect(texto(tree)).toContain("Instalar a Aura no iPhone");
    await act(async () => { porId(tree, "app-instalar").props.onPress(); });
    expect(tree.root.findAll((n) => (n.props as any).testID === "guia-iphone")[0].props["data-visivel"]).toBe("true");
    tree.unmount();
  });

  it("computador sem convite: só o endereço para abrir no celular", async () => {
    const tree = await montar(<AuraNoCelularCard semAviso visual="novo" />);
    expect(texto(tree)).toContain("Instale a Aura como aplicativo");
    expect(texto(tree)).toContain("app.exemplo.com.br");
    tree.unmount();
  });
});

describe("Avisos no celular (linha nova)", () => {
  it("interruptor ligado ou desligado; bloqueado vira etiqueta; sem suporte, nada", async () => {
    let tree = await montar(<LinhaDoAviso visual="novo" companyId="c1" />);
    expect(texto(tree)).toContain("Avisos ligados neste aparelho");
    expect(tree.root.findAll((n) => (n.props as any).testID === "avisos-no-celular" && typeof (n.props as any).onValueChange === "function")).toHaveLength(1);
    tree.unmount();

    mockEstado = "bloqueado";
    tree = await montar(<LinhaDoAviso visual="novo" companyId="c1" />);
    expect(texto(tree)).toContain("Bloqueado pelo navegador");
    expect(tree.root.findAll((n) => (n.props as any).testID === "avisos-no-celular")).toHaveLength(0);
    tree.unmount();

    mockEstado = "indisponivel";
    tree = await montar(<LinhaDoAviso visual="novo" companyId="c1" />);
    expect(tree.toJSON()).toBeNull();
    tree.unmount();
  });

  it("ligar liga o aviso desta loja neste aparelho", async () => {
    const tree = await montar(<LinhaDoAviso visual="novo" companyId="c1" />);
    const interruptor = tree.root.findAll((n) => (n.props as any).testID === "avisos-no-celular" && typeof (n.props as any).onValueChange === "function")[0];
    await act(async () => { interruptor.props.onValueChange(true); });
    expect(mockAtivar).toHaveBeenCalledWith("c1");
    tree.unmount();
  });
});
