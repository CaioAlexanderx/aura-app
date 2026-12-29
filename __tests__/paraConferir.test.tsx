// ============================================================
// Para conferir (ap-34)
//
// Trava:
//   1. regras puras: aba de cada código, textos (estoque negativo, crediário
//      sem cliente com a instrução de lançar à mão, rejeitada, código
//      desconhecido vira cartão genérico), linha da venda, contagem por aba;
//   2. a tela: chip "N abertos", abas com número, cartões com a loja no
//      consolidado, filtro por aba, vazio, 404 do backend antigo = vazio;
//   3. Conferido chama o POST e tira o cartão; sem permissão não há botão e
//      aparece quem pode; erro do POST fica no cartão;
//   4. "Ver venda" abre o detalhe da venda da loja certa;
//   5. módulo próprio "para_conferir" nos mapas (regra 3).
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";
import { QueryClient, QueryClientProvider, notifyManager } from "@tanstack/react-query";

notifyManager.setScheduler((cb) => cb());

jest.mock("expo-font", () => ({ useFonts: () => [true], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
const mockPush = jest.fn();
jest.mock("expo-router", () => ({ router: { push: (...a: any[]) => mockPush(...a) }, useRouter: () => ({ push: (...a: any[]) => mockPush(...a) }) }));
const mockModal = jest.fn();
jest.mock("@/components/screens/vendas/SaleDetailModal", () => ({ SaleDetailModal: (p: any) => { mockModal(p); return null; } }));
const mockRequest = jest.fn();
jest.mock("@/services/api", () => {
  class ApiError extends Error {
    status: number; data: any; isNetworkError: boolean; code: string | null;
    constructor(message: string, status: number, data?: any) { super(message); this.status = status; this.data = data; this.isNetworkError = false; this.code = null; }
  }
  return { ApiError, request: (...a: any[]) => mockRequest(...a) };
});
let mockAuth: any = {};
jest.mock("@/stores/auth", () => {
  const useAuthStore: any = (sel?: any) => (typeof sel === "function" ? sel(mockAuth) : mockAuth);
  useAuthStore.getState = () => mockAuth;
  return { useAuthStore };
});

import { TelaParaConferir } from "@/components/screens/paraConferir/TelaParaConferir";
import { MODULE_PLAN_MAP, PERM_TO_MODULES, computeVisibleModules } from "@/hooks/useVisibleModules";
import { ApiError } from "@/services/api";
import {
  categoriaDe, contagemPorAba, linhaDaVenda, ordenarPendencias, pendenciasParaMostrar, qtd, quando, textoDaPendencia,
} from "@/utils/paraConferir";

const AGORA = new Date("2026-12-16T18:30:00Z").getTime();
const LUME = { id: "c1", name: "Lume Moda", trade_name: "Lume Moda", role: "owner" };
const OUTLET = { id: "c2", name: "Lume Outlet", trade_name: "Lume Outlet", role: "owner" };
const OP1 = "0193a6f0-0000-4000-8000-000000000001";
const OP2 = "0193a6f0-0000-4000-8000-000000000002";
const OP3 = "0193a6f0-0000-4000-8000-000000000003";

const ESTOQUE = {
  op_id: OP1, tipo: "venda.criar", status: "pendente", recebido_em: "2026-12-16T18:10:00Z", feito_em: "2026-12-16T18:04:00Z",
  aparelho: { device_id: "dev_01JAAAAAAAAAAAAAAAAAAAAAAA", nome: "Caixa 1" }, enviado_por_nome: "Ana",
  venda: { id: "s1", numero: 4812, total: 174.4, status: "completed", cliente_nome: null },
  pendencias: [{ tipo: "ESTOQUE_NEGATIVO", product_id: "p1", variant_id: null, nome: "Boné aba reta", quantidade: 1, saldo_antes: 0, saldo_depois: -1 }],
  resumo: null, conferido_em: null, conferido_por_nome: null,
};
const SEM_CLIENTE = {
  ...ESTOQUE, op_id: OP2, recebido_em: "2026-12-16T18:20:00Z", venda: { id: "s2", numero: 4813, total: 300, status: "completed", cliente_nome: null },
  pendencias: [{ tipo: "CLIENTE_APAGADO", customer_id: "x" }, { tipo: "CREDIARIO_SEM_CLIENTE", customer_id: "x", valor: 250, parcelas: 3 }],
};
const DESCONHECIDA = { ...ESTOQUE, op_id: OP3, recebido_em: "2026-12-15T21:10:00Z", venda: { id: "s3", numero: 90, total: 10, status: "completed", cliente_nome: null }, pendencias: [{ tipo: "COISA_NOVA_DO_FUTURO" }] };

function textos(node: any, out: string[] = []): string[] {
  if (node == null) return out;
  if (typeof node === "string") { out.push(node); return out; }
  if (Array.isArray(node)) { node.forEach((n) => textos(n, out)); return out; }
  textos(node.children, out);
  return out;
}
const tudo = (t: renderer.ReactTestRenderer) => textos(t.toJSON()).join("");
const idDe = (n: any) => String(n.props["data-testid"] || n.props.testID || "");
const achar = (t: renderer.ReactTestRenderer, id: string) => t.root.findAll((n) => typeof n.type === "string" && idDe(n) === id);
const apertar = async (t: renderer.ReactTestRenderer, id: string) => {
  const alvo = t.root.findAll((n) => (n.props as any).testID === id).find((n) => typeof (n.props as any).onPress === "function");
  if (!alvo) throw new Error("sem botão " + id);
  await act(async () => { await (alvo.props as any).onPress(); });
};
const esperar = async () => { for (let i = 0; i < 8; i++) await act(async () => { await Promise.resolve(); }); };

let qc: QueryClient;
async function montar() {
  let t!: renderer.ReactTestRenderer;
  await act(async () => { t = renderer.create(<QueryClientProvider client={qc}><TelaParaConferir /></QueryClientProvider>); });
  await esperar();
  return t;
}

function lista(itens: any[], extra: any = {}) {
  const contagem: Record<string, number> = {};
  for (const i of itens) for (const t of new Set(i.pendencias.map((p: any) => p.tipo))) contagem[t as string] = (contagem[t as string] || 0) + 1;
  return { pronto: true, itens, abertas: itens.length, contagem, aparelhos: [{ device_id: "dev_01JAAAAAAAAAAAAAAAAAAAAAAA", nome: "Caixa 1" }], proximo: null, pode_conferir: true, ...extra };
}

function backend(porLoja: Record<string, any>, aoConferir?: (path: string) => any) {
  mockRequest.mockImplementation((path: string, o: any = {}) => {
    if (o.method === "POST") return aoConferir ? aoConferir(path) : Promise.resolve({ op_id: path.split("/")[5], conferido_em: "2026-12-16T18:31:00Z", conferido_por_nome: "Dona", ja_estava: false });
    const loja = path.split("/")[2];
    const r = porLoja[loja + (path.includes("situacao=conferida") ? ":conferida" : "")];
    if (r instanceof Error) return Promise.reject(r);
    return Promise.resolve(r || lista([]));
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers({ now: AGORA, doNotFake: ["nextTick", "setImmediate", "queueMicrotask"] });
  qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  mockAuth = { token: "t", company: LUME, availableCompanies: [LUME, OUTLET], consolidatedView: false };
});
afterEach(() => { qc.clear(); jest.useRealTimers(); });

describe("regras puras", () => {
  test("aba de cada código; desconhecido cai em Outros", () => {
    expect(categoriaDe("ESTOQUE_NEGATIVO")).toBe("estoque");
    expect(categoriaDe("CREDIARIO_SEM_CLIENTE")).toBe("crediario");
    expect(categoriaDe("LIMITE_CREDIARIO")).toBe("crediario");
    expect(categoriaDe("PAGAMENTO_DIVERGENTE")).toBe("pagamento");
    expect(categoriaDe("REJEITADA")).toBe("nao_enviadas");
    expect(categoriaDe("XYZ")).toBe("outros");
    expect(contagemPorAba({ LIMITE_CREDIARIO: 1, CLIENTE_BLOQUEADO: 2, XYZ: 1 })).toEqual({ crediario: 3, outros: 1 });
  });

  test("textos: estoque negativo, crediário sem cliente (instrução), rejeitada, genérico", () => {
    const e = textoDaPendencia(ESTOQUE.pendencias[0]);
    expect(e.titulo).toBe("Boné aba reta ficou com estoque −1");
    expect(e.icone).toBe("−1");
    expect(e.acao).toEqual({ rotulo: "Abrir estoque", rota: "/estoque" });
    const c = textoDaPendencia({ tipo: "CREDIARIO_SEM_CLIENTE", valor: 250, parcelas: 3 });
    expect(c.titulo).toBe("Crediário de R$ 250,00 ficou sem cliente");
    expect(c.instrucao).toContain("lançar à mão os R$ 250,00 em 3× no crediário da cliente certa");
    expect(c.tom).toBe("erro");
    const l = textoDaPendencia({ tipo: "LIMITE_CREDIARIO", cliente_nome: "Maria Souza", limite: 600, valor: 674.4, saldo_depois: 674.4, excedente: 74.4 });
    expect(l.titulo).toBe("Maria Souza passou R$ 74,40 do limite do crediário");
    const r = textoDaPendencia({ tipo: "REJEITADA", code: "PRODUTO_INVALIDO" }, { ...ESTOQUE, status: "rejeitada", venda: null, resumo: { total: 32, itens: [{ nome: "Brinde", product_id: null, quantidade: 2 }] } } as any);
    expect(r.titulo).toBe("Venda de R$ 32,00 não pôde ser gravada");
    expect(r.detalhe).toBe("Tinha um produto que não é desta loja. Itens: 2× Brinde.");
    const g = textoDaPendencia({ tipo: "COISA_NOVA" });
    expect(g.titulo).toBe("Algo para conferir nesta venda");
    expect(g.detalhe).toContain("COISA_NOVA");
    const p = textoDaPendencia({ tipo: "PAGAMENTO_DIVERGENTE", total: 100, pago: 90, diferenca: -10 });
    expect(p.detalhe).toBe("Diferença de R$ 10,00 a menos. Confira o caixa com o Financeiro.");
  });

  // ap-13a: payloads reais de Aura-backend src/services/sync/clienteOffline.js.
  test("cliente criada sem internet: juntada, parecida, dado inválido, venda antes do cadastro", () => {
    for (const t of ["CLIENTE_JUNTADO", "CLIENTE_PARECIDO", "CLIENTE_DADO_INVALIDO", "CLIENTE_LOCAL_DESCONHECIDO"]) expect(categoriaDe(t)).toBe("clientes");
    const j = textoDaPendencia({
      tipo: "CLIENTE_JUNTADO", customer_local_id: "l1", customer_id: "c9", criterio: "cpf_cnpj", cliente_nome: "Maria Souza",
      diferencas: [{ campo: "telefone", aparelho: "11 98888-0002", servidor: "(11) 99999-0001" }, { campo: "email", aparelho: "m@ex.com", servidor: null }],
    });
    expect(j.titulo).toBe("Cliente cadastrada sem internet foi juntada com “Maria Souza”");
    expect(j.detalhe).toBe("Mesmo CPF/CNPJ. Diferente do cadastro: telefone: no computador “11 98888-0002”, no cadastro “(11) 99999-0001”; e-mail: no computador “m@ex.com”, no cadastro vazio. O cadastro não foi mudado; corrija à mão se o do computador estiver certo.");
    expect(j.acao).toEqual({ rotulo: "Abrir clientes", rota: "/clientes" });
    const pa = textoDaPendencia({ tipo: "CLIENTE_PARECIDO", customer_local_id: "l1", customer_id: "c10", parecido_com: "c9", criterio: "telefone", cliente_nome: "Joana" });
    expect(pa.titulo).toBe("“Joana” parece com uma cliente que já existia");
    expect(pa.detalhe).toContain("Mesmo telefone, mas não deu para ter certeza");
    expect(pa.detalhe).toContain("Clientes > duplicados");
    const d = textoDaPendencia({ tipo: "CLIENTE_DADO_INVALIDO", customer_local_id: "l1", campo: "cpf", valor: "123", motivo: "CPF inválido." });
    expect(d.titulo).toBe("O CPF/CNPJ da cliente cadastrada sem internet não foi aceito");
    expect(d.detalhe).toBe("Veio “123” (CPF inválido). A cliente foi cadastrada sem esse dado.");
    const n = textoDaPendencia({ tipo: "CLIENTE_DADO_INVALIDO", customer_local_id: "l1", campo: "nome", valor: "", motivo: "Nome vazio." });
    expect(n.titulo).toBe("Cliente cadastrada sem internet chegou sem nome");
    const ld = textoDaPendencia({ tipo: "CLIENTE_LOCAL_DESCONHECIDO", customer_local_id: "l1" });
    expect(ld.titulo).toBe("A venda chegou antes do cadastro da cliente feito sem internet");
    expect(ld.detalhe).toContain("ligada sozinha");
    const lr = textoDaPendencia({ tipo: "CLIENTE_LOCAL_DESCONHECIDO", customer_local_id: "l1", customer_id: "c9", resolvida_em: "2026-12-16T18:00:00Z", cliente_nome: "Maria" });
    expect(lr.titulo).toBe("A venda chegou antes do cadastro da cliente “Maria”");
    expect(lr.detalhe).toBe("O cadastro chegou depois e a venda já foi ligada a ela.");
    const rc = textoDaPendencia({ tipo: "REJEITADA", code: "PAYLOAD_INVALIDO" }, { ...ESTOQUE, tipo: "cliente.criar", status: "rejeitada", venda: null, resumo: null } as any);
    expect(rc.titulo).toBe("Cliente cadastrada sem internet não pôde ser gravada");
  });

  test("ordem, quantidade, quando e linha da venda", () => {
    expect(ordenarPendencias(SEM_CLIENTE.pendencias as any).map((p) => p.tipo)).toEqual(["CREDIARIO_SEM_CLIENTE", "CLIENTE_APAGADO"]);
    // No cartão, o "cliente apagada" sai: o crediário sem cliente já explica.
    expect(pendenciasParaMostrar(SEM_CLIENTE as any).map((p) => p.tipo)).toEqual(["CREDIARIO_SEM_CLIENTE"]);
    expect(qtd(1.5)).toBe("1,5");
    expect(quando("2026-12-16T18:04:00Z", AGORA)).toBe("hoje 15:04");
    expect(quando("2026-12-15T21:10:00Z", AGORA)).toBe("ontem 18:10");
    expect(quando("2026-12-10T15:00:00Z", AGORA)).toBe("10/12 12:00");
    expect(linhaDaVenda(ESTOQUE as any, "Loja Centro", AGORA)).toBe("Venda nº 4.812 · Caixa 1 · hoje 15:04 (sem internet) · Loja Centro");
  });
});

describe("a tela", () => {
  test("lista, chip de abertos, abas com número e filtro por aba", async () => {
    backend({ c1: lista([SEM_CLIENTE, ESTOQUE, DESCONHECIDA]) });
    const t = await montar();
    expect(mockRequest).toHaveBeenCalledWith("/companies/c1/sync/pendencias?situacao=aberta&limit=100", expect.anything());
    const txt = tudo(t);
    expect(txt).toContain("3 abertos");
    expect(txt).toContain("Boné aba reta ficou com estoque −1");
    expect(txt).toContain("Crediário de R$ 250,00 ficou sem cliente");
    expect(txt).toContain("Algo para conferir nesta venda");
    expect(achar(t, "pc-instrucao-" + OP2).length).toBe(1);
    expect(achar(t, "pc-aba-estoque").length).toBe(1);
    expect(achar(t, "pc-aba-preco").length).toBe(0);
    // Mais recente primeiro.
    const ordem = t.root.findAll((n) => typeof n.type === "string" && /^pc-item-/.test(idDe(n))).map(idDe);
    expect(ordem).toEqual(["pc-item-" + OP2, "pc-item-" + OP1, "pc-item-" + OP3]);
    await apertar(t, "pc-aba-estoque");
    const so = t.root.findAll((n) => typeof n.type === "string" && /^pc-item-/.test(idDe(n))).map(idDe);
    expect(so).toEqual(["pc-item-" + OP1]);
  });

  test("404 do backend antigo vira o vazio, sem erro", async () => {
    backend({ c1: new (ApiError as any)("Rota nao encontrada", 404, {}) });
    const t = await montar();
    expect(achar(t, "pc-vazio").length).toBe(1);
    expect(tudo(t)).toContain("Tudo em dia. Nada para conferir.");
    expect(achar(t, "pc-falhou-c1").length).toBe(0);
  });

  test("Conferido chama o POST e tira o cartão", async () => {
    backend({ c1: lista([ESTOQUE, DESCONHECIDA]) });
    const t = await montar();
    await apertar(t, "pc-conferido-" + OP1);
    await esperar();
    expect(mockRequest).toHaveBeenCalledWith("/companies/c1/sync/pendencias/" + OP1 + "/conferir", { method: "POST", retry: 0 });
    expect(achar(t, "pc-item-" + OP1).length).toBe(0);
    expect(tudo(t)).toContain("1 aberto");
  });

  test("erro do POST fica no cartão", async () => {
    backend({ c1: lista([ESTOQUE]) }, () => Promise.reject(new (ApiError as any)("x", 403, { code: "SEM_PERMISSAO" })));
    const t = await montar();
    await apertar(t, "pc-conferido-" + OP1);
    await esperar();
    expect(tudo(t)).toContain("Só o dono, um admin ou quem tem a permissão de Estoque marca como conferido.");
    expect(achar(t, "pc-item-" + OP1).length).toBe(1);
  });

  test("sem permissão de marcar: sem botão, com a explicação", async () => {
    backend({ c1: lista([ESTOQUE], { pode_conferir: false }) });
    const t = await montar();
    expect(achar(t, "pc-conferido-" + OP1).length).toBe(0);
    expect(achar(t, "pc-quem-confere").length).toBe(1);
  });

  test("Ver venda abre o detalhe da venda na loja certa; atalho vai ao Estoque", async () => {
    mockAuth = { ...mockAuth, consolidatedView: true };
    backend({ c1: lista([]), c2: lista([ESTOQUE]) });
    const t = await montar();
    expect(tudo(t)).toContain("· Lume Outlet");
    await apertar(t, "pc-ver-venda-" + OP1);
    const ultimo = mockModal.mock.calls[mockModal.mock.calls.length - 1][0];
    expect(ultimo).toMatchObject({ visible: true, saleId: "s1", companyId: "c2", companyName: "Lume Outlet" });
    await apertar(t, "pc-acao-estoque-" + OP1);
    expect(mockPush).toHaveBeenCalledWith("/estoque");
  });

  test("Conferidos mostra quem marcou e quando", async () => {
    backend({ c1: lista([ESTOQUE]), "c1:conferida": lista([{ ...DESCONHECIDA, conferido_em: "2026-12-16T17:00:00Z", conferido_por_nome: "Bia" }], { abertas: null }) });
    const t = await montar();
    await apertar(t, "pc-aba-conferidos");
    await esperar();
    expect(mockRequest).toHaveBeenCalledWith("/companies/c1/sync/pendencias?situacao=conferida&limit=100", expect.anything());
    expect(tudo(t)).toContain("Conferido por Bia · hoje 14:00");
    expect(achar(t, "pc-conferido-" + OP3).length).toBe(0);
  });
});

describe("módulo próprio (regra 3)", () => {
  test("para_conferir no plano e nas permissões de Estoque, Vendas e Financeiro, não na consulta", () => {
    expect(MODULE_PLAN_MAP.para_conferir).toBe("essencial");
    expect(PERM_TO_MODULES.estoque).toContain("para_conferir");
    expect(PERM_TO_MODULES.vendas).toContain("para_conferir");
    expect(PERM_TO_MODULES.financeiro).toContain("para_conferir");
    expect(PERM_TO_MODULES.estoque_consulta).not.toContain("para_conferir");
    expect(computeVisibleModules("essencial", null, null).has("para_conferir")).toBe(true);
    expect(computeVisibleModules("essencial", { pdv: false }, null).has("para_conferir")).toBe(false);
  });

  test("item próprio no NAV (Vendas), só com pendência aberta, e sem número (29/12/2026)", () => {
    const LAYOUT = require("fs").readFileSync(require("path").join(__dirname, "..", "app", "(tabs)", "_layout.tsx"), "utf8");
    expect(LAYOUT).toContain('{ r: "/para-conferir", l: "Para conferir", ic: "clipboard", mod: "para_conferir", soComPendencia: true }');
    expect(LAYOUT).toContain("if (item.soComPendencia && paraConferirNoMenu !== true) return false;");
    expect(LAYOUT).toContain('const paraConferirNoMenu = abertasParaConferir > 0 || isA(p || "", "/para-conferir");');
    expect(LAYOUT).not.toContain("String(abertasParaConferir)");
  });
});
