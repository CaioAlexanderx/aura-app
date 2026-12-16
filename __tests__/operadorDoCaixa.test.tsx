// ============================================================
// ap-33 (14/12/2026): operador por PIN e licença offline no Caixa do app
// para PC, e o PIN do Caixa em Configurações › Aparelhos.
//
// Trava:
//   1. fora do app para PC: nada aparece (Caixa e Configurações como antes)
//   2. no PC: faixa da licença a partir do 3º dia e na vencida; "Entrar com
//      PIN" abre "Quem vai vender"; PIN errado avisa; PIN certo (teclado na
//      tela ou físico) vira a operadora e a vendedora da venda
//   3. venda nova (carrinho vazio, sem vendedora): a operadora volta sozinha
//   5. lista de vendedoras do Caixa (useEscolhaComPin): no PC, quem tem PIN
//      só é escolhida com o PIN dela (sem trocar a operadora); sem PIN, a
//      própria operadora e fora do PC escolhem direto; a trava é a mesma
//   4. Configurações: a vendedora define o próprio PIN (dois campos iguais),
//      erro do servidor no cartão; dono apaga com confirmação
// Banco local de verdade (node:sqlite) e o verificador calculado como o
// servidor (Aura-backend pinOperador.js).
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";

jest.mock("expo-font", () => ({ useFonts: () => [true], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("expo-router", () => ({ router: { push: jest.fn() }, useRouter: () => ({ push: jest.fn() }) }));
// O <Modal> do react-native-web monta por portal (o test renderer não sabe): achata.
jest.mock("react-native", () => {
  const RN = jest.requireActual("react-native");
  return { ...RN, Modal: ({ visible, children }: any) => (visible ? children : null) };
});
const mockRequest = jest.fn();
jest.mock("@/services/api", () => ({ request: (...a: any[]) => mockRequest(...a) }));
let mockAuth: any = {};
jest.mock("@/stores/auth", () => {
  const useAuthStore: any = (sel?: any) => (typeof sel === "function" ? sel(mockAuth) : mockAuth);
  useAuthStore.getState = () => mockAuth;
  return { useAuthStore };
});
let mockNoPc = true;
jest.mock("@/lib/desktop", () => ({ ...jest.requireActual("@/lib/desktop"), ehDesktop: () => mockNoPc }));
let mockDb: any = null;
jest.mock("@/lib/offline/bancoDoDesktop", () => ({ abrirBancoDoDesktop: () => (mockNoPc ? mockDb : null) }));
const mockSync = jest.fn();
jest.mock("@/lib/offline/motor", () => ({ pedirSincronizacao: () => mockSync() }));

import { criarAdaptadorSincrono, abrirBancoLocal } from "@/lib/offline/adaptador";
import { OperadorDoCaixa, useEscolhaComPin } from "@/components/desktop/OperadorDoCaixa";
import { BlocoPinDoCaixa } from "@/components/screens/configuracoes/casca/pinDoCaixa";
import { lerOperadorAtual, ERROS_ATE_TRAVAR } from "@/lib/offline/pinLocal";

// eslint-disable-next-line @typescript-eslint/no-var-requires
const nodeCrypto = require("crypto");
// O jsdom não tem crypto.subtle: o do Node (o mesmo WebCrypto do Electron).
if (!(globalThis as any).crypto?.subtle) {
  Object.defineProperty(globalThis, "crypto", { value: nodeCrypto.webcrypto, configurable: true });
}
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { DatabaseSync } = require("node:sqlite");

const DEVICE = "dev_01JPPPPPPPPPPPPPPPPPPPPPPP";
const ANA = "11111111-1111-4111-8111-111111111111";
const BIA = "22222222-2222-4222-8222-222222222222";
const DIA = 86400000;

function pinDoServidor(pin: string, employeeId: string) {
  const sal = nodeCrypto.randomBytes(16);
  const hash = nodeCrypto.pbkdf2Sync(pin, sal, 1000, 32, "sha256");
  const verificador = nodeCrypto.createHmac("sha256", hash).update(`aura-pin-v1|${DEVICE}|${employeeId}`).digest("base64url");
  return { v: 1, algoritmo: "pbkdf2-sha256", iteracoes: 1000, sal: sal.toString("base64url"), verificador };
}

async function bancoComVendedoras(expira: string | null) {
  const db = await abrirBancoLocal(criarAdaptadorSincrono(new DatabaseSync(":memory:")));
  await db.lote([
    { sql: `INSERT INTO meta (chave, valor) VALUES ('device_id', ?)`, params: [DEVICE] },
    { sql: `INSERT INTO meta (chave, valor) VALUES ('company_id', 'c1')` },
    ...(expira ? [{ sql: `INSERT INTO meta (chave, valor) VALUES ('licenca_expira_em', ?)`, params: [expira] }] : []),
    { sql: "INSERT INTO vendedores (id, dados, atualizado_em) VALUES (?, ?, ?)", params: [ANA, JSON.stringify({ name: "Ana Souza", pin: pinDoServidor("2580", ANA) }), "x"] },
    { sql: "INSERT INTO vendedores (id, dados, atualizado_em) VALUES (?, ?, ?)", params: [BIA, JSON.stringify({ name: "Bia", pin: null }), "x"] },
  ]);
  return db;
}

function textos(node: any, out: string[] = []): string[] {
  if (node == null) return out;
  if (typeof node === "string") { out.push(node); return out; }
  if (Array.isArray(node)) { node.forEach((n) => textos(n, out)); return out; }
  textos(node.children, out);
  return out;
}
const tudo = (t: renderer.ReactTestRenderer) => textos(t.toJSON()).join("");
const tem = (t: renderer.ReactTestRenderer, id: string) => t.root.findAll((n) => (n.props as any).testID === id).length > 0;
const apertar = async (t: renderer.ReactTestRenderer, id: string) => {
  const alvo = t.root.findAll((n) => (n.props as any).testID === id).find((n) => typeof (n.props as any).onPress === "function");
  if (!alvo) throw new Error("sem botão " + id);
  await act(async () => { await (alvo.props as any).onPress(); });
};
const digitar = async (t: renderer.ReactTestRenderer, id: string, valor: string) => {
  const alvo = t.root.findAll((n) => (n.props as any).testID === id).find((n) => typeof (n.props as any).onChangeText === "function");
  if (!alvo) throw new Error("sem campo " + id);
  await act(async () => { (alvo.props as any).onChangeText(valor); });
};
/** Espera as promessas do banco e do WebCrypto. */
const assentar = async (n = 8) => { for (let i = 0; i < n; i++) await act(async () => { await new Promise((r) => setTimeout(r, 5)); }); };

beforeEach(() => {
  mockNoPc = true;
  mockRequest.mockReset();
  mockSync.mockReset();
  mockAuth = { token: "t", company: { id: "c1" }, consolidatedView: false };
});

describe("Caixa do PC: operador por PIN e licença", () => {
  test("fora do app para PC: nada aparece", async () => {
    mockNoPc = false;
    mockDb = await bancoComVendedoras(null);
    let t!: renderer.ReactTestRenderer;
    await act(async () => { t = renderer.create(<OperadorDoCaixa vendedoraDaVenda={null} carrinhoVazio aoTrocar={jest.fn()} />); });
    await assentar(2);
    expect(t.toJSON()).toBeNull();
    let c!: renderer.ReactTestRenderer;
    await act(async () => { c = renderer.create(<BlocoPinDoCaixa />); });
    expect(c.toJSON()).toBeNull();
    expect(mockRequest).not.toHaveBeenCalled();
  });

  test("faixa da licença no 3º dia e vencida; sem aviso antes", async () => {
    for (const [resta, tipo] of [[6 * DIA, null], [4 * DIA - 1000, "aviso"], [-1000, "vencida"]] as const) {
      mockDb = await bancoComVendedoras(new Date(Date.now() + resta).toISOString());
      let t!: renderer.ReactTestRenderer;
      await act(async () => { t = renderer.create(<OperadorDoCaixa vendedoraDaVenda={null} carrinhoVazio={false} aoTrocar={jest.fn()} />); });
      await assentar(3);
      expect([tipo, tem(t, "faixa-licenca-aviso"), tem(t, "faixa-licenca-vencida")]).toEqual([tipo, tipo === "aviso", tipo === "vencida"]);
      if (tipo === "aviso") expect(tudo(t)).toContain("3 dias sem internet.");
      if (tipo === "vencida") expect(tudo(t)).toContain("Sem internet, o Caixa deste computador não registra vendas");
      act(() => { t.unmount(); });
    }
  });

  test("entrar com PIN: errado avisa; certo vira a operadora e a vendedora da venda", async () => {
    mockDb = await bancoComVendedoras(new Date(Date.now() + 6 * DIA).toISOString());
    const aoTrocar = jest.fn();
    let t!: renderer.ReactTestRenderer;
    await act(async () => { t = renderer.create(<OperadorDoCaixa vendedoraDaVenda={null} carrinhoVazio={false} aoTrocar={aoTrocar} />); });
    await assentar(3);
    expect(tudo(t)).toContain("Entrar com PIN");
    await apertar(t, "operador-trocar");
    await assentar(2);
    expect(tudo(t)).toContain("Quem vai vender");
    // Só quem tem PIN vira botão; a outra aparece na dica.
    expect(tem(t, "pin-quem-" + ANA)).toBe(true);
    expect(tem(t, "pin-quem-" + BIA)).toBe(false);
    expect(tudo(t)).toContain("Sem PIN: Bia");
    expect(tudo(t)).toMatch(/Vende sem internet até \d\d\/\d\d/);

    // Só uma com PIN: já vem escolhida.
    for (const k of ["1", "1", "1", "1"]) await apertar(t, "pin-tecla-" + k);
    await assentar();
    expect(tudo(t)).toContain("PIN errado.");
    expect(aoTrocar).not.toHaveBeenCalled();

    // Teclado físico (o evento sobe do document até a janela).
    for (const k of ["2", "5", "8", "0"]) await act(async () => { document.dispatchEvent(new window.KeyboardEvent("keydown", { key: k, bubbles: true })); });
    await assentar();
    expect(aoTrocar).toHaveBeenCalledWith({ id: ANA, nome: "Ana Souza" });
    expect(tem(t, "pin-teclado")).toBe(false);
    expect(tudo(t)).toContain("Vendendo");
    expect(tudo(t)).toContain("Ana Souza");
    expect(await lerOperadorAtual(mockDb)).toMatchObject({ id: ANA });
    act(() => { t.unmount(); });
  });

  test("venda nova: a operadora volta a ser a vendedora sozinha", async () => {
    mockDb = await bancoComVendedoras(null);
    await mockDb.lote([
      { sql: `INSERT INTO meta (chave, valor) VALUES ('operador.employee_id', ?)`, params: [ANA] },
      { sql: `INSERT INTO meta (chave, valor) VALUES ('operador.nome', 'Ana Souza')` },
    ]);
    const aoTrocar = jest.fn();
    let t!: renderer.ReactTestRenderer;
    await act(async () => { t = renderer.create(<OperadorDoCaixa vendedoraDaVenda={BIA} carrinhoVazio aoTrocar={aoTrocar} />); });
    await assentar(3);
    expect(aoTrocar).not.toHaveBeenCalled(); // a venda já tem vendedora
    await act(async () => { t.update(<OperadorDoCaixa vendedoraDaVenda={null} carrinhoVazio aoTrocar={aoTrocar} />); });
    expect(aoTrocar).toHaveBeenCalledWith({ id: ANA, nome: "Ana Souza" });
    act(() => { t.unmount(); });
  });

  test("cópia de outra loja ou visão consolidada: nada aparece e a operadora não vai na venda", async () => {
    mockDb = await bancoComVendedoras(null);
    await mockDb.lote([
      { sql: `INSERT INTO meta (chave, valor) VALUES ('operador.employee_id', ?)`, params: [ANA] },
      { sql: `INSERT INTO meta (chave, valor) VALUES ('operador.nome', 'Ana Souza')` },
    ]);
    for (const auth of [{ token: "t", company: { id: "outra" }, consolidatedView: false }, { token: "t", company: { id: "c1" }, consolidatedView: true }]) {
      mockAuth = auth;
      const aoTrocar = jest.fn();
      let t!: renderer.ReactTestRenderer;
      await act(async () => { t = renderer.create(<OperadorDoCaixa vendedoraDaVenda={null} carrinhoVazio aoTrocar={aoTrocar} />); });
      await assentar(3);
      expect(t.toJSON()).toBeNull();
      expect(aoTrocar).not.toHaveBeenCalled();
      act(() => { t.unmount(); });
    }
  });
});

describe("Caixa do PC: escolher na lista de vendedoras pede o PIN", () => {
  let escolha: ReturnType<typeof useEscolhaComPin>;
  function Lista() {
    escolha = useEscolhaComPin();
    return <>{escolha.teclado}</>;
  }
  async function montar() {
    let t!: renderer.ReactTestRenderer;
    await act(async () => { t = renderer.create(<Lista />); });
    return t;
  }
  const escolher = async (id: string, nome: string, aoConfirmar: () => void) => {
    await act(async () => { await escolha.escolher({ id, nome }, aoConfirmar); });
    await assentar(2);
  };
  const pin = async (t: renderer.ReactTestRenderer, p: string) => {
    for (const k of p.split("")) await apertar(t, "pin-tecla-" + k);
    await assentar();
  };

  test("com PIN: só escolhe com o PIN certo, e não troca a operadora", async () => {
    mockDb = await bancoComVendedoras(null);
    const t = await montar();
    const ok = jest.fn();
    await escolher(ANA, "Ana Souza", ok);
    expect(tem(t, "pin-teclado")).toBe(true);
    expect(tem(t, "pin-quem-" + ANA)).toBe(true);
    expect(ok).not.toHaveBeenCalled();
    await pin(t, "1111");
    expect(tudo(t)).toContain("PIN errado.");
    expect(ok).not.toHaveBeenCalled();
    await pin(t, "2580");
    expect(ok).toHaveBeenCalledTimes(1);
    expect(tem(t, "pin-teclado")).toBe(false);
    expect(await lerOperadorAtual(mockDb)).toBeNull();
    act(() => { t.unmount(); });
  });

  test("fechar o teclado não escolhe ninguém", async () => {
    mockDb = await bancoComVendedoras(null);
    const t = await montar();
    const ok = jest.fn();
    await escolher(ANA, "Ana Souza", ok);
    await apertar(t, "pin-fechar");
    expect(tem(t, "pin-teclado")).toBe(false);
    expect(ok).not.toHaveBeenCalled();
    act(() => { t.unmount(); });
  });

  test("sem PIN, a própria operadora e fora do PC: escolhe direto", async () => {
    mockDb = await bancoComVendedoras(null);
    let t = await montar();
    const bia = jest.fn();
    await escolher(BIA, "Bia", bia);
    expect(bia).toHaveBeenCalledTimes(1);
    expect(tem(t, "pin-teclado")).toBe(false);
    // Ana já entrou por PIN neste computador: não pede de novo.
    await mockDb.lote([
      { sql: `INSERT INTO meta (chave, valor) VALUES ('operador.employee_id', ?)`, params: [ANA] },
      { sql: `INSERT INTO meta (chave, valor) VALUES ('operador.nome', 'Ana Souza')` },
    ]);
    const ana = jest.fn();
    await escolher(ANA, "Ana Souza", ana);
    expect(ana).toHaveBeenCalledTimes(1);
    act(() => { t.unmount(); });
    // Navegador e celular: como antes.
    mockNoPc = false;
    t = await montar();
    expect(t.toJSON()).toBeNull();
    const fora = jest.fn();
    await escolher(ANA, "Ana Souza", fora);
    expect(fora).toHaveBeenCalledTimes(1);
    act(() => { t.unmount(); });
  });

  test("a trava é a mesma do Trocar: erros seguidos travam a vendedora", async () => {
    mockDb = await bancoComVendedoras(null);
    const t = await montar();
    const ok = jest.fn();
    await escolher(ANA, "Ana Souza", ok);
    for (let i = 0; i < ERROS_ATE_TRAVAR; i++) await pin(t, "1111");
    expect(tudo(t)).toMatch(/Muitas tentativas\. Espere \d+ s\./);
    await pin(t, "2580");
    expect(ok).not.toHaveBeenCalled();
    expect(tudo(t)).toContain("Muitas tentativas");
    act(() => { t.unmount(); });
    // No "Trocar" a Ana também está travada.
    const aoTrocar = jest.fn();
    let o!: renderer.ReactTestRenderer;
    await act(async () => { o = renderer.create(<OperadorDoCaixa vendedoraDaVenda={null} carrinhoVazio={false} aoTrocar={aoTrocar} />); });
    await assentar(3);
    await apertar(o, "operador-trocar");
    await assentar(2);
    await pin(o, "2580");
    expect(aoTrocar).not.toHaveBeenCalled();
    expect(tudo(o)).toContain("Muitas tentativas");
    act(() => { o.unmount(); });
  });
});

describe("Configurações › PIN do Caixa", () => {
  const LISTA = {
    pronto: true, pode_gerir: false,
    vendedoras: [
      { employee_id: BIA, nome: "Bia", eu: false, pode_mexer: false, tem_pin: false, pin_definido_em: null },
      { employee_id: ANA, nome: "Ana Souza", eu: true, pode_mexer: true, tem_pin: false, pin_definido_em: null },
    ],
  };

  test("a vendedora define o próprio PIN; os dois campos têm de bater; erro do servidor fica no cartão", async () => {
    mockRequest.mockImplementation(async (url: string, o: any) => {
      if (!o || !o.method) return LISTA;
      if (o.method === "PUT" && o.body.pin === "1234") throw Object.assign(new Error("x"), { status: 400, data: { code: "PIN_FRACO" } });
      return { employee_id: ANA, tem_pin: true };
    });
    let t!: renderer.ReactTestRenderer;
    await act(async () => { t = renderer.create(<BlocoPinDoCaixa />); });
    await assentar(2);
    expect(tudo(t)).toContain("PIN do Caixa");
    expect(tudo(t)).toContain("Você define só o seu PIN");
    expect(tem(t, "pin-definir-" + BIA)).toBe(false);

    await apertar(t, "pin-definir-" + ANA);
    await digitar(t, "pin-campo-" + ANA, "12a34");
    await digitar(t, "pin-repete-" + ANA, "1235");
    await apertar(t, "pin-salvar-" + ANA);
    expect(tudo(t)).toContain("Os dois PINs não são iguais.");
    await digitar(t, "pin-repete-" + ANA, "1234");
    await apertar(t, "pin-salvar-" + ANA);
    expect(tudo(t)).toContain("fácil demais");

    await digitar(t, "pin-campo-" + ANA, "2580");
    await digitar(t, "pin-repete-" + ANA, "2580");
    await apertar(t, "pin-salvar-" + ANA);
    await assentar(2);
    const put = mockRequest.mock.calls.filter(([, o]) => o && o.method === "PUT").pop();
    expect(put[0]).toBe(`/companies/c1/sync/pins/${ANA}`);
    expect(put[1]).toMatchObject({ method: "PUT", body: { pin: "2580" } });
    expect(mockSync).toHaveBeenCalled();
    expect(tem(t, "pin-campo-" + ANA)).toBe(false);
    act(() => { t.unmount(); });
  });

  test("dono apaga o PIN de outra com confirmação", async () => {
    const lista = { ...LISTA, pode_gerir: true, vendedoras: [{ ...LISTA.vendedoras[0], pode_mexer: true, tem_pin: true, pin_definido_em: "2026-12-14T15:00:00Z" }] };
    mockRequest.mockImplementation(async (_url: string, o: any) => (!o || !o.method ? lista : { employee_id: BIA, tem_pin: false }));
    let t!: renderer.ReactTestRenderer;
    await act(async () => { t = renderer.create(<BlocoPinDoCaixa />); });
    await assentar(2);
    expect(tudo(t)).toContain("PIN definido em 14/12");
    await apertar(t, "pin-apagar-" + BIA);
    expect(mockRequest.mock.calls.some(([, o]) => o && o.method === "DELETE")).toBe(false);
    expect(tudo(t)).toContain("Apagar o PIN de Bia?");
    await apertar(t, "pin-sim-apagar-" + BIA);
    expect(mockRequest.mock.calls.find(([, o]) => o && o.method === "DELETE")[0]).toBe(`/companies/c1/sync/pins/${BIA}`);
    act(() => { t.unmount(); });
  });

  test("consolidado: pede para escolher a loja, sem chamar o servidor", async () => {
    mockAuth = { ...mockAuth, consolidatedView: true };
    let t!: renderer.ReactTestRenderer;
    await act(async () => { t = renderer.create(<BlocoPinDoCaixa />); });
    expect(tudo(t)).toContain("O PIN é de cada loja");
    expect(mockRequest).not.toHaveBeenCalled();
  });
});
