// ============================================================
// Vale-presente no Caixa: leitura (bipe, busca, código digitado), a caixa do
// carrinho, o painel de vender/usar, a linha do carrinho e o "Mais…".
// Harness do usePdvState: o mesmo de __tests__/bipeCodigoCurto.test.tsx.
// Códigos inventados.
// ============================================================
import React from "react";
import renderer from "react-test-renderer";

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { createRoot } = require("react-dom/client") as { createRoot: (el: Element) => Root };
type Root = { render: (n: React.ReactNode) => void; unmount: () => void };
const act = (React as any).act as (fn: () => any) => Promise<void>;

jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: () => null, default: () => null }));
jest.mock("expo-secure-store", () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));
const mockAuth: any = { company: { id: "co-1", plan: "negocio" }, user: { id: "u-1" }, isDemo: false, consolidatedView: false, companyLogo: null };
jest.mock("@/stores/auth", () => ({
  useAuthStore: Object.assign(
    (sel?: (s: any) => any) => (typeof sel === "function" ? sel(mockAuth) : mockAuth),
    { getState: () => mockAuth, setState: () => {}, subscribe: () => () => {} },
  ),
}));
jest.mock("@/components/Toast", () => ({ toast: { error: jest.fn(), success: jest.fn(), info: jest.fn(), warning: jest.fn() } }));
jest.mock("@tanstack/react-query", () => ({
  useQuery: () => ({ data: undefined, isLoading: false }),
  useQueryClient: () => ({ invalidateQueries: jest.fn(), setQueryData: jest.fn(), getQueryData: jest.fn() }),
  useMutation: (cfg: any) => ({
    mutate: (body: any, cbs: any) => {
      Promise.resolve().then(() => cfg.mutationFn(body))
        .then((r: any) => { cfg.onSuccess?.(r); cbs?.onSuccess?.(r); }, (e: any) => { cbs?.onError?.(e); });
    },
    mutateAsync: jest.fn(),
  }),
}));
jest.mock("expo-router", () => ({
  useLocalSearchParams: () => ({}),
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), setParams: jest.fn() }),
  usePathname: () => "/pdv",
}));
const mockProdutos = [
  { id: "vestido", name: "Vestido", price: 91.9, stock: 5, stock_qty: 5, barcode: "7890000000011", is_active: true },
  { id: "sapato", name: "Sapato", price: 60, stock: 5, stock_qty: 5, barcode: "HJKM5678", is_active: true },
];
jest.mock("@/hooks/useProducts", () => ({ useProducts: () => ({ products: mockProdutos }) }));
jest.mock("@/hooks/useCustomers", () => ({ useCustomers: () => ({ customers: [] }) }));
let mockSettings: any = {};
jest.mock("@/hooks/usePdvSettings", () => ({
  usePdvSettings: () => ({ settings: mockSettings, isLoading: false, invalidate: jest.fn() }),
  validateSaleAgainstSettings: () => ({ ok: true, missing: [] }),
}));
jest.mock("@/hooks/useCategories", () => ({ useCategories: () => ({ flattened: [] }) }));
jest.mock("@/hooks/useCaixa", () => ({ QUERY_KEY: "caixa", useCaixa: () => ({ sessaoAtiva: null, isAberto: true, isLoading: false, invalidate: jest.fn() }) }));
const mockLeitor: { onScan: ((c: string) => void) | null } = { onScan: null };
jest.mock("@/hooks/useGlobalBarcodeScanner", () => ({ useGlobalBarcodeScanner: (o: any) => { mockLeitor.onScan = o.onScan; } }));
jest.mock("@/hooks/useCompanyProfile", () => ({ useCompanyProfile: () => null }));
jest.mock("@/hooks/useMatconQuote", () => ({ useMatconQuote: () => ({}) }));
jest.mock("@/hooks/useMatconReferral", () => ({ useMatconReferral: () => ({ clear: jest.fn() }) }));
jest.mock("@/hooks/useOrcamentoNoCaixa", () => ({ useOrcamentoNoCaixa: () => {}, chaveDoOrcamento: () => null }));
jest.mock("@/hooks/useComandaNoCaixa", () => ({ useComandaNoCaixa: () => ({}) }));
jest.mock("@/components/screens/pdv/ComandasAbertasPanel", () => ({ useComandasAbertas: () => ({ comandas: [] }) }));
jest.mock("@/components/screens/pdv/flyToCart", () => ({ flyToCart: jest.fn() }));
jest.mock("@/components/screens/pdv/MerchantLogo", () => ({ MerchantLogo: () => null, useMerchantBrand: () => ({ logoUrl: null, name: "Loja", initial: "L" }) }));
jest.mock("@/services/nfceApi", () => ({ nfceApi: {} }));
jest.mock("@/services/creditApi", () => ({ creditApi: {} }));
jest.mock("@/services/warrantiesApi", () => ({ warrantiesApi: {} }));
const mockScan = jest.fn((..._a: any[]) => Promise.resolve({ match: "none" } as any));
const mockCreateSale = jest.fn((..._a: any[]) => Promise.resolve({ sale: { id: "v1", sale_number: 1 } }));
const mockRequest = jest.fn();
jest.mock("@/services/api", () => ({
  companiesApi: { variants: jest.fn(() => Promise.resolve({ variants: [] })) },
  pdvApi: { scan: (...a: any[]) => mockScan(...a), createSale: (...a: any[]) => mockCreateSale(...a) },
  couponsApi: {}, employeesApi: { list: jest.fn() },
  request: (...a: any[]) => mockRequest(...a), BASE_URL: "",
}));
jest.mock("@/services/pdvApi", () => ({ pdvApi: { scan: (...a: any[]) => mockScan(...a) } }));

import { usePdvState } from "@/hooks/usePdvState";
import { toast } from "@/components/Toast";
import { CartPanel } from "@/components/screens/pdv/CartPanel";
import { ValePresenteBox } from "@/components/screens/pdv/ValePresenteBox";
import { ValePresentePainel } from "@/components/screens/pdv/ValePresentePainel";
import { ACT_LABELS, ActMais, ActVale, ladoDoPopover } from "@/components/screens/pdv/ActionToolbar";
import { __zerarParaTestes } from "@/utils/vendaGuardada";

const VALE = { codigo: "VP-ABCD-2345", qr: "AURA-VALE:ABCD2345", valor_inicial: 100, saldo: 100, para_quem: "Marina", valido_ate: "2099-12-22", vencido: false };
const recusa = (status: number, data: any) => Promise.reject(Object.assign(new Error(data.error || ""), { status, data }));

let host: HTMLDivElement;
let root: Root;
let st: ReturnType<typeof usePdvState>;
function Caixa() { st = usePdvState(); return null; }
async function esperar() { await act(async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); }); }
async function abrir() { await act(async () => { root.render(<Caixa />); }); await esperar(); }
async function bipar(c: string) { await act(async () => { mockLeitor.onScan!(c); }); await esperar(); }

beforeEach(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  try { window.localStorage.clear(); } catch { /* sem storage */ }
  __zerarParaTestes();
  jest.clearAllMocks();
  mockSettings = {};
  mockAuth.isDemo = false; mockAuth.consolidatedView = false;
  mockRequest.mockImplementation(() => Promise.resolve({ vale_presente: VALE }));
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(async () => { await act(async () => { root.unmount(); }); host.remove(); });

describe("ler o vale no Caixa", () => {
  test("QR com o carrinho vazio: fica lido e se aplica no primeiro item", async () => {
    await abrir();
    await bipar("AURA-VALE:ABCD2345");
    expect(mockScan).not.toHaveBeenCalled();
    expect(mockRequest.mock.calls[0][0]).toBe("/companies/co-1/pdv/vale-presente/ABCD2345");
    expect(st.vale!.lidos).toMatchObject([{ codigo: "VP-ABCD-2345", usado: 0 }]);
    expect(st.vale!.carrinhoVazio).toBe(true);
    await bipar("7890000000011");
    expect(st.vale!.lidos[0]).toMatchObject({ usado: 91.9, maximo: 91.9 });
    expect(st.vale!.aPagar).toBe(0);
    expect(st.cartProps.todaNoVale).toBe(true);
    await act(async () => { st.handleFinalize(); }); await esperar();
    expect(mockCreateSale.mock.calls[0][1].payments[0]).toMatchObject({ method: "vale_presente", value: 91.9, codigo: "VP-ABCD-2345" });
  });

  test("leitor com layout trocado e a busca com VP-", async () => {
    await abrir();
    await bipar("AURA/VALEÇABCD2345");
    expect(st.vale!.lidos).toHaveLength(1);
    await act(async () => { await st.handleSearchSubmit("vp-abcd-2345"); }); await esperar();
    expect(st.vale!.lidos).toHaveLength(1);
    expect(st.query).toBe("");
    expect(mockScan).not.toHaveBeenCalled();
  });

  test("código solto: produto primeiro; sem produto, o vale; sem vale, a busca de sempre", async () => {
    await abrir();
    await bipar("HJKM5678");
    expect(mockRequest).not.toHaveBeenCalled();
    expect(st.displayItems).toHaveLength(1);
    await bipar("ABCD2345");
    expect(st.vale!.lidos).toHaveLength(1);
    mockRequest.mockImplementation(() => recusa(404, { code: "VALE_NAO_ENCONTRADO" }));
    await bipar("WXYZ7654");
    expect(st.vale!.aviso).toBeNull();
    expect((toast.error as jest.Mock).mock.calls[0][0]).toContain("Não achei produto");
  });

  test("vencido: só entra com 'Aceitar mesmo assim'", async () => {
    mockRequest.mockImplementation(() => Promise.resolve({ vale_presente: { ...VALE, valido_ate: "2026-12-10", vencido: true } }));
    await abrir();
    await bipar("AURA-VALE:ABCD2345");
    expect(st.vale!.lidos).toHaveLength(0);
    expect(st.vale!.aviso!.tipo).toBe("vencido");
    await act(async () => { st.vale!.aceitar(); });
    await bipar("7890000000011");
    await act(async () => { st.handleFinalize(); }); await esperar();
    expect(mockCreateSale.mock.calls[0][1].payments[0].aceitar_vencido).toBe(true);
  });

  test("recusas e sem internet viram aviso, e o carrinho fica", async () => {
    await abrir();
    await bipar("7890000000011");
    for (const [erro, tipo] of [
      [{ status: 409, data: { code: "VALE_DE_OUTRA_LOJA", loja: "Loja B" } }, "outra_loja"],
      [{ status: 409, data: { code: "VALE_SEM_SALDO", usado_em: "2026-12-02" } }, "sem_saldo"],
      [{ status: 404, data: { code: "VALE_NAO_ENCONTRADO" } }, "nao_encontrado"],
      [{ status: 0, isNetworkError: true, code: "network", data: null }, "sem_internet"],
    ] as const) {
      mockRequest.mockImplementation(() => Promise.reject(erro));
      await bipar("AURA-VALE:ABCD2345");
      expect(st.vale!.aviso!.tipo).toBe(tipo);
      expect(st.displayItems).toHaveLength(1);
    }
  });

  test("a venda recusada por saldo lê o vale de novo", async () => {
    await abrir();
    await bipar("AURA-VALE:ABCD2345");
    await bipar("7890000000011");
    mockCreateSale.mockImplementationOnce(() => recusa(422, { code: "VALE_SALDO_INSUFICIENTE", error: "Saldo menor.", saldo: 10 }));
    mockRequest.mockImplementation(() => Promise.resolve({ vale_presente: { ...VALE, saldo: 10 } }));
    await act(async () => { st.handleFinalize(); }); await esperar(); await esperar();
    expect(st.vale!.lidos[0]).toMatchObject({ saldo: 10, usado: 10 });
    expect(st.vale!.aPagar).toBe(81.9);
    expect(st.displayItems).toHaveLength(1);
  });

  test("sem botão em 'Todas as lojas' e no demo; desligado só tira o vender", async () => {
    mockAuth.consolidatedView = true;
    await abrir();
    expect(st.vale).toBeNull();
    mockAuth.consolidatedView = false; mockAuth.isDemo = true;
    await abrir();
    expect(st.vale).toBeNull();
    mockAuth.isDemo = false; mockSettings = { vale_presente_enabled: false };
    await abrir();
    expect(st.vale!.podeVender).toBe(false);
    mockSettings = {};
    await abrir();
    expect(st.vale!.podeVender).toBe(true);
  });

  test("limpar tira tudo", async () => {
    await abrir();
    await act(async () => { st.vale!.vender({ valor: 100, paraQuem: null }); });
    await bipar("AURA-VALE:ABCD2345");
    await bipar("7890000000011");
    await act(async () => { st.cartProps.onClear(); });
    expect(st.nadaNaVenda).toBe(true);
    expect(st.vale!.lidos).toHaveLength(0);
  });
});

// ── Componentes ─────────────────────────────────────────────
const textos = (t: renderer.ReactTestRenderer) => JSON.stringify(t.toJSON());
function base(extra: any = {}): any {
  return {
    podeVender: true, validoAte: "2027-12-22", vender: jest.fn(() => true), carrinhoVazio: false, aPagar: 0, aviso: null, consultando: false,
    lidos: [], ler: jest.fn(() => Promise.resolve("lido")), aceitar: jest.fn(), fecharAviso: jest.fn(), tirar: jest.fn(), mudar: jest.fn(), ...extra,
  };
}
const lido = (extra: any = {}) => ({ codigo: "VP-ABCD-2345", saldo: 100, paraQuem: "Marina", validoAte: "2027-12-22", usado: 91.9, maximo: 91.9, ...extra });
async function montar(el: React.ReactElement) {
  let t!: renderer.ReactTestRenderer;
  await act(async () => { t = renderer.create(el); });
  return t;
}
const porId = (t: renderer.ReactTestRenderer, id: string) => t.root.findAll((n) => n.props.testID === id && (n.props.onPress || n.props.onChangeText))[0];

describe("a caixa do carrinho", () => {
  test("cobre tudo, cobre parte e só lido", async () => {
    let t = await montar(<ValePresenteBox vale={base({ lidos: [lido()] })} />);
    expect(textos(t)).toContain("R$ 100,00 de saldo · Para Marina");
    expect(textos(t)).toContain("O vale-presente paga a venda toda");
    expect(textos(t)).toContain("Fica R$ 8,10 no vale-presente");
    t = await montar(<ValePresenteBox vale={base({ lidos: [lido({ usado: 100, maximo: 100 })], aPagar: 49.9 })} />);
    expect(textos(t)).toContain("Falta pagar R$ 49,90");
    expect(textos(t)).not.toContain("Fica R$");
    t = await montar(<ValePresenteBox vale={base({ carrinhoVazio: true, lidos: [lido({ usado: 0, maximo: 0 })] })} />);
    expect(textos(t)).toContain("Vale-presente lido");
    expect(textos(t)).toContain("R$ 100,00 de saldo · válido até 22/12/2027");
    expect(textos(t)).not.toContain("Quanto usar");
  });

  test("quanto usar: grava com teto; vazio volta ao que valia", async () => {
    const vale = base({ lidos: [lido()] });
    const t = await montar(<ValePresenteBox vale={vale} />);
    const campo = () => porId(t, "vale-presente-valor");
    await act(async () => { campo().props.onChangeText("40"); });
    await act(async () => { campo().props.onBlur(); });
    expect(vale.mudar).toHaveBeenLastCalledWith("VP-ABCD-2345", 40, 91.9);
    await act(async () => { campo().props.onChangeText("500"); });
    await act(async () => { campo().props.onBlur(); });
    expect(vale.mudar).toHaveBeenLastCalledWith("VP-ABCD-2345", 91.9, 91.9);
    await act(async () => { campo().props.onChangeText(""); });
    await act(async () => { campo().props.onBlur(); });
    expect(vale.mudar).toHaveBeenCalledTimes(2);
    expect(campo().props.value).toBe("91,90");
  });

  test("avisos com o texto do mockup", async () => {
    const com = async (aviso: any) => textos(await montar(<ValePresenteBox vale={base({ aviso: { ...aviso, noPainel: false } })} />));
    const ano = new Date().getFullYear();
    expect(await com({ tipo: "vencido", vale: { ...VALE, saldo: 60, valido_ate: ano + "-01-10" } })).toContain("Este vale-presente venceu em 10/01/" + ano);
    expect(await com({ tipo: "outra_loja", loja: "Loja B" })).toContain("Este vale-presente é da loja Loja B");
    expect(await com({ tipo: "sem_internet" })).toContain("Vale-presente precisa de internet");
    // O do painel não se repete no carrinho.
    expect((await montar(<ValePresenteBox vale={base({ aviso: { tipo: "nao_encontrado", noPainel: true } })} />)).toJSON()).toBeNull();
  });
});

describe("o painel e a barra", () => {
  test("vender: valor do atalho, outro valor e o nome", async () => {
    const vale = base(); const pronto = jest.fn();
    const t = await montar(<ValePresentePainel vale={vale} onDone={pronto} />);
    expect(textos(t)).toContain("Válido até 22/12/2027. O saldo não volta em dinheiro.");
    await act(async () => { porId(t, "vale-presente-colocar").props.onPress(); });
    expect(vale.vender).not.toHaveBeenCalled();
    await act(async () => { porId(t, "vale-presente-valor-100").props.onPress(); });
    await act(async () => { porId(t, "vale-presente-para-quem").props.onChangeText(" Marina "); });
    await act(async () => { porId(t, "vale-presente-colocar").props.onPress(); });
    expect(vale.vender).toHaveBeenLastCalledWith({ valor: 100, paraQuem: "Marina" });
    expect(pronto).toHaveBeenCalledTimes(1);
    await act(async () => { porId(t, "vale-presente-valor-outro").props.onPress(); });
    await act(async () => { porId(t, "vale-presente-outro-valor").props.onChangeText("75,50"); });
    await act(async () => { porId(t, "vale-presente-colocar").props.onPress(); });
    expect(vale.vender).toHaveBeenLastCalledWith({ valor: 75.5, paraQuem: "Marina" });
  });

  test("usar: lê e fecha; recusado fica com o aviso; sem vender, só o usar", async () => {
    const vale = base({ podeVender: false }); const pronto = jest.fn();
    let t = await montar(<ValePresentePainel vale={vale} onDone={pronto} />);
    expect(porId(t, "vale-presente-aba-vender")).toBeUndefined();
    await act(async () => { porId(t, "vale-presente-codigo").props.onChangeText("abcd2345"); });
    await act(async () => { porId(t, "vale-presente-ler").props.onPress(); });
    expect(vale.ler).toHaveBeenCalledWith("abcd2345", { noPainel: true });
    expect(pronto).toHaveBeenCalledTimes(1);
    t = await montar(<ValePresentePainel vale={base({ podeVender: false, aviso: { tipo: "nao_encontrado", noPainel: true } })} onDone={pronto} />);
    expect(textos(t)).toContain("Não achamos este vale-presente");
  });

  test("no computador é um botão; no celular, uma linha do Mais…; sem internet, desligados", async () => {
    let t = await montar(<ActVale vale={base()} onScan={jest.fn()} />);
    await act(async () => { porId(t, "caixa-acao-vale-presente").props.onPress(); });
    expect(textos(t)).toContain("Colocar no carrinho");
    t = await montar(<ActVale vale={base()} onScan={jest.fn()} semInternet />);
    await act(async () => { porId(t, "caixa-acao-vale-presente").props.onPress(); });
    expect(textos(t)).not.toContain("Colocar no carrinho");
    expect(textos(t)).toContain("Precisa de internet");
    const mais = async (vale: any, semInternet = false) => {
      let ref: any = null;
      const m = await montar(<ActMais ref={(r: any) => { ref = r; }} coupon={null} onCouponChange={jest.fn()} onValidateCoupon={jest.fn() as any} onTroca={jest.fn()} onScan={jest.fn()} vale={vale} semInternet={semInternet} />);
      await act(async () => { ref.abrir(); });
      return m;
    };
    t = await mais(base());
    expect(textos(t)).toContain("Vender ou usar um vale");
    await act(async () => { porId(t, "mais-vale-presente").props.onPress(); });
    expect(textos(t)).toContain("Colocar no carrinho");
    expect(textos(await mais(null))).not.toContain("Vale-presente");
    expect(ACT_LABELS.mais.longo).toBe("Mais ações do caixa: cupom, troca ou devolução e vale-presente");
    const seta = (m: any) => m.root.findAll((n: any) => n.type === "Icon" && n.props.name === "chevron_right").length;
    expect(seta(await mais(base()))).toBe(1);
    expect(seta(await mais(base(), true))).toBe(0);
  });
});

test("o painel da barra abre para o lado em que cabe (1366 px: não fica embaixo do carrinho)", () => {
  const botao = (left: number, fim: number) => ({ getBoundingClientRect: () => ({ left }), parentElement: { getBoundingClientRect: () => ({ right: fim }) } });
  expect(ladoDoPopover(botao(832, 954))).toBe("right");
  expect(ladoDoPopover(botao(832, 1400))).toBe("left");
  expect(ladoDoPopover(null)).toBe("left");
});

describe("a linha no carrinho", () => {
  const props = (extra: any) => ({
    items: [], subtotal: 0, discountAmount: 0, total: 100, itemCount: 0, activePay: "pix",
    payMethods: [{ key: "pix", label: "PIX", icon: "dollar" }, { key: "crediario", label: "Crediário", icon: "dollar" }],
    onPay: jest.fn(), onInc: jest.fn(), onDec: jest.fn(), onRemove: jest.fn(), onClear: jest.fn(), onFinalize: jest.fn(),
    cpfNaNota: "", onCpfNaNotaChange: jest.fn(), discountType: "%", setDiscountType: jest.fn(), discountValue: "", setDiscountValue: jest.fn(), clearDiscount: jest.fn(),
    vales: { linhas: [{ id: "a", valor: 100, detalhe: "Para Marina · válido até 22/12/2027" }], total: 100, onRemove: jest.fn(), onChange: jest.fn() }, ...extra,
  }) as any;
  test("só vale: selo, sem desconto, CPF nem Crediário, e dá para finalizar", async () => {
    const p = props({});
    const t = await montar(<CartPanel {...p} />);
    const tela = textos(t);
    expect(tela).toContain("não é produto");
    expect(tela).toContain("Para Marina · válido até 22/12/2027");
    expect(tela).not.toContain("Carrinho vazio");
    expect(tela).not.toContain("CPF na nota");
    expect(tela).not.toContain("Crediário");
    expect(t.root.findAll((n) => n.props.testID === "desconto-campo")).toHaveLength(0);
    const finalizar = t.root.findAll((n) => n.props.onPress === p.onFinalize)[0];
    expect(finalizar.props.disabled).toBe(false);
    await act(async () => { porId(t, "carrinho-vale-presente-tirar").props.onPress(); });
    expect(p.vales.onRemove).toHaveBeenCalledWith("a");
  });
  test("o valor se edita com o lápis do produto: acompanha a digitação, fora da regra volta, travado na gravação", async () => {
    const p = props({});
    const comEstado = () => { const [valor, setValor] = React.useState(100); p.vales.onChange = mudou.mockImplementation((_i: string, v: number) => setValor(v));
      return <CartPanel {...p} vales={{ ...p.vales, total: valor, linhas: [{ ...p.vales.linhas[0], valor }] }} />; };
    const mudou = jest.fn();
    const t = await montar(React.createElement(comEstado));
    const abrir = () => act(async () => { porId(t, "carrinho-vale-presente-valor").props.onPress(); });
    const digitar = (v: string) => act(async () => { porId(t, "carrinho-vale-presente-campo").props.onChangeText(v); });
    const sair = () => act(async () => { porId(t, "carrinho-vale-presente-campo").props.onBlur(); });
    await abrir();
    expect(porId(t, "carrinho-vale-presente-campo").props.value).toBe("100,00");
    await digitar("150,5");
    expect(mudou).toHaveBeenLastCalledWith("a", 150.5);
    await sair();
    expect(textos(t)).toContain("R$ 150,50");
    // Vazio, zero ou acima do máximo da venda: volta ao que era.
    for (const ruim of ["", "0", "999999999"]) {
      await abrir(); await digitar("1"); await digitar(ruim); await sair();
      expect(mudou).toHaveBeenLastCalledWith("a", 150.5);
    }
    const travado = await montar(<CartPanel {...props({ isProcessing: true })} />);
    expect(porId(travado, "carrinho-vale-presente-valor").props.disabled).toBe(true);
  });
  test("a venda toda no vale: sem formas de pagamento", async () => {
    const item = { productId: "p", productBaseId: "p", name: "Vestido", price: 91.9, qty: 1 };
    const tela = textos(await montar(<CartPanel {...props({ vales: null, items: [item], subtotal: 91.9, total: 91.9, todaNoVale: true })} />));
    expect(tela).not.toContain("Crediário");
    expect(tela).toContain("Vale-presente");
  });
});
