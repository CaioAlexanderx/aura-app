// ============================================================
// "Cobrar no Caixa" na ordem do carro (29/12/2026, QA qa-me-01 e qa-me-02):
// o Caixa aberto por /pdv?ordem=<id>. usePdvState e useCart de verdade, rede
// mockada (mesmos mocks de caixaProdutoNaNfse.test.tsx). Dados inventados.
//   1. cliente e itens entram sozinhos e a venda leva a ordem;
//   2. o endereço fica limpo e abrir de novo não lança duas vezes;
//   3. ordem já cobrada, ou fora da retirada: avisa e não lança;
//   4. venda começada: pergunta antes, e "Ficar na venda" não mexe em nada;
//   5. a mesma peça em dois serviços não some do valor;
//   6. outra frente não faz a consulta.
// ============================================================
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: () => null, default: () => null }));
jest.mock("expo-secure-store", () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));
let mockSegment = "mecanica";
jest.mock("@/stores/auth", () => {
  const estado = () => ({ company: { id: "co-1", plan: "negocio", segment: mockSegment }, user: { id: "u-1" }, isDemo: false, companyLogo: null });
  const useAuthStore = Object.assign(
    (sel?: (s: any) => any) => (typeof sel === "function" ? sel(estado()) : estado()),
    { getState: () => estado(), setState: () => {}, subscribe: () => () => {} },
  );
  return { useAuthStore };
});
jest.mock("@/components/Toast", () => ({ toast: { error: jest.fn(), success: jest.fn(), info: jest.fn(), warning: jest.fn() } }));
const mockBodies: any[] = [];
const mockInvalidate = jest.fn();
jest.mock("@tanstack/react-query", () => {
  const qc = {
    invalidateQueries: (...a: any[]) => mockInvalidate(...a), setQueryData: jest.fn(),
    fetchQuery: (o: any) => o.queryFn(),
  };
  return {
    useQuery: () => ({ data: undefined, isLoading: false }),
    useQueryClient: () => qc,
    useMutation: () => ({
      mutate: (body: any, cb: any) => {
        mockBodies.push(body);
        cb?.onSuccess?.({ sale: { id: "venda-1", sale_number: 7, customer_id: body.customer_id } });
      },
      mutateAsync: jest.fn(),
    }),
  };
});
let mockRota: any = {};
const mockSetParams = jest.fn((p: any) => { mockRota = { ...mockRota, ...p }; });
jest.mock("expo-router", () => ({
  useLocalSearchParams: () => mockRota,
  router: { setParams: (p: any) => mockSetParams(p), push: jest.fn() },
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), setParams: jest.fn() }),
  usePathname: () => "/pdv",
}));
let mockCarregando = false;
jest.mock("@/hooks/useProducts", () => ({ useProducts: () => ({ products: [], isLoading: mockCarregando }) }));
jest.mock("@/hooks/useCustomers", () => ({ useCustomers: () => ({ customers: [] }) }));
jest.mock("@/hooks/usePdvSettings", () => ({
  usePdvSettings: () => ({ settings: { os_enabled: true }, isLoading: false, invalidate: jest.fn() }),
  validateSaleAgainstSettings: () => ({ ok: true, missing: [] }),
}));
jest.mock("@/hooks/useCategories", () => ({ useCategories: () => ({ flattened: [] }) }));
jest.mock("@/hooks/useCaixa", () => ({ useCaixa: () => ({ sessaoAtiva: null, isAberto: true, isLoading: false, invalidate: jest.fn() }) }));
jest.mock("@/hooks/useGlobalBarcodeScanner", () => ({ useGlobalBarcodeScanner: () => {} }));
jest.mock("@/hooks/useCompanyProfile", () => ({ useCompanyProfile: () => null }));
jest.mock("@/hooks/useMatconQuote", () => ({ useMatconQuote: () => ({}) }));
jest.mock("@/hooks/useMatconReferral", () => ({ useMatconReferral: () => ({ clear: () => {} }) }));
jest.mock("@/hooks/useOrcamentoNoCaixa", () => ({ useOrcamentoNoCaixa: () => {}, chaveDoOrcamento: () => null }));
jest.mock("@/hooks/useComandaNoCaixa", () => ({ useComandaNoCaixa: () => ({}) }));
jest.mock("@/hooks/useIndiceDePecas", () => ({ useIndiceDePecas: () => ({ ligado: false, indice: { montadoras: [], pecas: new Map() } }) }));
jest.mock("@/components/screens/pdv/ComandasAbertasPanel", () => ({ useComandasAbertas: () => ({ comandas: [] }) }));
jest.mock("@/components/screens/pdv/flyToCart", () => ({ flyToCart: jest.fn() }));
jest.mock("@/services/nfceApi", () => ({ nfceApi: {} }));
jest.mock("@/services/creditApi", () => ({ creditApi: {} }));
jest.mock("@/services/warrantiesApi", () => ({ warrantiesApi: {} }));
const mockGet = jest.fn();
jest.mock("@/services/serviceOrdersApi", () => ({ serviceOrdersApi: { get: (...a: any[]) => mockGet(...a) } }));
jest.mock("@/services/api", () => ({
  request: jest.fn(),
  companiesApi: { variants: jest.fn() },
  pdvApi: { scan: jest.fn(), createSale: jest.fn() },
  couponsApi: {},
  employeesApi: { list: jest.fn() },
}));
jest.mock("@/services/pdvApi", () => ({ pdvApi: { scan: jest.fn() } }));

import React from "react";
import renderer, { act } from "react-test-renderer";
import { usePdvState } from "@/hooks/usePdvState";
import { toast } from "@/components/Toast";

const OS = "77777777-7777-4777-8777-777777777777";
const PECA = "11111111-1111-4111-8111-111111111111";
const ORDEM = { id: OS, os_number: 214, status: "pronta", etapa_veiculo: "pronto_retirada", kind: "veiculo", sale_id: null, customer_id: "cli-1", customer_name: "Cliente Teste", customer_phone: "11900000000" };
const ITENS = [
  { description: "Troca das pastilhas", quantity: 1, unit_price: 260, product_id: null, unit: "srv", nota_fiscal: "nfse" },
  { description: "Pastilha dianteira", quantity: 1, unit_price: 185, product_id: PECA },
];
const resposta = (order: any = {}, itens: any[] = ITENS) => ({ order: { ...ORDEM, ...order }, items: [], caixa: { itens, avisos: [] } });

let st: ReturnType<typeof usePdvState>;
function Harness() { st = usePdvState(); return null; }
let tree: renderer.ReactTestRenderer;
async function abrir(rota: any) {
  mockRota = rota;
  await act(async () => { tree = renderer.create(<Harness />); });
}
async function irPara(rota: any) {
  mockRota = rota;
  await act(async () => { tree.update(<Harness />); });
  await act(async () => { tree.update(<Harness />); });
}
const itens = () => st.cartProps.items.map((i: any) => [i.name, i.qty, i.price]);

beforeEach(() => {
  jest.clearAllMocks();
  mockBodies.length = 0;
  mockSegment = "mecanica";
  mockCarregando = false;
  mockGet.mockResolvedValue(resposta());
  try { localStorage.clear(); sessionStorage.clear(); } catch {}
});
afterEach(() => { act(() => { tree.unmount(); }); });

test("1. abre com o cliente e os itens da ordem, e a venda leva a ordem", async () => {
  await abrir({ ordem: OS });
  expect(mockGet).toHaveBeenCalledWith("co-1", OS);
  expect(itens()).toEqual([["Troca das pastilhas", 1, 260], ["Pastilha dianteira", 1, 185]]);
  expect(st.selectedCustomerId).toBe("cli-1");
  expect(st.selectedCustomerName).toBe("Cliente Teste");
  expect(st.ordensNaVenda).toEqual([OS]);
  expect(toast.success).toHaveBeenCalledWith("Ordem 214 no carrinho");

  act(() => { st.cartProps.onPay("pix"); });
  mockInvalidate.mockClear();
  act(() => { st.handleFinalize(); });
  expect(mockBodies[0]).toMatchObject({ customer_id: "cli-1", service_order_ids: [OS] });
  // a ficha e a caixa do cliente leem a ordem de novo
  expect(mockInvalidate).toHaveBeenCalledWith({ queryKey: ["service-order"] });
  expect(mockInvalidate).toHaveBeenCalledWith({ queryKey: ["carros-no-caixa"] });
});

test("1b. no celular, a tela rola até o carrinho", async () => {
  const antes = window.innerWidth;
  (window as any).innerWidth = 390;
  await abrir({});
  const rolar = jest.fn();
  (st.cartHeadRef as any).current = { scrollIntoView: rolar };
  await irPara({ ordem: OS });
  await act(async () => { await new Promise((ok) => setTimeout(ok, 250)); });
  (window as any).innerWidth = antes;
  expect(rolar).toHaveBeenCalledTimes(1);
});

test("2. o endereço fica limpo, e abrir de novo com a ordem no carrinho só avisa", async () => {
  await abrir({ ordem: OS });
  expect(mockSetParams).toHaveBeenCalledWith({ ordem: undefined });
  await irPara({ ordem: "undefined" });
  expect(mockGet).toHaveBeenCalledTimes(1);
  await irPara({ ordem: OS });
  expect(toast.info).toHaveBeenCalledWith("A ordem 214 já está no carrinho.");
  expect(itens()).toEqual([["Troca das pastilhas", 1, 260], ["Pastilha dianteira", 1, 185]]);
});

test("3. já cobrada, ou fora da retirada: avisa e não lança", async () => {
  mockGet.mockResolvedValue(resposta({ sale_id: "venda-9" }));
  await abrir({ ordem: OS });
  expect(toast.info).toHaveBeenCalledWith("A ordem 214 já foi cobrada.");
  expect(itens()).toEqual([]);
  await irPara({});
  mockGet.mockResolvedValue(resposta({ status: "em_execucao" }));
  await irPara({ ordem: OS });
  expect(toast.info).toHaveBeenCalledWith("A ordem 214 não está pronta para cobrar. Abra a ordem para conferir.");
  expect(itens()).toEqual([]);
});

test("4. com uma venda começada, pergunta antes de limpar", async () => {
  await abrir({});
  act(() => { st.handleAddProduct({ id: "p-1", name: "Aditivo", price: 30, stock_qty: 5, unit: "un" } as any); });
  await irPara({ ordem: OS });
  expect(st.ordemNoCaixa.pergunta).toEqual({ numero: "214" });
  expect(st.janelaAberta).toBe(true);
  expect(itens()).toEqual([["Aditivo", 1, 30]]);

  act(() => { st.ordemNoCaixa.ficar(); });
  expect(st.ordemNoCaixa.pergunta).toBeNull();
  expect(itens()).toEqual([["Aditivo", 1, 30]]);
  expect(st.ordensNaVenda).toEqual([]);

  await irPara({});
  await irPara({ ordem: OS });
  act(() => { st.ordemNoCaixa.confirmar(); });
  expect(itens()).toEqual([["Troca das pastilhas", 1, 260], ["Pastilha dianteira", 1, 185]]);
  expect(st.ordensNaVenda).toEqual([OS]);
});

test("5. a mesma peça em dois serviços: mesmo preço soma, outro preço vira outra linha", async () => {
  mockGet.mockResolvedValue(resposta({}, [
    { description: "Abraçadeira", quantity: 2, unit_price: 5, product_id: PECA },
    { description: "Abraçadeira", quantity: 3, unit_price: 5, product_id: PECA },
    { description: "Abraçadeira", quantity: 1, unit_price: 4, product_id: PECA },
  ]));
  await abrir({ ordem: OS });
  expect(itens()).toEqual([["Abraçadeira", 5, 5], ["Abraçadeira", 1, 4]]);
  act(() => { st.cartProps.onPay("pix"); });
  act(() => { st.handleFinalize(); });
  expect(mockBodies[0].items.map((i: any) => [i.product_id, i.quantity, i.unit_price])).toEqual([[PECA, 5, 5], [PECA, 1, 4]]);
  expect(mockBodies[0].service_order_ids).toEqual([OS]);
});

test("6. enquanto o catálogo carrega, espera; outra frente nem consulta", async () => {
  mockCarregando = true;
  await abrir({ ordem: OS });
  expect(itens()).toEqual([]);
  mockCarregando = false;
  await irPara({ ordem: OS });
  expect(itens()).toHaveLength(2);
  act(() => { tree.unmount(); });

  mockGet.mockClear();
  mockSegment = "varejo";
  try { localStorage.clear(); sessionStorage.clear(); } catch {}
  await abrir({ ordem: OS });
  expect(mockGet).not.toHaveBeenCalled();
  expect(itens()).toEqual([]);
});
