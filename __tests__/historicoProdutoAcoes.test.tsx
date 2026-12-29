// Histórico do produto, entrega 3: dizer o que houve, registrar saída, contar
// agora e a porta de "Lançar a venda". Regras e a tela de verdade no DOM.
import React from "react";
const { createRoot } = require("react-dom/client");
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

jest.mock("@/components/Icon", () => ({ Icon: () => null }));
jest.mock("react-native-svg", () => { const S = () => null; return { __esModule: true, default: S, Svg: S, Path: S, Circle: S, Rect: S, Line: S, G: S, Defs: S, Stop: S, LinearGradient: S, RadialGradient: S }; });
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn(), warning: jest.fn() } }));
jest.mock("@/components/painel-vidro/FundoDoPainel", () => ({ FundoDoPainel: () => null }));
const mockPush = jest.fn(); const mockSetParams = jest.fn();
let mockParams: any = {};
jest.mock("expo-router", () => {
  const router = { push: (...a: any[]) => mockPush(...a), setParams: (...a: any[]) => mockSetParams(...a), replace: jest.fn() };
  return { router, useRouter: () => router, usePathname: () => "/estoque/historico", useLocalSearchParams: () => mockParams, Redirect: () => null };
});
let mockLargura = 1300;
jest.mock("react-native", () => Object.assign({}, jest.requireActual("react-native"), { useWindowDimensions: () => ({ width: mockLargura, height: 900, scale: 1, fontScale: 1 }) }));
let mockAuth: any;
jest.mock("@/stores/auth", () => ({ useAuthStore: (sel: any) => (typeof sel === "function" ? sel(mockAuth) : mockAuth) }));
let mockVisiveis: Set<string>;
jest.mock("@/hooks/useVisibleModules", () => ({ useVisibleModules: () => mockVisiveis, useVisibleModulesProntos: () => true }));
const mockAbrir = jest.fn();
jest.mock("@/hooks/useAbrirNaLoja", () => ({ useAbrirNaLoja: () => ({ abrir: mockAbrir, abrindo: null }) }));
let mockResponde: (url: string, o: any) => any;
const mockEnvios: Array<{ url: string; method: string; body: any; chave: string | undefined }> = [];
jest.mock("@/services/api", () => {
  class ApiError extends Error { status = 0; data: any = null; }
  return { ApiError, request: jest.fn(async (url: string, o: any = {}) => {
    if (o.method) mockEnvios.push({ url, method: o.method, body: o.body, chave: o.headers?.["Idempotency-Key"] });
    return mockResponde(url, o);
  }) };
});

import Rota from "@/app/(tabs)/estoque/historico";
import { lerLinha, lerResumo } from "@/services/historicoProdutoApi";
import { deOndeTirar, lojaDaLinha, tituloDoMotivo, dicaDaVenda, MOTIVOS_DE_SAIDA } from "@/components/historico-produto/regras/acoes";
import { comEstoqueNovo, corpoDaContagem, linhasDaContagem, mudarContado, resumoDaContagem } from "@/components/historico-produto/regras/contagem";
import { fraseSemMotivo } from "@/components/historico-produto/regras/conta";
import { prepararLinha } from "@/components/historico-produto/regras/linhas";
import { LINHA_A_MAO, LINHA_SAIDA, LINHA_VENDA, PAGINA, RESUMO, RESUMO_3 } from "./fixtures/historicoProduto";

const act = (React as any).act || require("react-dom/test-utils").act;
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
let root: any, host: HTMLElement, qc: QueryClient;
const espera = async (n = 8) => { for (let i = 0; i < n; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };
async function montar() {
  qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
  await act(async () => { root.render(<QueryClientProvider client={qc}><Rota /></QueryClientProvider>); });
  await espera();
}
const id = (t: string) => document.querySelector('[data-testid="' + t + '"]') as HTMLElement | null;
const texto = (e: Element | null = document.body) => (e?.textContent || "").replace(/\u00a0/g, " ");
const toca = async (t: string) => { const e = id(t); if (!e) throw new Error("ausente: " + t); await act(async () => { e.click(); }); await espera(4); };
const digita = async (t: string, v: string) => {
  const e = id(t) as HTMLInputElement;
  await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(e, v); e.dispatchEvent(new Event("input", { bubbles: true })); });
};
const recusa = (status: number, data: any) => Object.assign(new Error(data.error), { status, data });
const travado = (t: string) => id(t)!.getAttribute("aria-disabled") === "true";

const gets = (url: string, resumo = RESUMO_3()) => (url.includes("/linhas") ? PAGINA({ linhas: [{ ...LINHA_A_MAO, pode_lancar_venda: true }, LINHA_VENDA] }) : resumo);
beforeEach(() => {
  mockEnvios.length = 0; mockLargura = 1300; mockParams = { produto: "P1" };
  [mockPush, mockSetParams, mockAbrir].forEach((m) => m.mockClear());
  mockVisiveis = new Set(["estoque", "estoque.historico_produto", "vendas", "clientes", "pdv"]);
  mockAuth = { company: { id: "L1" }, token: "t", isDemo: false, consolidatedView: false, refreshMe: jest.fn(async () => {}) };
  mockResponde = (url) => gets(url);
  Object.defineProperty(navigator, "onLine", { value: true, configurable: true });
});
afterEach(async () => { if (root) await act(async () => { root.unmount(); }); root = null; host?.remove(); document.body.innerHTML = ""; });

describe("regras", () => {
  const d = lerResumo(RESUMO_3());
  test("servidor antigo: sem ações; variações por variant_ids ou variant_id", () => {
    expect(lerResumo(RESUMO()).acoes).toBeNull();
    expect(d.acoes).toEqual({ dizerMotivo: true, registrarSaida: true, contar: true, lancarVenda: true, comClientes: {} });
    const r = RESUMO_3(); r.por_variacao.itens[0] = { ...r.por_variacao.itens[0], variant_id: undefined, variant_ids: ["V1", "V9"] };
    expect(lerResumo(r).grade![0].variantes).toEqual(["V1", "V9"]);
  });
  test("títulos do mockup", () => {
    expect(tituloDoMotivo(-1)).toBe("O que houve com a peça?");
    expect(tituloDoMotivo(-2)).toBe("O que houve com as 2 peças?");
    expect(tituloDoMotivo(1)).toBe("De onde veio a peça?");
    expect(tituloDoMotivo(3)).toBe("De onde vieram as 3 peças?");
    expect(dicaDaVenda(-1)).toBe("Abre o Caixa com a peça já posta. O estoque não baixa de novo: a venda fica no lugar da mudança.");
    expect(dicaDaVenda(-2)).toContain("as 2 peças já postas");
    expect(MOTIVOS_DE_SAIDA.map((m) => m.chave)).toEqual(["perda", "defeito", "uso_da_loja", "brinde", "furto", "outro"]);
  });
  test("a linha de outra loja usa a loja e o produto dela", () => {
    expect(lojaDaLinha({ loja: "L2" }, d)).toEqual({ companyId: "L2", produto: "P9" });
    expect(lojaDaLinha({ loja: null }, d)).toEqual({ companyId: "L1", produto: "P1" });
  });
  test("saída: só o que tem estoque; produto simples, uma opção", () => {
    expect(deOndeTirar(d).map((x) => [x.variante, x.tem])).toEqual([["V1", 2], ["V3", 4]]);
    expect(deOndeTirar({ ...d, grade: null })).toEqual([{ variante: null, rotulo: "", tem: 6 }]);
  });
  test("contagem: diferença, resumo, corpo e o que muda no 409", () => {
    let l = linhasDaContagem(d);
    expect(resumoDaContagem(l)).toBe("Bateu: 6 peças, igual à Aura.");
    l = mudarContado(l, "V1", 1);
    expect(resumoDaContagem(l)).toBe("Você contou 5. A Aura tem 6: falta 1.");
    expect(resumoDaContagem(mudarContado(l, "V3", 5))).toBe("Você contou 6. A Aura tem 6, mas em cores e tamanhos diferentes.");
    expect(corpoDaContagem(l)[0]).toEqual({ variant_id: "V1", contado: 1, na_tela: 2 });
    const novo = comEstoqueNovo(l, [{ variante: "V1", estoque: 1 }, { variante: "V3", estoque: 3 }]);
    // O digitado fica; o que ela não tocou acompanha a Aura.
    expect(novo.map((x) => [x.chave, x.aura, x.contado])).toEqual([["V1", 1, 1], ["V2", 0, 0], ["V3", 3, 3]]);
  });
  test("peças com clientes: começam fora da contagem e entram na diferença", () => {
    const c = lerResumo(RESUMO_3({ acoes: { ...RESUMO_3().acoes, com_clientes: [{ variant_id: "V3", pecas: 2 }] } }));
    const l = linhasDaContagem(c);
    expect(l.find((x) => x.chave === "V3")).toMatchObject({ aura: 4, clientes: 2, contado: 2 });
    expect(resumoDaContagem(l)).toBe("Bateu: 6 peças, igual à Aura. 2 estão com clientes.");
    expect(resumoDaContagem(mudarContado(l, "V3", 1))).toBe("Você contou 3 e 2 estão com clientes. A Aura tem 6: falta 1.");
  });
  test("linhas novas: saída registrada, com recado; venda no lugar; saída sem motivo", () => {
    const p = { portas: { vendas: true, clientes: true }, lojaDe: () => null, acoes: d.acoes };
    expect(prepararLinha(lerLinha(LINHA_SAIDA), p)).toMatchObject({ titulo: "Saída registrada", sub: "Azul · M · Brinde ou doação · Para a vizinha", quem: "registrou Bia", dizer: null });
    expect(prepararLinha(lerLinha({ ...LINHA_SAIDA, desfeita: true }), p).titulo).toBe("Saída desfeita");
    const semMotivo = lerLinha({ ...LINHA_SAIDA, motivo: null, observacao: null, sem_motivo: true });
    expect(prepararLinha(semMotivo, p)).toMatchObject({ sub: "Azul · M · sem motivo", aviso: true, dizer: { texto: "Dizer o que houve" } });
    expect(fraseSemMotivo(semMotivo)).toBe("Em 20/12, Bia registrou a saída de 1 peça do Azul · M, sem dizer o motivo.");
    const hoje = new Date().toISOString();
    expect(prepararLinha(lerLinha({ ...LINHA_VENDA, no_lugar: { historico_id: "8123", lancada_em: hoje } }), p).sub).toContain("lançada hoje, no lugar de uma mudança à mão");
    expect(prepararLinha(lerLinha({ ...LINHA_VENDA, no_lugar: { historico_id: "8123", lancada_em: "2026-01-05T15:00:00.000Z" } }), p).sub).toContain("lançada em 05/01, no lugar");
    // Só parte da venda é da mudança; e, com a mudança antes do período, a linha já é a do dia da venda.
    expect(prepararLinha(lerLinha({ ...LINHA_VENDA, pecas: -3, no_lugar: { historico_id: "8123", pecas: 2, lancada_em: LINHA_VENDA.quando } }), p).sub).toContain("· 2 das 3 peças no lugar de uma mudança à mão");
    // Sobra, linha de outra loja que ela não abre e servidor antigo.
    expect(prepararLinha(lerLinha({ ...LINHA_A_MAO, pecas: 2 }), p).dizer!.texto).toBe("Dizer de onde veio");
    expect(prepararLinha(lerLinha({ ...LINHA_A_MAO, restrita: true }), p).dizer).toBeNull();
    expect(prepararLinha(lerLinha(LINHA_A_MAO), { ...p, acoes: null }).dizer).toBeNull();
  });
});

describe("botões", () => {
  test("servidor antigo: nenhum botão novo", async () => {
    mockResponde = (url) => gets(url, RESUMO());
    await montar();
    ["Dizer o que houve", "Registrar saída", "Contar agora", "Lançar a venda"].forEach((x) => expect(texto()).not.toContain(x));
  });
  test("kit: o servidor nega saída e contagem, e só elas somem", async () => {
    mockResponde = (url) => gets(url, RESUMO_3({ acoes: { dizer_motivo: true, registrar_saida: false, contar: false, lancar_venda: true } }));
    await montar();
    expect(id("historico-registrar-saida")).toBeNull();
    expect(id("conta-contar")).toBeNull();
    expect(id("dizer-h8123")).not.toBeNull();
  });
  test("com um painel aberto, os botões do alto saem", async () => {
    await montar();
    await toca("conta-contar");
    expect(id("painel-contar")!.getAttribute("role")).toBe("group");
    expect(id("historico-registrar-saida")).toBeNull();
    expect(id("historico-editar")).toBeNull();
    await toca("acao-cancelar");
    expect(id("painel-contar")).toBeNull();
    expect(id("historico-registrar-saida")).not.toBeNull();
    expect(document.activeElement).toBe(id("conta-contar"));
  });
});

describe("dizer o que houve", () => {
  test("guarda o motivo com a observação, avisa e desfaz devolvendo o que havia", async () => {
    mockResponde = (url, o) => (o.method === "PUT" ? { historico_id: "8123", anterior: { motivo: null, observacao: null } } : gets(url));
    await montar();
    await toca("dizer-h8123");
    expect(texto(id("painel-motivo"))).toContain("O que houve com as 2 peças?");
    expect(texto(id("painel-motivo"))).toContain("O estoque já está em 6. Isso só guarda o motivo, para a conta fechar.");
    expect(travado("acao-guardar")).toBe(true);
    await toca("motivo-perda");
    await digita("acao-observacao", " Caiu da arara ");
    await toca("acao-guardar");
    expect(mockEnvios).toEqual([{ url: "/companies/L1/products/P1/historico/motivos/8123", method: "PUT", body: { motivo: "perda", observacao: "Caiu da arara" }, chave: undefined }]);
    expect(id("painel-motivo")).toBeNull();
    expect(texto(id("historico-aviso"))).toContain("Motivo guardado: Perda ou quebra.");
    await toca("historico-aviso-desfazer");
    expect(mockEnvios[1].body).toEqual({ motivo: null, observacao: null });
    expect(id("historico-aviso")).toBeNull();
  });
  test("erro: a frase do servidor aparece e nada do que ela preencheu some", async () => {
    mockResponde = (url, o) => { if (o.method) throw recusa(409, { error: "Esta mudança já foi desfeita.", code: "MUDANCA_DESFEITA" }); return gets(url); };
    await montar();
    await toca("linha-dizer-h8123");
    await toca("motivo-furto");
    await digita("acao-observacao", "Sábado");
    await toca("acao-guardar");
    expect(texto(id("acao-erro"))).toBe("Esta mudança já foi desfeita.");
    expect((id("acao-observacao") as HTMLInputElement).value).toBe("Sábado");
    expect(id("motivo-furto")!.getAttribute("aria-pressed")).toBe("true");
    expect(travado("acao-guardar")).toBe(false);
  });
  test("clique duplo grava uma vez", async () => {
    let solta: any; mockResponde = (url, o) => (o.method ? new Promise((r) => { solta = () => r({ anterior: {} }); }) : gets(url));
    await montar();
    await toca("dizer-h8123");
    await toca("motivo-perda");
    await act(async () => { id("acao-guardar")!.click(); id("acao-guardar")!.click(); });
    expect(mockEnvios.length).toBe(1);
    await act(async () => { solta(); }); await espera(4);
  });
  test("em Todas as lojas, a linha da outra loja grava na loja e no produto dela", async () => {
    mockParams = { produto: "P1", escopo: "todas" };
    const r = RESUMO_3({ escopo: "todas" }); r.sem_motivo.itens[0].loja_id = "L2";
    mockResponde = (url, o) => (o.method ? { anterior: {} } : gets(url, r));
    await montar();
    await toca("dizer-h8123");
    expect(texto(id("painel-motivo"))).toContain("O estoque já está em 3.");
    await toca("motivo-outro");
    await toca("acao-guardar");
    expect(mockEnvios[0].url).toBe("/companies/L2/products/P9/historico/motivos/8123");
  });
});

describe("lançar a venda, a porta", () => {
  test("abre o Caixa com o produto, a cor e a quantidade", async () => {
    await montar();
    await toca("dizer-h8123");
    expect(id("motivo-venda")).toBeNull();
    await toca("motivo-venda_nao_lancada");
    expect(texto(id("motivo-venda"))).toContain("Essa venda ainda não está em Vendas nem no faturamento.");
    await toca("motivo-lancar-venda");
    expect(mockPush).toHaveBeenCalledWith("/pdv?mudanca=8123&produto=P1&variacao=V1&pecas=2&loja=L1");
    expect(mockEnvios).toEqual([]);
  });
  test("linha de outra loja: troca de loja antes", async () => {
    mockParams = { produto: "P1", escopo: "todas" };
    const r = RESUMO_3({ escopo: "todas" }); r.sem_motivo.itens[0].loja_id = "L2";
    mockResponde = (url) => gets(url, r);
    await montar();
    await toca("dizer-h8123");
    await toca("motivo-venda_nao_lancada");
    await toca("motivo-lancar-venda");
    expect(mockPush).not.toHaveBeenCalled();
    expect(mockAbrir.mock.calls[0][0]).toBe("L2");
    expect(mockAbrir.mock.calls[0][1]).toBe("/pdv?mudanca=8123&produto=P9&variacao=V1&pecas=2&loja=L2");
  });
  test("sem internet o Caixa não abre, e a tela diz por quê", async () => {
    await montar();
    Object.defineProperty(navigator, "onLine", { value: false, configurable: true });
    await toca("dizer-h8123");
    await toca("motivo-venda_nao_lancada");
    await toca("motivo-lancar-venda");
    expect(mockPush).not.toHaveBeenCalled();
    expect(texto(id("acao-erro"))).toContain("Sem internet agora");
  });
  test("sem o Caixa, ou quando o servidor diz que não cabe, a porta não existe", async () => {
    mockVisiveis.delete("pdv");
    await montar();
    await toca("dizer-h8123");
    await toca("motivo-venda_nao_lancada");
    expect(id("motivo-venda")).toBeNull();
  });
});

describe("registrar saída", () => {
  test("cor, quantidade até o que tem, motivo; avisa e desfaz a operação", async () => {
    mockResponde = (url, o) => (url.endsWith("/saidas") ? { operacao_id: "OP7", estoque: { antes: 6, depois: 4 } } : o.method ? { ok: true } : gets(url));
    await montar();
    await toca("historico-registrar-saida");
    expect(texto(id("painel-saida"))).toContain("Para peça que saiu sem ser por venda. Fica guardado quem registrou e quando.");
    expect(id("saida-de-V2")).toBeNull();
    await toca("saida-quantas-mais"); await toca("saida-quantas-mais");
    expect(texto(id("acao-guardar"))).toContain("Baixar 2 peças do estoque");
    expect(travado("saida-quantas-mais")).toBe(true);
    await toca("motivo-brinde");
    await toca("acao-guardar");
    expect(mockEnvios[0]).toMatchObject({ url: "/companies/L1/products/P1/historico/saidas", body: { variant_id: "V1", quantidade: 2, motivo: "brinde", observacao: null } });
    expect(mockEnvios[0].chave).toMatch(/^[A-Za-z0-9_-]{8,128}$/);
    expect(texto(id("historico-aviso"))).toContain("Saída registrada. O estoque foi de 6 para 4.");
    await toca("historico-aviso-desfazer");
    expect(mockEnvios[1].url).toBe("/companies/L1/products/P1/historico/operacoes/OP7/desfazer");
  });
  test("sem resposta, a nova tentativa leva a mesma chave; recusada, outra", async () => {
    let erro: any = Object.assign(new Error("Sem conexão"), { status: 0, isNetworkError: true });
    mockResponde = (url, o) => { if (o.method) throw erro; return gets(url); };
    await montar();
    await toca("historico-registrar-saida");
    await toca("motivo-perda");
    await toca("acao-guardar"); await toca("acao-guardar");
    expect(mockEnvios[1].chave).toBe(mockEnvios[0].chave);
    erro = recusa(409, { error: "Só tem 1 no estoque.", code: "ESTOQUE_INSUFICIENTE", disponivel: 1 });
    await toca("acao-guardar"); await toca("acao-guardar");
    expect(mockEnvios[3].chave).not.toBe(mockEnvios[2].chave);
    expect(texto(id("acao-erro"))).toBe("Só tem 1 no estoque.");
    expect(id("motivo-perda")!.getAttribute("aria-pressed")).toBe("true");
  });
  test("em Todas as lojas pergunta a loja e usa o estoque dela", async () => {
    mockParams = { produto: "P1", escopo: "todas" };
    mockResponde = (url, o) => {
      if (o.method) return { operacao_id: "OP9", estoque: { antes: 3, depois: 2 } };
      if (url.includes("/companies/L2/")) return RESUMO_3({ produto: { ...RESUMO().produto, id: "P9", estoque: 3 }, loja: { company_id: "L2", nome: "Loja Sol" }, por_variacao: null });
      return gets(url, RESUMO_3({ escopo: "todas" }));
    };
    await montar();
    await toca("historico-registrar-saida");
    expect(texto(id("painel-loja"))).toContain("De qual loja?");
    await toca("acao-loja-L2");
    await espera(6);
    await toca("motivo-defeito");
    await toca("acao-guardar");
    expect(mockEnvios[0]).toMatchObject({ url: "/companies/L2/products/P9/historico/saidas", body: { variant_id: null, quantidade: 1 } });
  });
});

describe("contar agora", () => {
  test("mostra a diferença antes e guarda com o número da tela", async () => {
    mockResponde = (url, o) => (o.method ? { operacao_id: "OP8", bateu: false } : gets(url));
    await montar();
    await toca("conta-contar");
    expect(texto(id("contar-V1"))).toContain("a Aura tem 2");
    await digita("contado-V1", "1");
    expect(texto(id("contar-V1"))).toContain("falta 1");
    expect(texto(id("contar-resumo"))).toBe("Você contou 5. A Aura tem 6: falta 1.");
    expect(id("contado-V1-menos")!.getAttribute("aria-label")).toBe("Tirar uma do Azul · M");
    await toca("acao-guardar");
    expect(mockEnvios[0].body.itens).toEqual([
      { variant_id: "V1", contado: 1, na_tela: 2 }, { variant_id: "V2", contado: 0, na_tela: 0 }, { variant_id: "V3", contado: 4, na_tela: 4 },
    ]);
    expect(texto(id("historico-aviso"))).toContain("Contagem guardada e estoque acertado. Diga o que houve para a conta fechar.");
  });
  test("409 ESTOQUE_MUDOU: troca o número da Aura, mantém o digitado e guarda de novo", async () => {
    let vez = 0;
    mockResponde = (url, o) => {
      if (!o.method) return gets(url);
      if (vez++ === 0) throw recusa(409, { error: "O estoque mudou enquanto você contava. Confira os números novos e guarde de novo.", code: "ESTOQUE_MUDOU", itens: [{ variant_id: "V3", na_tela: 4, estoque: 3 }] });
      return { operacao_id: "OP8", bateu: true };
    };
    await montar();
    await toca("conta-contar");
    await toca("contado-V3-menos");
    await toca("acao-guardar");
    expect(texto(id("acao-erro"))).toContain("O estoque mudou enquanto você contava");
    expect(texto(id("contar-V3"))).toContain("a Aura tem 3");
    expect((id("contado-V3") as HTMLInputElement).value).toBe("3");
    expect(texto(id("contar-resumo"))).toBe("Bateu: 5 peças, igual à Aura.");
    await toca("acao-guardar");
    expect(mockEnvios[1].body.itens[2]).toEqual({ variant_id: "V3", contado: 3, na_tela: 3 });
    expect(mockEnvios[1].chave).not.toBe(mockEnvios[0].chave);
    expect(texto(id("historico-aviso"))).toContain("Contagem guardada. Bateu com a Aura.");
  });
  test("produto simples no celular: uma linha, sem cor", async () => {
    mockLargura = 375;
    mockResponde = (url, o) => (o.method ? { operacao_id: "OP8", bateu: true } : gets(url, RESUMO_3({ por_variacao: null })));
    await montar();
    await toca("conta-contar");
    expect(texto(id("painel-contar"))).toContain("Diga quantas peças você tem. A Aura");
    await toca("acao-guardar");
    expect(mockEnvios[0].body.itens).toEqual([{ variant_id: null, contado: 6, na_tela: 6 }]);
  });
});
