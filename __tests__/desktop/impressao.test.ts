/**
 * @jest-environment node
 */
// ============================================================
// ap-24a / ap-25 (12/12/2026): as decisões da impressão direta do app para
// PC (desktop/src/impressao/*, sem electron). O index.js só junta as peças;
// o teste de fumaça (desktop/scripts/fumaca-impressao.js) roda o caminho
// inteiro no Electron.
// ============================================================
import { EventEmitter } from "events";
import net from "net";

/* eslint-disable @typescript-eslint/no-var-requires */
const impressoras = require("../../desktop/src/impressao/impressoras");
const configuracao = require("../../desktop/src/impressao/configuracao");
const pagina = require("../../desktop/src/impressao/pagina");
const pedidos = require("../../desktop/src/impressao/pedidos");
const erros = require("../../desktop/src/impressao/erros");
const { criarFila, comTempo } = require("../../desktop/src/impressao/fila");
const gaveta = require("../../desktop/src/impressao/gaveta");
const { paginaDeTeste } = require("../../desktop/src/impressao/paginaDeTeste");
const { cupom } = require("../../lib/cupom");
const casos = require("../../lib/cupom/fixtures/casos.json");
/* eslint-enable @typescript-eslint/no-var-requires */

const info = (name: string, extra: Record<string, any> = {}) => ({ name, displayName: extra.displayName || name, description: extra.description || "", options: extra.options || {} });

describe("impressoras: palpite térmica / etiqueta", () => {
  test.each([
    ["ELGIN i9(USB)", true, false],
    ["Elgin_i9_80mm", true, false],
    ["Bematech MP-4200 TH", true, false],
    ["EPSON TM-T20X Receipt", true, false],
    ["DARUMA DR800", true, false],
    ["Tanca TP-650", true, false],
    ["SWEDA SI-300S", true, false],
    ["Knup KP-IM607", true, false],
    ["POS-80C", true, false],
    ["POS58 Printer", true, false],
    ["Genérica / Somente Texto", true, false],
    ["Generic / Text Only", true, false],
    ["ZDesigner GC420t (EPL)", false, true],
    ["Zebra ZD220", false, true],
    ["Argox OS-214 plus series PPLA", false, true],
    ["ELGIN L42 PRO", false, true],
    ["TSC TTP-244 Pro", false, true],
    ["Godex G500", false, true],
    ["HP LaserJet MFP M428", false, false],
    ["Brother DCP-L2540DW", false, false],
    ["EPSON L3250 Series", false, false],
  ])("%s → térmica %s, etiqueta %s", (nome, termica, etiqueta) => {
    const c = impressoras.classificar(info(nome));
    expect(c.ehTermica).toBe(termica);
    expect(c.ehEtiqueta).toBe(etiqueta);
  });

  test("driver conta (nome genérico, driver da Elgin)", () => {
    expect(impressoras.classificar(info("Caixa 1", { options: { "printer-make-and-model": "Elgin i9 Full" } })).ehTermica).toBe(true);
  });

  test("PDF/XPS/OneNote/Fax são virtuais e nunca viram térmica", () => {
    for (const n of ["Microsoft Print to PDF", "Microsoft XPS Document Writer", "OneNote (Desktop)", "Fax"]) {
      const c = impressoras.classificar(info(n));
      expect(c).toEqual({ ehTermica: false, ehEtiqueta: false, ehVirtual: true });
    }
  });

  test("virtual só pelo nome: térmica com 'PDF' no driver continua térmica", () => {
    expect(impressoras.classificar(info("Elgin_i9", { options: { "printer-make-and-model": "Generic CUPS-PDF Printer" } })).ehTermica).toBe(true);
  });
});

describe("impressoras: lista normalizada", () => {
  test("formato, padrão primeiro, sem nome repetido, status do CUPS", () => {
    const lista = impressoras.normalizarLista(
      [info("Zebra"), info("HP", { displayName: "HP Escritório", options: { "printer-state": "5" } }), info("Elgin_i9", { options: { "printer-state": "3" } }), info("Elgin_i9"), { name: "" }],
      { padrao: "HP" },
    );
    expect(lista.map((i: any) => i.nome)).toEqual(["HP", "Elgin_i9", "Zebra"]);
    expect(lista[0]).toEqual({ nome: "HP", nomeExibicao: "HP Escritório", padrao: true, status: "offline", ehTermica: false, ehEtiqueta: false, ehVirtual: false });
    expect(lista[1].status).toBe("pronta");
    expect(lista[2].status).toBe("desconhecida");
  });

  test("Windows: WorkOffline / PrinterStatus do Win32_Printer", () => {
    const ex = impressoras.lerListaDoWindows(JSON.stringify([
      { Name: "ELGIN i9(USB)", Default: false, WorkOffline: true, PrinterStatus: 3 },
      { Name: "HP", Default: true, WorkOffline: false, PrinterStatus: 3 },
      { Name: "Argox", Default: false, WorkOffline: false, PrinterStatus: 7 },
    ]));
    expect(ex.padrao).toBe("HP");
    const lista = impressoras.normalizarLista([info("ELGIN i9(USB)"), info("HP"), info("Argox")], ex);
    const st = Object.fromEntries(lista.map((i: any) => [i.nome, i.status]));
    expect(st).toEqual({ "ELGIN i9(USB)": "offline", HP: "pronta", Argox: "offline" });
  });

  test("Windows: uma impressora só vem como objeto; saída ruim não quebra", () => {
    expect(impressoras.lerListaDoWindows('{"Name":"X","Default":true,"WorkOffline":false,"PrinterStatus":3}').padrao).toBe("X");
    expect(impressoras.lerListaDoWindows("")).toEqual({ padrao: null, windows: {} });
    expect(impressoras.lerListaDoWindows("Get-CimInstance : acesso negado")).toEqual({ padrao: null, windows: {} });
  });

  test("lpstat -d em inglês e português", () => {
    expect(impressoras.lerPadraoDoLpstat("system default destination: Elgin_i9\n")).toBe("Elgin_i9");
    expect(impressoras.lerPadraoDoLpstat("destino padrão do sistema: HP_Escritorio")).toBe("HP_Escritorio");
    expect(impressoras.lerPadraoDoLpstat("no system default destination")).toBeNull();
    expect(impressoras.lerPadraoDoLpstat("")).toBeNull();
  });

  test("o script do Windows não tem nada variável", () => {
    expect(impressoras.SCRIPT_DA_LISTA_WINDOWS).toMatch(/Win32_Printer/);
    expect(impressoras.SCRIPT_DA_LISTA_WINDOWS).not.toMatch(/\$env|\$args/);
  });
});

describe("configuração do computador", () => {
  const { configuracaoVazia, mesclar, lerTexto, paraTexto, sugerirPadroes, VERSAO } = configuracao;

  test("vazia: nada escolhido, gaveta desligada, bobina 80", () => {
    const c = configuracaoVazia();
    expect(c.versao).toBe(VERSAO);
    expect(c.impressoras).toEqual({ cupom: null, etiqueta: null, a4: null });
    expect(c.cupom).toEqual({ papel: 80, copias: 1, ajuste: "conteudo" });
    expect(c.gaveta).toEqual({ ligada: false, impressora: null, rede: null, pino: 0, abrirNaVendaEmDinheiro: false });
  });

  test("leitura tolerante: ausente, quebrado, array, campos ruins", () => {
    expect(lerTexto("")).toEqual(configuracaoVazia());
    expect(lerTexto("{quebrado")).toEqual(configuracaoVazia());
    expect(lerTexto("[1,2]")).toEqual(configuracaoVazia());
    const c = lerTexto(JSON.stringify({ versao: 99, detectada: true, impressoras: { cupom: "Elgin", etiqueta: 5, a4: "x\u0000y", outro: "z" }, cupom: { papel: 76, copias: 99, ajuste: "maluco" }, gaveta: { ligada: "sim", pino: 7, rede: { host: "192.168.0.50" } }, lixo: 1 }));
    expect(c.versao).toBe(VERSAO);
    expect(c.detectada).toBe(true);
    expect(c.impressoras).toEqual({ cupom: "Elgin", etiqueta: null, a4: null });
    expect(c.cupom).toEqual({ papel: 80, copias: 1, ajuste: "conteudo" });
    expect(c.gaveta.ligada).toBe(false);
    expect(c.gaveta.pino).toBe(0);
    expect(c.gaveta.rede).toEqual({ host: "192.168.0.50", porta: 9100 });
    expect(c).not.toHaveProperty("lixo");
  });

  test("ida e volta pelo arquivo", () => {
    const c = mesclar(configuracaoVazia(), { detectada: true, impressoras: { cupom: "ELGIN i9(USB)", a4: "HP" }, cupom: { papel: 58, copias: 2, ajuste: "impressora" }, gaveta: { ligada: true, pino: 1, abrirNaVendaEmDinheiro: true } });
    expect(lerTexto(paraTexto(c))).toEqual(c);
  });

  test("mesclar: null limpa, inválido mantém, o resto fica", () => {
    const base = mesclar(configuracaoVazia(), { impressoras: { cupom: "Elgin", etiqueta: "Zebra" }, gaveta: { ligada: true, impressora: "Elgin", rede: { host: "10.0.0.9", porta: 9100 } } });
    const c = mesclar(base, { impressoras: { cupom: null, etiqueta: "" }, gaveta: { rede: null } });
    expect(c.impressoras.cupom).toBeNull();
    expect(c.impressoras.etiqueta).toBe("Zebra");
    expect(c.gaveta.rede).toBeNull();
    expect(c.gaveta.ligada).toBe(true);
    expect(c.gaveta.impressora).toBe("Elgin");
  });

  test("rede: host e porta validados", () => {
    expect(configuracao.redeValida({ host: "192.168.1.20", porta: "9100" })).toEqual({ host: "192.168.1.20", porta: 9100 });
    expect(configuracao.redeValida({ host: "impressora-caixa.local" })).toEqual({ host: "impressora-caixa.local", porta: 9100 });
    expect(configuracao.redeValida({ host: "999.1.1.1" })).toBeNull();
    expect(configuracao.redeValida({ host: "a b" })).toBeNull();
    expect(configuracao.redeValida({ host: "10.0.0.1", porta: 70000 })).toBeNull();
    expect(configuracao.redeValida({ host: "10.0.0.1;rm -rf" })).toBeNull();
  });

  const lista = [
    { nome: "HP", padrao: true, ehTermica: false, ehEtiqueta: false, ehVirtual: false },
    { nome: "ELGIN i9(USB)", padrao: false, ehTermica: true, ehEtiqueta: false, ehVirtual: false },
    { nome: "Argox OS-214", padrao: false, ehTermica: false, ehEtiqueta: true, ehVirtual: false },
  ];

  test("primeira vez: térmica → cupom, etiqueta → etiqueta, padrão → A4", () => {
    const c = sugerirPadroes(configuracaoVazia(), lista);
    expect(c.impressoras).toEqual({ cupom: "ELGIN i9(USB)", etiqueta: "Argox OS-214", a4: "HP" });
    expect(c.detectada).toBe(true);
    expect(c.gaveta.ligada).toBe(false); // gaveta nunca liga sozinha
  });

  test("padrão que é térmica não vira A4; PDF padrão também não", () => {
    const c = sugerirPadroes(configuracaoVazia(), [{ nome: "POS-58", padrao: true, ehTermica: true, ehEtiqueta: false, ehVirtual: false }, { nome: "Microsoft Print to PDF", padrao: false, ehTermica: false, ehEtiqueta: false, ehVirtual: true }]);
    expect(c.impressoras).toEqual({ cupom: "POS-58", etiqueta: null, a4: null });
    expect(c.cupom.papel).toBe(58);
    const d = sugerirPadroes(configuracaoVazia(), [{ nome: "Microsoft Print to PDF", padrao: true, ehTermica: false, ehEtiqueta: false, ehVirtual: true }]);
    expect(d.impressoras.a4).toBeNull();
  });

  test("roda uma vez só e não desfaz a escolha do lojista", () => {
    const escolhida = mesclar(configuracaoVazia(), { detectada: true, impressoras: { cupom: null } });
    expect(sugerirPadroes(escolhida, lista).impressoras.cupom).toBeNull();
    const meio = mesclar(configuracaoVazia(), { impressoras: { cupom: "Outra" } });
    expect(sugerirPadroes(meio, lista).impressoras.cupom).toBe("Outra");
  });

  test("lista vazia (spooler subindo): tenta de novo depois", () => {
    expect(sugerirPadroes(configuracaoVazia(), []).detectada).toBe(false);
  });
});

describe("página: tamanho e margens", () => {
  const cfg = (cupom: any = {}) => configuracao.mesclar(configuracao.configuracaoVazia(), { cupom });

  test("cupom 80: largura 80 mm, altura do conteúdo com folga, margens do documento", () => {
    const o = pagina.opcoesDeImpressao({ tipo: "cupom", impressora: "Elgin", config: cfg(), alturaPx: (100 * 96) / 25.4 });
    expect(o.silent).toBe(true);
    expect(o.deviceName).toBe("Elgin");
    expect(o.printBackground).toBe(true);
    expect(o.margins).toEqual({ marginType: "default" });
    expect(o.pageSize.width).toBe(80000);
    // 100 mm * 1,08 + 15 = 123 mm
    expect(o.pageSize.height).toBe(123000);
    expect(o).not.toHaveProperty("usePrinterDefaultPageSize");
  });

  test("cupom 58 e altura mínima", () => {
    const o = pagina.opcoesDeImpressao({ tipo: "cupom", impressora: "P", config: cfg({ papel: 58 }), alturaPx: 10 });
    expect(o.pageSize).toEqual({ width: 58000, height: 40000 });
  });

  test("altura com teto (5 m) e entrada ruim", () => {
    expect(pagina.alturaDaBobinaEmMicrons(1e9)).toBe(5000000);
    expect(pagina.alturaDaBobinaEmMicrons(NaN)).toBe(40000);
    expect(pagina.alturaDaBobinaEmMicrons(-5)).toBe(40000);
  });

  test("ajuste 'impressora': tamanho do driver, sem pageSize (o Electron não aceita os dois)", () => {
    const o = pagina.opcoesDeImpressao({ tipo: "cupom", impressora: "P", config: cfg({ ajuste: "impressora" }), alturaPx: 500 });
    expect(o.usePrinterDefaultPageSize).toBe(true);
    expect(o).not.toHaveProperty("pageSize");
  });

  test("etiqueta: tamanho do driver, sem margem; A4: A4 colorido", () => {
    const e = pagina.opcoesDeImpressao({ tipo: "etiqueta", impressora: "Zebra", config: cfg() });
    expect(e.usePrinterDefaultPageSize).toBe(true);
    expect(e.margins).toEqual({ marginType: "none" });
    expect(e).not.toHaveProperty("pageSize");
    const a = pagina.opcoesDeImpressao({ tipo: "a4", impressora: "HP", config: cfg() });
    expect(a.pageSize).toBe("A4");
    expect(a.color).toBe(true);
  });

  test("cópias: da chamada, de 1 a 5", () => {
    expect(pagina.opcoesDeImpressao({ tipo: "a4", impressora: "HP", config: cfg(), copias: 3 }).copies).toBe(3);
    expect(pagina.opcoesDeImpressao({ tipo: "a4", impressora: "HP", config: cfg(), copias: 40 }).copies).toBe(5);
    expect(pagina.opcoesDeImpressao({ tipo: "a4", impressora: "HP", config: cfg(), copias: 0 }).copies).toBe(1);
  });

  test("PDF com as mesmas medidas, em polegadas (80 mm = 226,77 pt)", () => {
    const o = pagina.opcoesDeImpressao({ tipo: "cupom", impressora: "P", config: cfg(), alturaPx: 400 });
    const pdf = pagina.opcoesDoPdf(o);
    expect(pdf.pageSize.width * 72).toBeCloseTo(226.77, 1);
    expect(pdf.preferCSSPageSize).toBe(false);
  });

  test("janela invisível na largura do papel", () => {
    expect(pagina.larguraDaJanela("cupom", 80)).toBe(302);
    expect(pagina.larguraDaJanela("cupom", 58)).toBe(219);
    expect(pagina.larguraDaJanela("a4", 80)).toBe(794);
  });
});

describe("página: window.print desligado antes de qualquer script", () => {
  test("cupom com autoPrintScript: o desligador vem antes do script e depois do doctype", () => {
    const c = casos["dinheiro-com-troco"];
    const html = cupom.receiptHTML({ ...c, options: { autoprint: true } });
    expect(html).toMatch(/window\.print\(\)/);
    const p = pagina.prepararHtml(html);
    expect(p.startsWith("<!DOCTYPE html>")).toBe(true); // sem modo quirks
    const desliga = p.indexOf("data-aura-impressao-direta");
    expect(desliga).toBeGreaterThan(p.indexOf("<head>"));
    expect(desliga).toBeLessThan(p.indexOf("<style>"));
    expect(desliga).toBeLessThan(p.lastIndexOf("window.print()"));
  });

  test("sem head, sem html, sem nada", () => {
    expect(pagina.prepararHtml("<html><body>x</body></html>")).toMatch(/^<html><script data-aura-impressao-direta>/);
    expect(pagina.prepararHtml("<!doctype html><p>x</p>")).toMatch(/^<!doctype html><script data-aura-impressao-direta>/);
    expect(pagina.prepararHtml("<p>x</p>")).toMatch(/^<script data-aura-impressao-direta>.*<p>x<\/p>$/);
    expect(pagina.prepararHtml(null)).toBe(pagina.SEM_DIALOGO);
  });

  test("<head> com atributos; <header> não engana", () => {
    expect(pagina.prepararHtml('<html><head lang="pt"><title>a</title>')).toMatch(/<head lang="pt"><script data-aura/);
    const p = pagina.prepararHtml("<html><body><header>x</header></body></html>");
    expect(p.indexOf("data-aura-impressao-direta")).toBeLessThan(p.indexOf("<header>"));
    expect(p).toMatch(/^<html><script/);
  });

  test("papel de URL ganha <base> escapado", () => {
    const p = pagina.prepararHtml("<html><head></head></html>", 'https://api.getaura.com.br/x?a=1&b="2"');
    expect(p).toContain('<base href="https://api.getaura.com.br/x?a=1&amp;b=&quot;2&quot;">');
  });

  test("o desligador funciona (window.print vira não-faz-nada)", () => {
    const w: any = { print: () => { throw new Error("abriu o diálogo"); } };
    const corpo = pagina.SEM_DIALOGO.replace(/^<script[^>]*>/, "").replace(/<\/script>$/, "");
    // eslint-disable-next-line no-new-func
    new Function("window", corpo)(w);
    expect(() => w.print()).not.toThrow();
  });

  test("script de espera tem teto e mede só o body", () => {
    const s = pagina.scriptDeEspera(1234);
    expect(s).toContain("1234");
    expect(s).toContain("document.fonts.ready");
    expect(s).not.toContain("documentElement");
    expect(s).not.toContain("requestAnimationFrame");
  });
});

describe("pedidos (IPC): o que o painel pode pedir", () => {
  const origens = pedidos.origensDaApi(undefined);

  test("cupom por html", () => {
    expect(pedidos.validarPedido({ tipo: "cupom", html: "<p>x</p>" }, origens)).toEqual({ ok: true, pedido: { tipo: "cupom", html: "<p>x</p>" } });
  });

  test("tipo fora da lista, html e url juntos, nenhum dos dois", () => {
    expect(pedidos.validarPedido({ tipo: "fax", html: "x" }, origens).ok).toBe(false);
    expect(pedidos.validarPedido({ tipo: "cupom", html: "x", url: "https://api.getaura.com.br/a" }, origens).ok).toBe(false);
    expect(pedidos.validarPedido({ tipo: "cupom" }, origens).ok).toBe(false);
    expect(pedidos.validarPedido(null, origens).ok).toBe(false);
    expect(pedidos.validarPedido([], origens).ok).toBe(false);
  });

  test("html até 2 MB", () => {
    expect(pedidos.validarPedido({ tipo: "a4", html: "x".repeat(pedidos.MAX_HTML) }, origens).ok).toBe(true);
    expect(pedidos.validarPedido({ tipo: "a4", html: "x".repeat(pedidos.MAX_HTML + 1) }, origens).ok).toBe(false);
  });

  test.each([
    ["https://aura-backend-production-f805.up.railway.app/api/v1/companies/1/food/orders/2/comanda?token=abc", true],
    ["https://api.getaura.com.br/api/v1/x", true],
    ["app://aura/recibo.html", true],
    ["app://outro/x", false],
    ["file:///C:/Windows/win.ini", false],
    ["http://aura-backend-production-f805.up.railway.app/x", false],
    ["https://evil.example.com/x", false],
    ["https://api.getaura.com.br.evil.com/x", false],
    ["https://user:senha@api.getaura.com.br/x", false],
    ["javascript:alert(1)", false],
    ["data:text/html,<p>x</p>", false],
    ["blob:app://aura/123", false],
  ])("url %s → %s", (url, ok) => {
    expect(pedidos.validarPedido({ tipo: "cupom", url }, origens).ok).toBe(ok);
  });

  test("AURA_API_URL do ambiente entra (https, ou http só em localhost)", () => {
    expect(pedidos.origensDaApi("https://staging.example.com/api/v1")).toContain("https://staging.example.com");
    expect(pedidos.origensDaApi("http://localhost:3000/api")).toContain("http://localhost:3000");
    expect(pedidos.origensDaApi("http://10.0.0.5:3000")).toEqual(pedidos.ORIGENS_DA_API);
    expect(pedidos.origensDaApi("lixo")).toEqual(pedidos.ORIGENS_DA_API);
  });

  test("cópias 1 a 5", () => {
    expect(pedidos.validarPedido({ tipo: "cupom", html: "x", copias: 2 }, origens).pedido.copias).toBe(2);
    expect(pedidos.validarPedido({ tipo: "cupom", html: "x", copias: 6 }, origens).ok).toBe(false);
    expect(pedidos.validarPedido({ tipo: "cupom", html: "x", copias: 1.5 }, origens).ok).toBe(false);
  });

  test("salvar configuração: só objeto", () => {
    expect(pedidos.validarConfiguracao("x", null)).toBeNull();
    expect(pedidos.validarConfiguracao({ cupom: { papel: 58 } }, null).cupom.papel).toBe(58);
  });
});

describe("erros", () => {
  test("códigos com mensagem pronta", () => {
    for (const c of ["SEM_IMPRESSORA", "IMPRESSORA_NAO_ENCONTRADA", "IMPRESSORA_OFFLINE", "FALHOU", "TEMPO_ESGOTADO"]) {
      const e = erros.erro(c);
      expect(e).toMatchObject({ ok: false, codigo: c });
      expect(e.mensagem.length).toBeGreaterThan(10);
    }
    expect(erros.erro("INVENTADO").codigo).toBe("FALHOU");
  });

  test("failureReason do Electron", () => {
    expect(erros.erroDoPrint("Invalid deviceName provided").codigo).toBe("IMPRESSORA_NAO_ENCONTRADA");
    expect(erros.erroDoPrint("Printer is offline").codigo).toBe("IMPRESSORA_OFFLINE");
    expect(erros.erroDoPrint("Print job canceled")).toMatchObject({ codigo: "FALHOU", detalhe: "Print job canceled" });
    expect(erros.erroDoPrint("").codigo).toBe("FALHOU");
  });
});

describe("fila: um papel de cada vez", () => {
  test("não intercala e erro não trava", async () => {
    const fila = criarFila();
    const ordem: string[] = [];
    const trabalho = (n: string, ms: number, falhar = false) => () => new Promise((ok, nok) => {
      ordem.push("início " + n);
      setTimeout(() => { ordem.push("fim " + n); falhar ? nok(new Error(n)) : ok(n); }, ms);
    });
    const a = fila.adicionar(trabalho("A", 30));
    const b = fila.adicionar(trabalho("B", 5, true));
    const c = fila.adicionar(trabalho("C", 1));
    await expect(a).resolves.toBe("A");
    await expect(b).rejects.toThrow("B");
    await expect(c).resolves.toBe("C");
    expect(ordem).toEqual(["início A", "fim A", "início B", "fim B", "início C", "fim C"]);
  });

  test("comTempo", async () => {
    await expect(comTempo(new Promise(() => {}), 10)).rejects.toEqual({ tempoEsgotado: true });
    await expect(comTempo(Promise.resolve(1), 10)).resolves.toBe(1);
  });
});

describe("gaveta (ap-25)", () => {
  test("pulso ESC p: 1B 70 00 19 FA (pino 2) e 1B 70 01 19 FA (pino 5)", () => {
    expect([...gaveta.pulsoDaGaveta(0)]).toEqual([0x1b, 0x70, 0x00, 0x19, 0xfa]);
    expect([...gaveta.pulsoDaGaveta(1)]).toEqual([0x1b, 0x70, 0x01, 0x19, 0xfa]);
    expect([...gaveta.pulsoDaGaveta(7, 999, -1)]).toEqual([0x1b, 0x70, 0x00, 0x19, 0xfa]);
  });

  test("Windows: script fixo por -EncodedCommand; nome e bytes só por variável de ambiente", () => {
    const nome = "Elgin\"; Remove-Item C:\\ -Recurse; $(calc) `whoami`";
    const cmd = gaveta.comandoRaw("win32", nome, gaveta.pulsoDaGaveta(0));
    expect(cmd.arquivo).toBe("powershell.exe");
    expect(cmd.args.slice(0, 5)).toEqual(["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-EncodedCommand"]);
    const script = Buffer.from(cmd.args[5], "base64").toString("utf16le");
    expect(script).toBe(gaveta.SCRIPT_RAW_WINDOWS);
    expect(script).not.toContain("Elgin");
    expect(cmd.args.join(" ")).not.toContain("Elgin");
    expect(cmd.env.AURA_RAW_IMPRESSORA).toBe(nome);
    expect(Buffer.from(cmd.env.AURA_RAW_DADOS, "base64")).toEqual(Buffer.from([0x1b, 0x70, 0, 0x19, 0xfa]));
  });

  test("o script do Windows usa a winspool em modo RAW", () => {
    const s = gaveta.SCRIPT_RAW_WINDOWS;
    for (const f of ["OpenPrinterW", "StartDocPrinterW", "StartPagePrinter", "WritePrinter", "EndPagePrinter", "EndDocPrinter", "ClosePrinter"]) expect(s).toContain(f);
    expect(s).toContain('di.pDataType = "RAW"');
    expect(s).toContain("$env:AURA_RAW_IMPRESSORA");
    expect(s).toContain("[Convert]::FromBase64String($env:AURA_RAW_DADOS)");
    // here-string do PowerShell: abre no fim da linha e fecha no começo da linha.
    expect(s).toMatch(/@"\r\nusing System;/);
    expect(s).toMatch(/\r\n"@\r\n/);
  });

  test("Mac/Linux: lp -d <nome> -o raw, bytes pela entrada; nome com '-' recusado", () => {
    const cmd = gaveta.comandoRaw("linux", "Elgin_i9", gaveta.pulsoDaGaveta(1));
    expect(cmd).toEqual({ arquivo: "lp", args: ["-d", "Elgin_i9", "-o", "raw", "-s"], entrada: Buffer.from([0x1b, 0x70, 1, 0x19, 0xfa]) });
    expect(gaveta.comandoRaw("darwin", "-h", Buffer.from([1]))).toBeNull();
    expect(gaveta.comandoRaw("linux", "", Buffer.from([1]))).toBeNull();
    expect(gaveta.comandoRaw("linux", "x\ny", Buffer.from([1]))).toBeNull();
  });

  test("saída do comando → código", () => {
    expect(gaveta.resultadoDoComando(0, "", false)).toEqual({ ok: true });
    expect(gaveta.resultadoDoComando(3, "ERRO_WIN32 1801", false).codigo).toBe("IMPRESSORA_NAO_ENCONTRADA");
    expect(gaveta.resultadoDoComando(1, "lp: The printer or class does not exist.", false).codigo).toBe("IMPRESSORA_NAO_ENCONTRADA");
    expect(gaveta.resultadoDoComando(3, "ERRO_WIN32 5", false).codigo).toBe("FALHOU");
    expect(gaveta.resultadoDoComando(null, "", true).codigo).toBe("TEMPO_ESGOTADO");
  });

  function spawnFalso(codigo: number, stderr = "") {
    const chamadas: any[] = [];
    const spawn = (arquivo: string, args: string[], opcoes: any) => {
      const filho: any = new EventEmitter();
      filho.stderr = new EventEmitter();
      const recebido: Buffer[] = [];
      filho.stdin = { end: (b?: Buffer) => { if (b) recebido.push(b); setTimeout(() => { if (stderr) filho.stderr.emit("data", stderr); filho.emit("close", codigo); }, 1); } };
      filho.kill = jest.fn();
      chamadas.push({ arquivo, args, opcoes, recebido });
      return filho;
    };
    return { spawn, chamadas };
  }

  test("abrirGaveta: desligada não manda nada", async () => {
    const f = spawnFalso(0);
    const r = await gaveta.abrirGaveta(configuracao.configuracaoVazia(), { spawn: f.spawn, plataforma: "linux" });
    expect(r.codigo).toBe("GAVETA_DESLIGADA");
    expect(f.chamadas).toHaveLength(0);
  });

  test("abrirGaveta: sem impressora da gaveta, usa a do cupom", async () => {
    const f = spawnFalso(0);
    const cfg = configuracao.mesclar(configuracao.configuracaoVazia(), { impressoras: { cupom: "Elgin_i9" }, gaveta: { ligada: true, pino: 1 } });
    expect(await gaveta.abrirGaveta(cfg, { spawn: f.spawn, plataforma: "linux", env: { PATH: "/usr/bin" } })).toEqual({ ok: true });
    expect(f.chamadas[0].args).toEqual(["-d", "Elgin_i9", "-o", "raw", "-s"]);
    expect([...f.chamadas[0].recebido[0]]).toEqual([0x1b, 0x70, 1, 0x19, 0xfa]);
    expect(f.chamadas[0].opcoes.shell).toBe(false);
  });

  test("abrirGaveta: Windows junta o ambiente do sistema com o nosso", async () => {
    const f = spawnFalso(3, "ERRO_WIN32 1801");
    const cfg = configuracao.mesclar(configuracao.configuracaoVazia(), { gaveta: { ligada: true, impressora: "ELGIN i9(USB)" } });
    const r = await gaveta.abrirGaveta(cfg, { spawn: f.spawn, plataforma: "win32", env: { SystemRoot: "C:\\Windows" } });
    expect(r.codigo).toBe("IMPRESSORA_NAO_ENCONTRADA");
    expect(f.chamadas[0].opcoes.env).toMatchObject({ SystemRoot: "C:\\Windows", AURA_RAW_IMPRESSORA: "ELGIN i9(USB)" });
    expect(f.chamadas[0].opcoes.windowsHide).toBe(true);
  });

  test("abrirGaveta: sem nenhuma impressora → SEM_IMPRESSORA", async () => {
    const cfg = configuracao.mesclar(configuracao.configuracaoVazia(), { gaveta: { ligada: true } });
    expect((await gaveta.abrirGaveta(cfg, { spawn: jest.fn(), plataforma: "linux" })).codigo).toBe("SEM_IMPRESSORA");
  });

  test("comando pendurado: mata e devolve TEMPO_ESGOTADO", async () => {
    const filho: any = new EventEmitter();
    filho.stdin = { end: () => {} };
    filho.kill = jest.fn();
    const r = await gaveta.rodar({ arquivo: "lp", args: [] }, { spawn: () => filho, tetoMs: 20 });
    expect(r.codigo).toBe("TEMPO_ESGOTADO");
    expect(filho.kill).toHaveBeenCalled();
  });

  test("rede (IP:9100): os 5 bytes chegam no servidor", async () => {
    const recebidos: Buffer[] = [];
    const servidor = net.createServer((s) => { s.on("data", (d) => recebidos.push(Buffer.from(d))); });
    await new Promise<void>((ok) => servidor.listen(0, "127.0.0.1", () => ok()));
    const porta = (servidor.address() as net.AddressInfo).port;
    const cfg = configuracao.mesclar(configuracao.configuracaoVazia(), { gaveta: { ligada: true, rede: { host: "127.0.0.1", porta } } });
    const r = await gaveta.abrirGaveta(cfg, { net, plataforma: "win32" });
    await new Promise((ok) => setTimeout(ok, 50));
    await new Promise((ok) => servidor.close(ok));
    expect(r).toEqual({ ok: true });
    expect([...Buffer.concat(recebidos)]).toEqual([0x1b, 0x70, 0, 0x19, 0xfa]);
  });

  test("rede: porta fechada → IMPRESSORA_OFFLINE", async () => {
    const servidor = net.createServer();
    await new Promise<void>((ok) => servidor.listen(0, "127.0.0.1", () => ok()));
    const porta = (servidor.address() as net.AddressInfo).port;
    await new Promise((ok) => servidor.close(ok));
    const r = await gaveta.enviarPelaRede({ host: "127.0.0.1", porta }, Buffer.from([1]), { net });
    expect(r.codigo).toBe("IMPRESSORA_OFFLINE");
  });
});

describe("página de teste", () => {
  test.each([["cupom", 80, 72], ["cupom", 58, 48]])("%s %s mm: régua da área útil, acentos, data, QR", (tipo, papel, util) => {
    const html = paginaDeTeste({ tipo, papel, nomeDaLoja: "Loja <Exemplo>", impressora: "Elgin", agora: new Date(2026, 11, 12, 9, 5, 7), versao: "0.1.0" });
    expect(html.startsWith("<!DOCTYPE html>")).toBe(true);
    expect(html).toContain('width="' + util + 'mm"');
    expect(html).toContain("ÁÉÍÓÚ ç ã õ");
    expect(html).toContain("12/12/2026 09:05:07");
    expect(html).toContain("Loja &lt;Exemplo&gt;");
    expect(html).not.toContain("<Exemplo>");
    expect(html).toContain("bobina " + papel + " mm");
    expect(html).toMatch(/<svg[^>]*><rect/);
    expect(html).not.toMatch(/<script/i);
  });

  test("etiqueta e A4 também", () => {
    expect(paginaDeTeste({ tipo: "etiqueta" })).toContain("Teste da etiqueta");
    expect(paginaDeTeste({ tipo: "a4" })).toContain("size: A4");
  });
});
