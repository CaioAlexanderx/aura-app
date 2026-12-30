// ============================================================
// Configurações em grupos (PR A, 29/11/2026): registro dos 35 ajustes e busca.
//
// A busca procura no nome do ajuste, nas palavras parecidas e no nome do
// grupo, sem acento e sem hífen. Cada resultado leva a
// /configuracoes/<grupo>?foco=<ajuste>. O estado do ajuste só sai com dado
// já carregado.
// ============================================================
import { AJUSTES, alvoDoAjuste, ajustePorId } from "@/components/screens/configuracoes/casca/ajustes";
import { GRUPOS, CHAVES_DOS_GRUPOS, chaveDoParametro, grupoDoPathname, rotaDoGrupo } from "@/components/screens/configuracoes/casca/grupos";
import { contextoBase } from "@/components/screens/configuracoes/casca/contexto";
import {
  buscar, normalizar, rotaDoAjuste, sugestoesComResultado, textoDaContagem, numeroPorExtenso, atalhosDasTelas,
} from "@/components/screens/configuracoes/casca/busca";

// Dono do Negócio, Lume Moda, com tudo carregado.
const COMPLETO = contextoBase({
  plano: "negocio", equipe: true, lojas: 2, condicional: true, avisoNoCelular: true,
  modulos: new Set(["nfe", "whatsapp", "crediario.config", "canal"]),
  pdv: { require_customer: true, require_seller: true, caixa_enabled: true, cash_tender_modal_enabled: true, allow_sale_without_stock: false, vale_troca_enabled: true, vale_troca_prazo_dias: 30, crediario_enabled: true, label_design: "editorial" } as any,
  relatorio: { ligado: true, dia: 1, hora: 8 },
});

describe("registro dos ajustes", () => {
  test("são 35 mais o atalho do QR (PR B), com chaves únicas, em minúsculas e sem acento", () => {
    // 07/12/2026: + Conexões com IA (Plano e conta). 12/12/2026 (ap-24): + Impressoras deste computador (só no app para PC).
    // 12/12/2026: + Computadores com o app para PC (Aparelhos, ap-35).
    // 14/12/2026 (ap-33): + PIN do Caixa (Aparelhos, só no app para PC).
    // 18/12/2026 (perfumaria, fase 1): + Controlar lote e validade (Funções da loja).
    // 22/12/2026: + Vale-presente (Caixa).
    // 30/12/2026: + Marcos da loja (Sua loja) e Aviso da manhã (E-mails e avisos, só para quem combinou).
    expect(AJUSTES).toHaveLength(44);
    const ids = AJUSTES.map((a) => a.id);
    expect(new Set(ids).size).toBe(44);
    ids.forEach((id) => expect(id).toMatch(/^[a-z0-9-]+$/));
    // O atalho só aparece quando o WhatsApp aparece para a loja e os papéis existem (ctx.qrNoCupom).
    expect(AJUSTES.filter((a) => a.quando(contextoBase())).map((a) => a.id)).not.toContain("qr-no-cupom");
    expect(AJUSTES.filter((a) => a.quando(contextoBase({ qrNoCupom: true }))).map((a) => a.id)).toContain("qr-no-cupom");
    expect(AJUSTES.filter((a) => a.quando(contextoBase({ qrNoCupom: true, consolidado: true }))).map((a) => a.id)).not.toContain("qr-no-cupom");
  });

  test("cada ajuste mora num grupo e numa seção que existem", () => {
    AJUSTES.forEach((a) => {
      const g = GRUPOS.find((x) => x.chave === a.grupo);
      expect(g).toBeTruthy();
      expect(g!.secoes.map((s) => s.id)).toContain(a.secao);
    });
  });

  test("a contagem por grupo é a do quadro (7, 9, 6, 3, 1, 3, 6), mais o Vale-presente no Caixa (10), com o atalho do QR e as impressoras do app para PC em Impressão (5) e Conexões com IA em Plano e conta (7); Aparelhos com o PIN do Caixa (2, ap-33)", () => {
    const por = (g: string) => AJUSTES.filter((a) => a.grupo === g).length;
    expect(["loja", "caixa", "funcoes", "impressao", "aparelhos", "equipe", "avisos", "conta"].map(por)).toEqual([8, 10, 7, 5, 2, 1, 4, 7]); // 18/12/2026: + Controlar lote e validade (Funções); 22/12/2026: + Vale-presente (Caixa); 30/12/2026: + Marcos da loja (Sua loja) e Aviso da manhã (E-mails e avisos)
  });

  test("os 8 grupos (Aparelhos entrou em 12/12/2026, ap-35), nas seções Da loja e Seus", () => {
    expect(CHAVES_DOS_GRUPOS).toEqual(["loja", "caixa", "funcoes", "impressao", "aparelhos", "equipe", "avisos", "conta"]);
    expect(GRUPOS.filter((g) => g.secao === "Da loja")).toHaveLength(7);
    expect(GRUPOS.filter((g) => g.secao === "Seus").map((g) => g.chave)).toEqual(["conta"]);
  });

  test("os três links antigos mantêm a chave e o alvo de antes", () => {
    expect(alvoDoAjuste(ajustePorId("indicacao")!)).toBe("configuracoes.indicacao");
    expect(alvoDoAjuste(ajustePorId("desenho-etiqueta")!)).toBe("configuracoes.desenho-etiqueta");
    expect(alvoDoAjuste(ajustePorId("emails")!)).toBe("configuracoes.emails");
  });

  test("sem acento nem travessão nos textos novos", () => {
    const textos = [...AJUSTES.map((a) => a.nome + " " + a.dica), ...GRUPOS.map((g) => g.nome + " " + g.descricao + " " + g.frase)].join(" ");
    expect(textos).not.toContain("—");
    expect(textos).not.toMatch(/[\u{1F300}-\u{1FAFF}]/u);
  });
});

describe("rotas dos grupos", () => {
  test("rotaDoGrupo e grupoDoPathname", () => {
    expect(rotaDoGrupo("caixa")).toBe("/configuracoes/caixa");
    expect(grupoDoPathname("/configuracoes/caixa")).toBe("caixa");
    expect(grupoDoPathname("/(tabs)/configuracoes/conta/")).toBe("conta");
    expect(grupoDoPathname("/configuracoes")).toBeNull();
    expect(grupoDoPathname("/configuracoes/nao-existe")).toBeNull();
    expect(grupoDoPathname("/configuracoesX/loja")).toBeNull();
  });
  test("chaveDoParametro lê string e array e recusa o que não é grupo", () => {
    expect(chaveDoParametro("loja")).toBe("loja");
    expect(chaveDoParametro(["Impressao"])).toBe("impressao");
    expect(chaveDoParametro("undefined")).toBeNull();
    expect(chaveDoParametro(undefined)).toBeNull();
  });
});

describe("normalizar", () => {
  test("sem acento, sem hífen, minúsculas", () => {
    expect(normalizar("Cartão")).toBe("cartao");
    expect(normalizar("  E-mail  da LOJA ")).toBe("email da loja");
    expect(normalizar(null)).toBe("");
  });
});

describe("busca", () => {
  test("cartao acha Cartão (sem acento)", () => {
    const nomes = buscar(COMPLETO, "cartao").map((r) => r.ajuste.nome);
    expect(nomes).toContain("Taxa da maquininha");
  });

  test("e-mail acha os ajustes de e-mail (sem hífen)", () => {
    const ids = buscar(COMPLETO, "e-mail").map((r) => r.ajuste.id);
    expect(ids).toEqual(expect.arrayContaining(["email-da-loja", "emails"]));
  });

  test("palavras parecidas: troco, frete, logo", () => {
    expect(buscar(COMPLETO, "troco").map((r) => r.ajuste.id)).toContain("calculadora-de-troco");
    expect(buscar(COMPLETO, "entrega").map((r) => r.ajuste.id)).toContain("frete-e-entrega");
    expect(buscar(COMPLETO, "logo").map((r) => r.ajuste.id)).toContain("logo-da-loja");
  });

  test("nome primeiro, depois palavras parecidas", () => {
    const r = buscar(COMPLETO, "etiqueta");
    expect(r[0].ajuste.id).toBe("desenho-etiqueta");
  });

  test("várias palavras: todas precisam bater", () => {
    expect(buscar(COMPLETO, "vender estoque").map((r) => r.ajuste.id)).toEqual(["vender-sem-estoque"]);
    expect(buscar(COMPLETO, "vender xyz")).toEqual([]);
  });

  test("busca vazia ou só espaços não devolve nada; sem resultado, lista vazia", () => {
    expect(buscar(COMPLETO, "")).toEqual([]);
    expect(buscar(COMPLETO, "   ")).toEqual([]);
    expect(buscar(COMPLETO, "zzzz")).toEqual([]);
  });

  test("limite de 8 resultados", () => {
    expect(buscar(COMPLETO, "e", 8).length).toBeLessThanOrEqual(8);
  });

  test("cada resultado leva a /configuracoes/<grupo>?foco=<ajuste>", () => {
    const r = buscar(COMPLETO, "estoque")[0];
    expect(r.href).toBe("/configuracoes/caixa?foco=vender-sem-estoque");
    expect(rotaDoAjuste(ajustePorId("emails")!)).toBe("/configuracoes/avisos?foco=emails");
    expect(r.grupoNome).toBe("Caixa e vendas");
  });

  test("o estado do resultado sai do dado carregado", () => {
    const por = (id: string) => buscar(COMPLETO, ajustePorId(id)!.nome, 3).find((r) => r.ajuste.id === id)!;
    expect(por("identificar-a-cliente").estado).toEqual({ texto: "Ligado" });
    expect(por("vender-sem-estoque").estado).toEqual({ texto: "Desligado", desligado: true });
    expect(por("vale-troca").estado).toEqual({ texto: "30 dias" });
    expect(por("relatorio-da-semana").estado).toEqual({ texto: "Segundas, 8h" });
    expect(por("plano").estado).toEqual({ texto: "Negócio" });
    expect(por("desenho-etiqueta").estado).toEqual({ texto: "Editorial" });
  });

  test("sem dado carregado, sem etiqueta de estado", () => {
    const vazio = contextoBase({ plano: "essencial" });
    const r = buscar(vazio, "estoque");
    expect(r.length).toBeGreaterThan(0);
    expect(r.find((x) => x.ajuste.id === "vender-sem-estoque")!.estado).toBeNull();
    expect(buscar(vazio, "relatorio")[0].estado).toBeNull();
  });
});

describe("textos e sugestões", () => {
  test("contagem no singular e no plural", () => {
    expect(textoDaContagem(1)).toBe("1 ajuste encontrado");
    expect(textoDaContagem(3)).toBe("3 ajustes encontrados");
  });
  test("numeroPorExtenso: sete lugares", () => {
    expect(numeroPorExtenso(7)).toBe("sete");
    expect(numeroPorExtenso(5)).toBe("cinco");
  });
  test("Experimente: só o que acha algo para esta pessoa", () => {
    expect(sugestoesComResultado(COMPLETO)).toEqual(["estoque", "cartão", "etiqueta", "e-mail"]);
    const staffSemEmail = contextoBase({ dono: false });
    expect(sugestoesComResultado(staffSemEmail)).toContain("estoque");
  });
  test("Ficam na própria tela: só os módulos visíveis", () => {
    expect(atalhosDasTelas(COMPLETO).map((a) => a.chave)).toEqual(["nfe", "whatsapp", "crediario", "canal"]);
    expect(atalhosDasTelas(contextoBase({ modulos: new Set(["nfe"]) })).map((a) => a.chave)).toEqual(["nfe"]);
    expect(atalhosDasTelas(contextoBase())).toEqual([]);
    expect(atalhosDasTelas(contextoBase({ consolidado: true, modulos: new Set(["nfe"]) }))).toEqual([]);
  });
});
