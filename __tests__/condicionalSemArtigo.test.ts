// ============================================================
// Condicional: sem artigo antes do nome da cliente em TODO texto (Nina, 29/11/2026).
//   "Veio do Caixa: Marina e 2 peças", "guardada para Marina", "As 2 peças estão
//   com Marina até ter., 01/12", "Lembrar Bianca".
// Mais uma varredura no código-fonte da Condicional: nenhum texto monta
// "com a ${cliente}" nem "para a " + nome.
// ============================================================
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: () => null, default: () => null }));
jest.mock("@/components/WebPortal", () => ({ WebPortal: ({ active, children }: any) => (active ? children : null) }));
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() } }));
jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn() } }));
jest.mock("@/services/imprimirCondicional", () => ({ imprimirComprovanteDaCondicional: jest.fn() }));
jest.mock("@/stores/auth", () => ({ useAuthStore: () => ({}) }));

import * as fs from "fs";
import * as path from "path";
import { TEXTOS_DA_NOVA as T } from "@/components/screens/vendas/condicionais/nova/textos";
import { tituloDoLembrete } from "@/components/screens/vendas/condicionais/regrasDasCondicionais";
import { TEXTOS_DA_CONDICIONAL_GUARDADA as G } from "@/components/screens/pdv/CondicionalGuardadaAviso";

describe("textos sem artigo antes do nome", () => {
  it("o aviso de peça sem livre (409): 'consta com Tainá', 'Tainá já devolveu'", () => {
    const t = T.faltaComCondicional("C-0029", "Tainá");
    expect(t).toContain("consta com Tainá (C-0029)");
    expect(t).toContain("Tainá já devolveu");
    expect(t).not.toMatch(/ a Tainá/);
  });

  it("o Pronto: 'As 2 peças estão com Marina até …'", () => {
    const frase = T.guardadaTexto(2) + T.comAte + "Marina" + T.ate2 + "ter., 01/12";
    expect(frase).toBe("As 2 peças estão com Marina até ter., 01/12");
  });

  it("o aviso do Caixa: 'guardada para Marina'", () => {
    expect(G.titulo("C-0033", "Marina Duarte")).toBe("Condicional C-0033 guardada para Marina.");
    expect(G.titulo("C-0033", null)).toBe("Condicional C-0033 guardada.");
  });

  it("o título do lembrete: 'Lembrar Bianca'", () => {
    expect(tituloDoLembrete("Bianca Reis")).toBe("Lembrar Bianca");
  });
});

describe("varredura do código da Condicional", () => {
  const RAIZES = [
    "components/screens/vendas/condicionais",
    "components/screens/pdv/CondicionalGuardadaAviso.tsx",
    "utils/condicionalWhatsapp.ts",
    "utils/condicionalNoCaixa.ts",
    "utils/condicionalDoCaixa.ts",
  ];
  function arquivos(p: string): string[] {
    const abs = path.join(__dirname, "..", p);
    if (fs.statSync(abs).isDirectory()) return fs.readdirSync(abs).flatMap((f) => arquivos(path.join(p, f)));
    return /\.(ts|tsx)$/.test(abs) ? [abs] : [];
  }
  it("nenhum texto põe 'a' antes do nome da cliente", () => {
    const proibido = /(" (com|para) a ")|((com|para|Lembrar) a \$\{(cliente|nome|nomeDaCliente|pn|c\.customer_name))|("(Lembrar|para) a " \+ )/;
    const achados: string[] = [];
    for (const f of RAIZES.flatMap(arquivos)) {
      fs.readFileSync(f, "utf8").split("\n").forEach((linha, i) => {
        if (linha.trim().startsWith("//") || linha.trim().startsWith("*")) return;
        if (proibido.test(linha)) achados.push(path.basename(f) + ":" + (i + 1) + " " + linha.trim());
      });
    }
    expect(achados).toEqual([]);
  });
});
