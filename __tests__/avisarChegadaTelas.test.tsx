// Avisar quando chegar (30/12/2026): a folha (5.6) e a tela (5.7) de verdade, no
// DOM, contra respostas no formato do servidor. Nomes inventados.
import React from "react";
const { createRoot } = require("react-dom/client");
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

jest.mock("react-native-svg", () => { const S = () => null; return { __esModule: true, default: S, Svg: S, Path: S, Circle: S, Rect: S, Line: S, G: S, Defs: S, Stop: S, LinearGradient: S, RadialGradient: S }; });
jest.mock("@/components/Icon", () => ({ Icon: () => null }));
const mockToast = { success: jest.fn(), error: jest.fn(), info: jest.fn(), warning: jest.fn() };
jest.mock("@/components/Toast", () => ({ toast: { success: (m: string) => mockToast.success(m), error: (m: string) => mockToast.error(m) } }));
jest.mock("@/components/ResponsiveSheet", () => ({ SHEET_NARROW_BP: 640, ResponsiveSheet: ({ visible, children }: any) => (visible ? children : null) }));
let mockCadastro: any;
jest.mock("@/components/QuickCustomerModal", () => ({ QuickCustomerModal: (p: any) => { mockCadastro = p; return null; } }));
const mockPush = jest.fn(); const mockReplace = jest.fn();
let mockParams: any = {};
jest.mock("expo-router", () => {
  const React = require("react");
  const router = { push: (...a: any[]) => mockPush(...a), replace: (...a: any[]) => mockReplace(...a), back: jest.fn(), canGoBack: () => false };
  return { router, useRouter: () => router, usePathname: () => "/estoque/quem-esperava", useLocalSearchParams: () => mockParams, Redirect: ({ href }: any) => React.createElement("i", { "data-testid": "redirect" }, href) };
});
jest.mock("react-native", () => Object.assign({}, jest.requireActual("react-native"), { useWindowDimensions: () => ({ width: 390, height: 844, scale: 1, fontScale: 1 }) }));
let mockAuth: any;
jest.mock("@/stores/auth", () => ({ useAuthStore: (sel: any) => (typeof sel === "function" ? sel(mockAuth) : mockAuth) }));
let mockVisiveis: Set<string>;
jest.mock("@/hooks/useVisibleModules", () => ({ useVisibleModules: () => mockVisiveis, useVisibleModulesProntos: () => true }));
const mockAbrirNaLoja = jest.fn();
jest.mock("@/hooks/useAbrirNaLoja", () => ({ useAbrirNaLoja: () => ({ abrir: mockAbrirNaLoja, abrindo: null }) }));
jest.mock("@/hooks/useCustomers", () => ({ useCustomers: () => ({ customers: mockClientes }) }));
let mockClientes: any[] = [];
let mockResponde: (url: string, o: any) => any;
const mockChamadas: Array<[string, string, any]> = [];
jest.mock("@/services/api", () => {
  class ApiError extends Error { status = 0; data: any = null; }
  return { ApiError, request: jest.fn(async (url: string, o: any = {}) => { mockChamadas.push([o.method || "GET", url, o.body]); return mockResponde(url, o); }) };
});

import Rota from "@/app/(tabs)/estoque/quem-esperava";
import { useFolhaAvisar } from "@/components/avisar-chegada/useFolhaAvisar";

const act = (React as any).act || require("react-dom/test-utils").act;
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
let root: any, host: HTMLElement;
const espera = async (n = 8) => { for (let i = 0; i < n; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };
async function montar(el: any) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
  await act(async () => { root.render(<QueryClientProvider client={qc}>{el}</QueryClientProvider>); });
  await espera();
}
const id = (t: string) => document.querySelector('[data-testid="' + t + '"]') as HTMLElement | null;
const texto = (e: Element | null = document.body) => (e?.textContent || "").replace(/\u00a0/g, " ");
const toca = async (t: string) => { const e = id(t); if (!e) throw new Error("ausente: " + t); await act(async () => { e.click(); }); await espera(4); };
const escreve = async (t: string, v: string) => {
  const e = id(t) as any;
  const p = e.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  await act(async () => { Object.getOwnPropertyDescriptor(p, "value")!.set!.call(e, v); e.dispatchEvent(new Event("input", { bubbles: true })); });
  await espera(2);
};
const falha = (status: number, data: any) => { throw Object.assign(new Error("x"), { status, data }); };

beforeEach(() => {
  mockChamadas.length = 0; mockParams = {}; mockCadastro = null;
  [mockPush, mockReplace, mockAbrirNaLoja, mockToast.success, mockToast.error].forEach((f) => f.mockClear());
  mockVisiveis = new Set(["estoque", "estoque.avisar_chegada", "clientes"]);
  mockAuth = { company: { id: "L1" }, token: "t", isDemo: false, consolidatedView: false, refreshMe: jest.fn(async () => {}) };
  mockClientes = [{ id: "c1", name: "Ana Exemplo", phone: "11999990001" }, { id: "c2", name: "Lívia Exemplo" }, { id: "c3", name: "Joana Exemplo" }, { id: "c4", name: "Márcia Modelo", phone: "(12) 98888-7777" }];
});
afterEach(async () => { await act(async () => { root.unmount(); }); host.remove(); });

// ── 5.6 ─────────────────────────────────────────────────────
const TAM = (t: string, tem: boolean) => ({ variant_id: "v" + t, tamanho: t, cor: null, rotulo: t, tem_peca: tem });
const PRODUTO = () => ({ produto: { id: "P1", nome: "Calça pantalona", foto: null }, tamanhos: [TAM("38", true), TAM("40", true), TAM("42", false), TAM("44", true)], esperando: [{ id: "e1", variant_id: "v42", customer_id: "c2" }] });
function Entrada({ pessoa }: any) {
  const a = useFolhaAvisar("L1", true, pessoa);
  return <>{a.abrir ? <button data-testid="abrir" onClick={() => a.abrir!({ id: "P1" })} /> : null}{a.folha}</>;
}
const servidor = (extra: (url: string, o: any) => any = () => undefined) => {
  mockResponde = (url, o) => extra(url, o) ?? (url.endsWith("/situacao") ? { ligado: true, ver: true, anotar: true } : url.includes("/produto/") ? PRODUTO() : { id: "n1", repetido: false });
};

describe("5.6 a folha", () => {
  test("servidor antigo, chave desligada ou sem permissão: a entrada não existe", async () => {
    mockResponde = () => falha(404, { code: "DESLIGADO" });
    await montar(<Entrada />);
    expect(id("abrir")).toBeNull();
    await act(async () => { root.unmount(); }); host.remove();
    mockResponde = () => ({ ligado: true, ver: false, anotar: false });
    await montar(<Entrada />);
    expect(id("abrir")).toBeNull();
  });

  test("o tamanho que acabou já vem escolhido; escolher a pessoa e anotar", async () => {
    servidor();
    await montar(<Entrada />);
    await toca("abrir");
    expect(texto(id("avisar-chegada-folha"))).toContain("Avisar quando chegarQuem pediuAnaLíviaJoanaOutro clienteTamanho38404244");
    expect(id("avisar-chegada-tamanho-v42")!.getAttribute("aria-pressed")).toBe("true");
    expect(texto(id("avisar-chegada-frase"))).toBe("Escolha quem pediu.");
    expect((id("avisar-chegada-anotar") as any).getAttribute("aria-disabled")).toBe("true");
    await toca("avisar-chegada-pessoa-c1");
    expect(texto(id("avisar-chegada-frase"))).toBe("Quando a calça 42 entrar no estoque, a Aura te lembra de chamar Ana.");
    await toca("avisar-chegada-anotar");
    expect(mockChamadas).toContainEqual(["POST", "/companies/L1/avisar-chegada", { product_id: "P1", variant_id: "v42", customer_id: "c1" }]);
    expect(mockToast.success).toHaveBeenCalledWith("Anotado. Quando chegar, a Aura te lembra de chamar Ana.");
    expect(id("avisar-chegada-folha")).toBeNull();
  });

  test("tamanho com peça não se anota; quem já está na lista pode sair", async () => {
    servidor();
    await montar(<Entrada />);
    await toca("abrir");
    await toca("avisar-chegada-pessoa-c2");
    expect(texto(id("avisar-chegada-frase"))).toBe("Lívia já está na lista deste tamanho.");
    await toca("avisar-chegada-tamanho-v40");
    expect(texto(id("avisar-chegada-frase"))).toBe("Este tamanho tem peça no estoque.");
    expect((id("avisar-chegada-anotar") as any).getAttribute("aria-disabled")).toBe("true");
    await toca("avisar-chegada-tamanho-v42");
    await toca("avisar-chegada-tirar");
    expect(mockChamadas).toContainEqual(["DELETE", "/companies/L1/avisar-chegada/e1", undefined]);
  });

  test("outro cliente: busca sem acento e por telefone, ou cadastra ali mesmo", async () => {
    servidor();
    await montar(<Entrada />);
    await toca("abrir");
    await toca("avisar-chegada-outro");
    await escreve("avisar-chegada-busca", "marcia");
    expect(id("avisar-chegada-achado-c4")).not.toBeNull();
    await escreve("avisar-chegada-busca", "98888");
    await toca("avisar-chegada-achado-c4");
    expect(texto(id("avisar-chegada-frase"))).toMatch(/chamar Márcia\.$/);
    expect(id("avisar-chegada-busca")).toBeNull();
    await toca("avisar-chegada-outro");
    await escreve("avisar-chegada-busca", "zzz");
    expect(texto()).toContain("Nenhum cliente com esse nome.");
    await toca("avisar-chegada-cadastrar");
    await act(async () => { mockCadastro.onCustomerCreated({ id: "novo", name: "Rosa Exemplo", phone: "" }); });
    expect(texto(id("avisar-chegada-frase"))).toMatch(/chamar Rosa\.$/);
  });

  test("o servidor recusou: diz por quê e a folha fica aberta", async () => {
    servidor((_u, o) => (o.method === "POST" ? falha(409, { error: "Tem peça livre deste tamanho.", code: "TEM_PECA" }) : undefined));
    await montar(<Entrada pessoa={{ id: "c9", name: "Bia Exemplo" }} />);
    await toca("abrir");
    expect(id("avisar-chegada-pessoa-c9")!.getAttribute("aria-pressed")).toBe("true"); // já veio escolhida
    await toca("avisar-chegada-anotar");
    expect(mockToast.error).toHaveBeenCalledWith("Tem peça livre deste tamanho.");
    expect(id("avisar-chegada-folha")).not.toBeNull();
  });
});

// ── 5.7 ─────────────────────────────────────────────────────
const P = (n: string, nome: string | null, extra: any = {}) => ({ id: n, customer_id: "c-" + n, nome, pediu_em: "2027-01-12T15:00:00Z", avisado_em: null, contato: "ok", telefone: "11999990001", ...extra });
const GRUPO = (extra: any = {}) => ({
  chave: "g1", loja: { id: "L1", nome: "Loja Um" }, produto: { id: "P1", nome: "Calça pantalona", foto: null }, tamanho: "42", cor: null, rotulo: "42", tem_peca: true, peca_em: null,
  entraram: { pecas: 4, tamanhos: [{ nome: "40", qtd: 1 }, { nome: "42", qtd: 2 }, { nome: "44", qtd: 1 }] },
  pessoas: [P("a", "Ana Exemplo"), P("b", "Lívia Exemplo", { telefone: "12988887777" }), P("c", "Joana Exemplo")], ...extra,
});
const LISTA = (...grupos: any[]) => ({ aviso: { id: "A1", entrada_em: new Date().toISOString(), pecas: 8 }, grupos });

describe("5.7 quem esperava", () => {
  let abriu: jest.SpyInstance;
  beforeEach(() => { abriu = jest.spyOn(window, "open").mockReturnValue(null); mockParams = { aviso: "A1", loja: "L1" }; });
  afterEach(() => abriu.mockRestore());

  test("sem a permissão do Estoque, nada é buscado", async () => {
    mockVisiveis = new Set(["clientes"]);
    await montar(<Rota />);
    expect(texto(id("redirect"))).toBe("/");
    expect(mockChamadas).toEqual([]);
  });

  test("o texto do mockup", async () => {
    mockResponde = () => LISTA(GRUPO());
    await montar(<Rota />);
    expect(mockChamadas[0][1]).toBe("/companies/L1/avisar-chegada?aviso=A1");
    const t = texto(id("quem-esperava"));
    for (const frase of ["Chegou mercadoria", "Entrada de hoje · 8 peças", "Calça pantalona", "entraram 4 · 40, 42, 42, 44", "no estoque", "3 clientes esperavam esta calça no 42", "Ana Exemplo", "pediu em 12/01", "Mensagem pronta, dá para editar", "A mensagem sai do seu WhatsApp."]) expect(t).toContain(frase);
    expect((id("mensagem-g1") as any).value).toBe("Oi, Ana! A calça pantalona no 42 chegou. Separo uma para você?");
  });

  test("Avisar abre o WhatsApp no toque, com a mensagem editada e o nome de cada pessoa, e grava", async () => {
    mockResponde = (_u, o) => (o.method === "POST" ? { id: "a", avisado_em: "x" } : LISTA(GRUPO()));
    await montar(<Rota />);
    await escreve("mensagem-g1", "Oi, Ana! Sua calça chegou.");
    let nomomento = 0;
    abriu.mockImplementation(() => { nomomento = mockChamadas.filter((c) => c[0] === "POST").length; return null; });
    await toca("quem-esperava-avisar-b");
    expect(abriu).toHaveBeenCalledWith("https://wa.me/5512988887777?text=" + encodeURIComponent("Oi, Lívia! Sua calça chegou."), "_blank", "noopener");
    expect(nomomento).toBe(0); // a janela abre antes de qualquer chamada
    expect(mockChamadas).toContainEqual(["POST", "/companies/L1/avisar-chegada/b/avisado", {}]);
    expect(texto(id("quem-esperava-avisar-b"))).toBe("Avisado");
  });

  test("não gravou: a pessoa volta a ficar por chamar", async () => {
    mockResponde = (_u, o) => (o.method === "POST" ? falha(500, null) : LISTA(GRUPO()));
    await montar(<Rota />);
    await toca("quem-esperava-avisar-a");
    expect(texto(id("quem-esperava-avisar-a"))).toBe("Avisar");
    expect(mockToast.error).toHaveBeenCalledWith("O WhatsApp abriu, mas não deu para marcar aqui. Toque em Avisar de novo.");
  });

  test("sem telefone, sem DDD e cadastro excluído têm resposta clara", async () => {
    mockResponde = (_u, o) => (o.method === "DELETE" ? { id: "z" } : LISTA(GRUPO({ pessoas: [
      P("s", "Sem Fone", { contato: "sem_telefone", telefone: null }), P("d", "Sem Ddd", { contato: "sem_ddd", telefone: null }), P("z", null, { contato: "excluido", customer_id: null, telefone: null })] })));
    await montar(<Rota />);
    expect(texto(id("quem-esperava-s"))).toContain("Sem telefone no cadastro");
    expect(texto(id("quem-esperava-d"))).toContain("Telefone sem DDD");
    expect(texto(id("quem-esperava-z"))).toContain("Cadastro excluído");
    expect(id("mensagem-g1")).toBeNull();
    await toca("quem-esperava-cadastro-s");
    expect(mockPush).toHaveBeenCalledWith("/clientes?cliente=c-s");
    await toca("quem-esperava-tirar-z");
    expect(mockChamadas).toContainEqual(["DELETE", "/companies/L1/avisar-chegada/z", undefined]);
    expect(id("quem-esperava-z")).toBeNull();
  });

  test("Todas as lojas: diz de qual é cada pedido e grava na loja dele; produto que não existe mais não quebra", async () => {
    mockParams = {}; mockAuth.consolidatedView = true;
    mockResponde = (_u, o) => (o.method === "POST" ? { id: "a" } : { aviso: null, grupos: [
      GRUPO({ peca_em: "Loja Dois", entraram: null }), GRUPO({ chave: "g2", loja: { id: "L2", nome: "Loja Dois" }, produto: { id: null, nome: "Blusa antiga", foto: null }, tamanho: null, rotulo: null, tem_peca: false, entraram: null, pessoas: [P("x", "Bia Exemplo")] })] });
    await montar(<Rota />);
    expect(mockChamadas[0][1]).toBe("/companies/L1/avisar-chegada?escopo=grupo");
    const t = texto(id("quem-esperava"));
    for (const frase of ["Quem esperava", "Pedido da loja Loja Um", "A peça está no estoque de Loja Dois.", "Pedido da loja Loja Dois", "1 cliente esperava esta blusa", "acabou"]) expect(t).toContain(frase);
    await toca("quem-esperava-avisar-x");
    expect(mockChamadas).toContainEqual(["POST", "/companies/L2/avisar-chegada/x/avisado", {}]);
  });

  test("ninguém esperando, sem acesso e falha", async () => {
    mockResponde = () => ({ aviso: null, grupos: [] });
    await montar(<Rota />);
    expect(texto(id("quem-esperava-vazio"))).toContain("Ninguém esperando agora.");
    await act(async () => { root.unmount(); }); host.remove();
    mockResponde = () => falha(403, { code: "SEM_PERMISSAO" });
    await montar(<Rota />);
    expect(texto(id("quem-esperava-erro"))).toBe("Seu acesso não inclui os pedidos de clientes desta loja.");
  });
});
