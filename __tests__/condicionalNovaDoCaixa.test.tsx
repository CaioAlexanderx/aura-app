// ============================================================
// "Nova condicional" vinda do Caixa (Opções › Condicional, 29/11/2026).
//   - a cliente e as peças do carrinho já vêm preenchidas;
//   - abre no primeiro passo que falta: Cliente (ninguém escolhido), Prazo e
//     conferência (cliente e peças ok) ou Peças (alguma não pode sair);
//   - o aviso tracejado "Veio do Caixa: <cliente> e N peças";
//   - guardou: onCriada com a condicional (o Caixa esvazia o carrinho e avisa).
// ============================================================
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: () => null, default: () => null }));
jest.mock("@/components/WebPortal", () => ({ WebPortal: ({ active, children }: any) => (active ? children : null) }));
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: jest.fn() } }));

jest.mock("@/stores/auth", () => ({ useAuthStore: () => ({ company: { id: "loja-1", trade_name: "Loja Centro" }, availableCompanies: [], token: "t" }) }));
jest.mock("@/hooks/useCustomers", () => ({
  useCustomers: () => ({ customers: [{ id: "c-1", name: "Marina Duarte", phone: "(11) 98888-0142" }], isLoading: false }),
}));
jest.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({ invalidateQueries: jest.fn(), getQueriesData: () => [], setQueryData: jest.fn() }),
  useQuery: () => ({ data: null, isLoading: false }),
}));
jest.mock("@/services/api", () => ({
  companiesApi: { createCustomer: jest.fn(), products: jest.fn(), variants: jest.fn(), updateCustomer: jest.fn() },
  pdvSettingsApi: { save: jest.fn() },
  request: jest.fn(),
}));
let mockVendeSemEstoque = false;
jest.mock("@/hooks/usePdvSettings", () => ({ usePdvSettings: () => ({ settings: { allow_sale_without_stock: mockVendeSemEstoque } }) }));

const reserva = { reservadoTotal: 0, reservadoPorVariante: {}, comClienteTotal: 0, comClientePorVariante: {}, resolverTotal: 0, resolverPorVariante: {} };
const base = { code: "", barcode: "", variantBarcodes: [], coresDasVariantes: [], emPromocao: false, precoEfetivo: null, temVariantes: false, sobEncomenda: false, reserva };
const P_BRINCO = "aaaaaaaa-0000-0000-0000-000000000001";
const P_XICARA = "aaaaaaaa-0000-0000-0000-000000000002";
const P_CAMISA = "aaaaaaaa-0000-0000-0000-000000000003";
const mockProdutos = [
  { ...base, id: P_BRINCO, name: "Brinco Argola Luz", preco: 69.9, price: 69.9, estoque: 5 },
  { ...base, id: P_XICARA, name: "Xícara Personalizada", preco: 29.9, price: 29.9, estoque: 0, sobEncomenda: true },
  { ...base, id: P_CAMISA, name: "Camisa Linho", preco: 120, price: 120, estoque: 0 },
];
jest.mock("@/components/screens/vendas/condicionais/nova/usePecasDaLoja", () => ({
  usePecasDaLoja: () => ({ produtos: mockProdutos, carregando: false, variantesDe: async () => [], acharNoServidor: async () => null }),
}));
jest.mock("@/components/ScannerInput", () => ({
  ScannerInput: require("react").forwardRef((props: any, ref: any) => {
    require("react").useImperativeHandle(ref, () => ({ limpar: () => {}, focar: () => {} }));
    return require("react").createElement("ScannerInputMock", props);
  }),
}));
const mockGuardarApi = jest.fn();
jest.mock("@/components/screens/vendas/condicionais/nova/api", () => {
  const real = jest.requireActual("@/components/screens/vendas/condicionais/nova/api");
  return { ...real, condicionaisApi: { guardar: (...a: any[]) => mockGuardarApi(...a) } };
});

import React from "react";
import renderer, { act } from "react-test-renderer";
import { NovaCondicionalModal } from "@/components/screens/vendas/condicionais/nova/NovaCondicionalModal";
import { TEXTOS_DA_NOVA as T } from "@/components/screens/vendas/condicionais/nova/textos";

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

const MARINA = { id: "c-1", name: "Marina Duarte", phone: "(11) 98888-0142" };
const LINHAS = [
  { productId: P_BRINCO, name: "Brinco Argola Luz", price: 69.9, qty: 2 },
];

async function montar(doCaixa: any) {
  const onCriada = jest.fn();
  const onClose = jest.fn();
  let tree!: renderer.ReactTestRenderer;
  await act(async () => { tree = renderer.create(<NovaCondicionalModal visible onClose={onClose} onCriada={onCriada} hoje="2026-11-29" doCaixa={doCaixa} />); });
  await act(async () => { for (let i = 0; i < 4; i++) await Promise.resolve(); });
  return { tree, onCriada, onClose };
}

beforeEach(() => { mockVendeSemEstoque = false; mockGuardarApi.mockReset(); });

describe("abre no primeiro passo que falta", () => {
  it("sem cliente escolhida: Cliente, com o aviso 'Veio do Caixa'", async () => {
    const { tree } = await montar({ cliente: null, linhas: LINHAS });
    expect(tem(tree, "nova-passo-1")).toBe(true);
    const aviso = flat(um(tree, "nova-veio-do-caixa"));
    expect(aviso).toContain("Veio do Caixa:");
    expect(aviso).toContain("2 peças");
    expect(aviso).toContain("R$ 139,80");
    expect(aviso).not.toContain("Marina");
  });

  it("com cliente e peças ok: Prazo e conferência, 'Veio do Caixa: Marina Duarte e 2 peças'", async () => {
    const { tree } = await montar({ cliente: MARINA, linhas: LINHAS });
    expect(tem(tree, "nova-passo-3")).toBe(true);
    const aviso = flat(um(tree, "nova-veio-do-caixa"));
    expect(aviso).toContain("Veio do Caixa:");
    expect(aviso).toContain("Marina Duarte");
    expect(aviso).toContain("2 peças");
    expect(texto(tree)).toContain(T.guardar);
  });

  it("com cliente e uma peça sob encomenda: Peças, aviso na linha e Continuar desligado até tirar", async () => {
    const { tree } = await montar({ cliente: MARINA, linhas: [...LINHAS, { productId: P_XICARA, name: "Xícara Personalizada", price: 29.9, qty: 1 }] });
    expect(tem(tree, "nova-passo-2")).toBe(true);
    expect(texto(tree)).toContain(T.sobEncomenda);
    expect(um(tree, "nova-continuar").props.disabled).toBe(true);
    // Tira a Xícara: segue.
    const bloq = tree.root.findAll((n) => typeof n.props?.testID === "string" && n.props.testID.startsWith("nova-peca-bloqueio-"), { deep: false });
    expect(bloq).toHaveLength(1);
    const chave = String(bloq[0].props.testID).replace("nova-peca-bloqueio-", "");
    await tocar(tree, "nova-tirar-" + chave);
    expect(tem(tree, "nova-peca-bloqueio-" + chave)).toBe(false);
    expect(um(tree, "nova-continuar").props.disabled).toBe(false);
  });

  it("loja que controla estoque e peça sem livre (sem grade): Peças, com 'Sem unidade livre'", async () => {
    const { tree } = await montar({ cliente: MARINA, linhas: [{ productId: P_CAMISA, name: "Camisa Linho", price: 120, qty: 1 }] });
    expect(tem(tree, "nova-passo-2")).toBe(true);
    expect(texto(tree)).toContain(T.semLivreBarrada);
    expect(um(tree, "nova-continuar").props.disabled).toBe(true);
  });

  it("loja que vende sem estoque: a mesma peça sem livre não barra, abre em Prazo", async () => {
    mockVendeSemEstoque = true;
    const { tree } = await montar({ cliente: MARINA, linhas: [{ productId: P_CAMISA, name: "Camisa Linho", price: 120, qty: 1 }] });
    expect(tem(tree, "nova-passo-3")).toBe(true);
  });

  it("linha por peso ou avulsa não entra: só as peças vão, e o aviso diz que o item fica no carrinho", async () => {
    const linhas = [
      ...LINHAS,
      { productId: P_CAMISA, name: "Tecido a granel", price: 20, qty: 1.5, unit: "m" },
      { productId: "frete-1", name: "Frete", price: 10, qty: 1 },
    ];
    mockVendeSemEstoque = true;
    const { tree } = await montar({ cliente: MARINA, linhas, foraDaCondicional: 2 });
    const aviso = flat(um(tree, "nova-veio-do-caixa"));
    expect(aviso).toContain("2 peças");
    expect(aviso).toContain(T.veioDoCaixaFora(2));
    expect(aviso).toContain("2 itens vendidos por peso ou avulsos não entram e ficam no carrinho.");
  });

  it("aberta pelo Caixa sem cliente: depois de escolher a cliente vai ao Prazo (as peças já vieram), não às Peças", async () => {
    const { tree } = await montar({ cliente: null, linhas: LINHAS });
    expect(tem(tree, "nova-passo-1")).toBe(true);
    await tocar(tree, "nova-cliente-opcao-c-1");
    await tocar(tree, "nova-continuar");
    expect(tem(tree, "nova-passo-3")).toBe(true);
    expect(tem(tree, "nova-passo-2")).toBe(false);
  });

  it("aberta pelo Caixa sem cliente e com peça sob encomenda: depois da cliente, Peças", async () => {
    const { tree } = await montar({ cliente: null, linhas: [...LINHAS, { productId: P_XICARA, name: "Xícara Personalizada", price: 29.9, qty: 1 }] });
    await tocar(tree, "nova-cliente-opcao-c-1");
    await tocar(tree, "nova-continuar");
    expect(tem(tree, "nova-passo-2")).toBe(true);
  });

  it("'Descartar esta condicional?' vindo do Caixa: o carrinho do Caixa segue como está", async () => {
    const { tree, onClose } = await montar({ cliente: MARINA, linhas: LINHAS });
    await tocar(tree, "nova-fechar");
    expect(flat(um(tree, "nova-descartar-texto"))).toBe("As peças e a cliente continuam no carrinho do Caixa. Nada foi guardado nem cobrado.");
    await tocar(tree, "nova-descartar-sim");
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("'Descartar' vindo de Vendas: o texto de hoje", async () => {
    const { tree } = await montar(undefined);
    await tocar(tree, "nova-cliente-opcao-c-1");
    await tocar(tree, "nova-continuar");
    expect(tem(tree, "nova-passo-2")).toBe(true);
    await tocar(tree, "nova-fechar");
    expect(flat(um(tree, "nova-descartar-texto"))).toBe(T.descartarTexto);
  });

  it("a Nova de Vendas (sem Caixa) segue igual: abre em Cliente, sem o aviso", async () => {
    const { tree } = await montar(undefined);
    expect(tem(tree, "nova-passo-1")).toBe(true);
    expect(tem(tree, "nova-veio-do-caixa")).toBe(false);
  });
});

describe("guardar a partir do Caixa", () => {
  it("manda as peças do carrinho (uma por linha) e avisa o Caixa com a condicional guardada", async () => {
    const GUARDADA = {
      id: "cond-33", numero_exibicao: "C-0033", customer_id: "c-1", customer_name: "Marina Duarte", customer_phone: "11988880142",
      seller_name: null, created_at: "2026-11-29T13:42:00Z", due_date: "2026-12-02", terms: null,
      items: [
        { id: "i1", product_id: P_BRINCO, variant_id: null, product_name: "Brinco Argola Luz", unit_price: 69.9 },
        { id: "i2", product_id: P_BRINCO, variant_id: null, product_name: "Brinco Argola Luz", unit_price: 69.9 },
      ],
    };
    mockGuardarApi.mockResolvedValue({ condicional: GUARDADA });
    const { tree, onCriada } = await montar({ cliente: MARINA, linhas: LINHAS });
    await tocar(tree, "nova-guardar");
    expect(mockGuardarApi).toHaveBeenCalledTimes(1);
    const corpo = mockGuardarApi.mock.calls[0][1];
    expect(corpo.items || corpo.itens).toHaveLength(2);
    expect(onCriada).toHaveBeenCalledTimes(1);
    expect(onCriada.mock.calls[0][0]).toMatchObject({ numero_exibicao: "C-0033" });
  });
});
