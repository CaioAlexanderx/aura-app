// ============================================================
// Movimento do Painel (29/12/2026)
//   1. o número conta até o valor certo e o leitor de tela ouve o final;
//   2. trocou de período ou de loja, conta do zero; venda nova, do valor antigo;
//   3. aba escondida: o valor certo na hora;
//   4. a venda que chega entra com o brilho; a troca de loja, não.
// ============================================================
let mockOlho = false;
jest.mock("@/stores/valoresOcultos", () => ({ useValoresOcultos: () => ({ ocultos: mockOlho, m: (t: string) => (mockOlho ? "R$ ••••" : t) }) }));

import React from "react";
import renderer, { act } from "react-test-renderer";
import { NumeroQueConta } from "@/components/painel-vidro/movimento";
import { UltimasVendas } from "@/components/painel-vidro/UltimasVendas";
import type { LinhaDeVenda } from "@/components/painel-vidro/regras/vendas";

const formata = (v: number | null) => (v == null ? "–" : v.toFixed(2));
let agora = 0;
let quadros: Map<number, (t: number) => void>;
let seq = 0;
const quadro = (ms: number) => act(async () => { agora += ms; const l = [...quadros.values()]; quadros.clear(); l.forEach((f) => f(agora)); });
const texto = (t: any) => { const o: string[] = []; const anda = (n: any) => { if (n == null) return; if (typeof n === "string") o.push(n); else if (Array.isArray(n)) n.forEach(anda); else anda(n.children); }; anda(t.toJSON()); return o.join(""); };
let escondida = false;

beforeEach(() => {
  agora = 1000; quadros = new Map(); escondida = false; mockOlho = false;
  jest.spyOn(performance, "now").mockImplementation(() => agora);
  (global as any).requestAnimationFrame = (f: any) => { quadros.set(++seq, f); return seq; };
  (global as any).cancelAnimationFrame = (id: number) => { quadros.delete(id); };
  Object.defineProperty(document, "hidden", { configurable: true, get: () => escondida });
});
afterEach(() => { jest.restoreAllMocks(); });

async function montar(el: any) { let t: any; await act(async () => { t = renderer.create(el); }); return t; }

test("abre do zero e para no valor certo", async () => {
  const t = await montar(<NumeroQueConta valor={742.6} chave="A-mes" formata={formata} />);
  expect(texto(t)).toBe("0.00");
  await quadro(350);
  const meio = Number(texto(t));
  expect(meio).toBeGreaterThan(0); expect(meio).toBeLessThan(742.6);
  await quadro(400);
  expect(texto(t)).toBe("742.60");
  expect(quadros.size).toBe(0);
});

test("venda nova conta do valor antigo; outro período, do zero", async () => {
  const t = await montar(<NumeroQueConta valor={100} chave="A-mes" formata={formata} />);
  await quadro(800);
  await act(async () => { t.update(<NumeroQueConta valor={150} chave="A-mes" formata={formata} />); });
  expect(texto(t)).toBe("100.00");
  await quadro(800);
  expect(texto(t)).toBe("150.00");
  await act(async () => { t.update(<NumeroQueConta valor={300} chave="A-semana" formata={formata} />); });
  expect(texto(t)).toBe("0.00");
  await quadro(800);
  expect(texto(t)).toBe("300.00");
});

test("sem número é traço; quando ele chega, conta", async () => {
  const t = await montar(<NumeroQueConta valor={null} chave="A" formata={formata} />);
  expect(texto(t)).toBe("–");
  await act(async () => { t.update(<NumeroQueConta valor={10} chave="A" formata={formata} />); });
  await quadro(800);
  expect(texto(t)).toBe("10.00");
});

test("aba escondida: sem contagem, o valor certo na hora", async () => {
  escondida = true;
  const t = await montar(<NumeroQueConta valor={99} chave="A" formata={formata} />);
  expect(texto(t)).toBe("99.00");
});

describe("últimas vendas", () => {
  const linha = (id: string): LinhaDeVenda => ({ id, hora: "10:00", quem: "Venda no balcão", meio: "Pix", valor: 10, rota: null, aria: "", jeito: "paga" });
  const tela = (ids: string[], escopo = "A") => <UltimasVendas linhas={ids.map(linha)} escopo={escopo} celular={false} onAbrir={() => {}} />;
  const brilha = (t: any, id: string) => t.root.findAll((n: any) => n.props?.testID === "venda-" + id && n.props?.dataSet?.pv === "chega").length > 0;
  test("só a que chegou brilha, e o brilho não some ao redesenhar", async () => {
    const t = await montar(tela(["a", "b"]));
    expect(brilha(t, "a")).toBe(false);
    await act(async () => { t.update(tela(["n", "a", "b"])); });
    expect(brilha(t, "n")).toBe(true); expect(brilha(t, "a")).toBe(false);
    await act(async () => { t.update(tela(["n", "a", "b"])); });
    expect(brilha(t, "n")).toBe(true);
  });
  test("trocar de loja não é venda nova", async () => {
    const t = await montar(tela(["a", "b"]));
    await act(async () => { t.update(tela(["x", "y"], "B")); });
    expect(brilha(t, "x")).toBe(false);
    await act(async () => { t.update(tela(["z", "x", "y"], "B")); });
    expect(brilha(t, "z")).toBe(true);
  });
});
