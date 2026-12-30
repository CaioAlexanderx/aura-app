// ============================================================
// Volta combinada (30/12/2026): os textos, o que a tela promete em cada
// aparelho, quando a permissão é pedida, o convite depois da primeira venda, a
// faixa do Caixa e o ajuste em Configurações. A rede é simulada; quem escolhe a
// frase e a hora do envio é o servidor (Aura-backend, volta.banco.test.js).
// ============================================================
jest.mock("react-native", () => {
  const real = jest.requireActual("react-native-web");
  return { __esModule: true, ...real, Modal: ({ visible, children }: any) => (visible === false ? null : children) };
});
let mockAuth: any = {};
jest.mock("@/stores/auth", () => {
  const useAuthStore: any = (sel?: any) => (typeof sel === "function" ? sel(mockAuth) : mockAuth);
  useAuthStore.getState = () => mockAuth;
  return { useAuthStore };
});
const mockRequest = jest.fn();
jest.mock("@/services/api", () => ({ request: (...a: any[]) => mockRequest(...a) }));
let mockParams: any = {};
let mockSair: any = null;
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: jest.fn() }), router: { push: jest.fn() },
  useLocalSearchParams: () => mockParams,
  useFocusEffect: (fn: any) => { require("react").useEffect(() => { mockSair = fn(); }, [fn]); },
}));
jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
const mockErro = jest.fn();
const mockLimpa = jest.fn();
jest.mock("@/components/Toast", () => ({ useToast: { setState: (o: any) => mockLimpa(o) }, toast: { error: (...a: any[]) => mockErro(...a), success: jest.fn(), info: jest.fn() } }));
const mockEstado = jest.fn();
const mockAtivar = jest.fn();
jest.mock("@/services/webPush", () => ({ estadoDoAviso: () => mockEstado(), ativarAviso: (id: string) => mockAtivar(id) }));
let mockApp: any = {};
const mockInstalar = jest.fn(() => Promise.resolve("aceito"));
jest.mock("@/hooks/useInstalarApp", () => ({ useInstalarApp: () => ({ ...mockApp, instalar: mockInstalar }) }));
jest.mock("@/components/GuiaInstalarIphone", () => ({ GuiaInstalarIphone: ({ visible }: any) => (visible ? "guia-do-iphone" : null) }));

import React from "react";
import renderer, { act } from "react-test-renderer";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TEXTOS_VOLTA as T, caminhoDoAviso, previaDaMensagem, textoDaFaixa, textoDaPergunta, textoDoRodape } from "@/components/volta/regras";
import { ConviteDaVolta } from "@/components/volta/ConviteDaVolta";
import { FaixaDaManha } from "@/components/volta/FaixaDaManha";
import { BlocoDaVolta } from "@/components/volta/BlocoDaVolta";
import { VoltaCombinada } from "@/components/volta/VoltaCombinada";
import { useOfertaDaVolta } from "@/components/volta/useVolta";

const OFERTA: any = {
  ligado: true, oferecer: true, combinado: null, hoje: null, nome: "Helena", hora: 9, horas: [5, 6, 7, 8, 9, 10, 11], inicio: "2027-01-01", semanal: true,
  previas: { fotos: { pronta_as: 10, antes: "Suas peças ficam prontas até as 10h. Até lá, o Caixa vende só com o valor.", depois: "Suas peças estão prontas para conferir." }, venda: { frase: "Ontem a loja vendeu R$ 129,00 em 1 venda." } },
};
const COMBINADA = (o: any = {}) => ({ ligado: true, oferecer: false, hoje: null, nome: "Helena", combinado: { hora: 9, ligado: true, inicio: "2027-01-01", restam: 3, ...o } });
const ANDROID = { instalado: false, podeInstalar: true, ehIphone: false, plataforma: "android" };
const IPHONE = { instalado: false, podeInstalar: false, ehIphone: true, plataforma: "iphone" };
const IPHONE_APP = { instalado: true, podeInstalar: false, ehIphone: false, plataforma: "iphone" };
const PC = { instalado: false, podeInstalar: true, ehIphone: false, plataforma: "desktop" };

let resposta: any;
beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
  mockApp = ANDROID;
  mockAuth = { user: { id: "u1" }, company: { id: "A" }, token: "t", isDemo: false, consolidatedView: false };
  mockEstado.mockResolvedValue("inativo");
  mockAtivar.mockResolvedValue("ativo");
  resposta = OFERTA;
  mockRequest.mockImplementation((_r: string, o?: any) => {
    if (!o?.method) return resposta instanceof Error ? Promise.reject(resposta) : Promise.resolve(resposta);
    return Promise.resolve(COMBINADA(o.body));
  });
});
const espera = async () => { for (let i = 0; i < 6; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };
const abertas: any[] = [];
async function montar(el: React.ReactElement) {
  const qc = new QueryClient();
  let tree: any;
  await act(async () => { tree = renderer.create(<QueryClientProvider client={qc}>{el}</QueryClientProvider>); });
  await espera();
  abertas.push(tree, { unmount: () => qc.clear() });
  return tree;
}
afterEach(async () => { await act(async () => { abertas.splice(0).forEach((a) => a.unmount()); }); });
const porId = (t: any, id: string) => t.root.findAll((x: any) => x.props && x.props.testID === id)[0];
const tocar = async (t: any, id: string) => { await act(async () => { porId(t, id).props.onPress(); }); await espera(); };
const texto = (t: any): string => {
  const out: string[] = [];
  const anda = (x: any) => { if (x == null) return; if (typeof x === "string") out.push(x); else if (Array.isArray(x)) x.forEach(anda); else if (x.type !== "style") anda(x.children); };
  anda(t.toJSON());
  return out.join("|");
};
const gravadas = () => mockRequest.mock.calls.filter((c) => c[1]?.method).map((c) => [c[1].method, c[0], c[1].body]);

const fechou = jest.fn();
/** Como a tela de fotos usa: a oferta decide, a tela cobre. */
function DepoisDasFotos() {
  const oferecer = useOfertaDaVolta(true);
  const [aberta, abrir] = React.useState(false);
  React.useEffect(() => { if (oferecer) abrir(true); }, [oferecer]);
  return aberta ? <VoltaCombinada momento="fotos" onFechar={() => { fechou(); abrir(false); }} /> : null;
}

describe("textos", () => {
  test("a prévia e a pergunta são as aprovadas, e só dizem a hora que o servidor confirmou", () => {
    expect(previaDaMensagem(OFERTA, "fotos", 9)).toBe("Bom dia, Helena! Suas peças ficam prontas até as 10h. Até lá, o Caixa vende só com o valor.");
    expect(previaDaMensagem(OFERTA, "fotos", 10)).toBe("Bom dia, Helena! Suas peças estão prontas para conferir.");
    expect(previaDaMensagem({ ...OFERTA, previas: { fotos: { pronta_as: null, antes: null, depois: null }, venda: null } }, "fotos", 9)).toBeNull();
    expect(previaDaMensagem({ ...OFERTA, nome: null }, "venda", 9)).toBe("Bom dia! Ontem a loja vendeu R$\u00a0129,00 em 1 venda.");
    expect(previaDaMensagem({ ...OFERTA, previas: { fotos: null, venda: null } }, "venda", 9)).toBeNull();
    expect(textoDaPergunta(OFERTA, "fotos")).toBe("Suas peças ficam prontas até as 10h. A que horas a loja abre?");
    expect(textoDaPergunta({ ...OFERTA, previas: { fotos: { pronta_as: null, antes: null, depois: null }, venda: null } }, "fotos")).toBe("A que horas a loja abre?");
    expect(textoDaPergunta(OFERTA, "venda")).toBe("A que horas a loja abre?");
    expect(textoDoRodape(true)).toBe("O aviso chega por três manhãs. Depois, o resumo da loja chega uma vez por semana.");
    expect(textoDoRodape(false)).toBe("O aviso chega por três manhãs.");
  });
  test("a faixa do Caixa, no singular e no plural", () => {
    expect(textoDaFaixa({ ...COMBINADA(), hoje: { pecas: 12 } } as any)).toBe("Bom dia, Helena. Suas 12 peças já estão no Caixa.");
    expect(textoDaFaixa({ ...COMBINADA(), nome: null, hoje: { pecas: 1 } } as any)).toBe("Bom dia. Sua peça já está no Caixa.");
    expect(textoDaFaixa(COMBINADA() as any)).toBeNull();
  });
  test("nenhum texto fala em WhatsApp nem em automático", () => {
    const todos = Object.values(T).map((t: any) => (typeof t === "function" ? t(2) : t)).join(" ");
    expect(todos).not.toMatch(/whatsapp|automátic/i);
  });
  test("cada aparelho só promete o que faz", () => {
    const c = (a: any, estado: any) => caminhoDoAviso({ ...a, estado, computador: a.plataforma === "desktop" });
    expect(c(ANDROID, "inativo")).toEqual({ canal: "aparelho", botao: "Avisar no meu celular", nota: null, instalar: "convite" });
    expect(c(IPHONE, "indisponivel")).toEqual({ canal: "email", botao: "Avisar por e-mail", nota: T.iphone, instalar: "guia" });
    expect(c(IPHONE_APP, "inativo")).toEqual({ canal: "aparelho", botao: "Avisar no meu celular", nota: null, instalar: null });
    expect(c(ANDROID, "bloqueado")).toMatchObject({ canal: "email", nota: T.bloqueado });
    expect(c({ ...ANDROID, podeInstalar: false }, "indisponivel")).toEqual({ canal: "email", botao: "Avisar por e-mail", nota: null, instalar: null });
    expect(c(PC, "inativo")).toEqual({ canal: "aparelho", botao: "Avisar neste computador", nota: null, instalar: null });
  });
});

describe("a tela", () => {
  test("abrir não pede permissão; o toque pede, combina a hora escolhida e diz por onde chega", async () => {
    const t = await montar(<DepoisDasFotos />);
    expect(texto(t)).toContain("Amanhã, às 9h, você recebe");
    expect(mockAtivar).not.toHaveBeenCalled();
    await tocar(t, "volta-hora-outra");
    await tocar(t, "volta-hora-7");
    expect(texto(t)).toContain("Amanhã, às 7h, você recebe");
    expect(mockLimpa).toHaveBeenCalledWith({ toasts: [] });
    await tocar(t, "volta-avisar");
    expect(mockAtivar).toHaveBeenCalledWith("A");
    expect(gravadas()).toEqual([["POST", "/companies/A/volta", { hora: 7 }]]);
    expect(texto(t)).toContain("Combinado. Amanhã, às 7h.|O aviso chega neste celular.");
    await tocar(t, "volta-pronto");
    expect(fechou).toHaveBeenCalledTimes(1);
    expect(gravadas()).toHaveLength(1);
  });
  test("a permissão é pedida dentro do próprio toque, antes de qualquer espera", async () => {
    const t = await montar(<DepoisDasFotos />);
    act(() => { porId(t, "volta-avisar").props.onPress(); });
    expect(mockAtivar).toHaveBeenCalledTimes(1);
    await espera();
  });
  test.each([["bloqueado"], ["inativo"]])("permissão negada (%s): combina assim mesmo, por e-mail", async (r) => {
    mockAtivar.mockResolvedValue(r);
    const t = await montar(<DepoisDasFotos />);
    await tocar(t, "volta-avisar");
    expect(gravadas()).toHaveLength(1);
    expect(texto(t)).toContain("O aviso chega no seu e-mail.");
  });
  test("iPhone fora do app: não promete o celular, não pede permissão e abre o guia", async () => {
    mockApp = IPHONE;
    mockEstado.mockResolvedValue("indisponivel");
    const t = await montar(<DepoisDasFotos />);
    expect(texto(t)).toContain(T.iphone);
    expect(texto(t)).not.toContain("Avisar no meu celular");
    await tocar(t, "volta-instalar");
    expect(texto(t)).toContain("guia-do-iphone");
    await tocar(t, "volta-avisar");
    expect(mockAtivar).not.toHaveBeenCalled();
    expect(texto(t)).toContain("O aviso chega no seu e-mail.");
  });
  test("Android: pôr na tela chama o convite do navegador", async () => {
    const t = await montar(<DepoisDasFotos />);
    await tocar(t, "volta-instalar");
    expect(mockInstalar).toHaveBeenCalledTimes(1);
  });
  test("fechar sem combinar grava a recusa e não abre de novo", async () => {
    const t = await montar(<DepoisDasFotos />);
    await tocar(t, "volta-fechar");
    expect(gravadas()).toEqual([["POST", "/companies/A/volta/recusar", {}]]);
    expect(t.toJSON()).toBeNull();
  });
  test("fechar com a pergunta do navegador ainda aberta não desfaz o combinado", async () => {
    mockAtivar.mockReturnValue(new Promise(() => {}));
    const t = await montar(<DepoisDasFotos />);
    await tocar(t, "volta-avisar");
    await tocar(t, "volta-fechar");
    expect(gravadas().map((g) => g[1])).toEqual(["/companies/A/volta"]);
    expect(t.toJSON()).toBeNull();
  });
  test("não deu para combinar: diz e deixa tentar", async () => {
    mockRequest.mockImplementation((_r: string, o?: any) => (o?.method ? Promise.reject(new Error("rede")) : Promise.resolve(OFERTA)));
    const t = await montar(<DepoisDasFotos />);
    await tocar(t, "volta-avisar");
    expect(texto(t)).toContain(T.erro);
    expect(porId(t, "volta-avisar").props.disabled).toBeFalsy();
  });
  test("chave desligada, servidor antigo, demo ou todas as lojas: nada aparece", async () => {
    resposta = { ligado: false, oferecer: false, combinado: null, hoje: null };
    expect((await montar(<DepoisDasFotos />)).toJSON()).toBeNull();
    resposta = Object.assign(new Error("404"), { status: 404 });
    expect((await montar(<DepoisDasFotos />)).toJSON()).toBeNull();
    mockRequest.mockClear();
    for (const o of [{ isDemo: true }, { consolidatedView: true }]) {
      mockAuth = { ...mockAuth, isDemo: false, consolidatedView: false, ...o };
      expect((await montar(<DepoisDasFotos />)).toJSON()).toBeNull();
    }
    expect(mockRequest).not.toHaveBeenCalled();
  });
});

describe("depois da primeira venda", () => {
  test("na venda 1 convida sem abrir sozinha; nas outras nem pergunta", async () => {
    const t = await montar(<ConviteDaVolta venda={{ saleNumber: 1 }} />);
    expect(texto(t)).toContain(T.convite);
    expect(porId(t, "volta-combinada")).toBeUndefined();
    await tocar(t, "convite-da-volta-abrir");
    expect(texto(t)).toContain("Bom dia, Helena! Ontem a loja vendeu R$\u00a0129,00 em 1 venda.");
    await tocar(t, "volta-avisar");
    expect(texto(t)).toContain("Combinado.");
    await tocar(t, "volta-pronto");
    expect(t.toJSON()).toBeNull();
    mockRequest.mockClear();
    expect((await montar(<ConviteDaVolta venda={{ saleNumber: 2 }} />)).toJSON()).toBeNull();
    expect((await montar(<ConviteDaVolta venda={{ saleNumber: 1, offline: true }} />)).toJSON()).toBeNull();
    expect(mockRequest).not.toHaveBeenCalled();
  });
});

describe("a manhã seguinte, no Caixa", () => {
  test("só pergunta quando a pessoa chega pelo aviso, e sai quando ela sai do Caixa", async () => {
    resposta = { ...COMBINADA(), hoje: { pecas: 12 } };
    expect((await montar(<FaixaDaManha />)).toJSON()).toBeNull();
    expect(mockRequest).not.toHaveBeenCalled();
    mockParams = { manha: "1" };
    const t = await montar(<FaixaDaManha />);
    expect(texto(t)).toBe("Bom dia, Helena. Suas 12 peças já estão no Caixa.");
    await act(async () => { mockSair(); });
    expect(t.toJSON()).toBeNull();
  });
  test("o aviso falou de outra coisa: o Caixa abre como sempre", async () => {
    mockParams = { manha: "1" };
    resposta = COMBINADA();
    expect((await montar(<FaixaDaManha />)).toJSON()).toBeNull();
  });
});

describe("Configurações", () => {
  test("desliga, muda a hora e some para quem não combinou", async () => {
    resposta = COMBINADA({ restam: 2 });
    const t = await montar(<BlocoDaVolta />);
    expect(texto(t)).toContain("Faltam duas manhãs. Chega como notificação ou, sem ela, no seu e-mail.");
    await tocar(t, "volta-hora-8");
    await act(async () => { porId(t, "toggle-aviso-da-manha").props.onValueChange(false); });
    await espera();
    expect(gravadas()).toEqual([["PATCH", "/companies/A/volta", { hora: 8 }], ["PATCH", "/companies/A/volta", { ligado: false }]]);
    expect(porId(t, "volta-hora-8")).toBeUndefined();
    expect(texto(t)).toContain("Chega como notificação ou, sem ela, no seu e-mail.");
    expect(texto(t)).not.toContain("Faltam");
    resposta = OFERTA;
    expect((await montar(<BlocoDaVolta />)).toJSON()).toBeNull();
  });
  test("não salvou: volta como estava e avisa", async () => {
    resposta = COMBINADA();
    const t = await montar(<BlocoDaVolta />);
    mockRequest.mockImplementation(() => Promise.reject(new Error("rede")));
    await act(async () => { porId(t, "toggle-aviso-da-manha").props.onValueChange(false); });
    await espera();
    expect(porId(t, "toggle-aviso-da-manha").props.value).toBe(true);
    expect(mockErro).toHaveBeenCalled();
  });
});
