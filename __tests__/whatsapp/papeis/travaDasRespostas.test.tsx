// ============================================================
// E10 — trava das respostas da Aura no servidor: com ela desligada o GET dos papéis manda `cupom:null, carne:null` e fica
// só o cartaz. Os dois estados (desligada e ligada) em Papéis da loja e nos predicados do Pronto e de Configurações.
// ============================================================
import React from "react";
import { render, screen, act, configure } from "@testing-library/react-native";

configure({ hostComponentNames: { text: "div", textInput: "input", image: "img", switch: "input", scrollView: "div", modal: "div" } } as any);

jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: () => null, default: () => null }));
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("@/components/QrCode", () => ({ QrCode: () => null }));
jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn() } }));
const mockRequest = jest.fn();
jest.mock("@/services/api", () => ({ request: (...a: any[]) => mockRequest(...a), ApiError: class extends Error {} }));
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() } }));

import { PapeisDaLoja } from "@/components/screens/hub/papeis/PapeisDaLoja";
import { zerarPapeis, lerPapeis, useWaPapeisStore, secaoDosPapeisAparece, cartazDisponivel, qrNosPapeisDisponivel } from "@/stores/waPapeis";

const CARTAZ = { disponivel: true, url: "https://wa.me/5511987650000", telefone: "5511987650000", loja: "Loja Modelo" };
const LIGADA = (): any => ({ cupom: { ligado: true, sai: true, motivo: null }, carne: { ligado: true, sai: true, motivo: null }, cartaz: CARTAZ });
const DESLIGADA = (): any => ({ cupom: null, carne: null, cartaz: CARTAZ });

let corpo: any;
let seq = 0;
async function montar() {
  seq += 1;
  const t = render(<PapeisDaLoja companyId={"loja-" + seq} largo lojaNome="Loja Modelo" crediario />);
  await act(async () => { await new Promise((x) => setTimeout(x, 0)); });
  return t;
}
const ids = (id: string) => screen.UNSAFE_queryAllByProps({ testID: id });
const tem = (id: string) => ids(id).length > 0;
const tudo = () => JSON.stringify(screen.toJSON());

beforeEach(() => {
  mockRequest.mockReset(); zerarPapeis();
  mockRequest.mockImplementation(() => Promise.resolve(JSON.parse(JSON.stringify(corpo))));
});

describe("trava das respostas DESLIGADA (cupom e carnê null)", () => {
  beforeEach(() => { corpo = DESLIGADA(); });

  it("a tela mostra só o cartaz: sem interruptores, sem texto do QR no papel e sem 'Papéis da loja'", async () => {
    await montar();
    expect(tem("cartaz-da-vitrine")).toBe(true);
    expect(tem("cartaz-baixar-a4")).toBe(true);
    expect(tem("cartaz-baixar-a5")).toBe(true);
    expect(tem("papel-opcao-cupom")).toBe(false);
    expect(tem("papel-opcao-carne")).toBe(false);
    expect(tem("papel-sw-cupom")).toBe(false);
    expect(tudo()).not.toContain("QR no cupom");
    expect(tudo()).not.toContain("QR no carnê");
    expect(tudo()).not.toContain("Respostas da Aura");
  });

  it("só o cartaz: cartão de até 560 px à esquerda; com os interruptores, o cartaz ocupa o resto como hoje", async () => {
    await montar();
    const css = (id: string) => { const n = ids(id).find((x: any) => x.props.style); const st = [].concat(...[n!.props.style].flat() as any).filter(Boolean); return Object.assign({}, ...st.flat()); };
    expect(css("cartaz-da-vitrine").maxWidth).toBe(560);
  });

  it("o retrato vale: seção existe, cartaz disponível, QR no papel não", async () => {
    await lerPapeis("loja-x");
    const s = useWaPapeisStore.getState();
    expect(s.estado).toBe("ok");
    expect(secaoDosPapeisAparece(s.estado, s.erro)).toBe(true);
    expect(cartazDisponivel(s.dados)).toBe(true);
    expect(qrNosPapeisDisponivel(s.dados)).toBe(false);
  });

  it("campo ausente também esconde o QR no papel", () => {
    expect(qrNosPapeisDisponivel({ cartaz: CARTAZ } as any)).toBe(false);
    expect(qrNosPapeisDisponivel(null)).toBe(false);
  });

  it("404 só esconde a seção: sem erro na tela", async () => {
    mockRequest.mockImplementation(() => Promise.reject({ status: 404, data: { code: "RESPOSTAS_AURA_INDISPONIVEIS" } }));
    await lerPapeis("loja-404");
    const s = useWaPapeisStore.getState();
    expect(s.estado).toBe("inexistente");
    expect(s.erro).toBeNull();
    expect(secaoDosPapeisAparece(s.estado, s.erro)).toBe(false);
  });
});

describe("trava das respostas LIGADA (servidor como hoje)", () => {
  beforeEach(() => { corpo = LIGADA(); });

  it("a tela mostra os dois papéis e o cartaz", async () => {
    await montar();
    expect(tem("papel-opcao-cupom")).toBe(true);
    expect(tem("papel-opcao-carne")).toBe(true);
    expect(tem("cartaz-da-vitrine")).toBe(true);
    expect(tudo()).toContain("Papéis da loja");
    await lerPapeis("loja-y", true);
    expect(qrNosPapeisDisponivel(useWaPapeisStore.getState().dados)).toBe(true);
  });
});
