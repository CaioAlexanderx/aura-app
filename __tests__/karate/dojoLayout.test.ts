// #1520 — régua única de tamanho do Karatê (hooks/useDojoLayout) e o
// ajuste de campos 16px no celular (hooks/useKarateWebMobileFixes).
import fs from "fs";
import path from "path";
import { dojoLayoutFor, DOJO_BREAKPOINTS } from "@/hooks/useDojoLayout";
import { KARATE_MOBILE_CSS } from "@/hooks/useKarateWebMobileFixes";

const RAIZ = path.join(__dirname, "..", "..");
const ler = (...p: string[]) => fs.readFileSync(path.join(RAIZ, ...p), "utf8");

describe("dojoLayoutFor", () => {
  it("375px (iPhone) é celular, sem sidebar, margem 16, 1 coluna", () => {
    const l = dojoLayoutFor(375, 812, "web");
    expect([l.isPhone, l.isTablet, l.isDesktop, l.hasSidebar]).toEqual([true, false, false, false]);
    expect(l.gutter).toBe(16);
    expect(l.cols(3)).toBe(1);
  });

  it("768px é tablet COM sidebar (regra antiga dos shells mantida)", () => {
    const l = dojoLayoutFor(768, 1024, "web");
    expect([l.isPhone, l.isTablet, l.isDesktop, l.hasSidebar]).toEqual([false, true, false, true]);
    expect(l.cols(3)).toBe(2);
  });

  it("600px já não é celular; 599 ainda é", () => {
    expect(dojoLayoutFor(599, 0, "web").isPhone).toBe(true);
    expect(dojoLayoutFor(600, 0, "web").isPhone).toBe(false);
  });

  it("1280px é computador, 3 colunas, respeitando o teto pedido", () => {
    const l = dojoLayoutFor(1280, 800, "web");
    expect(l.isDesktop).toBe(true);
    expect(l.cols(3)).toBe(3);
    expect(l.cols(2)).toBe(2);
  });

  it("fora do web nunca há sidebar", () => {
    expect(dojoLayoutFor(1280, 800, "ios").hasSidebar).toBe(false);
  });
});

describe("campos 16px no celular", () => {
  it("a regra vale só abaixo da régua de celular", () => {
    expect(KARATE_MOBILE_CSS).toContain(`@media (max-width:${DOJO_BREAKPOINTS.phone - 1}px)`);
    expect(KARATE_MOBILE_CSS).toMatch(/input,textarea,select\{font-size:16px!important\}/);
  });

  it.each([
    ["components", "karate", "DojoShell.tsx"],
    ["components", "karate", "KarateShell.tsx"],
  ])("%s/%s/%s usa a régua única e liga o ajuste", (...p) => {
    const src = ler(...p);
    expect(src).toContain("useDojoLayout()");
    expect(src).toContain("useKarateWebMobileFixes()");
    expect(src).not.toMatch(/const BREAKPOINT_SIDEBAR\s*=/);
    expect(src).not.toContain("useWindowDimensions");
  });

  it("o convite de instalar segue a mesma régua dos shells", () => {
    const src = ler("components", "karate", "InstalarKarateCard.tsx");
    expect(src).toContain("useDojoLayout()");
    expect(src).not.toContain("LARGURA_CELULAR");
  });
});
