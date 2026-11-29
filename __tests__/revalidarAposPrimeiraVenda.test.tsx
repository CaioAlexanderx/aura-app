import React from "react";
import renderer, { act } from "react-test-renderer";

const mockRefresh = jest.fn(() => Promise.resolve());
let mockCompany: any = null;
jest.mock("@/stores/auth", () => ({
  useAuthStore: (sel: any) => sel({ company: mockCompany, refreshMe: mockRefresh }),
}));

import { aguardaPrimeiraVenda, useRevalidarAposPrimeiraVenda } from "@/hooks/useRevalidarAposPrimeiraVenda";

function Probe({ sale }: { sale: any }) { useRevalidarAposPrimeiraVenda(sale); return null; }
const montar = async (sale: any) => {
  let t: any;
  await act(async () => { t = renderer.create(<Probe sale={sale} />); });
  return t;
};

beforeEach(() => { mockRefresh.mockClear(); });

describe("revalida o /auth/me depois da 1ª venda", () => {
  it("aguardaPrimeiraVenda só para a fase teste_aguardando_venda", () => {
    expect(aguardaPrimeiraVenda({ whatsapp_loja: { fase: "teste_aguardando_venda", liberado: false } })).toBe(true);
    expect(aguardaPrimeiraVenda({ whatsapp_loja: { fase: "teste", liberado: true } })).toBe(false);
    expect(aguardaPrimeiraVenda({})).toBe(false);
    expect(aguardaPrimeiraVenda(null)).toBe(false);
  });
  it("loja aguardando: venda concluída chama refreshMe uma vez por venda", async () => {
    mockCompany = { whatsapp_loja: { fase: "teste_aguardando_venda", liberado: false } };
    const t = await montar({ id: "v1" });
    expect(mockRefresh).toHaveBeenCalledTimes(1);
    expect(mockRefresh).toHaveBeenCalledWith({ forcar: true });
    await act(async () => { t.update(<Probe sale={{ id: "v1" }} />); });
    expect(mockRefresh).toHaveBeenCalledTimes(1);
  });
  it("sem venda ainda: não chama", async () => {
    mockCompany = { whatsapp_loja: { fase: "teste_aguardando_venda" } };
    await montar(null);
    expect(mockRefresh).not.toHaveBeenCalled();
  });
  it("qualquer outra loja: nunca chama", async () => {
    for (const c of [{ whatsapp_loja: { fase: "teste" } }, { whatsapp_loja: { fase: "plano" } }, { plan: "essencial" }]) {
      mockCompany = c;
      await montar({ id: "v2" });
    }
    expect(mockRefresh).not.toHaveBeenCalled();
  });
});
