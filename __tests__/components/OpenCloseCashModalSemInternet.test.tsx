// ============================================================
// ap-37 (22/12/2026, D7): o modal do caixa no app para PC sem internet.
//
//   1. sem internet: abrir o caixa vai para a fila do computador;
//   2. com internet, mas o servidor não respondeu: abre pela fila também;
//   3. sem internet: retirada vai para a fila (na sessão do Caixa), a lista
//      mostra o guardado sem "desfazer" e a gaveta soma o guardado;
//   4. sem internet: fechar avisa e o "Avançar" fica desligado;
//   5. com internet: antes de fechar a fila sobe; se sobrou algo, avisa e o
//      segundo toque fecha; fechou: a sessão do computador acaba;
//   6. abertura feita aqui que não subiu: não fecha;
//   7. fora do PC: nada disso (caixaApi como sempre).
// ============================================================
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/Toast", () => ({
  toast: { success: jest.fn(), error: jest.fn(), info: jest.fn(), warning: jest.fn() },
}));
jest.mock("@/stores/auth", () => ({
  useAuthStore: () => ({ user: { id: "u1", name: "Dona Lúcia" }, token: "t", isStaff: true, company: { id: "empresa-1", member_role: "owner" } }),
}));
jest.mock("@/services/api", () => ({ employeesApi: { list: jest.fn() } }));
jest.mock("@/utils/cashClosePdf", () => ({ openCashClosePdf: jest.fn() }));

const mockAbrir = jest.fn();
const mockFechar = jest.fn();
const mockRegistrar = jest.fn();
jest.mock("@/services/caixaApi", () => ({
  caixaApi: {
    abrir: (...a: any[]) => mockAbrir(...a), fechar: (...a: any[]) => mockFechar(...a),
    movimentos: { list: jest.fn(), registrar: (...a: any[]) => mockRegistrar(...a), remover: jest.fn() },
  },
}));

let mockNoPc = true;
jest.mock("@/lib/desktop", () => ({ ...jest.requireActual("@/lib/desktop"), ehDesktop: () => mockNoPc }));
const mockAbrirPelaFila = jest.fn();
const mockMovPelaFila = jest.fn();
const mockAntesDeFechar = jest.fn();
const mockEncerrar = jest.fn();
jest.mock("@/lib/offline/caixaPelaFila", () => ({
  abrirCaixaPelaFila: (...a: any[]) => mockAbrirPelaFila(...a),
  movimentoDoCaixaPelaFila: (...a: any[]) => mockMovPelaFila(...a),
  enviarFilaAntesDeFechar: (...a: any[]) => mockAntesDeFechar(...a),
  encerrarCaixaDoComputador: (...a: any[]) => mockEncerrar(...a),
  lerCaixaDoComputador: jest.fn(), conciliarCaixaDoComputador: jest.fn(),
}));

let mockMovData: any = undefined;
let mockDoComputador: any = null;
const mockInvalidate = jest.fn();
jest.mock("@tanstack/react-query", () => ({
  useQuery: (opts: any) => {
    const key = String(opts.queryKey?.[0] || "");
    if (key === "caixa-movimentos") return { data: mockMovData, isFetching: false };
    if (key === "caixa-do-computador") return { data: opts.enabled ? mockDoComputador : undefined, isFetching: false };
    return { data: undefined, isFetching: false };
  },
  useQueryClient: () => ({ invalidateQueries: mockInvalidate, getQueryData: () => undefined }),
  keepPreviousData: (x: any) => x,
}));

import React from "react";
import renderer, { act } from "react-test-renderer";
import { toast } from "@/components/Toast";
import { OpenCloseCashModal } from "@/components/screens/pdv/OpenCloseCashModal";
import { conexaoDoCaixa } from "@/lib/offline/conexaoDoCaixa";

function flattenText(node: any): string {
  if (node == null || node === false) return "";
  if (typeof node === "string") return node;
  if (typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(flattenText).join("");
  return flattenText(node.children);
}
const porTestID = (tree: renderer.ReactTestRenderer, id: string) => tree.root.findAll((n) => n.props && n.props.testID === id, { deep: false });
const botao = (tree: renderer.ReactTestRenderer, texto: RegExp) =>
  tree.root.findAll((n) => typeof n.props?.onPress === "function" && texto.test(flattenText(n.children)), { deep: false })[0];
const campoDeValor = (tree: renderer.ReactTestRenderer) =>
  tree.root.findAll((n) => n.props && n.props.placeholder === "0,00" && typeof n.props.onChangeText === "function", { deep: false })[0];

const SESSAO = {
  id: "sessao-1", opened_at: "2026-12-22T11:02:00Z", troco_inicial: 100,
  opened_by: { id: "u1", name: "Dona Lúcia" },
  totais_ao_vivo: { pix: 0, cartao_debito: 0, cartao_credito: 0, dinheiro: 250, fiado: 0, outros: 0, geral: 250 },
};
const GUARDADA = { id: "fila:op1", tipo: "sangria", valor: 30, motivo: "banco", created_at: "2026-12-22T15:10:00-03:00", guardado: true };

function montar(sessao: any = SESSAO, onClose = jest.fn()) {
  let tree!: renderer.ReactTestRenderer;
  act(() => {
    tree = renderer.create(
      <OpenCloseCashModal visible companyId="empresa-1" companyName="Doce Encanto" companyCnpj={null}
        sessaoAtiva={sessao} onClose={onClose} onSuccess={jest.fn()} />
    );
  });
  return tree;
}
const semInternet = () => act(() => { conexaoDoCaixa.ligar(false); });
const comInternet = () => act(() => { conexaoDoCaixa.ligar(true); conexaoDoCaixa.terminou({ estado: "pronto", fila: { aEnviar: 0, vendasAEnviar: 0, comPendencia: 0, rejeitadas: 0, maisAntiga: null } }); });

async function ateORevisar(tree: renderer.ReactTestRenderer) {
  act(() => { campoDeValor(tree).props.onChangeText("320"); });
  act(() => { porTestID(tree, "caixa-fechar-avancar")[0].props.onPress(); });
  act(() => { botao(tree, /Avançar/).props.onPress(); });
}

beforeEach(() => {
  mockNoPc = true; mockMovData = undefined; mockDoComputador = null;
  [mockAbrir, mockFechar, mockRegistrar, mockAbrirPelaFila, mockMovPelaFila, mockAntesDeFechar, mockEncerrar, mockInvalidate].forEach((m) => m.mockReset());
  (toast.error as jest.Mock).mockReset(); (toast.success as jest.Mock).mockReset();
  act(() => { conexaoDoCaixa.desligar(); });
});

test("1. sem internet: abrir o caixa vai para a fila do computador, com o responsável", async () => {
  semInternet();
  mockAbrirPelaFila.mockResolvedValue({ sessaoLocalId: "local-1" });
  const onClose = jest.fn();
  const tree = montar(null, onClose);
  act(() => { botao(tree, /Avançar/).props.onPress(); });
  act(() => { campoDeValor(tree).props.onChangeText("150,00"); });
  act(() => { botao(tree, /Avançar/).props.onPress(); });
  await act(async () => { await botao(tree, /^Abrir caixa$/).props.onPress(); });
  expect(mockAbrir).not.toHaveBeenCalled();
  expect(mockAbrirPelaFila.mock.calls[0][0]).toEqual({ valorInicial: 150, operadorId: "u1", operadorNome: "Dona Lúcia" });
  expect(mockAbrirPelaFila.mock.calls[0][1]).toMatchObject({ companyId: "empresa-1", userId: "u1" });
  expect((toast.success as jest.Mock).mock.calls[0][0]).toMatch(/^Sem internet: caixa aberto neste computador/);
  expect(onClose).toHaveBeenCalled();
  tree.unmount();
});

test("2. com internet, mas o servidor não respondeu: abre pela fila; recusa vira frase clara", async () => {
  comInternet();
  mockAbrir.mockRejectedValue({ status: 0, isNetworkError: true });
  mockAbrirPelaFila.mockImplementation(async (_d: any, o: any) => { o.aoRecusar("LICENCA_VENCIDA", "x"); return null; });
  const tree = montar(null);
  act(() => { botao(tree, /Avançar/).props.onPress(); });
  act(() => { botao(tree, /Avançar/).props.onPress(); });
  await act(async () => { await botao(tree, /^Abrir caixa$/).props.onPress(); });
  expect(mockAbrir).toHaveBeenCalledTimes(1);
  expect(mockAbrirPelaFila).toHaveBeenCalledTimes(1);
  expect((toast.error as jest.Mock).mock.calls[0][0]).toMatch(/modo sem internet deste computador venceu/);
  tree.unmount();
});

test("3. sem internet: retirada vai para a fila; o guardado aparece sem desfazer e conta na gaveta", async () => {
  semInternet();
  mockDoComputador = { sessao: null, guardados: { movimentos: [GUARDADA], sangrias: 30, suprimentos: 0, vendas: {}, quantasVendas: 0 } };
  mockMovData = { sessao_id: "sessao-1", sangrias: 20, suprimentos: 0, dinheiro_em_caixa: 330,
    movimentos: [{ id: "m1", tipo: "sangria", valor: 20, motivo: null, created_at: "2026-12-22T13:00:00Z" }] };
  mockMovPelaFila.mockResolvedValue({ ...GUARDADA, id: "fila:op2" });
  const tree = montar();
  expect(flattenText(porTestID(tree, "caixa-retiradas")[0].children)).toBe("Retiradas− R$ 50,00");
  expect(flattenText(porTestID(tree, "caixa-esperado")[0].children)).toBe("R$ 300,00");
  expect(porTestID(tree, "caixa-mov-guardado-fila:op1")).toHaveLength(1);
  expect(porTestID(tree, "caixa-mov-desfazer-fila:op1")).toHaveLength(0);
  expect(porTestID(tree, "caixa-mov-desfazer-m1")).toHaveLength(1);

  act(() => { porTestID(tree, "caixa-retirar")[0].props.onPress(); });
  act(() => { porTestID(tree, "caixa-mov-valor")[0].props.onChangeText("40"); });
  await act(async () => { await porTestID(tree, "caixa-mov-confirmar")[0].props.onPress(); });
  expect(mockRegistrar).not.toHaveBeenCalled();
  expect(mockMovPelaFila.mock.calls[0][0]).toEqual({ tipo: "sangria", valor: 40, motivo: null, chaveOnline: null });
  expect(mockMovPelaFila.mock.calls[0][1]).toMatchObject({ companyId: "empresa-1", sessaoOnlineId: "sessao-1" });
  expect(mockInvalidate).toHaveBeenCalledWith({ queryKey: ["caixa-do-computador"] });
  expect((toast.success as jest.Mock).mock.calls[0][0]).toBe("Retirada guardada neste computador. Sobe sozinha quando a conexão voltar.");
  tree.unmount();
});

// ap-36b: a sangria online que estourou o prazo pode ter gravado. Vai para a
// fila com a chave da tentativa (Idempotency-Key): o servidor não conta duas vezes.
test("3b. com internet, retirada sem resposta: vai para a fila com a chave da tentativa online", async () => {
  comInternet();
  mockMovData = { sessao_id: "sessao-1", sangrias: 0, suprimentos: 0, dinheiro_em_caixa: 350, movimentos: [] };
  mockRegistrar.mockRejectedValueOnce({ status: 0, isNetworkError: true, code: "timeout" });
  mockMovPelaFila.mockResolvedValue({ ...GUARDADA, id: "fila:op3" });
  const tree = montar();
  act(() => { porTestID(tree, "caixa-retirar")[0].props.onPress(); });
  act(() => { porTestID(tree, "caixa-mov-valor")[0].props.onChangeText("40"); });
  await act(async () => { await porTestID(tree, "caixa-mov-confirmar")[0].props.onPress(); });
  expect(mockRegistrar).toHaveBeenCalledTimes(1);
  const chave = mockRegistrar.mock.calls[0][2];
  expect(chave).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[0-9a-f]{4}-[0-9a-f]{12}$/);
  expect(mockMovPelaFila.mock.calls[0][0]).toEqual({ tipo: "sangria", valor: 40, motivo: null, chaveOnline: chave });
  tree.unmount();
});

test("3c. erro do servidor e novo toque com o mesmo valor: a mesma chave; valor novo, chave nova", async () => {
  comInternet();
  mockMovData = { sessao_id: "sessao-1", sangrias: 0, suprimentos: 0, dinheiro_em_caixa: 350, movimentos: [] };
  mockRegistrar.mockRejectedValue({ status: 422, data: { error: "x" } });
  const tree = montar();
  act(() => { porTestID(tree, "caixa-retirar")[0].props.onPress(); });
  act(() => { porTestID(tree, "caixa-mov-valor")[0].props.onChangeText("40"); });
  await act(async () => { await porTestID(tree, "caixa-mov-confirmar")[0].props.onPress(); });
  await act(async () => { await porTestID(tree, "caixa-mov-confirmar")[0].props.onPress(); });
  act(() => { porTestID(tree, "caixa-mov-valor")[0].props.onChangeText("45"); });
  await act(async () => { await porTestID(tree, "caixa-mov-confirmar")[0].props.onPress(); });
  const chaves = mockRegistrar.mock.calls.map((c: any[]) => c[2]);
  expect(chaves[1]).toBe(chaves[0]);
  expect(chaves[2]).not.toBe(chaves[0]);
  expect(mockMovPelaFila).not.toHaveBeenCalled();
  tree.unmount();
});

test("4. sem internet: fechar avisa e o Avançar fica desligado (D7)", () => {
  semInternet();
  const tree = montar();
  expect(flattenText(porTestID(tree, "caixa-fechar-sem-internet")[0].children)).toContain("Fechar o caixa precisa de internet.");
  act(() => { campoDeValor(tree).props.onChangeText("300"); });
  expect(porTestID(tree, "caixa-fechar-avancar")[0].props.disabled).toBe(true);
  expect(flattenText(tree.toJSON())).toContain("Precisa de internet");
  tree.unmount();
});

test("5. com internet: a fila sobe antes; sobrou algo, avisa e o segundo toque fecha; a sessão do computador acaba", async () => {
  comInternet();
  mockAntesDeFechar.mockResolvedValue({ restantes: 2, aberturaNaoSubiu: false });
  mockFechar.mockResolvedValue({ fechamento: { id: "f1", sessao_id: "sessao-1", diferenca: 0, total_geral: 250 } });
  const tree = montar();
  await ateORevisar(tree);
  await act(async () => { await botao(tree, /Fechar caixa|Selar caixa/).props.onPress(); });
  expect(mockAntesDeFechar).toHaveBeenCalledWith("empresa-1");
  expect(mockFechar).not.toHaveBeenCalled();
  expect(flattenText(porTestID(tree, "caixa-fechar-fila")[0].children)).toContain("2 registros deste computador ainda não subiram.");
  await act(async () => { await botao(tree, /Fechar mesmo assim/).props.onPress(); });
  expect(mockFechar).toHaveBeenCalledTimes(1);
  expect(mockEncerrar).toHaveBeenCalledTimes(1);
  tree.unmount();
});

test("6. a abertura feita aqui sem internet não subiu: não fecha", async () => {
  comInternet();
  mockAntesDeFechar.mockResolvedValue({ restantes: 1, aberturaNaoSubiu: true });
  const tree = montar({ ...SESSAO, id: "local-1", guardada_no_computador: true });
  expect(flattenText(porTestID(tree, "caixa-aberto-sem-internet")[0].children)).toMatch(/Aberto sem internet neste computador/);
  await ateORevisar(tree);
  await act(async () => { await botao(tree, /Fechar caixa|Selar caixa/).props.onPress(); });
  await act(async () => { await botao(tree, /Fechar caixa|Selar caixa/).props.onPress(); });
  expect(mockFechar).not.toHaveBeenCalled();
  expect((toast.error as jest.Mock).mock.calls[0][0]).toMatch(/abertura feita sem internet ainda não chegou/);
  tree.unmount();
});

test("7. fora do PC: fecha direto pela rota de sempre, sem fila", async () => {
  mockNoPc = false;
  mockFechar.mockResolvedValue({ fechamento: { id: "f1", sessao_id: "sessao-1", diferenca: 0, total_geral: 250 } });
  const tree = montar();
  expect(porTestID(tree, "caixa-fechar-sem-internet")).toHaveLength(0);
  await ateORevisar(tree);
  await act(async () => { await botao(tree, /Fechar caixa|Selar caixa/).props.onPress(); });
  expect(mockAntesDeFechar).not.toHaveBeenCalled();
  expect(mockFechar).toHaveBeenCalledTimes(1);
  expect(mockEncerrar).not.toHaveBeenCalled();
  tree.unmount();
});
