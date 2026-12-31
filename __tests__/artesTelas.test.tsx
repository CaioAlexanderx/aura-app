// Artes da loja (30/12/2026): a folha "Peça guardada", a tela Avisar clientes
// e o aviso do Painel. O desenho é falso aqui (jsdom não tem canvas); ele é
// conferido no navegador e, nas contas, em artesRegras.test.ts.
import React from "react";
const { createRoot } = require("react-dom/client");
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

jest.mock("expo-router", () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true }) }));
let mockAuth: any;
jest.mock("@/stores/auth", () => ({ useAuthStore: (sel: any) => (typeof sel === "function" ? sel(mockAuth) : mockAuth) }));
let mockResponde: (url: string, o?: any) => any;
const mockUrls: string[] = [];
jest.mock("@/services/api", () => ({ request: jest.fn(async (u: string, o?: any) => { mockUrls.push(`${o?.method || "GET"} ${u}`); return mockResponde(u, o); }), companiesApi: { createProduct: jest.fn(async () => ({ id: "novo" })) } }));
const mockToast = { success: jest.fn(), error: jest.fn(), info: jest.fn(), warning: jest.fn() };
jest.mock("@/components/Toast", () => ({ toast: { success: (...a: any[]) => mockToast.success(...a), error: (...a: any[]) => mockToast.error(...a), info: jest.fn(), warning: jest.fn() } }));
jest.mock("@/services/companiesApi", () => ({ companiesApi: { getProfile: jest.fn(async (id: string) => ({ trade_name: id === "L2" ? "Loja Dois" : "Loja Um", plan: "negocio", logo_url: null })) } }));
const mockDesenhar = jest.fn(async (..._a: any[]): Promise<any> => ({ arquivo: new Blob(["x"], { type: "image/png" }), nomeDoArquivo: "a.png", largura: 1080, altura: 1920, fotoFalhou: false }));
jest.mock("@/utils/arte/desenhar", () => ({ desenharArte: (...a: any[]) => mockDesenhar(...a) }));
const mockPostar = jest.fn(async (..._a: any[]) => "baixou");
const mockBaixar = jest.fn();
jest.mock("@/utils/arte/postar", () => ({ postarArte: (...a: any[]) => mockPostar(...a), baixarArte: (...a: any[]) => mockBaixar(...a) }));

import { ArteDaPecaNova } from "@/components/artes/ArteDaPecaNova";
import { SugestaoDeArte } from "@/components/artes/SugestaoDeArte";
import { TelaAvisarClientes } from "@/components/artes/TelaAvisarClientes";
import { usePecaNova } from "@/stores/pecaNova";
import { guardarPreferencias, lerPreferencias } from "@/utils/arte/preferencias";
import { useProducts } from "@/hooks/useProducts";
import { MODULE_PLAN_MAP, computeVisibleModules } from "@/hooks/useVisibleModules";

const act = (React as any).act || require("react-dom/test-utils").act;
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
let root: any, host: HTMLElement;
// A loja carrega, a arte respira 120 ms e só então desenha.
const espera = async () => { for (let i = 0; i < 8; i++) await act(async () => { await new Promise((r) => setTimeout(r, 50)); }); };
async function montar(el: any) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
  await act(async () => { root.render(<QueryClientProvider client={qc}>{el}</QueryClientProvider>); });
  await espera();
}
const id = (t: string) => document.querySelector(`[data-testid="${t}"]`) as HTMLElement | null;
const tocar = async (t: string) => { await act(async () => { id(t)!.click(); }); await espera(); };
const ultimaArte = () => mockDesenhar.mock.calls[mockDesenhar.mock.calls.length - 1][0] as any;

const ITEM = { chave: "grade:P1:2027-01-09", motivo: "grade", product_id: "P1", nome: "Vestido midi", imagem: "https://r2.getaura.com.br/p1.jpg", tamanhos: ["P", "M"], selo: "Só P e M", marca: "Só P e M", preco: 189.9, preco_de: null, loja: { company_id: "L1", nome: "Loja Um" } };
const VOLTOU = { ...ITEM, chave: "voltou:P2:2027-01-09", motivo: "voltou", product_id: "P2", nome: "Rasteira de tiras", tamanhos: ["35", "36"], selo: "Voltou", marca: "Voltou o 36", loja: { company_id: "L2", nome: "Loja Dois" } };
let sugestoes: any;

beforeEach(() => {
  localStorage.clear(); mockUrls.length = 0; mockDesenhar.mockClear(); mockPostar.mockClear(); mockBaixar.mockClear(); mockToast.success.mockClear(); mockToast.error.mockClear();
  delete (navigator as any).clipboard;
  (URL as any).createObjectURL = () => "blob:x"; (URL as any).revokeObjectURL = () => {};
  mockAuth = { company: { id: "L1", trade_name: "Loja Um", plan: "negocio" }, availableCompanies: [{ id: "L1", trade_name: "Loja Um", is_primary: true }, { id: "L2", trade_name: "Loja Dois" }], isDemo: false, consolidatedView: false };
  sugestoes = { ativo: true, pode_mudar: true, dia: "2027-01-10", itens: [ITEM, VOLTOU] };
  mockResponde = (u, o) => {
    if (u.includes("/artes/sugestoes")) { if (o?.method === "PUT") { sugestoes = { ...sugestoes, ativo: o.body.ativo, itens: o.body.ativo ? [ITEM] : [] }; return { ativo: o.body.ativo }; } return sugestoes; }
    return { exists: true, is_published: true, slug: u.includes("L2") ? "loja-dois" : "loja-um", primary_color: "#7c3aed" };
  };
});
afterEach(async () => { if (root) await act(async () => { root.unmount(); }); root = null; if (host) host.remove(); usePecaNova.getState().limpar(); });

describe("Peça guardada", () => {
  const PECA = { loja: "L1", nome: "Vestido midi", tamanhos: ["P", "M", "G"], preco: 189.9, foto: "data:image/jpeg;base64,x" };
  const comPeca = async (cadastroAberto = false) => {
    await montar(<ArteDaPecaNova cadastroAberto={cadastroAberto} />);
    await act(async () => { usePecaNova.getState().avisar(PECA); });
    await espera();
  };

  test("aparece depois que o cadastro fecha, com os textos do mockup", async () => {
    await comPeca(true);
    expect(id("folha-da-arte")).toBeNull();
    await act(async () => { root.render(<QueryClientProvider client={new QueryClient()}><ArteDaPecaNova cadastroAberto={false} /></QueryClientProvider>); });
    await act(async () => { usePecaNova.getState().avisar(PECA); });
    await espera();
    const t = document.body.textContent || "";
    for (const x of ["Peça guardada", "A arte para postar já está pronta.", "P · M · G", "Stories", "Quadrada", "Mostrar preço", "Assina como Loja Um", "trocar", "Postar", "Baixar a imagem", "Copiar a legenda"]) expect(t).toContain(x);
    expect(ultimaArte()).toMatchObject({ tipo: "produto", nome: "Vestido midi", selo: "Chegou novidade", preco: 189.9, loja: { nome: "Loja Um", contato: "loja.getaura.com.br/loja-um" } });
    expect(mockDesenhar.mock.calls[0][1]).toBe("stories");
  });

  test("Mostrar preço desligado tira o preço da arte e fica lembrado na loja", async () => {
    await comPeca();
    await tocar("arte-preco");
    expect(ultimaArte().preco).toBeNull();
    expect(lerPreferencias("L1").preco).toBe(false);
    expect(lerPreferencias("L2").preco).toBe(true);
  });

  test("trocar a loja troca quem assina; Postar manda a arte pronta e Fechar encerra", async () => {
    await comPeca();
    await tocar("arte-trocar");
    await tocar("arte-loja-L2");
    expect(ultimaArte().loja).toMatchObject({ id: "L2", nome: "Loja Dois", contato: "loja.getaura.com.br/loja-dois" });
    await tocar("arte-formato-quadrada");
    expect(mockDesenhar.mock.calls[mockDesenhar.mock.calls.length - 1][1]).toBe("quadrada");
    await tocar("arte-postar");
    expect(mockPostar).toHaveBeenCalledTimes(1);
    await tocar("arte-fechar");
    expect(id("folha-da-arte")).toBeNull();
  });

  test("trocar e escolher a loja têm 44 px de toque", async () => {
    const medida = (t: string, k: any) => parseFloat(getComputedStyle(id(t)!)[k] as string);
    await comPeca();
    expect(medida("arte-trocar", "minWidth")).toBeGreaterThanOrEqual(44);
    expect(medida("arte-trocar", "minHeight")).toBeGreaterThanOrEqual(44);
    await tocar("arte-trocar");
    expect(medida("arte-loja-L2", "minHeight")).toBeGreaterThanOrEqual(44);
  });

  test("a foto não abriu: avisa, deixa postar e tenta de novo", async () => {
    mockDesenhar.mockResolvedValueOnce({ arquivo: new Blob(["x"]), nomeDoArquivo: "a.png", largura: 1, altura: 1, fotoFalhou: true });
    await comPeca();
    expect(id("arte-aviso")!.textContent).toBe("A foto não abriu. A arte saiu só com o texto.");
    await tocar("arte-de-novo");
    expect(id("arte-aviso")).toBeNull();
  });

  test("Postar também copia a legenda, antes de abrir o compartilhar", async () => {
    const ordem: string[] = [];
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: jest.fn(async (t: string) => { ordem.push(t); }) } });
    mockPostar.mockImplementationOnce(async () => { ordem.push("postar"); return "compartilhou"; });
    await comPeca();
    await tocar("arte-postar");
    expect(ordem).toEqual(["Chegou novidade: Vestido midi. Tamanhos P, M e G. R$ 189,90.\nhttps://loja.getaura.com.br/loja-um", "postar"]);
    expect(mockToast.success.mock.calls).toEqual([["Legenda copiada"]]);
  });

  test("o aparelho recusou a cópia: posta do mesmo jeito, sem dizer que copiou nem dar erro", async () => {
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: jest.fn(async () => { throw new Error("NotAllowedError"); }) } });
    mockPostar.mockResolvedValueOnce("compartilhou");
    await comPeca();
    await tocar("arte-postar");
    expect(mockPostar).toHaveBeenCalledTimes(1);
    expect(mockToast.success).not.toHaveBeenCalled();
    expect(mockToast.error).not.toHaveBeenCalled();
  });

  test("fora da frente de moda, o título é Produto guardado", async () => {
    mockAuth.company.segment = "perfumaria";
    await comPeca();
    expect(document.body.textContent).toContain("Produto guardado");
    expect(document.body.textContent).not.toContain("Peça guardada");
  });

  test("sem conseguir desenhar, Postar fica parado", async () => {
    mockDesenhar.mockRejectedValueOnce(new Error("x"));
    await comPeca();
    expect(id("arte-aviso")!.textContent).toBe("Não deu para montar a arte. Tente de novo.");
    await tocar("arte-postar");
    expect(mockPostar).not.toHaveBeenCalled();
  });

  test("quem desligou não vê; o que sobrou de outra tela também não aparece", async () => {
    guardarPreferencias("L1", { aoGuardar: false });
    await comPeca();
    expect(id("folha-da-arte")).toBeNull();
    guardarPreferencias("L1", { aoGuardar: true });
    await act(async () => { root.unmount(); });
    usePecaNova.getState().avisar(PECA);
    await montar(<ArteDaPecaNova cadastroAberto={false} />);
    expect(id("folha-da-arte")).toBeNull();
  });
});

describe("Avisar clientes", () => {
  test("as peças, o que voltou, as artes pequenas sem preço e o rodapé", async () => {
    await montar(<TelaAvisarClientes />);
    const t = document.body.textContent || "";
    for (const x of ["Avisar clientes", "1 peça nos últimos tamanhos.", "Só P e M", "Voltou o 36", "Fazer a arte", "No máximo uma sugestão por dia. Quem posta é você."]) expect(t).toContain(x);
    expect(mockDesenhar).toHaveBeenCalledTimes(2);
    for (const [arte, formato] of mockDesenhar.mock.calls) { expect(arte.preco).toBeUndefined(); expect(formato).toBe("quadrada"); }
  });

  test("a arte sai com a loja do produto, também em Todas as lojas", async () => {
    mockAuth = { ...mockAuth, company: null, consolidatedView: true };
    await montar(<TelaAvisarClientes />);
    expect(mockUrls).toContain("GET /companies/L1/artes/sugestoes?escopo=grupo");
    await tocar("fazer-arte-P2");
    expect(ultimaArte()).toMatchObject({ nome: "Rasteira de tiras", selo: "Voltou", preco: 189.9, loja: { id: "L2", nome: "Loja Dois" } });
  });

  test("peça sem foto não entra na lista nem na conta", async () => {
    sugestoes = { ...sugestoes, itens: [ITEM, { ...VOLTOU, imagem: null }, { ...ITEM, chave: "grade:P3", product_id: "P3", imagem: " " }] };
    await montar(<TelaAvisarClientes />);
    expect(document.body.textContent).toContain("1 peça nos últimos tamanhos.");
    expect([id("fazer-arte-P1") !== null, id("fazer-arte-P2"), id("fazer-arte-P3")]).toEqual([true, null, null]);
  });

  const ligada = (t: string) => id(t)!.getAttribute("aria-checked");
  test("Sugerir peças: grava no servidor, e a chave fica no lugar para voltar", async () => {
    await montar(<TelaAvisarClientes />);
    const t = document.body.textContent || "";
    expect(t).toContain("Oferecer a arte depois de guardar uma peça");
    expect(t).toContain("Sugerir peças nos últimos tamanhos ou que voltaram");
    expect(t).not.toContain("Não quero sugestões");
    expect(ligada("avisar-ligar")).toBe("true");
    await tocar("avisar-ligar");
    expect(mockUrls).toContain("PUT /companies/L1/artes/sugestoes");
    expect(document.body.textContent).toContain("As sugestões estão desligadas.");
    expect(document.body.textContent).not.toContain("Voltar a receber");
    expect(ligada("avisar-ligar")).toBe("false");
    await tocar("avisar-ligar");
    expect(document.body.textContent).toContain("1 peça nos últimos tamanhos");
    expect(ligada("avisar-ligar")).toBe("true");
  });

  test("Oferecer a arte: fica gravada na loja e continua assim ao voltar", async () => {
    await montar(<TelaAvisarClientes />);
    await tocar("avisar-ao-guardar");
    expect([lerPreferencias("L1").aoGuardar, lerPreferencias("L2").aoGuardar]).toEqual([false, true]);
    await act(async () => { root.unmount(); });
    await montar(<TelaAvisarClientes />);
    expect(ligada("avisar-ao-guardar")).toBe("false");
    await tocar("avisar-ao-guardar");
    expect(lerPreferencias("L1").aoGuardar).toBe(true);
  });

  test("em Todas as lojas, as duas chaves aparecem e valem para todas", async () => {
    mockAuth = { ...mockAuth, company: null, consolidatedView: true };
    await montar(<TelaAvisarClientes />);
    expect(id("avisar-ligar")).not.toBeNull();
    await tocar("avisar-ao-guardar");
    expect([lerPreferencias("L1").aoGuardar, lerPreferencias("L2").aoGuardar]).toEqual([false, false]);
  });

  test("fora da frente de moda é produto em tudo: cheia, vazia, desligada, com a folha aberta e no Painel", async () => {
    mockAuth.company.segment = "joias";
    // O texto e também os nomes que o leitor de tela diz.
    const confere = (...frases: string[]) => {
      for (const f of frases) expect(document.body.textContent).toContain(f);
      expect(document.body.innerHTML).not.toMatch(/pe[çc]a/i);
    };
    const chaves = ["Oferecer a arte depois de guardar um produto", "Sugerir produtos nos últimos tamanhos ou que voltaram"];
    const cheia = sugestoes;
    for (const [resposta, frases] of [
      [cheia, ["1 produto nos últimos tamanhos."]],
      [{ ...cheia, itens: [ITEM, { ...ITEM, chave: "grade:P3:x", product_id: "P3" }] }, ["2 produtos nos últimos tamanhos."]],
      [{ ...cheia, itens: [VOLTOU] }, ["1 produto voltou."]],
      [{ ...cheia, itens: [] }, ["Nenhum produto para avisar hoje.", "Quando um tamanho acabar ou voltar, o produto aparece aqui no dia seguinte."]],
      [{ ...cheia, ativo: false, itens: [] }, ["As sugestões estão desligadas."]],
    ] as const) {
      sugestoes = resposta;
      await montar(<TelaAvisarClientes />);
      confere(...frases, ...chaves);
      await act(async () => { root.unmount(); });
    }
    sugestoes = cheia;
    await montar(<TelaAvisarClientes />);
    await tocar("fazer-arte-P1");
    expect(id("folha-da-arte")).not.toBeNull();
    confere("A arte para postar já está pronta.");
    await act(async () => { root.unmount(); });
    await montar(<SugestaoDeArte celular onAbrir={() => {}} />);
    confere("1 produto nos últimos tamanhos");
  });

  test("nada hoje e servidor antigo", async () => {
    sugestoes = { ...sugestoes, itens: [], pode_mudar: false };
    await montar(<TelaAvisarClientes />);
    expect(document.body.textContent).toContain("Nenhuma peça para avisar hoje.");
    // Quem não pode mudar vê a chave parada.
    await tocar("avisar-ligar");
    expect(mockUrls.some((u) => u.startsWith("PUT"))).toBe(false);
    await act(async () => { root.unmount(); });
    mockResponde = () => { throw new Error("404"); };
    await montar(<TelaAvisarClientes />);
    expect(document.body.textContent).toContain("Não deu para abrir as sugestões. Tente de novo.");
  });
});

describe("no Painel", () => {
  const abrir = jest.fn();
  const doPainel = () => montar(<SugestaoDeArte celular onAbrir={abrir} />);
  test("aparece e abre a tela; Agora não esconde até amanhã", async () => {
    await doPainel();
    expect(id("painel-artes")!.textContent).toContain("1 peça nos últimos tamanhos");
    expect(id("painel-artes")!.textContent).toContain("As artes para postar já estão prontas.");
    await tocar("artes-ver");
    expect(abrir).toHaveBeenCalledWith("/estoque/avisar-clientes");
    await tocar("artes-agora-nao");
    expect(id("painel-artes")).toBeNull();
    await act(async () => { root.unmount(); });
    await doPainel();
    expect(id("painel-artes")).toBeNull();
  });
  test("uma só: a arte no singular; sem foto, nenhuma", async () => {
    sugestoes = { ...sugestoes, itens: [VOLTOU] };
    await doPainel();
    expect(id("painel-artes")!.textContent).toContain("1 peça voltou");
    expect(id("painel-artes")!.textContent).toContain("A arte para postar já está pronta.");
    await act(async () => { root.unmount(); });
    sugestoes = { ...sugestoes, itens: [{ ...VOLTOU, imagem: null }] };
    await doPainel();
    expect(id("painel-artes")).toBeNull();
  });
  test("no dia seguinte, só o que é novo", async () => {
    await doPainel();
    await act(async () => { root.unmount(); });
    sugestoes = { ...sugestoes, dia: "2027-01-11" };
    await doPainel();
    expect(id("painel-artes")).toBeNull();
  });
  test("desligado, vazio ou servidor antigo: nada", async () => {
    sugestoes = { ...sugestoes, ativo: false };
    await doPainel();
    expect(id("painel-artes")).toBeNull();
    await act(async () => { root.unmount(); });
    mockResponde = () => { throw new Error("404"); };
    await doPainel();
    expect(id("painel-artes")).toBeNull();
  });
});

test("Produto cadastrado! só sai quando a folha não vai abrir", async () => {
  let produtos: any;
  const Sonda = () => { produtos = useProducts(); return null; };
  await montar(<Sonda />);
  const novo: any = { id: "x", name: "Vestido midi", price: 10, cost: 0, stock: 1, minStock: 0, unit: "un" };
  await act(async () => { await produtos.addProduct(novo, { silent: true }); });
  expect(mockToast.success).not.toHaveBeenCalled();
  await act(async () => { await produtos.addProduct(novo); });
  expect(mockToast.success).toHaveBeenCalledWith("Produto cadastrado!");
});

test("módulo próprio, no plano do Estoque e de quem vê o Estoque", () => {
  expect(MODULE_PLAN_MAP["estoque.artes"]).toBe("essencial");
  const membro = (permissions: any) => computeVisibleModules("essencial", {}, { is_owner: false, permissions } as any).has("estoque.artes");
  expect([membro({ estoque: true }), membro({ estoque_consulta: true }), membro({ pdv: true })]).toEqual([true, true, false]);
  expect(computeVisibleModules("essencial", { estoque: false }, null).has("estoque.artes")).toBe(false);
});
