// "Quero essa" (31/12/2026): o cartão do Caixa, a folha das reservas, o prazo
// nas Configurações e o link na legenda da arte, com o React Query de verdade.
import React from "react";
const { createRoot } = require("react-dom/client");
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

let mockAuth: any;
jest.mock("@/stores/auth", () => ({ useAuthStore: Object.assign((sel: any) => (typeof sel === "function" ? sel(mockAuth) : mockAuth), { getState: () => mockAuth }) }));
jest.mock("expo-router", () => ({ useRouter: () => ({ push: jest.fn() }), usePathname: () => "/pdv" }));
let mockResponde: (url: string, o?: any) => any;
const mockUrls: string[] = [];
jest.mock("@/services/api", () => ({ companiesApi: {}, request: jest.fn(async (u: string, o?: any) => { mockUrls.push(`${o?.method || "GET"} ${u}${o?.body ? " " + JSON.stringify(o.body) : ""}`); return mockResponde(u, o); }) }));
jest.mock("@/services/companiesApi", () => ({ companiesApi: { getProfile: jest.fn(async () => ({ trade_name: "Loja Exemplo", plan: "negocio" })) } }));
const mockToast = { success: jest.fn(), error: jest.fn(), info: jest.fn(), warning: jest.fn() };
jest.mock("@/components/Toast", () => ({ toast: { success: (...a: any[]) => mockToast.success(...a), error: (...a: any[]) => mockToast.error(...a), info: (...a: any[]) => mockToast.info(...a), warning: jest.fn() } }));
const mockZap = jest.fn((..._a: any[]) => true);
jest.mock("@/utils/whatsapp", () => ({ openWhatsApp: (...a: any[]) => mockZap(...a) }));
let mockOnline = true;
jest.mock("@/hooks/useNetworkStatus", () => ({ useNetworkStatus: () => ({ isOnline: mockOnline }) }));
let mockModa = true;
jest.mock("@/hooks/useFrenteDeModa", () => ({ useFrenteDeModa: () => mockModa }));
jest.mock("@/utils/arte/desenhar", () => ({ desenharArte: jest.fn(async () => ({ arquivo: new Blob(["x"]), nomeDoArquivo: "a.png", largura: 1, altura: 1, fotoFalhou: false })) }));
const mockCopia = jest.fn();
jest.mock("@/utils/clipboard", () => ({ copyText: (...a: any[]) => mockCopia(...a), copyToClipboard: jest.fn(async () => true) }));

import { CartaoDaReserva } from "@/components/reservas/CartaoDaReserva";
import { LinhaDoPrazoDasReservas } from "@/components/reservas/LinhaDoPrazoDasReservas";
import { FolhaDaArte } from "@/components/artes/FolhaDaArte";
import { QuickCustomerModal } from "@/components/QuickCustomerModal";
import { esquecerReservasDesligadas } from "@/hooks/useReservas";

const act = (React as any).act;
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
const em = (min: number) => new Date(Date.now() + min * 60_000).toISOString();
const reserva = (id: string, nome: string, vence: number, extra: any = {}) => ({ id, nome, telefone: "5511900000000", criado_em: em(-4), vence_em: em(vence), origem: "status", produto: { id: "p1", nome: "Vestido Midi Azul", foto: null }, variant_id: "vM", tamanho: "M", cor: null, rotulo: "M", peca_em: null, mensagem: `Oi, ${nome}!`, ...extra });
let servidor: any;
const falha = (status: number, code: string) => Object.assign(new Error(code), { status, code, data: { code, error: "Frase do servidor." } });

let root: any, host: HTMLElement, qc: QueryClient;
const respirar = async () => { for (let i = 0; i < 5; i++) await act(async () => { await new Promise((r) => setTimeout(r, 10)); }); };
async function montar(el: any) {
  qc = new QueryClient();
  host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
  await act(async () => { root.render(<QueryClientProvider client={qc}>{el}</QueryClientProvider>); });
  await respirar();
}
const de = async (el: any) => { await act(async () => { root.render(<QueryClientProvider client={qc}>{el}</QueryClientProvider>); }); await respirar(); };
const id = (t: string) => document.querySelector(`[data-testid="${t}"]`) as HTMLElement | null;
const tocar = async (t: string) => { await act(async () => { id(t)!.click(); }); await respirar(); };
const vender = jest.fn(async (..._a: any[]) => true); const condicional = jest.fn(async (..._a: any[]) => true); const janela = jest.fn();
const cartao = (extra: any = {}) => <CartaoDaReserva loja="L1" celular noCarrinho={[]} ocupado={false} comCondicional onVender={vender} onCondicional={condicional} onJanela={janela} {...extra} />;
const consultas = () => mockUrls.filter((u) => u === "GET /companies/L1/reservas").length;

beforeEach(() => {
  jest.clearAllMocks(); mockUrls.length = 0; mockOnline = true; mockModa = true; esquecerReservasDesligadas(); localStorage.clear();
  mockAuth = { user: { id: "u1" }, company: { id: "L1", trade_name: "Loja Exemplo", plan: "negocio" }, availableCompanies: [{ id: "L1", trade_name: "Loja Exemplo" }, { id: "L2", trade_name: "Loja Dois" }], isDemo: false, consolidatedView: false };
  servidor = { prazo_horas: 24, pode_mudar_prazo: true, itens: [reserva("r1", "Ana Exemplo", 60)] };
  mockResponde = (u, o) => {
    if (u.includes("digital-channel")) return { exists: true, is_published: true, slug: "loja-exemplo" };
    if (u.endsWith("/reservas")) return servidor;
    if (u.endsWith("/prazo")) return { prazo_horas: o.body.horas };
    if (u.includes("/reservas/link/")) return { abre: true };
    return { id: "r1", situacao: "ok", vence_em: em(60 * 30) };
  };
});
afterEach(async () => { await act(async () => { root?.unmount(); }); qc?.clear(); document.body.innerHTML = ""; });

describe("o cartão", () => {
  test("mostra a reserva e leva aos três caminhos", async () => {
    await montar(cartao());
    const t = id("cartao-da-reserva")!.textContent!;
    expect(t).toContain("reserva pelo Status"); expect(t).toContain("há 4 minutos");
    expect(id("reserva-frase")!.textContent).toBe("Ana reservou Vestido Midi Azul\u00a0M.");
    await tocar("reserva-chamar");
    expect(mockZap).toHaveBeenCalledWith("5511900000000", "Oi, Ana Exemplo!");
    await tocar("reserva-vender"); expect(vender.mock.calls[0][0].id).toBe("r1");
    await tocar("reserva-condicional"); expect(condicional.mock.calls[0][0].id).toBe("r1");
    // Nada foi avisado ao servidor: só a leitura.
    expect(mockUrls.filter((u) => !u.startsWith("GET"))).toEqual([]);
  });

  test("em linha (Caixa novo com itens na venda): a frase, sem botão cheio, e Ver abre a folha com tudo", async () => {
    servidor.itens.push(reserva("r2", "Bia Exemplo", 90));
    const linha = (p: any) => <button data-testid="linha" onClick={p.ver}>{p.texto + "|" + p.mais}</button>;
    await montar(cartao({ emLinha: linha }));
    expect(id("cartao-da-reserva")).toBeNull(); expect(id("reserva-vender")).toBeNull();
    expect(id("linha")!.textContent).toMatch(/^Vestido Midi Azul\u00a0M: uma peça está reservada até .+, às \d\d:\d\d\.\|2 reservas$/);
    await tocar("linha"); expect(id("folha-das-reservas")).toBeTruthy(); expect(janela).toHaveBeenLastCalledWith(true);
    await tocar("reserva-vender-r1"); expect(vender.mock.calls[0][0].id).toBe("r1");
    await de(cartao({ emLinha: null })); expect(id("cartao-da-reserva")).toBeTruthy();
  });

  test.each([[404, "DESLIGADO"], [403, "SEM_VENDAS"], [503, "SCHEMA_PENDENTE"]])("%s %s: nada na tela, e não pergunta de novo", async (status, code) => {
    mockResponde = () => { throw falha(status as number, code as string); };
    await montar(cartao());
    expect(host.textContent).toBe(""); expect(consultas()).toBe(1);
    await act(async () => { await qc.invalidateQueries(); window.dispatchEvent(new Event("focus")); document.dispatchEvent(new Event("visibilitychange")); });
    await de(null); await de(cartao({ key: "outra-visita" }));
    expect(host.textContent).toBe(""); expect(consultas()).toBe(1);
  });

  test("erro passageiro do servidor não mostra nada e não fecha a porta", async () => {
    mockResponde = () => { throw falha(500, "ERRO"); };
    await montar(cartao());
    expect(id("cartao-da-reserva")).toBeNull();
    mockResponde = () => servidor;
    await act(async () => { await qc.invalidateQueries(); }); await respirar();
    expect(id("cartao-da-reserva")).not.toBeNull();
  });

  test("sem internet: some e nem pergunta", async () => {
    mockOnline = false; await montar(cartao());
    expect(host.textContent).toBe(""); expect(consultas()).toBe(0);
  });

  test("lista vazia, vencida ou já no carrinho: sem cartão", async () => {
    servidor.itens = [reserva("velha", "Bia", -1), reserva("r1", "Ana", 60)];
    await montar(cartao({ noCarrinho: ["r1"] }));
    expect(id("cartao-da-reserva")).toBeNull();
    await de(cartao());
    expect(id("reserva-frase")!.textContent).toContain("Ana");
  });

  test("peça de outra loja, sem origem e fora da frente de moda", async () => {
    mockModa = false;
    servidor.itens = [reserva("r1", "Ana", 60, { origem: null, peca_em: "Loja Centro" })];
    await montar(cartao({ comCondicional: false }));
    expect(id("reserva-peca-em")!.textContent).toBe("O produto está em Loja Centro.");
    expect(id("cartao-da-reserva")!.textContent).not.toContain("pelo Status");
    expect(id("reserva-condicional")).toBeNull();
  });

  test("acabou no estoque: avisa sem travar o Virar venda; sem o campo, nada", async () => {
    await montar(cartao());
    expect(id("reserva-sem-estoque")).toBeNull();
    servidor = { ...servidor, itens: [reserva("r1", "Ana", 60, { tem_no_estoque: false })] };
    await act(async () => { await qc.invalidateQueries(); }); await respirar();
    expect(id("reserva-sem-estoque")!.textContent).toBe("Não tem mais no estoque.");
    await tocar("reserva-vender"); expect(vender).toHaveBeenCalledTimes(1);
    servidor = { ...servidor, itens: [reserva("r1", "Ana", 60, { tem_no_estoque: true })] };
    await act(async () => { await qc.invalidateQueries(); }); await respirar();
    expect(id("reserva-sem-estoque")).toBeNull();
  });

  test("chegou ou venceu reserva: os produtos são lidos de novo; sem mudança, não", async () => {
    await montar(cartao());
    const lidos = jest.spyOn(qc, "invalidateQueries");
    const deNovo = async () => { lidos.mockClear(); await act(async () => { await qc.refetchQueries({ queryKey: ["reservas-quero-essa", "L1"] }); }); await respirar(); return lidos.mock.calls.map((c: any[]) => c[0]?.queryKey); };
    expect(await deNovo()).toEqual([]);
    servidor = { ...servidor, itens: [...servidor.itens, reserva("r2", "Bia", 90)] };
    expect(await deNovo()).toEqual([["products", "L1"]]);
    servidor = { ...servidor, itens: [servidor.itens[1]] };
    expect(await deNovo()).toEqual([["products", "L1"]]);
  });

  test("venda sendo gravada: não lança nada", async () => {
    await montar(cartao({ ocupado: true }));
    await tocar("reserva-vender"); await tocar("reserva-condicional");
    expect(vender).not.toHaveBeenCalled(); expect(condicional).not.toHaveBeenCalled();
  });
});

describe("a folha das reservas", () => {
  beforeEach(() => { servidor.itens = [reserva("r2", "Bia Exemplo", 90), reserva("r1", "Ana Exemplo", 60)]; });

  test("a que vence primeiro no cartão; as outras na folha, que segura o Caixa", async () => {
    await montar(cartao());
    expect(id("reserva-frase")!.textContent).toContain("Ana");
    expect(id("reserva-mais")!.textContent).toBe("Ver mais 1 reserva");
    await tocar("reserva-mais");
    expect(janela).toHaveBeenLastCalledWith(true);
    expect(id("reserva-r1")).not.toBeNull(); expect(id("reserva-r2")).not.toBeNull();
    await tocar("reserva-vender-r2");
    expect(vender.mock.calls[0][0].id).toBe("r2"); expect(janela).toHaveBeenLastCalledWith(false);
  });

  test("cancelar é um link, com 44 px de alvo; sem estoque aparece só na reserva que ficou sem", async () => {
    servidor.itens[0].tem_no_estoque = false; servidor.itens[1].tem_no_estoque = true;
    await montar(cartao()); await tocar("reserva-mais");
    const link = id("reserva-cancelar-r2")!; const botao = id("reserva-condicional-r2")!;
    expect(link.textContent).toBe("Cancelar reserva");
    expect(getComputedStyle(link).minHeight).toBe("44px");
    expect(getComputedStyle(link).borderTopWidth).not.toBe(getComputedStyle(botao).borderTopWidth);
    expect(id("reserva-r2")!.textContent).toContain("Não tem mais no estoque.");
    expect(id("reserva-r1")!.textContent).not.toContain("Não tem mais no estoque.");
  });

  test("cancelar pede confirmação e tira só aquela", async () => {
    await montar(cartao()); await tocar("reserva-mais"); await tocar("reserva-cancelar-r2");
    expect(id("reserva-confirmar-r2")!.textContent).toContain("Cancelar a reserva de Bia? A peça volta para a loja.");
    expect(mockUrls.some((u) => u.startsWith("POST"))).toBe(false);
    await tocar("reserva-voltar-r2"); expect(id("reserva-confirmar-r2")).toBeNull();
    await tocar("reserva-cancelar-r2"); servidor = { ...servidor, itens: [servidor.itens[1]] }; await tocar("reserva-cancelar-sim-r2");
    expect(mockUrls).toContain("POST /companies/L1/reservas/r2/cancelar {}");
    expect(id("reserva-r2")).toBeNull(); expect(id("reserva-r1")).not.toBeNull();
  });

  test("mais 24 horas: só para quem tem Estoque; a recusa do servidor aparece", async () => {
    await montar(cartao()); await tocar("reserva-mais"); await tocar("reserva-estender-r1");
    expect(mockUrls).toContain('POST /companies/L1/reservas/r1/estender {"horas":24}');
    expect(mockToast.success.mock.calls[0][0]).toMatch(/^Prazo novo: até /);
    const antes = mockResponde; mockResponde = (u, o) => { if (u.includes("estender")) throw falha(422, "PRAZO_LONGO"); return antes(u, o); };
    await tocar("reserva-estender-r1"); expect(mockToast.error).toHaveBeenCalledWith("Frase do servidor.");
    servidor = { ...servidor, pode_mudar_prazo: false }; await act(async () => { await qc.invalidateQueries(); }); await respirar();
    expect(id("reserva-estender-r1")).toBeNull(); expect(id("reserva-cancelar-r1")).not.toBeNull();
  });

  test("reserva que já saiu por outro aparelho: aviso, sem erro", async () => {
    await montar(cartao()); await tocar("reserva-mais"); await tocar("reserva-cancelar-r1");
    const antes = mockResponde; mockResponde = (u, o) => { if (u.includes("cancelar")) throw falha(409, "RESERVA_RESOLVIDA"); return antes(u, o); };
    await tocar("reserva-cancelar-sim-r1");
    expect(mockToast.info).toHaveBeenCalledWith("Esta reserva não vale mais."); expect(mockToast.error).not.toHaveBeenCalled();
  });
});

describe("prazo da loja nas Configurações", () => {
  test("só para quem pode mudar; o atalho grava na hora", async () => {
    await montar(<LinhaDoPrazoDasReservas />);
    expect(id("prazo-das-reservas-24")!.textContent).toBe("24 horas");
    await tocar("prazo-das-reservas-48");
    expect(mockUrls).toContain('PUT /companies/L1/reservas/prazo {"horas":48}');
    servidor = { ...servidor, pode_mudar_prazo: false }; await act(async () => { await qc.invalidateQueries(); }); await respirar();
    expect(id("prazo-das-reservas")).toBeNull();
  });
  test("função desligada: a linha não existe", async () => {
    mockResponde = () => { throw falha(404, "DESLIGADO"); };
    await montar(<LinhaDoPrazoDasReservas />);
    expect(host.textContent).toBe("");
  });
});

describe("link na legenda da arte", () => {
  const folha = (arte: any) => <FolhaDaArte visivel aoFechar={() => {}} loja="L1" titulo="Peça guardada" arte={arte} />;
  const produto = { tipo: "produto", nome: "Vestido midi", foto: "data:image/png;base64,x", preco: 10, selo: "Voltou", produtoId: "p1" };
  const LINK = "https://loja.getaura.com.br/loja-exemplo/quero/p1?de=status";
  const copiada = async () => { await tocar("arte-legenda"); return mockCopia.mock.calls[mockCopia.mock.calls.length - 1][0] as string; };

  test("ligada: o link vai no texto; assinada por outra loja, não", async () => {
    await montar(folha(produto));
    expect(await copiada()).toContain(`\nPara reservar: ${LINK}`);
    await tocar("arte-trocar"); await tocar("arte-loja-L2");
    expect(await copiada()).not.toContain("/quero/");
  });
  test("desligada: a legenda de sempre", async () => {
    const antes = mockResponde; mockResponde = (u, o) => { if (u.endsWith("/reservas")) throw falha(404, "DESLIGADO"); return antes(u, o); };
    await montar(folha(produto));
    expect(await copiada()).toMatch(/\nhttps:\/\/loja\.getaura\.com\.br\/loja-exemplo$/);
  });
  test("desligada: nenhuma pergunta sobre o link da peça", async () => {
    const antes = mockResponde; mockResponde = (u, o) => { if (u.endsWith("/reservas")) throw falha(404, "DESLIGADO"); return antes(u, o); };
    await montar(folha(produto));
    expect(mockUrls.filter((u) => u.includes("/reservas/link/"))).toEqual([]);
  });
  test.each([["não abre", () => ({ abre: false })], ["deu erro", () => { throw falha(500, "ERRO"); }], ["ainda não respondeu", () => new Promise(() => {})]])("o link %s: a folha abre e a legenda leva o endereço da loja", async (_n, resposta: any) => {
    const antes = mockResponde; mockResponde = (u, o) => (u.includes("/reservas/link/") ? resposta() : antes(u, o));
    await montar(folha(produto));
    expect(mockUrls).toContain("GET /companies/L1/reservas/link/p1");
    expect(await copiada()).toMatch(/\nhttps:\/\/loja\.getaura\.com\.br\/loja-exemplo$/);
  });
  test("quem só tem o Estoque não vê as reservas, mas a arte leva o link", async () => {
    const antes = mockResponde; mockResponde = (u, o) => { if (u.endsWith("/reservas")) throw falha(403, "SEM_VENDAS"); return antes(u, o); };
    await montar(folha(produto));
    expect(await copiada()).toContain(`\nPara reservar: ${LINK}`);
  });
  test("arte do mês e de marco: nem perguntam", async () => {
    await montar(folha({ tipo: "frase", frase: "212 vendas em janeiro" }));
    expect(consultas()).toBe(0);
  });
});

test("cadastro rápido: abre preenchido e fora da página, e fechado não guarda os dados da pessoa", async () => {
  const modal = (visible: boolean, inicial: any) => <QuickCustomerModal visible={visible} onClose={() => {}} onCustomerCreated={() => {}} inicial={inicial} foraDaPagina />;
  const campos = () => [...document.querySelectorAll("input")].map((i) => i.value).filter((v) => v && v !== "on");
  await montar(modal(true, { nome: "Ana Exemplo", telefone: "5511900000000" }));
  expect(campos()).toEqual(["Ana Exemplo", "(11) 90000-0000"]);
  expect(host.querySelector("input")).toBeNull(); // no corpo do documento: rolar o Caixa não leva a janela
  await de(modal(false, null)); await de(modal(true, null));
  expect(campos()).toEqual([]);
  expect(mockUrls.some((u) => u.startsWith("POST"))).toBe(false);
});
