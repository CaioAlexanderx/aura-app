#!/usr/bin/env node
// ============================================================
// AURA. — app para PC: pacote da Microsoft Store (MSIX/appx).
//
// Criado: 12/12/2026 (decisão do Caio: Windows sai pela Microsoft Store)
//
//   AURA_LOJA_IDENTIDADE=xxxx.Aura \
//   AURA_LOJA_PUBLICADOR="CN=XXXXXXXX-XXXX-XXXX-XXXX-XXXXXXXXXXXX" \
//   AURA_LOJA_NOME_PUBLICADOR="Aura" \
//   npm run dist:loja
//
// Os três valores estão no Partner Center, em "Identidade do produto",
// depois de reservar o nome do app. Eles não são segredo, mas mudam por
// conta: por isso vêm de fora e não ficam no electron-builder.yml.
// Só roda no Windows (o electron-builder chama o makeappx.exe do SDK).
// O pacote sai sem assinatura nossa: a loja assina na publicação.
// ============================================================
"use strict";

const { spawnSync } = require("child_process");
const path = require("path");

const faltando = ["AURA_LOJA_IDENTIDADE", "AURA_LOJA_PUBLICADOR", "AURA_LOJA_NOME_PUBLICADOR"].filter(
  (k) => !(process.env[k] || "").trim()
);
if (faltando.length) {
  console.error("dist:loja: faltam " + faltando.join(", ") + " (Partner Center → Identidade do produto).");
  process.exit(2);
}
if (!/^CN=/.test(process.env.AURA_LOJA_PUBLICADOR.trim())) {
  console.error('dist:loja: AURA_LOJA_PUBLICADOR tem de começar com "CN=" (copie inteiro do Partner Center).');
  process.exit(2);
}
if (process.platform !== "win32") {
  console.error("dist:loja: só roda no Windows (makeappx.exe).");
  process.exit(2);
}

const bin = path.join(__dirname, "..", "node_modules", ".bin", "electron-builder" + (process.platform === "win32" ? ".cmd" : ""));
const args = [
  "--win", "appx", "--x64", "--publish", "never",
  "-c.appx.identityName=" + process.env.AURA_LOJA_IDENTIDADE.trim(),
  "-c.appx.publisher=" + process.env.AURA_LOJA_PUBLICADOR.trim(),
  "-c.appx.publisherDisplayName=" + process.env.AURA_LOJA_NOME_PUBLICADOR.trim(),
];
const r = spawnSync(bin, args, { stdio: "inherit", shell: process.platform === "win32" });
process.exit(r.status == null ? 1 : r.status);
