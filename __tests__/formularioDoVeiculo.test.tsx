// ============================================================
// Formulário do veículo (29/12/2026, QA qa-me-04 e qa-me-09).
//   1. as montadoras mais comuns primeiro, com "Ver todas"; moto tem as dela;
//   2. placa que já é de um carro DESTE cliente: "Usar este carro";
//      de outro cliente: "Passar para este cliente", como sempre;
//   3. aberto sem cliente (pela lista), pergunta de quem é o carro;
//   4. o erro do RENAVAM leva a tela até o campo.
// Dados inventados.
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";

jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), info: jest.fn(), error: jest.fn() } }));
jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
jest.mock("react-native", () => Object.assign({}, jest.requireActual("react-native"), { Modal: ({ visible, children }: any) => (visible === false ? null : children) }));
jest.mock("@/hooks/useCustomers", () => ({ useCustomers: () => ({ customers: [{ id: "cli-9", name: "Cliente Nove", phone: "" }] }) }));
const mockRolar = jest.fn();
jest.mock("@/utils/rolarAte", () => ({ rolarAte: (f: any) => mockRolar(f) }));
const NOMES = ["Audi", "BMW", "BYD", "Caoa Chery", "Chevrolet", "Citroën", "Dafra", "Dodge", "Fiat", "Ford", "GWM", "Haojue", "Harley-Davidson", "Honda", "Hyundai", "Jeep", "Renault", "Toyota", "Volkswagen", "Yamaha"];
const mockCatalogo = { montadoras: NOMES.map((nome) => ({ id: nome, nome, chave: nome.toLowerCase(), apelidos: [] })), modelos: [] };
jest.mock("@tanstack/react-query", () => ({
  useQuery: () => ({ data: mockCatalogo, isLoading: false }),
  useQueryClient: () => ({ invalidateQueries: jest.fn() }),
}));
const mockCriar = jest.fn();
const mockFicha = jest.fn();
jest.mock("@/services/veiculosApi", () => ({
  veiculosApi: { criar: (...a: any[]) => mockCriar(...a), ficha: (...a: any[]) => mockFicha(...a), catalogo: jest.fn(), transferir: jest.fn() },
}));

import { FormularioDoVeiculo } from "@/components/screens/veiculos/FormularioDoVeiculo";

const porId = (t: renderer.ReactTestRenderer, id: string, prop = "onPress") => t.root.findAll((n: any) => n.props?.testID === id && n.props[prop])[0];
const tem = (t: renderer.ReactTestRenderer, id: string) => t.root.findAll((n: any) => n.props?.testID === id).length > 0;
const montadoras = (t: renderer.ReactTestRenderer) => Array.from(new Set(
  t.root.findAll((n: any) => String(n.props?.testID || "").startsWith("veiculo-montadora-")).map((n: any) => String(n.props.testID).replace("veiculo-montadora-", "")),
));
const onSaved = jest.fn();
function montar(props: any = {}) {
  let t!: renderer.ReactTestRenderer;
  act(() => { t = renderer.create(<FormularioDoVeiculo visible companyId="loja-1" customerId="cli-1" onClose={jest.fn()} onSaved={onSaved} {...props} />); });
  return t;
}
const digitar = (t: renderer.ReactTestRenderer, id: string, v: string) => act(() => { porId(t, id, "onChangeText").props.onChangeText(v); });
const salvar = (t: renderer.ReactTestRenderer) => act(async () => { await porId(t, "veiculo-salvar").props.onPress(); });
const repetida = { data: { code: "PLACA_JA_CADASTRADA", error: "Esta placa já está na garagem de Cliente Teste.", veiculo: { id: "vei-1", cliente: "Cliente Teste" } } };

beforeEach(() => { jest.clearAllMocks(); });

test("montadoras: as comuns primeiro, 'Ver todas' abre a lista inteira, moto tem as dela", () => {
  const t = montar();
  expect(montadoras(t)).toEqual(["Fiat", "Volkswagen", "Chevrolet", "Ford", "Hyundai", "Toyota", "Renault", "Honda", "Jeep", "Citroën"]);
  act(() => { porId(t, "veiculo-tipo-moto").props.onPress(); });
  expect(montadoras(t).slice(0, 2)).toEqual(["Honda", "Yamaha"]);
  act(() => { porId(t, "veiculo-ver-todas-montadoras").props.onPress(); });
  expect(montadoras(t)).toEqual(NOMES);
  expect(tem(t, "veiculo-ver-todas-montadoras")).toBe(false);
});

test("placa repetida do próprio cliente: Usar este carro", async () => {
  const ficha = { veiculo: { id: "vei-1", customer_id: "cli-1" } };
  mockCriar.mockRejectedValueOnce(repetida);
  mockFicha.mockResolvedValueOnce(ficha);
  const t = montar();
  digitar(t, "veiculo-placa", "ABC1D23");
  await salvar(t);
  expect(tem(t, "veiculo-passar")).toBe(false);
  act(() => { porId(t, "veiculo-usar-este").props.onPress(); });
  expect(onSaved).toHaveBeenCalledWith(ficha);
});

test("placa repetida de outro cliente (ou sem conseguir ler a ficha): Passar para este cliente", async () => {
  for (const resposta of [() => mockFicha.mockResolvedValueOnce({ veiculo: { id: "vei-1", customer_id: "cli-2" } }), () => mockFicha.mockRejectedValueOnce(new Error("x"))]) {
    mockCriar.mockRejectedValueOnce(repetida);
    resposta();
    const t = montar();
    digitar(t, "veiculo-placa", "ABC1D23");
    await salvar(t);
    expect(tem(t, "veiculo-passar")).toBe(true);
    expect(tem(t, "veiculo-usar-este")).toBe(false);
    act(() => { t.unmount(); });
  }
});

test("sem cliente: pergunta de quem é o carro antes de gravar", async () => {
  const t = montar({ customerId: undefined });
  digitar(t, "veiculo-placa", "ABC1D23");
  await salvar(t);
  expect(tem(t, "veiculo-dono-erro")).toBe(true);
  expect(mockCriar).not.toHaveBeenCalled();
  digitar(t, "veiculo-busca-dono", "nove");
  act(() => { porId(t, "veiculo-dono-cli-9").props.onPress(); });
  mockCriar.mockResolvedValueOnce({ veiculo: { id: "vei-3" } });
  await salvar(t);
  expect(mockCriar.mock.calls[0][1]).toMatchObject({ customer_id: "cli-9", placa: "ABC1D23" });
  act(() => { t.unmount(); });
  expect(tem(montar(), "veiculo-dono")).toBe(false);
});

test("RENAVAM errado: leva a tela até o campo", async () => {
  const t = montar();
  digitar(t, "veiculo-placa", "ABC1D23");
  digitar(t, "veiculo-renavam", "123");
  await salvar(t);
  expect(mockCriar).not.toHaveBeenCalled();
  expect(mockRolar).toHaveBeenCalledTimes(1);
});
