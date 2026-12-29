/** @jest-environment jsdom */
// O fundo do Painel anda, mas para no aparelho que não acompanha.
import fs from "fs";
import path from "path";
import { amostra, intervaloTipico } from "@/components/whatsapp/waVisual";

const quadros = (n: number, ms: number) => Array.from({ length: n }, () => ms);

test("o aparelho mais lento também é medido: 15 quadros por segundo dão uns 37 em 2,5 s", () => {
  expect(intervaloTipico(quadros(37, 67), false)).toBe(67);
});
test("aparelho bom, com um tropeço ou outro, continua bom", () => {
  expect(intervaloTipico([...quadros(80, 17), ...quadros(9, 90)], false)).toBe(17);
});
test("aba oculta ou quadros de menos: não conclui nada", () => {
  expect(intervaloTipico(quadros(80, 200), true)).toBeNull();
  expect(intervaloTipico(quadros(5, 200), false)).toBeNull();
});
test("a lista medida não muda de ordem", () => {
  const ds = [...quadros(6, 30), ...quadros(8, 10)];
  intervaloTipico(ds, false);
  expect(ds[0]).toBe(30);
});
test("o Painel mede com o movimento ligado e obedece ao resultado", () => {
  const src = fs.readFileSync(path.join(__dirname, "..", "components/painel-vidro/FundoDoPainel.tsx"), "utf8");
  expect(src).toContain("const anda = !useFundoPesa(quer) && quer;");
});

describe("a medição espera a aba aparecer", () => {
  let escondida = false;
  const aba = (some: boolean) => { escondida = some; document.dispatchEvent(new Event("visibilitychange")); };
  beforeEach(() => {
    jest.useFakeTimers();
    escondida = false;
    Object.defineProperty(document, "hidden", { configurable: true, get: () => escondida });
    // Um aparelho a 15 quadros por segundo; escondida, a aba não pinta.
    (global as any).requestAnimationFrame = (f: any) => setTimeout(() => { if (!escondida) f(performance.now()); }, 66);
  });
  afterEach(() => { jest.useRealTimers(); delete (document as any).hidden; });

  test("aberta em segundo plano: mede quando a pessoa chega", () => {
    const cb = jest.fn();
    escondida = true;
    amostra(cb);
    jest.advanceTimersByTime(20_000);
    expect(cb).not.toHaveBeenCalled();
    aba(false);
    jest.advanceTimersByTime(6_000);
    expect(cb).toHaveBeenCalledTimes(1);
    expect(cb.mock.calls[0][0]).toBeGreaterThan(60);
  });
  test("sumiu no meio da medição: mede de novo na volta, e responde uma vez só", () => {
    const cb = jest.fn();
    amostra(cb);
    jest.advanceTimersByTime(1_000);
    aba(true);
    jest.advanceTimersByTime(10_000);
    expect(cb).not.toHaveBeenCalled();
    aba(false);
    jest.advanceTimersByTime(12_000);
    expect(cb).toHaveBeenCalledTimes(1);
    expect(cb.mock.calls[0][0]).toBeGreaterThan(60);
  });
  test("à vista desde o começo: mede na hora", () => {
    const cb = jest.fn();
    amostra(cb);
    jest.advanceTimersByTime(3_300);
    expect(cb).toHaveBeenCalledTimes(1);
  });
});
