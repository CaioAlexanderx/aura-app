// 29/12/2026: em Veículos o menu acendia também a Ordem de Serviço.
import { readFileSync } from "fs";
import { join } from "path";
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
  it("com os endereços de verdade do menu, cada tela acende o item dela", () => {
    const fonte = readFileSync(join(__dirname, "../app/(tabs)/_layout.tsx"), "utf8");
    const menu = [...new Set([...fonte.matchAll(/\br:\s*"(\/[^"]*)"/g)].map((m) => m[1]))];
    expect(menu.length).toBeGreaterThan(30);
    const acesos = (caminho: string) => menu.filter((r) => rotaDoMenuAberta(caminho, r)).sort();
    for (const r of menu) expect(acesos(r)).toEqual(r === "/otica/receitas" ? ["/otica", r] : [r]);
    // 30/12/2026: Avisar clientes acendia Estoque e Clientes.
    for (const [caminho, item] of [
      ["/estoque/avisar-clientes", "/estoque"], ["/conferencia-estoque", "/estoque"], ["/conferencia-estoque/1", "/estoque"],
      ["/clientes/c1", "/clientes"], ["/canal", "/canal"], ["/os/os-1", "/os"], ["/veiculos/v1", "/veiculos"],
      ["/mes-da-loja", "/"], ["/clientes/cartao-fidelidade", "/clientes"], ["/pdv/ensaio", "/pdv"],
    ]) expect([caminho, acesos(caminho)]).toEqual([caminho, [item]]);
  });
});
