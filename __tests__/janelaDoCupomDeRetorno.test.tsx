// 28/12/2026: a janela "Cupom de retorno" do Crediário é a irmã da de aniversário
// e tinha os mesmos dois defeitos: marcador cru na mensagem e o desconto antigo no
// texto depois de mudar o do cupom. Nomes e números inventados.
jest.mock("@/stores/auth", () => ({ useAuthStore: () => ({ company: { id: "A", trade_name: "Loja Azul" } }) }));
jest.mock("@/components/Icon", () => ({ Icon: () => null }));
jest.mock("@/components/WebPortal", () => ({ WebPortal: ({ children }: any) => children }));
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: jest.fn() } }));
const mockCriar = jest.fn(async (..._a: any[]) => ({ coupon: { id: "k1", code: "VOLTA-ANA-26" } }));
jest.mock("@/services/creditLeadsApi", () => ({ creditLeadsApi: { createCoupon: (...a: any[]) => mockCriar(...a), logContact: jest.fn(async () => ({})) } }));

import React from "react";
import renderer, { act } from "react-test-renderer";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { CreditoLivreCupomModal } from "@/components/crediario/CreditoLivreCupomModal";

const ANA: any = { id: "c1", name: "Ana Teste", phone: "5511999990000", days_since_activity: 40, total_debited: 300 };

test("sem marcador antes de criar; depois, o código e o desconto do cupom", async () => {
  const abriu = jest.fn(() => ({}));
  window.open = abriu as any;
  let t!: renderer.ReactTestRenderer;
  await act(async () => { t = renderer.create(<QueryClientProvider client={new QueryClient()}><CreditoLivreCupomModal visible onClose={() => {}} lead={ANA} /></QueryClientProvider>); });
  const campo = (dica: string) => t.root.findAll((n: any) => n.props?.placeholder === dica && typeof n.props.onChangeText === "function")[0].props;
  const tela = JSON.stringify(t.toJSON());
  expect(tela).not.toMatch(/\{\{|gerado/);
  expect(tela).toContain("O código entra aqui quando você criar.");
  expect(tela).toContain("Vai abrir o WhatsApp para (11) 99999-0000");
  expect(campo("Texto da mensagem...").value.replace(/\u00A0/g, " ")).toContain("10% de desconto no cupom *o código do cupom*");

  await act(async () => { campo("10").onChangeText("15"); });
  const botao = t.root.findAll((n: any) => typeof n.props?.onPress === "function" && n.findAll((x: any) => x.props?.children === "Criar e enviar").length > 0).pop()!;
  await act(async () => { await botao.props.onPress(); });
  expect((mockCriar.mock.calls[0] as any)[2]).toMatchObject({ discount_value: 15 });
  expect(new URL((abriu.mock.calls[0] as any)[0]).searchParams.get("text")).toContain("15% de desconto no cupom *VOLTA-ANA-26*");
  act(() => t.unmount());
});
