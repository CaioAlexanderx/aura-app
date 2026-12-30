// ============================================================
// Configurações em grupos (PR A, 29/11/2026): quem vê o quê.
//
// Regra do contrato (seção 6): sem acesso, o grupo e o ajuste somem do menu,
// do índice, do início e da busca. Nada de cadeado. A tela é usada por TODAS
// as lojas: cada perfil abaixo tem de ver o que via hoje.
// ============================================================
import { contextoBase, type ContextoDeAcesso } from "@/components/screens/configuracoes/casca/contexto";
import {
  ajustesVisiveis, buscar, etiquetasDoGrupo, grupoVisivel, gruposDaSecao, gruposVisiveis, resumoDoGrupo, secoesVisiveis,
} from "@/components/screens/configuracoes/casca/busca";
import { grupoDaChave } from "@/components/screens/configuracoes/casca/grupos";

const ids = (c: ContextoDeAcesso) => ajustesVisiveis(c).map((a) => a.id);
const grupos = (c: ContextoDeAcesso) => gruposVisiveis(c).map((g) => g.chave);
const PDV = (extra: any = {}) => ({ require_customer: false, require_seller: false, caixa_enabled: false, crediario_enabled: true, cash_tender_modal_enabled: true, ...extra });

describe("dono do Negócio", () => {
  const c = contextoBase({ plano: "negocio", equipe: true, lojas: 2, pdv: PDV() as any });
  test("vê os 7 grupos", () => {
    expect(grupos(c)).toEqual(["loja", "caixa", "funcoes", "impressao", "equipe", "avisos", "conta"]);
  });
  test("Da loja tem 6 grupos e Seus tem 1", () => {
    expect(gruposDaSecao("Da loja", c)).toHaveLength(6);
    expect(gruposDaSecao("Seus", c).map((g) => g.chave)).toEqual(["conta"]);
  });
  test("não vê condicional sem a trava, nem o cartão (Materiais), nem termos, nem a ajuda de imprimir sem janela", () => {
    const v = ids(c);
    expect(v).not.toContain("venda-condicional");
    expect(v).not.toContain("cobrar-mais-no-cartao");
    // PR B: quem pode trocar a frente acha a OS (o cartão leva a Frente da loja).
    expect(v).toContain("ordem-de-servico");
    expect(v).not.toContain("termos-da-garantia");
    expect(v).not.toContain("imprimir-sem-a-janela");
    expect(v).not.toContain("avisos-no-celular");
  });
  test("o índice de cada grupo traz só as seções que existem", () => {
    // 30/12/2026: "Marcos da loja" entrou depois da Frente (Aura-backend, migration 549).
    expect(secoesVisiveis("loja", c).map((s) => s.id)).toEqual(["logo", "contato", "documento", "frente", "marcos"]);
    // PR B: o índice do quadro Caixa (Em toda venda, No fechamento, Caixa por turno, Cartão, Cupons).
    expect(secoesVisiveis("caixa", c).map((s) => s.id)).toEqual(["venda", "fechamento", "turno", "cartao", "cupons"]);
    expect(secoesVisiveis("impressao", c).map((s) => s.id)).toEqual(["cupom", "etiqueta"]);
    expect(secoesVisiveis("avisos", c).map((s) => s.id)).toEqual(["destinos", "relatorio", "outros"]);
    expect(secoesVisiveis("conta", c).map((s) => s.id)).toEqual(["plano", "indique", "lojas", "conexoes", "acesso", "aparelho"]);
  });
});

describe("Essencial sem lugar extra", () => {
  const c = contextoBase({ plano: "essencial", equipe: false, pdv: PDV() as any });
  test("Equipe some do menu, do índice, do início e da busca (sem cadeado)", () => {
    expect(grupoVisivel("equipe", c)).toBe(false);
    expect(grupos(c)).not.toContain("equipe");
    expect(ids(c)).not.toContain("equipe");
    expect(buscar(c, "equipe permissao")).toEqual([]);
    expect(secoesVisiveis("equipe", c)).toEqual([]);
  });
  test("o resto continua", () => {
    expect(grupos(c)).toEqual(["loja", "caixa", "funcoes", "impressao", "avisos", "conta"]);
  });
  test("Essencial com acesso extra pago (equipe=true) vê a Equipe", () => {
    expect(grupos({ ...c, equipe: true })).toContain("equipe");
  });
});

describe("funcionário (não dono)", () => {
  const c = contextoBase({ dono: false, equipe: false, plano: "negocio", pdv: PDV() as any });
  test("não vê E-mails: o grupo some quando não há avisos no celular", () => {
    expect(ids(c)).not.toContain("emails");
    expect(ids(c)).not.toContain("relatorio-da-semana");
    expect(grupoVisivel("avisos", c)).toBe(false);
    expect(grupos(c)).toEqual(["loja", "caixa", "funcoes", "impressao", "conta"]);
  });
  test("com o app instalado e suporte a avisos, o grupo volta só com Avisos no celular", () => {
    const comApp = { ...c, avisoNoCelular: true };
    expect(grupoVisivel("avisos", comApp)).toBe(true);
    expect(secoesVisiveis("avisos", comApp).map((s) => s.id)).toEqual(["celular"]);
    // 30/12/2026: quem combinou o aviso da manhã acha onde desligar, mesmo sem ser dono.
    expect(secoesVisiveis("avisos", { ...c, avisoDaManha: true }).map((s) => s.id)).toEqual(["manha"]);
    expect(ids({ ...c, avisoDaManha: true, consolidado: true })).not.toContain("aviso-da-manha");
  });
});

describe("equipe Aura (staff)", () => {
  const c = contextoBase({ staff: true, dono: true, plano: "negocio", equipe: true, pdv: PDV({ os_enabled: false }) as any });
  test("vê o interruptor da OS mesmo desligada, mas não os termos", () => {
    expect(ids(c)).toContain("ordem-de-servico");
    expect(ids(c)).not.toContain("termos-da-garantia");
  });
  test("com a OS ligada vê os termos", () => {
    expect(ids({ ...c, pdv: PDV({ os_enabled: true }) as any })).toContain("termos-da-garantia");
  });
});

describe("Ótica e Materiais de construção", () => {
  test("Ótica: quem não pode trocar a frente só vê a OS ligada", () => {
    const loja = contextoBase({ plano: "negocio", podeTrocarFrente: false, pdv: PDV({ otica_enabled: true }) as any });
    expect(ids(loja)).not.toContain("ordem-de-servico");
    const comOs = contextoBase({ plano: "negocio", pdv: PDV({ otica_enabled: true, os_enabled: true }) as any });
    expect(ids(comOs)).toEqual(expect.arrayContaining(["ordem-de-servico", "termos-da-garantia"]));
  });
  test("Materiais: Cobrar mais no cartão só com matcon_enabled", () => {
    expect(ids(contextoBase({ pdv: PDV({ matcon_enabled: true }) as any }))).toContain("cobrar-mais-no-cartao");
    expect(ids(contextoBase({ pdv: PDV({ matcon_enabled: false, card_price_enabled: true }) as any }))).not.toContain("cobrar-mais-no-cartao");
    expect(ids(contextoBase())).not.toContain("cobrar-mais-no-cartao");
  });
});

describe("Food", () => {
  test("a frente Food usa os mesmos grupos (as linhas do restaurante ficam no Caixa)", () => {
    const c = contextoBase({ food: true, plano: "negocio", pdv: PDV() as any });
    expect(grupos(c)).toEqual(["loja", "caixa", "funcoes", "impressao", "avisos", "conta"]);
  });
});

describe("venda condicional", () => {
  test("só com a trava liberada e o módulo", () => {
    expect(ids(contextoBase({ condicional: true }))).toContain("venda-condicional");
    expect(ids(contextoBase({ condicional: false }))).not.toContain("venda-condicional");
  });
});

describe("cupom automático ligado abre a ajuda de imprimir sem janela", () => {
  test("só com o cupom automático ligado", () => {
    expect(ids(contextoBase({ pdv: PDV({ auto_print_receipt: true }) as any }))).toContain("imprimir-sem-a-janela");
    expect(ids(contextoBase({ pdv: PDV({ auto_print_receipt: false }) as any }))).not.toContain("imprimir-sem-a-janela");
  });
});

describe("visão consolidada", () => {
  const dono = contextoBase({ consolidado: true, lojas: 2, empresasDoDono: 2, plano: "negocio" });
  test("os grupos da loja continuam no menu (abrem em 'Escolha a loja') e Conta abre normal", () => {
    expect(grupos(dono)).toEqual(["loja", "caixa", "funcoes", "impressao", "equipe", "avisos", "conta"]);
    expect(resumoDoGrupo(grupoDaChave("caixa")!, dono)).toBe("Escolha a loja");
    expect(resumoDoGrupo(grupoDaChave("conta")!, dono)).toBe("Negócio · seu acesso");
  });
  test("a busca só acha o que vale para a pessoa, não ajuste de uma loja", () => {
    expect(buscar(dono, "estoque")).toEqual([]);
    expect(buscar(dono, "plano")[0].ajuste.id).toBe("plano");
    const email = buscar(dono, "email").map((r) => r.ajuste.id);
    expect(email[0]).toBe("emails");
    expect(email).not.toContain("email-da-loja");
  });
  test("E-mails no consolidado só com lojas de que a pessoa é dona", () => {
    const semDono = { ...dono, empresasDoDono: 0 };
    expect(grupoVisivel("avisos", semDono)).toBe(false);
    expect(ids(semDono)).not.toContain("emails");
  });
  test("sem seções no índice dos grupos da loja", () => {
    expect(secoesVisiveis("caixa", dono)).toEqual([]);
  });
});

describe("contagens e etiquetas só com dado carregado", () => {
  test("sem pdv-settings: legendas fixas e nenhuma etiqueta", () => {
    const c = contextoBase({ plano: "negocio", equipe: true });
    expect(resumoDoGrupo(grupoDaChave("funcoes")!, c)).toBe("O que a loja usa");
    expect(etiquetasDoGrupo("caixa", c)).toEqual([]);
    expect(etiquetasDoGrupo("funcoes", c)).toEqual([]);
    expect(etiquetasDoGrupo("equipe", c)).toEqual([]);
    expect(resumoDoGrupo(grupoDaChave("equipe")!, c)).toBe("Quem usa a Aura");
  });
  test("com dado: funções ligadas, equipe e relatório", () => {
    const c = contextoBase({ plano: "negocio", equipe: true, pessoas: 3, relatorio: { ligado: true, dia: 1, hora: 8 }, pdv: PDV({ crediario_enabled: true, frete_enabled: true, comanda_enabled: false }) as any });
    expect(resumoDoGrupo(grupoDaChave("funcoes")!, c)).toBe("2 ligadas");
    expect(resumoDoGrupo(grupoDaChave("equipe")!, c)).toBe("3 acessos");
    expect(resumoDoGrupo(grupoDaChave("avisos")!, c)).toBe("Relatório às segundas");
    expect(etiquetasDoGrupo("funcoes", c)).toEqual([{ texto: "Crediário" }, { texto: "Frete" }, { texto: "+3 desligadas", desligado: true }]); // 18/12/2026: + lote e validade (desligado fora da perfumaria)
    expect(etiquetasDoGrupo("avisos", c)).toEqual([{ texto: "Relatório às segundas, 8h" }]);
  });
  test("Plano e conta: plano e lojas", () => {
    const c = contextoBase({ plano: "negocio", lojas: 2 });
    expect(etiquetasDoGrupo("conta", c)).toEqual([{ texto: "Negócio" }, { texto: "2 lojas" }]);
  });
});

describe("equipe e etiquetas de Sua loja só com dado lido (portão da Nina, 29/11)", () => {
  const { textoDaEquipe } = require("@/components/screens/configuracoes/casca/ajustes");
  const { etiquetasDoGrupo } = require("@/components/screens/configuracoes/casca/busca");
  test("com a lista, separa pessoas de convite; sem a lista, acessos", () => {
    expect(textoDaEquipe(contextoBase({ pessoas: 3, equipeLida: { ativas: 2, pendentes: 1 } }))).toBe("2 pessoas · 1 convite pendente");
    expect(textoDaEquipe(contextoBase({ pessoas: 3, equipeLida: { ativas: 3, pendentes: 0 } }))).toBe("3 pessoas");
    expect(textoDaEquipe(contextoBase({ pessoas: 3 }))).toBe("3 acessos");
    expect(textoDaEquipe(contextoBase())).toBeNull();
  });
  test("Sua loja mostra a frente e o regime, se vieram", () => {
    expect(etiquetasDoGrupo("loja", contextoBase({ frente: "Ótica", regime: "Simples Nacional" })).map((e: any) => e.texto)).toEqual(["Ótica", "Simples Nacional"]);
    expect(etiquetasDoGrupo("loja", contextoBase())).toEqual([]);
  });
});
