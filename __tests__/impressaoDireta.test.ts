// ============================================================
// ap-24a / ap-25 (12/12/2026): o painel e a impressão direta do app para PC.
//
// 1. No NAVEGADOR nada muda: printWindow abre a janela no clique (antes de
//    qualquer await), o quadro oculto e o iframe da comanda continuam, e a
//    ponte nunca é chamada.
// 2. No app para PC (window.auraDesktop.impressao): o papel vai direto;
//    SEM_IMPRESSORA volta para o caminho do navegador; outro erro = toast,
//    sem janela.
// 3. Gaveta (ap-25): só com dinheiro, só com a opção ligada no computador,
//    uma vez por venda.
// ============================================================
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn(), warning: jest.fn() } }));
jest.mock("@/services/instalarApp", () => ({ ehIphoneInstalado: () => false }));
jest.mock("@/components/ImpressaoNoIphone", () => ({ avisarImpressaoNoIphone: jest.fn() }));

import { toast } from "@/components/Toast";
import { openPrintWindow } from "@/services/printWindow";
import { imprimirNoQuadro } from "@/services/impressaoNoQuadro";
import { printThermalUrl } from "@/utils/printThermal";
import {
  podeImprimirDireto, tentarImprimirDireto, imprimirDireto, abrirGaveta, abrirGavetaDaVenda,
  abrirGavetaUmaVezPorVenda, vendaTeveDinheiro, __zerarGavetaParaTestes,
} from "@/lib/impressaoDesktop";

const HTML = "<!DOCTYPE html><html><head></head><body>cupom</body></html>";

function ponte(resposta: any = { ok: true }, config: any = null) {
  return {
    listar: jest.fn(),
    configuracao: jest.fn(() => Promise.resolve(config || { ok: true, configuracao: { gaveta: { ligada: false, abrirNaVendaEmDinheiro: false } } })),
    salvarConfiguracao: jest.fn(),
    imprimir: jest.fn(() => (resposta instanceof Error ? Promise.reject(resposta) : Promise.resolve(resposta))),
    imprimirTeste: jest.fn(),
    abrirGaveta: jest.fn(() => Promise.resolve({ ok: true })),
  };
}

function virarDesktop(p: any) {
  (window as any).auraDesktop = { ehDesktop: true, versao: "0.1.0", plataforma: "win32", impressao: p };
}

const espera = () => new Promise((ok) => setTimeout(ok, 0));

beforeAll(() => {
  let n = 0;
  (URL as any).createObjectURL = jest.fn(() => "blob:cupom-" + ++n);
  (URL as any).revokeObjectURL = jest.fn();
});

beforeEach(() => {
  delete (window as any).auraDesktop;
  jest.clearAllMocks();
  document.body.innerHTML = "";
  __zerarGavetaParaTestes();
});

afterAll(() => { delete (window as any).auraDesktop; });

const SEM = { ok: false, codigo: "SEM_IMPRESSORA", mensagem: "Nenhuma impressora escolhida." };
const OFF = { ok: false, codigo: "IMPRESSORA_OFFLINE", mensagem: "A impressora está desligada ou desconectada." };

describe("lib/impressaoDesktop", () => {
  test("navegador: não pode imprimir direto", () => {
    expect(podeImprimirDireto()).toBe(false);
  });

  test("casca velha (ap-23, sem impressao): não pode", () => {
    (window as any).auraDesktop = { ehDesktop: true, versao: "0.1.0", plataforma: "win32" };
    expect(podeImprimirDireto()).toBe(false);
  });

  test("app para PC com a ponte: pode", () => {
    virarDesktop(ponte());
    expect(podeImprimirDireto()).toBe(true);
  });

  test("tentar no navegador → navegador, sem chamar nada", async () => {
    expect(await tentarImprimirDireto({ tipo: "cupom", html: HTML })).toBe("navegador");
  });

  test("impresso / SEM_IMPRESSORA (volta, sem aviso) / offline (aviso, sem volta)", async () => {
    const p = ponte();
    virarDesktop(p);
    expect(await tentarImprimirDireto({ tipo: "cupom", html: HTML })).toBe("impresso");
    expect(p.imprimir).toHaveBeenCalledWith({ tipo: "cupom", html: HTML });

    p.imprimir.mockResolvedValueOnce(SEM as any);
    expect(await tentarImprimirDireto({ tipo: "cupom", html: HTML })).toBe("navegador");
    expect(toast.error).not.toHaveBeenCalled();

    p.imprimir.mockResolvedValueOnce(OFF as any);
    expect(await tentarImprimirDireto({ tipo: "cupom", html: HTML })).toBe("erro");
    expect(toast.error).toHaveBeenCalledWith(OFF.mensagem);
  });

  test("ponte que lança ou responde lixo vira FALHOU (nunca lança)", async () => {
    virarDesktop(ponte(new Error("ipc caiu")));
    expect(await imprimirDireto({ tipo: "cupom", html: HTML })).toMatchObject({ ok: false, codigo: "FALHOU" });
    virarDesktop(ponte("lixo"));
    expect(await imprimirDireto({ tipo: "cupom", html: HTML })).toMatchObject({ ok: false, codigo: "FALHOU" });
  });
});

describe("printWindow (botão Imprimir cupom)", () => {
  function janelaFalsa() {
    const doc = { open: jest.fn(), write: jest.fn(), close: jest.fn() };
    return { document: doc, location: { href: "" }, close: jest.fn() } as any;
  }

  test("NAVEGADOR, mesmo com tipoNoDesktop: janela abre no clique, antes do fetch, e navega para a blob", async () => {
    const win = janelaFalsa();
    const abrir = jest.spyOn(window, "open").mockReturnValue(win);
    let resolver: (v: any) => void = () => {};
    const fetchContent = jest.fn(() => new Promise<any>((ok) => { resolver = ok; }));
    const p = openPrintWindow(fetchContent, undefined, { tipoNoDesktop: "cupom" });
    expect(abrir).toHaveBeenCalledTimes(1); // síncrono, dentro do clique
    expect(abrir).toHaveBeenCalledWith("", "_blank", "width=420,height=700,scrollbars=yes");
    resolver({ ok: true, html: HTML });
    expect(await p).toBe("ok");
    expect(win.location.href).toMatch(/^blob:cupom-/);
    abrir.mockRestore();
  });

  test("NAVEGADOR: erro do servidor aparece dentro da janela, como sempre", async () => {
    const win = janelaFalsa();
    const abrir = jest.spyOn(window, "open").mockReturnValue(win);
    expect(await openPrintWindow(async () => ({ ok: false, error: "DANFE <só> autorizada" }))).toBe("error");
    expect(win.document.write.mock.calls[1][0]).toContain("DANFE &lt;só> autorizada");
    expect(toast.error).not.toHaveBeenCalled();
    abrir.mockRestore();
  });

  test("PC: direto na impressora, sem janela", async () => {
    const p = ponte();
    virarDesktop(p);
    const abrir = jest.spyOn(window, "open");
    expect(await openPrintWindow(async () => ({ ok: true, html: HTML }), undefined, { tipoNoDesktop: "cupom" })).toBe("ok");
    expect(abrir).not.toHaveBeenCalled();
    expect(p.imprimir).toHaveBeenCalledWith({ tipo: "cupom", html: HTML });
    abrir.mockRestore();
  });

  test("PC sem impressora escolhida: a janela de sempre, depois do fetch", async () => {
    virarDesktop(ponte(SEM));
    const win = janelaFalsa();
    const abrir = jest.spyOn(window, "open").mockReturnValue(win);
    expect(await openPrintWindow(async () => ({ ok: true, html: HTML }), "width=900", { tipoNoDesktop: "cupom" })).toBe("ok");
    expect(abrir).toHaveBeenCalledWith("", "_blank", "width=900");
    expect(win.location.href).toMatch(/^blob:cupom-/);
    abrir.mockRestore();
  });

  test("PC com a impressora desligada: aviso, sem janela", async () => {
    virarDesktop(ponte(OFF));
    const abrir = jest.spyOn(window, "open");
    expect(await openPrintWindow(async () => ({ ok: true, html: HTML }), undefined, { tipoNoDesktop: "cupom" })).toBe("error");
    expect(abrir).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith(OFF.mensagem);
    abrir.mockRestore();
  });

  test("PC: erro do servidor vira toast (não há janela para mostrar)", async () => {
    const p = ponte();
    virarDesktop(p);
    expect(await openPrintWindow(async () => ({ ok: false, error: "Erro ao gerar cupom" }), undefined, { tipoNoDesktop: "cupom" })).toBe("error");
    expect(p.imprimir).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith("Erro ao gerar cupom");
  });

  test("PC, papel sem tipoNoDesktop (A4, DANFE, etiqueta): janela de sempre, no clique", async () => {
    const p = ponte();
    virarDesktop(p);
    const win = janelaFalsa();
    const abrir = jest.spyOn(window, "open").mockReturnValue(win);
    const p2 = openPrintWindow(async () => ({ ok: true, html: HTML }));
    expect(abrir).toHaveBeenCalledTimes(1);
    expect(await p2).toBe("ok");
    expect(p.imprimir).not.toHaveBeenCalled();
    abrir.mockRestore();
  });
});

describe("impressaoNoQuadro (cupom automático da venda)", () => {
  const quadros = () => document.querySelectorAll('[data-testid="quadro-do-cupom"]').length;

  test("NAVEGADOR: o quadro de sempre", () => {
    expect(imprimirNoQuadro(HTML)).toBe("ok");
    expect(quadros()).toBe(1);
  });

  test("PC: direto, sem quadro", async () => {
    const p = ponte();
    virarDesktop(p);
    expect(imprimirNoQuadro(HTML)).toBe("ok");
    await espera();
    expect(quadros()).toBe(0);
    expect(p.imprimir).toHaveBeenCalledWith({ tipo: "cupom", html: HTML });
  });

  test("PC sem impressora escolhida: cai no quadro", async () => {
    virarDesktop(ponte(SEM));
    expect(imprimirNoQuadro(HTML)).toBe("ok");
    await espera(); await espera();
    expect(quadros()).toBe(1);
  });

  test("PC com falha: aviso, sem quadro", async () => {
    virarDesktop(ponte(OFF));
    imprimirNoQuadro(HTML);
    await espera(); await espera();
    expect(quadros()).toBe(0);
    expect(toast.error).toHaveBeenCalledWith(OFF.mensagem);
  });
});

describe("printThermal (comanda da cozinha / cupom NFC-e do Food)", () => {
  const URL_DA_COMANDA = "https://aura-backend-production-f805.up.railway.app/api/v1/companies/c/food/orders/o/comanda?token=t";
  const iframes = () => document.querySelectorAll("iframe").length;

  test("NAVEGADOR: iframe de sempre", () => {
    printThermalUrl(URL_DA_COMANDA, { silent: true });
    expect(iframes()).toBe(1);
    expect((document.querySelector("iframe") as HTMLIFrameElement).src).toBe(URL_DA_COMANDA);
  });

  test("PC: a URL vai para o processo principal, sem iframe", async () => {
    const p = ponte();
    virarDesktop(p);
    printThermalUrl(URL_DA_COMANDA, { silent: true });
    await espera();
    expect(iframes()).toBe(0);
    expect(p.imprimir).toHaveBeenCalledWith({ tipo: "cupom", url: URL_DA_COMANDA });
  });

  test("PC sem impressora: iframe de sempre", async () => {
    virarDesktop(ponte(SEM));
    printThermalUrl(URL_DA_COMANDA, { silent: true });
    await espera(); await espera();
    expect(iframes()).toBe(1);
  });
});

describe("gaveta (ap-25)", () => {
  const ligada = { ok: true, configuracao: { gaveta: { ligada: true, abrirNaVendaEmDinheiro: true } } };

  test("vendaTeveDinheiro: forma única e venda dividida", () => {
    expect(vendaTeveDinheiro("dinheiro")).toBe(true);
    expect(vendaTeveDinheiro("pix")).toBe(false);
    expect(vendaTeveDinheiro("pix", [{ method: "pix" }, { method: "dinheiro" }])).toBe(true);
    expect(vendaTeveDinheiro("dinheiro", [{ method: "pix" }])).toBe(false);
  });

  test("navegador: nada", async () => {
    expect(await abrirGavetaDaVenda("dinheiro")).toBe("nao_precisa");
    expect((await abrirGaveta()).ok).toBe(false);
  });

  test("PC com a opção desligada: não abre", async () => {
    const p = ponte();
    virarDesktop(p);
    expect(await abrirGavetaDaVenda("dinheiro")).toBe("nao_precisa");
    expect(p.abrirGaveta).not.toHaveBeenCalled();
  });

  test("PC com a opção ligada: abre na venda em dinheiro, não no Pix, uma vez por venda", async () => {
    const p = ponte({ ok: true }, ligada);
    virarDesktop(p);
    expect(await abrirGavetaUmaVezPorVenda("v1", "pix")).toBe("nao_precisa");
    expect(await abrirGavetaUmaVezPorVenda("v2", "dinheiro")).toBe("aberta");
    expect(await abrirGavetaUmaVezPorVenda("v2", "dinheiro")).toBe("nao_precisa");
    expect(p.abrirGaveta).toHaveBeenCalledTimes(1);
  });

  test("falha ao abrir: avisa", async () => {
    const p = ponte({ ok: true }, ligada);
    p.abrirGaveta.mockResolvedValueOnce({ ok: false, codigo: "IMPRESSORA_OFFLINE", mensagem: "Impressora desligada." } as any);
    virarDesktop(p);
    expect(await abrirGavetaDaVenda("dinheiro")).toBe("erro");
    expect(toast.error).toHaveBeenCalledWith("Impressora desligada.");
  });
});
