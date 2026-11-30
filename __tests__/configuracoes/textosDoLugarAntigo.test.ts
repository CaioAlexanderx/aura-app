// ============================================================
// Configurações em grupos (PR B, 29/11/2026): nenhum texto do app manda a pessoa
// para o lugar antigo ("Políticas do Caixa", "Configurações › Vendas", "› Caixa",
// "→ PDV"). O caminho novo é Configurações › Caixa e vendas, Funções da loja,
// Impressão e etiquetas, ou Sua loja › Frente da loja (ligar Ótica e Materiais).
// Textos sobre a chave Pix e a nota fiscal (que citam Configurações › PDV/Empresa/Nota Fiscal) ficam como estão.
// ============================================================
import fs from "fs";
import path from "path";

const RAIZ = path.resolve(__dirname, "..", "..");
const PASTAS = ["app", "components", "utils", "hooks", "services", "constants"];

function arquivos(dir: string, out: string[] = []): string[] {
  fs.readdirSync(dir, { withFileTypes: true }).forEach((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== "node_modules") arquivos(p, out); } else if (/\.(ts|tsx)$/.test(e.name)) out.push(p);
  });
  return out;
}

/** Linhas de código/texto (fora dos comentários) que casam com o padrão. */
function achar(padrao: RegExp): string[] {
  const achados: string[] = [];
  PASTAS.forEach((pasta) => {
    arquivos(path.join(RAIZ, pasta)).forEach((arq) => {
      fs.readFileSync(arq, "utf8").split("\n").forEach((linha, i) => {
        if (/^\s*(\/\/|\*|\/\*)/.test(linha)) return;
        if (padrao.test(linha)) achados.push(path.relative(RAIZ, arq) + ":" + (i + 1));
      });
    });
  });
  return achados;
}

describe("textos do lugar antigo das Configurações", () => {
  it("nenhum texto manda para 'Políticas do Caixa'", () => {
    expect(achar(/Políticas do Caixa/)).toEqual([]);
  });
  it("nenhum texto manda para 'Configurações › Vendas' nem 'Configurações › Caixa' solto", () => {
    expect(achar(/Configurações › Vendas/)).toEqual([]);
    expect(achar(/Configurações › Caixa(?! e vendas)/)).toEqual([]);
  });
  it("nenhum texto manda para 'Configurações → PDV → Políticas' (a chave Pix segue em Configurações → PDV)", () => {
    expect(achar(/Configurações → PDV →/)).toEqual([]);
    expect(achar(/Configurações > PDV/)).toEqual([]);
  });
  it("os botões de ir para a configuração de Materiais levam à Frente da loja", () => {
    ["config", "entregas", "orcamentos", "profissionais"].forEach((f) => {
      const src = fs.readFileSync(path.join(RAIZ, "app/(tabs)/matcon/" + f + ".tsx"), "utf8");
      expect(src).toContain('router.push("/configuracoes/loja?foco=frente-da-loja" as any)');
      expect(src).toContain("Configurações › Sua loja › Frente da loja");
    });
  });
});
