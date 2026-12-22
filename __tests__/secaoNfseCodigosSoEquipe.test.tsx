// ============================================================
// Cadastro do serviço · seção "Nota de serviço (NFS-e)" (22/12/2026).
// O bloco editável "Reforma tributária (CBS + IBS)" (CST, cClassTrib e
// indicador de operação) é só da equipe. A lojista não vê o bloco, e os
// valores que já estão gravados continuam no formulário: esconder não apaga.
// ============================================================
let mockStaff = false;
jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("expo-secure-store", () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));
jest.mock("@/components/Icon", () => ({ Icon: () => null }));
jest.mock("@/services/api", () => ({ BASE_URL: "http://api.test", request: jest.fn(() => new Promise(() => {})) }));
jest.mock("@/stores/auth", () => ({
  useAuthStore: () => ({ company: { id: "loja-1", name: "Loja Centro" }, token: "t", isStaff: mockStaff }),
}));
jest.mock("@/components/nfse/CampoCodigoTributacao", () => ({ CampoCodigoTributacao: () => null }));

import React from "react";
import renderer, { act } from "react-test-renderer";
import { SecaoNfse } from "@/components/screens/estoque/item-form/SecaoNfse";
import { NFSE_VAZIO } from "@/utils/nfseServico";

const CAMPOS = { ...NFSE_VAZIO, ctribnac: "130501", cst: "000", cclasstrib: "000001", cindop: "050101" };

function montar(onCampos = jest.fn()) {
  let r: renderer.ReactTestRenderer;
  act(() => { r = renderer.create(<SecaoNfse nome="Impressão" grupo={false} campos={CAMPOS} onCampos={onCampos} />); });
  return r!;
}
const porId = (r: renderer.ReactTestRenderer, id: string) => r.root.findAll((n) => n.props && n.props.testID === id);

describe("bloco de códigos da reforma no cadastro do serviço", () => {
  afterEach(() => { mockStaff = false; });

  test("a lojista não vê o bloco editável, nem com valores gravados", () => {
    const r = montar();
    expect(porId(r, "nfse-reforma")).toHaveLength(0);
    expect(porId(r, "nfse-cst")).toHaveLength(0);
    expect(porId(r, "nfse-cclasstrib")).toHaveLength(0);
    expect(porId(r, "nfse-cindop")).toHaveLength(0);
  });

  test("esconder não apaga: a seção não chama onCampos ao montar", () => {
    const onCampos = jest.fn();
    montar(onCampos);
    expect(onCampos).not.toHaveBeenCalled();
  });

  test("a equipe continua vendo e editando o bloco", () => {
    mockStaff = true;
    const r = montar();
    expect(porId(r, "nfse-reforma").length).toBeGreaterThan(0);
    // valores gravados abrem o bloco
    expect(porId(r, "nfse-cst").length).toBeGreaterThan(0);
  });

  test("o resto da seção segue igual para a lojista", () => {
    const r = montar();
    expect(porId(r, "nfse-descricao").length).toBeGreaterThan(0);
    expect(porId(r, "nfse-nbs").length).toBeGreaterThan(0);
  });
});
