// ============================================================
// Perfumaria, fase 5 (revisão do #1585): PodeGostarBox com o React Query de
// verdade.
//   1. trocar o carrinho não pisca: a lista antiga fica até a nova chegar
//   2. trocar de loja não herda o "fora" (403 de plano) da anterior
//   3. 403 ESTOQUE_SO_CONSULTA: some para aquela pessoa, sem repetir a cada
//      troca de carrinho; outra pessoa na mesma loja continua vendo
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";
import { Text } from "react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
const mockRecomendar = jest.fn();
jest.mock("@/services/olfativoApi", () => ({ olfativoApi: { recomendar: (...a: any[]) => mockRecomendar(...a) } }));

import { PodeGostarBox, _esquecerLojasSemRecomendador } from "@/components/screens/pdv/PodeGostarBox";

const NOITE = "00000000-0000-4000-8000-000000000001";
const CEDRO = "00000000-0000-4000-8000-000000000002";
const DESO = "00000000-0000-4000-8000-000000000003";
const PRODUTOS = [
  { id: NOITE, name: "Noite de Âmbar", price: 459 },
  { id: CEDRO, name: "Cedro & Sal", price: 289 },
  { id: DESO, name: "Desodorante Cedro & Sal", price: 49 },
];
const item = (id: string, nome: string) => ({ base: null, parecidos: [{ product_id: id, nome, pontos: 3, motivo: "mesma família: Amadeirado" }], junto: [] });
const erro = (code: string) => Object.assign(new Error(code), { status: 403, code });

function adiado<T>() {
  let resolver!: (v: T) => void;
  const promessa = new Promise<T>((r) => { resolver = r; });
  return { promessa, resolver };
}
const esperar = (ms: number) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
function texto(tree: any): string {
  return tree.root.findAllByType(Text).map((t: any) => {
    const c = t.props.children;
    return Array.isArray(c) ? c.join("") : String(c ?? "");
  }).join(" ");
}

let qc: QueryClient;
function caixa(props: Partial<React.ComponentProps<typeof PodeGostarBox>>) {
  return (
    <QueryClientProvider client={qc}>
      <PodeGostarBox companyId="loja-a" userId="u-1" customerId={null} carrinho={[NOITE]} produtos={PRODUTOS} onAdd={jest.fn()} {...props} />
    </QueryClientProvider>
  );
}

beforeEach(() => {
  qc = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  mockRecomendar.mockReset();
  _esquecerLojasSemRecomendador();
});
afterEach(() => { qc.clear(); });

it("trocar o carrinho mantém a lista antiga até a nova chegar", async () => {
  mockRecomendar.mockResolvedValueOnce(item(CEDRO, "Cedro & Sal"));
  let tree: any;
  await act(async () => { tree = renderer.create(caixa({})); });
  await esperar(450);
  expect(texto(tree)).toContain("Cedro & Sal");

  const nova = adiado<any>();
  mockRecomendar.mockReturnValueOnce(nova.promessa);
  await act(async () => { tree.update(caixa({ carrinho: [NOITE, CEDRO] })); });
  await esperar(450);
  expect(mockRecomendar).toHaveBeenCalledTimes(2);
  // a nova ainda não chegou: a antiga continua na tela (nada pisca)
  expect(tree.toJSON()).not.toBeNull();
  expect(texto(tree)).toContain("Cedro & Sal");

  await act(async () => { nova.resolver(item(DESO, "Desodorante Cedro & Sal")); });
  await esperar(0);
  expect(texto(tree)).toContain("Desodorante Cedro & Sal");
  expect(texto(tree)).not.toContain("Parecido com");
});

it("trocar de loja não herda o 403 de plano da anterior", async () => {
  mockRecomendar.mockRejectedValueOnce(erro("PLANO_SEM_RECOMENDADOR"));
  let tree: any;
  await act(async () => { tree = renderer.create(caixa({ companyId: "loja-a" })); });
  await esperar(450);
  expect(tree.toJSON()).toBeNull();

  mockRecomendar.mockResolvedValueOnce(item(CEDRO, "Cedro & Sal"));
  await act(async () => { tree.update(caixa({ companyId: "loja-b" })); });
  await esperar(450);
  expect(mockRecomendar).toHaveBeenLastCalledWith("loja-b", expect.objectContaining({ produtos: [NOITE] }));
  expect(texto(tree)).toContain("Cedro & Sal");

  // de volta à loja A: continua fora, sem perguntar de novo
  const chamadas = mockRecomendar.mock.calls.length;
  await act(async () => { tree.update(caixa({ companyId: "loja-a", carrinho: [NOITE, DESO] })); });
  await esperar(450);
  expect(mockRecomendar.mock.calls.length).toBe(chamadas);
  expect(tree.toJSON()).toBeNull();
});

it("403 de \"só consulta\": some para a pessoa sem repetir; outra pessoa vê", async () => {
  mockRecomendar.mockRejectedValue(erro("ESTOQUE_SO_CONSULTA"));
  let tree: any;
  await act(async () => { tree = renderer.create(caixa({ userId: "u-consulta" })); });
  await esperar(450);
  expect(tree.toJSON()).toBeNull();
  expect(mockRecomendar).toHaveBeenCalledTimes(1);

  await act(async () => { tree.update(caixa({ userId: "u-consulta", carrinho: [NOITE, DESO] })); });
  await esperar(450);
  await act(async () => { tree.update(caixa({ userId: "u-consulta", carrinho: [NOITE, DESO, CEDRO] })); });
  await esperar(450);
  expect(mockRecomendar).toHaveBeenCalledTimes(1);

  mockRecomendar.mockReset().mockResolvedValue(item(DESO, "Desodorante Cedro & Sal"));
  await act(async () => { tree.update(caixa({ userId: "u-dono", carrinho: [NOITE, DESO, CEDRO] })); });
  await esperar(450);
  expect(mockRecomendar).toHaveBeenCalledTimes(1);
  expect(texto(tree)).toContain("Desodorante Cedro & Sal");
});
