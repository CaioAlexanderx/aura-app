// ============================================================
// ap-30b (22/12/2026): o modal do crediário do Caixa sem internet, no app
// para PC. O perfil vem do computador (banco local de verdade, SQLite):
//   1. bloqueada: a frase de sempre e o "Próximo" não avança
//   2. passou do limite (com a venda a prazo já guardada no PC): aviso de
//      que a venda fica em Para conferir; avança normal
//   3. fora do PC: o modal segue o servidor (sem resposta = sem perfil)
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

jest.mock("expo-font", () => ({ useFonts: () => [true], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: "FpktLogo" }));
jest.mock("@/components/Icon", () => ({ Icon: () => null }));
jest.mock("react-native", () => {
  const RN = jest.requireActual("react-native");
  return { ...RN, Modal: ({ visible, children }: any) => (visible ? children : null) };
});

const mockSemRede = Object.assign(new Error("Sem conexão."), { status: 0, isNetworkError: true });
const mockPerfil = jest.fn();
jest.mock("@/services/creditApi", () => ({
  MAX_INSTALLMENTS_CEILING: 500,
  creditApi: {
    getCustomerProfile: (...a: any[]) => mockPerfil(...a),
    getCustomerHistory: () => Promise.reject(mockSemRede),
    previewUnify: () => Promise.reject(mockSemRede),
  },
}));
let mockNoPc = true;
jest.mock("@/lib/desktop", () => ({ ...jest.requireActual("@/lib/desktop"), ehDesktop: () => mockNoPc }));

import { CreditInstallmentModal } from "@/components/screens/pdv/CreditInstallmentModal";
import { abrirBancoLocal, AdaptadorLocal, criarAdaptadorSincrono } from "@/lib/offline/adaptador";
import { carregarTudo, puxarMudancas, ServidorDaDescida } from "@/lib/offline/descida";
import { definirBancoLocal, esquecerBancoLocal } from "@/lib/offline/respostasLocais";
import { vendaDoCaixaPelaFila } from "@/lib/offline/vendaPelaFila";

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { DatabaseSync } = require("node:sqlite");

const u = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const LOJA = u(900);
const P1 = u(1);
const MARIA = u(10);
const JOANA = u(11);

let banco: AdaptadorLocal;
beforeEach(async () => {
  mockNoPc = true;
  mockPerfil.mockReset();
  mockPerfil.mockRejectedValue(mockSemRede);
  banco = await abrirBancoLocal(criarAdaptadorSincrono(new DatabaseSync(":memory:")));
  const srv: ServidorDaDescida = {
    async snapshot(entidade) {
      const itens = entidade === "produtos"
        ? [{ id: P1, dados: { name: "Vestido", price: 100, stock_qty: 9 } }]
        : entidade === "clientes"
          ? [
            { id: MARIA, dados: { name: "Maria", crediario: { limite: 500, saldo_devedor: 350, bloqueado: false, motivo_bloqueio: null } } },
            { id: JOANA, dados: { name: "Joana", crediario: { limite: 0, saldo_devedor: 0, bloqueado: true, motivo_bloqueio: "Atrasou" } } },
          ]
          : [];
      return { entidade, itens, proxima_pagina: null, cursor: "c0" };
    },
    async pull(cursor) { return { mudancas: [], cursor, tem_mais: false, crediario_loja: { max_parcelas: 6, juros_pct: 0 } }; },
  };
  await carregarTudo(banco, srv);
  await puxarMudancas(banco, srv);
  definirBancoLocal(() => banco);
  esquecerBancoLocal();
});
afterEach(async () => { await banco.fechar().catch(() => undefined); });

async function montar(customerId: string, total = 100) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const onConfirm = jest.fn();
  let tree!: renderer.ReactTestRenderer;
  await act(async () => {
    tree = renderer.create(
      <QueryClientProvider client={qc}>
        <CreditInstallmentModal visible companyId={LOJA} customerId={customerId} customerName="Cliente" totalAmount={total} onConfirm={onConfirm} onClose={() => {}} />
      </QueryClientProvider>,
    );
  });
  for (let i = 0; i < 5; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
  return { tree, onConfirm };
}
const textos = (tree: renderer.ReactTestRenderer) =>
  tree.root.findAll((n) => typeof n.props.children === "string").map((n) => n.props.children as string);
const temTexto = (tree: renderer.ReactTestRenderer, t: string) => textos(tree).some((x) => x.includes(t));
const porId = (tree: renderer.ReactTestRenderer, id: string) => tree.root.findAll((n) => n.props.testID === id);

test("1. bloqueada sem internet: a frase de sempre e não avança", async () => {
  const { tree } = await montar(JOANA);
  expect(temTexto(tree, "Cliente com crédito bloqueado. Desbloqueie no dashboard antes de parcelar.")).toBe(true);
  expect(porId(tree, "crediario-sem-internet").length).toBeGreaterThan(0);
  const proximo = tree.root.findAll((n) => n.props.onPress && n.props.disabled !== undefined);
  expect(proximo.some((n) => n.props.disabled === true)).toBe(true);
});

test("2. passou do limite com a venda guardada no PC: avisa, sem score, mostra o limite do computador", async () => {
  // 350 + 100 já guardado = 450 de 500; esta de 100 passa 50.
  await vendaDoCaixaPelaFila(banco, {
    items: [{ product_id: P1, quantity: 1, unit_price: 100 }], payment_method: "crediario", customer_id: MARIA,
  }, { chave: "aaaaaaaa-bbbb-4ccc-8ddd-000000000001", companyId: LOJA, totalDaTela: 100 });
  const { tree } = await montar(MARIA);
  expect(temTexto(tree, "Score")).toBe(false);
  expect(temTexto(tree, "R$ 50,00")).toBe(true); // disponível 500 - 450
  expect(temTexto(tree, "Esta venda passa do limite da cliente em R$ 50,00")).toBe(true);
});

test("3. fora do PC: só o servidor (sem resposta, sem perfil, como antes)", async () => {
  mockNoPc = false;
  const { tree } = await montar(MARIA);
  expect(porId(tree, "crediario-sem-internet")).toHaveLength(0);
  expect(temTexto(tree, "Perfil sem limite configurado")).toBe(true);
});
