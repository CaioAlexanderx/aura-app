/**
 * @jest-environment node
 */
// ============================================================
// ap-24a (12/12/2026): o preload expõe window.auraDesktop.impressao
// congelado, e cada função só chama ipcRenderer.invoke de UM canal
// aura:impressao:* (nunca o ipcRenderer cru). Os campos do ap-23 ficam.
// ============================================================
const mockExpor = jest.fn();
const mockInvoke = jest.fn((..._a: any[]) => Promise.resolve({ ok: true }));
jest.mock("electron", () => ({ contextBridge: { exposeInMainWorld: (...a: any[]) => mockExpor(...a) }, ipcRenderer: { invoke: (...a: any[]) => mockInvoke(...a) } }), { virtual: true });

describe("preload: impressão", () => {
  let api: any;
  beforeAll(() => {
    const antes = process.argv;
    process.argv = antes.concat(["--aura-versao=0.2.0"]);
    jest.isolateModules(() => { require("../../desktop/src/preload"); });
    process.argv = antes;
    expect(mockExpor).toHaveBeenCalledTimes(1);
    expect(mockExpor.mock.calls[0][0]).toBe("auraDesktop");
    api = mockExpor.mock.calls[0][1];
  });

  test("campos do ap-23 continuam", () => {
    expect(api.ehDesktop).toBe(true);
    expect(api.versao).toBe("0.2.0");
    expect(typeof api.plataforma).toBe("string");
  });

  test("congelado, só funções, sem o ipcRenderer", () => {
    expect(Object.isFrozen(api)).toBe(true);
    expect(Object.isFrozen(api.impressao)).toBe(true);
    expect(Object.keys(api.impressao).sort()).toEqual(["abrirGaveta", "configuracao", "imprimir", "imprimirTeste", "listar", "salvarConfiguracao"]);
    for (const f of Object.values(api.impressao)) expect(typeof f).toBe("function");
    expect(JSON.stringify(Object.keys(api))).not.toMatch(/ipc/i);
  });

  test.each([
    ["listar", [], ["aura:impressao:listar"]],
    ["configuracao", [], ["aura:impressao:configuracao"]],
    ["salvarConfiguracao", [{ cupom: { papel: 58 } }], ["aura:impressao:salvarConfiguracao", { cupom: { papel: 58 } }]],
    ["imprimir", [{ tipo: "cupom", html: "x" }], ["aura:impressao:imprimir", { tipo: "cupom", html: "x" }]],
    ["imprimirTeste", [{ tipo: "cupom" }], ["aura:impressao:imprimirTeste", { tipo: "cupom" }]],
    ["abrirGaveta", ["ignorado"], ["aura:impressao:abrirGaveta"]],
  ])("%s → invoke do canal certo", async (nome, args, esperado) => {
    mockInvoke.mockClear();
    await api.impressao[nome](...args);
    expect(mockInvoke).toHaveBeenCalledWith(...esperado);
  });
});
