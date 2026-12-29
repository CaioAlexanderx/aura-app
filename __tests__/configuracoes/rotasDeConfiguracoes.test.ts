// ============================================================
// Configurações em grupos (PR A, 29/11/2026): quem mais conhece a rota.
//
// /configuracoes/<grupo> tem de se comportar como /configuracoes: telemetria
// (continua "configuracoes"), muro de assinatura, destino depois do login,
// item do menu do app e permissão (mod "configuracoes", sem NAV nem
// MODULE_PLAN_MAP novos).
// ============================================================
import * as fs from "fs";
import * as path from "path";

jest.mock("@/services/api", () => ({ BASE_URL: "http://api.test/v1", request: jest.fn() }));
jest.mock("@/stores/auth", () => ({ useAuthStore: Object.assign(() => ({}), { getState: () => ({}) }) }));

import { nomeDaTela } from "@/services/registroDeTelas";
import { destinoSemAssinatura } from "@/utils/muroDeAssinatura";
import { destinoSeguro } from "@/utils/destinoDepoisDoLogin";
import { rotaDoMenuAberta } from "@/utils/rotaDoMenu";
import { MODULE_PLAN_MAP } from "@/hooks/useVisibleModules";
import { CHAVES_DOS_GRUPOS } from "@/components/screens/configuracoes/casca/grupos";

const ler = (...p: string[]) => fs.readFileSync(path.join(__dirname, "..", "..", ...p), "utf8");

describe("telemetria", () => {
  test("o início e todo grupo continuam sendo a tela 'configuracoes'", () => {
    expect(nomeDaTela(["(tabs)", "configuracoes"])).toBe("configuracoes");
    expect(nomeDaTela(["(tabs)", "configuracoes", "[grupo]"])).toBe("configuracoes");
  });
});

describe("muro de assinatura", () => {
  test("o grupo se comporta como a tela de antes: sem assinatura, vai para o Caixa", () => {
    const antes = destinoSemAssinatura(["(tabs)", "configuracoes"], { caixaVivo: true });
    expect(destinoSemAssinatura(["(tabs)", "configuracoes", "[grupo]"], { caixaVivo: true })).toBe(antes);
    expect(destinoSemAssinatura(["(tabs)", "configuracoes", "[grupo]"], { caixaVivo: false })).toBe(destinoSemAssinatura(["(tabs)", "configuracoes"], { caixaVivo: false }));
  });
});

describe("destino depois do login", () => {
  test("link de um grupo, com ?foco=, é caminho interno seguro", () => {
    CHAVES_DOS_GRUPOS.forEach((g) => expect(destinoSeguro("/configuracoes/" + g)).toBe("/configuracoes/" + g));
    expect(destinoSeguro("/configuracoes/avisos?foco=emails&empresa=e1")).toBe("/configuracoes/avisos?foco=emails&empresa=e1");
  });
});

describe("permissão e menu do app", () => {
  test("nada de módulo novo: o mod segue 'configuracoes'", () => {
    expect(MODULE_PLAN_MAP.configuracoes).toBe("essencial");
    CHAVES_DOS_GRUPOS.forEach((g) => {
      expect(MODULE_PLAN_MAP["configuracoes." + g]).toBeUndefined();
      // 12/12/2026 (ap-35): Aparelhos é o único grupo com módulo próprio (regra 3).
      if (g === "aparelhos") expect(MODULE_PLAN_MAP[g]).toBe("essencial");
      else expect(MODULE_PLAN_MAP[g]).toBeUndefined();
    });
  });

  test("o item 'Configurações' do menu fica ativo em /configuracoes/<grupo> (isA procura o nome da rota)", () => {
    const layout = ler("app", "(tabs)", "_layout.tsx");
    expect(layout).toContain("const isA = rotaDoMenuAberta;");
    ["/configuracoes", ...CHAVES_DOS_GRUPOS.map((g) => "/configuracoes/" + g)].forEach((caminho) => {
      expect(rotaDoMenuAberta(caminho, "/configuracoes")).toBe(true);
    });
    expect(rotaDoMenuAberta("/estoque", "/configuracoes")).toBe(false);
    // e nenhuma comparação exata com a rota de Configurações
    expect(layout).not.toMatch(/pathname\s*===\s*["']\/configuracoes["']/);
    expect(layout).not.toMatch(/p\s*===\s*["']\/configuracoes["']/);
  });

  test("a tela antiga não existe mais: casca, início e [grupo]", () => {
    expect(fs.existsSync(path.join(__dirname, "..", "..", "app", "(tabs)", "configuracoes.tsx"))).toBe(false);
    ["_layout.tsx", "index.tsx", "[grupo].tsx"].forEach((f) => {
      expect(fs.existsSync(path.join(__dirname, "..", "..", "app", "(tabs)", "configuracoes", f))).toBe(true);
    });
  });

  test("a casca não cria módulo, rota de NAV nem permissão", () => {
    // só o código: o cabeçalho da casca explica que nada disso foi tocado
    const casca = ler("app", "(tabs)", "configuracoes", "_layout.tsx").split(/\r?\n/).filter((l) => !l.trim().startsWith("//")).join(" ");
    expect(casca).not.toMatch(/MODULE_PLAN_MAP|PERM_TO_MODULES|NAV\b/);
  });
});
