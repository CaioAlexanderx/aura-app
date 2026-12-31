// "Anotar um fiado" e "Amanhã vencem" (30/12/2026), com a rede simulada.
import React from "react";
import renderer, { act } from "react-test-renderer";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const mockAuth: any = { company: { id: "l1", name: "Loja Exemplo", trade_name: "Loja Exemplo" }, token: "t", isDemo: false, consolidatedView: false };
jest.mock("@/stores/auth", () => ({ useAuthStore: (sel?: any) => (sel ? sel(mockAuth) : mockAuth) }));
const mockPush = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush, back: jest.fn(), replace: jest.fn(), canGoBack: () => true }) }));
jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/painel-vidro/FundoDoPainel", () => ({ FundoDoPainel: () => null }));
jest.mock("@/components/Toast", () => ({ toast: { error: jest.fn(), info: jest.fn(), success: jest.fn() } }));
jest.mock("@/stores/valoresOcultos", () => ({ useValoresOcultos: () => ({ m: (t: string) => t }) }));
jest.mock("@/services/api", () => ({ request: jest.fn(() => Promise.resolve({})) }));
const mockWhats = jest.fn((..._a: any[]) => true);
jest.mock("@/utils/whatsapp", () => ({ openWhatsApp: (...a: any[]) => mockWhats(...a) }));
const mockAnotar = jest.fn(); const mockBuscar = jest.fn(); const mockVencem = jest.fn(); const mockModelos = jest.fn();
jest.mock("@/services/creditApi", () => ({
  creditApi: {
    anotarFiado: (...a: any[]) => mockAnotar(...a), searchCustomers: (...a: any[]) => mockBuscar(...a), vencem: (...a: any[]) => mockVencem(...a),
    listMessageTemplates: (...a: any[]) => mockModelos(...a), getCollectionRules: () => Promise.resolve({}),
  },
}));

import { AnotarFiado } from "@/components/screens/crediario/AnotarFiado";
import { VencemNoDia } from "@/components/screens/crediario/VencemNoDia";

let qc: QueryClient; let arvore: any;
const espera = async (ms = 0) => { await act(async () => { await new Promise((r) => setTimeout(r, ms)); }); };
async function montar(el: any) {
  qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  await act(async () => { arvore = renderer.create(<QueryClientProvider client={qc}>{el}</QueryClientProvider>); });
  await espera(); await espera();
}
const id = (t: string) => arvore.root.findAll((n: any) => n.props.testID === t && (n.props.onPress || n.props.onChangeText || typeof n.type !== "string"))[0];
const tem = (t: string) => arvore.root.findAll((n: any) => n.props.testID === t).length > 0;
const texto = (t: string) => [].concat(id(t).props.children).join("").replace(/\u00a0/g, " ");
const escrever = (t: string, v: string) => act(async () => { id(t).props.onChangeText(v); });
const tocar = async (t: string) => { await act(async () => { id(t).props.onPress(); }); await espera(); await espera(); };
const ok = (nome = "Joana Exemplo", o: any = {}) => ({ customer: { id: "c1", name: nome }, installments: [{ amount_due: 60, covered_amount: 0, ...o }], new_balance: 60 });

beforeEach(() => {
  jest.clearAllMocks();
  mockAuth.consolidatedView = false;
  mockWhats.mockReturnValue(true);
  mockBuscar.mockResolvedValue({ customers: [] });
  mockModelos.mockResolvedValue({ source: "aura", templates: [] });
});
afterEach(async () => { await act(async () => arvore?.unmount()); qc?.clear(); });

describe("Anotar um fiado", () => {
  const preencher = async () => { await escrever("fiado-quem", " Joana  Exemplo "); await escrever("fiado-quanto", "6000"); await escrever("fiado-vence", "10022099".slice(0, 4)); };

  test("falta alguma coisa: diz qual e não chama o servidor", async () => {
    await montar(<AnotarFiado />);
    await tocar("fiado-anotar"); expect(texto("fiado-aviso")).toBe("Diga de quem é o fiado.");
    await escrever("fiado-quem", "Joana"); await tocar("fiado-anotar"); expect(texto("fiado-aviso")).toBe("Diga quanto é o fiado.");
    await escrever("fiado-quanto", "6000"); await tocar("fiado-anotar"); expect(texto("fiado-aviso")).toMatch(/dia e o mês/);
    expect(mockAnotar).not.toHaveBeenCalled();
  });

  test("pessoa nova: vai só o nome, e a tela limpa para o próximo", async () => {
    mockAnotar.mockResolvedValue(ok());
    await montar(<AnotarFiado />); await preencher(); await tocar("fiado-anotar");
    expect(mockAnotar).toHaveBeenCalledTimes(1);
    const [loja, corpo, chave] = mockAnotar.mock.calls[0];
    expect(loja).toBe("l1");
    expect(corpo).toMatchObject({ new_customer: { name: "Joana Exemplo" }, amount: 60 });
    expect(corpo.first_due_date).toMatch(/-02-10$/);
    expect(chave).toMatch(/^fiado-/);
    expect(texto("fiado-feito")).toBe("Anotado: Joana Exemplo, R$ 60,00, vence em 10/02.");
    expect(id("fiado-quem").props.value).toBe("");
    await tocar("fiado-ver"); expect(mockPush).toHaveBeenCalledWith("/crediario?cliente=c1");
  });

  test("dois toques seguidos: um pedido só; caiu a internet: a mesma chave na nova tentativa", async () => {
    mockAnotar.mockRejectedValueOnce(Object.assign(new Error("x"), { isNetworkError: true })).mockResolvedValue(ok());
    await montar(<AnotarFiado />); await preencher();
    await act(async () => { const f = id("fiado-anotar").props.onPress; f(); f(); }); await espera(); await espera();
    expect(mockAnotar).toHaveBeenCalledTimes(1);
    expect(texto("fiado-aviso")).toMatch(/não sai repetido/);
    await tocar("fiado-anotar");
    expect(mockAnotar.mock.calls[1][2]).toBe(mockAnotar.mock.calls[0][2]);
    await preencher(); await tocar("fiado-anotar");
    expect(mockAnotar.mock.calls[2][2]).not.toBe(mockAnotar.mock.calls[0][2]);
  });

  test("nome igual ao de um cadastro: pergunta antes", async () => {
    mockBuscar.mockResolvedValue({ customers: [{ id: "c9", name: "Joana Exemplo", phone: "11900001234" }] });
    mockAnotar.mockResolvedValue(ok());
    await montar(<AnotarFiado />); await preencher(); await tocar("fiado-anotar");
    expect(mockAnotar).not.toHaveBeenCalled(); expect(tem("fiado-mesmo-nome")).toBe(true);
    await tocar("fiado-pessoa-c9");
    expect(mockAnotar.mock.calls[0][1].customer_id).toBe("c9");
    await preencher(); await tocar("fiado-anotar"); await tocar("fiado-outra-pessoa");
    expect(mockAnotar.mock.calls[1][1]).toMatchObject({ new_customer: { name: "Joana Exemplo" } });
  });

  test("o servidor já tinha anotado com outro valor: conta o que ficou e a próxima é outra chave", async () => {
    mockAnotar.mockRejectedValueOnce(Object.assign(new Error("x"), { data: { code: "FIADO_JA_ANOTADO", anotado: { nome: "Joana Exemplo", valor: 50 } } })).mockResolvedValue(ok());
    await montar(<AnotarFiado />); await preencher(); await tocar("fiado-anotar");
    expect(texto("fiado-aviso")).toContain("Joana Exemplo, R$ 50,00");
    await tocar("fiado-anotar");
    expect(mockAnotar.mock.calls[1][2]).not.toBe(mockAnotar.mock.calls[0][2]);
  });

  test("botão É a mesma pessoa vale como tocar na linha; saldo que não bate leva ao cliente", async () => {
    mockBuscar.mockResolvedValue({ customers: [{ id: "c9", name: "Joana Exemplo", phone: "11900001234" }] });
    mockAnotar.mockRejectedValueOnce(Object.assign(new Error("x"), { data: { code: "FIADO_NAO_BATE" } }));
    await montar(<AnotarFiado />); await preencher(); await tocar("fiado-anotar"); await tocar("fiado-mesma-pessoa-c9");
    expect(mockAnotar.mock.calls[0][1].customer_id).toBe("c9");
    expect(texto("fiado-aviso")).toBe("Nada foi anotado. Confira o saldo de Joana Exemplo no Crediário.");
    await tocar("fiado-conferir"); expect(mockPush).toHaveBeenCalledWith("/crediario?cliente=c9");
  });

  test("crédito que a pessoa já tinha, em parte e no todo; e o limite do plano", async () => {
    mockAnotar.mockResolvedValueOnce(ok("Joana Exemplo", { covered_amount: 20 })).mockResolvedValueOnce(ok("Joana Exemplo", { covered_amount: 60 }))
      .mockRejectedValueOnce(Object.assign(new Error("x"), { data: { code: "LIMITE_DE_CLIENTES", limit: 1000 } }));
    await montar(<AnotarFiado />); await preencher(); await tocar("fiado-anotar");
    expect(texto("fiado-feito")).toContain("Joana Exemplo tinha crédito na loja: falta pagar R$ 40,00.");
    await preencher(); await tocar("fiado-anotar");
    expect(texto("fiado-feito")).toContain("O crédito que Joana Exemplo tinha na loja pagou tudo.");
    await preencher(); await tocar("fiado-anotar");
    expect(texto("fiado-aviso")).toBe("Seu plano vai até 1.000 clientes cadastrados.");
    expect(tem("fiado-conferir")).toBe(false);
  });
});

describe("Amanhã vencem", () => {
  const f = (o: any) => ({ customer_id: "c1", company_id: "l1", loja: "Loja Exemplo", nome: "Joana Exemplo", telefone: "11900001234", valor: 60, vencimento: "2027-02-10", parcelas: 1, parcela: "1/1", saldo: 60, confira: false, ...o });
  const dia = (clientes: any[]) => ({ hoje: "2027-02-09", dia: "2027-02-10", n: clientes.length, total: 0, clientes });

  test("cada pessoa com a sua mensagem; editar vale só para ela; Lembrar abre o WhatsApp da loja", async () => {
    mockVencem.mockResolvedValue(dia([f({}), f({ customer_id: "c2", nome: "Dona Cida", valor: 45, confira: true })]));
    await montar(<VencemNoDia dia="2027-02-10" loja={null} />);
    expect(mockVencem).toHaveBeenCalledWith("l1", "2027-02-10");
    expect(texto("vencem-titulo")).toBe("Amanhã vencem 2");
    expect(tem("vencem-confira-c1")).toBe(false); expect(tem("vencem-confira-c2")).toBe(true);
    await tocar("vencem-confira-c2"); expect(mockPush).toHaveBeenCalledWith("/crediario?cliente=c2");
    await escrever("vencem-mensagem", "Oi, Joana, tudo bem?");
    await tocar("vencem-lembrar-c2");
    expect(mockWhats.mock.calls[0][1].replace(/\u00a0/g, " ")).toBe("Oi, Dona Cida! Passando para lembrar do fiado de R$ 45,00, que vence amanhã. Qualquer coisa, me chama.");
    await tocar("vencem-lembrar-c1");
    expect(mockWhats.mock.calls[1]).toEqual(["11900001234", "Oi, Joana, tudo bem?"]);
  });

  test("Todas as lojas: pede todas, mostra só a loja do link", async () => {
    mockAuth.consolidatedView = true;
    mockVencem.mockResolvedValue(dia([f({}), f({ company_id: "l2", customer_id: "c2", loja: "Loja Dois" })]));
    await montar(<VencemNoDia dia="2027-02-10" loja="l2" />);
    expect(mockVencem).toHaveBeenCalledWith(null, "2027-02-10");
    expect(tem("vencem-c1")).toBe(false); expect(tem("vencem-c2")).toBe(true);
    expect(texto("vencem-meta")).toBe("Ter, 9 de fev · Loja Dois");
  });

  test("ninguém no dia, e sem resposta", async () => {
    mockVencem.mockResolvedValue(dia([]));
    await montar(<VencemNoDia dia="amanha" loja={null} />);
    expect(texto("vencem-titulo")).toBe("Amanhã não vence nenhum fiado"); expect(tem("vencem-mensagem")).toBe(false);
    await act(async () => arvore.unmount());
    mockVencem.mockRejectedValue(new Error("x"));
    await montar(<VencemNoDia dia="amanha" loja={null} />);
    expect(tem("vencem-de-novo")).toBe(true);
  });
});
