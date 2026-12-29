// 29/12/2026: em Veículos o menu acendia também a Ordem de Serviço.
import { rotaDoMenuAberta } from "@/utils/rotaDoMenu";

describe("item aberto no menu", () => {
  it("Veículos não acende a Ordem de Serviço", () => {
    expect(rotaDoMenuAberta("/veiculos", "/veiculos")).toBe(true);
    expect(rotaDoMenuAberta("/veiculos/v1", "/os")).toBe(false);
    expect(rotaDoMenuAberta("/financeiro/produtos", "/os")).toBe(false);
    expect(rotaDoMenuAberta("/conferencia-estoque", "/nfe")).toBe(false);
  });
  it("o resto segue: a rota, as telas dentro dela e as que levam o nome dela", () => {
    expect(rotaDoMenuAberta("/os", "/os")).toBe(true);
    expect(rotaDoMenuAberta("/os/os-1", "/os")).toBe(true);
    expect(rotaDoMenuAberta("/conferencia-estoque/1", "/estoque")).toBe(true);
    expect(rotaDoMenuAberta("/gestao-aura-notas", "/gestao-aura")).toBe(true);
    expect(rotaDoMenuAberta("/matcon/orcamentos", "/matcon/orcamentos")).toBe(true);
    expect(rotaDoMenuAberta("/", "/")).toBe(true);
    expect(rotaDoMenuAberta("/os", "/")).toBe(false);
  });
});
