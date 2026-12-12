// ============================================================
// AURA. — app para PC (ap-26): monta a pasta que vai para o bucket.
//
// Criado: 12/12/2026 (ap-26)
//
//   npm run dist:win (e/ou dist:mac no Mac)  → release/
//   npm run feed                             → release/feed/
//
// release/feed/ tem o layout do feed genérico do electron-updater em
// https://downloads.getaura.com.br/desktop/ (req-16):
//
//   latest.yml, latest-mac.yml          o que o app lê para saber a versão
//   Aura-Setup-<v>.exe (+ .blockmap)    Windows
//   Aura-<v>-mac.zip (+ .blockmap)      Mac (atualização), Aura-<v>.dmg (1ª instalação)
//   versoes/<v>/latest*.yml + arquivos  CÓPIA desta versão, que nunca muda:
//                                       é dela que o app volta se a versão
//                                       seguinte não abrir (src/atualizacao.js)
//
// Enviar com "copiar por cima", NUNCA "espelhar apagando": as pastas
// versoes/ das versões antigas têm que continuar lá.
// ============================================================
"use strict";

const fs = require("fs");
const path = require("path");

const PUBLICAVEL = /^(latest(-mac|-linux)?\.yml|Aura-Setup-.+\.exe(\.blockmap)?|Aura-.+\.(dmg|zip|AppImage)(\.blockmap)?)$/;

/** Versão escrita no latest*.yml ("version: 0.2.0"). */
function versaoDoYml(texto) {
  const m = /^version:\s*['"]?([0-9][0-9A-Za-z.+-]*)['"]?\s*$/m.exec(String(texto || ""));
  return m ? m[1] : null;
}

/**
 * O que copiar: cada arquivo publicável vai para a raiz e para
 * versoes/<versao>/. Devolve [{ origem, destino }] (caminhos relativos).
 */
function planoDoFeed(arquivos, versao) {
  if (!versao) throw new Error("sem versão (latest*.yml ausente?)");
  const plano = [];
  for (const nome of arquivos.filter((a) => PUBLICAVEL.test(a)).sort()) {
    // Um instalador de outra versão esquecido em release/ não entra.
    if (!/^latest/.test(nome) && !nome.includes(versao)) continue;
    plano.push({ origem: nome, destino: nome });
    plano.push({ origem: nome, destino: "versoes/" + versao + "/" + nome });
  }
  return plano;
}

function main() {
  const release = path.resolve(__dirname, "..", "release");
  const saida = path.join(release, "feed");
  const arquivos = fs.readdirSync(release).filter((n) => fs.statSync(path.join(release, n)).isFile());
  const yml = arquivos.find((n) => /^latest(-mac|-linux)?\.yml$/.test(n));
  const versao = yml ? versaoDoYml(fs.readFileSync(path.join(release, yml), "utf8")) : null;
  const plano = planoDoFeed(arquivos, versao);
  fs.rmSync(saida, { recursive: true, force: true });
  for (const { origem, destino } of plano) {
    const alvo = path.join(saida, destino);
    fs.mkdirSync(path.dirname(alvo), { recursive: true });
    fs.copyFileSync(path.join(release, origem), alvo);
    console.log("[feed] " + destino);
  }
  console.log("[feed] versão " + versao + " pronta em " + saida);
}

if (require.main === module) main();

module.exports = { versaoDoYml, planoDoFeed };
