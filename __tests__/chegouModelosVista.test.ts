/** Nota com cores e tamanhos: o que a tela diz de cada modelo (funções puras). */
import {
  dinheiroDoTexto, faixaDeTamanhos, gruposDeNcm, limparQuantidade, linhasDoPronto, oQueGrava, quantidadeDoTexto, recolhidos, semOsErrosDaAcao,
  seloDaSituacao, subtitulo, textoDaMargem, valoresPorTamanho,
} from "@/components/screens/estoque/chegou/modelos/vistaModelos";
import { TM } from "@/components/screens/estoque/chegou/modelos/textosModelos";
import { conferenciaDeExemplo } from "./fixtures/conferenciaPorModelo";

const conf = conferenciaDeExemplo();
const m = (id: string) => conf.modelos.find((x) => x.id === id)!;

test("dinheiro e quantidade digitados", () => {
  expect([dinheiroDoTexto("23,50"), dinheiroDoTexto("2350"), dinheiroDoTexto(""), dinheiroDoTexto("0,00")]).toEqual([23.5, 23.5, null, null]);
  expect([quantidadeDoTexto("12"), quantidadeDoTexto("1,5"), quantidadeDoTexto("")]).toEqual([12, 1.5, 0]);
  expect([limparQuantidade("1.5"), limparQuantidade("a1,2,3"), limparQuantidade("1234567")]).toEqual(["1,5", "1,23", "123456"]);
});

test("subtítulo, selo e margem", () => {
  expect(subtitulo(m("regata"), false)).toBe("2 cores · 3 tamanhos · 12 peças");
  expect(subtitulo(m("regata"), true)).toBe("6 produtos · 12 peças");
  expect(seloDaSituacao(m("regata"), false).texto).toBe("1 pergunta");
  expect(seloDaSituacao(m("body"), false).texto).toBe(TM.faltaPreco);
  expect(seloDaSituacao(m("calca"), true).texto).toBe(TM.conferir);
  expect(textoDaMargem(47, m("regata").celulas)).toBe("Markup de 100% sobre o custo da nota");
  expect(textoDaMargem(null, m("regata").celulas)).toBeNull();
});

test("NCM: um campo por código, com a faixa de tamanhos", () => {
  expect(gruposDeNcm(m("regata")).map((g) => g.rotulo)).toEqual(["NCM"]);
  expect(gruposDeNcm(m("body")).length).toBeGreaterThan(1);
  expect(faixaDeTamanhos(["RN", "P", "M"], ["RN", "P", "M", "4"])).toBe("do RN ao M");
  expect(faixaDeTamanhos(["RN", "M"], ["RN", "P", "M"])).toBe("do RN e M");
});

test("só é campo o que a entrada grava", () => {
  expect(oQueGrava(m("regata"), false)).toEqual({ nome: true, corETamanho: true, barras: true });
  expect(oQueGrava(m("regata"), true).corETamanho).toBe(false);
  expect(oQueGrava(m("calca"), false)).toEqual({ nome: false, corETamanho: false, barras: false });
  expect(oQueGrava(m("laco"), false)).toEqual({ nome: true, corETamanho: false, barras: true });
});

test("erro some da célula mexida e fica nas outras", () => {
  const erros = [{ modeloId: "regata", corId: "floral", tamanho: "P", texto: "a" }, { modeloId: "regata", corId: "floral", tamanho: "M", texto: "b" }, { modeloId: "body", texto: "c" }];
  const q = (corId: string, tamanho: string) => semOsErrosDaAcao(erros, { tipo: "mudarQuantidade", modeloId: "regata", corId, tamanho, quantidade: 1 }).map((e) => e.texto);
  expect(q("floral", "P")).toEqual(["b", "c"]);
  expect(q("abstrato", "P")).toEqual(["a", "b", "c"]);
  expect(semOsErrosDaAcao(erros, { tipo: "deixarDeFora", modeloId: "regata" }).map((e) => e.texto)).toEqual(["c"]);
});

test("outros valores por tamanho e nota grande", () => {
  const x = { ...m("regata"), celulas: m("regata").celulas.map((c) => (c.tamanho === "G" ? { ...c, preco: 59.9 } : c)) };
  expect(valoresPorTamanho(x, "preco")).toEqual([{ valor: 59.9, tamanhos: ["G"] }]);
  expect(recolhidos(conf.modelos).size).toBe(0);
  const muitos = Array.from({ length: 14 }, (_, i) => ({ ...m("calca"), id: "p" + i }));
  expect(recolhidos(muitos).size).toBe(11);
});

test("Pronto conta só o que entrou", () => {
  const textos = (c: typeof conf) => linhasDoPronto(c).map((l) => l.texto);
  expect(textos(conf)).toContain(TM.prontoNovos(2));
  const semBody = { ...conf, modelos: conf.modelos.map((x) => (x.id === "body" ? { ...x, foraDaEntrada: true } : x)), resumo: { ...conf.resumo, itensFora: 3, itensQueNaoEntram: 3 } };
  expect(textos(semBody)).toContain(TM.prontoNovos(1));
  expect(textos(semBody)).toContain(TM.prontoFora(3));
});
