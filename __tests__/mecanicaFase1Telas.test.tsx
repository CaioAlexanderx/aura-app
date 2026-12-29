// ============================================================
// Mecânica e Autopeças, fase 1 (19/12/2026): as telas.
//
// O que este arquivo trava:
//   1. Caixa, "Carros deste cliente": "Pôr no carrinho" lança caixa.itens
//      (mão de obra e feito fora com 'srv'/'nfse', peça do cliente fora) e
//      mostra os avisos de nota ANTES de cobrar; OsActions entrega o carro;
//   2. ficha da OS: "Começar o serviço" travado sem aprovação, com o texto;
//      os avisos de nota; a linha do serviço como no mockup;
//   3. lista de veículos: sem RENAVAM/chassi, abre a ficha pelo id, a
//      placa nunca vai para a URL nem para a consulta;
//   4. ficha do veículo: RENAVAM e chassi aparecem só aqui; histórico.
// Dados inventados.
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";

jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), info: jest.fn(), error: jest.fn() } }));
const mockPush = jest.fn();
jest.mock("expo-router", () => ({
  router: { push: (...a: any[]) => mockPush(...a), replace: jest.fn(), back: jest.fn() },
  useLocalSearchParams: () => mockParams,
}));
var mockParams: any = {};
var mockAuth: any = { company: { id: "loja-1", segment: "mecanica" }, consolidatedView: false };
jest.mock("@/stores/auth", () => ({ useAuthStore: Object.assign((sel?: any) => (typeof sel === "function" ? sel(mockAuth) : mockAuth), { getState: () => mockAuth }) }));
var mockSettings: any = { os_enabled: true };
jest.mock("@/hooks/usePdvSettings", () => ({ usePdvSettings: () => ({ settings: mockSettings }) }));
var mockLargura = 1440;
jest.mock("@/hooks/useViewport", () => ({ useViewport: () => ({ wide: mockLargura >= 1024, width: mockLargura }) }));
jest.mock("@/hooks/useProducts", () => ({ useProducts: () => ({ products: [] }) }));
jest.mock("@/hooks/useIndiceDePecas", () => ({ useIndiceDePecas: () => ({ ligado: false, indice: { montadoras: [], pecas: new Map() } }) }));
jest.mock("@/services/api", () => ({ request: jest.fn(), employeesApi: { list: jest.fn() }, BASE_URL: "" }));

// react-query simulado: cada tela recebe o dado pela primeira chave.
var mockDados: Record<string, any> = {};
const mockInvalidate = jest.fn();
const mockQueryFns: Record<string, any> = {};
jest.mock("@tanstack/react-query", () => ({
  useQuery: (o: any) => {
    mockQueryFns[o.queryKey[0]] = o.queryFn;
    return { data: mockDados[o.queryKey[0]], isLoading: false, isError: false, refetch: jest.fn() };
  },
  useQueryClient: () => ({ invalidateQueries: mockInvalidate, setQueryData: jest.fn() }),
}));

const mockGet = jest.fn();
const mockEtapa = jest.fn().mockResolvedValue({});
const mockSetStatus = jest.fn().mockResolvedValue({});
jest.mock("@/services/serviceOrdersApi", () => ({
  serviceOrdersApi: {
    get: (...a: any[]) => mockGet(...a),
    etapa: (...a: any[]) => mockEtapa(...a),
    setStatus: (...a: any[]) => mockSetStatus(...a),
    approve: jest.fn().mockResolvedValue({}),
    putServicos: jest.fn(),
    list: jest.fn(),
  },
  printOs: jest.fn(),
}));
const mockListar = jest.fn().mockResolvedValue({ veiculos: [] });
jest.mock("@/services/veiculosApi", () => ({
  veiculosApi: {
    listar: (...a: any[]) => mockListar(...a),
    listarConsolidado: jest.fn(),
    ficha: jest.fn(),
    catalogo: jest.fn(),
  },
}));

import { CarrosDoClienteBox } from "@/components/screens/pdv/CarrosDoClienteBox";
import { OsActions } from "@/components/screens/pdv/OsActions";
import { FichaDaOs } from "@/components/screens/os/veiculo/FichaDaOs";
import { ListaDeVeiculos } from "@/components/screens/veiculos/ListaDeVeiculos";
import { FichaDoVeiculo, tituloDaOrdem } from "@/components/screens/veiculos/FichaDoVeiculo";
import { fmtData } from "@/utils/veiculos";
import { toast } from "@/components/Toast";

const porId = (t: renderer.ReactTestRenderer, id: string) => t.root.findAll((n: any) => n.props?.testID === id && n.props.onPress)[0];
const tem = (t: renderer.ReactTestRenderer, id: string) => t.root.findAll((n: any) => n.props?.testID === id).length > 0;
const textoDe = (inst: any) => Array.from(new Set(inst.findAll((n: any) => typeof n.props?.children === "string").map((n: any) => n.props.children))).join("");
function textoDaInstancia(n: any): string {
  return typeof n === "string" ? n : (n.children || []).map(textoDaInstancia).join("");
}
function texto(node: any): string {
  if (node == null) return "";
  if (typeof node === "string") return node;
  if (Array.isArray(node)) return node.map(texto).join("");
  return texto(node.children);
}

const PECA_DIGITADA = "Peça digitada sem cadastro no estoque vai na nota fiscal sem NCM e a Sefaz recusa a nota. Cadastre a peça no estoque (com NCM) antes de cobrar no Caixa.";
const ORDEM_PRONTA = {
  id: "os-carro-1", os_number: 214, status: "pronta", kind: "veiculo", etapa_veiculo: "pronto_retirada",
  equipment_model: "Onix 1.0 LT 2020", equipment_serial: "XYZ9K88", estimated_amount: 985, sale_id: null,
  customer_id: "cli-1", reported_issue: "freio fazendo barulho", created_at: "2026-12-19T12:10:00Z",
};
const RESPOSTA = {
  order: ORDEM_PRONTA,
  items: [
    { id: "i1", kind: "servico", description: "Troca das pastilhas", quantity: 1, unit_price: 260, job_id: "j1" },
    { id: "i2", kind: "peca", description: "Pastilha dianteira", product_id: "prod-1", quantity: 1, unit_price: 185, job_id: "j1" },
    { id: "i3", kind: "peca_do_cliente", description: "Óleo", quantity: 1, unit_price: 0, job_id: "j2" },
    { id: "i4", kind: "feito_fora", description: "Alinhamento", quantity: 1, unit_price: 150, terceiro: "Oficina Parceira", job_id: "j3" },
    { id: "i5", kind: "peca", description: "Parafuso avulso", product_id: null, quantity: 4, unit_price: 2.5, job_id: "j1" },
  ],
  jobs: [
    { id: "j1", titulo: "Pastilhas e discos dianteiros", mechanic_id: "m1", mechanic_name: "Beto" },
    { id: "j2", titulo: "Troca de óleo e filtro", mechanic_id: null, mechanic_name: null },
    { id: "j3", titulo: "Alinhamento e balanceamento", mechanic_id: null, mechanic_name: null },
  ],
  veiculo: { id: "vei-1", customer_id: "cli-1", tipo: "carro", placa: "XYZ9K88", montadora: "Chevrolet", modelo: "Onix", versao: "1.0 LT", ano_fabricacao: 2019, ano_modelo: 2020, motor: "1.0", combustivel: "flex", km_atual: 62480 },
  caixa: {
    itens: [
      { item_id: "i1", description: "Troca das pastilhas", quantity: 1, unit_price: 260, product_id: null, unit: "srv", nota_fiscal: "nfse", nota: "nfse" },
      { item_id: "i2", description: "Pastilha dianteira", quantity: 1, unit_price: 185, product_id: "prod-1", nota: "nfce" },
      { item_id: "i4", description: "Alinhamento", quantity: 1, unit_price: 150, product_id: null, unit: "srv", nota_fiscal: "nfse", nota: "nfse" },
      { item_id: "i5", description: "Parafuso avulso", quantity: 4, unit_price: 2.5, product_id: null, unit: "un", nota: "nfce", sem_cadastro: true },
    ],
    avisos: [{ code: "PECA_DIGITADA_SEM_NCM", texto: PECA_DIGITADA, linhas: 1 }],
    nfce_vai_recusar: true,
  },
};

beforeEach(() => {
  jest.clearAllMocks();
  mockDados = {};
  mockAuth = { company: { id: "loja-1", segment: "mecanica" }, consolidatedView: false };
  mockSettings = { os_enabled: true };
  mockParams = {};
  mockLargura = 1440;
});

describe("Caixa: Carros deste cliente", () => {
  test("Pôr no carrinho lança caixa.itens com srv/nfse, sem a peça do cliente, e mostra o aviso de nota", async () => {
    mockDados["carros-no-caixa"] = { orders: [ORDEM_PRONTA] };
    mockGet.mockResolvedValue(RESPOSTA);
    const onLancar = jest.fn();
    let t!: renderer.ReactTestRenderer;
    act(() => { t = renderer.create(<CarrosDoClienteBox companyId="loja-1" customerId="cli-1" onLancarNoCarrinho={onLancar} />); });
    const txt = texto(t.toJSON());
    expect(txt).toContain("Carros deste cliente");
    expect(txt).toContain("Onix 1.0 LT 2020 · XYZ9K88 · pronto para retirar · R$ 985,00");
    // qa-me-09: só depois de lançar, e só quando a ordem tem peça trazida
    expect(txt).not.toContain("A peça trazida pelo cliente");
    await act(async () => { await porId(t, "carro-lancar-214").props.onPress(); });
    expect(mockGet).toHaveBeenCalledWith("loja-1", "os-carro-1");
    const [osId, linhas] = onLancar.mock.calls[0];
    expect(osId).toBe("os-carro-1");
    expect(linhas).toEqual([
      { description: "Troca das pastilhas", product_id: null, quantity: 1, unit_price: 260, unit: "srv", notaFiscal: "nfse" },
      { description: "Pastilha dianteira", product_id: "prod-1", quantity: 1, unit_price: 185 },
      { description: "Alinhamento", product_id: null, quantity: 1, unit_price: 150, unit: "srv", notaFiscal: "nfse" },
      { description: "Parafuso avulso", product_id: null, quantity: 4, unit_price: 2.5, unit: "un" },
    ]);
    // os avisos vêm com a ordem no carrinho
    mockDados["service-order"] = RESPOSTA;
    act(() => { t.update(<CarrosDoClienteBox companyId="loja-1" customerId="cli-1" noCarrinho={["os-carro-1"]} onLancarNoCarrinho={onLancar} />); });
    expect(tem(t, "carro-aviso-214")).toBe(true);
    expect(texto(t.toJSON())).toContain("Parafuso avulso: a peça não tem cadastro no estoque.");
    expect(texto(t.toJSON())).not.toMatch(/NCM|Sefaz/);
    expect(texto(t.toJSON())).toContain("A peça trazida pelo cliente não entra na cobrança.");
  });

  test("qa-me-01: ordem que já está no carrinho não é oferecida de novo, mesmo na caixa recém-aberta", () => {
    mockDados["carros-no-caixa"] = { orders: [ORDEM_PRONTA] };
    let t!: renderer.ReactTestRenderer;
    act(() => { t = renderer.create(<CarrosDoClienteBox companyId="loja-1" customerId="cli-1" noCarrinho={["os-carro-1"]} onLancarNoCarrinho={jest.fn()} />); });
    expect(tem(t, "carro-lancar-214")).toBe(false);
    expect(tem(t, "carro-lancada-214")).toBe(true);
  });

  test("qa-me-01: cobrada em outro aparelho com a lista velha na tela: avisa e não lança", async () => {
    mockDados["carros-no-caixa"] = { orders: [ORDEM_PRONTA] };
    mockGet.mockResolvedValue({ ...RESPOSTA, order: { ...ORDEM_PRONTA, sale_id: "venda-9" } });
    const onLancar = jest.fn();
    let t!: renderer.ReactTestRenderer;
    act(() => { t = renderer.create(<CarrosDoClienteBox companyId="loja-1" customerId="cli-1" onLancarNoCarrinho={onLancar} />); });
    await act(async () => { await porId(t, "carro-lancar-214").props.onPress(); });
    expect(onLancar).not.toHaveBeenCalled();
    expect(toast.info).toHaveBeenCalledWith("A ordem 214 já foi cobrada.");
  });

  test("sem carro pronto, a caixa não aparece", () => {
    mockDados["carros-no-caixa"] = { orders: [] };
    let t!: renderer.ReactTestRenderer;
    act(() => { t = renderer.create(<CarrosDoClienteBox companyId="loja-1" customerId="cli-1" onLancarNoCarrinho={jest.fn()} />); });
    expect(t.toJSON()).toBeNull();
  });

  test("OsActions (tela final) entrega o carro vinculando a venda", async () => {
    mockDados["service-orders"] = { orders: [{ ...ORDEM_PRONTA, sale_id: "venda-9" }] };
    let t!: renderer.ReactTestRenderer;
    act(() => { t = renderer.create(<OsActions companyId="loja-1" saleId="venda-9" customerId="cli-1" />); });
    expect(texto(t.toJSON())).toContain("Onix 1.0 LT 2020 · XYZ9K88");
    await act(async () => { await porId(t, "os-entregar-214").props.onPress(); });
    expect(mockSetStatus).toHaveBeenCalledWith("loja-1", "os-carro-1", "entregue", { sale_id: "venda-9" });
  });

  test("a ordem do carro que ninguém cobrou não aparece: entregar daqui a marcaria como paga", () => {
    mockDados["service-orders"] = { orders: [ORDEM_PRONTA] };
    let t!: renderer.ReactTestRenderer;
    act(() => { t = renderer.create(<OsActions companyId="loja-1" saleId="venda-9" customerId="cli-1" />); });
    expect(t.toJSON()).toBeNull();
    act(() => { t.unmount(); });

    // A venda que levou uma ordem também não oferece o conserto que ficou de fora.
    const conserto = { ...ORDEM_PRONTA, id: "os-2", os_number: 215, kind: "reparo", sale_id: null };
    mockDados["service-orders"] = { orders: [{ ...ORDEM_PRONTA, sale_id: "venda-9" }, conserto] };
    act(() => { t = renderer.create(<OsActions companyId="loja-1" saleId="venda-9" customerId="cli-1" />); });
    expect(texto(t.toJSON())).toContain("#214");
    expect(texto(t.toJSON())).not.toContain("#215");
    // Entregue, a ordem sai da lista: o conserto continua de fora.
    mockDados["service-orders"] = { orders: [conserto] };
    act(() => { t.update(<OsActions companyId="loja-1" saleId="venda-9" customerId="cli-1" />); });
    expect(t.toJSON()).toBeNull();
  });

  test("qa-me-01: a ordem que já nasceu ligada a ESTA venda continua para entregar; a de outra venda, não", async () => {
    mockDados["service-orders"] = { orders: [{ ...ORDEM_PRONTA, sale_id: "venda-9" }] };
    let t!: renderer.ReactTestRenderer;
    act(() => { t = renderer.create(<OsActions companyId="loja-1" saleId="venda-9" customerId="cli-1" />); });
    expect(texto(t.toJSON())).toContain("Ordem pronta deste cliente, já cobrada nesta venda.");
    expect(texto(t.toJSON())).not.toContain("vincula");
    await act(async () => { await porId(t, "os-entregar-214").props.onPress(); });
    expect(mockSetStatus).toHaveBeenCalledWith("loja-1", "os-carro-1", "entregue", { sale_id: "venda-9" });
    expect(toast.success).toHaveBeenLastCalledWith("Ordem 214 entregue.");
    // Entregue, ela sai da lista de prontas: fica só para reimprimir, sem frase.
    mockDados["service-orders"] = { orders: [] };
    act(() => { t.update(<OsActions companyId="loja-1" saleId="venda-9" customerId="cli-1" />); });
    expect(porId(t, "os-reimprimir-214")).toBeTruthy();
    expect(texto(t.toJSON())).not.toContain("deste cliente");
    act(() => { t.unmount(); });

    mockDados["service-orders"] = { orders: [{ ...ORDEM_PRONTA, sale_id: "venda-outra" }] };
    act(() => { t = renderer.create(<OsActions companyId="loja-1" saleId="venda-9" customerId="cli-1" />); });
    expect(t.toJSON()).toBeNull();
  });

  test("OsActions sem a Ordem de Serviço ligada não oferece o carro", () => {
    mockSettings = { os_enabled: false, otica_enabled: true };
    mockDados["service-orders"] = { orders: [ORDEM_PRONTA] };
    let t!: renderer.ReactTestRenderer;
    act(() => { t = renderer.create(<OsActions companyId="loja-1" saleId="venda-9" customerId="cli-1" />); });
    expect(t.toJSON()).toBeNull();
  });
});

describe("ficha da OS do carro", () => {
  function montar(order: any, extra: any = {}) {
    let t!: renderer.ReactTestRenderer;
    act(() => { t = renderer.create(<FichaDaOs data={{ ...RESPOSTA, ...extra, order: { ...ORDEM_PRONTA, ...order } } as any} companyId="loja-1" />); });
    return t;
  }

  test("sem aprovação: Começar o serviço travado, com o texto, e o botão da aprovação", async () => {
    const t = montar({ status: "aberta", etapa_veiculo: "aguardando_aprovacao", approved_at: null, km_entrada: 62480, customer_name: "Cliente Teste" });
    const principal = porId(t, "os-etapa-principal");
    expect(textoDe(principal)).toBe("Começar o serviço");
    expect(principal.props.disabled).toBe(true);
    expect(texto(t.toJSON())).toContain("O cliente ainda não aprovou o orçamento. Marque a aprovação antes de começar o serviço.");
    expect(tem(t, "os-aprovar")).toBe(true);
    await act(async () => { await principal.props.onPress(); });
    expect(mockEtapa).not.toHaveBeenCalled();
  });

  test("aprovado: começa o serviço pela rota da etapa", async () => {
    const t = montar({ status: "aberta", etapa_veiculo: "aguardando_aprovacao", approved_at: "2026-12-19T12:58:00Z" });
    expect(texto(t.toJSON())).toContain("Aprovado pelo cliente em 19/12 às 9h58");
    const principal = porId(t, "os-etapa-principal");
    expect(principal.props.disabled).toBe(false);
    await act(async () => { await principal.props.onPress(); });
    expect(mockEtapa).toHaveBeenCalledWith("loja-1", "os-carro-1", "em_execucao");
  });

  test("cabeçalho, etapas, serviços e avisos como no mockup", () => {
    const t = montar({ status: "em_execucao", etapa_veiculo: "aguardando_pecas", approved_at: "2026-12-19T12:58:00Z", km_entrada: 62480, customer_name: "Cliente Teste" });
    const txt = texto(t.toJSON());
    expect(txt).toContain("Entrou às 9h10 · ordem de serviço 214");
    expect(txt).toContain("Onix 1.0 LT 2020");
    expect(txt).toContain("Cliente Teste · 62.480 km");
    expect(txt).toContain("Contou: “freio fazendo barulho”");
    expect(txt).toContain("Peças R$ 195,00 · mão de obra R$ 260,00 · mecânico Beto");
    expect(txt).toContain("Óleo, peça trazida pelo cliente");
    expect(txt).toContain("Feito fora, na Oficina Parceira");
    expect(tem(t, "os-selo-aguardando-pecas")).toBe(true);
    expect(tem(t, "os-etapa-3-agora")).toBe(true);
    // sem NCM nem Sefaz (revisão do app#1592), com o nome da peça (qa-me-07)
    expect(txt).toContain("Parafuso avulso: a peça não tem cadastro no estoque. A nota fiscal desta venda fica pendente.");
    expect(txt).not.toMatch(/NCM|Sefaz/);
    expect(textoDe(porId(t, "os-etapa-principal"))).toBe("A peça chegou");
    expect(txt).not.toMatch(/RENAVAM|Chassi/);
  });
});

describe("ficha da OS do carro: revisão do app#1592", () => {
  function montar(order: any) {
    let t!: renderer.ReactTestRenderer;
    act(() => { t = renderer.create(<FichaDaOs data={{ ...RESPOSTA, order: { ...ORDEM_PRONTA, ...order } } as any} companyId="loja-1" />); });
    return t;
  }

  test("editando os serviços, a aprovação some (não aprova o orçamento antigo)", () => {
    const t = montar({ status: "aberta", etapa_veiculo: "aguardando_aprovacao", approved_at: null });
    expect(tem(t, "os-aprovar")).toBe(true);
    act(() => { porId(t, "os-editar-servicos").props.onPress(); });
    expect(tem(t, "os-aprovar")).toBe(false);
    expect(tem(t, "os-etapa-principal")).toBe(false);
  });

  test("409 (ETAPA_INVALIDA, OS_MUDOU, OS_FECHADA) recarrega a ordem", async () => {
    for (const code of ["ETAPA_INVALIDA", "OS_MUDOU", "OS_FECHADA"]) {
      mockInvalidate.mockClear();
      mockEtapa.mockRejectedValueOnce({ status: 409, data: { code, error: "A ordem mudou." } });
      const t = montar({ status: "aberta", etapa_veiculo: "aguardando_aprovacao", approved_at: "2026-12-19T12:58:00Z" });
      await act(async () => { await porId(t, "os-etapa-principal").props.onPress(); });
      expect(mockInvalidate).toHaveBeenCalledWith({ queryKey: ["service-order", "loja-1", "os-carro-1"] });
      act(() => { t.unmount(); });
    }
  });

  test("qa-me-06: no celular só a etapa de agora leva o nome; as outras, o número", () => {
    mockLargura = 390;
    const t = montar({ status: "aberta", etapa_veiculo: "em_diagnostico", approved_at: null });
    expect(textoDaInstancia(t.root.findAll((n: any) => n.props?.testID === "os-etapas")[0])).toBe("1Diagnóstico3456");
  });

  test("no celular a ordem entregue diz Entregue; cada número leva o nome e o estado no rótulo", () => {
    mockLargura = 390;
    const t = montar({ status: "entregue", etapa_veiculo: "pronto_retirada", diagnostico_em: null });
    expect(textoDaInstancia(t.root.findAll((n: any) => n.props?.testID === "os-etapas")[0])).toBe("12345Entregue");
    expect(tem(t, "os-etapa-5-feito")).toBe(true);
    const rotulo = (id: string) => t.root.findAll((n: any) => n.props?.testID === id)[0].props.accessibilityLabel;
    expect(rotulo("os-etapa-1-pulado")).toBe("Etapa 2, Diagnóstico, pulada");
    expect(rotulo("os-etapa-3-feito")).toBe("Etapa 4, Execução, concluída");
    act(() => { t.unmount(); });
    const agora = montar({ status: "aberta", etapa_veiculo: "em_diagnostico", approved_at: null });
    expect(agora.root.findAll((n: any) => n.props?.testID === "os-etapa-1-agora")[0].props.accessibilityLabel).toBe("Etapa 2, Diagnóstico, etapa atual");
    mockLargura = 1440;
  });

  test("qa-me-07: Completar o cadastro abre a peça", () => {
    const caixa = { ...RESPOSTA.caixa, avisos: [{ code: "PECA_SEM_NCM", texto: "x", linhas: 1, pecas: [{ product_id: "prod-1", nome: "Pastilha dianteira" }] }] };
    let t!: renderer.ReactTestRenderer;
    act(() => { t = renderer.create(<FichaDaOs companyId="loja-1" data={{ ...RESPOSTA, caixa } as any} />); });
    act(() => { porId(t, "os-aviso-nota-cadastro-prod-1").props.onPress(); });
    expect(mockPush).toHaveBeenCalledWith("/estoque?editar=prod-1");
  });

  test("qa-me-08: Mandar orçamento abre o WhatsApp do cliente; sem telefone, avisa; aprovado, some", () => {
    const abrir = jest.fn();
    const antes = (global as any).window?.open;
    (window as any).open = abrir;
    const base = { status: "aberta", etapa_veiculo: "aguardando_aprovacao", approved_at: null, customer_name: "Cliente Teste" };
    let t = montar({ ...base, customer_phone: "(11) 90000-0000" });
    act(() => { porId(t, "os-mandar-orcamento").props.onPress(); });
    const url = String(abrir.mock.calls[0][0]);
    expect(url).toMatch(/^https:\/\/wa\.me\/5511900000000\?text=/);
    expect(decodeURIComponent(url)).toContain("Pastilha dianteira: R$ 185,00");
    expect(url).not.toContain("XYZ9K88");
    act(() => { t.unmount(); });
    t = montar({ ...base, customer_phone: "" });
    act(() => { porId(t, "os-mandar-orcamento").props.onPress(); });
    expect(abrir).toHaveBeenCalledTimes(1);
    expect(toast.error).toHaveBeenCalled();
    act(() => { t.unmount(); });
    expect(tem(montar({ ...base, approved_at: "2026-12-19T12:58:00Z" }), "os-mandar-orcamento")).toBe(false);
    (window as any).open = antes;
  });

  // qa-me-02 (29/12/2026)
  test("pronto para retirada: o principal é Cobrar no Caixa, e leva a ordem", () => {
    const t = montar({ status: "pronta", etapa_veiculo: "pronto_retirada", approved_at: "2026-12-19T12:58:00Z" });
    expect(tem(t, "os-etapa-principal")).toBe(false);
    expect(textoDe(porId(t, "os-etapa-em_execucao"))).toBe("Voltar para execução");
    expect(textoDe(porId(t, "os-cobrar"))).toBe("Cobrar no Caixa");
    act(() => { porId(t, "os-cobrar").props.onPress(); });
    expect(mockPush).toHaveBeenCalledWith("/pdv?ordem=os-carro-1");
    expect(mockSetStatus).not.toHaveBeenCalled();
  });

  // qa-me-01: pago não é entregue. Quem fechou a tela final entrega por aqui.
  test("já cobrada: não cobra de novo, e o principal é Entregar ao cliente", async () => {
    const t = montar({ status: "pronta", etapa_veiculo: "pronto_retirada", approved_at: "2026-12-19T12:58:00Z", sale_id: "venda-9" });
    expect(tem(t, "os-cobrar")).toBe(false);
    expect(texto(t.toJSON())).toContain("Já cobrada no Caixa. Quando o carro sair, toque em Entregar ao cliente.");
    await act(async () => { await porId(t, "os-entregar").props.onPress(); });
    expect(mockSetStatus).toHaveBeenCalledWith("loja-1", "os-carro-1", "entregue");
  });

  test("fora da retirada, sem cobrar nem entregar", () => {
    const t = montar({ status: "em_execucao", etapa_veiculo: "em_execucao", approved_at: "2026-12-19T12:58:00Z" });
    expect(tem(t, "os-cobrar")).toBe(false);
    expect(tem(t, "os-entregar")).toBe(false);
  });
});

describe("datas no dia local (não no dia UTC)", () => {
  test("22h30 de 18/12 em São Paulo é 18/12, não 19/12", () => {
    const noite = new Date(2026, 11, 18, 22, 30).toISOString();
    expect(noite.slice(0, 10)).toBe("2026-12-19");
    expect(fmtData(noite)).toBe("18/12/2026");
    expect(fmtData("2026-06-10")).toBe("10/06/2026");
    expect(tituloDaOrdem({ criado_em: noite, os_number: 9, km_entrada: null } as any, "2026-12-18")).toBe("Hoje · ordem 9");
    expect(tituloDaOrdem({ criado_em: noite, os_number: 9, km_entrada: null } as any, "2026-12-19")).toBe("18/12/2026 · ordem 9");
  });
});

describe("lista de veículos", () => {
  const LINHA = {
    id: "vei-1", customer_id: "cli-1", cliente: "Cliente Teste", company_id: "loja-1", tipo: "carro", placa: "ABC1D23",
    montadora_id: "m-1", montadora: "Chevrolet", modelo_id: "mo-1", modelo: "Onix", versao: "1.0 LT",
    ano_fabricacao: 2019, ano_modelo: 2020, motor: "1.0", combustivel: "flex", km_atual: 62480,
    ultima_visita: "2026-03-12T10:00:00Z", visitas: 3,
  };

  test("mostra as linhas sem RENAVAM/chassi e abre a ficha pelo id", async () => {
    mockDados["veiculos"] = { veiculos: [LINHA] };
    let t!: renderer.ReactTestRenderer;
    act(() => { t = renderer.create(<ListaDeVeiculos />); });
    const txt = texto(t.toJSON());
    expect(txt).toContain("Onix 1.0 LT 2020");
    expect(txt).toContain("ABC1D23");
    expect(txt).toContain("Cliente Teste");
    expect(txt).toContain("12/03/2026");
    expect(txt).toContain("62.480");
    expect(txt).not.toMatch(/RENAVAM|Chassi/i);
    act(() => { porId(t, "veiculo-linha-vei-1").props.onPress(); });
    expect(mockPush).toHaveBeenCalledWith("/veiculos/vei-1");
    // a busca filtra na tela; a consulta nunca leva o texto digitado
    const busca = t.root.findAll((n: any) => n.props?.testID === "veiculos-busca" && n.props.onChangeText)[0];
    act(() => { busca.props.onChangeText("ABC1D23"); });
    await mockQueryFns["veiculos"]();
    expect(mockListar).toHaveBeenCalledWith("loja-1", { customer_id: undefined, sem_voltar_meses: undefined, limit: 500 });
    expect(JSON.stringify(mockListar.mock.calls)).not.toContain("ABC1D23");
  });

  // 29/12/2026 (qa-me-09): sem cliente, o formulário pergunta de quem é o
  // carro (o servidor recusa veículo sem dono). "Todas as lojas" não cria.
  test("+ Veículo também na lista vazia, sem cliente escolhido; em Todas as lojas, não", () => {
    mockDados["veiculos"] = { veiculos: [] };
    let t!: renderer.ReactTestRenderer;
    act(() => { t = renderer.create(<ListaDeVeiculos />); });
    expect(tem(t, "veiculos-novo")).toBe(true);
    act(() => { t.unmount(); });
    mockAuth = { ...mockAuth, consolidatedView: true };
    act(() => { t = renderer.create(<ListaDeVeiculos />); });
    expect(tem(t, "veiculos-novo")).toBe(false);
  });

  test("vazia: o texto do contrato", () => {
    mockDados["veiculos"] = { veiculos: [] };
    let t!: renderer.ReactTestRenderer;
    act(() => { t = renderer.create(<ListaDeVeiculos />); });
    expect(texto(t.toJSON())).toContain("Nenhum veículo ainda. Cadastre pela ficha do cliente ou ao abrir uma ordem de serviço.");
  });
});

describe("ficha do veículo", () => {
  test("RENAVAM e chassi aqui; histórico, garagem e primeira vez", () => {
    mockDados["veiculo"] = {
      veiculo: {
        id: "vei-1", customer_id: "cli-1", cliente: "Cliente Teste", company_id: "loja-1", tipo: "carro", placa: "XYZ9K88",
        montadora_id: "m-1", montadora: "Chevrolet", modelo_id: "mo-1", modelo: "Onix", versao: "1.0 LT", ano_fabricacao: 2019, ano_modelo: 2020,
        motor: "1.0 aspirado", combustivel: "flex", km_atual: 62480, renavam: "01234567897", chassi: "9BG000000K0000000",
        observacoes: "Roda de liga.", ultima_visita: null, visitas: 2,
      },
      cliente: { id: "cli-1", nome: "Cliente Teste", telefone: "(11) 90000-0000", desde: "2025-01-10" },
      garagem: [{ id: "vei-2", modelo: "Biz 125", placa: "DEF5G67" }],
      historico: [{
        id: "os-131", os_number: 131, criado_em: "2026-03-12T13:00:00Z", entregue_em: "2026-03-12T20:00:00Z", status: "entregue",
        etapa_veiculo: "pronto_retirada", km_entrada: 54900, tecnico: null, reported_issue: "revisão", diagnosis: null,
        servicos: [{ titulo: "Troca de óleo e filtros", mecanico: "Jair" }], pecas: ["filtro FM-01"], pecas_do_cliente: ["óleo 5W30"],
        feito_fora: [], total: 280, garantia_ate: "2026-06-10", dono_na_epoca: null,
      }],
      resumo: { visitas: 1, total: 280, primeira_visita: { em: "2025-09-20T12:00:00Z", km: 47200 } },
      transferencias: [],
    };
    let t!: renderer.ReactTestRenderer;
    act(() => { t = renderer.create(<FichaDoVeiculo veiculoId="vei-1" />); });
    const txt = texto(t.toJSON());
    expect(txt).toContain("RENAVAM");
    expect(txt).toContain("01234567897");
    expect(txt).toContain("9BG000000K0000000");
    expect(txt).toContain("2019 / 2020");
    expect(txt).toContain("cliente desde 2025");
    expect(txt).toContain("Garagem · 2 veículos");
    expect(txt).toContain("Biz 125 · DEF5G67");
    expect(txt).toContain("Histórico · 1 visita · R$ 280 no total");
    expect(txt).toContain("12/03/2026 · ordem 131 · 54.900 km");
    expect(txt).toContain("Mecânico Jair · R$ 280,00");
    expect(txt).toContain("Peças trocadas: filtro FM-01.");
    expect(txt).toContain("Peças trazidas pelo cliente: óleo 5W30.");
    expect(txt).toContain("Garantia do serviço até 10/06/2026.");
    expect(txt).toContain("20/09/2025 · primeira vez na oficina");
    expect(txt).toContain("Entrada com 47.200 km");
    act(() => { porId(t, "ficha-veiculo-abrir-os").props.onPress(); });
    expect(mockPush).toHaveBeenCalledWith("/os/nova?vehicle_id=vei-1");
  });
});
