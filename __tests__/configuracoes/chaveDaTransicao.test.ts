// ============================================================
// Configurações em grupos (PR A, 29/11/2026): chave da transição de página.
//
// PageTransition usa a rota como `key`; sem esta função, trocar de grupo
// remontaria a casca (menu, busca, refetch) a cada toque.
// ============================================================
import * as fs from "fs";
import * as path from "path";
import { chaveDaTransicao } from "@/utils/chaveDaTransicao";

describe("chaveDaTransicao", () => {
  test("a raiz e todos os grupos dividem a mesma chave", () => {
    expect(chaveDaTransicao("/configuracoes")).toBe("/configuracoes");
    ["loja", "caixa", "funcoes", "impressao", "equipe", "avisos", "conta"].forEach((g) => {
      expect(chaveDaTransicao("/configuracoes/" + g)).toBe("/configuracoes");
    });
  });

  test("barra final e grupo de rota do expo-router não mudam a chave", () => {
    expect(chaveDaTransicao("/configuracoes/")).toBe("/configuracoes");
    expect(chaveDaTransicao("/configuracoes/loja/")).toBe("/configuracoes");
    expect(chaveDaTransicao("/(tabs)/configuracoes/caixa")).toBe("/configuracoes");
  });

  test("NÃO vale para rotas que só começam com o mesmo texto", () => {
    expect(chaveDaTransicao("/configuracoesX")).toBe("/configuracoesX");
    expect(chaveDaTransicao("/configuracoes-extra/loja")).toBe("/configuracoes-extra/loja");
  });

  test("as outras rotas seguem o próprio pathname", () => {
    expect(chaveDaTransicao("/")).toBe("/");
    expect(chaveDaTransicao("/pdv")).toBe("/pdv");
    expect(chaveDaTransicao("/estoque/etiquetas")).toBe("/estoque/etiquetas");
    expect(chaveDaTransicao("/studio/configuracoes")).toBe("/studio/configuracoes");
    expect(chaveDaTransicao("/karate/configuracoes")).toBe("/karate/configuracoes");
  });

  test("entrada vazia ou fora do esperado não quebra", () => {
    expect(chaveDaTransicao("")).toBe("");
    expect(chaveDaTransicao(null)).toBe("");
    expect(chaveDaTransicao(undefined)).toBe("");
  });

  test("a PageTransition usa a função como chave do conteúdo", () => {
    const fonte = fs.readFileSync(path.join(__dirname, "..", "..", "components", "PageTransition.tsx"), "utf8");
    expect(fonte).toContain('import { chaveDaTransicao } from "@/utils/chaveDaTransicao";');
    expect(fonte).toContain("const key = chaveDaTransicao(pathname);");
  });
});
