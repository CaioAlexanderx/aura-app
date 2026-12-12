/**
 * @jest-environment node
 */
// ============================================================
// ap-26 (12/12/2026): regras da atualização automática do app para PC
// (desktop/src/regrasDaAtualizacao.js). Feed configurável, marca de
// venda em andamento que vence sozinha, nunca instalar no meio da venda,
// e a volta para a versão anterior depois de dois inícios sem saúde.
// ============================================================
// eslint-disable-next-line @typescript-eslint/no-var-requires
const R = require("../../desktop/src/regrasDaAtualizacao");

describe("feed", () => {
  test("padrão downloads.getaura.com.br/desktop/", () => {
    expect(R.FEED_PADRAO).toBe("https://downloads.getaura.com.br/desktop/");
    expect(R.resolverFeed(undefined)).toBe(R.FEED_PADRAO);
    expect(R.resolverFeed("   ")).toBe(R.FEED_PADRAO);
  });

  test("troca pelo ambiente, sempre com barra no fim", () => {
    expect(R.resolverFeed("https://cdn.exemplo.com/aura")).toBe("https://cdn.exemplo.com/aura/");
    expect(R.resolverFeed("https://cdn.exemplo.com/aura/")).toBe("https://cdn.exemplo.com/aura/");
    expect(R.resolverFeed("http://localhost:8099/feed")).toBe("http://localhost:8099/feed/");
    expect(R.resolverFeed("http://127.0.0.1:8099/")).toBe("http://127.0.0.1:8099/");
  });

  test("http fora de localhost, outro protocolo, credencial ou query → padrão", () => {
    for (const v of ["http://downloads.getaura.com.br/desktop/", "file:///c/feed", "ftp://x/", "javascript:alert(1)", "lixo",
      "https://u:s@cdn.exemplo.com/", "https://cdn.exemplo.com/?x=1", "https://cdn.exemplo.com/#a"]) {
      expect(R.resolverFeed(v)).toBe(R.FEED_PADRAO);
    }
  });

  test("0 ou desligado desliga", () => {
    expect(R.resolverFeed("0")).toBeNull();
    expect(R.resolverFeed("Desligado")).toBeNull();
  });

  test("feed da versão guardada (a volta)", () => {
    expect(R.feedDaVersao("https://d/desktop/", "0.1.0")).toBe("https://d/desktop/versoes/0.1.0/");
    expect(R.feedDaVersao("https://d/desktop/", "../x")).toBeNull();
    expect(R.feedDaVersao(null, "0.1.0")).toBeNull();
  });
});

describe("versões", () => {
  test("compara x.y.z", () => {
    expect(R.compararVersoes("0.2.0", "0.1.9")).toBe(1);
    expect(R.compararVersoes("0.10.0", "0.9.0")).toBe(1);
    expect(R.compararVersoes("1.0.0", "1.0.0")).toBe(0);
    expect(R.compararVersoes("1.0.0-beta.1", "1.0.0")).toBe(-1);
    expect(R.compararVersoes("1.0.0", "1.0.0-beta.1")).toBe(1);
  });
  test("válida", () => {
    expect(R.versaoValida("0.2.0")).toBe(true);
    expect(R.versaoValida("1.0.0-beta.1")).toBe(true);
    for (const v of ["", "1.0", "v1.0.0", "../1.0.0", null, 1]) expect(R.versaoValida(v)).toBe(false);
  });
});

describe("ocupado (venda em andamento)", () => {
  const T0 = 1_000_000;
  test("vale enquanto não passa do limite de 30 min", () => {
    const m = R.marcarOcupado(true, T0);
    expect(R.LIMITE_OCUPADO_MS).toBe(30 * 60 * 1000);
    expect(R.estaOcupado(m, T0)).toBe(true);
    expect(R.estaOcupado(m, T0 + R.LIMITE_OCUPADO_MS - 1)).toBe(true);
    expect(R.estaOcupado(m, T0 + R.LIMITE_OCUPADO_MS)).toBe(false);
  });
  test("livre, marca ausente ou valor que não é true", () => {
    expect(R.estaOcupado(R.marcarOcupado(false, T0), T0)).toBe(false);
    expect(R.estaOcupado(null, T0)).toBe(false);
    expect(R.estaOcupado(R.marcarOcupado("sim", T0), T0)).toBe(false);
    expect(R.estaOcupado({ ocupado: true, desde: "x" }, T0)).toBe(false);
  });
  test("cada aviso novo renova o prazo", () => {
    const m = R.marcarOcupado(true, T0 + 20 * 60 * 1000);
    expect(R.estaOcupado(m, T0 + 45 * 60 * 1000)).toBe(true);
  });
});

describe("baixar e instalar", () => {
  test("só baixa versão mais nova e não marcada ruim", () => {
    expect(R.podeBaixar("0.2.0", "0.1.0", [])).toBe(true);
    expect(R.podeBaixar("0.1.0", "0.1.0", [])).toBe(false);
    expect(R.podeBaixar("0.0.9", "0.1.0", [])).toBe(false);
    expect(R.podeBaixar("0.2.0", "0.1.0", ["0.2.0"])).toBe(false);
    expect(R.podeBaixar("lixo", "0.1.0", [])).toBe(false);
  });

  test("nunca instala no meio da venda", () => {
    const baixada = { versao: "0.2.0" };
    expect(R.decidirInstalacao({ baixada: null, ocupado: false })).toBe("nada");
    expect(R.decidirInstalacao({ baixada, ocupado: true })).toBe("esperar");
    expect(R.decidirInstalacao({ baixada, ocupado: true, pedido: true })).toBe("esperar");
    expect(R.decidirInstalacao({ baixada, ocupado: true, voltando: true })).toBe("esperar");
  });

  test("livre: avisa; clique ou volta: instala; antes da janela: instala", () => {
    const baixada = { versao: "0.2.0" };
    expect(R.decidirInstalacao({ baixada, ocupado: false })).toBe("avisar");
    expect(R.decidirInstalacao({ baixada, ocupado: false, pedido: true })).toBe("instalar");
    expect(R.decidirInstalacao({ baixada, ocupado: false, voltando: true })).toBe("instalar");
    expect(R.decidirInstalacao({ baixada, ocupado: false, antesDaJanela: true })).toBe("instalar");
  });

  test("aoBaixar guarda baixada e instalando (não na volta)", () => {
    const e = R.aoBaixar(R.estadoVazio(), "0.2.0", "0.1.0");
    expect(e.baixada).toEqual({ versao: "0.2.0" });
    expect(e.instalando).toMatchObject({ de: "0.1.0", para: "0.2.0" });
    const v = R.aoBaixar({ ...R.estadoVazio(), voltando: { de: "0.2.0", para: "0.1.0" } }, "0.1.0", "0.2.0");
    expect(v.instalando).toBeNull();
    expect(v.baixada).toEqual({ versao: "0.1.0" });
  });

  test("pendente no início: baixada mais nova, não ruim, sem volta", () => {
    expect(R.temPendenteNoInicio({ baixada: { versao: "0.2.0" } }, "0.1.0")).toBe(true);
    expect(R.temPendenteNoInicio({ baixada: { versao: "0.2.0" } }, "0.2.0")).toBe(false);
    expect(R.temPendenteNoInicio({ baixada: { versao: "0.2.0" }, ruins: ["0.2.0"] }, "0.1.0")).toBe(false);
    expect(R.temPendenteNoInicio(null, "0.1.0")).toBe(false);
  });

  test("o painel vê pronta, esperando a venda ou voltando", () => {
    expect(R.vistaParaOPainel({ baixada: null })).toEqual({ fase: "nenhuma", versao: null });
    expect(R.vistaParaOPainel({ baixada: { versao: "0.2.0" }, ocupado: false })).toEqual({ fase: "pronta", versao: "0.2.0" });
    expect(R.vistaParaOPainel({ baixada: { versao: "0.2.0" }, ocupado: true }).fase).toBe("esperando-venda");
    expect(R.vistaParaOPainel({ baixada: { versao: "0.1.0" }, voltando: { de: "0.2.0", para: "0.1.0" } }).fase).toBe("voltando");
  });
});

describe("estado guardado", () => {
  test("JSON estragado vira estado vazio", () => {
    expect(R.normalizarEstado(null)).toEqual(R.estadoVazio());
    expect(R.normalizarEstado("x")).toEqual(R.estadoVazio());
    const e = R.normalizarEstado({ baixada: { versao: "../x" }, ruins: ["0.2.0", "lixo", 3], emTeste: { versao: "0.2.0", inicios: "2" } });
    expect(e.baixada).toBeNull();
    expect(e.ruins).toEqual(["0.2.0"]);
    expect(e.emTeste).toEqual({ versao: "0.2.0", anterior: null, inicios: 2 });
  });
});

describe("saúde e volta", () => {
  const baixou = () => R.aoBaixar(R.estadoVazio(), "0.2.0", "0.1.0");

  test("ainda na versão antiga: instalação segue pendente", () => {
    const r = R.aoIniciar(baixou(), "0.1.0");
    expect(r.acao).toBe("nenhuma");
    expect(r.estado.instalando).toMatchObject({ de: "0.1.0", para: "0.2.0" });
    expect(r.estado.baixada).toEqual({ versao: "0.2.0" });
  });

  test("abriu na nova e ficou saudável: aprovada", () => {
    const r = R.aoIniciar(baixou(), "0.2.0");
    expect(r.acao).toBe("vigiar");
    expect(r.estado.emTeste).toEqual({ versao: "0.2.0", anterior: "0.1.0", inicios: 1 });
    expect(r.estado.baixada).toBeNull();
    expect(r.estado.instalando).toBeNull();
    const ok = R.aoFicarSaudavel(r.estado, "0.2.0");
    expect(ok.emTeste).toBeNull();
    expect(R.aoIniciar(ok, "0.2.0").acao).toBe("nenhuma");
  });

  test("1º início sem saúde: prazo vence e não volta ainda", () => {
    const r1 = R.aoIniciar(baixou(), "0.2.0");
    expect(R.aoVencerPrazo(r1.estado, "0.2.0").acao).toBe("nenhuma");
  });

  test("2º início seguido sem saúde: prazo vence → volta e marca ruim", () => {
    const r1 = R.aoIniciar(baixou(), "0.2.0");
    const r2 = R.aoIniciar(r1.estado, "0.2.0");
    expect(r2.acao).toBe("vigiar");
    expect(r2.estado.emTeste.inicios).toBe(2);
    const v = R.aoVencerPrazo(r2.estado, "0.2.0");
    expect(v.acao).toBe("voltar");
    expect(v.estado.ruins).toEqual(["0.2.0"]);
    expect(v.estado.voltando).toEqual({ de: "0.2.0", para: "0.1.0" });
    expect(v.estado.emTeste).toBeNull();
  });

  test("app fechado antes do prazo duas vezes: o 3º início volta", () => {
    const r1 = R.aoIniciar(baixou(), "0.2.0");
    const r2 = R.aoIniciar(r1.estado, "0.2.0");
    const r3 = R.aoIniciar(r2.estado, "0.2.0");
    expect(r3.acao).toBe("voltar");
    expect(r3.estado.voltando).toEqual({ de: "0.2.0", para: "0.1.0" });
  });

  test("volta não aconteceu: tenta de novo no início seguinte", () => {
    const st = { ...R.estadoVazio(), ruins: ["0.2.0"], voltando: { de: "0.2.0", para: "0.1.0" } };
    expect(R.aoIniciar(st, "0.2.0").acao).toBe("voltar");
  });

  test("voltou para a anterior: limpa, não entra em teste e não oferece a ruim", () => {
    const st = R.aoBaixar({ ...R.estadoVazio(), ruins: ["0.2.0"], voltando: { de: "0.2.0", para: "0.1.0" } }, "0.1.0", "0.2.0");
    const r = R.aoIniciar(st, "0.1.0");
    expect(r.acao).toBe("nenhuma");
    expect(r.estado.voltando).toBeNull();
    expect(r.estado.baixada).toBeNull();
    expect(r.estado.emTeste).toBeNull();
    expect(R.podeBaixar("0.2.0", "0.1.0", r.estado.ruins)).toBe(false);
    expect(R.podeBaixar("0.2.1", "0.1.0", r.estado.ruins)).toBe(true);
  });

  test("sem versão anterior conhecida: só marca ruim", () => {
    const st = { ...R.estadoVazio(), emTeste: { versao: "0.2.0", anterior: null, inicios: 2 } };
    const r = R.aoVencerPrazo(st, "0.2.0");
    expect(r.acao).toBe("marcar-ruim");
    expect(r.estado.ruins).toEqual(["0.2.0"]);
    expect(r.estado.voltando).toBeNull();
  });

  test("saúde de outra versão não aprova a em teste", () => {
    const st = { ...R.estadoVazio(), emTeste: { versao: "0.2.0", anterior: "0.1.0", inicios: 1 } };
    expect(R.aoFicarSaudavel(st, "0.1.0").emTeste).not.toBeNull();
  });
});
