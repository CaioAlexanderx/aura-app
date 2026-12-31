// A chave, a escolha guardada e as medidas do Caixa novo (utils/caixaNovo.ts).
import fs from "fs";
import path from "path";
import { CAIXA_NOVO_LIBERADO, caixaNovoLiberado, guardarTelaDeAntes, lerTelaDeAntes, medidasDoCaixaNovo } from "@/utils/caixaNovo";
import { tamanhoDoTotal } from "@/components/screens/pdv/novo/tamanhoDoTotal";

describe("a chave", () => {
  test("nasce desligada: só a loja de teste vê", () => {
    expect(CAIXA_NOVO_LIBERADO).toBe(false);
    expect(caixaNovoLiberado({ id: "x", is_sandbox: true })).toBe(true);
    for (const c of [{ id: "x" }, { id: "x", is_sandbox: false }, { id: "x", is_sandbox: "true" }, null, undefined]) expect(caixaNovoLiberado(c)).toBe(false);
  });
  test("em Todas as lojas a loja de teste não conta; ligada, vale para todas", () => {
    expect(caixaNovoLiberado({ id: "x", is_sandbox: true }, true)).toBe(false);
    expect(caixaNovoLiberado({ id: "x" }, false, true)).toBe(true);
  });
  test("a volta para a tela de antes fica no computador", () => {
    window.localStorage.clear(); expect(lerTelaDeAntes()).toBe(false);
    guardarTelaDeAntes(true); expect(lerTelaDeAntes()).toBe(true); guardarTelaDeAntes(false); expect(lerTelaDeAntes()).toBe(false);
  });
});

test("a venda tem 408 px, e 372 px até 1140 de largura", () => {
  expect(medidasDoCaixaNovo(1440, 900)).toEqual({ estreito: false, baixo: false, venda: 408 });
  expect(medidasDoCaixaNovo(1141, 900).venda).toBe(408); expect(medidasDoCaixaNovo(1140, 900).venda).toBe(372); expect(medidasDoCaixaNovo(1024, 700)).toEqual({ estreito: true, baixo: true, venda: 372 });
});

test("o total só encolhe quando não cabe", () => {
  expect(tamanhoDoTotal("129,00", false)).toBe(46); expect(tamanhoDoTotal("1.234,56", false)).toBe(46);
  expect(tamanhoDoTotal("12.345,67", false)).toBeLessThan(46); expect(tamanhoDoTotal("1.234.567,89", false)).toBeLessThan(tamanhoDoTotal("12.345,67", false));
});

test("a tela nova não anima nada além de transform e opacity, e para com menos movimento", () => {
  const css = fs.readFileSync(path.join(process.cwd(), "components/screens/pdv/novo/visual.ts"), "utf8");
  expect(css).toContain("prefers-reduced-motion:reduce"); expect((css.match(/transition:[a-z-]+/g) || []).every((t) => /transform|opacity|none/.test(t))).toBe(true);
});
