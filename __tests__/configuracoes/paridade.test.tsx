// ============================================================================
// AURA. — Paridade das Configurações (29/11/2026)
//
// A tela Configurações vai ser reorganizada em grupos sem mudar nenhum
// comportamento. Este teste foi escrito CONTRA O CÓDIGO DE HOJE: para cada
// linha de AJUSTES (ajustes.ts) confere
//   (a) quem vê a linha (e quem não vê), por perfil;
//   (b) ao mexer, a API recebe o MESMO campo e o MESMO valor da tabela, e
//       nada mais muda no corpo (pdv_settings leva o objeto inteiro).
// Mais: duas mudanças seguidas em pdv_settings não se apagam (fila real).
//
// Só o adaptador (telaDeHoje.tsx) sabe montar e localizar as linhas. Nos
// próximos PRs troca-se o adaptador; a tabela e este arquivo ficam.
// ============================================================================
import { AJUSTES, TODOS_OS_PERFIS, type Ajuste, type PerfilId } from "./ajustes";
import { montar, segurarOsPuts } from "./telaDeHoje";

jest.setTimeout(60000);

// Perfil usado para mexer: o "dono" quando ele vê a linha; senão o primeiro que vê.
const quemMexe = (a: Ajuste): PerfilId => (a.quem.indexOf("dono") >= 0 ? "dono" : a.quem[0]);

describe("a tabela", () => {
  it("tem ids únicos e todo grupo coberto tem pelo menos uma linha", () => {
    const ids = AJUSTES.map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
    const grupos = new Set(AJUSTES.map((a) => a.grupo));
    ["loja", "caixa", "funcoes", "impressao", "avisos"].forEach((g) => expect(grupos.has(g as any)).toBe(true));
    AJUSTES.forEach((a) => expect(a.quem.length).toBeGreaterThan(0));
  });
});

describe("quem vê cada linha", () => {
  // Uma montagem por (perfil, pré-condição): as linhas com a mesma pré-condição
  // dividem a tela. Cada linha é conferida separadamente.
  const porPre = new Map<string, Ajuste[]>();
  AJUSTES.forEach((a) => {
    const k = JSON.stringify(a.pre || {});
    porPre.set(k, (porPre.get(k) || []).concat(a));
  });
  const casos: Array<[string, string, PerfilId]> = [];
  Array.from(porPre.keys()).forEach((k) => TODOS_OS_PERFIS.forEach((p) => casos.push([k + " · " + p, k, p])));

  it.each(casos)("pré %s", async (_nome, k, perfil) => {
    const tela = await montar(perfil, undefined, JSON.parse(k));
    try {
      const erradas = (porPre.get(k) || [])
        .filter((a) => tela.existe(a.id) !== (a.quem.indexOf(perfil) >= 0))
        .map((a) => a.id + " (" + (a.quem.indexOf(perfil) >= 0 ? "devia aparecer" : "não devia aparecer") + ")");
      expect(erradas).toEqual([]);
    } finally {
      await tela.desmontar();
    }
  });
});

describe("ao mexer, a API recebe o mesmo campo e o mesmo valor", () => {
  it.each(AJUSTES.map((a) => [a.id, a] as [string, Ajuste]))("%s", async (_id, a) => {
    const tela = await montar(quemMexe(a), a);
    try {
      expect(tela.existe(a.id)).toBe(true);
      await tela.mexer(a.id);
      const g = tela.gravado(a);

      // Exatamente uma gravação, com o campo e o valor da tabela.
      expect(g.chamadas).toBe(1);
      expect(g.valor).toEqual(a.para);

      if (a.via === "pdv") {
        // O PUT leva o objeto inteiro: o resto fica como estava.
        const resto = Object.keys(g.corpo).filter((k) => k !== a.campo);
        resto.forEach((k) => expect([k, g.corpo[k]]).toEqual([k, tela.semente[k]]));
        // Garantia de produto grava só a própria chave (PUT parcial, fora da fila).
        if (a.campo === "warranty_terms") expect(Object.keys(g.corpo)).toEqual(["warranty_terms"]);
      }
      if (a.via === "emails") {
        // O PUT de e-mails leva só o que mudou, aninhado como a API espera.
        const esperado: any = {};
        const ks = a.campo.split(".");
        esperado[ks[0]] = { [ks[1]]: a.para };
        expect(g.corpo).toEqual(esperado);
      }
      if (a.via === "segmento") expect(g.corpo).toEqual({ segment: a.para, extras: [] });
      if (a.via === "perfil") {
        // Os quatro campos do perfil vão juntos; o logo vai sozinho.
        if (a.campo === "logo_url") expect(g.corpo).toEqual({ logo_url: a.para });
        else expect(Object.keys(g.corpo).sort()).toEqual(["address", "email", "phone", "trade_name"]);
      }
    } finally {
      await tela.desmontar();
    }
  });
});

describe("regras de quem vê, nas palavras de hoje", () => {
  it("switches de OS, Ótica e Materiais: só a equipe Aura; o dono tem 'Sua frente'", async () => {
    const dono = await montar("dono");
    expect(dono.existe("funcoes.os")).toBe(false);
    expect(dono.existe("funcoes.otica")).toBe(false);
    expect(dono.existe("funcoes.matcon")).toBe(false);
    expect(dono.temTexto("Sua frente: Loja em geral")).toBe(true);
    await dono.desmontar();

    const equipe = await montar("equipeAura");
    expect(equipe.existe("funcoes.os")).toBe(true);
    expect(equipe.existe("funcoes.otica")).toBe(true);
    expect(equipe.existe("funcoes.matcon")).toBe(true);
    await equipe.desmontar();
  });

  it("'Cobro mais no cartão': só com Materiais de construção ligado, nem para a equipe Aura", async () => {
    const equipe = await montar("equipeAura");
    expect(equipe.temTexto("Cobro mais no cartão")).toBe(false);
    await equipe.desmontar();
    const materiais = await montar("materiais");
    expect(materiais.temTexto("Cobro mais no cartão")).toBe(true);
    expect(materiais.temTexto("Unidades, entrega e parceiros")).toBe(true);
    await materiais.desmontar();
  });

  it("Ótica ligada mostra os links do laboratório; sem ela, não", async () => {
    const otica = await montar("otica");
    expect(otica.temTexto("Abrir o laboratório")).toBe(true);
    expect(otica.temTexto("Laboratórios, validade da receita e garantia")).toBe(true);
    await otica.desmontar();
    const dono = await montar("dono");
    expect(dono.temTexto("Abrir o laboratório")).toBe(false);
    await dono.desmontar();
  });

  it("restaurante só na vertical Food", async () => {
    const food = await montar("food");
    expect(food.temTexto("RESTAURANTE")).toBe(true);
    await food.desmontar();
    for (const p of ["dono", "equipeAura", "materiais"] as PerfilId[]) {
      const t = await montar(p);
      expect(t.temTexto("RESTAURANTE")).toBe(false);
      await t.desmontar();
    }
  });

  it("e-mails: dono ou equipe Aura; funcionário não vê a seção", async () => {
    const func = await montar("funcionario");
    expect(func.temTexto("Relatório da semana")).toBe(false);
    await func.desmontar();
    const dono = await montar("dono");
    expect(dono.temTexto("Relatório da semana")).toBe(true);
    await dono.desmontar();
    const equipe = await montar("equipeAura");
    expect(equipe.temTexto("Relatório da semana")).toBe(true);
    await equipe.desmontar();
  });

  it("funcionário não tem a seta de trocar a frente", async () => {
    const func = await montar("funcionario");
    expect(func.existe("loja.frente")).toBe(false);
    expect(func.temTexto("Sua frente:")).toBe(true);
    await func.desmontar();
  });

  it("condicional some sem acesso, com o resto da tela intacta", async () => {
    const sem = await montar("semCondicional");
    expect(sem.temTexto("Venda condicional")).toBe(false);
    expect(sem.temTexto("Crediário (fiado)")).toBe(true);
    await sem.desmontar();
  });
});

describe("duas mudanças seguidas em pdv_settings não se apagam (fila real)", () => {
  it("o segundo PUT leva as duas, mesmo com o primeiro ainda no ar", async () => {
    const tela = await montar("dono");
    const segurar = segurarOsPuts();
    await tela.mexer("caixa.exigir_cliente");
    await tela.mexer("caixa.exigir_vendedor");
    expect(segurar.noAr).toBe(1); // a fila espera: um PUT por vez
    await segurar.soltarTodos();

    const puts = tela.puts();
    expect(puts).toHaveLength(2);
    expect(puts[0]).toMatchObject({ require_customer: true });
    expect(puts[1]).toMatchObject({ require_customer: true, require_seller: true });
    await tela.desmontar();
  });

  it("três mudanças de tipos diferentes (cartão, número, texto): o último PUT leva todas", async () => {
    const tela = await montar("materiais", undefined, { card_fee_enabled: true });
    const segurar = segurarOsPuts();
    await tela.mexer("funcoes.frete");
    await tela.mexer("caixa.taxa_credito");
    await tela.mexer("impressao.desenho_editorial");
    await segurar.soltarTodos();

    const puts = tela.puts();
    const ultimo = puts[puts.length - 1];
    expect(ultimo).toMatchObject({ frete_enabled: true, card_fee_credit_pct: 3.5, label_design: "editorial", card_fee_enabled: true, matcon_enabled: true });
    // Nenhum PUT depois de gravada uma chave a desfaz.
    puts.forEach((c, i) => {
      if (i === 0) return;
      Object.keys(puts[i - 1]).forEach((k) => {
        if (["frete_enabled", "card_fee_credit_pct", "label_design"].indexOf(k) >= 0) expect([k, c[k]]).toEqual([k, puts[i - 1][k]]);
      });
    });
    await tela.desmontar();
  });
});
