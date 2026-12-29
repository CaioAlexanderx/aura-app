// ============================================================
// Salão (Adegas e Bares, fase 1, 16/12/2026) — as telas com a API mockada.
//
// O que estes testes seguram (mockup: telas 1, 2 e 4):
//  1. Tela 1: indicadores (ocupadas X de Y, pessoas, couvert), cartões das
//     mesas (livre com lugares; ocupada com pessoas, tempo e total) e o
//     balcão. Sem "Ao vivo" nem "Pedidos saindo" (fases 2 e 3).
//  2. Backend sem o Salão (404): aviso curto e o caminho do Caixa, sem quebrar.
//  3. Tela 2: a conta da mesa com rodadas, 10% com "Tirar", couvert, total e
//     por pessoa; "Cobrar no Caixa" leva a comanda ao Caixa com o 10% como
//     ficou; mesa com duas comandas tem abas e "Juntar" chama a rota juntar.
//  4. Couvert: ajustar um que já existia pede o motivo.
//  5. Mesa livre: "Abrir mesa" vai para a rodada com mesa, pessoas e o
//     primeiro número livre.
//  6. Tela 4: a rodada nova confere o número, manda mesa e pessoas e leva
//     uma Idempotency-Key; a nova tentativa do mesmo envio usa a mesma chave
//     e não confere de novo.
//  7. Fase 3 (Noites): o selo "Ao vivo" com couvert, sem couvert e sem
//     `noite_agora`; a comanda aberta numa noite (couvert vindo do backend)
//     aparece na conta e vai ao Caixa como a linha "Couvert artístico".
//  8. "Mudar mesa ou pessoas" manda no PATCH só o que o garçom mudou (a
//     comanda juntada sem pessoas não ganha `pessoas: 1` ao trocar de mesa).
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";

let mockLargura = 1280;
jest.mock("react-native", () => ({
  View: "View",
  Text: "Text",
  TextInput: "TextInput",
  Pressable: "Pressable",
  ScrollView: "ScrollView",
  Modal: ({ visible, children }: any) => (visible ? children : null),
  ActivityIndicator: "ActivityIndicator",
  StyleSheet: { create: (s: any) => s },
  Platform: { OS: "web", select: (o: any) => o.web ?? o.default },
  useWindowDimensions: () => ({ width: mockLargura, height: 800 }),
}));
jest.mock("@/components/Icon", () => ({ Icon: () => null }));
jest.mock("@/constants/colors", () => ({ Colors: new Proxy({}, { get: (_t, k) => String(k) }) }));
jest.mock("@/components/WebPortal", () => ({ WebPortal: ({ active, children }: any) => (active ? children : null) }));

const mockToast = { success: jest.fn(), error: jest.fn(), info: jest.fn(), warning: jest.fn() };
jest.mock("@/components/Toast", () => ({ get toast() { return mockToast; } }));
jest.mock("@/components/screens/pdv/erroNoCaixa", () => ({ textoDoErro: (_e: any, padrao: string) => padrao }));
const mockImprimir = jest.fn();
jest.mock("@/components/screens/pdv/ComandaModals", () => ({
  chaveDasComandas: (id: string) => ["comandas-abertas", id],
  imprimirOConsumo: (...a: any[]) => mockImprimir(...a),
  // A caixa do motivo do Caixa (testada em comandaCancelamentoMotivo): aqui,
  // só as props que a conta da mesa passa a ela.
  CaixaDoMotivo: "CaixaDoMotivo",
}));

const mockPush = jest.fn();
const mockReplace = jest.fn();
jest.mock("expo-router", () => ({ router: { push: (...a: any[]) => mockPush(...a), replace: (...a: any[]) => mockReplace(...a) } }));

jest.mock("@/stores/auth", () => ({
  useAuthStore: () => ({ company: { id: "empresa-1", trade_name: "Adega de Teste" }, isDemo: false }),
}));

const mockSalao = {
  listar: jest.fn(), criarMesa: jest.fn(), editarMesa: jest.fn(), tirarMesa: jest.fn(),
  lancarRodada: jest.fn(), mudarComanda: jest.fn(), juntar: jest.fn(), couvert: jest.fn(),
};
// As chaves e o "indisponível" são os de verdade; só a rede é mockada. (Sem
// spread: o spread do babel leria o getter antes de mockSalao existir.)
jest.mock("@/services/salaoApi", () => {
  const real = jest.requireActual("@/services/salaoApi");
  const m: any = { chaveDoSalao: real.chaveDoSalao, chaveDaComandaNoSalao: real.chaveDaComandaNoSalao, salaoIndisponivel: real.salaoIndisponivel };
  Object.defineProperty(m, "salaoApi", { get: () => mockSalao });
  return m;
});
const mockComandaGet = jest.fn();
const mockRemoveItem = jest.fn();
jest.mock("@/services/comandaApi", () => ({ comandaApi: { get: (...a: any[]) => mockComandaGet(...a), removeItem: (...a: any[]) => mockRemoveItem(...a) } }));
const mockEntregueItem = jest.fn();
const mockDesfazerItem = jest.fn();
jest.mock("@/services/preparoApi", () => ({
  preparoApi: { entregueItem: (...a: any[]) => mockEntregueItem(...a), desfazerItem: (...a: any[]) => mockDesfazerItem(...a) },
}));

let mockProdutos: any[] = [];
jest.mock("@/hooks/useProducts", () => ({ useProducts: () => ({ products: mockProdutos, isLoading: false }) }));
let mockCategorias: string[] = [];
jest.mock("@/hooks/useCategories", () => ({ useCategories: () => ({ flattened: mockCategorias.map((name) => ({ category: { name } })) }) }));

// react-query: cada chave devolve o que o teste preparou.
let mockDados: Record<string, { data?: any; error?: any }> = {};
const mockInvalidate = jest.fn();
const mockSetQueryData = jest.fn();
jest.mock("@tanstack/react-query", () => ({
  useQuery: (o: any) => {
    const r = mockDados[JSON.stringify(o.queryKey)] || {};
    return {
      data: r.data, error: r.error || null, isError: !!r.error, isLoading: false,
      refetch: jest.fn(), dataUpdatedAt: Date.now(),
    };
  },
  useQueryClient: () => ({ invalidateQueries: mockInvalidate, setQueryData: mockSetQueryData }),
}));

import { TelaDoSalao } from "@/components/screens/salao/TelaDoSalao";
import { NovaRodada } from "@/components/screens/salao/NovaRodada";
import { linhasParaOCarrinho, totalACobrar, type Comanda } from "@/utils/comanda";

const AGORA = Date.parse("2026-12-19T00:12:00Z");
const SALAO = {
  mesas: [
    { id: "m1", numero: 1, lugares: 4, pessoas: 4, total: 164, aberta_desde: "2026-12-18T23:24:00Z",
      comandas: [{ id: "a", number: 3, pessoas: 4, subtotal: 164, items_count: 5, opened_at: "2026-12-18T23:24:00Z", couvert_total: 60 }] },
    { id: "m2", numero: 2, lugares: 2, comandas: [] },
    { id: "m7", numero: 7, lugares: 6, pessoas: 4, total: 198, aberta_desde: "2026-12-18T23:00:00Z", comandas: [
      { id: "c7", number: 14, pessoas: 4, subtotal: 198, items_count: 4, opened_at: "2026-12-18T23:00:00Z", couvert_total: 60 },
      { id: "c8", number: 15, pessoas: null, subtotal: 18, items_count: 1, opened_at: "2026-12-18T23:30:00Z", couvert_total: null },
    ] },
  ],
  balcao: [{ id: "d", number: 22, name: "João", subtotal: 32, items_count: 2, opened_at: "2026-12-19T00:00:00Z" }],
};
const COMANDA14: Comanda = {
  id: "c7", number: 14, status: "open", opened_at: "2026-12-18T23:00:00Z", items_count: 4, subtotal: 198,
  pessoas: 4, mesa: { id: "m7", numero: 7 }, couvert: { unit: 15, pessoas: 4, total: 60, motivo: null },
  items: [
    { id: "i1", product_id: null, variant_id: null, name: "Balde com 5 long necks", unit: null, quantity: 1, unit_price: 54, total: 54, rodada: 1, created_at: "2026-12-18T23:14:00Z" },
    { id: "i2", product_id: null, variant_id: null, name: "Frango a passarinho", unit: null, quantity: 1, unit_price: 42, total: 42, rodada: 1, created_at: "2026-12-18T23:14:00Z" },
    { id: "i3", product_id: null, variant_id: null, name: "Caipirinha", unit: null, quantity: 2, unit_price: 22, total: 44, rodada: 2, created_at: "2026-12-19T00:05:00Z" },
    { id: "i4", product_id: null, variant_id: null, name: "Tábua de frios", unit: null, quantity: 1, unit_price: 58, total: 58, rodada: 2, created_at: "2026-12-19T00:05:00Z" },
  ],
};

function porId(tree: renderer.ReactTestRenderer, id: string) {
  return tree.root.findAll((n) => n.props.testID === id, { deep: false })[0];
}
function texto(node: any): string {
  if (node == null) return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  return (node.children || []).map(texto).join("");
}
async function esperar() {
  await act(async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); });
}

let arvores: renderer.ReactTestRenderer[] = [];
beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Date, "now").mockReturnValue(AGORA);
  mockLargura = 1280;
  mockProdutos = [];
  mockCategorias = [];
  mockDados = {
    [JSON.stringify(["salao", "empresa-1"])]: { data: SALAO },
    [JSON.stringify(["salao-comanda", "empresa-1", 14])]: { data: { comanda: COMANDA14 } },
  };
});
afterEach(() => {
  arvores.forEach((t) => act(() => { t.unmount(); }));
  arvores = [];
  (Date.now as any).mockRestore?.();
});

function montar(el: React.ReactElement) {
  let tree!: renderer.ReactTestRenderer;
  act(() => { tree = renderer.create(el); });
  arvores.push(tree);
  return tree;
}

describe("Tela 1 — o salão", () => {
  it("indicadores, cartões e balcão; sem Ao vivo nem Pedidos saindo", () => {
    const tree = montar(<TelaDoSalao />);
    expect(texto(porId(tree, "salao-kpi-ocupadas"))).toBe("Mesas ocupadas2 de 3");
    expect(texto(porId(tree, "salao-kpi-pessoas"))).toBe("Pessoas nas mesas8");
    expect(texto(porId(tree, "salao-kpi-couvert"))).toBe("Couvert nas mesasR$ 120");
    expect(texto(porId(tree, "salao-mesa-linha-1"))).toBe("4 pessoas · 48 min");
    expect(texto(porId(tree, "salao-mesa-total-1"))).toBe("R$ 180,40"); // 164 + 10%
    expect(texto(porId(tree, "salao-mesa-linha-2"))).toBe("Livre · 2 lugares");
    expect(porId(tree, "salao-mesa-total-2")).toBeUndefined();
    expect(texto(porId(tree, "salao-mesa-linha-7"))).toBe("4 pessoas · 1h12 · 2 comandas");
    expect(texto(porId(tree, "salao-balcao-22"))).toBe("Nº 22 · João · R$ 32");
    const tudo = texto(tree.toJSON());
    expect(tudo).not.toContain("Ao vivo");
    expect(tudo).not.toContain("Pedidos saindo");
    expect(tudo).not.toContain("Reservada");
  });

  it("várias mesas: a faixa ao contrário vale, e cada erro aparece no seu bloco (qa-ad-10)", async () => {
    const tree = montar(<TelaDoSalao />);
    act(() => { porId(tree, "salao-mesas").props.onPress(); });
    const ordem = () => tree.root.findAll((n) => ["mesa-salvar", "mesas-criar", "mesas-erro", "mesa-item-1"].includes(n.props.testID), { deep: false }).map((n) => n.props.testID);
    // já existem 1, 2 e 7: "de 8 até 6" cria a 6 e a 8
    mockSalao.criarMesa.mockResolvedValue({});
    act(() => { porId(tree, "mesas-de").props.onChangeText("8"); porId(tree, "mesas-ate").props.onChangeText("6"); });
    await act(async () => { porId(tree, "mesas-criar").props.onPress(); });
    await esperar();
    expect(mockSalao.criarMesa.mock.calls.map((c) => c[1])).toEqual([{ numero: 6 }, { numero: 8 }]);
    expect(porId(tree, "mesas-erro")).toBeUndefined();
    // número repetido na mesa sozinha: o erro fica logo abaixo dela
    mockSalao.criarMesa.mockRejectedValue({ data: { code: "MESA_NUMERO_EM_USO" } });
    act(() => { porId(tree, "mesa-numero").props.onChangeText("7"); });
    await act(async () => { porId(tree, "mesa-salvar").props.onPress(); });
    await esperar();
    expect(texto(porId(tree, "mesas-erro"))).toBe("Já existe a mesa 07.");
    expect(ordem()).toEqual(["mesa-salvar", "mesas-erro", "mesas-criar", "mesa-item-1"]);
    // erro das várias: abaixo delas
    await act(async () => { porId(tree, "mesas-criar").props.onPress(); });
    expect(ordem()).toEqual(["mesa-salvar", "mesas-criar", "mesas-erro", "mesa-item-1"]);
  });

  it("abrir mesa em noite com couvert mostra o couvert, pelas pessoas; sem couvert, nada (qa-ad-10)", () => {
    mockDados[JSON.stringify(["salao", "empresa-1"])] = { data: { ...SALAO, noite_agora: { id: "n1", atracao: "Trio", hora: "21:00", couvert: "15.00" } } };
    const tree = montar(<TelaDoSalao />);
    act(() => { porId(tree, "salao-mesa-2").props.onPress(); });
    expect(texto(porId(tree, "abrir-mesa-couvert"))).toBe("Couvert da noite: 2 × R$ 15,00 = R$ 30,00. Já entra na conta.");
    act(() => { porId(tree, "abrir-mesa-mais").props.onPress(); });
    expect(texto(porId(tree, "abrir-mesa-couvert"))).toBe("Couvert da noite: 3 × R$ 15,00 = R$ 45,00. Já entra na conta.");
    mockDados[JSON.stringify(["salao", "empresa-1"])] = { data: { ...SALAO, noite_agora: { id: "n1", atracao: "Trio", hora: "21:00", couvert: 0 } } };
    const outra = montar(<TelaDoSalao />);
    act(() => { porId(outra, "salao-mesa-2").props.onPress(); });
    expect(porId(outra, "abrir-mesa-couvert")).toBeUndefined();
  });

  it("backend sem o Salão (404): aviso curto e o caminho do Caixa", () => {
    mockDados[JSON.stringify(["salao", "empresa-1"])] = { error: { status: 404, data: { error: "Not found" } } };
    const tree = montar(<TelaDoSalao />);
    const aviso = porId(tree, "salao-indisponivel");
    expect(texto(aviso)).toContain("O Salão ainda não está disponível nesta loja.");
    expect(porId(tree, "salao-indicadores")).toBeUndefined();
    const botao = aviso.findAll((n: any) => n.type === "Pressable")[0];
    act(() => { botao.props.onPress(); });
    expect(mockPush).toHaveBeenCalledWith("/pdv");
  });

  it("503 SALAO_UNAVAILABLE: o mesmo aviso do 404, não o erro de carregar", () => {
    mockDados[JSON.stringify(["salao", "empresa-1"])] = { error: { status: 503, data: { code: "SALAO_UNAVAILABLE", error: "Indisponível" } } };
    const tree = montar(<TelaDoSalao />);
    expect(texto(porId(tree, "salao-indisponivel"))).toContain("O Salão ainda não está disponível nesta loja.");
    expect(porId(tree, "salao-erro")).toBeUndefined();
  });

  it("outro erro: tentar de novo (não confunde com o 404)", () => {
    mockDados[JSON.stringify(["salao", "empresa-1"])] = { error: { status: 500 } };
    const tree = montar(<TelaDoSalao />);
    expect(porId(tree, "salao-erro")).toBeTruthy();
    expect(porId(tree, "salao-indisponivel")).toBeUndefined();
  });
});

describe("Tela 2 — a conta da mesa", () => {
  function abrirMesa7() {
    const tree = montar(<TelaDoSalao />);
    act(() => { porId(tree, "salao-mesa-7").props.onPress(); });
    return tree;
  }

  it("rodadas, 10% com Tirar, couvert, total e por pessoa", () => {
    const tree = abrirMesa7();
    expect(texto(porId(tree, "conta-titulo"))).toBe("Mesa 07 · 4 pessoas");
    expect(texto(porId(tree, "conta-rodada-1"))).toContain("Rodada 1 · 20h14");
    expect(texto(porId(tree, "conta-rodada-2"))).toContain("2× Caipirinha");
    expect(texto(porId(tree, "conta-consumo"))).toBe("R$ 198,00");
    expect(texto(porId(tree, "conta-totais"))).toContain("Serviço 10% · opcional, só sobre o consumo");
    expect(texto(porId(tree, "conta-servico-valor"))).toBe("R$ 19,80");
    expect(texto(porId(tree, "conta-totais"))).toContain("Couvert artístico · 4 × R$ 15");
    expect(texto(porId(tree, "conta-couvert-valor"))).toBe("R$ 60,00");
    expect(texto(porId(tree, "conta-total"))).toBe("R$ 277,80");
    expect(texto(porId(tree, "conta-por-pessoa"))).toBe("R$ 69,45");

    act(() => { porId(tree, "conta-servico").props.onPress(); });
    expect(texto(porId(tree, "conta-servico-valor"))).toBe("—");
    expect(texto(porId(tree, "conta-total"))).toBe("R$ 258,00");

    act(() => { porId(tree, "conta-cobrar").props.onPress(); });
    expect(mockPush).toHaveBeenCalledWith("/pdv?comanda=14&taxa=0");
  });

  it("couvert pago: \"Couvert pago\" no lugar, fora do total e do por pessoa, sem Ajustar", () => {
    mockDados[JSON.stringify(["salao-comanda", "empresa-1", 14])] = {
      data: { comanda: { ...COMANDA14, couvert: { unit: 15, pessoas: 4, total: 60, pago: true } } },
    };
    const tree = abrirMesa7();
    expect(texto(porId(tree, "conta-couvert-pago"))).toBe("Couvert pago");
    expect(porId(tree, "conta-couvert")).toBeUndefined();
    expect(porId(tree, "conta-couvert-valor")).toBeUndefined();
    expect(texto(porId(tree, "conta-total"))).toBe("R$ 217,80");
    expect(texto(porId(tree, "conta-por-pessoa"))).toBe("R$ 54,45");
  });

  it("409 COUVERT_JA_COBRADO ao salvar o couvert: a frase do servidor e a conta recarrega", async () => {
    mockSalao.couvert.mockRejectedValue({ status: 409, data: { code: "COUVERT_JA_COBRADO", error: "O couvert desta comanda já foi cobrado na venda 31." } });
    const tree = abrirMesa7();
    act(() => { porId(tree, "conta-couvert").props.onPress(); });
    act(() => { porId(tree, "conta-couvert-motivo").props.onChangeText("Um saiu antes do show"); });
    act(() => { porId(tree, "conta-couvert-salvar").props.onPress(); });
    await esperar();
    expect(mockToast.error).toHaveBeenCalledWith("O couvert desta comanda já foi cobrado na venda 31.");
    expect(mockInvalidate).toHaveBeenCalledWith({ queryKey: ["salao-comanda", "empresa-1", 14] });
    expect(porId(tree, "conta-couvert-painel")).toBeUndefined();
  });

  it("Dividir leva ao Caixa no modo dividir, com o 10%", () => {
    const tree = abrirMesa7();
    act(() => { porId(tree, "conta-dividir").props.onPress(); });
    expect(mockPush).toHaveBeenCalledWith("/pdv?comanda=14&taxa=10&modo=dividir");
  });

  it("duas comandas: abas e Juntar chama a rota juntar para a comanda da aba", async () => {
    mockSalao.juntar.mockResolvedValue({ comanda: { ...COMANDA14, subtotal: 216 } });
    const tree = abrirMesa7();
    expect(porId(tree, "conta-abas")).toBeTruthy();
    expect(texto(porId(tree, "conta-aba-14"))).toBe("Comanda 14");
    act(() => { porId(tree, "conta-juntar").props.onPress(); });
    expect(texto(porId(tree, "conta-juntar-confirma"))).toContain("Juntar a comanda 15 na 14?");
    act(() => { porId(tree, "conta-juntar-ok").props.onPress(); });
    await esperar();
    expect(mockSalao.juntar).toHaveBeenCalledWith("empresa-1", 15, 14);
    expect(mockToast.success).toHaveBeenCalledWith("Comandas juntadas na 14");
  });

  it("juntar recusado por couvert diferente: a tela diz o porquê", async () => {
    mockSalao.juntar.mockRejectedValue({ status: 409, data: { code: "COUVERT_DIFERENTE" } });
    const tree = abrirMesa7();
    act(() => { porId(tree, "conta-juntar").props.onPress(); });
    act(() => { porId(tree, "conta-juntar-ok").props.onPress(); });
    await esperar();
    expect(texto(porId(tree, "conta-erro-msg"))).toBe("As comandas têm couvert de valor diferente. Ajuste o couvert antes de juntar.");
  });

  it("ajustar o couvert que já existia pede o motivo", async () => {
    mockSalao.couvert.mockResolvedValue({ comanda: { ...COMANDA14, couvert: { unit: 15, pessoas: 3, total: 45 } } });
    const tree = abrirMesa7();
    act(() => { porId(tree, "conta-couvert").props.onPress(); });
    expect(porId(tree, "conta-couvert-painel")).toBeTruthy();
    act(() => { porId(tree, "conta-couvert-salvar").props.onPress(); });
    expect(texto(porId(tree, "conta-erro-msg"))).toBe("Diga o motivo do ajuste.");
    expect(mockSalao.couvert).not.toHaveBeenCalled();
    act(() => { porId(tree, "conta-couvert-motivo").props.onChangeText("Um saiu antes do show"); });
    act(() => { porId(tree, "conta-couvert-salvar").props.onPress(); });
    await esperar();
    expect(mockSalao.couvert).toHaveBeenCalledWith("empresa-1", 14, { unit: 15, pessoas: 4, motivo: "Um saiu antes do show" });
  });
});

describe("Comanda de balcão: um total só", () => {
  // 2 chopes (29,80) + couvert (15): 44,80 no cartão, na lista de comandas,
  // na conta e no carrinho. Os 10% só se quem cobra marcar.
  const DO_BALCAO: Comanda = {
    ...COMANDA14, id: "d", number: 22, name: "João", mesa: null, pessoas: 1, subtotal: 29.8, items: [COMANDA14.items[0]],
    couvert: { unit: 15, pessoas: 1, total: 15 },
  };
  const DA_LISTA = { id: "d", number: 22, name: "João", subtotal: 29.8, items_count: 2, opened_at: "2026-12-19T00:00:00Z", couvert_total: 15 };
  function abrir() {
    mockDados[JSON.stringify(["salao", "empresa-1"])] = { data: { ...SALAO, balcao: [DA_LISTA] } };
    mockDados[JSON.stringify(["salao-comanda", "empresa-1", 22])] = { data: { comanda: DO_BALCAO } };
    return montar(<TelaDoSalao />);
  }

  it("cartão, conta e carrinho batem com a lista de comandas", () => {
    const tree = abrir();
    expect(texto(porId(tree, "salao-balcao-22"))).toBe("Nº 22 · João · R$ 44,80");
    expect(totalACobrar(DO_BALCAO)).toBe(44.8);
    act(() => { porId(tree, "salao-balcao-22").props.onPress(); });
    expect(texto(porId(tree, "conta-servico-valor"))).toBe("—");
    expect(texto(porId(tree, "conta-total"))).toBe("R$ 44,80");
    act(() => { porId(tree, "conta-cobrar").props.onPress(); });
    expect(mockPush).toHaveBeenCalledWith("/pdv?comanda=22&taxa=0");
  });

  it("quem cobra pode marcar os 10%", () => {
    const tree = abrir();
    act(() => { porId(tree, "salao-balcao-22").props.onPress(); });
    expect(texto(porId(tree, "conta-servico"))).toBe("Pôr");
    act(() => { porId(tree, "conta-servico").props.onPress(); });
    expect(texto(porId(tree, "conta-total"))).toBe("R$ 47,78");
    act(() => { porId(tree, "conta-cobrar").props.onPress(); });
    expect(mockPush).toHaveBeenCalledWith("/pdv?comanda=22&taxa=10");
  });
});

describe("Abrir mesa", () => {
  it("mesa livre vai para a rodada com mesa, pessoas e o primeiro número livre", () => {
    const tree = montar(<TelaDoSalao />);
    act(() => { porId(tree, "salao-mesa-2").props.onPress(); });
    expect(porId(tree, "modal-abrir-mesa")).toBeTruthy();
    expect(porId(tree, "abrir-mesa-numero").props.value).toBe("1");
    expect(texto(porId(tree, "abrir-mesa-pessoas"))).toBe("2");
    act(() => { porId(tree, "abrir-mesa-seguir").props.onPress(); });
    expect(mockPush).toHaveBeenCalledWith("/salao/rodada?numero=1&mesa=m2&m=2&pessoas=2");
  });

  it("comanda no balcão: sem mesa nem pessoas, com o nome", () => {
    const tree = montar(<TelaDoSalao />);
    act(() => { porId(tree, "salao-balcao").props.onPress(); });
    act(() => { porId(tree, "abrir-mesa-nome").props.onChangeText("Ana"); });
    act(() => { porId(tree, "abrir-mesa-seguir").props.onPress(); });
    expect(mockPush).toHaveBeenCalledWith("/salao/rodada?numero=1&nome=Ana");
  });
});

describe("Tela 4 — a rodada do garçom", () => {
  const LONG = "11111111-1111-4111-8111-111111111111";
  const AGUA = "22222222-2222-4222-8222-222222222222";

  it("monta a rodada, confere o número e envia com mesa, pessoas e a chave", async () => {
    mockProdutos = [
      { id: LONG, name: "Long neck", price: 12 },
      { id: AGUA, name: "Água", price: 5 },
      { id: "33333333-3333-4333-8333-333333333333", name: "Camiseta", price: 50, has_variants: true },
    ];
    mockComandaGet.mockRejectedValue({ status: 404, data: { code: "COMANDA_NOT_FOUND" } });
    mockSalao.lancarRodada
      .mockRejectedValueOnce({ isNetworkError: true })
      .mockResolvedValueOnce({ comanda: { ...COMANDA14, number: 1 }, opened: true, added: 2 });
    const tree = montar(<NovaRodada params={{ numero: "1", mesa: "m2", m: "2", pessoas: "4" }} />);

    expect(texto(porId(tree, "rodada-topo"))).toBe("Mesa 02 · 4 pessoas");
    // produto com variação fica de fora
    expect(porId(tree, "rodada-produto-33333333-3333-4333-8333-333333333333")).toBeUndefined();
    for (let i = 0; i < 4; i++) act(() => { porId(tree, "rodada-produto-" + LONG).props.onPress(); });
    act(() => { porId(tree, "rodada-produto-" + AGUA).props.onPress(); });
    expect(texto(porId(tree, "rodada-resumo"))).toBe("5 itens · R$ 53,00");

    // 1ª tentativa: confere o número e cai na rede
    await act(async () => { await porId(tree, "rodada-enviar").props.onPress(); });
    expect(mockComandaGet).toHaveBeenCalledTimes(1);
    expect(mockSalao.lancarRodada).toHaveBeenCalledTimes(1);
    const [emp, num, itens, extras, chave] = mockSalao.lancarRodada.mock.calls[0];
    expect([emp, num]).toEqual(["empresa-1", 1]);
    expect(itens).toEqual([
      { product_id: LONG, variant_id: null, name: "Long neck", unit: null, quantity: 4, unit_price: 12 },
      { product_id: AGUA, variant_id: null, name: "Água", unit: null, quantity: 1, unit_price: 5 },
    ]);
    // a rodada nova pede para ABRIR: se o número já abriu, o servidor recusa (409)
    expect(extras).toEqual({ mesa_id: "m2", pessoas: 4, name: null, abrir: true });
    expect(typeof chave).toBe("string");

    // 2ª tentativa do MESMO envio: a mesma chave, sem conferir de novo
    await act(async () => { await porId(tree, "rodada-enviar").props.onPress(); });
    expect(mockComandaGet).toHaveBeenCalledTimes(1);
    expect(mockSalao.lancarRodada.mock.calls[1][4]).toBe(chave);
    expect(mockToast.success).toHaveBeenCalledWith("Rodada enviada · Mesa 02");
    expect(mockReplace).toHaveBeenCalledWith("/salao");
  });

  it("no celular o rodapé com total e botão fica preso ao pé da tela (qa-ad-03)", () => {
    const pe = (largura: number) => {
      mockLargura = largura;
      let tree!: renderer.ReactTestRenderer;
      act(() => { tree = renderer.create(<NovaRodada params={{ numero: "1", mesa: "m2", m: "2", pessoas: "4" }} />); });
      arvores.push(tree);
      const rodape = porId(tree, "rodada-pe");
      expect(rodape.findAll((n: any) => n.props.testID === "rodada-enviar").length).toBeGreaterThan(0);
      expect(rodape.findAll((n: any) => n.props.testID === "rodada-resumo").length).toBeGreaterThan(0);
      return Object.assign({}, ...[rodape.props.style].flat(2).filter(Boolean));
    };
    expect(pe(390)).toEqual(expect.objectContaining({ position: "sticky", bottom: 0 }));
    expect(pe(1280).position).toBeUndefined();
  });

  it("número já aberto: não lança (a rodada cairia na comanda de outra pessoa)", async () => {
    mockProdutos = [{ id: LONG, name: "Long neck", price: 12 }];
    mockComandaGet.mockResolvedValue({ comanda: { ...COMANDA14, number: 1 } });
    const tree = montar(<NovaRodada params={{ numero: "1", mesa: "m2", m: "2", pessoas: "2" }} />);
    act(() => { porId(tree, "rodada-produto-" + LONG).props.onPress(); });
    await act(async () => { await porId(tree, "rodada-enviar").props.onPress(); });
    expect(mockSalao.lancarRodada).not.toHaveBeenCalled();
    expect(mockToast.error).toHaveBeenCalledWith("A comanda 1 já está aberta. Volte e escolha outro número.");
  });

  it("comanda aberta: a rodada vai com o id da comanda, sem mesa nem pessoas, e não confere o número", async () => {
    mockProdutos = [{ id: LONG, name: "Long neck", price: 12 }];
    mockSalao.lancarRodada.mockResolvedValue({ comanda: COMANDA14, opened: false, added: 1 });
    const tree = montar(<NovaRodada params={{ comanda: "14" }} />);
    expect(texto(porId(tree, "rodada-topo"))).toBe("Mesa 07 · 4 pessoas");
    act(() => { porId(tree, "rodada-produto-" + LONG).props.onPress(); });
    await act(async () => { await porId(tree, "rodada-enviar").props.onPress(); });
    expect(mockComandaGet).not.toHaveBeenCalled();
    expect(mockSalao.lancarRodada.mock.calls[0].slice(0, 4)).toEqual([
      "empresa-1", 14, [{ product_id: LONG, variant_id: null, name: "Long neck", unit: null, quantity: 1, unit_price: 12 }], { comanda_id: "c7" },
    ]);
  });

  it("comanda aberta ainda carregando: não envia sem o id dela", async () => {
    mockProdutos = [{ id: LONG, name: "Long neck", price: 12 }];
    delete mockDados[JSON.stringify(["salao-comanda", "empresa-1", 14])];
    const tree = montar(<NovaRodada params={{ comanda: "14" }} />);
    act(() => { porId(tree, "rodada-produto-" + LONG).props.onPress(); });
    expect(porId(tree, "rodada-enviar").props.disabled).toBe(true);
    await act(async () => { await porId(tree, "rodada-enviar").props.onPress(); });
    expect(mockSalao.lancarRodada).not.toHaveBeenCalled();
  });

  it("409 COMANDA_MUDOU: avisa e não reenvia", async () => {
    mockProdutos = [{ id: LONG, name: "Long neck", price: 12 }];
    mockSalao.lancarRodada.mockRejectedValue({ status: 409, data: { code: "COMANDA_MUDOU" } });
    const tree = montar(<NovaRodada params={{ comanda: "14" }} />);
    act(() => { porId(tree, "rodada-produto-" + LONG).props.onPress(); });
    await act(async () => { await porId(tree, "rodada-enviar").props.onPress(); });
    expect(mockToast.error).toHaveBeenCalledWith("A comanda 14 fechou ou mudou. Volte ao salão e confira.");
    expect(porId(tree, "rodada-enviar").props.disabled).toBe(true);
    await act(async () => { await porId(tree, "rodada-enviar").props.onPress(); });
    expect(mockSalao.lancarRodada).toHaveBeenCalledTimes(1);
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("409 COMANDA_JA_ABERTA do servidor: o mesmo aviso da conferência; o próximo envio é novo", async () => {
    mockProdutos = [{ id: LONG, name: "Long neck", price: 12 }];
    mockComandaGet.mockRejectedValue({ status: 404, data: { code: "COMANDA_NOT_FOUND" } });
    mockSalao.lancarRodada.mockRejectedValue({ status: 409, data: { code: "COMANDA_JA_ABERTA" } });
    const tree = montar(<NovaRodada params={{ numero: "1", mesa: "m2", m: "2", pessoas: "2" }} />);
    act(() => { porId(tree, "rodada-produto-" + LONG).props.onPress(); });
    await act(async () => { await porId(tree, "rodada-enviar").props.onPress(); });
    expect(mockToast.error).toHaveBeenCalledWith("A comanda 1 já está aberta. Volte e escolha outro número.");
    const chave1 = mockSalao.lancarRodada.mock.calls[0][4];
    await act(async () => { await porId(tree, "rodada-enviar").props.onPress(); });
    // confere de novo e vai com outra chave
    expect(mockComandaGet).toHaveBeenCalledTimes(2);
    expect(mockSalao.lancarRodada.mock.calls[1][4]).not.toBe(chave1);
  });

  it("produto em De/Por entra pelo Por, como no Caixa", async () => {
    mockProdutos = [{ id: LONG, name: "Long neck", price: 12, emPromocao: true, precoEfetivo: 9.9 }];
    mockSalao.lancarRodada.mockResolvedValue({ comanda: COMANDA14, opened: false, added: 1 });
    const tree = montar(<NovaRodada params={{ comanda: "14" }} />);
    act(() => { porId(tree, "rodada-produto-" + LONG).props.onPress(); });
    act(() => { porId(tree, "rodada-produto-" + LONG).props.onPress(); });
    expect(texto(porId(tree, "rodada-resumo"))).toBe("2 itens · R$ 19,80");
    await act(async () => { await porId(tree, "rodada-enviar").props.onPress(); });
    expect(mockSalao.lancarRodada.mock.calls[0][2][0].unit_price).toBe(9.9);
  });
});

// ── Fase 2 (Bar e cozinha, 17/12/2026): os estados de preparo no Salão ──
describe("Fase 2 — o preparo no Salão", () => {
  const LONG = "11111111-1111-4111-8111-111111111111";
  const AGUA = "22222222-2222-4222-8222-222222222222";

  it("Pedidos saindo e o selo da mesa (pronto para levar, atrasado)", () => {
    mockDados[JSON.stringify(["salao", "empresa-1"])] = {
      data: {
        ...SALAO,
        pedidos_saindo: 5,
        mesas: [
          { ...SALAO.mesas[0], pronto_para_levar: true, atrasado: null },
          SALAO.mesas[1],
          { ...SALAO.mesas[2], pronto_para_levar: false, atrasado: "cozinha" },
        ],
      },
    };
    const tree = montar(<TelaDoSalao />);
    expect(texto(porId(tree, "salao-kpi-saindo"))).toBe("Pedidos saindo5");
    expect(texto(porId(tree, "salao-mesa-estado-1"))).toBe("Pronto para levar");
    // qa-ad-10: o selo não esconde mais pessoas e tempo.
    expect(texto(porId(tree, "salao-mesa-linha-1"))).toBe("4 pessoas · 48 min");
    expect(texto(porId(tree, "salao-mesa-total-1"))).toBe("R$ 180,40");
    expect(texto(porId(tree, "salao-mesa-estado-7"))).toBe("Atrasado na cozinha");
    // mesa livre nunca ganha selo
    expect(porId(tree, "salao-mesa-estado-2")).toBeUndefined();
    expect(texto(porId(tree, "salao-mesa-linha-2"))).toBe("Livre · 2 lugares");
  });

  it("a conta mostra Preparando / Entregue por rodada e a observação do item", () => {
    mockDados[JSON.stringify(["salao-comanda", "empresa-1", 14])] = {
      data: {
        comanda: {
          ...COMANDA14,
          items: [
            { ...COMANDA14.items[0], preparo: null },
            { ...COMANDA14.items[1], preparo: { setor: "cozinha", status: "entregue" } },
            { ...COMANDA14.items[2], obs: "1 sem açúcar", preparo: { setor: "bar", status: "novo" } },
            { ...COMANDA14.items[3], preparo: { setor: "cozinha", status: "pronto" } },
          ],
        },
      },
    };
    const tree = montar(<TelaDoSalao />);
    act(() => { porId(tree, "salao-mesa-7").props.onPress(); });
    expect(texto(porId(tree, "conta-rodada-estado-1"))).toBe("Entregue");
    expect(texto(porId(tree, "conta-rodada-estado-2"))).toBe("Preparando");
    expect(texto(porId(tree, "conta-item-obs-i3"))).toBe("1 sem açúcar");
  });

  describe("ações do item da conta (qa-ad-05)", () => {
    const abrirConta = () => {
      mockDados[JSON.stringify(["salao-comanda", "empresa-1", 14])] = {
        data: {
          comanda: {
            ...COMANDA14,
            items: [
              { ...COMANDA14.items[0], preparo: null },
              { ...COMANDA14.items[1], preparo: { setor: "cozinha", status: "entregue", entregue_em: "2026-12-19T00:22:00Z" } },
              { ...COMANDA14.items[2], obs: "1 sem açúcar", preparo: { setor: "bar", status: "novo", entregue_em: null } },
            ],
            cancelled_items: [
              { ...COMANDA14.items[3], preparo: null, cancel_reason: "Lançado por engano", cancelled_by_name: "Ana" },
              { ...COMANDA14.items[0], id: "x9", name: "Chope", rodada: 3, created_at: "2026-12-19T00:10:00Z", cancel_reason: "Cliente desistiu", cancelled_by_name: null },
            ],
          },
        },
      };
      const tree = montar(<TelaDoSalao />);
      act(() => { porId(tree, "salao-mesa-7").props.onPress(); });
      return tree;
    };
    const tocar = (tree: any, id: string) => act(() => { porId(tree, id).props.onPress(); });

    it("cada item de bar e cozinha mostra o seu estado; o toque abre um por vez", () => {
      const tree = abrirConta();
      expect(texto(porId(tree, "conta-item-preparo-i2"))).toMatch(/^Entregue às \d{2}h\d{2}$/);
      expect(texto(porId(tree, "conta-item-preparo-i3"))).toBe("Preparando");
      expect(texto(porId(tree, "conta-item-i3"))).toContain("Preparando · 1 sem açúcar");
      expect(porId(tree, "conta-item-preparo-i1")).toBeUndefined();
      expect(porId(tree, "conta-item-i3").props.accessibilityLabel).toBe("Ações de 2× Caipirinha");

      tocar(tree, "conta-item-i3");
      expect(texto(porId(tree, "conta-item-acoes-i3"))).toBe("Marcar como entregueCancelar item");
      tocar(tree, "conta-item-i2");
      expect(porId(tree, "conta-item-acoes-i3")).toBeUndefined();
      expect(texto(porId(tree, "conta-item-acoes-i2"))).toBe("Desfazer entregueCancelar item");
      // Item sem preparo: só cancelar. Tocar de novo fecha.
      tocar(tree, "conta-item-i1");
      expect(texto(porId(tree, "conta-item-acoes-i1"))).toBe("Cancelar item");
      tocar(tree, "conta-item-i1");
      expect(porId(tree, "conta-item-acoes-i1")).toBeUndefined();
    });

    it("marca e desfaz a entrega só daquele item, e a tela Bar e cozinha é lida de novo", async () => {
      mockEntregueItem.mockResolvedValue({}); mockDesfazerItem.mockResolvedValue({});
      const tree = abrirConta();
      tocar(tree, "conta-item-i3"); tocar(tree, "conta-item-entregue");
      await esperar();
      expect(mockEntregueItem).toHaveBeenCalledWith("empresa-1", { comanda_id: "c7", rodada: 2, setor: "bar", item_id: "i3" });
      expect(mockToast.success).toHaveBeenCalledWith("Item entregue.");
      expect(mockInvalidate).toHaveBeenCalledWith({ queryKey: ["preparo", "empresa-1"] });
      tocar(tree, "conta-item-i2"); tocar(tree, "conta-item-desfazer");
      await esperar();
      expect(mockDesfazerItem).toHaveBeenCalledWith("empresa-1", { comanda_id: "c7", rodada: 1, setor: "cozinha", item_id: "i2" });
      expect(mockToast.success).toHaveBeenLastCalledWith("Entrega desfeita.");
    });

    it("cancelar pede o motivo e usa a comanda que o servidor devolve", async () => {
      const nova = { ...COMANDA14, items: COMANDA14.items.slice(0, 2) };
      mockRemoveItem.mockResolvedValue({ comanda: nova });
      const tree = abrirConta();
      tocar(tree, "conta-item-i3"); tocar(tree, "conta-item-cancelar");
      const caixa = () => porId(tree, "conta-motivo").props;
      expect(porId(tree, "conta-item-acoes-i3")).toBeUndefined();
      expect(caixa()).toMatchObject({ titulo: "Por que cancelar este item?", acao: "Cancelar item", voltar: "Voltar" });
      act(() => { caixa().onConfirmar(); });
      expect(mockRemoveItem).not.toHaveBeenCalled(); // sem motivo não cancela
      act(() => { caixa().onVoltar(); });
      expect(porId(tree, "conta-item-acoes-i3")).toBeTruthy();
      tocar(tree, "conta-item-cancelar");
      act(() => { caixa().onMotivo("Cliente desistiu"); });
      act(() => { caixa().onConfirmar(); });
      await esperar();
      expect(mockRemoveItem).toHaveBeenCalledWith("empresa-1", 14, "i3", "Cliente desistiu");
      expect(mockSetQueryData).toHaveBeenCalledWith(["salao-comanda", "empresa-1", 14], { comanda: nova });
      expect(mockToast.success).toHaveBeenCalledWith("Item cancelado.");
    });

    it("o cancelado fica riscado na rodada dele, sem ações e fora do selo", () => {
      const tree = abrirConta();
      expect(texto(porId(tree, "conta-cancelado-i4"))).toBe("1× Tábua de friosCancelado: Lançado por engano · AnaR$ 58,00");
      expect(porId(tree, "conta-cancelado-i4").props.onPress).toBeUndefined();
      expect(texto(porId(tree, "conta-cancelado-x9"))).toContain("Cancelado: Cliente desistiu");
      expect(porId(tree, "conta-rodada-estado-3")).toBeUndefined();
    });
  });

  it("backend sem a fase 2: sem selos nem Pedidos saindo", () => {
    const tree = montar(<TelaDoSalao />);
    act(() => { porId(tree, "salao-mesa-7").props.onPress(); });
    expect(porId(tree, "salao-kpi-saindo")).toBeUndefined();
    expect(porId(tree, "salao-mesa-estado-1")).toBeUndefined();
    expect(porId(tree, "conta-rodada-estado-1")).toBeUndefined();
    expect(porId(tree, "conta-rodada-estado-2")).toBeUndefined();
  });

  it("o garçom escreve a observação do item, que vai como obs (e some ao tirar o item)", async () => {
    mockProdutos = [{ id: LONG, name: "Caipirinha", price: 22 }, { id: AGUA, name: "Água", price: 5 }];
    mockSalao.lancarRodada.mockResolvedValue({ comanda: COMANDA14, opened: false, added: 2 });
    const tree = montar(<NovaRodada params={{ comanda: "14" }} />);
    expect(porId(tree, "rodada-obs-" + LONG)).toBeUndefined();
    act(() => { porId(tree, "rodada-produto-" + LONG).props.onPress(); });
    act(() => { porId(tree, "rodada-produto-" + LONG).props.onPress(); });
    act(() => { porId(tree, "rodada-produto-" + AGUA).props.onPress(); });
    // qa-ad-06: a observação mora na folha "Esta rodada", não no cartão.
    expect(porId(tree, "rodada-obs-" + LONG)).toBeUndefined();
    act(() => { porId(tree, "rodada-ver").props.onPress(); });
    act(() => { porId(tree, "folha-por-obs-" + LONG).props.onPress(); });
    const campo = porId(tree, "rodada-obs-" + LONG);
    expect(campo.props.maxLength).toBe(80);
    act(() => { campo.props.onChangeText("  1  sem açúcar "); });
    act(() => { porId(tree, "folha-por-obs-" + AGUA).props.onPress(); });
    act(() => { porId(tree, "rodada-obs-" + AGUA).props.onChangeText("gelada"); });
    // Tirar a água apaga a observação dela.
    act(() => { porId(tree, "folha-menos-" + AGUA).props.onPress(); });
    act(() => { porId(tree, "rodada-produto-" + AGUA).props.onPress(); });
    expect(texto(porId(tree, "folha-item-" + AGUA))).toBe("Água1Pôr observação");
    await act(async () => { await porId(tree, "folha-enviar").props.onPress(); });
    expect(mockSalao.lancarRodada.mock.calls[0][2]).toEqual([
      { product_id: LONG, variant_id: null, name: "Caipirinha", unit: null, quantity: 2, unit_price: 22, obs: "1 sem açúcar" },
      { product_id: AGUA, variant_id: null, name: "Água", unit: null, quantity: 1, unit_price: 5 },
    ]);
  });
});

describe("Nova rodada: categorias, ordem fixa e a folha (qa-ad-06)", () => {
  const ordemNaTela = (tree: any) =>
    tree.root.findAll((n: any) => typeof n.type === "string" && /^rodada-(produto|grupo)-/.test(n.props.testID || ""))
      .map((n: any) => n.props.testID.replace(/^rodada-(produto|grupo)-/, ""));
  const tocar = (tree: any, id: string) => act(() => { porId(tree, id).props.onPress(); });
  beforeEach(() => {
    mockCategorias = ["Chopp", "Drinks", "Vazia", "Porções"];
    mockProdutos = [
      { id: "batata", name: "Batata", price: 30, category: "Porções" },
      { id: "gelo", name: "Gelo", price: 5, category: "Produtos" }, // sem categoria
      { id: "pilsen", name: "Chopp Pilsen", price: 9, category: "Chopp" },
      { id: "caipi", name: "Caipirinha", price: 19, category: "Drinks" },
      { id: "ipa", name: "Chopp IPA", price: 14, category: "Chopp" },
    ];
  });

  it("Tudo agrupa na ordem do cadastro; tocar não muda ninguém de lugar", () => {
    const tree = montar(<NovaRodada params={{ comanda: "14" }} />);
    expect(texto(porId(tree, "rodada-categorias"))).toBe("TudoChoppDrinksPorçõesOutros");
    const fixa = ["Chopp", "ipa", "pilsen", "Drinks", "caipi", "Porções", "batata", "Outros", "gelo"];
    expect(ordemNaTela(tree)).toEqual(fixa);
    expect(texto(porId(tree, "rodada-resumo"))).toBe("Nenhum item ainda");
    expect(porId(tree, "rodada-ver")).toBeUndefined();
    expect(porId(tree, "rodada-enviar").props.disabled).toBe(true);
    tocar(tree, "rodada-produto-batata"); tocar(tree, "rodada-produto-batata");
    expect(ordemNaTela(tree)).toEqual(fixa);
    expect(texto(porId(tree, "rodada-produto-batata"))).toBe("BatataR$ 30,00");
    expect(texto(porId(tree, "rodada-qtd-batata"))).toBe("2");
    expect(texto(porId(tree, "rodada-enviar"))).toBe("Enviar pedido");
  });

  it("a categoria filtra; digitar volta para Tudo e busca no cardápio inteiro", () => {
    const tree = montar(<NovaRodada params={{ comanda: "14" }} />);
    tocar(tree, "rodada-cat-Drinks");
    expect(ordemNaTela(tree)).toEqual(["caipi"]);
    expect(porId(tree, "rodada-cat-Drinks").props.accessibilityState.selected).toBe(true);
    act(() => { porId(tree, "rodada-busca").props.onChangeText("batata"); });
    expect(porId(tree, "rodada-cat-tudo").props.accessibilityState.selected).toBe(true);
    expect(ordemNaTela(tree)).toEqual(["Porções", "batata"]);
    tocar(tree, "rodada-cat-Chopp");
    expect(porId(tree, "rodada-busca").props.value).toBe("");
    expect(ordemNaTela(tree)).toEqual(["ipa", "pilsen"]);
  });

  it("a folha soma e tira; tirar o último fecha", () => {
    const tree = montar(<NovaRodada params={{ comanda: "14" }} />);
    tocar(tree, "rodada-produto-caipi");
    tocar(tree, "rodada-ver");
    tocar(tree, "folha-mais-caipi");
    expect(texto(porId(tree, "folha-qtd-caipi"))).toBe("2");
    expect(texto(porId(tree, "folha-resumo"))).toBe("2 itens · R$ 38,00");
    tocar(tree, "folha-menos-caipi"); tocar(tree, "folha-menos-caipi");
    expect(porId(tree, "folha-da-rodada")).toBeUndefined();
    tocar(tree, "rodada-produto-caipi");
    expect(porId(tree, "folha-da-rodada")).toBeUndefined();
  });

  it("catálogo grande: nenhum produto fica de fora", () => {
    mockProdutos = Array.from({ length: 150 }, (_, i) => ({ id: "p" + i, name: "Produto " + i, price: 1, category: "Chopp" }));
    const tree = montar(<NovaRodada params={{ comanda: "14" }} />);
    expect(ordemNaTela(tree).filter((x: string) => x[0] === "p")).toHaveLength(150);
  });
});

describe("Fase 3 — Ao vivo e o couvert da noite", () => {
  const chave = JSON.stringify(["salao", "empresa-1"]);

  it("selo Ao vivo com a atração, a hora e o couvert por pessoa", () => {
    mockDados[chave] = { data: { ...SALAO, noite_agora: { id: "n1", atracao: "Trio Marambaia", hora: "21:00:00", couvert: "15.00" } } };
    const tree = montar(<TelaDoSalao />);
    expect(texto(porId(tree, "salao-ao-vivo"))).toBe("Ao vivo: Trio Marambaia21h · couvert R$ 15 por pessoa");
    // O resto da tela continua igual.
    expect(texto(porId(tree, "salao-kpi-ocupadas"))).toBe("Mesas ocupadas2 de 3");
  });

  it("noite sem couvert: \"sem couvert\"", () => {
    mockDados[chave] = { data: { ...SALAO, noite_agora: { id: "n3", atracao: "Roda de samba", hora: "19:30", couvert: 0 } } };
    const tree = montar(<TelaDoSalao />);
    expect(texto(porId(tree, "salao-ao-vivo"))).toBe("Ao vivo: Roda de samba19h30 · sem couvert");
  });

  it("sem noite_agora (ausente ou null): sem selo", () => {
    mockDados[chave] = { data: { ...SALAO, noite_agora: null } };
    let tree = montar(<TelaDoSalao />);
    expect(porId(tree, "salao-ao-vivo")).toBeUndefined();
    expect(texto(tree.toJSON())).not.toContain("Ao vivo");
    mockDados[chave] = { data: SALAO };
    tree = montar(<TelaDoSalao />);
    expect(porId(tree, "salao-ao-vivo")).toBeUndefined();
  });

  it("comanda aberta na noite: o couvert do backend entra na conta e vai ao Caixa como \"Couvert artístico\"", () => {
    // O backend abre a comanda com noite_id, couvert_unit = couvert da noite e
    // couvert_pessoas = pessoas; o app recebe o mesmo `couvert` de sempre.
    const daNoite: any = { ...COMANDA14, noite_id: "n1", couvert: { unit: 15, pessoas: 4, total: 60, motivo: null } };
    mockDados[JSON.stringify(["salao-comanda", "empresa-1", 14])] = { data: { comanda: daNoite } };
    const tree = montar(<TelaDoSalao />);
    act(() => { porId(tree, "salao-mesa-7").props.onPress(); });
    expect(texto(porId(tree, "conta-totais"))).toContain("Couvert artístico · 4 × R$ 15");
    expect(texto(porId(tree, "conta-couvert-valor"))).toBe("R$ 60,00");
    expect(texto(porId(tree, "conta-total"))).toBe("R$ 277,80");
    // No Caixa: linha sem produto que começa com "Couvert artístico" — é o
    // prefixo que o resultado da noite soma como couvert cobrado.
    const linha = linhasParaOCarrinho(daNoite).find((l) => l.name.startsWith("Couvert artístico"));
    expect(linha).toEqual(expect.objectContaining({ name: "Couvert artístico (4 × R$ 15,00)", price: 60, qty: 1 }));
  });
});

describe("Mudar mesa ou pessoas: o PATCH leva só o que mudou", () => {
  // Comanda juntada sem pessoas (null): o painel abre mostrando 1.
  function abrirPainel(pessoas: number | null) {
    mockDados[JSON.stringify(["salao-comanda", "empresa-1", 14])] = { data: { comanda: { ...COMANDA14, pessoas } } };
    mockSalao.mudarComanda.mockResolvedValue({ comanda: { ...COMANDA14, pessoas } });
    const tree = montar(<TelaDoSalao />);
    act(() => { porId(tree, "salao-mesa-7").props.onPress(); });
    act(() => { porId(tree, "conta-mudar").props.onPress(); });
    return tree;
  }
  function passo(tree: renderer.ReactTestRenderer, rotulo: string) {
    const b = tree.root.findAll((n) => n.props.accessibilityLabel === rotulo && typeof n.props.onPress === "function")[0];
    act(() => { b.props.onPress(); });
  }
  async function salvar(tree: renderer.ReactTestRenderer) {
    await act(async () => { porId(tree, "conta-mudar-salvar").props.onPress(); });
    await esperar();
  }

  it("só trocou a mesa: vai só mesa_id (sem pessoas, mesmo com a comanda sem pessoas)", async () => {
    const tree = abrirPainel(null);
    act(() => { porId(tree, "conta-mudar-mesa-2").props.onPress(); });
    await salvar(tree);
    expect(mockSalao.mudarComanda).toHaveBeenCalledTimes(1);
    expect(mockSalao.mudarComanda).toHaveBeenCalledWith("empresa-1", 14, { mesa_id: "m2" });
  });

  it("só mudou as pessoas: vai só pessoas", async () => {
    const tree = abrirPainel(4);
    passo(tree, "Mais uma pessoa");
    await salvar(tree);
    expect(mockSalao.mudarComanda).toHaveBeenCalledWith("empresa-1", 14, { pessoas: 5 });
  });

  it("mudou os dois: vão mesa_id e pessoas", async () => {
    const tree = abrirPainel(null);
    act(() => { porId(tree, "conta-mudar-mesa-2").props.onPress(); });
    passo(tree, "Mais uma pessoa");
    await salvar(tree);
    expect(mockSalao.mudarComanda).toHaveBeenCalledWith("empresa-1", 14, { mesa_id: "m2", pessoas: 2 });
  });

  it("não mudou nada: não chama o PATCH", async () => {
    const tree = abrirPainel(null);
    await salvar(tree);
    expect(mockSalao.mudarComanda).not.toHaveBeenCalled();
  });
});
