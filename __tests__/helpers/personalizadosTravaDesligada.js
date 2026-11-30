// A MESMA utils/personalizados.ts, com a constante PERSONALIZADOS_LIBERADO em
// false. Serve aos testes que provam o mecanismo da trava desligada (a flag
// da conta de teste, o "só a constante" no consolidado), já que o valor real
// no código é true desde 30/11/2026. Uso, no topo do teste:
//   jest.mock("@/utils/personalizados", () => require("./helpers/personalizadosTravaDesligada"));
const fs = require("fs");
const path = require("path");
const babel = require("@babel/core");

const arquivo = path.join(__dirname, "..", "..", "utils", "personalizados.ts");
const fonte = fs.readFileSync(arquivo, "utf8");
if (!/PERSONALIZADOS_LIBERADO = true;/.test(fonte)) {
  throw new Error("helper: PERSONALIZADOS_LIBERADO deixou de ser true em utils/personalizados.ts; revise este helper");
}
const desligada = fonte.replace("PERSONALIZADOS_LIBERADO = true;", "PERSONALIZADOS_LIBERADO = false;");
const { code } = babel.transformSync(desligada, { filename: arquivo, sourceType: "module" });
const modulo = { exports: {} };
// eslint-disable-next-line no-new-func
new Function("require", "module", "exports", code)(require, modulo, modulo.exports);
module.exports = modulo.exports;
