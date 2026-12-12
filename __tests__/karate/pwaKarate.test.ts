/** @jest-environment jsdom */
// #1521 — identidade própria do app instalado do Aura Karatê.
import fs from "fs";
import path from "path";

const RAIZ = path.join(__dirname, "..", "..");
const PUBLIC = path.join(RAIZ, "public");
const ler = (...p: string[]) => fs.readFileSync(path.join(RAIZ, ...p), "utf8");

jest.mock("@/utils/microsite", () => ({ isMicrositeHost: () => false }));
import { aplicarManifestoKarate, MANIFESTO_KARATE, NOME_APP_KARATE } from "@/hooks/useManifestoKarate";

const VAREJO = JSON.parse(ler("public", "manifest.webmanifest"));
const KARATE = JSON.parse(ler("public", "manifest-karate.webmanifest"));

describe("manifest-karate.webmanifest", () => {
  test("é OUTRO app (id próprio) e abre direto no Karatê", () => {
    expect(KARATE.id).toBe("/karate");
    expect(KARATE.id).not.toBe(VAREJO.id);
    expect(KARATE.start_url).toBe("/karate");
    expect(KARATE.display).toBe("standalone");
    expect(KARATE.name).toBe("Aura Karatê");
    expect(KARATE.short_name.length).toBeLessThanOrEqual(12);
  });

  test("tela de abertura e barra no papel Shoji, não no escuro do varejo", () => {
    expect(KARATE.background_color).toBe("#f6f1e7");
    expect(KARATE.theme_color).toBe("#f6f1e7");
  });

  test("ícones existem e têm o tamanho declarado", () => {
    for (const ic of KARATE.icons) {
      const f = path.join(PUBLIC, ic.src.replace(/^\//, ""));
      expect(fs.existsSync(f)).toBe(true);
      const b = fs.readFileSync(f); // cabeçalho IHDR: largura e altura
      expect(`${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`).toBe(ic.sizes);
    }
    expect(KARATE.icons.some((i: any) => i.purpose === "maskable")).toBe(true);
    expect(fs.existsSync(path.join(PUBLIC, "karate-icone-180.png"))).toBe(true);
  });

  test("o manifesto do varejo continua igual", () => {
    expect(VAREJO.id).toBe("/");
    expect(VAREJO.name).toBe("Aura.");
    expect(VAREJO.start_url).toBe("/");
  });
});

describe("troca no <head> enquanto se está no Karatê", () => {
  beforeEach(() => {
    document.head.innerHTML = `
      <link rel="manifest" href="/manifest.webmanifest" />
      <link rel="apple-touch-icon" href="/aura-icone-180.png" />
      <meta name="apple-mobile-web-app-title" content="Aura" />
      <meta name="application-name" content="Aura" />
      <meta name="apple-mobile-web-app-status-bar-style" content="black" />`;
  });

  test("aplica e desfaz", () => {
    const desfazer = aplicarManifestoKarate(document);
    expect(document.querySelector('link[rel="manifest"]')!.getAttribute("href")).toBe(MANIFESTO_KARATE);
    expect(document.querySelector('link[rel="apple-touch-icon"]')!.getAttribute("href")).toBe("/karate-icone-180.png");
    expect(document.querySelector('meta[name="apple-mobile-web-app-title"]')!.getAttribute("content")).toBe(NOME_APP_KARATE);
    desfazer();
    expect(document.querySelector('link[rel="manifest"]')!.getAttribute("href")).toBe("/manifest.webmanifest");
    expect(document.querySelector('meta[name="apple-mobile-web-app-title"]')!.getAttribute("content")).toBe("Aura");
    expect(document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]')!.getAttribute("content")).toBe("black");
  });

  test("o layout raiz de /karate liga a troca", () => {
    expect(ler("app", "karate", "_layout.tsx")).toMatch(/useManifestoKarate\(\);/);
  });
});

describe("sw.js e página offline do Karatê", () => {
  const sw = ler("public", "sw.js");
  const html = ler("public", "offline-karate.html");

  test("navegação de /karate que falha recebe a página Shoji", () => {
    expect(sw).toMatch(/de\.indexOf\('\/karate'\) === 0/);
    expect(sw).toMatch(/'\/offline-karate\.html'/);
  });

  test("offline-karate.html é autossuficiente e volta para o Karatê", () => {
    expect(html).not.toMatch(/https?:\/\//);
    expect(html).toMatch(/src="\/karate-icone-192\.png"/);
    expect(html).toMatch(/var destino = '\/karate';/);
    expect(html).toMatch(/get\('de'\)/);
    expect(html).toMatch(/Tentar de novo/);
  });
});
