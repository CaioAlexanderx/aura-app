// 22/12/2026 — vale-presente no fim da Troca: o que saiu ou voltou para o
// vale, o saldo, e a forma própria na nota.
import React from "react";
import renderer, { act } from "react-test-renderer";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

jest.mock("expo-font", () => ({ useFonts: () => [true], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("expo-secure-store", () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));
jest.mock("@/components/Icon", () => ({ Icon: () => null }));
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() } }));
jest.mock("@/services/printWindow", () => ({ openPrintWindow: jest.fn() }));
jest.mock("@/services/api", () => ({ BASE_URL: "http://api.test", request: jest.fn() }));
jest.mock("@/services/nfceApi", () => ({ nfceApi: { getConfig: jest.fn().mockResolvedValue({ config: null }), emit: jest.fn() } }));
jest.mock("@/stores/auth", () => ({ useAuthStore: () => ({ company: { id: "loja-1" }, token: "t", isDemo: false }) }));
const mockNota = jest.fn();
jest.mock("@/components/screens/pdv/NfceActions", () => ({ NfceActions: (p: any) => { mockNota(p); return null; } }));

import { Step5Success } from "@/components/screens/pdv/troca/Step5Success";

const VALE = { codigo: "VP-7K4M-92QX", valor_inicial: 100, saldo: 30, valido_ate: "2027-12-22", para_quem: null, vencido: false };
function texto(n: any): string {
  if (n == null || n === false) return "";
  if (typeof n === "string") return n;
  if (Array.isArray(n)) return n.map(texto).join(" ");
  return texto(n.children);
}
async function montar(props: any) {
  let t!: renderer.ReactTestRenderer;
  await act(async () => {
    t = renderer.create(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <Step5Success companyId="loja-1" selectedSales={[]} returnedValue={80} newValue={0} netAmount={0} onClose={() => {}} onNew={() => {}} {...props} />
      </QueryClientProvider>,
    );
  });
  return texto(t.toJSON());
}
const novo = [{ product_id: "p1", product_name: "Vestido", quantity: 1, unit_price: 220 }];
beforeEach(() => jest.clearAllMocks());

it("vale e Pix: recebido é só o Pix, saldo à vista, nota com as três formas", async () => {
  const t = await montar({
    newValue: 220, netAmount: 140, paymentSplits: [{ method: "pix", amount: 40 }],
    result: { sale: { id: "s1" }, new_items: novo, vale_presente: { usados: [{ ...VALE, saldo: 0, usado: 100 }], devolvidos: [], nao_usado: false } },
  });
  expect(t).toContain("Usado agora");
  expect(t).toContain("Saldo que sobra");
  expect(t).toMatch(/Recebido do cliente R\$ 40,00/);
  expect(mockNota.mock.calls[0][0].payments).toEqual([
    { method: "vale_presente", value: 100 }, { method: "pix", value: 40 }, { method: "credito_troca", value: 80 },
  ]);
});

it("vale cobre tudo: nada recebido e nenhum dinheiro na nota", async () => {
  const t = await montar({
    newValue: 150, netAmount: 70, paymentSplits: [],
    result: { sale: { id: "s1", payment_method: "vale_presente" }, new_items: [{ ...novo[0], unit_price: 150 }], vale_presente: { usados: [{ ...VALE, usado: 70 }], devolvidos: [], nao_usado: false } },
  });
  expect(t).not.toContain("Recebido do cliente");
  expect(mockNota.mock.calls[0][0].payments).toEqual([{ method: "vale_presente", value: 70 }, { method: "credito_troca", value: 80 }]);
});

it("voltou para o vale: mostra o saldo e não diz que devolveu dinheiro", async () => {
  const t = await montar({
    netAmount: -80, paymentSplits: [],
    result: { sale: { id: "s1" }, new_items: [], vale_presente: { usados: [], devolvidos: [{ ...VALE, saldo: 110, devolvido: 80 }], nao_usado: false } },
  });
  // Uma vez só: na linha do resumo. A caixa do vale fica com o saldo.
  expect(t.split("De volta ao vale-presente")).toHaveLength(2);
  expect(t).toMatch(/R\$\s110,00 de saldo/);
  expect(t).not.toContain("Devolvido ao cliente");
});

it("lido e não usado", async () => {
  const t = await montar({ netAmount: -80, valeNaoUsado: true, result: { sale: { id: "s1" }, new_items: [] } });
  expect(t).toContain("O vale-presente não foi usado");
  expect(t).toMatch(/Devolvido ao cliente R\$ 80,00/);
});

it("sem vale: nada muda", async () => {
  const t = await montar({ newValue: 220, netAmount: 140, paymentSplits: [{ method: "pix", amount: 140 }], result: { sale: { id: "s1" }, new_items: novo } });
  expect(t).not.toMatch(/vale-presente/i);
  expect(t).toMatch(/Recebido do cliente R\$ 140,00/);
});
