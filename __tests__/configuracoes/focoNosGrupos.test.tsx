// ============================================================
// Configurações em grupos (PR A, 29/11/2026): o foco (?foco=) nos grupos novos.
//
// /configuracoes?foco=<chave> continua sendo a forma pública do link (e-mails
// já enviados, banner do sino). O início manda para /configuracoes/<grupo>
// ?foco=<chave> e preserva os outros parâmetros. Cada ajuste da busca tem a
// própria chave e um marcador data-tour dentro do bloco onde mora.
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";
import { SECOES_COM_FOCO, rotaDeConfiguracoesNaSecao, secaoDoFoco, alvoDaSecao } from "@/utils/focoNaSecao";
import { AJUSTES, alvoDoAjuste } from "@/components/screens/configuracoes/casca/ajustes";
import { contextoBase } from "@/components/screens/configuracoes/casca/contexto";
import { ajustesVisiveis, secoesVisiveis } from "@/components/screens/configuracoes/casca/busca";
import { destinoDoFocoAntigo } from "@/components/screens/configuracoes/casca/destinoDoFoco";
import { Bloco } from "@/components/screens/configuracoes/casca/Bloco";
import { BlocoSolido, LinhaAjuste, LinhaLivre } from "@/components/screens/configuracoes/casca/pecas";
import { FRENTES } from "@/constants/primeirosPassos";

describe("registro de foco: grupo de cada seção", () => {
  test("os três links antigos caem no grupo novo", () => {
    expect(SECOES_COM_FOCO.indicacao.grupo).toBe("conta");
    expect(SECOES_COM_FOCO["desenho-etiqueta"].grupo).toBe("impressao");
    expect(SECOES_COM_FOCO.emails.grupo).toBe("avisos");
  });

  test("a rota pública continua /configuracoes?foco=<chave>", () => {
    expect(rotaDeConfiguracoesNaSecao("indicacao")).toBe("/configuracoes?foco=indicacao");
    expect(rotaDeConfiguracoesNaSecao("emails")).toBe("/configuracoes?foco=emails");
    expect(rotaDeConfiguracoesNaSecao("desenho-etiqueta")).toBe("/configuracoes?foco=desenho-etiqueta");
  });

  test("os 35 ajustes da busca têm chave de foco no grupo certo, com alvo próprio", () => {
    AJUSTES.forEach((a) => {
      const s = SECOES_COM_FOCO[a.id];
      expect(s).toBeTruthy();
      expect(s.grupo).toBe(a.grupo);
      expect(s.alvo).toBe(alvoDoAjuste(a));
      expect(secaoDoFoco(a.id)).toBe(s);
    });
    const alvos = Object.keys(SECOES_COM_FOCO).map((k) => SECOES_COM_FOCO[k].alvo);
    expect(new Set(alvos).size).toBe(alvos.length);
  });

  test("alvoDaSecao dos antigos não mudou", () => {
    expect(alvoDaSecao("indicacao")).toBe("configuracoes.indicacao");
    expect(alvoDaSecao("emails")).toBe("configuracoes.emails");
    expect(alvoDaSecao("desenho-etiqueta")).toBe("configuracoes.desenho-etiqueta");
  });
});

describe("destinoDoFocoAntigo: o início redireciona e preserva os parâmetros", () => {
  test("indicacao → conta", () => {
    expect(destinoDoFocoAntigo({ foco: "indicacao" })).toBe("/configuracoes/conta?foco=indicacao");
  });
  test("desenho-etiqueta → impressao", () => {
    expect(destinoDoFocoAntigo({ foco: "desenho-etiqueta" })).toBe("/configuracoes/impressao?foco=desenho-etiqueta");
  });
  test("emails → avisos, mantendo ?empresa= (o link dos e-mails da Aura)", () => {
    expect(destinoDoFocoAntigo({ foco: "emails", empresa: "00000000-0000-0000-0000-0000000000e1" }))
      .toBe("/configuracoes/avisos?foco=emails&empresa=00000000-0000-0000-0000-0000000000e1");
  });
  test("a ordem dos parâmetros e os valores em array são mantidos", () => {
    expect(destinoDoFocoAntigo({ empresa: "e1", foco: ["emails", "x"], origem: "email" }))
      .toBe("/configuracoes/avisos?empresa=e1&foco=emails&foco=x&origem=email");
  });
  test("o grupo da rota não vai na query", () => {
    expect(destinoDoFocoAntigo({ foco: "emails", grupo: "x" })).toBe("/configuracoes/avisos?foco=emails");
  });
  test("ajuste da busca também (foco=crediario → funcoes)", () => {
    expect(destinoDoFocoAntigo({ foco: "crediario" })).toBe("/configuracoes/funcoes?foco=crediario");
  });
  test("sem foco, foco desconhecido ou lixo: não redireciona (é o início)", () => {
    expect(destinoDoFocoAntigo({})).toBeNull();
    expect(destinoDoFocoAntigo(null)).toBeNull();
    expect(destinoDoFocoAntigo({ foco: "nao-existe" })).toBeNull();
    expect(destinoDoFocoAntigo({ foco: "undefined" })).toBeNull();
    expect(destinoDoFocoAntigo({ empresa: "e1" })).toBeNull();
  });
});

describe("Bloco: marcadores data-tour dos ajustes que moram nele", () => {
  const COMPLETO = contextoBase({ plano: "negocio", equipe: true, pdv: { matcon_enabled: false } as any });

  function alvosDo(id: string, ctx = COMPLETO) {
    let tree!: renderer.ReactTestRenderer;
    act(() => { tree = renderer.create(<Bloco id={id} titulo="Teste" ctx={ctx}><></></Bloco>); });
    const achados = tree.root.findAll((n) => typeof n.type === "string" && !!(n.props as any)["data-tour"]).map((n) => (n.props as any)["data-tour"]);
    const raiz = tree.root.findAll((n) => (n.props as any)["data-testid"] === "cfg-bloco-" + id);
    tree.unmount();
    return { achados, temRaiz: raiz.length > 0 };
  }

  // PR B (29/11/2026): Caixa e vendas, Funções e Impressão não usam mais o Bloco com marcador de bloco inteiro.
  // Cada LINHA (LinhaAjuste, LinhaLivre, cartão da função) leva o marcador do ajuste dela.
  test("PR B: cada linha leva o marcador do próprio ajuste e o bloco sólido não leva nenhum", () => {
    let tree!: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(
        <BlocoSolido id="fechamento" titulo="No fechamento">
          <LinhaAjuste ajuste="vender-sem-estoque" titulo="Vender sem estoque" />
          <LinhaAjuste ajuste="vale-troca" titulo="Vale-troca no cupom" />
          <LinhaAjuste titulo="Linha sem ajuste na tabela" />
        </BlocoSolido>,
      );
    });
    const marcadores = tree.root.findAll((n) => typeof n.type === "string" && !!(n.props as any)["data-tour"]).map((n) => (n.props as any)["data-tour"]);
    expect(marcadores).toEqual(["configuracoes.vender-sem-estoque", "configuracoes.vale-troca"]);
    const raiz = tree.root.findAll((n) => (n.props as any)["data-testid"] === "cfg-bloco-fechamento");
    expect(raiz.length).toBeGreaterThan(0);
    expect(raiz.every((n) => !(n.props as any)["data-tour"])).toBe(true);
    tree.unmount();
  });

  test("PR B: o desenho da etiqueta mantém o alvo antigo (configuracoes.desenho-etiqueta) numa linha só", () => {
    let tree!: renderer.ReactTestRenderer;
    act(() => { tree = renderer.create(<LinhaLivre ajuste="desenho-etiqueta"><></></LinhaLivre>); });
    const marcadores = tree.root.findAll((n) => typeof n.type === "string" && !!(n.props as any)["data-tour"]).map((n) => (n.props as any)["data-tour"]);
    expect(marcadores).toEqual(["configuracoes.desenho-etiqueta"]);
    tree.unmount();
  });

  test("ajustes com alvo que já mora dentro do componente não ganham outro marcador", () => {
    // (o bloco "impressao" do PR A não existe mais: Impressão ganhou Cupom e Desenho da etiqueta, com marcador por linha)
    expect(alvosDo("etiqueta").achados).not.toContain("configuracoes.desenho-etiqueta");
    expect(alvosDo("indique").achados).toEqual([]);
    // E-mails: o alvo "emails" é o da SecaoEmails; o relatório mora no próprio bloco (PR C).
    expect(alvosDo("destinos").achados).toEqual([]);
    expect(alvosDo("relatorio").achados).toEqual(["configuracoes.relatorio-da-semana"]);
  });

  test("todos os ajustes visíveis têm o bloco no índice do grupo (ou o marcador próprio)", () => {
    const perfis = [
      COMPLETO,
      contextoBase({ staff: true, condicional: true, avisoNoCelular: true, pdv: { os_enabled: true, matcon_enabled: true, auto_print_receipt: true } as any, equipe: true }),
      contextoBase({ dono: false }),
    ];
    perfis.forEach((c) => {
      ajustesVisiveis(c).forEach((a) => {
        const secoes = secoesVisiveis(a.grupo, c).map((s) => s.id);
        expect(secoes).toContain(a.secao);
      });
    });
  });
});

describe("Primeiros passos: o termo da garantia", () => {
  test("o passo aponta para Funções da loja (onde mora config.termo_garantia)", () => {
    const passos = Object.keys(FRENTES)
      .map((k) => (FRENTES as any)[k].passos.termo_de_garantia_preenchido)
      .filter(Boolean);
    expect(passos.length).toBeGreaterThan(0);
    passos.forEach((p: any) => {
      expect(p.path).toBe("/configuracoes/funcoes");
      expect(p.mod).toBe("configuracoes");
      expect(p.targets).toEqual(['[data-tour="config.termo_garantia"]']);
    });
  });
});
