// ============================================================
// ap-36 (22/12/2026) — Estoque sem internet no app para PC.
//
// Trava:
//   1. entrada com a lista do PC: vai direto para a fila (sem tentar o
//      servidor), com o aviso "fica guardada neste computador";
//   2. entrada online que caiu por conexão: vai pela fila; erro 400: o de sempre;
//   3. sem `semInternet` (navegador, celular): nunca tenta a fila;
//   4. quem não vê custo: o custo não vai; fornecedor novo offline não vai;
//   5. conferir: só as linhas contadas com diferença, com o saldo que a tela mostrou;
//   6. linha do Estoque: "Conferir" só quando a tela passa onConferir.
// ============================================================
const mockDarEntrada = jest.fn();
jest.mock("@/services/api", () => ({ request: jest.fn(), companiesApi: { variants: jest.fn() } }));
jest.mock("@/services/suppliersApi", () => ({
  suppliersApi: { list: jest.fn(), create: jest.fn() },
  fornecedoresDoProdutoApi: { list: jest.fn(), darEntrada: (...a: any[]) => mockDarEntrada(...a) },
}));
jest.mock("@/stores/auth", () => ({ useAuthStore: () => ({ company: { id: "c1" }, user: { id: "u1" } }) }));
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: jest.fn() } }));
let mockVariantes: any = undefined;
jest.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({ invalidateQueries: jest.fn() }),
  useQuery: jest.fn(({ queryKey }: any) => {
    if (queryKey[0] === "suppliers") return { data: { suppliers: [{ id: "s1", name: "Distribuidora Alfa" }] } };
    if (queryKey[0] === "estoque-consulta-variantes") return { data: mockVariantes, isLoading: false };
    return { data: undefined, isLoading: false };
  }),
}));
jest.mock("react-native", () => {
  const RN = jest.requireActual("react-native");
  return { ...RN, Modal: ({ visible, children }: any) => (visible ? children : null) };
});
jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("@/components/ProductImageUpload", () => ({ ProductImageUpload: "ProductImageUpload" }));
const mockEntradaPelaFila = jest.fn();
const mockConferenciaPelaFila = jest.fn();
jest.mock("@/lib/offline/estoquePelaFila", () => ({
  entradaPelaFila: (...a: any[]) => mockEntradaPelaFila(...a),
  conferenciaPelaFila: (...a: any[]) => mockConferenciaPelaFila(...a),
}));

import React from "react";
import { Text } from "react-native";
import renderer, { act } from "react-test-renderer";
import { EntradaMercadoriaModal } from "@/components/screens/estoque/EntradaMercadoriaModal";
import { ConferirOfflineModal } from "@/components/screens/estoque/ConferirOfflineModal";
import { ProductRow } from "@/components/screens/estoque/ProductRow";
import { toast } from "@/components/Toast";

const PRODUTO = { id: "p1", name: "Meia", stock: 5, cost: null, price: 10, unit: "un", has_variants: false };
const MEMBRO = { role: "vendedor", permissions: { estoque: true } };
const SEM_REDE = { status: 0, isNetworkError: true, message: "Sem conexão." };

function textos(tree: renderer.ReactTestRenderer): string {
  return tree.root.findAllByType(Text as any)
    .map((t) => [].concat(t.props.children).flat(Infinity as any).filter((c: any) => typeof c === "string" || typeof c === "number").join(""))
    .join(" | ");
}
const porTestID = (tree: renderer.ReactTestRenderer, id: string) => tree.root.find((n: any) => n.props && n.props.testID === id);
const temTestID = (tree: renderer.ReactTestRenderer, id: string) => tree.root.findAll((n: any) => n.props && n.props.testID === id).length > 0;
function montar(el: React.ReactElement) {
  let tree!: renderer.ReactTestRenderer;
  act(() => { tree = renderer.create(el); });
  return tree;
}
const guardou = [{ opId: "op1", deviceSeq: 1, productId: "p1", variantId: null, delta: 3 }];

beforeEach(() => {
  jest.clearAllMocks();
  mockVariantes = undefined;
  mockEntradaPelaFila.mockResolvedValue(guardou);
  mockConferenciaPelaFila.mockResolvedValue(guardou);
});

describe("entrada sem internet", () => {
  test("lista do PC: direto para a fila, sem servidor, com o aviso", async () => {
    const aoGuardar = jest.fn();
    const fechar = jest.fn();
    const tree = montar(<EntradaMercadoriaModal visible produto={PRODUTO} semCusto={false} onClose={fechar}
      semInternet={{ listaDoPc: true, podeGravar: true, permissoes: { role: "owner", is_owner: true, permissions: null }, aoGuardar }} />);
    expect(textos(tree)).toMatch(/fica guardada neste computador/);
    expect(temTestID(tree, "entrada-cadastrar-fornecedor")).toBe(false);
    act(() => { porTestID(tree, "entrada-quantidade").props.onChangeText("3"); });
    act(() => { porTestID(tree, "entrada-custo").props.onChangeText("850"); });
    await act(async () => { await porTestID(tree, "entrada-confirmar").props.onPress(); });
    expect(mockDarEntrada).not.toHaveBeenCalled();
    expect(mockEntradaPelaFila).toHaveBeenCalledTimes(1);
    expect(mockEntradaPelaFila.mock.calls[0][0]).toMatchObject({
      companyId: "c1", userId: "u1", veCusto: true, custoUnit: 8.5, atualizarCusto: true,
      linhas: [{ produtoId: "p1", varianteId: null, quantidade: 3 }],
    });
    expect(toast.success).toHaveBeenCalledWith(expect.stringMatching(/guardada neste computador\. Sobe quando a internet voltar/));
    expect(aoGuardar).toHaveBeenCalled();
    expect(fechar).toHaveBeenCalled();
  });

  test("online que caiu por conexão vai pela fila; erro do servidor (400) não", async () => {
    mockDarEntrada.mockRejectedValueOnce(SEM_REDE);
    const tree = montar(<EntradaMercadoriaModal visible produto={PRODUTO} semCusto={false} onClose={() => {}}
      semInternet={{ listaDoPc: false, podeGravar: true, permissoes: MEMBRO }} />);
    expect(textos(tree)).not.toMatch(/fica guardada neste computador/);
    act(() => { porTestID(tree, "entrada-quantidade").props.onChangeText("2"); });
    await act(async () => { await porTestID(tree, "entrada-confirmar").props.onPress(); });
    expect(mockDarEntrada).toHaveBeenCalledTimes(1);
    expect(mockEntradaPelaFila).toHaveBeenCalledTimes(1);

    mockDarEntrada.mockRejectedValueOnce({ status: 400, message: "Quantidade inválida." });
    await act(async () => { await porTestID(tree, "entrada-confirmar").props.onPress(); });
    expect(mockEntradaPelaFila).toHaveBeenCalledTimes(1);
    expect(toast.error).toHaveBeenCalledWith("Quantidade inválida.");
  });

  // ap-36b: prazo estourado não quer dizer que o servidor não gravou
  // (services/api). A entrada vai para a fila COM a chave da tentativa online:
  // se ela gravou, o servidor reconhece a chave e não soma de novo.
  test("online que estourou o prazo: vai para a fila com a chave da tentativa", async () => {
    mockDarEntrada.mockRejectedValueOnce({ status: 0, isNetworkError: true, code: "timeout", message: "Demorou demais." });
    mockEntradaPelaFila.mockResolvedValueOnce([{ opId: "op1" }]);
    const tree = montar(<EntradaMercadoriaModal visible produto={PRODUTO} semCusto={false} onClose={() => {}}
      semInternet={{ listaDoPc: false, podeGravar: true, permissoes: MEMBRO }} />);
    act(() => { porTestID(tree, "entrada-quantidade").props.onChangeText("2"); });
    await act(async () => { await porTestID(tree, "entrada-confirmar").props.onPress(); });
    expect(mockDarEntrada).toHaveBeenCalledTimes(1);
    const chave = mockDarEntrada.mock.calls[0][3];
    expect(chave).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[0-9a-f]{4}-[0-9a-f]{12}$/);
    expect(mockEntradaPelaFila).toHaveBeenCalledTimes(1);
    expect(mockEntradaPelaFila.mock.calls[0][0]).toMatchObject({ chaveOnline: chave });
    expect(mockEntradaPelaFila.mock.calls[0][0].linhas).toEqual([expect.objectContaining({ produtoId: "p1", quantidade: 2 })]);
  });

  test("prazo estourado sem acesso que grava (ou no navegador): o erro de sempre, sem fila", async () => {
    mockDarEntrada.mockRejectedValue({ status: 0, isNetworkError: true, code: "timeout", message: "Demorou demais." });
    const tree = montar(<EntradaMercadoriaModal visible produto={PRODUTO} semCusto={false} onClose={() => {}} />);
    act(() => { porTestID(tree, "entrada-quantidade").props.onChangeText("2"); });
    await act(async () => { await porTestID(tree, "entrada-confirmar").props.onPress(); });
    await act(async () => { await porTestID(tree, "entrada-confirmar").props.onPress(); });
    expect(mockDarEntrada).toHaveBeenCalledTimes(2);
    // ap-36b: o novo toque é a mesma entrada: a mesma chave (o servidor não soma).
    expect(mockDarEntrada.mock.calls[1][3]).toBe(mockDarEntrada.mock.calls[0][3]);
    expect(mockEntradaPelaFila).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith("Demorou demais.");
  });

  test("navegador (sem semInternet): nunca tenta a fila", async () => {
    mockDarEntrada.mockRejectedValueOnce(SEM_REDE);
    const tree = montar(<EntradaMercadoriaModal visible produto={PRODUTO} semCusto={false} onClose={() => {}} />);
    act(() => { porTestID(tree, "entrada-quantidade").props.onChangeText("2"); });
    await act(async () => { await porTestID(tree, "entrada-confirmar").props.onPress(); });
    expect(mockEntradaPelaFila).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalled();
  });

  test("sem acesso que grava: nunca vai para a fila", async () => {
    mockDarEntrada.mockRejectedValueOnce(SEM_REDE);
    const tree = montar(<EntradaMercadoriaModal visible produto={PRODUTO} semCusto onClose={() => {}}
      semInternet={{ listaDoPc: true, podeGravar: false, permissoes: null }} />);
    act(() => { porTestID(tree, "entrada-quantidade").props.onChangeText("2"); });
    await act(async () => { await porTestID(tree, "entrada-confirmar").props.onPress(); });
    expect(mockEntradaPelaFila).not.toHaveBeenCalled();
  });

  test("quem não vê custo: veCusto false (o custo nunca vai)", async () => {
    const tree = montar(<EntradaMercadoriaModal visible produto={PRODUTO} semCusto onClose={() => {}}
      semInternet={{ listaDoPc: true, podeGravar: true, permissoes: MEMBRO }} />);
    act(() => { porTestID(tree, "entrada-quantidade").props.onChangeText("2"); });
    await act(async () => { await porTestID(tree, "entrada-confirmar").props.onPress(); });
    expect(mockEntradaPelaFila.mock.calls[0][0]).toMatchObject({ veCusto: false, custoUnit: null });
  });

  test("recusa do PC: a frase do motivo", async () => {
    mockEntradaPelaFila.mockImplementationOnce(async (_e: any, aoRecusar: any) => { aoRecusar("LICENCA_VENCIDA", "O modo sem internet venceu."); return null; });
    const tree = montar(<EntradaMercadoriaModal visible produto={PRODUTO} semCusto={false} onClose={() => {}}
      semInternet={{ listaDoPc: true, podeGravar: true, permissoes: MEMBRO }} />);
    act(() => { porTestID(tree, "entrada-quantidade").props.onChangeText("2"); });
    await act(async () => { await porTestID(tree, "entrada-confirmar").props.onPress(); });
    expect(toast.error).toHaveBeenCalledWith("O modo sem internet venceu.");
  });
});

describe("conferir sem internet", () => {
  test("grade: só a contada com diferença, com o saldo que a tela mostrou", async () => {
    mockVariantes = { variants: [{ id: "v1", color_name: "Azul", sku_suffix: "38", stock_qty: 2 }, { id: "v2", sku_suffix: "40", stock_qty: 1 }] };
    const fechar = jest.fn();
    const tree = montar(<ConferirOfflineModal visible produto={{ id: "p2", name: "Tênis", stock: 3, unit: "un", has_variants: true }}
      permissoes={MEMBRO} onClose={fechar} />);
    expect(textos(tree)).toMatch(/Azul 38/);
    act(() => { porTestID(tree, "conferir-contado-v1").props.onChangeText("1"); });
    act(() => { porTestID(tree, "conferir-contado-v2").props.onChangeText("1"); });
    expect(textos(tree)).toMatch(/-1/);
    act(() => { porTestID(tree, "conferir-motivo").props.onChangeText("quebra"); });
    await act(async () => { await porTestID(tree, "conferir-guardar").props.onPress(); });
    expect(mockConferenciaPelaFila.mock.calls[0][0]).toMatchObject({
      companyId: "c1", userId: "u1", permissoes: MEMBRO, motivo: "quebra",
      linhas: [{ produtoId: "p2", varianteId: "v1", contado: 1, saldoVisto: 2 }],
    });
    expect(fechar).toHaveBeenCalled();
  });

  test("contagem que bate: nada vai", async () => {
    const tree = montar(<ConferirOfflineModal visible produto={{ id: "p1", name: "Meia", stock: 5, unit: "un" }} permissoes={MEMBRO} onClose={() => {}} />);
    act(() => { porTestID(tree, "conferir-contado-produto").props.onChangeText("5"); });
    await act(async () => { await porTestID(tree, "conferir-guardar").props.onPress(); });
    expect(mockConferenciaPelaFila).not.toHaveBeenCalled();
    expect(toast.success).toHaveBeenCalledWith(expect.stringMatching(/Nada a ajustar/));
  });
});

describe("linha do Estoque", () => {
  const P: any = { id: "p1", name: "Meia", code: "---", barcode: "", category: "x", price: 10, cost: 0, stock: 5, minStock: 0, unit: "un" };
  test("Conferir só aparece com onConferir (sem hover: sempre visível)", () => {
    const sem = montar(<ProductRow product={P} onEntrada={() => {}} />);
    expect(temTestID(sem, "estoque-conferir-p1")).toBe(false);
    const abrir = jest.fn();
    const com = montar(<ProductRow product={P} onEntrada={() => {}} onConferir={abrir} />);
    act(() => { porTestID(com, "estoque-conferir-p1").props.onPress(); });
    expect(abrir).toHaveBeenCalledWith(P);
  });
});
