// A linha sobre a loja online na tela de pausa (29/12/2026): só com a loja
// publicada e com o servidor dizendo que ela não recebe pedidos.
import React from "react";
import renderer, { act } from "react-test-renderer";
import { Text } from "react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

jest.mock("@/components/Icon", () => ({ Icon: () => null }));
jest.mock("expo-router", () => ({ router: { push: jest.fn(), replace: jest.fn() } }));
const mockRequest = jest.fn();
jest.mock("@/services/api", () => ({ request: (...a: any[]) => mockRequest(...a) }));

import {
  LinhaDaLojaOnline, linhaDaLojaOnline, LINHA_DA_LOJA_NO_ATRASO, LINHA_DA_LOJA_NO_FIM_DO_TESTE,
} from "@/components/billing/LinhaDaLojaOnline";
import { AvisoAssine } from "@/components/screens/pdv/AvisoAssine";

const NO_AR = { exists: true, is_published: true };

async function textos(el: React.ReactElement): Promise<string[]> {
  const qc = new QueryClient({ defaultOptions: { queries: { gcTime: 0 } } });
  let t!: renderer.ReactTestRenderer;
  await act(async () => { t = renderer.create(<QueryClientProvider client={qc}>{el}</QueryClientProvider>); });
  await act(async () => { await new Promise((r) => setTimeout(r, 10)); });
  const out = t.root.findAllByType(Text).map((n) => String(n.props.children));
  act(() => { t.unmount(); });
  return out;
}

beforeEach(() => mockRequest.mockReset());

describe("quando a linha aparece", () => {
  it("os textos aprovados, um para cada motivo", () => {
    expect(linhaDaLojaOnline({ ...NO_AR, acesso_pausado: "atraso" }))
      .toBe("Sua loja online continua no ar, mas sem receber pedidos novos até a mensalidade ficar em dia.");
    expect(linhaDaLojaOnline({ ...NO_AR, acesso_pausado: "teste" }))
      .toBe("Sua loja online continua no ar, mas sem receber pedidos novos até você assinar.");
  });

  it.each([
    ["servidor anterior, sem o campo", NO_AR],
    ["loja recebendo pedidos", { ...NO_AR, acesso_pausado: null }],
    ["loja online não publicada", { exists: true, is_published: false, acesso_pausado: "atraso" }],
    ["sem loja online", { exists: false, acesso_pausado: "teste" }],
    ["sem resposta", undefined],
  ])("%s: sem linha", (_n, canal) => { expect(linhaDaLojaOnline(canal)).toBeNull(); });

  it("lê o canal da empresa; consulta que falha não mostra nada", async () => {
    mockRequest.mockResolvedValue({ ...NO_AR, acesso_pausado: "atraso" });
    expect(await textos(<LinhaDaLojaOnline companyId="emp-1" />)).toEqual([LINHA_DA_LOJA_NO_ATRASO]);
    expect(mockRequest).toHaveBeenCalledWith("/companies/emp-1/digital-channel");
    mockRequest.mockRejectedValue(new Error("403"));
    expect(await textos(<LinhaDaLojaOnline companyId="emp-1" />)).toEqual([]);
  });

  it("sem empresa (Todas as lojas): nem consulta", async () => {
    expect(await textos(<LinhaDaLojaOnline companyId={null} />)).toEqual([]);
    expect(mockRequest).not.toHaveBeenCalled();
  });
});

describe("na faixa do Caixa", () => {
  it("fim do teste: a linha vem junto do aviso", async () => {
    mockRequest.mockResolvedValue({ ...NO_AR, acesso_pausado: "teste" });
    const t = await textos(<AvisoAssine trialEndsAt="2026-12-01" caixaVivo lojaOnlineDe="emp-1" />);
    expect(t).toContain("Seu período de teste terminou");
    expect(t).toContain(LINHA_DA_LOJA_NO_FIM_DO_TESTE);
  });

  it("em atraso com tudo liberado: a faixa de sempre, sem consulta", async () => {
    const atraso = { fase: "liberado" as const, pausaTelasEm: "03/01", pausaCaixaEm: "08/01" };
    await textos(<AvisoAssine atraso={atraso} lojaOnlineDe="emp-1" />);
    expect(mockRequest).not.toHaveBeenCalled();
  });
});
