// ============================================================
// Perfumaria, fase 5: "Parecido com" / "Pode gostar" e "Combina com a compra"
// no Caixa (PodeGostarBox).
//   1. título pela base do carrinho; motivo; preço do cadastro (o servidor não
//      manda preço); tocar chama o mesmo add da grade
//   2. produto que o Caixa não tem não aparece; listas vazias = nada
//   3. sem cliente e sem carrinho: nenhuma chamada
//   4. 403 de plano/frente: a caixa some e a loja não é mais consultada
//   5. a API monta a URL com produtos e cliente e leva o signal (cancela a
//      leitura anterior); a chave espera o carrinho assentar
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";
import { Pressable, Text } from "react-native";

jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));

let mockResposta: any = { data: undefined, error: null };
const mockLeituras: Array<{ chave: string; enabled: boolean }> = [];
let mockQueryFn: any = null;
jest.mock("@tanstack/react-query", () => ({
  useQuery: (o: any) => {
    mockLeituras.push({ chave: (o.queryKey || []).join("|"), enabled: o.enabled !== false });
    mockQueryFn = o.queryFn;
    if (o.enabled === false) return { data: undefined, error: null };
    return mockResposta;
  },
}));
const mockRequest = jest.fn();
jest.mock("@/services/api", () => ({ request: (...a: any[]) => mockRequest(...a) }));

import {
  PodeGostarBox, precoDoCadastro, tituloDaLista, _esquecerLojasSemRecomendador,
} from "@/components/screens/pdv/PodeGostarBox";
import { olfativoApi } from "@/services/olfativoApi";

const NOITE = "00000000-0000-4000-8000-000000000001";
const CEDRO = "00000000-0000-4000-8000-000000000002";
const DESO = "00000000-0000-4000-8000-000000000003";
const SUMIDO = "00000000-0000-4000-8000-000000000004";

const PRODUTOS = [
  { id: NOITE, name: "Noite de Âmbar", price: 459 },
  { id: CEDRO, name: "Cedro & Sal", price: 289 },
  { id: DESO, name: "Desodorante Cedro & Sal", price: 49, emPromocao: true, precoEfetivo: 39.9 },
];

function textoDe(node: any): string {
  return node.findAllByType(Text).map((t: any) => {
    const c = t.props.children;
    return Array.isArray(c) ? c.join("") : String(c ?? "");
  }).join(" ");
}
function porId(tree: any, id: string): any[] {
  return tree.root.findAll((n: any) => n.props && n.props.testID === id && n.type === Pressable);
}
async function montar(el: React.ReactElement) {
  let tree: any;
  await act(async () => { tree = renderer.create(el); });
  // o carrinho "assenta" em 400 ms antes de perguntar
  await act(async () => { jest.advanceTimersByTime(500); });
  return tree;
}

beforeEach(() => {
  jest.useFakeTimers();
  mockLeituras.length = 0;
  mockRequest.mockReset();
  mockResposta = { data: undefined, error: null };
  _esquecerLojasSemRecomendador();
});
afterEach(() => { jest.useRealTimers(); });

describe("helpers", () => {
  test("título e preço do cadastro", () => {
    expect(tituloDaLista("Noite de Âmbar")).toBe("Parecido com Noite de Âmbar");
    expect(tituloDaLista(null)).toBe("Pode gostar");
    expect(precoDoCadastro({ id: "x", price: 289 })).toBe(289);
    expect(precoDoCadastro({ id: "x", price: 49, emPromocao: true, precoEfetivo: 39.9 })).toBe(39.9);
  });
});

describe("Caixa: pode gostar", () => {
  test("parecido com o perfume do carrinho, motivo, preço do cadastro e tocar põe na venda", async () => {
    mockResposta = {
      error: null,
      data: {
        base: NOITE,
        parecidos: [
          { product_id: CEDRO, nome: "Cedro & Sal", pontos: 5, motivo: "mesma família: Amadeirado · cedro e âmbar em comum" },
          { product_id: SUMIDO, nome: "Fora do Caixa", pontos: 3, motivo: "mesma família: Amadeirado" },
        ],
        junto: [{ product_id: DESO, nome: "Desodorante Cedro & Sal", vezes: 14, motivo: "Saiu junto em 14 vendas" }],
      },
    };
    const onAdd = jest.fn();
    const tree = await montar(
      <PodeGostarBox companyId="loja-1" customerId={null} carrinho={[NOITE]} produtos={PRODUTOS} onAdd={onAdd} />,
    );
    const txt = textoDe(tree.root);
    expect(txt).toContain("Parecido com Noite de Âmbar");
    expect(txt).toContain("mesma família: Amadeirado · cedro e âmbar em comum");
    expect(txt).toContain("R$ 289,00");
    expect(txt).toContain("Combina com a compra");
    expect(txt).toContain("Saiu junto em 14 vendas");
    expect(txt).toContain("R$ 39,90");
    expect(txt).not.toContain("Fora do Caixa");

    await act(async () => { porId(tree, "pode-gostar-" + CEDRO)[0].props.onPress(); });
    expect(onAdd).toHaveBeenCalledWith(PRODUTOS[1]);
    await act(async () => { porId(tree, "combina-" + DESO)[0].props.onPress(); });
    expect(onAdd).toHaveBeenLastCalledWith(PRODUTOS[2]);
  });

  test("só cliente: \"Pode gostar\"", async () => {
    mockResposta = { error: null, data: { base: null, parecidos: [{ product_id: CEDRO, nome: "Cedro & Sal", pontos: 2, motivo: "gosta de Amadeirado" }], junto: [] } };
    const tree = await montar(
      <PodeGostarBox companyId="loja-1" customerId="cli-1" carrinho={[]} produtos={PRODUTOS} onAdd={jest.fn()} />,
    );
    expect(textoDe(tree.root)).toContain("Pode gostar");
    expect(textoDe(tree.root)).toContain("gosta de Amadeirado");
    expect(textoDe(tree.root)).not.toContain("Combina com a compra");
    expect(mockLeituras.some((l) => l.enabled && l.chave === "olfativo-recomendar|loja-1|cli-1||")).toBe(true);
  });

  test("listas vazias: nada aparece", async () => {
    mockResposta = { error: null, data: { base: null, parecidos: [], junto: [] } };
    const tree = await montar(
      <PodeGostarBox companyId="loja-1" customerId="cli-1" carrinho={[]} produtos={PRODUTOS} onAdd={jest.fn()} />,
    );
    expect(tree.toJSON()).toBeNull();
  });

  test("sem cliente e sem carrinho: nenhuma leitura", async () => {
    const tree = await montar(
      <PodeGostarBox companyId="loja-1" customerId={null} carrinho={[]} produtos={PRODUTOS} onAdd={jest.fn()} />,
    );
    expect(tree.toJSON()).toBeNull();
    expect(mockLeituras.every((l) => !l.enabled)).toBe(true);
  });

  test("403 de plano: some e não pergunta de novo nesta loja", async () => {
    mockResposta = { data: undefined, error: Object.assign(new Error("plano"), { status: 403, code: "PLANO_SEM_RECOMENDADOR" }) };
    const t1 = await montar(
      <PodeGostarBox companyId="loja-2" customerId="cli-1" carrinho={[NOITE]} produtos={PRODUTOS} onAdd={jest.fn()} />,
    );
    expect(t1.toJSON()).toBeNull();
    mockLeituras.length = 0;
    mockResposta = { error: null, data: { base: null, parecidos: [{ product_id: CEDRO, nome: "Cedro & Sal", pontos: 2, motivo: "x" }], junto: [] } };
    const t2 = await montar(
      <PodeGostarBox companyId="loja-2" customerId="cli-9" carrinho={[NOITE]} produtos={PRODUTOS} onAdd={jest.fn()} />,
    );
    expect(t2.toJSON()).toBeNull();
    expect(mockLeituras.every((l) => !l.enabled)).toBe(true);
  });

  test("a leitura usa os produtos do carrinho e o cliente", async () => {
    mockResposta = { error: null, data: { base: null, parecidos: [], junto: [] } };
    await montar(
      <PodeGostarBox companyId="loja-1" customerId="cli-1" carrinho={[NOITE, DESO]} produtos={PRODUTOS} onAdd={jest.fn()} />,
    );
    mockRequest.mockResolvedValue({ base: null, parecidos: [], junto: [] });
    const ctl = new AbortController();
    await mockQueryFn({ signal: ctl.signal });
    // o signal do React Query vai junto: a leitura velha é cancelada quando o carrinho muda
    expect(mockRequest).toHaveBeenCalledWith(
      "/companies/loja-1/olfativo/recomendar?produtos=" + encodeURIComponent(NOITE + "," + DESO) + "&cliente=cli-1",
      { retry: 0, signal: ctl.signal },
    );
  });

  test("carrinho mudando: espera assentar e a chave segue o carrinho", async () => {
    mockResposta = { error: null, data: { base: null, parecidos: [], junto: [] } };
    let tree: any;
    await act(async () => {
      tree = renderer.create(<PodeGostarBox companyId="loja-1" customerId={null} carrinho={[NOITE]} produtos={PRODUTOS} onAdd={jest.fn()} />);
    });
    await act(async () => { jest.advanceTimersByTime(500); });
    mockLeituras.length = 0;
    await act(async () => {
      tree.update(<PodeGostarBox companyId="loja-1" customerId={null} carrinho={[NOITE, DESO]} produtos={PRODUTOS} onAdd={jest.fn()} />);
    });
    await act(async () => { jest.advanceTimersByTime(100); });
    // ainda não assentou: a chave é a do carrinho anterior
    expect(mockLeituras[mockLeituras.length - 1].chave).toBe("olfativo-recomendar|loja-1||" + NOITE + "|");
    await act(async () => { jest.advanceTimersByTime(400); });
    expect(mockLeituras[mockLeituras.length - 1].chave).toBe("olfativo-recomendar|loja-1||" + NOITE + "," + DESO + "|");
  });
});

describe("API", () => {
  test("sem produtos e sem cliente: só a rota", async () => {
    mockRequest.mockResolvedValue({});
    await olfativoApi.recomendar("loja-1", { produtos: [] });
    expect(mockRequest).toHaveBeenCalledWith("/companies/loja-1/olfativo/recomendar", { retry: 0 });
  });
});

