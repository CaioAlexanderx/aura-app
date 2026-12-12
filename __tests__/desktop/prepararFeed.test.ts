/**
 * @jest-environment node
 */
// ============================================================
// ap-26 (12/12/2026): a pasta que vai para o bucket do feed
// (desktop/scripts/preparar-feed.js). Cada versão também fica em
// versoes/<v>/, de onde o app volta se a versão seguinte não abrir.
// ============================================================
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { versaoDoYml, planoDoFeed } = require("../../desktop/scripts/preparar-feed");

test("lê a versão do latest.yml", () => {
  expect(versaoDoYml("version: 0.2.0\nfiles:\n  - url: Aura-Setup-0.2.0.exe\n")).toBe("0.2.0");
  expect(versaoDoYml("version: '1.0.0-beta.1'\n")).toBe("1.0.0-beta.1");
  expect(versaoDoYml("files: []")).toBeNull();
});

test("raiz + versoes/<v>/, só arquivos publicáveis da versão", () => {
  const plano = planoDoFeed([
    "latest.yml", "Aura-Setup-0.2.0.exe", "Aura-Setup-0.2.0.exe.blockmap", "Aura-Setup-0.1.0.exe",
    "builder-debug.yml", "win-unpacked", "latest-mac.yml", "Aura-0.2.0-mac.zip", "Aura-0.2.0.dmg",
  ], "0.2.0");
  const destinos = plano.map((p: any) => p.destino);
  expect(destinos).toContain("latest.yml");
  expect(destinos).toContain("versoes/0.2.0/latest.yml");
  expect(destinos).toContain("versoes/0.2.0/Aura-Setup-0.2.0.exe");
  expect(destinos).toContain("Aura-0.2.0-mac.zip");
  expect(destinos).not.toContain("Aura-Setup-0.1.0.exe");
  expect(destinos.some((d: string) => d.includes("builder-debug") || d.includes("unpacked"))).toBe(false);
  expect(plano.length).toBe(12); // 6 arquivos, cada um na raiz e em versoes/0.2.0/
});

test("sem versão: erro", () => {
  expect(() => planoDoFeed(["Aura-Setup-0.2.0.exe"], null)).toThrow();
});
