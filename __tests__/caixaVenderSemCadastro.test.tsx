// ============================================================
// Vender sem cadastrar: a tela do Caixa (30/12/2026)
//   1. chave desligada: a tela não ganha nada, no computador e no celular
//   2. sem nenhum produto: valor, forma de pagamento e "Cobrar" ali mesmo
//   3. com produtos: o botão junto da busca abre a linha e fecha com Esc
//   4. o leitor de código nunca escreve no valor nem no nome
// ============================================================
import React from "react";

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { createRoot } = require("react-dom/client");
const act = (React as any).act as (fn: () => void | Promise<void>) => Promise<void>;

jest.mock("@/components/Icon", () => ({ Icon: () => null }));
jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: () => null, default: () => null }));
jest.mock("@/components/RequireCompanyScope", () => ({ RequireCompanyScope: ({ children }: any) => children }));
const mockPush = jest.fn();
jest.mock("expo-router", () => ({ router: { setParams: jest.fn() }, useRouter: () => ({ push: mockPush }), useLocalSearchParams: () => ({}) }));
jest.mock("@/stores/auth", () => ({ useAuthStore: () => ({ company: { id: "empresa-1" }, isDemo: false, trialEndsAt: null }) }));
jest.mock("@/hooks/usePdvSettings", () => ({ usePdvSettings: () => ({ settings: {} }) }));
jest.mock("@/utils/muroDeAssinatura", () => ({ semAssinatura: () => false, avisoDeAtraso: () => null, estadoDaLoja: () => ({}), temCaixaVivo: () => true }));
jest.mock("@/components/screens/pdv/CartPanel", () => {
  const R = jest.requireActual("react");
  return { CartPanel: R.forwardRef((_p: any, _r: any) => R.createElement("div", { "data-testid": "carrinho" })) };
});
jest.mock("@/components/screens/pdv/PdvModals", () => ({ PdvModals: () => null }));
jest.mock("@/components/screens/pdv/EntregaModal", () => ({ EntregaModal: () => null }));
jest.mock("@/components/screens/pdv/NovaVendedoraModal", () => ({ NovaVendedoraModal: () => null }));
jest.mock("@/components/ConviteDeAvisos", () => ({ ConviteDeAvisos: () => require("react").createElement("div", { "data-testid": "convite-de-avisos" }) }));
jest.mock("@/components/volta/FaixaDaManha", () => ({ FaixaDaManha: () => null }));
jest.mock("@/components/screens/pdv/AvisoAssine", () => ({ AvisoAssine: () => null }));
jest.mock("@/components/screens/pdv/CaixaBackdrop", () => ({ CaixaBackdrop: () => null }));
jest.mock("@/components/screens/pdv/MerchantLogo", () => ({ MerchantLogo: () => null, useMerchantBrand: () => ({}) }));
jest.mock("@/components/screens/pdv/ScannerStatusChip", () => ({ ScannerStatusChip: () => null }));
jest.mock("@/components/screens/pdv/SaleComplete", () => ({ SaleComplete: () => null }));
jest.mock("@/components/screens/pdv/WarrantyBox", () => ({ WarrantyBox: () => null }));
jest.mock("@/components/screens/pdv/CaixaButton", () => {
  const R = jest.requireActual("react");
  return { CaixaButton: () => R.createElement("div", { "data-testid": "botao-do-caixa" }) };
});
jest.mock("@/components/matcon/IndicadoPorChip", () => ({ IndicadoPorChip: () => null, IndicadoPorPontos: () => null }));
jest.mock("@/components/screens/pdv/AvisoVendaRecuperada", () => ({ AvisoVendaRecuperada: () => null }));
jest.mock("@/components/screens/pdv/CategoryChips", () => ({ CategoryChips: () => require("react").createElement("div", { "data-testid": "filtro" }) }));
jest.mock("@/components/screens/pdv/ActionToolbar", () => {
  const R = jest.requireActual("react");
  const Nada = R.forwardRef(() => null);
  return { ActBarcode: () => require("react").createElement("div", { "data-testid": "digitar-codigo" }), ActPerson: Nada, ActCoupon: Nada, ActTroca: () => null, ActMais: Nada };
});
let mockModulos = new Set(["pdv", "estoque"]);
jest.mock("@/hooks/useVisibleModules", () => ({ useVisibleModules: () => mockModulos }));
let mockFoto = false;
jest.mock("@/components/manda-foto/useMandaFoto", () => ({ useMandaFoto: () => ({ data: { ligado: mockFoto } }) }));
const mockAbrirFoto = jest.fn();
jest.mock("@/utils/abrirMandaFoto", () => ({ abrirMandaFoto: (...a: any[]) => mockAbrirFoto(...a) }));
let mockSt: any;
jest.mock("@/hooks/usePdvState", () => ({ usePdvState: () => mockSt }));

import CaixaScreen from "@/app/(tabs)/pdv";
import { OCIOSO_MS, CONFIRMA_OCIOSO_MS } from "@/utils/leituraRapida";

const P = (id: string) => ({ id, name: "Produto " + id, price: 10, stock: 5, unit: "un" });
const onScan = jest.fn(); const onPay = jest.fn(); const adicionar = jest.fn(); const cobrar = jest.fn();
const sc = (vazio: boolean) => ({ vazio, adicionar, cobrar });

function estado(extra: Record<string, any> = {}) {
  const { cartProps, ...resto } = extra;
  const produtos = extra.products || [P("a"), P("b")];
  return {
    company: { id: "empresa-1", name: "Loja" }, isDemo: false, isNegocioPlus: true, clientesEnabled: true,
    vp: { compact: false, sm: false, xxl: false }, wide: true,
    caixaEnabled: false, sessaoAtiva: null, isAberto: true, caixaLoading: false, invalidateCaixa: jest.fn(), openCaixaModal: jest.fn(),
    employees: [], autoEmitNfce: false, scannerListening: true, lastScannedCode: null,
    query: "", setQuery: jest.fn(), cat: "all", setCat: jest.fn(), showOutOfStock: false, setShowOutOfStock: jest.fn(),
    categories: [], outOfStockCount: 0, paginated: produtos, page: 1, totalPages: 1, filteredTotal: produtos.length, goTo: jest.fn(), qtyById: {},
    selectedCustomerId: null, selectedCustomerName: null, crediarioEnabled: false,
    couponApplied: null, setCouponApplied: jest.fn(), clearCoupon: jest.fn(),
    activeSellerValue: null, activeCustomerValue: null, customerOptions: [], customerRecentCount: 0, pickCustomerWithPhone: jest.fn(),
    sellerPickerRef: { current: null }, customerPickerRef: { current: null },
    handleScan: jest.fn(), handleSearchSubmit: jest.fn(), handleAddProduct: jest.fn(), handleVariantSelected: jest.fn(), handleValidateCoupon: jest.fn(),
    selectEmployee: jest.fn(), setSellerName: jest.fn(),
    cartProps: { items: [], payMethods: [], subtotal: 0, onScan, onPay, ...cartProps }, cartHeadRef: { current: null }, orderLabel: "Nova venda",
    referral: { active: false }, totalFinal: 0, payment: "pix", nadaNaVenda: true, isProcessing: false,
    requiredHints: [], products: produtos, customers: [], lastSale: null,
    matconEnabled: false, cardPriceOn: false, gridCardPrice: () => null, productCols: 4, cartWidth: 380,
    openTroca: jest.fn(), vendaRecuperada: null, comandas: {},
    condicionalDoCaixa: { ativo: false, visible: false, guardada: null },
    ...resto,
  };
}

let host: HTMLDivElement; let root: any;
const um = (id: string) => host.querySelector(`[data-testid="${id}"]`) as any;
async function tela(extra: Record<string, any> = {}) {
  mockSt = estado(extra);
  await act(async () => { root.render(<CaixaScreen />); });
}
async function escrever(id: string, v: string) {
  const campo = um(id);
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(campo, v);
    campo.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
const clicar = (id: string) => act(async () => { um(id).click(); });
const tecla = async (id: string, key: string) => {
  const ev = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
  await act(async () => { um(id).dispatchEvent(ev); });
  return ev;
};

beforeEach(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  jest.clearAllMocks();
  mockModulos = new Set(["pdv", "estoque"]); mockFoto = false;
  host = document.createElement("div"); document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(async () => { await act(async () => { root.unmount(); }); host.remove(); });

const NOVOS = ["caixa-sem-produtos", "pdv-vender-sem-cadastro", "linha-sem-cadastro", "sem-cadastro-valor"];

describe("chave desligada", () => {
  for (const wide of [true, false]) {
    for (const products of [[P("a")], []]) {
      test(`${wide ? "computador" : "celular"}, ${products.length ? "com" : "sem"} produto: nada novo, e servidor antigo dá a mesma tela`, async () => {
        await tela({ wide, products, semCadastro: null });
        for (const id of NOVOS) expect(um(id)).toBeNull();
        expect(um("carrinho")).toBeTruthy();
        const desligada = host.innerHTML;
        await tela({ wide, products });
        expect(host.innerHTML).toBe(desligada);
      });
    }
  }
});

describe("loja sem nenhum produto", () => {
  const vazio = { products: [], semCadastro: sc(true) };

  test("celular: só o valor na tela, com os textos aprovados", async () => {
    await tela({ ...vazio, wide: false, caixaEnabled: true });
    expect(um("carrinho")).toBeNull();
    expect(um("botao-do-caixa")).toBeTruthy();
    for (const t of ["Nenhum produto ainda", "Caixa", "Estoque vazio. Dá para vender mesmo assim.", "Valor da venda", "O que foi (se quiser)", "Forma de pagamento", "Cobrar", "Cadastrar um produto"]) {
      expect(host.textContent).toContain(t);
    }
    expect(um("sem-cadastro-nome").placeholder).toBe("Ex.: vestido");
    expect(um("sem-cadastro-foto")).toBeNull();
  });

  test("computador: o carrinho continua ao lado", async () => {
    await tela(vazio);
    expect(um("caixa-sem-produtos")).toBeTruthy();
    expect(um("carrinho")).toBeTruthy();
    expect(um("pdv-vender-sem-cadastro")).toBeNull();
  });

  test("computador: sem o convite, o filtro e \"Digitar código\"; com produto, os três continuam", async () => {
    const pecas = ["convite-de-avisos", "filtro", "digitar-codigo"];
    await tela(vazio);
    for (const id of pecas) expect(um(id)).toBeNull();
    await tela({ products: [P("a")], semCadastro: sc(false) });
    for (const id of pecas) expect(um(id)).toBeTruthy();
  });

  test("cobra com o valor e o nome; sem nome vai null", async () => {
    await tela({ ...vazio, wide: false });
    await escrever("sem-cadastro-valor", "129");
    expect(um("sem-cadastro-cobrar").textContent).toContain("Cobrar R$ 129,00");
    await escrever("sem-cadastro-nome", "  vestido  azul ");
    await clicar("sem-cadastro-cobrar");
    expect(cobrar).toHaveBeenCalledWith({ nome: "vestido azul", valor: 129 });
    expect(um("sem-cadastro-valor").value).toBe("");
    await escrever("sem-cadastro-valor", "45,5");
    await clicar("sem-cadastro-cobrar");
    expect(cobrar).toHaveBeenLastCalledWith({ nome: null, valor: 45.5 });
  });

  test("sem valor não cobra e diz o que falta", async () => {
    await tela(vazio);
    await clicar("sem-cadastro-cobrar");
    expect(cobrar).not.toHaveBeenCalled();
    expect(um("sem-cadastro-falta").textContent).toBe("Digite o valor da venda.");
    await escrever("sem-cadastro-valor", "0");
    await clicar("sem-cadastro-cobrar");
    expect(cobrar).not.toHaveBeenCalled();
  });

  test("com a venda sendo gravada, o segundo toque não faz nada", async () => {
    await tela({ ...vazio, isProcessing: true });
    await escrever("sem-cadastro-valor", "10");
    await clicar("sem-cadastro-cobrar");
    expect(cobrar).not.toHaveBeenCalled();
  });

  test("teclado: Enter no valor vai para o nome, Enter no nome cobra", async () => {
    await tela(vazio);
    await escrever("sem-cadastro-valor", "80");
    await tecla("sem-cadastro-valor", "Enter");
    expect(document.activeElement).toBe(um("sem-cadastro-nome"));
    await tecla("sem-cadastro-nome", "Enter");
    expect(cobrar).toHaveBeenCalledWith({ nome: null, valor: 80 });
  });

  test("forma de pagamento: cartão é crédito até dizer que é débito", async () => {
    await tela(vazio);
    expect(um("sem-cadastro-credito")).toBeNull();
    await clicar("sem-cadastro-cartao");
    expect(onPay).toHaveBeenLastCalledWith("cartao");
    await tela({ ...vazio, payment: "cartao" });
    await clicar("sem-cadastro-debito");
    expect(onPay).toHaveBeenLastCalledWith("debito");
    await clicar("sem-cadastro-dinheiro");
    expect(onPay).toHaveBeenLastCalledWith("dinheiro");
  });

  test("desconto, dividir ou mais itens: vai para o carrinho; com itens, quem cobra é ele", async () => {
    await tela({ ...vazio, wide: false });
    await escrever("sem-cadastro-valor", "100");
    await clicar("sem-cadastro-mais");
    expect(adicionar).toHaveBeenCalledWith({ nome: null, valor: 100 });
    await tela({ ...vazio, wide: false, nadaNaVenda: false });
    expect(um("carrinho")).toBeTruthy();
    expect(um("sem-cadastro-pix")).toBeNull();
    await escrever("sem-cadastro-valor", "20");
    expect(um("sem-cadastro-cobrar").textContent).toBe("Adicionar à venda");
    await clicar("sem-cadastro-cobrar");
    expect(adicionar).toHaveBeenLastCalledWith({ nome: null, valor: 20 });
    expect(cobrar).not.toHaveBeenCalled();
  });

  test("falta algo que a loja exige (vendedora, caixa fechado): o resto da tela aparece", async () => {
    await tela({ ...vazio, wide: false, requiredHints: [{ key: "seller", label: "Vendedora obrigatória" }] });
    expect(um("carrinho")).toBeTruthy();
  });

  test("cadastrar e mandar foto só para quem mexe no Estoque; foto só quando a loja tem", async () => {
    mockFoto = true;
    await tela(vazio);
    await clicar("sem-cadastro-foto");
    expect(mockAbrirFoto).toHaveBeenCalled();
    await clicar("sem-cadastro-cadastrar");
    expect(mockPush).toHaveBeenCalled();
    mockModulos = new Set(["pdv"]);
    await tela(vazio);
    expect(um("sem-cadastro-cadastrar")).toBeNull();
    expect(um("sem-cadastro-foto")).toBeNull();
  });
});

describe("loja com produtos", () => {
  for (const wide of [true, false]) {
    test(`${wide ? "computador" : "celular"}: abre, adiciona e fecha`, async () => {
      await tela({ wide, semCadastro: sc(false) });
      expect(um("caixa-sem-produtos")).toBeNull();
      expect(um("linha-sem-cadastro")).toBeNull();
      await clicar("pdv-vender-sem-cadastro");
      await escrever("sem-cadastro-valor", "1.290,00");
      await escrever("sem-cadastro-nome", "vestido");
      await clicar("sem-cadastro-adicionar");
      expect(adicionar).toHaveBeenCalledWith({ nome: "vestido", valor: 1290 });
      expect(um("linha-sem-cadastro")).toBeNull();
      expect(um("carrinho")).toBeTruthy();
    });
  }

  test("Esc fecha só a linha; os atalhos do Caixa não veem a tecla", async () => {
    await tela({ semCadastro: sc(false) });
    await clicar("pdv-vender-sem-cadastro");
    const fora = jest.fn(); document.addEventListener("keydown", fora);
    await tecla("sem-cadastro-valor", "Escape");
    document.removeEventListener("keydown", fora);
    expect(um("linha-sem-cadastro")).toBeNull();
    expect(fora).not.toHaveBeenCalled();
  });

  test("o que procurou e não achou já vem no nome; código de barras não", async () => {
    await tela({ semCadastro: sc(false), query: "vestido longo", filteredTotal: 0, paginated: [] });
    await clicar("pdv-vender-sem-cadastro");
    expect(um("sem-cadastro-nome").value).toBe("vestido longo");
    await clicar("sem-cadastro-fechar");
    await tela({ semCadastro: sc(false), query: "7891234567895", filteredTotal: 0, paginated: [] });
    await clicar("pdv-vender-sem-cadastro");
    expect(um("sem-cadastro-nome").value).toBe("");
  });
});

describe("leitor de código com o cursor nos campos", () => {
  let agora = 1_000_000;
  beforeEach(() => { jest.useFakeTimers(); agora = 1_000_000; jest.spyOn(Date, "now").mockImplementation(() => agora); });
  afterEach(() => { jest.useRealTimers(); jest.restoreAllMocks(); });
  async function bipar(id: string, codigo: string, passo: number, fim?: "Enter") {
    for (const ch of [...codigo, ...(fim ? [fim] : [])]) {
      const ev = new KeyboardEvent("keydown", { key: ch, bubbles: true, cancelable: true });
      Object.defineProperty(ev, "timeStamp", { value: agora });
      await act(async () => { um(id).dispatchEvent(ev); });
      if (!ev.defaultPrevented && ch.length === 1) await escrever(id, um(id).value + ch);
      agora += passo;
    }
  }
  const cenas: [string, any, boolean][] = [["sem produto", { products: [], semCadastro: sc(true) }, false], ["com produto", { semCadastro: sc(false) }, true]];
  for (const [nome, extra, abrir] of cenas) {
    for (const campo of ["sem-cadastro-valor", "sem-cadastro-nome"]) {
      test(`${nome}: bipe em ${campo} vai para a venda e o campo não muda`, async () => {
        await tela(extra);
        if (abrir) await clicar("pdv-vender-sem-cadastro");
        await bipar(campo, "7891234567895", 8, "Enter");
        await act(async () => { jest.advanceTimersByTime(OCIOSO_MS + CONFIRMA_OCIOSO_MS + 10); });
        expect(onScan).toHaveBeenCalledWith("7891234567895");
        expect(um(campo).value).toBe("");
        expect(cobrar).not.toHaveBeenCalled();
        expect(adicionar).not.toHaveBeenCalled();
      });
    }
  }
  for (const [nome, extra, abrir] of cenas) {
    test(`${nome}: leitura lenta demais para o detector não vira venda, e o campo se limpa`, async () => {
      await tela(extra);
      if (abrir) await clicar("pdv-vender-sem-cadastro");
      await bipar("sem-cadastro-valor", "78912345", 400);
      expect(um("sem-cadastro-valor").value).toBe("78912345");
      await clicar(abrir ? "sem-cadastro-adicionar" : "sem-cadastro-cobrar");
      expect(cobrar).not.toHaveBeenCalled();
      expect(adicionar).not.toHaveBeenCalled();
      expect(um("sem-cadastro-valor").value).toBe("");
      expect(um("sem-cadastro-falta")).toBeTruthy();
    });
  }
  test("gente digitando o valor continua digitando", async () => {
    await tela({ products: [], semCadastro: sc(true) });
    await bipar("sem-cadastro-valor", "129", 180);
    await act(async () => { jest.advanceTimersByTime(600); });
    expect(um("sem-cadastro-valor").value).toBe("129");
    expect(onScan).not.toHaveBeenCalled();
  });
});
