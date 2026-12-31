// "Quero essa" (31/12/2026): "Virar venda" e "Venda condicional" no usePdvState
// de verdade. O cartão em si está em queroEssaCartao.test.tsx.
import React from "react";

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { createRoot } = require("react-dom/client") as { createRoot: (el: Element) => Root };
type Root = { render: (n: React.ReactNode) => void; unmount: () => void };
const act = (React as any).act as (fn: () => void | Promise<void>) => Promise<void>;

jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: () => null, default: () => null }));
jest.mock("expo-secure-store", () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));
jest.mock("@/stores/auth", () => {
  const estado: any = { company: { id: "co-1", plan: "negocio" }, user: { id: "u-1", is_staff: false }, isDemo: false, companyLogo: null };
  (globalThis as any).__estadoAuth = estado;
  const useAuthStore = Object.assign(
    (sel?: (s: any) => any) => (typeof sel === "function" ? sel(estado) : estado),
    { getState: () => estado, setState: () => {}, subscribe: () => () => {} },
  );
  return { useAuthStore };
});
jest.mock("@/components/Toast", () => ({ toast: { error: jest.fn(), success: jest.fn(), info: jest.fn(), warning: jest.fn() } }));
jest.mock("@tanstack/react-query", () => ({
  useQuery: () => ({ data: undefined, isLoading: false }),
  useQueryClient: () => ({ invalidateQueries: jest.fn(), setQueryData: jest.fn(), getQueryData: () => (globalThis as any).__reservas }),
  useMutation: () => ({ mutate: jest.fn(), mutateAsync: jest.fn() }),
}));
jest.mock("expo-router", () => ({
  useLocalSearchParams: () => ({}),
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), setParams: jest.fn() }),
  usePathname: () => "/pdv",
}));
jest.mock("@/hooks/useProducts", () => ({ useProducts: () => ({ products: (globalThis as any).__produtos || [] }) }));
jest.mock("@/hooks/useCustomers", () => ({ useCustomers: () => ({ customers: (globalThis as any).__clientes || [] }) }));
jest.mock("@/hooks/usePdvSettings", () => ({
  usePdvSettings: () => ({ settings: (globalThis as any).__ajustes || {}, isLoading: false, invalidate: jest.fn() }),
  validateSaleAgainstSettings: () => ({ ok: true, missing: [] }),
}));
jest.mock("@/hooks/useCategories", () => ({ useCategories: () => ({ flattened: [] }) }));
jest.mock("@/hooks/useCaixa", () => ({ useCaixa: () => ({ sessaoAtiva: null, isAberto: true, isLoading: false, invalidate: jest.fn() }) }));
jest.mock("@/hooks/useGlobalBarcodeScanner", () => ({ useGlobalBarcodeScanner: () => {} }));
jest.mock("@/hooks/useCompanyProfile", () => ({ useCompanyProfile: () => null }));
jest.mock("@/hooks/useMatconQuote", () => ({ useMatconQuote: () => ({}) }));
jest.mock("@/hooks/useMatconReferral", () => ({ useMatconReferral: () => ({}) }));
jest.mock("@/hooks/useOrcamentoNoCaixa", () => ({ useOrcamentoNoCaixa: () => {}, chaveDoOrcamento: () => null }));
jest.mock("@/hooks/useComandaNoCaixa", () => ({ useComandaNoCaixa: () => ({}) }));
jest.mock("@/components/screens/pdv/ComandasAbertasPanel", () => ({ useComandasAbertas: () => ({ comandas: [] }) }));
jest.mock("@/components/screens/pdv/flyToCart", () => ({ flyToCart: jest.fn() }));
jest.mock("@/services/nfceApi", () => ({ nfceApi: {} }));
jest.mock("@/services/creditApi", () => ({ creditApi: {} }));
jest.mock("@/services/warrantiesApi", () => ({ warrantiesApi: {} }));
const mockCondicional = jest.fn((..._a: any[]) => Promise.resolve({}));
jest.mock("@/services/reservasApi", () => ({ reservasApi: { condicional: (...a: any[]) => mockCondicional(...a), venda: jest.fn(async () => ({})) } }));

const mockVariantes = jest.fn((..._a: any[]) => Promise.resolve({ variants: [] } as any));
const mockScan = jest.fn((..._a: any[]) => Promise.resolve({} as any));
jest.mock("@/services/api", () => ({
  companiesApi: { variants: (...a: any[]) => mockVariantes(...a) },
  pdvApi: { scan: (...a: any[]) => mockScan(...a), createSale: jest.fn() },
  couponsApi: {},
  employeesApi: { list: jest.fn() },
  request: jest.fn(),
}));

import { usePdvState } from "@/hooks/usePdvState";

import { toast } from "@/components/Toast";

const VESTIDO = { id: "11111111-1111-4111-8111-111111111111", name: "Vestido Midi Azul", price: 189.9, stock: 3, unit: "un", has_variants: true, reservedQty: 0, reservedByVariant: {} };
const BLUSA = { id: "33333333-3333-4333-8333-333333333333", name: "Blusa Tricot", price: 139.9, stock: 1, unit: "un", reservedQty: 1, reservedByVariant: {} };
const VM = { id: "vM", size: "M", color: null, stock_qty: 2, is_active: true };
const RESERVA: any = { id: "r1", nome: "Ana Exemplo", telefone: "5511900000000", criado_em: "", vence_em: "", origem: "status", produto: { id: VESTIDO.id, nome: VESTIDO.name, foto: null }, variant_id: "vM", tamanho: "M", cor: null, rotulo: "M", peca_em: null, mensagem: "Oi" };
const LINHA = VESTIDO.id + "__vM";

let host: HTMLDivElement; let root: Root; let st: ReturnType<typeof usePdvState>;
function Caixa() { st = usePdvState(); return null; }
const montar = () => act(async () => { root.render(<Caixa />); });
const itens = () => (st.displayItems as any[]).map((i) => [i.productId, i.qty]);
const vender = async (r: any) => { let ok: any; await act(async () => { ok = await st.reserva!.vender(r); }); return ok; };

beforeEach(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  jest.clearAllMocks(); window.localStorage.clear(); window.sessionStorage.clear();
  (globalThis as any).__produtos = [VESTIDO, BLUSA]; (globalThis as any).__clientes = []; (globalThis as any).__ajustes = {}; (globalThis as any).__reservas = undefined;
  Object.assign((globalThis as any).__estadoAuth, { isDemo: false, consolidatedView: false });
  mockVariantes.mockResolvedValue({ variants: [{ ...VM, id: "vP", size: "P" }, VM] });
  host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
});
afterEach(async () => { await act(() => { root.unmount(); }); host.remove(); });

test("põe a peça no tamanho certo, com o vínculo, e abre o cadastro rápido já preenchido", async () => {
  await montar();
  expect(await vender(RESERVA)).toBe(true);
  expect(itens()).toEqual([[LINHA, 1]]);
  expect(st.reserva!.noCarrinho).toEqual(["r1"]);
  expect(st.showNewCustomer).toBe(true);
  expect(st.inicialDoCadastro).toEqual({ nome: "Ana Exemplo", telefone: "5511900000000" });
  // Fechar sem cadastrar não mexe na venda; o cadastro aberto à mão nasce vazio.
  await act(async () => { st.closeNewCustomer(); });
  expect(itens()).toEqual([[LINHA, 1]]);
  await act(async () => { st.openNewCustomer(); });
  expect(st.inicialDoCadastro).toBeNull();
});

test("já tem cadastro com aquele telefone: liga, sem abrir cadastro", async () => {
  (globalThis as any).__clientes = [{ id: "c9", name: "Ana Maria Exemplo", phone: "(11) 90000-0000" }];
  await montar(); await vender(RESERVA);
  expect(st.selectedCustomerId).toBe("c9");
  expect(st.showNewCustomer).toBe(false);
});

test("venda já em nome de outra pessoa: não troca, só avisa", async () => {
  await montar();
  await act(async () => { st.selectCustomer("c1", "Bia Exemplo", null); });
  await vender(RESERVA);
  expect(st.selectedCustomerId).toBe("c1");
  expect(st.showNewCustomer).toBe(false);
  expect(toast.info).toHaveBeenCalledWith("A venda continua em nome de Bia Exemplo.");
});

test("tamanho que saiu de venda, peça de outra loja e falta de conexão: avisa e nada entra", async () => {
  await montar();
  expect(await vender({ ...RESERVA, variant_id: "sumiu" })).toBe(false);
  expect(await vender({ ...RESERVA, produto: { ...RESERVA.produto, id: "de-outra" }, peca_em: "Loja Centro" })).toBe(false);
  expect((toast.error as jest.Mock).mock.calls[1][0]).toContain("Loja Centro");
  mockVariantes.mockRejectedValueOnce({ isNetworkError: true });
  expect(await vender(RESERVA)).toBe(false);
  expect(itens()).toEqual([]); expect(st.reserva!.noCarrinho).toEqual([]);
});

test("última unidade separada num pedido: pergunta antes, e só liga a reserva se vender", async () => {
  (globalThis as any).__estadoAuth.user = { id: "u-1", is_staff: true };
  await montar();
  await vender({ ...RESERVA, produto: { id: BLUSA.id, nome: BLUSA.name, foto: null }, variant_id: null });
  expect(st.avisoReserva).toBeTruthy();
  expect(itens()).toEqual([]); expect(st.reserva!.noCarrinho).toEqual([]);
  await act(async () => { st.venderReservado(); });
  expect(itens()).toEqual([[BLUSA.id, 1]]); expect(st.reserva!.noCarrinho).toEqual(["r1"]);
  (globalThis as any).__estadoAuth.user = { id: "u-1", is_staff: false };
});

test("condicional da reserva: segura o leitor, não mexe no carrinho e só marca depois de guardada", async () => {
  await montar();
  await act(async () => { await st.reserva!.abrirCondicional(RESERVA); });
  const dc = st.condicionalDaReserva!;
  expect(dc.doCaixa).toMatchObject({ daReserva: true, cliente: null, novoCliente: { nome: "Ana Exemplo", tel: "5511900000000" }, linhas: [{ productId: LINHA, qty: 1 }] });
  expect(st.scannerListening).toBe(false); expect(st.janelaAberta).toBe(true);
  expect(itens()).toEqual([]); expect(mockCondicional).not.toHaveBeenCalled();
  await act(async () => { dc.onCriada({ id: "cond-1", numero_exibicao: "C-1", items: [{}] }); });
  expect(mockCondicional).toHaveBeenCalledWith("co-1", "r1");
  expect(st.condicionalDaReserva).toBeNull();
});

test("fechou a condicional sem guardar: a reserva continua como estava", async () => {
  await montar();
  await act(async () => { await st.reserva!.abrirCondicional(RESERVA); });
  await act(async () => { st.condicionalDaReserva!.onClose(); });
  expect(mockCondicional).not.toHaveBeenCalled();
  expect(st.scannerListening).toBe(true);
});

test("a folha das reservas aberta segura o leitor e os atalhos", async () => {
  await montar();
  expect([st.scannerListening, st.janelaAberta]).toEqual([true, false]);
  await act(async () => { st.reserva!.aoAbrirFolha(true); });
  expect([st.scannerListening, st.janelaAberta]).toEqual([false, true]);
});

test("a confirmação de Entregar o mimo (cartão fidelidade) também", async () => {
  await montar();
  await act(async () => { st.aoEntregarMimo(true); });
  expect([st.scannerListening, st.janelaAberta]).toEqual([false, true]);
  await act(async () => { st.aoEntregarMimo(false); });
  expect([st.scannerListening, st.janelaAberta]).toEqual([true, false]);
});

test("na demonstração e em Todas as lojas não há cartão nem consulta", async () => {
  (globalThis as any).__estadoAuth.isDemo = true; await montar();
  expect(st.reserva).toBeNull();
  Object.assign((globalThis as any).__estadoAuth, { isDemo: false, consolidatedView: true }); await montar();
  expect(st.reserva).toBeNull();
});

describe("vender uma peça reservada pelo link", () => {
  const daqui = 60 * 60_000;
  const reservas = (...rs: any[]) => { (globalThis as any).__reservas = { prazo_horas: 24, pode_mudar_prazo: true, itens: rs.map(([id, nome, produto, variante]: any[]) => ({ ...RESERVA, id, nome, vence_em: new Date(Date.now() + daqui).toISOString(), produto: { id: produto.id, nome: produto.name, foto: null }, variant_id: variante || null })) }; };
  const BOLSA = { id: "77777777-7777-4777-8777-777777777777", name: "Bolsa Pequena", price: 99.9, stock: 1, unit: "un", linkReservedQty: 1, linkReservedByVariant: {} };
  const SAIA = { ...VESTIDO, id: "88888888-8888-4888-8888-888888888888", name: "Saia Plissada", linkReservedQty: 1, linkReservedByVariant: { vM: 1 } };
  const com = (...p: any[]) => { (globalThis as any).__produtos = p; };
  const tocarNa = (p: any) => act(async () => { st.handleAddProduct(p); });
  const frase = () => { const d = (st.avisoReserva as any)?.doLink; return d ? `${d.quem} ${d.estoque}` : null; };

  test("no toque da grade, com o nome, e sem a trava do Pedido", async () => {
    com(BOLSA); reservas(["r1", "Ana Exemplo", BOLSA]); await montar();
    expect(st.reservaLiberada).toBe(false);
    await tocarNa(BOLSA);
    expect(frase()).toBe("Ana reservou esta peça pelo link. Só tem 1 no estoque.");
    expect(itens()).toEqual([]); expect([st.scannerListening, st.janelaAberta]).toEqual([false, true]);
    await act(async () => { st.venderReservado(); });
    expect(itens()).toEqual([[BOLSA.id, 1]]); expect(st.reserva!.noCarrinho).toEqual([]);
  });

  test("duas pessoas; e a reserva que não está na lista desta loja, sem nome", async () => {
    const duas = { ...BOLSA, stock: 2, linkReservedQty: 2 };
    com(duas); reservas(["r1", "Ana", duas], ["r2", "Bia", duas]); await montar(); await tocarNa(duas);
    expect(frase()).toBe("2 pessoas reservaram esta peça pelo link. Só tem 2 no estoque.");
    await act(async () => { st.naoVenderReservado(); });
    reservas(); await tocarNa({ ...BOLSA });
    expect(frase()).toBe("Esta peça está reservada pelo link. Só tem 1 no estoque.");
  });

  test("ainda sobra: entra direto, e pergunta só quando passa do livre", async () => {
    const tres = { ...BOLSA, stock: 3 };
    com(tres); reservas(["r1", "Ana", tres]); await montar();
    await tocarNa(tres); await tocarNa(tres); expect(st.avisoReserva).toBeNull();
    await tocarNa(tres); expect(frase()).toContain("Só tem 3 no estoque."); expect(itens()).toEqual([[tres.id, 2]]);
  });

  test("na escolha do tamanho: só no tamanho reservado", async () => {
    com(SAIA); reservas(["r1", "Ana", SAIA, "vM"]); await montar();
    await tocarNa(SAIA); await act(async () => { st.handleVariantSelected({ id: "vP", label: "P", price: 10, stock: 1 }); });
    expect(st.avisoReserva).toBeNull(); expect(itens()).toEqual([[SAIA.id + "__vP", 1]]);
    await tocarNa(SAIA); await act(async () => { st.handleVariantSelected({ id: "vM", label: "M", price: 10, stock: 1 }); });
    expect(frase()).toBe("Ana reservou esta peça pelo link. Só tem 1 no estoque.");
  });

  test("no bipe achado no servidor: produto e etiqueta da variação", async () => {
    com(); reservas(); await montar();
    mockScan.mockResolvedValueOnce({ match: "exact", source: "barcode", product: { id: "p-bipe", name: "Cinto", price: 59.9, stock_qty: 1, link_reserved_qty: 1, link_reserved_by_variant: {}, variants: [] } });
    await act(async () => { await st.handleScan("7891234567890"); });
    expect(frase()).toBe("Esta peça está reservada pelo link. Só tem 1 no estoque.");
    await act(async () => { st.naoVenderReservado(); });
    mockScan.mockResolvedValueOnce({ match: "exact", source: "variant_barcode", variant_id: "vG", variant_link_reserved_qty: 1, effective_price: 10, product: { id: "p-etiqueta", name: "Short", price: 10 } });
    await act(async () => { await st.handleScan("7891234567891"); });
    await act(async () => { st.handleVariantSelected({ id: "vG", label: "G", price: 10, stock: 1 }); });
    expect(st.avisoReserva).toMatchObject({ nome: "Short", estoque: 1, reservado: 1 }); expect(itens()).toEqual([]);
  });

  test("no + e na quantidade digitada do carrinho", async () => {
    const duas = { ...BOLSA, stock: 2 };
    com(duas, SAIA); reservas(["r1", "Ana", duas], ["r2", "Bia", SAIA, "vM"]); await montar();
    await tocarNa(duas); expect(st.avisoReserva).toBeNull();
    await act(async () => { st.cartProps.onInc(duas.id); });
    expect(frase()).toBe("Ana reservou esta peça pelo link. Só tem 2 no estoque."); expect(itens()).toEqual([[duas.id, 1]]);
    await act(async () => { st.venderReservado(); }); expect(itens()).toEqual([[duas.id, 2]]);
    await act(async () => { st.cartProps.onDec(duas.id); }); expect(st.avisoReserva).toBeNull();
    await act(async () => { st.cartProps.onSetQty(duas.id, 2); }); expect(frase()).toContain("Ana");
    await act(async () => { st.naoVenderReservado(); }); expect(itens()).toEqual([[duas.id, 1]]);
    // Com tamanho, o estoque é o que o seletor leu.
    await tocarNa(SAIA); await act(async () => { st.handleVariantSelected({ id: "vM", label: "M", price: 10, stock: 2 }); });
    expect(st.avisoReserva).toBeNull();
    await act(async () => { st.cartProps.onInc(SAIA.id + "__vM"); }); expect(frase()).toBe("Bia reservou esta peça pelo link. Só tem 2 no estoque.");
  });

  test("Virar venda não pergunta pela própria reserva; pergunta quando há outra e falta", async () => {
    const r = (id: string, nome: string) => ({ ...RESERVA, id, nome, produto: { id: BOLSA.id, nome: BOLSA.name, foto: null }, variant_id: null });
    com(BOLSA); reservas(["r1", "Ana", BOLSA]); await montar();
    await vender(r("r1", "Ana")); expect(st.avisoReserva).toBeNull(); expect(itens()).toEqual([[BOLSA.id, 1]]);
    // A da Ana já está no carrinho e sai da conta: só a da Bia pergunta.
    const duas = { ...BOLSA, stock: 1, linkReservedQty: 2 };
    com(duas); reservas(["r1", "Ana", duas], ["r2", "Bia", duas]); await montar();
    await tocarNa(duas); expect(frase()).toBe("Bia reservou esta peça pelo link. Só tem 1 no estoque.");
    await act(async () => { st.naoVenderReservado(); });
    await vender(r("r2", "Bia")); expect(st.avisoReserva).toBeNull(); expect(st.reserva!.noCarrinho).toEqual(["r1", "r2"]);
  });

  test("Virar venda com outra reserva da mesma peça e uma unidade só: pergunta, e só liga se vender", async () => {
    const duas = { ...BOLSA, linkReservedQty: 2 };
    com(duas); reservas(["r1", "Ana", duas], ["r2", "Bia", duas]); await montar();
    await vender({ ...RESERVA, id: "r2", nome: "Bia", produto: { id: duas.id, nome: duas.name, foto: null }, variant_id: null });
    expect(frase()).toBe("Ana reservou esta peça pelo link. Só tem 1 no estoque."); expect(st.reserva!.noCarrinho).toEqual([]);
    await act(async () => { st.venderReservado(); }); expect(st.reserva!.noCarrinho).toEqual(["r2"]);
  });

  test("pedido e link juntos: soma os dois; só o pedido já faz faltar, o texto dele", async () => {
    (globalThis as any).__estadoAuth.user = { id: "u-1", is_staff: true };
    const p = { ...BOLSA, stock: 2, reservedQty: 1, reservedByVariant: {} };
    com(p, BLUSA); reservas(["r1", "Ana", p]); await montar();
    await tocarNa(p); expect(frase()).toBe("Ana reservou esta peça pelo link. Só tem 2 no estoque.");
    await act(async () => { st.naoVenderReservado(); });
    await tocarNa(BLUSA); expect(st.avisoReserva).toBeTruthy(); expect(frase()).toBeNull();
    (globalThis as any).__estadoAuth.user = { id: "u-1", is_staff: false };
  });

  test("função desligada (sem os campos): toque, + e Virar venda de sempre", async () => {
    const sem = { id: BOLSA.id, name: BOLSA.name, price: 99.9, stock: 1, unit: "un" };
    com(sem); reservas(["r1", "Ana", sem]); await montar();
    await tocarNa(sem); await act(async () => { st.cartProps.onInc(sem.id); });
    expect(st.avisoReserva).toBeNull(); expect(itens()).toEqual([[sem.id, 2]]);
  });
});
