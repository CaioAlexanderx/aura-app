// ============================================================
// Mecânica e Autopeças, fase 1 (19/12/2026): a nova OS do carro.
//
// O que este arquivo trava:
//   1. vinda da ficha (?vehicle_id=): cliente e carro escolhidos, km do carro;
//   2. serviço com mecânico e as quatro linhas; o POST vai com kind
//      'veiculo', vehicle_id, km_entrada e jobs;
//   3. 409 KM_MENOR: a pergunta e "Sim, gravar {km} km" manda
//      confirmar_km_menor;
//   4. "Peças para este carro": a marcada sobe para o topo; a não marcada
//      entra com o aviso em âmbar (nunca trava).
// Dados inventados.
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";

jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), info: jest.fn(), error: jest.fn() } }));
jest.mock("@/utils/tourTarget", () => ({ tourTarget: () => ({}) }));
const mockReplace = jest.fn();
jest.mock("expo-router", () => ({ router: { push: jest.fn(), replace: (...a: any[]) => mockReplace(...a), back: jest.fn() }, useLocalSearchParams: () => ({}) }));
var mockAuth: any = { company: { id: "loja-1", segment: "mecanica" }, consolidatedView: false };
jest.mock("@/stores/auth", () => ({ useAuthStore: Object.assign((sel?: any) => (typeof sel === "function" ? sel(mockAuth) : mockAuth), { getState: () => mockAuth }) }));
jest.mock("@/hooks/useCustomers", () => ({ useCustomers: () => ({ customers: [{ id: "cli-1", name: "Cliente Teste", phone: "" }] }) }));
const PRODUTOS = [
  { id: "p-marcada", name: "Pastilha Freiomax FM-1042", price: 185, code: "FM-1042", stock: 4 },
  { id: "p-outra", name: "Pastilha Outra PX-9", price: 120, code: "PX-9", stock: 2 },
];
jest.mock("@/hooks/useProducts", () => ({ useProducts: () => ({ products: PRODUTOS }) }));
jest.mock("@/hooks/useIndiceDePecas", () => ({
  useIndiceDePecas: () => ({
    ligado: true,
    indice: {
      montadoras: [{ id: "m-chev", nome: "Chevrolet", chave: "chevrolet", apelidos: [] }],
      pecas: new Map([
        ["p-marcada", { qualquer: false, aplicacoes: [{ montadora_id: "m-chev", modelo_chave: "onix", ano_de: 2017, ano_ate: 2022, motores: [] }], codigos: [], textoDosCodigos: "" }],
        ["p-outra", { qualquer: false, aplicacoes: [{ montadora_id: "m-chev", modelo_chave: "celta", ano_de: 2005, ano_ate: 2010, motores: [] }], codigos: [], textoDosCodigos: "" }],
      ]),
    },
  }),
}));
jest.mock("@/services/api", () => ({ request: jest.fn(), employeesApi: { list: jest.fn() }, BASE_URL: "" }));

const VEICULO = {
  id: "vei-1", customer_id: "cli-1", cliente: "Cliente Teste", company_id: "loja-1", tipo: "carro", placa: "XYZ9K88",
  montadora_id: "m-chev", montadora: "Chevrolet", modelo_id: "mo-1", modelo: "Onix", versao: "1.0 LT", ano_fabricacao: 2019, ano_modelo: 2020,
  motor: "1.0", combustivel: "flex", km_atual: 62480, renavam: null, chassi: null, observacoes: null, ultima_visita: null, visitas: 0,
};
var mockDados: Record<string, any> = {};
jest.mock("@tanstack/react-query", () => ({
  useQuery: (o: any) => ({ data: mockDados[o.queryKey[0]], isLoading: false, isError: false, refetch: jest.fn() }),
  useQueryClient: () => ({ invalidateQueries: jest.fn(), setQueryData: jest.fn() }),
}));
const mockCreate = jest.fn();
jest.mock("@/services/serviceOrdersApi", () => ({ serviceOrdersApi: { create: (...a: any[]) => mockCreate(...a) } }));
jest.mock("@/services/veiculosApi", () => ({ veiculosApi: { ficha: jest.fn(), listar: jest.fn(), catalogo: jest.fn() } }));

import { NovaOsVeiculo } from "@/components/screens/os/veiculo/NovaOsVeiculo";
import { fmtPreco } from "@/components/screens/os/veiculo/ServicosDaOs";

const porId = (t: renderer.ReactTestRenderer, id: string, prop = "onPress") => t.root.findAll((n: any) => n.props?.testID === id && n.props[prop])[0];
const tem = (t: renderer.ReactTestRenderer, id: string) => t.root.findAll((n: any) => n.props?.testID === id).length > 0;
function texto(node: any): string {
  if (node == null) return "";
  if (typeof node === "string") return node;
  if (Array.isArray(node)) return node.map(texto).join("");
  return texto(node.children);
}

beforeEach(() => {
  jest.clearAllMocks();
  mockDados = {
    veiculo: { veiculo: VEICULO, cliente: { id: "cli-1", nome: "Cliente Teste", telefone: null, desde: null }, garagem: [], historico: [], resumo: { visitas: 0, total: 0, primeira_visita: null }, transferencias: [] },
    veiculos: { veiculos: [VEICULO] },
    employees: { employees: [{ id: "mec-1", name: "Beto" }] },
  };
});

function montar() {
  let t!: renderer.ReactTestRenderer;
  act(() => { t = renderer.create(<NovaOsVeiculo vehicleId="vei-1" />); });
  return t;
}

test("da ficha: cliente, carro e km; serviço com as quatro linhas; POST de veículo", async () => {
  const t = montar();
  expect(texto(t.toJSON())).toContain("Cliente Teste");
  expect(porId(t, "os-km-entrada", "onChangeText").props.value).toBe("62480");
  act(() => { porId(t, "os-contou", "onChangeText").props.onChangeText("freio fazendo barulho"); });
  act(() => { porId(t, "os-add-servico-veiculo").props.onPress(); });
  act(() => { porId(t, "servico-titulo-0", "onChangeText").props.onChangeText("Pastilhas e discos"); });
  act(() => { porId(t, "servico-0-mecanico-mec-1").props.onPress(); });
  act(() => { porId(t, "servico-0-add-servico").props.onPress(); });
  act(() => { porId(t, "servico-0-linha-0-desc", "onChangeText").props.onChangeText("Troca das pastilhas"); });
  act(() => { porId(t, "servico-0-linha-0-preco", "onChangeText").props.onChangeText("260,00"); });
  // + Peça: a marcada para o carro no topo
  act(() => { porId(t, "servico-0-add-peca").props.onPress(); });
  expect(texto(t.toJSON())).toContain("Marcadas para este carro");
  expect(tem(t, "peca-marcada-p-marcada")).toBe(true);
  act(() => { porId(t, "peca-marcada-p-marcada").props.onPress(); });
  // a outra peça, pela busca de sempre: entra com o aviso e não trava
  act(() => { porId(t, "servico-0-add-peca").props.onPress(); });
  act(() => { porId(t, "servico-busca-0", "onChangeText").props.onChangeText("px-9"); });
  act(() => { porId(t, "peca-busca-p-outra").props.onPress(); });
  expect(texto(t.toJSON())).toContain("Esta peça não está marcada para Onix 2020. Confira antes de aplicar.");
  act(() => { porId(t, "servico-0-add-peca_do_cliente").props.onPress(); });
  act(() => { porId(t, "servico-0-linha-3-desc", "onChangeText").props.onChangeText("Óleo"); });
  act(() => { porId(t, "servico-0-add-feito_fora").props.onPress(); });
  act(() => { porId(t, "servico-0-linha-4-desc", "onChangeText").props.onChangeText("Alinhamento"); });
  act(() => { porId(t, "servico-0-linha-4-preco", "onChangeText").props.onChangeText("150"); });
  act(() => { porId(t, "servico-0-linha-4-terceiro", "onChangeText").props.onChangeText("Oficina Parceira"); });
  expect(texto(t.toJSON())).toContain("R$ 715,00");

  mockCreate.mockResolvedValueOnce({ order: { id: "os-1", os_number: 214 }, items: [] });
  await act(async () => { await porId(t, "os-salvar").props.onPress(); });
  const [cid, corpo] = mockCreate.mock.calls[0];
  expect(cid).toBe("loja-1");
  expect(corpo).toMatchObject({ kind: "veiculo", customer_id: "cli-1", vehicle_id: "vei-1", km_entrada: 62480, reported_issue: "freio fazendo barulho" });
  expect(corpo.confirmar_km_menor).toBeUndefined();
  expect(corpo.jobs).toHaveLength(1);
  expect(corpo.jobs[0]).toMatchObject({ titulo: "Pastilhas e discos", mechanic_id: "mec-1" });
  expect(corpo.jobs[0].itens.map((l: any) => l.kind)).toEqual(["servico", "peca", "peca", "peca_do_cliente", "feito_fora"]);
  expect(corpo.jobs[0].itens[1]).toMatchObject({ product_id: "p-marcada", unit_price: 185 });
  expect(corpo.jobs[0].itens[3]).toMatchObject({ unit_price: 0, product_id: null });
  expect(corpo.jobs[0].itens[4]).toMatchObject({ terceiro: "Oficina Parceira", unit_price: 150 });
  expect(mockReplace).toHaveBeenCalledWith("/os/os-1");
});

test("409 KM_MENOR: pergunta e grava com a confirmação", async () => {
  const t = montar();
  act(() => { porId(t, "os-contou", "onChangeText").props.onChangeText("revisão"); });
  act(() => { porId(t, "os-km-entrada", "onChangeText").props.onChangeText("50000"); });
  mockCreate.mockRejectedValueOnce({ data: { code: "KM_MENOR", km_atual: 62480, error: "x" } });
  await act(async () => { await porId(t, "os-salvar").props.onPress(); });
  expect(texto(t.toJSON())).toContain("O km é menor que o da última visita (62.480 km). O painel foi trocado?");
  expect(texto(t.toJSON())).toContain("Sim, gravar 50.000 km");
  mockCreate.mockResolvedValueOnce({ order: { id: "os-2", os_number: 215 }, items: [] });
  await act(async () => { await porId(t, "os-km-confirmar").props.onPress(); });
  expect(mockCreate.mock.calls[1][1]).toMatchObject({ km_entrada: 50000, confirmar_km_menor: true });
});

// Revisão do app#1592: quantidade fracionada. O campo era controlado por
// String(quantity) e reparseado a cada tecla: "0,5" virava 5, "1,5" virava 15.
test("quantidade fracionada: digitar 0,5 e 1,5 tecla a tecla", async () => {
  const t = montar();
  act(() => { porId(t, "os-contou", "onChangeText").props.onChangeText("revisão"); });
  act(() => { porId(t, "os-add-servico-veiculo").props.onPress(); });
  act(() => { porId(t, "servico-titulo-0", "onChangeText").props.onChangeText("Óleo"); });
  act(() => { porId(t, "servico-0-add-servico").props.onPress(); });
  act(() => { porId(t, "servico-0-linha-0-desc", "onChangeText").props.onChangeText("Mão de obra"); });
  act(() => { porId(t, "servico-0-linha-0-preco", "onChangeText").props.onChangeText("100"); });
  act(() => { porId(t, "servico-0-add-servico").props.onPress(); });
  act(() => { porId(t, "servico-0-linha-1-desc", "onChangeText").props.onChangeText("Outra"); });
  act(() => { porId(t, "servico-0-linha-1-preco", "onChangeText").props.onChangeText("10"); });
  const digitar = (k: number, txt: string) => {
    let atual = "";
    for (const ch of txt) {
      const campo = porId(t, "servico-0-linha-" + k + "-qtd", "onChangeText");
      atual = atual + ch;
      act(() => { campo.props.onChangeText(atual); });
      expect(porId(t, "servico-0-linha-" + k + "-qtd", "onChangeText").props.value).toBe(atual);
    }
    act(() => { porId(t, "servico-0-linha-" + k + "-qtd", "onChangeText").props.onBlur?.(); });
  };
  digitar(0, "0,5");
  digitar(1, "1,5");
  expect(porId(t, "servico-0-linha-0-qtd", "onChangeText").props.value).toBe("0,5");
  expect(texto(t.toJSON())).toContain("R$ 65,00");
  mockCreate.mockResolvedValueOnce({ order: { id: "os-3", os_number: 216 }, items: [] });
  await act(async () => { await porId(t, "os-salvar").props.onPress(); });
  const itens = mockCreate.mock.calls[0][1].jobs[0].itens;
  expect(itens[0].quantity).toBe(0.5);
  expect(itens[1].quantity).toBe(1.5);
});

// qa-me-03 (29/12/2026): era só um aviso no topo, que sumia.
test("faltando o obrigatório: o erro fica no campo, some ao corrigir, e nada é enviado", async () => {
  delete mockDados.veiculo;
  mockDados.veiculos = { veiculos: [VEICULO, { ...VEICULO, id: "vei-2" }] };
  let t!: renderer.ReactTestRenderer;
  act(() => { t = renderer.create(<NovaOsVeiculo />); });
  const txt = () => texto(t.toJSON());
  expect(txt()).toContain("O que o cliente contou *");
  await act(async () => { await porId(t, "os-salvar").props.onPress(); });
  expect(tem(t, "os-erro-cliente")).toBe(true);
  expect(tem(t, "os-erro-contou")).toBe(true);
  expect(txt()).toContain("Anote o que o cliente contou.");

  act(() => { porId(t, "os-busca-cliente", "onChangeText").props.onChangeText("cliente"); });
  act(() => { porId(t, "os-cliente-cli-1").props.onPress(); });
  expect(tem(t, "os-erro-cliente")).toBe(false);
  await act(async () => { await porId(t, "os-salvar").props.onPress(); });
  expect(tem(t, "os-erro-veiculo")).toBe(true);
  act(() => { porId(t, "garagem-chip-vei-1").props.onPress(); });
  act(() => { porId(t, "os-contou", "onChangeText").props.onChangeText("freio fazendo barulho"); });
  expect(tem(t, "os-erro-veiculo")).toBe(false);
  expect(tem(t, "os-erro-contou")).toBe(false);

  act(() => { porId(t, "os-prazo", "onChangeText").props.onChangeText("5/1"); });
  await act(async () => { await porId(t, "os-salvar").props.onPress(); });
  expect(txt()).toContain("Confira o prazo: use DD/MM/AAAA.");
  expect(mockCreate).not.toHaveBeenCalled();
});

// qa-me-09: o preço do cadastro aparecia "79,9".
test("preço da peça com duas casas", () => {
  expect([79.9, 185, 0.084, 0, null].map(fmtPreco)).toEqual(["79,90", "185,00", "0,084", "", ""]);
});
