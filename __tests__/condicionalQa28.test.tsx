// ============================================================
// Condicional, QA da Nina de 28/11/2026 (rodada 1 e 1b).
//   10. sugestões com "livres" e "com clientes" e o aviso "sem estoque livre";
//    8. peça sob encomenda barrada no passo 2 (sugestão apagada e bipe);
//   12. a janela da Nova não fecha com clique fora quando já há dado;
//    7. "Recentes" mostra o mesmo cadastro uma vez só;
//    1. ações em cada linha da lista (regra pura).
// ============================================================
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: () => null, default: () => null }));
jest.mock("@/components/WebPortal", () => ({ WebPortal: ({ active, children }: any) => (active ? children : null) }));
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: jest.fn() } }));

let mockAuth: any = { company: { id: "loja-1", trade_name: "Loja Centro" }, availableCompanies: [], token: "t" };
jest.mock("@/stores/auth", () => ({ useAuthStore: () => mockAuth }));
jest.mock("@/hooks/useCustomers", () => ({
  useCustomers: () => ({ customers: [{ id: "c-1", name: "Marina Duarte", phone: "(11) 98888-0142" }], isLoading: false }),
}));
jest.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({ invalidateQueries: jest.fn(), getQueriesData: () => [] }),
  useQuery: () => ({ data: null, isLoading: false }),
}));
jest.mock("@/services/api", () => ({ companiesApi: { createCustomer: jest.fn(), products: jest.fn(), variants: jest.fn() }, request: jest.fn() }));
let mockVendeSemEstoque = false;
jest.mock("@/hooks/usePdvSettings", () => ({ usePdvSettings: () => ({ settings: { allow_sale_without_stock: mockVendeSemEstoque } }) }));

const reserva = (comCliente: number) => ({
  reservadoTotal: 0, reservadoPorVariante: {}, comClienteTotal: comCliente, comClientePorVariante: {}, resolverTotal: 0, resolverPorVariante: {},
});
const base = { code: "", barcode: "", variantBarcodes: [], coresDasVariantes: [], emPromocao: false, precoEfetivo: null, temVariantes: false, sobEncomenda: false };
const mockBrinco = { ...base, id: "p-brinco", name: "Brinco Argola Luz", preco: 69, price: 69, estoque: 3, reserva: reserva(1) };
const mockSemEstoque = { ...base, id: "p-zero", name: "Cinto Zerado", preco: 50, price: 50, estoque: 1, reserva: reserva(1) };
const mockCaneca = { ...base, id: "p-caneca", name: "Caneca Personalizada", barcode: "999", preco: 39.9, price: 39.9, estoque: 0, reserva: reserva(0), sobEncomenda: true };
const mockCamisa = { ...base, id: "p-camisa", name: "Camisa Linho", barcode: "555", preco: 120, price: 120, estoque: 0, reserva: reserva(0) };
const mockXicara = { ...base, id: "p-xicara", name: "Xícara Personalizada", barcode: "888", preco: 29.9, price: 29.9, estoque: 0, reserva: reserva(0), sobEncomenda: true };
const mockAcharNoServidor = jest.fn();
jest.mock("@/components/screens/vendas/condicionais/nova/usePecasDaLoja", () => ({
  usePecasDaLoja: () => ({
    produtos: [mockBrinco, mockSemEstoque, mockCaneca, mockCamisa, mockXicara], carregando: false, variantesDe: async () => [],
    acharNoServidor: (c: string) => mockAcharNoServidor(c),
  }),
}));
jest.mock("@/components/ScannerInput", () => ({
  ScannerInput: require("react").forwardRef((props: any, ref: any) => {
    require("react").useImperativeHandle(ref, () => ({ limpar: () => {}, focar: () => {} }));
    return require("react").createElement("ScannerInputMock", props);
  }),
}));

import React from "react";
import renderer, { act } from "react-test-renderer";
import { NovaCondicionalModal } from "@/components/screens/vendas/condicionais/nova/NovaCondicionalModal";
import { disponibilidade, barradaPorFaltaDeLivre } from "@/components/screens/vendas/condicionais/nova/PassoPecas";
import { TEXTOS_DA_NOVA as T } from "@/components/screens/vendas/condicionais/nova/textos";
import { produtosDaResposta } from "@/components/screens/vendas/condicionais/nova/busca";
import { acoesDaLinha } from "@/components/screens/vendas/condicionais/regrasDasCondicionais";
import { filtrarClientes } from "@/components/screens/pdv/troca/clienteDoCredito";

function flat(node: any): string {
  if (node == null || node === false) return "";
  if (typeof node === "string") return node;
  if (typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(flat).join("");
  return flat(node.children);
}
const texto = (t: renderer.ReactTestRenderer) => flat(t.toJSON() as any);
const porId = (t: renderer.ReactTestRenderer, id: string) => t.root.findAll((n) => n.props && n.props.testID === id, { deep: false });
const um = (t: renderer.ReactTestRenderer, id: string) => {
  const r = porId(t, id);
  if (!r.length) throw new Error("sem testID " + id);
  return r[0];
};
const tem = (t: renderer.ReactTestRenderer, id: string) => porId(t, id).length > 0;
const tocar = async (t: renderer.ReactTestRenderer, id: string) => { await act(async () => { um(t, id).props.onPress(); }); };

function montar() {
  const onClose = jest.fn();
  let tree!: renderer.ReactTestRenderer;
  act(() => { tree = renderer.create(<NovaCondicionalModal visible onClose={onClose} onCriada={jest.fn()} hoje="2026-11-26" />); });
  return { tree, onClose };
}
async function noPasso2(t: renderer.ReactTestRenderer) {
  await tocar(t, "nova-cliente-opcao-c-1");
  await tocar(t, "nova-continuar");
}
const buscar = async (t: renderer.ReactTestRenderer, q: string) => { await act(async () => { um(t, "nova-busca-peca").props.onChangeText(q); }); };

beforeEach(() => { mockVendeSemEstoque = false; mockAcharNoServidor.mockReset(); mockAcharNoServidor.mockResolvedValue(null); });

describe("10 · sugestões com disponibilidade", () => {
  it("a conta: livres descontam o que já está na lista; com clientes vem do produto", () => {
    expect(disponibilidade(mockBrinco as any, 0)).toMatchObject({ livres: 2, comClientes: 1, semLivre: false, texto: "2 livres · 1 com cliente" });
    expect(disponibilidade(mockBrinco as any, 2)).toMatchObject({ livres: 0, semLivre: true });
    expect(disponibilidade({ ...mockBrinco, reserva: reserva(3) } as any, 0).texto).toBe("0 livres · 3 com clientes");
    expect(disponibilidade({ ...mockBrinco, estoque: 2, reserva: reserva(0) } as any, 1).texto).toBe("1 livre");
  });

  it("a busca mostra livres e com clientes; sem unidade livre ganha o aviso, sem bloquear", async () => {
    const { tree } = montar();
    await noPasso2(tree);
    await buscar(tree, "brinco");
    expect(flat(um(tree, "nova-sugestao-disp-p-brinco"))).toBe("2 livres · 1 com cliente");
    expect(tem(tree, "nova-sugestao-sem-livre-p-brinco")).toBe(false);
    await buscar(tree, "cinto");
    expect(flat(um(tree, "nova-sugestao-disp-p-zero"))).toBe("0 livres · 1 com cliente");
    expect(flat(um(tree, "nova-sugestao-sem-livre-p-zero"))).toBe(T.semLivreBarrada);
    // Loja que controla estoque: barrada (rodada 2). Loja que vende sem estoque: entra com o aviso (testado abaixo).
    expect(um(tree, "nova-sugestao-p-zero").props.onPress).toBeUndefined();
  });
});

describe("8 · peça sob encomenda barrada no passo 2", () => {
  it("o produto lê sob encomenda do campo do servidor (ou personalizável com configuração)", () => {
    const base = { id: "x", name: "A", price: 10, stock_qty: 1 };
    expect(produtosDaResposta([{ ...base, sob_encomenda: true }])[0].sobEncomenda).toBe(true);
    expect(produtosDaResposta([{ ...base, is_personalizable: true, customization_config: { a: 1 } }])[0].sobEncomenda).toBe(true);
    expect(produtosDaResposta([{ ...base }])[0].sobEncomenda).toBe(false);
  });

  it("na sugestão: apagada, com a frase, sem entrar na lista", async () => {
    const { tree } = montar();
    await noPasso2(tree);
    await buscar(tree, "caneca");
    expect(flat(um(tree, "nova-sugestao-sob-encomenda-p-caneca"))).toBe("Feita sob encomenda: não sai em condicional");
    expect(um(tree, "nova-sugestao-p-caneca").props.onPress).toBeUndefined();
    expect(tem(tree, "nova-lista-pecas")).toBe(false);
  });

  it("no bipe: a mesma frase e nada entra", async () => {
    const { tree } = montar();
    await noPasso2(tree);
    await act(async () => { um(tree, "nova-busca-peca").props.onScan({ code: "999" }); });
    expect(flat(um(tree, "nova-aviso-busca"))).toBe(T.sobEncomenda);
    expect(tem(tree, "nova-lista-pecas")).toBe(false);
  });
});

describe("12 · a janela da Nova", () => {
  it("sem dado, o clique fora fecha; com cliente escolhida, não, e o X pergunta antes de fechar", async () => {
    const { tree, onClose } = montar();
    const fundo = () => tree.root.findAll((n) => !!n.props && n.props.accessibilityLabel === T.fechar && n.props.testID === undefined, { deep: false })[0];
    expect(fundo().props.onPress).toBeDefined();
    await tocar(tree, "nova-cliente-opcao-c-1");
    expect(fundo().props.onPress).toBeUndefined();
    // O X agora pergunta (Descartar esta condicional?) em vez de perder a cliente escolhida.
    await tocar(tree, "nova-fechar");
    expect(onClose).not.toHaveBeenCalled();
    expect(tem(tree, "nova-descartar")).toBe(true);
  });
});

describe("7 · Recentes sem repetidos", () => {
  it("o mesmo cadastro uma vez só (mesmo id, ou mesmo nome e telefone)", () => {
    const lista = [
      { id: "a", name: "Teste QA Aura", phone: "(12) 99614-5447" },
      { id: "a", name: "Teste QA Aura", phone: "(12) 99614-5447" },
      { id: "b", name: "teste qa aura", phone: "12996145447" },
      { id: "c", name: "Teste QA Aura", phone: "(12) 90000-0000" },
      { id: "d", name: "Sem Telefone", phone: null },
      { id: "e", name: "Sem Telefone", phone: null },
    ];
    expect(filtrarClientes(lista, "").map((c) => c.id)).toEqual(["a", "c", "d", "e"]);
    expect(filtrarClientes(lista, "qa aura").map((c) => c.id)).toEqual(["a", "c"]);
  });
});

describe("1 · ações da linha da lista", () => {
  it("Decidir em toda aberta; Lembrar em atrasada e vence hoje (com telefone); Ver e Cobrar na falta cobrar", () => {
    expect(acoesDaLinha("com_cliente", true)).toEqual({ decidir: true, lembrar: false, ver: false, cobrar: false });
    expect(acoesDaLinha("vence_hoje", true)).toEqual({ decidir: true, lembrar: true, ver: false, cobrar: false });
    expect(acoesDaLinha("atrasada", true)).toEqual({ decidir: true, lembrar: true, ver: false, cobrar: false });
    expect(acoesDaLinha("atrasada", false).lembrar).toBe(false);
    expect(acoesDaLinha("a_cobrar", true)).toEqual({ decidir: false, lembrar: false, ver: true, cobrar: true });
    expect(acoesDaLinha("concluida", true)).toEqual({ decidir: false, lembrar: false, ver: false, cobrar: false });
    expect(acoesDaLinha("cancelada", true)).toEqual({ decidir: false, lembrar: false, ver: false, cobrar: false });
  });
});

describe("13 e 14 · produto sem grade e sem unidade livre (rodada 2)", () => {
  it("a regra: loja que controla estoque barra; loja que vende sem estoque deixa entrar", () => {
    expect(barradaPorFaltaDeLivre(0, false)).toBe(true);
    expect(barradaPorFaltaDeLivre(1, false)).toBe(false);
    expect(barradaPorFaltaDeLivre(0, true)).toBe(false);
  });

  it("13: a Camisa sem grade, estoque 0, mostra '0 livres' e 'sem unidade livre', diferente das outras", async () => {
    const { tree } = montar();
    await noPasso2(tree);
    await buscar(tree, "camisa");
    expect(flat(um(tree, "nova-sugestao-disp-p-camisa"))).toBe("0 livres");
    expect(tem(tree, "nova-sugestao-sem-livre-p-camisa")).toBe(true);
    // Em loja que vende sem estoque a sugestão segue clicável e leva o aviso âmbar "sem estoque livre".
    await buscar(tree, "brinco");
    expect(tem(tree, "nova-sugestao-sem-livre-p-brinco")).toBe(false);
  });

  it("14: loja que controla estoque: a Camisa sem livre fica apagada na sugestão e não entra", async () => {
    const { tree } = montar();
    await noPasso2(tree);
    await buscar(tree, "camisa");
    expect(flat(um(tree, "nova-sugestao-sem-livre-p-camisa"))).toBe(T.semLivreBarrada);
    expect(um(tree, "nova-sugestao-p-camisa").props.onPress).toBeUndefined();
    expect(tem(tree, "nova-lista-pecas")).toBe(false);
  });

  it("14: no bipe, a mesma frase e nada entra", async () => {
    const { tree } = montar();
    await noPasso2(tree);
    await act(async () => { um(tree, "nova-busca-peca").props.onScan({ code: "555" }); });
    expect(flat(um(tree, "nova-aviso-busca"))).toBe(T.semLivreBarrada);
    expect(tem(tree, "nova-lista-pecas")).toBe(false);
  });

  it("14: loja que vende sem estoque: a Camisa entra, com o aviso âmbar na linha", async () => {
    mockVendeSemEstoque = true;
    const { tree } = montar();
    await noPasso2(tree);
    await buscar(tree, "camisa");
    await tocar(tree, "nova-sugestao-p-camisa");
    expect(tem(tree, "nova-lista-pecas")).toBe(true);
    expect(texto(tree)).toContain(T.semUnidadeLivre);
  });
});

describe("8 · a Xícara (personalizável com configuração) não entra na Nova", () => {
  const respostaDoServidor = {
    products: [
      { id: "p-xicara", name: "Xícara Personalizada", price: "29.90", stock_qty: 0, unit: "un", sob_encomenda: true },
      { id: "p-camiseta", name: "Camiseta", price: "59.90", stock_qty: 4, unit: "un", sob_encomenda: false },
    ],
  };
  it("a resposta do GET /products marca a Xícara e só ela", () => {
    const [x, c] = produtosDaResposta(respostaDoServidor);
    expect(x.name).toBe("Xícara Personalizada");
    expect(x.sobEncomenda).toBe(true);
    expect(c.sobEncomenda).toBe(false);
  });

  it("na busca, a Xícara sai apagada com a frase, e o bipe também recusa", async () => {
    const { tree } = montar();
    await noPasso2(tree);
    await buscar(tree, "xicara");
    expect(flat(um(tree, "nova-sugestao-sob-encomenda-p-xicara"))).toBe(T.sobEncomenda);
    expect(um(tree, "nova-sugestao-p-xicara").props.onPress).toBeUndefined();
    await act(async () => { um(tree, "nova-busca-peca").props.onScan({ code: "888" }); });
    expect(flat(um(tree, "nova-aviso-busca"))).toBe(T.sobEncomenda);
    expect(tem(tree, "nova-lista-pecas")).toBe(false);
  });
});

describe("X da Nova: Descartar esta condicional?", () => {
  it("sem dado, o X fecha direto", async () => {
    const { tree, onClose } = montar();
    await tocar(tree, "nova-fechar");
    expect(onClose).toHaveBeenCalled();
    expect(tem(tree, "nova-descartar")).toBe(false);
  });

  it("com cliente: pergunta; Continuar volta, Descartar fecha", async () => {
    const { tree, onClose } = montar();
    await tocar(tree, "nova-cliente-opcao-c-1");
    await tocar(tree, "nova-fechar");
    expect(onClose).not.toHaveBeenCalled();
    expect(texto(tree)).toContain(T.descartarTitulo);
    await tocar(tree, "nova-descartar-continuar");
    expect(tem(tree, "nova-descartar")).toBe(false);
    expect(onClose).not.toHaveBeenCalled();
    expect(texto(tree)).toContain("Marina Duarte");
    await tocar(tree, "nova-fechar");
    await tocar(tree, "nova-descartar-sim");
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("com peça no passo 2 também pergunta", async () => {
    mockVendeSemEstoque = false;
    const { tree, onClose } = montar();
    await noPasso2(tree);
    await buscar(tree, "brinco");
    await tocar(tree, "nova-sugestao-p-brinco");
    await tocar(tree, "nova-fechar");
    expect(tem(tree, "nova-descartar")).toBe(true);
    expect(onClose).not.toHaveBeenCalled();
  });
});
