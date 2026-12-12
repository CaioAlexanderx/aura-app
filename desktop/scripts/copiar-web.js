// ============================================================
// AURA. — app para PC (ap-23): põe o painel de hoje dentro da casca.
//
// Criado: 12/12/2026 (ap-23, casca Electron)
//
//   1. Na raiz do repositório: npx expo export -p web  (o mesmo export do
//      Cloudflare, ver wrangler.jsonc) → dist/
//   2. Copia dist/ para desktop/app/ (fora do git, ver desktop/.gitignore).
//
// --sem-export pula o passo 1 e só copia o dist/ que já existe.
// ============================================================
"use strict";

const { execSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const RAIZ = path.resolve(__dirname, "..", "..");
const ORIGEM = path.join(RAIZ, "dist");
const DESTINO = path.resolve(__dirname, "..", "app");

if (!process.argv.includes("--sem-export")) {
  console.log("[copiar-web] npx expo export -p web (na raiz)...");
  execSync("npx expo export -p web", { cwd: RAIZ, stdio: "inherit" });
}

if (!fs.existsSync(path.join(ORIGEM, "index.html"))) {
  console.error("[copiar-web] Não achei " + path.join(ORIGEM, "index.html") + ". O export falhou?");
  process.exit(1);
}

fs.rmSync(DESTINO, { recursive: true, force: true });
fs.cpSync(ORIGEM, DESTINO, { recursive: true });
console.log("[copiar-web] Painel copiado para " + DESTINO);
