/**
 * @jest-environment node
 */
// ============================================================
// ap-23 (12/12/2026): que arquivo o app para PC serve em cada endereço
// app://aura/... (desktop/src/arquivosDoApp.js). Segura: SPA igual ao
// Cloudflare, nada fora da pasta do pacote, Content-Type certo.
// ============================================================
import path from "path";

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { resolverArquivo, tipoDoArquivo } = require("../../desktop/src/arquivosDoApp");

const PASTA = path.resolve("/tmp/aura-pacote");
const ARQUIVOS = new Set(
  ["index.html", "_expo/static/js/web/entry-abc123.js", "assets/fonte.ttf", "manifest.webmanifest", "termos.html", "ajuda/index.html", "a b.png"]
    .map((f) => path.join(PASTA, f)),
);
const existe = (p: string) => ARQUIVOS.has(p);
const r = (url: string) => resolverArquivo(url, PASTA, existe);
const rel = (url: string) => {
  const achado = r(url);
  return achado ? path.relative(PASTA, achado.arquivo).split(path.sep).join("/") : null;
};

describe("arquivos do pacote", () => {
  test("raiz e arquivos que existem", () => {
    expect(rel("app://aura/")).toBe("index.html");
    expect(rel("app://aura")).toBe("index.html");
    expect(rel("app://aura/_expo/static/js/web/entry-abc123.js")).toBe("_expo/static/js/web/entry-abc123.js");
    expect(rel("app://aura/assets/fonte.ttf?v=2#x")).toBe("assets/fonte.ttf");
    expect(rel("app://aura/termos.html")).toBe("termos.html");
    expect(rel("app://aura/a%20b.png")).toBe("a b.png");
    expect(rel("app://aura/ajuda/")).toBe("ajuda/index.html");
  });

  test("SPA: rota sem extensão recebe o index.html", () => {
    for (const rota of ["/login", "/pdv", "/produtos/123", "/karate/dojo/alunos", "/ajuda"]) {
      const achado = r("app://aura" + rota);
      expect(achado && path.relative(PASTA, achado.arquivo)).toBe("index.html");
      expect(achado.spa).toBe(true);
    }
    expect(r("app://aura/").spa).toBe(false);
  });

  test("arquivo com extensão que não existe: 404 (chunk sumido não vira HTML)", () => {
    expect(r("app://aura/_expo/static/js/web/entry-velho.js")).toBeNull();
    expect(r("app://aura/nada.png")).toBeNull();
  });

  test("nunca sai da pasta do pacote", () => {
    for (const url of [
      "app://aura/../../etc/passwd",
      "app://aura/%2e%2e/%2e%2e/etc/passwd",
      "app://aura/..%2f..%2fetc%2fpasswd",
      "app://aura/assets/..%2f..%2f..%2fsegredo.txt",
      "app://aura/..%5c..%5cWindows%5cwin.ini",
      "app://aura/x%00.js",
      "app://aura/%E0%A4%A",
    ]) {
      const achado = r(url);
      if (achado) expect(achado.arquivo.startsWith(PASTA + path.sep)).toBe(true);
      if (achado) expect(achado.arquivo).toBe(path.join(PASTA, "index.html"));
    }
    expect(r("app://aura/..%5c..%5cWindows%5cwin.ini")).toBeNull();
    expect(r("app://aura/x%00.js")).toBeNull();
    expect(r("app://aura/%E0%A4%A")).toBeNull();
  });

  test("outro host ou outro esquema: 404", () => {
    expect(r("app://outro/index.html")).toBeNull();
    expect(r("app://aura.evil/index.html")).toBeNull();
    expect(r("https://aura/index.html")).toBeNull();
    expect(r("file:///etc/passwd")).toBeNull();
    expect(r("lixo")).toBeNull();
  });

  test("pasta de verdade no disco (sem o existe de mentira)", () => {
    const fs = require("fs");
    const os = require("os");
    const pasta = fs.mkdtempSync(path.join(os.tmpdir(), "aura-desktop-"));
    fs.writeFileSync(path.join(pasta, "index.html"), "<html></html>");
    fs.mkdirSync(path.join(pasta, "_expo"));
    fs.writeFileSync(path.join(pasta, "_expo", "a.js"), "1");
    expect(resolverArquivo("app://aura/_expo/a.js", pasta).arquivo).toBe(path.join(pasta, "_expo", "a.js"));
    expect(resolverArquivo("app://aura/_expo", pasta).arquivo).toBe(path.join(pasta, "index.html"));
    expect(resolverArquivo("app://aura/_expo/b.js", pasta)).toBeNull();
    fs.rmSync(pasta, { recursive: true, force: true });
  });
});

describe("Content-Type", () => {
  test("tipos do export do Expo", () => {
    expect(tipoDoArquivo("index.html")).toBe("text/html; charset=utf-8");
    expect(tipoDoArquivo("entry-abc.js")).toBe("text/javascript; charset=utf-8");
    expect(tipoDoArquivo("x.CSS")).toBe("text/css; charset=utf-8");
    expect(tipoDoArquivo("f.ttf")).toBe("font/ttf");
    expect(tipoDoArquivo("i.png")).toBe("image/png");
    expect(tipoDoArquivo("m.webmanifest")).toBe("application/manifest+json; charset=utf-8");
    expect(tipoDoArquivo("modelo.glb")).toBe("model/gltf-binary");
    expect(tipoDoArquivo("sem-extensao")).toBe("application/octet-stream");
  });
});
