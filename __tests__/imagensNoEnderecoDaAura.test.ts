// Imagem do app sai do próprio app (public/) ou de um endereço da Aura, nunca
// do repositório no GitHub (jsdelivr.net/gh ou raw.githubusercontent): com o
// repositório privado esses endereços param de responder.
import fs from "fs";
import path from "path";

const RAIZ = path.join(__dirname, "..");
const PASTAS = ["app", "components", "constants", "contexts", "hooks", "lib", "public", "services", "stores", "utils"];
const DO_GITHUB = /cdn\.jsdelivr\.net\/gh\/|raw\.githubusercontent\.com/i;

function arquivos(pasta: string): string[] {
  return fs.readdirSync(pasta, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(pasta, e.name);
    if (e.isDirectory()) return arquivos(p);
    return /\.(tsx?|jsx?|html|webmanifest|css|svg)$/.test(e.name) ? [p] : [];
  });
}

test("nenhum arquivo do app busca imagem no repositório do GitHub", () => {
  const achados = PASTAS.map((p) => path.join(RAIZ, p)).filter((p) => fs.existsSync(p))
    .flatMap(arquivos).filter((p) => DO_GITHUB.test(fs.readFileSync(p, "utf8")));
  expect(achados.map((p) => path.relative(RAIZ, p))).toEqual([]);
});

test.each(["aura-icone-192.png", "favicon-karate.svg"])("public/%s existe", (nome) => {
  expect(fs.existsSync(path.join(RAIZ, "public", nome))).toBe(true);
});
