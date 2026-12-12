// 10/12/2026 (hotfix): o redesign de abril tirou a câmera do Caixa (o
// ScannerBar ficou sem uso). Ela volta como botão dentro da busca, só na web,
// com getUserMedia e em aparelho de toque. No computador com mouse a busca
// fica igual. A leitura vai para o mesmo onScan do leitor físico e a câmera
// é desligada.
import React from "react";
import renderer, { act } from "react-test-renderer";

jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: () => null, default: () => null }));
jest.mock("@/components/Icon", () => ({ Icon: () => null }));
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() } }));
jest.mock("@/components/WebPortal", () => ({ WebPortal: ({ active, children }: any) => (active ? children : null) }));

import { SearchBox } from "@/components/screens/pdv/SearchBox";
import { toast } from "@/components/Toast";

const TOQUE = "(hover: none) and (pointer: coarse)";

function matchMedia(toque: boolean) {
  (window as any).matchMedia = (q: string) => ({
    matches: q === TOQUE ? toque : !toque,
    media: q,
    addEventListener: () => {}, removeEventListener: () => {},
    addListener: () => {}, removeListener: () => {},
  });
}

function comCamera(getUserMedia: any) {
  Object.defineProperty(navigator, "mediaDevices", { value: { getUserMedia }, configurable: true, writable: true });
}

const videoFalso = () => ({
  readyState: 4,
  videoWidth: 640,
  videoHeight: 480,
  srcObject: null as any,
  muted: false,
  setAttribute: jest.fn(),
  play: jest.fn(() => Promise.resolve()),
});

function montar(props: any, video = videoFalso()) {
  let t!: renderer.ReactTestRenderer;
  act(() => {
    t = renderer.create(<SearchBox value="" onChange={() => {}} {...props} />, {
      createNodeMock: (el: any) => (el.type === "video" ? video : null),
    });
  });
  return t;
}

const porTestID = (t: renderer.ReactTestRenderer, id: string) =>
  t.root.findAll((n) => n.props && n.props.testID === id && typeof n.type !== "string", { deep: false });
const botao = (t: renderer.ReactTestRenderer) =>
  t.root.findAll((n) => n.props && n.props.accessibilityLabel === "Ler código com a câmera" && typeof n.props.onPress === "function", { deep: false });

async function esperar() {
  for (let i = 0; i < 10; i++) await Promise.resolve();
}

afterEach(() => {
  delete (window as any).matchMedia;
  delete (window as any).BarcodeDetector;
  delete (navigator as any).mediaDevices;
  jest.clearAllMocks();
});

describe("câmera no Caixa (SearchBox)", () => {
  it("com mouse (não é toque): sem botão", () => {
    matchMedia(false);
    comCamera(jest.fn());
    expect(botao(montar({ onScan: jest.fn() })).length).toBe(0);
  });

  it("sem getUserMedia: sem botão", () => {
    matchMedia(true);
    expect(botao(montar({ onScan: jest.fn() })).length).toBe(0);
  });

  it("toque + getUserMedia: botão", () => {
    matchMedia(true);
    comCamera(jest.fn());
    expect(botao(montar({ onScan: jest.fn() })).length).toBe(1);
  });

  it("busca sem onScan: sem botão", () => {
    matchMedia(true);
    comCamera(jest.fn());
    expect(botao(montar({})).length).toBe(0);
  });

  it("lê com o BarcodeDetector: onScan com o código, câmera desligada e leitor fechado", async () => {
    matchMedia(true);
    const stop = jest.fn();
    const stream = { getTracks: () => [{ stop }] };
    const getUserMedia = jest.fn(() => Promise.resolve(stream));
    comCamera(getUserMedia);
    const detect = jest.fn(() => Promise.resolve([{ rawValue: "7891234567895" }]));
    const criado = jest.fn();
    (window as any).BarcodeDetector = class {
      static getSupportedFormats() { return Promise.resolve(["qr_code", "ean_13", "aztec"]); }
      constructor(o: any) { criado(o); }
      detect = detect;
    };
    const onScan = jest.fn();
    const t = montar({ onScan });

    await act(async () => { botao(t)[0].props.onPress(); await esperar(); });

    expect(criado).toHaveBeenCalledWith({ formats: ["qr_code", "ean_13"] });
    expect(getUserMedia).toHaveBeenCalledWith(expect.objectContaining({
      video: expect.objectContaining({ facingMode: { ideal: "environment" } }),
    }));
    expect(onScan).toHaveBeenCalledTimes(1);
    expect(onScan).toHaveBeenCalledWith("7891234567895");
    expect(stop).toHaveBeenCalled();
    expect(porTestID(t, "caixa-camera-leitor").length).toBe(0);
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("sem BarcodeDetector (iPhone): avisa que só QR Code é lido", async () => {
    matchMedia(true);
    comCamera(jest.fn(() => new Promise(() => {}))); // câmera ainda abrindo
    const t = montar({ onScan: jest.fn() });
    await act(async () => { botao(t)[0].props.onPress(); await esperar(); });
    const dica = porTestID(t, "caixa-camera-dica")[0];
    expect(String(dica.props.children)).toContain("só QR Code");
    // Fechar desliga e some.
    await act(async () => { porTestID(t, "caixa-camera-fechar")[0].props.onPress(); });
    expect(porTestID(t, "caixa-camera-leitor").length).toBe(0);
  });

  it("permissão negada: toast e o leitor fecha", async () => {
    matchMedia(true);
    comCamera(jest.fn(() => Promise.reject(Object.assign(new Error("x"), { name: "NotAllowedError" }))));
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
    const t = montar({ onScan: jest.fn() });
    await act(async () => { botao(t)[0].props.onPress(); await esperar(); });
    expect(toast.error).toHaveBeenCalledWith("Permissão de câmera negada. Verifique as configurações do navegador.");
    expect(porTestID(t, "caixa-camera-leitor").length).toBe(0);
    warn.mockRestore();
  });
});
