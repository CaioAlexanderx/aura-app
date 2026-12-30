// O aviso de itens sem custo, em Vendas: o que foi vendido sem cadastro leva a
// "Guardar no estoque"; o resto continua em "Cadastrar custos" (30/12/2026).
import React from "react";
import renderer, { act } from "react-test-renderer";

const mockPush = jest.fn();
let mockPode = true;
let mockTodas = false;
jest.mock("expo-router", () => ({ router: { push: (...a: any[]) => mockPush(...a) } }));
jest.mock("@/components/vendidos/useGuardarVendido", () => ({ usePodeGuardar: () => mockPode }));
jest.mock("@/stores/auth", () => ({ useAuthStore: () => ({ consolidatedView: mockTodas }) }));
jest.mock("@/hooks/useVisibleModules", () => ({ useVisibleModules: () => new Set(["estoque"]) }));

import { PlacaDoLucro } from "@/components/screens/vendas/PlacaDoLucro";
import { ROTA_VENDIDOS } from "@/utils/vendidosSemCadastro";

const LUCRO = { n_vendas: 4, faturamento: 452, custo: 74.5, lucro: 74.5, margem_pct: 50, receita_com_custo: 149, receita_sem_custo: 303, itens_sem_custo: 3 };
function links(lucro: any) {
  let t: any;
  act(() => { t = renderer.create(<PlacaDoLucro lucro={lucro} mostrar onMostrar={() => {}} rotuloDoPeriodo="Hoje" />); });
  const de = (id: string) => t.root.findAll((n: any) => n.props.testID === id && typeof n.props.onPress === "function")[0];
  return { guardar: de("vendas-guardar-vendidos"), custos: de("vendas-cadastrar-custos") };
}
beforeEach(() => { mockPush.mockClear(); mockPode = true; mockTodas = false; });

test("todos sem cadastro: só Guardar no estoque, que abre a lista dos vendidos", () => {
  const l = links({ ...LUCRO, itens_sem_cadastro: 3 });
  expect(l.custos).toBeUndefined();
  act(() => l.guardar.props.onPress());
  expect(mockPush).toHaveBeenCalledWith(ROTA_VENDIDOS);
});
test("parte sem cadastro: os dois caminhos", () => {
  const l = links({ ...LUCRO, itens_sem_cadastro: 1 });
  expect(l.guardar).toBeTruthy();
  expect(l.custos).toBeTruthy();
});
test.each([
  ["servidor sem o campo", () => {}, {}],
  ["quem não pode guardar", () => { mockPode = false; }, { itens_sem_cadastro: 3 }],
  ["Todas as lojas", () => { mockTodas = true; }, { itens_sem_cadastro: 3 }],
])("%s: fica como sempre foi", (_n, prepara, campo) => {
  prepara();
  const l = links({ ...LUCRO, ...campo });
  expect(l.guardar).toBeUndefined();
  expect(l.custos).toBeTruthy();
});
