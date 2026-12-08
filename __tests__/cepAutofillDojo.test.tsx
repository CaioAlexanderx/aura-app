// ============================================================
// #1489 — CEP preenche rua, bairro, cidade e UF (hooks/useCepAutofill)
//
//   - regra pura de mescla (CEP novo substitui; digitado em voo vence)
//   - hook: found / notfound / error / idle, com ViaCEP mockado
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";
import {
  mesclarEnderecoDoCep, mensagemDoCep, useCepAutofill, type CamposDoCep,
} from "@/hooks/useCepAutofill";

const VAZIO: CamposDoCep = { street: "", neighborhood: "", city: "", state: "" };
const PAULISTA = { logradouro: "Avenida Paulista", bairro: "Bela Vista", localidade: "São Paulo", uf: "SP" };

function respostaOk(j: any): typeof fetch {
  return (jest.fn(async () => ({ ok: true, status: 200, json: async () => j })) as unknown) as typeof fetch;
}

describe("mesclarEnderecoDoCep", () => {
  const achado: CamposDoCep = { street: "Avenida Paulista", neighborhood: "Bela Vista", city: "São Paulo", state: "SP" };

  it("preenche tudo quando está vazio", () => {
    expect(mesclarEnderecoDoCep(VAZIO, VAZIO, achado)).toEqual(achado);
  });

  it("CEP novo substitui o endereço antigo (aluno que mudou de casa)", () => {
    const antigo = { street: "Rua Velha", neighborhood: "Centro", city: "Belém", state: "PA" };
    expect(mesclarEnderecoDoCep(antigo, antigo, achado)).toEqual(achado);
  });

  it("o que foi digitado durante a busca vence", () => {
    const agora = { ...VAZIO, neighborhood: "Bairro digitado" };
    expect(mesclarEnderecoDoCep(VAZIO, agora, achado)).toEqual({
      street: "Avenida Paulista", city: "São Paulo", state: "SP",
    });
  });

  it("CEP geral sem rua mantém a rua escrita", () => {
    const antes = { ...VAZIO, street: "Rua do Sítio" };
    const p = mesclarEnderecoDoCep(antes, antes, { street: "", neighborhood: "", city: "Ourém", state: "PA" });
    expect(p).toEqual({ city: "Ourém", state: "PA" });
  });
});

describe("mensagemDoCep", () => {
  it("erro só em notfound/error", () => {
    expect(mensagemDoCep("notfound").erro).toMatch(/não encontrado/);
    expect(mensagemDoCep("error").erro).toMatch(/Não deu/);
    expect(mensagemDoCep("loading").hint).toMatch(/Buscando/);
    expect(mensagemDoCep("found").erro).toBeUndefined();
  });
});

function montar(buscar: typeof fetch, inicial: CamposDoCep = VAZIO) {
  const out: { api?: ReturnType<typeof useCepAutofill>; campos: CamposDoCep } = { campos: { ...inicial } };
  function Comp() {
    const [campos, setCampos] = React.useState<CamposDoCep>(inicial);
    out.campos = campos;
    out.api = useCepAutofill({ campos, aplicar: (p) => setCampos((c) => ({ ...c, ...p })), buscar });
    return null;
  }
  act(() => { renderer.create(<Comp />); });
  return out;
}

describe("useCepAutofill", () => {
  it("8º dígito busca e preenche; status found", async () => {
    const buscar = respostaOk(PAULISTA);
    const h = montar(buscar);
    await act(async () => { await h.api!.aoMudarCep("01310-100"); });
    expect(buscar).toHaveBeenCalledWith("https://viacep.com.br/ws/01310100/json/");
    expect(h.campos).toEqual({ street: "Avenida Paulista", neighborhood: "Bela Vista", city: "São Paulo", state: "SP" });
    expect(h.api!.status).toBe("found");
  });

  it("menos de 8 dígitos não busca", async () => {
    const buscar = respostaOk(PAULISTA);
    const h = montar(buscar);
    await act(async () => { await h.api!.aoMudarCep("01310-1"); });
    expect(buscar).not.toHaveBeenCalled();
    expect(h.api!.status).toBe("idle");
  });

  it("CEP inexistente avisa e não mexe nos campos", async () => {
    const inicial = { street: "Rua A", neighborhood: "B", city: "C", state: "PA" };
    const h = montar(respostaOk({ erro: true }), inicial);
    await act(async () => { await h.api!.aoMudarCep("99999-999"); });
    expect(h.api!.status).toBe("notfound");
    expect(h.api!.erro).toMatch(/não encontrado/);
    expect(h.campos).toEqual(inicial);
  });

  it("falha de rede vira erro e deixa tentar de novo", async () => {
    const falha = (jest.fn(async () => { throw new Error("offline"); }) as unknown) as typeof fetch;
    const h = montar(falha);
    await act(async () => { await h.api!.aoMudarCep("01310-100"); });
    expect(h.api!.status).toBe("error");
    await act(async () => { await h.api!.aoMudarCep("01310-100"); });
    expect(falha).toHaveBeenCalledTimes(2);
  });
});
